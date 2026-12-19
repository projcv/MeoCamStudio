import * as THREE from 'three';
import {
  TOKENS,
  type AspectMode,
  type CameraIntent,
  type CameraPresetConfig,
} from '../tokens/tokens';

// Module-scope reusable vectors (zero GC in render loop)
const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();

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

export interface CameraEvalParams {
  intent: CameraIntent;
  aspect: AspectMode;
  shotLocalFrame: number;
  shotTotalFrames: number;
  orbitOffsetAzimuth?: number;
  orbitOffsetElevation?: number;
  orbitZoomScale?: number;
  /** Optional live speaker world position [x, y, z] so stage shots accurately track moving subjects */
  subjectAnchorWorld?: readonly [number, number, number];
}

/**
 * Deterministic CameraRig3D evaluation.
 * Supports 16:9 and dedicated 9:16 framing, plus Pull-Back, Orbit, live subject tracking, and gentle motion per shot.
 */
export function applyCameraRigFrame(
  camera: THREE.PerspectiveCamera,
  params: CameraEvalParams
): void {
  const preset = getCameraPreset(params.intent, params.aspect);
  const progress =
    params.shotTotalFrames > 1
      ? Math.max(0, Math.min(1, params.shotLocalFrame / (params.shotTotalFrames - 1)))
      : 0;
  const eased = applyEasing(progress, preset.easing);

  _pos.set(preset.position[0], preset.position[1], preset.position[2]);
  _target.set(preset.target[0], preset.target[1], preset.target[2]);

  // Calibrate Stage Mode vertical aim to native Actor3DRig eye/head height (2.41 units) & track live XZ movement
  if (params.subjectAnchorWorld) {
    const [sx, sy, sz] = params.subjectAnchorWorld;
    const trackXZ = params.intent === 'establishing_wide' ? 0.45 : 0.92;
    _target.x += sx * trackXZ;
    _target.z += sz * trackXZ;
    _pos.x += sx * trackXZ;
    _pos.z += sz * trackXZ;
    // Lift close/medium aim points cleanly onto Actor3DRig's true head/eye plane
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
    // Subtle dolly-in push
    _pos.z -= eased * 0.55;
  } else if (params.intent === 'reaction' || params.intent === 'insert') {
    // Subtle micro push-in for intimacy
    _pos.z -= eased * 0.22;
  } else {
    // Gentle lateral parallax drift
    _pos.x += (eased - 0.5) * 0.26;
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

  camera.position.copy(_pos);
  if (Math.abs(camera.fov - preset.fov) > 0.01) {
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(_target);
}
