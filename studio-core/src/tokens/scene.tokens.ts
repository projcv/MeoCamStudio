/**
 * SCENE V3 DESIGN & QA TOKENS (Section 2.2, B1–B8, B-G1…B-G9)
 * Single source of truth for real-world architectural dimensions, lighting budgets,
 * dressing rules, exterior parallax, and automated scene gate thresholds.
 */

export const CANONICAL_SCENE_IDS = [
  'cafe_corner',
  'podcast_studio',
  'classroom_vn',
  'modern_office',
  'night_street_neon',
  'riverside_dock',
  'forest_clearing',
  'temple_courtyard',
  'old_study',
  'village_yard',
  'market_edge',
  'alley_fog',
  'corridor_night',
  'bedroom_old',
  'war_battlefield',
  'prehistoric_valley',
  'tropical_island',
  'kitchen_home',
  'living_room_modern',
  'rice_field_farm',
  'workshop_garage',
  'hospital_clinic',
  'train_station',
  'underwater_reef',
  'city_street_day',
  'park_garden',
  'mountain_pass',
  'rooftop_skyline',
  'martial_arts_dojo',
  'gym_boxing_ring',
  'ancient_palace',
  'cyber_lab_sci_fi',
  'tra_da_via_he',
  'quan_pho_dem',
  'tiem_tap_hoa_vn',
  'ben_do_que',
  'endless_highway',
] as const;

export type CanonicalSceneId = (typeof CANONICAL_SCENE_IDS)[number];

export type SceneCategoryId = 'urban' | 'workspace' | 'nature' | 'heritage';

export const SCENE_CATEGORIES: readonly {
  readonly id: SceneCategoryId;
  readonly labelVi: string;
}[] = [
  { id: 'urban', labelVi: 'Phố thị & Đời sống' },
  { id: 'workspace', labelVi: 'Studio & Công sở' },
  { id: 'nature', labelVi: 'Thiên nhiên & Phiêu lưu' },
  { id: 'heritage', labelVi: 'Cổ điển & Dân gian' },
] as const;

/** Allowed plan aliases -> canonical scene IDs (Rule 5: unknown IDs MUST throw, never silent fallback) */
export const SCENE_ID_ALIASES: Readonly<Record<string, CanonicalSceneId>> = {
  cafe_corner: 'cafe_corner',
  podcast_studio: 'podcast_studio',
  classroom_vn: 'classroom_vn',
  modern_office: 'modern_office',
  night_street_neon: 'night_street_neon',
  riverside_dock: 'riverside_dock',
  forest_clearing: 'forest_clearing',
  temple_courtyard: 'temple_courtyard',
  old_study: 'old_study',
  corridor_night: 'corridor_night',
  alley_fog: 'alley_fog',
  village_yard: 'village_yard',
  village_yard_dusk: 'village_yard',
  market_edge: 'market_edge',
  market_dawn: 'market_edge',
  market_morning: 'market_edge',
  bedroom_old: 'bedroom_old',
  old_bedroom: 'bedroom_old',
  war_battlefield: 'war_battlefield',
  battlefield: 'war_battlefield',
  prehistoric_valley: 'prehistoric_valley',
  dino_valley: 'prehistoric_valley',
  tropical_island: 'tropical_island',
  island_beach: 'tropical_island',
  beach_sunset: 'tropical_island',
  kitchen_home: 'kitchen_home',
  kitchen: 'kitchen_home',
  living_room_modern: 'living_room_modern',
  living_room: 'living_room_modern',
  rice_field_farm: 'rice_field_farm',
  farm_field: 'rice_field_farm',
  workshop_garage: 'workshop_garage',
  garage: 'workshop_garage',
  hospital_clinic: 'hospital_clinic',
  hospital_room: 'hospital_clinic',
  clinic: 'hospital_clinic',
  train_station: 'train_station',
  railway_station: 'train_station',
  bus_stop: 'city_street_day',
  underwater_reef: 'underwater_reef',
  ocean_reef: 'underwater_reef',
  underwater: 'underwater_reef',
  city_street_day: 'city_street_day',
  city_street: 'city_street_day',
  park_garden: 'park_garden',
  park_bench: 'park_garden',
  mountain_pass: 'mountain_pass',
  mountain_road: 'mountain_pass',
  rooftop_skyline: 'rooftop_skyline',
  rooftop: 'rooftop_skyline',
  sky_terrace: 'rooftop_skyline',
  san_thuong: 'rooftop_skyline',
  martial_arts_dojo: 'martial_arts_dojo',
  dojo: 'martial_arts_dojo',
  vo_duong: 'martial_arts_dojo',
  martial_hall: 'martial_arts_dojo',
  gym_boxing_ring: 'gym_boxing_ring',
  boxing_ring: 'gym_boxing_ring',
  gym_studio: 'gym_boxing_ring',
  phong_gym: 'gym_boxing_ring',
  ancient_palace: 'ancient_palace',
  imperial_palace: 'ancient_palace',
  hoang_cung: 'ancient_palace',
  cung_dien: 'ancient_palace',
  cyber_lab_sci_fi: 'cyber_lab_sci_fi',
  sci_fi_lab: 'cyber_lab_sci_fi',
  cyber_lab: 'cyber_lab_sci_fi',
  phong_thi_nghiem: 'cyber_lab_sci_fi',
  tra_da_via_he: 'tra_da_via_he',
  tra_da_meo_cam: 'tra_da_via_he',
  quan_tra_da: 'tra_da_via_he',
  tra_da: 'tra_da_via_he',
  via_he_tra_da: 'tra_da_via_he',
  quan_pho_dem: 'quan_pho_dem',
  quan_pho: 'quan_pho_dem',
  pho_dem: 'quan_pho_dem',
  tiem_pho_vn: 'quan_pho_dem',
  tiem_tap_hoa_vn: 'tiem_tap_hoa_vn',
  tap_hoa: 'tiem_tap_hoa_vn',
  tiem_tap_hoa: 'tiem_tap_hoa_vn',
  grocery_vn: 'tiem_tap_hoa_vn',
  ben_do_que: 'ben_do_que',
  ben_do: 'ben_do_que',
  ben_song_que: 'ben_do_que',
  ferry_landing_vn: 'ben_do_que',
  endless_highway: 'endless_highway',
  open_highway: 'endless_highway',
  rural_highway: 'endless_highway',
  country_road: 'endless_highway',
  duong_cao_toc: 'endless_highway',
};

/** Strictly resolves any scene id/alias to CanonicalSceneId; throws on invalid id (Rule 5). */
export function resolveCanonicalSceneId(rawId: string): CanonicalSceneId {
  const key = rawId.trim();
  const mapped = SCENE_ID_ALIASES[key];
  if (!mapped) {
    throw new Error(
      `[SceneSpec] Unknown scene id "${rawId}". Expected one of: ${CANONICAL_SCENE_IDS.join(', ')} (or supported aliases).`
    );
  }
  return mapped;
}

export const SCENE_TOKENS = {
  /** Real-world architectural & furniture reference dimensions in meters (Section 2.2) */
  realDims: {
    doorWidth: 0.90,
    doorHeight: 2.00,
    windowWidth: 1.00,
    windowHeight: 1.20,
    windowSill: 0.90,
    interiorWallThickness: 0.20,
    partitionWallThickness: 0.12,
    ceilingHeightRange: [2.90, 3.80] as readonly [number, number],
    deskWidth: 1.20,
    deskDepth: 0.60,
    deskHeight: 0.75,
    chairSeatHeight: 0.45,
    bedWidth: 1.80,
    bedDepth: 1.20,
    bedHeight: 0.45,
    corridorWidthRange: [2.40, 3.20] as readonly [number, number],
    alleyWidthRange: [3.60, 4.80] as readonly [number, number],
    tolerancePct: 10.0,
  },

  /** Target real dimensions per canonical scene (B1 table, ±10% tolerance) — expanded spacious sets */
  sceneTargets: {
    cafe_corner: { w: 8.4, h: 3.4, peakH: 3.6, d: 6.8 },
    podcast_studio: { w: 7.2, h: 3.3, peakH: 3.5, d: 6.0 },
    classroom_vn: { w: 8.8, h: 3.5, peakH: 3.7, d: 7.2 },
    modern_office: { w: 9.0, h: 3.4, peakH: 3.6, d: 7.2 },
    night_street_neon: { w: 8.4, h: 5.0, peakH: 5.8, d: 24.0 },
    riverside_dock: { w: 22.0, h: 4.0, peakH: 5.2, d: 22.0 },
    forest_clearing: { w: 24.0, h: 5.2, peakH: 6.8, d: 24.0 },
    temple_courtyard: { w: 22.0, h: 4.6, peakH: 6.2, d: 22.0 },
    old_study: { w: 6.8, h: 3.3, peakH: 3.9, d: 5.8 },
    corridor_night: { w: 2.8, h: 3.1, peakH: 3.35, d: 12.6 },
    alley_fog: { w: 4.2, h: 4.0, peakH: 4.6, d: 22.0 },
    village_yard: { w: 24.0, h: 3.6, peakH: 4.8, d: 22.0 },
    market_edge: { w: 7.6, h: 3.8, peakH: 4.5, d: 20.0 },
    bedroom_old: { w: 5.6, h: 3.1, peakH: 3.6, d: 5.0 },
    war_battlefield: { w: 24.0, h: 5.0, peakH: 6.5, d: 24.0 },
    prehistoric_valley: { w: 24.0, h: 5.2, peakH: 6.8, d: 24.0 },
    tropical_island: { w: 24.0, h: 4.8, peakH: 6.2, d: 24.0 },
    kitchen_home: { w: 7.4, h: 3.2, peakH: 3.4, d: 6.0 },
    living_room_modern: { w: 8.4, h: 3.3, peakH: 3.5, d: 6.6 },
    rice_field_farm: { w: 24.0, h: 4.4, peakH: 5.8, d: 24.0 },
    workshop_garage: { w: 8.8, h: 3.6, peakH: 3.8, d: 7.2 },
    hospital_clinic: { w: 7.6, h: 3.3, peakH: 3.5, d: 6.4 },
    train_station: { w: 12.0, h: 4.8, peakH: 5.8, d: 24.0 },
    underwater_reef: { w: 24.0, h: 5.2, peakH: 6.8, d: 24.0 },
    city_street_day: { w: 9.2, h: 5.0, peakH: 5.8, d: 24.0 },
    park_garden: { w: 24.0, h: 5.0, peakH: 6.4, d: 24.0 },
    mountain_pass: { w: 24.0, h: 5.6, peakH: 7.4, d: 24.0 },
    rooftop_skyline: { w: 22.0, h: 4.8, peakH: 6.2, d: 22.0 },
    martial_arts_dojo: { w: 9.2, h: 3.6, peakH: 4.2, d: 7.4 },
    gym_boxing_ring: { w: 9.6, h: 3.7, peakH: 3.9, d: 7.8 },
    ancient_palace: { w: 24.0, h: 5.2, peakH: 7.2, d: 24.0 },
    cyber_lab_sci_fi: { w: 9.2, h: 3.6, peakH: 3.8, d: 7.4 },
    tra_da_via_he: { w: 9.0, h: 4.8, peakH: 5.6, d: 22.0 },
    quan_pho_dem: { w: 8.4, h: 3.4, peakH: 3.6, d: 6.8 },
    tiem_tap_hoa_vn: { w: 7.8, h: 3.3, peakH: 3.5, d: 6.4 },
    ben_do_que: { w: 22.0, h: 4.4, peakH: 5.8, d: 22.0 },
    endless_highway: { w: 24.0, h: 5.6, peakH: 7.4, d: 24.0 },
  },

  /** Architectural detailing constants (B2 & B4) */
  arch: {
    columnDiameter: 0.20,
    wainscotHeight: 1.00,
    skirtingHeight: 0.12,
    corniceHeight: 0.12,
    tileGridMeters: 0.30,
    woodPlankWidthMeters: 0.15,
    portalRoomMinDims: { w: 3.4, h: 3.0, d: 4.6 },
    minDistinctArchDetails: 5,
  },

  /** Procedural DataTexture & UV rules (B2 & B-G6) */
  textures: {
    sizePx: 512,
    maxCycleMeters: 1.0,
    anisotropy: 8,
    minLaplacianVariance: 22.0,
  },

  /** Exterior parallax world & horizon enclosure (B3) */
  exterior: {
    groundExtentMeters: 280.0,
    skyDomeRadiusM: 180.0,
    parallaxLayersM: [10, 26, 62, 138] as readonly [number, number, number, number],
  },

  /** Set dressing & Poisson-disc clearance rules (B5 & B-G8) */
  dressing: {
    minWalkwayWidthM: 0.90,
    stageMarkClearRadiusM: 0.60,
    doorSwingClearRadiusM: 0.95,
    maxDustMotes: 42,
    mustHaveCount: 4,
    fgOccluderCount: 2,
    defaultSeedCountTest: 200,
  },

  /** Lighting & exposure budgets (B6) */
  lighting: {
    maxDirectionalLights: 1,
    maxShadowCasters: 1,
    maxCrushedBlackPct: 2.0,
    maxBlownWhitePct: 2.0,
  },

  /** Camera volume & Studio orbit limits (B7) */
  camVolume: {
    wallMarginM: 0.35,
    freeLookYawRangeDeg: [-140, 140] as readonly [number, number],
    freeLookPitchRangeDeg: [-22, 38] as readonly [number, number],
    dollhouseFadeDotThreshold: -0.05,
  },

  /** Automated Scene QA Gate thresholds (B-G1…B-G9, Section 5) */
  gates: {
    maxVoidPct: 0.5,
    voidDeltaE: 3.0,
    maxFlatPlanePct: 30.0,
    minClearanceM: 0.35,
    minDepthLayers: 3,
    depthBinSizeM: 5.0,
    maxWindowDoorVoidPct: 0.0,
    maxDimErrorPct: 10.0,
  },
} as const;
