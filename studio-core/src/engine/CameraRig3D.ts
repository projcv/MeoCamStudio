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
}

/**
 * Deterministic CameraRig3D evaluation.
 * Supports 16:9 and dedicated 9:16 framing, plus Pull-Back, Orbit, and gentle motion per shot.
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

  if (params.intent === 'reveal_pullback') {
    const pullFraction = Math.min(1, params.shotLocalFrame / TOKENS.camera.pullBackFrames);
    const k = applyEasing(pullFraction, 'easeInOutCubic');
    _pos.z = THREE.MathUtils.lerp(preset.position[2] * 0.56, preset.position[2], k);
    _pos.y = THREE.MathUtils.lerp(preset.position[1] * 0.88, preset.position[1], k);
  } else if (params.intent === 'orbit') {
    const baseRadius = Math.hypot(preset.position[0], preset.position[2]);
    const startAngle = Math.atan2(preset.position[0], preset.position[2]);
    const angle = startAngle + (eased - 0.5) * 0.85;
    _pos.x = Math.sin(angle) * baseRadius;
    _pos.z = Math.cos(angle) * baseRadius;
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

/**
 * K9 — Deterministic CameraRig3D evaluation directly from a `solveShot()` keyframe track.
 * Pure function of `localFrame`: zero stateful spring lag, zero random drift.
 */
export function evaluateSolvedShotFrame(
  camera: THREE.PerspectiveCamera,
  keyframes: readonly {
    readonly frame: number;
    readonly C: readonly [number, number, number];
    readonly T: readonly [number, number, number];
    readonly fov: number;
    readonly roll: number;
  }[],
  localFrame: number
): { C: THREE.Vector3; T: THREE.Vector3; fov: number; roll: number } {
  if (keyframes.length === 0) {
    return {
      C: camera.position.clone(),
      T: new THREE.Vector3(0, 1.2, 0),
      fov: camera.fov,
      roll: 0,
    };
  }
  const idx = Math.max(0, Math.min(keyframes.length - 1, Math.round(localFrame)));
  const kf = keyframes[idx]!;
  _pos.set(kf.C[0], kf.C[1], kf.C[2]);
  _target.set(kf.T[0], kf.T[1], kf.T[2]);

  camera.position.copy(_pos);
  if (Math.abs(camera.fov - kf.fov) > 0.005) {
    camera.fov = kf.fov;
    camera.updateProjectionMatrix();
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(_target);
  if (Math.abs(kf.roll) > 1e-4) {
    camera.rotateZ((kf.roll * Math.PI) / 180);
  }
  camera.updateMatrixWorld(true);

  return {
    C: _pos.clone(),
    T: _target.clone(),
    fov: kf.fov,
    roll: kf.roll,
  };
}

