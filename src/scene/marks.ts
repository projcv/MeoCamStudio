/**
 * K2 — STAGE MARKS LOOKUP & VALIDATION
 * Strictly resolves stage marks per SceneSpecV3 (Rule 5: throws on unknown mark ID, zero silent fallback).
 */

import { SCENE_TOKENS } from '../../studio-core/src/tokens/scene.tokens';
import type { SceneSpecV3, StageMarkSpec } from './SceneSpec';
import { computeDressingLayout } from './dress/dress';
import { isFloorBlockingCategory, pointToRectDistXZ } from './dress/rules';

export function getStageMark(spec: SceneSpecV3, markId: string): StageMarkSpec {
  const found = spec.stageMarks.find((m) => m.id === markId);
  if (!found) {
    throw new Error(
      `[StageMark] Unknown mark "${markId}" in scene "${spec.id}". Available: ${spec.stageMarks
        .map((m) => m.id)
        .join(', ')}`
    );
  }
  return found;
}

export interface MarkCheckResult {
  readonly sceneId: string;
  readonly markId: string;
  readonly pos: readonly [number, number];
  readonly yaw: number;
  readonly inWalkableZone: boolean;
  readonly minPropClearanceM: number;
  readonly minWallClearanceM: number;
  readonly passed: boolean;
  readonly issues: readonly string[];
}

export function auditSceneStageMarks(spec: SceneSpecV3, seed = 245): MarkCheckResult[] {
  const layout = computeDressingLayout(spec, seed);
  const blockers = layout.footprints.filter(
    (f) => isFloorBlockingCategory(f.category) && f.minY < 1.2 && !f.id.includes('gate_arch')
  );
  const walkZones = spec.zones.filter((z) => z.kind === 'walkable');
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;

  return spec.stageMarks.map((mark) => {
    const [mx, mz] = mark.pos;
    const issues: string[] = [];

    const inWalkableZone = walkZones.some(
      (z) => mx >= z.minX - 0.15 && mx <= z.maxX + 0.15 && mz >= z.minZ - 0.15 && mz <= z.maxZ + 0.15
    );
    if (!inWalkableZone) {
      issues.push('Outside walkable zone');
    }

    let minProp = 99;
    for (const fb of blockers) {
      const d = pointToRectDistXZ(mx, mz, fb);
      if (d < minProp) minProp = d;
    }
    if (minProp < SCENE_TOKENS.dressing.stageMarkClearRadiusM - 0.005) {
      issues.push(`Prop clearance ${minProp.toFixed(3)}m < ${SCENE_TOKENS.dressing.stageMarkClearRadiusM}m`);
    }

    const minWall = Math.min(hw - Math.abs(mx), hd - Math.abs(mz));
    if (spec.kind === 'interior' && minWall < 0.42) {
      issues.push(`Wall clearance ${minWall.toFixed(3)}m < 0.42m`);
    }

    return {
      sceneId: spec.id,
      markId: mark.id,
      pos: mark.pos,
      yaw: mark.yaw,
      inWalkableZone,
      minPropClearanceM: Number(minProp.toFixed(3)),
      minWallClearanceM: Number(minWall.toFixed(3)),
      passed: issues.length === 0,
      issues,
    };
  });
}
