import { describe, expect, it } from 'vitest';
import type { StageFrameMeta } from '../../src/stage/createStage';
import {
  buildStageQaReport,
  evaluateStageQaFrame,
  getShotSampleFrames,
} from '../../src/stage/qa/gates';

function makeMeta(overrides: Partial<StageFrameMeta> = {}): StageFrameMeta {
  return {
    frame: 10,
    timeSec: 0.33,
    shotIndex: 0,
    shotId: 'S001',
    sceneId: 'underwater_reef',
    drawCalls: 42,
    triangles: 1200,
    rendererName: 'ANGLE',
    speakerView: 'front',
    speakerAnchors: {
      headTop: { x: 0, y: 2.0, z: 0 },
      eye: { x: 0, y: 1.7, z: 0 },
      mouth: { x: 0, y: 1.55, z: 0 },
      chest: { x: 0, y: 1.25, z: 0 },
      handR: { x: 0.35, y: 1.0, z: 0 },
      handL: { x: -0.35, y: 1.0, z: 0 },
      footCenter: { x: 0, y: 0, z: 0 },
    },
    partnerAnchors: null,
    cameraPos: [0, 1.6, 3.0],
    cameraTarget: [0, 1.3, 0],
    cameraFov: 42,
    solvedShot: null,
    speakerHeadScreen: { x: 0.5, y: 0.32 },
    speakerBoundsScreen: { minX: 0.35, maxX: 0.65, minY: 0.2, maxY: 0.8, heightFrac: 0.6 },
    isVoiceOver: false,
    speakerScreenVisible: true,
    activeViseme: 'AH',
    ...overrides,
  };
}

describe('P6-2 Stage QA Gates (§7)', () => {
  it('samples first, middle, and last frame at 30 and 60 fps', () => {
    expect(getShotSampleFrames(0, 60, 30)).toEqual([
      { sample: 'first', frame: 0 },
      { sample: 'middle', frame: 30 },
      { sample: 'last', frame: 59 },
    ]);
    expect(getShotSampleFrames(0, 60, 60)).toEqual([
      { sample: 'first', frame: 0 },
      { sample: 'middle', frame: 60 },
      { sample: 'last', frame: 119 },
    ]);
  });

  it('passes a clean medium shot inside safe area', () => {
    const v = evaluateStageQaFrame(
      { shotId: 'S001', sample: 'middle', meta: makeMeta(), shotSize: 'medium', hasCaption: true },
      '9:16'
    );
    expect(v).toEqual([]);
  });

  it('catches speaker-safe, speaker-size, speaker-occluded, speaker-facing, caption-face', () => {
    const v = evaluateStageQaFrame(
      {
        shotId: 'S001',
        sample: 'middle',
        shotSize: 'close',
        hasCaption: true,
        captionTopY: 0.8,
        meta: makeMeta({
          speakerView: 'back',
          speakerHeadScreen: { x: 0.5, y: 0.85 },
          speakerBoundsScreen: { minX: 0.45, maxX: 0.55, minY: 0.72, maxY: 0.9, heightFrac: 0.18 },
          partnerAnchors: {
            headTop: { x: 0, y: 2.0, z: 1.5 },
            eye: { x: 0, y: 1.65, z: 1.5 },
            mouth: { x: 0, y: 1.5, z: 1.5 },
            chest: { x: 0, y: 1.2, z: 1.5 },
            handR: { x: 0.35, y: 1.0, z: 1.5 },
            handL: { x: -0.35, y: 1.0, z: 1.5 },
            footCenter: { x: 0, y: 0, z: 1.5 },
          },
        }),
      },
      '9:16'
    );
    const ids = new Set(v.map((x) => x.gate));
    expect(ids.has('speaker-safe')).toBe(true);
    expect(ids.has('speaker-size')).toBe(true);
    expect(ids.has('speaker-occluded')).toBe(true);
    expect(ids.has('speaker-facing')).toBe(true);
    expect(ids.has('caption-face')).toBe(true);
  });

  it('skips speaker gates for voice_over when narrator is off stage', () => {
    const report = buildStageQaReport('16:9', [
      {
        shotId: 'S002',
        sample: 'middle',
        shotSize: 'close',
        hasCaption: true,
        meta: makeMeta({
          isVoiceOver: true,
          speakerScreenVisible: false,
          speakerView: 'back',
          speakerHeadScreen: { x: 0.99, y: 0.99 },
        }),
      },
    ]);
    expect(report.shots[0]?.skippedSpeakerGates).toBe(true);
    expect(report.violations.filter((x) => x.gate !== 'camera-volume')).toEqual([]);
  });
});
