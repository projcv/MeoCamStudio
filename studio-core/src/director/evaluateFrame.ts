import type { CompiledShotEntry, CompiledWorldTimeline, EvaluatedFrameContext } from './types';
import { evaluateWorldTimeline } from '../world/worldTimeline';

function findCompiledShotAtFrame(
  shots: readonly CompiledShotEntry[],
  frame: number
): CompiledShotEntry {
  if (shots.length === 0) {
    throw new Error('[evaluateCompiledTimeline] Cannot evaluate an empty CompiledWorldTimeline');
  }
  // Binary search over sorted shot start frames (O(log N), strictly pure)
  let lo = 0;
  let hi = shots.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const entry = shots[mid]!;
    if (frame < entry.startFrame) {
      hi = mid - 1;
    } else if (frame >= entry.endFrame) {
      lo = mid + 1;
    } else {
      return entry;
    }
  }
  const clampedIdx = Math.max(0, Math.min(shots.length - 1, lo < shots.length ? lo : shots.length - 1));
  return shots[clampedIdx]!;
}

/**
 * Pure, strictly deterministic frame evaluator `evaluate(t)`.
 * Produces identical output regardless of call order (random access vs sequential playback).
 * Shared by live preview, still capture, MP4 export, and QA render-probe.
 */
export function evaluateCompiledTimeline(
  compiled: CompiledWorldTimeline,
  frame: number
): EvaluatedFrameContext {
  const safeFrame = Math.max(0, Number.isFinite(frame) ? frame : 0);
  const entry = findCompiledShotAtFrame(compiled.shots, safeFrame);
  const shotLocalFrame = Math.max(0, Math.min(entry.durationFrames - 1, safeFrame - entry.startFrame));
  const shotProgress01 =
    entry.durationFrames > 1 ? shotLocalFrame / (entry.durationFrames - 1) : 0;
  const diagramElapsedSec =
    entry.diagramSpanStartFrame !== null
      ? Math.max(0, (safeFrame - entry.diagramSpanStartFrame) / compiled.fps)
      : shotLocalFrame / compiled.fps;
  const worldFrame = evaluateWorldTimeline(compiled.worldState, safeFrame);
  const shotStartWorldFrame = evaluateWorldTimeline(compiled.worldState, entry.startFrame);
  const midFrame = Math.floor((entry.startFrame + Math.max(entry.startFrame + 1, entry.endFrame)) * 0.5);
  const endFrame = Math.max(entry.startFrame, entry.endFrame - 1);
  const shotMidWorldFrame =
    midFrame === entry.startFrame
      ? shotStartWorldFrame
      : evaluateWorldTimeline(compiled.worldState, midFrame);
  const shotEndWorldFrame =
    endFrame === entry.startFrame
      ? shotStartWorldFrame
      : evaluateWorldTimeline(compiled.worldState, endFrame);
  const cameraBeat = entry.cameraBeat;
  const beatDur = Math.max(1, cameraBeat.endFrame - cameraBeat.startFrame - 1);
  const beatProgress01 = Math.max(0, Math.min(1, (safeFrame - cameraBeat.startFrame) / beatDur));
  const beatStartWorldFrame =
    cameraBeat.startFrame === entry.startFrame
      ? shotStartWorldFrame
      : evaluateWorldTimeline(compiled.worldState, cameraBeat.startFrame);

  return {
    frame: safeFrame,
    fps: compiled.fps,
    absTimeSec: safeFrame / compiled.fps,
    shotIndex: entry.index,
    entry,
    shot: entry.shot,
    shotLocalFrame,
    shotTotalFrames: entry.durationFrames,
    shotProgress01,
    cameraBeat,
    beatProgress01,
    diagramElapsedSec,
    previousShotDescriptor: entry.previousShotDescriptor,
    worldFrame,
    shotStartWorldFrame,
    shotMidWorldFrame,
    shotEndWorldFrame,
    beatStartWorldFrame,
  };
}
