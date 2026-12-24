/**
 * Headless Render Stage Browser Entry (P4-1, §5.4 & §6)
 * Loaded by `render.html` in Playwright Chromium for deterministic still, sheet, QA, and MP4 rendering.
 * Exposes `window.__stage` with ZERO React dependencies.
 */

import {
  createStage,
  type Stage,
  type StageFrameMeta,
  type StageOptions,
  type StagePreviewTarget,
} from './createStage';

export interface WindowStageBridge {
  load(options: StageOptions): Promise<{
    totalFrames: number;
    width: number;
    height: number;
    rendererName: string;
  }>;
  renderFrame(n: number): StageFrameMeta;
  renderPreview(target: StagePreviewTarget): StageFrameMeta;
  setOptions(patch: Partial<StageOptions>): void;
  getFrameDataUrl(mime?: 'image/png' | 'image/jpeg', quality?: number): string;
  getFrameHash(): string;
  getLastMeta(): StageFrameMeta | null;
  dispose(): void;
}

declare global {
  interface Window {
    __stage?: WindowStageBridge;
    __stageReady?: boolean;
  }
}

let activeStage: Stage | null = null;
const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement | null;

function computeCanvasHash(c: HTMLCanvasElement): string {
  const ctx = c.getContext('2d');
  if (!ctx) return '00000000';
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i]!;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const bridge: WindowStageBridge = {
  async load(options: StageOptions) {
    if (!canvas) {
      throw new Error('[renderEntry] Missing #stage-canvas element');
    }
    if (activeStage) {
      activeStage.dispose();
      activeStage = null;
    }
    activeStage = createStage(canvas, options);
    await activeStage.ready();
    const first = activeStage.renderFrame(0);
    return {
      totalFrames: activeStage.getTotalFrames(),
      width: canvas.width,
      height: canvas.height,
      rendererName: first.rendererName,
    };
  },
  renderFrame(n: number): StageFrameMeta {
    if (!activeStage) {
      throw new Error('[renderEntry] Stage not loaded; call __stage.load(options) first');
    }
    return activeStage.renderFrame(n);
  },
  renderPreview(target: StagePreviewTarget): StageFrameMeta {
    if (!activeStage) {
      throw new Error('[renderEntry] Stage not loaded; call __stage.load(options) first');
    }
    return activeStage.renderPreview(target);
  },
  setOptions(patch: Partial<StageOptions>): void {
    if (!activeStage) {
      throw new Error('[renderEntry] Stage not loaded');
    }
    activeStage.setOptions(patch);
  },
  getFrameDataUrl(mime: 'image/png' | 'image/jpeg' = 'image/png', quality = 0.92): string {
    if (!canvas) throw new Error('[renderEntry] Missing #stage-canvas');
    return canvas.toDataURL(mime, quality);
  },
  getFrameHash(): string {
    if (!canvas) throw new Error('[renderEntry] Missing #stage-canvas');
    return computeCanvasHash(canvas);
  },
  getLastMeta(): StageFrameMeta | null {
    return activeStage ? activeStage.getLastFrameMeta() : null;
  },
  dispose(): void {
    if (activeStage) {
      activeStage.dispose();
      activeStage = null;
    }
  },
};

window.__stage = bridge;
window.__stageReady = true;
