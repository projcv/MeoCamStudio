/**
 * Deterministic 2D Stage Overlay Layers (P4-5)
 * Renders captions (karaoke), 2D comic FX, explainer diagrams, deterministic closed-form weather,
 * and scene transitions onto a 2D overlay canvas with ZERO stateful integrators.
 * MUST NOT import React or use non-deterministic APIs.
 */

import type { Shot, Timings } from '../../studio-core/src/schemas';
import {
  DEFAULT_CAPTION_STYLE,
  drawKaraokeCaptionOnCanvas,
  type CaptionStyleId,
} from '../studio/karaokeCaption';
import { drawExplainerDiagramOnCanvas } from '../studio/explainerDiagram';

export interface StageOverlayInput {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly shot: Shot;
  readonly shotLocalSec: number;
  readonly globalTimeSec: number;
  readonly timings?: Timings | null;
  readonly captionStyle?: CaptionStyleId;
  readonly showCaptions?: boolean;
  readonly enableFx2d?: boolean;
  readonly showSafeArea?: boolean;
  /** Optional projected speaker head screen position [0..1, 0..1] for comic FX placement */
  readonly speakerHeadScreen?: { readonly x: number; readonly y: number } | null;
}

function hash01(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
}

/** Closed-form deterministic 2D weather overlay (rain, drizzle, snow, fog, fireflies, leaves). */
function drawWeatherLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shot: Shot,
  tSec: number
): void {
  const weather = shot.weather;
  if (!weather || weather.type === 'clear' || weather.type === 'cloudy') return;

  const intensity = Math.max(0.1, Math.min(1, weather.intensity ?? 0.6));
  const count = Math.round(
    (weather.type === 'rain' || weather.type === 'storm' ? 90 : weather.type === 'snow' || weather.type === 'blizzard' ? 75 : 40) *
      intensity
  );

  ctx.save();
  if (weather.type === 'fog') {
    const fogAlpha = 0.16 + intensity * 0.24;
    const grad = ctx.createLinearGradient(0, height * 0.45, 0, height);
    grad.addColorStop(0, 'rgba(226, 232, 240, 0)');
    grad.addColorStop(1, `rgba(226, 232, 240, ${fogAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (weather.type === 'rain' || weather.type === 'drizzle' || weather.type === 'storm') {
    ctx.strokeStyle = weather.type === 'storm' ? 'rgba(203, 213, 225, 0.55)' : 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = Math.max(1.5, width / 960);
    const fallSpeed = weather.type === 'drizzle' ? 0.9 : 1.75;
    const windDx = (weather.wind ?? 0.25) * 0.18;
    for (let i = 0; i < count; i++) {
      const rx = hash01(i * 19 + 7);
      const ry = hash01(i * 31 + 13);
      const yFrac = (ry + tSec * fallSpeed) % 1;
      const xFrac = ((rx + tSec * windDx) % 1 + 1) % 1;
      const x = xFrac * width;
      const y = yFrac * height;
      const len = (weather.type === 'drizzle' ? 14 : 26) * (height / 1080);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + windDx * 36, y + len);
      ctx.stroke();
    }
  } else if (weather.type === 'snow' || weather.type === 'blizzard') {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
    for (let i = 0; i < count; i++) {
      const rx = hash01(i * 17 + 3);
      const ry = hash01(i * 29 + 11);
      const yFrac = (ry + tSec * 0.22) % 1;
      const sway = Math.sin(tSec * 2.4 + i) * 0.025;
      const x = (((rx + sway) % 1) + 1) % 1 * width;
      const y = yFrac * height;
      const r = (2.5 + hash01(i * 41) * 3.5) * (height / 1080);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather.type === 'fireflies' || weather.type === 'autumn_leaves' || weather.type === 'cherry_blossom') {
    const color =
      weather.type === 'fireflies'
        ? '#fef08a'
        : weather.type === 'cherry_blossom'
          ? '#fbcfe8'
          : '#f97316';
    for (let i = 0; i < count; i++) {
      const rx = hash01(i * 23 + 5);
      const ry = hash01(i * 37 + 19);
      const x = (((rx + tSec * 0.04 + Math.sin(tSec * 1.4 + i) * 0.03) % 1) + 1) % 1 * width;
      const y = (((ry + (weather.type === 'fireflies' ? Math.cos(tSec * 1.1 + i) * 0.04 : tSec * 0.14)) % 1) + 1) % 1 * height;
      ctx.globalAlpha = weather.type === 'fireflies' ? 0.35 + 0.55 * Math.abs(Math.sin(tSec * 3.0 + i)) : 0.78;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, 5 * (height / 1080), 3 * (height / 1080), tSec + i, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Closed-form 2D comic FX emblems anchored near speaker's head. */
function drawComicFxLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shot: Shot,
  tSec: number,
  headScreen?: { readonly x: number; readonly y: number } | null
): void {
  if (!shot.fx || shot.fx.length === 0) return;
  const anchorX = (headScreen?.x ?? 0.62) * width;
  const anchorY = (headScreen?.y ?? 0.24) * height;
  const scale = Math.min(width, height) / 1080;
  const pop = Math.min(1, tSec / 0.18);
  const pulse = 1 + Math.sin(tSec * 8) * 0.08;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.scale(scale * pop * pulse, scale * pop * pulse);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < shot.fx.length; i++) {
    const fx = shot.fx[i];
    ctx.save();
    ctx.translate(i * 44, -i * 12);

    if (fx === 'exclaim' || fx === 'question') {
      ctx.font = '900 54px sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#16161d';
      ctx.fillStyle = fx === 'exclaim' ? '#facc15' : '#38bdf8';
      const ch = fx === 'exclaim' ? '!' : '?';
      ctx.strokeText(ch, 0, 0);
      ctx.fillText(ch, 0, 0);
    } else if (fx === 'sparkle' || fx === 'impact_star') {
      ctx.fillStyle = fx === 'sparkle' ? '#fef08a' : '#f97316';
      ctx.strokeStyle = '#16161d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2 + tSec * 2;
        const r = p % 2 === 0 ? 28 : 11;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (fx === 'heart' || fx === 'broken_heart') {
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#16161d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.bezierCurveTo(-28, -4, -14, -26, 0, -8);
      ctx.bezierCurveTo(14, -26, 28, -4, 0, 16);
      ctx.fill();
      ctx.stroke();
    } else if (fx === 'sweat_drop') {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#16161d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.quadraticCurveTo(16, 4, 0, 18);
      ctx.quadraticCurveTo(-16, 4, 0, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (fx === 'lightbulb') {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#16161d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -8, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (fx === 'zzz') {
      ctx.font = '800 34px sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#16161d';
      ctx.lineWidth = 5;
      ctx.strokeText('Zzz', 0, -Math.sin(tSec * 2) * 8);
      ctx.fillText('Zzz', 0, -Math.sin(tSec * 2) * 8);
    }

    ctx.restore();
  }
  ctx.restore();
}

/** Closed-form shot entry transition (fade / wipe / dissolve). */
function drawTransitionLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shot: Shot,
  shotLocalSec: number
): void {
  const tr = shot.transition;
  if (!tr || tr === 'cut') return;
  const dur = 0.35;
  if (shotLocalSec >= dur) return;
  const p = Math.max(0, Math.min(1, shotLocalSec / dur));

  ctx.save();
  if (tr === 'fade' || tr === 'dissolve') {
    ctx.fillStyle = `rgba(10, 14, 24, ${(1 - p).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  } else if (tr === 'wipe') {
    ctx.fillStyle = '#0a0e18';
    ctx.fillRect(width * p, 0, width * (1 - p), height);
  }
  ctx.restore();
}

function drawSafeAreaGuide(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const isPortrait = height > width;
  const padX = Math.round(width * (isPortrait ? 0.08 : 0.05));
  const padTop = Math.round(height * (isPortrait ? 0.12 : 0.06));
  const padBottom = Math.round(height * (isPortrait ? 0.22 : 0.12));

  ctx.save();
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
  ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) / 540));
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(padX, padTop, width - padX * 2, height - padTop - padBottom);
  ctx.restore();
}

/**
 * Renders all 2D overlay layers cleanly on top of the 3D WebGL stage canvas (§5.4 order):
 *   2D FX & weather particles -> explainer diagram -> karaoke caption -> transition -> (preview only) safe area.
 * Pure closed-form function of inputs — identical result whether reached sequentially or via seek.
 */
export function renderStageOverlays(input: StageOverlayInput & { readonly clearBeforeDraw?: boolean }): void {
  const {
    ctx,
    width,
    height,
    shot,
    shotLocalSec,
    globalTimeSec,
    timings,
    captionStyle = DEFAULT_CAPTION_STYLE,
    showCaptions = true,
    enableFx2d = true,
    showSafeArea = false,
    clearBeforeDraw = false,
    speakerHeadScreen,
  } = input;

  if (clearBeforeDraw) {
    ctx.clearRect(0, 0, width, height);
  }

  const isPortrait = height > width;

  // 1. Weather & 2D comic FX layer
  if (enableFx2d) {
    drawWeatherLayer(ctx, width, height, shot, globalTimeSec);
    drawComicFxLayer(ctx, width, height, shot, shotLocalSec, speakerHeadScreen);
  }

  // 2. Explainer diagram layer (reuses src/studio/explainerDiagram.ts)
  if (shot.diagram) {
    drawExplainerDiagramOnCanvas(ctx, shot.diagram, shotLocalSec, width, height, isPortrait);
  }

  // 3. Karaoke captions layer (reuses src/studio/karaokeCaption.ts)
  if (showCaptions && timings) {
    drawKaraokeCaptionOnCanvas(ctx, timings, globalTimeSec, width, height, isPortrait, captionStyle);
  }

  // 4. Shot transition overlay
  drawTransitionLayer(ctx, width, height, shot, shotLocalSec);

  // 5. Preview-only safe area guide (never exported)
  if (showSafeArea) {
    drawSafeAreaGuide(ctx, width, height);
  }
}
