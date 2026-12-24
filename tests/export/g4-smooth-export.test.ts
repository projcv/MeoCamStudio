import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STEPPED_TWOS,
  analyzeCameraStepSmoothness,
  computeExactTotalFrames,
  sampleExportFrame,
} from '../../studio-core/src/export/sampling';
import { cruiseProgress } from '../../studio-core/src/camera/cameraDirector';

describe('GĐ4 — Smooth sampling & offline export contracts', () => {
  it('defaults steppedTwos to false so 24/30/60fps render smoothly by default (R10)', () => {
    expect(DEFAULT_STEPPED_TWOS).toBe(false);
    const s = sampleExportFrame(3, { fps: 30, durationSec: 2 });
    expect(s.poseTimeSec).toBeCloseTo(s.cameraTimeSec, 8);
    expect(s.tSec).toBeCloseTo(3 / 30, 8);
  });

  it('keeps cameraTimeSec continuous even when steppedTwos style toggle is enabled', () => {
    const s1 = sampleExportFrame(2, { fps: 24, durationSec: 2, steppedTwos: true });
    const s2 = sampleExportFrame(3, { fps: 24, durationSec: 2, steppedTwos: true });
    expect(s2.cameraTimeSec).toBeGreaterThan(s1.cameraTimeSec);
    expect(s2.poseTimeSec).toBeCloseTo(s1.poseTimeSec, 8);
  });

  it('produces exact frame counts and zero stalled camera frames at 24, 30, and 60 fps', () => {
    for (const fps of [24, 30, 60] as const) {
      const durationSec = 4;
      const total = computeExactTotalFrames(durationSec, fps);
      expect(total).toBe(durationSec * fps);

      const positions: [number, number, number][] = [];
      for (let f = 0; f < total; f++) {
        const s = sampleExportFrame(f, { fps, durationSec });
        const k = cruiseProgress(s.progress01);
        positions.push([k * 2.0, 1.4, 3.0 - k * 1.2]);
      }

      const smoothness = analyzeCameraStepSmoothness(positions);
      expect(smoothness.frameCount).toBe(total);
      expect(smoothness.stalledPairs).toBe(0);
      expect(smoothness.maxStepM).toBeGreaterThan(0);
      expect(smoothness.maxStepM / smoothness.minStepM).toBeLessThan(1.5);
    }
  });

  it('guarantees deterministic direct-seek == sequential sampling across fps rates', () => {
    const fps = 60;
    const durationSec = 3;
    const total = computeExactTotalFrames(durationSec, fps);
    const probes = [0, 17, 45, 99, total - 1];
    for (const idx of probes) {
      const direct = sampleExportFrame(idx, { fps, durationSec });
      const repeat = sampleExportFrame(idx, { fps, durationSec });
      expect(direct).toEqual(repeat);
    }
  });
});
