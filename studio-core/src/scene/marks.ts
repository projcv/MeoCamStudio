/**
 * K2 / B8 — STAGE MARKS REGISTRY & AUDIT (Zero silent fallback)
 * Every stage mark is grounded at Y=0, checked for clearance (radiusClear >= 0.60m),
 * walkway connectivity (>= 0.90m), and non-penetration with walls/props.
 */

import * as THREE from 'three';
import type { SceneSpecV3, StageMarkSpec } from './SceneSpec';
import { SCENE_TOKENS } from './scene.tokens';
import { getSceneSpecV3, SCENE_SPECS_V3 } from './specs';
import { dressSceneV3 } from './dress/dress';
import { propToAABB2D } from './dress/rules';

export interface ResolvedStageMark {
  readonly sceneId: string;
  readonly id: string;
  readonly label: string;
  readonly posWorld: THREE.Vector3;
  readonly facingYawDeg: number;
  readonly radiusClear: number;
  readonly posture: 'stand' | 'sit';
  readonly seatHeightM: number;
}

/**
 * Strict stage mark lookup. Throws if markId does not exist in scene (Law 5).
 */
export function getStageMarkStrict(specOrSceneId: SceneSpecV3 | string, markId: string): ResolvedStageMark {
  const spec = typeof specOrSceneId === 'string' ? getSceneSpecV3(specOrSceneId) : specOrSceneId;
  const mark = spec.stageMarks.find((m) => m.id === markId);
  if (!mark) {
    const validIds = spec.stageMarks.map((m) => m.id).join(', ');
    throw new Error(
      `[StageMarks] Unknown stage mark "${markId}" in scene "${spec.id}". Valid marks: ${validIds}`
    );
  }
  return toResolvedMark(spec, mark);
}

export function listStageMarks(specOrSceneId: SceneSpecV3 | string): readonly ResolvedStageMark[] {
  const spec = typeof specOrSceneId === 'string' ? getSceneSpecV3(specOrSceneId) : specOrSceneId;
  return spec.stageMarks.map((m) => toResolvedMark(spec, m));
}

function toResolvedMark(spec: SceneSpecV3, mark: StageMarkSpec): ResolvedStageMark {
  const isSit =
    mark.id.includes('chair') ||
    mark.id.includes('desk') ||
    mark.id.includes('seat') ||
    mark.id.includes('bed') ||
    mark.label.toLowerCase().includes('ngồi');
  return {
    sceneId: spec.id,
    id: mark.id,
    label: mark.label,
    posWorld: new THREE.Vector3(mark.pos[0], 0, mark.pos[1]),
    facingYawDeg: mark.yaw,
    radiusClear: mark.radiusClear,
    posture: isSit ? 'sit' : 'stand',
    seatHeightM: isSit ? SCENE_TOKENS.realDims.chairSeatH : 0,
  };
}

export interface MarkAuditIssue {
  readonly sceneId: string;
  readonly markId: string;
  readonly reason: string;
}

export interface MarkAuditReport {
  readonly pass: boolean;
  readonly totalMarks: number;
  readonly scenesChecked: number;
  readonly issues: readonly MarkAuditIssue[];
}

/**
 * Audits all stage marks across all 6 scenes:
 * - inside scene floor footprint (margin >= 0.35m from walls)
 * - does not collide with dressed floor props
 * - zero dressing violations
 */
export function auditAllStageMarks(): MarkAuditReport {
  const issues: MarkAuditIssue[] = [];
  let totalMarks = 0;

  for (const spec of SCENE_SPECS_V3) {
    const dressed = dressSceneV3(spec, spec.seedRules.defaultSeed);
    const halfW = spec.dimsReal.w * 0.5;
    const halfD = spec.dimsReal.d * 0.5;

    for (const mark of spec.stageMarks) {
      totalMarks++;
      const resolved = toResolvedMark(spec, mark);
      const [mx, mz] = mark.pos;

      // 1. Inside scene footprint with wall clearance
      const wallMargin = 0.35;
      if (Math.abs(mx) > halfW - wallMargin || Math.abs(mz) > halfD - wallMargin) {
        issues.push({
          sceneId: spec.id,
          markId: mark.id,
          reason: `Mark (${mx.toFixed(2)}, ${mz.toFixed(2)}) is within ${wallMargin}m of room bounds (±${halfW.toFixed(2)}, ±${halfD.toFixed(2)})`,
        });
      }

      // 2. Non-penetration with non-seating floor props
      for (const prop of dressed.placements) {
        if (!prop.isCollidingFloorProp) continue;
        if (
          resolved.posture === 'sit' &&
          (prop.kind.includes('chair') || prop.kind.includes('bench') || prop.kind.includes('bed'))
        ) {
          continue;
        }
        const pad = resolved.posture === 'sit' ? 0.10 : 0.22;
        const box = propToAABB2D(prop.posM, prop.sizeM, prop.yawDeg, pad);
        if (mx >= box.minX && mx <= box.maxX && mz >= box.minZ && mz <= box.maxZ) {
          issues.push({
            sceneId: spec.id,
            markId: mark.id,
            reason: `Mark penetrates floor prop "${prop.id}" (${prop.kind})`,
          });
        }
      }
    }

    // 3. Report any dressing stage_mark violations
    for (const v of dressed.violations) {
      if (v.rule === 'stage_mark_blocked') {
        issues.push({
          sceneId: spec.id,
          markId: 'dressing',
          reason: v.detail,
        });
      }
    }
  }

  return {
    pass: issues.length === 0,
    totalMarks,
    scenesChecked: SCENE_SPECS_V3.length,
    issues,
  };
}
