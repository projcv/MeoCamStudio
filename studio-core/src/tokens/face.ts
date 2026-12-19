/**
 * FACE SYSTEM & 2D-ON-3D FACE CHEAT TOKENS (Section 5.2 & 5.5 + Phase 1 Emotion Upgrade)
 * Supports 17 physical 3D facial expressions & 11 moods directly on FaceRig3D.
 */

import type { MoodType } from './tokens';

export type ExpressionId =
  // Legacy 8 expressions (preserved verbatim)
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'scared'
  | 'thinking'
  | 'smug'
  // Phase 1 expanded 9 nuanced expressions (17 total)
  | 'laugh'
  | 'suspicious'
  | 'embarrassed'
  | 'confused'
  | 'suffering'
  | 'confident'
  | 'proud'
  | 'tired'
  | 'sleepy';

export type MouthShapeId =
  | 'closed'
  | 'A'
  | 'EI'
  | 'OU'
  | 'MBP'
  | 'smile'
  | 'frown'
  | 'laugh_open'
  | 'open_big';

export type EyeStyleId = 'dot' | 'oval' | 'oval_big' | 'sleepy' | 'glasses_round' | 'cat_sharp';
export type NoseStyleId = 'cat_tri' | 'round_dot' | 'human_bump' | 'none';
export type BrowStyleId = 'thin' | 'thick' | 'bushy' | 'arched' | 'none';

export interface ExpressionPreset {
  readonly browTiltDeg: number;
  /** Optional asymmetric brow tilt (e.g., suspicious/confused raises one brow) */
  readonly browAsymmetryDeg?: number;
  readonly browLiftH: number;
  readonly eyeScaleY: number;
  readonly eyeMode: 'normal' | 'happy_arc' | 'angry_slant' | 'wide' | 'squint';
  readonly mouthDefault: MouthShapeId;
  readonly headTiltDeg: number;
  readonly posturePitchDeg: number;
  readonly shoulderDrop: number;
  /** Optional blush boost (0..1) for embarrassed / warm / happy */
  readonly blushBoost?: number;
  /** Optional motion speed multiplier for acting layer */
  readonly motionSpeedMul?: number;
  readonly defaultFx2d?: 'sweat_drop' | 'anger_vein' | 'exclaim' | 'question' | 'sparkle' | 'heart' | 'zzz' | null;
}

export const ALL_EXPRESSIONS: readonly ExpressionId[] = [
  'neutral',
  'happy',
  'laugh',
  'sad',
  'angry',
  'surprised',
  'scared',
  'thinking',
  'smug',
  'suspicious',
  'embarrassed',
  'confused',
  'suffering',
  'confident',
  'proud',
  'tired',
  'sleepy',
];

export const FACE_TOKENS = {
  /** Initial geometry ratios relative to Head diameter H (Section 5.2) */
  eyeCenterOffsetY: -0.05,
  eyeSpacingRatioOfHeadWidth: 0.40,
  scleraWidthH: 0.20,
  scleraHeightH: 0.26,
  pupilRatioOfSclera: 0.55,
  catchlightMainRatio: 0.22,
  catchlightSubRatio: 0.11,
  noseOffsetY: -0.20,
  mouthOffsetY: -0.30,
  mouthWidthH: 0.16,
  surfaceOffset: 0.018,

  /** 2D-on-3D face cheat parameters */
  faceCheat: {
    yawThresholdDeg: 35,
    maxSlideDeg: 12,
    farEyeShrinkRatio: 0.15,
    farEyeHideYawDeg: 70,
    loudSpeechMouthBoost: 1.2,
  },

  expressions: {
    neutral: {
      browTiltDeg: 0,
      browLiftH: 0.0,
      eyeScaleY: 1.0,
      eyeMode: 'normal',
      mouthDefault: 'closed',
      headTiltDeg: 0,
      posturePitchDeg: 0,
      shoulderDrop: 0,
      motionSpeedMul: 1.0,
      defaultFx2d: null,
    },
    happy: {
      browTiltDeg: -6,
      browLiftH: 0.025,
      eyeScaleY: 0.92,
      eyeMode: 'happy_arc',
      mouthDefault: 'smile',
      headTiltDeg: 5,
      posturePitchDeg: -2,
      shoulderDrop: -0.01,
      blushBoost: 0.35,
      motionSpeedMul: 1.12,
      defaultFx2d: 'sparkle',
    },
    laugh: {
      browTiltDeg: -10,
      browLiftH: 0.04,
      eyeScaleY: 0.62,
      eyeMode: 'happy_arc',
      mouthDefault: 'laugh_open',
      headTiltDeg: 6,
      posturePitchDeg: -6,
      shoulderDrop: -0.02,
      blushBoost: 0.55,
      motionSpeedMul: 1.25,
      defaultFx2d: 'sparkle',
    },
    sad: {
      browTiltDeg: -16,
      browLiftH: 0.01,
      eyeScaleY: 0.88,
      eyeMode: 'normal',
      mouthDefault: 'frown',
      headTiltDeg: -6,
      posturePitchDeg: 8,
      shoulderDrop: 0.045,
      motionSpeedMul: 0.72,
      defaultFx2d: null,
    },
    angry: {
      browTiltDeg: 22,
      browLiftH: -0.03,
      eyeScaleY: 0.78,
      eyeMode: 'angry_slant',
      mouthDefault: 'frown',
      headTiltDeg: -4,
      posturePitchDeg: 6,
      shoulderDrop: -0.015,
      motionSpeedMul: 1.22,
      defaultFx2d: 'anger_vein',
    },
    surprised: {
      browTiltDeg: -4,
      browLiftH: 0.055,
      eyeScaleY: 1.24,
      eyeMode: 'wide',
      mouthDefault: 'OU',
      headTiltDeg: 0,
      posturePitchDeg: -5,
      shoulderDrop: -0.03,
      motionSpeedMul: 1.18,
      defaultFx2d: 'exclaim',
    },
    scared: {
      browTiltDeg: -18,
      browLiftH: 0.04,
      eyeScaleY: 1.22,
      eyeMode: 'wide',
      mouthDefault: 'open_big',
      headTiltDeg: 3,
      posturePitchDeg: -7,
      shoulderDrop: -0.04,
      motionSpeedMul: 1.32,
      defaultFx2d: 'sweat_drop',
    },
    thinking: {
      browTiltDeg: 10,
      browAsymmetryDeg: 8,
      browLiftH: 0.02,
      eyeScaleY: 0.84,
      eyeMode: 'squint',
      mouthDefault: 'closed',
      headTiltDeg: 8,
      posturePitchDeg: 3,
      shoulderDrop: 0.01,
      motionSpeedMul: 0.88,
      defaultFx2d: 'question',
    },
    smug: {
      browTiltDeg: 8,
      browAsymmetryDeg: 6,
      browLiftH: 0.02,
      eyeScaleY: 0.76,
      eyeMode: 'squint',
      mouthDefault: 'smile',
      headTiltDeg: -7,
      posturePitchDeg: -4,
      shoulderDrop: -0.015,
      motionSpeedMul: 1.02,
      defaultFx2d: null,
    },
    suspicious: {
      browTiltDeg: 14,
      browAsymmetryDeg: 14,
      browLiftH: -0.012,
      eyeScaleY: 0.68,
      eyeMode: 'squint',
      mouthDefault: 'closed',
      headTiltDeg: -5,
      posturePitchDeg: 4,
      shoulderDrop: 0.005,
      motionSpeedMul: 0.84,
      defaultFx2d: 'question',
    },
    embarrassed: {
      browTiltDeg: -12,
      browLiftH: 0.022,
      eyeScaleY: 0.86,
      eyeMode: 'normal',
      mouthDefault: 'smile',
      headTiltDeg: 9,
      posturePitchDeg: 5,
      shoulderDrop: 0.025,
      blushBoost: 0.9,
      motionSpeedMul: 0.92,
      defaultFx2d: 'sweat_drop',
    },
    confused: {
      browTiltDeg: -6,
      browAsymmetryDeg: 16,
      browLiftH: 0.026,
      eyeScaleY: 1.04,
      eyeMode: 'normal',
      mouthDefault: 'OU',
      headTiltDeg: 11,
      posturePitchDeg: 2,
      shoulderDrop: 0.015,
      motionSpeedMul: 0.9,
      defaultFx2d: 'question',
    },
    suffering: {
      browTiltDeg: -22,
      browLiftH: 0.02,
      eyeScaleY: 0.54,
      eyeMode: 'squint',
      mouthDefault: 'frown',
      headTiltDeg: -8,
      posturePitchDeg: 12,
      shoulderDrop: 0.06,
      motionSpeedMul: 0.65,
      defaultFx2d: 'sweat_drop',
    },
    confident: {
      browTiltDeg: 6,
      browLiftH: 0.012,
      eyeScaleY: 0.92,
      eyeMode: 'normal',
      mouthDefault: 'smile',
      headTiltDeg: -3,
      posturePitchDeg: -4,
      shoulderDrop: -0.02,
      motionSpeedMul: 1.06,
      defaultFx2d: null,
    },
    proud: {
      browTiltDeg: 4,
      browLiftH: 0.028,
      eyeScaleY: 0.82,
      eyeMode: 'happy_arc',
      mouthDefault: 'smile',
      headTiltDeg: -5,
      posturePitchDeg: -7,
      shoulderDrop: -0.028,
      motionSpeedMul: 1.04,
      defaultFx2d: 'sparkle',
    },
    tired: {
      browTiltDeg: -8,
      browLiftH: -0.01,
      eyeScaleY: 0.64,
      eyeMode: 'squint',
      mouthDefault: 'closed',
      headTiltDeg: 5,
      posturePitchDeg: 9,
      shoulderDrop: 0.055,
      motionSpeedMul: 0.68,
      defaultFx2d: null,
    },
    sleepy: {
      browTiltDeg: -5,
      browLiftH: -0.018,
      eyeScaleY: 0.36,
      eyeMode: 'squint',
      mouthDefault: 'OU',
      headTiltDeg: 10,
      posturePitchDeg: 11,
      shoulderDrop: 0.065,
      motionSpeedMul: 0.55,
      defaultFx2d: 'zzz',
    },
  } as const satisfies Record<ExpressionId, ExpressionPreset>,

  moodToExpression: {
    dramatic: 'thinking',
    intense: 'angry',
    sad: 'sad',
    witty: 'smug',
    neutral: 'neutral',
    happy: 'happy',
    scared: 'scared',
    angry: 'angry',
    warm: 'happy',
    mysterious: 'suspicious',
    surprised: 'surprised',
  } as const satisfies Record<MoodType, ExpressionId>,
} as const;
