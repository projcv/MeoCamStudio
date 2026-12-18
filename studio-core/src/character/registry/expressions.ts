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
];

export const EXPRESSIONS_REGISTRY = createStrictRegistry<CharacterExpressionId, ExpressionRecord>(
  'expression',
  RECORDS
);
