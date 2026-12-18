/**
 * CAMERA TOKENS — Section 2.1, K3, K4, K5, K6, K7, and Gate Thresholds K-G1..K-G12
 * Zero magic numbers across camera solver, framing validator, collision resolver, and moves.
 */

export const SHOT_SCALES = ['EWS', 'WS', 'MWS', 'MS', 'MCU', 'CU', 'ECU'] as const;
export type ShotScale = (typeof SHOT_SCALES)[number];

export const LENS_TYPES = ['wide', 'normal', 'portrait', 'tele'] as const;
export type LensType = (typeof LENS_TYPES)[number];

export interface ScaleSpecConfig {
  readonly rank: number;
  readonly regionY: readonly [number, number]; // fraction of CH (0 = feet, 1 = crown)
  readonly fill: number; // region height / frame height
  readonly fovRange: readonly [number, number]; // vertical FOV degrees
  readonly defaultFov: number;
  readonly eyeYRange: readonly [number, number] | null; // screen_y from top
  readonly headroomRange: readonly [number, number] | null; // fraction of frame height
}

export const CAMERA_TOKENS = {
  /** Clipping planes & optical sensor (Section 2.1 & K1) */
  near: 0.05,
  far: 300.0,
  sensorHeightMm: 24.0,
  maxDutchRollDeg: 8.0,
  fps: 24,

  /** Subject shoulder width ratio in H units (K3: ~0.8H) */
  subjectShoulderWidthH: 0.80,
  /** Eye height fraction of total character height (0 = feet, 1 = crown) */
  eyeHeightFrac: 0.87,
  /** Head bottom (chin) fraction of total character height */
  headBottomFrac: 0.68,

  /** Shot Scale Table (Section K3) */
  scales: {
    EWS: {
      rank: 0,
      regionY: [0.0, 1.0],
      fill: 0.22,
      fovRange: [40, 55],
      defaultFov: 44,
      eyeYRange: null,
      headroomRange: null,
    },
    WS: {
      rank: 1,
      regionY: [0.0, 1.0],
      fill: 0.55,
      fovRange: [40, 46],
      defaultFov: 42,
      eyeYRange: null,
      headroomRange: null,
    },
    MWS: {
      rank: 2,
      regionY: [0.30, 1.0],
      fill: 0.80,
      fovRange: [36, 42],
      defaultFov: 38,
      eyeYRange: null,
      headroomRange: null,
    },
    MS: {
      rank: 3,
      regionY: [0.45, 1.0],
      fill: 0.85,
      fovRange: [32, 38],
      defaultFov: 35,
      eyeYRange: [0.28, 0.40],
      headroomRange: [0.04, 0.14],
    },
    MCU: {
      rank: 4,
      regionY: [0.62, 1.0],
      fill: 0.85,
      fovRange: [28, 34],
      defaultFov: 31,
      eyeYRange: [0.28, 0.40],
      headroomRange: [0.04, 0.14],
    },
    CU: {
      rank: 5,
      regionY: [0.66, 1.0],
      fill: 0.88,
      fovRange: [24, 30],
      defaultFov: 28,
      eyeYRange: [0.28, 0.40],
      headroomRange: [0.04, 0.14],
    },
    ECU: {
      rank: 6,
      regionY: [0.80, 0.95],
      fill: 0.70,
      fovRange: [20, 26],
      defaultFov: 24,
      eyeYRange: [0.32, 0.55],
      headroomRange: null,
    },
  } as Record<ShotScale, ScaleSpecConfig>,

  /** Lens bias offsets clamped inside scale fovRange */
  lensFovBiasDeg: {
    wide: 2.5,
    normal: 0,
    portrait: -1.5,
    tele: -3.0,
  } as Record<LensType, number>,

  /** Framing rules (Section K3 & K4 / K-G1..K-G5) */
  framing: {
    safeMarginFrac: 0.10, // K-G1: focus margin >= 10%
    leadRoomMinOffset: 0.08, // K3/K4: >= 8% horizontal room in look direction
    defaultScreenYEye: 0.33,
    eyeYRange: [0.28, 0.40] as readonly [number, number], // K-G2
    headroomRange: [0.04, 0.14] as readonly [number, number], // K-G2
    subjectFractionTolerance: 0.08, // K-G3: ±8%
    minFaceVisiblePct: 95.0, // K-G5
    maxFgOccluderFramePct: 25.0, // K4
    maxOtsForegroundWidthPct: 30.0, // K8
    maxPlainWallBgPct: 35.0, // K4
    sampleFramesPerShot: 6,
    targetSolveIterations: 2, // K1: repeat 2x because right/up updates with T
  },

  /** Collision & fallback solver (Section K5 / K-G4) */
  collision: {
    cameraRadiusM: 0.35, // K5: 0.35m sphere
    maxFovExpandDeg: 8.0, // Step (a): up to +8° inside lens/scale range
    azimuthSweepDeg: [15, -15, 30, -30, 45, -45, 60, -60] as readonly number[], // Step (b)
    clearanceMarginM: 0.03,
  },

  /** Motion limits (Section K6 / K-G8) */
  moves: {
    maxPanTiltDegPerSec: 20.0,
    whipPanFramesRange: [6, 10] as readonly [number, number],
    whipPanMaxDeg: 90.0,
    maxDollyTruckMPerSec: 1.2,
    maxOrbitDegPerSec: 25.0,
    maxOrbitDegPerShot: 90.0,
    revealPullbackFramesRange: [15, 32] as readonly [number, number],
    followDampingFramesRange: [6, 10] as readonly [number, number],
    settleFramesStart: 6,
    settleFramesEnd: 6,
    maxPosJerkMPerS3: 24.0,
    maxAngJerkDegPerS3: 360.0,
  },

  /** Editorial & sequence rules (Section K7 / K-G6, K-G7, K-G9) */
  sequence: {
    minRule30AngleDeg: 30.0,
    maxConsecutiveSameScaleInDialogue: 2,
    maxRepeatedSameAngleCount: 2, // fail if >= 3
    dissolveFramesRange: [6, 10] as readonly [number, number],
    fadeFramesRange: [12, 20] as readonly [number, number],
    establishingWithinFirstNShots: 2,
    allowedMotivations: ['line_start', 'action', 'reaction', 'reveal', 'insert'] as const,
  },

  /** Aspect ratios (K8 / K-G10) */
  aspects: {
    '16:9': 16 / 9,
    '9:16': 9 / 16,
  } as const,
} as const;
