import { STYLE } from '../../tokens/style';
import type { QualityTier } from '../../tokens/tokens';
import { seededRandom } from '../random';

let cachedPaperGrainDataUrl: string | null = null;

/**
 * Generates a deterministic 256x256 seamless paper grain texture data URL once.
 * Used as a zero-overhead painterly post layer shifted every 2 frames (Section 7.8).
 */
export function getPaperGrainDataUrl(): string {
  if (cachedPaperGrainDataUrl) return cachedPaperGrainDataUrl;
  if (typeof document === 'undefined') return '';

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const rand = seededRandom('meocam_paper_grain_v2');
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(105 + rand() * 55);
      img.data[i] = v;
      img.data[i + 1] = v - 2;
      img.data[i + 2] = v - 6;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    cachedPaperGrainDataUrl = canvas.toDataURL('image/png');
  }
  return cachedPaperGrainDataUrl ?? '';
}

export interface StylizedPostState {
  grainVisible: boolean;
  grainOpacity: number;
  grainOffsetX: number;
  grainOffsetY: number;
  halationVisible: boolean;
  vignetteOpacity: number;
}

/**
 * Computes deterministic frame-synced post-processing parameters per quality tier (Table 2A.9).
 */
export function evaluateStylizedPostState(
  frame: number,
  tier: QualityTier,
  enabled: boolean = true
): StylizedPostState {
  if (!enabled) {
    return {
      grainVisible: false,
      grainOpacity: 0,
      grainOffsetX: 0,
      grainOffsetY: 0,
      halationVisible: false,
      vignetteOpacity: 0,
    };
  }
  // Keep paper grain texture anchored (0, 0) instead of jumping randomly every 2 frames,
  // preventing background surface crawl/flicker across static and gently drifting shots.
  void frame;
  return {
    grainVisible: tier !== 'low',
    grainOpacity: tier === 'low' ? 0 : STYLE.post.grainOpacity,
    grainOffsetX: 0,
    grainOffsetY: 0,
    halationVisible: tier === 'high',
    vignetteOpacity: STYLE.post.vignetteOpacity,
  };
}
