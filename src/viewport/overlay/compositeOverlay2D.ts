import {
  drawKaraokeCaptionOnCanvas,
  type CaptionStyleId,
} from '../../studio/karaokeCaption';
import { drawExplainerDiagramOnCanvas } from '../../studio/explainerDiagram';
import { shouldRenderDiagramIn3D } from '../../../studio-core/src/engine/props/ExplainerDiagram3D';
import { TOKENS } from '../../../studio-core/src/tokens/tokens';
import type { AspectMode } from '../../../studio-core/src/tokens/tokens';
import type { Shot, ShotPlan, Timings } from '../../../studio-core/src/schemas';
import {
  findShotForFrame,
  getContinuousDiagramElapsedSec,
  type StudioViewportProps,
  type ViewportEngineHost,
} from '../types';

/**
 * Pre-renders the cinema vignette ONCE into an offscreen buffer so export frames
 * avoid rasterizing a 2M-pixel radial gradient every frame.
 */
export function createVignetteBuffer(width: number, height: number): HTMLCanvasElement {
  const vignetteCanvas = document.createElement('canvas');
  vignetteCanvas.width = width;
  vignetteCanvas.height = height;
  const vigCtx = vignetteCanvas.getContext('2d');
  if (vigCtx) {
    const vig = vigCtx.createRadialGradient(
      width / 2,
      height * 0.45,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12,10,10,0.24)');
    vigCtx.fillStyle = vig;
    vigCtx.fillRect(0, 0, width, height);
  }
  return vignetteCanvas;
}

export interface FrameOverlay2DOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  isPortrait: boolean;
  plan: ShotPlan;
  timings: Timings;
  shot: Shot;
  frame: number;
  absTimeSec: number;
  captionStyle: CaptionStyleId;
  channelWatermark?: string;
  vignetteCanvas?: HTMLCanvasElement | null;
}

/**
 * Shared 2D frame overlay compositor (vignette + watermark + 2D diagram + karaoke captions)
 * used identically across FFmpeg MP4 export, WebCodecs MP4 export, and MediaRecorder fallback.
 */
export function drawFrameOverlay2D(opts: FrameOverlay2DOptions): void {
  const {
    ctx,
    width,
    height,
    isPortrait,
    plan,
    timings,
    shot,
    frame,
    absTimeSec,
    captionStyle,
    channelWatermark,
    vignetteCanvas,
  } = opts;

  if (vignetteCanvas) {
    ctx.drawImage(vignetteCanvas, 0, 0);
  }

  if (channelWatermark) {
    ctx.save();
    ctx.font = `700 ${Math.round(height * 0.024)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(245, 242, 235, 0.55)';
    ctx.textAlign = 'right';
    ctx.fillText(channelWatermark, width - 28, 38);
    ctx.restore();
  }

  if (shot.diagram && !shouldRenderDiagramIn3D(shot.diagram)) {
    const diagramElapsedSec = getContinuousDiagramElapsedSec(plan, shot, frame);
    drawExplainerDiagramOnCanvas(ctx, shot.diagram, diagramElapsedSec, width, height, isPortrait);
  }

  if (captionStyle !== 'none') {
    drawKaraokeCaptionOnCanvas(ctx, timings, absTimeSec, width, height, isPortrait, captionStyle);
  }
}

/**
 * Draws the live 2D diagram overlay canvas in stage preview mode (1:1 synced with export).
 */
export function renderLiveDiagramOverlay(params: {
  canvas: HTMLCanvasElement;
  inspectorMode: 'stage' | 'character' | 'scene';
  plan: ShotPlan;
  activeStageShot: Shot | null;
  currentFrame: number;
  aspect: AspectMode;
}): void {
  const { canvas, inspectorMode, plan, activeStageShot, currentFrame, aspect } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(1, canvas.clientWidth);
  const cssH = Math.max(1, canvas.clientHeight);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  if (
    inspectorMode !== 'stage' ||
    !activeStageShot?.diagram ||
    shouldRenderDiagramIn3D(activeStageShot.diagram)
  ) {
    return;
  }
  const elapsedSec = getContinuousDiagramElapsedSec(plan, activeStageShot, currentFrame);
  drawExplainerDiagramOnCanvas(ctx, activeStageShot.diagram, elapsedSec, cssW, cssH, aspect === '9x16');
}

/**
 * Captures a 1280×720 stylized YouTube thumbnail from the current frame using the
 * shared deterministic frame renderer and restores viewport dimensions cleanly.
 */
export function renderThumbnail1280x720(
  eng: ViewportEngineHost,
  props: StudioViewportProps,
  headline: string,
  channelName: string
): string {
  const prevW = eng.renderer.domElement.clientWidth || 1280;
  const prevH = eng.renderer.domElement.clientHeight || 720;
  eng.camera.aspect = 16 / 9;
  eng.camera.updateProjectionMatrix();
  eng.renderer.setSize(1280, 720, false);
  const activeShot = findShotForFrame(props.plan, props.currentFrame);
  eng.renderDeterministicFrame(props.currentFrame, activeShot, '16x9');

  const out = document.createElement('canvas');
  out.width = 1280;
  out.height = 720;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(eng.renderer.domElement, 0, 0, 1280, 720);
    const grad = ctx.createLinearGradient(0, 380, 0, 720);
    grad.addColorStop(0, 'rgba(18, 15, 13, 0)');
    grad.addColorStop(0.55, 'rgba(18, 15, 13, 0.72)');
    grad.addColorStop(1, 'rgba(18, 15, 13, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 380, 1280, 340);

    ctx.fillStyle = TOKENS.colors.captionAccent;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(channelName.toUpperCase(), 56, 560);

    ctx.font = '700 56px "Bricolage Grotesque", sans-serif';
    const shortTitle = headline.length > 52 ? `${headline.slice(0, 50)}…` : headline;
    ctx.lineWidth = 10;
    ctx.strokeStyle = TOKENS.colors.outline;
    ctx.strokeText(shortTitle, 56, 634);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shortTitle, 56, 634);
  }

  eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
  eng.camera.updateProjectionMatrix();
  eng.renderer.setSize(prevW, prevH, false);
  eng.renderDeterministicFrame(props.currentFrame);

  return out.toDataURL('image/png');
}
