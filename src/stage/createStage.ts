/**
 * 2.5D Puppet Stage Runtime (P4-1..P4-6, §5.4)
 * Pure TypeScript WebGL + 2D Canvas compositor — ZERO React imports, ZERO non-deterministic APIs.
 *
 * Layer order (§5.4):
 *   1) 3D WebGL set (buildSceneV3) + 3D props/objects + 2.5D PuppetActors (body + held prop + frontHand)
 *   2) 2D FX & deterministic weather particles
 *   3) Explainer diagram
 *   4) Karaoke caption
 *   5) Shot transition
 *   6) (Preview only) Safe area guide
 *
 * Parity guarantees:
 *   - Direct renderFrame(n) === sequential renderFrame(0..n) pixel-for-pixel.
 *   - 60 fps frame 2k === 30 fps frame k pixel-for-pixel in pose, face, camera, and overlays.
 */

import * as THREE from 'three';
import type { ActionId } from '../puppet/anim/actionTable';
import { evaluateActionPose } from '../puppet/anim/actionTable';
import { evaluateSecondaryMotion } from '../puppet/anim/secondary';
import { evaluatePuppetFace } from '../puppet/face/lipsync';
import { resolveCharacter, type PuppetWorkspaceLike } from '../puppet/fromCharacterSpec';
import {
  createSharedPuppetTexturePool,
  PuppetActor,
  selectPuppetView,
  type SharedPuppetTexturePool,
} from '../puppet/PuppetActor';
import type { Anchors, View } from '../puppet/types';
import type { Shot, ShotPlan, Timings } from '../../studio-core/src/schemas';
type CameraIntent = Shot['camera_intent'];
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import { buildSceneV3, type BuiltSceneV3 } from '../scene/buildScene';
import { getSceneSpecV3 } from '../scene/specs';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import { solveShot, type SolvedShot } from '../camera/solveShot';
import type { ShotKeyframe } from '../camera/moves';
import {
  BUILTIN_STUDIO_ASSETS,
  interpolateAssetTransform,
  mergeAssetCatalog,
  type PlacedSceneAsset,
  type StudioAsset,
} from '../studio/assetLibrary';
import { animateAssetMesh3D, buildAssetMesh3D, type BuiltAsset3D } from '../studio/assetMesh3D';
import { DEFAULT_CAPTION_STYLE, type CaptionStyleId } from '../studio/karaokeCaption';
import type { TtsAudioMap } from '../studio/lipSync';
import { renderStageOverlays } from './layers';
import { findShotAtTime, frameToSeconds, quantizePoseTime, resolveShotTimeOfDay } from './time';
import { toShotSpec } from './toShotSpec';
import { evaluateStageVerbs } from './verbs';

export interface StageLookDevSettings {
  steppedTwos: boolean;
  lineBoil: boolean;
  fx2d: boolean;
  postFx: boolean;
}

export interface StageWorkspace extends PuppetWorkspaceLike {
  readonly customAssets?: readonly StudioAsset[];
  readonly sceneAssets?: readonly PlacedSceneAsset[];
}

export interface StageOptions {
  plan: ShotPlan;
  timings: Timings;
  ttsMap?: TtsAudioMap;
  workspace?: StageWorkspace | null;
  aspect: '16:9' | '9:16';
  quality: 'low' | 'mid' | 'high';
  outputFps: 30 | 60;
  captionStyle?: CaptionStyleId;
  lookDev?: StageLookDevSettings;
  overrides?: { action?: ActionId; camera?: CameraIntent };
  showSafeArea?: boolean;
  showCaptions?: boolean;
  /** Optional explicit pixel dimensions override (otherwise derived from aspect & quality) */
  width?: number;
  height?: number;
}

export interface StageFrameMeta {
  readonly frame: number;
  readonly timeSec: number;
  readonly shotIndex: number;
  readonly shotId: string;
  readonly sceneId: string;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly rendererName: string;
  readonly speakerView: View | null;
  readonly speakerAnchors: Anchors | null;
  readonly partnerAnchors: Anchors | null;
  readonly cameraPos: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly cameraFov: number;
  readonly solvedShot: SolvedShot | null;
  readonly speakerHeadScreen: { readonly x: number; readonly y: number } | null;
  readonly speakerBoundsScreen: {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
    readonly heightFrac: number;
  } | null;
  readonly isVoiceOver: boolean;
  readonly speakerScreenVisible: boolean;
  readonly activeViseme: string;
}

export interface StagePreviewTarget {
  readonly character?: string;
  readonly scene?: string;
  readonly camera?: string;
  readonly action?: ActionId;
  readonly expression?: string;
  readonly view?: View;
  readonly timeSec?: number;
}

export interface Stage {
  ready(): Promise<void>;
  renderFrame(n: number): StageFrameMeta;
  renderPreview(target: StagePreviewTarget): StageFrameMeta;
  setOptions(patch: Partial<StageOptions>): void;
  getOptions(): StageOptions;
  getLastFrameMeta(): StageFrameMeta | null;
  getTotalFrames(): number;
  dispose(): void;
}

const DEFAULT_LOOKDEV: StageLookDevSettings = {
  steppedTwos: true,
  lineBoil: false,
  fx2d: true,
  postFx: false,
};

function resolveResolution(aspect: '16:9' | '9:16', quality: 'low' | 'mid' | 'high', w?: number, h?: number): {
  width: number;
  height: number;
} {
  if (w && h) return { width: w, height: h };
  const scale = quality === 'low' ? 0.5 : quality === 'mid' ? 0.6667 : 1;
  if (aspect === '9:16') {
    return {
      width: Math.round(1080 * scale),
      height: Math.round(1920 * scale),
    };
  }
  return {
    width: Math.round(1920 * scale),
    height: Math.round(1080 * scale),
  };
}

/** Pure continuous keyframe sampler so 60fps frame 2k === 30fps frame k identically. */
function sampleKeyframeContinuous(keyframes: readonly ShotKeyframe[], localFrame30: number): ShotKeyframe {
  if (keyframes.length === 0) {
    return { frame: 0, pos: [0, 1.5, 4], target: [0, 1.2, 0], fov: 42, roll: 0 };
  }
  const maxIdx = keyframes.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, localFrame30));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(maxIdx, i0 + 1);
  const alpha = clamped - i0;
  const k0 = keyframes[i0]!;
  if (alpha <= 1e-6 || i0 === i1) return k0;
  const k1 = keyframes[i1]!;
  return {
    frame: Math.round(clamped),
    pos: [
      k0.pos[0] + (k1.pos[0] - k0.pos[0]) * alpha,
      k0.pos[1] + (k1.pos[1] - k0.pos[1]) * alpha,
      k0.pos[2] + (k1.pos[2] - k0.pos[2]) * alpha,
    ],
    target: [
      k0.target[0] + (k1.target[0] - k0.target[0]) * alpha,
      k0.target[1] + (k1.target[1] - k0.target[1]) * alpha,
      k0.target[2] + (k1.target[2] - k0.target[2]) * alpha,
    ],
    fov: k0.fov + (k1.fov - k0.fov) * alpha,
    roll: k0.roll + (k1.roll - k0.roll) * alpha,
  };
}

function applyContinuousCamera(
  camera: THREE.PerspectiveCamera,
  solved: SolvedShot,
  localSec: number,
  setCutawayWalls?: (walls: readonly string[]) => void
): ShotKeyframe {
  const kf = sampleKeyframeContinuous(solved.keyframes, localSec * 30);
  camera.near = CAMERA_TOKENS.near;
  camera.far = CAMERA_TOKENS.far;
  camera.fov = kf.fov;
  camera.position.set(kf.pos[0], kf.pos[1], kf.pos[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(kf.target[0], kf.target[1], kf.target[2]);
  if (Math.abs(kf.roll) > 1e-4) {
    camera.rotateZ((kf.roll * Math.PI) / 180);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  if (setCutawayWalls) {
    setCutawayWalls(solved.cutawayWalls);
  }
  return kf;
}

function projectToScreen01(
  worldPos: { x: number; y: number; z: number },
  camera: THREE.PerspectiveCamera
): { x: number; y: number; visible: boolean } {
  const v = new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z).project(camera);
  const x = (v.x + 1) * 0.5;
  const y = (1 - v.y) * 0.5;
  const visible = v.z >= -1 && v.z <= 1;
  return { x, y, visible };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveStageMarkTransform(
  sceneSpec: SceneSpecV3,
  markId: string
): { pos: [number, number, number]; yawRad: number } {
  const mark = sceneSpec.stageMarks.find((m) => m.id === markId) ?? sceneSpec.stageMarks[0];
  if (!mark) return { pos: [0, 0, 0], yawRad: 0 };
  return {
    pos: [mark.pos[0], mark.posY ?? 0, mark.pos[1]],
    yawRad: mark.yaw,
  };
}

function findStudioAsset(idOrName: string, catalog: readonly StudioAsset[]): StudioAsset | null {
  const norm = idOrName.trim().toLowerCase();
  if (!norm) return null;
  const exact = catalog.find((a) => a.assetId.toLowerCase() === norm);
  if (exact) return exact;
  const byTag = catalog.find(
    (a) =>
      a.assetId.toLowerCase().includes(norm) ||
      norm.includes(a.assetId.toLowerCase()) ||
      a.tags.some((t) => t.toLowerCase() === norm)
  );
  return byTag ?? null;
}

function computeTintForTimeOfDay(timeOfDay: 'day' | 'dusk' | 'night', preset?: string): { color: number; intensity: number } {
  if (preset === 'neon') return { color: 0xdbeafe, intensity: 0.94 };
  if (preset === 'storm_dark') return { color: 0xcbd5e1, intensity: 0.84 };
  if (preset === 'dramatic') return { color: 0xfde68a, intensity: 0.95 };
  if (timeOfDay === 'night') return { color: 0xcbd5e1, intensity: 0.86 };
  if (timeOfDay === 'dusk') return { color: 0xfef0d8, intensity: 0.96 };
  return { color: 0xffffff, intensity: 1.0 };
}

/**
 * Creates a self-contained deterministic 2.5D Puppet Stage bound to a target 2D composite canvas.
 */
export function createStage(canvas: HTMLCanvasElement, initialOptions: StageOptions): Stage {
  let opts: StageOptions = {
    ...initialOptions,
    captionStyle: initialOptions.captionStyle ?? DEFAULT_CAPTION_STYLE,
    lookDev: { ...DEFAULT_LOOKDEV, ...(initialOptions.lookDev ?? {}) },
    showSafeArea: initialOptions.showSafeArea ?? false,
    showCaptions: initialOptions.showCaptions ?? true,
  };

  let dims = resolveResolution(opts.aspect, opts.quality, opts.width, opts.height);
  canvas.width = dims.width;
  canvas.height = dims.height;

  const rawCtx2d = canvas.getContext('2d');
  if (!rawCtx2d) {
    throw new Error('[createStage] Target canvas failed to acquire 2D rendering context');
  }
  const ctx2d: CanvasRenderingContext2D = rawCtx2d;

  // Internal offscreen WebGL canvas so canvas = final synchronous 3D+2D composite
  const webglCanvas = document.createElement('canvas');
  webglCanvas.width = dims.width;
  webglCanvas.height = dims.height;

  const renderer = new THREE.WebGLRenderer({
    canvas: webglCanvas,
    antialias: opts.quality !== 'low',
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(dims.width, dims.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = opts.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Detect WebGL renderer name for logging & diagnostics
  let rendererName = 'webgl';
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? 'webgl');
    } else {
      rendererName = String(gl.getParameter(gl.RENDERER) ?? 'webgl');
    }
  } catch {
    rendererName = 'webgl';
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, dims.width / Math.max(1, dims.height), CAMERA_TOKENS.near, CAMERA_TOKENS.far);

  // Scene cache (built lazily per sceneId)
  const sceneCache = new Map<string, BuiltSceneV3>();
  let activeSceneId: string | null = null;
  let activeScene: BuiltSceneV3 | null = null;

  // SolvedShot cache keyed by `${shotId}|${aspect}|${cameraOverride}|${sceneId}`
  const solvedShotCache = new Map<string, SolvedShot>();

  // Actor caches
  const mainActors = new Map<string, PuppetActor>();
  const crowdPool: SharedPuppetTexturePool = createSharedPuppetTexturePool();
  const crowdActors = new Map<string, PuppetActor>();
  const actorLayer = new THREE.Group();
  actorLayer.name = 'stage_actors_layer';
  scene.add(actorLayer);

  // Dynamic props layer (held props + @object + workspace placed assets)
  const propCache = new Map<string, BuiltAsset3D>();
  const sceneObjectsLayer = new THREE.Group();
  sceneObjectsLayer.name = 'stage_objects_layer';
  scene.add(sceneObjectsLayer);

  let lastMeta: StageFrameMeta | null = null;
  let disposed = false;

  function getAssetCatalog(): StudioAsset[] {
    return mergeAssetCatalog(opts.workspace?.customAssets ?? []);
  }

  function ensureScene(sceneId: string, timeOfDay: 'day' | 'dusk' | 'night'): BuiltSceneV3 {
    const spec = getSceneSpecV3(sceneId);
    let built = sceneCache.get(spec.id);
    if (!built) {
      built = buildSceneV3(spec, {
        seed: 245,
        timeOfDay,
        enableShadows: opts.quality !== 'low',
        targetScene: scene,
      });
      built.root.visible = false;
      scene.add(built.root);
      sceneCache.set(spec.id, built);
    }

    if (activeSceneId !== spec.id) {
      if (activeScene) activeScene.root.visible = false;
      built.root.visible = true;
      activeScene = built;
      activeSceneId = spec.id;
    }

    built.setTimeOfDay(timeOfDay, scene);
    return built;
  }

  function getOrCreateMainActor(charId: string, roleSlot: string, lineNumber?: number): PuppetActor {
    const spec = resolveCharacter(charId, opts.workspace, lineNumber !== undefined ? { line: lineNumber } : undefined);
    const key = `${roleSlot}:${spec.id}`;
    let actor = mainActors.get(key);
    if (!actor) {
      actor = new PuppetActor(spec);
      actor.root.visible = false;
      actorLayer.add(actor.root);
      mainActors.set(key, actor);
    }
    return actor;
  }

  function getOrCreateCrowdActor(charId: string, slotKey: string): PuppetActor {
    const spec = resolveCharacter(charId, opts.workspace);
    const key = `${slotKey}:${spec.id}`;
    let actor = crowdActors.get(key);
    if (!actor) {
      actor = new PuppetActor(spec, { sharedPool: crowdPool });
      actor.root.visible = false;
      actorLayer.add(actor.root);
      crowdActors.set(key, actor);
    }
    return actor;
  }

  function getOrCreateProp(cacheKey: string, asset: StudioAsset, variantId?: string): BuiltAsset3D {
    let built = propCache.get(cacheKey);
    if (!built) {
      built = buildAssetMesh3D(asset, { variantId, instanceId: cacheKey });
      built.selectionRing.visible = false;
      propCache.set(cacheKey, built);
    }
    return built;
  }

  function hideAllDynamicEntities(): void {
    for (const actor of mainActors.values()) {
      actor.root.visible = false;
      while (actor.heldPropMount.children.length > 0) {
        actor.heldPropMount.remove(actor.heldPropMount.children[0]!);
      }
    }
    for (const actor of crowdActors.values()) {
      actor.root.visible = false;
    }
    while (sceneObjectsLayer.children.length > 0) {
      sceneObjectsLayer.remove(sceneObjectsLayer.children[0]!);
    }
  }

  function getSolvedShotFor(shot: Shot, builtScene: BuiltSceneV3): SolvedShot {
    const camOverride = opts.overrides?.camera;
    const effShot: Shot = camOverride ? { ...shot, camera_intent: camOverride } : shot;
    const cacheKey = `${effShot.shot_id}|${opts.aspect}|${effShot.camera_intent}|${builtScene.spec.id}`;
    const existing = solvedShotCache.get(cacheKey);
    if (existing) return existing;

    // ALWAYS solve at canonical 30 fps so 60 fps frame 2k === 30 fps frame k identically!
    const shotSpec = toShotSpec(effShot, builtScene.spec, {
      workspace: opts.workspace,
      fps: 30,
      aspect: opts.aspect,
    });
    const solved = solveShot(shotSpec, {
      aspect: opts.aspect,
      sceneSpec: builtScene.spec,
      sceneRoot: builtScene.root,
    });
    solvedShotCache.set(cacheKey, solved);
    return solved;
  }

  function computeSpeakerScreenBounds(
    anchors: Anchors,
    cam: THREE.PerspectiveCamera
  ): {
    headScreen: { x: number; y: number };
    bounds: { minX: number; maxX: number; minY: number; maxY: number; heightFrac: number };
    visible: boolean;
  } {
    const headTopP = projectToScreen01(anchors.headTop, cam);
    const eyeP = projectToScreen01(anchors.eye, cam);
    const footP = projectToScreen01(anchors.footCenter, cam);
    const handLP = projectToScreen01(anchors.handL, cam);
    const handRP = projectToScreen01(anchors.handR, cam);
    const minX = Math.min(headTopP.x, eyeP.x, footP.x, handLP.x, handRP.x);
    const maxX = Math.max(headTopP.x, eyeP.x, footP.x, handLP.x, handRP.x);
    const minY = Math.min(headTopP.y, eyeP.y, footP.y);
    const maxY = Math.max(headTopP.y, eyeP.y, footP.y);
    return {
      headScreen: { x: eyeP.x, y: eyeP.y },
      bounds: {
        minX,
        maxX,
        minY,
        maxY,
        heightFrac: Math.max(0, maxY - minY),
      },
      visible: eyeP.visible,
    };
  }

  function syncDimensionsIfNeeded(): void {
    const nextDims = resolveResolution(opts.aspect, opts.quality, opts.width, opts.height);
    if (nextDims.width !== dims.width || nextDims.height !== dims.height) {
      dims = nextDims;
      canvas.width = dims.width;
      canvas.height = dims.height;
      webglCanvas.width = dims.width;
      webglCanvas.height = dims.height;
      renderer.setSize(dims.width, dims.height, false);
      camera.aspect = dims.width / Math.max(1, dims.height);
      camera.updateProjectionMatrix();
    }
  }

  function renderFrame(n: number): StageFrameMeta {
    if (disposed) {
      throw new Error('[Stage] Cannot renderFrame after dispose()');
    }
    syncDimensionsIfNeeded();

    const frame = Math.max(0, Math.floor(n));
    const tSec = frameToSeconds(frame, opts.outputFps);
    const poseT = quantizePoseTime(tSec, opts.lookDev?.steppedTwos !== false ? 12 : 30);

    const { shot, index: shotIndex, localSec } = findShotAtTime(opts.plan, tSec);
    const timeOfDay = resolveShotTimeOfDay(shot);
    const builtScene = ensureScene(shot.env, timeOfDay);
    const tint = computeTintForTimeOfDay(timeOfDay, shot.lighting?.preset);

    hideAllDynamicEntities();

    // 1. Solve & apply camera deterministically
    const solved = getSolvedShotFor(shot, builtScene);
    const kf = applyContinuousCamera(camera, solved, localSec, (walls) => {
      builtScene.setCutawayWalls(walls);
    });

    const isVoiceOver = Boolean(shot.voice_over);
    const catalog = getAssetCatalog();

    // 2. Speaker actor placement, verb choreography, pose, face & held prop
    let speakerActor: PuppetActor | null = null;
    let partnerActor: PuppetActor | null = null;
    let activeViseme = 'rest';

    const speakerSubject = solved.subjects['speaker'];
    const defaultSpeakerTransform = speakerSubject
      ? {
          pos: [speakerSubject.feet[0], speakerSubject.feet[1], speakerSubject.feet[2]] as [number, number, number],
          yawRad: Math.atan2(speakerSubject.forward[0], speakerSubject.forward[2]),
        }
      : resolveStageMarkTransform(builtScene.spec, builtScene.spec.stageMarks[0]?.id ?? 'center');

    const partnerSubject = solved.subjects['partner'];
    const defaultPartnerTransform = partnerSubject
      ? {
          pos: [partnerSubject.feet[0], partnerSubject.feet[1], partnerSubject.feet[2]] as [number, number, number],
          yawRad: Math.atan2(partnerSubject.forward[0], partnerSubject.forward[2]),
        }
      : resolveStageMarkTransform(
          builtScene.spec,
          builtScene.spec.stageMarks[1]?.id ?? builtScene.spec.stageMarks[0]?.id ?? 'center'
        );

    const showSpeakerOnStage = !isVoiceOver || shot.speaker !== 'narrator' || shot.camera_intent !== 'insert';
    if (showSpeakerOnStage) {
      speakerActor = getOrCreateMainActor(shot.speaker, 'speaker');
      speakerActor.root.visible = true;
      speakerActor.setLightingTint(tint.color, tint.intensity);

      const basePos = new THREE.Vector3(...defaultSpeakerTransform.pos);
      const baseYaw = defaultSpeakerTransform.yawRad;

      // Determine camera-relative view BEFORE evaluating 2D action/verb pose
      const camAzimuth = Math.atan2(camera.position.x - basePos.x, camera.position.z - basePos.z);
      const initialView = selectPuppetView(THREE.MathUtils.radToDeg(camAzimuth - baseYaw), null).view;

      let finalPos = basePos.clone();
      let finalYaw = baseYaw;
      let seatPlaneClipY: number | null = null;
      let holdingPropId: string | null = shot.holding_prop ?? null;
      const effectiveAction = opts.overrides?.action ?? (shot.action as ActionId);
      let pose = evaluateActionPose(effectiveAction, speakerActor.spec, initialView, poseT);

      if (shot.act && shot.act.length > 0) {
        const markRecord: Record<string, readonly [number, number, number]> = {};
        for (const m of builtScene.spec.stageMarks) {
          markRecord[m.id] = [m.pos[0], m.posY ?? 0, m.pos[1]];
        }
        const verbEval = evaluateStageVerbs(
          {
            frame: Math.round(tSec * 30),
            shotStartFrame: shot.time.start_frame,
            shotEndFrame: shot.time.end_frame,
            steps: shot.act,
            stageMarks: markRecord,
            propScenePositions: {},
            initialPos: [basePos.x, basePos.y, basePos.z],
            initialYaw: baseYaw,
            partnerPos: shot.partner ? defaultPartnerTransform.pos : undefined,
          },
          speakerActor.spec,
          initialView,
          poseT,
          effectiveAction
        );
        // Keep speaker movement bounded near solved stage mark so actor never walks out of camera frame
        const moveVec = verbEval.interaction.actorPosition.clone().sub(basePos);
        const maxWalkDisp = 0.85;
        if (moveVec.length() > maxWalkDisp) {
          moveVec.setLength(maxWalkDisp);
        }
        finalPos = basePos.clone().add(moveVec);
        finalPos.y = Math.max(0, verbEval.interaction.actorPosition.y);
        finalYaw = verbEval.interaction.actorYaw;
        pose = verbEval.pose;
        seatPlaneClipY = verbEval.seatPlaneClipY;
        holdingPropId = verbEval.interaction.holdingPropId ?? shot.holding_prop ?? null;
      }

      speakerActor.setWorldTransform(finalPos, finalYaw);

      const faceEval = evaluatePuppetFace({
        expression: shot.expression ?? 'neutral',
        timings: opts.timings,
        ttsAudioMap: opts.ttsMap,
        t: tSec,
        isSpeaker: true,
        seed: hashSeed(`${opts.plan.slug}:${speakerActor.spec.id}`),
        lookX: shot.look_at ? 0.35 : 0,
      });
      activeViseme = faceEval.face.viseme;

      const secondary = evaluateSecondaryMotion(speakerActor.spec, effectiveAction, poseT);

      // Attach held 3D prop cleanly between body & frontHand planes
      if (holdingPropId) {
        const asset = findStudioAsset(holdingPropId, catalog);
        if (asset) {
          const builtProp = getOrCreateProp(`held:${speakerActor.spec.id}:${asset.assetId}`, asset);
          builtProp.root.position.copy(builtProp.handHoldOffset);
          builtProp.root.rotation.copy(builtProp.handHoldEuler);
          builtProp.root.scale.setScalar(builtProp.handHoldScale);
          animateAssetMesh3D(builtProp, 'idle', frame, opts.outputFps, 1);
          speakerActor.heldPropMount.add(builtProp.root);
          // Ensure frontHand plane draws the gripping hand in front of the 3D prop
          if (pose.frontHand === null) {
            pose = { ...pose, frontHand: 'R', handShapeR: 'grip' };
          }
        }
      }

      speakerActor.update({
        cameraPos: camera.position,
        pose,
        face: faceEval.face,
        secondary,
        useHysteresis: false, // strictly order-independent for direct seek === sequential parity
        seatPlaneClipY,
      });
    }

    // 3. Partner actor (if present)
    if (shot.partner) {
      partnerActor = getOrCreateMainActor(shot.partner, 'partner');
      partnerActor.root.visible = true;
      partnerActor.setLightingTint(tint.color, tint.intensity);
      const pPosVec = new THREE.Vector3(...defaultPartnerTransform.pos);
      if (speakerActor) {
        const sp = speakerActor.root.position;
        const dx = pPosVec.x - sp.x;
        const dz = pPosVec.z - sp.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.95) {
          const pushX = dist > 1e-3 ? dx / dist : 1;
          const pushZ = dist > 1e-3 ? dz / dist : -0.35;
          pPosVec.x = sp.x + pushX * 1.05;
          pPosVec.z = sp.z + pushZ * 1.05;
        }
      }
      partnerActor.setWorldTransform(pPosVec, defaultPartnerTransform.yawRad);

      const pPos = partnerActor.root.position;
      const pCamAz = Math.atan2(camera.position.x - pPos.x, camera.position.z - pPos.z);
      const pView = selectPuppetView(THREE.MathUtils.radToDeg(pCamAz - defaultPartnerTransform.yawRad), null).view;
      const pPose = evaluateActionPose('idle', partnerActor.spec, pView, poseT + 0.35);
      const pFaceEval = evaluatePuppetFace({
        expression: 'neutral',
        timings: null,
        t: tSec,
        isSpeaker: false,
        seed: hashSeed(`${opts.plan.slug}:partner:${partnerActor.spec.id}`),
      });
      partnerActor.update({
        cameraPos: camera.position,
        pose: pPose,
        face: pFaceEval.face,
        secondary: evaluateSecondaryMotion(partnerActor.spec, 'idle', poseT),
        useHysteresis: false,
      });
    }

    // 4. Extras & Crowd (using SharedPuppetTexturePool for <= 400 draw calls)
    const extraIds: string[] = [...(shot.extras ?? [])];
    const maxExtras = Math.min(24, extraIds.length);
    for (let i = 0; i < maxExtras; i++) {
      const exId = extraIds[i]!;
      const extraActor = getOrCreateCrowdActor(exId, `crowd_${i}`);
      extraActor.root.visible = true;
      extraActor.setLightingTint(tint.color, tint.intensity * 0.94);

      const row = Math.floor(i / 6);
      const col = i % 6;
      const spreadX = (col - 2.5) * 0.85;
      const depthZ = -1.6 - row * 0.95;
      extraActor.setWorldTransform([spreadX, 0, depthZ], 0);

      const exAction: ActionId = (shot.crowd?.action as ActionId) ?? 'idle';
      // Quantize crowd phase tightly so multiple extras share textures via crowdPool
      const sharedPhaseT = quantizePoseTime(tSec + (i % 3) * 0.25, 6);
      const exPose = evaluateActionPose(exAction, extraActor.spec, 'front', sharedPhaseT);
      const exFaceEval = evaluatePuppetFace({
        expression: 'neutral',
        timings: null,
        t: sharedPhaseT,
        isSpeaker: false,
        seed: i % 3,
      });
      extraActor.update({
        cameraPos: camera.position,
        pose: exPose,
        face: exFaceEval.face,
        useHysteresis: false,
      });
    }

    // 5. Shot @object directives & workspace placed scene assets
    if (shot.scene_objects && shot.scene_objects.length > 0) {
      for (let i = 0; i < shot.scene_objects.length; i++) {
        const obj = shot.scene_objects[i]!;
        const asset = findStudioAsset(obj.asset_id, catalog);
        if (!asset) continue;
        const builtObj = getOrCreateProp(`shotobj:${shot.shot_id}:${i}:${asset.assetId}`, asset);
        builtObj.root.position.set(obj.x ?? 0, obj.y ?? 0, obj.z ?? -0.35);
        builtObj.root.rotation.set(0, THREE.MathUtils.degToRad(obj.rot_y ?? 0), 0);
        builtObj.root.scale.setScalar(obj.scale ?? 1);
        const objAnim = (obj.anim === 'walk' || obj.anim === 'run' || obj.anim === 'move' ? obj.anim : 'idle');
        animateAssetMesh3D(builtObj, objAnim, frame, opts.outputFps, 1);
        sceneObjectsLayer.add(builtObj.root);
      }
    }

    const placedAssets = opts.workspace?.sceneAssets ?? [];
    for (const placed of placedAssets) {
      if (!placed.visible) continue;
      if (placed.episodeSlug && placed.episodeSlug !== opts.plan.slug) continue;
      const asset = catalog.find((a) => a.assetId === placed.assetId);
      if (!asset) continue;
      const builtPlaced = getOrCreateProp(`placed:${placed.instanceId}:${asset.assetId}`, asset, placed.variantId);
      const tr = interpolateAssetTransform(placed, frame);
      if (!tr.visibleAtFrame) continue;
      builtPlaced.root.position.set(tr.worldX, tr.worldY, tr.worldZ);
      builtPlaced.root.rotation.set(0, THREE.MathUtils.degToRad(tr.rotationY), 0);
      builtPlaced.root.scale.setScalar(tr.scale);
      animateAssetMesh3D(builtPlaced, placed.animationState ?? 'idle', frame, opts.outputFps, 1);
      sceneObjectsLayer.add(builtPlaced.root);
    }

    // 6. Render 3D WebGL scene
    renderer.render(scene, camera);

    // 7. Compute speaker projected anchors for comic FX & QA gates
    const speakerAnchors = speakerActor ? speakerActor.getWorldAnchors() : null;
    const partnerAnchors = partnerActor ? partnerActor.getWorldAnchors() : null;
    const proj = speakerAnchors ? computeSpeakerScreenBounds(speakerAnchors, camera) : null;
    let fxScreenAnchor: { x: number; y: number } | null = null;
    if (speakerAnchors) {
      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const fxWorld = {
        x: speakerAnchors.headTop.x + camRight.x * 0.36,
        y: speakerAnchors.headTop.y + 0.04,
        z: speakerAnchors.headTop.z + camRight.z * 0.36,
      };
      const fxProj = projectToScreen01(fxWorld, camera);
      if (fxProj.visible) {
        fxScreenAnchor = {
          x: Math.max(0.12, Math.min(0.88, fxProj.x)),
          y: Math.max(0.12, Math.min(0.75, fxProj.y)),
        };
      }
    }

    // 8. Composite WebGL frame + 2D layers synchronously onto target canvas (§5.4 order)
    ctx2d.clearRect(0, 0, dims.width, dims.height);
    ctx2d.drawImage(webglCanvas, 0, 0, dims.width, dims.height);

    renderStageOverlays({
      ctx: ctx2d,
      width: dims.width,
      height: dims.height,
      shot,
      shotLocalSec: localSec,
      globalTimeSec: tSec,
      timings: opts.timings,
      captionStyle: opts.captionStyle ?? DEFAULT_CAPTION_STYLE,
      showCaptions: opts.showCaptions !== false,
      enableFx2d: opts.lookDev?.fx2d !== false,
      showSafeArea: opts.showSafeArea === true,
      speakerHeadScreen: fxScreenAnchor,
    });

    lastMeta = {
      frame,
      timeSec: tSec,
      shotIndex,
      shotId: shot.shot_id,
      sceneId: builtScene.spec.id,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      rendererName,
      speakerView: speakerActor ? speakerActor.getView() : null,
      speakerAnchors,
      partnerAnchors,
      cameraPos: kf.pos,
      cameraTarget: kf.target,
      cameraFov: kf.fov,
      solvedShot: solved,
      speakerHeadScreen: proj?.headScreen ?? null,
      speakerBoundsScreen: proj?.bounds ?? null,
      isVoiceOver,
      speakerScreenVisible: proj?.visible ?? false,
      activeViseme,
    };

    return lastMeta;
  }

  function renderPreview(target: StagePreviewTarget): StageFrameMeta {
    if (disposed) {
      throw new Error('[Stage] Cannot renderPreview after dispose()');
    }
    syncDimensionsIfNeeded();
    const sceneId = target.scene ?? opts.plan.shots[0]?.env ?? 'podcast_studio';
    const builtScene = ensureScene(sceneId, 'day');
    hideAllDynamicEntities();

    const charId = target.character ?? opts.plan.shots[0]?.speaker ?? 'host_meocam';
    const actor = getOrCreateMainActor(charId, 'preview');
    actor.root.visible = true;
    actor.setLightingTint(0xffffff, 1.0);
    const mark = resolveStageMarkTransform(builtScene.spec, builtScene.spec.stageMarks[0]?.id ?? 'center');
    actor.setWorldTransform(mark.pos, mark.yawRad);

    const camMode = target.camera ?? 'front';
    const dist = camMode === 'wide' ? 4.4 : camMode === 'close' ? 2.1 : 3.2;
    const azDeg = camMode === 'three_quarter' ? 32 : camMode === 'side' ? 78 : camMode === 'back' ? 175 : 0;
    const azRad = mark.yawRad + THREE.MathUtils.degToRad(azDeg);
    const camPos = new THREE.Vector3(
      mark.pos[0] + Math.sin(azRad) * dist,
      mark.pos[1] + 1.35,
      mark.pos[2] + Math.cos(azRad) * dist
    );
    const lookTarget = new THREE.Vector3(mark.pos[0], mark.pos[1] + 1.1, mark.pos[2]);

    camera.fov = 38;
    camera.position.copy(camPos);
    camera.lookAt(lookTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const view = target.view ?? selectPuppetView(azDeg, null).view;
    const tSec = target.timeSec ?? 0;
    const pose = evaluateActionPose(target.action ?? 'idle', actor.spec, view, tSec);
    const faceEval = evaluatePuppetFace({
      expression: target.expression ?? 'neutral',
      timings: null,
      t: tSec,
      isSpeaker: false,
      seed: hashSeed(actor.spec.id),
    });

    actor.update({
      cameraPos: camera.position,
      pose,
      face: faceEval.face,
      secondary: evaluateSecondaryMotion(actor.spec, target.action ?? 'idle', tSec),
      useHysteresis: false,
    });

    renderer.render(scene, camera);
    ctx2d.clearRect(0, 0, dims.width, dims.height);
    ctx2d.drawImage(webglCanvas, 0, 0, dims.width, dims.height);

    const anchors = actor.getWorldAnchors();
    const proj = computeSpeakerScreenBounds(anchors, camera);

    lastMeta = {
      frame: 0,
      timeSec: tSec,
      shotIndex: 0,
      shotId: 'PREVIEW',
      sceneId: builtScene.spec.id,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      rendererName,
      speakerView: actor.getView(),
      speakerAnchors: anchors,
      partnerAnchors: null,
      cameraPos: [camPos.x, camPos.y, camPos.z],
      cameraTarget: [lookTarget.x, lookTarget.y, lookTarget.z],
      cameraFov: camera.fov,
      solvedShot: null,
      speakerHeadScreen: proj.headScreen,
      speakerBoundsScreen: proj.bounds,
      isVoiceOver: false,
      speakerScreenVisible: proj.visible,
      activeViseme: faceEval.face.viseme,
    };

    return lastMeta;
  }

  return {
    async ready(): Promise<void> {
      if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
        await document.fonts.ready;
      }
    },
    renderFrame,
    renderPreview,
    setOptions(patch: Partial<StageOptions>): void {
      const nextPlanChanged = patch.plan && patch.plan !== opts.plan;
      const nextAspectChanged = patch.aspect && patch.aspect !== opts.aspect;
      opts = {
        ...opts,
        ...patch,
        lookDev: patch.lookDev ? { ...(opts.lookDev ?? DEFAULT_LOOKDEV), ...patch.lookDev } : opts.lookDev,
      };
      if (nextPlanChanged || nextAspectChanged || patch.overrides) {
        solvedShotCache.clear();
      }
      syncDimensionsIfNeeded();
    },
    getOptions(): StageOptions {
      return opts;
    },
    getLastFrameMeta(): StageFrameMeta | null {
      return lastMeta;
    },
    getTotalFrames(): number {
      return Math.max(1, Math.round(opts.plan.total_sec * opts.outputFps));
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const built of sceneCache.values()) {
        built.dispose();
      }
      sceneCache.clear();
      for (const actor of mainActors.values()) {
        actor.dispose();
      }
      mainActors.clear();
      for (const actor of crowdActors.values()) {
        actor.dispose();
      }
      crowdActors.clear();
      crowdPool.dispose();
      for (const prop of propCache.values()) {
        prop.dispose();
      }
      propCache.clear();
      solvedShotCache.clear();
      renderer.dispose();
    },
  };
}
