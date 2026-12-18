/**
 * CAMERA V3 DESIGN & QA TOKENS (Section 2.1, K1–K10, K-G1…K-G12)
 * Single source of truth for shot scale framing targets, FOV ranges, collision bounds,
 * move kinematics limits, transition durations, and automated camera gate thresholds.
 */

export const SHOT_SCALES = ['EWS', 'WS', 'MWS', 'MS', 'MCU', 'CU', 'ECU'] as const;
export type ShotScale = (typeof SHOT_SCALES)[number];

export const LENS_KINDS = ['wide', 'normal', 'portrait', 'tele'] as const;
export type LensKind = (typeof LENS_KINDS)[number];

export interface ScaleFramingToken {
  readonly yLow: number;
  readonly yHigh: number;
  readonly targetFill: number;
  readonly defaultFovDeg: number;
  readonly fovRangeDeg: readonly [number, number];
  readonly enforceEyeLine: boolean;
  readonly enforceFullHead: boolean;
}

export const CAMERA_TOKENS = {
  /** Near / far clip planes (Section 2.1) */
  near: 0.05,
  far: 300.0,
  fps: 24,
  sensorHeightMm: 24,
  maxDutchRollDeg: 8.0,

  /** Normalized subject shoulder width in H units (K3 9:16 width solver) */
  subjectShoulderWidthH: 0.8,
  /** Eye vertical fraction of full CH */
  eyeHeightFracOfCH: 0.88,
  /** Chin vertical fraction of full CH */
  chinHeightFracOfCH: 0.72,
  /** Waist vertical fraction of full CH */
  waistHeightFracOfCH: 0.52,

  /** Scale table (K3) */
  scales: {
    EWS: {
      yLow: 0.0,
      yHigh: 1.0,
      targetFill: 0.22,
      defaultFovDeg: 46,
      fovRangeDeg: [40, 55],
      enforceEyeLine: false,
      enforceFullHead: false,
    },
    WS: {
      yLow: 0.0,
      yHigh: 1.0,
      targetFill: 0.55,
      defaultFovDeg: 43,
      fovRangeDeg: [40, 46],
      enforceEyeLine: false,
      enforceFullHead: true,
    },
    MWS: {
      yLow: 0.30,
      yHigh: 1.0,
      targetFill: 0.80,
      defaultFovDeg: 38,
      fovRangeDeg: [36, 42],
      enforceEyeLine: false,
      enforceFullHead: true,
    },
    MS: {
      yLow: 0.45,
      yHigh: 1.0,
      targetFill: 0.85,
      defaultFovDeg: 35,
      fovRangeDeg: [32, 38],
      enforceEyeLine: true,
      enforceFullHead: true,
    },
    MCU: {
      yLow: 0.62,
      yHigh: 1.0,
      targetFill: 0.85,
      defaultFovDeg: 31,
      fovRangeDeg: [28, 34],
      enforceEyeLine: true,
      enforceFullHead: true,
    },
    CU: {
      yLow: 0.66,
      yHigh: 1.0,
      targetFill: 0.88,
      defaultFovDeg: 28,
      fovRangeDeg: [24, 30],
      enforceEyeLine: true,
      enforceFullHead: true,
    },
    ECU: {
      yLow: 0.80,
      yHigh: 0.95,
      targetFill: 0.70,
      defaultFovDeg: 24,
      fovRangeDeg: [20, 26],
      enforceEyeLine: false,
      enforceFullHead: false,
    },
  } as Readonly<Record<ShotScale, ScaleFramingToken>>,

  /** Lens defaults (vertical FOV deg) */
  lenses: {
    wide: { defaultFov: 44, minFov: 36, maxFov: 55 },
    normal: { defaultFov: 35, minFov: 28, maxFov: 46 },
    portrait: { defaultFov: 29, minFov: 24, maxFov: 38 },
    tele: { defaultFov: 24, minFov: 20, maxFov: 30 },
  } as Readonly<Record<LensKind, { defaultFov: number; minFov: number; maxFov: number }>>,

  /** K4 Framing validation tolerances */
  framing: {
    sampleFramesPerShot: 6,
    safeMarginFrac: 0.10,
    eyeLineRange: [0.28, 0.40] as readonly [number, number],
    headroomRange: [0.04, 0.14] as readonly [number, number],
    fillToleranceFrac: 0.08,
    leadRoomMinDeltaFrac: 0.08,
    minFaceVisibilityPct: 95.0,
    maxFgOccluderFramePct: 25.0,
    maxPlainWallBgPct: 35.0,
    maxOtsShoulderWidthFrac: 0.30,
  },

  /** K5 Collision sphere & fallback escalation */
  collision: {
    cameraRadiusM: 0.35,
    maxFovBoostDeg: 8.0,
    azimuthSweepOffsetsDeg: [15, -15, 30, -30, 45, -45, 60, -60] as readonly number[],
  },

  /** K6 Motion kinematics limits */
  moves: {
    settleFrames: 6,
    maxPanTiltDegPerSec: 20.0,
    maxDollyTruckMPerSec: 1.2,
    maxOrbitDegPerSec: 25.0,
    maxOrbitTotalDeg: 90.0,
    whipPanFramesRange: [6, 10] as readonly [number, number],
    whipPanMaxDeg: 90.0,
    revealPullbackFramesRange: [15, 32] as readonly [number, number],
    followDampingFramesRange: [6, 10] as readonly [number, number],
    maxLinearAccelMPerSec2: 6.0,
    maxLinearJerkMPerSec3: 45.0,
    maxAngularAccelDegPerSec2: 140.0,
    maxAngularJerkDegPerSec3: 900.0,
  },

  /** K7 Sequence & editorial transition rules */
  sequence: {
    minAngleChangeDeg: 30.0,
    dissolveFramesRange: [6, 10] as readonly [number, number],
    fadeFramesRange: [12, 20] as readonly [number, number],
    revealPullbackFramesRange: [15, 32] as readonly [number, number],
    whipPanFramesRange: [6, 10] as readonly [number, number],
    establishingWithinFirstNShots: 2,
    maxConsecutiveSameScaleDialogue: 2,
    maxConsecutiveSameAngleDialogue: 2,
  },
} as const;
