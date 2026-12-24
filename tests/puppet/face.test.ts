import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { resolveCharacter } from '../../src/puppet/fromCharacterSpec';
import { PUPPET_TOKENS } from '../../src/puppet/tokens';
import { createRestPose, DEFAULT_FACE_STATE, draw } from '../../src/puppet/draw';
import {
  ALL_EXPRESSION_IDS,
  ALL_WORKSHOP_EXPRESSION_IDS,
  EXPRESSION_TABLE,
  getExpressionParams,
  resolveExpressionId,
} from '../../src/puppet/face/expressions';
import {
  ALL_VISEME_IDS,
  evaluateBlink,
  evaluatePuppetFace,
} from '../../src/puppet/face/lipsync';
import type { FaceState, PuppetCanvasContext } from '../../src/puppet/types';
import type { Timings } from '../../studio-core/src/schemas';

// Face bounding box on 1024x1536 canvas for host_meocam front rest pose
// (head center ~ (512, 620), radius ~ 190px -> face interior crop)
const FACE_CROP = { x: 342, y: 450, w: 340, h: 330 };

function renderFaceCrop(face: FaceState): Uint8ClampedArray {
  const spec = resolveCharacter('host_meocam');
  const pose = createRestPose(spec, 'front');
  const canvas = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const ctx = canvas.getContext('2d') as unknown as PuppetCanvasContext;
  draw(ctx, spec, pose, face, 'front', 'body');
  return canvas
    .getContext('2d')
    .getImageData(FACE_CROP.x, FACE_CROP.y, FACE_CROP.w, FACE_CROP.h).data;
}

function diffRatio(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const totalPixels = a.length / 4;
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (
      Math.abs(a[i] - b[i]) > 2 ||
      Math.abs(a[i + 1] - b[i + 1]) > 2 ||
      Math.abs(a[i + 2] - b[i + 2]) > 2 ||
      Math.abs(a[i + 3] - b[i + 3]) > 2
    ) {
      diff++;
    }
  }
  return diff / totalPixels;
}

describe('Puppet Face, Expressions, Visemes & Lip-Sync (P2)', () => {
  it('covers all 24 enum expressions and maps all 17 workshop expressions cleanly', () => {
    expect(ALL_EXPRESSION_IDS.length).toBe(24);
    expect(Object.keys(EXPRESSION_TABLE).length).toBe(24);
    for (const id of ALL_EXPRESSION_IDS) {
      expect(getExpressionParams(id)).toBeDefined();
    }
    expect(ALL_WORKSHOP_EXPRESSION_IDS.length).toBe(17);
    for (const wid of ALL_WORKSHOP_EXPRESSION_IDS) {
      const canonical = resolveExpressionId(wid);
      expect(EXPRESSION_TABLE[canonical]).toBeDefined();
    }
    expect(() => resolveExpressionId('not_an_expression')).toThrow(/not_an_expression/);
  });

  it('guarantees every pair of all 24 expressions differs by at least 1% of face pixels', () => {
    const buffers = ALL_EXPRESSION_IDS.map((expression) =>
      renderFaceCrop({ ...DEFAULT_FACE_STATE, expression })
    );

    let minDiff = 1;
    let minPair = '';
    for (let i = 0; i < ALL_EXPRESSION_IDS.length; i++) {
      for (let j = i + 1; j < ALL_EXPRESSION_IDS.length; j++) {
        const ratio = diffRatio(buffers[i], buffers[j]);
        if (ratio < minDiff) {
          minDiff = ratio;
          minPair = `${ALL_EXPRESSION_IDS[i]} vs ${ALL_EXPRESSION_IDS[j]}`;
        }
        expect(
          ratio,
          `Expressions ${ALL_EXPRESSION_IDS[i]} vs ${ALL_EXPRESSION_IDS[j]} differed by ${(ratio * 100).toFixed(2)}% (< 1%)`
        ).toBeGreaterThanOrEqual(0.01);
      }
    }
    expect(minDiff, `closest pair was ${minPair}`).toBeGreaterThanOrEqual(0.01);
  });

  it('renders all 9 visemes distinctly and produces identical pixels for identical input', () => {
    expect(ALL_VISEME_IDS.length).toBe(9);
    const buffers = ALL_VISEME_IDS.map((viseme) =>
      renderFaceCrop({ ...DEFAULT_FACE_STATE, viseme })
    );

    for (let i = 0; i < ALL_VISEME_IDS.length; i++) {
      for (let j = i + 1; j < ALL_VISEME_IDS.length; j++) {
        const ratio = diffRatio(buffers[i], buffers[j]);
        expect(
          ratio,
          `Visemes ${ALL_VISEME_IDS[i]} vs ${ALL_VISEME_IDS[j]} must visually differ`
        ).toBeGreaterThan(0.001);
      }
    }

    // Identical input -> 0 pixel diff
    const repeat = renderFaceCrop({ ...DEFAULT_FACE_STATE, expression: 'angry_fire', viseme: 'AH' });
    const first = renderFaceCrop({ ...DEFAULT_FACE_STATE, expression: 'angry_fire', viseme: 'AH' });
    expect(diffRatio(first, repeat)).toBe(0);
  });

  it('evaluates deterministic blink from (seed, t) and drives visemes from evaluateLipSyncAtTime', () => {
    // Same (seed, t) always yields identical blink value
    for (let t = 0; t <= 10; t += 0.05) {
      expect(evaluateBlink('host_meocam', t)).toBe(evaluateBlink('host_meocam', t));
    }
    // At least one full blink occurs within 10s, and eyes are open >85% of frames
    let closedFrames = 0;
    let openFrames = 0;
    for (let f = 0; f < 300; f++) {
      const b = evaluateBlink('host_meocam', f / 30);
      if (b >= 0.85) closedFrames++;
      if (b === 0) openFrames++;
    }
    expect(closedFrames).toBeGreaterThanOrEqual(2);
    expect(openFrames).toBeGreaterThan(240);

    // Lip-sync integration across Vietnamese words producing diverse visemes
    const timings: Timings = {
      version: 1,
      audio_sr: 48000,
      total_sec: 3.0,
      lines: [
        {
          id: 'L001',
          wav: 'L001.wav',
          start: 0.2,
          end: 2.6,
          align: 'forced',
          words: [
            { w: 'phở', s: 0.2, e: 0.6 },
            { w: 'bò', s: 0.6, e: 1.0 },
            { w: 'mềm', s: 1.0, e: 1.4 },
            { w: 'vui', s: 1.4, e: 1.8 },
            { w: 'thật', s: 1.8, e: 2.2 },
            { w: 'đi', s: 2.2, e: 2.6 },
          ],
        },
      ],
    };

    const observed = new Set<string>();
    for (let t = 0; t <= 2.9; t += 0.04) {
      const res = evaluatePuppetFace({
        seed: 'host_meocam',
        t,
        expression: 'happy',
        isSpeaker: true,
        timings,
      });
      observed.add(res.face.viseme);
    }
    expect(observed.has('rest')).toBe(true);
    expect(observed.has('FV')).toBe(true);
    expect(observed.has('MBP')).toBe(true);
    expect(observed.has('OH')).toBe(true);
    expect(observed.has('UW')).toBe(true);
    expect(observed.has('LTH')).toBe(true);
    expect(observed.has('IH')).toBe(true);
    expect(observed.size).toBeGreaterThanOrEqual(7);
  });
});
