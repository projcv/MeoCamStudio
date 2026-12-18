/**
 * FACE SYSTEM & 2D-ON-3D FACE CHEAT TOKENS (Section 5.2 & 5.5)
 * All eye/brow/nose/mouth placements are normalized to Head diameter H.
 */

import type { MoodType } from './tokens';

export type ExpressionId =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'scared'
  | 'thinking'
  | 'smug';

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
  readonly browLiftH: number;
  readonly eyeScaleY: number;
  readonly eyeMode: 'normal' | 'happy_arc' | 'angry_slant' | 'wide' | 'squint';
  readonly mouthDefault: MouthShapeId;
  readonly headTiltDeg: number;
  readonly posturePitchDeg: number;
  readonly shoulderDrop: number;
  readonly defaultFx2d?: 'sweat_drop' | 'anger_vein' | 'exclaim' | 'question' | 'sparkle' | 'heart' | null;
}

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
      defaultFx2d: 'sweat_drop',
    },
    thinking: {
      browTiltDeg: 10,
      browLiftH: 0.02,
      eyeScaleY: 0.84,
      eyeMode: 'squint',
      mouthDefault: 'closed',
      headTiltDeg: 8,
      posturePitchDeg: 3,
      shoulderDrop: 0.01,
      defaultFx2d: 'question',
    },
    smug: {
      browTiltDeg: 8,
      browLiftH: 0.02,
      eyeScaleY: 0.76,
      eyeMode: 'squint',
      mouthDefault: 'smile',
      headTiltDeg: -7,
      posturePitchDeg: -4,
      shoulderDrop: -0.015,
      defaultFx2d: null,
    },
  } as const satisfies Record<ExpressionId, ExpressionPreset>,

  moodToExpression: {
    dramatic: 'thinking',
    intense: 'angry',
    sad: 'sad',
    witty: 'smug',
    neutral: 'neutral',
  } as const satisfies Record<MoodType, ExpressionId>,
} as const;
