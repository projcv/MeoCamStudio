import * as THREE from 'three';
import {
  TOKENS,
  type AspectMode,
  type CameraIntent,
  type CameraPresetConfig,
} from '../tokens/tokens';
import type { CameraParams, ShotFraming } from '../schemas/index';
import {
  computeActorBodyAnchors,
  solveAnchorFramingSpec,
  type ActorBodyAnchors,
  type CameraActorCapsule,
} from '../camera/cameraDirector';

// Module-scope reusable vectors (zero GC in render loop)
const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _viewDir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _rollQuat = new THREE.Quaternion();

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

export function applyCameraEasing(t: number, easing: CameraPresetConfig['easing']): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'easeInOutCubic') {
    return easeInOutCubic(clamped);
  }
  if (easing === 'easeInOutSine') {
    return easeInOutSine(clamped);
  }
  if (easing === 'easeOutQuart') {
    return 1 - Math.pow(1 - clamped, 4);
  }
  return clamped;
}

function applyEasing(t: number, easing: CameraPresetConfig['easing']): number {
  return applyCameraEasing(t, easing);
}

export function getCameraPreset(intent: CameraIntent, aspect: AspectMode): CameraPresetConfig {
  return aspect === '9x16'
    ? TOKENS.camera.presets9x16[intent]
    : TOKENS.camera.presets16x9[intent];
}

export interface CameraRoomBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CameraEvalParams {
  intent: CameraIntent;
  aspect: AspectMode;
  shotLocalFrame: number;
  shotTotalFrames: number;
  fps?: number;
  orbitOffsetAzimuth?: number;
  orbitOffsetElevation?: number;
  orbitZoomScale?: number;
  /** Optional live speaker world position [x, y, z] so stage shots accurately track moving subjects */
  subjectAnchorWorld?: readonly [number, number, number];
  /** Optional secondary subject (e.g. partner) world position for two_shot / group_shot framing */
  secondarySubjectWorld?: readonly [number, number, number];
  /** Optional explicit world target override resolved from `cam_target=` / `track=` */
  targetWorldOverride?: readonly [number, number, number];
  /** Phase 1 advanced camera parameters (dolly, pan, tilt, shake, dutch_angle, framing, duration) */
  cameraParams?: CameraParams | null;
  /** Optional room bounds clamp to prevent camera wall-clipping */
  roomBounds?: CameraRoomBounds | null;
}

/**
 * Deterministic CameraRig3D evaluation.
 * - Full 16:9 and dedicated 9:16 composition (never raw crop!)
 * - Supports all 9 legacy intents + Phase 1 advanced parameters:
 *   dolly, pan, tilt, track, cam_target, cam_shake, dutch_angle, close_up, two_shot, framing, cam_duration
 * - Anti-clipping room bounds clamping
 */
export function applyCameraRigFrame(
  camera: THREE.PerspectiveCamera,
  params: CameraEvalParams
): void {
  const preset = getCameraPreset(params.intent, params.aspect);
  const fps = Math.max(1, params.fps ?? TOKENS.fps);
  const cp = params.cameraParams;

  // Duration scaling: if `cam_duration` is given, progress reaches 1.0 across that duration smoothly
  const durationFrames =
    cp?.cam_duration && cp.cam_duration > 0
      ? Math.max(2, Math.round(cp.cam_duration * fps))
      : Math.max(1, params.shotTotalFrames - 1);
  const progress = Math.max(0, Math.min(1, params.shotLocalFrame / durationFrames));
  const eased = applyEasing(progress, preset.easing);

  _pos.set(preset.position[0], preset.position[1], preset.position[2]);
  _target.set(preset.target[0], preset.target[1], preset.target[2]);
  let fov = preset.fov;

  // Dedicated 9:16 portrait framing discipline: slightly tighter horizontal subject lock & safe vertical headroom
  const isPortrait = params.aspect === '9x16';

  // Anchor tracking on live speaker or explicit cam_target / track override
  const anchor = params.targetWorldOverride ?? params.subjectAnchorWorld;
  if (anchor) {
    const [sx, sy, sz] = anchor;
    const isExplicitTrack = Boolean(cp?.track || cp?.cam_target || params.targetWorldOverride);
    const trackXZ = isExplicitTrack ? 1.0 : params.intent === 'establishing_wide' ? 0.45 : 0.92;
    _target.x += sx * trackXZ;
    _target.z += sz * trackXZ;
    _pos.x += sx * trackXZ;
    _pos.z += sz * trackXZ;

    if (params.intent === 'reaction') {
      _target.y = Math.max(_target.y, sy + 2.34);
      _pos.y = Math.max(_pos.y, sy + 2.38);
    } else if (params.intent === 'ots') {
      _target.y = Math.max(_target.y, sy + 2.22);
      _pos.y = Math.max(_pos.y, sy + 2.32);
    } else if (params.intent === 'readable_action' || params.intent === 'low_angle') {
      _target.y = Math.max(_target.y, sy + 1.62);
    }
  }

  // Phase 1 Framing overrides (`framing=`, `close_up=`, `two_shot=`)
  const activeFraming =
    cp?.framing ??
    (cp?.close_up ? 'close_up' : cp?.two_shot ? 'two_shot' : undefined);

  if (activeFraming) {
    const sy = anchor?.[1] ?? 0;
    const dir = _pos.clone().sub(_target);
    const horizDist = Math.max(1.2, Math.hypot(dir.x, dir.z));
    const yaw = Math.atan2(dir.x, dir.z);

    if (activeFraming === 'extreme_close_up') {
      const dist = isPortrait ? 1.85 : 1.55;
      _target.y = sy + 2.38;
      _pos.set(_target.x + Math.sin(yaw) * dist, _target.y + 0.04, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 34 : 30;
    } else if (activeFraming === 'close_up') {
      const dist = isPortrait ? 2.65 : 2.25;
      _target.y = sy + 2.30;
      _pos.set(_target.x + Math.sin(yaw) * dist, _target.y + 0.08, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 38 : 34;
    } else if (activeFraming === 'medium_close_up') {
      const dist = isPortrait ? 3.45 : 2.95;
      _target.y = sy + 2.02;
      _pos.set(_target.x + Math.sin(yaw) * dist, _target.y + 0.16, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 40 : 36;
    } else if (activeFraming === 'medium_shot') {
      const dist = isPortrait ? 4.4 : 3.7;
      _target.y = sy + 1.72;
      _pos.set(_target.x + Math.sin(yaw) * dist, _target.y + 0.25, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 42 : 38;
    } else if (activeFraming === 'two_shot') {
      if (params.subjectAnchorWorld && params.secondarySubjectWorld) {
        const mx = (params.subjectAnchorWorld[0] + params.secondarySubjectWorld[0]) * 0.5;
        const mz = (params.subjectAnchorWorld[2] + params.secondarySubjectWorld[2]) * 0.5;
        const sep = Math.hypot(
          params.subjectAnchorWorld[0] - params.secondarySubjectWorld[0],
          params.subjectAnchorWorld[2] - params.secondarySubjectWorld[2]
        );
        _target.set(mx, sy + 1.78, mz);
        const dist = Math.max(isPortrait ? 5.2 : 4.1, sep * (isPortrait ? 2.4 : 1.75));
        _pos.set(mx + Math.sin(yaw) * dist, sy + 1.98, mz + Math.cos(yaw) * dist);
      } else {
        const dist = isPortrait ? 5.2 : 4.2;
        _target.y = sy + 1.78;
        _pos.set(_target.x + Math.sin(yaw) * dist, sy + 1.95, _target.z + Math.cos(yaw) * dist);
      }
      fov = isPortrait ? 44 : 40;
    } else if (activeFraming === 'group_shot') {
      const dist = Math.max(horizDist, isPortrait ? 7.4 : 6.0);
      _target.y = sy + 1.55;
      _pos.set(_target.x + Math.sin(yaw) * dist, sy + 2.35, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 48 : 44;
    } else if (activeFraming === 'full_body') {
      const dist = isPortrait ? 5.6 : 4.8;
      _target.y = sy + 1.35;
      _pos.set(_target.x + Math.sin(yaw) * dist, sy + 1.65, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 45 : 42;
    } else if (activeFraming === 'wide_shot') {
      const dist = Math.max(horizDist, isPortrait ? 8.8 : 7.8);
      _target.y = sy + 1.35;
      _pos.set(_target.x + Math.sin(yaw) * dist, sy + 2.65, _target.z + Math.cos(yaw) * dist);
      fov = isPortrait ? 52 : 46;
    }
  }

  // Base camera intent movement
  if (params.intent === 'reveal_pullback') {
    const pullFraction = Math.min(1, params.shotLocalFrame / TOKENS.camera.pullBackFrames);
    const k = applyEasing(pullFraction, 'easeInOutCubic');
    const dz = _pos.z - _target.z;
    _pos.z = _target.z + THREE.MathUtils.lerp(dz * 0.58, dz, k);
    _pos.y = THREE.MathUtils.lerp(_pos.y * 0.90, _pos.y, k);
  } else if (params.intent === 'orbit') {
    const relX = _pos.x - _target.x;
    const relZ = _pos.z - _target.z;
    const baseRadius = Math.hypot(relX, relZ);
    const startAngle = Math.atan2(relX, relZ);
    // Bounded smooth orbit: easeInOutSine, sweep 35°-55°, peak angular speed <= 18°/sec
    const shotDurationSec = Math.max(0.25, durationFrames / fps);
    const maxSweepDegByPeakSpeed = (18 * shotDurationSec) / (Math.PI * 0.5);
    const targetSweepDeg = THREE.MathUtils.clamp(
      Math.min(48, maxSweepDegByPeakSpeed),
      Math.min(35, Math.max(10, maxSweepDegByPeakSpeed)),
      55
    );
    const orbitEased = easeInOutSine(progress);
    const angle = startAngle + (orbitEased - 0.5) * THREE.MathUtils.degToRad(targetSweepDeg);
    _pos.x = _target.x + Math.sin(angle) * baseRadius;
    _pos.z = _target.z + Math.cos(angle) * baseRadius;
  } else if (params.intent === 'establishing_wide') {
    _pos.z -= eased * 0.55;
  } else if (params.intent === 'reaction' || params.intent === 'insert') {
    _pos.z -= eased * 0.22;
  } else if (!cp?.dolly && !cp?.pan && !cp?.tilt) {
    _pos.x += (eased - 0.5) * 0.26;
  }

  // Phase 1 Cinematic Camera Moves: dolly, pan, tilt (supports both numeric deltas and keywords!)
  const paceMul = cp?.slow ? 0.55 : cp?.dynamic ? 1.45 : 1.0;

  if (cp?.dolly !== undefined) {
    _viewDir.subVectors(_target, _pos).normalize();
    if (typeof cp.dolly === 'number') {
      _pos.addScaledVector(_viewDir, eased * cp.dolly * paceMul);
    } else if (cp.dolly === 'zoom_in') {
      fov = THREE.MathUtils.clamp(fov - eased * 11 * paceMul, 20, 75);
    } else if (cp.dolly === 'zoom_out') {
      fov = THREE.MathUtils.clamp(fov + eased * 11 * paceMul, 20, 75);
    } else if (cp.dolly === 'crane_up' || cp.dolly === 'crane_down') {
      const sign = cp.dolly === 'crane_up' ? 1 : -1;
      _pos.y += eased * 1.45 * paceMul * sign;
      _pos.addScaledVector(_viewDir, -eased * 0.85 * paceMul * sign);
    } else {
      const speedMul = (cp.dolly === 'slow' ? 0.55 : cp.dolly === 'fast' ? 1.55 : 1.0) * paceMul;
      const sign = cp.dolly === 'out' ? -1 : 1;
      _pos.addScaledVector(_viewDir, eased * 1.15 * speedMul * sign);
    }
  }

  if (cp?.pan !== undefined) {
    _viewDir.subVectors(_target, _pos).normalize();
    _right.crossVectors(_viewDir, _up).normalize();
    let panShift: number;
    if (typeof cp.pan === 'number') {
      panShift = (eased - 0.5) * 1.4 * cp.pan * paceMul;
    } else {
      const sign = cp.pan === 'left' ? -1 : 1;
      const mag = (cp.pan === 'slow' ? 0.55 : cp.pan === 'fast' ? 1.65 : 1.05) * paceMul;
      panShift = (eased - 0.5) * 1.6 * mag * sign;
    }
    _target.addScaledVector(_right, panShift);
    _pos.addScaledVector(_right, panShift * 0.32);
  }

  if (cp?.tilt !== undefined) {
    let tiltShift: number;
    if (typeof cp.tilt === 'number') {
      tiltShift = (eased - 0.5) * 1.1 * cp.tilt * paceMul;
    } else {
      const sign = cp.tilt === 'down' ? -1 : 1;
      const mag = (cp.tilt === 'slow' ? 0.45 : cp.tilt === 'fast' ? 1.45 : 0.9) * paceMul;
      tiltShift = (eased - 0.5) * 1.1 * mag * sign;
    }
    _target.y += tiltShift;
  }

  // Deterministic organic camera shake (`cam_shake=0..1`)
  const shake = THREE.MathUtils.clamp(cp?.cam_shake ?? 0, 0, 1);
  if (shake > 0.001) {
    const t = params.shotLocalFrame / fps;
    const amp = shake * 0.16;
    const sx = (Math.sin(t * 37.3) * 0.6 + Math.sin(t * 71.1) * 0.4) * amp;
    const sy = (Math.cos(t * 43.7) * 0.6 + Math.sin(t * 63.9) * 0.4) * amp;
    _pos.x += sx;
    _pos.y += sy;
    _target.x += sx * 0.65;
    _target.y += sy * 0.65;
  }

  // Optional interactive user inspection offset (orbit drag in viewport)
  const az = params.orbitOffsetAzimuth ?? 0;
  const el = params.orbitOffsetElevation ?? 0;
  const zoom = params.orbitZoomScale ?? 1;

  if (az !== 0 || el !== 0 || zoom !== 1) {
    const offset = _pos.clone().sub(_target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += az;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + el, 0.22, Math.PI * 0.48);
    spherical.radius = THREE.MathUtils.clamp(spherical.radius * zoom, 1.8, 16.0);
    offset.setFromSpherical(spherical);
    _pos.copy(_target).add(offset);
  }

  // Anti-clipping room bounds clamp (never clips through walls or floor)
  if (params.roomBounds) {
    const b = params.roomBounds;
    _pos.x = THREE.MathUtils.clamp(_pos.x, b.minX, b.maxX);
    _pos.y = THREE.MathUtils.clamp(_pos.y, b.minY, b.maxY);
    _pos.z = THREE.MathUtils.clamp(_pos.z, b.minZ, b.maxZ);
  } else {
    _pos.y = Math.max(0.35, _pos.y);
  }

  camera.position.copy(_pos);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(_target);

  // Apply Dutch angle roll cleanly around the camera's forward axis
  const dutchDeg = THREE.MathUtils.clamp(cp?.dutch_angle ?? 0, -45, 45);
  if (Math.abs(dutchDeg) > 0.05) {
    _rollQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(dutchDeg));
    camera.quaternion.multiply(_rollQuat);
  }
}

// ---------------------------------------------------------------------------
// CỤM 2 — SMART BOUNDING-BOX FRAMING (9:16 & 16:9), HEADROOM INVARIANT,
// STANDARDIZED OTS DIALOGUE FRAMING, AND AZIMUTH-FIRST WALL ANTI-CLIPPING
// ---------------------------------------------------------------------------

export interface HeadroomInvariant {
  /** Minimum fraction of viewport height from the top edge to the top of head/hat (0..1) */
  readonly minTopFraction: number;
  /** Target fraction of viewport height from the top edge to the top of head/hat (0..1) */
  readonly targetTopFraction: number;
  /** Maximum fraction of viewport height from top edge for tight shots before pulling higher */
  readonly maxTopFraction: number;
}

export const HEADROOM_INVARIANTS: Readonly<Record<AspectMode, HeadroomInvariant>> = {
  '9x16': {
    minTopFraction: 0.18,
    targetTopFraction: 0.20,
    maxTopFraction: 0.24,
  },
  '16x9': {
    minTopFraction: 0.12,
    targetTopFraction: 0.135,
    maxTopFraction: 0.17,
  },
};

export interface SmartWallClampParams {
  desiredPos: readonly [number, number, number];
  targetPos: readonly [number, number, number];
  roomBounds: CameraRoomBounds;
  headRadiusM: number;
  aspect: AspectMode;
  /** Preferred camera direction (from subject) to preserve frontal hemisphere */
  subjectForwardYawRad?: number;
  /** Require keeping camera in front of subject when sweeping azimuth */
  enforceFrontHemisphere?: boolean;
  /** Optional locked 180-degree dialogue axis side normal [nx, nz] */
  dialogueAxisNormalXZ?: readonly [number, number] | null;
  /** Optional dialogue pair midpoint [mx, mz] for 180-degree side check */
  dialogueAxisOriginXZ?: readonly [number, number] | null;
}

export interface SmartWallClampResult {
  readonly position: readonly [number, number, number];
  readonly distanceM: number;
  readonly minCameraDistanceM: number;
  readonly adjustedBySweep: boolean;
  readonly adjustedByElevation: boolean;
  readonly adjustedByShorten: boolean;
}

// Reusable scratch objects for zero-GC framing & headroom projection
const _scratchCam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 250);
const _scratchProj = new THREE.Vector3();
const _scratchForeProj = new THREE.Vector3();

function isInsideRoomBounds(
  x: number,
  y: number,
  z: number,
  b: CameraRoomBounds,
  pad = 0
): boolean {
  return (
    x >= b.minX + pad &&
    x <= b.maxX - pad &&
    y >= b.minY + pad &&
    y <= b.maxY - pad &&
    z >= b.minZ + pad &&
    z <= b.maxZ - pad
  );
}

/**
 * Wall-collision resolver for closed and open rooms:
 * 1. Enforces `minCameraDistanceM >= max(1.8m, headRadiusM * 6.5)` on portrait 9:16
 *    (and `max(1.45m, headRadiusM * 5.2)` on 16:9).
 * 2. When raw position hits room bounds, prioritizes sweeping horizontal azimuth
 *    (±10°..±56°) and lifting slight elevation (+5°..+16°) BEFORE shortening distance.
 */
export function solveSmartWallClampedPosition(
  params: SmartWallClampParams
): SmartWallClampResult {
  const { desiredPos, targetPos, roomBounds: b, headRadiusM, aspect } = params;
  const isPortrait = aspect === '9x16';
  const minCameraDistanceM = isPortrait
    ? Math.max(1.8, headRadiusM * 6.5)
    : Math.max(1.45, headRadiusM * 5.2);

  const tx = targetPos[0];
  const ty = targetPos[1];
  const tz = targetPos[2];

  const dx0 = desiredPos[0] - tx;
  const dy0 = desiredPos[1] - ty;
  const dz0 = desiredPos[2] - tz;
  const desiredDist = Math.max(minCameraDistanceM, Math.hypot(dx0, dy0, dz0));
  const horiz0 = Math.max(0.05, Math.hypot(dx0, dz0));
  const baseAz = Math.atan2(dx0, dz0);
  const baseEl = Math.atan2(dy0, horiz0);

  const fwdX =
    params.subjectForwardYawRad !== undefined ? Math.sin(params.subjectForwardYawRad) : 0;
  const fwdZ =
    params.subjectForwardYawRad !== undefined ? Math.cos(params.subjectForwardYawRad) : 1;

  const axisN = params.dialogueAxisNormalXZ;
  const axisO = params.dialogueAxisOriginXZ;

  const frontOk = (cx: number, cz: number): boolean => {
    if (axisN && axisO) {
      const sideDot = (cx - axisO[0]) * axisN[0] + (cz - axisO[1]) * axisN[1];
      if (sideDot < 0.08) return false;
    }
    if (!params.enforceFrontHemisphere || params.subjectForwardYawRad === undefined) return true;
    const vx = cx - tx;
    const vz = cz - tz;
    const len = Math.hypot(vx, vz) || 1;
    return (vx * fwdX + vz * fwdZ) / len >= 0.35;
  };

  // Fast path: desired position already strictly inside room bounds and >= minCameraDistanceM
  if (
    isInsideRoomBounds(desiredPos[0], desiredPos[1], desiredPos[2], b) &&
    Math.hypot(dx0, dy0, dz0) >= minCameraDistanceM - 1e-4
  ) {
    return {
      position: [desiredPos[0], desiredPos[1], desiredPos[2]],
      distanceM: Math.hypot(dx0, dy0, dz0),
      minCameraDistanceM,
      adjustedBySweep: false,
      adjustedByElevation: false,
      adjustedByShorten: false,
    };
  }

  // Priority 1 & 2: sweep horizontal azimuth first, then gentle elevation lift at FULL desired distance
  const azSweepsDeg = [0, 12, -12, 22, -22, 34, -34, 46, -46, 58, -58];
  const elLiftsDeg = [0, 6, 12, 18];

  for (const elLift of elLiftsDeg) {
    const el = THREE.MathUtils.clamp(
      baseEl + THREE.MathUtils.degToRad(elLift),
      -0.32,
      0.62
    );
    const cosEl = Math.cos(el);
    const sinEl = Math.sin(el);
    for (const azDelta of azSweepsDeg) {
      if (elLift === 0 && azDelta === 0) continue;
      const az = baseAz + THREE.MathUtils.degToRad(azDelta);
      const cx = tx + Math.sin(az) * cosEl * desiredDist;
      const cy = ty + sinEl * desiredDist;
      const cz = tz + Math.cos(az) * cosEl * desiredDist;
      if (isInsideRoomBounds(cx, cy, cz, b) && frontOk(cx, cz)) {
        return {
          position: [cx, cy, cz],
          distanceM: desiredDist,
          minCameraDistanceM,
          adjustedBySweep: azDelta !== 0,
          adjustedByElevation: elLift !== 0,
          adjustedByShorten: false,
        };
      }
    }
  }

  // Priority 3: gradually shorten distance down to minCameraDistanceM while still sweeping azimuth/elevation
  const distSteps = [0.88, 0.76, 0.65, 0.55];
  for (const frac of distSteps) {
    const d = Math.max(minCameraDistanceM, desiredDist * frac);
    for (const elLift of [0, 7, 14]) {
      const el = THREE.MathUtils.clamp(
        baseEl + THREE.MathUtils.degToRad(elLift),
        -0.25,
        0.58
      );
      const cosEl = Math.cos(el);
      const sinEl = Math.sin(el);
      for (const azDelta of azSweepsDeg) {
        const az = baseAz + THREE.MathUtils.degToRad(azDelta);
        const cx = tx + Math.sin(az) * cosEl * d;
        const cy = ty + sinEl * d;
        const cz = tz + Math.cos(az) * cosEl * d;
        if (isInsideRoomBounds(cx, cy, cz, b) && frontOk(cx, cz)) {
          return {
            position: [cx, cy, cz],
            distanceM: d,
            minCameraDistanceM,
            adjustedBySweep: azDelta !== 0,
            adjustedByElevation: elLift !== 0,
            adjustedByShorten: true,
          };
        }
      }
    }
  }

  // Final constrained clamp inside roomBounds: pick the furthest reachable in-bounds angle >= minCameraDistanceM if room permits
  let bestPos: [number, number, number] = [
    THREE.MathUtils.clamp(desiredPos[0], b.minX, b.maxX),
    THREE.MathUtils.clamp(desiredPos[1], b.minY, b.maxY),
    THREE.MathUtils.clamp(desiredPos[2], b.minZ, b.maxZ),
  ];
  let bestDist = Math.hypot(bestPos[0] - tx, bestPos[1] - ty, bestPos[2] - tz);

  if (bestDist < minCameraDistanceM) {
    for (let deg = 0; deg < 360; deg += 15) {
      const az = baseAz + THREE.MathUtils.degToRad(deg);
      const candX = THREE.MathUtils.clamp(tx + Math.sin(az) * minCameraDistanceM, b.minX, b.maxX);
      const candY = THREE.MathUtils.clamp(desiredPos[1] + 0.15, b.minY, b.maxY);
      const candZ = THREE.MathUtils.clamp(tz + Math.cos(az) * minCameraDistanceM, b.minZ, b.maxZ);
      const d = Math.hypot(candX - tx, candY - ty, candZ - tz);
      if (d > bestDist && (frontOk(candX, candZ) || bestDist < minCameraDistanceM * 0.7)) {
        bestDist = d;
        bestPos = [candX, candY, candZ];
      }
    }
  }

  return {
    position: bestPos,
    distanceM: bestDist,
    minCameraDistanceM,
    adjustedBySweep: true,
    adjustedByElevation: false,
    adjustedByShorten: true,
  };
}

export interface DynamicFramingInput {
  intent: CameraIntent;
  aspect: AspectMode;
  /** Primary character foot position [x, y, z] in world meters */
  subjectFeetWorld: readonly [number, number, number];
  /** True top of primary character (head + hat/hair crown) in world meters */
  headTopWorldY: number;
  /** Effective chibi head radius in world meters */
  headRadiusM: number;
  /** Primary character facing yaw in radians (+Z = 0) */
  subjectYawRad: number;
  /** Optional raw camera position from base CameraRig3D (provides orbit/dolly/pan azimuth cue) */
  hintCameraPos?: readonly [number, number, number];
  /** Optional secondary/partner actor foot world position [x, y, z] */
  secondarySubjectWorld?: readonly [number, number, number] | null;
  /** Number of visible actors in the shot (auto-widens multi-character shots) */
  actorCount?: number;
  /** Optional V3 room bounds / camVolume union */
  roomBounds?: CameraRoomBounds | null;
  /** Optional base FOV hint (defaults per intent, capped <= 58° anti-fisheye) */
  baseFovDeg?: number;
  /** Optional explicit user pan/tilt override flag */
  hasExplicitOrient?: boolean;
  /** Deterministic normalized shot progress [0..1] for smooth slow push-in motion */
  pushProgress01?: number;
  /** Optional locked 180-degree dialogue axis side normal [nx, nz] */
  dialogueAxisNormalXZ?: readonly [number, number] | null;
  /** Optional explicit azimuth override in radians (used for pre-validated continuous arcs) */
  azimuthOverrideRad?: number;
  /** Optional explicit elevation delta in radians (used for pre-validated poses) */
  elevationOffsetRad?: number;
  /** Optional explicit shot framing override (`extreme_close_up`, `close_up`, `two_shot`, `wide_shot`, etc.) */
  framing?: ShotFraming;
  /** True when the camera is explicitly targeting a prop/object instead of a standing character */
  targetIsProp?: boolean;
  /** Real height of targeted prop/object in world meters (used when targetIsProp is true) */
  targetHeightM?: number;
  /** GĐ3 §3.4 Posture-aware anatomical anchors (standing, seated, lying) */
  primaryAnchors?: ActorBodyAnchors | null;
  /** GĐ3 §3.2/§3.6 Other visible actors in the scene (for two_shot/group_shot horizontal fit) */
  otherActors?: readonly CameraActorCapsule[];
  /** GĐ3 §3.2 Explicitly allow back view (default false -> strict <= 60° frontal cone) */
  allowBackView?: boolean;
}

export interface DynamicFramingSolution {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fovDeg: number;
  /** Projected top-of-head/hat distance from top of frame as fraction of viewport height (0..1) */
  readonly headTopFraction: number;
  /** For OTS shots with foreground actor: horizontal edge coverage of foreground actor (0..1) */
  readonly otsForegroundEdgeFraction: number | null;
  readonly wallClamp: SmartWallClampResult | null;
}

function projectTopFraction(
  camPos: readonly [number, number, number],
  target: readonly [number, number, number],
  fovDeg: number,
  aspectRatio: number,
  pointWorld: readonly [number, number, number]
): { topFraction: number; screenX: number } {
  _scratchCam.fov = fovDeg;
  _scratchCam.aspect = aspectRatio;
  _scratchCam.position.set(camPos[0], camPos[1], camPos[2]);
  _scratchCam.lookAt(target[0], target[1], target[2]);
  _scratchCam.updateProjectionMatrix();
  _scratchCam.updateMatrixWorld(true);
  _scratchProj.set(pointWorld[0], pointWorld[1], pointWorld[2]).project(_scratchCam);
  return {
    topFraction: (1 - _scratchProj.y) * 0.5,
    screenX: (_scratchProj.x + 1) * 0.5,
  };
}

/**
 * Dynamic Bounding-Box Camera Framing Solver (CỤM 2):
 * - Computes distance, look target, and FOV from REAL character height (`headTopWorldY - feetY`,
 *   including chibi head + hat/hair crown) and `headRadiusM`.
 * - Enforces Headroom Invariant across ALL 9 camera intents:
 *   - 9:16 portrait: head/hat crown >= 18% from top edge (target 18%–22%)
 *   - 16:9 landscape: head/hat crown >= 12% from top edge (target 12%–15%)
 * - Standardizes `ots` on 9:16 so the foreground actor stays within 20–25% of the frame edge
 *   and never occludes the speaking character's face.
 * - Uses azimuth/elevation-first smart wall clamping before shortening distance.
 */
export function solveDynamicBoundingBoxFraming(
  input: DynamicFramingInput
): DynamicFramingSolution {
  const isPortrait = input.aspect === '9x16';
  const aspectRatio = isPortrait ? 9 / 16 : 16 / 9;
  const inv = HEADROOM_INVARIANTS[input.aspect];

  const [sx, sy, sz] = input.subjectFeetWorld;
  const isPropTarget = Boolean(input.targetIsProp);
  const anchors: ActorBodyAnchors | null =
    !isPropTarget && input.primaryAnchors
      ? input.primaryAnchors
      : !isPropTarget
        ? computeActorBodyAnchors({
            feetWorld: [sx, sy, sz],
            yawRad: input.subjectYawRad,
            standingHeightM: Math.max(0.95, input.headTopWorldY - sy),
            headRadiusM: Math.max(0.16, input.headRadiusM),
          })
        : null;

  const isLying = anchors?.posture === 'lying';
  const headTopY = isPropTarget
    ? sy + Math.max(0.28, input.targetHeightM ?? 0.45)
    : anchors
      ? anchors.headTopWorld[1]
      : Math.max(sy + 0.95, input.headTopWorldY);
  const charHeightM = isPropTarget
    ? Math.max(0.28, headTopY - sy)
    : anchors
      ? anchors.verticalHeightM
      : Math.max(0.95, headTopY - sy);
  const headRadiusM = isPropTarget
    ? Math.max(0.10, charHeightM * 0.24)
    : anchors
      ? anchors.headRadiusM
      : Math.max(0.16, input.headRadiusM);
  const framing = input.framing;
  const isTightFraming = framing === 'extreme_close_up' || framing === 'close_up' || framing === 'medium_close_up';
  const actorCount = Math.max(
    1,
    input.actorCount ??
      (input.otherActors ? 1 + input.otherActors.length : input.secondarySubjectWorld ? 2 : 1)
  );
  const multiDistMul =
    isPropTarget ||
    input.intent === 'reaction' ||
    input.intent === 'insert' ||
    isTightFraming
      ? 1.0
      : framing === 'group_shot' || actorCount >= 3
        ? 1.28
        : framing === 'two_shot' || actorCount === 2
          ? 1.14
          : 1.0;

  // Intent-specific vertical framing budget (distinct visual ratios per R23 while honoring headroom invariants)
  const intentHeightSpanFactor: Record<CameraIntent, { p9x16: number; p16x9: number; fov: number; elDeg: number }> = {
    establishing_wide: { p9x16: 3.10, p16x9: 2.65, fov: 58, elDeg: 10 },
    reveal_pullback: { p9x16: 2.45, p16x9: 2.15, fov: 52, elDeg: 8 },
    readable_action: { p9x16: 1.86, p16x9: 1.62, fov: 44, elDeg: 4.5 },
    orbit: { p9x16: 1.98, p16x9: 1.72, fov: 45, elDeg: 6 },
    ots: { p9x16: 1.76, p16x9: 1.56, fov: 44, elDeg: isPortrait ? 7.5 : 5.0 },
    reaction: { p9x16: 1.18, p16x9: 1.04, fov: 35, elDeg: 2.5 },
    insert: { p9x16: 1.05, p16x9: 0.92, fov: 33, elDeg: 3.5 },
    low_angle: { p9x16: 1.78, p16x9: 1.54, fov: 46, elDeg: -16 },
    high_angle: { p9x16: 2.22, p16x9: 1.94, fov: 48, elDeg: 30 },
  };
  const cfg = intentHeightSpanFactor[input.intent] ?? intentHeightSpanFactor.readable_action;

  // §3.6 Anchor-driven distinct framing spec when explicit `framing` is requested
  const anchorSpec =
    framing && anchors && !isPropTarget
      ? solveAnchorFramingSpec({ framing, aspect: input.aspect, anchors, actorCount })
      : null;

  const maxAllowedFov = anchorSpec
    ? anchorSpec.maxFovDeg
    : input.intent === 'establishing_wide' || input.intent === 'reveal_pullback'
      ? 68
      : 58;
  let fovDeg = THREE.MathUtils.clamp(
    input.baseFovDeg ?? anchorSpec?.fovDeg ?? cfg.fov,
    anchorSpec ? 22 : 30,
    maxAllowedFov
  );
  const halfFovRad = THREE.MathUtils.degToRad(fovDeg * 0.5);

  // Compute required visible vertical span at subject plane from real anatomical anchors
  const baseHeightMul = isPortrait ? cfg.p9x16 : cfg.p16x9;
  const propSpanMul = isPropTarget ? Math.max(1.45, baseHeightMul * 1.15) : baseHeightMul;
  const lyingIntentSpan =
    isLying && anchors
      ? Math.max(0.95, anchors.bodyLengthM * (input.intent === 'reaction' ? 0.65 : 1.05))
      : charHeightM;
  const visibleHeightM = anchorSpec
    ? anchorSpec.visibleHeightM
    : lyingIntentSpan * propSpanMul * Math.min(1.18, multiDistMul);

  const minPortraitDist = isPropTarget
    ? Math.max(0.75, headRadiusM * 4.0)
    : anchorSpec
      ? anchorSpec.minDistM
      : input.intent === 'insert'
        ? Math.max(1.05, headRadiusM * 3.8)
        : input.intent === 'reaction'
          ? Math.max(1.22, headRadiusM * 4.4)
          : Math.max(1.55, headRadiusM * 5.6);
  const minLandscapeDist = isPropTarget
    ? Math.max(0.68, headRadiusM * 3.5)
    : anchorSpec
      ? anchorSpec.minDistM * 0.92
      : input.intent === 'insert'
        ? Math.max(0.92, headRadiusM * 3.4)
        : input.intent === 'reaction'
          ? Math.max(1.08, headRadiusM * 4.0)
          : Math.max(1.38, headRadiusM * 4.8);

  let desiredDist = Math.max(
    isPortrait ? minPortraitDist : minLandscapeDist,
    visibleHeightM / (2 * Math.tan(halfFovRad))
  );

  // Subtle deterministic slow push-in (3.5%) so shots feel alive without jitter
  if (typeof input.pushProgress01 === 'number' && input.pushProgress01 >= 0) {
    const p = THREE.MathUtils.clamp(input.pushProgress01, 0, 1);
    const easedPush = easeInOutSine(p);
    desiredDist *= 1.02 - easedPush * 0.045;
  }

  // Horizontal fit: multi-person shots (`two_shot`, `group_shot`, or standard pair shots) keep ALL subjects inside frame
  const isPairShot =
    !isPropTarget &&
    Boolean(input.secondarySubjectWorld || (input.otherActors && input.otherActors.length > 0)) &&
    input.intent !== 'reaction' &&
    input.intent !== 'insert' &&
    input.intent !== 'ots' &&
    !isTightFraming;
  let groupCenterX = isLying && anchors ? anchors.chestWorld[0] : sx;
  let groupCenterZ = isLying && anchors ? anchors.chestWorld[2] : sz;
  if (isPairShot) {
    const pts: { x: number; z: number }[] = [{ x: sx, z: sz }];
    if (framing === 'group_shot' && input.otherActors && input.otherActors.length > 0) {
      for (const a of input.otherActors) pts.push({ x: a.feetWorld[0], z: a.feetWorld[2] });
    } else if (input.secondarySubjectWorld) {
      pts.push({ x: input.secondarySubjectWorld[0], z: input.secondarySubjectWorld[2] });
    }
    if (pts.length >= 2) {
      let minPX = Infinity;
      let maxPX = -Infinity;
      let minPZ = Infinity;
      let maxPZ = -Infinity;
      for (const p of pts) {
        if (p.x < minPX) minPX = p.x;
        if (p.x > maxPX) maxPX = p.x;
        if (p.z < minPZ) minPZ = p.z;
        if (p.z > maxPZ) maxPZ = p.z;
      }
      const spanXZ = Math.hypot(maxPX - minPX, maxPZ - minPZ);
      const halfWidthM = spanXZ * 0.5 + (framing === 'group_shot' ? 0.55 : 0.45);
      const hFitDist = (halfWidthM * 1.08) / (Math.tan(halfFovRad) * aspectRatio);
      desiredDist = Math.max(desiredDist, hFitDist);
      if (framing === 'group_shot') {
        groupCenterX = (minPX + maxPX) * 0.5;
        groupCenterZ = (minPZ + maxPZ) * 0.5;
      }
    }
  }

  // Compute dialogue pair midpoint & 180-degree axis normal if partner exists
  const dialogueOriginXZ: readonly [number, number] | null = input.secondarySubjectWorld
    ? [
        (sx + input.secondarySubjectWorld[0]) * 0.5,
        (sz + input.secondarySubjectWorld[2]) * 0.5,
      ]
    : null;
  const axisNormalXZ = input.dialogueAxisNormalXZ ?? null;

  // Compute horizontal look anchor & azimuth
  let ax = isLying && anchors
    ? (isTightFraming || input.intent === 'reaction' ? anchors.headCenterWorld[0] : anchors.chestWorld[0])
    : framing === 'group_shot'
      ? groupCenterX
      : sx;
  let az = isLying && anchors
    ? (isTightFraming || input.intent === 'reaction' ? anchors.headCenterWorld[2] : anchors.chestWorld[2])
    : framing === 'group_shot'
      ? groupCenterZ
      : sz;
  let azimuthRad: number;
  // §3.4 Lying posture uses elevated 3/4 head-side angle (~32–36°), never flat/foot-end
  const baseElDeg = isLying
    ? Math.max(28, Math.min(40, cfg.elDeg + 26))
    : isPropTarget && input.intent === 'low_angle'
      ? -4
      : cfg.elDeg;
  let elevationRad = THREE.MathUtils.degToRad(baseElDeg) + (input.elevationOffsetRad ?? 0);
  let otsForegroundEdgeFraction: number | null = null;

  if (input.intent === 'ots' && input.secondarySubjectWorld && !isPropTarget) {
    // Standardized OTS dialogue framing (15–22% foreground edge on 9:16, 180-degree axis locked):
    const [fx, , fz] = input.secondarySubjectWorld;
    const toSpeakerX = sx - fx;
    const toSpeakerZ = sz - fz;
    const pairDist = Math.max(0.95, Math.hypot(toSpeakerX, toSpeakerZ));
    // Direction from speaker back toward foreground actor (camera sits behind foreground actor)
    const backYaw = Math.atan2(fx - sx, fz - sz);
    const hFovRad = 2 * Math.atan(Math.tan(halfFovRad) * aspectRatio);
    // Lateral offset calibrated so foreground sits cleanly in outer edge (<= 20% area, <= 24% intrusion on 16:9)
    const lateralOffsetRad = isPortrait
      ? THREE.MathUtils.clamp(hFovRad * 0.74, 0.34, 0.52)
      : THREE.MathUtils.clamp(hFovRad * 0.48, 0.36, 0.50);

    // Choose shoulder side that strictly obeys the locked 180-degree dialogue axis when provided
    let sideSign = sx >= fx ? -1 : 1;
    if (axisNormalXZ && dialogueOriginXZ) {
      const azPlus = backYaw + lateralOffsetRad;
      const azMinus = backYaw - lateralOffsetRad;
      const probeDist = Math.max(desiredDist, pairDist + (isPortrait ? 1.45 : 1.42));
      const dotPlus =
        (sx + Math.sin(azPlus) * probeDist - dialogueOriginXZ[0]) * axisNormalXZ[0] +
        (sz + Math.cos(azPlus) * probeDist - dialogueOriginXZ[1]) * axisNormalXZ[1];
      const dotMinus =
        (sx + Math.sin(azMinus) * probeDist - dialogueOriginXZ[0]) * axisNormalXZ[0] +
        (sz + Math.cos(azMinus) * probeDist - dialogueOriginXZ[1]) * axisNormalXZ[1];
      sideSign = dotPlus >= dotMinus ? 1 : -1;
    }

    azimuthRad = input.azimuthOverrideRad ?? backYaw + sideSign * lateralOffsetRad;
    // Keep camera well behind foreground actor so foreground occupies <= 18% frame area and never blocks face
    desiredDist = Math.max(desiredDist, pairDist + (isPortrait ? 1.45 : 1.42));
    // Slight look bias toward midpoint (6% on 9:16, 12% on 16:9) so speaker face & hands stay completely clear
    const otsBlend = isPortrait ? 0.06 : 0.12;
    ax = sx * (1 - otsBlend) + fx * otsBlend;
    az = sz * (1 - otsBlend) + fz * otsBlend;
  } else {
    // Blend look target gently toward partner for two-person non-reaction shots;
    // explicit `framing=two_shot` centers cleanly between both characters (left/right thirds!)
    const partnerBlend =
      !isPropTarget &&
      input.secondarySubjectWorld &&
      input.intent !== 'reaction' &&
      input.intent !== 'insert' &&
      !isTightFraming
        ? framing === 'two_shot'
          ? 0.48
          : isPortrait
            ? 0.24 // keep active speaker prominent in narrow 9:16 frames with partner beside them
            : 0.38
        : 0;
    if (partnerBlend > 0 && input.secondarySubjectWorld) {
      ax = sx * (1 - partnerBlend) + input.secondarySubjectWorld[0] * partnerBlend;
      az = sz * (1 - partnerBlend) + input.secondarySubjectWorld[2] * partnerBlend;
    }

    if (input.azimuthOverrideRad !== undefined) {
      azimuthRad = input.azimuthOverrideRad;
    } else if (isLying && anchors) {
      // §3.4 Lying actor camera: 3/4 elevated from HEAD side (never from feet!)
      const headAxisYaw = Math.atan2(anchors.bodyUpAxis[0], anchors.bodyUpAxis[2]);
      const sideOffsetRad = THREE.MathUtils.degToRad(62);
      const azPlus = headAxisYaw + sideOffsetRad;
      const azMinus = headAxisYaw - sideOffsetRad;
      // Pick the 3/4 head-side that has more room clearance inside roomBounds (or favors +Z audience side)
      const scoreSide = (azCand: number): number => {
        const px = ax + Math.sin(azCand) * desiredDist;
        const pz = az + Math.cos(azCand) * desiredDist;
        if (!input.roomBounds) return pz;
        const b = input.roomBounds;
        const marginX = Math.min(px - b.minX, b.maxX - px);
        const marginZ = Math.min(pz - b.minZ, b.maxZ - pz);
        return Math.min(marginX, marginZ) * 4 + pz * 0.25;
      };
      azimuthRad = scoreSide(azPlus) >= scoreSide(azMinus) ? azPlus : azMinus;
    } else if (input.hintCameraPos) {
      const hdx = input.hintCameraPos[0] - ax;
      const hdz = input.hintCameraPos[2] - az;
      if (Math.hypot(hdx, hdz) > 0.08) {
        azimuthRad = Math.atan2(hdx, hdz);
      } else {
        azimuthRad = input.subjectYawRad + 0.22;
      }
    } else {
      azimuthRad = input.subjectYawRad + (input.intent === 'reaction' ? 0.14 : 0.26);
    }

    // Strict frontal hemisphere safeguard (unless explicit pan/tilt, insert, allowBackView, lying, or explicit azimuthOverride)
    if (
      input.azimuthOverrideRad === undefined &&
      !input.hasExplicitOrient &&
      !input.allowBackView &&
      !isLying &&
      input.intent !== 'insert'
    ) {
      const dotFront =
        Math.sin(azimuthRad) * Math.sin(input.subjectYawRad) +
        Math.cos(azimuthRad) * Math.cos(input.subjectYawRad);
      if (dotFront < 0.50) {
        const sideSign =
          input.secondarySubjectWorld && input.intent !== 'reaction'
            ? Math.sin(
                Math.atan2(input.secondarySubjectWorld[0] - sx, input.secondarySubjectWorld[2] - sz) -
                  input.subjectYawRad
              ) >= 0
              ? 1
              : -1
            : 1;
        azimuthRad = input.subjectYawRad + sideSign * (input.intent === 'reaction' ? 0.18 : 0.34);
      }
    }

    // Enforce locked 180-degree dialogue axis side if provided (mirrors azimuth to locked hemisphere)
    if (input.azimuthOverrideRad === undefined && axisNormalXZ && dialogueOriginXZ) {
      const testX = ax + Math.sin(azimuthRad) * desiredDist;
      const testZ = az + Math.cos(azimuthRad) * desiredDist;
      const sideDot =
        (testX - dialogueOriginXZ[0]) * axisNormalXZ[0] +
        (testZ - dialogueOriginXZ[1]) * axisNormalXZ[1];
      if (sideDot < 0.12) {
        const normalYaw = Math.atan2(axisNormalXZ[0], axisNormalXZ[1]);
        const relOffset = Math.atan2(
          Math.sin(azimuthRad - normalYaw),
          Math.cos(azimuthRad - normalYaw)
        );
        // Fold azimuth onto the locked side within ±58° of the dialogue axis normal
        azimuthRad = normalYaw + THREE.MathUtils.clamp(relOffset * 0.45, -0.85, 0.85);
      }
    }

    // Clean Single Framing (`reaction` / `insert` with nearby `partner`) across BOTH 9:16 AND 16:9:
    // Push partner's 2D head bounding box completely outside frame edges (`|ndcX| > 1.02`) so
    // zero half-clipped faces ever peek into solo reaction/insert shots.
    if (
      input.azimuthOverrideRad === undefined &&
      (input.intent === 'reaction' || input.intent === 'insert') &&
      input.secondarySubjectWorld
    ) {
      const [px, py, pz] = input.secondarySubjectWorld;
      const probeY = Math.max(sy + 0.42, sy + charHeightM * 0.65);
      const partnerHeadCenter: readonly [number, number, number] = [px, py + charHeightM * 0.72, pz];
      const partnerHeadR = headRadiusM * 1.05;

      const evalPartnerClearance = (candAz: number, candFov: number): { outside: boolean; margin: number } => {
        const cPos: [number, number, number] = [
          ax + Math.sin(candAz) * desiredDist,
          probeY,
          az + Math.cos(candAz) * desiredDist,
        ];
        const box = projectSphereScreenBox2D(
          cPos,
          [ax, sy + charHeightM * 0.62, az],
          candFov,
          aspectRatio,
          partnerHeadCenter,
          partnerHeadR
        );
        if (!box.inFront) return { outside: true, margin: 99 };
        if (box.minX >= 1.02) return { outside: true, margin: box.minX - 1.0 };
        if (box.maxX <= -1.02) return { outside: true, margin: -1.0 - box.maxX };
        // Inside or clipped at edge: return signed distance toward nearest outside edge
        const toRight = box.minX - 1.0;
        const toLeft = -1.0 - box.maxX;
        return { outside: false, margin: Math.max(toRight, toLeft) };
      };

      const baseClr = evalPartnerClearance(azimuthRad, fovDeg);
      if (!baseClr.outside) {
        const axisOk = (candAz: number): boolean => {
          if (!axisNormalXZ || !dialogueOriginXZ) return true;
          const cxT = ax + Math.sin(candAz) * desiredDist;
          const czT = az + Math.cos(candAz) * desiredDist;
          return (
            (cxT - dialogueOriginXZ[0]) * axisNormalXZ[0] +
              (czT - dialogueOriginXZ[1]) * axisNormalXZ[1] >
            0.08
          );
        };

        let bestAz = azimuthRad;
        let bestFov = fovDeg;
        let bestMargin = baseClr.margin;
        let solved = false;

        // First try clean azimuth shifts (preserving natural frontal angle & 180-deg axis)
        for (const deg of [12, 18, 25, 32, 40]) {
          const shift = THREE.MathUtils.degToRad(deg);
          for (const candAz of [azimuthRad + shift, azimuthRad - shift]) {
            if (!axisOk(candAz)) continue;
            const res = evalPartnerClearance(candAz, fovDeg);
            if (res.margin > bestMargin) {
              bestMargin = res.margin;
              bestAz = candAz;
            }
            if (res.outside) {
              bestAz = candAz;
              solved = true;
              break;
            }
          }
          if (solved) break;
        }

        // If wide 16:9 still captures partner near frame edge, tighten focal lens slightly (down to 28°)
        if (!solved) {
          for (const tightFov of [Math.max(28, fovDeg - 5), Math.max(26, fovDeg - 10), Math.max(24, fovDeg - 14)]) {
            for (const deg of [0, 14, 24, 34, 42]) {
              const shift = THREE.MathUtils.degToRad(deg);
              const cands = deg === 0 ? [bestAz] : [azimuthRad + shift, azimuthRad - shift];
              for (const candAz of cands) {
                if (!axisOk(candAz)) continue;
                const res = evalPartnerClearance(candAz, tightFov);
                if (res.margin > bestMargin) {
                  bestMargin = res.margin;
                  bestAz = candAz;
                  bestFov = tightFov;
                }
                if (res.outside) {
                  bestAz = candAz;
                  bestFov = tightFov;
                  solved = true;
                  break;
                }
              }
              if (solved) break;
            }
            if (solved) break;
          }
        }

        azimuthRad = bestAz;
        fovDeg = bestFov;
      }
    }
  }

  // Analytical vertical target to place headTopY cleanly at desired headroom (or center prop / ECU face cleanly)
  const desiredTopFrac = anchorSpec ? anchorSpec.desiredHeadTopFrac : inv.targetTopFraction;
  const minTopFrac = anchorSpec
    ? anchorSpec.desiredHeadTopFrac !== null
      ? Math.max(0.06, anchorSpec.desiredHeadTopFrac - 0.03)
      : null
    : inv.minTopFraction;

  const computeTargetYForHeadroom = (distM: number, fovD: number, targetTopFrac: number | null): number => {
    if (isPropTarget) {
      return sy + charHeightM * 0.5;
    }
    if (anchorSpec && targetTopFrac === null) {
      return anchorSpec.targetY;
    }
    if (isLying && anchors) {
      return anchorSpec ? anchorSpec.targetY : (isTightFraming || input.intent === 'reaction' ? anchors.headCenterWorld[1] : anchors.chestWorld[1]);
    }
    if (anchorSpec) {
      return anchorSpec.targetY;
    }
    const halfSpan = distM * Math.tan(THREE.MathUtils.degToRad(fovD * 0.5));
    const desiredHeadOffsetAboveCenter = (1 - 2 * (targetTopFrac ?? inv.targetTopFraction)) * halfSpan;
    const rawTargetY = headTopY - desiredHeadOffsetAboveCenter;
    return THREE.MathUtils.clamp(rawTargetY, sy + charHeightM * 0.22, headTopY - 0.05);
  };

  let targetY = computeTargetYForHeadroom(desiredDist, fovDeg, desiredTopFrac);
  const cosEl = Math.cos(elevationRad);
  const sinEl = Math.sin(elevationRad);
  const minCamFloorY = isPropTarget
    ? Math.max(0.22, sy + 0.14)
    : input.intent === 'low_angle'
      ? Math.max(0.24, sy + 0.24)
      : isLying
        ? Math.max(0.75, headTopY + 0.35)
        : sy + 0.42;
  let camPos: [number, number, number] = [
    ax + Math.sin(azimuthRad) * cosEl * desiredDist,
    Math.max(minCamFloorY, targetY + sinEl * desiredDist),
    az + Math.cos(azimuthRad) * cosEl * desiredDist,
  ];

  // Smart wall collision clamp (azimuth sweep & elevation lift BEFORE shortening distance)
  let wallClamp: SmartWallClampResult | null = null;
  if (input.roomBounds) {
    wallClamp = solveSmartWallClampedPosition({
      desiredPos: camPos,
      targetPos: [ax, targetY, az],
      roomBounds: input.roomBounds,
      headRadiusM,
      aspect: input.aspect,
      subjectForwardYawRad: input.subjectYawRad,
      enforceFrontHemisphere:
        !input.hasExplicitOrient && !input.allowBackView && !isLying && input.intent !== 'insert' && input.intent !== 'ots',
      dialogueAxisNormalXZ: axisNormalXZ,
      dialogueAxisOriginXZ: dialogueOriginXZ,
    });
    camPos = [wallClamp.position[0], wallClamp.position[1], wallClamp.position[2]];
  }

  // Re-adjust FOV if wall clamp pulled camera closer than desired (preserves wide_shot <= 45% & distinct framings!)
  const actualDist = Math.max(
    0.55,
    Math.hypot(camPos[0] - ax, camPos[1] - targetY, camPos[2] - az)
  );
  if (actualDist < desiredDist * 0.96) {
    const neededFov =
      (2 * Math.atan(visibleHeightM / (2 * actualDist)) * 180) / Math.PI;
    fovDeg = THREE.MathUtils.clamp(neededFov, fovDeg, maxAllowedFov);
  }

  // Exact projection headroom lock (skipped for ECU where crown intentionally crops above frame edge,
  // and for lying shots where elevated 3/4 centers cleanly on face/chest)
  const headCrownPoint: readonly [number, number, number] = anchors
    ? anchors.headTopWorld
    : [sx, headTopY, sz];
  let target: [number, number, number] = [ax, targetY, az];
  let proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, headCrownPoint);

  if (desiredTopFrac !== null && minTopFrac !== null && !isPropTarget && !isLying) {
    const minTargetY = sy + charHeightM * 0.34;
    const isWideOrFullAnchor = Boolean(
      anchorSpec &&
        (framing === 'wide_shot' ||
          framing === 'full_body' ||
          framing === 'two_shot' ||
          framing === 'group_shot')
    );
    for (let iter = 0; iter < 4; iter++) {
      // For wide/full/two/group anchor framings, only lift targetY when headroom is too tight;
      // never yank the camera downward toward the floor when ample sky/environment headroom exists!
      if (isWideOrFullAnchor && proj.topFraction >= minTopFrac) break;
      const err = desiredTopFrac - proj.topFraction;
      if (Math.abs(err) < 0.004 && proj.topFraction >= minTopFrac) break;
      const distToHead = Math.max(
        0.55,
        Math.hypot(camPos[0] - headCrownPoint[0], camPos[1] - headCrownPoint[1], camPos[2] - headCrownPoint[2])
      );
      const viewHeightAtSubject = 2 * distToHead * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
      targetY += err * viewHeightAtSubject * 0.92;
      targetY = THREE.MathUtils.clamp(targetY, minTargetY, headTopY + 0.65);
      target = [ax, targetY, az];
      proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, headCrownPoint);
    }

    if (proj.topFraction < minTopFrac) {
      fovDeg = Math.min(maxAllowedFov, fovDeg + 4);
      const distToHead = Math.max(
        0.55,
        Math.hypot(camPos[0] - headCrownPoint[0], camPos[1] - headCrownPoint[1], camPos[2] - headCrownPoint[2])
      );
      const viewHeightAtSubject = 2 * distToHead * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
      targetY = THREE.MathUtils.clamp(
        targetY + (minTopFrac + 0.015 - proj.topFraction) * viewHeightAtSubject,
        minTargetY,
        headTopY + 0.65
      );
      target = [ax, targetY, az];
      proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, headCrownPoint);
    }
  }

  // Verify OTS 2D head bounding-box clearance (foreground head bbox NEVER overlaps speaker face bbox)
  // AND foreground actor occupies <= 22% of frame edge on 9:16
  if (input.intent === 'ots' && input.secondarySubjectWorld) {
    const [fx, fy, fz] = input.secondarySubjectWorld;
    const fgHeadCenter: readonly [number, number, number] = [fx, fy + charHeightM * 0.72, fz];
    const spkFaceCenter: readonly [number, number, number] = [sx, sy + charHeightM * 0.72, sz];
    const fgHeadR = headRadiusM * 1.08;
    const spkFaceR = headRadiusM * 0.98;

    const checkOtsOverlap = (cPos: [number, number, number], tPos: [number, number, number]): boolean => {
      const fgBox = projectSphereScreenBox2D(cPos, tPos, fovDeg, aspectRatio, fgHeadCenter, fgHeadR);
      const spkBox = projectSphereScreenBox2D(cPos, tPos, fovDeg, aspectRatio, spkFaceCenter, spkFaceR);
      return fgBox.inFront && spkBox.inFront && boxesOverlap2D(fgBox, spkBox, 0.025);
    };

    // If foreground actor head 2D bbox overlaps speaker face bbox, widen lateral azimuth & gently raise elevation
    if (checkOtsOverlap(camPos, target)) {
      const backYaw = Math.atan2(fx - sx, fz - sz);
      const curAz = Math.atan2(camPos[0] - ax, camPos[2] - az);
      let rel = curAz - backYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const sideSign = rel >= 0 ? 1 : -1;
      const curDist = Math.max(1.2, Math.hypot(camPos[0] - ax, camPos[2] - az));

      for (let step = 1; step <= 6; step++) {
        const tryAz = curAz + sideSign * THREE.MathUtils.degToRad(step * 6.5);
        const tryY = Math.min(
          input.roomBounds ? input.roomBounds.maxY - 0.12 : camPos[1] + 0.85,
          camPos[1] + step * 0.11
        );
        let candPos: [number, number, number] = [
          ax + Math.sin(tryAz) * curDist,
          tryY,
          az + Math.cos(tryAz) * curDist,
        ];
        if (input.roomBounds) {
          candPos = [
            THREE.MathUtils.clamp(candPos[0], input.roomBounds.minX, input.roomBounds.maxX),
            THREE.MathUtils.clamp(candPos[1], input.roomBounds.minY, input.roomBounds.maxY),
            THREE.MathUtils.clamp(candPos[2], input.roomBounds.minZ, input.roomBounds.maxZ),
          ];
        }
        // Re-lock vertical headroom for the elevated/widened candidate
        let candTarget: [number, number, number] = [target[0], target[1], target[2]];
        let pTest = projectTopFraction(candPos, candTarget, fovDeg, aspectRatio, [sx, headTopY, sz]);
        for (let k = 0; k < 2; k++) {
          const err = inv.targetTopFraction - pTest.topFraction;
          if (Math.abs(err) < 0.008) break;
          const dH = Math.max(0.7, Math.hypot(candPos[0] - sx, candPos[1] - headTopY, candPos[2] - sz));
          candTarget = [
            candTarget[0],
            THREE.MathUtils.clamp(
              candTarget[1] + err * 2 * dH * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * 0.9,
              sy + 0.15,
              headTopY + 0.65
            ),
            candTarget[2],
          ];
          pTest = projectTopFraction(candPos, candTarget, fovDeg, aspectRatio, [sx, headTopY, sz]);
        }

        if (!checkOtsOverlap(candPos, candTarget)) {
          camPos = candPos;
          target = candTarget;
          proj = pTest;
          break;
        }
      }
    }

    const measureOtsEdge = (tPos: [number, number, number]): { edge: number; fgScreenX: number } => {
      _scratchCam.fov = fovDeg;
      _scratchCam.aspect = aspectRatio;
      _scratchCam.position.set(camPos[0], camPos[1], camPos[2]);
      _scratchCam.lookAt(tPos[0], tPos[1], tPos[2]);
      _scratchCam.updateProjectionMatrix();
      _scratchCam.updateMatrixWorld(true);
      _scratchForeProj.set(fx, fy + charHeightM * 0.62, fz).project(_scratchCam);
      const sx01 = (_scratchForeProj.x + 1) * 0.5;
      return {
        edge: Math.min(Math.max(0, sx01), Math.max(0, 1 - sx01)),
        fgScreenX: sx01,
      };
    };

    let m = measureOtsEdge(target);
    // If wall clamping pushed foreground past 21.5% on 9:16, pan target cleanly away from foreground shoulder
    if (isPortrait && m.edge > 0.215) {
      const fwdX = target[0] - camPos[0];
      const fwdZ = target[2] - camPos[2];
      const fwdLen = Math.max(0.1, Math.hypot(fwdX, fwdZ));
      const rightX = -fwdZ / fwdLen;
      const rightZ = fwdX / fwdLen;
      const shiftDir = m.fgScreenX < 0.5 ? 1 : -1;
      const halfWidthAtTarget =
        fwdLen * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * aspectRatio;
      const neededShift = (m.edge - 0.175) * 2 * halfWidthAtTarget * 0.85;
      const shiftedTarget: [number, number, number] = [
        target[0] + rightX * shiftDir * neededShift,
        target[1],
        target[2] + rightZ * shiftDir * neededShift,
      ];
      const m2 = measureOtsEdge(shiftedTarget);
      if (m2.edge < m.edge) {
        target = shiftedTarget;
        m = m2;
        proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, [sx, headTopY, sz]);
      }
    }
    otsForegroundEdgeFraction = m.edge;
  }

  // Post-wall-clamp solo single-framing safety check for `reaction` / `insert`:
  // If wall clamping pulled partner's face back into the frame edge, pan target slightly away from partner
  if (
    input.azimuthOverrideRad === undefined &&
    (input.intent === 'reaction' || input.intent === 'insert') &&
    input.secondarySubjectWorld
  ) {
    const [px, py, pz] = input.secondarySubjectWorld;
    const pCenter: readonly [number, number, number] = [px, py + charHeightM * 0.72, pz];
    const pRadius = headRadiusM * 1.05;
    let pBox = projectSphereScreenBox2D(camPos, target, fovDeg, aspectRatio, pCenter, pRadius);
    if (pBox.inFront && pBox.maxX > -1.0 && pBox.minX < 1.0) {
      // Tighten FOV gently and/or pan target away from partner (keeping speaker comfortably framed)
      const fwdX = target[0] - camPos[0];
      const fwdZ = target[2] - camPos[2];
      const fwdLen = Math.max(0.25, Math.hypot(fwdX, fwdZ));
      const rightX = -fwdZ / fwdLen;
      const rightZ = fwdX / fwdLen;
      const awaySign = pBox.ndcCenterX >= 0 ? -1 : 1;
      for (let k = 1; k <= 5; k++) {
        const candFov = Math.max(24, fovDeg - k * 2.5);
        const shiftM = k * 0.075;
        const candTarget: [number, number, number] = [
          target[0] + rightX * awaySign * shiftM,
          target[1],
          target[2] + rightZ * awaySign * shiftM,
        ];
        const testBox = projectSphereScreenBox2D(camPos, candTarget, candFov, aspectRatio, pCenter, pRadius);
        const spkBox = projectSphereScreenBox2D(camPos, candTarget, candFov, aspectRatio, [sx, sy + charHeightM * 0.72, sz], headRadiusM * 0.9);
        const spkSafe = spkBox.inFront && spkBox.minX > -0.82 && spkBox.maxX < 0.82;
        if (spkSafe && (!testBox.inFront || testBox.minX >= 1.02 || testBox.maxX <= -1.02)) {
          fovDeg = candFov;
          target = candTarget;
          proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, [sx, headTopY, sz]);
          break;
        }
      }
      // Re-verify vertical headroom after FOV tighten
      if (proj.topFraction < inv.minTopFraction) {
        const dH = Math.max(0.7, Math.hypot(camPos[0] - sx, camPos[1] - headTopY, camPos[2] - sz));
        const viewH = 2 * dH * Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
        target = [
          target[0],
          THREE.MathUtils.clamp(target[1] + (inv.targetTopFraction - proj.topFraction) * viewH, sy + 0.15, headTopY + 0.65),
          target[2],
        ];
        proj = projectTopFraction(camPos, target, fovDeg, aspectRatio, [sx, headTopY, sz]);
      }
    }
  }

  return {
    position: camPos,
    target,
    fovDeg: Number(fovDeg.toFixed(2)),
    headTopFraction: Number(proj.topFraction.toFixed(4)),
    otsForegroundEdgeFraction:
      otsForegroundEdgeFraction !== null ? Number(otsForegroundEdgeFraction.toFixed(4)) : null,
    wallClamp,
  };
}

export interface ScreenBox2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly ndcCenterX: number;
  readonly ndcCenterY: number;
  readonly inFront: boolean;
}

const _boxCenterVec = new THREE.Vector3();
const _boxSampleVec = new THREE.Vector3();
const _boxRightVec = new THREE.Vector3();
const _boxUpVec = new THREE.Vector3();
const _boxFwdVec = new THREE.Vector3();

/**
 * Projects a world-space sphere (center + radius) into a tight 2D NDC bounding box `[-1..1]`.
 * Zero-GC using module-scope scratch vectors.
 */
export function projectSphereScreenBox2D(
  camPos: readonly [number, number, number],
  target: readonly [number, number, number],
  fovDeg: number,
  aspectRatio: number,
  worldCenter: readonly [number, number, number],
  radiusM: number
): ScreenBox2D {
  _scratchCam.fov = fovDeg;
  _scratchCam.aspect = aspectRatio;
  _scratchCam.position.set(camPos[0], camPos[1], camPos[2]);
  _scratchCam.lookAt(target[0], target[1], target[2]);
  _scratchCam.updateProjectionMatrix();
  _scratchCam.updateMatrixWorld(true);

  _boxCenterVec.set(worldCenter[0], worldCenter[1], worldCenter[2]);
  _boxFwdVec.set(target[0] - camPos[0], target[1] - camPos[1], target[2] - camPos[2]).normalize();
  const depthAlongFwd =
    (worldCenter[0] - camPos[0]) * _boxFwdVec.x +
    (worldCenter[1] - camPos[1]) * _boxFwdVec.y +
    (worldCenter[2] - camPos[2]) * _boxFwdVec.z;

  if (depthAlongFwd <= 0.12) {
    return {
      minX: 99,
      maxX: 99,
      minY: 99,
      maxY: 99,
      ndcCenterX: 99,
      ndcCenterY: 99,
      inFront: false,
    };
  }

  _boxRightVec.setFromMatrixColumn(_scratchCam.matrixWorld, 0).normalize();
  _boxUpVec.setFromMatrixColumn(_scratchCam.matrixWorld, 1).normalize();

  _boxSampleVec.copy(_boxCenterVec).project(_scratchCam);
  const ndcCenterX = _boxSampleVec.x;
  const ndcCenterY = _boxSampleVec.y;

  let minX = ndcCenterX;
  let maxX = ndcCenterX;
  let minY = ndcCenterY;
  let maxY = ndcCenterY;

  const r = Math.max(0.02, radiusM);
  for (const sx of [-1, 1]) {
    _boxSampleVec.copy(_boxCenterVec).addScaledVector(_boxRightVec, sx * r).project(_scratchCam);
    if (_boxSampleVec.x < minX) minX = _boxSampleVec.x;
    if (_boxSampleVec.x > maxX) maxX = _boxSampleVec.x;
  }
  for (const sy of [-1, 1]) {
    _boxSampleVec.copy(_boxCenterVec).addScaledVector(_boxUpVec, sy * r).project(_scratchCam);
    if (_boxSampleVec.y < minY) minY = _boxSampleVec.y;
    if (_boxSampleVec.y > maxY) maxY = _boxSampleVec.y;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    ndcCenterX,
    ndcCenterY,
    inFront: true,
  };
}

/**
 * Returns true if two 2D NDC bounding boxes overlap (with optional safety padding in NDC units).
 */
export function boxesOverlap2D(a: ScreenBox2D, b: ScreenBox2D, pad = 0.02): boolean {
  if (!a.inFront || !b.inFront) return false;
  return (
    a.minX - pad < b.maxX &&
    a.maxX + pad > b.minX &&
    a.minY - pad < b.maxY &&
    a.maxY + pad > b.minY
  );
}

export interface SubtitleSafeZoneGuardInput {
  readonly camPos: readonly [number, number, number];
  readonly camTarget: readonly [number, number, number];
  readonly fovDeg: number;
  readonly aspectRatio: number;
  readonly objectPos: readonly [number, number, number];
  readonly objectHeightM: number;
  readonly speakerPos?: readonly [number, number, number] | null;
  /** Bottom subtitle safe zone height fraction (default 0.18 => bottom 18% of 9:16 screen => NDC y < -0.64) */
  readonly subtitleBottomFraction?: number;
}

export interface SubtitleSafeZoneGuardResult {
  readonly position: readonly [number, number, number];
  readonly adjusted: boolean;
  readonly ndcY: number;
}

/**
 * Subtitle Safe Zone Guard for free-standing `@object` (`interact=none`) on 9:16 portrait frames:
 * Keeps grounded objects firmly ON THE FLOOR (`y` unchanged!) and pushes `z` depth cleanly away
 * from the camera whenever an object would fall into the bottom 18% karaoke subtitle band or
 * occlude the speaker's lower legs close to the lens.
 */
export function applySubtitleSafeZoneGuard(
  input: SubtitleSafeZoneGuardInput
): SubtitleSafeZoneGuardResult {
  const isPortrait = input.aspectRatio < 0.85;
  const subFrac = input.subtitleBottomFraction ?? 0.18;
  const minSafeNdcY = -1 + subFrac * 2; // -0.64 for bottom 18%

  let ox = input.objectPos[0];
  const oy = input.objectPos[1];
  let oz = input.objectPos[2];
  const sampleY = oy + Math.max(0.22, input.objectHeightM * 0.5);

  const evalNdc = (x: number, z: number) =>
    projectSphereScreenBox2D(
      input.camPos,
      input.camTarget,
      input.fovDeg,
      input.aspectRatio,
      [x, sampleY, z],
      0.16
    );

  let box = evalNdc(ox, oz);
  if (!isPortrait || !box.inFront) {
    return { position: [ox, oy, oz], adjusted: false, ndcY: box.ndcCenterY };
  }

  const fwdX = input.camTarget[0] - input.camPos[0];
  const fwdZ = input.camTarget[2] - input.camPos[2];
  const fwdLen = Math.max(0.1, Math.hypot(fwdX, fwdZ));
  const dirX = fwdX / fwdLen;
  const dirZ = fwdZ / fwdLen;

  const isLegOccluding = (x: number, z: number, curBox: ScreenBox2D): boolean => {
    if (!input.speakerPos) return false;
    const objDist = Math.hypot(x - input.camPos[0], z - input.camPos[2]);
    const spkDist = Math.hypot(
      input.speakerPos[0] - input.camPos[0],
      input.speakerPos[2] - input.camPos[2]
    );
    if (objDist >= spkDist * 0.82) return false;
    const spkBox = projectSphereScreenBox2D(
      input.camPos,
      input.camTarget,
      input.fovDeg,
      input.aspectRatio,
      [input.speakerPos[0], input.speakerPos[1] + 0.55, input.speakerPos[2]],
      0.24
    );
    return spkBox.inFront && Math.abs(curBox.ndcCenterX - spkBox.ndcCenterX) < 0.34;
  };

  let adjusted = false;
  for (let step = 0; step < 8; step++) {
    const inSubBand = box.ndcCenterY < minSafeNdcY;
    const blocksLegs = isLegOccluding(ox, oz, box);
    if (!inSubBand && !blocksLegs) break;
    // Push smoothly deeper along camera forward XZ vector (keeps object grounded on floor y!)
    ox += dirX * 0.24;
    oz += dirZ * 0.24;
    adjusted = true;
    box = evalNdc(ox, oz);
  }

  return {
    position: [Number(ox.toFixed(3)), oy, Number(oz.toFixed(3))],
    adjusted,
    ndcY: Number(box.ndcCenterY.toFixed(4)),
  };
}


