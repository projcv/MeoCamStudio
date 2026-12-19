/**
 * STYLE BIBLE TOKENS — Hoạt hình lai 3D–2D Toon (Section 2A.2)
 * Single source of truth for cel shading, screen-px outlines, value hierarchy,
 * line boil, and stylized post-processing. Locked after CP-V1B.
 */

export const STYLE = {
  celBands: 3,
  bandThresholds: [0.32, 0.68] as readonly [number, number],
  terminatorSoftness: 0.012,
  shadowTint: {
    hueShiftDeg: -12,
    satMul: 0.9,
    valMul: 0.62,
  },
  rim: {
    width: 0.08,
    intensity: 0.6,
    nightOnly: true,
  },
  spec: {
    threshold: 0.92,
    glossyOnly: true,
  },
  characterLight: {
    maxYawOffsetDeg: 25,
  },
  outline: {
    charPxAt1920: 4.5,
    propPxAt1920: 3.0,
    envPxAt1920: 1.5,
    weightRange: [0.6, 1.0] as readonly [number, number],
    colorValMul: 0.4,
    heroColor: '#14100e',
    innerLines: true,
    envEdgeAlpha: 0.55,
  },
  valueHierarchy: {
    char: { satMul: 1.25, valMul: 1.04 },
    mid: { satMul: 0.8, valMul: 0.94 },
    back: { satMul: 0.6, valMul: 0.82 },
  },
  minCharHeightFrac: {
    wide: 0.15,
    medium: 0.35,
    close: 0.55,
  },
  lineBoil: {
    px: 0.4,
    everyFrames: 2,
  },
  post: {
    grainOpacity: 0.05,
    grainEveryFrames: 2,
    halation: {
      threshold: 0.85,
      intensity: 0.25,
      highTierOnly: true,
    },
    vignetteOpacity: 0.24,
    perfOverheadMax: 0.3,
  },
  fx2d: {
    maxConcurrentByTier: {
      low: 1,
      mid: 1,
      high: 1,
    },
    holdFrames: 2,
  },
  qaThresholds: {
    maxDeadBgTileRatio: 0.35,
    minEyeSkinContrast: 4.5,
    minEyeSizePxAt390: 4.0,
    maxSilhouetteIoU: 0.8,
    maxKeyPoseIoU: 0.9,
    minCharBgSatRatio: 1.15,
    minFigureGroundContrast: 1.6,
    maxOutlineFrameDriftRatio: 0.25,
    minOutlineClosureRatio: 0.95,
    scaleToleranceRatio: 0.15,
    contactEpsilonCH: 0.08,
    footSlideMaxCH: 0.035,
    pointAngleMaxDeg: 10,
  },
} as const;

export type DepthLayer = 'char' | 'mid' | 'back';
export type TimeOfDay = 'day' | 'dusk' | 'night';
