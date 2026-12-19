/**
 * SECTION 2.1 — CANONICAL WORLD COORDINATE SYSTEM & UNITS
 * Right-handed: +Y up, +Z = stage front (default camera side), origin (0,0,0) = floor center.
 * Unit: real meters. CH = 1.70 m (from SCALE.standardHumanMeters).
 * Dynamic H (head unit) <-> meters conversion sourced from CHARACTER_TOKENS & SCALE (no hardcoded magic).
 */

import { CHARACTER_TOKENS } from '../character/tokens';
import { SCALE } from '../tokens/scale';

export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/** Canonical adult character height in real meters (Section 2.1) */
export const CH_METERS = SCALE.standardHumanMeters; // 1.70 m

/** Canonical head fraction of a standard adult character from SCALE.proportion.standard */
export function getHeadHeightFraction(
  archetype: keyof typeof SCALE.proportion = 'standard'
): number {
  return SCALE.proportion[archetype].headHeightFrac;
}

/** 1 H (head diameter unit from CHARACTER_TOKENS.H) expressed in real meters */
export function headUnitToMeters(
  hUnits: number,
  heightScale = 1.0,
  archetype: keyof typeof SCALE.proportion = 'standard'
): number {
  const headMeters = CH_METERS * heightScale * getHeadHeightFraction(archetype);
  return (hUnits / CHARACTER_TOKENS.H) * headMeters;
}

/** Real meters expressed in character head units (H) */
export function metersToHeadUnits(
  meters: number,
  heightScale = 1.0,
  archetype: keyof typeof SCALE.proportion = 'standard'
): number {
  const headMeters = CH_METERS * heightScale * getHeadHeightFraction(archetype);
  return (meters / headMeters) * CHARACTER_TOKENS.H;
}

/** Actual native Actor3DRig crown height: leg(0.68)+foot(0.09)+torso(1.22)+headCenterOff(0.4725)+headR(0.525) = 2.9875 */
export const ACTOR_RIG_NATIVE_CROWN_UNITS = 2.9875;

/**
 * Scale factor to place a native Actor3DRig accurately at CH = 1.70 meters
 * in Scene V3 real-meter space so rendered crown/eyes align with Camera V3 anchors.
 */
export function actorNativeUnitsToMetersScale(heightScale = 1.0): number {
  return (CH_METERS * heightScale) / ACTOR_RIG_NATIVE_CROWN_UNITS;
}

export function normalizeDeg180(deg: number): number {
  let a = ((deg % 360) + 540) % 360 - 180;
  if (a <= -180) a += 360;
  return a;
}

/** Character facing unit vector in XZ plane: yaw 0 -> +Z; f = (sin ψ, 0, cos ψ) */
export function forwardFromYawDeg(yawDeg: number): Vec3 {
  const rad = yawDeg * DEG_TO_RAD;
  return [Math.sin(rad), 0, Math.cos(rad)];
}

/** Relative azimuth θ_rel = θ - ψ normalized to (-180, 180] */
export function relativeAzimuthDeg(cameraAzimuthDeg: number, subjectYawDeg: number): number {
  return normalizeDeg180(cameraAzimuthDeg - subjectYawDeg);
}

/**
 * Camera position on orbit sphere around target T0 (Section 2.1):
 * C = T0 + d * (sin θ * cos φ, sin φ, cos θ * cos φ)
 */
export function posFromOrbit(
  t0: Vec3,
  distanceM: number,
  azimuthDeg: number,
  elevationDeg: number
): Vec3 {
  const th = azimuthDeg * DEG_TO_RAD;
  const ph = elevationDeg * DEG_TO_RAD;
  const cosPh = Math.cos(ph);
  return [
    t0[0] + distanceM * Math.sin(th) * cosPh,
    t0[1] + distanceM * Math.sin(ph),
    t0[2] + distanceM * Math.cos(th) * cosPh,
  ];
}

/** Inverse of posFromOrbit: returns { distanceM, azimuthDeg, elevationDeg } */
export function orbitFromPos(
  t0: Vec3,
  camPos: Vec3
): { distanceM: number; azimuthDeg: number; elevationDeg: number } {
  const dx = camPos[0] - t0[0];
  const dy = camPos[1] - t0[1];
  const dz = camPos[2] - t0[2];
  const distanceM = Math.hypot(dx, dy, dz);
  if (distanceM < 1e-12) {
    return { distanceM: 0, azimuthDeg: 0, elevationDeg: 0 };
  }
  const sinPh = Math.max(-1, Math.min(1, dy / distanceM));
  const elevationDeg = Math.asin(sinPh) * RAD_TO_DEG;
  const azimuthDeg = normalizeDeg180(Math.atan2(dx, dz) * RAD_TO_DEG);
  return { distanceM, azimuthDeg, elevationDeg };
}

/** Horizontal FOV (degrees) from vertical FOV (degrees) and aspect ratio (W / H) */
export function hfovFromV(vfovDeg: number, aspect: number): number {
  const vRad = vfovDeg * DEG_TO_RAD;
  return 2 * Math.atan(Math.tan(vRad * 0.5) * aspect) * RAD_TO_DEG;
}

/** Vertical FOV (degrees) from horizontal FOV (degrees) and aspect ratio */
export function vfovFromH(hfovDeg: number, aspect: number): number {
  const hRad = hfovDeg * DEG_TO_RAD;
  return 2 * Math.atan(Math.tan(hRad * 0.5) / aspect) * RAD_TO_DEG;
}

/** Equivalent focal length (mm) for a given vertical FOV and sensor height (default 24mm full-frame) */
export function fovToFocal(vfovDeg: number, sensorHeightMm = 24): number {
  return sensorHeightMm / (2 * Math.tan((vfovDeg * DEG_TO_RAD) * 0.5));
}

/** Vertical FOV (degrees) from focal length (mm) and sensor height (default 24mm) */
export function focalToFov(focalMm: number, sensorHeightMm = 24): number {
  return 2 * Math.atan(sensorHeightMm / (2 * focalMm)) * RAD_TO_DEG;
}

/** Visible frame dimensions (Fh, Fw) in meters at distance d from camera */
export function frameSize(
  distanceM: number,
  vfovDeg: number,
  aspect: number
): { Fh: number; Fw: number } {
  const Fh = 2 * distanceM * Math.tan((vfovDeg * DEG_TO_RAD) * 0.5);
  return { Fh, Fw: Fh * aspect };
}
