import { TIMING, type EasingName } from '../../tokens/timing';

export interface FastActionWindow {
  startFrame: number;
  endFrame: number;
}

/**
 * Quantizes a frame number to stepped "on twos" animation:
 * quantizeFrame(f, 2) => f - (f % 2), guaranteeing pose(2k) === pose(2k + 1).
 */
export function quantizeFrame(frame: number, step: number = TIMING.step): number {
  const safeStep = Math.max(1, Math.floor(step));
  const f = Math.max(0, Math.floor(frame));
  return f - (f % safeStep);
}

/**
 * Resolves the deterministic sample frame for an Actor3D + held prop.
 * Runs "on twos" by default, allowing bounded "on ones" windows for fast_action beats.
 */
export function resolveActorSampleFrame(
  frame: number,
  options?: {
    enabled?: boolean;
    step?: number;
    fastWindows?: readonly FastActionWindow[];
  }
): number {
  if (options?.enabled === false) {
    return Math.max(0, Math.floor(frame));
  }
  const f = Math.max(0, Math.floor(frame));
  if (options?.fastWindows) {
    for (const win of options.fastWindows) {
      if (f >= win.startFrame && f <= win.endFrame) {
        return f;
      }
    }
  }
  return quantizeFrame(f, options?.step ?? TIMING.step);
}

/**
 * Deterministic follow-through sample frame (staggered behind quantized pose).
 */
export function computeFollowThroughFrame(
  frame: number,
  stagger: number = TIMING.followThroughStagger,
  step: number = TIMING.step
): number {
  const q = quantizeFrame(frame, step);
  return Math.max(0, q - stagger * step);
}

export function applyEasingCurve(t: number, easing: EasingName): number {
  const u = Math.max(0, Math.min(1, t));
  if (easing === 'easeInOutCubic') {
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }
  if (easing === 'easeOutQuart') {
    return 1 - Math.pow(1 - u, 4);
  }
  if (easing === 'easeOutBack') {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  }
  return u;
}

/**
 * Validates G20 fast_action window share budget (<= 15% of shot, <= 8 frames each).
 */
export function checkFastActionBudget(
  shotTotalFrames: number,
  windows: readonly FastActionWindow[]
): { valid: boolean; share: number; maxWindowFrames: number } {
  let totalFast = 0;
  let maxWin = 0;
  for (const w of windows) {
    const len = Math.max(0, w.endFrame - w.startFrame + 1);
    totalFast += len;
    maxWin = Math.max(maxWin, len);
  }
  const share = shotTotalFrames > 0 ? totalFast / shotTotalFrames : 0;
  return {
    valid:
      maxWin <= TIMING.fastAction.maxWindowFrames &&
      share <= TIMING.fastAction.maxShareOfShot,
    share,
    maxWindowFrames: maxWin,
  };
}
