import { describe, expect, it } from 'vitest';
import type { Timings } from '../src/schemas';
import {
  CAPTION_STYLE_PRESETS,
  DEFAULT_CAPTION_STYLE,
  drawKaraokeCaptionOnCanvas,
  getActiveKaraokeDisplay,
  isCaptionStyleId,
} from '../../src/studio/karaokeCaption';

function createMockTimings(): Timings {
  return {
    version: 1,
    audio_sr: 48000,
    total_sec: 3.0,
    lines: [
      {
        id: 'L001',
        wav: 'L001.wav',
        start: 0.0,
        end: 2.0,
        align: 'forced',
        words: [
          { w: 'mọi', s: 0.0, e: 0.5 },
          { w: 'thứ', s: 0.5, e: 1.0 },
          { w: 'đều', s: 1.0, e: 1.5 },
          { w: 'rõ', s: 1.5, e: 2.0 },
        ],
      },
    ],
  };
}

interface RecordedTextDraw {
  text: string;
  fillStyle: string;
}

function createMockCanvasContext() {
  const filledTexts: RecordedTextDraw[] = [];
  const strokedTexts: { text: string; strokeStyle: string; lineWidth: number }[] = [];
  let pathFillCount = 0;
  let pathStrokeCount = 0;

  const ctx = {
    font: '',
    textAlign: 'left',
    textBaseline: 'middle',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    miterLimit: 10,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    arcTo() {},
    closePath() {},
    fill() {
      pathFillCount += 1;
    },
    stroke() {
      pathStrokeCount += 1;
    },
    measureText(text: string) {
      return { width: text.length * 24 };
    },
    strokeText(text: string) {
      strokedTexts.push({
        text,
        strokeStyle: String(this.strokeStyle),
        lineWidth: this.lineWidth,
      });
    },
    fillText(text: string) {
      filledTexts.push({
        text,
        fillStyle: String(this.fillStyle),
      });
    },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    filledTexts,
    strokedTexts,
    getPathFillCount: () => pathFillCount,
    getPathStrokeCount: () => pathStrokeCount,
  };
}

describe('karaokeCaption styles', () => {
  it('defaults to classic borderless outline_yellow and validates presets', () => {
    expect(DEFAULT_CAPTION_STYLE).toBe('outline_yellow');
    expect(CAPTION_STYLE_PRESETS.map((p) => p.id)).toEqual([
      'outline_yellow',
      'outline_progressive',
      'tiktok_pill',
      'minimal_clean',
      'none',
    ]);
    expect(isCaptionStyleId('outline_yellow')).toBe(true);
    expect(isCaptionStyleId('unknown_style')).toBe(false);
  });

  it('resolves active and spoken words consistently for preview and export', () => {
    const timings = createMockTimings();
    const display = getActiveKaraokeDisplay(timings, 0.7, true);
    expect(display).not.toBeNull();
    expect(display?.activeLocalIdx).toBe(1);
    expect(display?.words.map((w) => [w.text, w.isSpoken, w.isActive])).toEqual([
      ['mọi', true, false],
      ['thứ', false, true],
      ['đều', false, false],
      ['rõ', false, false],
    ]);
  });

  it('outline_yellow renders NO background box, thick black outline, yellow active word and white others', () => {
    const timings = createMockTimings();
    const mock = createMockCanvasContext();
    drawKaraokeCaptionOnCanvas(mock.ctx, timings, 0.7, 1080, 1920, true, 'outline_yellow');

    expect(mock.getPathFillCount()).toBe(0);
    expect(mock.getPathStrokeCount()).toBe(0);
    expect(mock.strokedTexts).toHaveLength(4);
    expect(mock.strokedTexts.every((s) => s.strokeStyle === '#09090B' && s.lineWidth >= 7)).toBe(
      true
    );
    expect(mock.filledTexts).toEqual([
      { text: 'mọi', fillStyle: '#FFFFFF' },
      { text: 'thứ', fillStyle: '#FFE135' },
      { text: 'đều', fillStyle: '#FFFFFF' },
      { text: 'rõ', fillStyle: '#FFFFFF' },
    ]);
  });

  it('outline_progressive renders NO background box and highlights spoken + active words in yellow', () => {
    const timings = createMockTimings();
    const mock = createMockCanvasContext();
    drawKaraokeCaptionOnCanvas(mock.ctx, timings, 0.7, 1080, 1920, true, 'outline_progressive');

    expect(mock.getPathFillCount()).toBe(0);
    expect(mock.filledTexts).toEqual([
      { text: 'mọi', fillStyle: '#FFE135' },
      { text: 'thứ', fillStyle: '#FFE135' },
      { text: 'đều', fillStyle: '#FFFFFF' },
      { text: 'rõ', fillStyle: '#FFFFFF' },
    ]);
  });

  it('tiktok_pill draws translucent background container + yellow active pill', () => {
    const timings = createMockTimings();
    const mock = createMockCanvasContext();
    drawKaraokeCaptionOnCanvas(mock.ctx, timings, 0.7, 1080, 1920, true, 'tiktok_pill');

    expect(mock.getPathFillCount()).toBe(2);
    expect(mock.getPathStrokeCount()).toBe(1);
    expect(mock.filledTexts.find((t) => t.text === 'thứ')?.fillStyle).toBe('#0B0E14');
  });

  it('minimal_clean renders NO background box and uses gold accent on active word', () => {
    const timings = createMockTimings();
    const mock = createMockCanvasContext();
    drawKaraokeCaptionOnCanvas(mock.ctx, timings, 0.7, 1920, 1080, false, 'minimal_clean');

    expect(mock.getPathFillCount()).toBe(0);
    expect(mock.filledTexts.find((t) => t.text === 'thứ')?.fillStyle).toBe('#FACC15');
    expect(mock.filledTexts.find((t) => t.text === 'mọi')?.fillStyle).toBe('#F8FAFC');
  });

  it('none renders nothing at all', () => {
    const timings = createMockTimings();
    const mock = createMockCanvasContext();
    drawKaraokeCaptionOnCanvas(mock.ctx, timings, 0.7, 1080, 1920, true, 'none');

    expect(mock.getPathFillCount()).toBe(0);
    expect(mock.strokedTexts).toHaveLength(0);
    expect(mock.filledTexts).toHaveLength(0);
  });
});
