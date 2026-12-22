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
  isActorBlinking,
} from '../../studio-core/src/engine/actions/types';
import { evaluateLipSyncAtTime, type TtsAudioMap } from '../studio/lipSync';
import {
  DEFAULT_CAPTION_STYLE,
  drawKaraokeCaptionOnCanvas,
  getActiveKaraokeDisplay,
  type CaptionStyleId,
} from '../studio/karaokeCaption';
import { drawExplainerDiagramOnCanvas } from '../studio/explainerDiagram';
import {
  checkFfmpegServerAvailable,
  computeRecommendedBitrate,
  exportFfmpegMp4,
  exportSeekableMp4,
  isWebCodecsMp4Supported,
} from '../studio/mp4Exporter';
import {
  compositeSceneTransition,
} from '../studio/sceneTransition';
import {
  buildUnifiedTimelineIndex,
  sampleUnifiedTimeline,
} from '../studio/unifiedTimeline';
import {
  applyCameraRigFrame,
  applySubtitleSafeZoneGuard,
} from '../../studio-core/src/engine/CameraRig3D';
import { setGlobalRendererMaxAnisotropy } from '../../studio-core/src/engine/textureFiltering';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
  resolveActiveCameraBeat,
  type SceneCameraObstacles,
} from '../../studio-core/src/engine/CinematicCameraController';
import {
  evaluateObjectCollisions,
  evaluatePathMotion,
  type DynamicColliderBody,
} from '../../studio-core/src/engine/physics/PathTrafficPhysics3D';
import { applyStatefulSubPartAnimation } from '../../studio-core/src/engine/props/DiegeticSurface3D';
import {
  ExplainerDiagram3DStage,
  shouldRenderDiagramIn3D,
} from '../../studio-core/src/engine/props/ExplainerDiagram3D';
import { playDiagramTingChime } from '../studio/diagramChimeAudio';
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
import { ParticleFX3D, type ParticleFx3dRequest } from '../../studio-core/src/engine/fx/ParticleFX3D';
import { resolveAssetWorldAnchors } from '../../studio-core/src/engine/interaction/propAnchors';
import type { RigStyleId } from '../../studio-core/src/registry/enums';
import {
  evaluateInteractionSequence,
  worldToShoulderLocal,
  type SeatTargetSpec,
} from '../../studio-core/src/engine/interaction/verbs';
import { solveTwoBoneArmIK } from '../../studio-core/src/engine/rig/ik';
import { LightingRig3D } from '../../studio-core/src/engine/LightingRig3D';
import { WeatherController3D } from '../../studio-core/src/engine/environment/WeatherController3D';
import { LightingController3D } from '../../studio-core/src/engine/environment/LightingController3D';
import {
  evaluateCrowdFrame,
  MAX_CROWD_ACTORS,
  MIN_ACTOR_SPACING_M,
} from '../../studio-core/src/engine/crowd/CrowdController3D';
import { buildSceneFromSpec, type BuiltSceneV2 } from '../../studio-core/src/engine/scene/SceneBuilder';
import {
  evaluateStylizedPostState,
  getPaperGrainDataUrl,
} from '../../studio-core/src/engine/style/post';
import { resolveActorSampleFrame } from '../../studio-core/src/engine/style/quantize';
import {
  CHARACTER_PRESETS,
  getCharacterSpecById,
  workshopSpecToStageSpec,
} from '../../studio-core/src/content/characters/presets';
import {
  getSceneSpecById,
  STORYTELLING_SCENES,
} from '../../studio-core/src/content/scenes/presets';
import {
  createStorytellingProp,
  getInteractivePropMeta,
} from '../../studio-core/src/packs/storytelling/props';
import type { Shot, ShotPlan, Timings } from '../../studio-core/src/schemas';
import {
  CharacterSpecSchema,
  type CharacterSpec,
  type Fx2dType,
  type InteractionStep,
} from '../../studio-core/src/schemas/v2';
import {
  interpolateAssetTransform,
  type AssetAnimationState,
  type EvaluatedAssetTransform,
  type GraphicStyle,
  type PlacedSceneAsset,
  type StudioAsset,
} from '../studio/assetLibrary';
import {
  animateAssetMesh3D,
  buildAssetMesh3D,
  type BuiltAsset3D,
} from '../studio/assetMesh3D';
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
import { resolveSceneSeatTargets } from '../scene/marks';
import { clampFreeLookAngles, clampToCamVolume } from '../scene/camVolume';
import { buildShotSpecFromPreset } from '../camera/presets';
import { solveShot } from '../camera/solveShot';
import { applySolvedShotAtFrame } from '../engine/CameraRig3D';
import { StudioOrbitModeBar } from '../studio/StudioOrbit';
import {
  assertCharacterGrounded,
  buildCharacter,
  CHARACTER_ARCHETYPES,
  resolveSpec,
  type BuiltCharacter,
  type CharacterWorkshopSpec,
} from '../../studio-core/src/character';
import { computeWorkshopSitMetrics } from '../../studio-core/src/character/anim/secondaryAnim';
import type { SavedProjectCharacter } from '../studio/projectRegistry';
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

export interface VideoRenderProgress {
  frame: number;
  totalFrames: number;
  percent: number;
  shotId: string;
  env: string;
}

export interface RenderEpisodeVideoOptions {
  plan: ShotPlan;
  timings: Timings;
  ttsAudioMap?: TtsAudioMap;
  includeCaptions?: boolean;
  captionStyle?: CaptionStyleId;
  fps?: number;
  resolution?: 'hd' | 'preview';
  channelWatermark?: string;
  onProgress?: (progress: VideoRenderProgress) => void;
  signal?: AbortSignal;
}

export interface RenderedEpisodeVideo {
  blob: Blob;
  url: string;
  mimeType: string;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  totalFrames: number;
  fps?: number;
}

export interface StudioViewportHandle {
  captureCurrentStill: () => string | null;
  captureThumbnail1280x720: (headline: string, channelName: string) => string | null;
  captureContactSheet: (plan: ShotPlan) => ContactSheetStill[];
  renderEpisodeVideo: (options: RenderEpisodeVideoOptions) => Promise<RenderedEpisodeVideo>;
  resetOrbitOffset: () => void;
}

export interface StudioViewportProps {
  plan: ShotPlan;
  timings: Timings;
  ttsAudioMap?: TtsAudioMap;
  currentFrame: number;
  isPlaying: boolean;
  aspect: AspectMode;
  qualityTier: QualityTier;
  showSafeArea: boolean;
  captionStyle?: CaptionStyleId;
  overrideAction: ActionType | null;
  overrideCamera: CameraIntent | null;
  lookDev: LookDevSettings;
  inspectorMode: 'stage' | 'character' | 'scene';
  characterPreview: CharacterPreviewState;
  customCharacters?: readonly SavedProjectCharacter[];
  onChangeCharacterPreview?: (next: CharacterPreviewState) => void;
  onCharacterWorkshopStats?: (stats: CharacterWorkshopLiveStats) => void;
  scenePreview: ScenePreviewState;
  onChangeScenePreview?: (next: ScenePreviewState) => void;
  onSceneCameraStatus?: (status: SceneCameraLiveStatus) => void;
  onFrameAdvance: (nextFrame: number) => void;
  onTelemetryUpdate?: (telemetry: RenderTelemetry) => void;
  placedAssets?: readonly PlacedSceneAsset[];
  assetById?: ReadonlyMap<string, StudioAsset>;
  projectGraphicStyle?: GraphicStyle;
  selectedPlacedAssetId?: string | null;
  onSelectPlacedAsset?: (instanceId: string | null) => void;
  onUpdatePlacedAsset?: (next: PlacedSceneAsset) => void;
}

const V2_STAGE_SCENE_IDS = new Set<string>([
  ...STORYTELLING_SCENES.map((s) => s.id),
  'village_yard_dusk',
  'market_dawn',
  'old_bedroom',
]);

function isV2StageSceneId(sceneId: string): boolean {
  return V2_STAGE_SCENE_IDS.has(sceneId);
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

function getContinuousDiagramElapsedSec(plan: ShotPlan, shot: Shot, frame: number): number {
  if (!shot.diagram) return 0;
  const targetKey = JSON.stringify(shot.diagram);
  const idx = plan.shots.findIndex((s) => s.shot_id === shot.shot_id);
  let runStartFrame = shot.time.start_frame;
  if (idx > 0) {
    for (let i = idx - 1; i >= 0; i -= 1) {
      const prev = plan.shots[i];
      if (!prev?.diagram || JSON.stringify(prev.diagram) !== targetKey) break;
      runStartFrame = prev.time.start_frame;
    }
  }
  return Math.max(0, (frame - runStartFrame) / Math.max(1, plan.fps));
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
      renderDeterministicFrame: (
        frame: number,
        customShot?: Shot,
        customAspect?: AspectMode,
        hideHelpers?: boolean,
        renderOverrides?: {
          timings?: Timings;
          ttsAudioMap?: TtsAudioMap;
          plan?: ShotPlan;
          qualityTier?: QualityTier;
          highFpsSmooth?: boolean;
        }
      ) => void;
      resetForExport: () => void;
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
      // Propagate real GPU anisotropic filtering cap globally for all procedural & scene textures
      setGlobalRendererMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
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

      // Subtle Stage Rim Light (outside BuiltSceneV3 to preserve Gate B-G9 directionalCount <= 1, zero shadow cost)
      const stageRimLight = new THREE.DirectionalLight('#e8f1ff', 0.34);
      stageRimLight.name = 'stage_rim_light';
      stageRimLight.castShadow = false;
      stageRimLight.position.set(-2.4, 3.1, -3.4);
      stageRimLight.visible = false;
      scene.add(stageRimLight);
      scene.add(stageRimLight.target);

      // Motivated practical lamp light (zero shadow cost, warm cozy pool)
      const practicalLight = new THREE.PointLight('#ffb45a', 1.8, 7.5, 1.5);
      practicalLight.castShadow = false;
      practicalLight.visible = false;
      scene.add(practicalLight);

      // Procedural 2D FX Billboard Layer + Deterministic 3D Particle FX Engine
      const fxLayer = new Fx2dLayer();
      scene.add(fxLayer.group);
      const particleFx3d = new ParticleFX3D();
      scene.add(particleFx3d.group);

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
      let activeStageLightingSceneKey = '';
      let lastStageKeyDir: readonly [number, number, number] = [0.6, 1.0, 0.5];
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

      // 3D Shared Asset Library Stage container & mesh cache (true 3D props/animals/furniture/vehicles)
      const placedAssets3DGroup = new THREE.Group();
      placedAssets3DGroup.name = 'stage_placed_assets_3d';
      scene.add(placedAssets3DGroup);
      const weatherController = new WeatherController3D(propsRef.current.qualityTier);
      weatherController.group.visible = false;
      scene.add(weatherController.group);
      const diagram3DStage = new ExplainerDiagram3DStage();
      scene.add(diagram3DStage.root);
      const stageThrownPropSlot = new THREE.Group();
      stageThrownPropSlot.name = 'stage_thrown_prop_slot';
      stageThrownPropSlot.visible = false;
      scene.add(stageThrownPropSlot);
      let loadedThrownPropId = '';
      const lightingController = new LightingController3D();
      const placed3DCache = new Map<string, { key: string; built: BuiltAsset3D }>();
      let lastMeterToStage = 1;
      const lastStageCenter = new THREE.Vector3();

      const getOrBuildActor = (
        speakerId: string,
        tier: QualityTier
      ): Actor3DRig => {
        const customMatch = propsRef.current.customCharacters?.find(
          (c) => c.spec.id === speakerId
        );
        const resolvedRigStyle: RigStyleId = 'capsule_noodle';
        let spec: CharacterSpec;
        let cacheKey = speakerId;

        if (customMatch) {
          spec = workshopSpecToStageSpec(customMatch.spec);
          cacheKey = `${spec.id}:${spec.body.type}:${spec.palette.primary}:${spec.palette.skin}:${spec.hair_or_hat.id}:${spec.outfit.top}:${spec.accessories.join(',')}:${resolvedRigStyle}`;
        } else {
          const archMatch = CHARACTER_ARCHETYPES.find((a) => a.id === speakerId);
          if (archMatch) {
            spec = workshopSpecToStageSpec(archMatch);
            cacheKey = `${spec.id}:arch:${spec.body.type}:${spec.hair_or_hat.id}:${spec.outfit.top}:${resolvedRigStyle}`;
          } else {
            const presetMatch = CHARACTER_PRESETS.find((c) => c.id === speakerId);
            spec = presetMatch ?? getCharacterSpecById(speakerId);
            cacheKey = `${spec.id}:${resolvedRigStyle}`;
          }
        }

        let rig = actorCache.get(cacheKey);
        if (!rig) {
          rig = new Actor3DRig({
            characterId: spec.id,
            outfitId: spec.id,
            variant: spec.body.type,
            isHost: spec.archetype === 'cat_host',
            qualityTier: tier,
            spec,
            rigStyle: resolvedRigStyle,
          });
          rig.root.visible = false;
          actorsRoot.add(rig.root);
          actorCache.set(cacheKey, rig);
        }
        return rig;
      };

      // Live single-source-of-truth Character Workshop built rig (disposed on every spec change)
      let customWorkshopBuilt: BuiltCharacter | null = null;
      let customWorkshopSignature = '';
      let workshopAnimFrame = 0;
      let lastWorkshopActionMode = '';
      let sceneV3AnimFrame = 0;
      let lastWorkshopCharId = '';
      let lastWorkshopFitTrigger = -1;
      let lastWorkshopPreset: WorkshopPresetId | null = null;
      let lastWorkshopBox: THREE.Box3 | null = null;
      let workshopTransitionFrom: WorkshopCameraPose | null = null;
      let workshopTransitionStep: number = WORKSHOP.camera.transitionFrames;
      let lastWorkshopPose: WorkshopCameraPose | null = null;

      // System-wide Cinematic Camera Controller (Shot Lock + Critically Damped Spring + Pre-Validated Furniture LOS)
      const cinematicCamController = new CinematicCameraController();
      const sceneObstaclesCache = new Map<string, SceneCameraObstacles>();
      let lastCameraPlanSignature = '';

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
        customAspect?: AspectMode,
        hideHelpers?: boolean,
        renderOverrides?: {
          timings?: Timings;
          ttsAudioMap?: TtsAudioMap;
          plan?: ShotPlan;
          qualityTier?: QualityTier;
          highFpsSmooth?: boolean;
        }
      ) => {
        const p = propsRef.current;
        const tier: QualityTier = renderOverrides?.qualityTier ?? p.qualityTier;
        const mode = customShot ? 'stage' : p.inspectorMode;

        if (tier !== lastAppliedTier) {
          lastAppliedTier = tier;
          renderer.shadowMap.enabled = !isSoftwareGl && tier === 'high';
          lighting.setQualityTier(tier);
          weatherController.setQualityTier(tier);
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
        placedAssets3DGroup.visible = false;
        weatherController.group.visible = false;
        placed3DCache.forEach(({ built }) => {
          if (built.root.parent && built.root.parent !== placedAssets3DGroup) {
            built.root.parent.remove(built.root);
            placedAssets3DGroup.add(built.root);
          }
          built.root.visible = false;
        });

        if (mode !== 'stage') {
          activeStageLightingSceneKey = '';
          stageRimLight.visible = false;
          diagram3DStage.hide();
        }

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

          if (lastWorkshopActionMode !== wp.actionMode) {
            lastWorkshopActionMode = wp.actionMode;
            workshopAnimFrame = 0;
          }
          const activeAnimFrame = wp.actionMode === 'idle' ? 0 : workshopAnimFrame;
          customWorkshopBuilt.applyAction(activeAnimFrame, wp.actionMode, 0.25);
          const workshopExpr =
            wp.actionMode === 'cry'
              ? 'crying'
              : wp.actionMode === 'dizzy'
                ? 'dizzy'
                : wp.spec.expression;
          customWorkshopBuilt.applyFaceState({
            expression: workshopExpr,
            frame: workshopAnimFrame,
          });

          // Align studio wooden stool directly beneath character hips when sitting in Studio mode
          if (isStudioStage && wp.actionMode === 'sit_drink') {
            const sitM = computeWorkshopSitMetrics(customWorkshopBuilt.resolved);
            workshopStage.setActionStool(
              true,
              Math.max(0.10, sitM.seatedPelvisY - 0.03),
              sitM.hipBackZ + 0.02,
              yawRad
            );
          } else {
            workshopStage.setActionStool(false);
          }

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
          particleFx3d.clear();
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
          stageThrownPropSlot.visible = false;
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
            const seatMeta = getInteractivePropMeta(sp.selectedSeatId);
            const activeSeatId = seatMeta?.kind === 'seat' ? sp.selectedSeatId : 'wooden_chair';
            const activeSeatHeightM = seatMeta?.seatHeightM ?? 0.40;

            let standX = baseMarkX + fwdX * 0.50 + rightX * 0.14;
            let standZ = baseMarkZ + fwdZ * 0.50 + rightZ * 0.14;
            const tableSurfaceY = 0.64 + (selectedMeta?.tableLiftOffset ?? 0.045) * meterScale;
            const drinkTableSurfaceY =
              0.64 + (getInteractivePropMeta(activeDrinkPropId)?.tableLiftOffset ?? 0.045) * meterScale;

            let demoSteps: InteractionStep[] = [];
            let demoTotalFrames = 180;
            let initialPos: [number, number, number] = [baseMarkX, 0, baseMarkZ];
            let initialYaw = baseYawRad;
            const demoMarks: Record<string, [number, number, number]> = {
              center: [baseMarkX, 0, baseMarkZ],
              table_front: [baseMarkX, 0, baseMarkZ],
              chair_spot: [baseMarkX, 0, baseMarkZ],
              partner: [handoverPartnerPos[0], 0.95, handoverPartnerPos[2]],
              point_target: [baseMarkX + fwdX * 1.4 - rightX * 0.35, 1.05, baseMarkZ + fwdZ * 1.4 - rightZ * 0.35],
            };
            const demoProps: Record<string, [number, number, number]> = {
              [activeCarryPropId]: [standX, tableSurfaceY, standZ],
              [activeDrinkPropId]: [standX, drinkTableSurfaceY, standZ],
              tea_cup: [standX, drinkTableSurfaceY, standZ],
              oil_lamp: [standX, tableSurfaceY, standZ],
              wooden_door: [baseMarkX + fwdX * 0.56 - rightX * 0.14, 0.74, baseMarkZ + fwdZ * 0.56 - rightZ * 0.14],
            };
            const demoSeats: Record<string, SeatTargetSpec> = {
              chair_spot: {
                pos: [baseMarkX, 0, baseMarkZ],
                yaw: baseYawRad,
                seatHeightWorldY: activeSeatHeightM,
              },
            };

            if (sp.actorInteraction === 'walk_sit_drink_stand_walk') {
              // Full realistic scene interaction loop:
              // Walk to chair -> Turn & sit cleanly ON chair -> Pick up cup from side table ->
              // Drink (upright lift, sip, level lower) -> Put cup down -> Stand up -> Walk away!
              demoTotalFrames = 270;
              const chairCenterX = baseMarkX - rightX * 0.14;
              const chairCenterZ = baseMarkZ - rightZ * 0.14;
              const sitActorX = chairCenterX + fwdX * 0.06;
              const sitActorZ = chairCenterZ + fwdZ * 0.06;
              const approachX = chairCenterX + fwdX * 0.38;
              const approachZ = chairCenterZ + fwdZ * 0.38;
              const startX = chairCenterX + fwdX * 0.84 - rightX * 0.42;
              const startZ = chairCenterZ + fwdZ * 0.84 - rightZ * 0.42;
              const exitX = chairCenterX + fwdX * 0.86 + rightX * 0.52;
              const exitZ = chairCenterZ + fwdZ * 0.86 + rightZ * 0.52;

              // Side tea stand positioned cleanly within seated right-arm reach without blocking approach/exit
              standX = sitActorX + fwdX * 0.36 + rightX * 0.34;
              standZ = sitActorZ + fwdZ * 0.36 + rightZ * 0.34;

              initialPos = [startX, 0, startZ];
              initialYaw = Math.atan2(approachX - startX, approachZ - startZ);
              demoMarks.chair_approach = [approachX, 0, approachZ];
              demoMarks.chair_spot = [sitActorX, 0, sitActorZ];
              demoMarks.exit_spot = [exitX, 0, exitZ];
              demoSeats.chair_spot = {
                pos: [sitActorX, 0, sitActorZ],
                yaw: baseYawRad,
                seatHeightWorldY: activeSeatHeightM,
              };
              demoProps[activeDrinkPropId] = [standX, drinkTableSurfaceY, standZ];
              demoProps.tea_cup = [standX, drinkTableSurfaceY, standZ];

              demoSteps = [
                { verb: 'walk_to', args: ['chair_approach'], start_frame: 0, end_frame: 42 },
                { verb: 'sit', args: ['chair_spot'], start_frame: 42, end_frame: 82 },
                { verb: 'pick_up', args: [activeDrinkPropId], start_frame: 82, end_frame: 116 },
                { verb: 'drink', args: [activeDrinkPropId], start_frame: 116, end_frame: 176 },
                { verb: 'put_down', args: [activeDrinkPropId], start_frame: 176, end_frame: 206 },
                { verb: 'stand_up', args: ['chair_approach'], start_frame: 206, end_frame: 234 },
                { verb: 'walk_to', args: ['exit_spot'], start_frame: 234, end_frame: 270 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(chairCenterX, 0, chairCenterZ);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
              demoStandGroup.visible = true;
              demoStandGroup.position.set(standX, 0, standZ);
              ensureDemoTableProp(activeDrinkPropId);
            } else if (sp.actorInteraction === 'walk_sit_read_stand_walk') {
              // Full reading lifecycle: Walk to chair -> Sit -> Pick up book/newspaper/laptop -> Read -> Put down -> Stand up -> Walk away
              demoTotalFrames = 270;
              const readTableSurfaceY =
                0.64 + (getInteractivePropMeta(activeReadPropId)?.tableLiftOffset ?? 0.025) * meterScale;
              const chairCenterX = baseMarkX - rightX * 0.14;
              const chairCenterZ = baseMarkZ - rightZ * 0.14;
              const sitActorX = chairCenterX + fwdX * 0.06;
              const sitActorZ = chairCenterZ + fwdZ * 0.06;
              const approachX = chairCenterX + fwdX * 0.38;
              const approachZ = chairCenterZ + fwdZ * 0.38;
              const startX = chairCenterX + fwdX * 0.84 - rightX * 0.42;
              const startZ = chairCenterZ + fwdZ * 0.84 - rightZ * 0.42;
              const exitX = chairCenterX + fwdX * 0.86 + rightX * 0.52;
              const exitZ = chairCenterZ + fwdZ * 0.86 + rightZ * 0.52;

              standX = sitActorX + fwdX * 0.36 + rightX * 0.34;
              standZ = sitActorZ + fwdZ * 0.36 + rightZ * 0.34;

              initialPos = [startX, 0, startZ];
              initialYaw = Math.atan2(approachX - startX, approachZ - startZ);
              demoMarks.chair_approach = [approachX, 0, approachZ];
              demoMarks.chair_spot = [sitActorX, 0, sitActorZ];
              demoMarks.exit_spot = [exitX, 0, exitZ];
              demoSeats.chair_spot = {
                pos: [sitActorX, 0, sitActorZ],
                yaw: baseYawRad,
                seatHeightWorldY: activeSeatHeightM,
              };
              demoProps[activeReadPropId] = [standX, readTableSurfaceY, standZ];

              demoSteps = [
                { verb: 'walk_to', args: ['chair_approach'], start_frame: 0, end_frame: 42 },
                { verb: 'sit', args: ['chair_spot'], start_frame: 42, end_frame: 82 },
                { verb: 'pick_up', args: [activeReadPropId], start_frame: 82, end_frame: 114 },
                { verb: 'read', args: [activeReadPropId], start_frame: 114, end_frame: 178 },
                { verb: 'put_down', args: [activeReadPropId], start_frame: 178, end_frame: 206 },
                { verb: 'stand_up', args: ['chair_approach'], start_frame: 206, end_frame: 234 },
                { verb: 'walk_to', args: ['exit_spot'], start_frame: 234, end_frame: 270 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(chairCenterX, 0, chairCenterZ);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
              demoStandGroup.visible = true;
              demoStandGroup.position.set(standX, 0, standZ);
              ensureDemoTableProp(activeReadPropId);
            } else if (sp.actorInteraction === 'walk_open_door_enter') {
              // Walk to hinged wooden door -> Push open -> Walk smoothly through doorway
              demoTotalFrames = 210;
              const startX = baseMarkX - fwdX * 0.72;
              const startZ = baseMarkZ - fwdZ * 0.72;
              const doorWaitX = baseMarkX - fwdX * 0.04;
              const doorWaitZ = baseMarkZ - fwdZ * 0.04;
              const insideX = baseMarkX + fwdX * 0.92;
              const insideZ = baseMarkZ + fwdZ * 0.92;
              initialPos = [startX, 0, startZ];
              demoMarks.door_front = [doorWaitX, 0, doorWaitZ];
              demoMarks.room_inside = [insideX, 0, insideZ];
              demoProps.wooden_door = [
                baseMarkX + fwdX * 0.52 - rightX * 0.14,
                0.74,
                baseMarkZ + fwdZ * 0.52 - rightZ * 0.14,
              ];
              demoSteps = [
                { verb: 'walk_to', args: ['door_front'], start_frame: 0, end_frame: 52 },
                { verb: 'open_door', args: ['wooden_door'], start_frame: 52, end_frame: 132 },
                { verb: 'walk_to', args: ['room_inside'], start_frame: 132, end_frame: 210 },
              ];
              sceneV3DemoRoot.visible = true;
              demoDoorGroup.visible = true;
              demoDoorGroup.position.set(baseMarkX + fwdX * 0.52, 0, baseMarkZ + fwdZ * 0.52);
              demoDoorGroup.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'walk_pickup_handover') {
              // Walk to side table -> Pick up prop -> Walk to partner -> Hand over cleanly
              demoTotalFrames = 240;
              standX = baseMarkX - rightX * 0.42 + fwdX * 0.18;
              standZ = baseMarkZ - rightZ * 0.42 + fwdZ * 0.18;
              const startX = baseMarkX - fwdX * 0.65 - rightX * 0.35;
              const startZ = baseMarkZ - fwdZ * 0.65 - rightZ * 0.35;
              const tableSpotX = baseMarkX - rightX * 0.20 - fwdX * 0.18;
              const tableSpotZ = baseMarkZ - rightZ * 0.20 - fwdZ * 0.18;
              const handoverSpotX = baseMarkX + fwdX * 0.10;
              const handoverSpotZ = baseMarkZ + fwdZ * 0.10;
              const handoverTableY =
                0.64 + (getInteractivePropMeta(activeHandoverPropId)?.tableLiftOffset ?? 0.04) * meterScale;
              initialPos = [startX, 0, startZ];
              demoMarks.table_pickup = [tableSpotX, 0, tableSpotZ];
              demoMarks.handover_spot = [handoverSpotX, 0, handoverSpotZ];
              demoProps[activeHandoverPropId] = [standX, handoverTableY, standZ];
              demoSteps = [
                { verb: 'walk_to', args: ['table_pickup'], start_frame: 0, end_frame: 44 },
                { verb: 'pick_up', args: [activeHandoverPropId], start_frame: 44, end_frame: 84 },
                { verb: 'walk_to', args: ['handover_spot'], start_frame: 84, end_frame: 132 },
                { verb: 'hand_over', args: [activeHandoverPropId], start_frame: 132, end_frame: 240 },
              ];
              sceneV3DemoRoot.visible = true;
              demoStandGroup.visible = true;
              demoStandGroup.position.set(standX, 0, standZ);
              ensureDemoTableProp(activeHandoverPropId);
            } else if (sp.actorInteraction === 'walk_pickup_drink') {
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
              demoSeatSlot.position.set(baseMarkX - fwdX * 0.06, 0, baseMarkZ - fwdZ * 0.06);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'sit_drink') {
              demoSteps = [
                { verb: 'sit', args: ['chair_spot'], start_frame: 0, end_frame: 48 },
                { verb: 'drink', args: [activeDrinkPropId], start_frame: 48, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(baseMarkX - fwdX * 0.06, 0, baseMarkZ - fwdZ * 0.06);
              demoSeatSlot.rotation.set(0, baseYawRad, 0);
            } else if (sp.actorInteraction === 'sit_work_laptop') {
              const workPropId =
                selectedMeta?.id === 'laptop_open' || selectedMeta?.id === 'tablet_pad'
                  ? selectedMeta.id
                  : 'laptop_open';
              demoSteps = [
                { verb: 'sit', args: ['chair_spot'], start_frame: 0, end_frame: 44 },
                { verb: 'read', args: [workPropId], start_frame: 44, end_frame: 180 },
              ];
              sceneV3DemoRoot.visible = true;
              ensureDemoSeat(activeSeatId);
              demoSeatSlot.visible = true;
              demoSeatSlot.position.set(baseMarkX - fwdX * 0.06, 0, baseMarkZ - fwdZ * 0.06);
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

            const demoFrame = sceneV3AnimFrame % demoTotalFrames;
            const usesPartnerHandover =
              sp.actorInteraction === 'partner_handover' ||
              sp.actorInteraction === 'walk_pickup_handover';
            v3InteractionState = evaluateInteractionSequence({
              frame: demoFrame,
              shotStartFrame: 0,
              shotEndFrame: demoTotalFrames,
              steps: demoSteps,
              stageMarks: demoMarks,
              propScenePositions: demoProps,
              seatTargets: demoSeats,
              actorWorldScale: meterScale,
              initialPos,
              initialYaw,
              partnerPos: usesPartnerHandover ? handoverPartnerPos : undefined,
            });

            scaleRefHost.root.position.copy(v3InteractionState.actorPosition);
            hostYawRad = v3InteractionState.actorYaw;
            scaleRefHost.root.rotation.set(0, hostYawRad, 0);
            scaleRefHost.setHoldingProp(v3InteractionState.holdingPropId, createStorytellingProp);

            if (
              sp.actorInteraction === 'open_door_lamp' ||
              sp.actorInteraction === 'walk_open_door_enter'
            ) {
              demoDoorHingePivot.rotation.y = -v3InteractionState.doorOpenAngleRad;
            }

            // Atomic table prop visibility: hidden the exact frame actor grasps it!
            if (
              sp.actorInteraction === 'walk_pickup_drink' ||
              sp.actorInteraction === 'walk_sit_drink_stand_walk' ||
              sp.actorInteraction === 'walk_sit_read_stand_walk' ||
              sp.actorInteraction === 'walk_pickup_handover'
            ) {
              const tablePropId =
                sp.actorInteraction === 'walk_sit_drink_stand_walk'
                  ? activeDrinkPropId
                  : sp.actorInteraction === 'walk_sit_read_stand_walk'
                    ? activeReadPropId
                    : sp.actorInteraction === 'walk_pickup_handover'
                      ? activeHandoverPropId
                      : activeCarryPropId;
              const tableY =
                sp.actorInteraction === 'walk_sit_drink_stand_walk'
                  ? drinkTableSurfaceY
                  : 0.64 + (getInteractivePropMeta(tablePropId)?.tableLiftOffset ?? 0.04) * meterScale;
              const hiddenOnTable = v3InteractionState.scenePropHiddenId === tablePropId;
              demoTablePropSlot.visible = !hiddenOnTable;
              if (v3InteractionState.placedPropOverride?.propId === tablePropId) {
                demoTablePropSlot.position.copy(v3InteractionState.placedPropOverride.position);
              } else {
                demoTablePropSlot.position.set(standX, tableY, standZ);
              }
            }
          } else {
            scaleRefHost.root.position.set(baseMarkX, 0, baseMarkZ);
            scaleRefHost.root.rotation.set(0, hostYawRad, 0);
            scaleRefHost.setHoldingProp(null, createStorytellingProp);
          }

          scaleRefHost.setDirectionalShadow(lightState.keyDir);
          scaleRefHost.setFaceFillForLighting(sp.timeOfDay);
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
                  seatHeightNative:
                    v3InteractionState.seatHeightWorldY !== null
                      ? v3InteractionState.seatHeightWorldY / meterScale
                      : null,
                  walkWeight: v3InteractionState.walkWeight,
                  walkPhaseRad: v3InteractionState.walkPhaseRad,
                  cupLiquidLevel01: v3InteractionState.cupLiquidLevel01,
                }
              : undefined,
          });

          // Optional partner actor for OTS / two-shot presets OR live handover showcases
          const partnerSubjSpec = shotSpec.subjects[1];
          const isHandoverDemo =
            sp.actorInteraction === 'partner_handover' ||
            sp.actorInteraction === 'walk_pickup_handover';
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
            partnerRig.setFaceFillForLighting(sp.timeOfDay);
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
              partnerRig.setFaceFillForLighting(sp.timeOfDay);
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
          particleFx3d.clear();
          renderer.render(scene, camera);
          return;
        }

        // STAGE MODE (Episode playback, deterministic contact sheet & 3D video export)
        const shot = customShot ?? findShotForFrame(p.plan, frame);
        const aspect = customAspect ?? p.aspect;
        const useV2Stage = false; // Unified V3-only scene pipeline
        const meterScale = actorNativeUnitsToMetersScale();
        const stageScale = useV2Stage ? 1 : meterScale;

        let stageKeyDir: readonly [number, number, number] = [0.6, 1.0, 0.5];
        let stageMarksWorld: Record<string, readonly [number, number, number]> = {};
        let stagePropWorldPositions: Record<string, readonly [number, number, number]> = {};
        let stageSeatTargets: Record<string, SeatTargetSpec> = {};
        let stageNavObstacles: BuiltSceneV2['navObstacles'] = [];
        let activeBuiltV2: BuiltSceneV2 | null = null;
        let activeBuiltV3: BuiltSceneV3 | null = null;

        let activeFaceLightingKey: string = shot.lighting?.preset ?? shot.time_of_day ?? 'daylight';

        const activePlanForStage = renderOverrides?.plan ?? p.plan;
        let stageLightingSceneKey = '';

        if (useV2Stage) {
          sceneV3Root.visible = false;
          sceneRoot.visible = true;
          lighting.group.visible = true;
          stageRimLight.visible = false;
          const sceneSpec = getSceneSpecById(shot.env);
          const timeOfDay: TimeOfDay = shot.time_of_day ?? sceneSpec.lighting.default_time;
          activeFaceLightingKey = shot.lighting?.preset ?? timeOfDay;
          const built = getOrBuildScene(sceneSpec.id, timeOfDay, sceneSpec.seed, tier);
          const sceneKey = `${sceneSpec.id}:${timeOfDay}:${sceneSpec.seed}`;
          stageLightingSceneKey = sceneKey;

          if (activeSceneKey !== sceneKey) {
            activeSceneKey = sceneKey;
            sceneCache.forEach((s, k) => {
              s.group.visible = k === sceneKey;
            });
          }
          if (activeStageLightingSceneKey !== stageLightingSceneKey) {
            activeStageLightingSceneKey = stageLightingSceneKey;
            applyBuiltSceneLighting(built, tier);
            lightingController.captureBaseline(scene, lighting, stageLightingSceneKey);
            weatherController.captureBaseSceneAtmosphere(scene, stageLightingSceneKey);
          }
          built.updateAtmosphere(frame);
          activeBuiltV2 = built;
          stageKeyDir = built.spec.lighting.key_dir;
          lastStageKeyDir = stageKeyDir;
          stageMarksWorld = built.stageMarksWorld;
          stagePropWorldPositions = built.propWorldPositions;
          stageNavObstacles = built.navObstacles;
        } else {
          // Seamlessly render any of the V3 scenes (cafe_corner, modern_office, podcast_studio, etc.) in Stage Mode!
          sceneRoot.visible = false;
          lighting.group.visible = false;
          practicalLight.visible = false;
          stageRimLight.visible = true;
          sceneV3Root.visible = true;
          sceneV3DemoRoot.visible = false;

          const v3Time: ScenePreviewState['timeOfDay'] =
            shot.time_of_day === 'night'
              ? 'night'
              : shot.time_of_day === 'dusk'
                ? 'dusk'
                : 'day';
          activeFaceLightingKey = shot.lighting?.preset ?? v3Time;
          const builtV3 = getOrBuildSceneV3(shot.env, 101, v3Time, tier);
          activeBuiltV3 = builtV3;
          const v3Key = `${shot.env}:101`;
          stageLightingSceneKey = `${shot.env}:${v3Time}`;
          if (activeSceneV3Key !== v3Key) {
            activeSceneV3Key = v3Key;
            sceneV3Cache.forEach((s, k) => {
              s.root.visible = k === v3Key;
            });
            // Atomic Scene Reset: cleanly clear held props and pose crossfade state on scene change
            actorCache.forEach((a) => {
              a.setHoldingProp(null, createStorytellingProp);
              a.resetPoseCrossfade();
            });
          }
          // Scene-Scoped Lighting & Atmosphere Baseline: apply setTimeOfDay & capture baseline ONCE per scene!
          // Prevents per-frame/per-line fog/background resets and @lighting flicker across consecutive shots.
          if (activeStageLightingSceneKey !== stageLightingSceneKey) {
            activeStageLightingSceneKey = stageLightingSceneKey;
            const lightState = builtV3.setTimeOfDay(v3Time, scene);
            lastStageKeyDir = lightState.keyDir;
            lightingController.captureBaseline(scene, null, stageLightingSceneKey);
            weatherController.captureBaseSceneAtmosphere(scene, stageLightingSceneKey);
          }
          builtV3.setCutawayWalls([]);
          builtV3.updateDollhouseFade([0, 1.5, 2], false);
          stageKeyDir = lastStageKeyDir;

          const marks: Record<string, readonly [number, number, number]> = {};
          for (const m of builtV3.spec.stageMarks) {
            marks[m.id] = [m.pos[0], m.posY ?? 0, m.pos[1]];
          }
          const resolvedSeats = resolveSceneSeatTargets(builtV3.spec);
          stageSeatTargets = resolvedSeats;

          const centerRef = marks.center ?? Object.values(marks)[0] ?? ([0, 0, 0] as const);
          if (!marks.center) marks.center = centerRef;
          // Enforce minActorSpacing >= 0.95m (default 1.25m) on fallback partner mark
          if (!marks.partner) marks.partner = [centerRef[0] + 1.25, 0, centerRef[2] + 0.15];
          // Only bind chair_spot / chair_approach from REAL synced seats in the V3 scene (never invent floating seats!)
          if (resolvedSeats.chair_spot) {
            marks.chair_spot = resolvedSeats.chair_spot.pos;
            if (!marks.chair_approach && resolvedSeats.chair_spot.approachPos) {
              marks.chair_approach = resolvedSeats.chair_spot.approachPos;
            }
          }
          if (!marks.door_front) marks.door_front = [centerRef[0] + 0.85, 0, centerRef[2] - 0.85];
          stageMarksWorld = marks;
          stagePropWorldPositions = {
            tea_cup: [centerRef[0] - 0.12, 0.72, centerRef[2] - 0.28],
            coffee_mug: [centerRef[0] - 0.12, 0.72, centerRef[2] - 0.28],
            letter: [centerRef[0] + 0.14, 0.72, centerRef[2] - 0.25],
            oil_lamp: [centerRef[0] - 0.22, 0.74, centerRef[2] - 0.3],
            open_book: [centerRef[0] + 0.08, 0.72, centerRef[2] - 0.28],
          };
          // Register ALL real V3 scene props into stagePropWorldPositions & stageMarksWorld
          // so `act=walk_to(...)`, `pick_up(...)`, `hide_behind(...)`, `strike(...)`, `look_at(...)` target real geometry!
          for (const sp of activeBuiltV3.spec.props) {
            const propH = sp.dimsM ? Math.max(0.16, sp.dimsM[1] * 0.75) : 0.42;
            const pWorld: readonly [number, number, number] = [
              sp.posM[0],
              sp.posM[1] + propH,
              sp.posM[2],
            ];
            if (sp.id) {
              stagePropWorldPositions[sp.id] = pWorld;
              if (!stageMarksWorld[sp.id]) stageMarksWorld[sp.id] = [sp.posM[0], sp.posM[1], sp.posM[2]];
            }
            if (sp.meshKind && !stagePropWorldPositions[sp.meshKind]) {
              stagePropWorldPositions[sp.meshKind] = pWorld;
              if (!stageMarksWorld[sp.meshKind]) stageMarksWorld[sp.meshKind] = [sp.posM[0], sp.posM[1], sp.posM[2]];
            }
          }
        }

        const defaultCenter = stageMarksWorld.center ?? [0, 0, 0.25 * stageScale];
        const meterToStage = stageScale / Math.max(0.1, meterScale);
        lastMeterToStage = meterToStage;
        lastStageCenter.set(defaultCenter[0], 0, defaultCenter[2]);

        // Scene-Scoped Persistent Lighting & Weather Engine (zero flicker across dialogue lines in the same @scene)
        const stageShotLocalFrame = Math.max(0, frame - shot.time.start_frame);
        const stageShotTotalFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
        const stageTimelineSec = frame / Math.max(1, activePlanForStage.fps);
        const stageShotIdx = activePlanForStage.shots.findIndex((s) => s.shot_id === shot.shot_id);
        const prevStageShot = stageShotIdx > 0 ? activePlanForStage.shots[stageShotIdx - 1] : null;
        const isFirstShotOfScene = !prevStageShot || prevStageShot.env !== shot.env;

        lightingController.apply({
          scene,
          lighting: shot.lighting ?? null,
          sceneKey: stageLightingSceneKey,
          timelineSec: stageTimelineSec,
          shotElapsedSec: stageShotLocalFrame / Math.max(1, activePlanForStage.fps),
          instantOnSceneEntry: isFirstShotOfScene,
        });

        const hasActiveWeather =
          Boolean(shot.weather) &&
          shot.weather!.type !== 'clear' &&
          (shot.weather!.intensity ?? 0.65) > 0.001;
        if (hasActiveWeather && shot.weather) {
          weatherController.group.visible = true;
          weatherController.update({
            scene,
            weather: shot.weather,
            timeSec: stageTimelineSec,
            anchorWorld: [defaultCenter[0], 0, defaultCenter[2]],
          });
        } else {
          weatherController.reset(scene);
          weatherController.group.visible = false;
        }

        // Synchronize 3D Shared Asset Library cache BEFORE evaluateInteractionSequence so `act=` verbs
        // (`pick_up`, `roll`, `strike`, `hide_behind`, `sit`, `look_at`) share the EXACT world anchors of placed 3D objects!
        placedAssets3DGroup.visible = true;
        placedAssets3DGroup.position.set(defaultCenter[0], 0, defaultCenter[2]);

        const assetCatalogMap = p.assetById;
        const shotProgress01 = THREE.MathUtils.clamp(
          stageShotLocalFrame / Math.max(1, stageShotTotalFrames - 1),
          0,
          1
        );
        interface ScriptedObjectRuntimeMeta {
          hasMovePath: boolean;
          moveDistM: number;
          pitchRad: number;
          rollRad: number;
          wheelSpinRad?: number;
          isMoving: boolean;
          state?: string;
          stateFrom?: number;
          stateTo?: number;
          label?: string;
          screenLines?: readonly string[];
          steerAngleRad?: number;
        }
        const scriptedMetaMap = new Map<string, ScriptedObjectRuntimeMeta>();
        let totalPathImpactShake = 0;

        const scriptedPlacedList: PlacedSceneAsset[] = (shot.scene_objects ?? []).map((obj, idx) => {
          const validAnim = (
            [
              'idle',
              'move',
              'walk',
              'run',
              'jump',
              'rotate',
              'interact',
              'activate',
              'deactivate',
              'open',
              'close',
              'bark',
              'pant',
              'roll_over',
              'sit',
              'eat',
              'sleep',
              'smoke_rise',
              'fire_burn',
              'water_flow',
              'custom',
            ] as const
          ).includes(obj.anim as AssetAnimationState)
            ? (obj.anim as AssetAnimationState)
            : 'idle';
          const speedMul = Math.max(0.1, obj.speed ?? 1);
          const hasExplicitPath = Boolean(obj.path && obj.path.length >= 2);
          const hasLinearMove = obj.to_x !== undefined || obj.to_z !== undefined;
          const hasMovePath = hasExplicitPath || hasLinearMove;

          let curWorldX = obj.x;
          let curWorldY = obj.y;
          let curWorldZ = obj.z;
          let moveYawDeg = obj.rot_y;
          let moveDistM = 0;
          let pitchRad = 0;
          let rollRad = 0;
          let wheelSpinRad: number | undefined;
          let isMovingNow = false;

          if (hasExplicitPath || (hasLinearMove && (obj.brake_at !== undefined || obj.crash_at !== undefined))) {
            const waypoints: readonly (readonly [number, number])[] = hasExplicitPath
              ? obj.path!
              : [
                  [obj.x, obj.z],
                  [obj.to_x ?? obj.x, obj.to_z ?? obj.z],
                ];
            const pathSample = evaluatePathMotion({
              waypoints,
              progress01: THREE.MathUtils.clamp(shotProgress01 * speedMul, 0, 1),
              brakeAt: obj.brake_at,
              crashAt: obj.crash_at,
              groundY: obj.y,
            });
            curWorldX = pathSample.x;
            curWorldY = pathSample.y;
            curWorldZ = pathSample.z;
            moveYawDeg = THREE.MathUtils.radToDeg(pathSample.yawRad);
            moveDistM = pathSample.distanceM;
            pitchRad = pathSample.pitchRad;
            rollRad = pathSample.rollRad;
            wheelSpinRad = pathSample.wheelSpinRad;
            isMovingNow = pathSample.speedFactor01 > 0.05 || pathSample.isCrashing;
            totalPathImpactShake = Math.max(totalPathImpactShake, pathSample.impactShakeImpulse);
          } else if (hasLinearMove) {
            const rawMoveT = THREE.MathUtils.clamp(shotProgress01 * speedMul, 0, 1);
            const smoothMoveT = rawMoveT * rawMoveT * (3 - 2 * rawMoveT);
            const targetX = obj.to_x ?? obj.x;
            const targetZ = obj.to_z ?? obj.z;
            curWorldX = THREE.MathUtils.lerp(obj.x, targetX, smoothMoveT);
            curWorldZ = THREE.MathUtils.lerp(obj.z, targetZ, smoothMoveT);
            const totalMoveDistM = Math.hypot(targetX - obj.x, targetZ - obj.z);
            moveDistM = totalMoveDistM * smoothMoveT;
            if (totalMoveDistM > 0.02) {
              moveYawDeg = THREE.MathUtils.radToDeg(Math.atan2(targetX - obj.x, targetZ - obj.z));
              isMovingNow = rawMoveT > 0.01 && rawMoveT < 0.99;
            }
          }

          const instanceId = `script__${idx}__${obj.asset_id}`;
          scriptedMetaMap.set(instanceId, {
            hasMovePath,
            moveDistM,
            pitchRad,
            rollRad,
            wheelSpinRad,
            isMoving: isMovingNow,
            state: obj.state,
            stateFrom: obj.state_from,
            stateTo: obj.state_to,
            label: obj.label,
            screenLines: obj.screen_lines,
          });
          return {
            instanceId,
            assetId: obj.asset_id,
            episodeSlug: '*',
            name: assetCatalogMap?.get(obj.asset_id)?.name ?? obj.asset_id,
            x: 50,
            y: 62,
            worldX: curWorldX,
            worldY: curWorldY,
            worldZ: curWorldZ,
            rotationY: moveYawDeg,
            scale: obj.scale,
            rotation: 0,
            flipX: false,
            opacity: 1,
            zIndex: 5 + idx,
            startFrame: shot.time.start_frame,
            endFrame: Math.max(shot.time.start_frame + 1, shot.time.end_frame),
            animationState: validAnim,
            animationSpeed: speedMul,
            facing: 'right',
            locked: true,
            visible: true,
            attachTo: 'none',
            characterInteraction: obj.interact,
            interactActor: obj.actor,
            interactionTrigger: 'none',
            keyframes: [],
          };
        });
        const placedList = [...scriptedPlacedList, ...(p.placedAssets ?? [])];
        const activePlacedIds = new Set<string>();
        const visiblePlacedEntries: Array<{
          placed: PlacedSceneAsset;
          asset: StudioAsset;
          built: BuiltAsset3D;
          tf: EvaluatedAssetTransform;
          worldPos: THREE.Vector3;
          yawRad: number;
          effectiveAnimState: AssetAnimationState;
          hasMovePath: boolean;
          moveDistM: number;
          scriptedMeta?: ScriptedObjectRuntimeMeta;
        }> = [];

        if (assetCatalogMap && placedList.length > 0) {
          for (const placed of placedList) {
            const asset = assetCatalogMap.get(placed.assetId);
            if (!asset) continue;
            activePlacedIds.add(placed.instanceId);
            const cacheKey = `${asset.assetId}:${asset.updatedAt}:${placed.variantId ?? ''}`;
            let entry = placed3DCache.get(placed.instanceId);
            if (!entry || entry.key !== cacheKey) {
              if (entry) {
                entry.built.root.parent?.remove(entry.built.root);
                entry.built.dispose();
              }
              const built = buildAssetMesh3D(asset, {
                variantId: placed.variantId,
                instanceId: placed.instanceId,
              });
              placedAssets3DGroup.add(built.root);
              entry = { key: cacheKey, built };
              placed3DCache.set(placed.instanceId, entry);
            }

            const tf = interpolateAssetTransform(placed, frame);
            if (!tf.visibleAtFrame) {
              entry.built.root.visible = false;
              continue;
            }
            const worldPos = new THREE.Vector3(
              defaultCenter[0] + tf.worldX * meterToStage,
              tf.worldY * meterToStage,
              defaultCenter[2] + tf.worldZ * meterToStage
            );
            const yawRad = (tf.rotationY * Math.PI) / 180;
            const moveInfo = scriptedMetaMap.get(placed.instanceId);
            visiblePlacedEntries.push({
              placed,
              asset,
              built: entry.built,
              tf,
              worldPos,
              yawRad,
              effectiveAnimState: placed.animationState,
              hasMovePath: moveInfo?.hasMovePath ?? false,
              moveDistM: moveInfo?.moveDistM ?? 0,
              scriptedMeta: moveInfo,
            });
          }
        }
        // Dispose any removed 3D asset instances cleanly
        placed3DCache.forEach((entry, instId) => {
          if (!activePlacedIds.has(instId)) {
            entry.built.root.parent?.remove(entry.built.root);
            entry.built.dispose();
            placed3DCache.delete(instId);
          }
        });

        // Multi-object proximity collision evaluation (e.g., moving vehicle striking cones/crates/cars)
        const hasAnyMovingObject = visiblePlacedEntries.some((it) => it.scriptedMeta?.isMoving);
        const collisionEval = hasAnyMovingObject
          ? evaluateObjectCollisions(
              visiblePlacedEntries
                .filter((it) => it.placed.characterInteraction !== 'hold_in_hand')
                .map(
                  (it): DynamicColliderBody => ({
                    id: it.placed.instanceId,
                    x: it.tf.worldX,
                    z: it.tf.worldZ,
                    radiusM:
                      it.asset.category === 'vehicles'
                        ? 0.72 * it.tf.scale
                        : Math.max(0.22, Math.min(0.55, it.built.interactHeight * 0.42 * it.tf.scale)),
                    isMoving: Boolean(it.scriptedMeta?.isMoving),
                    yawRad: it.yawRad,
                  })
                ),
              shotProgress01
            )
          : null;
        const collisionImpactShake = collisionEval?.maxImpactShake ?? 0;

        // Inject ALL visible placed 3D objects into stagePropWorldPositions, stageMarksWorld, and stageSeatTargets
        for (const item of visiblePlacedEntries) {
          const interactY =
            item.worldPos.y + Math.max(0.14, item.built.interactHeight * item.tf.scale * meterToStage);
          const propAnchor: readonly [number, number, number] = [
            item.worldPos.x,
            interactY,
            item.worldPos.z,
          ];
          const floorMark: readonly [number, number, number] = [
            item.worldPos.x,
            item.worldPos.y,
            item.worldPos.z,
          ];
          stagePropWorldPositions[item.placed.assetId] = propAnchor;
          stagePropWorldPositions[item.placed.instanceId] = propAnchor;
          stageMarksWorld[item.placed.assetId] = floorMark;
          stageMarksWorld[item.placed.instanceId] = floorMark;
          if (item.built.seatHeight > 0.05) {
            const seatHWorld = (item.built.seatHeight * item.tf.scale + item.tf.worldY) * meterToStage;
            const seatSpec: SeatTargetSpec = {
              pos: floorMark,
              yaw: item.yawRad,
              seatHeightWorldY: seatHWorld,
              approachPos: [
                item.worldPos.x + Math.sin(item.yawRad) * 0.48 * meterToStage,
                0,
                item.worldPos.z + Math.cos(item.yawRad) * 0.48 * meterToStage,
              ],
            };
            stageSeatTargets[item.placed.assetId] = seatSpec;
            stageSeatTargets[item.placed.instanceId] = seatSpec;
          }
        }

        // Stepped "on twos" quantization applied BEFORE IK & prop attachment (Section 2A.4)
        const fastWindows =
          shot.action === 'shock_jump'
            ? [{ startFrame: shot.time.start_frame, endFrame: shot.time.start_frame + 7 }]
            : undefined;
        const actorFrame = resolveActorSampleFrame(frame, {
          enabled: renderOverrides?.highFpsSmooth ? false : p.lookDev.steppedTwos,
          fastWindows,
        });

        // Universal Capsule-Noodle 3D Primary Speaker Rig
        const primaryActor = getOrBuildActor(shot.speaker, tier);
        primaryActor.root.visible = true;
        primaryActor.root.scale.setScalar(stageScale);
        primaryActor.setDirectionalShadow(stageKeyDir);
        primaryActor.setFaceFillForLighting(activeFaceLightingKey);

        // Resolve partner mark early so `look_at(partnerId)`, `point_at(partnerId)`, and `hand_over` target the real partner!
        const hasPartner = Boolean(shot.partner && shot.partner !== shot.speaker);
        const stagePartnerMark =
          stageMarksWorld.partner ?? ([1.35 * stageScale, 0, 0.1 * stageScale] as const);
        const enrichedStageMarks: Record<string, readonly [number, number, number]> =
          hasPartner && shot.partner
            ? {
                ...stageMarksWorld,
                partner: [stagePartnerMark[0], 1.35 * stageScale, stagePartnerMark[2]],
                [shot.partner]: [stagePartnerMark[0], 1.35 * stageScale, stagePartnerMark[2]],
              }
            : stageMarksWorld;

        // Evaluate v2 pure interaction sequence (`act=`) with unified world anchors
        const hasActSteps = (shot.act?.length ?? 0) > 0;
        const interactionState = hasActSteps
          ? evaluateInteractionSequence({
              frame: actorFrame,
              shotStartFrame: shot.time.start_frame,
              shotEndFrame: shot.time.end_frame,
              steps: shot.act!,
              stageMarks: enrichedStageMarks,
              propScenePositions: stagePropWorldPositions,
              seatTargets: stageSeatTargets,
              obstacles: stageNavObstacles,
              partnerPos: hasPartner ? stagePartnerMark : undefined,
              actorWorldScale: stageScale,
            })
          : null;

        // Accumulate 3D character ↔ object interaction overrides per target actor
        interface AssetActor3DOverride {
          position?: THREE.Vector3;
          yaw?: number;
          sitBlend?: number;
          kneelBlend?: number;
          lieBlend?: number;
          crouchBlend?: number;
          rideBlend?: number;
          seatHeightNative?: number;
          walkWeight?: number;
          walkPhaseRad?: number;
          torsoLeanX?: number;
          headTurnY?: number;
          gazeYawDeg?: number;
          rightArm?: {
            shoulderX: number;
            shoulderY?: number;
            shoulderZ: number;
            elbowBend: number;
            wristX?: number;
            wristY?: number;
            wristZ?: number;
            handPose: 'open' | 'relaxed' | 'grip_small' | 'grip_handle' | 'point';
          };
          leftArm?: {
            shoulderX: number;
            shoulderY?: number;
            shoulderZ: number;
            elbowBend: number;
            wristX?: number;
            wristY?: number;
            wristZ?: number;
            handPose: 'open' | 'relaxed' | 'grip_small' | 'grip_handle' | 'point';
          };
          heldEntry?: (typeof visiblePlacedEntries)[number];
          drivingHollowCabin?: boolean;
          anchorTargetBuilt?: BuiltAsset3D;
        }

        const speaker3D: AssetActor3DOverride = {};
        const partner3D: AssetActor3DOverride = {};

        for (const item of visiblePlacedEntries) {
          const mode3D = item.placed.characterInteraction ?? 'none';
          if (mode3D === 'none' || mode3D === 'follow_character') continue;
          const targetRole =
            item.placed.interactActor === 'partner' && hasPartner ? 'partner' : 'speaker';
          const ov = targetRole === 'partner' ? partner3D : speaker3D;
          const startPos =
            targetRole === 'partner'
              ? new THREE.Vector3(stagePartnerMark[0], 0, stagePartnerMark[2])
              : new THREE.Vector3(defaultCenter[0], 0, defaultCenter[2]);

          if (mode3D === 'sit_on') {
            const seatForward = 0.06 * meterToStage;
            ov.position = new THREE.Vector3(
              item.worldPos.x + Math.sin(item.yawRad) * seatForward,
              0,
              item.worldPos.z + Math.cos(item.yawRad) * seatForward
            );
            ov.yaw = item.yawRad;
            ov.sitBlend = 1;
            ov.seatHeightNative =
              (item.built.seatHeight * item.tf.scale + item.tf.worldY) / Math.max(0.1, meterScale);
          } else if (mode3D === 'ride_on') {
            const saddleLift = Math.max(0, (item.built.seatHeight * item.tf.scale - 0.42) * meterToStage);
            ov.position = new THREE.Vector3(item.worldPos.x, saddleLift, item.worldPos.z);
            ov.yaw = item.yawRad;
            ov.rideBlend = 1;
            ov.torsoLeanX = 0.14;
            const bounce = Math.sin(actorFrame * 0.24) * 0.06;
            ov.rightArm = {
              shoulderX: -0.92 + bounce,
              shoulderZ: -0.18,
              elbowBend: 0.72,
              handPose: 'grip_handle',
            };
            ov.leftArm = {
              shoulderX: -0.92 - bounce,
              shoulderZ: 0.18,
              elbowBend: 0.72,
              handPose: 'grip_handle',
            };
          } else if (mode3D === 'drive') {
            const hasHollowCabin = Boolean(item.built.parts.bodyGroup.userData.hasHollowCabin);
            const driverSeatLocal = item.built.parts.bodyGroup.userData.driverSeatLocal as
              | readonly [number, number, number]
              | undefined;
            const hasDismountAct =
              targetRole === 'speaker' &&
              Boolean(shot.act?.some((s) => s.verb === 'dismount'));
            const dismountExit01 = hasDismountAct
              ? THREE.MathUtils.clamp(1 - (interactionState?.sitBlend ?? 1), 0, 1)
              : 0;
            const stepOutSmooth =
              dismountExit01 * dismountExit01 * (3 - 2 * dismountExit01);

            const cosY = Math.cos(item.yawRad);
            const sinY = Math.sin(item.yawRad);
            let seatPos: THREE.Vector3;
            let seatHeightVal: number;
            if (hasHollowCabin && driverSeatLocal) {
              // Mount actor directly onto the hollow cabin driver bucket seat in the moving vehicle's world frame!
              const sx = driverSeatLocal[0] * item.tf.scale * meterToStage;
              const sy = driverSeatLocal[1] * item.tf.scale * meterToStage;
              const sz = driverSeatLocal[2] * item.tf.scale * meterToStage;
              const seatWorldX = item.worldPos.x + sx * cosY + sz * sinY;
              const seatWorldZ = item.worldPos.z - sx * sinY + sz * cosY;
              seatPos = new THREE.Vector3(
                seatWorldX,
                Math.max(0, item.worldPos.y + sy - 0.36 * stageScale),
                seatWorldZ
              );
              seatHeightVal = (sy + item.worldPos.y) / Math.max(0.1, meterScale);
            } else {
              const cabinLift = Math.max(0, (item.built.seatHeight * item.tf.scale - 0.45) * meterToStage);
              seatPos = new THREE.Vector3(item.worldPos.x, item.worldPos.y + cabinLift, item.worldPos.z);
              seatHeightVal =
                (item.built.seatHeight * item.tf.scale + item.tf.worldY) / Math.max(0.1, meterScale);
            }

            if (hasDismountAct) {
              // Smoothly exit OUTWARD through the open left driver door (-X local = -cosY, +sinY)
              const exitClearM = 0.98 * item.tf.scale * meterToStage;
              const outsidePos = new THREE.Vector3(
                item.worldPos.x - cosY * exitClearM,
                0,
                item.worldPos.z + sinY * exitClearM
              );
              ov.position = seatPos.clone().lerp(outsidePos, stepOutSmooth);
              ov.yaw = item.yawRad - 0.32 * stepOutSmooth;
              ov.sitBlend = Math.max(0, 1 - dismountExit01 * 1.15);
              ov.seatHeightNative = seatHeightVal;
              ov.walkWeight = interactionState?.walkWeight ?? 0;
              ov.walkPhaseRad = interactionState?.walkPhaseRad ?? 0;
              // Release steering wheel grips & cabin camera flag as soon as driver begins stepping out
              if (hasHollowCabin && dismountExit01 < 0.14) {
                ov.drivingHollowCabin = true;
                ov.anchorTargetBuilt = item.built;
              }
              if (dismountExit01 < 0.14) {
                ov.rightArm = {
                  shoulderX: -1.04,
                  shoulderZ: -0.16,
                  elbowBend: 0.62,
                  handPose: 'grip_handle',
                };
                ov.leftArm = {
                  shoulderX: -1.04,
                  shoulderZ: 0.16,
                  elbowBend: 0.62,
                  handPose: 'grip_handle',
                };
              }
            } else {
              ov.position = seatPos;
              ov.seatHeightNative = seatHeightVal;
              if (hasHollowCabin && driverSeatLocal) {
                ov.drivingHollowCabin = true;
                ov.anchorTargetBuilt = item.built;
              }
              ov.yaw = item.yawRad;
              ov.sitBlend = 1;
              const steer = Math.sin(actorFrame * 0.14) * 0.16;
              if (item.scriptedMeta) {
                item.scriptedMeta.steerAngleRad = steer * 2.2;
              }
              ov.rightArm = {
                shoulderX: -1.04 + steer,
                shoulderZ: -0.16,
                elbowBend: 0.62,
                handPose: 'grip_handle',
              };
              ov.leftArm = {
                shoulderX: -1.04 - steer,
                shoulderZ: 0.16,
                elbowBend: 0.62,
                handPose: 'grip_handle',
              };
              if (item.effectiveAnimState === 'idle') {
                item.effectiveAnimState = 'move';
              }
            }
          } else if (mode3D === 'pet' || mode3D === 'feed') {
            const span = Math.max(1, item.placed.endFrame - item.placed.startFrame);
            const walkFrames = Math.min(48, Math.max(14, Math.floor(span * 0.32)));
            const elapsed = Math.max(0, frame - item.placed.startFrame);
            const tRaw = THREE.MathUtils.clamp(elapsed / walkFrames, 0, 1);
            const tSmooth = tRaw * tRaw * (3 - 2 * tRaw);

            let dx = startPos.x - item.worldPos.x;
            let dz = startPos.z - item.worldPos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.05) {
              dx = 0;
              dz = 1;
            } else {
              dx /= dist;
              dz /= dist;
            }
            const approachDist = 0.62 * meterToStage;
            const stopPos = new THREE.Vector3(
              item.worldPos.x + dx * approachDist,
              0,
              item.worldPos.z + dz * approachDist
            );
            const curPos = new THREE.Vector3().lerpVectors(startPos, stopPos, tSmooth);
            ov.position = curPos;
            ov.yaw = Math.atan2(item.worldPos.x - curPos.x, item.worldPos.z - curPos.z);

            if (tRaw < 0.94) {
              ov.walkWeight = 1;
              ov.walkPhaseRad = actorFrame * 0.32;
            } else {
              ov.walkWeight = 0;
              const interactHWorld = Math.max(0.16, item.built.interactHeight * item.tf.scale * meterToStage);
              const isLowAnimal = item.built.interactHeight * item.tf.scale < 0.78;
              const crouchB = isLowAnimal ? 0.72 : 0.18;
              const leanX = isLowAnimal ? 0.24 : 0.12;
              ov.crouchBlend = crouchB;
              ov.torsoLeanX = leanX;
              const stroke = Math.sin(actorFrame * (mode3D === 'pet' ? 0.32 : 0.18));
              const targetWorld = new THREE.Vector3(
                item.worldPos.x,
                item.worldPos.y + interactHWorld,
                item.worldPos.z
              );
              const upperL = TOKENS.limb.armLength * 0.5;
              const lowerL = TOKENS.limb.armLength * 0.5;
              const localRaw = worldToShoulderLocal(
                targetWorld,
                curPos,
                ov.yaw,
                stageScale,
                leanX,
                0,
                0,
                1,
                null,
                crouchB
              );
              const maxR = (upperL + lowerL) * 0.92;
              const localAim =
                localRaw.length() > maxR ? localRaw.clone().normalize().multiplyScalar(maxR) : localRaw;
              if (mode3D === 'pet') {
                localAim.x += stroke * 0.065;
                localAim.y += Math.abs(stroke) * 0.025;
              } else {
                localAim.z += stroke * 0.045;
              }
              const ik = solveTwoBoneArmIK(localAim, upperL, lowerL, 1);
              ov.rightArm = {
                shoulderX: ik.shoulderPitchX,
                shoulderY: ik.shoulderYawY,
                shoulderZ: ik.shoulderRollZ,
                elbowBend: ik.elbowBend,
                handPose: mode3D === 'pet' ? 'open' : 'grip_small',
              };
              item.effectiveAnimState = 'interact';
            }
          } else if (mode3D === 'walk_and_interact') {
            const span = Math.max(1, item.placed.endFrame - item.placed.startFrame);
            const walkFrames = Math.min(64, Math.max(20, Math.floor(span * 0.4)));
            const elapsed = Math.max(0, frame - item.placed.startFrame);
            const tRaw = THREE.MathUtils.clamp(elapsed / walkFrames, 0, 1);
            const tSmooth = tRaw * tRaw * (3 - 2 * tRaw);

            let dx = startPos.x - item.worldPos.x;
            let dz = startPos.z - item.worldPos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.05) {
              dx = 0;
              dz = 1;
            } else {
              dx /= dist;
              dz /= dist;
            }
            const approachDist = 0.56 * meterToStage;
            const stopPos = new THREE.Vector3(
              item.worldPos.x + dx * approachDist,
              0,
              item.worldPos.z + dz * approachDist
            );
            const curPos = new THREE.Vector3().lerpVectors(startPos, stopPos, tSmooth);
            ov.position = curPos;
            const faceTargetYaw = Math.atan2(
              item.worldPos.x - curPos.x,
              item.worldPos.z - curPos.z
            );
            ov.yaw = faceTargetYaw;

            if (tRaw < 0.96) {
              ov.walkWeight = 1;
              ov.walkPhaseRad = actorFrame * 0.32;
            } else {
              ov.walkWeight = 0;
              const interactHWorld = Math.max(0.18, item.built.interactHeight * item.tf.scale * meterToStage);
              const isLowObj = item.built.interactHeight * item.tf.scale < 0.58;
              const crouchB = isLowObj ? 0.65 : 0;
              const leanX = isLowObj ? 0.26 : 0.14;
              ov.crouchBlend = crouchB;
              ov.torsoLeanX = leanX;
              const reachWave = Math.sin(actorFrame * 0.24) * 0.05;
              const targetWorld = new THREE.Vector3(
                item.worldPos.x,
                item.worldPos.y + interactHWorld,
                item.worldPos.z
              );
              const upperL = TOKENS.limb.armLength * 0.5;
              const lowerL = TOKENS.limb.armLength * 0.5;
              const localRaw = worldToShoulderLocal(
                targetWorld,
                curPos,
                faceTargetYaw,
                stageScale,
                leanX,
                0,
                0,
                1,
                null,
                crouchB
              );
              const maxR = (upperL + lowerL) * 0.92;
              const localAim =
                localRaw.length() > maxR ? localRaw.clone().normalize().multiplyScalar(maxR) : localRaw;
              localAim.y += reachWave;
              const ik = solveTwoBoneArmIK(localAim, upperL, lowerL, 1);
              ov.rightArm = {
                shoulderX: ik.shoulderPitchX,
                shoulderY: ik.shoulderYawY,
                shoulderZ: ik.shoulderRollZ,
                elbowBend: ik.elbowBend,
                handPose: 'open',
              };
              item.effectiveAnimState = 'interact';
            }
          } else if (mode3D === 'hold_in_hand') {
            ov.heldEntry = item;
            const useSwing =
              item.placed.animationState === 'interact' ||
              item.placed.animationState === 'activate'
                ? Math.sin(actorFrame * 0.25) * 0.22
                : Math.sin(actorFrame * 0.08) * 0.04;
            ov.rightArm = {
              shoulderX: -0.78 + useSwing,
              shoulderZ: -0.12,
              elbowBend: 1.06,
              handPose: 'grip_handle',
            };
          } else if (mode3D === 'look_at') {
            const refPos = ov.position ?? startPos;
            const refYaw = ov.yaw ?? (targetRole === 'speaker' && shot.partner ? 0.32 : 0);
            const toObjYaw = Math.atan2(item.worldPos.x - refPos.x, item.worldPos.z - refPos.z);
            let relYaw = toObjYaw - refYaw;
            while (relYaw > Math.PI) relYaw -= Math.PI * 2;
            while (relYaw < -Math.PI) relYaw += Math.PI * 2;
            ov.headTurnY = THREE.MathUtils.clamp(relYaw * 0.72, -0.68, 0.68);
            ov.gazeYawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(relYaw) * 0.6, -28, 28);
          }
        }

        if (speaker3D.position) {
          primaryActor.root.position.copy(speaker3D.position);
          primaryActor.root.rotation.set(0, speaker3D.yaw ?? 0, 0);
        } else if (interactionState) {
          primaryActor.root.position.copy(interactionState.actorPosition);
          primaryActor.root.rotation.set(0, interactionState.actorYaw, 0);
        } else {
          primaryActor.root.position.set(defaultCenter[0], 0, defaultCenter[2]);
          primaryActor.root.rotation.set(0, shot.partner ? 0.32 : 0, 0);
        }

        // If speaker holds a 3D Shared Asset in hand, hide any built-in storytelling hand prop so they never clip!
        const effectiveProp = speaker3D.heldEntry
          ? null
          : interactionState
            ? interactionState.holdingPropId
            : shot.holding_prop;
        primaryActor.setHoldingProp(effectiveProp, createStorytellingProp);

        // Synchronize scene props & hinged doors atomically (zero duplicate cup when picked up!)
        activeBuiltV2?.syncInteractiveState({
          hiddenPropId: interactionState?.scenePropHiddenId ?? null,
          placedPropOverride: interactionState?.placedPropOverride ?? null,
          doorOpenAngleRad: interactionState?.doorOpenAngleRad ?? 0,
        });

        // Render airborne / bouncing / rolling prop in world space (supports BOTH storytelling props AND Shared 3D Assets!)
        if (interactionState?.thrownPropWorldPos && interactionState.thrownPropId) {
          if (loadedThrownPropId !== interactionState.thrownPropId) {
            disposeGroupChildren(stageThrownPropSlot);
            loadedThrownPropId = interactionState.thrownPropId;
            const thrownMesh = createStorytellingProp(interactionState.thrownPropId, tier);
            if (thrownMesh) {
              stageThrownPropSlot.add(thrownMesh);
              stageThrownPropSlot.userData.isSharedAsset = false;
            } else {
              const fallbackAsset = assetCatalogMap?.get(interactionState.thrownPropId);
              if (fallbackAsset) {
                const builtFallback = buildAssetMesh3D(fallbackAsset, {
                  instanceId: `thrown__${interactionState.thrownPropId}`,
                });
                builtFallback.selectionRing.visible = false;
                stageThrownPropSlot.add(builtFallback.root);
                stageThrownPropSlot.userData.isSharedAsset = true;
              }
            }
          }
          stageThrownPropSlot.visible = true;
          stageThrownPropSlot.position.copy(interactionState.thrownPropWorldPos);
          const rot = interactionState.thrownPropRotEuler ?? [0, 0, 0];
          stageThrownPropSlot.rotation.set(rot[0], rot[1], rot[2]);
          const propScale = stageThrownPropSlot.userData.isSharedAsset ? meterToStage * 0.85 : stageScale;
          stageThrownPropSlot.scale.setScalar(propScale);
        } else {
          stageThrownPropSlot.visible = false;
        }

        // Lip-sync active status & Vietnamese phoneme/RMS viseme from timings.json + VieNeu-TTS WAV
        const activePlanForEval = renderOverrides?.plan ?? p.plan;
        const activeTimingsForEval = renderOverrides?.timings ?? p.timings;
        const activeTtsMapForEval = renderOverrides?.ttsAudioMap ?? p.ttsAudioMap;
        const activeTimeSec = frame / activePlanForEval.fps;
        const baseOffset =
          activePlanForEval.format === 'short_9x16' && activePlanForEval.shots[0]
            ? (activeTimingsForEval.lines.find((l) => l.id === activePlanForEval.shots[0]!.line_ids[0])?.start ?? 0)
            : 0;
        const lipSync = evaluateLipSyncAtTime(
          activeTimeSec,
          activeTimingsForEval,
          baseOffset,
          activeTtsMapForEval
        );
        const isTalking = lipSync.isTalking;

        const rawAction = customShot ? shot.action : (p.overrideAction ?? shot.action);
        // Prevent walking in place once `walk_to` or 3D sit/ride/interact takes over
        const actionToRun: ActionType =
          (speaker3D.sitBlend ?? 0) > 0.5 || (speaker3D.rideBlend ?? 0) > 0.5
            ? 'idle'
            : interactionState &&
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
          hasProp: effectiveProp !== null || Boolean(speaker3D.heldEntry),
        });

        // Resolve shot-level `look_at` target (supports partner, placed 3D object, rolling/thrown prop, or stage mark)
        let shotLookAtWorld: readonly [number, number, number] | null = null;
        if (shot.look_at) {
          const lk = shot.look_at;
          if (interactionState?.thrownPropWorldPos && (lk === interactionState.thrownPropId || lk === 'prop')) {
            shotLookAtWorld = [
              interactionState.thrownPropWorldPos.x,
              interactionState.thrownPropWorldPos.y,
              interactionState.thrownPropWorldPos.z,
            ];
          } else if (hasPartner && (lk === shot.partner || lk === 'partner')) {
            shotLookAtWorld = partner3D.position
              ? [partner3D.position.x, partner3D.position.y + 1.3 * stageScale, partner3D.position.z]
              : [stagePartnerMark[0], 1.3 * stageScale, stagePartnerMark[2]];
          } else if (stagePropWorldPositions[lk]) {
            shotLookAtWorld = stagePropWorldPositions[lk]!;
          } else if (stageMarksWorld[lk]) {
            const mk = stageMarksWorld[lk]!;
            shotLookAtWorld = [mk[0], mk[1] + 0.65 * stageScale, mk[2]];
          }
        }
        let primaryLookHeadTurnY = 0;
        let primaryLookHeadNodX = 0;
        let primaryLookGazeYawDeg: number | undefined;
        let primaryLookGazePitchDeg: number | undefined;
        if (
          shotLookAtWorld &&
          speaker3D.headTurnY === undefined &&
          (!interactionState || (interactionState.headTurnY === 0 && interactionState.gazeYawDeg === 0))
        ) {
          const ldx = shotLookAtWorld[0] - primaryActor.root.position.x;
          const ldz = shotLookAtWorld[2] - primaryActor.root.position.z;
          const ldy = shotLookAtWorld[1] - (primaryActor.root.position.y + 1.42 * stageScale);
          let relYaw = Math.atan2(ldx, ldz) - primaryActor.root.rotation.y;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          const pitchRad = Math.atan2(ldy, Math.max(0.35, Math.hypot(ldx, ldz)));
          primaryLookHeadTurnY = THREE.MathUtils.clamp(relYaw * 0.55, -0.52, 0.52);
          primaryLookHeadNodX = THREE.MathUtils.clamp(-pitchRad * 0.42, -0.24, 0.28);
          primaryLookGazeYawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(relYaw) * 0.6, -26, 26);
          primaryLookGazePitchDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(pitchRad) * 0.45, -18, 16);
        }

        // Resolve universal 3D prop anchors (steering wheel grips, ladder rungs, lawn chair armrests, axe handle)
        let resolvedAnchors: ReturnType<typeof resolveAssetWorldAnchors> | null = null;
        let anchorTargetRoot: THREE.Object3D | null = speaker3D.anchorTargetBuilt?.root ?? null;
        if (!anchorTargetRoot && interactionState?.activeAnchorTargetId) {
          const targetKey = interactionState.activeAnchorTargetId.toLowerCase();
          const matchedEntry = visiblePlacedEntries.find(
            (e) =>
              e.placed.instanceId.toLowerCase() === targetKey ||
              e.placed.assetId.toLowerCase() === targetKey ||
              e.placed.name.toLowerCase() === targetKey
          );
          if (matchedEntry) {
            anchorTargetRoot = matchedEntry.built.root;
          }
        }
        if (anchorTargetRoot) {
          anchorTargetRoot.updateMatrixWorld(true);
          resolvedAnchors = resolveAssetWorldAnchors(anchorTargetRoot, {
            climbProgress01: interactionState?.climbProgress01 ?? 0,
          });
        }

        const mergedPrimaryLayer =
          interactionState ||
          resolvedAnchors ||
          speaker3D.sitBlend !== undefined ||
          speaker3D.kneelBlend !== undefined ||
          speaker3D.lieBlend !== undefined ||
          speaker3D.crouchBlend !== undefined ||
          speaker3D.rideBlend !== undefined ||
          speaker3D.walkWeight !== undefined ||
          speaker3D.torsoLeanX !== undefined ||
          speaker3D.headTurnY !== undefined ||
          primaryLookHeadTurnY !== 0 ||
          primaryLookHeadNodX !== 0
            ? {
                torsoLeanX:
                  (interactionState?.torsoLeanX ?? 0) +
                  (speaker3D.torsoLeanX ?? 0) +
                  (resolvedAnchors?.seatLeanRad && (interactionState?.activeVerb === 'lounge' || (speaker3D.sitBlend ?? 0) > 0.5)
                    ? resolvedAnchors.seatLeanRad * 0.35
                    : 0),
                torsoYawY: interactionState?.torsoYawY ?? 0,
                headNodX: (interactionState?.headNodX ?? 0) + primaryLookHeadNodX,
                headTurnY: (interactionState?.headTurnY ?? 0) + (speaker3D.headTurnY ?? 0) + primaryLookHeadTurnY,
                headTiltZ: interactionState?.headTiltZ ?? 0,
                sitBlend: speaker3D.sitBlend ?? interactionState?.sitBlend ?? 0,
                kneelBlend: speaker3D.kneelBlend ?? interactionState?.kneelBlend ?? 0,
                lieBlend: speaker3D.lieBlend ?? interactionState?.lieBlend ?? 0,
                crouchBlend: speaker3D.crouchBlend ?? interactionState?.crouchBlend ?? 0,
                rideBlend: speaker3D.rideBlend ?? interactionState?.rideBlend ?? 0,
                seatHeightNative:
                  speaker3D.seatHeightNative ??
                  (interactionState && interactionState.seatHeightWorldY !== null
                    ? interactionState.seatHeightWorldY / stageScale
                    : null),
                walkWeight: speaker3D.walkWeight ?? interactionState?.walkWeight ?? 0,
                walkPhaseRad: speaker3D.walkPhaseRad ?? interactionState?.walkPhaseRad ?? 0,
                cupLiquidLevel01: interactionState?.cupLiquidLevel01,
                leftHandAnchorWorld: resolvedAnchors?.gripL ?? null,
                rightHandAnchorWorld: resolvedAnchors?.gripR ?? null,
                leftFootAnchorWorld: resolvedAnchors?.footL ?? null,
                rightFootAnchorWorld: resolvedAnchors?.footR ?? null,
              }
            : undefined;

        // When a 3D chart / slot-reel is floating overhead and character points or looks at it,
        // tilt head & raise pointing arm cleanly UPWARD toward the floating 3D readout!
        const hasActive3DDiagram = shouldRenderDiagramIn3D(shot.diagram);
        const pointAt3DDiagram =
          hasActive3DDiagram &&
          (actionToRun === 'point' || shot.look_at === 'diagram') &&
          !speaker3D.rightArm &&
          !interactionState?.rightArmIK;
        if (hasActive3DDiagram && (actionToRun === 'point' || shot.look_at === 'diagram')) {
          primaryLookHeadNodX = Math.min(primaryLookHeadNodX, -0.22);
          primaryLookGazePitchDeg = Math.max(primaryLookGazePitchDeg ?? 0, 18);
          if (shot.diagram?.position === 'top_left') {
            primaryLookHeadTurnY = -0.18;
            primaryLookGazeYawDeg = -14;
          } else if (shot.diagram?.position === 'top_right') {
            primaryLookHeadTurnY = 0.18;
            primaryLookGazeYawDeg = 14;
          }
        }
        const diagramPointArmOverride = pointAt3DDiagram
          ? {
              shoulderX: -2.06 + Math.sin(actorFrame * 0.16) * 0.08,
              shoulderZ: shot.diagram?.position === 'top_left' ? 0.24 : -0.22,
              elbowBend: 0.26,
              handPose: 'point' as const,
            }
          : undefined;

        const primarySquash = primaryActor.applyPose(pose, {
          frame: actorFrame,
          fps: p.plan.fps,
          mood: shot.mood,
          expressionOverride: shot.expression,
          rightArmOverride:
            speaker3D.rightArm ?? interactionState?.rightArmIK ?? diagramPointArmOverride,
          leftArmOverride: speaker3D.leftArm ?? interactionState?.leftArmIK ?? undefined,
          interactionLayer: mergedPrimaryLayer,
        });

        // Resolve multi-beat rapid camera cuts (`beats=0.0:...|0.45:...`) within this single shot
        const resolvedBeat = resolveActiveCameraBeat(cameraToRun, shot.camera_params, shotProgress01);
        const activeCamParams = resolvedBeat.cameraParams ?? shot.camera_params;

        // Resolve optional camera target override (`cam_target=` / `track=`), prop-height framing, and live spring tracking
        const camTargetId =
          activeCamParams?.cam_target ??
          (typeof activeCamParams?.track === 'string' ? activeCamParams.track : undefined);
        let targetWorldOverride: readonly [number, number, number] | undefined;
        let targetIsProp = false;
        let targetHeightM: number | undefined;
        let liveTrackWorld: readonly [number, number, number] | null = null;

        if (camTargetId) {
          if (camTargetId === shot.speaker || camTargetId === 'speaker') {
            targetWorldOverride = [
              primaryActor.root.position.x,
              primaryActor.root.position.y,
              primaryActor.root.position.z,
            ];
            if (activeCamParams?.track) {
              liveTrackWorld = targetWorldOverride;
            }
          } else if (hasPartner && (camTargetId === shot.partner || camTargetId === 'partner')) {
            const pPos = partner3D.position;
            targetWorldOverride = pPos
              ? [pPos.x, pPos.y, pPos.z]
              : [stagePartnerMark[0], 0, stagePartnerMark[2]];
            if (activeCamParams?.track) {
              liveTrackWorld = targetWorldOverride;
            }
          } else if (
            interactionState?.thrownPropWorldPos &&
            (camTargetId === interactionState.thrownPropId || camTargetId === 'prop')
          ) {
            targetWorldOverride = [
              interactionState.thrownPropWorldPos.x,
              Math.max(0, interactionState.thrownPropWorldPos.y - 0.14 * stageScale),
              interactionState.thrownPropWorldPos.z,
            ];
            targetIsProp = true;
            targetHeightM = Math.max(0.28, 0.34 * stageScale);
            liveTrackWorld = targetWorldOverride;
          } else {
            const objMatch = visiblePlacedEntries.find(
              (it) => it.placed.assetId === camTargetId || it.placed.instanceId === camTargetId
            );
            if (objMatch) {
              targetWorldOverride = [objMatch.worldPos.x, objMatch.worldPos.y, objMatch.worldPos.z];
              targetIsProp = true;
              targetHeightM = Math.max(0.28, objMatch.built.interactHeight * objMatch.tf.scale * meterToStage);
              if (activeCamParams?.track || objMatch.hasMovePath) {
                liveTrackWorld = targetWorldOverride;
              }
            } else if (stagePropWorldPositions[camTargetId]) {
              const pr = stagePropWorldPositions[camTargetId]!;
              targetWorldOverride = [pr[0], Math.max(0, pr[1] - 0.18), pr[2]];
              targetIsProp = true;
              targetHeightM = 0.38;
              if (activeCamParams?.track) {
                liveTrackWorld = targetWorldOverride;
              }
            } else if (stageMarksWorld[camTargetId]) {
              const mk = stageMarksWorld[camTargetId]!;
              targetWorldOverride = [mk[0], mk[1], mk[2]];
            }
          }
        } else if (activeCamParams?.track === true) {
          // `track=true` without explicit ID follows active rolled/thrown prop if present, else primary speaker
          if (interactionState?.thrownPropWorldPos) {
            liveTrackWorld = [
              interactionState.thrownPropWorldPos.x,
              interactionState.thrownPropWorldPos.y,
              interactionState.thrownPropWorldPos.z,
            ];
          } else {
            liveTrackWorld = [
              primaryActor.root.position.x,
              primaryActor.root.position.y,
              primaryActor.root.position.z,
            ];
          }
        }

        // Resolve optional rigid object/vehicle camera mount (`mount=<assetId>`)
        let mountAnchorWorld: readonly [number, number, number] | null = null;
        let mountYawRad: number | undefined;
        if (activeCamParams?.mount) {
          const mountId = activeCamParams.mount;
          const mountObj = visiblePlacedEntries.find(
            (it) => it.placed.assetId === mountId || it.placed.instanceId === mountId
          );
          if (mountObj) {
            mountAnchorWorld = [mountObj.worldPos.x, mountObj.worldPos.y, mountObj.worldPos.z];
            mountYawRad = mountObj.yawRad;
          }
        }
        // Compute exact runtime partner position (pulled to 1.0m on 9:16 portrait)
        // BEFORE camera framing so camera never aims into empty space on the right!
        let secondarySubjectWorld: readonly [number, number, number] | undefined;
        if (hasPartner) {
          const rawPx = partner3D.position ? partner3D.position.x : stagePartnerMark[0];
          const rawPz = partner3D.position ? partner3D.position.z : stagePartnerMark[2];
          const rawPy = partner3D.position ? partner3D.position.y : 0;
          if (!partner3D.position && aspect === '9x16') {
            const pdx = rawPx - primaryActor.root.position.x;
            const pdz = rawPz - primaryActor.root.position.z;
            const pDist = Math.hypot(pdx, pdz);
            if (pDist > 1.08) {
              const pullYaw = Math.atan2(pdx, pdz);
              secondarySubjectWorld = [
                primaryActor.root.position.x + Math.sin(pullYaw) * 1.0,
                rawPy,
                primaryActor.root.position.z + Math.cos(pullYaw) * 1.0,
              ];
            } else {
              secondarySubjectWorld = [rawPx, rawPy, rawPz];
            }
          } else {
            secondarySubjectWorld = [rawPx, rawPy, rawPz];
          }
        }

        // Camera Rig evaluation (smooth, NEVER stepped on twos!)
        const shotLocalFrame = stageShotLocalFrame;
        const shotTotalFrames = stageShotTotalFrames;
        const v3RoomBounds =
          activeBuiltV3 && activeBuiltV3.spec.camVolume.length > 0
            ? activeBuiltV3.spec.camVolume.reduce(
                (acc, b) => ({
                  minX: Math.min(acc.minX, b.min[0]),
                  maxX: Math.max(acc.maxX, b.max[0]),
                  minY: Math.min(acc.minY, b.min[1]),
                  maxY: Math.max(acc.maxY, b.max[1]),
                  minZ: Math.min(acc.minZ, b.min[2]),
                  maxZ: Math.max(acc.maxZ, b.max[2]),
                }),
                {
                  minX: activeBuiltV3.spec.camVolume[0]!.min[0],
                  maxX: activeBuiltV3.spec.camVolume[0]!.max[0],
                  minY: activeBuiltV3.spec.camVolume[0]!.min[1],
                  maxY: activeBuiltV3.spec.camVolume[0]!.max[1],
                  minZ: activeBuiltV3.spec.camVolume[0]!.min[2],
                  maxZ: activeBuiltV3.spec.camVolume[0]!.max[2],
                }
              )
            : null;
        // Shot-level (NOT per-frame) locomotion flag: per-frame flags flip when a walk/run verb ends
        // mid-shot, which made the tripod anchor jump between "fixed center" and "actor position" (in/out jitter).
        const isLocomotingShot =
          shot.action === 'run' ||
          shot.action === 'walk' ||
          Boolean(shot.act?.some((st) => st.verb === 'walk_to' || st.verb === 'run_to'));
        const fixedCenterMark = stageMarksWorld.center ?? ([0, 0, 0] as const);
        const stableCenterX =
          isLocomotingShot && hasPartner && secondarySubjectWorld
            ? (fixedCenterMark[0] + secondarySubjectWorld[0]) * 0.5
            : isLocomotingShot
              ? fixedCenterMark[0]
              : primaryActor.root.position.x;
        const stableCenterZ =
          isLocomotingShot && hasPartner && secondarySubjectWorld
            ? (fixedCenterMark[2] + secondarySubjectWorld[2]) * 0.5
            : isLocomotingShot
              ? fixedCenterMark[2]
              : primaryActor.root.position.z;
        // Track genuine vertical elevation (e.g. ladder climbing) while keeping normal ground walk/talk jitter locked at 0
        const stableFeetY = primaryActor.root.position.y > 0.08 ? primaryActor.root.position.y : 0;
        // Use deterministic rest/standing crown height (immune to live talk/walk/nod/sit bounce)
        // so camera Y framing never shifts up/down between consecutive shots!
        const stableHeadTopY =
          stableFeetY + Math.max(1.72, primaryActor.getStandingHeadTopHeightMeters() + 0.18);
        // Clean 9:16 & 16:9 native framing: `ots` is now natively framed at 15–22% edge with 180-degree axis lock
        const effectiveCameraIntent = resolvedBeat.intent;
        if (useV2Stage) {
          applyCameraRigFrame(camera, {
            intent: effectiveCameraIntent,
            aspect,
            shotLocalFrame,
            shotTotalFrames,
            fps: activePlanForEval.fps,
            orbitOffsetAzimuth: customShot ? 0 : orbitRef.current.azimuth,
            orbitOffsetElevation: customShot ? 0 : orbitRef.current.elevation,
            orbitZoomScale: customShot ? 1 : orbitRef.current.zoom,
            subjectAnchorWorld: [stableCenterX, stableFeetY, stableCenterZ],
            secondarySubjectWorld,
            targetWorldOverride,
            cameraParams: activeCamParams,
            roomBounds: { minX: -6.8, maxX: 6.8, minY: 0.45, maxY: 5.8, minZ: -6.8, maxZ: 7.8 },
          });
        } else {
          // Reset controller cleanly only when switching episode/plan (never mid-episode!)
          const planSig = `${activePlanForEval.slug}:${activePlanForEval.format}:${activePlanForEval.shots.length}`;
          if (lastCameraPlanSignature !== planSig) {
            lastCameraPlanSignature = planSig;
            cinematicCamController.reset();
          }

          // Cache static scene furniture + wall meshes ONCE per V3 scene (zero per-frame traversal)
          let obstacles: SceneCameraObstacles | undefined;
          if (activeBuiltV3) {
            obstacles = sceneObstaclesCache.get(activeSceneV3Key);
            if (!obstacles) {
              obstacles = collectSceneCameraObstacles(activeBuiltV3.root);
              sceneObstaclesCache.set(activeSceneV3Key, obstacles);
            }
          }

          const isReactionShot = effectiveCameraIntent === 'reaction';
          const actorCount = isReactionShot
            ? 1
            : 1 + (hasPartner ? 1 : 0) + (shot.extras?.length ?? 0) + (shot.crowd ? 1 : 0);

          const hasExplicitCamOrient = Boolean(
            activeCamParams?.pan ||
              activeCamParams?.tilt ||
              activeCamParams?.dutch_angle ||
              (activeCamParams?.cam_mode && activeCamParams.cam_mode !== 'standard')
          );

          const subjectFeetWorld: [number, number, number] = [
            stableCenterX,
            stableFeetY,
            stableCenterZ,
          ];
          const headRadiusM = primaryActor.getHeadRadiusMeters();
          const combinedImpactShake = Math.min(
            1,
            Math.max(
              interactionState?.impactShakeImpulse ?? 0,
              totalPathImpactShake,
              collisionImpactShake
            )
          );

          // Evaluate shot-locked, pre-validated, critically-damped cinematic camera frame
          const camEval = cinematicCamController.evaluateAndApply(camera, {
            shotId: shot.shot_id,
            env: shot.env,
            aspect,
            intent: effectiveCameraIntent,
            speaker: shot.speaker,
            partner: hasPartner ? shot.partner : null,
            shotLocalFrame,
            shotTotalFrames,
            globalFrame: frame,
            fps: activePlanForEval.fps,
            subjectFeetWorld,
            headTopWorldY: stableHeadTopY,
            headRadiusM,
            subjectYawRad: primaryActor.root.rotation.y,
            secondarySubjectWorld: hasPartner ? secondarySubjectWorld : null,
            targetWorldOverride: targetWorldOverride ?? null,
            targetIsProp,
            targetHeightM,
            liveTrackWorld,
            impactShakeImpulse: combinedImpactShake,
            beatIndex: resolvedBeat.beatIndex >= 0 ? resolvedBeat.beatIndex : undefined,
            mountAnchorWorld,
            mountYawRad,
            mountedVehicleCabin: Boolean(speaker3D.drivingHollowCabin),
            actorCount,
            roomBounds: v3RoomBounds,
            clampCamVolume:
              activeBuiltV3 && activeBuiltV3.spec.camVolume.length > 0
                ? (pos) => clampToCamVolume(activeBuiltV3!.spec, pos)
                : null,
            cameraParams: activeCamParams,
            furnitureMeshes: obstacles?.furnitureMeshes ?? [],
            wallMeshes: obstacles?.wallMeshes ?? [],
            userOrbitAzimuth: customShot ? 0 : orbitRef.current.azimuth,
            userOrbitElevation: customShot ? 0 : orbitRef.current.elevation,
            userOrbitZoom: customShot ? 1 : orbitRef.current.zoom,
          });

          // Apply pre-validated cutaway walls cleanly (zero per-frame furniture teleporting or Y-flipping!)
          if (activeBuiltV3) {
            activeBuiltV3.setCutawayWalls(
              camEval.blockingWalls as Parameters<BuiltSceneV3['setCutawayWalls']>[0]
            );
          }

          // Update 3D Diegetic Explainer Charts & Slot-Reel ("Quay Thưởng TING!") right inside the 3D scene
          const diagram3DEval = diagram3DStage.updateFrame(shot.diagram, {
            camera,
            actorWorldPos: [
              primaryActor.root.position.x,
              primaryActor.root.position.y,
              primaryActor.root.position.z,
            ],
            actorHeadTopY: stableHeadTopY,
            isPortrait: aspect === '9x16',
            shotElapsedSec: stageShotLocalFrame / Math.max(1, activePlanForEval.fps),
            shotDurationSec: stageShotTotalFrames / Math.max(1, activePlanForEval.fps),
          });
          if (diagram3DEval.justTriggeredTing && p.isPlaying && !renderOverrides) {
            playDiagramTingChime(0.24);
          }

          // Relaxed frontal safeguard for solo monologues: ONLY intervene when actor faces >70° away (back to camera),
          // preserving natural 3/4 oblique angles, action staging, look_at targets, and orbit sweeps!
          if (
            !hasExplicitCamOrient &&
            !hasPartner &&
            !hasActSteps &&
            !shot.look_at &&
            cameraToRun !== 'insert' &&
            cameraToRun !== 'orbit' &&
            speaker3D.yaw === undefined
          ) {
            const spkX = primaryActor.root.position.x;
            const spkZ = primaryActor.root.position.z;
            const spkYaw = primaryActor.root.rotation.y;
            const toCamX = camera.position.x - spkX;
            const toCamZ = camera.position.z - spkZ;
            const toCamLen = Math.hypot(toCamX, toCamZ) || 1;
            const postDot = (Math.sin(spkYaw) * toCamX + Math.cos(spkYaw) * toCamZ) / toCamLen;
            if (postDot < 0.35) {
              const faceCamYaw = Math.atan2(toCamX, toCamZ);
              primaryActor.root.rotation.y = faceCamYaw;
              primaryActor.root.updateMatrixWorld(true);
            }
          }

          // Keep subtle Stage Rim Light gently behind the subject opposite the active camera (0 shadow cost)
          if (stageRimLight.visible) {
            const subX = primaryActor.root.position.x;
            const subY = primaryActor.root.position.y + 1.05 * stageScale;
            const subZ = primaryActor.root.position.z;
            const awayX = subX - camera.position.x;
            const awayZ = subZ - camera.position.z;
            const awayLen = Math.hypot(awayX, awayZ) || 1;
            const nx = awayX / awayLen;
            const nz = awayZ / awayLen;
            stageRimLight.position.set(
              subX + nx * 3.2 - nz * 1.1,
              subY + 2.2,
              subZ + nz * 3.2 + nx * 1.1
            );
            stageRimLight.target.position.set(subX, subY, subZ);
            stageRimLight.target.updateMatrixWorld();
          }
        }

        const primaryYawRelCam = computeYawRelativeToCameraDeg(
          primaryActor.root.position,
          primaryActor.root.rotation.y,
          camera.position
        );
        const mouthOpen =
          interactionState?.mouthOverride === 'sip' ? 0 : lipSync.mouthOpen;
        const autoActionExpr =
          shot.expression ??
          (shot.action === 'cry'
            ? 'crying'
            : shot.action === 'dizzy'
              ? 'dizzy'
              : undefined);
        primaryActor.updateFaceExpression(
          shot.mood,
          isActorBlinking(primaryActor.characterId, actorFrame),
          mouthOpen,
          {
            frame: actorFrame,
            expressionOverride: autoActionExpr,
            gazeYawDeg: speaker3D.gazeYawDeg ?? primaryLookGazeYawDeg ?? interactionState?.gazeYawDeg,
            gazePitchDeg: primaryLookGazePitchDeg ?? interactionState?.gazePitchDeg,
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

        // Optional Dialogue Partner Actor (2-character blocking + reciprocal hand_over & 3D asset interaction)
        let activePartnerActor: Actor3DRig | null = null;
        if (hasPartner && shot.partner) {
          const partnerActor = getOrBuildActor(shot.partner, tier);
          if (partnerActor !== primaryActor) {
            activePartnerActor = partnerActor;
            const partnerMark = stagePartnerMark;
            partnerActor.root.visible = true;
            partnerActor.root.scale.setScalar(stageScale);
            if (partner3D.position) {
              partnerActor.root.position.copy(partner3D.position);
              partnerActor.root.rotation.set(0, partner3D.yaw ?? 0, 0);
            } else {
              partnerActor.root.position.set(partnerMark[0], 0, partnerMark[2]);
              // CỤM 3 Anti-Body-Clipping Spacing: allow exact reach spacing during close-contact verbs while preventing overlap
              const isCloseContactVerb =
                interactionState?.activeVerb === 'hug' ||
                interactionState?.activeVerb === 'shake_hand' ||
                interactionState?.activeVerb === 'high_five' ||
                interactionState?.activeVerb === 'hand_over';
              const pdx = partnerActor.root.position.x - primaryActor.root.position.x;
              const pdz = partnerActor.root.position.z - primaryActor.root.position.z;
              const pDist = Math.hypot(pdx, pdz);
              if (isCloseContactVerb) {
                const minCloseDist = 0.56 * stageScale;
                if (pDist < minCloseDist) {
                  const pushYaw = pDist > 1e-4 ? Math.atan2(pdx, pdz) : Math.PI * 0.5;
                  partnerActor.root.position.x =
                    primaryActor.root.position.x + Math.sin(pushYaw) * minCloseDist;
                  partnerActor.root.position.z =
                    primaryActor.root.position.z + Math.cos(pushYaw) * minCloseDist;
                }
              } else if (pDist < MIN_ACTOR_SPACING_M) {
                const pushYaw = pDist > 1e-4 ? Math.atan2(pdx, pdz) : Math.PI * 0.5;
                partnerActor.root.position.x =
                  primaryActor.root.position.x + Math.sin(pushYaw) * MIN_ACTOR_SPACING_M;
                partnerActor.root.position.z =
                  primaryActor.root.position.z + Math.cos(pushYaw) * MIN_ACTOR_SPACING_M;
              } else if (aspect === '9x16' && pDist > 1.08) {
                // Pull partner closer inside narrow 9:16 portrait frames so both characters stay in view
                const pullYaw = Math.atan2(pdx, pdz);
                const targetDist = 1.0;
                partnerActor.root.position.x =
                  primaryActor.root.position.x + Math.sin(pullYaw) * targetDist;
                partnerActor.root.position.z =
                  primaryActor.root.position.z + Math.cos(pullYaw) * targetDist;
              }
              const faceToPrimary = Math.atan2(
                primaryActor.root.position.x - partnerActor.root.position.x,
                primaryActor.root.position.z - partnerActor.root.position.z
              );
              partnerActor.root.rotation.set(0, faceToPrimary, 0);
            }
            partnerActor.setDirectionalShadow(stageKeyDir);
            partnerActor.setFaceFillForLighting(activeFaceLightingKey);

            const pState = interactionState?.partnerState ?? null;
            const partnerPropId = partner3D.heldEntry ? null : (pState?.holdingPropId ?? null);
            // Atomic hand_over conservation: detach from speaker FIRST before attaching to partner (never duplicate!)
            if (partnerPropId && primaryActor.getHoldingPropId() === partnerPropId) {
              primaryActor.setHoldingProp(null, createStorytellingProp);
            }
            partnerActor.setHoldingProp(partnerPropId, createStorytellingProp);

            const pPose = evaluateActionPose('idle', actorFrame + 18, {
              fps: p.plan.fps,
              mood: shot.mood,
              characterId: partnerActor.characterId,
              isTalking: false,
              hasProp: Boolean(pState?.holdingPropId || partner3D.heldEntry),
            });
            const listeningNod = !pState && isTalking ? Math.sin(actorFrame * 0.14) * 0.045 : 0;
            // Partner naturally tracks an active rolling/flying prop, shot.look_at, or the speaker!
            const partnerFocalTarget: readonly [number, number, number] =
              interactionState?.thrownPropWorldPos
                ? [
                    interactionState.thrownPropWorldPos.x,
                    interactionState.thrownPropWorldPos.y,
                    interactionState.thrownPropWorldPos.z,
                  ]
                : shotLookAtWorld
                  ? shotLookAtWorld
                  : [
                      primaryActor.root.position.x,
                      primaryActor.root.position.y + 1.35 * stageScale,
                      primaryActor.root.position.z,
                    ];
            const partnerToFocalYaw = Math.atan2(
              partnerFocalTarget[0] - partnerActor.root.position.x,
              partnerFocalTarget[2] - partnerActor.root.position.z
            );
            let partnerYawDiff = partnerToFocalYaw - partnerActor.root.rotation.y;
            while (partnerYawDiff > Math.PI) partnerYawDiff -= Math.PI * 2;
            while (partnerYawDiff < -Math.PI) partnerYawDiff += Math.PI * 2;
            const partnerAutoGazeDeg = THREE.MathUtils.clamp(
              THREE.MathUtils.radToDeg(partnerYawDiff) * 0.65,
              -26,
              26
            );
            const partnerFocalDy = partnerFocalTarget[1] - (partnerActor.root.position.y + 1.38 * stageScale);
            const partnerFocalDist = Math.max(
              0.35,
              Math.hypot(
                partnerFocalTarget[0] - partnerActor.root.position.x,
                partnerFocalTarget[2] - partnerActor.root.position.z
              )
            );
            const partnerAutoGazePitchDeg = interactionState?.thrownPropWorldPos
              ? THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan2(partnerFocalDy, partnerFocalDist)) * 0.55, -20, 14)
              : isTalking
                ? 2
                : 0;
            const partnerAutoHeadTurnY =
              !pState && partner3D.headTurnY === undefined
                ? THREE.MathUtils.clamp(partnerYawDiff * 0.42, -0.45, 0.45)
                : 0;

            const mergedPartnerLayer =
              pState ||
              partner3D.sitBlend !== undefined ||
              partner3D.rideBlend !== undefined ||
              partner3D.crouchBlend !== undefined ||
              partner3D.walkWeight !== undefined ||
              partner3D.torsoLeanX !== undefined ||
              partner3D.headTurnY !== undefined ||
              listeningNod !== 0 ||
              Math.abs(partnerAutoHeadTurnY) > 0.01
                ? {
                    torsoLeanX: (pState?.torsoLeanX ?? 0) + (partner3D.torsoLeanX ?? 0),
                    torsoYawY: pState?.torsoYawY ?? 0,
                    headNodX: (pState?.headNodX ?? 0) + listeningNod,
                    headTurnY:
                      (pState?.headTurnY ?? 0) +
                      (partner3D.headTurnY ?? 0) +
                      partnerAutoHeadTurnY,
                    sitBlend: partner3D.sitBlend ?? 0,
                    crouchBlend: partner3D.crouchBlend ?? 0,
                    rideBlend: partner3D.rideBlend ?? 0,
                    seatHeightNative: partner3D.seatHeightNative ?? null,
                    walkWeight: partner3D.walkWeight ?? 0,
                    walkPhaseRad: partner3D.walkPhaseRad ?? 0,
                  }
                : undefined;

            const pSquash = partnerActor.applyPose(pPose, {
              frame: actorFrame + 18,
              fps: p.plan.fps,
              mood: shot.mood,
              rightArmOverride: partner3D.rightArm ?? pState?.rightArmIK ?? undefined,
              leftArmOverride: partner3D.leftArm ?? pState?.leftArmIK ?? undefined,
              interactionLayer: mergedPartnerLayer,
            });
            partnerActor.updateFaceExpression(
              shot.mood,
              isActorBlinking(partnerActor.characterId, actorFrame),
              0,
              {
                frame: actorFrame,
                gazeYawDeg: partner3D.gazeYawDeg ?? pState?.gazeYawDeg ?? partnerAutoGazeDeg,
                gazePitchDeg: pState?.gazePitchDeg ?? partnerAutoGazePitchDeg,
                headYawRelativeToCameraDeg: computeYawRelativeToCameraDeg(
                  partnerActor.root.position,
                  partnerActor.root.rotation.y,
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

        // Phase 1 Multi-Character Crowd & Supporting Cast (`extras=` + `extras_action=` / `crowd`, up to MAX_CROWD_ACTORS = 12)
        const extraIds = (shot.extras ?? [])
          .filter((id) => id && id !== shot.speaker && id !== shot.partner)
          .slice(0, MAX_CROWD_ACTORS);
        if (extraIds.length > 0) {
          // Resolve live crowd focal target: explicit `shot.crowd.target`, active rolling/flying prop, shot.look_at, or speaker!
          let crowdFocalWorld: readonly [number, number, number] = [
            primaryActor.root.position.x,
            primaryActor.root.position.y + 1.35 * stageScale,
            primaryActor.root.position.z,
          ];
          const crowdTargetKey = shot.crowd?.target;
          if (crowdTargetKey) {
            if (interactionState?.thrownPropWorldPos && (crowdTargetKey === interactionState.thrownPropId || crowdTargetKey === 'prop')) {
              crowdFocalWorld = [
                interactionState.thrownPropWorldPos.x,
                interactionState.thrownPropWorldPos.y,
                interactionState.thrownPropWorldPos.z,
              ];
            } else if (stagePropWorldPositions[crowdTargetKey]) {
              crowdFocalWorld = stagePropWorldPositions[crowdTargetKey]!;
            } else if (stageMarksWorld[crowdTargetKey]) {
              const mk = stageMarksWorld[crowdTargetKey]!;
              crowdFocalWorld = [mk[0], mk[1] + 0.55 * stageScale, mk[2]];
            }
          } else if (interactionState?.thrownPropWorldPos) {
            crowdFocalWorld = [
              interactionState.thrownPropWorldPos.x,
              interactionState.thrownPropWorldPos.y,
              interactionState.thrownPropWorldPos.z,
            ];
          } else if (shotLookAtWorld) {
            crowdFocalWorld = shotLookAtWorld;
          }

          const crowdFrames = evaluateCrowdFrame({
            extraIds,
            directive: shot.crowd,
            shotLocalFrame,
            fps: p.plan.fps,
            mood: shot.mood,
            centerWorld: defaultCenter,
            lookTargetWorld: [crowdFocalWorld[0], crowdFocalWorld[1], crowdFocalWorld[2]],
            actorScale: stageScale,
          });
          crowdFrames.forEach((cf) => {
            const extraActor = getOrBuildActor(cf.characterId, tier);
            if (extraActor === primaryActor || extraActor === activePartnerActor) return;
            extraActor.root.visible = true;
            extraActor.root.scale.setScalar(stageScale);
            let ex = cf.position[0];
            let ez = cf.position[2];
            // Enforce >= 0.95m anti-body-clipping separation against both primaryActor and activePartnerActor
            const anchors: Array<readonly [number, number]> = [
              [primaryActor.root.position.x, primaryActor.root.position.z],
            ];
            if (activePartnerActor) {
              anchors.push([activePartnerActor.root.position.x, activePartnerActor.root.position.z]);
            }
            for (const [ax0, az0] of anchors) {
              const edx = ex - ax0;
              const edz = ez - az0;
              const eDist = Math.hypot(edx, edz);
              if (eDist < MIN_ACTOR_SPACING_M) {
                const pushAngle = eDist > 1e-4 ? Math.atan2(edx, edz) : cf.index + 0.7;
                ex = ax0 + Math.sin(pushAngle) * MIN_ACTOR_SPACING_M;
                ez = az0 + Math.cos(pushAngle) * MIN_ACTOR_SPACING_M;
              }
            }
            extraActor.root.position.set(ex, cf.position[1], ez);
            extraActor.root.rotation.set(0, cf.yaw, 0);
            extraActor.setDirectionalShadow(stageKeyDir);
            extraActor.setFaceFillForLighting(activeFaceLightingKey);
            extraActor.setHoldingProp(null, createStorytellingProp);

            const phaseOffset = Math.round(cf.phaseOffsetFrames);
            const extraNod =
              !shot.crowd && isTalking ? Math.sin((actorFrame + phaseOffset) * 0.12) * 0.038 : 0;
            const extraToFocalYaw = Math.atan2(
              crowdFocalWorld[0] - extraActor.root.position.x,
              crowdFocalWorld[2] - extraActor.root.position.z
            );
            let extraYawDiff = extraToFocalYaw - extraActor.root.rotation.y;
            while (extraYawDiff > Math.PI) extraYawDiff -= Math.PI * 2;
            while (extraYawDiff < -Math.PI) extraYawDiff += Math.PI * 2;
            const extraAutoGazeDeg = THREE.MathUtils.clamp(
              THREE.MathUtils.radToDeg(extraYawDiff) * 0.65,
              -26,
              26
            );
            const extraFocalDy = crowdFocalWorld[1] - (extraActor.root.position.y + 1.32 * stageScale);
            const extraFocalDist = Math.max(
              0.35,
              Math.hypot(
                crowdFocalWorld[0] - extraActor.root.position.x,
                crowdFocalWorld[2] - extraActor.root.position.z
              )
            );
            const extraAutoGazePitchDeg = THREE.MathUtils.clamp(
              THREE.MathUtils.radToDeg(Math.atan2(extraFocalDy, extraFocalDist)) * 0.5,
              -20,
              14
            );
            const extraAutoHeadTurnY = THREE.MathUtils.clamp(extraYawDiff * 0.42, -0.45, 0.45);

            const extraSquash = extraActor.applyPose(cf.pose, {
              frame: actorFrame + phaseOffset,
              fps: p.plan.fps,
              mood: shot.mood,
              expressionOverride: shot.crowd ? cf.expression : undefined,
              interactionLayer:
                extraNod !== 0 || cf.action === 'sit' || Math.abs(extraAutoHeadTurnY) > 0.01
                  ? {
                      torsoLeanX: 0,
                      torsoYawY: 0,
                      headNodX: extraNod,
                      headTurnY: extraAutoHeadTurnY,
                      sitBlend: cf.action === 'sit' ? 1 : 0,
                      seatHeightNative: null,
                      walkWeight: 0,
                      walkPhaseRad: 0,
                    }
                  : undefined,
            });
            extraActor.updateFaceExpression(
              shot.mood,
              isActorBlinking(extraActor.characterId, actorFrame + phaseOffset),
              0,
              {
                frame: actorFrame,
                expressionOverride: shot.crowd ? cf.expression : undefined,
                gazeYawDeg: extraAutoGazeDeg,
                gazePitchDeg: extraAutoGazePitchDeg,
                headYawRelativeToCameraDeg: computeYawRelativeToCameraDeg(
                  extraActor.root.position,
                  extraActor.root.rotation.y,
                  camera.position
                ),
              }
            );
            extraActor.syncOutlineStyle({
              frame: actorFrame,
              viewportHeight: viewportH,
              fovDeg: camera.fov,
              lineBoilEnabled: p.lookDev.lineBoil,
              squashScale: extraSquash,
            });
          });
        }

        // Finalize 3D Shared Assets world transforms, hand attachments, companion follow & per-frame 3D animations
        for (const item of visiblePlacedEntries) {
          const { placed, built, tf, yawRad } = item;
          const mode3D = placed.characterInteraction ?? 'none';
          const targetActor =
            placed.interactActor === 'partner' && activePartnerActor
              ? activePartnerActor
              : primaryActor;

          if (mode3D === 'hold_in_hand') {
            if (built.root.parent !== targetActor.rightHandGroup) {
              built.root.parent?.remove(built.root);
              targetActor.rightHandGroup.add(built.root);
            }
            const invMeter = 1 / Math.max(0.25, meterScale);
            built.root.position.set(
              built.handHoldOffset.x * invMeter,
              built.handHoldOffset.y * invMeter,
              built.handHoldOffset.z * invMeter
            );
            built.root.rotation.copy(built.handHoldEuler);
            const hs = built.handHoldScale * tf.scale * invMeter;
            built.root.scale.set(placed.flipX ? -hs : hs, hs, hs);
            built.selectionRing.visible = false;
            built.root.visible = true;
          } else if (mode3D === 'follow_character') {
            if (built.root.parent !== placedAssets3DGroup) {
              built.root.parent?.remove(built.root);
              placedAssets3DGroup.add(built.root);
            }
            const actorYaw = targetActor.root.rotation.y;
            const sideDist = 0.72 * meterToStage;
            const backDist = 0.32 * meterToStage;
            const followWorldX =
              targetActor.root.position.x -
              Math.cos(actorYaw) * sideDist -
              Math.sin(actorYaw) * backDist;
            const followWorldZ =
              targetActor.root.position.z +
              Math.sin(actorYaw) * sideDist -
              Math.cos(actorYaw) * backDist;
            built.root.position.set(
              followWorldX - defaultCenter[0],
              tf.worldY * meterToStage,
              followWorldZ - defaultCenter[2]
            );
            built.root.rotation.set(0, actorYaw, 0);
            const ws = tf.scale * meterToStage;
            built.root.scale.set(placed.flipX ? -ws : ws, ws, ws);
            built.selectionRing.visible =
              !customShot && !hideHelpers && p.selectedPlacedAssetId === placed.instanceId;
            built.root.visible = true;
            if (item.effectiveAnimState === 'idle') {
              item.effectiveAnimState = 'walk';
            }
          } else {
            if (built.root.parent !== placedAssets3DGroup) {
              built.root.parent?.remove(built.root);
              placedAssets3DGroup.add(built.root);
            }
            // Atomic zero-duplicate transfer: hide placed 3D object while picked up, rolled, or thrown by `act=`!
            const hiddenByAct =
              interactionState?.scenePropHiddenId === placed.assetId ||
              interactionState?.scenePropHiddenId === placed.instanceId;
            if (hiddenByAct) {
              built.root.visible = false;
              continue;
            }
            let objLocalX = tf.worldX * meterToStage;
            let objWorldY = tf.worldY * meterToStage;
            let objLocalZ = tf.worldZ * meterToStage;
            let collisionSpinZ = 0;
            // Apply live push/pull displacement delta from `act=push(...)` / `act=pull(...)`
            const ppDelta = interactionState?.pushPullObjectDelta;
            if (ppDelta && (ppDelta.objectId === placed.assetId || ppDelta.objectId === placed.instanceId)) {
              objLocalX += ppDelta.dx;
              objLocalZ += ppDelta.dz;
            }
            // Apply deterministic multi-object collision knockback & tumble scatter
            const colImp = collisionEval?.impulses[placed.instanceId];
            if (colImp?.collided) {
              objLocalX += colImp.offsetX * meterToStage;
              objWorldY += colImp.offsetY * meterToStage;
              objLocalZ += colImp.offsetZ * meterToStage;
              collisionSpinZ = colImp.spinRad;
            }
            // Subtitle Safe Zone Guard (9:16): keep grounded @objects flush on floor (y unchanged)
            // while pushing depth away from camera/speaker legs so they clear the bottom 18% subtitle band
            if (
              aspect === '9x16' &&
              item.asset.category !== 'furniture' &&
              item.asset.category !== 'vehicles' &&
              item.asset.category !== 'environment' &&
              built.interactHeight * tf.scale < 1.15
            ) {
              camera.updateMatrixWorld(true);
              const safeResult = applySubtitleSafeZoneGuard({
                camPos: [camera.position.x, camera.position.y, camera.position.z],
                camTarget: [
                  primaryActor.root.position.x,
                  primaryActor.root.position.y + 0.9 * stageScale,
                  primaryActor.root.position.z,
                ],
                fovDeg: camera.fov,
                aspectRatio: 9 / 16,
                objectPos: [
                  defaultCenter[0] + objLocalX,
                  objWorldY,
                  defaultCenter[2] + objLocalZ,
                ],
                objectHeightM: Math.max(0.2, built.interactHeight * tf.scale * meterToStage),
                speakerPos: [
                  primaryActor.root.position.x,
                  primaryActor.root.position.y,
                  primaryActor.root.position.z,
                ],
              });
              objLocalX = safeResult.position[0] - defaultCenter[0];
              objLocalZ = safeResult.position[2] - defaultCenter[2];
            }
            built.root.position.set(objLocalX, objWorldY, objLocalZ);
            // Physical no-slip rolling spin (`theta = distance / radius`) for rolling moving props
            const rollSpinX =
              item.hasMovePath && item.placed.animationState === 'roll_over'
                ? item.moveDistM / Math.max(0.12, built.interactHeight * 0.5 * tf.scale)
                : 0;
            const pathPitchX = item.scriptedMeta?.pitchRad ?? 0;
            const pathRollZ = (item.scriptedMeta?.rollRad ?? 0) + collisionSpinZ;
            built.root.rotation.set(rollSpinX + pathPitchX, yawRad, pathRollZ);
            const ws = tf.scale * meterToStage;
            built.root.scale.set(placed.flipX ? -ws : ws, ws, ws);
            built.selectionRing.visible =
              !customShot && !hideHelpers && p.selectedPlacedAssetId === placed.instanceId;
            built.root.visible = true;
          }

          animateAssetMesh3D(
            built,
            item.effectiveAnimState,
            frame,
            p.plan.fps,
            placed.animationSpeed
          );

          // Apply exact no-slip wheel spin from PathTrafficPhysics3D when moving along a path
          if (item.scriptedMeta?.wheelSpinRad !== undefined && built.parts.wheels.length > 0) {
            for (const wh of built.parts.wheels) {
              wh.rotation.x = item.scriptedMeta.wheelSpinRad;
            }
          }

          // Apply deterministic stateful sub-part animations & live diegetic Canvas2D surfaces
          const meta = item.scriptedMeta;
          const isDiegeticOrHollow =
            Boolean(meta?.state || meta?.label || meta?.screenLines?.length) ||
            Boolean(built.parts.bodyGroup.userData.hasHollowCabin) ||
            placed.assetId === 'prop_flip_counter' ||
            placed.assetId === 'prop_phone_display' ||
            placed.assetId === 'prop_traffic_light' ||
            placed.assetId === 'prop_window_blinds' ||
            placed.assetId === 'prop_diegetic_sign' ||
            placed.assetId === 'prop_marquee_arrow' ||
            placed.assetId === 'prop_speed_radar' ||
            placed.assetId === 'plant_ancient_tree' ||
            Boolean(built.root.getObjectByName('part_upper_trunk')) ||
            placed.assetId === 'vehicle_police_suv' ||
            placed.assetId === 'vehicle_tow_truck';
          if (isDiegeticOrHollow) {
            applyStatefulSubPartAnimation(built.root, {
              state: meta?.state,
              stateFrom: meta?.stateFrom,
              stateTo: meta?.stateTo,
              label: meta?.label,
              screenLines: meta?.screenLines,
              progress01: shotProgress01,
              steerAngleRad: meta?.steerAngleRad,
            });
          }
        }

        // Procedural 2D/3D FX Billboards (explicit shot.fx + verb triggeredFx + auto dizzy_stars/tear_stream)
        const fxRequests: ActiveFx2dRequest[] = [];
        if (p.lookDev.fx2d) {
          const autoFx: Fx2dType[] = [];
          if (shot.action === 'dizzy' || shot.expression === 'dizzy') {
            autoFx.push('dizzy_stars');
          } else if (shot.action === 'cry' || shot.expression === 'crying') {
            autoFx.push('tear_stream');
          }
          const combinedFx = Array.from(
            new Set<Fx2dType>([
              ...(shot.fx ?? []),
              ...(interactionState?.triggeredFx ?? []),
              ...autoFx,
            ])
          )
            .filter((fxType) => String(fxType) !== 'dust_puff')
            .slice(0, 1); // Strictly at most 1 status FX icon on head at a time
          primaryActor.getHeadTopWorldPos(tempHeadTop);
          const fxScaleFactor = primaryActor.root.scale.y || 1;
          combinedFx.forEach((fxType, idx) => {
            const isGroundFx = fxType === 'dust_puff';
            const isCrownCenteredFx =
              fxType === 'dizzy_stars' || fxType === 'gloom_cloud' || fxType === 'lightbulb';
            const sideSign = idx % 2 === 0 ? 1 : -1;
            const anchor = isGroundFx
              ? new THREE.Vector3(
                  primaryActor.root.position.x - 0.18 * fxScaleFactor,
                  0.22 * fxScaleFactor,
                  primaryActor.root.position.z + 0.12 * fxScaleFactor
                )
              : isCrownCenteredFx
                ? new THREE.Vector3(
                    tempHeadTop.x,
                    tempHeadTop.y + (fxType === 'dizzy_stars' ? 0.09 : 0.18) * fxScaleFactor,
                    tempHeadTop.z
                  )
                : new THREE.Vector3(
                    tempHeadTop.x + sideSign * 0.42 * fxScaleFactor,
                    tempHeadTop.y - 0.06 * fxScaleFactor,
                    tempHeadTop.z
                  );
            fxRequests.push({
              type: fxType,
              anchorWorldPos: anchor,
              scale:
                (isGroundFx
                  ? 0.52
                  : fxType === 'dizzy_stars'
                    ? 0.54
                    : fxType === 'gloom_cloud'
                      ? 0.50
                      : 0.42) * fxScaleFactor,
            });
          });
        }
        fxLayer.update(
          fxRequests,
          actorFrame,
          tier,
          `${shot.shot_id}_${primaryActor.characterId}`,
          camera
        );

        // Universal Deterministic 3D Particle FX Engine (`@fx3d`, verb impacts, prop lifecycle & weather)
        const fx3dRequests: ParticleFx3dRequest[] = [];
        const resolveFx3dAnchor = (
          at?: string,
          x?: number,
          y?: number,
          z?: number
        ): readonly [number, number, number] => {
          if (at) {
            const key = at.toLowerCase();
            if (key === 'speaker' || key === shot.speaker.toLowerCase()) {
              return [
                primaryActor.root.position.x,
                primaryActor.root.position.y + 0.5 * stageScale,
                primaryActor.root.position.z,
              ];
            }
            if (activePartnerActor && (key === 'partner' || key === (shot.partner ?? '').toLowerCase())) {
              return [
                activePartnerActor.root.position.x,
                activePartnerActor.root.position.y + 0.5 * stageScale,
                activePartnerActor.root.position.z,
              ];
            }
            const matchedProp = visiblePlacedEntries.find(
              (e) =>
                e.placed.instanceId.toLowerCase() === key ||
                e.placed.assetId.toLowerCase() === key ||
                e.placed.name.toLowerCase() === key
            );
            if (matchedProp) {
              return [
                matchedProp.worldPos.x,
                matchedProp.worldPos.y + 0.35 * meterToStage,
                matchedProp.worldPos.z,
              ];
            }
            const mark = stageMarksWorld[at];
            if (mark) {
              return [mark[0], 0.25, mark[2]];
            }
          }
          if (x !== undefined || y !== undefined || z !== undefined) {
            return [
              (x ?? 0) * meterToStage,
              Math.max(0.05, (y ?? 0.25) * meterToStage),
              (z ?? 0) * meterToStage,
            ];
          }
          return [
            primaryActor.root.position.x + Math.sin(primaryActor.root.rotation.y) * 0.45 * stageScale,
            primaryActor.root.position.y + 0.32 * stageScale,
            primaryActor.root.position.z + Math.cos(primaryActor.root.rotation.y) * 0.45 * stageScale,
          ];
        };

        // 1. Explicit `@fx3d` script directives
        if (shot.fx3d && shot.fx3d.length > 0) {
          shot.fx3d.forEach((fxSpec, idx) => {
            const startAt = fxSpec.at ?? 0;
            if (shotProgress01 < startAt) return;
            const localP = THREE.MathUtils.clamp(
              (shotProgress01 - startAt) / Math.max(0.05, 1 - startAt),
              0,
              1
            );
            fx3dRequests.push({
              type: fxSpec.type,
              origin: resolveFx3dAnchor(fxSpec.target, fxSpec.x, fxSpec.y, fxSpec.z),
              scale: (fxSpec.scale ?? 1.0) * meterToStage,
              color: fxSpec.color,
              progress01: localP,
              timeSec: activeTimeSec,
              seed: 101 + idx * 37,
            });
          });
        }

        // 2. Automatic verb-triggered 3D bursts (`plant`, `chop`, `hammer`, `toss_items`, etc.)
        if (interactionState?.triggeredFx3d && interactionState.triggeredFx3d.length > 0) {
          const verbOrigin = resolveFx3dAnchor(interactionState.activeAnchorTargetId ?? undefined);
          interactionState.triggeredFx3d.forEach((fxType, idx) => {
            fx3dRequests.push({
              type: fxType,
              origin:
                fxType === 'cash_rain'
                  ? [
                      primaryActor.root.position.x,
                      primaryActor.root.position.y + 1.45 * stageScale,
                      primaryActor.root.position.z,
                    ]
                  : verbOrigin,
              scale: 0.9 * meterToStage,
              progress01: shotProgress01,
              timeSec: activeTimeSec,
              seed: 211 + idx * 19,
            });
          });
        }

        // 3. Automatic prop lifecycle & crash-state 3D particles (`grow`, `chop_fall`, `crash_damage`, `flip_crash`)
        visiblePlacedEntries.forEach((entry, idx) => {
          const st = entry.scriptedMeta?.state;
          if (!st) return;
          const pos: readonly [number, number, number] = [
            entry.worldPos.x,
            entry.worldPos.y + 0.35 * meterToStage,
            entry.worldPos.z,
          ];
          if (st === 'chop_fall' && shotProgress01 > 0.15) {
            fx3dRequests.push(
              {
                type: 'debris_shockwave',
                origin: [pos[0], entry.worldPos.y + 0.25 * meterToStage, pos[2]],
                scale: 0.85 * meterToStage,
                progress01: THREE.MathUtils.clamp((shotProgress01 - 0.15) / 0.85, 0, 1),
                timeSec: activeTimeSec,
                seed: 313 + idx * 17,
              },
              {
                type: 'leaf_burst',
                origin: [pos[0], entry.worldPos.y + 1.15 * meterToStage, pos[2]],
                scale: 1.0 * meterToStage,
                progress01: THREE.MathUtils.clamp((shotProgress01 - 0.15) / 0.85, 0, 1),
                timeSec: activeTimeSec,
                seed: 419 + idx * 17,
              }
            );
          } else if (st === 'grow' && shotProgress01 < 0.85) {
            fx3dRequests.push({
              type: 'dust_cloud',
              origin: [pos[0], entry.worldPos.y + 0.1 * meterToStage, pos[2]],
              scale: 0.78 * meterToStage,
              progress01: shotProgress01,
              timeSec: activeTimeSec,
              seed: 521 + idx * 13,
            });
          } else if (st === 'crash_damage' || st === 'flip_crash') {
            fx3dRequests.push({
              type: 'smoke_plume',
              origin: [pos[0], entry.worldPos.y + 0.75 * meterToStage, pos[2]],
              scale: 1.05 * meterToStage,
              progress01: shotProgress01,
              timeSec: activeTimeSec,
              seed: 613 + idx * 23,
            });
          }
        });

        // 4. Weather rain streaks overlay in 3D space when scene weather is rain/storm
        if (shot.weather?.type === 'rain' || shot.weather?.type === 'storm') {
          fx3dRequests.push({
            type: 'rain_streaks',
            origin: [
              primaryActor.root.position.x,
              primaryActor.root.position.y + 1.8 * stageScale,
              primaryActor.root.position.z,
            ],
            scale: (shot.weather.intensity ?? 0.8) * 1.15 * meterToStage,
            progress01: shotProgress01,
            timeSec: activeTimeSec,
            seed: 709,
          });
        }

        particleFx3d.update(fx3dRequests);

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
        resetForExport: () => {
          cinematicCamController.reset();
          activeStageLightingSceneKey = '';
          lastCameraPlanSignature = '';
        },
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
      let playheadFloat = propsRef.current.currentFrame;
      let lastRenderedPlayFrame = -1;
      let lastPushedPlayFrame = -1;
      let lastSeenPropFrame = propsRef.current.currentFrame;
      let wasPlayingStage = false;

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
          const totalFrames = Math.max(1, p.plan.total_frames);
          const now = performance.now();
          if (!wasPlayingStage) {
            // Fresh Play start: seed monotonic playhead from current UI frame once
            wasPlayingStage = true;
            playheadFloat = ((p.currentFrame % totalFrames) + totalFrames) % totalFrames;
            lastRenderedPlayFrame = Math.floor(playheadFloat);
            lastPushedPlayFrame = lastRenderedPlayFrame;
            lastSeenPropFrame = p.currentFrame;
            lastPlayTimestamp = now;
          } else {
            // If user explicitly scrubbed timeline while playing (prop changed to a frame we did not push), honor seek
            if (p.currentFrame !== lastSeenPropFrame) {
              lastSeenPropFrame = p.currentFrame;
              if (p.currentFrame !== lastPushedPlayFrame) {
                playheadFloat = ((p.currentFrame % totalFrames) + totalFrames) % totalFrames;
                lastRenderedPlayFrame = -1;
              }
            }
            // Clamp dtSec <= 0.1s so tab switch / GC hiccup never skips > 3 frames at once
            const dtSec = Math.max(0, Math.min(0.1, (now - lastPlayTimestamp) / 1000));
            lastPlayTimestamp = now;
            playheadFloat = (playheadFloat + dtSec * Math.max(1, p.plan.fps)) % totalFrames;
          }
          const nextFrame = Math.floor(playheadFloat);
          // Only render & notify React when integer timeline frame actually advances:
          // eliminates 60Hz/120Hz double-stepping and stale React-state backward camera snaps!
          if (nextFrame !== lastRenderedPlayFrame) {
            lastRenderedPlayFrame = nextFrame;
            lastPushedPlayFrame = nextFrame;
            renderDeterministicFrame(nextFrame);
            p.onFrameAdvance(nextFrame);
            if (isSoftwareGl) {
              afterDraw(playbackTick);
              return;
            }
          }
          frameId = requestAnimationFrame(playbackTick);
        } else if (
          p.inspectorMode === 'character' &&
          p.characterPreview.actionMode !== 'idle'
        ) {
          wasPlayingStage = false;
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
          wasPlayingStage = false;
          const cycleLen =
            p.scenePreview.actorInteraction === 'walk_sit_drink_stand_walk' ? 270 : 180;
          sceneV3AnimFrame = (sceneV3AnimFrame + 1) % cycleLen;
          renderDeterministicFrame(p.currentFrame);
          if (isSoftwareGl) {
            afterDraw(playbackTick);
          } else {
            frameId = window.setTimeout(playbackTick, 33);
          }
        } else {
          wasPlayingStage = false;
          lastPlayTimestamp = performance.now();
          frameId = window.setTimeout(playbackTick, 120);
        }
      }

      renderDeterministicFrame(propsRef.current.currentFrame);
      frameId = window.setTimeout(playbackTick, 120);

      // Pointer drag-to-orbit inspection + 3D Raycast select/drag for Placed 3D Assets
      const dom = renderer.domElement;
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const dragHitPoint = new THREE.Vector3();
      const dragOffsetXZ = new THREE.Vector2();
      let dragging3DAssetId: string | null = null;

      const updatePointerNdc = (e: PointerEvent) => {
        const rect = dom.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      };

      const findPlacedInstanceId = (obj: THREE.Object3D | null): string | null => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (typeof cur.userData?.placedInstanceId === 'string') {
            return cur.userData.placedInstanceId;
          }
          cur = cur.parent;
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        const p = propsRef.current;
        if (
          p.inspectorMode === 'stage' &&
          p.placedAssets &&
          p.placedAssets.length > 0 &&
          placedAssets3DGroup.visible
        ) {
          updatePointerNdc(e);
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(placedAssets3DGroup.children, true);
          for (const h of hits) {
            const instId = findPlacedInstanceId(h.object);
            if (!instId) continue;
            const targetPlaced = p.placedAssets.find((pl) => pl.instanceId === instId);
            if (!targetPlaced || targetPlaced.locked) continue;
            p.onSelectPlacedAsset?.(instId);
            const tf = interpolateAssetTransform(targetPlaced, p.currentFrame);
            dragPlane.constant = -(tf.worldY * lastMeterToStage);
            if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
              const objWorldX = lastStageCenter.x + tf.worldX * lastMeterToStage;
              const objWorldZ = lastStageCenter.z + tf.worldZ * lastMeterToStage;
              dragOffsetXZ.set(objWorldX - dragHitPoint.x, objWorldZ - dragHitPoint.z);
              dragging3DAssetId = instId;
              dom.setPointerCapture(e.pointerId);
              requestRender();
              return;
            }
          }
        }

        orbitRef.current.dragging = true;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        dom.setPointerCapture(e.pointerId);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (dragging3DAssetId) {
          const p = propsRef.current;
          const target = p.placedAssets?.find((pl) => pl.instanceId === dragging3DAssetId);
          if (!target || !p.onUpdatePlacedAsset) return;
          updatePointerNdc(e);
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
            const invScale = 1 / Math.max(0.1, lastMeterToStage);
            const nextWorldX = Number(
              THREE.MathUtils.clamp(
                (dragHitPoint.x + dragOffsetXZ.x - lastStageCenter.x) * invScale,
                -4.5,
                4.5
              ).toFixed(2)
            );
            const nextWorldZ = Number(
              THREE.MathUtils.clamp(
                (dragHitPoint.z + dragOffsetXZ.y - lastStageCenter.z) * invScale,
                -4.5,
                4.5
              ).toFixed(2)
            );
            const nextPlaced: PlacedSceneAsset = {
              ...target,
              worldX: nextWorldX,
              worldZ: nextWorldZ,
              keyframes: target.keyframes.map((k) =>
                k.frame === p.currentFrame
                  ? { ...k, worldX: nextWorldX, worldZ: nextWorldZ }
                  : k
              ),
            };
            p.onUpdatePlacedAsset(nextPlaced);
            requestRender();
          }
          return;
        }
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
        dragging3DAssetId = null;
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
        placed3DCache.forEach(({ built }) => {
          built.root.parent?.remove(built.root);
          built.dispose();
        });
        placed3DCache.clear();
        scene.remove(placedAssets3DGroup);
        scene.remove(weatherController.group);
        weatherController.dispose();
        scene.remove(diagram3DStage.root);
        diagram3DStage.dispose();
        scene.remove(particleFx3d.group);
        particleFx3d.dispose();
        actorCache.forEach((rig) => {
          rig.root.parent?.remove(rig.root);
          rig.dispose();
        });
        actorCache.clear();
        disposeGroupChildren(stageThrownPropSlot);
        scene.remove(stageThrownPropSlot);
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

    // Trigger on-demand render whenever live parameters or 3D placed assets change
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
      props.placedAssets,
      props.assetById,
      props.selectedPlacedAssetId,
      props.projectGraphicStyle,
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
        eng.renderDeterministicFrame(propsRef.current.currentFrame, undefined, undefined, true);
        const url = eng.renderer.domElement.toDataURL('image/png');
        eng.renderDeterministicFrame(propsRef.current.currentFrame);
        return url;
      },
      captureThumbnail1280x720: (headline: string, channelName: string) => {
        const eng = engineRef.current;
        if (!eng) return null;
        const prevW = eng.renderer.domElement.clientWidth || 1280;
        const prevH = eng.renderer.domElement.clientHeight || 720;
        eng.camera.aspect = 16 / 9;
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(1280, 720, false);
        const activeShot = findShotForFrame(propsRef.current.plan, propsRef.current.currentFrame);
        eng.renderDeterministicFrame(propsRef.current.currentFrame, activeShot, '16x9');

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
          const shotDataUrl = eng.renderer.domElement.toDataURL('image/jpeg', 0.86);
          stills.push({
            shotId: shot.shot_id,
            env: shot.env,
            cameraIntent: shot.camera_intent,
            action: shot.action,
            dataUrl: shotDataUrl,
          });
        }

        eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
        eng.camera.updateProjectionMatrix();
        eng.renderer.setSize(prevW, prevH, false);
        eng.renderDeterministicFrame(propsRef.current.currentFrame);
        return stills;
      },
      renderEpisodeVideo: async (options: RenderEpisodeVideoOptions): Promise<RenderedEpisodeVideo> => {
        const eng = engineRef.current;
        if (!eng) {
          throw new Error('Khung hình 3D chưa sẵn sàng để xuất video.');
        }
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('Trình duyệt hiện tại không hỗ trợ MediaRecorder để ghi video WebM.');
        }

        const {
          plan: targetPlan,
          timings: targetTimings,
          includeCaptions = true,
          captionStyle: requestedCaptionStyle,
          fps: requestedFps,
          resolution = 'hd',
          channelWatermark,
          onProgress,
          signal,
        } = options;
        const effectiveCaptionStyle: CaptionStyleId = includeCaptions
          ? requestedCaptionStyle ?? propsRef.current.captionStyle ?? DEFAULT_CAPTION_STYLE
          : 'none';

        const isPortrait = targetPlan.format === 'short_9x16';
        const targetAspect: AspectMode = isPortrait ? '9x16' : '16x9';
        const width = isPortrait
          ? resolution === 'hd'
            ? 1080
            : 540
          : resolution === 'hd'
            ? 1920
            : 854;
        const height = isPortrait
          ? resolution === 'hd'
            ? 1920
            : 960
          : resolution === 'hd'
            ? 1080
            : 480;
        const exportFps = Math.max(12, Math.min(60, requestedFps ?? 30));
        const isHighFps = exportFps > 30;
        const frameStep = Math.max(0.25, targetPlan.fps / exportFps);
        const totalSourceFrames = Math.max(1, targetPlan.total_frames);
        const recommendedBitrate = computeRecommendedBitrate(resolution, exportFps);
        const fpsFilenameTag = exportFps >= 50 ? `_${exportFps}fps` : '';

        const prevW = eng.renderer.domElement.clientWidth || 1280;
        const prevH = eng.renderer.domElement.clientHeight || 720;

        const compositeCanvas = document.createElement('canvas');
        compositeCanvas.width = width;
        compositeCanvas.height = height;
        const ctx = compositeCanvas.getContext('2d');
        if (!ctx) {
          throw new Error('Không thể khởi tạo canvas 2D để ghép video.');
        }

        // Pre-render cinema vignette ONCE into an offscreen buffer (avoids 2M-pixel radial gradient per frame at 60fps!)
        const vignetteCanvas = document.createElement('canvas');
        vignetteCanvas.width = width;
        vignetteCanvas.height = height;
        const vigCtx = vignetteCanvas.getContext('2d');
        if (vigCtx) {
          const vig = vigCtx.createRadialGradient(
            width / 2,
            height * 0.45,
            Math.min(width, height) * 0.28,
            width / 2,
            height / 2,
            Math.max(width, height) * 0.72
          );
          vig.addColorStop(0, 'rgba(0,0,0,0)');
          vig.addColorStop(1, 'rgba(12,10,10,0.24)');
          vigCtx.fillStyle = vig;
          vigCtx.fillRect(0, 0, width, height);
        }

        // Pre-compute shots that precede a blended transition so we skip ~98% of redundant HD readbacks!
        const transitionOutgoingShotIds = new Set<string>();
        for (let si = 1; si < targetPlan.shots.length; si++) {
          const curShot = targetPlan.shots[si]!;
          const prevShot = targetPlan.shots[si - 1]!;
          const tType = curShot.transition;
          if (tType && tType !== 'cut') {
            transitionOutgoingShotIds.add(prevShot.shot_id);
          }
        }

        // Unified Zero-Lag Timeline Single Source of Truth (audioStartMs === subtitleStartMs === cameraShotStartMs)
        const unifiedTimeline = buildUnifiedTimelineIndex(targetPlan, targetTimings);
        const unifiedBaseOffsetSec = unifiedTimeline.baseOffsetSec;

        // Start every export with a clean, deterministic camera & lighting controller state
        // (never inherit stale preview spring velocities or dialogue axis locks!)
        eng.resetForExport();

        const outgoingCanvas = document.createElement('canvas');
        outgoingCanvas.width = width;
        outgoingCanvas.height = height;
        const outgoingCtx = outgoingCanvas.getContext('2d');

        const incomingCanvas = document.createElement('canvas');
        incomingCanvas.width = width;
        incomingCanvas.height = height;
        const incomingCtx = incomingCanvas.getContext('2d');

        const lastRenderedCanvas = document.createElement('canvas');
        lastRenderedCanvas.width = width;
        lastRenderedCanvas.height = height;
        const lastRenderedCtx = lastRenderedCanvas.getContext('2d');
        let lastRenderedShotId = '';
        let cachedOutgoingBoundaryKey = '';

        const activeTtsMapForRender = options.ttsAudioMap ?? propsRef.current.ttsAudioMap;
        const drawCompositeFrame = (frame: number) => {
          const timelineSec = frame / Math.max(1, targetPlan.fps);
          const unifiedSample = sampleUnifiedTimeline(unifiedTimeline, targetPlan, timelineSec);
          const trans = unifiedSample.transition;
          const shot = unifiedSample.shot;
          const needsOutgoingSnapshot =
            Boolean(lastRenderedCtx) &&
            transitionOutgoingShotIds.has(shot.shot_id) &&
            frame >= shot.time.end_frame - 2;

          if (trans.active && trans.prevShot && outgoingCtx && incomingCtx) {
            if (cachedOutgoingBoundaryKey !== trans.boundaryKey) {
              outgoingCtx.clearRect(0, 0, width, height);
              if (lastRenderedCtx && lastRenderedShotId === trans.prevShot.shot_id) {
                // Reuse the exact already-rendered outgoing frame buffer so camera/lighting state
                // NEVER steps backward onto prevShot mid-export!
                outgoingCtx.drawImage(lastRenderedCanvas, 0, 0, width, height);
              } else {
                eng.renderDeterministicFrame(
                  trans.prevShotHoldFrame,
                  trans.prevShot,
                  targetAspect,
                  true,
                  {
                    plan: targetPlan,
                    timings: targetTimings,
                    ttsAudioMap: activeTtsMapForRender,
                    qualityTier: 'high',
                    highFpsSmooth: isHighFps,
                  }
                );
                outgoingCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
                // Reset camera/lighting cleanly after fallback hold-frame render so incoming scene starts fresh
                eng.resetForExport();
              }
              cachedOutgoingBoundaryKey = trans.boundaryKey;
            }

            eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
              plan: targetPlan,
              timings: targetTimings,
              ttsAudioMap: activeTtsMapForRender,
              qualityTier: 'high',
              highFpsSmooth: isHighFps,
            });
            incomingCtx.clearRect(0, 0, width, height);
            incomingCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
            if (needsOutgoingSnapshot && lastRenderedCtx) {
              lastRenderedCtx.clearRect(0, 0, width, height);
              lastRenderedCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
              lastRenderedShotId = shot.shot_id;
            }

            // Real @transition fade / wipe frame-blending (0.40s smooth transition)
            compositeSceneTransition(
              ctx,
              outgoingCanvas,
              incomingCanvas,
              width,
              height,
              trans.type,
              trans.progress
            );
          } else {
            eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
              plan: targetPlan,
              timings: targetTimings,
              ttsAudioMap: activeTtsMapForRender,
              qualityTier: 'high',
              highFpsSmooth: isHighFps,
            });

            if (needsOutgoingSnapshot && lastRenderedCtx) {
              lastRenderedCtx.clearRect(0, 0, width, height);
              lastRenderedCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
              lastRenderedShotId = shot.shot_id;
            }

            // Draw 3D WebGL frame (includes true 3D Shared Assets & character interactions!) onto 2D composite canvas
            ctx.drawImage(eng.renderer.domElement, 0, 0, width, height);
          }

          // Pre-rendered cinema vignette (zero per-frame gradient rasterization)
          if (vigCtx) {
            ctx.drawImage(vignetteCanvas, 0, 0);
          }

          // Optional subtle channel watermark
          if (channelWatermark) {
            ctx.save();
            ctx.font = `700 ${Math.round(height * 0.024)}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = 'rgba(245, 242, 235, 0.55)';
            ctx.textAlign = 'right';
            ctx.fillText(channelWatermark, width - 28, 38);
            ctx.restore();
          }

          // Live Animated 2D Explainer Overlay ONLY for legacy style=2d or vector orbit simulations
          // (All 3D charts & slot reels render natively inside the 3D WebGL scene!)
          if (shot.diagram && !shouldRenderDiagramIn3D(shot.diagram)) {
            const diagramElapsedSec = getContinuousDiagramElapsedSec(targetPlan, shot, frame);
            drawExplainerDiagramOnCanvas(
              ctx,
              shot.diagram,
              diagramElapsedSec,
              width,
              height,
              isPortrait
            );
          }

          // Burned-in Vietnamese Karaoke Captions using exact unified timeline absTimeSec (0ms drift with audio)
          if (effectiveCaptionStyle !== 'none') {
            drawKaraokeCaptionOnCanvas(
              ctx,
              targetTimings,
              unifiedSample.absTimeSec,
              width,
              height,
              isPortrait,
              effectiveCaptionStyle
            );
          }
          return shot;
        };

        // Preferred path 1: Backend FFmpeg (NVENC/libx264 + exact 48kHz 3-track audio muxing, faststart MP4)
        const ffmpegReady = await checkFfmpegServerAvailable();
        if (ffmpegReady || isWebCodecsMp4Supported()) {
          const outFrames = Math.max(1, Math.ceil(targetPlan.total_sec * exportFps));
          const formatSuffix = isPortrait ? '9x16' : '16x9';

          try {
            eng.camera.aspect = width / height;
            eng.camera.updateProjectionMatrix();
            eng.renderer.setSize(width, height, false);

            const exportArgs = {
              canvas: compositeCanvas,
              width,
              height,
              fps: exportFps,
              totalFrames: outFrames,
              durationSec: targetPlan.total_sec,
              bitrate: recommendedBitrate,
              plan: targetPlan,
              timings: targetTimings,
              baseOffsetSec: unifiedBaseOffsetSec,
              ttsAudioMap: options.ttsAudioMap ?? propsRef.current.ttsAudioMap,
              signal,
              renderFrame: (outIdx: number) => {
                // Continuous sub-frame sampling so 60fps produces 60 distinct interpolated 3D frames/sec
                // instead of duplicating 30fps integer frames!
                const srcFrame = Math.min(
                  Math.max(0, totalSourceFrames - 0.0001),
                  (outIdx / exportFps) * targetPlan.fps
                );
                drawCompositeFrame(srcFrame);
              },
              onProgress: (done: number, total: number) => {
                const srcFrame = Math.min(
                  totalSourceFrames - 1,
                  Math.floor((done / exportFps) * targetPlan.fps)
                );
                const shot = findShotForFrame(targetPlan, srcFrame);
                onProgress?.({
                  frame: done,
                  totalFrames: total,
                  percent: Math.min(99, Math.round((done / total) * 100)),
                  shotId: shot.shot_id,
                  env: shot.env,
                });
              },
            };

            const blob = ffmpegReady
              ? await exportFfmpegMp4({
                  ...exportArgs,
                  slug: targetPlan.slug,
                  format: formatSuffix,
                  crf: resolution === 'hd' ? 19 : 24,
                })
              : await exportSeekableMp4(exportArgs);

            const url = URL.createObjectURL(blob);
            onProgress?.({
              frame: outFrames,
              totalFrames: outFrames,
              percent: 100,
              shotId: targetPlan.shots[targetPlan.shots.length - 1]?.shot_id ?? 'DONE',
              env: targetPlan.shots[targetPlan.shots.length - 1]?.env ?? '',
            });

            return {
              blob,
              url,
              mimeType: 'video/mp4',
              filename: `${targetPlan.slug}_${formatSuffix}${fpsFilenameTag}.mp4`,
              durationSec: targetPlan.total_sec,
              width,
              height,
              totalFrames: outFrames,
              fps: exportFps,
            };
          } finally {
            eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
            eng.camera.updateProjectionMatrix();
            eng.renderer.setSize(prevW, prevH, false);
            eng.renderDeterministicFrame(propsRef.current.currentFrame);
          }
        }

        const mimeCandidates = [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4;codecs=avc1,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ];
        const mimeType =
          mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
        const fileExt = mimeType.includes('mp4') ? 'mp4' : 'webm';

        const stream = compositeCanvas.captureStream(exportFps);
        const audioMapForExport = options.ttsAudioMap ?? propsRef.current.ttsAudioMap;
        let exportAudioCtx: AudioContext | null = null;
        const audioSources: AudioBufferSourceNode[] = [];
        let hasExportAudio = false;

        if (audioMapForExport && Object.keys(audioMapForExport).length > 0 && typeof AudioContext !== 'undefined') {
          try {
            exportAudioCtx = new AudioContext();
            const dest = exportAudioCtx.createMediaStreamDestination();
            const baseOffsetSec =
              isPortrait && targetPlan.shots[0]
                ? (targetTimings.lines.find((l) => l.id === targetPlan.shots[0]!.line_ids[0])?.start ?? 0)
                : 0;
            const loadJobs = targetTimings.lines
              .map((line) => ({ line, entry: audioMapForExport[line.id] }))
              .filter((x): x is { line: Timings['lines'][number]; entry: NonNullable<TtsAudioMap[string]> } => Boolean(x.entry?.audioUrl));

            for (const { line, entry } of loadJobs) {
              const offset = line.start - baseOffsetSec;
              if (offset + entry.durationSec < 0 || offset > targetPlan.total_sec) continue;
              const resp = await fetch(entry.audioUrl);
              if (!resp.ok) continue;
              const buf = await exportAudioCtx.decodeAudioData(await resp.arrayBuffer());
              const src = exportAudioCtx.createBufferSource();
              src.buffer = buf;
              src.connect(dest);
              audioSources.push(src);
              const startAt = exportAudioCtx.currentTime + Math.max(0.02, offset);
              const trimOffset = offset < 0 ? -offset : 0;
              src.start(startAt, trimOffset);
              hasExportAudio = true;
            }
            if (hasExportAudio) {
              dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
            }
          } catch {
            // Fall back to video-only stream if audio decode fails
          }
        }

        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: recommendedBitrate,
        });

        const chunks: BlobPart[] = [];
        const recorderDone = new Promise<Blob>((resolve, reject) => {
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          recorder.onerror = () => reject(new Error('Lỗi ghi hình MediaRecorder khi xuất video.'));
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        const frameIntervalMs = Math.max(12, Math.round(1000 / exportFps));
        let recordedCount = 0;

        try {
          eng.camera.aspect = width / height;
          eng.camera.updateProjectionMatrix();
          eng.renderer.setSize(width, height, false);
          recorder.start(250);

          for (let srcFloat = 0; srcFloat < totalSourceFrames; srcFloat += frameStep) {
            if (signal?.aborted) {
              throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
            }
            const frame = Math.min(Math.max(0, totalSourceFrames - 0.0001), srcFloat);
            const shot = findShotForFrame(targetPlan, frame);
            const tStart = performance.now();

            eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
              plan: targetPlan,
              timings: targetTimings,
              ttsAudioMap: audioMapForExport,
              qualityTier: 'high',
              highFpsSmooth: isHighFps,
            });

            // Draw 3D WebGL frame (includes true 3D Shared Assets & character interactions!) onto 2D composite canvas
            ctx.drawImage(eng.renderer.domElement, 0, 0, width, height);

            // Pre-rendered cinema vignette
            if (vigCtx) {
              ctx.drawImage(vignetteCanvas, 0, 0);
            }

            // Optional subtle channel watermark
            if (channelWatermark) {
              ctx.save();
              ctx.font = `700 ${Math.round(height * 0.024)}px "Plus Jakarta Sans", sans-serif`;
              ctx.fillStyle = 'rgba(245, 242, 235, 0.55)';
              ctx.textAlign = 'right';
              ctx.fillText(channelWatermark, width - 28, 38);
              ctx.restore();
            }

            // Live Animated 2D Explainer Overlay ONLY for legacy style=2d or vector orbit simulations
            if (shot.diagram && !shouldRenderDiagramIn3D(shot.diagram)) {
              const diagramElapsedSec = getContinuousDiagramElapsedSec(targetPlan, shot, frame);
              drawExplainerDiagramOnCanvas(
                ctx,
                shot.diagram,
                diagramElapsedSec,
                width,
                height,
                isPortrait
              );
            }

            // Burned-in Vietnamese Karaoke Captions using selected style
            if (effectiveCaptionStyle !== 'none') {
              const absTimeSec = (frame + baseOffsetFrames) / targetPlan.fps;
              drawKaraokeCaptionOnCanvas(
                ctx,
                targetTimings,
                absTimeSec,
                width,
                height,
                isPortrait,
                effectiveCaptionStyle
              );
            }

            recordedCount += 1;
            onProgress?.({
              frame: frame + 1,
              totalFrames: totalSourceFrames,
              percent: Math.min(99, Math.round(((frame + 1) / totalSourceFrames) * 100)),
              shotId: shot.shot_id,
              env: shot.env,
            });

            const elapsed = performance.now() - tStart;
            const waitMs = Math.max(4, frameIntervalMs - elapsed);
            await new Promise<void>((r) => window.setTimeout(r, waitMs));
          }

          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
          const blob = await recorderDone;
          const url = URL.createObjectURL(blob);
          const formatSuffix = isPortrait ? '9x16' : '16x9';
          onProgress?.({
            frame: totalSourceFrames,
            totalFrames: totalSourceFrames,
            percent: 100,
            shotId: targetPlan.shots[targetPlan.shots.length - 1]?.shot_id ?? 'DONE',
            env: targetPlan.shots[targetPlan.shots.length - 1]?.env ?? '',
          });

          return {
            blob,
            url,
            mimeType,
            filename: `${targetPlan.slug}_${formatSuffix}${fpsFilenameTag}.${fileExt}`,
            durationSec: targetPlan.total_sec,
            width,
            height,
            totalFrames: recordedCount,
            fps: exportFps,
          };
        } finally {
          if (recorder.state !== 'inactive') {
            try {
              recorder.stop();
            } catch {
              // ignore cleanup stop errors
            }
          }
          audioSources.forEach((s) => {
            try {
              s.stop();
            } catch {
              // ignore already stopped
            }
          });
          if (exportAudioCtx) {
            void exportAudioCtx.close().catch(() => {});
          }
          stream.getTracks().forEach((t) => t.stop());
          eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
          eng.camera.updateProjectionMatrix();
          eng.renderer.setSize(prevW, prevH, false);
          eng.renderDeterministicFrame(propsRef.current.currentFrame);
        }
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
    const liveCaptionStyle: CaptionStyleId = props.captionStyle ?? DEFAULT_CAPTION_STYLE;
    const liveAbsTimeSec = (props.currentFrame + baseOffsetFrames) / Math.max(1, props.plan.fps);
    const activeCaption =
      props.inspectorMode === 'stage' && liveCaptionStyle !== 'none'
        ? getActiveKaraokeDisplay(props.timings, liveAbsTimeSec, props.aspect === '9x16')
        : null;

    const diagramCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeStageShot = useMemo(() => {
      if (props.inspectorMode !== 'stage') return null;
      return (
        props.plan.shots.find(
          (s) => props.currentFrame >= s.time.start_frame && props.currentFrame < s.time.end_frame
        ) ??
        props.plan.shots[props.plan.shots.length - 1] ??
        null
      );
    }, [props.inspectorMode, props.plan.shots, props.currentFrame]);

    useEffect(() => {
      const canvas = diagramCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const redraw = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(1, canvas.clientWidth);
        const cssH = Math.max(1, canvas.clientHeight);
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        if (
          props.inspectorMode !== 'stage' ||
          !activeStageShot?.diagram ||
          shouldRenderDiagramIn3D(activeStageShot.diagram)
        ) {
          return;
        }
        const elapsedSec = getContinuousDiagramElapsedSec(
          props.plan,
          activeStageShot,
          props.currentFrame
        );
        drawExplainerDiagramOnCanvas(
          ctx,
          activeStageShot.diagram,
          elapsedSec,
          cssW,
          cssH,
          props.aspect === '9x16'
        );
      };

      redraw();
      const ro = new ResizeObserver(redraw);
      ro.observe(canvas);
      return () => ro.disconnect();
    }, [
      props.inspectorMode,
      props.currentFrame,
      props.plan.fps,
      props.aspect,
      activeStageShot,
    ]);

    const isPortraitFrame =
      (props.aspect === '9x16' && props.inspectorMode === 'stage') ||
      (props.inspectorMode === 'scene' && props.scenePreview.aspect === '9:16');
    const frameAspectClass = isPortraitFrame
      ? 'h-full aspect-[9/16] max-w-full'
      : 'w-full max-w-[1280px] aspect-[16/9] max-h-full';

    const sidePadding = props.inspectorMode !== 'stage' ? 'sm:pr-[410px]' : '';

    return (
      <div
        className={`relative w-full h-full flex items-center justify-center bg-[var(--ui-stage-backdrop)] overflow-hidden select-none transition-[padding,background-color] duration-200 ${sidePadding}`}
      >
        <div
          className={`relative ${frameAspectClass} bg-[#161b2e] overflow-hidden border border-[var(--ui-border-strong)] ui-panel-shadow`}
        >
          {/* Isolated WebGL Mount Container (renders 3D Stage, Characters, and interactive 3D Shared Assets) */}
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Live Explainer Diagram / Chart / Mechanism Overlay (1:1 synced with MP4 export) */}
          <canvas
            ref={diagramCanvasRef}
            className="pointer-events-none absolute inset-0 z-[9] w-full h-full"
          />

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

          {/* Scene V3 Floating Studio Orbit Bar */}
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

          {/* Floating Character Workshop Toolbar */}
          {props.inspectorMode === 'character' && props.onChangeCharacterPreview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[96%] bg-[var(--ui-surface)]/95 backdrop-blur-sm border border-[var(--ui-border-strong)] rounded-lg px-2.5 py-2 ui-panel-shadow flex flex-wrap items-center justify-center gap-2 text-[11px]">
              {/* Mode Toggle: Studio | Context */}
              <div className="flex items-center p-0.5 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md">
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
                        ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                        : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="w-px h-4 bg-[var(--ui-border)] hidden sm:block" />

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
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-hover)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-4 bg-[var(--ui-border)] hidden sm:block" />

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
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-text)] hover:border-[var(--ui-highlight-border)] hover:text-[var(--ui-highlight)] transition-colors whitespace-nowrap"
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
                      ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                      : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                                ? 'border-[var(--ui-accent)] ring-1 ring-[var(--ui-accent)] scale-110'
                                : 'border-[var(--ui-border-strong)] hover:scale-105'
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
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--ui-bg)] text-center p-6">
              <p className="font-display text-lg font-semibold text-[var(--ui-text)]">
                WebGL tạm gián đoạn
              </p>
              <p className="text-sm text-[var(--ui-text-muted)] mt-1">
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

          {/* Live Karaoke Caption Overlay synced 1:1 with video export captionStyle */}
          {activeCaption && liveCaptionStyle !== 'none' && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-10 flex justify-center px-6"
              style={{
                top: `${
                  props.aspect === '9x16'
                    ? Math.min(TOKENS.caption.yRatio, 0.7) * 100
                    : TOKENS.caption.yRatio * 100
                }%`,
                paddingRight: props.aspect === '9x16' ? '14%' : undefined,
              }}
            >
              {liveCaptionStyle === 'tiktok_pill' ? (
                <div className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-4 py-2 rounded-xl bg-[#0b0e14]/75 border border-white/15 font-display font-extrabold tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => (
                    <span
                      key={`${activeCaption.lineId}-${item.globalIdx}`}
                      className={`inline-block transition-transform duration-75 ${
                        props.aspect === '9x16' ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                      } ${
                        item.isActive
                          ? 'px-2 py-0.5 rounded-lg bg-[#FFD84A] text-[#0B0E14]'
                          : item.isSpoken
                            ? 'text-white'
                            : 'text-white/70'
                      }`}
                      style={
                        item.isActive
                          ? undefined
                          : {
                              textShadow:
                                '-2px -2px 0 rgba(11,14,20,0.92), 2px -2px 0 rgba(11,14,20,0.92), -2px 2px 0 rgba(11,14,20,0.92), 2px 2px 0 rgba(11,14,20,0.92)',
                            }
                      }
                    >
                      {item.text}
                    </span>
                  ))}
                </div>
              ) : liveCaptionStyle === 'minimal_clean' ? (
                <div className="text-center font-display font-bold tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => (
                    <span
                      key={`${activeCaption.lineId}-${item.globalIdx}`}
                      className={`inline-block mx-1 ${
                        props.aspect === '9x16' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                      }`}
                      style={{
                        color: item.isActive ? '#FACC15' : '#F8FAFC',
                        textShadow:
                          '0 2px 10px rgba(0,0,0,0.88), -1px -1px 0 rgba(10,10,14,0.82), 1px -1px 0 rgba(10,10,14,0.82), -1px 1px 0 rgba(10,10,14,0.82), 1px 1px 0 rgba(10,10,14,0.82)',
                      }}
                    >
                      {item.text}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-center font-display font-black tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => {
                    const isHighlighted =
                      liveCaptionStyle === 'outline_progressive'
                        ? item.isActive || item.isSpoken
                        : item.isActive;
                    return (
                      <span
                        key={`${activeCaption.lineId}-${item.globalIdx}`}
                        className={`inline-block mx-1 transition-transform duration-75 ${
                          props.aspect === '9x16' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                        } ${item.isActive ? 'scale-105' : ''}`}
                        style={{
                          color: isHighlighted ? '#FFE135' : '#FFFFFF',
                          WebkitTextStroke: '3px #09090B',
                          paintOrder: 'stroke fill',
                          textShadow:
                            '-3px -3px 0 #09090B, 3px -3px 0 #09090B, -3px 3px 0 #09090B, 3px 3px 0 #09090B, 0 -3px 0 #09090B, 0 3px 0 #09090B, -3px 0 0 #09090B, 3px 0 0 #09090B, 0 5px 10px rgba(0,0,0,0.58)',
                        }}
                      >
                        {item.text}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
);
