/**
 * MEOCAM STUDIO — PRE-RENDER QA VALIDATOR
 * Validates ShotPlan against `qa.config.ts` BEFORE rendering begins.
 * Critical errors block export; warnings surface in the QA tab.
 */

import {
  getQaConfig,
  isShotSizeAllowedForAsset,
  type QaAspectPreset,
  type ShotSizeId,
} from '../qa.config';
import type { Shot, ShotPlan } from '../studio-core/src/schemas';
import type { CameraIntent } from '../studio-core/src/tokens/tokens';

export type QaSeverity = 'critical' | 'warn' | 'info';
export type QaStatus = 'PASS' | 'WARN' | 'FAIL';

export interface QaViolation {
  code: string;
  severity: QaSeverity;
  shotId?: string;
  frame?: number;
  message: string;
}

export interface PreRenderQaReport {
  status: QaStatus;
  aspect: QaAspectPreset;
  totalShots: number;
  totalDurationSec: number;
  avgShotSec: number;
  maxShotSec: number;
  minShotSec: number;
  staticCameraRatio: number;
  maxCutsIn1s: number;
  maxCutsIn5s: number;
  violations: QaViolation[];
}

const MOVING_CAMERA_INTENTS = new Set<CameraIntent>([
  'orbit',
  'reveal_pullback',
  'establishing_wide',
  'readable_action',
]);

function inferShotSize(intent: CameraIntent): ShotSizeId {
  switch (intent) {
    case 'establishing_wide':
    case 'reveal_pullback':
    case 'high_angle':
      return 'wide';
    case 'insert':
    case 'reaction':
      return 'close';
    case 'ots':
      return 'ots';
    default:
      return 'medium';
  }
}

export function isShotCameraMoving(shot: Shot): boolean {
  if (MOVING_CAMERA_INTENTS.has(shot.camera_intent)) return true;
  if (shot.camera_params?.dolly || shot.camera_params?.pan || shot.camera_params?.tilt) return true;
  return false;
}

export function validateShotPlanPreRender(
  plan: ShotPlan,
  aspectOverride?: QaAspectPreset
): PreRenderQaReport {
  const aspect: QaAspectPreset =
    aspectOverride ?? (plan.format === 'short_9x16' ? '9:16' : '16:9');
  const cfg = getQaConfig(aspect);
  const { pacing } = cfg;
  const violations: QaViolation[] = [];

  const shots = plan.shots;
  const totalShots = shots.length;
  const totalDurationSec = Math.max(0.01, plan.total_sec);

  if (totalShots === 0) {
    return {
      status: 'FAIL',
      aspect,
      totalShots: 0,
      totalDurationSec,
      avgShotSec: 0,
      maxShotSec: 0,
      minShotSec: 0,
      staticCameraRatio: 1,
      maxCutsIn1s: 0,
      maxCutsIn5s: 0,
      violations: [{ code: 'NO_SHOTS', severity: 'critical', message: 'ShotPlan không có shot nào.' }],
    };
  }

  let sumDur = 0;
  let maxShotSec = 0;
  let minShotSec = Infinity;
  let staticDur = 0;
  let shortReactionCount = 0;
  const cutTimes: number[] = [];

  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i]!;
    const dur = Math.max(0.01, shot.time.end_sec - shot.time.start_sec);
    const moving = isShotCameraMoving(shot);
    const size = inferShotSize(shot.camera_intent);

    sumDur += dur;
    maxShotSec = Math.max(maxShotSec, dur);
    minShotSec = Math.min(minShotSec, dur);
    if (!moving) staticDur += dur;
    if (i > 0) cutTimes.push(shot.time.start_sec);

    // Duration limits
    const maxAllowed = moving ? pacing.maxMovingShotSec : pacing.maxStaticShotSec;
    if (dur > maxAllowed) {
      violations.push({
        code: moving ? 'SHOT_TOO_LONG_MOVING' : 'SHOT_TOO_LONG_STATIC',
        severity: 'warn',
        shotId: shot.shot_id,
        frame: shot.time.start_frame,
        message: `${shot.shot_id} dài ${dur.toFixed(2)}s vượt ngưỡng ${maxAllowed}s (${moving ? 'moving' : 'static'}).`,
      });
    }

    if (dur < pacing.minShotSec) {
      shortReactionCount++;
      if (shortReactionCount > pacing.maxShortReactionShots) {
        violations.push({
          code: 'SHOT_TOO_SHORT',
          severity: 'warn',
          shotId: shot.shot_id,
          frame: shot.time.start_frame,
          message: `${shot.shot_id} chỉ dài ${dur.toFixed(2)}s (< ${pacing.minShotSec}s).`,
        });
      }
    }

    // Jump cut guard: consecutive shots in same scene must vary intent/angle
    if (i > 0) {
      const prev = shots[i - 1]!;
      if (prev.env === shot.env && prev.camera_intent === shot.camera_intent && prev.speaker === shot.speaker) {
        violations.push({
          code: 'POTENTIAL_JUMP_CUT',
          severity: 'warn',
          shotId: shot.shot_id,
          frame: shot.time.start_frame,
          message: `${prev.shot_id} → ${shot.shot_id} trùng cỡ/góc máy (${shot.camera_intent}) và cùng nhân vật.`,
        });
      }
    }

    // Asset allowedShotSizes guardrail (e.g. low-poly cat/dog cannot be framed too close)
    const assetsToCheck = [...(shot.assets ?? []), ...(shot.required_visual ?? []), ...(shot.scene_objects?.map((o) => o.asset_id) ?? [])];
    for (const assetId of assetsToCheck) {
      if (!isShotSizeAllowedForAsset(assetId, size)) {
        violations.push({
          code: 'ASSET_SHOT_SIZE_RESTRICTED',
          severity: 'warn',
          shotId: shot.shot_id,
          frame: shot.time.start_frame,
          message: `Asset "${assetId}" không nên quay cỡ "${size}" ở ${shot.shot_id} (low-poly guardrail).`,
        });
      }
    }
  }

  // Burst cut checks (rolling 1s and 5s windows)
  let maxCutsIn1s = 0;
  let maxCutsIn5s = 0;
  for (let i = 0; i < cutTimes.length; i++) {
    const t0 = cutTimes[i]!;
    let c1 = 0;
    let c5 = 0;
    for (let j = i; j < cutTimes.length; j++) {
      const dt = cutTimes[j]! - t0;
      if (dt <= 1.0) c1++;
      if (dt <= 5.0) c5++;
      else break;
    }
    maxCutsIn1s = Math.max(maxCutsIn1s, c1);
    maxCutsIn5s = Math.max(maxCutsIn5s, c5);
  }

  if (maxCutsIn1s > pacing.maxCutsPer1s) {
    violations.push({
      code: 'CUT_BURST_1S',
      severity: 'critical',
      message: `Cắt dồn ${maxCutsIn1s} lần trong 1s (> ${pacing.maxCutsPer1s}).`,
    });
  }
  if (maxCutsIn5s > pacing.maxCutsPer5s) {
    violations.push({
      code: 'CUT_BURST_5S',
      severity: 'warn',
      message: `Cắt dồn ${maxCutsIn5s} lần trong 5s (> ${pacing.maxCutsPer5s}).`,
    });
  }

  const staticCameraRatio = Number((staticDur / totalDurationSec).toFixed(3));
  if (staticCameraRatio > pacing.maxStaticCameraRatio) {
    violations.push({
      code: 'STATIC_CAMERA_RATIO_HIGH',
      severity: 'warn',
      message: `Tỷ lệ camera tĩnh ${(staticCameraRatio * 100).toFixed(0)}% vượt ngưỡng ${(pacing.maxStaticCameraRatio * 100).toFixed(0)}%.`,
    });
  }

  const avgShotSec = Number((sumDur / totalShots).toFixed(2));
  const hasCritical = violations.some((v) => v.severity === 'critical');
  const status: QaStatus = hasCritical ? 'FAIL' : violations.length > 0 ? 'WARN' : 'PASS';

  return {
    status,
    aspect,
    totalShots,
    totalDurationSec: Number(totalDurationSec.toFixed(2)),
    avgShotSec,
    maxShotSec: Number(maxShotSec.toFixed(2)),
    minShotSec: Number((Number.isFinite(minShotSec) ? minShotSec : 0).toFixed(2)),
    staticCameraRatio,
    maxCutsIn1s,
    maxCutsIn5s,
    violations,
  };
}
