/**
 * B7 — CAMERA VOLUME CLAMPING & STUDIO VIEW MODES
 * Ensures FreeLook & solved camera positions remain cleanly inside `camVolume`
 * with wall/furniture clearance >= 0.35 m (B-G3 / K-G4).
 */

import type { Vec3 } from '../../studio-core/src/world/coords';
import { SCENE_TOKENS } from '../../studio-core/src/tokens/scene.tokens';
import type { CamVolumeBox, SceneSpecV3 } from './SceneSpec';

export type StudioViewMode = 'Shot' | 'FreeLook' | 'Dollhouse';

export function isPointInsideBox(p: Vec3, box: CamVolumeBox): boolean {
  return (
    p[0] >= box.min[0] &&
    p[0] <= box.max[0] &&
    p[1] >= box.min[1] &&
    p[1] <= box.max[1] &&
    p[2] >= box.min[2] &&
    p[2] <= box.max[2]
  );
}

export function isInsideCamVolume(spec: SceneSpecV3, p: Vec3): boolean {
  return spec.camVolume.some((b) => isPointInsideBox(p, b));
}

export function clampToCamVolume(spec: SceneSpecV3, p: Vec3): Vec3 {
  let best: Vec3 = p;
  let bestDistSq = Infinity;
  for (const box of spec.camVolume) {
    const cx = Math.max(box.min[0], Math.min(box.max[0], p[0]));
    const cy = Math.max(box.min[1], Math.min(box.max[1], p[1]));
    const cz = Math.max(box.min[2], Math.min(box.max[2], p[2]));
    const dx = cx - p[0];
    const dy = cy - p[1];
    const dz = cz - p[2];
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = [cx, cy, cz];
    }
  }
  return best;
}

export function clampFreeLookAngles(
  yawDeg: number,
  pitchDeg: number
): { yawDeg: number; pitchDeg: number } {
  const [minY, maxY] = SCENE_TOKENS.camVolume.freeLookYawRangeDeg;
  const [minP, maxP] = SCENE_TOKENS.camVolume.freeLookPitchRangeDeg;
  return {
    yawDeg: Math.max(minY, Math.min(maxY, yawDeg)),
    pitchDeg: Math.max(minP, Math.min(maxP, pitchDeg)),
  };
}
