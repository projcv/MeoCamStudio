/**
 * 2.5D Puppet Tokens (§5.3 & §5.3a)
 * Single source of truth for canvas geometry, world plane size, ink widths,
 * limb bend parameters, and body proportions in real metres (1 m = 1.2 world units).
 * MUST NOT import React.
 */

import { SCALE } from '../../studio-core/src/tokens/scale';
import type { Pt } from './types';

export const PUPPET_TOKENS = {
  /** World scale conversion: 1.70 m = 2.04 world units -> 1.2 world units / metre */
  metersToWorld: SCALE.metersToWorld,
  standardHumanMeters: SCALE.standardHumanMeters,

  /** Canvas & plane geometry (§5.3) */
  canvasWidth: 1024,
  canvasHeight: 1536,
  pixelsPerMetre: 620,
  footLineY: 1480,
  footCenterX: 512,
  /** 1024 / 620 * 1.2 = 1.9819... */
  planeWidthWorld: 1.982,
  /** 1536 / 620 * 1.2 = 2.9729... */
  planeHeightWorld: 2.973,

  /** Line weights (§5.3) */
  outlineWidthPx: 9,
  detailStrokeWidthPx: 5,
  limbStrokeWidthPx: 14,
  inkColor: '#16161d',
  gloveFill: '#f8fafc',

  /** View switching hysteresis in degrees (§5.3) */
  viewHysteresisDeg: 8,

  /** Limb noodle/joint curve constants (§5.3a) */
  bendCurveKSoft: 1.0,
  bendCurveKCrisp: 0.12,
  maxBendDeltaPerPoseFrame: 0.34,

  /** Safe margin from canvas edge (pixels) */
  edgeSafetyPx: 16,
} as const;

export interface ActionBendPair {
  readonly arms: number;
  readonly legs: number;
}

/**
 * Default bend values per action (§5.3a).
 * 0 = soft rubber-hose noodle, 1 = crisp bent joint.
 */
export const ACTION_BEND_DEFAULTS: Readonly<Record<string, ActionBendPair>> = {
  idle: { arms: 0.15, legs: 0.15 },
  stand: { arms: 0.15, legs: 0.15 },
  talk: { arms: 0.15, legs: 0.15 },
  wave: { arms: 0.15, legs: 0.15 },
  nod: { arms: 0.15, legs: 0.15 },
  laugh: { arms: 0.15, legs: 0.15 },
  laugh_bounce: { arms: 0.15, legs: 0.15 },
  celebrate: { arms: 0.15, legs: 0.15 },
  clap: { arms: 0.15, legs: 0.15 },

  walk: { arms: 0.25, legs: 0.35 },
  run: { arms: 0.25, legs: 0.35 },
  walk_back: { arms: 0.25, legs: 0.35 },
  jump: { arms: 0.25, legs: 0.35 },
  shock_jump: { arms: 0.25, legs: 0.35 },
  dizzy: { arms: 0.25, legs: 0.35 },
  stretch_yawn: { arms: 0.25, legs: 0.35 },

  point: { arms: 0.45, legs: 0.20 },
  hold: { arms: 0.45, legs: 0.20 },
  high_five: { arms: 0.45, legs: 0.20 },
  throw: { arms: 0.45, legs: 0.20 },
  shrug: { arms: 0.45, legs: 0.20 },
  cry: { arms: 0.45, legs: 0.20 },
  bow: { arms: 0.45, legs: 0.20 },

  thinking_chin: { arms: 0.75, legs: 0.20 },
  arms_crossed: { arms: 0.75, legs: 0.20 },
  check_phone: { arms: 0.75, legs: 0.20 },

  sit: { arms: 0.40, legs: 0.85 },
  stand_up: { arms: 0.40, legs: 0.85 },
  kneel: { arms: 0.40, legs: 0.85 },
  crouch: { arms: 0.40, legs: 0.85 },
};

export interface PuppetBodyMetrics {
  readonly torsoWidthM: number;
  readonly torsoHeightM: number;
  readonly legLengthM: number;
  readonly upperArmM: number;
  readonly lowerArmM: number;
  readonly headRadiusXM: number;
  readonly headRadiusYM: number;
  readonly hipSpacingM: number;
  readonly shoulderInsetM: number;
  readonly torsoLeanRad: number;
}

const DEFAULT_METRICS: PuppetBodyMetrics = {
  torsoWidthM: 0.36,
  torsoHeightM: 0.60,
  legLengthM: 0.54,
  upperArmM: 0.25,
  lowerArmM: 0.25,
  headRadiusXM: 0.29,
  headRadiusYM: 0.28,
  hipSpacingM: 0.09,
  shoulderInsetM: 0.02,
  torsoLeanRad: 0,
};

export const PUPPET_BODY_METRICS: Readonly<Record<string, PuppetBodyMetrics>> = {
  standard: DEFAULT_METRICS,
  belly_chief: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.44,
    torsoHeightM: 0.54,
    legLengthM: 0.42,
    hipSpacingM: 0.11,
  },
  elder: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.30,
    torsoHeightM: 0.52,
    legLengthM: 0.44,
    headRadiusXM: 0.27,
    headRadiusYM: 0.27,
    torsoLeanRad: 0.08,
  },
  woman_tuthan: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.30,
    torsoHeightM: 0.58,
    legLengthM: 0.46,
    headRadiusXM: 0.275,
    headRadiusYM: 0.275,
  },
  child: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.28,
    torsoHeightM: 0.40,
    legLengthM: 0.32,
    upperArmM: 0.16,
    lowerArmM: 0.16,
    headRadiusXM: 0.295,
    headRadiusYM: 0.285,
    hipSpacingM: 0.07,
  },
  slim_tall: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.28,
    torsoHeightM: 0.62,
    legLengthM: 0.52,
    upperArmM: 0.24,
    lowerArmM: 0.24,
    headRadiusXM: 0.27,
    headRadiusYM: 0.28,
  },
  stocky_worker: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.42,
    torsoHeightM: 0.52,
    legLengthM: 0.42,
    hipSpacingM: 0.105,
  },
  soldier_broad: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.40,
    torsoHeightM: 0.58,
    legLengthM: 0.48,
    upperArmM: 0.24,
    lowerArmM: 0.24,
  },
  round_plump: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.43,
    torsoHeightM: 0.50,
    legLengthM: 0.40,
    hipSpacingM: 0.105,
  },
  hunched_porter: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.33,
    torsoHeightM: 0.54,
    legLengthM: 0.44,
    torsoLeanRad: 0.14,
  },
  muscular_titan: {
    ...DEFAULT_METRICS,
    torsoWidthM: 0.45,
    torsoHeightM: 0.60,
    legLengthM: 0.48,
    upperArmM: 0.25,
    lowerArmM: 0.25,
    hipSpacingM: 0.105,
  },
};

/** Converts metres (origin at foot centre, +y up) to canvas pixels (+y down). */
export function metresToCanvas(pt: Pt): { x: number; y: number } {
  return {
    x: PUPPET_TOKENS.footCenterX + pt.x * PUPPET_TOKENS.pixelsPerMetre,
    y: PUPPET_TOKENS.footLineY - pt.y * PUPPET_TOKENS.pixelsPerMetre,
  };
}

/** Scales body metrics by a puppet's heightScale (clamped within [0.6, 1.25]). */
export function getScaledBodyMetrics(bodyType: string, heightScale: number): PuppetBodyMetrics {
  const base = PUPPET_BODY_METRICS[bodyType];
  if (!base) {
    throw new Error(`Unknown puppet bodyType "${bodyType}"`);
  }
  const s = Math.max(0.6, Math.min(1.25, heightScale));
  return {
    torsoWidthM: base.torsoWidthM * s,
    torsoHeightM: base.torsoHeightM * s,
    legLengthM: base.legLengthM * s,
    upperArmM: base.upperArmM * s,
    lowerArmM: base.lowerArmM * s,
    headRadiusXM: base.headRadiusXM * s,
    headRadiusYM: base.headRadiusYM * s,
    hipSpacingM: base.hipSpacingM * s,
    shoulderInsetM: base.shoulderInsetM * s,
    torsoLeanRad: base.torsoLeanRad,
  };
}
