/**
 * STUDIO 3D — UNIFIED APPLICATION SINGLE SOURCE OF TRUTH (SSOT) REGISTRY
 *
 * Re-exports all core studio registries from `studio-core/src/registry/ssot.ts`
 * together with app-level 3D scene (`SCENE_IDS`) and 3D shared asset (`OBJECT_3D_IDS`)
 * registries so the 3D Engine, Parser/Linter, Audio Exporter, and Skill Exporter
 * always read from one unified source with zero drift.
 */

import { ALL_SCENE_SPECS_V3 } from '../../studio-core/src/scene/specs';
import { mergeAssetCatalog } from './assetLibrary';

export {
  ACTION_IDS,
  ACT_VERBS,
  BGM_IDS,
  BGM_ID_SET,
  CAMERA_INTENT_IDS,
  CAMERA_MODE_IDS,
  CANONICAL_LIGHTING_PRESETS,
  CHARACTER_IDS,
  CHARACTER_ID_SET,
  CROWD_ACTION_IDS,
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  EXPRESSION_IDS,
  FX_IDS,
  LIGHTING_PRESETS,
  LIGHTING_PRESET_ALIASES,
  MOOD_IDS,
  ORBIT_DIAGRAM_PRESETS,
  PARTICLE_FX_3D_IDS,
  PROP_IDS,
  PROP_ID_SET,
  RIG_STYLE_IDS,
  SCENE_TRANSITION_IDS,
  SFX_IDS,
  SFX_ID_SET,
  SHOT_FRAMING_IDS,
  WEATHER_PRESETS,
  resolveLightingPreset,
  type CameraModeId,
  type CanonicalLightingPreset,
  type DiagramNumberFormatId,
  type DiagramPositionId,
  type DiagramTypeId,
  type LightingPresetAlias,
  type LightingPresetId,
  type OrbitDiagramPresetId,
  type ParticleFx3dId,
  type RigStyleId,
  type WeatherPresetId,
} from '../../studio-core/src/registry/ssot';

/**
 * All canonical V3 3D scenes registered in `src/scene/specs/`.
 */
export const SCENE_IDS: readonly string[] = Object.freeze(
  ALL_SCENE_SPECS_V3.map((scene) => scene.id)
);

export const SCENE_ID_SET: ReadonlySet<string> = new Set(SCENE_IDS);

/**
 * All built-in 3D Shared Asset Library object IDs registered in `src/studio/assetLibrary.ts`.
 */
export const OBJECT_3D_IDS: readonly string[] = Object.freeze(
  mergeAssetCatalog([]).map((asset) => asset.assetId)
);

export const OBJECT_3D_ID_SET: ReadonlySet<string> = new Set(OBJECT_3D_IDS);
