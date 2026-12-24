/**
 * Stage Time & Frame Parity Helpers (P4-1, §5.4)
 * Guarantees frame 2k at 60fps produces identical time t and quantized pose time as frame k at 30fps.
 * MUST NOT import React or use non-deterministic APIs.
 */

import type { Shot, ShotPlan } from '../../studio-core/src/schemas';
import type { TimeOfDayV3 } from '../scene/SceneSpec';

/** Exact time in seconds for frame `f` at playback rate `fps`. */
export function frameToSeconds(frame: number, fps: number): number {
  const safeFps = fps > 0 ? fps : 30;
  return Math.max(0, frame) / safeFps;
}

/**
 * Quantizes continuous time `t` to a stepped puppet pose rate (default 12 fps)
 * so 60fps and 30fps evaluate identical puppet poses at identical timestamps.
 */
export function quantizePoseTime(tSec: number, poseFps = 12): number {
  const safeRate = poseFps > 0 ? poseFps : 12;
  return Math.floor(Math.max(0, tSec) * safeRate + 1e-9) / safeRate;
}

/**
 * Finds the active Shot at time `tSec` (seconds) within a ShotPlan.
 * Pure, order-independent lookup.
 */
export function findShotAtTime(
  plan: ShotPlan,
  tSec: number
): { readonly shot: Shot; readonly index: number; readonly localSec: number; readonly progress01: number } {
  const clampedT = Math.max(0, tSec);
  for (let i = 0; i < plan.shots.length; i++) {
    const shot = plan.shots[i];
    if (clampedT >= shot.time.start_sec && clampedT < shot.time.end_sec) {
      const dur = Math.max(1e-4, shot.time.end_sec - shot.time.start_sec);
      const localSec = clampedT - shot.time.start_sec;
      return {
        shot,
        index: i,
        localSec,
        progress01: Math.max(0, Math.min(1, localSec / dur)),
      };
    }
  }
  const lastIdx = Math.max(0, plan.shots.length - 1);
  const lastShot = plan.shots[lastIdx];
  const dur = Math.max(1e-4, lastShot.time.end_sec - lastShot.time.start_sec);
  return {
    shot: lastShot,
    index: lastIdx,
    localSec: Math.min(dur, Math.max(0, clampedT - lastShot.time.start_sec)),
    progress01: 1,
  };
}

/** Maps shot time_of_day or lighting preset to V3 scene TimeOfDayV3 ('day' | 'dusk' | 'night'). */
export function resolveShotTimeOfDay(shot: Shot): TimeOfDayV3 {
  if (shot.time_of_day === 'day' || shot.time_of_day === 'dusk' || shot.time_of_day === 'night') {
    return shot.time_of_day;
  }
  const preset = shot.lighting?.preset;
  if (preset === 'night' || preset === 'moonlight' || preset === 'neon' || preset === 'storm_dark') {
    return 'night';
  }
  if (preset === 'sunset' || preset === 'sunrise' || preset === 'dramatic') {
    return 'dusk';
  }
  return 'day';
}
