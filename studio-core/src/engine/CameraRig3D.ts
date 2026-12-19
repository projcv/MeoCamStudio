import * as THREE from 'three';
import {
  TOKENS,
  type AspectMode,
  type CameraIntent,
  type CameraPresetConfig,
} from '../tokens/tokens';
import type { CameraParams } from '../schemas/index';

// Module-scope reusable vectors (zero GC in render loop)
const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _viewDir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _rollQuat = new THREE.Quaternion();

function applyEasing(t: number, easing: CameraPresetConfig['easing']): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'easeInOutCubic') {
    return clamped < 0.5
      ? 4 * clamped * clamped * clamped
      : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
  }
  if (easing === 'easeOutQuart') {
    return 1 - Math.pow(1 - clamped, 4);
  }
  return clamped;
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
    const angle = startAngle + (eased - 0.5) * 0.85;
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
