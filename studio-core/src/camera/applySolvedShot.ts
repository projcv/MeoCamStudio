/**
 * DETERMINISTIC FRAME-INDEXED CAMERA RIG APPLICATION
 * Reads solved keyframes purely by integer `frame` (zero non-deterministic drift).
 * Applies exact (pos, target, fov, roll) + per-shot cutawayWalls onto any Three.js PerspectiveCamera.
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from '../tokens/camera.tokens';
import type { ShotKeyframe } from './moves';
import type { SolvedShot } from './solveShot';

export function sampleKeyframeAtFrame(
  keyframes: readonly ShotKeyframe[],
  localFrame: number
): ShotKeyframe {
  if (keyframes.length === 0) {
    throw new Error('[applySolvedShot] Cannot sample empty keyframe list');
  }
  const idx = Math.max(0, Math.min(keyframes.length - 1, Math.round(localFrame)));
  return keyframes[idx]!;
}

/** Pure imperative helper so UI, headless CLI, export, and tests share identical camera application */
export function applySolvedShotAtFrame(params: {
  camera: THREE.PerspectiveCamera;
  solved: SolvedShot;
  localFrame: number;
  setCutawayWalls?: (walls: readonly string[]) => void;
}): ShotKeyframe {
  const kf = sampleKeyframeAtFrame(params.solved.keyframes, params.localFrame);
  params.camera.near = CAMERA_TOKENS.near;
  params.camera.far = CAMERA_TOKENS.far;
  params.camera.fov = kf.fov;
  params.camera.position.set(kf.pos[0], kf.pos[1], kf.pos[2]);
  params.camera.up.set(0, 1, 0);
  params.camera.lookAt(kf.target[0], kf.target[1], kf.target[2]);
  if (Math.abs(kf.roll) > 1e-4) {
    params.camera.rotateZ((kf.roll * Math.PI) / 180);
  }
  params.camera.updateProjectionMatrix();
  params.camera.updateMatrixWorld(true);
  if (params.setCutawayWalls) {
    params.setCutawayWalls(params.solved.cutawayWalls);
  }
  return kf;
}
