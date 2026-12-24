/**
 * GĐ7 — PRE-EXPORT QA GATE
 *
 * Runs structured GĐ0–GĐ6 checks against a compiled ShotPlan / raw script lines
 * BEFORE rendering/exporting video. Fatal errors block export and point to exact
 * script line numbers so defects are never silently exported.
 */

import { ALL_SCENE_SPECS_V3 } from '../scene/specs/index';
import { getInteractionDefinition } from '../world/interactionRegistry';
import {
  getSafeAreaRect,
  layoutText,
  parseImpactDirective,
  validateImpactCooldown,
  type ImpactCue,
  type TextAspect,
} from '../text/layoutText';

export type QaGateSeverity = 'fatal' | 'warn';

export interface PreExportIssue {
  readonly code: string;
  readonly severity: QaGateSeverity;
  readonly phase: 'GĐ2' | 'GĐ3' | 'GĐ4' | 'GĐ5' | 'GĐ6';
  readonly line?: number;
  readonly shotId?: string;
  readonly message: string;
}

export interface PreExportGateResult {
  readonly allowed: boolean;
  readonly fatalCount: number;
  readonly warnCount: number;
  readonly issues: readonly PreExportIssue[];
}

export interface PreExportShotInput {
  readonly shot_id: string;
  readonly line?: number;
  readonly env: string;
  readonly text: string;
  readonly startSec: number;
  readonly actVerbs?: readonly string[];
  readonly impactLine?: string;
}

const KNOWN_SCENE_IDS: ReadonlySet<string> = new Set(ALL_SCENE_SPECS_V3.map((s) => s.id));

export function runPreExportQaGate(params: {
  readonly shots: readonly PreExportShotInput[];
  readonly aspect: TextAspect;
  readonly fps: number;
  readonly canvasWidth?: number;
  readonly canvasHeight?: number;
}): PreExportGateResult {
  const issues: PreExportIssue[] = [];
  const canvasW = params.canvasWidth ?? (params.aspect === '9x16' ? 1080 : 1920);
  const canvasH = params.canvasHeight ?? (params.aspect === '9x16' ? 1920 : 1080);
  const safe = getSafeAreaRect(canvasW, canvasH, params.aspect);

  if (!Number.isFinite(params.fps) || params.fps < 12 || params.fps > 120) {
    issues.push({
      code: 'EXPORT_INVALID_FPS',
      severity: 'fatal',
      phase: 'GĐ4',
      message: `fps=${params.fps} không hợp lệ (chỉ hỗ trợ 12–120 fps, khuyến nghị 24/30/60).`,
    });
  }

  const impactTimeline: { cue: ImpactCue; timeSec: number }[] = [];

  for (const shot of params.shots) {
    // GĐ2 / GĐ6: Scene ID must exist in canonical registry
    if (!KNOWN_SCENE_IDS.has(shot.env)) {
      issues.push({
        code: 'UNKNOWN_SCENE',
        severity: 'fatal',
        phase: 'GĐ2',
        line: shot.line,
        shotId: shot.shot_id,
        message: `Bối cảnh "${shot.env}" không tồn tại trong registry V3.`,
      });
    }

    // GĐ2: All act verbs must exist in interactionRegistry
    for (const verb of shot.actVerbs ?? []) {
      if (!getInteractionDefinition(verb)) {
        issues.push({
          code: 'UNKNOWN_VERB',
          severity: 'fatal',
          phase: 'GĐ2',
          line: shot.line,
          shotId: shot.shot_id,
          message: `Hành động "${verb}" không tồn tại trong interactionRegistry.`,
        });
      }
    }

    // GĐ5: @impact syntax & word limits
    if (shot.impactLine) {
      const parsed = parseImpactDirective(shot.impactLine, shot.line);
      for (const err of parsed.errors) {
        issues.push({
          code: err.code,
          severity: 'fatal',
          phase: 'GĐ5',
          line: err.line ?? shot.line,
          shotId: shot.shot_id,
          message: err.message,
        });
      }
      if (parsed.cue) {
        impactTimeline.push({ cue: parsed.cue, timeSec: shot.startSec });
      }
    }

    // GĐ5: Caption safe-area layout check (non-truncating)
    if (shot.text.trim().length > 0) {
      const capBox = {
        x: safe.x,
        y: safe.y + safe.height * 0.72,
        width: safe.width,
        height: safe.height * 0.24,
      };
      const lay = layoutText(shot.text, capBox, {
        maxFontSize: params.aspect === '9x16' ? 44 : 40,
        minFontSize: 20,
        maxLines: 3,
      });
      if (!lay.ok) {
        issues.push({
          code: 'TEXT_OVERFLOW',
          severity: 'warn',
          phase: 'GĐ5',
          line: shot.line,
          shotId: shot.shot_id,
          message: lay.message ?? `Chữ thoại quá dài ở shot ${shot.shot_id}.`,
        });
      }
    }
  }

  // GĐ5: @impact cooldown across episode
  for (const err of validateImpactCooldown(impactTimeline)) {
    issues.push({
      code: err.code,
      severity: 'fatal',
      phase: 'GĐ5',
      line: err.line,
      message: err.message,
    });
  }

  const fatalCount = issues.filter((i) => i.severity === 'fatal').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  return {
    allowed: fatalCount === 0,
    fatalCount,
    warnCount,
    issues,
  };
}
