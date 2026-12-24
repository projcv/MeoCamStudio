/**
 * GĐ0 — REAL-PATH RENDER PROBE & BASELINE TELEMETRY EXTRACTOR
 *
 * Runs the exact current StudioViewport3D pipeline (parse -> timings -> shot plan ->
 * SceneV3 -> Actor3DRig -> evaluateInteractionSequence -> CinematicCameraController ->
 * drawExplainerDiagramOnCanvas -> software RGBA + ID-mask rasterization) and measures
 * viewer-visible defects (R3, R4, R5, R7, R8, R9, R13, R14, R18, R19).
 *
 * Usage:
 *   npm run probe                        # runs all 8 standard benchmarks (9:16 + 16:9)
 *   npm run probe -- --slug bench-01-eatery-roles --aspect 9x16
 *   npm run probe -- --include-hidden
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import {
  BENCHMARK_CATALOG,
  getStandardBenchmarks,
  loadBenchmarkMarkdown,
  type BenchmarkEntry,
} from '../benchmarks/index';
import { parseAndValidateScript } from '../pipeline/scriptParser';
import { generateDeterministicTimings } from '../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../pipeline/planner';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../studio-core/src/scene/specs';
import { buildSceneV3, type BuiltSceneV3 } from '../studio-core/src/scene/buildScene';
import { resolveSceneSeatTargets } from '../studio-core/src/scene/marks';
import { clampToCamVolume } from '../studio-core/src/scene/camVolume';
import { INTERACTIVE_PROP_CATALOG } from '../studio-core/src/packs/storytelling/propCatalog';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../studio-core/src/character';
import { mergeAssetCatalog } from '../src/studio/assetLibrary';
import {
  AudioCatalogSchema,
  PackManifestSchema,
  StudioConfigSchema,
  type Shot,
  type ShotPlan,
} from '../studio-core/src/schemas';
import { Actor3DRig } from '../studio-core/src/engine/Actor3D';
import { evaluateActionPose } from '../studio-core/src/engine/actions';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
  type SceneCameraObstacles,
} from '../studio-core/src/engine/CinematicCameraController';
import {
  compileEpisodeTimeline,
  evaluateCompiledTimeline,
} from '../studio-core/src/director';
import {
  computeActorBodyAnchors,
  type CameraActorCapsule,
} from '../studio-core/src/camera/cameraDirector';
import { evaluateDeterministicStageInteraction } from '../src/viewport/interaction/interactionStageAdapter';
import { composeContactSheet, encodeRgbaToPng, rasterizeScene } from '../studio-core/src/world/rasterizer';
import {
  analyzeCameraDynamics,
  analyzeIdMaskOcclusion,
  auditDiagramTextLayout,
  extractScenePropAABBs,
  measureFrameContacts,
  tagActorMeshesForIdMask,
  tagSceneMeshesForIdMask,
  type CameraDynamicsReport,
  type CameraFrameSample,
  type ContactMetrics,
  type DiagramTextAuditResult,
  type MetricResult,
  type PropSurfaceAABB,
} from '../studio-core/src/qa/baselineMetrics';
import type { AspectMode } from '../studio-core/src/tokens/tokens';

export interface ProbeFrameRecord {
  readonly frame: number;
  readonly shotId: string;
  readonly env: string;
  readonly speaker: string;
  readonly partner: string | null;
  readonly intent: string;
  readonly framing: string | null;
  readonly cameraPos: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly fovDeg: number;
  readonly speakerPos: readonly [number, number, number];
  readonly speakerYawRad: number;
  readonly sitBlend: number;
  readonly lieBlend: number;
  readonly pelvisWorldY: number;
  readonly contacts: ContactMetrics;
  readonly occlusion?: {
    readonly subjectHeightFrac: number;
    readonly faceOcclusionPct: number;
    readonly faceOccludedByActorPct: number;
    readonly foregroundMaxAreaPct: number;
    readonly foregroundMaxEdgeIntrusionFrac: number;
    readonly foregroundCloserThanPrimary: boolean;
  };
}

export interface EpisodeProbeSummary {
  readonly slug: string;
  readonly split: 'standard' | 'hidden';
  readonly aspect: AspectMode;
  readonly totalShots: number;
  readonly totalFrames: number;
  readonly fps: number;
  readonly frameRecords: readonly ProbeFrameRecord[];
  readonly cameraDynamics: CameraDynamicsReport;
  readonly diagramAudits: readonly DiagramTextAuditResult[];
  readonly metrics: readonly MetricResult[];
  readonly contactSheetPath: string | null;
}

export function loadPipelineContext() {
  const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.resolve(rel), 'utf8'));
  const studioCfg = StudioConfigSchema.parse(readJson('config/studio.config.json'));
  const baseManifest = PackManifestSchema.parse(readJson('studio-core/src/packs/storytelling/manifest.json'));
  const sfxCatalog = AudioCatalogSchema.parse(readJson('studio-core/public/audio/sfx/sfx-catalog.json'));
  const bgmCatalog = AudioCatalogSchema.parse(readJson('studio-core/public/audio/bgm/bgm-catalog.json'));
  const profiles = readJson('voice-engine/profiles.json') as { supported_tags?: string[] };

  const existingEnvIds = new Set(baseManifest.environments.map((e) => e.id));
  const extraEnvs = ALL_SCENE_SPECS_V3.filter((s) => !existingEnvIds.has(s.id)).map((s) => ({
    id: s.id,
    label: s.titleVi,
    version: 3,
    palette: baseManifest.palette,
  }));
  const existingPropIds = new Set(baseManifest.hero_props.map((p) => p.id));
  const extraProps = INTERACTIVE_PROP_CATALOG.filter((p) => !existingPropIds.has(p.id)).map((p) => ({
    id: p.id,
    label: p.labelVi,
    version: 2,
    grip: 'hand_r' as const,
  }));
  const manifest = {
    ...baseManifest,
    environments: [...baseManifest.environments, ...extraEnvs],
    hero_props: [...baseManifest.hero_props, ...extraProps],
  };
  const mergedAssets = mergeAssetCatalog([]);
  const validationOptions = {
    knownObjectIds: new Set<string>(mergedAssets.map((a) => a.assetId)),
    knownObjectAnims: new Map<string, readonly string[]>(
      mergedAssets.map((a) => [a.assetId, a.animationList])
    ),
    knownCharIds: new Set<string>([
      'narrator',
      'elder',
      ...CHARACTER_PRESETS.map((c) => c.id),
      ...CHARACTER_ARCHETYPES.map((a) => a.id),
    ]),
    knownSfxIds: new Set<string>(sfxCatalog.items.map((s) => s.id)),
    knownBgmIds: new Set<string>(bgmCatalog.items.map((b) => b.id)),
  };

  return { studioCfg, manifest, supportedTags: profiles.supported_tags ?? [], validationOptions };
}

/**
 * Probes a single benchmark episode on the exact real production path.
 */
export function probeEpisode(params: {
  entry: BenchmarkEntry;
  aspect: AspectMode;
  writeArtifacts?: boolean;
  outputDir?: string;
  rasterTileSize?: { width: number; height: number };
  sampleEveryNFrames?: number;
}): EpisodeProbeSummary {
  const { entry, aspect } = params;
  const writeArtifacts = params.writeArtifacts ?? false;
  const outDir = params.outputDir ?? path.resolve('product/baseline/g0');
  const tileW = params.rasterTileSize?.width ?? (aspect === '9x16' ? 144 : 224);
  const tileH = params.rasterTileSize?.height ?? (aspect === '9x16' ? 256 : 126);
  const sampleStep = Math.max(1, params.sampleEveryNFrames ?? 6);

  const ctx = loadPipelineContext();
  const md = loadBenchmarkMarkdown(entry);
  const parsed = parseAndValidateScript(md, ctx.manifest, ctx.supportedTags, ctx.validationOptions);
  if (!parsed.script) {
    throw new Error(`Failed to parse benchmark ${entry.slug}: ${JSON.stringify(parsed.issues)}`);
  }
  const timings = generateDeterministicTimings(parsed.script);
  const plan: ShotPlan =
    aspect === '9x16'
      ? (buildShortShotPlans(parsed.script, timings, ctx.manifest)[0] ??
        buildFullShotPlan(parsed.script, timings, ctx.manifest))
      : buildFullShotPlan(parsed.script, timings, ctx.manifest);

  const fps = plan.fps;
  const sceneCache = new Map<
    string,
    {
      built: BuiltSceneV3;
      obstacles: SceneCameraObstacles;
      aabbs: PropSurfaceAABB[];
      stageMarks: Record<string, readonly [number, number, number]>;
      seatTargets: ReturnType<typeof resolveSceneSeatTargets>;
      propScenePositions: Record<string, readonly [number, number, number]>;
    }
  >();
  const actorCache = new Map<string, Actor3DRig>();

  const getOrBuildScene = (envId: string) => {
    let cached = sceneCache.get(envId);
    if (cached) return cached;
    const spec = getSceneSpecV3(envId);
    const built = buildSceneV3(spec, { seed: 245, timeOfDay: 'day', enableShadows: false });
    tagSceneMeshesForIdMask(built.root);
    const obstacles = collectSceneCameraObstacles(built.root);
    const aabbs = extractScenePropAABBs(spec);

    const marks: Record<string, readonly [number, number, number]> = {};
    for (const m of spec.stageMarks) {
      marks[m.id] = [m.pos[0], m.posY ?? 0, m.pos[1]];
    }
    const seatTargets = resolveSceneSeatTargets(spec);
    const centerRef = marks.center ?? Object.values(marks)[0] ?? ([0, 0, 0] as const);
    if (!marks.center) marks.center = centerRef;
    if (!marks.partner) marks.partner = [centerRef[0] + 1.25, 0, centerRef[2] + 0.15];
    if (seatTargets.chair_spot) {
      marks.chair_spot = seatTargets.chair_spot.pos;
      if (!marks.chair_approach && seatTargets.chair_spot.approachPos) {
        marks.chair_approach = seatTargets.chair_spot.approachPos;
      }
    }
    if (!marks.door_front) marks.door_front = [centerRef[0] + 0.85, 0, centerRef[2] - 0.85];

    const propScenePositions: Record<string, readonly [number, number, number]> = {};
    for (const sp of spec.props) {
      const propH = sp.dimsM ? Math.max(0.16, sp.dimsM[1] * 0.75) : 0.42;
      if (sp.id) {
        if (!marks[sp.id]) marks[sp.id] = [sp.posM[0], sp.posM[1], sp.posM[2]];
        propScenePositions[sp.id] = [sp.posM[0], sp.posM[1] + propH, sp.posM[2]];
      }
      if (sp.meshKind) {
        if (!marks[sp.meshKind]) marks[sp.meshKind] = [sp.posM[0], sp.posM[1], sp.posM[2]];
        if (!propScenePositions[sp.meshKind]) {
          propScenePositions[sp.meshKind] = [sp.posM[0], sp.posM[1] + propH, sp.posM[2]];
        }
      }
    }

    cached = { built, obstacles, aabbs, stageMarks: marks, seatTargets, propScenePositions };
    sceneCache.set(envId, cached);
    return cached;
  };

  const getOrBuildActor = (charId: string): Actor3DRig => {
    let rig = actorCache.get(charId);
    if (rig) return rig;
    rig = new Actor3DRig({
      characterId: charId,
      outfitId: 'default',
      variant: 'standard',
      qualityTier: 'low',
    });
    tagActorMeshesForIdMask(rig.root, charId);
    actorCache.set(charId, rig);
    return rig;
  };

  const compiledTimeline = compileEpisodeTimeline(plan, { aspect });
  const controller = new CinematicCameraController({ pureDeterministic: true });
  const directController = new CinematicCameraController({ pureDeterministic: true });
  const camera = new THREE.PerspectiveCamera(42, aspect === '9x16' ? 9 / 16 : 16 / 9, 0.08, 120);
  const directCamera = new THREE.PerspectiveCamera(42, aspect === '9x16' ? 9 / 16 : 16 / 9, 0.08, 120);

  const frameRecords: ProbeFrameRecord[] = [];
  const camSamples: CameraFrameSample[] = [];
  const diagramAudits: DiagramTextAuditResult[] = [];
  const auditedDiagramShots = new Set<string>();
  const contactTiles: { rgba: Uint8Array; width: number; height: number }[] = [];

  let springVsDirectMaxDeltaM = 0;

  // Track actor positions/postures across consecutive shots in same scene for R3/R4
  interface ActorShotEnd {
    readonly env: string;
    readonly pos: readonly [number, number, number];
    readonly seated: boolean;
    readonly lying: boolean;
  }
  const lastActorStateByScene = new Map<string, ActorShotEnd>();
  let speakerJumpToCenterCount = 0;
  let postureResetTeleportCount = 0;
  let maxTeleportM = 0;

  // Evaluate every shot cleanly
  for (let sIdx = 0; sIdx < plan.shots.length; sIdx++) {
    const shot = plan.shots[sIdx]!;
    const sceneEntry = getOrBuildScene(shot.env);
    const { built, obstacles, aabbs, stageMarks, seatTargets, propScenePositions } = sceneEntry;
    const defaultCenter = stageMarks.center ?? ([0, 0, 0] as const);
    const partnerMark = stageMarks.partner ?? ([defaultCenter[0] + 1.25, 0, defaultCenter[2] + 0.15] as const);

    const spec = built.spec;
    const hw = spec.dimsReal.w * 0.5 - 0.35;
    const hd = spec.dimsReal.d * 0.5 - 0.35;
    const roomBounds = {
      minX: -hw,
      maxX: hw,
      minY: 0.42,
      maxY: Math.max(2.6, spec.dimsReal.h - 0.25),
      minZ: -hd,
      maxZ: hd,
    };

    const primaryActor = getOrBuildActor(shot.speaker);
    const hasPartner = Boolean(shot.partner && shot.partner !== shot.speaker);
    const partnerActor = hasPartner ? getOrBuildActor(shot.partner!) : null;
    const extrasActors = (shot.extras ?? [])
      .filter((id) => id !== shot.speaker && id !== shot.partner)
      .map((id) => getOrBuildActor(id));

    // Audit diagram text layout once per shot that carries a @diagram (both mobile/preview & 1080p export)
    if (shot.diagram && !auditedDiagramShots.has(shot.shot_id)) {
      auditedDiagramShots.add(shot.shot_id);
      const exportW = aspect === '9x16' ? 1080 : 1920;
      const exportH = aspect === '9x16' ? 1920 : 1080;
      const previewW = aspect === '9x16' ? 540 : 960;
      const previewH = aspect === '9x16' ? 960 : 540;
      diagramAudits.push(
        auditDiagramTextLayout({
          diagram: shot.diagram,
          width: previewW,
          height: previewH,
          isPortrait: aspect === '9x16',
          elapsedSec: 1.4,
          loadedMaxFontWeight: 700,
        }),
        auditDiagramTextLayout({
          diagram: shot.diagram,
          width: exportW,
          height: exportH,
          isPortrait: aspect === '9x16',
          elapsedSec: 1.4,
          loadedMaxFontWeight: 700,
        })
      );
    }

    const startF = shot.time.start_frame;
    const endF = Math.max(startF + 1, shot.time.end_frame);
    const midF = Math.floor((startF + endF) * 0.5);
    const totalShotFrames = endF - startF;

    // Sample frames sequentially through the shot (always include start, mid, end-1)
    const framesToSample = new Set<number>([startF, midF, endF - 1]);
    for (let f = startF; f < endF; f += sampleStep) framesToSample.add(f);
    const sortedFrames = [...framesToSample].sort((a, b) => a - b);

    let lastPosThisShot: readonly [number, number, number] = defaultCenter;
    let lastSitThisShot = 0;
    let lastLieThisShot = 0;
    let lastPartnerPosThisShot: readonly [number, number, number] = partnerMark;
    let lastPartnerSitThisShot = 0;
    let lastPartnerLieThisShot = 0;

    for (const f of sortedFrames) {
      const evaluated = evaluateCompiledTimeline(compiledTimeline, f);
      const shotLocalFrame = evaluated.shotLocalFrame;
      const worldFrame = evaluated.worldFrame;
      const shotStartWorldFrame = evaluated.shotStartWorldFrame;
      const primaryWorld = worldFrame.actors[shot.speaker];
      const shotStartPrimaryWorld = shotStartWorldFrame.actors[shot.speaker];
      const partnerWorld = hasPartner && shot.partner ? worldFrame.actors[shot.partner] : undefined;
      const shotStartPartnerWorld =
        hasPartner && shot.partner ? shotStartWorldFrame.actors[shot.partner] : undefined;

      // Grounded scene prop positions from WorldTimeline (zero hardcoded Y=0.72)
      const framePropPositions: Record<string, readonly [number, number, number]> = {
        ...propScenePositions,
      };
      for (const [pid, pf] of Object.entries(worldFrame.props)) {
        framePropPositions[pid] = pf.pos;
      }

      // Layer arm IK / micro-gesture details anchored at true persistent WorldTimeline start pose
      const hasActSteps = Boolean(shot.act && shot.act.length > 0);
      const interactionEval = hasActSteps
        ? evaluateDeterministicStageInteraction({
            frame: f,
            shotStartFrame: startF,
            shotEndFrame: endF,
            steps: shot.act!,
            stageMarks,
            propScenePositions: framePropPositions,
            seatTargets,
            initialPos: shotStartPrimaryWorld
              ? [shotStartPrimaryWorld.pos[0], shotStartPrimaryWorld.pos[1], shotStartPrimaryWorld.pos[2]]
              : [defaultCenter[0], 0, defaultCenter[2]],
            initialYaw: shotStartPrimaryWorld ? shotStartPrimaryWorld.yawRad : hasPartner ? 0.32 : 0,
            partnerPos: shotStartPartnerWorld
              ? [shotStartPartnerWorld.pos[0], shotStartPartnerWorld.pos[1], shotStartPartnerWorld.pos[2]]
              : hasPartner
                ? [partnerMark[0], 0, partnerMark[2]]
                : undefined,
          })
        : null;
      const interactionState = interactionEval?.current ?? null;

      // Single source of truth for speaker world transform & posture (WorldTimeline GĐ2)
      if (primaryWorld) {
        primaryActor.root.position.set(primaryWorld.pos[0], primaryWorld.pos[1], primaryWorld.pos[2]);
        primaryActor.root.rotation.set(0, primaryWorld.yawRad, 0);
      } else if (interactionState) {
        primaryActor.root.position.copy(interactionState.actorPosition);
        primaryActor.root.rotation.set(0, interactionState.actorYaw, 0);
      } else {
        primaryActor.root.position.set(defaultCenter[0], 0, defaultCenter[2]);
        primaryActor.root.rotation.set(0, hasPartner ? 0.32 : 0, 0);
      }

      const effectiveHeldPropId =
        primaryWorld?.rightHandPropId ??
        primaryWorld?.leftHandPropId ??
        (interactionState ? interactionState.holdingPropId : shot.holding_prop);

      const pose = evaluateActionPose(shot.action, f, {
        fps,
        mood: shot.mood,
        characterId: primaryActor.characterId,
        isTalking: true,
        hasProp: Boolean(effectiveHeldPropId),
      });

      const sitBlend = primaryWorld ? primaryWorld.sitBlend : (interactionState?.sitBlend ?? (shot.action === 'sit' ? 1 : 0));
      const lieBlend = primaryWorld ? primaryWorld.lieBlend : (interactionState?.lieBlend ?? 0);

      primaryActor.applyPose(pose, {
        frame: f,
        fps,
        mood: shot.mood,
        interactionLayer: {
          sitBlend,
          lieBlend,
          lieMode: primaryWorld?.lieMode ?? interactionState?.lieMode ?? 'supine',
          kneelBlend: interactionState?.kneelBlend ?? 0,
          crouchBlend: interactionState?.crouchBlend ?? 0,
          seatHeightNative: primaryWorld?.seatSurfaceY ?? interactionState?.seatHeightWorldY ?? null,
          bedSurfaceNative: primaryWorld?.bedSurfaceY ?? interactionState?.bedSurfaceWorldY ?? null,
          blanketCoverage01: primaryWorld?.blanketCoverage01 ?? interactionState?.blanketCoverage01 ?? 0,
          sleepBreathPhase: primaryWorld?.sleepBreathPhase ?? 0,
          torsoLeanX: interactionState?.torsoLeanX ?? 0,
          torsoYawY: interactionState?.torsoYawY ?? 0,
          walkWeight: primaryWorld
            ? primaryWorld.walkSpeedMps > 0.05
              ? 1
              : 0
            : (interactionState?.walkWeight ?? 0),
          walkPhaseRad: primaryWorld ? primaryWorld.walkCyclePhase : (interactionState?.walkPhaseRad ?? 0),
        },
      });
      primaryActor.updateFaceExpression(shot.mood, false, 0, {
        frame: f,
        eyesClosed: primaryWorld?.eyesClosed ?? interactionState?.eyesClosed ?? false,
      });
      primaryActor.root.updateMatrixWorld(true);

      // Partner evaluated from WorldTimeline (persistent position, yaw, posture, blanket & eyelids!)
      if (partnerActor) {
        if (partnerWorld) {
          partnerActor.root.position.set(partnerWorld.pos[0], partnerWorld.pos[1], partnerWorld.pos[2]);
          partnerActor.root.rotation.set(0, partnerWorld.yawRad, 0);
        } else {
          partnerActor.root.position.set(partnerMark[0], 0, partnerMark[2]);
          const pYaw = Math.atan2(
            primaryActor.root.position.x - partnerMark[0],
            primaryActor.root.position.z - partnerMark[2]
          );
          partnerActor.root.rotation.set(0, pYaw, 0);
        }
        partnerActor.applyPose(
          evaluateActionPose('idle', f, {
            fps,
            mood: shot.mood,
            characterId: partnerActor.characterId,
            isTalking: false,
            hasProp: Boolean(partnerWorld?.rightHandPropId || partnerWorld?.leftHandPropId),
          }),
          {
            frame: f,
            fps,
            mood: shot.mood,
            interactionLayer: partnerWorld
              ? {
                  sitBlend: partnerWorld.sitBlend,
                  lieBlend: partnerWorld.lieBlend,
                  lieMode: partnerWorld.lieMode,
                  seatHeightNative: partnerWorld.seatSurfaceY,
                  bedSurfaceNative: partnerWorld.bedSurfaceY,
                  blanketCoverage01: partnerWorld.blanketCoverage01,
                  sleepBreathPhase: partnerWorld.sleepBreathPhase,
                  walkWeight: partnerWorld.walkSpeedMps > 0.05 ? 1 : 0,
                  walkPhaseRad: partnerWorld.walkCyclePhase,
                }
              : undefined,
          }
        );
        partnerActor.updateFaceExpression(shot.mood, false, 0, {
          frame: f,
          eyesClosed: partnerWorld?.eyesClosed ?? false,
        });
        partnerActor.root.updateMatrixWorld(true);
      }

      // Extras evaluated from WorldTimeline (persistent seat/position/posture!)
      extrasActors.forEach((ex, ei) => {
        const exWorld = worldFrame.actors[ex.characterId];
        if (exWorld) {
          ex.root.position.set(exWorld.pos[0], exWorld.pos[1], exWorld.pos[2]);
          ex.root.rotation.set(0, exWorld.yawRad, 0);
        } else {
          const offsetX = (ei % 2 === 0 ? -1 : 1) * (1.15 + Math.floor(ei / 2) * 0.65);
          ex.root.position.set(defaultCenter[0] + offsetX, 0, defaultCenter[2] - 0.55);
          ex.root.rotation.set(0, 0, 0);
        }
        ex.applyPose(
          evaluateActionPose('idle', f, {
            fps,
            mood: shot.mood,
            characterId: ex.characterId,
            isTalking: false,
            hasProp: Boolean(exWorld?.rightHandPropId || exWorld?.leftHandPropId),
          }),
          {
            frame: f,
            fps,
            mood: shot.mood,
            interactionLayer: exWorld
              ? {
                  sitBlend: exWorld.sitBlend,
                  lieBlend: exWorld.lieBlend,
                  lieMode: exWorld.lieMode,
                  seatHeightNative: exWorld.seatSurfaceY,
                  bedSurfaceNative: exWorld.bedSurfaceY,
                  blanketCoverage01: exWorld.blanketCoverage01,
                  sleepBreathPhase: exWorld.sleepBreathPhase,
                  walkWeight: exWorld.walkSpeedMps > 0.05 ? 1 : 0,
                  walkPhaseRad: exWorld.walkCyclePhase,
                }
              : undefined,
          }
        );
        ex.updateFaceExpression(shot.mood, false, 0, {
          frame: f,
          eyesClosed: exWorld?.eyesClosed ?? false,
        });
        ex.root.updateMatrixWorld(true);
      });

      // GĐ3 §3.4 Posture-aware anatomical anchors & §3.2 ALL other actor capsules (partner + extras)
      const standingHeightM = Math.max(1.35, primaryActor.getStandingHeadTopHeightMeters());
      const headRadiusM = primaryActor.getHeadRadiusMeters();
      const subjectFeetWorld: [number, number, number] = [
        primaryActor.root.position.x,
        primaryActor.root.position.y,
        primaryActor.root.position.z,
      ];
      const secondaryWorld: [number, number, number] | null = partnerActor
        ? [partnerActor.root.position.x, partnerActor.root.position.y, partnerActor.root.position.z]
        : null;

      const measuredPrimaryHead = new THREE.Vector3();
      primaryActor.headGroup.getWorldPosition(measuredPrimaryHead);
      const primaryAnchors = computeActorBodyAnchors({
        feetWorld: subjectFeetWorld,
        yawRad: primaryActor.root.rotation.y,
        standingHeightM,
        headRadiusM,
        sitBlend,
        lieBlend,
        lieMode: primaryWorld?.lieMode ?? interactionState?.lieMode ?? 'supine',
        seatSurfaceY: primaryWorld?.seatSurfaceY ?? interactionState?.seatHeightWorldY ?? null,
        bedSurfaceY: primaryWorld?.bedSurfaceY ?? interactionState?.bedSurfaceWorldY ?? null,
        measuredHeadCenterWorld: [measuredPrimaryHead.x, measuredPrimaryHead.y, measuredPrimaryHead.z],
        measuredHeadTopWorldY: measuredPrimaryHead.y + headRadiusM,
      });

      const buildCapsuleForRig = (
        rig: Actor3DRig,
        wState: typeof primaryWorld,
        isPartnerFlag: boolean
      ): CameraActorCapsule => {
        const mh = new THREE.Vector3();
        rig.headGroup.getWorldPosition(mh);
        const rH = Math.max(1.35, rig.getStandingHeadTopHeightMeters());
        const rR = rig.getHeadRadiusMeters();
        const anch = computeActorBodyAnchors({
          feetWorld: [rig.root.position.x, rig.root.position.y, rig.root.position.z],
          yawRad: rig.root.rotation.y,
          standingHeightM: rH,
          headRadiusM: rR,
          sitBlend: wState?.sitBlend ?? 0,
          lieBlend: wState?.lieBlend ?? 0,
          lieMode: wState?.lieMode ?? 'supine',
          seatSurfaceY: wState?.seatSurfaceY ?? null,
          bedSurfaceY: wState?.bedSurfaceY ?? null,
          measuredHeadCenterWorld: [mh.x, mh.y, mh.z],
          measuredHeadTopWorldY: mh.y + rR,
        });
        return {
          id: rig.characterId,
          feetWorld: anch.feetWorld,
          headWorld: anch.headCenterWorld,
          chestWorld: anch.chestWorld,
          headRadiusM: anch.headRadiusM,
          bodyRadiusM: anch.bodyRadiusM,
          yawRad: rig.root.rotation.y,
          posture: anch.posture,
          bodyType: rig.variant,
          isMoving: (wState?.walkSpeedMps ?? 0) > 0.05,
          isPartner: isPartnerFlag,
        };
      };

      // Deterministic world-snapshot capsule builder (zero dependency on live frame f -> 0.0000m determinism!)
      const buildSnapshotCapsule = (
        rig: Actor3DRig,
        wState: typeof primaryWorld,
        isPartnerFlag: boolean,
        fallbackPos: readonly [number, number, number]
      ): CameraActorCapsule => {
        const rH = Math.max(1.35, rig.getStandingHeadTopHeightMeters());
        const rR = rig.getHeadRadiusMeters();
        const pos = wState ? wState.pos : fallbackPos;
        const yaw = wState ? wState.yawRad : 0;
        const anch = computeActorBodyAnchors({
          feetWorld: pos,
          yawRad: yaw,
          standingHeightM: rH,
          headRadiusM: rR,
          sitBlend: wState?.sitBlend ?? 0,
          lieBlend: wState?.lieBlend ?? 0,
          lieMode: wState?.lieMode ?? 'supine',
          seatSurfaceY: wState?.seatSurfaceY ?? null,
          bedSurfaceY: wState?.bedSurfaceY ?? null,
        });
        return {
          id: rig.characterId,
          feetWorld: anch.feetWorld,
          headWorld: anch.headCenterWorld,
          chestWorld: anch.chestWorld,
          headRadiusM: anch.headRadiusM,
          bodyRadiusM: anch.bodyRadiusM,
          yawRad: yaw,
          posture: anch.posture,
          bodyType: rig.variant,
          isMoving: (wState?.walkSpeedMps ?? 0) > 0.05,
          isPartner: isPartnerFlag,
        };
      };

      const buildSnapshotOtherActors = (
        snap: typeof worldFrame
      ): CameraActorCapsule[] => {
        const list: CameraActorCapsule[] = [];
        if (partnerActor && shot.partner) {
          list.push(buildSnapshotCapsule(partnerActor, snap.actors[shot.partner], true, partnerMark));
        }
        for (const ex of extrasActors) {
          list.push(buildSnapshotCapsule(ex, snap.actors[ex.characterId], false, defaultCenter));
        }
        return list;
      };

      const shotMidWorldFrame = evaluated.shotMidWorldFrame;
      const shotEndWorldFrame = evaluated.shotEndWorldFrame;
      const shotMidPrimaryWorld = shotMidWorldFrame.actors[shot.speaker];
      const shotEndPrimaryWorld = shotEndWorldFrame.actors[shot.speaker];

      // Detect locomotion or posture transitions across the shot deterministically from compiled WorldTimeline
      const shotPrimaryMoveDist =
        shotStartPrimaryWorld && shotEndPrimaryWorld
          ? Math.hypot(
              shotEndPrimaryWorld.pos[0] - shotStartPrimaryWorld.pos[0],
              shotEndPrimaryWorld.pos[2] - shotStartPrimaryWorld.pos[2]
            )
          : 0;
      const shotTransitionsPosture = Boolean(
        shotStartPrimaryWorld &&
          shotEndPrimaryWorld &&
          ((shotStartPrimaryWorld.lieBlend < 0.45 && shotEndPrimaryWorld.lieBlend >= 0.45) ||
            (shotStartPrimaryWorld.sitBlend < 0.45 && shotEndPrimaryWorld.sitBlend >= 0.45) ||
            (shotStartPrimaryWorld.lieBlend >= 0.45 && shotEndPrimaryWorld.lieBlend < 0.45))
      );
      const isLocomotingShot = shotPrimaryMoveDist > 0.35;

      // Anchor posture-transition shots to destination posture (e.g. bed/sofa) and locomotion shots to midpoint
      const shotAnchorPrimaryWorld = shotTransitionsPosture
        ? (shotEndPrimaryWorld ?? shotMidPrimaryWorld ?? shotStartPrimaryWorld)
        : isLocomotingShot
          ? (shotMidPrimaryWorld ?? shotStartPrimaryWorld)
          : shotStartPrimaryWorld;
      const shotAnchorSnap = shotTransitionsPosture
        ? shotEndWorldFrame
        : isLocomotingShot
          ? shotMidWorldFrame
          : shotStartWorldFrame;
      const shotAnchorPartnerWorld =
        hasPartner && shot.partner ? shotAnchorSnap.actors[shot.partner] : undefined;

      const shotAnchorPrimaryAnchors = shotAnchorPrimaryWorld
        ? computeActorBodyAnchors({
            feetWorld: shotAnchorPrimaryWorld.pos,
            yawRad: shotAnchorPrimaryWorld.yawRad,
            standingHeightM,
            headRadiusM,
            sitBlend: shotAnchorPrimaryWorld.sitBlend,
            lieBlend: shotAnchorPrimaryWorld.lieBlend,
            lieMode: shotAnchorPrimaryWorld.lieMode,
            seatSurfaceY: shotAnchorPrimaryWorld.seatSurfaceY,
            bedSurfaceY: shotAnchorPrimaryWorld.bedSurfaceY,
          })
        : primaryAnchors;

      const shotAnchorOtherActors = buildSnapshotOtherActors(shotAnchorSnap);
      const shotMidOtherActors = buildSnapshotOtherActors(shotMidWorldFrame);
      const otherActors = buildSnapshotOtherActors(worldFrame);

      // Deterministic beat-start anchors for GĐ3 beat continuity (zero sequential-vs-direct drift!)
      const beatStartWorld = evaluated.beatStartWorldFrame;
      const beatStartPrimary = beatStartWorld.actors[shot.speaker];
      const beatStartPartner = hasPartner && shot.partner ? beatStartWorld.actors[shot.partner] : undefined;
      const beatAnchorPrimaryAnchors = beatStartPrimary
        ? computeActorBodyAnchors({
            feetWorld: beatStartPrimary.pos,
            yawRad: beatStartPrimary.yawRad,
            standingHeightM,
            headRadiusM,
            sitBlend: beatStartPrimary.sitBlend,
            lieBlend: beatStartPrimary.lieBlend,
            lieMode: beatStartPrimary.lieMode,
            seatSurfaceY: beatStartPrimary.seatSurfaceY,
            bedSurfaceY: beatStartPrimary.bedSurfaceY,
          })
        : shotAnchorPrimaryAnchors;
      const beatAnchorOtherActors = buildSnapshotOtherActors(beatStartWorld);

      // Smooth deterministic follow-tracking for walking/running shots (never loses speaker out of 9:16 frame!)
      const shouldTrackLocomotion = isLocomotingShot && !(shotEndPrimaryWorld && shotEndPrimaryWorld.lieBlend >= 0.45);
      const liveTrackWorld: readonly [number, number, number] | null =
        shouldTrackLocomotion && primaryWorld
          ? [primaryWorld.pos[0], primaryWorld.pos[1], primaryWorld.pos[2]]
          : null;
      const shotAnchorLiveTrackWorld: readonly [number, number, number] | null =
        shouldTrackLocomotion && shotAnchorPrimaryWorld
          ? [shotAnchorPrimaryWorld.pos[0], shotAnchorPrimaryWorld.pos[1], shotAnchorPrimaryWorld.pos[2]]
          : null;

      const camInput = {
        shotId: shot.shot_id,
        env: shot.env,
        aspect,
        intent: shot.camera_intent,
        speaker: shot.speaker,
        partner: hasPartner ? shot.partner : null,
        shotLocalFrame,
        shotTotalFrames: totalShotFrames,
        globalFrame: f,
        fps,
        subjectFeetWorld,
        shotAnchorFeetWorld: shotAnchorPrimaryWorld
          ? ([
              shotAnchorPrimaryWorld.pos[0],
              shotAnchorPrimaryWorld.pos[1],
              shotAnchorPrimaryWorld.pos[2],
            ] as const)
          : subjectFeetWorld,
        headTopWorldY: shotAnchorPrimaryAnchors.headTopWorld[1],
        headRadiusM,
        subjectYawRad: primaryActor.root.rotation.y,
        shotAnchorYawRad: shotAnchorPrimaryWorld
          ? shotAnchorPrimaryWorld.yawRad
          : primaryActor.root.rotation.y,
        secondarySubjectWorld: secondaryWorld,
        shotAnchorSecondaryWorld: shotAnchorPartnerWorld
          ? ([shotAnchorPartnerWorld.pos[0], shotAnchorPartnerWorld.pos[1], shotAnchorPartnerWorld.pos[2]] as const)
          : secondaryWorld,
        primaryAnchors,
        shotAnchorPrimaryAnchors,
        otherActors,
        shotAnchorOtherActors,
        shotMidOtherActors,
        liveTrackWorld,
        shotAnchorLiveTrackWorld,
        primaryBodyType: primaryActor.variant,
        primaryIsMoving: isLocomotingShot,
        cameraBeat: evaluated.cameraBeat,
        beatAnchorFeetWorld: beatStartPrimary ? beatStartPrimary.pos : shotAnchorPrimaryAnchors.feetWorld,
        beatAnchorYawRad: beatStartPrimary ? beatStartPrimary.yawRad : (shotAnchorPrimaryWorld?.yawRad ?? primaryActor.root.rotation.y),
        beatAnchorSecondaryWorld: beatStartPartner ? beatStartPartner.pos : (shotAnchorPartnerWorld?.pos ?? secondaryWorld),
        beatAnchorPrimaryAnchors,
        beatAnchorOtherActors,
        previousShotDescriptor: evaluated.previousShotDescriptor,
        actorCount: 1 + (hasPartner ? 1 : 0) + extrasActors.length,
        roomBounds,
        clampCamVolume: spec.camVolume.length > 0 ? (pos: readonly [number, number, number]) => clampToCamVolume(spec, pos) : null,
        cameraParams: shot.camera_params ?? null,
        furnitureMeshes: obstacles.furnitureMeshes,
        wallMeshes: obstacles.wallMeshes,
      };

      const camEval = controller.evaluateAndApply(camera, camInput);
      primaryActor.headGroup.visible = !camEval.hideViewerHead;
      // GĐ3 §3.3 Foreground torso/shoulder lock during valid 16:9 OTS
      if (camEval.lockForegroundActorId && partnerActor && partnerActor.characterId === camEval.lockForegroundActorId) {
        partnerActor.torsoGroup.rotation.y = 0;
        partnerActor.torsoGroup.rotation.z = 0;
        partnerActor.root.updateMatrixWorld(true);
      }

      // Direct random-access check on midpoint frame (R9: stateful spring vs stateless jump!)
      if (f === midF) {
        directController.reset();
        directController.evaluateAndApply(directCamera, camInput);
        const delta = camera.position.distanceTo(directCamera.position);
        if (delta > springVsDirectMaxDeltaM) springVsDirectMaxDeltaM = delta;
      }

      built.setCutawayWalls(camEval.blockingWalls as Parameters<BuiltSceneV3['setCutawayWalls']>[0]);

      // Compute world pelvis Y & foot min Y from real Actor3DRig transform
      const pelvisWorld = new THREE.Vector3();
      primaryActor.pelvisGroup.getWorldPosition(pelvisWorld);
      const actorBox = new THREE.Box3().setFromObject(primaryActor.root);
      const footMinWorldY = Number.isFinite(actorBox.min.y) ? actorBox.min.y : 0;

      // Active non-held props grounded on real surfaces from WorldTimeline (R7 check)
      const activeSceneProps: Record<string, readonly [number, number, number]> = {};
      for (const [pid, pf] of Object.entries(worldFrame.props)) {
        if (pf.visible && !pf.heldByActorId) {
          activeSceneProps[pid] = pf.pos;
        }
      }

      const contacts = measureFrameContacts({
        actorWorldPos: subjectFeetWorld,
        pelvisWorldY: pelvisWorld.y,
        footMinWorldY,
        sitBlend,
        lieBlend,
        propAABBs: aabbs,
        scenePropsWorld: activeSceneProps,
        heldPropId: effectiveHeldPropId,
      });

      // Check R3/R4 on shot's first frame (compare against previous shot in SAME scene!)
      if (f === startF) {
        const prevPrimary = lastActorStateByScene.get(shot.speaker);
        if (prevPrimary && prevPrimary.env === shot.env) {
          const jumpDist = Math.hypot(
            subjectFeetWorld[0] - prevPrimary.pos[0],
            subjectFeetWorld[2] - prevPrimary.pos[2]
          );
          if (jumpDist > maxTeleportM) maxTeleportM = jumpDist;
          const prevCenterDist = Math.hypot(
            prevPrimary.pos[0] - defaultCenter[0],
            prevPrimary.pos[2] - defaultCenter[2]
          );
          const curCenterDist = Math.hypot(
            subjectFeetWorld[0] - defaultCenter[0],
            subjectFeetWorld[2] - defaultCenter[2]
          );
          if (jumpDist > 0.35 && curCenterDist < 0.2 && prevCenterDist > 0.35) {
            speakerJumpToCenterCount++;
          }
          // Posture loss: was seated or lying at end of previous shot, instantly standing without stand_up/get_off/walk!
          const hasDeliberateExit = Boolean(
            shot.act?.some((st) =>
              st.verb === 'stand_up' ||
              st.verb === 'get_off' ||
              st.verb === 'dismount' ||
              st.verb === 'walk_to' ||
              st.verb === 'run_to'
            )
          );
          if (prevPrimary.seated && sitBlend < 0.3 && !hasDeliberateExit) {
            postureResetTeleportCount++;
          }
          if (prevPrimary.lying && lieBlend < 0.3 && !hasDeliberateExit) {
            postureResetTeleportCount++;
          }
        }
        // Also check partner jump/posture continuity against real partner transform!
        if (partnerActor && shot.partner) {
          const prevPartner = lastActorStateByScene.get(shot.partner);
          if (prevPartner && prevPartner.env === shot.env) {
            const pJump = Math.hypot(
              partnerActor.root.position.x - prevPartner.pos[0],
              partnerActor.root.position.z - prevPartner.pos[2]
            );
            if (pJump > maxTeleportM) maxTeleportM = pJump;
            if (pJump > 0.35) speakerJumpToCenterCount++;
            const curPartnerSit = partnerWorld?.sitBlend ?? 0;
            const curPartnerLie = partnerWorld?.lieBlend ?? 0;
            if (prevPartner.seated && curPartnerSit < 0.3) postureResetTeleportCount++;
            if (prevPartner.lying && curPartnerLie < 0.3) postureResetTeleportCount++;
          }
        }
      }

      // Perform dual-pass RGB + ID-mask rasterization on midpoint frame of EVERY shot
      let occlusion: ProbeFrameRecord['occlusion'];
      if (f === midF) {
        const probeScene = new THREE.Group();
        probeScene.add(built.root);
        probeScene.add(primaryActor.root);
        if (partnerActor) probeScene.add(partnerActor.root);
        for (const ex of extrasActors) probeScene.add(ex.root);
        probeScene.updateMatrixWorld(true);

        const idAnalysis = analyzeIdMaskOcclusion({
          sceneRoot: probeScene,
          primaryActorRoot: primaryActor.root,
          primaryActorId: shot.speaker,
          camera,
          width: tileW,
          height: tileH,
          clearColorHex: '#181512',
        });

        occlusion = {
          subjectHeightFrac: idAnalysis.subjectHeightFrac,
          faceOcclusionPct: idAnalysis.faceOcclusionPct,
          faceOccludedByActorPct: idAnalysis.faceOccludedByActorPct,
          foregroundMaxAreaPct: idAnalysis.foregroundMaxAreaPct,
          foregroundMaxEdgeIntrusionFrac: idAnalysis.foregroundMaxEdgeIntrusionFrac,
          foregroundCloserThanPrimary: idAnalysis.foregroundCloserThanPrimary,
        };

        if (writeArtifacts) {
          contactTiles.push({ rgba: idAnalysis.fullRaster.rgba, width: tileW, height: tileH });
          contactTiles.push({ rgba: idAnalysis.idMaskRgba, width: tileW, height: tileH });
        }

        // Detach without disposing cached objects
        probeScene.remove(built.root);
        probeScene.remove(primaryActor.root);
        if (partnerActor) probeScene.remove(partnerActor.root);
        for (const ex of extrasActors) probeScene.remove(ex.root);
      }

      const camPos: [number, number, number] = [
        Number(camera.position.x.toFixed(4)),
        Number(camera.position.y.toFixed(4)),
        Number(camera.position.z.toFixed(4)),
      ];
      const camTarget: [number, number, number] = [
        Number(camEval.target[0].toFixed(4)),
        Number(camEval.target[1].toFixed(4)),
        Number(camEval.target[2].toFixed(4)),
      ];

      camSamples.push({
        frame: f,
        shotId: shot.shot_id,
        env: shot.env,
        speaker: shot.speaker,
        intent: shot.camera_intent,
        pos: camPos,
        target: camTarget,
        fovDeg: camera.fov,
      });

      frameRecords.push({
        frame: f,
        shotId: shot.shot_id,
        env: shot.env,
        speaker: shot.speaker,
        partner: hasPartner ? shot.partner : null,
        intent: shot.camera_intent,
        framing: shot.camera_params?.framing ?? null,
        cameraPos: camPos,
        cameraTarget: camTarget,
        fovDeg: Number(camera.fov.toFixed(2)),
        speakerPos: subjectFeetWorld,
        speakerYawRad: Number(primaryActor.root.rotation.y.toFixed(3)),
        sitBlend: Number(sitBlend.toFixed(3)),
        lieBlend: Number(lieBlend.toFixed(3)),
        pelvisWorldY: Number(pelvisWorld.y.toFixed(3)),
        contacts,
        occlusion,
      });

      lastPosThisShot = subjectFeetWorld;
      lastSitThisShot = sitBlend;
      lastLieThisShot = lieBlend;
      if (partnerActor) {
        lastPartnerPosThisShot = [
          partnerActor.root.position.x,
          partnerActor.root.position.y,
          partnerActor.root.position.z,
        ];
        lastPartnerSitThisShot = partnerWorld?.sitBlend ?? 0;
        lastPartnerLieThisShot = partnerWorld?.lieBlend ?? 0;
      }
    }

    // Record end-of-shot actor state for continuity tracking into next shot
    lastActorStateByScene.set(shot.speaker, {
      env: shot.env,
      pos: lastPosThisShot,
      seated: lastSitThisShot >= 0.5,
      lying: lastLieThisShot >= 0.5,
    });
    if (partnerActor && shot.partner) {
      lastActorStateByScene.set(shot.partner, {
        env: shot.env,
        pos: lastPartnerPosThisShot,
        seated: lastPartnerSitThisShot >= 0.5,
        lying: lastPartnerLieThisShot >= 0.5,
      });
    }
  }

  // Cleanup cached scene GPU resources
  for (const s of sceneCache.values()) s.built.dispose();

  const cameraDynamics = analyzeCameraDynamics(camSamples, fps, springVsDirectMaxDeltaM);

  // Aggregate GĐ0 diagnostic metrics (must turn RED when known bugs exist!)
  const sitInAirFrames = frameRecords.filter((r) => r.contacts.sitInAir).length;
  const maxButtGap = frameRecords.reduce(
    (m, r) => (r.contacts.buttSeatGapM !== null ? Math.max(m, r.contacts.buttSeatGapM) : m),
    0
  );
  const maxLieBedPen = frameRecords.reduce(
    (m, r) => Math.max(m, r.contacts.lieBedPenetrationM),
    0
  );
  const floatingPropCount = frameRecords.reduce(
    (m, r) => Math.max(m, r.contacts.floatingProps.length),
    0
  );
  const maxFurniturePen = frameRecords.reduce(
    (m, r) => Math.max(m, r.contacts.furniturePenetrationM),
    0
  );
  const otsRecords = frameRecords.filter((r) => r.intent === 'ots' && r.occlusion);
  const maxOtsFgAreaPct = otsRecords.reduce(
    (m, r) => Math.max(m, r.occlusion?.foregroundMaxAreaPct ?? 0),
    0
  );
  const maxFaceOccPct = frameRecords.reduce(
    (m, r) => Math.max(m, r.occlusion?.faceOcclusionPct ?? 0),
    0
  );
  const diagramOverflowOrTrunc = diagramAudits.reduce(
    (s, d) => s + d.overflowCount + d.truncatedCount + d.overlapCount,
    0
  );
  const diagramUnloadedWeights = diagramAudits.reduce((s, d) => s + d.unloadedWeightCount, 0);
  const diagramUnboundedCalls = diagramAudits.reduce((s, d) => s + d.unboundedFillTextCount, 0);

  const metrics: MetricResult[] = [
    {
      code: 'M_SPEAKER_CONTINUITY',
      diagnosisRef: 'R3/R4',
      status:
        speakerJumpToCenterCount === 0 && postureResetTeleportCount === 0 && maxTeleportM <= 0.35
          ? 'PASS'
          : 'FAIL',
      value: Number(maxTeleportM.toFixed(3)),
      threshold: '0 jumps/posture-resets, <= 0.35m',
      details: `jumps=${speakerJumpToCenterCount}, postureResets=${postureResetTeleportCount}, maxTeleport=${maxTeleportM.toFixed(2)}m, maxFurnPen=${maxFurniturePen.toFixed(2)}m`,
    },
    {
      code: 'M_SIT_CONTACT',
      diagnosisRef: 'R5/R6',
      status: sitInAirFrames === 0 && maxButtGap <= 0.05 ? 'PASS' : 'FAIL',
      value: Number(maxButtGap.toFixed(3)),
      threshold: '0 sitInAir, buttSeatGap <= 0.05m',
      details: `sitInAirFrames=${sitInAirFrames}, maxButtSeatGap=${maxButtGap.toFixed(3)}m`,
    },
    {
      code: 'M_PROP_SUPPORT',
      diagnosisRef: 'R7',
      status: floatingPropCount === 0 ? 'PASS' : 'FAIL',
      value: floatingPropCount,
      threshold: '0 floating unsupported props',
      details: `maxFloatingPropsInFrame=${floatingPropCount}`,
    },
    {
      code: 'M_CAMERA_CADENCE',
      diagnosisRef: 'R8/R9',
      status:
        cameraDynamics.stopStartBoundaryCount === 0 &&
        cameraDynamics.springVsDirectMaxDeltaM <= 0.005
          ? 'PASS'
          : 'FAIL',
      value: cameraDynamics.stopStartBoundaryCount,
      threshold: '0 stop-start resets, springDelta <= 0.005m',
      details: `stopStart=${cameraDynamics.stopStartBoundaryCount}, microDriftShots=${cameraDynamics.staticOrMicroDriftShots}/${plan.shots.length}, avgDisp=${cameraDynamics.avgShotDisplacementM}m, springDelta=${cameraDynamics.springVsDirectMaxDeltaM}m`,
    },
    {
      code: 'M_TEXT_LAYOUT',
      diagnosisRef: 'R13/R14',
      status: diagramOverflowOrTrunc === 0 && diagramUnloadedWeights === 0 ? 'PASS' : 'FAIL',
      value: diagramOverflowOrTrunc + diagramUnloadedWeights,
      threshold: '0 overflow/trunc/overlap, 0 unloaded font weights',
      details: `diagrams=${diagramAudits.length}, overflowOrTruncOrOverlap=${diagramOverflowOrTrunc}, unloadedFontWeights=${diagramUnloadedWeights}, unboundedFillText=${diagramUnboundedCalls}`,
    },
    {
      code: 'M_IDMASK_OCCLUSION',
      diagnosisRef: 'R18/R24',
      status:
        maxFaceOccPct <= 10 &&
        (aspect === '9x16' ? maxOtsFgAreaPct <= 15 : maxOtsFgAreaPct <= 20)
          ? 'PASS'
          : 'FAIL',
      value: Number(Math.max(maxOtsFgAreaPct, maxFaceOccPct).toFixed(2)),
      threshold: aspect === '9x16' ? 'faceOcc <= 10%, otsFgArea <= 15%' : 'faceOcc <= 10%, otsFgArea <= 20%',
      details: `maxFaceOcc=${maxFaceOccPct.toFixed(1)}%, maxOtsFgArea=${maxOtsFgAreaPct.toFixed(1)}% (otsFrames=${otsRecords.length})`,
    },
    {
      code: 'M_LIE_BED_CONTACT',
      diagnosisRef: 'R19',
      status: maxLieBedPen <= 0.02 ? 'PASS' : 'FAIL',
      value: Number(maxLieBedPen.toFixed(3)),
      threshold: 'lieBedPenetration <= 0.02m',
      details: `maxLieBedPenetration=${maxLieBedPen.toFixed(3)}m`,
    },
  ];

  let contactSheetPath: string | null = null;
  if (writeArtifacts && contactTiles.length > 0) {
    fs.mkdirSync(outDir, { recursive: true });
    const sheet = composeContactSheet(contactTiles, 4);
    const png = encodeRgbaToPng(sheet.rgba, sheet.width, sheet.height);
    const file = path.join(outDir, `probe_${entry.slug}_${aspect}.png`);
    fs.writeFileSync(file, png);
    contactSheetPath = path.relative(process.cwd(), file);
  }

  return {
    slug: entry.slug,
    split: entry.split,
    aspect,
    totalShots: plan.shots.length,
    totalFrames: plan.total_frames,
    fps,
    frameRecords,
    cameraDynamics,
    diagramAudits,
    metrics,
    contactSheetPath,
  };
}

export interface RandomFrameDeterminismSample {
  readonly frame: number;
  readonly shotId: string;
  readonly cameraDeltaM: number;
  readonly targetDeltaM: number;
  readonly fovDeltaDeg: number;
  readonly actorPosDeltaM: number;
  readonly actorYawDeltaRad: number;
  readonly differingRgbaBytes: number;
}

export interface DirectVsSequentialReport {
  readonly slug: string;
  readonly aspect: AspectMode;
  readonly testedFrames: number;
  readonly maxCameraDeltaM: number;
  readonly maxTargetDeltaM: number;
  readonly maxFovDeltaDeg: number;
  readonly maxActorPosDeltaM: number;
  readonly maxActorYawDeltaRad: number;
  readonly maxDifferingRgbaBytes: number;
  readonly samples: readonly RandomFrameDeterminismSample[];
}

/**
 * GĐ1 determinism gate: evaluates an episode sequentially frame-by-frame, then
 * jumps directly (in pseudo-random order with fresh pure controllers) to `sampleFrames`
 * and asserts exact 0.000m transform delta AND bit-for-bit identical rasterized pixels.
 */
export function verifyDirectVsSequentialFrames(params: {
  entry: BenchmarkEntry;
  aspect: AspectMode;
  sampleFrames: readonly number[];
  rasterSize?: { width: number; height: number };
}): DirectVsSequentialReport {
  const { entry, aspect, sampleFrames } = params;
  const width = params.rasterSize?.width ?? (aspect === '9x16' ? 72 : 112);
  const height = params.rasterSize?.height ?? (aspect === '9x16' ? 128 : 63);

  const ctx = loadPipelineContext();
  const md = loadBenchmarkMarkdown(entry);
  const parsed = parseAndValidateScript(md, ctx.manifest, ctx.supportedTags, ctx.validationOptions);
  if (!parsed.script) {
    throw new Error(`Failed to parse benchmark ${entry.slug}`);
  }
  const timings = generateDeterministicTimings(parsed.script);
  const plan: ShotPlan =
    aspect === '9x16'
      ? (buildShortShotPlans(parsed.script, timings, ctx.manifest)[0] ??
        buildFullShotPlan(parsed.script, timings, ctx.manifest))
      : buildFullShotPlan(parsed.script, timings, ctx.manifest);
  const compiled = compileEpisodeTimeline(plan, { aspect });

  const sceneCache = new Map<
    string,
    {
      built: BuiltSceneV3;
      obstacles: SceneCameraObstacles;
      stageMarks: Record<string, readonly [number, number, number]>;
      seatTargets: ReturnType<typeof resolveSceneSeatTargets>;
      propScenePositions: Record<string, readonly [number, number, number]>;
    }
  >();
  const actorCache = new Map<string, Actor3DRig>();

  const getScene = (envId: string) => {
    let cached = sceneCache.get(envId);
    if (cached) return cached;
    const spec = getSceneSpecV3(envId);
    const built = buildSceneV3(spec, { seed: 245, timeOfDay: 'day', enableShadows: false });
    const obstacles = collectSceneCameraObstacles(built.root);
    const marks: Record<string, readonly [number, number, number]> = {};
    for (const m of spec.stageMarks) marks[m.id] = [m.pos[0], m.posY ?? 0, m.pos[1]];
    const seatTargets = resolveSceneSeatTargets(spec);
    const centerRef = marks.center ?? Object.values(marks)[0] ?? ([0, 0, 0] as const);
    if (!marks.center) marks.center = centerRef;
    if (!marks.partner) marks.partner = [centerRef[0] + 1.25, 0, centerRef[2] + 0.15];
    if (seatTargets.chair_spot) {
      marks.chair_spot = seatTargets.chair_spot.pos;
      if (!marks.chair_approach && seatTargets.chair_spot.approachPos) {
        marks.chair_approach = seatTargets.chair_spot.approachPos;
      }
    }
    const propScenePositions: Record<string, readonly [number, number, number]> = {};
    for (const sp of spec.props) {
      if (sp.id && !marks[sp.id]) marks[sp.id] = [sp.posM[0], sp.posM[1], sp.posM[2]];
      const propH = sp.dimsM ? Math.max(0.16, sp.dimsM[1] * 0.75) : 0.42;
      if (sp.id) propScenePositions[sp.id] = [sp.posM[0], sp.posM[1] + propH, sp.posM[2]];
    }
    cached = { built, obstacles, stageMarks: marks, seatTargets, propScenePositions };
    sceneCache.set(envId, cached);
    return cached;
  };

  const getActor = (charId: string): Actor3DRig => {
    let rig = actorCache.get(charId);
    if (rig) return rig;
    rig = new Actor3DRig({ characterId: charId, outfitId: 'default', variant: 'standard', qualityTier: 'low' });
    actorCache.set(charId, rig);
    return rig;
  };

  const evaluateFrameState = (
    frame: number,
    ctrl: CinematicCameraController,
    cam: THREE.PerspectiveCamera,
    rasterize: boolean
  ) => {
    const ev = evaluateCompiledTimeline(compiled, frame);
    const shot = ev.shot;
    const sc = getScene(shot.env);
    const defaultCenter = sc.stageMarks.center ?? ([0, 0, 0] as const);
    const partnerMark = sc.stageMarks.partner ?? ([defaultCenter[0] + 1.25, 0, defaultCenter[2] + 0.15] as const);
    const primary = getActor(shot.speaker);
    const hasPartner = Boolean(shot.partner && shot.partner !== shot.speaker);
    const partner = hasPartner ? getActor(shot.partner!) : null;
    const primaryWorld = ev.worldFrame.actors[shot.speaker];
    const shotStartPrimaryWorld = ev.shotStartWorldFrame.actors[shot.speaker];
    const partnerWorld = hasPartner && shot.partner ? ev.worldFrame.actors[shot.partner] : undefined;
    const shotStartPartnerWorld =
      hasPartner && shot.partner ? ev.shotStartWorldFrame.actors[shot.partner] : undefined;

    const framePropPositions: Record<string, readonly [number, number, number]> = {
      ...sc.propScenePositions,
    };
    for (const [pid, pf] of Object.entries(ev.worldFrame.props)) {
      framePropPositions[pid] = pf.pos;
    }

    const interactionEval =
      shot.act && shot.act.length > 0
        ? evaluateDeterministicStageInteraction({
            frame,
            shotStartFrame: shot.time.start_frame,
            shotEndFrame: shot.time.end_frame,
            steps: shot.act,
            stageMarks: sc.stageMarks,
            propScenePositions: framePropPositions,
            seatTargets: sc.seatTargets,
            initialPos: shotStartPrimaryWorld
              ? [shotStartPrimaryWorld.pos[0], shotStartPrimaryWorld.pos[1], shotStartPrimaryWorld.pos[2]]
              : [defaultCenter[0], 0, defaultCenter[2]],
            initialYaw: shotStartPrimaryWorld ? shotStartPrimaryWorld.yawRad : hasPartner ? 0.32 : 0,
            partnerPos: shotStartPartnerWorld
              ? [shotStartPartnerWorld.pos[0], shotStartPartnerWorld.pos[1], shotStartPartnerWorld.pos[2]]
              : hasPartner
                ? [partnerMark[0], 0, partnerMark[2]]
                : undefined,
          })
        : null;
    const interactionState = interactionEval?.current ?? null;

    if (primaryWorld) {
      primary.root.position.set(primaryWorld.pos[0], primaryWorld.pos[1], primaryWorld.pos[2]);
      primary.root.rotation.set(0, primaryWorld.yawRad, 0);
    } else if (interactionState) {
      primary.root.position.copy(interactionState.actorPosition);
      primary.root.rotation.set(0, interactionState.actorYaw, 0);
    } else {
      primary.root.position.set(defaultCenter[0], 0, defaultCenter[2]);
      primary.root.rotation.set(0, hasPartner ? 0.32 : 0, 0);
    }

    const pose = evaluateActionPose(shot.action, frame, {
      fps: plan.fps,
      mood: shot.mood,
      characterId: primary.characterId,
      isTalking: true,
      hasProp: Boolean(
        primaryWorld?.rightHandPropId ??
          primaryWorld?.leftHandPropId ??
          interactionState?.holdingPropId ??
          shot.holding_prop
      ),
    });
    primary.applyPose(pose, {
      frame,
      fps: plan.fps,
      mood: shot.mood,
      interactionLayer: {
        sitBlend: primaryWorld ? primaryWorld.sitBlend : (interactionState?.sitBlend ?? (shot.action === 'sit' ? 1 : 0)),
        lieBlend: primaryWorld ? primaryWorld.lieBlend : (interactionState?.lieBlend ?? 0),
        lieMode: primaryWorld?.lieMode ?? interactionState?.lieMode ?? 'supine',
        kneelBlend: interactionState?.kneelBlend ?? 0,
        crouchBlend: interactionState?.crouchBlend ?? 0,
        seatHeightNative: primaryWorld?.seatSurfaceY ?? interactionState?.seatHeightWorldY ?? null,
        bedSurfaceNative: primaryWorld?.bedSurfaceY ?? interactionState?.bedSurfaceWorldY ?? null,
        blanketCoverage01: primaryWorld?.blanketCoverage01 ?? interactionState?.blanketCoverage01 ?? 0,
        sleepBreathPhase: primaryWorld?.sleepBreathPhase ?? 0,
        torsoLeanX: interactionState?.torsoLeanX ?? 0,
        torsoYawY: interactionState?.torsoYawY ?? 0,
        walkWeight: primaryWorld
          ? primaryWorld.walkSpeedMps > 0.05
            ? 1
            : 0
          : (interactionState?.walkWeight ?? 0),
        walkPhaseRad: primaryWorld ? primaryWorld.walkCyclePhase : (interactionState?.walkPhaseRad ?? 0),
      },
    });
    primary.updateFaceExpression(shot.mood, false, 0, {
      frame,
      eyesClosed: primaryWorld?.eyesClosed ?? interactionState?.eyesClosed ?? false,
    });
    primary.root.updateMatrixWorld(true);

    if (partner) {
      if (partnerWorld) {
        partner.root.position.set(partnerWorld.pos[0], partnerWorld.pos[1], partnerWorld.pos[2]);
        partner.root.rotation.set(0, partnerWorld.yawRad, 0);
      } else {
        partner.root.position.set(partnerMark[0], 0, partnerMark[2]);
        const pYaw = Math.atan2(
          primary.root.position.x - partnerMark[0],
          primary.root.position.z - partnerMark[2]
        );
        partner.root.rotation.set(0, pYaw, 0);
      }
      partner.applyPose(
        evaluateActionPose('idle', frame, {
          fps: plan.fps,
          mood: shot.mood,
          characterId: partner.characterId,
          isTalking: false,
          hasProp: Boolean(partnerWorld?.rightHandPropId || partnerWorld?.leftHandPropId),
        }),
        {
          frame,
          fps: plan.fps,
          mood: shot.mood,
          interactionLayer: partnerWorld
            ? {
                sitBlend: partnerWorld.sitBlend,
                lieBlend: partnerWorld.lieBlend,
                lieMode: partnerWorld.lieMode,
                seatHeightNative: partnerWorld.seatSurfaceY,
                bedSurfaceNative: partnerWorld.bedSurfaceY,
                blanketCoverage01: partnerWorld.blanketCoverage01,
                sleepBreathPhase: partnerWorld.sleepBreathPhase,
                walkWeight: partnerWorld.walkSpeedMps > 0.05 ? 1 : 0,
                walkPhaseRad: partnerWorld.walkCyclePhase,
              }
            : undefined,
        }
      );
      partner.updateFaceExpression(shot.mood, false, 0, {
        frame,
        eyesClosed: partnerWorld?.eyesClosed ?? false,
      });
      partner.root.updateMatrixWorld(true);
    }

    const spec = sc.built.spec;
    const hw = spec.dimsReal.w * 0.5 - 0.35;
    const hd = spec.dimsReal.d * 0.5 - 0.35;
    const roomBounds = {
      minX: -hw,
      maxX: hw,
      minY: 0.42,
      maxY: Math.max(2.6, spec.dimsReal.h - 0.25),
      minZ: -hd,
      maxZ: hd,
    };

    const subjectFeetWorld: [number, number, number] = [
      primary.root.position.x,
      primary.root.position.y,
      primary.root.position.z,
    ];
    const camEval = ctrl.evaluateAndApply(cam, {
      shotId: shot.shot_id,
      env: shot.env,
      aspect,
      intent: shot.camera_intent,
      speaker: shot.speaker,
      partner: hasPartner ? shot.partner : null,
      shotLocalFrame: ev.shotLocalFrame,
      shotTotalFrames: ev.shotTotalFrames,
      globalFrame: frame,
      fps: plan.fps,
      subjectFeetWorld,
      shotAnchorFeetWorld: shotStartPrimaryWorld
        ? ([
            shotStartPrimaryWorld.pos[0],
            shotStartPrimaryWorld.pos[1],
            shotStartPrimaryWorld.pos[2],
          ] as const)
        : subjectFeetWorld,
      headTopWorldY: Math.max(1.72, primary.getStandingHeadTopHeightMeters() + 0.18),
      headRadiusM: primary.getHeadRadiusMeters(),
      subjectYawRad: primary.root.rotation.y,
      shotAnchorYawRad: shotStartPrimaryWorld ? shotStartPrimaryWorld.yawRad : primary.root.rotation.y,
      secondarySubjectWorld: partner
        ? [partner.root.position.x, partner.root.position.y, partner.root.position.z]
        : null,
      previousShotDescriptor: ev.previousShotDescriptor,
      actorCount: 1 + (partner ? 1 : 0),
      roomBounds,
      clampCamVolume:
        spec.camVolume.length > 0 ? (pos) => clampToCamVolume(spec, pos) : null,
      cameraParams: shot.camera_params ?? null,
      furnitureMeshes: sc.obstacles.furnitureMeshes,
      wallMeshes: sc.obstacles.wallMeshes,
    });
    sc.built.setCutawayWalls(camEval.blockingWalls as Parameters<BuiltSceneV3['setCutawayWalls']>[0]);

    let rgba: Uint8Array | null = null;
    if (rasterize) {
      const root = new THREE.Group();
      root.add(sc.built.root);
      root.add(primary.root);
      if (partner) root.add(partner.root);
      root.updateMatrixWorld(true);
      rgba = rasterizeScene(root, cam, { width, height, clearColorHex: '#181512' }).rgba;
      root.remove(sc.built.root);
      root.remove(primary.root);
      if (partner) root.remove(partner.root);
    }

    return {
      shotId: shot.shot_id,
      camPos: cam.position.clone(),
      camTarget: new THREE.Vector3(camEval.target[0], camEval.target[1], camEval.target[2]),
      fovDeg: cam.fov,
      actorPos: primary.root.position.clone(),
      actorYaw: primary.root.rotation.y,
      rgba,
    };
  };

  // Clamp and deduplicate target sample frames
  const targetSet = new Set(
    sampleFrames.map((f) => Math.max(0, Math.min(Math.max(0, plan.total_frames - 1), Math.floor(f))))
  );
  const maxFrameNeeded = Math.max(0, ...targetSet);

  // Pass 1: Sequential playback 0..maxFrameNeeded
  const seqCtrl = new CinematicCameraController({ pureDeterministic: true });
  const seqCam = new THREE.PerspectiveCamera(42, aspect === '9x16' ? 9 / 16 : 16 / 9, 0.08, 120);
  const sequentialSnapshots = new Map<
    number,
    ReturnType<typeof evaluateFrameState>
  >();
  for (let f = 0; f <= maxFrameNeeded; f++) {
    const snap = evaluateFrameState(f, seqCtrl, seqCam, targetSet.has(f));
    if (targetSet.has(f)) sequentialSnapshots.set(f, snap);
  }

  // Pass 2: Direct random-access jump with fresh pure controller in reverse/shuffled order
  const directCam = new THREE.PerspectiveCamera(42, aspect === '9x16' ? 9 / 16 : 16 / 9, 0.08, 120);
  const orderedChecks = [...targetSet].reverse();
  const samples: RandomFrameDeterminismSample[] = [];
  let maxCameraDeltaM = 0;
  let maxTargetDeltaM = 0;
  let maxFovDeltaDeg = 0;
  let maxActorPosDeltaM = 0;
  let maxActorYawDeltaRad = 0;
  let maxDifferingRgbaBytes = 0;

  for (const f of orderedChecks) {
    const freshCtrl = new CinematicCameraController({ pureDeterministic: true });
    const direct = evaluateFrameState(f, freshCtrl, directCam, true);
    const seq = sequentialSnapshots.get(f)!;
    const cameraDeltaM = seq.camPos.distanceTo(direct.camPos);
    const targetDeltaM = seq.camTarget.distanceTo(direct.camTarget);
    const fovDeltaDeg = Math.abs(seq.fovDeg - direct.fovDeg);
    const actorPosDeltaM = seq.actorPos.distanceTo(direct.actorPos);
    const actorYawDeltaRad = Math.abs(seq.actorYaw - direct.actorYaw);
    let differingRgbaBytes = 0;
    if (seq.rgba && direct.rgba) {
      for (let i = 0; i < seq.rgba.length; i++) {
        if (seq.rgba[i] !== direct.rgba[i]) differingRgbaBytes++;
      }
    }
    maxCameraDeltaM = Math.max(maxCameraDeltaM, cameraDeltaM);
    maxTargetDeltaM = Math.max(maxTargetDeltaM, targetDeltaM);
    maxFovDeltaDeg = Math.max(maxFovDeltaDeg, fovDeltaDeg);
    maxActorPosDeltaM = Math.max(maxActorPosDeltaM, actorPosDeltaM);
    maxActorYawDeltaRad = Math.max(maxActorYawDeltaRad, actorYawDeltaRad);
    maxDifferingRgbaBytes = Math.max(maxDifferingRgbaBytes, differingRgbaBytes);
    samples.push({
      frame: f,
      shotId: seq.shotId,
      cameraDeltaM,
      targetDeltaM,
      fovDeltaDeg,
      actorPosDeltaM,
      actorYawDeltaRad,
      differingRgbaBytes,
    });
  }

  for (const sc of sceneCache.values()) sc.built.dispose();

  return {
    slug: entry.slug,
    aspect,
    testedFrames: samples.length,
    maxCameraDeltaM,
    maxTargetDeltaM,
    maxFovDeltaDeg,
    maxActorPosDeltaM,
    maxActorYawDeltaRad,
    maxDifferingRgbaBytes,
    samples,
  };
}

export function runAllProbes(options?: {
  includeHidden?: boolean;
  slugFilter?: string;
  aspects?: readonly AspectMode[];
  writeArtifacts?: boolean;
  outputDir?: string;
}): EpisodeProbeSummary[] {
  const entries = options?.slugFilter
    ? BENCHMARK_CATALOG.filter((b) => b.slug === options.slugFilter)
    : options?.includeHidden
      ? BENCHMARK_CATALOG
      : getStandardBenchmarks();
  const aspects = options?.aspects ?? (['9x16', '16x9'] as const);
  const writeArtifacts = options?.writeArtifacts ?? true;
  const outDir = options?.outputDir ?? path.resolve('product/baseline/g0');

  const results: EpisodeProbeSummary[] = [];
  for (const entry of entries) {
    for (const aspect of aspects) {
      results.push(
        probeEpisode({
          entry,
          aspect,
          writeArtifacts,
          outputDir: outDir,
        })
      );
    }
  }

  if (writeArtifacts) {
    fs.mkdirSync(outDir, { recursive: true });
    const compact = results.map((r) => ({
      slug: r.slug,
      split: r.split,
      aspect: r.aspect,
      totalShots: r.totalShots,
      totalFrames: r.totalFrames,
      cameraDynamics: r.cameraDynamics,
      metrics: r.metrics,
      contactSheetPath: r.contactSheetPath,
    }));
    fs.writeFileSync(
      path.join(outDir, 'render-probe-summary.json'),
      JSON.stringify(compact, null, 2),
      'utf8'
    );
  }

  return results;
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('render-probe');

if (isMain) {
  const args = process.argv.slice(2);
  const includeHidden = args.includes('--include-hidden');
  const slugIdx = args.indexOf('--slug');
  const slugFilter = slugIdx >= 0 ? args[slugIdx + 1] : undefined;
  const aspectIdx = args.indexOf('--aspect');
  const aspects: AspectMode[] =
    aspectIdx >= 0 && (args[aspectIdx + 1] === '9x16' || args[aspectIdx + 1] === '16x9')
      ? [args[aspectIdx + 1] as AspectMode]
      : ['9x16', '16x9'];
  const outDirIdx = args.indexOf('--out-dir');
  const outputDir = outDirIdx >= 0 && args[outDirIdx + 1] ? path.resolve(args[outDirIdx + 1]!) : undefined;

  const summaries = runAllProbes({ includeHidden, slugFilter, aspects, writeArtifacts: true, outputDir });
  for (const s of summaries) {
    const failed = s.metrics.filter((m) => m.status === 'FAIL').map((m) => `${m.code}(${m.diagnosisRef})`);
    console.log(
      `[probe] ${s.slug} [${s.aspect}] shots=${s.totalShots} -> FAIL(${failed.length}): ${failed.join(', ') || 'NONE'}`
    );
  }
}
