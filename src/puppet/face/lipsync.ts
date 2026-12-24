/**
 * Puppet Lip-Sync & Deterministic Blink (P2-2)
 * Drives all 9 visemes (rest, MBP, AH, EH, IH, OH, UW, FV, LTH) directly from
 * evaluateLipSyncAtTime, and computes deterministic blink purely from (seed, t).
 * MUST NOT import React or use non-deterministic APIs.
 */

import type { Timings } from '../../../studio-core/src/schemas';
import {
  evaluateLipSyncAtTime,
  type LipSyncSample,
  type TtsAudioMap,
} from '../../studio/lipSync';
import type { ExpressionId, FaceState, VisemeId } from '../types';
import { resolveExpressionId } from './expressions';

export const ALL_VISEME_IDS: readonly VisemeId[] = [
  'rest',
  'MBP',
  'AH',
  'EH',
  'IH',
  'OH',
  'UW',
  'FV',
  'LTH',
] as const;

function hashUint32(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

export function seedToInt(seed: number | string): number {
  if (typeof seed === 'number') {
    return hashUint32(Math.floor(seed * 1000));
  }
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return hashUint32(h);
}

/**
 * Pure closed-form deterministic blink evaluator in [0, 1] (0 = open, 1 = closed).
 * Uses per-cycle hashed blink timing so characters never blink in robotic lockstep,
 * while guaranteeing exact reproducibility for any direct seek to time t.
 */
export function evaluateBlink(seed: number | string, t: number): number {
  if (!Number.isFinite(t) || t < 0) return 0;
  const baseSeed = seedToInt(seed);
  const slotSec = 3.4;
  const cycleIndex = Math.floor(t / slotSec);
  const localT = t - cycleIndex * slotSec;

  const h = hashUint32(baseSeed ^ Math.imul(cycleIndex + 1, 2654435761));
  // Place blink center strictly inside [0.75, 2.75] of each 3.4s slot
  const blinkCenter = 0.75 + ((h & 0xffff) / 0xffff) * 2.0;
  const blinkHalfDur = 0.085; // 170ms full blink

  const dist = Math.abs(localT - blinkCenter);
  if (dist >= blinkHalfDur) {
    // Occasional deterministic double-blink (~20% of cycles)
    const doDouble = ((h >>> 16) % 5) === 0;
    if (doDouble) {
      const dist2 = Math.abs(localT - (blinkCenter + 0.24));
      if (dist2 < blinkHalfDur) {
        const u2 = 1 - dist2 / blinkHalfDur;
        return u2 * u2 * (3 - 2 * u2);
      }
    }
    return 0;
  }
  const u = 1 - dist / blinkHalfDur;
  return u * u * (3 - 2 * u);
}

export interface EvaluateFaceInput {
  readonly seed: number | string;
  readonly t: number;
  readonly expression: ExpressionId | string;
  readonly isSpeaker: boolean;
  readonly timings?: Timings | null;
  readonly baseOffsetSec?: number;
  readonly ttsAudioMap?: TtsAudioMap;
  readonly lookX?: number;
  readonly lookY?: number;
}

export interface EvaluatedPuppetFace {
  readonly face: FaceState;
  readonly lipSync: LipSyncSample;
}

/**
 * Evaluates full puppet FaceState at exact time t (seconds).
 * Pure function of inputs — identical result whether reached sequentially or via direct seek.
 */
export function evaluatePuppetFace(input: EvaluateFaceInput): EvaluatedPuppetFace {
  const expression = resolveExpressionId(input.expression);
  const blink = evaluateBlink(input.seed, input.t);

  let lipSync: LipSyncSample = {
    isTalking: false,
    viseme: 'rest',
    mouthOpen: 0,
    activeLineId: null,
    energy: 0,
  };

  if (input.isSpeaker && input.timings) {
    lipSync = evaluateLipSyncAtTime(
      input.t,
      input.timings,
      input.baseOffsetSec ?? 0,
      input.ttsAudioMap
    );
  }

  return {
    face: {
      expression,
      viseme: lipSync.viseme,
      blink,
      lookX: input.lookX ?? 0,
      lookY: input.lookY ?? 0,
    },
    lipSync,
  };
}
