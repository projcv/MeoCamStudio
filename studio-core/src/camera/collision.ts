/**
 * K5 — CAMERA COLLISION & CUTAWAY FALLBACK SOLVER (Gate K-G4)
 * Guarantees:
 *   - Camera sphere clearance >= 0.35m from walls/props (never clips inside wall!)
 *   - Clear line-of-sight from C -> T0 (ignoring fgOccluder & subject itself)
 *   - Ordered fallback ladder:
 *       (a) expand FOV up to +8° within scale range & pull in to d_free
 *       (b) sweep azimuth [15, -15, 30, -30, 45, -45, 60, -60] respecting 180° axis side & 30° rule
 *       (c) activate cutaway: [wallId] for blocking wall(s) when allowCutaway = true
 *       (d) return explicit K-G4 error + suggestion
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import type { BuiltSceneV3 } from '../scene/build/buildSceneV3';
import { isPointInsideCamVolume, clampToCamVolume } from '../scene/camVolume';
import { measureCameraMinClearance } from '../scene/renderTestkit';
import { CAMERA_TOKENS, type ShotScale } from './camera.tokens';
import { posFromOrbit, axisSide } from './coords';

export interface CollisionCheckInput {
  readonly builtScene: BuiltSceneV3;
  readonly spec: SceneSpecV3;
  readonly pivot: THREE.Vector3; // target T0 / focus point
  readonly idealDistM: number;
  readonly idealAzimuthWorldDeg: number; // world yaw from pivot -> camera
  readonly idealElevationDeg: number;
  readonly baseFovDeg: number;
  readonly scale: ShotScale;
  readonly minClearanceM: number;
  readonly stayInCamVolume: boolean;
  readonly allowCutaway: boolean;
  readonly axisConstraint?: {
    readonly pointA: THREE.Vector3;
    readonly pointB: THREE.Vector3;
    readonly side: 1 | -1;
  };
  readonly prevShotAzimuthDeg?: number;
  readonly respectRule30?: boolean;
}

export interface CollisionResolveResult {
  readonly pass: boolean;
  readonly C: THREE.Vector3;
  readonly fovDeg: number;
  readonly azimuthWorldDeg: number;
  readonly cutawayWalls: readonly string[];
  readonly minClearanceM: number;
  readonly losBlocked: boolean;
  readonly fallbackApplied: 'none' | 'a_fov_pull_in' | 'b_azimuth_sweep' | 'c_cutaway_wall' | 'd_failed';
  readonly error?: string;
  readonly suggestion?: string;
}

function collectSolidMeshes(
  root: THREE.Object3D,
  ignoreWallIds: ReadonlySet<string>
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.visible) return;
    if (
      obj.userData.isSky ||
      obj.userData.isExteriorBackdrop ||
      obj.userData.isLightShaft ||
      obj.userData.nonColliding ||
      obj.userData.fgOccluder ||
      obj.userData.isSubject
    ) {
      return;
    }
    const wid = obj.userData.wallId as string | undefined;
    if (wid && ignoreWallIds.has(wid)) return;
    const n = obj.name.toLowerCase();
    if (n.includes('dust_mote') || n.includes('blob_shadow') || n.includes('light_pool')) return;
    meshes.push(obj);
  });
  return meshes;
}

/**
 * Finds blocking wall IDs or solid obstruction along segment from `pivot` to `camPos`.
 */
function traceLosFromPivotToCam(
  root: THREE.Object3D,
  pivot: THREE.Vector3,
  camPos: THREE.Vector3,
  ignoreWallIds: ReadonlySet<string>
): { blocked: boolean; hitDistFromPivot: number; blockingWallIds: string[] } {
  const dir = camPos.clone().sub(pivot);
  const totalDist = dir.length();
  if (totalDist < 0.05) return { blocked: false, hitDistFromPivot: totalDist, blockingWallIds: [] };
  dir.divideScalar(totalDist);

  const meshes = collectSolidMeshes(root, ignoreWallIds);
  const rc = new THREE.Raycaster(pivot, dir, 0.25, totalDist - 0.05);
  const hits = rc.intersectObjects(meshes, false);
  if (hits.length === 0) {
    return { blocked: false, hitDistFromPivot: totalDist, blockingWallIds: [] };
  }

  const wallIds = new Set<string>();
  for (const h of hits) {
    let cur: THREE.Object3D | null = h.object;
    while (cur) {
      if (typeof cur.userData?.wallId === 'string') {
        wallIds.add(cur.userData.wallId);
        break;
      }
      cur = cur.parent;
    }
  }
  return {
    blocked: true,
    hitDistFromPivot: hits[0]!.distance,
    blockingWallIds: [...wallIds],
  };
}

function isCandidateAcceptable(
  builtScene: BuiltSceneV3,
  spec: SceneSpecV3,
  pivot: THREE.Vector3,
  camPos: THREE.Vector3,
  minClearanceM: number,
  stayInCamVolume: boolean,
  ignoreWallIds: ReadonlySet<string>,
  axisConstraint?: CollisionCheckInput['axisConstraint']
): { ok: boolean; clearance: number; losBlocked: boolean; blockingWallIds: string[]; hitDistFromPivot: number } {
  if (axisConstraint) {
    const s = axisSide(axisConstraint.pointA, axisConstraint.pointB, camPos);
    if (s !== 0 && s !== axisConstraint.side) {
      return { ok: false, clearance: 0, losBlocked: true, blockingWallIds: [], hitDistFromPivot: 0 };
    }
  }

  const inVol = !stayInCamVolume || isPointInsideCamVolume(camPos, spec.camVolume);
  const clearance = measureCameraMinClearance(builtScene.group, camPos, {
    ignoreCutawayWallIds: ignoreWallIds,
  });
  const los = traceLosFromPivotToCam(builtScene.group, pivot, camPos, ignoreWallIds);
  const ok = inVol && clearance >= minClearanceM - 1e-3 && !los.blocked && camPos.y >= 0.40;
  return {
    ok,
    clearance,
    losBlocked: los.blocked,
    blockingWallIds: los.blockingWallIds,
    hitDistFromPivot: los.hitDistFromPivot,
  };
}

/**
 * Runs K5 collision check & 4-step fallback ladder to produce a guaranteed clean camera placement.
 */
export function resolveCameraCollision(input: CollisionCheckInput): CollisionResolveResult {
  const {
    builtScene,
    spec,
    pivot,
    idealDistM,
    idealAzimuthWorldDeg,
    idealElevationDeg,
    baseFovDeg,
    scale,
    minClearanceM,
    stayInCamVolume,
    allowCutaway,
    axisConstraint,
  } = input;

  builtScene.group.updateMatrixWorld(true);
  const scaleCfg = CAMERA_TOKENS.scales[scale];
  const baseHidden = new Set<string>();

  // Always auto-hide front 4th wall if camera starts outside or near front +Z edge when cutaway is allowed
  const idealC = posFromOrbit(pivot, idealDistM, idealAzimuthWorldDeg, idealElevationDeg);
  if (allowCutaway) {
    for (const wh of builtScene.shell.wallHandles) {
      if (wh.isFrontFourthWall && idealC.z >= spec.dimsReal.d * 0.5 - 0.55) {
        baseHidden.add(wh.wallId);
      }
    }
  }

  // Step 0: Check ideal placement directly
  const c0 = isCandidateAcceptable(
    builtScene,
    spec,
    pivot,
    idealC,
    minClearanceM,
    stayInCamVolume,
    baseHidden,
    axisConstraint
  );
  if (c0.ok) {
    return {
      pass: true,
      C: idealC,
      fovDeg: baseFovDeg,
      azimuthWorldDeg: idealAzimuthWorldDeg,
      cutawayWalls: [...baseHidden],
      minClearanceM: c0.clearance,
      losBlocked: false,
      fallbackApplied: 'none',
    };
  }

  // Step (a): Expand FOV up to +8° within scale range & pull camera in along ray to free distance
  const maxAllowedFov = Math.min(
    scaleCfg.fovRange[1],
    baseFovDeg + CAMERA_TOKENS.collision.maxFovExpandDeg
  );
  const fovRatio =
    Math.tan(((baseFovDeg * 0.5) * Math.PI) / 180) /
    Math.tan(((maxAllowedFov * 0.5) * Math.PI) / 180);
  const maxFreeDist = c0.losBlocked
    ? Math.max(0.65, c0.hitDistFromPivot - minClearanceM - CAMERA_TOKENS.collision.clearanceMarginM)
    : idealDistM;
  const clampedIdeal = stayInCamVolume ? clampToCamVolume(idealC, spec.camVolume) : idealC;
  const distToVol = pivot.distanceTo(clampedIdeal);
  const pullInDist = Math.min(maxFreeDist, Math.max(idealDistM * fovRatio * 0.78, Math.min(idealDistM, distToVol)));

  for (const frac of [1.0, 0.92, 0.85, 0.78]) {
    const testDist = Math.max(0.65, pullInDist * frac);
    const candC = posFromOrbit(pivot, testDist, idealAzimuthWorldDeg, idealElevationDeg);
    const testFov = Math.min(
      maxAllowedFov,
      Math.max(scaleCfg.fovRange[0], baseFovDeg * (idealDistM / Math.max(0.5, testDist)))
    );
    const chk = isCandidateAcceptable(
      builtScene,
      spec,
      pivot,
      candC,
      minClearanceM,
      stayInCamVolume,
      baseHidden,
      axisConstraint
    );
    if (chk.ok) {
      return {
        pass: true,
        C: candC,
        fovDeg: Number(testFov.toFixed(2)),
        azimuthWorldDeg: idealAzimuthWorldDeg,
        cutawayWalls: [...baseHidden],
        minClearanceM: chk.clearance,
        losBlocked: false,
        fallbackApplied: 'a_fov_pull_in',
      };
    }
  }

  // Step (b): Sweep azimuth [±15°, ±30°, ±45°, ±60°] respecting 180° axis side & 30° rule
  for (const dAz of CAMERA_TOKENS.collision.azimuthSweepDeg) {
    const testAz = idealAzimuthWorldDeg + dAz;
    if (input.respectRule30 && input.prevShotAzimuthDeg !== undefined) {
      const diffPrev = Math.abs((((testAz - input.prevShotAzimuthDeg) % 360) + 540) % 360 - 180);
      if (diffPrev < CAMERA_TOKENS.sequence.minRule30AngleDeg) continue;
    }

    for (const dScale of [1.0, 0.88, 0.76]) {
      const candC = posFromOrbit(pivot, Math.max(0.7, idealDistM * dScale), testAz, idealElevationDeg);
      const testFov = Math.min(maxAllowedFov, baseFovDeg / Math.max(0.78, dScale));
      const chk = isCandidateAcceptable(
        builtScene,
        spec,
        pivot,
        candC,
        minClearanceM,
        stayInCamVolume,
        baseHidden,
        axisConstraint
      );
      if (chk.ok) {
        return {
          pass: true,
          C: candC,
          fovDeg: Number(testFov.toFixed(2)),
          azimuthWorldDeg: testAz,
          cutawayWalls: [...baseHidden],
          minClearanceM: chk.clearance,
          losBlocked: false,
          fallbackApplied: 'b_azimuth_sweep',
        };
      }
    }
  }

  // Step (c): Activate cutaway on blocking wall(s) when allowCutaway = true
  if (allowCutaway) {
    const cutawaySet = new Set<string>(baseHidden);
    for (const w of c0.blockingWallIds) cutawaySet.add(w);
    // Also detect any wall within minClearance of idealC
    const camDirFromCenter = new THREE.Vector3(idealC.x, 0, idealC.z);
    if (camDirFromCenter.lengthSq() > 1e-4) {
      camDirFromCenter.normalize();
      for (const wh of builtScene.shell.wallHandles) {
        if (wh.isFrontFourthWall || wh.inwardNormal.dot(camDirFromCenter) < -0.35) {
          cutawaySet.add(wh.wallId);
        }
      }
    }

    // Try idealC with cutaway walls hidden (relax stayInCamVolume only when cutaway wall removed)
    const chkCut = isCandidateAcceptable(
      builtScene,
      spec,
      pivot,
      idealC,
      minClearanceM,
      false,
      cutawaySet,
      axisConstraint
    );
    if (chkCut.ok) {
      return {
        pass: true,
        C: idealC,
        fovDeg: baseFovDeg,
        azimuthWorldDeg: idealAzimuthWorldDeg,
        cutawayWalls: [...cutawaySet],
        minClearanceM: chkCut.clearance,
        losBlocked: false,
        fallbackApplied: 'c_cutaway_wall',
      };
    }

    // Try clamped camera with cutaway walls hidden
    const clampedC = clampToCamVolume(idealC, spec.camVolume);
    const chkClampedCut = isCandidateAcceptable(
      builtScene,
      spec,
      pivot,
      clampedC,
      minClearanceM,
      false,
      cutawaySet,
      axisConstraint
    );
    if (chkClampedCut.ok) {
      return {
        pass: true,
        C: clampedC,
        fovDeg: maxAllowedFov,
        azimuthWorldDeg: idealAzimuthWorldDeg,
        cutawayWalls: [...cutawaySet],
        minClearanceM: chkClampedCut.clearance,
        losBlocked: false,
        fallbackApplied: 'c_cutaway_wall',
      };
    }
  }

  // Step (d): Unresolvable — return explicit K-G4 error + actionable suggestion
  return {
    pass: false,
    C: clampedIdeal,
    fovDeg: baseFovDeg,
    azimuthWorldDeg: idealAzimuthWorldDeg,
    cutawayWalls: [...baseHidden],
    minClearanceM: c0.clearance,
    losBlocked: c0.losBlocked,
    fallbackApplied: 'd_failed',
    error: `K-G4 collision unresolvable in scene "${spec.id}": clearance=${c0.clearance.toFixed(2)}m (< ${minClearanceM}m), losBlocked=${c0.losBlocked}`,
    suggestion: `Reduce shot scale distance, enable allowCutaway, or move subject mark away from wall (${c0.blockingWallIds.join(', ') || 'obstacle'}).`,
  };
}
