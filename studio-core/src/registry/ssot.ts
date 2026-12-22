/**
 * STUDIO 3D — CORE SINGLE SOURCE OF TRUTH (SSOT) REGISTRY
 *
 * Re-exports pure enum registries from `./enums` together with catalog-derived
 * `CHARACTER_IDS`, `PROP_IDS`, `SFX_IDS`, and `BGM_IDS`.
 * App-level registries (`SCENE_IDS`, `OBJECT_3D_IDS`) extend this module via
 * `src/studio/studioRegistry.ts`.
 */

import sfxCatalogJson from '../../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../../public/audio/bgm/bgm-catalog.json';
import { CHARACTER_PRESETS } from '../content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../character/spec/archetypes';
import { INTERACTIVE_PROP_CATALOG } from '../packs/storytelling/propCatalog';

export {
  ACTION_IDS,
  ACT_VERBS,
  CAMERA_INTENT_IDS,
  CAMERA_MODE_IDS,
  CANONICAL_LIGHTING_PRESETS,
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
  RIG_STYLE_IDS,
  SCENE_TRANSITION_IDS,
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
} from './enums';

export const CHARACTER_IDS: readonly string[] = Object.freeze(
  Array.from(
    new Set<string>([
      ...CHARACTER_PRESETS.map((c) => c.id),
      ...CHARACTER_ARCHETYPES.map((c) => c.id),
    ])
  )
);

export const PROP_IDS: readonly string[] = Object.freeze(
  INTERACTIVE_PROP_CATALOG.map((p) => p.id)
);

export const SFX_IDS: readonly string[] = Object.freeze(
  sfxCatalogJson.items.map((item) => item.id)
);

export const BGM_IDS: readonly string[] = Object.freeze(
  bgmCatalogJson.items.map((item) => item.id)
);

export const SFX_ID_SET: ReadonlySet<string> = new Set(SFX_IDS);
export const BGM_ID_SET: ReadonlySet<string> = new Set(BGM_IDS);
export const PROP_ID_SET: ReadonlySet<string> = new Set(PROP_IDS);
export const CHARACTER_ID_SET: ReadonlySet<string> = new Set(CHARACTER_IDS);
