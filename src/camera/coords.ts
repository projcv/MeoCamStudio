/**
 * K1 — PURE CAMERA COORDINATE & PROJECTION MATH
 * Implements all exact Section 2.1 & K1 formulas with 1e-6 precision.
 */

import {
  CH_METERS,
  DEG_TO_RAD,
  RAD_TO_DEG,
  focalToFov,
  forwardFromYawDeg,
  fovToFocal,
  frameSize,
  headUnitToMeters,
  hfovFromV,
  normalizeDeg180,
  orbitFromPos,
  posFromOrbit,
  relativeAzimuthDeg,
  vfovFromH,
  type Vec3,
} from '../../studio-core/src/world/coords';
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';

export {
  CH_METERS,
  DEG_TO_RAD,
  RAD_TO_DEG,
  focalToFov,
  forwardFromYawDeg,
  fovToFocal,
  frameSize,
  headUnitToMeters,
  hfovFromV,
  normalizeDeg180,
  orbitFromPos,
  posFromOrbit,
  relativeAzimuthDeg,
  vfovFromH,
  type Vec3,
};

export interface CameraBasis {
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scale3(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function len3(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function dist3(a: Vec3, b: Vec3): number {
  return len3(sub3(a, b));
}

export function norm3(v: Vec3): Vec3 {
  const l = len3(v);
  return l < 1e-12 ? [0, 0, -1] : [v[0] / l, v[1] / l, v[2] / l];
}

/** Right-handed camera basis vectors from camera position C looking at target T */
export function basis(C: Vec3, T: Vec3): CameraBasis {
  const forward = norm3(sub3(T, C));
  const worldUp: Vec3 = Math.abs(forward[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0];
  const right = norm3(cross3(forward, worldUp));
  const up = norm3(cross3(right, forward));
  return { forward, right, up };
}

/**
 * Exact K1 distance from framing fill ratio:
 * d = Hreg / (2 * fill * tan(vfov/2)), where Hreg = (yHigh - yLow) * CH * heightScale
 * For portrait/vertical aspects (aspect < 1), takes max(d_height, d_width) with shoulderWidth = 0.8H.
 */
export function distanceForFraming(params: {
  yLow: number;
  yHigh: number;
  fill: number;
  vfovDeg: number;
  aspect: number;
  heightScale?: number;
  subjectWidthM?: number;
}): number {
  const { yLow, yHigh, fill, vfovDeg, aspect, heightScale = 1.0 } = params;
  const Hreg = Math.max(0.12, (yHigh - yLow) * CH_METERS * heightScale);
  const tanHalfV = Math.tan((vfovDeg * DEG_TO_RAD) * 0.5);
  const dHeight = Hreg / (2 * Math.max(0.08, fill) * tanHalfV);

  if (aspect >= 1.0) return dHeight;

  // Vertical 9:16 framing guard: subject width (~0.8H for torso/full, ~0.58H for head CU/MCU) fits cleanly inside Fw
  const widthH = yLow >= 0.62 ? 0.56 : CAMERA_TOKENS.subjectShoulderWidthH;
  const shoulderW = params.subjectWidthM ?? headUnitToMeters(widthH, heightScale);
  const maxWidthFill = 0.84;
  const tanHalfH = tanHalfV * aspect;
  const dWidth = shoulderW / (2 * maxWidthFill * tanHalfH);
  return Math.max(dHeight, dWidth);
}

/**
 * Exact K1 iterative lookAt target solver (2 iterations) placing world point P at screen coords (sx, sy)
 * where sx in [0,1] left-to-right, sy in [0,1] top-to-bottom:
 * T = P - right*(sx - 0.5)*Fw - up*(0.5 - sy)*Fh
 */
export function solveLookAtTargetForScreenPoint(params: {
  camPos: Vec3;
  pointWorld: Vec3;
  screenX: number;
  screenY: number;
  vfovDeg: number;
  aspect: number;
  iterations?: number;
}): Vec3 {
  const { camPos, pointWorld, screenX, screenY, vfovDeg, aspect, iterations = 2 } = params;
  let T: Vec3 = pointWorld;
  const dToP = dist3(camPos, pointWorld);

  for (let i = 0; i < iterations; i++) {
    const b = basis(camPos, T);
    const depth = Math.max(0.1, dot3(sub3(pointWorld, camPos), b.forward));
    const { Fh, Fw } = frameSize(depth > 0.1 ? depth : dToP, vfovDeg, aspect);
    const offRight = (screenX - 0.5) * Fw;
    const offUp = (0.5 - screenY) * Fh;
    T = sub3(sub3(pointWorld, scale3(b.right, offRight)), scale3(b.up, offUp));
  }
  return T;
}

/** Projects a 3D world point P through camera (C, T, vfovDeg, aspect) into screen coords (sx, sy, depth) */
export function projectWorldPoint(params: {
  point: Vec3;
  camPos: Vec3;
  target: Vec3;
  vfovDeg: number;
  aspect: number;
}): { sx: number; sy: number; depth: number; inFront: boolean } {
  const { point, camPos, target, vfovDeg, aspect } = params;
  const b = basis(camPos, target);
  const rel = sub3(point, camPos);
  const depth = dot3(rel, b.forward);
  if (depth <= 1e-6) {
    return { sx: -1, sy: -1, depth, inFront: false };
  }
  const { Fh, Fw } = frameSize(depth, vfovDeg, aspect);
  const rx = dot3(rel, b.right);
  const ry = dot3(rel, b.up);
  const sx = 0.5 + rx / Fw;
  const sy = 0.5 - ry / Fh;
  return { sx, sy, depth, inFront: true };
}

/**
 * Exact K1 180-degree axis side test in XZ plane:
 * side = sign( a.x * (C.z - m.z) - a.z * (C.x - m.x) ), where a = B - A, m = (A + B)/2.
 */
export function axisSide(A: Vec3, B: Vec3, C: Vec3): -1 | 0 | 1 {
  const ax = B[0] - A[0];
  const az = B[2] - A[2];
  const mx = (A[0] + B[0]) * 0.5;
  const mz = (A[2] + B[2]) * 0.5;
  const cross = ax * (C[2] - mz) - az * (C[0] - mx);
  if (Math.abs(cross) < 1e-9) return 0;
  return cross > 0 ? 1 : -1;
}

/**
 * Exact K1 angular change (degrees, 0..180) between camera positions C1 and C2 around subject S (30° rule).
 */
export function angleBetween(C1: Vec3, C2: Vec3, S: Vec3): number {
  const v1 = norm3(sub3(C1, S));
  const v2 = norm3(sub3(C2, S));
  const d = Math.max(-1, Math.min(1, dot3(v1, v2)));
  return Math.acos(d) * RAD_TO_DEG;
}
