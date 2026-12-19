import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Grid3X3, Maximize2, Smartphone } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Actor3DRig } from '../../studio-core/src/engine/Actor3D';
import { evaluateActionPose } from '../../studio-core/src/engine/actions';
import {
  assertGrounded,
  computeMouthOpen,
  isActorBlinking,
} from '../../studio-core/src/engine/actions/types';
import { applyCameraRigFrame } from '../../studio-core/src/engine/CameraRig3D';
import { WorkshopStage3D } from '../../studio-core/src/engine/creator/WorkshopStage3D';
import { OcclusionFadeController } from '../../studio-core/src/engine/creator/occlusionFade';
import {
  applyWorkshopCamera,
  computeCharacterWorldBox,
  computeWorkshopCameraPose,
  hasCharacterBoundsShifted,
  interpolateWorkshopCameraPose,
  type WorkshopCameraPose,
} from '../../studio-core/src/engine/creator/workshopCamera';
import { Fx2dLayer, type ActiveFx2dRequest } from '../../studio-core/src/engine/fx2d';
import { evaluateInteractionSequence } from '../../studio-core/src/engine/interaction/verbs';
import { LightingRig3D } from '../../studio-core/src/engine/LightingRig3D';
import { buildSceneFromSpec, type BuiltSceneV2 } from '../../studio-core/src/engine/scene/SceneBuilder';
import {
  evaluateStylizedPostState,
  getPaperGrainDataUrl,
} from '../../studio-core/src/engine/style/post';
import { resolveActorSampleFrame } from '../../studio-core/src/engine/style/quantize';
import {
  buildCaptionGroups,
  getActiveCaptionAtFrame,
  type CaptionGroup,
} from '../../studio-core/src/engine/WordPopCaptions';
import { getCharacterSpecById } from '../../studio-core/src/content/characters/presets';
import { getSceneSpecById } from '../../studio-core/src/content/scenes/presets';
import {
  createStorytellingProp,
  getInteractivePropMeta,
} from '../../studio-core/src/packs/storytelling/props';
import type { Shot, ShotPlan, Timings } from '../../studio-core/src/schemas';
import type { Fx2dType, InteractionStep } from '../../studio-core/src/schemas/v2';
import type { TimeOfDay } from '../../studio-core/src/tokens/style';
import { metersToWorld } from '../../studio-core/src/tokens/scale';
import {
  TOKENS,
  type ActionType,
  type AspectMode,
  type CameraIntent,
  type QualityTier,
} from '../../studio-core/src/tokens/tokens';
import {
  ALL_WORKSHOP_PRESETS,
  WORKSHOP,
  type WorkshopPresetId,
} from '../../studio-core/src/tokens/workshop';
import {
  actorNativeUnitsToMetersScale,
  type Vec3,
} from '../../studio-core/src/world/coords';
import { buildSceneV3, type BuiltSceneV3 } from '../scene/buildScene';
import { clampFreeLookAngles, clampToCamVolume } from '../scene/camVolume';
import { buildShotSpecFromPreset } from '../camera/presets';
import { solveShot } from '../camera/solveShot';
import { applySolvedShotAtFrame } from '../engine/CameraRig3D';
import { StudioOrbitModeBar } from '../studio/StudioOrbit';
import {
  assertCharacterGrounded,
  buildCharacter,
  resolveSpec,
  type BuiltCharacter,
} from '../../studio-core/src/character';
import type {
  CharacterPreviewState,
  CharacterWorkshopLiveStats,
} from './CharacterCreatorDrawer';
import type { SceneCameraLiveStatus, ScenePreviewState } from './SceneStudioDrawer';

export interface LookDevSettings {
  steppedTwos: boolean;
  lineBoil: boolean;
  fx2d: boolean;
  postFx: boolean;
}

export interface RenderTelemetry {
  drawCalls: number;
  triangles: number;
  grounded: boolean;
  minFootY: number;
  isSoftwareGl: boolean;
}

export interface ContactSheetStill {
  shotId: string;
  env: string;
  cameraIntent: CameraIntent;
  action: ActionType;
  dataUrl: string;
}

export interface StudioViewportHandle {
  captureCurrentStill: () => string | null;
  captureThumbnail1280x720: (headline: string, channelName: string) => string | null;
  captureContactSheet: (plan: ShotPlan) => ContactSheetStill[];
  resetOrbitOffset: () => void;
}

export interface StudioViewportProps {
  plan: ShotPlan;
  timings: Timings;
  currentFrame: number;
  isPlaying: boolean;
  aspect: AspectMode;
  qualityTier: QualityTier;
  showSafeArea: boolean;
  overrideAction: ActionType | null;
  overrideCamera: CameraIntent | null;
  lookDev: LookDevSettings;
  inspectorMode: 'stage' | 'character' | 'scene';
  characterPreview: CharacterPreviewState;
  onChangeCharacterPreview?: (next: CharacterPreviewState) => void;
  onCharacterWorkshopStats?: (stats: CharacterWorkshopLiveStats) => void;
  scenePreview: ScenePreviewState;
  onChangeScenePreview?: (next: ScenePreviewState) => void;
  onSceneCameraStatus?: (status: SceneCameraLiveStatus) => void;
  onFrameAdvance: (nextFrame: number) => void;
  onTelemetryUpdate?: (telemetry: RenderTelemetry) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function findShotForFrame(plan: ShotPlan, frame: number): Shot {
  for (const s of plan.shots) {
    if (frame >= s.time.start_frame && frame < s.time.end_frame) {
      return s;
    }
  }
  return plan.shots[plan.shots.length - 1] ?? plan.shots[0]!;
}

function computeYawRelativeToCameraDeg(
  actorPos: THREE.Vector3,
  actorFacingYawRad: number,
  cameraPos: THREE.Vector3
): number {
  const angleToCam = Math.atan2(cameraPos.x - actorPos.x, cameraPos.z - actorPos.z);
  let diff = angleToCam - actorFacingYawRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return THREE.MathUtils.radToDeg(diff);
}

export const StudioViewport3D = forwardRef<StudioViewportHandle, StudioViewportProps>(
  function StudioViewport3D(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const propsRef = useRef(props);
    propsRef.current = props;

    const captionGroupsRef = useRef<CaptionGroup[]>([]);
    captionGroupsRef.current = buildCaptionGroups(props.timings, props.plan.fps);

    const orbitRef = useRef({
      azimuth: 0,
      elevation: 0,
      zoom: 1,
      dragging: false,
      lastX: 0,
      lastY: 0,
    });

    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      isSoftwareGl: boolean;
      renderDeterministicFrame: (frame: number, customShot?: Shot, customAspect?: AspectMode) => void;
    } | null>(null);

    const requestRenderRef = useRef<() => void>(() => {});

    // Mount Three.js engine ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl && propsRef.current.qualityTier === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRenderRef.current();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();

      // Mandatory Studio Environment Map via RoomEnvironment + PMREMGenerator
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        40,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        TOKENS.camera.near,
        TOKENS.camera.far
      );

      const lighting = new LightingRig3D('storytelling_night', propsRef.current.qualityTier);
      scene.add(lighting.group);

      // Motivated practical lamp light (zero shadow cost, warm cozy pool)
      const practicalLight = new THREE.PointLight('#ffb45a', 1.8, 7.5, 1.5);
      practicalLight.castShadow = false;
      practicalLight.visible = false;
      scene.add(practicalLight);

      // Procedural 2D FX Billboard Layer
      const fxLayer = new Fx2dLayer();
      scene.add(fxLayer.group);

      // Dedicated isolated Studio Stage & Context Occlusion Fade controller for Character Workshop
      const workshopStage = new WorkshopStage3D();
      workshopStage.setVisible(false);
      scene.add(workshopStage.group);
      const occlusionController = new OcclusionFadeController();

      // Scene cache keyed by `${sceneId}:${timeOfDay}:${seed}`
      const sceneCache = new Map<string, BuiltSceneV2>();
      const sceneRoot = new THREE.Group();
      sceneRoot.name = 'v2_scene_container';
      scene.add(sceneRoot);

      const getOrBuildScene = (
        sceneId: string,
        timeOfDay: TimeOfDay,
        seed: number,
        tier: QualityTier
      ): BuiltSceneV2 => {
        const key = `${sceneId}:${timeOfDay}:${seed}`;
        let built = sceneCache.get(key);
        if (!built) {
          const spec = getSceneSpecById(sceneId);
          built = buildSceneFromSpec(spec, timeOfDay, seed, tier);
          sceneRoot.add(built.group);
          sceneCache.set(key, built);
          if (sceneCache.size > 6) {
            const oldestKey = sceneCache.keys().next().value;
            if (oldestKey && oldestKey !== key) {
              const old = sceneCache.get(oldestKey);
              if (old) sceneRoot.remove(old.group);
              sceneCache.delete(oldestKey);
            }
          }
        }
        return built;
      };

      // Scene V3 cache keyed by `${sceneId}:${seed}` (live setTimeOfDay needs ZERO geometry rebuild!)
      const sceneV3Cache = new Map<string, BuiltSceneV3>();
      const sceneV3Root = new THREE.Group();
      sceneV3Root.name = 'v3_scene_container';
      sceneV3Root.visible = false;
      scene.add(sceneV3Root);
      let activeSceneV3Key = '';
      let lastSceneLiveSig = '';

      const getOrBuildSceneV3 = (
        sceneId: string,
        seed: number,
        timeOfDay: ScenePreviewState['timeOfDay'],
        tier: QualityTier
      ): BuiltSceneV3 => {
        const key = `${sceneId}:${seed}`;
        let built = sceneV3Cache.get(key);
        if (!built) {
          built = buildSceneV3(sceneId, {
            seed,
            timeOfDay,
            enableShadows: !isSoftwareGl && tier === 'high',
          });
          sceneV3Root.add(built.root);
          sceneV3Cache.set(key, built);
          if (sceneV3Cache.size > 4) {
            const oldestKey = sceneV3Cache.keys().next().value;
            if (oldestKey && oldestKey !== key) {
              const old = sceneV3Cache.get(oldestKey);
              if (old) {
                sceneV3Root.remove(old.root);
                old.dispose();
              }
              sceneV3Cache.delete(oldestKey);
            }
          }
        }
        return built;
      };

      // Cast Actor cache keyed by speakerId
      const actorCache = new Map<string, Actor3DRig>();
      const actorsRoot = new THREE.Group();
      actorsRoot.name = 'v2_actors_container';
      scene.add(actorsRoot);

      const getOrBuildActor = (speakerId: string, tier: QualityTier): Actor3DRig => {
        const spec = getCharacterSpecById(speakerId);
        let rig = actorCache.get(spec.id);
        if (!rig) {
          rig = new Actor3DRig({
            characterId: spec.id,
            outfitId: spec.id,
            variant: spec.body.type,
            isHost: spec.archetype === 'cat_host',
            qualityTier: tier,
            spec,
          });
          rig.root.visible = false;
          actorsRoot.add(rig.root);
          actorCache.set(spec.id, rig);
        }
        return rig;
      };

      // Live single-source-of-truth Character Workshop built rig (disposed on every spec change)
      let customWorkshopBuilt: BuiltCharacter | null = null;
      let customWorkshopSignature = '';
      let workshopAnimFrame = 0;
      let sceneV3AnimFrame = 0;
      let lastWorkshopCharId = '';
      let lastWorkshopFitTrigger = -1;
      let lastWorkshopPreset: WorkshopPresetId | null = null;
      let lastWorkshopBox: THREE.Box3 | null = null;
      let workshopTransitionFrom: WorkshopCameraPose | null = null;
      let workshopTransitionStep: number = WORKSHOP.camera.transitionFrames;
      let lastWorkshopPose: WorkshopCameraPose | null = null;

      // Scene Studio V3 interactive demo prop rig (tea-stand + table teacup + wooden stool, hidden in idle!)
      const sceneV3DemoRoot = new THREE.Group();
      sceneV3DemoRoot.name = 'v3_interactive_demo_props';
      sceneV3DemoRoot.visible = false;
      const demoWoodMat = new THREE.MeshToonMaterial({ color: '#6b472a' });
      const demoWoodDarkMat = new THREE.MeshToonMaterial({ color: '#452b18' });

      const demoStandGroup = new THREE.Group();
      demoStandGroup.name = 'v3_demo_tea_stand';
      const standTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.04, 16), demoWoodMat);
      standTop.position.y = 0.62;
      standTop.castShadow = true;
      standTop.receiveShadow = true;
      const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.60, 10), demoWoodDarkMat);
      standPost.position.y = 0.30;
      const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.035, 14), demoWoodDarkMat);
      standBase.position.y = 0.018;
      demoStandGroup.add(standTop, standPost, standBase);
      sceneV3DemoRoot.add(demoStandGroup);

      // Dynamic table prop & seating furniture slots (rebuilt cleanly only when propId changes, zero GPU leaks!)
      const disposeGroupChildren = (container: THREE.Group) => {
        while (container.children.length > 0) {
          const child = container.children[0]!;
          child.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry?.dispose();
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => m?.dispose());
            }
          });
          container.remove(child);
        }
      };

      const demoTablePropSlot = new THREE.Group();
      demoTablePropSlot.name = 'v3_demo_table_prop_slot';
      sceneV3DemoRoot.add(demoTablePropSlot);
      let loadedDemoTablePropId = '';

      const ensureDemoTableProp = (propId: string) => {
        if (loadedDemoTablePropId === propId) return;
        disposeGroupChildren(demoTablePropSlot);
        loadedDemoTablePropId = propId;
        const propMesh = createStorytellingProp(propId, 'high');
        if (propMesh) {
          propMesh.scale.setScalar(actorNativeUnitsToMetersScale());
          demoTablePropSlot.add(propMesh);
        }
      };

      const demoSeatSlot = new THREE.Group();
      demoSeatSlot.name = 'v3_demo_seat_slot';
      sceneV3DemoRoot.add(demoSeatSlot);
      let loadedDemoSeatId = '';

      const ensureDemoSeat = (seatId: string) => {
        if (loadedDemoSeatId === seatId) return;
        disposeGroupChildren(demoSeatSlot);
        loadedDemoSeatId = seatId;
        const seatMesh =
          createStorytellingProp(seatId, 'high') ?? createStorytellingProp('wooden_stool', 'high');
        if (seatMesh) {
          demoSeatSlot.add(seatMesh);
        }
      };

      // Hinged wooden door assembly for live two-handed lamp + open_door showcase
      const demoDoorGroup = new THREE.Group();
      demoDoorGroup.name = 'v3_demo_door';
      const demoBrassMat = new THREE.MeshToonMaterial({ color: '#d4a64a' });
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.88, 0.09), demoWoodDarkMat);
      jambL.position.set(-0.79, 0.94, 0);
      const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.88, 0.09), demoWoodDarkMat);
      jambR.position.set(0.05, 0.94, 0);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.08, 0.10), demoWoodDarkMat);
      lintel.position.set(-0.37, 1.90, 0);
      demoDoorGroup.add(jambL, jambR, lintel);

      const demoDoorHingePivot = new THREE.Group();
      demoDoorHingePivot.name = 'v3_demo_door_hinge';
      demoDoorHingePivot.position.set(-0.76, 0, 0);
      const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.84, 0.045), demoWoodMat);
      doorLeaf.position.set(0.39, 0.92, 0);
      doorLeaf.castShadow = true;
      doorLeaf.receiveShadow = true;
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.055), demoWoodDarkMat);
      doorPanel.position.set(0.39, 1.30, 0);
      const doorKnobFront = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), demoBrassMat);
      doorKnobFront.position.set(0.64, 0.74, -0.045);
      const doorKnobBack = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), demoBrassMat);
      doorKnobBack.position.set(0.64, 0.74, 0.045);
      demoDoorHingePivot.add(doorLeaf, doorPanel, doorKnobFront, doorKnobBack);
      demoDoorGroup.add(demoDoorHingePivot);
      sceneV3DemoRoot.add(demoDoorGroup);

      sceneV3Root.add(sceneV3DemoRoot);

      let lastAppliedTier: QualityTier = propsRef.current.qualityTier;
      let activeSceneKey = '';
      const tempHeadTop = new THREE.Vector3();

      const applyBuiltSceneLighting = (built: BuiltSceneV2, tier: QualityTier) => {
        const pal = built.palette;
        const kd = built.spec.lighting.key_dir;
        lighting.keyLight.color.set(pal.keyColor);
        lighting.keyLight.intensity = pal.keyIntensity;
        lighting.keyLight.position.set(kd[0] * 10, Math.max(4, kd[1] * 10), kd[2] * 10);
        lighting.hemiLight.color.set(pal.ambientColor);
        lighting.hemiLight.groundColor.set(pal.floorMid);
        lighting.hemiLight.intensity = pal.ambientIntensity;
        lighting.rimLight.color.set(pal.rimColor);
        lighting.rimLight.intensity = built.timeOfDay === 'night' ? 1.15 : 0.65;

        scene.background = new THREE.Color(pal.bgDark);
        scene.fog = new THREE.FogExp2(pal.fogColor, pal.fogDensity);

        if (built.spec.lighting.has_practical_lamp && built.practicalLightPos && tier !== 'low') {
          practicalLight.visible = true;
          practicalLight.position.set(
            built.practicalLightPos[0],
            built.practicalLightPos[1],
            built.practicalLightPos[2]
          );
          practicalLight.intensity = built.timeOfDay === 'night' ? 2.4 : 1.35;
        } else {
          practicalLight.visible = false;
        }
      };

      const renderDeterministicFrame = (
        frame: number,
        customShot?: Shot,
        customAspect?: AspectMode
      ) => {
        const p = propsRef.current;
        const tier = p.qualityTier;
        const mode = customShot ? 'stage' : p.inspectorMode;

        if (tier !== lastAppliedTier) {
          lastAppliedTier = tier;
          renderer.shadowMap.enabled = !isSoftwareGl && tier === 'high';
          lighting.setQualityTier(tier);
          sceneCache.forEach((s) => s.setQualityTier(tier));
          actorCache.forEach((a) => a.setQualityTier(tier));
        }

        const viewportH = Math.max(1, renderer.domElement.clientHeight || 720);

        // Hide all cached actors and restore default native scale before mode-specific setup
        actorCache.forEach((a) => {
          a.root.visible = false;
          a.root.scale.set(1, 1, 1);
        });
        if (customWorkshopBuilt) {
          customWorkshopBuilt.root.visible = false;
          customWorkshopBuilt.root.scale.set(1, 1, 1);
        }
        sceneV3Root.visible = false;

        if (mode === 'character') {
          // CHARACTER WORKSHOP MODE (C10): single-source-of-truth buildCharacter(wp.spec) + strict dispose()
          const wp = p.characterPreview;
          const isStudioStage = wp.workshopMode === 'studio';
          let contextBuilt: BuiltSceneV2 | null = null;

          if (isStudioStage) {
            occlusionController.resetAll();
            sceneRoot.visible = false;
            lighting.group.visible = false;
            practicalLight.visible = false;
            workshopStage.setVisible(true);
            workshopStage.setBackdropColor(wp.backdropHex);
            workshopStage.setShowScaleGrid(wp.showScaleGrid);
            scene.background = new THREE.Color(wp.backdropHex);
            scene.fog = null;
            activeSceneKey = '';
          } else {
            workshopStage.setVisible(false);
            sceneRoot.visible = true;
            lighting.group.visible = true;
            contextBuilt = getOrBuildScene('old_study', 'dusk', 201, tier);
            const key = 'old_study:dusk:201';
            if (activeSceneKey !== key) {
              activeSceneKey = key;
              sceneCache.forEach((s, k) => {
                s.group.visible = k === key;
              });
              applyBuiltSceneLighting(contextBuilt, tier);
            }
          }

          const specSig = resolveSpec(wp.spec).specSignature;
          if (!customWorkshopBuilt || specSig !== customWorkshopSignature) {
            if (customWorkshopBuilt) {
              actorsRoot.remove(customWorkshopBuilt.root);
              customWorkshopBuilt.dispose();
              customWorkshopBuilt = null;
            }
            customWorkshopBuilt = buildCharacter(wp.spec);
            actorsRoot.add(customWorkshopBuilt.root);
            customWorkshopSignature = specSig;
            const gCheck = assertCharacterGrounded(customWorkshopBuilt.animParts);
            p.onCharacterWorkshopStats?.({
              signature: customWorkshopBuilt.signature,
              drawCalls: customWorkshopBuilt.stats.drawCalls,
              vertexCount: customWorkshopBuilt.stats.vertexCount,
              grounded: gCheck.grounded,
              minFootY: gCheck.lowestFootY,
            });
          }

          customWorkshopBuilt.root.visible = true;
          const yawRad = THREE.MathUtils.degToRad(wp.turnaroundYawDeg);
          if (isStudioStage) {
            customWorkshopBuilt.root.position.set(0, 0, 0);
          } else if (contextBuilt) {
            const centerMark = contextBuilt.stageMarksWorld.center ?? [0, 0, 0.25];
            customWorkshopBuilt.root.position.set(centerMark[0], 0, centerMark[2]);
          }
          customWorkshopBuilt.root.rotation.set(0, yawRad, 0);

          const activeAnimFrame = wp.actionMode === 'idle' ? 0 : workshopAnimFrame;
          customWorkshopBuilt.applyAction(activeAnimFrame, wp.actionMode, 0.25);

          // Measure current character bbox (excluding ground shadow & outlines) for auto-Fit
          const currentBox = computeCharacterWorldBox(customWorkshopBuilt.root);
          const presetChanged = lastWorkshopPreset !== null && lastWorkshopPreset !== wp.cameraPreset;
          const shouldAutoFit =
            wp.spec.id !== lastWorkshopCharId ||
            wp.fitTrigger !== lastWorkshopFitTrigger ||
            presetChanged ||
            hasCharacterBoundsShifted(lastWorkshopBox, currentBox);

          if (shouldAutoFit) {
            orbitRef.current.azimuth = 0;
            orbitRef.current.elevation = 0;
            orbitRef.current.zoom = 1;
            if (presetChanged && lastWorkshopPose) {
              workshopTransitionFrom = lastWorkshopPose;
              workshopTransitionStep = 1;
            } else {
              workshopTransitionFrom = null;
              workshopTransitionStep = WORKSHOP.camera.transitionFrames;
            }
          }
          lastWorkshopCharId = wp.spec.id;
          lastWorkshopFitTrigger = wp.fitTrigger;
          lastWorkshopPreset = wp.cameraPreset;
          lastWorkshopBox = currentBox.clone();

          const contextBounds =
            !isStudioStage && contextBuilt
              ? (() => {
                  const [wM, hM, dM] = contextBuilt.spec.shell.size_m;
                  const halfW = metersToWorld(wM) * 0.5;
                  const hW = metersToWorld(hM);
                  const halfD = metersToWorld(dM) * 0.5;
                  return {
                    minX: -halfW,
                    maxX: halfW,
                    minY: 0,
                    maxY: hW,
                    minZ: -halfD,
                    maxZ: halfD,
                    obstacles: contextBuilt.navObstacles,
                  };
                })()
              : undefined;

          const targetPose = computeWorkshopCameraPose({
            actorRoot: customWorkshopBuilt.root,
            presetId: wp.cameraPreset,
            aspect: camera.aspect,
            orbitYawOffsetDeg: THREE.MathUtils.radToDeg(orbitRef.current.azimuth),
            orbitPitchOffsetDeg: THREE.MathUtils.radToDeg(orbitRef.current.elevation),
            dollyMultiplier: orbitRef.current.zoom,
            contextBounds,
          });

          if (
            workshopTransitionFrom &&
            workshopTransitionStep < WORKSHOP.camera.transitionFrames
          ) {
            const interp = interpolateWorkshopCameraPose(
              workshopTransitionFrom,
              targetPose,
              workshopTransitionStep,
              WORKSHOP.camera.transitionFrames
            );
            applyWorkshopCamera(camera, interp);
            workshopTransitionStep += 1;
            requestRenderRef.current();
          } else {
            workshopTransitionFrom = null;
            applyWorkshopCamera(camera, targetPose);
          }
          lastWorkshopPose = targetPose;

          if (!isStudioStage && contextBuilt) {
            const fading = occlusionController.update(
              camera,
              targetPose.fullBbox,
              contextBuilt.group
            );
            if (fading) {
              requestRenderRef.current();
            }
          }

          fxLayer.update([], frame, tier, 'char_preview');
          renderer.render(scene, camera);

          const grounding = assertCharacterGrounded(customWorkshopBuilt.animParts);
          p.onTelemetryUpdate?.({
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            grounded: grounding.grounded,
            minFootY: grounding.lowestFootY,
            isSoftwareGl,
          });
          return;
        }

        // Restore main scene visibility and any faded occluders whenever exiting Character Workshop mode
        occlusionController.resetAll();
        workshopStage.setVisible(false);
        sceneRoot.visible = true;
        lighting.group.visible = true;

        if (mode === 'scene') {
          // SCENE STUDIO V3 MODE: Closed-shell V3 scene + Camera V3 solver + Shot/FreeLook/Dollhouse
          const sp = p.scenePreview;
          sceneRoot.visible = false;
          lighting.group.visible = false;
          practicalLight.visible = false;
          sceneV3Root.visible = true;

          const builtV3 = getOrBuildSceneV3(sp.sceneId, sp.seed, sp.timeOfDay, tier);
          const v3Key = `${sp.sceneId}:${sp.seed}`;
          if (activeSceneV3Key !== v3Key) {
            activeSceneV3Key = v3Key;
            sceneV3Cache.forEach((s, k) => {
              s.root.visible = k === v3Key;
            });
          }
          // Live time-of-day switch without geometry rebuild
          const lightState = builtV3.setTimeOfDay(sp.timeOfDay, scene);

          // Reset any cutaway/dollhouse wall state BEFORE solving collision raycasts
          builtV3.setCutawayWalls([]);
          builtV3.updateDollhouseFade([0, 1.5, 2], false);

          // Build & solve ShotSpec from active preset (independently solved for 16:9 or 9:16)
          const shotSpec = buildShotSpecFromPreset({
            presetId: sp.cameraPresetId,
            sceneId: builtV3.spec.id,
            time: sp.timeOfDay,
            activeMarkId: sp.trackSubject ? sp.activeMarkId : undefined,
            scaleOverride: sp.scaleOverride ?? undefined,
            lensOverride: sp.lensOverride ?? undefined,
          });
          const solved = solveShot(shotSpec, {
            aspect: sp.aspect,
            sceneSpec: builtV3.spec,
            sceneRoot: builtV3.root,
          });

          // Place real-meter scaled Actor3DRig mannequin(s) at solved stageMark(s) with exact radian yaw
          const meterScale = actorNativeUnitsToMetersScale();
          const primarySubjSpec = shotSpec.subjects[0]!;
          const solvedPrimary = solved.subjects[primarySubjSpec.id];
          const primaryMark =
            builtV3.spec.stageMarks.find((m) => m.id === primarySubjSpec.mark) ??
            builtV3.spec.stageMarks[0]!;
          const scaleRefHost = getOrBuildActor('host_meocam', tier);
          scaleRefHost.root.visible = true;
          scaleRefHost.root.scale.setScalar(meterScale);
          const baseMarkX = solvedPrimary?.pos[0] ?? primaryMark.pos[0];
          const baseMarkZ = solvedPrimary?.pos[2] ?? primaryMark.pos[1];
          const baseYawRad = THREE.MathUtils.degToRad(solvedPrimary?.yawDeg ?? primaryMark.yaw);
          const fwdX = Math.sin(baseYawRad);
          const fwdZ = Math.cos(baseYawRad);
          const rightX = Math.cos(baseYawRad);
          const rightZ = -Math.sin(baseYawRad);

          let hostYawRad = baseYawRad;
          let v3InteractionState: ReturnType<typeof evaluateInteractionSequence> | null = null;
          sceneV3DemoRoot.visible = false;
          demoStandGroup.visible = false;
          demoTablePropSlot.visible = false;
          demoSeatSlot.visible = false;
          demoDoorGroup.visible = false;
          demoDoorHingePivot.rotation.y = 0;

          const handoverPartnerPos: [number, number, number] = [
            baseMarkX + fwdX * 0.86,
            0,
            baseMarkZ + fwdZ * 0.86,
          ];

          if (sp.actorInteraction !== 'idle') {
            const selectedMeta = getInteractivePropMeta(sp.selectedPropId);
            const activeCarryPropId =
              selectedMeta && selectedMeta.kind !== 'seat' && selectedMeta.kind !== 'door'
                ? selectedMeta.id
                : 'tea_cup';
            const activeDrinkPropId =
              selectedMeta?.kind === 'drinkware' ? selectedMeta.id : 'tea_cup';
            const activeReadPropId =
              selectedMeta?.kind === 'readable' ? selectedMeta.id : 'open_book';
            const activeHandoverPropId =
              selectedMeta && selectedMeta.kind !== 'seat' && selectedMeta.kind !== 'door'
                ? selectedMeta.id
                : 'letter';
            const activeLampOrHandheldId =
              selectedMeta?.kind === 'handheld' ? selectedMeta.id : 'oil_lamp';
            const activeSeatId =
              getInteractivePropMeta(sp.selectedSeatId)?.kind === 'seat'
                ? sp.selectedSeatId
                : 'wooden_chair';

            const standX = baseMarkX + fwdX * 0.50 + rightX * 0.14;
            const standZ = baseMarkZ + fwdZ * 0.50 + rightZ * 0.14;
            const tableSurfaceY = 0.64 + (selectedMeta?.tableLiftOffset ?? 0.045) * meterScale;

            let demoSteps: InteractionStep[] = [];
            let initialPos: [number, number, number] = [baseMarkX, 0, baseMarkZ];
            const demoMarks: Record<string, [number, number, number]> = {
              center: [baseMarkX, 0, baseMarkZ],
              table_front: [baseMarkX, 0, baseMarkZ],
              chair_spot: [baseMarkX, 0, baseMarkZ],
              partner: [handoverPartnerPos[0], 0.95, handoverPartnerPos[2]],
              point_target: [baseMarkX + fwdX * 1.4 - rightX * 0.35, 1.05, baseMarkZ + fwdZ * 1.4 - rightZ * 0.35],
            };
            const demoProps: Record<string, [number, number, number]> = {
              [activeCarryPropId]: [standX, tableSurfaceY, standZ],
              tea_cup: [standX, tableSurfaceY, standZ],
              oil_lamp: [standX, tableSurfaceY, standZ],
              wooden_door: [baseMarkX + fwdX * 0.56 - rightX * 0.14, 0.74, baseMarkZ + fwdZ * 0.56 - rightZ * 0.14],
            };

            if (sp.actorInteraction === 'walk_pickup_drink') {
              initialPos = [baseMarkX - fwdX * 0.72, 0, baseMarkZ - fwdZ * 0.72];
              const middleVerb: InteractionStep['verb'] =
                selectedMeta?.kind === 'readable'
                  ? 'read'
                  : selectedMeta?.kind === 'handheld'
                    ? 'hold'
                    : 'drink';
              demoSteps = [
                { verb: 'walk_to', args: ['table_front'], start_frame: 0, end_frame: 44 },
                { verb: 'pick_up', args: [activeCarryPropId], start_frame: 44, end_frame: 84 },
                { verb: middleVerb, args: [activeCarryPropId], start_frame: 84, end_frame: 146 },
                { verb: 'put_down', args: [activeCarryPropId], start_frame: 146, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              demoStandGroup.visible = true;
              demoStandGroup.position.set(standX, 0, standZ);
              ensureDemoTableProp(activeCarryPropId);
            } else if (sp.actorInteraction === 'drink_cup') {
              demoSteps = [
                { verb: 'drink', args: [activeDrinkPropId], start_frame: 0, end_frame: 180 },
              ];
            } else if (sp.actorInteraction === 'read_prop') {
              demoSteps = [
                { verb: 'read', args: [activeReadPropId], start_frame: 0, end_frame: 180 },
              ];
            } else if (sp.actorInteraction === 'sit_prop') {
              demoSteps = [
                { verb: 'sit', args: ['chair_spot'], start_frame: 0, end_frame: 48 },
                { verb: 'read', args: [activeReadPropId], start_frame: 48, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(baseMarkX - fwdX * 0.08, 0, baseMarkZ - fwdZ * 0.08);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'sit_drink') {
              demoSteps = [
                { verb: 'sit', args: ['chair_spot'], start_frame: 0, end_frame: 48 },
                { verb: 'drink', args: [activeDrinkPropId], start_frame: 48, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(baseMarkX - fwdX * 0.08, 0, baseMarkZ - fwdZ * 0.08);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'hold_lamp_point') {
              demoSteps = [
                { verb: 'carry', args: [activeCarryPropId], start_frame: 0, end_frame: 76 },
                { verb: 'point_at', args: ['point_target'], start_frame: 76, end_frame: 180 },
              ];
            } else if (sp.actorInteraction === 'open_door_lamp') {
              demoSteps = [
                { verb: 'hold', args: [activeLampOrHandheldId], start_frame: 0, end_frame: 28 },
                { verb: 'point_at', args: ['wooden_door'], start_frame: 28, end_frame: 78 },
                { verb: 'open_door', args: ['wooden_door'], start_frame: 78, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              demoDoorGroup.visible = true;
              demoDoorGroup.position.set(baseMarkX + fwdX * 0.54, 0, baseMarkZ + fwdZ * 0.54);
              demoDoorGroup.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'partner_handover') {
              demoSteps = [
                { verb: 'read', args: [activeHandoverPropId], start_frame: 0, end_frame: 74 },
                { verb: 'hand_over', args: [activeHandoverPropId], start_frame: 74, end_frame: 180 },
              ];
            }

            v3InteractionState = evaluateInteractionSequence({
              frame: sceneV3AnimFrame,
              shotStartFrame: 0,
              shotEndFrame: 180,
              steps: demoSteps,
              stageMarks: demoMarks,
              propScenePositions: demoProps,
              actorWorldScale: meterScale,
              initialPos,
              initialYaw: baseYawRad,
              partnerPos: sp.actorInteraction === 'partner_handover' ? handoverPartnerPos : undefined,
            });

            scaleRefHost.root.position.copy(v3InteractionState.actorPosition);
            hostYawRad = v3InteractionState.actorYaw;
            scaleRefHost.root.rotation.set(0, hostYawRad, 0);
            scaleRefHost.setHoldingProp(v3InteractionState.holdingPropId, createStorytellingProp);

            if (sp.actorInteraction === 'open_door_lamp') {
              demoDoorHingePivot.rotation.y = -v3InteractionState.doorOpenAngleRad;
            }

            // Atomic table prop visibility: hidden the exact frame actor grasps it!
            if (sp.actorInteraction === 'walk_pickup_drink') {
              const hiddenOnTable = v3InteractionState.scenePropHiddenId === activeCarryPropId;
              demoTablePropSlot.visible = !hiddenOnTable;
              if (v3InteractionState.placedPropOverride?.propId === activeCarryPropId) {
                demoTablePropSlot.position.copy(v3InteractionState.placedPropOverride.position);
              } else {
                demoTablePropSlot.position.set(standX, tableSurfaceY, standZ);
              }
            }
          } else {
            scaleRefHost.root.position.set(baseMarkX, 0, baseMarkZ);
            scaleRefHost.root.rotation.set(0, hostYawRad, 0);
            scaleRefHost.setHoldingProp(null, createStorytellingProp);
          }

          scaleRefHost.setDirectionalShadow(lightState.keyDir);
          const v3AnimFrame = sp.actorInteraction !== 'idle' ? sceneV3AnimFrame : 0;
          const pose = evaluateActionPose('idle', v3AnimFrame, {
            fps: p.plan.fps,
            mood: 'neutral',
            characterId: 'host_meocam',
            isTalking: false,
            hasProp: Boolean(v3InteractionState?.holdingPropId),
          });
          const squash = scaleRefHost.applyPose(pose, {
            frame: v3AnimFrame,
            fps: p.plan.fps,
            mood: 'neutral',
            rightArmOverride: v3InteractionState?.rightArmIK ?? undefined,
            leftArmOverride: v3InteractionState?.leftArmIK ?? undefined,
            interactionLayer: v3InteractionState
              ? {
                  torsoLeanX: v3InteractionState.torsoLeanX,
                  torsoYawY: v3InteractionState.torsoYawY,
                  headNodX: v3InteractionState.headNodX,
                  headTurnY: v3InteractionState.headTurnY,
                  headTiltZ: v3InteractionState.headTiltZ,
                  sitBlend: v3InteractionState.sitBlend,
                  walkWeight: v3InteractionState.walkWeight,
                  walkPhaseRad: v3InteractionState.walkPhaseRad,
                  cupLiquidLevel01: v3InteractionState.cupLiquidLevel01,
                }
              : undefined,
          });

          // Optional partner actor for OTS / two-shot presets OR live partner_handover showcase
          const partnerSubjSpec = shotSpec.subjects[1];
          const isHandoverDemo = sp.actorInteraction === 'partner_handover';
          let partnerRig: Actor3DRig | null = null;
          let partnerYawRad = 0;
          let partnerSquash = new THREE.Vector3(1, 1, 1);
          if (isHandoverDemo) {
            partnerRig = getOrBuildActor('lao_hac', tier);
            partnerRig.root.visible = true;
            partnerRig.root.scale.setScalar(meterScale);
            partnerRig.root.position.set(handoverPartnerPos[0], 0, handoverPartnerPos[2]);
            partnerYawRad = Math.atan2(
              scaleRefHost.root.position.x - handoverPartnerPos[0],
              scaleRefHost.root.position.z - handoverPartnerPos[2]
            );
            partnerRig.root.rotation.set(0, partnerYawRad, 0);
            partnerRig.setDirectionalShadow(lightState.keyDir);
            const pState = v3InteractionState?.partnerState ?? null;
            partnerRig.setHoldingProp(pState?.holdingPropId ?? null, createStorytellingProp);
            const pPose = evaluateActionPose('idle', v3AnimFrame + 12, {
              fps: p.plan.fps,
              mood: 'neutral',
              characterId: 'lao_hac',
              isTalking: false,
              hasProp: Boolean(pState?.holdingPropId),
            });
            partnerSquash = partnerRig.applyPose(pPose, {
              frame: v3AnimFrame + 12,
              fps: p.plan.fps,
              mood: 'neutral',
              rightArmOverride: pState?.rightArmIK ?? undefined,
              interactionLayer: pState
                ? {
                    torsoLeanX: pState.torsoLeanX,
                    torsoYawY: pState.torsoYawY,
                    headNodX: pState.headNodX,
                    headTurnY: pState.headTurnY,
                  }
                : undefined,
            });
          } else if (partnerSubjSpec) {
            const solvedPartner = solved.subjects[partnerSubjSpec.id];
            const pMark = builtV3.spec.stageMarks.find((m) => m.id === partnerSubjSpec.mark);
            if (pMark || solvedPartner) {
              partnerRig = getOrBuildActor('lao_hac', tier);
              partnerRig.root.visible = true;
              partnerRig.root.scale.setScalar(meterScale);
              partnerRig.root.position.set(
                solvedPartner?.pos[0] ?? pMark!.pos[0],
                0,
                solvedPartner?.pos[2] ?? pMark!.pos[1]
              );
              partnerYawRad = THREE.MathUtils.degToRad(solvedPartner?.yawDeg ?? pMark!.yaw);
              partnerRig.root.rotation.set(0, partnerYawRad, 0);
              partnerRig.setDirectionalShadow(lightState.keyDir);
              partnerRig.setHoldingProp(null, createStorytellingProp);
              const pPose = evaluateActionPose('idle', 14, {
                fps: p.plan.fps,
                mood: 'neutral',
                characterId: 'lao_hac',
                isTalking: false,
                hasProp: false,
              });
              partnerSquash = partnerRig.applyPose(pPose, {
                frame: 14,
                fps: p.plan.fps,
                mood: 'neutral',
              });
            }
          }

          // Apply Studio view mode: Shot | FreeLook | Dollhouse
          if (sp.viewMode === 'Shot') {
            builtV3.updateDollhouseFade([0, 1.5, 2], false);
            applySolvedShotAtFrame({
              camera,
              solved,
              localFrame: 0,
              setCutawayWalls: (walls) => builtV3.setCutawayWalls(walls),
            });
          } else if (sp.viewMode === 'FreeLook') {
            builtV3.setCutawayWalls([]);
            builtV3.updateDollhouseFade([0, 1.5, 2], false);
            const pivot: Vec3 = solved.focusPoint;
            const baseKf = solved.keyframes[0]!;
            const dx0 = baseKf.pos[0] - pivot[0];
            const dz0 = baseKf.pos[2] - pivot[2];
            const baseAzRad = Math.atan2(dx0, dz0);
            const baseDist = Math.max(0.9, Math.hypot(dx0, dz0));
            const clamped = clampFreeLookAngles(
              THREE.MathUtils.radToDeg(orbitRef.current.azimuth),
              THREE.MathUtils.radToDeg(orbitRef.current.elevation)
            );
            const azRad = baseAzRad + THREE.MathUtils.degToRad(clamped.yawDeg);
            const pitchRad = THREE.MathUtils.degToRad(clamped.pitchDeg);
            const radius = baseDist * orbitRef.current.zoom;
            const rawPos: Vec3 = [
              pivot[0] + Math.sin(azRad) * Math.cos(pitchRad) * radius,
              pivot[1] + Math.sin(pitchRad) * radius + 0.14,
              pivot[2] + Math.cos(azRad) * Math.cos(pitchRad) * radius,
            ];
            const safePos = clampToCamVolume(builtV3.spec, rawPos);
            camera.fov = Math.max(32, Math.min(54, baseKf.fov));
            camera.position.set(safePos[0], safePos[1], safePos[2]);
            camera.up.set(0, 1, 0);
            camera.lookAt(pivot[0], pivot[1], pivot[2]);
            camera.updateProjectionMatrix();
          } else {
            // Dollhouse 360° exterior inspection with facing-wall fade + live world backdrop
            builtV3.setCutawayWalls([]);
            const baseOrbitR = Math.max(builtV3.spec.dimsReal.w, builtV3.spec.dimsReal.d) * 0.85 + 3.2;
            const radius = baseOrbitR * orbitRef.current.zoom;
            const azRad = Math.PI * 0.25 + orbitRef.current.azimuth;
            const pitchRad = THREE.MathUtils.clamp(
              0.42 + orbitRef.current.elevation,
              0.14,
              1.15
            );
            const camPos: Vec3 = [
              Math.sin(azRad) * Math.cos(pitchRad) * radius,
              1.0 + Math.sin(pitchRad) * radius,
              Math.cos(azRad) * Math.cos(pitchRad) * radius,
            ];
            builtV3.updateDollhouseFade(camPos, true);
            camera.fov = 44;
            camera.position.set(camPos[0], camPos[1], camPos[2]);
            camera.up.set(0, 1, 0);
            camera.lookAt(0, 1.0, 0);
            camera.updateProjectionMatrix();
          }

          scaleRefHost.updateFaceExpression('neutral', isActorBlinking('host_meocam', v3AnimFrame), 0, {
            frame: v3AnimFrame,
            gazeYawDeg: v3InteractionState?.gazeYawDeg,
            gazePitchDeg: v3InteractionState?.gazePitchDeg,
            mouthOverride: v3InteractionState?.mouthOverride ?? null,
            headYawRelativeToCameraDeg: computeYawRelativeToCameraDeg(
              scaleRefHost.root.position,
              hostYawRad,
              camera.position
            ),
          });
          scaleRefHost.syncOutlineStyle({
            frame,
            viewportHeight: viewportH,
            fovDeg: camera.fov,
            lineBoilEnabled: p.lookDev.lineBoil,
            squashScale: squash,
          });
          if (partnerRig) {
            const pState = v3InteractionState?.partnerState ?? null;
            partnerRig.updateFaceExpression('neutral', isActorBlinking('lao_hac', v3AnimFrame), 0, {
              frame: v3AnimFrame,
              gazeYawDeg: pState?.gazeYawDeg,
              gazePitchDeg: pState?.gazePitchDeg,
              headYawRelativeToCameraDeg: computeYawRelativeToCameraDeg(
                partnerRig.root.position,
                partnerYawRad,
                camera.position
              ),
            });
            partnerRig.syncOutlineStyle({
              frame,
              viewportHeight: viewportH,
              fovDeg: camera.fov,
              lineBoilEnabled: p.lookDev.lineBoil,
              squashScale: partnerSquash,
            });
          }

          if (p.onSceneCameraStatus) {
            const liveSig = `${builtV3.spec.id}:${sp.cameraPresetId}:${sp.aspect}:${sp.activeMarkId}:${sp.trackSubject}:${sp.scaleOverride ?? ''}:${sp.lensOverride ?? ''}:${solved.keyframeHash}`;
            if (liveSig !== lastSceneLiveSig) {
              lastSceneLiveSig = liveSig;
              const f = solved.framing;
              const kg4 = solved.collision.passed && solved.collision.minClearanceM >= 0.348;
              p.onSceneCameraStatus({
                presetId: sp.cameraPresetId,
                aspect: sp.aspect,
                scale: shotSpec.scale,
                fov: solved.fov,
                eyeScreenY: f.eyeScreenY,
                headroomFrac: f.headroomFrac,
                subjectFillFrac: f.subjectFillFrac,
                faceVisibilityPct: f.faceVisibilityPct,
                minClearanceM: solved.collision.minClearanceM,
                collisionStep: solved.collision.stepTaken,
                cutawayWalls: solved.cutawayWalls,
                kg1: f.kg1SafeAndHeadPassed,
                kg2: f.kg2EyeAndHeadroomPassed,
                kg3: f.kg3FillPassed,
                kg4,
                kg5: f.kg5FaceVisibilityPassed,
                kg12: f.kg12FovPassed,
                allPassed:
                  f.kg1SafeAndHeadPassed &&
                  f.kg2EyeAndHeadroomPassed &&
                  f.kg3FillPassed &&
                  kg4 &&
                  f.kg5FaceVisibilityPassed &&
                  f.kg12FovPassed,
                issues: f.issues,
              });
            }
          }

          fxLayer.update([], frame, tier, 'scene_preview');
          renderer.render(scene, camera);
          return;
        }

        // STAGE MODE (Episode playback & deterministic contact sheet rendering)
        const shot = customShot ?? findShotForFrame(p.plan, frame);
        const aspect = customAspect ?? p.aspect;
        const sceneSpec = getSceneSpecById(shot.env);
        const timeOfDay: TimeOfDay = shot.time_of_day ?? sceneSpec.lighting.default_time;
        const built = getOrBuildScene(sceneSpec.id, timeOfDay, sceneSpec.seed, tier);
        const sceneKey = `${sceneSpec.id}:${timeOfDay}:${sceneSpec.seed}`;

        if (activeSceneKey !== sceneKey) {
          activeSceneKey = sceneKey;
          sceneCache.forEach((s, k) => {
            s.group.visible = k === sceneKey;
          });
        }
        applyBuiltSceneLighting(built, tier);
        built.updateAtmosphere(frame);

        // Stepped "on twos" quantization applied BEFORE IK & prop attachment (Section 2A.4)
        const fastWindows =
          shot.action === 'shock_jump'
            ? [{ startFrame: shot.time.start_frame, endFrame: shot.time.start_frame + 7 }]
            : undefined;
        const actorFrame = resolveActorSampleFrame(frame, {
          enabled: p.lookDev.steppedTwos,
          fastWindows,
        });

        // Primary speaker rig
        const primaryActor = getOrBuildActor(shot.speaker, tier);
        primaryActor.root.visible = true;
        primaryActor.setDirectionalShadow(built.spec.lighting.key_dir);

        // Resolve partner mark early so `look_at(partnerId)`, `point_at(partnerId)`, and `hand_over` target the real partner!
        const hasPartner = Boolean(shot.partner && shot.partner !== shot.speaker);
        const stagePartnerMark = built.stageMarksWorld.partner ?? ([1.35, 0, 0.1] as const);
        const enrichedStageMarks: Record<string, readonly [number, number, number]> = hasPartner && shot.partner
          ? {
              ...built.stageMarksWorld,
              partner: [stagePartnerMark[0], 1.35, stagePartnerMark[2]],
              [shot.partner]: [stagePartnerMark[0], 1.35, stagePartnerMark[2]],
            }
          : built.stageMarksWorld;

        // Evaluate v2 pure interaction sequence (`act=`) if present
        const hasActSteps = (shot.act?.length ?? 0) > 0;
        const interactionState = hasActSteps
          ? evaluateInteractionSequence({
              frame: actorFrame,
              shotStartFrame: shot.time.start_frame,
              shotEndFrame: shot.time.end_frame,
              steps: shot.act!,
              stageMarks: enrichedStageMarks,
              propScenePositions: built.propWorldPositions,
              obstacles: built.navObstacles,
              partnerPos: hasPartner ? stagePartnerMark : undefined,
            })
          : null;

        const defaultCenter = built.stageMarksWorld.center ?? [0, 0, 0.25];
        if (interactionState) {
          primaryActor.root.position.copy(interactionState.actorPosition);
          primaryActor.root.rotation.set(0, interactionState.actorYaw, 0);
        } else {
          primaryActor.root.position.set(defaultCenter[0], 0, defaultCenter[2]);
          primaryActor.root.rotation.set(0, shot.partner ? 0.32 : 0, 0);
        }

        const effectiveProp = interactionState ? interactionState.holdingPropId : shot.holding_prop;
        primaryActor.setHoldingProp(effectiveProp, createStorytellingProp);

        // Synchronize scene props & hinged doors atomically (zero duplicate cup when picked up!)
        built.syncInteractiveState({
          hiddenPropId: interactionState?.scenePropHiddenId ?? null,
          placedPropOverride: interactionState?.placedPropOverride ?? null,
          doorOpenAngleRad: interactionState?.doorOpenAngleRad ?? 0,
        });

        // Lip-sync active status from timings.json
        const activeTimeSec = frame / p.plan.fps;
        const baseOffset =
          p.plan.format === 'short_9x16' && p.plan.shots[0]
            ? (p.timings.lines.find((l) => l.id === p.plan.shots[0]!.line_ids[0])?.start ?? 0)
            : 0;
        const isTalking = p.timings.lines.some((line) => {
          const s = line.start - baseOffset;
          const e = line.end - baseOffset;
          return activeTimeSec >= s && activeTimeSec <= e;
        });

        const rawAction = customShot ? shot.action : (p.overrideAction ?? shot.action);
        // Prevent walking in place once `walk_to` completes and stationary verbs (look_at/pick_up/drink) take over!
        const actionToRun: ActionType =
          interactionState &&
          rawAction === 'walk' &&
          interactionState.walkWeight < 0.05 &&
          interactionState.activeVerb !== 'walk_to'
            ? 'idle'
            : rawAction;
        const cameraToRun = customShot ? shot.camera_intent : (p.overrideCamera ?? shot.camera_intent);

        const pose = evaluateActionPose(actionToRun, actorFrame, {
          fps: p.plan.fps,
          mood: shot.mood,
          characterId: primaryActor.characterId,
          isTalking,
          hasProp: effectiveProp !== null,
        });

        const primarySquash = primaryActor.applyPose(pose, {
          frame: actorFrame,
          fps: p.plan.fps,
          mood: shot.mood,
          rightArmOverride: interactionState?.rightArmIK ?? undefined,
          leftArmOverride: interactionState?.leftArmIK ?? undefined,
          interactionLayer: interactionState
            ? {
                torsoLeanX: interactionState.torsoLeanX,
                torsoYawY: interactionState.torsoYawY,
                headNodX: interactionState.headNodX,
                headTurnY: interactionState.headTurnY,
                headTiltZ: interactionState.headTiltZ,
                sitBlend: interactionState.sitBlend,
                walkWeight: interactionState.walkWeight,
                walkPhaseRad: interactionState.walkPhaseRad,
                cupLiquidLevel01: interactionState.cupLiquidLevel01,
              }
            : undefined,
        });

        // Camera Rig evaluation (smooth, NEVER stepped on twos!)
        const shotLocalFrame = Math.max(0, frame - shot.time.start_frame);
        const shotTotalFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
        applyCameraRigFrame(camera, {
          intent: cameraToRun,
          aspect,
          shotLocalFrame,
          shotTotalFrames,
          orbitOffsetAzimuth: customShot ? 0 : orbitRef.current.azimuth,
          orbitOffsetElevation: customShot ? 0 : orbitRef.current.elevation,
          orbitZoomScale: customShot ? 1 : orbitRef.current.zoom,
          subjectAnchorWorld: [
            primaryActor.root.position.x,
            primaryActor.root.position.y,
            primaryActor.root.position.z,
          ],
        });

        const primaryYawRelCam = computeYawRelativeToCameraDeg(
          primaryActor.root.position,
          primaryActor.root.rotation.y,
          camera.position
        );
        const mouthOpen =
          interactionState?.mouthOverride === 'sip'
            ? 0
            : computeMouthOpen(actorFrame, p.plan.fps, isTalking);
        primaryActor.updateFaceExpression(
          shot.mood,
          isActorBlinking(primaryActor.characterId, actorFrame),
          mouthOpen,
          {
            frame: actorFrame,
            gazeYawDeg: interactionState?.gazeYawDeg,
            gazePitchDeg: interactionState?.gazePitchDeg,
            mouthOverride: interactionState?.mouthOverride ?? null,
            headYawRelativeToCameraDeg: primaryYawRelCam,
          }
        );
        primaryActor.syncOutlineStyle({
          frame: actorFrame,
          viewportHeight: viewportH,
          fovDeg: camera.fov,
          lineBoilEnabled: p.lookDev.lineBoil,
          squashScale: primarySquash,
        });

        // Optional Dialogue Partner Actor (2-character blocking + reciprocal hand_over & active listening)
        if (hasPartner && shot.partner) {
          const partnerActor = getOrBuildActor(shot.partner, tier);
          if (partnerActor !== primaryActor) {
            const partnerMark = stagePartnerMark;
            partnerActor.root.visible = true;
            partnerActor.root.position.set(partnerMark[0], 0, partnerMark[2]);
            const faceToPrimary = Math.atan2(
              primaryActor.root.position.x - partnerMark[0],
              primaryActor.root.position.z - partnerMark[2]
            );
            partnerActor.root.rotation.set(0, faceToPrimary, 0);
            partnerActor.setDirectionalShadow(built.spec.lighting.key_dir);

            const pState = interactionState?.partnerState ?? null;
            partnerActor.setHoldingProp(pState?.holdingPropId ?? null, createStorytellingProp);

            const pPose = evaluateActionPose('idle', actorFrame + 18, {
              fps: p.plan.fps,
              mood: shot.mood,
              characterId: partnerActor.characterId,
              isTalking: false,
              hasProp: Boolean(pState?.holdingPropId),
            });
            const listeningNod = !pState && isTalking ? Math.sin(actorFrame * 0.14) * 0.045 : 0;
            const pSquash = partnerActor.applyPose(pPose, {
              frame: actorFrame + 18,
              fps: p.plan.fps,
              mood: shot.mood,
              rightArmOverride: pState?.rightArmIK ?? undefined,
              interactionLayer: pState
                ? {
                    torsoLeanX: pState.torsoLeanX,
                    torsoYawY: pState.torsoYawY,
                    headNodX: pState.headNodX,
                    headTurnY: pState.headTurnY,
                  }
                : listeningNod !== 0
                  ? { headNodX: listeningNod }
                  : undefined,
            });
            partnerActor.updateFaceExpression(
              shot.mood,
              isActorBlinking(partnerActor.characterId, actorFrame),
              0,
              {
                frame: actorFrame,
                gazeYawDeg: pState?.gazeYawDeg ?? 0,
                gazePitchDeg: pState?.gazePitchDeg ?? (isTalking ? 2 : 0),
                headYawRelativeToCameraDeg: computeYawRelativeToCameraDeg(
                  partnerActor.root.position,
                  faceToPrimary,
                  camera.position
                ),
              }
            );
            partnerActor.syncOutlineStyle({
              frame: actorFrame,
              viewportHeight: viewportH,
              fovDeg: camera.fov,
              lineBoilEnabled: p.lookDev.lineBoil,
              squashScale: pSquash,
            });
          }
        }

        // Procedural 2D FX Billboards (explicit shot.fx + verb triggeredFx)
        const fxRequests: ActiveFx2dRequest[] = [];
        if (p.lookDev.fx2d) {
          const combinedFx = Array.from(
            new Set<Fx2dType>([
              ...(shot.fx ?? []),
              ...(interactionState?.triggeredFx ?? []),
            ])
          );
          primaryActor.getHeadTopWorldPos(tempHeadTop);
          combinedFx.forEach((fxType, idx) => {
            const isGroundFx = fxType === 'dust_puff';
            const anchor = isGroundFx
              ? new THREE.Vector3(
                  primaryActor.root.position.x - 0.18,
                  0.22,
                  primaryActor.root.position.z + 0.12
                )
              : new THREE.Vector3(
                  tempHeadTop.x + (idx === 0 ? 0.36 : -0.36),
                  tempHeadTop.y + 0.08,
                  tempHeadTop.z
                );
            fxRequests.push({
              type: fxType,
              anchorWorldPos: anchor,
              scale: isGroundFx ? 0.52 : 0.44,
            });
          });
        }
        fxLayer.update(fxRequests, actorFrame, tier, `${shot.shot_id}_${primaryActor.characterId}`);

        renderer.render(scene, camera);

        if (!customShot && p.onTelemetryUpdate) {
          const gCheck = assertGrounded(pose);
          p.onTelemetryUpdate({
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            grounded: gCheck.grounded,
            minFootY: gCheck.minFootY,
            isSoftwareGl,
          });
        }
      };

      engineRef.current = {
        renderer,
        scene,
        camera,
        isSoftwareGl,
        renderDeterministicFrame,
      };

      const resize = () => {
        if (!container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      resize();
      const ro = new ResizeObserver(() => {
        resize();
        requestRenderRef.current();
      });
      ro.observe(container);

      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastPlayTimestamp = performance.now();

      function afterDraw(cb: () => void) {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          renderDeterministicFrame(propsRef.current.currentFrame);
          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) {
              requestRender();
            }
          };
          if (isSoftwareGl) {
            afterDraw(done);
          } else {
            done();
          }
        });
      }
      requestRenderRef.current = requestRender;

      function playbackTick() {
        if (disposed) return;
        const p = propsRef.current;
        if (p.isPlaying && p.inspectorMode === 'stage') {
          const now = performance.now();
          const dtSec = Math.min(0.25, (now - lastPlayTimestamp) / 1000);
          lastPlayTimestamp = now;
          const deltaFrames = Math.max(1, Math.round(dtSec * p.plan.fps));
          const nextFrame = (p.currentFrame + deltaFrames) % Math.max(1, p.plan.total_frames);
          p.onFrameAdvance(nextFrame);
          renderDeterministicFrame(nextFrame);
          if (isSoftwareGl) {
            afterDraw(playbackTick);
          } else {
            frameId = requestAnimationFrame(playbackTick);
          }
        } else if (
          p.inspectorMode === 'character' &&
          p.characterPreview.actionMode !== 'idle'
        ) {
          workshopAnimFrame = (workshopAnimFrame + 1) % 300;
          renderDeterministicFrame(p.currentFrame);
          if (isSoftwareGl) {
            afterDraw(playbackTick);
          } else {
            frameId = window.setTimeout(playbackTick, 33);
          }
        } else if (
          p.inspectorMode === 'scene' &&
          p.scenePreview.actorInteraction !== 'idle'
        ) {
          sceneV3AnimFrame = (sceneV3AnimFrame + 1) % 180;
          renderDeterministicFrame(p.currentFrame);
          if (isSoftwareGl) {
            afterDraw(playbackTick);
          } else {
            frameId = window.setTimeout(playbackTick, 33);
          }
        } else {
          lastPlayTimestamp = performance.now();
          frameId = window.setTimeout(playbackTick, 120);
        }
      }

      renderDeterministicFrame(propsRef.current.currentFrame);
      frameId = window.setTimeout(playbackTick, 120);

      // Pointer drag-to-orbit inspection on canvas
      const dom = renderer.domElement;
      const onPointerDown = (e: PointerEvent) => {
        orbitRef.current.dragging = true;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        dom.setPointerCapture(e.pointerId);
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!orbitRef.current.dragging) return;
        const dx = e.clientX - orbitRef.current.lastX;
        const dy = e.clientY - orbitRef.current.lastY;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        orbitRef.current.azimuth -= dx * 0.007;
        orbitRef.current.elevation -= dy * 0.005;
        requestRender();
      };
      const onPointerUp = (e: PointerEvent) => {
        orbitRef.current.dragging = false;
        if (dom.hasPointerCapture(e.pointerId)) {
          dom.releasePointerCapture(e.pointerId);
        }
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const isCharMode = propsRef.current.inspectorMode === 'character';
        const minZ = isCharMode ? WORKSHOP.camera.dollyScaleRange[0] : 0.55;
        const maxZ = isCharMode ? WORKSHOP.camera.dollyScaleRange[1] : 1.75;
        orbitRef.current.zoom = THREE.MathUtils.clamp(
          orbitRef.current.zoom + e.deltaY * 0.0008,
          minZ,
          maxZ
        );
        requestRender();
      };
      const onDoubleClick = () => {
        orbitRef.current.azimuth = 0;
        orbitRef.current.elevation = 0;
        orbitRef.current.zoom = 1;
        requestRender();
      };

      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      dom.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('wheel', onWheel, { passive: false });
      dom.addEventListener('dblclick', onDoubleClick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('wheel', onWheel);
        dom.removeEventListener('dblclick', onDoubleClick);
        dom.removeEventListener('webglcontextlost', handleContextLost);
        dom.removeEventListener('webglcontextrestored', handleContextRestored);
        if (customWorkshopBuilt) {
          actorsRoot.remove(customWorkshopBuilt.root);
          customWorkshopBuilt.dispose();
          customWorkshopBuilt = null;
        }
        sceneV3DemoRoot.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m?.dispose());
          }
        });
        sceneV3Root.remove(sceneV3DemoRoot);
        sceneV3Cache.forEach((v3) => v3.dispose());
        sceneV3Cache.clear();
        envTex.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // Trigger on-demand render whenever live parameters change
    useEffect(() => {
      if (!props.isPlaying || props.inspectorMode !== 'stage') {
        requestRenderRef.current();
      }
    }, [
      props.currentFrame,
      props.aspect,
      props.qualityTier,
      props.overrideAction,
      props.overrideCamera,
      props.plan,
      props.isPlaying,
      props.lookDev,
      props.inspectorMode,
      props.characterPreview,
      props.scenePreview,
    ]);

    useImperativeHandle(ref, () => ({
      resetOrbitOffset: () => {
        orbitRef.current.azimuth = 0;
        orbitRef.current.elevation = 0;
        orbitRef.current.zoom = 1;
        requestRenderRef.current();
      },
      captureCurrentStill: () => {
        const eng = engineRef.current;
        if (!eng) return null;
        eng.renderDeterministicFrame(propsRef.current.currentFrame);
        return eng.renderer.domElement.toDataURL('image/png');
      },
      captureThumbnail1280x720: (headline: string, channelName: string) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const prevW = eng.renderer.domElement.clientWidth || 1280;
        const prevH = eng.renderer.domElement.clientHeight || 720;
        eng.camera.aspect = 16 / 9;
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(1280, 720, false);
        eng.renderDeterministicFrame(propsRef.current.currentFrame, undefined, '16x9');

        const out = document.createElement('canvas');
        out.width = 1280;
        out.height = 720;
        const ctx = out.getContext('2d');
        if (ctx) {
          ctx.drawImage(eng.renderer.domElement, 0, 0, 1280, 720);
          const grad = ctx.createLinearGradient(0, 380, 0, 720);
          grad.addColorStop(0, 'rgba(18, 15, 13, 0)');
          grad.addColorStop(0.55, 'rgba(18, 15, 13, 0.72)');
          grad.addColorStop(1, 'rgba(18, 15, 13, 0.94)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 380, 1280, 340);

          ctx.fillStyle = TOKENS.colors.captionAccent;
          ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(channelName.toUpperCase(), 56, 560);

          ctx.font = '700 56px "Bricolage Grotesque", sans-serif';
          const shortTitle = headline.length > 52 ? `${headline.slice(0, 50)}…` : headline;
          ctx.lineWidth = 10;
          ctx.strokeStyle = TOKENS.colors.outline;
          ctx.strokeText(shortTitle, 56, 634);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(shortTitle, 56, 634);
        }

        eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(prevW, prevH, false);
        eng.renderDeterministicFrame(propsRef.current.currentFrame);

        return out.toDataURL('image/png');
      },
      captureContactSheet: (targetPlan: ShotPlan) => {
        const eng = engineRef.current;
        if (!eng) return [];
        const prevW = eng.renderer.domElement.clientWidth || 960;
        const prevH = eng.renderer.domElement.clientHeight || 540;
        const thumbW = targetPlan.format === 'short_9x16' ? 270 : 390;
        const thumbH = targetPlan.format === 'short_9x16' ? 480 : 220;
        const targetAspect: AspectMode = targetPlan.format === 'short_9x16' ? '9x16' : '16x9';

        eng.camera.aspect = thumbW / thumbH;
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(thumbW, thumbH, false);

        const stills: ContactSheetStill[] = [];
        for (const shot of targetPlan.shots) {
          const midFrame = Math.floor((shot.time.start_frame + shot.time.end_frame) / 2);
          eng.renderDeterministicFrame(midFrame, shot, targetAspect);
          stills.push({
            shotId: shot.shot_id,
            env: shot.env,
            cameraIntent: shot.camera_intent,
            action: shot.action,
            dataUrl: eng.renderer.domElement.toDataURL('image/jpeg', 0.86),
          });
        }

        eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(prevW, prevH, false);
        eng.renderDeterministicFrame(propsRef.current.currentFrame);
        return stills;
      },
    }));

    // Deterministic Paper Grain + Halation + Vignette post state
    const paperGrainUrl = useMemo(() => getPaperGrainDataUrl(), []);
    const postState = evaluateStylizedPostState(
      props.currentFrame,
      props.qualityTier,
      props.lookDev.postFx
    );

    const baseOffsetFrames =
      props.plan.format === 'short_9x16' && props.plan.shots[0]
        ? Math.round(
            (props.timings.lines.find((l) => l.id === props.plan.shots[0]!.line_ids[0])?.start ??
              0) * props.plan.fps
          )
        : 0;
    const activeCaption =
      props.inspectorMode === 'stage'
        ? getActiveCaptionAtFrame(captionGroupsRef.current, props.currentFrame + baseOffsetFrames)
        : null;

    const isPortraitFrame =
      (props.aspect === '9x16' && props.inspectorMode === 'stage') ||
      (props.inspectorMode === 'scene' && props.scenePreview.aspect === '9:16');
    const frameAspectClass = isPortraitFrame
      ? 'h-full aspect-[9/16] max-w-full'
      : 'w-full max-w-[1280px] aspect-[16/9] max-h-full';

    const sidePadding = props.inspectorMode !== 'stage' ? 'sm:pr-[410px]' : '';

    return (
      <div
        className={`relative w-full h-full flex items-center justify-center bg-[#0f0d0c] overflow-hidden select-none transition-[padding] duration-200 ${sidePadding}`}
      >
        <div
          className={`relative ${frameAspectClass} bg-[#161b2e] overflow-hidden border border-white/10 shadow-2xl`}
        >
          {/* Isolated WebGL Mount Container */}
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Deterministic Painterly Paper Grain Layer (disabled in pure Studio Workshop mode) */}
          {!(props.inspectorMode === 'character' && props.characterPreview.workshopMode === 'studio') &&
            postState.grainVisible &&
            paperGrainUrl && (
              <div
                className="pointer-events-none absolute inset-0 z-[5] mix-blend-overlay"
                style={{
                  opacity: postState.grainOpacity,
                  backgroundImage: `url(${paperGrainUrl})`,
                  backgroundRepeat: 'repeat',
                  backgroundPosition: `${postState.grainOffsetX}px ${postState.grainOffsetY}px`,
                }}
              />
            )}

          {/* Warm Halation Glow on High Tier + Subtle Painterly Vignette */}
          {!(props.inspectorMode === 'character' && props.characterPreview.workshopMode === 'studio') &&
            postState.vignetteOpacity > 0 && (
              <div
                className="pointer-events-none absolute inset-0 z-[6]"
                style={{
                  background: postState.halationVisible
                    ? `radial-gradient(circle at 50% 42%, rgba(255, 198, 128, 0.08) 0%, transparent 48%, rgba(12, 10, 14, ${postState.vignetteOpacity}) 100%)`
                    : `radial-gradient(circle at 50% 50%, transparent 56%, rgba(12, 10, 14, ${postState.vignetteOpacity}) 100%)`,
                }}
              />
            )}

          {/* 390px Mobile Portrait Framing Guide Overlay (Character Workshop only) */}
          {props.inspectorMode === 'character' && props.characterPreview.showMobileFrame390 && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="h-[92%] aspect-[9/16] border-2 border-dashed border-[#ffd84a]/85 rounded-sm relative shadow-[0_0_0_9999px_rgba(12,10,9,0.48)]">
                <span className="absolute top-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[#141210]/90 text-[10px] font-mono text-[#ffd84a] whitespace-nowrap rounded border border-[#ffd84a]/40">
                  Khung 390px (9:16)
                </span>
              </div>
            </div>
          )}

          {/* Scene V3 Composition Overlay: Rule of Thirds + 10% Safe Area + Eye-line band */}
          {props.inspectorMode === 'scene' && props.scenePreview.showGridOverlay && (
            <div className="pointer-events-none absolute inset-0 z-10">
              {/* Rule of Thirds grid */}
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/15" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/15" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/15" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/15" />
              {/* Eye-line target band (28% - 40%) */}
              <div className="absolute left-0 right-0 top-[28%] h-[12%] border-y border-dashed border-[#38bdf8]/35 bg-[#38bdf8]/5" />
              {/* 10% Safe Area rectangle */}
              <div className="absolute inset-[10%] border border-dashed border-[#ffd84a]/50" />
              {/* Centered 9:16 portrait crop guide when viewing 16:9 */}
              {props.scenePreview.aspect === '16:9' && (
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 aspect-[9/16] border-x border-dashed border-[#f97316]/45" />
              )}
            </div>
          )}

          {/* Scene V3 Floating Studio Orbit Bar (solid dark surface, zero backdrop-blur) */}
          {props.inspectorMode === 'scene' && props.onChangeScenePreview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
              <StudioOrbitModeBar
                mode={props.scenePreview.viewMode}
                onChange={(mode) => {
                  orbitRef.current.azimuth = 0;
                  orbitRef.current.elevation = 0;
                  orbitRef.current.zoom = 1;
                  props.onChangeScenePreview?.({ ...props.scenePreview, viewMode: mode });
                }}
              />
            </div>
          )}

          {/* Floating Character Workshop Toolbar (solid dark surface, zero backdrop-blur) */}
          {props.inspectorMode === 'character' && props.onChangeCharacterPreview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[96%] bg-[#161311]/95 border border-white/12 rounded-lg px-2.5 py-2 shadow-2xl flex flex-wrap items-center justify-center gap-2 text-[11px]">
              {/* Mode Toggle: Studio | Context */}
              <div className="flex items-center p-0.5 bg-[#24201c] border border-white/10 rounded">
                {(
                  [
                    ['studio', 'Studio'],
                    ['context', 'Bối cảnh'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      props.onChangeCharacterPreview?.({
                        ...props.characterPreview,
                        workshopMode: m,
                      })
                    }
                    className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                      props.characterPreview.workshopMode === m
                        ? 'bg-[#f97316] text-[#141210] font-semibold'
                        : 'text-[#b8afa3] hover:text-[#f5f2eb]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="w-px h-4 bg-white/12 hidden sm:block" />

              {/* 6 Camera Presets */}
              <div className="flex items-center flex-wrap gap-1">
                {ALL_WORKSHOP_PRESETS.map((preset) => {
                  const active = props.characterPreview.cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        props.onChangeCharacterPreview?.({
                          ...props.characterPreview,
                          cameraPreset: preset.id,
                        })
                      }
                      className={`px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a] font-medium'
                          : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-4 bg-white/12 hidden sm:block" />

              {/* Fit, 390px Frame, Scale Grid, Backdrop Swatches */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    orbitRef.current.azimuth = 0;
                    orbitRef.current.elevation = 0;
                    orbitRef.current.zoom = 1;
                    props.onChangeCharacterPreview?.({
                      ...props.characterPreview,
                      fitTrigger: props.characterPreview.fitTrigger + 1,
                    });
                  }}
                  title="Tự căn gọn nhân vật vào khung hình (Fit)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/12 bg-[#24201c] text-[#f5f2eb] hover:border-[#ffd84a] hover:text-[#ffd84a] transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  Fit
                </button>

                <button
                  type="button"
                  onClick={() =>
                    props.onChangeCharacterPreview?.({
                      ...props.characterPreview,
                      showMobileFrame390: !props.characterPreview.showMobileFrame390,
                    })
                  }
                  title="Bật/tắt khung kiểm tra di động 390px"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                    props.characterPreview.showMobileFrame390
                      ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a]'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  390px
                </button>

                {props.characterPreview.workshopMode === 'studio' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        props.onChangeCharacterPreview?.({
                          ...props.characterPreview,
                          showScaleGrid: !props.characterPreview.showScaleGrid,
                        })
                      }
                      title="Bật/tắt lưới tỷ lệ 1.0 CH, cửa 2.0m & bàn 0.75m"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                        props.characterPreview.showScaleGrid
                          ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a]'
                          : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                      }`}
                    >
                      <Grid3X3 className="w-3 h-3" />
                      Lưới tỷ lệ
                    </button>

                    <div className="flex items-center gap-1 pl-1">
                      {WORKSHOP.stage.backdropOptions.map((opt) => {
                        const active = props.characterPreview.backdropHex === opt.hex;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={`Màu nền: ${opt.label}`}
                            aria-label={`Màu nền ${opt.label}`}
                            onClick={() =>
                              props.onChangeCharacterPreview?.({
                                ...props.characterPreview,
                                backdropHex: opt.hex,
                              })
                            }
                            style={{ backgroundColor: opt.hex }}
                            className={`w-4 h-4 rounded-sm border transition-transform ${
                              active
                                ? 'border-[#ffd84a] scale-110'
                                : 'border-white/25 hover:border-white/60'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* WebGL Context Lost Fallback */}
          {contextLost && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#141210] text-center p-6">
              <p className="font-display text-lg font-semibold text-[#f5f2eb]">
                WebGL tạm gián đoạn
              </p>
              <p className="text-sm text-[#a69d92] mt-1">
                Đang chờ khôi phục ngữ cảnh đồ họa 3D.
              </p>
            </div>
          )}

          {/* 9:16 Shorts Safe Area Guide (bottom 20%, right 15%) */}
          {props.inspectorMode === 'stage' && props.showSafeArea && props.aspect === '9x16' && (
            <div className="pointer-events-none absolute inset-0 z-10">
              <div
                className="absolute bottom-0 left-0 right-0 bg-[#ef4444]/15 border-t border-dashed border-[#ef4444]/70 flex items-center justify-center"
                style={{ height: `${TOKENS.safeArea.short9x16.bottomRatio * 100}%` }}
              >
                <span className="text-[11px] font-mono text-[#fca5a5]">
                  Vùng giao diện Shorts (20% đáy)
                </span>
              </div>
              <div
                className="absolute top-0 bottom-0 right-0 bg-[#ef4444]/15 border-l border-dashed border-[#ef4444]/70 flex items-center justify-center"
                style={{ width: `${TOKENS.safeArea.short9x16.rightRatio * 100}%` }}
              >
                <span className="text-[10px] font-mono text-[#fca5a5] -rotate-90 whitespace-nowrap">
                  15% nút tương tác
                </span>
              </div>
            </div>
          )}

          {/* WordPopCaptions Overlay positioned via TOKENS.caption.yRatio */}
          {activeCaption && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-10 flex justify-center px-6"
              style={{
                top: `${
                  props.aspect === '9x16'
                    ? Math.min(TOKENS.caption.yRatio, 0.66) * 100
                    : TOKENS.caption.yRatio * 100
                }%`,
                paddingRight: props.aspect === '9x16' ? '16%' : undefined,
              }}
            >
              <div className="text-center font-display font-bold tracking-tight leading-none">
                {activeCaption.text.split(' ').map((word, idx) => (
                  <span
                    key={`${activeCaption.lineId}-${idx}`}
                    className={`inline-block mx-1 ${
                      props.aspect === '9x16' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                    }`}
                    style={{
                      color:
                        idx === activeCaption.accentWordIndex
                          ? TOKENS.colors.captionAccent
                          : TOKENS.colors.captionPrimary,
                      textShadow:
                        '-3px -3px 0 #120f0d, 3px -3px 0 #120f0d, -3px 3px 0 #120f0d, 3px 3px 0 #120f0d, 0 5px 12px rgba(0,0,0,0.65)',
                    }}
                  >
                    {word}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
