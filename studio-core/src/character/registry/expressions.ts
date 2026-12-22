/**
 * REGISTRY 6.5 — EXPRESSIONS (8 data-driven facial + posture presets)
 */

import type { CharacterExpressionId, VisemeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface ExpressionParams {
  readonly browYL: number;
  readonly browYR: number;
  readonly browAngleL: number;
  readonly browAngleR: number;
  readonly lidOpen: number;
  readonly pupilMul: number;
  readonly defaultViseme: VisemeId;
  readonly mouthCurve: number;
  readonly mouthOffsetX: number;
  readonly headTiltDeg: number;
  readonly leanDelta: number;
  readonly cheekLift: number;
  readonly angrySkinTintRatio: number;
  readonly angrySkinHex: string;
  readonly trembleAmp: number;
  readonly gazeOffset: readonly [number, number];
  readonly wavyMouth: boolean;
  readonly tearFlow?: boolean;
  readonly spiralEyes?: boolean;
  readonly heartEyes?: boolean;
  readonly fireEyes?: boolean;
  readonly targetEyes?: boolean;
  readonly coolShades?: boolean;
  readonly blushBoost?: number;
}

export interface ExpressionRecord extends RegistryRecordBase<CharacterExpressionId> {
  readonly params: ExpressionParams;
}

const RECORDS: readonly ExpressionRecord[] = [
  {
    id: 'neutral',
    label: 'Trung tính',
    silhouetteHint: 'neutral_face',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0, browYR: 0, browAngleL: 0, browAngleR: 0,
      lidOpen: 0.85, pupilMul: 1.0, defaultViseme: 'rest', mouthCurve: 0, mouthOffsetX: 0,
      headTiltDeg: 0, leanDelta: 0, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
    },
  },
  {
    id: 'happy',
    label: 'Vui vẻ',
    silhouetteHint: 'smiling_face',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.20, browYR: 0.20, browAngleL: 3, browAngleR: 3,
      lidOpen: 0.75, pupilMul: 1.05, defaultViseme: 'IH', mouthCurve: 0.65, mouthOffsetX: 0,
      headTiltDeg: 4, leanDelta: 0, cheekLift: 0.5,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
      blushBoost: 0.25,
    },
  },
  {
    id: 'sad',
    label: 'Buồn bã',
    silhouetteHint: 'sad_downturned',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: -0.05, browYR: -0.05, browAngleL: 16, browAngleR: 16,
      lidOpen: 0.65, pupilMul: 1.0, defaultViseme: 'rest', mouthCurve: -0.55, mouthOffsetX: 0,
      headTiltDeg: -6, leanDelta: 0.04, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, -0.08], wavyMouth: false,
    },
  },
  {
    id: 'crying',
    label: 'Khóc nức nở',
    silhouetteHint: 'crying_tears_face',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.08, browYR: 0.08, browAngleL: 24, browAngleR: 24,
      lidOpen: 0.42, pupilMul: 1.08, defaultViseme: 'OH', mouthCurve: -0.75, mouthOffsetX: 0,
      headTiltDeg: -8, leanDelta: 0.06, cheekLift: 0.15,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0.008, gazeOffset: [0, -0.10], wavyMouth: true,
      tearFlow: true, blushBoost: 0.45,
    },
  },
  {
    id: 'angry',
    label: 'Giận dữ',
    silhouetteHint: 'angry_furrowed',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: -0.20, browYR: -0.20, browAngleL: -20, browAngleR: -20,
      lidOpen: 0.70, pupilMul: 0.90, defaultViseme: 'MBP', mouthCurve: -0.35, mouthOffsetX: 0,
      headTiltDeg: 0, leanDelta: 0.02, cheekLift: 0,
      angrySkinTintRatio: 0.35, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
    },
  },
  {
    id: 'surprised',
    label: 'Ngạc nhiên',
    silhouetteHint: 'wide_eyed_O',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.50, browYR: 0.50, browAngleL: 0, browAngleR: 0,
      lidOpen: 1.0, pupilMul: 0.60, defaultViseme: 'OH', mouthCurve: 0.70, mouthOffsetX: 0,
      headTiltDeg: 0, leanDelta: -0.03, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
    },
  },
  {
    id: 'scared',
    label: 'Hoảng sợ',
    silhouetteHint: 'scared_wavy_wide',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.40, browYR: 0.40, browAngleL: 12, browAngleR: 12,
      lidOpen: 1.0, pupilMul: 0.55, defaultViseme: 'EH', mouthCurve: -0.40, mouthOffsetX: 0,
      headTiltDeg: 3, leanDelta: -0.02, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0.01, gazeOffset: [0, 0.04], wavyMouth: true,
    },
  },
  {
    id: 'dizzy',
    label: 'Xây xẩm chóng mặt',
    silhouetteHint: 'dizzy_spiral_eyes',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.16, browYR: -0.10, browAngleL: 14, browAngleR: -14,
      lidOpen: 0.92, pupilMul: 0.85, defaultViseme: 'rest', mouthCurve: -0.15, mouthOffsetX: 0.018,
      headTiltDeg: 11, leanDelta: 0.03, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0.007, gazeOffset: [0, 0], wavyMouth: true,
      spiralEyes: true, blushBoost: 0.3,
    },
  },
  {
    id: 'laugh',
    label: 'Cười hả hê',
    silhouetteHint: 'laughing_wide_smile',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.30, browYR: 0.30, browAngleL: 6, browAngleR: 6,
      lidOpen: 0.34, pupilMul: 1.0, defaultViseme: 'AH', mouthCurve: 0.85, mouthOffsetX: 0,
      headTiltDeg: 7, leanDelta: -0.02, cheekLift: 0.7,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
      blushBoost: 0.55,
    },
  },
  {
    id: 'love',
    label: 'Yêu thích (Mắt tim)',
    silhouetteHint: 'heart_eyes_love',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.25, browYR: 0.25, browAngleL: 8, browAngleR: 8,
      lidOpen: 0.95, pupilMul: 1.0, defaultViseme: 'IH', mouthCurve: 0.78, mouthOffsetX: 0,
      headTiltDeg: 8, leanDelta: -0.01, cheekLift: 0.6,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
      heartEyes: true, blushBoost: 0.85,
    },
  },
  {
    id: 'shy',
    label: 'Ngại ngùng đỏ mặt',
    silhouetteHint: 'shy_blush_glance',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.10, browYR: 0.10, browAngleL: 12, browAngleR: 12,
      lidOpen: 0.72, pupilMul: 1.05, defaultViseme: 'rest', mouthCurve: 0.35, mouthOffsetX: 0.014,
      headTiltDeg: -7, leanDelta: 0.02, cheekLift: 0.4,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [-0.22, -0.08], wavyMouth: false,
      blushBoost: 0.92,
    },
  },
  {
    id: 'sleepy',
    label: 'Buồn ngủ',
    silhouetteHint: 'sleepy_half_closed',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: -0.10, browYR: -0.10, browAngleL: 10, browAngleR: 10,
      lidOpen: 0.36, pupilMul: 0.95, defaultViseme: 'UW', mouthCurve: -0.10, mouthOffsetX: 0,
      headTiltDeg: -9, leanDelta: 0.05, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, -0.18], wavyMouth: false,
    },
  },
  {
    id: 'smug',
    label: 'Tự đắc',
    silhouetteHint: 'asymmetric_smirk',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.30, browYR: -0.10, browAngleL: -6, browAngleR: -12,
      lidOpen: 0.55, pupilMul: 1.0, defaultViseme: 'rest', mouthCurve: 0.55, mouthOffsetX: 0.038,
      headTiltDeg: -5, leanDelta: -0.02, cheekLift: 0.25,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0.06, 0], wavyMouth: false,
    },
  },
  {
    id: 'thinking',
    label: 'Suy ngẫm',
    silhouetteHint: 'side_gaze_ponder',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.14, browYR: -0.04, browAngleL: 10, browAngleR: -4,
      lidOpen: 0.70, pupilMul: 1.0, defaultViseme: 'rest', mouthCurve: -0.15, mouthOffsetX: -0.032,
      headTiltDeg: 6, leanDelta: 0.01, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0.25, 0.30], wavyMouth: false,
    },
  },
  {
    id: 'angry_fire',
    label: 'Bốc lửa (Mắt cháy)',
    silhouetteHint: 'fire_eyes_rage',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: -0.26, browYR: -0.26, browAngleL: -26, browAngleR: -26,
      lidOpen: 0.92, pupilMul: 0.85, defaultViseme: 'AH', mouthCurve: -0.65, mouthOffsetX: 0,
      headTiltDeg: 0, leanDelta: 0.04, cheekLift: 0,
      angrySkinTintRatio: 0.42, angrySkinHex: '#dc2626', trembleAmp: 0.012, gazeOffset: [0, 0], wavyMouth: false,
      fireEyes: true,
    },
  },
  {
    id: 'target_lock',
    label: 'Khóa mục tiêu (Target)',
    silhouetteHint: 'target_crosshair_eyes',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: -0.14, browYR: -0.14, browAngleL: -16, browAngleR: -16,
      lidOpen: 1.0, pupilMul: 0.72, defaultViseme: 'EH', mouthCurve: -0.22, mouthOffsetX: 0,
      headTiltDeg: -3, leanDelta: 0.03, cheekLift: 0,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0.004, gazeOffset: [0, 0], wavyMouth: false,
      targetEyes: true,
    },
  },
  {
    id: 'cool_shades',
    label: 'Ngầu lòi (Kính râm)',
    silhouetteHint: 'cool_shades_smirk',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'expression', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression },
    params: {
      browYL: 0.16, browYR: -0.06, browAngleL: -4, browAngleR: -10,
      lidOpen: 0.65, pupilMul: 1.0, defaultViseme: 'IH', mouthCurve: 0.68, mouthOffsetX: 0.035,
      headTiltDeg: -6, leanDelta: -0.02, cheekLift: 0.2,
      angrySkinTintRatio: 0, angrySkinHex: '#7b3fe4', trembleAmp: 0, gazeOffset: [0, 0], wavyMouth: false,
      coolShades: true,
    },
  },
];

export const EXPRESSIONS_REGISTRY = createStrictRegistry<CharacterExpressionId, ExpressionRecord>(
  'expression',
  RECORDS
);
