import type * as THREE from 'three';
import type { TtsAudioMap } from '../studio/lipSync';
import type { CaptionStyleId } from '../studio/karaokeCaption';
import type {
  GraphicStyle,
  PlacedSceneAsset,
  StudioAsset,
} from '../studio/assetLibrary';
import type { SavedProjectCharacter } from '../studio/projectRegistry';
import type {
  CharacterPreviewState,
  CharacterWorkshopLiveStats,
} from '../components/CharacterCreatorDrawer';
import type {
  SceneCameraLiveStatus,
  ScenePreviewState,
} from '../components/SceneStudioDrawer';
import type { Shot, ShotPlan, Timings } from '../../studio-core/src/schemas';
import { STORYTELLING_SCENES } from '../../studio-core/src/content/scenes/presets';
import type {
  ActionType,
  AspectMode,
  CameraIntent,
  QualityTier,
} from '../../studio-core/src/tokens/tokens';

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

export interface ViewportOrbitState {
  azimuth: number;
  elevation: number;
  zoom: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
}

export interface RenderFrameOverrides {
  timings?: Timings;
  ttsAudioMap?: TtsAudioMap;
  plan?: ShotPlan;
  qualityTier?: QualityTier;
  highFpsSmooth?: boolean;
}

export interface ViewportEngineHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  renderDeterministicFrame: (
    frame: number,
    customShot?: Shot,
    customAspect?: AspectMode,
    hideHelpers?: boolean,
    renderOverrides?: RenderFrameOverrides
  ) => void;
  resetForExport: () => void;
  requestRender: () => void;
  dispose: () => void;
}

const V2_STAGE_SCENE_IDS = new Set<string>([
  ...STORYTELLING_SCENES.map((s) => s.id),
  'village_yard_dusk',
  'market_dawn',
  'old_bedroom',
]);

export function isV2StageSceneId(sceneId: string): boolean {
  return V2_STAGE_SCENE_IDS.has(sceneId);
}

export function detectSoftwareWebGL(): boolean {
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

export function getContinuousDiagramElapsedSec(plan: ShotPlan, shot: Shot, frame: number): number {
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

export function findShotForFrame(plan: ShotPlan, frame: number): Shot {
  for (const s of plan.shots) {
    if (frame >= s.time.start_frame && frame < s.time.end_frame) {
      return s;
    }
  }
  return plan.shots[plan.shots.length - 1] ?? plan.shots[0]!;
}

export function computeYawRelativeToCameraDeg(
  actorPos: THREE.Vector3,
  actorFacingYawRad: number,
  cameraPos: THREE.Vector3
): number {
  const angleToCam = Math.atan2(cameraPos.x - actorPos.x, cameraPos.z - actorPos.z);
  let diff = angleToCam - actorFacingYawRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return (diff * 180) / Math.PI;
}
