/**
 * EXPLAINER DIAGRAM, CHART & MECHANISM CANVAS RENDERER
 *
 * Shared 2D Canvas engine rendered 1:1 in BOTH:
 * 1. Live 3D Stage Preview (<canvas> overlay in StudioViewport3D)
 * 2. Exported MP4/WebM Videos (FFmpeg/WebCodecs + MediaRecorder paths)
 *
 * Supports 7 animated explainer types:
 * - `bar`     : Animated vertical bar chart (with numeric values & unit)
 * - `line`    : Animated trend polyline + glowing gradient area fill
 * - `pie`     : Animated donut/pie chart + legend with percentages
 * - `compare` : Side-by-side VS comparison cards (Before/After, With/Without)
 * - `flow`    : Animated cause-and-effect flowchart steps with pulsing arrows
 * - `stat`    : Big hero KPI / statistic callout with animated numeric count-up
 * - `orbit`   : 5 live animated physics/astronomy/economics mechanism diagrams:
 *               `earth_moon_tide`, `axis_tilt`, `eclipse`, `greenhouse`, `supply_demand`
 */

import type { ExplainerDiagram, OrbitDiagramPreset } from '../../studio-core/src/schemas';
import {
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  ORBIT_DIAGRAM_PRESETS,
} from '../../studio-core/src/registry/enums';

export { DIAGRAM_POSITIONS, DIAGRAM_TYPES, ORBIT_DIAGRAM_PRESETS };

const SERIES_PALETTE = [
  '#38bdf8', // sky
  '#fbbf24', // amber
  '#34d399', // emerald
  '#fb7185', // rose
  '#a78bfa', // violet
  '#fb923c', // orange
];

const FONT_FAMILY = '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeOutBack(t: number): number {
  const c1 = 1.35;
  const c3 = c1 + 1;
  const x = clamp01(t);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i]!;
      if (lines.length >= maxLines - 1) {
        // Pack remaining words into last line with ellipsis if needed
        const rest = words.slice(i).join(' ');
        if (ctx.measureText(rest).width <= maxWidth) {
          lines.push(rest);
        } else {
          let trimmed = rest;
          while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
          }
          lines.push(`${trimmed.trim()}…`);
        }
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function formatCompactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(val) >= 10_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(1).replace(/\.0$/, '');
}

function computeDiagramRect(
  width: number,
  height: number,
  isPortrait: boolean,
  position: ExplainerDiagram['position']
): { x: number; y: number; w: number; h: number } {
  if (isPortrait) {
    // Portrait 9:16: keep top safe band clear of right 15% Shorts buttons & lower character/captions
    const w = position === 'top_left' ? width * 0.78 : width * 0.81;
    const h = height * 0.275;
    const x = position === 'top' ? (width * 0.85 - w) * 0.5 + width * 0.025 : width * 0.04;
    const y = height * 0.048;
    return { x, y, w, h };
  }
  // Landscape 16:9
  if (position === 'top_left') {
    return {
      x: width * 0.032,
      y: height * 0.055,
      w: width * 0.39,
      h: height * 0.465,
    };
  }
  if (position === 'top') {
    return {
      x: width * 0.25,
      y: height * 0.045,
      w: width * 0.5,
      h: height * 0.38,
    };
  }
  return {
    x: width * 0.578,
    y: height * 0.055,
    w: width * 0.39,
    h: height * 0.465,
  };
}

function drawBarDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const items =
    diagram.items.length > 0
      ? diagram.items.slice(0, 6)
      : [
          { label: 'Mức A', value: 100 },
          { label: 'Mức B', value: 30 },
        ];
  const maxVal = Math.max(1, ...items.map((it) => Math.abs(it.value ?? 0)));
  const padL = 12 * unitScale;
  const padR = 12 * unitScale;
  const padTop = 20 * unitScale;
  const padBottom = 30 * unitScale;
  const plotX = rect.x + padL;
  const plotY = rect.y + padTop;
  const plotW = Math.max(40, rect.w - padL - padR);
  const plotH = Math.max(40, rect.h - padTop - padBottom);

  // Subtle horizontal gridlines
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = Math.max(1, unitScale);
  for (let i = 0; i <= 3; i++) {
    const gy = plotY + (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
  }

  const slotW = plotW / items.length;
  const barW = Math.min(slotW * 0.58, 56 * unitScale);
  const unit = diagram.unit ?? '';

  items.forEach((item, idx) => {
    const val = Math.max(0, item.value ?? 0);
    const stagger = easeOutCubic((animP - idx * 0.08) / 0.72);
    const barH = Math.max(4 * unitScale, (val / maxVal) * plotH * stagger);
    const bx = plotX + slotW * idx + (slotW - barW) * 0.5;
    const by = plotY + plotH - barH;
    const color = item.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length]!;

    // Bar gradient fill
    const grad = ctx.createLinearGradient(bx, by, bx, plotY + plotH);
    grad.addColorStop(0, color);
    grad.addColorStop(1, `${color}55`);
    roundRectPath(ctx, bx, by, barW, barH, 6 * unitScale);
    ctx.fillStyle = grad;
    ctx.fill();

    // Top bright cap line
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(bx + 3 * unitScale, by + 1 * unitScale, Math.max(0, barW - 6 * unitScale), 2 * unitScale);
    ctx.globalAlpha = 1;

    // Value text above bar
    ctx.font = `800 ${Math.round(13 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const shownVal = val * stagger;
    ctx.fillText(`${formatCompactNumber(shownVal)}${unit}`, bx + barW * 0.5, by - 4 * unitScale);

    // Label below axis
    ctx.font = `600 ${Math.round(11 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.textBaseline = 'top';
    const lblLines = wrapTextLines(ctx, item.label, slotW - 4 * unitScale, 2);
    lblLines.forEach((ln, li) => {
      ctx.fillText(ln, bx + barW * 0.5, plotY + plotH + 6 * unitScale + li * 12.5 * unitScale);
    });
  });
  ctx.restore();
}

function drawLineDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const items =
    diagram.items.length >= 2
      ? diagram.items.slice(0, 8)
      : [
          { label: 'T0', value: 20 },
          { label: 'T1', value: 45 },
          { label: 'T2', value: 85 },
        ];
  const values = items.map((it) => it.value ?? 0);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(minVal + 1, ...values);
  const range = maxVal - minVal;

  const padL = 18 * unitScale;
  const padR = 18 * unitScale;
  const padTop = 22 * unitScale;
  const padBottom = 28 * unitScale;
  const plotX = rect.x + padL;
  const plotY = rect.y + padTop;
  const plotW = Math.max(40, rect.w - padL - padR);
  const plotH = Math.max(40, rect.h - padTop - padBottom);
  const accent = diagram.accent ?? '#38bdf8';

  ctx.save();
  // Grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = Math.max(1, unitScale);
  for (let i = 0; i <= 3; i++) {
    const gy = plotY + (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
  }

  const pts = items.map((item, idx) => {
    const px = plotX + (items.length === 1 ? plotW * 0.5 : (plotW * idx) / (items.length - 1));
    const norm = ((item.value ?? 0) - minVal) / range;
    const py = plotY + plotH - norm * plotH;
    return { x: px, y: py, item };
  });

  const reveal = easeOutCubic(animP);
  const clipW = plotW * reveal;

  // Area fill under polyline
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX - 8 * unitScale, plotY - 12 * unitScale, clipW + 16 * unitScale, plotH + 20 * unitScale);
  ctx.clip();

  const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
  areaGrad.addColorStop(0, `${accent}55`);
  areaGrad.addColorStop(1, `${accent}00`);
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, plotY + plotH);
  pts.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(pts[pts.length - 1]!.x, plotY + plotH);
  ctx.closePath();
  ctx.fillStyle = areaGrad;
  ctx.fill();

  // Main glowing stroke
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3 * unitScale;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Points & labels
  const unit = diagram.unit ?? '';
  pts.forEach((p, idx) => {
    const thresh = idx / Math.max(1, pts.length - 1);
    if (reveal + 0.05 < thresh) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5 * unitScale, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 2.4 * unitScale;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.font = `700 ${Math.round(11.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${formatCompactNumber(p.item.value ?? 0)}${unit}`, p.x, p.y - 7 * unitScale);

    ctx.font = `600 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.textBaseline = 'top';
    ctx.fillText(p.item.label, p.x, plotY + plotH + 7 * unitScale);
  });
  ctx.restore();
}

function drawPieDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const items =
    diagram.items.length > 0
      ? diagram.items.slice(0, 6)
      : [
          { label: 'Mặt Trăng', value: 70 },
          { label: 'Mặt Trời', value: 30 },
        ];
  const total = Math.max(0.001, items.reduce((s, it) => s + Math.max(0, it.value ?? 0), 0));
  const sweep = easeOutCubic(animP) * Math.PI * 2;

  const radius = Math.min(rect.h * 0.4, rect.w * 0.22);
  const cx = rect.x + radius + 20 * unitScale;
  const cy = rect.y + rect.h * 0.5;
  const innerR = radius * 0.56;

  ctx.save();
  let startAngle = -Math.PI / 2;
  let remainingSweep = sweep;

  items.forEach((item, idx) => {
    const share = Math.max(0, item.value ?? 0) / total;
    const fullAngle = share * Math.PI * 2;
    const drawAngle = Math.min(fullAngle, Math.max(0, remainingSweep));
    remainingSweep -= fullAngle;
    if (drawAngle <= 0.001) return;

    const color = item.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, startAngle + drawAngle);
    ctx.arc(cx, cy, innerR, startAngle + drawAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    ctx.strokeStyle = 'rgba(11, 16, 28, 0.9)';
    ctx.lineWidth = 2 * unitScale;
    ctx.stroke();

    startAngle += fullAngle;
  });

  // Center text inside donut
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(14 * unitScale)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#f8fafc';
  const centerValue = diagram.value ?? `${formatCompactNumber(total)}${diagram.unit ?? '%'}`;
  ctx.fillText(centerValue, cx, cy);

  // Legend on right
  const legX = cx + radius + 18 * unitScale;
  const legW = Math.max(40, rect.x + rect.w - legX - 10 * unitScale);
  const rowH = Math.min(26 * unitScale, (rect.h - 16 * unitScale) / Math.max(1, items.length));
  const startY = cy - ((items.length - 1) * rowH) * 0.5;

  items.forEach((item, idx) => {
    const ry = startY + idx * rowH;
    const color = item.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
    const pct = Math.round((Math.max(0, item.value ?? 0) / total) * 100);

    ctx.beginPath();
    ctx.arc(legX + 5 * unitScale, ry, 5 * unitScale, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.font = `600 ${Math.round(11.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const labelText = wrapTextLines(ctx, item.label, Math.max(30, legW - 44 * unitScale), 1)[0] ?? item.label;
    ctx.fillText(labelText, legX + 15 * unitScale, ry);

    ctx.font = `800 ${Math.round(12 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, rect.x + rect.w - 10 * unitScale, ry);
  });
  ctx.restore();
}

function drawCompareDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const items =
    diagram.items.length >= 2
      ? diagram.items.slice(0, 2)
      : [
          { label: 'Có Mặt Trăng', detail: 'Trục ổn định 23.5°, Thủy triều mạnh' },
          { label: 'Không Mặt Trăng', detail: 'Trục đảo lộn, Khí hậu hỗn loạn' },
        ];
  const gap = 14 * unitScale;
  const colW = (rect.w - gap) * 0.5;
  const colH = rect.h - 8 * unitScale;
  const colors = ['#38bdf8', '#fb7185'];
  const badges = ['A', 'B'];

  ctx.save();
  items.forEach((item, idx) => {
    const slide = easeOutCubic((animP - idx * 0.12) / 0.75);
    const offset = (1 - slide) * (idx === 0 ? -14 : 14) * unitScale;
    const cx = rect.x + idx * (colW + gap) + offset;
    const cy = rect.y + 4 * unitScale;
    const accent = item.color ?? colors[idx]!;

    ctx.globalAlpha = slide;
    roundRectPath(ctx, cx, cy, colW, colH, 10 * unitScale);
    ctx.fillStyle = idx === 0 ? 'rgba(56, 189, 248, 0.10)' : 'rgba(251, 113, 133, 0.10)';
    ctx.fill();
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 1.4 * unitScale;
    ctx.stroke();

    // Header pill strip
    const headerH = 26 * unitScale;
    roundRectPath(ctx, cx, cy, colW, headerH, 10 * unitScale);
    ctx.fillStyle = `${accent}26`;
    ctx.fill();

    ctx.font = `800 ${Math.round(12 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const headerLbl = wrapTextLines(ctx, item.label, colW - 18 * unitScale, 1)[0] ?? badges[idx]!;
    ctx.fillText(headerLbl, cx + 10 * unitScale, cy + headerH * 0.5);

    // Bullet points (split by comma or semicolon)
    const rawDetail = item.detail ?? (item.value !== undefined ? `${formatCompactNumber(item.value)}${diagram.unit ?? ''}` : '');
    const bullets = rawDetail
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    ctx.font = `600 ${Math.round(11 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'top';
    let by = cy + headerH + 10 * unitScale;
    const maxBulletY = cy + colH - 10 * unitScale;
    for (const b of bullets) {
      if (by > maxBulletY) break;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx + 12 * unitScale, by + 6 * unitScale, 2.8 * unitScale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      const lines = wrapTextLines(ctx, b, colW - 26 * unitScale, 2);
      for (const ln of lines) {
        if (by > maxBulletY) break;
        ctx.fillText(ln, cx + 20 * unitScale, by);
        by += 13.5 * unitScale;
      }
      by += 4 * unitScale;
    }
  });

  // Center VS badge
  const midX = rect.x + rect.w * 0.5;
  const midY = rect.y + rect.h * 0.5;
  ctx.globalAlpha = easeOutCubic(animP);
  ctx.beginPath();
  ctx.arc(midX, midY, 13 * unitScale, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2 * unitScale;
  ctx.stroke();
  ctx.font = `900 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', midX, midY);
  ctx.restore();
}

function drawFlowDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  elapsedSec: number,
  animP: number,
  unitScale: number
): void {
  const items =
    diagram.items.length >= 2
      ? diagram.items.slice(0, 4)
      : [
          { label: 'Nguyên nhân' },
          { label: 'Biến đổi' },
          { label: 'Hệ quả' },
        ];
  const n = items.length;
  const arrowGap = 18 * unitScale;
  const boxW = (rect.w - arrowGap * (n - 1)) / n;
  const boxH = Math.min(rect.h - 14 * unitScale, 108 * unitScale);
  const boxY = rect.y + (rect.h - boxH) * 0.5;

  ctx.save();
  items.forEach((item, idx) => {
    const p = easeOutBack((animP - idx * 0.14) / 0.65);
    const alpha = clamp01((animP - idx * 0.14) / 0.45);
    const bx = rect.x + idx * (boxW + arrowGap);
    const accent = item.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length]!;

    ctx.save();
    ctx.globalAlpha = alpha;
    const cx = bx + boxW * 0.5;
    const cy = boxY + boxH * 0.5;
    ctx.translate(cx, cy);
    ctx.scale(0.88 + 0.12 * p, 0.88 + 0.12 * p);
    ctx.translate(-cx, -cy);

    roundRectPath(ctx, bx, boxY, boxW, boxH, 10 * unitScale);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.82)';
    ctx.fill();
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 1.6 * unitScale;
    ctx.stroke();

    // Step badge circle
    const badgeY = boxY + 18 * unitScale;
    ctx.beginPath();
    ctx.arc(cx, badgeY, 10 * unitScale, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.font = `900 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0b101c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), cx, badgeY);

    // Label text
    ctx.font = `700 ${Math.round(11.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, item.label, boxW - 12 * unitScale, 3);
    const textStartY = boxY + 35 * unitScale;
    lines.forEach((ln, li) => {
      ctx.fillText(ln, cx, textStartY + li * 14 * unitScale);
    });
    ctx.restore();

    // Animated pulsing arrow between step idx and idx + 1
    if (idx < n - 1) {
      const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 5 - idx * 1.1);
      const ax = bx + boxW + arrowGap * 0.5;
      const ay = boxY + boxH * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha * pulse;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4 * unitScale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ax - 4 * unitScale, ay - 5 * unitScale);
      ctx.lineTo(ax + 3 * unitScale, ay);
      ctx.lineTo(ax - 4 * unitScale, ay + 5 * unitScale);
      ctx.stroke();
      ctx.restore();
    }
  });
  ctx.restore();
}

function drawStatDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const accent = diagram.accent ?? '#fbbf24';
  const rawVal = diagram.value ?? diagram.items[0]?.label ?? '100%';
  const p = easeOutCubic(animP);

  // Animate leading numeric prefix if present (e.g., "23.5°", "-70%", "384400 km")
  let displayVal = rawVal;
  const numMatch = rawVal.match(/^([+-]?\d+(?:\.\d+)?)(.*)$/);
  if (numMatch?.[1]) {
    const target = Number(numMatch[1]);
    const decimals = numMatch[1].includes('.') ? numMatch[1].split('.')[1]!.length : 0;
    const animated = target * p;
    const formatted = decimals > 0 ? animated.toFixed(decimals) : String(Math.round(animated));
    displayVal = `${formatted}${numMatch[2] ?? ''}`;
  }

  ctx.save();
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.44;

  // Radial glow behind hero figure
  const glow = ctx.createRadialGradient(cx, cy, 4 * unitScale, cx, cy, Math.min(rect.w, rect.h) * 0.46);
  glow.addColorStop(0, `${accent}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Hero metric
  const heroFont = Math.round(Math.min(48 * unitScale, rect.h * 0.44));
  ctx.font = `900 ${heroFont}px ${FONT_FAMILY}`;
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayVal, cx, cy);

  // Accent bar
  const barW = Math.min(rect.w * 0.42, 120 * unitScale) * p;
  ctx.fillStyle = accent;
  roundRectPath(ctx, cx - barW * 0.5, cy + heroFont * 0.48, barW, 3.5 * unitScale, 2 * unitScale);
  ctx.fill();

  // Subtitle / explanation
  const sub = diagram.subtitle ?? diagram.items[0]?.detail ?? '';
  if (sub) {
    ctx.font = `600 ${Math.round(12.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, sub, rect.w - 24 * unitScale, 2);
    lines.forEach((ln, li) => {
      ctx.fillText(ln, cx, cy + heroFont * 0.62 + li * 16 * unitScale);
    });
  }
  ctx.restore();
}

function drawOrbitPresetDiagram(
  ctx: CanvasRenderingContext2D,
  preset: OrbitDiagramPreset,
  rect: { x: number; y: number; w: number; h: number },
  elapsedSec: number,
  unitScale: number
): void {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.52;
  ctx.save();

  if (preset === 'earth_moon_tide') {
    const orbitRx = Math.min(rect.w * 0.36, rect.h * 0.44);
    const orbitRy = orbitRx * 0.68;
    const angle = elapsedSec * 1.15;
    const mx = cx + Math.cos(angle) * orbitRx;
    const my = cy + Math.sin(angle) * orbitRy;
    const earthR = Math.min(rect.w, rect.h) * 0.16;
    const moonR = earthR * 0.42;

    // Orbital dashed path
    ctx.beginPath();
    ctx.ellipse(cx, cy, orbitRx, orbitRy, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.setLineDash([5 * unitScale, 5 * unitScale]);
    ctx.lineWidth = 1.5 * unitScale;
    ctx.stroke();
    ctx.setLineDash([]);

    // Tidal bulge ellipse aligned toward Moon
    const tideAngle = Math.atan2(my - cy, mx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tideAngle);
    ctx.beginPath();
    ctx.ellipse(0, 0, earthR * 1.55, earthR * 1.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6 * unitScale;
    ctx.stroke();
    ctx.restore();

    // Gravity pull dashed vector line
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(mx, my);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2 * unitScale;
    ctx.setLineDash([4 * unitScale, 4 * unitScale]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Earth
    const earthGrad = ctx.createRadialGradient(cx - earthR * 0.3, cy - earthR * 0.3, earthR * 0.1, cx, cy, earthR);
    earthGrad.addColorStop(0, '#60a5fa');
    earthGrad.addColorStop(0.65, '#1d4ed8');
    earthGrad.addColorStop(1, '#1e3a8a');
    ctx.beginPath();
    ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
    ctx.fillStyle = earthGrad;
    ctx.fill();
    // Continents hint
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(cx - earthR * 0.25, cy - earthR * 0.15, earthR * 0.32, 0, Math.PI * 2);
    ctx.arc(cx + earthR * 0.28, cy + earthR * 0.2, earthR * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Moon
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(mx - moonR * 0.25, my - moonR * 0.15, moonR * 0.24, 0, Math.PI * 2);
    ctx.arc(mx + moonR * 0.25, my + moonR * 0.2, moonR * 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Crisp labels
    ctx.font = `700 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('Triều cường (lực hút)', cx, rect.y + rect.h - 10 * unitScale);
    ctx.fillStyle = '#fde68a';
    ctx.fillText('Mặt Trăng', mx, my - moonR - 6 * unitScale);
  } else if (preset === 'axis_tilt') {
    const leftX = rect.x + rect.w * 0.27;
    const rightX = rect.x + rect.w * 0.73;
    const r = Math.min(rect.w * 0.13, rect.h * 0.24);
    const drawTiltedGlobe = (gx: number, tiltRad: number, ringColor: string, topLabel: string, bottomLabel: string) => {
      // Vertical reference line
      ctx.beginPath();
      ctx.moveTo(gx, cy - r * 1.55);
      ctx.lineTo(gx, cy + r * 1.55);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.setLineDash([3 * unitScale, 3 * unitScale]);
      ctx.lineWidth = 1.2 * unitScale;
      ctx.stroke();
      ctx.setLineDash([]);

      // Globe + tilted axis
      ctx.save();
      ctx.translate(gx, cy);
      ctx.rotate(tiltRad);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1d4ed8';
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, -r * 0.1, r * 0.45, r * 0.28, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Equator ring
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.26, 0, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.8 * unitScale;
      ctx.stroke();
      // Axis rod
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.48);
      ctx.lineTo(0, r * 1.48);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.4 * unitScale;
      ctx.stroke();
      ctx.restore();

      ctx.font = `800 ${Math.round(11 * unitScale)}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ringColor;
      ctx.fillText(topLabel, gx, rect.y + 12 * unitScale);
      ctx.font = `700 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(bottomLabel, gx, rect.y + rect.h - 10 * unitScale);
    };

    const steadyTilt = (23.5 * Math.PI) / 180 + Math.sin(elapsedSec * 2) * 0.025;
    const chaoticDeg = 42 + Math.sin(elapsedSec * 2.2) * 38;
    const chaoticTilt = (chaoticDeg * Math.PI) / 180;
    drawTiltedGlobe(leftX, steadyTilt, '#34d399', 'Có Mặt Trăng', 'Ổn định 23.5°');
    drawTiltedGlobe(rightX, chaoticTilt, '#fb7185', 'Mất Mặt Trăng', `Đảo ${Math.round(chaoticDeg)}° hỗn loạn!`);
  } else if (preset === 'eclipse') {
    const sunX = rect.x + rect.w * 0.16;
    const earthX = rect.x + rect.w * 0.83;
    const sunR = Math.min(rect.w, rect.h) * 0.16;
    const earthR = sunR * 0.65;
    const moonR = earthR * 0.42;
    const moonX = rect.x + rect.w * 0.54;
    const moonY = cy + Math.sin(elapsedSec * 1.2) * earthR * 0.9;

    // Shadow cone from Moon toward Earth
    ctx.beginPath();
    ctx.moveTo(moonX, moonY - moonR);
    ctx.lineTo(earthX + earthR, cy - earthR * 0.45);
    ctx.lineTo(earthX + earthR, cy + earthR * 0.45);
    ctx.lineTo(moonX, moonY + moonR);
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fill();

    // Sun glow
    const sunGlow = ctx.createRadialGradient(sunX, cy, sunR * 0.2, sunX, cy, sunR * 2.1);
    sunGlow.addColorStop(0, '#fde047');
    sunGlow.addColorStop(0.5, 'rgba(251, 191, 36, 0.45)');
    sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, cy, sunR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sunX, cy, sunR, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();

    // Moon
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();

    // Earth
    ctx.beginPath();
    ctx.arc(earthX, cy, earthR, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();

    ctx.font = `700 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText('Mặt Trời', sunX, cy + sunR + 14 * unitScale);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Mặt Trăng', moonX, rect.y + rect.h - 10 * unitScale);
    ctx.fillStyle = '#60a5fa';
    ctx.fillText('Trái Đất', earthX, cy + earthR + 14 * unitScale);
  } else if (preset === 'greenhouse') {
    const groundY = rect.y + rect.h * 0.78;
    const atmoY = rect.y + rect.h * 0.34;
    // Atmosphere band
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    ctx.fillRect(rect.x + 8 * unitScale, atmoY, rect.w - 16 * unitScale, 14 * unitScale);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
    ctx.lineWidth = 1.6 * unitScale;
    ctx.setLineDash([6 * unitScale, 4 * unitScale]);
    ctx.beginPath();
    ctx.moveTo(rect.x + 8 * unitScale, atmoY + 7 * unitScale);
    ctx.lineTo(rect.x + rect.w - 8 * unitScale, atmoY + 7 * unitScale);
    ctx.stroke();
    ctx.setLineDash([]);

    // Earth surface arc
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, rect.y + rect.h - groundY - 4 * unitScale);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, 5 * unitScale);

    // Animated incoming solar ray + trapped infrared bounce
    const phase = (elapsedSec * 0.9) % 1;
    const sx1 = rect.x + rect.w * 0.18;
    const sx2 = rect.x + rect.w * 0.42;
    const sx3 = rect.x + rect.w * 0.64;
    const sx4 = rect.x + rect.w * 0.82;

    // Solar ray in (yellow)
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.6 * unitScale;
    ctx.beginPath();
    ctx.moveTo(sx1, rect.y + 8 * unitScale);
    ctx.lineTo(sx2, groundY);
    ctx.stroke();

    // Trapped heat bounce (orange/red)
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.6 * unitScale;
    ctx.beginPath();
    ctx.moveTo(sx2, groundY);
    ctx.lineTo(sx3, atmoY + 10 * unitScale);
    ctx.lineTo(sx4, groundY);
    ctx.stroke();

    // Moving photon pulse dot
    const dotX = phase < 0.5 ? sx2 + (sx3 - sx2) * (phase * 2) : sx3 + (sx4 - sx3) * ((phase - 0.5) * 2);
    const dotY = phase < 0.5 ? groundY + (atmoY + 10 * unitScale - groundY) * (phase * 2) : atmoY + 10 * unitScale + (groundY - (atmoY + 10 * unitScale)) * ((phase - 0.5) * 2);
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.5 * unitScale, 0, Math.PI * 2);
    ctx.fillStyle = '#fb7185';
    ctx.fill();

    ctx.font = `700 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#fdba74';
    ctx.textAlign = 'right';
    ctx.fillText('Lớp khí nhà kính CO₂', rect.x + rect.w - 12 * unitScale, atmoY - 4 * unitScale);
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'left';
    ctx.fillText('Tia nắng đi vào', rect.x + 12 * unitScale, rect.y + 18 * unitScale);
    ctx.fillStyle = '#fda4af';
    ctx.fillText('Nhiệt bị giữ lại', sx3 - 10 * unitScale, groundY - 14 * unitScale);
  } else {
    // supply_demand
    const padL = 32 * unitScale;
    const padR = 16 * unitScale;
    const padT = 14 * unitScale;
    const padB = 24 * unitScale;
    const px = rect.x + padL;
    const py = rect.y + padT;
    const pw = Math.max(40, rect.w - padL - padR);
    const ph = Math.max(40, rect.h - padT - padB);

    // Axes
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6 * unitScale;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + ph);
    ctx.lineTo(px + pw, py + ph);
    ctx.stroke();

    // Animated demand shift
    const shift = Math.sin(elapsedSec * 1.4) * pw * 0.08;
    // Supply curve (upward emerald)
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.8 * unitScale;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.12, py + ph * 0.85);
    ctx.lineTo(px + pw * 0.88, py + ph * 0.15);
    ctx.stroke();

    // Demand curve (downward sky)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.8 * unitScale;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.12 + shift, py + ph * 0.15);
    ctx.lineTo(px + pw * 0.88 + shift, py + ph * 0.85);
    ctx.stroke();

    // Intersection point E
    const eqX = px + pw * 0.5 + shift * 0.5;
    const eqY = py + ph * 0.5 - shift * 0.45;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
    ctx.setLineDash([4 * unitScale, 4 * unitScale]);
    ctx.lineWidth = 1.4 * unitScale;
    ctx.beginPath();
    ctx.moveTo(px, eqY);
    ctx.lineTo(eqX, eqY);
    ctx.lineTo(eqX, py + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(eqX, eqY, 5.5 * unitScale, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();

    ctx.font = `800 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'right';
    ctx.fillText('Cung (S)', px + pw * 0.92, py + ph * 0.15);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Cầu (D)', px + pw * 0.92, py + ph * 0.92);
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'left';
    ctx.fillText('Cân bằng E', eqX + 8 * unitScale, eqY - 4 * unitScale);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Giá (P)', rect.x + 4 * unitScale, py + 12 * unitScale);
    ctx.textAlign = 'center';
    ctx.fillText('Sản lượng (Q)', px + pw * 0.5, py + ph + 14 * unitScale);
  }
  ctx.restore();
}

/**
 * Draws an animated Explainer Diagram / Chart overlay onto a 2D Canvas.
 */
export function drawExplainerDiagramOnCanvas(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram | undefined,
  elapsedSec: number,
  width: number,
  height: number,
  isPortrait: boolean
): void {
  if (!diagram || width <= 0 || height <= 0) return;

  const entryP = easeOutCubic(elapsedSec / 0.36);
  const animP = clamp01((elapsedSec - 0.08) / 0.78);
  const rect = computeDiagramRect(width, height, isPortrait, diagram.position ?? 'top_right');
  const unitScale = Math.max(0.65, Math.min(1.65, Math.min(width, height) / (isPortrait ? 540 : 720)));
  const accent = diagram.accent ?? (diagram.type === 'stat' ? '#fbbf24' : '#38bdf8');

  ctx.save();
  ctx.globalAlpha = entryP;
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const liftY = (1 - entryP) * 14 * unitScale;
  const scale = 0.94 + 0.06 * entryP;
  ctx.translate(cx, cy + liftY);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  // Card drop shadow + dark translucent slate glass panel
  ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
  ctx.shadowBlur = 22 * unitScale;
  ctx.shadowOffsetY = 8 * unitScale;
  roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 16 * unitScale);
  ctx.fillStyle = 'rgba(11, 16, 28, 0.88)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Crisp border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5 * unitScale;
  ctx.stroke();

  // Top accent highlight bar
  const barW = Math.min(rect.w * 0.34, 96 * unitScale);
  roundRectPath(ctx, rect.x + 16 * unitScale, rect.y + 1, barW, 3.5 * unitScale, 2 * unitScale);
  ctx.fillStyle = accent;
  ctx.fill();

  // Title header
  const headerPadX = 16 * unitScale;
  const headerTop = rect.y + 14 * unitScale;
  ctx.font = `800 ${Math.round(14.5 * unitScale)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLine = wrapTextLines(ctx, diagram.title, rect.w - headerPadX * 2, 1)[0] ?? diagram.title;
  ctx.fillText(titleLine, rect.x + headerPadX, headerTop);

  let contentTop = headerTop + 21 * unitScale;
  if (diagram.subtitle && diagram.type !== 'stat') {
    ctx.font = `500 ${Math.round(11 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#94a3b8';
    const subLine = wrapTextLines(ctx, diagram.subtitle, rect.w - headerPadX * 2, 1)[0] ?? diagram.subtitle;
    ctx.fillText(subLine, rect.x + headerPadX, contentTop);
    contentTop += 15 * unitScale;
  }

  // Subtle divider line below header
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rect.x + headerPadX, contentTop + 2 * unitScale);
  ctx.lineTo(rect.x + rect.w - headerPadX, contentTop + 2 * unitScale);
  ctx.stroke();

  const contentRect = {
    x: rect.x + 12 * unitScale,
    y: contentTop + 8 * unitScale,
    w: Math.max(60, rect.w - 24 * unitScale),
    h: Math.max(50, rect.y + rect.h - (contentTop + 16 * unitScale)),
  };

  switch (diagram.type) {
    case 'bar':
      drawBarDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'line':
      drawLineDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'pie':
      drawPieDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'compare':
      drawCompareDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'flow':
      drawFlowDiagram(ctx, diagram, contentRect, elapsedSec, animP, unitScale);
      break;
    case 'stat':
      drawStatDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'orbit':
      drawOrbitPresetDiagram(
        ctx,
        diagram.preset ?? 'earth_moon_tide',
        contentRect,
        elapsedSec,
        unitScale
      );
      break;
  }

  ctx.restore();
}
