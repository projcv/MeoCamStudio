/**
 * UNIFIED ZERO-LAG AUDIO-VISUAL TIMELINE INDEX (Single Source of Truth `t`)
 *
 * Eliminates audio / subtitle / camera / actor drift across both real-time preview and
 * MP4/FFmpeg video export by binding ALL 4 subsystems to ONE locked timeline table:
 *   - Track 1 (TTS Voice & SFX Audio)
 *   - Karaoke Subtitles
 *   - Actor / Action State
 *   - Shot Camera & `@transition` (`cut | fade | wipe`)
 *
 * Invariant:
 *   For every shot entry `s` whose primary line is `s.line_ids[0]`:
 *     `audioStartMs === subtitleStartMs === cameraShotStartMs` (0ms drift).
 */

import type { Shot, ShotPlan, Timings } from '../../studio-core/src/schemas';
import {
  resolveShotTransition,
  type ResolvedShotTransition,
} from './sceneTransition';

export interface UnifiedLineAlignment {
  readonly lineId: string;
  readonly shotId: string;
  readonly shotIndex: number;
  readonly sceneId: string;
  /** Authoritative timeline start in milliseconds (0ms drift across audio, subtitle, camera) */
  readonly startMs: number;
  readonly endMs: number;
  readonly audioStartMs: number;
  readonly subtitleStartMs: number;
  readonly cameraShotStartMs: number;
  readonly startSec: number;
  readonly endSec: number;
  readonly startFrame: number;
  readonly endFrame: number;
}

export interface UnifiedShotAlignment {
  readonly shotIndex: number;
  readonly shot: Shot;
  readonly startMs: number;
  readonly endMs: number;
  readonly startSec: number;
  readonly endSec: number;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly firstLineId: string | null;
  readonly isSceneEntry: boolean;
}

export interface UnifiedTimelineIndex {
  readonly fps: number;
  readonly baseOffsetSec: number;
  readonly totalDurationSec: number;
  readonly totalFrames: number;
  readonly shots: readonly UnifiedShotAlignment[];
  readonly lines: readonly UnifiedLineAlignment[];
  readonly lineById: ReadonlyMap<string, UnifiedLineAlignment>;
  readonly shotById: ReadonlyMap<string, UnifiedShotAlignment>;
}

export interface UnifiedTimelineSample {
  readonly timeSec: number;
  readonly absTimingsSec: number;
  readonly absTimeSec: number;
  readonly frame: number;
  readonly shotAlignment: UnifiedShotAlignment;
  readonly shot: Shot;
  readonly activeLine: UnifiedLineAlignment | null;
  readonly transition: ResolvedShotTransition;
}

/**
 * Computes the single authoritative `baseOffsetSec` for a ShotPlan + Timings pair.
 */
export function resolvePlanBaseOffsetSec(plan: ShotPlan, timings: Timings): number {
  const firstShot = plan.shots[0];
  if (!firstShot) return 0;
  const firstLineId = firstShot.line_ids[0];
  if (!firstLineId) return 0;
  const firstTiming = timings.lines.find((l) => l.id === firstLineId);
  if (!firstTiming) return 0;
  // Portrait shorts may start at a later highlight line; full-length starts at 0 unless offset
  if (plan.format === 'short_9x16') {
    return Number(Math.max(0, firstTiming.start - firstShot.time.start_sec).toFixed(3));
  }
  return Number(Math.max(0, firstTiming.start - firstShot.time.start_sec).toFixed(3));
}

/**
 * Builds the locked Single-Source-of-Truth timeline index synchronizing Audio, Subtitles,
 * Actor State, and Shot Camera to exact millisecond precision (0ms drift).
 */
export function buildUnifiedTimelineIndex(
  plan: ShotPlan,
  timings: Timings
): UnifiedTimelineIndex {
  const fps = Math.max(1, plan.fps || 30);
  const baseOffsetSec = resolvePlanBaseOffsetSec(plan, timings);
  const timingById = new Map(timings.lines.map((l) => [l.id, l]));

  const shots: UnifiedShotAlignment[] = [];
  const lines: UnifiedLineAlignment[] = [];
  const lineById = new Map<string, UnifiedLineAlignment>();
  const shotById = new Map<string, UnifiedShotAlignment>();

  for (let i = 0; i < plan.shots.length; i++) {
    const shot = plan.shots[i]!;
    const prevShot = i > 0 ? plan.shots[i - 1]! : null;
    const isSceneEntry = !prevShot || prevShot.env !== shot.env;
    const firstLineId = shot.line_ids[0] ?? null;
    const firstTiming = firstLineId ? timingById.get(firstLineId) : undefined;

    // Authoritative shot start locked strictly to first line timing when available -> 0ms drift!
    const lockedStartSec = firstTiming
      ? Math.max(0, Number((firstTiming.start - baseOffsetSec).toFixed(3)))
      : Math.max(0, Number(shot.time.start_sec.toFixed(3)));
    const startMs = Math.round(lockedStartSec * 1000);
    const endSec = Math.max(lockedStartSec + 1 / fps, Number(shot.time.end_sec.toFixed(3)));
    const endMs = Math.round(endSec * 1000);

    const shotAlign: UnifiedShotAlignment = {
      shotIndex: i,
      shot,
      startMs,
      endMs,
      startSec: startMs / 1000,
      endSec: endMs / 1000,
      startFrame: Math.round((startMs / 1000) * fps),
      endFrame: Math.max(Math.round((startMs / 1000) * fps) + 1, Math.round((endMs / 1000) * fps)),
      firstLineId,
      isSceneEntry,
    };
    shots.push(shotAlign);
    shotById.set(shot.shot_id, shotAlign);

    for (let li = 0; li < shot.line_ids.length; li++) {
      const lid = shot.line_ids[li]!;
      const lt = timingById.get(lid);
      const lineStartSec = lt
        ? Math.max(0, Number((lt.start - baseOffsetSec).toFixed(3)))
        : shotAlign.startSec;
      const lineEndSec = lt
        ? Math.max(lineStartSec + 0.05, Number((lt.end - baseOffsetSec).toFixed(3)))
        : shotAlign.endSec;

      const lineStartMs = li === 0 ? startMs : Math.round(lineStartSec * 1000);
      const lineEndMs = Math.round(lineEndSec * 1000);

      const lineAlign: UnifiedLineAlignment = {
        lineId: lid,
        shotId: shot.shot_id,
        shotIndex: i,
        sceneId: shot.env,
        startMs: lineStartMs,
        endMs: lineEndMs,
        audioStartMs: lineStartMs,
        subtitleStartMs: lineStartMs,
        cameraShotStartMs: li === 0 ? startMs : lineStartMs,
        startSec: lineStartMs / 1000,
        endSec: lineEndMs / 1000,
        startFrame: Math.round((lineStartMs / 1000) * fps),
        endFrame: Math.round((lineEndMs / 1000) * fps),
      };
      lines.push(lineAlign);
      lineById.set(lid, lineAlign);
    }
  }

  return {
    fps,
    baseOffsetSec,
    totalDurationSec: plan.total_sec,
    totalFrames: plan.total_frames,
    shots,
    lines,
    lineById,
    shotById,
  };
}

/**
 * Evaluates exact locked shot, active line, subtitle timestamp, and `@transition` state
 * for any timeline timestamp `timeSec` (single source of truth `t`).
 */
export function sampleUnifiedTimeline(
  index: UnifiedTimelineIndex,
  plan: ShotPlan,
  timeSec: number
): UnifiedTimelineSample {
  const clampedTime = Math.max(0, Math.min(index.totalDurationSec, timeSec));
  const timeMs = Math.round(clampedTime * 1000);
  const frame = Math.min(
    Math.max(0, index.totalFrames - 1),
    Math.floor(clampedTime * index.fps + 1e-6)
  );

  let shotAlignment = index.shots[0]!;
  for (let i = 0; i < index.shots.length; i++) {
    const cand = index.shots[i]!;
    if (timeMs >= cand.startMs && timeMs < cand.endMs) {
      shotAlignment = cand;
      break;
    }
    if (timeMs >= cand.startMs) {
      shotAlignment = cand;
    }
  }

  let activeLine: UnifiedLineAlignment | null = null;
  for (let i = 0; i < index.lines.length; i++) {
    const l = index.lines[i]!;
    if (timeMs >= l.startMs && timeMs <= l.endMs) {
      activeLine = l;
      break;
    }
  }

  const transition = resolveShotTransition(plan, frame);

  const absTimeSec = clampedTime + index.baseOffsetSec;
  return {
    timeSec: clampedTime,
    absTimingsSec: absTimeSec,
    absTimeSec,
    frame,
    shotAlignment,
    shot: shotAlignment.shot,
    activeLine,
    transition,
  };
}
