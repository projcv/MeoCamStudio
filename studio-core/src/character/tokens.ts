/**
 * CHARACTER SYSTEM DESIGN & QA TOKENS (C1–C11)
 * Single source of truth for character proportions, layer clearances,
 * performance budgets, and automated gate thresholds.
 */

export const CHARACTER_TOKENS = {
  /** Base unit: vertical head diameter H = 1.0 (radius = 0.50) */
  H: 1.0,
  headRadius: 0.5,
  headBodyOverlapH: 0.08,
  heightScaleRange: [0.60, 1.25] as readonly [number, number],

  /** Geometric layer clearances to prevent z-fighting and penetration */
  clearance: {
    headwearMinGapH: 0.02,
    outfitMinOffsetH: 0.022,
    outfitMaxOffsetH: 0.06,
    layerStepH: 0.014,
    faceSurfaceOffsetH: 0.018,
  },

  /** Toon outline rules */
  outline: {
    color: '#1f1a18',
    outerRatioOfHeadW: 0.04,
    innerDetailRatioOfOuter: 0.35,
  },

  /** Gate C1–C11 automated pass thresholds (Section 10) */
  gates: {
    c1XorPct: {
      bodyType: 4.0,
      headShape: 1.5,
      headwear: 2.0,
      outfitXor: 3.0,
      outfitTorsoPixelDiff: 5.0,
      footwear: 0.5,
      accessories: 0.8,
      hands: 0.4,
    },
    c2FacePixelDiffPct: {
      eyeStyle: 3.0,
      brow: 1.8,
      expression: 3.0,
      viseme: 1.5,
    },
    c6MaxArchetypeSilhouetteIoU: 0.85,
    c8RandomSeedsDefault: 500,
    c9GroundToleranceH: 0.015,
    c11MaxMemoryGrowthRatio: 0.05,
  },

  /** Performance budget targets (Section 13) */
  perfBudget: {
    maxDrawCallsPerCharacter: 40,
    maxVerticesPerCharacter: 25000,
    maxTexturesPerCharacter: 3,
    maxBuildTimeMs: 150,
  },
} as const;
