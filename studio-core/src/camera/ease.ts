/**
 * K6 — PURE EASING CURVES (NO OVERSHOOT, ZERO-SLOPE ENDPOINTS)
 */
import type { CameraEaseType } from './ShotSpec';

export function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

export function evaluateEase(type: CameraEaseType, tRaw: number): number {
  const t = clamp01(tRaw);
  switch (type) {
    case 'linear':
      return t;
    case 'inOutCubic':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'outCubic':
      return 1 - Math.pow(1 - t, 3);
    case 'inCubic':
      return t * t * t;
    case 'inOutSine':
      return -(Math.cos(Math.PI * t) - 1) / 2;
  }
}

/**
 * Peak 1st-derivative factor of each easing curve (used to bound move amplitudes
 * strictly below K6 velocity ceilings).
 * Note: `inOutCubic` = 4t^3 for t<0.5 => derivative = 12t^2 => peak = 3.0 at t=0.5!
 */
export function peakEaseVelocityFactor(type: CameraEaseType): number {
  switch (type) {
    case 'linear':
      return 1.0;
    case 'inOutCubic':
      return 3.0;
    case 'outCubic':
      return 3.0;
    case 'inCubic':
      return 3.0;
    case 'inOutSine':
      return Math.PI * 0.5;
  }
}
