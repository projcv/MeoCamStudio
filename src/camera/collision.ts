/**
 * K5 — CAMERA COLLISION SPHERE (0.35m) & ESCALATION LADDER
 * Strictly prevents wall/furniture clipping or obstruction between camera C and focus T0.
 * Escalation sequence (Section 4 K5):
 *   (a) clear_initial: already >= 0.35m clearance & unobstructed line-of-sight
 *   (b) fov_boost_step_in: boost FOV up to +8° (within scale/lens bounds) and step in to d_free
 *   (c) azimuth_sweep: scan ±15°, ±30°, ±45°, ±60° preserving 180° axis side
 *   (d) wall_cutaway: hide blocking interior wall for this shot only & record in cutawayWalls[]
 *   (e) unresolved_KG4: return explicit K-G4 error with suggestion (change scale/mark)
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import {
  collectCollidableMeshes,
  measureMinClearance,
} from '../../studio-core/src/world/rasterizer';
import {
  axisSide,
  dist3,
  norm3,
  posFromOrbit,
  scale3,
  add3,
  sub3,
  type Vec3,
} from './coords';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import { clampToCamVolume, isInsideCamVolume } from '../scene/camVolume';

export type CollisionStepTaken =
  | 'clear_initial'
  | 'fov_boost_step_in'
  | 'azimuth_sweep'
  | 'wall_cutaway'
  | 'unresolved_KG4';

export interface CollisionInput {
  readonly spec: SceneSpecV3;
  readonly sceneRoot: THREE.Object3D;
  readonly initialCamPos: Vec3;
  readonly focusPoint: Vec3;
  readonly focusPropId?: string;
  readonly faceCheckPoints?: readonly Vec3[];
  readonly baseAzimuthDeg: number;
  readonly elevationDeg: number;
  readonly baseDistanceM: number;
  readonly baseFovDeg: number;
  readonly maxAllowedFovDeg: number;
  readonly axisConstraint?: {
    readonly A: Vec3;
    readonly B: Vec3;
    readonly side: '+' | '-';
  };
  readonly preCutawayWalls?: readonly string[];
}

export interface CollisionResolution {
  readonly camPos: Vec3;
  readonly fovDeg: number;
  readonly azimuthDeg: number;
  readonly minClearanceM: number;
  readonly lineOfSightClear: boolean;
  readonly stepTaken: CollisionStepTaken;
  readonly cutawayWalls: readonly string[];
  readonly passed: boolean;
  readonly suggestion?: string;
}

interface LosResult {
  readonly clear: boolean;
  readonly firstHitDistM: number;
  readonly blockingWallId: string | null;
  readonly blockingMeshName: string | null;
}

function checkSingleRayLos(
  activeMeshes: readonly THREE.Mesh[],
  from: Vec3,
  to: Vec3,
  stopMarginM: number
): LosResult {
  const dir = sub3(to, from);
  const fullDist = Math.hypot(dir[0], dir[1], dir[2]);
  if (fullDist < 0.05) {
    return { clear: true, firstHitDistM: fullDist, blockingWallId: null, blockingMeshName: null };
  }
  const nDir = scale3(dir, 1 / fullDist);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(from[0], from[1], from[2]),
    new THREE.Vector3(nDir[0], nDir[1], nDir[2]),
    0.02,
    Math.max(0.05, fullDist - stopMarginM)
  );
  const hits = ray.intersectObjects(activeMeshes as THREE.Mesh[], false);
  if (hits.length === 0) {
    return { clear: true, firstHitDistM: fullDist, blockingWallId: null, blockingMeshName: null };
  }
  const first = hits[0]!;
  return {
    clear: false,
    firstHitDistM: first.distance,
    blockingWallId: first.object.userData.wallId ? String(first.object.userData.wallId) : null,
    blockingMeshName: first.object.name || 'blocker',
  };
}

function checkLineOfSight(
  meshes: readonly THREE.Mesh[],
  from: Vec3,
  to: Vec3,
  cutawayWallSet: ReadonlySet<string>,
  focusPropId?: string,
  faceCheckPoints?: readonly Vec3[]
): LosResult {
  const activeMeshes = meshes.filter((m) => {
    if (cutawayWallSet.size > 0 && cutawayWallSet.has(String(m.userData.wallId ?? ''))) return false;
    if (focusPropId && String(m.userData.propId ?? '') === focusPropId) return false;
    return true;
  });

  const primary = checkSingleRayLos(activeMeshes, from, to, 0.14);
  if (!primary.clear) return primary;

  if (faceCheckPoints && faceCheckPoints.length > 0) {
    for (const pt of faceCheckPoints) {
      const r = checkSingleRayLos(activeMeshes, from, pt, 0.10);
      if (!r.clear) return r;
    }
  }
  return primary;
}

function checkAxisSideOk(
  camPos: Vec3,
  axisConstraint?: CollisionInput['axisConstraint']
): boolean {
  if (!axisConstraint) return true;
  const s = axisSide(axisConstraint.A, axisConstraint.B, camPos);
  if (s === 0) return true;
  return axisConstraint.side === '+' ? s > 0 : s < 0;
}

function getExteriorWallsBetween(
  spec: SceneSpecV3,
  camPos: Vec3,
  focusPoint: Vec3
): string[] {
  if (spec.kind !== 'interior') return [];
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  const walls: string[] = [];
  if (camPos[2] > hd - 0.36 || (camPos[2] > hd && focusPoint[2] < hd)) walls.push('south');
  if (camPos[2] < -hd + 0.36 || (camPos[2] < -hd && focusPoint[2] > -hd)) walls.push('north');
  if (camPos[0] > hw - 0.36 || (camPos[0] > hw && focusPoint[0] < hw)) walls.push('east');
  if (camPos[0] < -hw + 0.36 || (camPos[0] < -hw && focusPoint[0] > -hw)) walls.push('west');
  if (camPos[1] > spec.dimsReal.h - 0.32) walls.push('roof');
  return walls;
}

export function resolveCameraCollision(input: CollisionInput): CollisionResolution {
  const minClr = CAMERA_TOKENS.collision.cameraRadiusM; // 0.35m
  const allMeshes = collectCollidableMeshes(input.sceneRoot, {
    ignoreSubject: true,
    ignoreFgOccluders: true,
  });
  const baseCutaway = new Set<string>(input.preCutawayWalls ?? []);

  const evaluateCandidate = (
    pos: Vec3,
    cutawaySet: ReadonlySet<string>
  ): { clr: number; los: LosResult; ok: boolean } => {
    const activeMeshes =
      cutawaySet.size === 0
        ? allMeshes
        : allMeshes.filter((m) => !cutawaySet.has(String(m.userData.wallId ?? '')));
    const clr = measureMinClearance(activeMeshes, pos).minClearanceM;
    const los = checkLineOfSight(
      allMeshes,
      pos,
      input.focusPoint,
      cutawaySet,
      input.focusPropId,
      input.faceCheckPoints
    );
    const ok = clr >= minClr - 0.002 && pos[1] >= 0.36 && los.clear;
    return { clr, los, ok };
  };

  // Step 0: Check initial camera position directly
  const initEval = evaluateCandidate(input.initialCamPos, baseCutaway);
  if (initEval.ok && (input.spec.kind !== 'interior' || isInsideCamVolume(input.spec, input.initialCamPos))) {
    return {
      camPos: input.initialCamPos,
      fovDeg: input.baseFovDeg,
      azimuthDeg: input.baseAzimuthDeg,
      minClearanceM: initEval.clr,
      lineOfSightClear: true,
      stepTaken: 'clear_initial',
      cutawayWalls: Array.from(baseCutaway),
      passed: true,
    };
  }

  // Step (a): Boost FOV up to +8° (within maxAllowedFovDeg) and step in ONLY while framing scale stays within ±8%
  const boostedFov = Math.min(
    input.maxAllowedFovDeg,
    input.baseFovDeg + CAMERA_TOKENS.collision.maxFovBoostDeg
  );
  const scaleRatio =
    Math.tan((input.baseFovDeg * Math.PI) / 360) / Math.tan((boostedFov * Math.PI) / 360);
  const minFramingPreservingDist = input.baseDistanceM * scaleRatio * 0.90;
  const rayFromFocus = norm3(sub3(input.initialCamPos, input.focusPoint));

  for (let frac = 1.0; frac >= 0.72; frac -= 0.07) {
    const dTry = Math.max(0.55, input.baseDistanceM * frac);
    if (dTry < minFramingPreservingDist) break;
    const rawPos = add3(input.focusPoint, scale3(rayFromFocus, dTry));
    const candPos = input.spec.kind === 'interior' ? clampToCamVolume(input.spec, rawPos) : rawPos;
    const actualDist = dist3(candPos, input.focusPoint);
    if (actualDist < minFramingPreservingDist) continue;
    if (!checkAxisSideOk(candPos, input.axisConstraint)) continue;
    const ev = evaluateCandidate(candPos, baseCutaway);
    if (ev.ok) {
      const ratio = actualDist / Math.max(0.3, input.baseDistanceM);
      const matchedFov = Math.min(
        boostedFov,
        Math.max(
          input.baseFovDeg,
          (2 * Math.atan(Math.tan((input.baseFovDeg * Math.PI) / 360) / Math.max(0.55, ratio)) * 180) / Math.PI
        )
      );
      return {
        camPos: candPos,
        fovDeg: Number(matchedFov.toFixed(2)),
        azimuthDeg: input.baseAzimuthDeg,
        minClearanceM: ev.clr,
        lineOfSightClear: true,
        stepTaken: 'fov_boost_step_in',
        cutawayWalls: Array.from(baseCutaway),
        passed: true,
      };
    }
  }

  // Step (b): Azimuth sweep ±15°, ±30°, ±45°, ±60° preserving 180° axis side AND framing distance
  let bestSweep: { pos: Vec3; az: number; fov: number; clr: number } | null = null;
  for (const offset of CAMERA_TOKENS.collision.azimuthSweepOffsetsDeg) {
    const tryAz = input.baseAzimuthDeg + offset;
    for (const dMult of [1.0, Math.max(0.88, scaleRatio)]) {
      const dTry = Math.max(0.62, input.baseDistanceM * dMult);
      const rawPos = posFromOrbit(input.focusPoint, dTry, tryAz, input.elevationDeg);
      const candPos = input.spec.kind === 'interior' ? clampToCamVolume(input.spec, rawPos) : rawPos;
      const actualDist = dist3(candPos, input.focusPoint);
      if (actualDist < minFramingPreservingDist) continue;
      if (!checkAxisSideOk(candPos, input.axisConstraint)) continue;
      const ev = evaluateCandidate(candPos, baseCutaway);
      if (ev.ok) {
        const ratio = actualDist / Math.max(0.3, input.baseDistanceM);
        const tryFov = Math.min(
          boostedFov,
          Math.max(
            input.baseFovDeg,
            (2 * Math.atan(Math.tan((input.baseFovDeg * Math.PI) / 360) / Math.max(0.55, ratio)) * 180) / Math.PI
          )
        );
        if (!bestSweep || ev.clr > bestSweep.clr) {
          bestSweep = { pos: candPos, az: tryAz, fov: tryFov, clr: ev.clr };
        }
        break;
      }
    }
    if (bestSweep && bestSweep.clr >= minClr + 0.1) break;
  }

  if (bestSweep) {
    return {
      camPos: bestSweep.pos,
      fovDeg: Number(bestSweep.fov.toFixed(2)),
      azimuthDeg: bestSweep.az,
      minClearanceM: bestSweep.clr,
      lineOfSightClear: true,
      stepTaken: 'azimuth_sweep',
      cutawayWalls: Array.from(baseCutaway),
      passed: true,
    };
  }

  // Step (c): Enable cutaway ONLY on blocking interior wall(s) for this shot so true scale distance is preserved!
  const cutWalls = new Set<string>(baseCutaway);
  for (const w of getExteriorWallsBetween(input.spec, input.initialCamPos, input.focusPoint)) {
    cutWalls.add(w);
  }
  if (initEval.los.blockingWallId) {
    cutWalls.add(initEval.los.blockingWallId);
  }
  if (cutWalls.size > 0) {
    const cutCandidates: { pos: Vec3; az: number }[] = [
      { pos: input.initialCamPos, az: input.baseAzimuthDeg },
      ...CAMERA_TOKENS.collision.azimuthSweepOffsetsDeg.slice(0, 4).map((off) => ({
        pos: posFromOrbit(input.focusPoint, input.baseDistanceM, input.baseAzimuthDeg + off, input.elevationDeg),
        az: input.baseAzimuthDeg + off,
      })),
    ];
    for (const c of cutCandidates) {
      if (!checkAxisSideOk(c.pos, input.axisConstraint)) continue;
      const expandedCut = new Set<string>(cutWalls);
      for (const w of getExteriorWallsBetween(input.spec, c.pos, input.focusPoint)) {
        expandedCut.add(w);
      }
      const cEv = evaluateCandidate(c.pos, expandedCut);
      if (cEv.ok) {
        return {
          camPos: c.pos,
          fovDeg: input.baseFovDeg,
          azimuthDeg: c.az,
          minClearanceM: cEv.clr,
          lineOfSightClear: true,
          stepTaken: 'wall_cutaway',
          cutawayWalls: Array.from(expandedCut),
          passed: true,
        };
      }
    }
  }

  // Final wide azimuth fallback in exterior scenes (e.g. alley/market pole blocking face)
  for (const off of [75, -75, 90, -90, 120, -120, 150, -150]) {
    const tryAz = input.baseAzimuthDeg + off;
    const candPos = posFromOrbit(input.focusPoint, input.baseDistanceM, tryAz, input.elevationDeg);
    if (!checkAxisSideOk(candPos, input.axisConstraint)) continue;
    const ev = evaluateCandidate(candPos, cutWalls);
    if (ev.ok) {
      return {
        camPos: candPos,
        fovDeg: input.baseFovDeg,
        azimuthDeg: tryAz,
        minClearanceM: ev.clr,
        lineOfSightClear: true,
        stepTaken: 'azimuth_sweep',
        cutawayWalls: Array.from(cutWalls),
        passed: true,
      };
    }
  }

  // Step (d): Unresolved — return explicit K-G4 error + actionable suggestion
  const finalPos = clampToCamVolume(input.spec, input.initialCamPos);
  const finalEval = evaluateCandidate(finalPos, cutWalls);
  return {
    camPos: finalPos,
    fovDeg: boostedFov,
    azimuthDeg: input.baseAzimuthDeg,
    minClearanceM: finalEval.clr,
    lineOfSightClear: finalEval.los.clear,
    stepTaken: 'unresolved_KG4',
    cutawayWalls: Array.from(cutWalls),
    passed: false,
    suggestion: `Camera blocked at distance ${dist3(finalPos, input.focusPoint).toFixed(2)}m (clearance ${finalEval.clr.toFixed(2)}m, blocker=${finalEval.los.blockingMeshName ?? 'wall'}). Switch scale tighter or move subject mark.`,
  };
}
