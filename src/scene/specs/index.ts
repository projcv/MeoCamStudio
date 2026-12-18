import {
  CANONICAL_SCENE_IDS,
  resolveCanonicalSceneId,
  type CanonicalSceneId,
} from '../../../studio-core/src/tokens/scene.tokens';
import type { SceneSpecV3 } from '../SceneSpec';
import { OLD_STUDY_SPEC } from './old_study';
import { CORRIDOR_NIGHT_SPEC } from './corridor_night';
import { ALLEY_FOG_SPEC } from './alley_fog';
import { VILLAGE_YARD_DUSK_SPEC } from './village_yard_dusk';
import { MARKET_DAWN_SPEC } from './market_dawn';
import { OLD_BEDROOM_SPEC } from './old_bedroom';

export const SCENE_SPECS_V3: Readonly<Record<CanonicalSceneId, SceneSpecV3>> = {
  old_study: OLD_STUDY_SPEC,
  corridor_night: CORRIDOR_NIGHT_SPEC,
  alley_fog: ALLEY_FOG_SPEC,
  village_yard: VILLAGE_YARD_DUSK_SPEC,
  market_edge: MARKET_DAWN_SPEC,
  bedroom_old: OLD_BEDROOM_SPEC,
};

export const ALL_SCENE_SPECS_V3: readonly SceneSpecV3[] = CANONICAL_SCENE_IDS.map(
  (id) => SCENE_SPECS_V3[id]
);

/** Strict lookup — NEVER falls back silently on unknown ID (Rule 5) */
export function getSceneSpecV3(sceneId: string): SceneSpecV3 {
  const canonical = resolveCanonicalSceneId(sceneId);
  return SCENE_SPECS_V3[canonical];
}

export {
  OLD_STUDY_SPEC,
  CORRIDOR_NIGHT_SPEC,
  ALLEY_FOG_SPEC,
  VILLAGE_YARD_DUSK_SPEC,
  MARKET_DAWN_SPEC,
  OLD_BEDROOM_SPEC,
};
