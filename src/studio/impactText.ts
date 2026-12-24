/**
 * GĐ5 §5.3 — @impact 3D-extruded overlay text renderer
 *
 * Pure, deterministic Canvas2D extruded 3D-style slam/punch/stack/shatter/number overlay
 * drawn on the final composite layer so it is NEVER occluded by 3D scene props.
 * Supports full Vietnamese diacritics via self-styled Be Vietnam Pro / Plus Jakarta Sans.
 */

import {
  getSafeAreaRect,
  layoutText,
  type ImpactCue,
  type TextAspect,
} from '../../studio-core/src/text/layoutText';

export interface DrawImpactOptions {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly aspect: TextAspect;
  readonly cue: ImpactCue;
  /** Elapsed seconds since the impact cue started [0..durationSec] */
  readonly elapsedSec: number;
  readonly durationSec?: number;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function drawImpactOverlay(opts: DrawImpactOptions): {
  readonly drawn: boolean;
  readonly overflow: boolean;
} {
  const { ctx, width, height, aspect, cue, elapsedSec } = opts;
  const durationSec = Math.max(0.6, opts.durationSec ?? 1.4);
  if (elapsedSec < 0 || elapsedSec > durationSec) {
    return { drawn: false, overflow: false };
  }

  const safe = getSafeAreaRect(width, height, aspect);
  const box = {
    x: safe.x + safe.width * 0.05,
    y: safe.y + safe.height * 0.22,
    width: safe.width * 0.9,
    height: safe.height * 0.34,
  };

  const maxFontSize = Math.round(Math.min(width, height) * (aspect === '9x16' ? 0.115 : 0.12));
  const minFontSize = Math.round(maxFontSize * 0.42);
  const fontFamily = '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif';

  const layout = layoutText(cue.text, box, {
    fontFamily,
    fontWeight: 900,
    maxFontSize,
    minFontSize,
    lineHeight: 1.08,
    maxLines: 2,
    measureWidth: (line, px) => {
      ctx.save();
      ctx.font = `900 ${px}px ${fontFamily}`;
      const w = ctx.measureText(line).width;
      ctx.restore();
      return w;
    },
  });

  const enterT = Math.min(1, elapsedSec / 0.22);
  const exitT = elapsedSec > durationSec - 0.25 ? (durationSec - elapsedSec) / 0.25 : 1;
  const alpha = Math.max(0, Math.min(1, exitT));

  let scale = 1;
  if (cue.style === 'slam') {
    scale = 2.4 - 1.4 * easeOutBack(enterT);
  } else if (cue.style === 'punch') {
    scale = 0.65 + 0.35 * easeOutBack(enterT);
  } else if (cue.style === 'stack') {
    scale = 1.0 + 0.12 * (1 - enterT);
  } else if (cue.style === 'number') {
    scale = 0.9 + 0.1 * easeOutBack(enterT);
  }

  // Decaying screen-space micro-shake (deterministic)
  const shakeEnv = Math.exp(-elapsedSec * 9.5) * Math.min(1, elapsedSec * 40);
  const shakeAmp = Math.min(18, cue.intensity * 7) * shakeEnv;
  const shakeX = Math.sin(elapsedSec * 72) * shakeAmp;
  const shakeY = Math.cos(elapsedSec * 61) * shakeAmp;

  // Brief controlled flash (<= 1 flash per cue -> always well under 3 flashes/sec limit)
  if (elapsedSec < 0.09) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 250, 230, ${(0.22 * (1 - elapsedSec / 0.09)).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const cx = box.x + box.width * 0.5 + shakeX;
  const cy = box.y + box.height * 0.5 + shakeY;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.font = `900 ${layout.fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startY = -((layout.lines.length - 1) * layout.lineHeightPx) * 0.5;
  const depthSteps = Math.max(4, Math.round(layout.fontSize * 0.12));

  for (let i = 0; i < layout.lines.length; i++) {
    const line = layout.lines[i]!;
    const ly = startY + i * layout.lineHeightPx;

    // 3D extrusion depth layers
    for (let d = depthSteps; d >= 1; d--) {
      ctx.fillStyle = d === depthSteps ? 'rgba(10, 12, 18, 0.72)' : '#1e1b2e';
      ctx.fillText(line, d * 1.15, ly + d * 1.25);
    }

    // Thick comic outline
    ctx.lineWidth = Math.max(4, layout.fontSize * 0.12);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.strokeText(line, 0, ly);

    // Bright fill gradient
    const grad = ctx.createLinearGradient(0, ly - layout.fontSize * 0.5, 0, ly + layout.fontSize * 0.5);
    grad.addColorStop(0, '#fff7cc');
    grad.addColorStop(0.55, '#ffd43b');
    grad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = grad;
    ctx.fillText(line, 0, ly);
  }

  ctx.restore();
  return { drawn: true, overflow: !layout.ok };
}
