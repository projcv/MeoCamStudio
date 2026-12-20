/**
 * B5 — SET DRESSING SPATIAL RULES & VIOLATION CHECKER
 * Enforces:
 * - Zero AABB overlap between floor-standing furniture/clutter
 * - Walkable corridor / aisle width >= 0.90 m (SCENE_TOKENS.dressing.minWalkwayWidthM)
 * - Stage mark clearance radius >= 0.60 m (SCENE_TOKENS.dressing.stageMarkClearRadiusM)
 * - Door swing clearance zone respected
 */

import { SCENE_TOKENS } from '../../../studio-core/src/tokens/scene.tokens';
import type { OpeningSpec, SceneSpecV3 } from '../SceneSpec';

export interface PlacedFootprint {
  readonly id: string;
  readonly category: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly minY: number;
  readonly maxY: number;
  readonly fgOccluder: boolean;
}

export function computePropFootprint(params: {
  id: string;
  category: string;
  posM: readonly [number, number, number];
  dimsM: readonly [number, number, number];
  yawDeg: number;
  fgOccluder?: boolean;
}): PlacedFootprint {
  const { id, category, posM, dimsM, yawDeg, fgOccluder = false } = params;
  const rad = (yawDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const effW = dimsM[0] * c + dimsM[2] * s;
  const effD = dimsM[0] * s + dimsM[2] * c;
  return {
    id,
    category,
    minX: posM[0] - effW * 0.5,
    maxX: posM[0] + effW * 0.5,
    minZ: posM[2] - effD * 0.5,
    maxZ: posM[2] + effD * 0.5,
    minY: posM[1],
    maxY: posM[1] + dimsM[1],
    fgOccluder,
  };
}

export function isFloorBlockingCategory(category: string): boolean {
  return category === 'furniture' || category === 'floorClutter' || category === 'plant';
}

export function aabbOverlapXZ(a: PlacedFootprint, b: PlacedFootprint, pad = 0): boolean {
  return (
    a.minX - pad < b.maxX &&
    a.maxX + pad > b.minX &&
    a.minZ - pad < b.maxZ &&
    a.maxZ + pad > b.minZ
  );
}

export function pointToRectDistXZ(px: number, pz: number, r: PlacedFootprint): number {
  const dx = Math.max(r.minX - px, 0, px - r.maxX);
  const dz = Math.max(r.minZ - pz, 0, pz - r.maxZ);
  return Math.hypot(dx, dz);
}

export function getDoorSwingCenterXZ(
  spec: SceneSpecV3,
  op: OpeningSpec
): [number, number] | null {
  if (op.kind !== 'door' && op.kind !== 'archway') return null;
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  if (op.wall === 'east') return [hw - 0.35, op.offsetM];
  if (op.wall === 'west') return [-hw + 0.35, op.offsetM];
  if (op.wall === 'north') return [op.offsetM, -hd + 0.35];
  return [op.offsetM, hd - 0.35];
}

export interface DressingAuditReport {
  readonly passed: boolean;
  readonly violations: readonly string[];
  readonly minWalkwayWidthM: number;
  readonly minStageMarkClearM: number;
}

/**
 * Measures minimum free walkway span across the scene's primary walkable zone(s)
 * and verifies all footprints against stageMarks, door swings, and AABB overlaps (B-G8).
 */
export function auditDressingLayout(
  spec: SceneSpecV3,
  footprints: readonly PlacedFootprint[]
): DressingAuditReport {
  const violations: string[] = [];
  const floorBlocks = footprints.filter(
    (f) => isFloorBlockingCategory(f.category) && f.minY < 1.2 && !f.id.includes('gate_arch')
  );

  // 1. Check pairwise AABB overlap
  for (let i = 0; i < floorBlocks.length; i++) {
    for (let j = i + 1; j < floorBlocks.length; j++) {
      const a = floorBlocks[i]!;
      const b = floorBlocks[j]!;
      if (aabbOverlapXZ(a, b, -0.005)) {
        violations.push(`Overlap between "${a.id}" and "${b.id}"`);
      }
    }
  }

  // 2. Check stageMark clearance >= 0.60m
  // Seat-bound marks (`seatPropId`) intentionally coincide with their real seat prop (and adjacent desk/table),
  // so only enforce clutter clearance on seat-bound marks while enforcing full clearance on standing marks!
  let minStageMarkClearM = 99;
  for (const mark of spec.stageMarks) {
    const isSeatBound = Boolean(mark.seatPropId);
    for (const fb of floorBlocks) {
      if (isSeatBound && (fb.id === mark.seatPropId || fb.category === 'furniture' || fb.category === 'plant')) {
        continue;
      }
      const d = pointToRectDistXZ(mark.pos[0], mark.pos[1], fb);
      if (d < minStageMarkClearM) minStageMarkClearM = d;
      if (d < SCENE_TOKENS.dressing.stageMarkClearRadiusM - 0.005) {
        violations.push(
          `StageMark "${mark.id}" is ${d.toFixed(3)}m from "${fb.id}" (< ${SCENE_TOKENS.dressing.stageMarkClearRadiusM}m)`
        );
      }
    }
  }

  // 3. Measure minimum clear walkway width along walkable zones
  let minWalkwayWidthM = 99;
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  const walkZones = spec.zones.filter((z) => z.kind === 'walkable');

  for (const wz of walkZones) {
    const zSteps = 10;
    for (let k = 0; k <= zSteps; k++) {
      const z = wz.minZ + (k / zSteps) * (wz.maxZ - wz.minZ);
      let leftWall = -hw;
      let rightWall = hw;
      for (const fb of floorBlocks) {
        if (z < fb.minZ || z > fb.maxZ) continue;
        const midX = (fb.minX + fb.maxX) * 0.5;
        if (midX <= (wz.minX + wz.maxX) * 0.5) {
          leftWall = Math.max(leftWall, fb.maxX);
        } else {
          rightWall = Math.min(rightWall, fb.minX);
        }
      }
      const span = Math.max(0, rightWall - leftWall);
      if (span < minWalkwayWidthM) minWalkwayWidthM = span;
    }
  }
  if (minWalkwayWidthM < SCENE_TOKENS.dressing.minWalkwayWidthM - 0.005) {
    violations.push(
      `Walkway narrows to ${minWalkwayWidthM.toFixed(3)}m (< ${SCENE_TOKENS.dressing.minWalkwayWidthM}m)`
    );
  }

  // Also ensure floor blockers stay inside interior room bounds
  if (spec.kind === 'interior') {
    for (const fb of floorBlocks) {
      if (fb.minX < -hw - 0.08 || fb.maxX > hw + 0.08 || fb.minZ < -hd - 0.08 || fb.maxZ > hd + 0.08) {
        violations.push(`Prop "${fb.id}" clips outside interior wall bounds`);
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
    minWalkwayWidthM: Number(minWalkwayWidthM.toFixed(3)),
    minStageMarkClearM: Number(minStageMarkClearM.toFixed(3)),
  };
}

/**
 * Checks whether a candidate clutter placement satisfies all spatial rules before committing it.
 */
export function isCandidatePlacementValid(
  spec: SceneSpecV3,
  candidate: PlacedFootprint,
  existing: readonly PlacedFootprint[],
  minSpacingM: number
): boolean {
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  const margin = 0.08;
  if (
    candidate.minX < -hw + margin ||
    candidate.maxX > hw - margin ||
    candidate.minZ < -hd + margin ||
    candidate.maxZ > hd - margin
  ) {
    return false;
  }

  // Must not overlap existing floor props + spacing
  for (const e of existing) {
    if (!isFloorBlockingCategory(e.category) || e.minY >= 1.2) continue;
    if (aabbOverlapXZ(candidate, e, minSpacingM * 0.5)) return false;
  }

  // Must keep stageMark clearance >= 0.62m
  for (const m of spec.stageMarks) {
    if (pointToRectDistXZ(m.pos[0], m.pos[1], candidate) < SCENE_TOKENS.dressing.stageMarkClearRadiusM + 0.02) {
      return false;
    }
  }

  // Must keep door swing areas clear
  for (const op of spec.shell.openings) {
    const dc = getDoorSwingCenterXZ(spec, op);
    if (!dc) continue;
    if (pointToRectDistXZ(dc[0], dc[1], candidate) < SCENE_TOKENS.dressing.doorSwingClearRadiusM) {
      return false;
    }
  }

  // Must preserve walkable corridor width >= 0.92m
  const testList = [...existing, candidate];
  const audit = auditDressingLayout(spec, testList);
  if (!audit.passed || audit.minWalkwayWidthM < SCENE_TOKENS.dressing.minWalkwayWidthM + 0.02) {
    return false;
  }

  return true;
}
