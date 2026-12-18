/**
 * B7 — CAMERA VOLUME & STUDIO VIEW MODES (Shot | FreeLook | Dollhouse)
 * - Valid camera volume AABBs (inset 0.35m from walls/props)
 * - FreeLook: clamped inside camVolume, yaw ±70° around front, pitch -15°..+25°
 * - Dollhouse: external inspection around active stage mark; walls facing camera hide smoothly while exterior world stays visible
 * - Cutaway: hides only specific wallIds requested by ShotSpec / collision solver
 */

import * as THREE from 'three';
import type { CamVolumeBox, SceneSpecV3 } from './SceneSpec';
import { SCENE_TOKENS } from './scene.tokens';
import type { WallHandle } from './build/buildShell';
import { posFromOrbit } from '../world/coords';

export type StudioViewMode = 'Shot' | 'FreeLook' | 'Dollhouse';

export function isPointInsideCamVolume(
  pos: THREE.Vector3,
  volumes: readonly CamVolumeBox[]
): boolean {
  return volumes.some(
    (v) =>
      pos.x >= v.minX - 1e-4 &&
      pos.x <= v.maxX + 1e-4 &&
      pos.y >= v.minY - 1e-4 &&
      pos.y <= v.maxY + 1e-4 &&
      pos.z >= v.minZ - 1e-4 &&
      pos.z <= v.maxZ + 1e-4
  );
}

/**
 * Clamps a world camera position to the nearest valid point inside `camVolume`.
 */
export function clampToCamVolume(
  pos: THREE.Vector3,
  volumes: readonly CamVolumeBox[]
): THREE.Vector3 {
  if (volumes.length === 0) return pos.clone();
  let best = new THREE.Vector3();
  let bestDistSq = Infinity;
  for (const v of volumes) {
    const cx = Math.max(v.minX, Math.min(v.maxX, pos.x));
    const cy = Math.max(v.minY, Math.min(v.maxY, pos.y));
    const cz = Math.max(v.minZ, Math.min(v.maxZ, pos.z));
    const dSq = (cx - pos.x) ** 2 + (cy - pos.y) ** 2 + (cz - pos.z) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best.set(cx, cy, cz);
    }
  }
  return best;
}

export interface StudioOrbitInput {
  readonly mode: StudioViewMode;
  readonly spec: SceneSpecV3;
  readonly pivotWorld: THREE.Vector3;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly distanceM: number;
  readonly shotCameraPos?: THREE.Vector3;
  readonly shotTargetPos?: THREE.Vector3;
  readonly shotFov?: number;
  readonly shotCutawayWalls?: readonly string[];
}

export interface StudioOrbitOutput {
  readonly position: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly fov: number;
  readonly hiddenWallIds: ReadonlySet<string>;
}

/**
 * Computes deterministic Studio camera pose & wall visibility for Shot / FreeLook / Dollhouse.
 */
export function evaluateStudioOrbitPose(
  input: StudioOrbitInput,
  wallHandles: readonly WallHandle[]
): StudioOrbitOutput {
  const hiddenWallIds = new Set<string>();

  if (input.mode === 'Shot' && input.shotCameraPos && input.shotTargetPos) {
    // Always hide front fourth wall if camera is near/outside +Z edge, plus any explicit shot cutaways
    for (const wh of wallHandles) {
      if (wh.isFrontFourthWall && input.shotCameraPos.z > input.spec.dimsReal.d * 0.5 - 0.55) {
        hiddenWallIds.add(wh.wallId);
      }
    }
    for (const id of input.shotCutawayWalls ?? []) {
      hiddenWallIds.add(id);
    }
    return {
      position: input.shotCameraPos.clone(),
      target: input.shotTargetPos.clone(),
      fov: input.shotFov ?? 38,
      hiddenWallIds,
    };
  }

  if (input.mode === 'FreeLook') {
    const yawLimit = SCENE_TOKENS.camVolume.freeLookYawLimitDeg;
    const [minPitch, maxPitch] = SCENE_TOKENS.camVolume.freeLookPitchRangeDeg;
    const clampedYaw = Math.max(-yawLimit, Math.min(yawLimit, input.yawDeg));
    const clampedPitch = Math.max(minPitch, Math.min(maxPitch, input.pitchDeg));
    const rawPos = posFromOrbit(input.pivotWorld, Math.max(0.85, input.distanceM), clampedYaw, clampedPitch);
    const clampedPos = clampToCamVolume(rawPos, input.spec.camVolume);

    // Hide south 4th wall only if camera sits near its plane
    for (const wh of wallHandles) {
      if (wh.isFrontFourthWall && clampedPos.z > input.spec.dimsReal.d * 0.5 - 0.45) {
        hiddenWallIds.add(wh.wallId);
      }
    }
    return {
      position: clampedPos,
      target: input.pivotWorld.clone(),
      fov: input.shotFov ?? 40,
      hiddenWallIds,
    };
  }

  // Dollhouse mode: external orbit around active stage mark/subject; auto-hide camera-facing walls!
  const elev = Math.max(12, Math.min(58, input.pitchDeg < 8 ? 22 : input.pitchDeg));
  const dist = Math.max(input.distanceM, Math.max(input.spec.dimsReal.w, input.spec.dimsReal.d) * 0.85 + 1.8);
  const camPos = posFromOrbit(input.pivotWorld, dist, input.yawDeg, elev);

  const camDirFromCenter = new THREE.Vector3(camPos.x, 0, camPos.z).normalize();
  for (const wh of wallHandles) {
    // Wall is on the camera side if its inwardNormal points AWAY from camera (dot < -0.15)
    if (wh.isFrontFourthWall || wh.inwardNormal.dot(camDirFromCenter) < -0.15) {
      hiddenWallIds.add(wh.wallId);
    }
  }
  // Also hide roof underside in elevated Dollhouse so room interior reads clearly
  if (elev >= 18) {
    hiddenWallIds.add('roof');
  }

  return {
    position: camPos,
    target: input.pivotWorld.clone(),
    fov: input.shotFov ?? 40,
    hiddenWallIds,
  };
}

/**
 * Applies wall/roof cutaway visibility cleanly onto a built scene hierarchy.
 */
export function applyWallVisibility(
  root: THREE.Object3D,
  hiddenWallIds: ReadonlySet<string>
): void {
  root.traverse((obj) => {
    const wid = obj.userData?.wallId as string | undefined;
    if (wid) {
      obj.visible = !hiddenWallIds.has(wid);
    }
  });
}
