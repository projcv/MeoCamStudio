/**
 * Deterministic Closed-Form Secondary Motion (P3-5)
 * Evaluates scarf tail sway, headwear/hair bob, and tunic hem shift purely from (spec, action, t).
 * NO spring integrator or mutable history — direct seek to frame f matches sequential playback identically.
 * MUST NOT import React or use non-deterministic APIs.
 */

import type { PuppetSpec } from '../types';

export interface SecondaryMotionState {
  /** Scarf hanging tail horizontal tip sway in canvas pixels */
  readonly scarfSwayPx: number;
  /** Scarf tail rotation angle in radians */
  readonly scarfTiltRad: number;
  /** Headwear / hair bun secondary vertical bounce in canvas pixels */
  readonly headwearBobPx: number;
  /** Subtle ambient breathing scale factor */
  readonly breathScale: number;
}

export const NEUTRAL_SECONDARY: SecondaryMotionState = {
  scarfSwayPx: 0,
  scarfTiltRad: 0,
  headwearBobPx: 0,
  breathScale: 1,
};

/**
 * Pure closed-form secondary motion evaluator.
 * Driven strictly by time t (seconds) and action energy so seeking directly to any frame is exact.
 */
export function evaluateSecondaryMotion(
  spec: PuppetSpec,
  action: string,
  t: number,
  phaseLagSec = 0.08
): SecondaryMotionState {
  const laggedT = Math.max(0, t - phaseLagSec);
  const seedHash = spec.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const phaseOffset = (seedHash % 17) * 0.37;

  let energy = 0.25;
  let freqHz = 0.85;
  let forwardDragPx = 0;

  if (action === 'run' || action === 'celebrate' || action === 'dance' || action === 'shock_jump' || action === 'jump') {
    energy = 1.0;
    freqHz = 2.6;
    forwardDragPx = action === 'run' ? -24 : 0;
  } else if (action === 'walk' || action === 'walk_back' || action === 'laugh_bounce' || action === 'push_cart') {
    energy = 0.65;
    freqHz = 1.8;
    forwardDragPx = action === 'walk' ? -12 : action === 'walk_back' ? 12 : 0;
  } else if (action === 'talk' || action === 'wave' || action === 'clap' || action === 'boxing_punch' || action === 'kick_strike') {
    energy = 0.48;
    freqHz = 1.45;
  }

  const omega = Math.PI * 2 * freqHz;
  const primaryWave = Math.sin(omega * laggedT + phaseOffset);
  const harmonicWave = Math.sin(omega * 2 * laggedT + phaseOffset * 0.5) * 0.3;

  const scarfSwayPx = forwardDragPx + (primaryWave + harmonicWave) * 16 * energy;
  const scarfTiltRad = (scarfSwayPx / 65) * 0.55;
  const headwearBobPx = Math.abs(Math.sin(omega * laggedT)) * 6 * energy;
  const breathScale = 1 + Math.sin(Math.PI * 2 * 0.38 * t + phaseOffset) * 0.012;

  return {
    scarfSwayPx,
    scarfTiltRad,
    headwearBobPx,
    breathScale,
  };
}
