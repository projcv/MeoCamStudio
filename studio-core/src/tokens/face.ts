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
  // Phase 1 expanded 9 nuanced expressions
  | 'laugh'
  | 'suspicious'
  | 'embarrassed'
  | 'confused'
  | 'suffering'
  | 'confident'
  | 'proud'
  | 'tired'
  | 'sleepy'
  // Phase 2+ animated cartoon expressions (24 total)
  | 'crying'
  | 'dizzy'
  | 'love'
  | 'shocked'
  | 'angry_fire'
  | 'target_lock'
  | 'cool_shades';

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
  readonly eyeMode:
    | 'normal'
    | 'happy_arc'
    | 'angry_slant'
    | 'wide'
    | 'squint'
    | 'cry_stream'
    | 'spiral_dizzy'
    | 'heart_love'
    | 'fire_glow'
    | 'target_reflect'
    | 'shades_cool';
  readonly mouthDefault: MouthShapeId;
  readonly headTiltDeg: number;
  readonly posturePitchDeg: number;
  readonly shoulderDrop: number;
  /** Optional blush boost (0..1) for embarrassed / warm / happy / love */
  readonly blushBoost?: number;
  /** Enables animated 3D teardrops streaming from lower eyelids */
  readonly tearFlow?: boolean;
  /** Optional motion speed multiplier for acting layer */
  readonly motionSpeedMul?: number;
  readonly defaultFx2d?:
    | 'sweat_drop'
    | 'anger_vein'
    | 'exclaim'
    | 'question'
    | 'sparkle'
    | 'heart'
    | 'zzz'
    | 'dizzy_stars'
    | 'tear_stream'
    | 'lightbulb'
    | 'music_note'
    | 'broken_heart'
    | 'gloom_cloud'
    | null;
}

export const ALL_EXPRESSIONS: readonly ExpressionId[] = [
  'neutral',
  'happy',
  'laugh',
  'sad',
  'crying',
  'angry',
  'surprised',
  'shocked',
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
  'dizzy',
  'love',
  'angry_fire',
  'target_lock',
  'cool_shades',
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
      eyeScaleY: 1.0,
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
      eyeScaleY: 0.82,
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
      eyeScaleY: 0.94,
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
      eyeScaleY: 0.92,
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
      eyeScaleY: 0.96,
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
      eyeScaleY: 0.92,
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
      eyeScaleY: 0.86,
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
      eyeScaleY: 0.96,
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
      eyeScaleY: 0.78,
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
      eyeScaleY: 0.98,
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
      eyeScaleY: 0.95,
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
      eyeScaleY: 0.82,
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
      eyeScaleY: 0.58,
      eyeMode: 'squint',
      mouthDefault: 'OU',
      headTiltDeg: 10,
      posturePitchDeg: 11,
      shoulderDrop: 0.065,
      motionSpeedMul: 0.55,
      defaultFx2d: 'zzz',
    },
    crying: {
      browTiltDeg: -24,
      browLiftH: 0.025,
      eyeScaleY: 0.84,
      eyeMode: 'cry_stream',
      mouthDefault: 'open_big',
      headTiltDeg: -7,
      posturePitchDeg: 12,
      shoulderDrop: 0.06,
      blushBoost: 0.45,
      tearFlow: true,
      motionSpeedMul: 0.72,
      defaultFx2d: 'tear_stream',
    },
    dizzy: {
      browTiltDeg: -10,
      browAsymmetryDeg: 18,
      browLiftH: 0.02,
      eyeScaleY: 1.06,
      eyeMode: 'spiral_dizzy',
      mouthDefault: 'OU',
      headTiltDeg: 14,
      posturePitchDeg: 6,
      shoulderDrop: 0.04,
      motionSpeedMul: 0.65,
      defaultFx2d: 'dizzy_stars',
    },
    love: {
      browTiltDeg: -8,
      browLiftH: 0.032,
      eyeScaleY: 1.08,
      eyeMode: 'heart_love',
      mouthDefault: 'smile',
      headTiltDeg: 8,
      posturePitchDeg: -4,
      shoulderDrop: -0.015,
      blushBoost: 0.92,
      motionSpeedMul: 1.1,
      defaultFx2d: 'heart',
    },
    shocked: {
      browTiltDeg: -10,
      browLiftH: 0.068,
      eyeScaleY: 1.32,
      eyeMode: 'wide',
      mouthDefault: 'open_big',
      headTiltDeg: 2,
      posturePitchDeg: -8,
      shoulderDrop: -0.045,
      motionSpeedMul: 1.38,
      defaultFx2d: 'exclaim',
    },
    angry_fire: {
      browTiltDeg: 28,
      browLiftH: -0.036,
      eyeScaleY: 1.05,
      eyeMode: 'fire_glow',
      mouthDefault: 'open_big',
      headTiltDeg: -5,
      posturePitchDeg: 10,
      shoulderDrop: -0.025,
      motionSpeedMul: 1.35,
      defaultFx2d: 'anger_vein',
    },
    target_lock: {
      browTiltDeg: 4,
      browLiftH: 0.042,
      eyeScaleY: 1.28,
      eyeMode: 'target_reflect',
      mouthDefault: 'OU',
      headTiltDeg: 0,
      posturePitchDeg: 5,
      shoulderDrop: -0.01,
      motionSpeedMul: 0.85,
      defaultFx2d: null,
    },
    cool_shades: {
      browTiltDeg: 6,
      browLiftH: 0.016,
      eyeScaleY: 0.96,
      eyeMode: 'shades_cool',
      mouthDefault: 'smile',
      headTiltDeg: -7,
      posturePitchDeg: -5,
      shoulderDrop: -0.02,
      motionSpeedMul: 1.05,
      defaultFx2d: 'sparkle',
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
