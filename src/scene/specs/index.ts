import {
  CANONICAL_SCENE_IDS,
  resolveCanonicalSceneId,
  type CanonicalSceneId,
} from '../../../studio-core/src/tokens/scene.tokens';
import type { SceneSpecV3 } from '../SceneSpec';
import { CAFE_CORNER_SPEC } from './cafe_corner';
import { PODCAST_STUDIO_SPEC } from './podcast_studio';
import { CLASSROOM_VN_SPEC } from './classroom_vn';
import { MODERN_OFFICE_SPEC } from './modern_office';
import { NIGHT_STREET_NEON_SPEC } from './night_street_neon';
import { RIVERSIDE_DOCK_SPEC } from './riverside_dock';
import { FOREST_CLEARING_SPEC } from './forest_clearing';
import { TEMPLE_COURTYARD_SPEC } from './temple_courtyard';
import { OLD_STUDY_SPEC } from './old_study';
import { CORRIDOR_NIGHT_SPEC } from './corridor_night';
import { ALLEY_FOG_SPEC } from './alley_fog';
import { VILLAGE_YARD_DUSK_SPEC } from './village_yard_dusk';
import { MARKET_DAWN_SPEC } from './market_dawn';
import { OLD_BEDROOM_SPEC } from './old_bedroom';
import { WAR_BATTLEFIELD_SPEC } from './war_battlefield';
import { PREHISTORIC_VALLEY_SPEC } from './prehistoric_valley';
import { TROPICAL_ISLAND_SPEC } from './tropical_island';
import { KITCHEN_HOME_SPEC } from './kitchen_home';
import { LIVING_ROOM_MODERN_SPEC } from './living_room_modern';
import { RICE_FIELD_FARM_SPEC } from './rice_field_farm';
import { WORKSHOP_GARAGE_SPEC } from './workshop_garage';
import { HOSPITAL_CLINIC_SPEC } from './hospital_clinic';
import { TRAIN_STATION_SPEC } from './train_station';
import { UNDERWATER_REEF_SPEC } from './underwater_reef';
import { CITY_STREET_DAY_SPEC } from './city_street_day';
import { PARK_GARDEN_SPEC } from './park_garden';
import { MOUNTAIN_PASS_SPEC } from './mountain_pass';

export const SCENE_SPECS_V3: Readonly<Record<CanonicalSceneId, SceneSpecV3>> = {
  cafe_corner: CAFE_CORNER_SPEC,
  podcast_studio: PODCAST_STUDIO_SPEC,
  classroom_vn: CLASSROOM_VN_SPEC,
  modern_office: MODERN_OFFICE_SPEC,
  night_street_neon: NIGHT_STREET_NEON_SPEC,
  riverside_dock: RIVERSIDE_DOCK_SPEC,
  forest_clearing: FOREST_CLEARING_SPEC,
  temple_courtyard: TEMPLE_COURTYARD_SPEC,
  old_study: OLD_STUDY_SPEC,
  corridor_night: CORRIDOR_NIGHT_SPEC,
  alley_fog: ALLEY_FOG_SPEC,
  village_yard: VILLAGE_YARD_DUSK_SPEC,
  market_edge: MARKET_DAWN_SPEC,
  bedroom_old: OLD_BEDROOM_SPEC,
  war_battlefield: WAR_BATTLEFIELD_SPEC,
  prehistoric_valley: PREHISTORIC_VALLEY_SPEC,
  tropical_island: TROPICAL_ISLAND_SPEC,
  kitchen_home: KITCHEN_HOME_SPEC,
  living_room_modern: LIVING_ROOM_MODERN_SPEC,
  rice_field_farm: RICE_FIELD_FARM_SPEC,
  workshop_garage: WORKSHOP_GARAGE_SPEC,
  hospital_clinic: HOSPITAL_CLINIC_SPEC,
  train_station: TRAIN_STATION_SPEC,
  underwater_reef: UNDERWATER_REEF_SPEC,
  city_street_day: CITY_STREET_DAY_SPEC,
  park_garden: PARK_GARDEN_SPEC,
  mountain_pass: MOUNTAIN_PASS_SPEC,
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
  CAFE_CORNER_SPEC,
  PODCAST_STUDIO_SPEC,
  CLASSROOM_VN_SPEC,
  MODERN_OFFICE_SPEC,
  NIGHT_STREET_NEON_SPEC,
  RIVERSIDE_DOCK_SPEC,
  FOREST_CLEARING_SPEC,
  TEMPLE_COURTYARD_SPEC,
  OLD_STUDY_SPEC,
  CORRIDOR_NIGHT_SPEC,
  ALLEY_FOG_SPEC,
  VILLAGE_YARD_DUSK_SPEC,
  MARKET_DAWN_SPEC,
  OLD_BEDROOM_SPEC,
  WAR_BATTLEFIELD_SPEC,
  PREHISTORIC_VALLEY_SPEC,
  TROPICAL_ISLAND_SPEC,
  KITCHEN_HOME_SPEC,
  LIVING_ROOM_MODERN_SPEC,
  RICE_FIELD_FARM_SPEC,
  WORKSHOP_GARAGE_SPEC,
  HOSPITAL_CLINIC_SPEC,
  TRAIN_STATION_SPEC,
  UNDERWATER_REEF_SPEC,
  CITY_STREET_DAY_SPEC,
  PARK_GARDEN_SPEC,
  MOUNTAIN_PASS_SPEC,
};
