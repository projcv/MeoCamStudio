/**
 * WORLD COORDINATE SYSTEM & UNITS — Section 2.1 (Shared by Scene B* & Camera K*)
 * - Unit: meters. 1 CH = 1.70 m (standard adult height).
 * - H (head-unit) <-> meters conversion sourced dynamically from CHARACTER_TOKENS.
 * - Right-handed: +Y up, +Z stage front (toward default camera), origin (0,0,0) = floor center.
 * - Deterministic mulberry32 RNG (zero Math.random / Date.now).
 */

import * as THREE from 'three';
import { CHARACTER_TOKENS } from '../character/tokens';
import { BODY_TYPES_REGISTRY } from '../character/registry/bodyTypes';
import { SCALE } from '../tokens/scale';

const STANDARD_BODY = BODY_TYPES_REGISTRY.getOrThrow('standard').params;
const STANDARD_HEIGHT_H =
  STANDARD_BODY.legLen +
  STANDARD_BODY.torsoH -
  CHARACTER_TOKENS.headBodyOverlapH +
  CHARACTER_TOKENS.H * STANDARD_BODY.headScaleMul;

export const WORLD_UNITS = {
  /** Standard adult character height in real meters */
  CH_METERS: SCALE.standardHumanMeters, // 1.70 m
  /** Legacy world units per meter (for bridging with Actor3DRig) */
  LEGACY_WORLD_PER_METER: SCALE.metersToWorld, // 1.2
  /** Character height in head-units (H) sourced dynamically from character module */
  STANDARD_HEIGHT_IN_H: STANDARD_HEIGHT_H,
  /** Meters per 1 H (head unit) */
  get METERS_PER_H(): number {
    return this.CH_METERS / this.STANDARD_HEIGHT_IN_H;
  },
  /** H per 1 meter */
  get H_PER_METER(): number {
    return this.STANDARD_HEIGHT_IN_H / this.CH_METERS;
  },
} as const;

export function hToMeters(h: number): number {
  return h * WORLD_UNITS.METERS_PER_H;
}

export function metersToH(meters: number): number {
  return meters * WORLD_UNITS.H_PER_METER;
}

export function chToMeters(ch: number): number {
  return ch * WORLD_UNITS.CH_METERS;
}

export function metersToCh(meters: number): number {
  return meters / WORLD_UNITS.CH_METERS;
}

/**
 * Deterministic mulberry32 PRNG (Law 3: zero Math.random / Date.now).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic FNV-1a 32-bit string hash to integer seed for mulberry32.
 */
export function seedFromString(key: string, salt = 0): number {
  let h = (2166136261 ^ (salt >>> 0)) >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function seededMulberry(key: string, seed = 0): () => number {
  return mulberry32(seedFromString(key, seed));
}

export type Vec3Tuple = readonly [number, number, number];

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Normalize angle in degrees to (-180, 180]. */
export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a <= -180) a += 360;
  return a;
}

/**
 * Character forward direction f = (sin ψ, 0, cos ψ) where ψ=0 faces +Z.
 */
export function forwardFromYawDeg(yawDeg: number): THREE.Vector3 {
  const rad = degToRad(yawDeg);
  return new THREE.Vector3(Math.sin(rad), 0, Math.cos(rad));
}

/**
 * Camera world position from spherical orbit around subject point T0:
 * C = T0 + d * (sin θ * cos φ, sin φ, cos θ * cos φ)
 * θ (azimuthDeg): degrees around +Y, 0 = +Z of subject, increases toward +X.
 * φ (elevationDeg): degrees above horizon (+ = camera higher than subject point).
 */
export function posFromOrbit(
  T0: Vec3Tuple | THREE.Vector3,
  d: number,
  azimuthDeg: number,
  elevationDeg: number
): THREE.Vector3 {
  const tx = Array.isArray(T0) ? T0[0] : (T0 as THREE.Vector3).x;
  const ty = Array.isArray(T0) ? T0[1] : (T0 as THREE.Vector3).y;
  const tz = Array.isArray(T0) ? T0[2] : (T0 as THREE.Vector3).z;
  const theta = degToRad(azimuthDeg);
  const phi = degToRad(elevationDeg);
  const cosPhi = Math.cos(phi);
  return new THREE.Vector3(
    tx + d * Math.sin(theta) * cosPhi,
    ty + d * Math.sin(phi),
    tz + d * Math.cos(theta) * cosPhi
  );
}

/**
 * Inverse of posFromOrbit: recovers (d, azimuthDeg, elevationDeg) from C and T0.
 */
export function orbitFromPos(
  C: Vec3Tuple | THREE.Vector3,
  T0: Vec3Tuple | THREE.Vector3
): { d: number; azimuthDeg: number; elevationDeg: number } {
  const cx = Array.isArray(C) ? C[0] : (C as THREE.Vector3).x;
  const cy = Array.isArray(C) ? C[1] : (C as THREE.Vector3).y;
  const cz = Array.isArray(C) ? C[2] : (C as THREE.Vector3).z;
  const tx = Array.isArray(T0) ? T0[0] : (T0 as THREE.Vector3).x;
  const ty = Array.isArray(T0) ? T0[1] : (T0 as THREE.Vector3).y;
  const tz = Array.isArray(T0) ? T0[2] : (T0 as THREE.Vector3).z;

  const dx = cx - tx;
  const dy = cy - ty;
  const dz = cz - tz;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-9) {
    return { d: 0, azimuthDeg: 0, elevationDeg: 0 };
  }
  const elevationDeg = radToDeg(Math.asin(Math.max(-1, Math.min(1, dy / d))));
  const azimuthDeg = normalizeAngleDeg(radToDeg(Math.atan2(dx, dz)));
  return { d, azimuthDeg, elevationDeg };
}

/**
 * Relative azimuth θ_rel = θ - ψ normalized to (-180, 180].
 * 0 = frontal, ±90 = profile, 180 = behind.
 */
export function relativeAzimuthDeg(cameraAzimuthDeg: number, subjectYawDeg: number): number {
  return normalizeAngleDeg(cameraAzimuthDeg - subjectYawDeg);
}

/**
 * Orthonormal right-handed camera basis looking from C to T with world up = +Y.
 */
export function basis(
  C: Vec3Tuple | THREE.Vector3,
  T: Vec3Tuple | THREE.Vector3,
  worldUp: THREE.Vector3 = new THREE.Vector3(0, 1, 0)
): { forward: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3 } {
  const cVec = Array.isArray(C) ? new THREE.Vector3(C[0], C[1], C[2]) : (C as THREE.Vector3).clone();
  const tVec = Array.isArray(T) ? new THREE.Vector3(T[0], T[1], T[2]) : (T as THREE.Vector3).clone();
  const forward = tVec.sub(cVec);
  if (forward.lengthSq() < 1e-12) {
    forward.set(0, 0, -1);
  } else {
    forward.normalize();
  }
  const right = new THREE.Vector3().crossVectors(forward, worldUp);
  if (right.lengthSq() < 1e-10) {
    // Camera looking nearly straight up/down — pick deterministic fallback
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  return { forward, right, up };
}

/**
 * Convert vertical FOV (deg) to focal length (mm) for given vertical sensor height (default 24mm full-frame).
 */
export function fovToFocal(vfovDeg: number, sensorHeightMm = 24): number {
  return sensorHeightMm / (2 * Math.tan(degToRad(vfovDeg) * 0.5));
}

/**
 * Convert focal length (mm) back to vertical FOV (deg).
 */
export function focalToFov(focalMm: number, sensorHeightMm = 24): number {
  return radToDeg(2 * Math.atan(sensorHeightMm / (2 * focalMm)));
}

/**
 * Horizontal FOV (deg) from vertical FOV (deg) and aspect ratio (width/height).
 */
export function hfovFromV(vfovDeg: number, aspect: number): number {
  return radToDeg(2 * Math.atan(Math.tan(degToRad(vfovDeg) * 0.5) * aspect));
}

/**
 * World frame dimensions (Fw, Fh) in meters at distance d for vertical FOV and aspect.
 */
export function frameSize(
  d: number,
  vfovDeg: number,
  aspect: number
): { Fw: number; Fh: number } {
  const Fh = 2 * d * Math.tan(degToRad(vfovDeg) * 0.5);
  const Fw = Fh * aspect;
  return { Fw, Fh };
}

/**
 * 180-degree axis side on XZ plane:
 * side = sign(a.x * (C.z - m.z) - a.z * (C.x - m.x)), a = B - A, m = (A + B) / 2.
 * Returns +1, -1, or 0 (on the line).
 */
export function axisSide(
  A: Vec3Tuple | THREE.Vector3,
  B: Vec3Tuple | THREE.Vector3,
  C: Vec3Tuple | THREE.Vector3
): -1 | 0 | 1 {
  const ax = (Array.isArray(B) ? B[0] : (B as THREE.Vector3).x) - (Array.isArray(A) ? A[0] : (A as THREE.Vector3).x);
  const az = (Array.isArray(B) ? B[2] : (B as THREE.Vector3).z) - (Array.isArray(A) ? A[2] : (A as THREE.Vector3).z);
  const mx = ((Array.isArray(A) ? A[0] : (A as THREE.Vector3).x) + (Array.isArray(B) ? B[0] : (B as THREE.Vector3).x)) * 0.5;
  const mz = ((Array.isArray(A) ? A[2] : (A as THREE.Vector3).z) + (Array.isArray(B) ? B[2] : (B as THREE.Vector3).z)) * 0.5;
  const cx = Array.isArray(C) ? C[0] : (C as THREE.Vector3).x;
  const cz = Array.isArray(C) ? C[2] : (C as THREE.Vector3).z;

  const cross = ax * (cz - mz) - az * (cx - mx);
  if (Math.abs(cross) < 1e-7) return 0;
  return cross > 0 ? 1 : -1;
}

/**
 * Angle in degrees between two camera positions C1, C2 as seen from subject S (3D angle).
 */
export function angleBetween(
  C1: Vec3Tuple | THREE.Vector3,
  C2: Vec3Tuple | THREE.Vector3,
  S: Vec3Tuple | THREE.Vector3
): number {
  const sVec = Array.isArray(S) ? new THREE.Vector3(S[0], S[1], S[2]) : (S as THREE.Vector3).clone();
  const v1 = (Array.isArray(C1) ? new THREE.Vector3(C1[0], C1[1], C1[2]) : (C1 as THREE.Vector3).clone()).sub(sVec);
  const v2 = (Array.isArray(C2) ? new THREE.Vector3(C2[0], C2[1], C2[2]) : (C2 as THREE.Vector3).clone()).sub(sVec);
  const l1 = v1.length();
  const l2 = v2.length();
  if (l1 < 1e-9 || l2 < 1e-9) return 0;
  const dot = Math.max(-1, Math.min(1, v1.dot(v2) / (l1 * l2)));
  return radToDeg(Math.acos(dot));
}
