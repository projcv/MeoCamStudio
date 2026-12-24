/**
 * Puppet Expression Table (P2-1)
 * Single source of truth mapping all 24 ExpressionId values from
 * studio-core/src/registry/enums.ts to deterministic Canvas2D FaceParams,
 * plus an explicit mapping for the 17-id workshop list in CharacterSpec.ts
 * so neither list can drift.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { EXPRESSION_IDS as ENUM_EXPRESSION_IDS } from '../../../studio-core/src/registry/enums';
import {
  EXPRESSION_IDS as WORKSHOP_EXPRESSION_IDS,
  type CharacterExpressionId,
} from '../../../studio-core/src/character/spec/CharacterSpec';
import type { ExpressionId } from '../types';

export type EyeMode =
  | 'normal'
  | 'happy_arc'
  | 'heart'
  | 'spiral'
  | 'fire'
  | 'target_lock'
  | 'cool_shades'
  | 'squeeze_x';

export type MouthStyle =
  | 'curve'
  | 'open'
  | 'wavy'
  | 'grit_teeth'
  | 'teeth_grin'
  | 'small_o';

export interface FaceParams {
  readonly eyeOpen: number;
  readonly eyeScale: number;
  readonly pupilScale: number;
  readonly lidCover: number;
  readonly eyeMode: EyeMode;
  readonly eyeAsym?: boolean;
  readonly browOffsetY: number;
  readonly browTilt: number;
  readonly browArch: number;
  readonly browAsym?: boolean;
  readonly mouthCurve: number;
  readonly mouthOpen: number;
  readonly mouthStyle?: MouthStyle;
  readonly mouthSkew?: number;
  readonly blushAlpha: number;
  readonly blushColor: string;
  readonly blushHatch?: boolean;
  readonly tearStreams: boolean;
  readonly flameAura: boolean;
  readonly sweatDrop?: boolean;
  readonly eyeBags?: boolean;
  readonly foreheadShadow?: boolean;
  readonly angerVein?: boolean;
  readonly lookBiasX?: number;
  readonly lookBiasY?: number;
}

/**
 * Exhaustive 24-expression table keyed strictly by ExpressionId.
 * Every expression is visually distinct by design (>= 1% face pixel diff pairwise).
 */
export const EXPRESSION_TABLE: Readonly<Record<ExpressionId, FaceParams>> = {
  neutral: {
    eyeOpen: 1.0,
    eyeScale: 1.0,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: 0,
    browTilt: 0,
    browArch: 0.1,
    mouthCurve: 0.08,
    mouthOpen: 0,
    mouthStyle: 'curve',
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
  },
  happy: {
    eyeOpen: 1.05,
    eyeScale: 1.08,
    pupilScale: 1.15,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: -0.35,
    browTilt: -0.15,
    browArch: 0.65,
    mouthCurve: 0.92,
    mouthOpen: 0,
    mouthStyle: 'curve',
    blushAlpha: 0.42,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
  },
  laugh: {
    eyeOpen: 1.0,
    eyeScale: 1.12,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'happy_arc',
    browOffsetY: -0.55,
    browTilt: -0.2,
    browArch: 0.85,
    mouthCurve: 1.0,
    mouthOpen: 0.92,
    mouthStyle: 'open',
    blushAlpha: 0.55,
    blushColor: '#f43f5e',
    tearStreams: false,
    flameAura: false,
  },
  sad: {
    eyeOpen: 0.86,
    eyeScale: 0.96,
    pupilScale: 1.1,
    lidCover: 0.24,
    eyeMode: 'normal',
    browOffsetY: 0.12,
    browTilt: -0.78,
    browArch: -0.2,
    mouthCurve: -0.78,
    mouthOpen: 0,
    mouthStyle: 'curve',
    blushAlpha: 0.22,
    blushColor: '#93c5fd',
    tearStreams: false,
    flameAura: false,
    lookBiasY: 0.45,
  },
  crying: {
    eyeOpen: 0.95,
    eyeScale: 1.05,
    pupilScale: 0.85,
    lidCover: 0,
    eyeMode: 'squeeze_x',
    browOffsetY: -0.1,
    browTilt: -0.95,
    browArch: -0.3,
    mouthCurve: -0.85,
    mouthOpen: 0.84,
    mouthStyle: 'open',
    blushAlpha: 0.45,
    blushColor: '#fb7185',
    tearStreams: true,
    flameAura: false,
  },
  angry: {
    eyeOpen: 0.9,
    eyeScale: 1.04,
    pupilScale: 0.85,
    lidCover: 0.28,
    eyeMode: 'normal',
    browOffsetY: 0.42,
    browTilt: 0.96,
    browArch: -0.35,
    mouthCurve: -0.82,
    mouthOpen: 0.55,
    mouthStyle: 'grit_teeth',
    blushAlpha: 0.48,
    blushColor: '#ef4444',
    tearStreams: false,
    flameAura: false,
    angerVein: true,
  },
  surprised: {
    eyeOpen: 1.24,
    eyeScale: 1.28,
    pupilScale: 0.62,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: -0.88,
    browTilt: 0,
    browArch: 0.95,
    mouthCurve: 0,
    mouthOpen: 0.48,
    mouthStyle: 'small_o',
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
  },
  shocked: {
    eyeOpen: 1.32,
    eyeScale: 1.4,
    pupilScale: 0.36,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: -1.0,
    browTilt: -0.35,
    browArch: 1.0,
    mouthCurve: -0.3,
    mouthOpen: 0.96,
    mouthStyle: 'open',
    blushAlpha: 0,
    blushColor: '#93c5fd',
    tearStreams: false,
    flameAura: false,
    foreheadShadow: true,
  },
  scared: {
    eyeOpen: 1.2,
    eyeScale: 1.24,
    pupilScale: 0.48,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: -0.65,
    browTilt: -0.92,
    browArch: 0.4,
    mouthCurve: -0.6,
    mouthOpen: 0.58,
    mouthStyle: 'wavy',
    blushAlpha: 0.28,
    blushColor: '#93c5fd',
    tearStreams: false,
    flameAura: false,
    sweatDrop: true,
    foreheadShadow: true,
  },
  thinking: {
    eyeOpen: 0.94,
    eyeScale: 0.98,
    pupilScale: 0.95,
    lidCover: 0.16,
    eyeMode: 'normal',
    browOffsetY: -0.15,
    browTilt: 0.35,
    browArch: 0.3,
    browAsym: true,
    mouthCurve: -0.18,
    mouthOpen: 0,
    mouthStyle: 'curve',
    mouthSkew: -0.9,
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
    lookBiasX: 0.78,
    lookBiasY: -0.58,
  },
  smug: {
    eyeOpen: 0.85,
    eyeScale: 1.0,
    pupilScale: 1.0,
    lidCover: 0.46,
    eyeMode: 'normal',
    browOffsetY: -0.1,
    browTilt: 0.38,
    browArch: 0.45,
    browAsym: true,
    mouthCurve: 0.78,
    mouthOpen: 0,
    mouthStyle: 'curve',
    mouthSkew: 1.0,
    blushAlpha: 0.18,
    blushColor: '#fb923c',
    tearStreams: false,
    flameAura: false,
    lookBiasX: 0.45,
  },
  suspicious: {
    eyeOpen: 0.72,
    eyeScale: 1.02,
    pupilScale: 0.82,
    lidCover: 0.58,
    eyeMode: 'normal',
    browOffsetY: 0.52,
    browTilt: 0.52,
    browArch: -0.3,
    mouthCurve: -0.35,
    mouthOpen: 0,
    mouthStyle: 'curve',
    mouthSkew: -0.5,
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
    lookBiasX: -0.82,
  },
  embarrassed: {
    eyeOpen: 1.04,
    eyeScale: 1.06,
    pupilScale: 1.12,
    lidCover: 0,
    eyeMode: 'normal',
    browOffsetY: -0.28,
    browTilt: -0.65,
    browArch: 0.5,
    mouthCurve: -0.15,
    mouthOpen: 0,
    mouthStyle: 'wavy',
    blushAlpha: 0.72,
    blushColor: '#fb7185',
    blushHatch: true,
    tearStreams: false,
    flameAura: false,
    sweatDrop: true,
    lookBiasX: -0.45,
    lookBiasY: 0.3,
  },
  confused: {
    eyeOpen: 1.08,
    eyeScale: 1.08,
    pupilScale: 0.86,
    lidCover: 0,
    eyeMode: 'normal',
    eyeAsym: true,
    browOffsetY: -0.2,
    browTilt: -0.55,
    browArch: 0.55,
    browAsym: true,
    mouthCurve: -0.25,
    mouthOpen: 0,
    mouthStyle: 'wavy',
    mouthSkew: 0.7,
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
  },
  suffering: {
    eyeOpen: 0.9,
    eyeScale: 1.05,
    pupilScale: 0.9,
    lidCover: 0,
    eyeMode: 'squeeze_x',
    browOffsetY: 0.35,
    browTilt: -0.88,
    browArch: -0.4,
    mouthCurve: -0.7,
    mouthOpen: 0.45,
    mouthStyle: 'grit_teeth',
    blushAlpha: 0.35,
    blushColor: '#818cf8',
    tearStreams: false,
    flameAura: false,
    sweatDrop: true,
    foreheadShadow: true,
  },
  confident: {
    eyeOpen: 1.06,
    eyeScale: 1.1,
    pupilScale: 1.08,
    lidCover: 0.12,
    eyeMode: 'normal',
    browOffsetY: -0.28,
    browTilt: 0.48,
    browArch: 0.4,
    mouthCurve: 0.88,
    mouthOpen: 0.52,
    mouthStyle: 'teeth_grin',
    blushAlpha: 0.25,
    blushColor: '#fb923c',
    tearStreams: false,
    flameAura: false,
  },
  proud: {
    eyeOpen: 1.0,
    eyeScale: 1.1,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'happy_arc',
    browOffsetY: -0.62,
    browTilt: 0.28,
    browArch: 0.8,
    mouthCurve: 0.95,
    mouthOpen: 0,
    mouthStyle: 'curve',
    blushAlpha: 0.52,
    blushColor: '#fdba74',
    tearStreams: false,
    flameAura: false,
  },
  tired: {
    eyeOpen: 0.72,
    eyeScale: 0.96,
    pupilScale: 0.92,
    lidCover: 0.54,
    eyeMode: 'normal',
    browOffsetY: 0.32,
    browTilt: -0.52,
    browArch: -0.25,
    mouthCurve: -0.45,
    mouthOpen: 0.36,
    mouthStyle: 'open',
    blushAlpha: 0,
    blushColor: '#94a3b8',
    tearStreams: false,
    flameAura: false,
    eyeBags: true,
  },
  sleepy: {
    eyeOpen: 0.1,
    eyeScale: 0.95,
    pupilScale: 0.9,
    lidCover: 0.8,
    eyeMode: 'normal',
    browOffsetY: 0.45,
    browTilt: -0.35,
    browArch: -0.1,
    mouthCurve: 0,
    mouthOpen: 0.32,
    mouthStyle: 'small_o',
    blushAlpha: 0.34,
    blushColor: '#a5b4fc',
    tearStreams: false,
    flameAura: false,
    eyeBags: true,
  },
  dizzy: {
    eyeOpen: 1.12,
    eyeScale: 1.18,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'spiral',
    browOffsetY: -0.25,
    browTilt: -0.5,
    browArch: 0.4,
    browAsym: true,
    mouthCurve: -0.2,
    mouthOpen: 0.42,
    mouthStyle: 'wavy',
    blushAlpha: 0.36,
    blushColor: '#a3e635',
    tearStreams: false,
    flameAura: false,
  },
  love: {
    eyeOpen: 1.12,
    eyeScale: 1.24,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'heart',
    browOffsetY: -0.45,
    browTilt: -0.2,
    browArch: 0.75,
    mouthCurve: 0.96,
    mouthOpen: 0.38,
    mouthStyle: 'open',
    blushAlpha: 0.68,
    blushColor: '#f472b6',
    tearStreams: false,
    flameAura: false,
  },
  angry_fire: {
    eyeOpen: 1.14,
    eyeScale: 1.18,
    pupilScale: 0.95,
    lidCover: 0,
    eyeMode: 'fire',
    browOffsetY: 0.48,
    browTilt: 1.0,
    browArch: -0.4,
    mouthCurve: -0.85,
    mouthOpen: 0.88,
    mouthStyle: 'open',
    blushAlpha: 0.56,
    blushColor: '#f97316',
    tearStreams: false,
    flameAura: true,
  },
  target_lock: {
    eyeOpen: 1.18,
    eyeScale: 1.24,
    pupilScale: 0.7,
    lidCover: 0,
    eyeMode: 'target_lock',
    browOffsetY: 0.35,
    browTilt: 0.85,
    browArch: -0.25,
    mouthCurve: -0.22,
    mouthOpen: 0,
    mouthStyle: 'curve',
    blushAlpha: 0,
    blushColor: '#ef4444',
    tearStreams: false,
    flameAura: false,
  },
  cool_shades: {
    eyeOpen: 1.0,
    eyeScale: 1.1,
    pupilScale: 1.0,
    lidCover: 0,
    eyeMode: 'cool_shades',
    browOffsetY: -0.58,
    browTilt: 0.25,
    browArch: 0.5,
    browAsym: true,
    mouthCurve: 0.85,
    mouthOpen: 0,
    mouthStyle: 'teeth_grin',
    mouthSkew: 0.65,
    blushAlpha: 0,
    blushColor: '#fb7185',
    tearStreams: false,
    flameAura: false,
  },
};

/**
 * Explicit alias map for the 17-id workshop expression list in CharacterSpec.ts
 * onto the canonical 24-id EXPRESSION_TABLE so neither list can drift.
 */
export const WORKSHOP_EXPRESSION_ALIASES: Readonly<Record<CharacterExpressionId, ExpressionId>> = {
  neutral: 'neutral',
  happy: 'happy',
  sad: 'sad',
  crying: 'crying',
  angry: 'angry',
  surprised: 'surprised',
  scared: 'scared',
  dizzy: 'dizzy',
  laugh: 'laugh',
  love: 'love',
  shy: 'embarrassed',
  sleepy: 'sleepy',
  smug: 'smug',
  thinking: 'thinking',
  angry_fire: 'angry_fire',
  target_lock: 'target_lock',
  cool_shades: 'cool_shades',
};

export const ALL_EXPRESSION_IDS: readonly ExpressionId[] = ENUM_EXPRESSION_IDS;
export const ALL_WORKSHOP_EXPRESSION_IDS: readonly CharacterExpressionId[] = WORKSHOP_EXPRESSION_IDS;

/** Resolves either a canonical 24-id ExpressionId or a 17-id CharacterExpressionId strictly. */
export function resolveExpressionId(id: string): ExpressionId {
  if (id in EXPRESSION_TABLE) {
    return id as ExpressionId;
  }
  if (id in WORKSHOP_EXPRESSION_ALIASES) {
    return WORKSHOP_EXPRESSION_ALIASES[id as CharacterExpressionId];
  }
  throw new Error(`Unknown puppet expression "${id}"`);
}

export function getExpressionParams(expression: ExpressionId | CharacterExpressionId): FaceParams {
  const resolved = resolveExpressionId(expression);
  return EXPRESSION_TABLE[resolved];
}
