import * as THREE from 'three';
import { FACE_TOKENS, type ExpressionId } from '../../tokens/face';
import { SCALE } from '../../tokens/scale';
import { TIMING } from '../../tokens/timing';
import type { ActionType } from '../../tokens/tokens';
import { seededRandom } from '../random';
import { quantizeFrame } from '../style/quantize';

export interface ActingModifiers {
  squashScale: THREE.Vector3;
  movingHoldPelvisOffsetX: number;
  movingHoldBreathScaleY: number;
  movingHoldHeadDriftY: number;
  moodPosturePitchRad: number;
  moodShoulderDrop: number;
  followThroughScarfSwing: number;
  followThroughEarBounce: number;
}

/**
 * Volume-preserving Squash & Stretch (Section 5.5):
 * sx = sz = 1 / sqrt(sy), clamped strictly to [1 - 0.18, 1 + 0.18].
 */
export function computeVolumePreservingSquash(rawSy: number): THREE.Vector3 {
  const sy = THREE.MathUtils.clamp(rawSy, 1 - TIMING.squash.max, 1 + TIMING.squash.max);
  const xz = 1 / Math.sqrt(sy);
  return new THREE.Vector3(xz, sy, xz);
}

/**
 * Deterministic Acting Layer (Section 5.5):
 * - Moving Hold (breathing + subtle hip weight shift + head drift so character never freezes)
 * - Squash & stretch on jumps, bounces, and steps
 * - Mood-driven posture tilt
 * - Staggered follow-through for scarf tail & ears (samples frame - stagger on twos)
 */
export function evaluateActingModifiers(params: {
  frame: number;
  fps: number;
  characterId: string;
  action: ActionType;
  expression: ExpressionId;
  posture: 'upright' | 'stooped' | 'proud' | 'relaxed';
}): ActingModifiers {
  const qFrame = quantizeFrame(params.frame, TIMING.step);
  const lagFrame = Math.max(0, qFrame - TIMING.followThroughStagger * TIMING.step);
  const phaseOffset = seededRandom(`acting:${params.characterId}`)() * Math.PI * 2;

  // Moving hold breathing & weight shift
  const breathWave = Math.sin(
    (qFrame / TIMING.movingHold.breathCycleFrames) * Math.PI * 2 + phaseOffset
  );
  const weightWave = Math.sin(
    (qFrame / TIMING.movingHold.weightShiftCycleFrames) * Math.PI * 2 + phaseOffset * 0.7
  );
  const headDrift =
    Math.sin((qFrame / 72) * Math.PI * 2 + phaseOffset * 1.3) * TIMING.movingHold.headDriftAmpRad;

  const exprPreset = FACE_TOKENS.expressions[params.expression] ?? FACE_TOKENS.expressions.neutral;
  const speedMul = exprPreset.motionSpeedMul ?? 1.0;

  // Squash & stretch driven by energetic actions
  let sy = 1.0 + breathWave * TIMING.movingHold.breathScaleAmp;
  if (params.action === 'shock_jump' || params.action === 'jump') {
    const cycle = Math.max(20, Math.round(params.fps * 1.1));
    const u = (qFrame % cycle) / cycle;
    if (u < 0.18) sy = 0.85; // anticipation squash
    else if (u < 0.45) sy = 1.14; // jump stretch
    else if (u < 0.62) sy = 0.88; // landing squash
  } else if (
    params.action === 'laugh_bounce' ||
    params.action === 'laugh' ||
    params.action === 'celebrate' ||
    params.action === 'dance'
  ) {
    const bounce = Math.sin((qFrame / params.fps) * 6.5 * speedMul);
    sy = 1.0 + bounce * 0.1;
  } else if (
    params.action === 'walk' ||
    params.action === 'run' ||
    params.action === 'walk_back' ||
    params.action === 'carry'
  ) {
    const stepFreq = params.action === 'run' ? 9.2 : 5.4;
    const stepPulse = Math.cos((qFrame / params.fps) * stepFreq * speedMul * 2);
    sy = 1.0 + stepPulse * (params.action === 'run' ? 0.065 : 0.035);
  }

  const basePostureDeg =
    params.posture === 'stooped'
      ? 10
      : params.posture === 'proud'
        ? -4
        : params.posture === 'relaxed'
          ? 3
          : 0;

  // Deterministic follow-through lag wave for scarf & ears
  const lagWave = Math.sin((lagFrame / params.fps) * 4.6 * speedMul + phaseOffset);
  const energeticMul =
    params.action === 'walk' ||
    params.action === 'run' ||
    params.action === 'jump' ||
    params.action === 'dance' ||
    params.action === 'celebrate' ||
    params.action === 'shock_jump' ||
    params.action === 'laugh_bounce'
      ? 1.0
      : 0.28;

  return {
    squashScale: computeVolumePreservingSquash(sy),
    movingHoldPelvisOffsetX:
      weightWave * TIMING.movingHold.weightShiftAmpCH * SCALE.chInWorldUnits,
    movingHoldBreathScaleY: 1 + breathWave * TIMING.movingHold.breathScaleAmp,
    movingHoldHeadDriftY: headDrift,
    moodPosturePitchRad: THREE.MathUtils.degToRad(basePostureDeg + exprPreset.posturePitchDeg),
    moodShoulderDrop: exprPreset.shoulderDrop,
    followThroughScarfSwing: lagWave * 0.28 * energeticMul,
    followThroughEarBounce: lagWave * 0.14 * energeticMul,
  };
}
