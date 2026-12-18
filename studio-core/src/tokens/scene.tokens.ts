/**
 * SCENE V3 DESIGN & QA TOKENS (Section 2.2, B1–B8, B-G1…B-G9)
 * Single source of truth for real-world architectural dimensions, lighting budgets,
 * dressing rules, exterior parallax, and automated scene gate thresholds.
 */

export const CANONICAL_SCENE_IDS = [
  'old_study',
  'corridor_night',
  'alley_fog',
  'village_yard',
  'market_edge',
  'bedroom_old',
] as const;

export type CanonicalSceneId = (typeof CANONICAL_SCENE_IDS)[number];

/** Allowed plan aliases -> canonical scene IDs (Rule 5: unknown IDs MUST throw, never silent fallback) */
export const SCENE_ID_ALIASES: Readonly<Record<string, CanonicalSceneId>> = {
  old_study: 'old_study',
  corridor_night: 'corridor_night',
  alley_fog: 'alley_fog',
  village_yard: 'village_yard',
  village_yard_dusk: 'village_yard',
  market_edge: 'market_edge',
  market_dawn: 'market_edge',
  bedroom_old: 'bedroom_old',
  old_bedroom: 'bedroom_old',
};

/** Strictly resolves any scene id/alias to CanonicalSceneId; throws on invalid id (Rule 5). */
export function resolveCanonicalSceneId(rawId: string): CanonicalSceneId {
  const key = rawId.trim();
  const mapped = SCENE_ID_ALIASES[key];
  if (!mapped) {
    throw new Error(
      `[SceneSpec] Unknown scene id "${rawId}". Expected one of: ${CANONICAL_SCENE_IDS.join(', ')} (or plan aliases village_yard_dusk, market_dawn, old_bedroom).`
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
    ceilingHeightRange: [2.70, 3.20] as readonly [number, number],
    deskWidth: 1.20,
    deskDepth: 0.60,
    deskHeight: 0.75,
    chairSeatHeight: 0.45,
    bedWidth: 1.80,
    bedDepth: 1.20,
    bedHeight: 0.45,
    corridorWidthRange: [1.40, 1.80] as readonly [number, number],
    alleyWidthRange: [2.20, 3.00] as readonly [number, number],
    tolerancePct: 10.0,
  },

  /** Target real dimensions per canonical scene (B1 table, ±10% tolerance) */
  sceneTargets: {
    old_study: { w: 4.5, h: 3.0, peakH: 3.4, d: 3.8 },
    corridor_night: { w: 1.6, h: 2.8, peakH: 2.95, d: 9.0 },
    alley_fog: { w: 2.6, h: 3.6, peakH: 4.2, d: 16.0 },
    village_yard: { w: 16.0, h: 3.2, peakH: 4.4, d: 15.0 },
    market_edge: { w: 4.8, h: 3.4, peakH: 4.1, d: 14.0 },
    bedroom_old: { w: 3.4, h: 2.8, peakH: 3.1, d: 3.2 },
  },

  /** Architectural detailing constants (B2 & B4) */
  arch: {
    columnDiameter: 0.20,
    wainscotHeight: 1.00,
    skirtingHeight: 0.12,
    corniceHeight: 0.12,
    tileGridMeters: 0.30,
    woodPlankWidthMeters: 0.15,
    portalRoomMinDims: { w: 2.2, h: 2.6, d: 3.2 },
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
    groundExtentMeters: 240.0,
    skyDomeRadiusM: 180.0,
    parallaxLayersM: [8, 20, 50, 120] as readonly [number, number, number, number],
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
    freeLookYawRangeDeg: [-70, 70] as readonly [number, number],
    freeLookPitchRangeDeg: [-15, 25] as readonly [number, number],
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
