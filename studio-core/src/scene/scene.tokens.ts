/**
 * SCENE TOKENS — Section 2.2 & Gate Thresholds B-G1..B-G9
 * Single source of truth for real-world metric architecture, exterior layers,
 * dressing rules, lighting presets, and scene QA thresholds. Zero magic numbers.
 */

import type { TimeOfDay } from '../tokens/style';

export const SCENE_TOKENS = {
  /** Real-world architectural & furniture dimensions in meters (Section 2.2) */
  realDims: {
    doorMain: { w: 0.90, h: 2.00 },
    windowStd: { w: 1.00, h: 1.20, sill: 0.90 },
    wallThicknessInterior: 0.20,
    wallThicknessPartition: 0.12,
    ceilingHeightRange: [2.70, 3.20] as readonly [number, number],
    desk: { w: 1.20, d: 0.60, h: 0.75 },
    chairSeatH: 0.45,
    chairBackH: 0.88,
    bedOrPlatform: { w: 1.80, d: 1.20, h: 0.45 },
    corridorWidthRange: [1.40, 1.80] as readonly [number, number],
    alleyWidthRange: [2.20, 3.00] as readonly [number, number],
    columnDiameter: 0.20,
    wainscotH: 1.00,
    skirtingH: 0.12,
    corniceH: 0.10,
    tileGridM: 0.30,
    plankWidthM: 0.15,
    portalRoomMin: { w: 2.4, h: 2.8, d: 3.2 },
  },

  /** Target dimensions per scene for Gate B-G5 (±10% tolerance) */
  targetSceneDims: {
    old_study: { w: 4.5, h: 3.0, peakH: 3.4, d: 3.8 },
    corridor_night: { w: 1.6, h: 2.8, peakH: 2.8, d: 9.0 },
    alley_fog: { w: 2.7, h: 4.0, peakH: 4.5, d: 15.0 },
    village_yard_dusk: { w: 15.0, h: 4.5, peakH: 5.0, d: 15.0 },
    market_dawn: { w: 5.0, h: 4.2, peakH: 4.5, d: 13.0 },
    old_bedroom: { w: 3.4, h: 2.8, peakH: 3.1, d: 3.2 },
  } as const,

  /** Exterior parallax world distances (Section B3) */
  exterior: {
    groundExtentM: 220,
    backdropDistancesM: [8, 20, 50, 120] as readonly [number, number, number, number],
    skyRadiusM: 180,
    starCountNight: 96,
    distantLampCountNight: 14,
  },

  /** Texture & UV world-meter calibration (Section B2 / B-G6) */
  textures: {
    maxCycleMeters: 1.0,
    anisotropy: 8,
    canvasSize: 512,
    minLaplacianVariance: 18.0,
  },

  /** Set dressing rules (Section B5 / B-G8) */
  dressing: {
    minWalkwayM: 0.90,
    stageMarkClearRadiusM: 0.60,
    doorSwingClearRadiusM: 0.95,
    minMustHaveCount: 4,
    fgOccluderCount: 2,
    maxDustMotes: 42,
    dustMoteRadiusM: 0.007,
    minSpacingByCategory: {
      furniture: 0.55,
      tabletop: 0.20,
      wallHang: 0.70,
      floorClutter: 0.48,
      hanging: 0.90,
      plant: 0.65,
      textile: 0.45,
    },
  },

  /** Camera volume & Studio view modes (Section B7 / B-G3) */
  camVolume: {
    wallMarginM: 0.35,
    propMarginM: 0.35,
    floorMinY: 0.45,
    ceilingMarginM: 0.30,
    freeLookYawLimitDeg: 70,
    freeLookPitchRangeDeg: [-15, 25] as readonly [number, number],
    dollhouseFadeOpacity: 0.0,
  },

  /** Lighting presets by time of day (Section B6) */
  lightingPresets: {
    day: {
      clearHex: '#c8d6df',
      skyTopHex: '#6c92b8',
      skyMidHex: '#a9c4d8',
      skyHorizonHex: '#dfd4c1',
      fogHex: '#cfc7b8',
      fogNear: 14,
      fogFar: 135,
      fogDensity: 0.009,
      sunColor: '#fff1d4',
      sunIntensity: 2.1,
      sunElevationDeg: 42,
      hemiSky: '#98b4cf',
      hemiGround: '#7a634b',
      hemiIntensity: 0.92,
      lampColor: '#ffbe6b',
      lampIntensity: 0.35,
      lampDistance: 4.5,
      shaftOpacity: 0.14,
    },
    dusk: {
      clearHex: '#8d6c72',
      skyTopHex: '#4b3d61',
      skyMidHex: '#945d68',
      skyHorizonHex: '#d88a5d',
      fogHex: '#89666e',
      fogNear: 12,
      fogFar: 120,
      fogDensity: 0.012,
      sunColor: '#ffa95e',
      sunIntensity: 1.95,
      sunElevationDeg: 19,
      hemiSky: '#7d739b',
      hemiGround: '#5f4636',
      hemiIntensity: 0.84,
      lampColor: '#ffa84c',
      lampIntensity: 1.65,
      lampDistance: 6.5,
      shaftOpacity: 0.17,
    },
    night: {
      clearHex: '#0a0e18',
      skyTopHex: '#131c30',
      skyMidHex: '#1e2b47',
      skyHorizonHex: '#314266',
      fogHex: '#23304d',
      fogNear: 10,
      fogFar: 105,
      fogDensity: 0.015,
      sunColor: '#9ab7f5',
      sunIntensity: 1.05,
      sunElevationDeg: 34,
      hemiSky: '#3b4a73',
      hemiGround: '#2f2622',
      hemiIntensity: 0.72,
      lampColor: '#ffad4d',
      lampIntensity: 2.45,
      lampDistance: 7.5,
      shaftOpacity: 0.12,
    },
  } as Record<
    TimeOfDay,
    {
      clearHex: string;
      skyTopHex: string;
      skyMidHex: string;
      skyHorizonHex: string;
      fogHex: string;
      fogNear: number;
      fogFar: number;
      fogDensity: number;
      sunColor: string;
      sunIntensity: number;
      sunElevationDeg: number;
      hemiSky: string;
      hemiGround: string;
      hemiIntensity: number;
      lampColor: string;
      lampIntensity: number;
      lampDistance: number;
      shaftOpacity: number;
    }
  >,

  /** Scene QA Gate Thresholds (Section 5: B-G1..B-G9) */
  gates: {
    maxVoidPct: 0.5, // B-G1
    maxClearColorDeltaE: 3.0, // B-G1 tolerance
    maxSinglePlanePct: 30.0, // B-G2 (non-CU shots)
    minClearanceM: 0.35, // B-G3
    minDepthLayers: 3, // B-G4
    depthBinSizeM: 5.0, // B0/B-G4 depth histogram bin
    dimToleranceFrac: 0.10, // B-G5 (±10%)
    maxTextureCycleM: 1.0, // B-G6
    maxWindowDoorVoidPct: 0.0, // B-G7
    minArchDetailsPerScene: 5, // B4
    maxBlackOrBlownPct: 2.0, // B6
  },
} as const;

export const CANONICAL_SCENE_IDS = [
  'old_study',
  'corridor_night',
  'alley_fog',
  'village_yard_dusk',
  'market_dawn',
  'old_bedroom',
] as const;

export type CanonicalSceneId = (typeof CANONICAL_SCENE_IDS)[number];

/**
 * Maps legacy scene IDs (e.g. from older episodes/presets) to canonical B1 IDs.
 * Unknown IDs throw (Law 5: zero silent fallback).
 */
const SCENE_ID_ALIASES: Record<string, CanonicalSceneId> = {
  old_study: 'old_study',
  corridor_night: 'corridor_night',
  alley_fog: 'alley_fog',
  village_yard_dusk: 'village_yard_dusk',
  village_yard: 'village_yard_dusk',
  market_dawn: 'market_dawn',
  market_edge: 'market_dawn',
  old_bedroom: 'old_bedroom',
  bedroom_old: 'old_bedroom',
};

export function resolveCanonicalSceneId(id: string): CanonicalSceneId {
  const mapped = SCENE_ID_ALIASES[id];
  if (!mapped) {
    throw new Error(`[SceneTokens] Unknown scene id "${id}". Expected one of: ${CANONICAL_SCENE_IDS.join(', ')}`);
  }
  return mapped;
}
