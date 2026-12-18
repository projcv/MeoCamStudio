/**
 * K6 — DETERMINISTIC CAMERA EASING & SETTLE ENVELOPE (Zero overshoot)
 */

export type CameraEaseKind = 'inOutCubic' | 'outCubic' | 'linear';

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  // C2 jerk-limited S-curve (0 velocity & 0 acceleration at t=0 and t=1 -> zero settle jerk spike)
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeLinear(t: number): number {
  return clamp01(t);
}

export function evalCameraEase(t: number, kind: CameraEaseKind): number {
  if (kind === 'linear') return easeLinear(t);
  if (kind === 'outCubic') return easeOutCubic(t);
  return easeInOutCubic(t);
}

/**
 * Evaluates smooth monotonic progress u in [0, 1] for a given frame in [0, durationF - 1],
 * respecting start/end settle frames (default 6 frames each when shot is long enough).
 * Guaranteed zero overshoot (0 <= u <= 1, monotonic non-decreasing).
 */
export function evalMoveProgress(
  frame: number,
  durationF: number,
  settleStart: number,
  settleEnd: number,
  ease: CameraEaseKind
): number {
  if (durationF <= 1) return 0;
  const maxF = durationF - 1;
  const f = Math.max(0, Math.min(maxF, frame));

  // Scale down settle if shot is very short (e.g. 6..10f whip_pan)
  let sStart = settleStart;
  let sEnd = settleEnd;
  if (sStart + sEnd >= maxF) {
    sStart = 0;
    sEnd = 0;
  }

  if (f <= sStart) return 0;
  if (f >= maxF - sEnd) return 1;

  const span = Math.max(1, maxF - sStart - sEnd);
  const raw = (f - sStart) / span;
  return evalCameraEase(raw, ease);
}
