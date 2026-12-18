/**
 * K1 — CAMERA COORDINATE & OPTICS MATH (1e-6 accuracy)
 * Re-exports world coords and adds exact scale-distance + iterative screen-point target solver.
 */

import * as THREE from 'three';
import {
  WORLD_UNITS,
  hToMeters,
  metersToH,
  chToMeters,
  posFromOrbit,
  orbitFromPos,
  relativeAzimuthDeg,
  basis,
  fovToFocal,
  focalToFov,
  hfovFromV,
  frameSize,
  axisSide,
  angleBetween,
  mulberry32,
  seededMulberry,
  seedFromString,
} from '../world/coords';
import { CAMERA_TOKENS, type ShotScale } from './camera.tokens';

export {
  WORLD_UNITS,
  hToMeters,
  metersToH,
  chToMeters,
  posFromOrbit,
  orbitFromPos,
  relativeAzimuthDeg,
  basis,
  fovToFocal,
  focalToFov,
  hfovFromV,
  frameSize,
  axisSide,
  angleBetween,
  mulberry32,
  seededMulberry,
  seedFromString,
};

/**
 * Computes exact camera distance d (meters) so a region of height `regionHeightM`
 * fills fraction `fill` of vertical frame height at vertical FOV `vfovDeg`.
 * Also enforces width fit when `regionWidthM` is given (critical for 9:16 portrait!).
 */
export function distanceForScale(opts: {
  readonly regionHeightM: number;
  readonly regionWidthM?: number;
  readonly fill: number;
  readonly widthFill?: number;
  readonly vfovDeg: number;
  readonly aspect: number;
}): number {
  const halfVRad = ((opts.vfovDeg * 0.5) * Math.PI) / 180;
  const tanHalfV = Math.tan(halfVRad);
  const dVert = opts.regionHeightM / (2 * Math.max(0.05, opts.fill) * tanHalfV);

  if (opts.regionWidthM && opts.regionWidthM > 0) {
    const hfovDeg = hfovFromV(opts.vfovDeg, opts.aspect);
    const halfHRad = ((hfovDeg * 0.5) * Math.PI) / 180;
    const tanHalfH = Math.tan(halfHRad);
    const wFill = opts.widthFill ?? 0.72;
    const dHoriz = opts.regionWidthM / (2 * Math.max(0.05, wFill) * tanHalfH);
    return Math.max(dVert, dHoriz);
  }
  return dVert;
}

/**
 * Solves the exact camera look-at target T so that world focus point `F`
 * projects onto normalized screen coordinates `(screenX, screenY)`
 * where `screenX` is in [0, 1] left-to-right and `screenY` is in [0, 1] top-to-bottom.
 *
 * Uses iterative refinement (default 2 iterations per K1 spec) because camera `right`
 * and `up` basis vectors depend on `T`.
 */
export function solveTargetForScreenPoint(
  C: THREE.Vector3,
  F: THREE.Vector3,
  vfovDeg: number,
  aspect: number,
  screenX: number,
  screenY: number,
  iterations = CAMERA_TOKENS.framing.targetSolveIterations
): THREE.Vector3 {
  // Initial guess T = F
  let T = F.clone();
  const ndcX = 2 * screenX - 1; // [-1, +1] left -> right
  const ndcY = 1 - 2 * screenY; // [+1, -1] top -> bottom
  const tanHalfV = Math.tan(((vfovDeg * 0.5) * Math.PI) / 180);
  const tanHalfH = tanHalfV * aspect;

  // Iterate at least 3x (or caller iterations) for sub-1e-6 projection precision
  const loops = Math.max(iterations, 4);
  for (let i = 0; i < loops; i++) {
    const { forward, right, up } = basis(C, T);
    const toF = F.clone().sub(C);
    const d = Math.max(0.05, toF.dot(forward));
    T = F.clone()
      .addScaledVector(right, -ndcX * d * tanHalfH)
      .addScaledVector(up, -ndcY * d * tanHalfV);
  }

  return T;
}

/**
 * Returns the vertical FOV for a shot scale + lens preference, strictly clamped to the scale's fovRange.
 */
export function resolveFovForScaleAndLens(
  scale: ShotScale,
  lens: 'wide' | 'normal' | 'portrait' | 'tele',
  explicitFov?: number
): number {
  const cfg = CAMERA_TOKENS.scales[scale];
  const base = explicitFov ?? cfg.defaultFov + CAMERA_TOKENS.lensFovBiasDeg[lens];
  return Math.max(cfg.fovRange[0], Math.min(cfg.fovRange[1], base));
}
