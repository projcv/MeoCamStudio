/**
 * GĐ4 — SMOOTH CONTINUOUS TIME SAMPLING & OFFLINE EXPORT HELPERS
 *
 * Pure, deterministic helpers ensuring:
 *  - Camera and body translation ALWAYS sample at output fps by continuous time `t` (seconds).
 *  - `steppedTwos` ("on twos") is an optional style toggle for limb/face poses only, DEFAULT OFF.
 *  - Exact offline frame counts for 24/30/60 fps with zero dropped/duplicated frames.
 */

export const DEFAULT_STEPPED_TWOS = false;

export interface ExportSamplingConfig {
  readonly fps: number;
  readonly durationSec: number;
  /** Optional style toggle for limb/face poses ONLY; camera/body always sample smoothly at output fps. */
  readonly steppedTwos?: boolean;
}

export interface FrameTimeSample {
  readonly frameIndex: number;
  readonly totalFrames: number;
  /** Continuous time in seconds (always smooth at output fps) */
  readonly tSec: number;
  /** Normalized progress [0..1] */
  readonly progress01: number;
  /** Continuous time for camera & body translation (never stepped) */
  readonly cameraTimeSec: number;
  /** Pose sample time (continuous by default; quantized only when steppedTwos === true) */
  readonly poseTimeSec: number;
}

export function computeExactTotalFrames(durationSec: number, fps: number): number {
  const safeFps = Math.max(1, Math.round(fps));
  const safeDur = Math.max(0, durationSec);
  return Math.max(1, Math.round(safeDur * safeFps));
}

export function sampleExportFrame(
  frameIndex: number,
  config: ExportSamplingConfig
): FrameTimeSample {
  const safeFps = Math.max(1, Math.round(config.fps));
  const totalFrames = computeExactTotalFrames(config.durationSec, safeFps);
  const clamped = Math.max(0, Math.min(totalFrames - 1, Math.floor(frameIndex)));
  const tSec = clamped / safeFps;
  const progress01 = totalFrames > 1 ? clamped / (totalFrames - 1) : 0;
  const stepped = config.steppedTwos ?? DEFAULT_STEPPED_TWOS;
  const poseFrame = stepped ? Math.floor(clamped / 2) * 2 : clamped;

  return {
    frameIndex: clamped,
    totalFrames,
    tSec,
    progress01,
    cameraTimeSec: tSec,
    poseTimeSec: poseFrame / safeFps,
  };
}

/**
 * Checks whether an exported camera trajectory has smooth continuous motion
 * (zero accidental duplicate/stalled positions across consecutive frames).
 */
export function analyzeCameraStepSmoothness(
  positions: readonly (readonly [number, number, number])[],
  epsilonM = 1e-6
): {
  readonly frameCount: number;
  readonly stalledPairs: number;
  readonly minStepM: number;
  readonly maxStepM: number;
  readonly meanStepM: number;
} {
  if (positions.length < 2) {
    return { frameCount: positions.length, stalledPairs: 0, minStepM: 0, maxStepM: 0, meanStepM: 0 };
  }
  let stalledPairs = 0;
  let minStepM = Infinity;
  let maxStepM = 0;
  let sum = 0;
  for (let i = 1; i < positions.length; i++) {
    const a = positions[i - 1]!;
    const b = positions[i]!;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= epsilonM) stalledPairs++;
    if (d < minStepM) minStepM = d;
    if (d > maxStepM) maxStepM = d;
    sum += d;
  }
  return {
    frameCount: positions.length,
    stalledPairs,
    minStepM,
    maxStepM,
    meanStepM: sum / (positions.length - 1),
  };
}
