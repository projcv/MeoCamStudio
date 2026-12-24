import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { resolveCharacter } from '../../src/puppet/fromCharacterSpec';
import { PUPPET_TOKENS } from '../../src/puppet/tokens';
import { computeAnchors, createRestPose, DEFAULT_FACE_STATE, draw } from '../../src/puppet/draw';
import type { PuppetCanvasContext, PuppetSpec, View } from '../../src/puppet/types';

const VIEWS: readonly View[] = ['front', 'three_quarter', 'side', 'back'];

function renderBuffer(spec: PuppetSpec, view: View, frontHand: 'L' | 'R' | null = null, layer: 'body' | 'frontHand' = 'body'): Uint8ClampedArray {
  const canvas = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const ctx = canvas.getContext('2d') as unknown as PuppetCanvasContext;
  const pose = { ...createRestPose(spec, view), frontHand };
  draw(ctx, spec, pose, DEFAULT_FACE_STATE, view, layer);
  return canvas.getContext('2d').getImageData(0, 0, PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight).data;
}

function countOpaqueEdgePixels(rgba: Uint8ClampedArray, w: number, h: number): number {
  let count = 0;
  for (let x = 0; x < w; x++) {
    if (rgba[x * 4 + 3] > 0) count++;
    if (rgba[((h - 1) * w + x) * 4 + 3] > 0) count++;
  }
  for (let y = 1; y < h - 1; y++) {
    if (rgba[(y * w) * 4 + 3] > 0) count++;
    if (rgba[(y * w + (w - 1)) * 4 + 3] > 0) count++;
  }
  return count;
}

function countOpaquePixels(rgba: Uint8ClampedArray): number {
  let count = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] > 0) count++;
  }
  return count;
}

function countDiffPixels(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
      diff++;
    }
  }
  return diff;
}

describe('2.5D Puppet Drawing (P1-3)', () => {
  it('draws 4 visually distinct views for host_meocam, lao_hac, and ong_giao', () => {
    for (const id of ['host_meocam', 'lao_hac', 'ong_giao']) {
      const spec = resolveCharacter(id);
      const buffers = VIEWS.map((v) => renderBuffer(spec, v));

      for (let i = 0; i < VIEWS.length; i++) {
        expect(countOpaquePixels(buffers[i])).toBeGreaterThan(20_000);
        for (let j = i + 1; j < VIEWS.length; j++) {
          const diff = countDiffPixels(buffers[i], buffers[j]);
          expect(diff, `${id}: ${VIEWS[i]} vs ${VIEWS[j]} must differ`).toBeGreaterThan(2_000);
        }
      }
    }
  });

  it('has zero opaque pixels touching any canvas edge across heightScale 0.6 to 1.25', () => {
    const scales = [0.6, 0.85, 1.0, 1.15, 1.25];
    const baseSpecs = ['host_meocam', 'lao_hac', 'ong_giao'].map((id) => resolveCharacter(id));

    for (const base of baseSpecs) {
      for (const heightScale of scales) {
        const scaled: PuppetSpec = { ...base, heightScale };
        for (const view of VIEWS) {
          const rgba = renderBuffer(scaled, view);
          const edgeCount = countOpaqueEdgePixels(
            rgba,
            PUPPET_TOKENS.canvasWidth,
            PUPPET_TOKENS.canvasHeight
          );
          expect(
            edgeCount,
            `${base.id} heightScale=${heightScale} view=${view} touched canvas edge`
          ).toBe(0);
        }
      }
    }
  });

  it('separates body and frontHand layers cleanly and is 100% deterministic', () => {
    const spec = resolveCharacter('host_meocam');
    const a = renderBuffer(spec, 'three_quarter');
    const b = renderBuffer(spec, 'three_quarter');
    expect(countDiffPixels(a, b)).toBe(0);

    const emptyFront = renderBuffer(spec, 'three_quarter', null, 'frontHand');
    expect(countOpaquePixels(emptyFront)).toBe(0);

    const activeFront = renderBuffer(spec, 'three_quarter', 'R', 'frontHand');
    expect(countOpaquePixels(activeFront)).toBeGreaterThan(1_000);

    const bodyWithoutR = renderBuffer(spec, 'three_quarter', 'R', 'body');
    expect(countDiffPixels(a, bodyWithoutR)).toBeGreaterThan(1_000);

    const anchors = computeAnchors(spec, createRestPose(spec, 'front'));
    expect(anchors.headTop.y).toBeGreaterThan(anchors.eye.y);
    expect(anchors.eye.y).toBeGreaterThan(anchors.mouth.y);
    expect(anchors.mouth.y).toBeGreaterThan(anchors.chest.y);
    expect(anchors.chest.y).toBeGreaterThan(anchors.footCenter.y);
  });

  it('keeps src/puppet pure: zero React imports and zero non-deterministic calls', () => {
    const puppetDir = path.resolve(process.cwd(), 'src/puppet');
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
      }
      return out;
    };

    const files = walk(puppetDir);
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${file} must not import React`).not.toMatch(/from\s+['"]react['"]/);
      expect(src, `${file} must not use Math.random`).not.toContain('Math.random');
      expect(src, `${file} must not use Date.now`).not.toContain('Date.now');
      expect(src, `${file} must not use performance.now`).not.toContain('performance.now');
    }
  });
});
