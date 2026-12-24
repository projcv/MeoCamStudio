/**
 * EXPLAINER DIAGRAM, CHART & MECHANISM CANVAS RENDERER
 *
 * Shared 2D Canvas engine rendered 1:1 in BOTH:
 * 1. Live 3D Stage Preview (<canvas> overlay in StudioViewport3D)
 * 2. Exported MP4/WebM Videos (FFmpeg/WebCodecs + MediaRecorder paths)
 *
 * Supports 10 animated explainer types:
 * - `bar`      : Animated vertical bar chart (with real-world formatted values & unit)
 * - `line`     : Animated trend polyline + glowing gradient area fill
 * - `pie`      : Animated donut/pie chart + legend with percentages
 * - `compare`  : Side-by-side VS comparison cards (Before/After, With/Without)
 * - `flow`     : Animated cause-and-effect flowchart steps with pulsing arrows
 * - `stat`     : Big hero KPI / statistic callout with animated numeric count-up
 * - `ledger`   : Animated financial ledger / cashflow breakdown (+/- and = total rows)
 * - `gauge`    : Animated semi-circular arc speedometer / score / risk gauge
 * - `timeline` : Animated horizontal milestone timeline with sweeping progress beam
 * - `orbit`    : 15 live animated physics/finance/science/nature/biology mechanism diagrams
 */

import type {
  DiagramItem,
  DiagramNumberFormat,
  ExplainerDiagram,
  OrbitDiagramPreset,
} from '../../studio-core/src/schemas';
import {
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  ORBIT_DIAGRAM_PRESETS,
} from '../../studio-core/src/registry/enums';

export { DIAGRAM_NUMBER_FORMATS, DIAGRAM_POSITIONS, DIAGRAM_TYPES, ORBIT_DIAGRAM_PRESETS };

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

function formatGroupedNumber(val: number, thousandsSep: '.' | ',', decimalSep: '.' | ',', decimals?: number): string {
  if (!Number.isFinite(val)) return '0';
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  const dec =
    decimals !== undefined
      ? decimals
      : Number.isInteger(abs)
        ? 0
        : Math.abs(abs * 10 - Math.round(abs * 10)) < 1e-6
          ? 1
          : 2;
  const fixed = abs.toFixed(dec);
  const [intPart = '0', fracPart] = fixed.split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);
  return fracPart !== undefined && dec > 0
    ? `${sign}${groupedInt}${decimalSep}${fracPart}`
    : `${sign}${groupedInt}`;
}

function formatCompactNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(val) >= 10_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(1).replace(/\.0$/, '');
}

/**
 * Animates a real-world formatted numeric string (e.g. "49.999đ", "$1,250.50", "100.000.000 VNĐ", "+23.5%")
 * smoothly from 0 to target while preserving prefix, thousands separators, decimals, and suffix.
 */
export function animateFormattedNumberString(template: string, progress: number): string {
  const p = clamp01(progress);
  if (p >= 0.995) return template;

  const match = template.match(/^(.*?)([+-]?\d[\d.,]*)(.*)$/);
  if (!match) return template;

  const prefix = match[1] ?? '';
  const token = match[2] ?? '';
  const suffix = match[3] ?? '';

  const dotCount = (token.match(/\./g) ?? []).length;
  const commaCount = (token.match(/,/g) ?? []).length;

  let normalized = token;
  let thousandsSep: '.' | ',' | null = null;
  let decimalSep: '.' | ',' = '.';
  let decimals = 0;

  if (dotCount > 0 && commaCount > 0) {
    if (token.lastIndexOf(',') > token.lastIndexOf('.')) {
      thousandsSep = '.';
      decimalSep = ',';
      const parts = token.split(',');
      decimals = parts[1]?.length ?? 0;
      normalized = token.replace(/\./g, '').replace(',', '.');
    } else {
      thousandsSep = ',';
      decimalSep = '.';
      const parts = token.split('.');
      decimals = parts[1]?.length ?? 0;
      normalized = token.replace(/,/g, '');
    }
  } else if (dotCount > 1) {
    thousandsSep = '.';
    normalized = token.replace(/\./g, '');
  } else if (commaCount > 1) {
    thousandsSep = ',';
    normalized = token.replace(/,/g, '');
  } else if (dotCount === 1) {
    const [intRaw = '', fracPart = ''] = token.split('.');
    const intPart = intRaw.replace(/^[+-]/, '');
    const looksLikeThousands =
      fracPart.length === 3 &&
      intPart !== '0' &&
      (/(?:đ|vnđ|vnd|triệu|nghìn|ngàn|tỷ)/i.test(template) || fracPart.endsWith('0'));
    if (looksLikeThousands) {
      thousandsSep = '.';
      normalized = `${intRaw}${fracPart}`;
    } else {
      decimalSep = '.';
      decimals = fracPart.length;
      normalized = token;
    }
  } else if (commaCount === 1) {
    const [intRaw = '', fracPart = ''] = token.split(',');
    const intPart = intRaw.replace(/^[+-]/, '');
    if (fracPart.length === 3 && intPart !== '0') {
      thousandsSep = ',';
      normalized = `${intRaw}${fracPart}`;
    } else {
      decimalSep = ',';
      decimals = fracPart.length;
      normalized = `${intRaw}.${fracPart}`;
    }
  }

  const target = Number(normalized);
  if (!Number.isFinite(target)) return template;

  const hasExplicitPlus = token.startsWith('+');
  const animated = target * p;
  let formattedCore: string;

  if (thousandsSep) {
    formattedCore = formatGroupedNumber(animated, thousandsSep, decimalSep, decimals);
  } else if (decimals > 0) {
    formattedCore = animated.toFixed(decimals).replace('.', decimalSep);
  } else {
    formattedCore = String(Math.round(animated));
  }

  if (hasExplicitPlus && !formattedCore.startsWith('+') && !formattedCore.startsWith('-')) {
    formattedCore = `+${formattedCore}`;
  }

  return `${prefix}${formattedCore}${suffix}`;
}

export function formatDiagramValue(
  val: number,
  options: {
    format?: DiagramNumberFormat;
    unit?: string;
    displayValue?: string;
    progress?: number;
  } = {}
): string {
  const { format = 'auto', unit = '', displayValue, progress = 1 } = options;
  const p = clamp01(progress);

  // If explicit displayValue exists and format isn't forcing a conversion (vnd/usd/compact/percent), preserve it!
  if (displayValue && (format === 'auto' || format === 'exact')) {
    const animated = animateFormattedNumberString(displayValue, p);
    if (unit && !displayValue.toLowerCase().includes(unit.trim().toLowerCase())) {
      return `${animated}${unit}`;
    }
    return animated;
  }

  const shown = Number.isFinite(val) ? val * p : 0;

  if (format === 'vnd') {
    const rounded = Math.round(shown);
    const suffix = unit || 'đ';
    return `${formatGroupedNumber(rounded, '.', ',', 0)}${suffix}`;
  }

  if (format === 'usd') {
    const hasCents = !Number.isInteger(val);
    const core = formatGroupedNumber(shown, ',', '.', hasCents ? 2 : 0);
    const isNeg = core.startsWith('-');
    const clean = isNeg ? core.slice(1) : core;
    const extraUnit = unit && unit.trim() !== '$' && unit.trim().toUpperCase() !== 'USD' ? ` ${unit}` : '';
    return `${isNeg ? '-' : ''}$${clean}${extraUnit}`;
  }

  if (format === 'percent') {
    const isInt = Number.isInteger(val);
    const core = isInt ? String(Math.round(shown)) : shown.toFixed(1).replace(/\.0$/, '');
    return `${core}%`;
  }

  if (format === 'exact') {
    const isInt = Number.isInteger(val);
    return `${formatGroupedNumber(isInt ? Math.round(shown) : shown, '.', ',', isInt ? 0 : undefined)}${unit}`;
  }

  if (format === 'compact') {
    return `${formatCompactNumber(shown)}${unit}`;
  }

  // 'auto': keep currency exact, compact large generic numbers
  if (/(?:đ|vnđ|vnd|₫)/i.test(unit)) {
    return `${formatGroupedNumber(Math.round(shown), '.', ',', 0)}${unit}`;
  }
  if (/^\$|usd/i.test(unit.trim())) {
    const hasCents = !Number.isInteger(val);
    const core = formatGroupedNumber(shown, ',', '.', hasCents ? 2 : 0);
    return unit.trim() === '$' ? `$${core}` : `${core} ${unit}`;
  }
  return `${formatCompactNumber(shown)}${unit}`;
}

function parseNumericFromString(raw: string): number {
  const cleaned = raw.trim().replace(/^=\s*/, '');
  const match = cleaned.match(/[+-]?\d[\d.,\s]*/);
  if (!match) return Number.NaN;
  const token = match[0].replace(/\s+/g, '');
  const dotCount = (token.match(/\./g) ?? []).length;
  const commaCount = (token.match(/,/g) ?? []).length;
  let normalized = token;
  if (dotCount > 0 && commaCount > 0) {
    normalized =
      token.lastIndexOf(',') > token.lastIndexOf('.')
        ? token.replace(/\./g, '').replace(',', '.')
        : token.replace(/,/g, '');
  } else if (dotCount > 1) {
    normalized = token.replace(/\./g, '');
  } else if (commaCount > 1) {
    normalized = token.replace(/,/g, '');
  } else if (dotCount === 1) {
    const [intRaw = '', fracPart = ''] = token.split('.');
    const intPart = intRaw.replace(/^[+-]/, '');
    const looksLikeThousands =
      fracPart.length === 3 &&
      intPart !== '0' &&
      (/(?:đ|vnđ|vnd|triệu|nghìn|ngàn|tỷ)/i.test(raw) || fracPart.endsWith('0'));
    normalized = looksLikeThousands ? `${intRaw}${fracPart}` : token;
  } else if (commaCount === 1) {
    const [intRaw = '', fracPart = ''] = token.split(',');
    const intPart = intRaw.replace(/^[+-]/, '');
    normalized =
      fracPart.length === 3 && intPart !== '0'
        ? `${intRaw}${fracPart}`
        : `${intRaw}.${fracPart}`;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : Number.NaN;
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
  const items: DiagramItem[] =
    diagram.items.length > 0
      ? diagram.items.slice(0, 6)
      : [
          { label: 'Mức A', value: 100 },
          { label: 'Mức B', value: 30 },
        ];
  const rawVals = items.map((it) => it.value ?? 0);
  const hasNegative = rawVals.some((v) => v < 0);
  const minVal = hasNegative ? Math.min(0, ...rawVals) : 0;
  const maxVal = Math.max(hasNegative ? 0 : 1, ...rawVals);
  const span = Math.max(1, maxVal - minVal);

  const padL = 12 * unitScale;
  const padR = 12 * unitScale;
  const padTop = 22 * unitScale;
  const padBottom = 30 * unitScale;
  const plotX = rect.x + padL;
  const plotY = rect.y + padTop;
  const plotW = Math.max(40, rect.w - padL - padR);
  const plotH = Math.max(40, rect.h - padTop - padBottom);
  const zeroY = plotY + (maxVal / span) * plotH;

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

  if (hasNegative) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
    ctx.beginPath();
    ctx.moveTo(plotX, zeroY);
    ctx.lineTo(plotX + plotW, zeroY);
    ctx.stroke();
  }

  const slotW = plotW / items.length;
  const barW = Math.min(slotW * 0.58, 56 * unitScale);

  items.forEach((item, idx) => {
    const val = item.value ?? 0;
    const stagger = easeOutCubic((animP - idx * 0.08) / 0.72);
    const barH = Math.max(4 * unitScale, (Math.abs(val) / span) * plotH * stagger);
    const bx = plotX + slotW * idx + (slotW - barW) * 0.5;
    const by = val >= 0 ? zeroY - barH : zeroY;
    const defaultColor = val < 0 ? '#fb7185' : SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
    const color = item.color ?? defaultColor;

    const grad = ctx.createLinearGradient(bx, by, bx, by + barH);
    grad.addColorStop(0, val >= 0 ? color : `${color}66`);
    grad.addColorStop(1, val >= 0 ? `${color}55` : color);
    roundRectPath(ctx, bx, by, barW, barH, 6 * unitScale);
    ctx.fillStyle = grad;
    ctx.fill();

    // Bright highlight cap
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(
      bx + 3 * unitScale,
      val >= 0 ? by + 1 * unitScale : by + barH - 3 * unitScale,
      Math.max(0, barW - 6 * unitScale),
      2 * unitScale
    );
    ctx.globalAlpha = 1;

    // Value label
    const valueText = formatDiagramValue(val, {
      format: diagram.format,
      unit: diagram.unit,
      displayValue: item.displayValue,
      progress: stagger,
    });
    const valueFontSize = Math.round((valueText.length > 9 ? 13 : 16) * unitScale);
    ctx.font = `800 ${valueFontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = val >= 0 ? 'bottom' : 'top';
    ctx.fillText(valueText, bx + barW * 0.5, val >= 0 ? by - 4 * unitScale : by + barH + 3 * unitScale);

    // Axis label
    ctx.font = `700 ${Math.round(13.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textBaseline = 'top';
    const lblLines = wrapTextLines(ctx, item.label, slotW - 4 * unitScale, 2);
    lblLines.forEach((ln, li) => {
      ctx.fillText(ln, bx + barW * 0.5, plotY + plotH + 6 * unitScale + li * 15 * unitScale);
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
  const items: DiagramItem[] =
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

  const padL = 22 * unitScale;
  const padR = 22 * unitScale;
  const padTop = 22 * unitScale;
  const padBottom = 28 * unitScale;
  const plotX = rect.x + padL;
  const plotY = rect.y + padTop;
  const plotW = Math.max(40, rect.w - padL - padR);
  const plotH = Math.max(40, rect.h - padTop - padBottom);
  const accent = diagram.accent ?? '#38bdf8';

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

  const pts = items.map((item, idx) => {
    const px = plotX + (items.length === 1 ? plotW * 0.5 : (plotW * idx) / (items.length - 1));
    const norm = ((item.value ?? 0) - minVal) / range;
    const py = plotY + plotH - norm * plotH;
    return { x: px, y: py, item };
  });

  const reveal = easeOutCubic(animP);
  const clipW = plotW * reveal;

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

    const valueText = formatDiagramValue(p.item.value ?? 0, {
      format: diagram.format,
      unit: diagram.unit,
      displayValue: p.item.displayValue,
      progress: 1,
    });
    const fontSz = Math.round((valueText.length > 9 ? 10 : 11.5) * unitScale);
    ctx.font = `700 ${fontSz}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(valueText, p.x, p.y - 7 * unitScale);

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
  const items: DiagramItem[] =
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
  const centerValue =
    diagram.value ??
    formatDiagramValue(total, {
      format: diagram.format,
      unit: diagram.unit ?? '%',
      progress: easeOutCubic(animP),
    });
  const centerFont = Math.round((centerValue.length > 8 ? 10.5 : 13.5) * unitScale);
  ctx.font = `800 ${centerFont}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#f8fafc';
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
    const rightBadge =
      item.displayValue && diagram.format !== 'percent'
        ? `${item.displayValue} (${pct}%)`
        : `${pct}%`;
    const badgeSpace = Math.min(legW * 0.48, (rightBadge.length * 6.5 + 10) * unitScale);
    const labelText =
      wrapTextLines(ctx, item.label, Math.max(28, legW - badgeSpace - 16 * unitScale), 1)[0] ?? item.label;
    ctx.fillText(labelText, legX + 15 * unitScale, ry);

    ctx.font = `800 ${Math.round((rightBadge.length > 7 ? 10 : 12) * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(rightBadge, rect.x + rect.w - 10 * unitScale, ry);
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
  const items: DiagramItem[] =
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

    const headerH = 32 * unitScale;
    roundRectPath(ctx, cx, cy, colW, headerH, 10 * unitScale);
    ctx.fillStyle = `${accent}26`;
    ctx.fill();

    ctx.font = `800 ${Math.round(15 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const headerLbl = wrapTextLines(ctx, item.label, colW - 18 * unitScale, 1)[0] ?? badges[idx]!;
    ctx.fillText(headerLbl, cx + 10 * unitScale, cy + headerH * 0.5);

    const rawDetail =
      item.detail ??
      (item.value !== undefined
        ? formatDiagramValue(item.value, {
            format: diagram.format,
            unit: diagram.unit,
            displayValue: item.displayValue,
          })
        : '');
    const bullets = rawDetail
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    ctx.font = `700 ${Math.round(13.5 * unitScale)}px ${FONT_FAMILY}`;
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
  const items: DiagramItem[] =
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

    ctx.font = `700 ${Math.round(11.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, item.label, boxW - 12 * unitScale, 3);
    const textStartY = boxY + 35 * unitScale;
    lines.forEach((ln, li) => {
      ctx.fillText(ln, cx, textStartY + li * 14 * unitScale);
    });
    ctx.restore();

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
  const rawVal = diagram.value ?? diagram.items[0]?.displayValue ?? diagram.items[0]?.label ?? '100%';
  const p = easeOutCubic(animP);

  // Support formatted real-world values like "49.999đ", "100.000.000 VNĐ", "$1,250", "+23.5°"
  let displayVal: string;
  if (diagram.format && diagram.format !== 'auto' && diagram.format !== 'exact') {
    const parsedNum = parseNumericFromString(rawVal);
    displayVal = Number.isFinite(parsedNum)
      ? formatDiagramValue(parsedNum, { format: diagram.format, unit: diagram.unit, progress: p })
      : animateFormattedNumberString(rawVal, p);
  } else {
    displayVal = animateFormattedNumberString(rawVal, p);
    if (diagram.unit && !rawVal.toLowerCase().includes(diagram.unit.trim().toLowerCase())) {
      displayVal = `${displayVal}${diagram.unit}`;
    }
  }

  ctx.save();
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.44;

  const glow = ctx.createRadialGradient(cx, cy, 4 * unitScale, cx, cy, Math.min(rect.w, rect.h) * 0.46);
  glow.addColorStop(0, `${accent}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Auto-scale hero font so long exact figures (e.g. "100.000.000 VNĐ") stay crisp inside panel
  let heroFont = Math.round(Math.min(58 * unitScale, rect.h * 0.48));
  ctx.font = `900 ${heroFont}px ${FONT_FAMILY}`;
  const maxTextW = rect.w - 22 * unitScale;
  const measuredW = ctx.measureText(displayVal).width;
  if (measuredW > maxTextW && measuredW > 1) {
    heroFont = Math.max(Math.round(22 * unitScale), Math.floor(heroFont * (maxTextW / measuredW)));
    ctx.font = `900 ${heroFont}px ${FONT_FAMILY}`;
  }

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayVal, cx, cy - 4 * unitScale);

  const barW = Math.min(rect.w * 0.44, 140 * unitScale) * p;
  ctx.fillStyle = accent;
  roundRectPath(ctx, cx - barW * 0.5, cy + heroFont * 0.48, barW, 4 * unitScale, 2 * unitScale);
  ctx.fill();

  const sub = diagram.subtitle ?? diagram.items[0]?.detail ?? '';
  if (sub) {
    ctx.font = `700 ${Math.round(16 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#f1f5f9';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(ctx, sub, rect.w - 24 * unitScale, 2);
    lines.forEach((ln, li) => {
      ctx.fillText(ln, cx, cy + heroFont * 0.62 + li * 20 * unitScale);
    });
  }
  ctx.restore();
}

function drawLedgerDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  const items: DiagramItem[] =
    diagram.items.length > 0
      ? diagram.items.slice(0, 6)
      : [
          { label: 'Doanh thu', value: 25_000_000, displayValue: '+25.000.000đ' },
          { label: 'Chi phí cố định', value: -14_500_000, displayValue: '-14.500.000đ' },
          { label: 'Lợi nhuận ròng', value: 10_500_000, displayValue: '= 10.500.000đ' },
        ];

  const maxAbs = Math.max(1, ...items.map((it) => Math.abs(it.value ?? 0)));
  const rowCount = items.length;
  const gap = Math.min(6 * unitScale, (rect.h * 0.14) / Math.max(1, rowCount));
  const rowH = Math.min(34 * unitScale, (rect.h - gap * (rowCount - 1) - 6 * unitScale) / rowCount);
  const totalH = rowCount * rowH + (rowCount - 1) * gap;
  const startY = rect.y + Math.max(2 * unitScale, (rect.h - totalH) * 0.5);

  ctx.save();
  items.forEach((item, idx) => {
    const stagger = easeOutCubic((animP - idx * 0.1) / 0.68);
    const ry = startY + idx * (rowH + gap);
    const slideX = (1 - stagger) * 14 * unitScale;
    const rawDisp = (item.displayValue ?? '').trim();
    const val = item.value ?? 0;

    const isTotal =
      rawDisp.startsWith('=') ||
      /^(tổng|còn lại|lợi nhuận|lãi ròng|kết quả|thực nhận|total|net)/i.test(item.label.trim());
    const isNeg = !isTotal && (val < 0 || rawDisp.startsWith('-'));
    const isPos = !isTotal && (rawDisp.startsWith('+') || val > 0);

    const accentColor =
      item.color ??
      (isTotal
        ? diagram.accent ?? '#fbbf24'
        : isNeg
          ? '#fb7185'
          : isPos
            ? '#34d399'
            : '#38bdf8');

    ctx.save();
    ctx.globalAlpha = stagger;

    if (isTotal && idx > 0) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = 1.4 * unitScale;
      ctx.beginPath();
      ctx.moveTo(rect.x + 6 * unitScale, ry - gap * 0.5);
      ctx.lineTo(rect.x + rect.w - 6 * unitScale, ry - gap * 0.5);
      ctx.stroke();
    }

    const rowX = rect.x + 4 * unitScale + slideX;
    const rowW = rect.w - 8 * unitScale;

    roundRectPath(ctx, rowX, ry, rowW, rowH, 8 * unitScale);
    ctx.fillStyle = isTotal ? 'rgba(251, 191, 36, 0.15)' : 'rgba(30, 41, 59, 0.65)';
    ctx.fill();

    if (isTotal) {
      ctx.strokeStyle = `${accentColor}88`;
      ctx.lineWidth = 1.4 * unitScale;
      ctx.stroke();
    } else {
      // Subtle proportional magnitude bar behind ledger row
      const barFrac = clamp01(Math.abs(val) / maxAbs) * stagger;
      if (barFrac > 0.01) {
        roundRectPath(ctx, rowX, ry, Math.max(8 * unitScale, rowW * barFrac * 0.55), rowH, 8 * unitScale);
        ctx.fillStyle = `${accentColor}1a`;
        ctx.fill();
      }
    }

    // Left color indicator pill
    roundRectPath(ctx, rowX + 5 * unitScale, ry + 5 * unitScale, 3.5 * unitScale, rowH - 10 * unitScale, 2 * unitScale);
    ctx.fillStyle = accentColor;
    ctx.fill();

    // Formatted right-hand value
    const valText = formatDiagramValue(val, {
      format: diagram.format,
      unit: diagram.unit,
      displayValue: item.displayValue,
      progress: stagger,
    });
    const valFont = Math.round((isTotal ? 13 : 12) * unitScale);
    ctx.font = `800 ${valFont}px ${FONT_FAMILY}`;
    const valW = ctx.measureText(valText).width;
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(valText, rowX + rowW - 10 * unitScale, ry + rowH * 0.5);

    // Left-hand row label
    ctx.font = `${isTotal ? 800 : 600} ${Math.round((isTotal ? 12.2 : 11.5) * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = isTotal ? '#fef3c7' : '#e2e8f0';
    ctx.textAlign = 'left';
    const maxLblW = Math.max(40, rowW - valW - 30 * unitScale);
    const lblText = wrapTextLines(ctx, item.label, maxLblW, 1)[0] ?? item.label;
    ctx.fillText(lblText, rowX + 15 * unitScale, ry + rowH * 0.5);

    ctx.restore();
  });
  ctx.restore();
}

function drawGaugeDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  animP: number,
  unitScale: number
): void {
  let currentVal = 72;
  let maxVal = 100;
  let displayValOverride: string | undefined = diagram.value;
  let metricLabel = diagram.items[0]?.label ?? '';

  if (diagram.items.length >= 2) {
    const first = diagram.items[0]!;
    const second = diagram.items[1]!;
    currentVal = first.value ?? 0;
    const secondVal = second.value ?? 100;
    maxVal = secondVal > Math.abs(currentVal) ? secondVal : Math.max(100, Math.abs(currentVal));
    displayValOverride = displayValOverride ?? first.displayValue;
    metricLabel = first.label;
  } else if (diagram.items.length === 1) {
    const first = diagram.items[0]!;
    currentVal = first.value ?? 0;
    maxVal = Math.abs(currentVal) > 100 ? Math.pow(10, Math.ceil(Math.log10(Math.abs(currentVal)))) : 100;
    displayValOverride = displayValOverride ?? first.displayValue;
    metricLabel = first.label;
  } else if (diagram.value) {
    const parsed = parseNumericFromString(diagram.value);
    if (Number.isFinite(parsed)) {
      currentVal = parsed;
      maxVal = Math.abs(parsed) > 100 ? Math.pow(10, Math.ceil(Math.log10(Math.abs(parsed)))) : 100;
    }
  }

  const ratio = clamp01(currentVal / Math.max(0.001, maxVal));
  const p = easeOutCubic(animP);
  const animatedRatio = ratio * p;

  const cx = rect.x + rect.w * 0.5;
  const radius = Math.min(rect.w * 0.37, rect.h * 0.66);
  const cy = rect.y + rect.h * 0.72;
  const trackWidth = Math.max(10 * unitScale, radius * 0.21);

  ctx.save();

  // Background semi-circle track
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = trackWidth;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Active gradient arc
  const arcGrad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
  if (diagram.accent) {
    arcGrad.addColorStop(0, '#38bdf8');
    arcGrad.addColorStop(1, diagram.accent);
  } else {
    arcGrad.addColorStop(0, '#34d399');
    arcGrad.addColorStop(0.55, '#fbbf24');
    arcGrad.addColorStop(1, '#fb7185');
  }
  const endAngle = Math.PI + Math.PI * animatedRatio;
  if (animatedRatio > 0.005) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, Math.PI, endAngle);
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = trackWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Outer graduation ticks
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI + (Math.PI * i) / 4;
    const innerT = radius + trackWidth * 0.5 + 3 * unitScale;
    const outerT = innerT + 5 * unitScale;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = 1.4 * unitScale;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerT, cy + Math.sin(a) * innerT);
    ctx.lineTo(cx + Math.cos(a) * outerT, cy + Math.sin(a) * outerT);
    ctx.stroke();
  }

  // Animated needle
  const needleLen = radius - trackWidth * 0.55;
  const nx = cx + Math.cos(endAngle) * needleLen;
  const ny = cy + Math.sin(endAngle) * needleLen;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nx, ny);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3 * unitScale;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Pivot hub
  ctx.beginPath();
  ctx.arc(cx, cy, 6.5 * unitScale, 0, Math.PI * 2);
  ctx.fillStyle = diagram.accent ?? '#fbbf24';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.8 * unitScale, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  // Value readout inside arc
  const formattedVal = formatDiagramValue(currentVal, {
    format: diagram.format,
    unit: diagram.unit ?? (maxVal === 100 && !displayValOverride ? '%' : ''),
    displayValue: displayValOverride,
    progress: p,
  });
  const valFont = Math.round(Math.min(26 * unitScale, radius * 0.38));
  ctx.font = `900 ${valFont}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formattedVal, cx, cy - radius * 0.34);

  // Min / Max edge labels & metric caption
  ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.fillText('0', cx - radius - trackWidth * 0.4, cy + 16 * unitScale);
  ctx.textAlign = 'right';
  ctx.fillText(formatCompactNumber(maxVal), cx + radius + trackWidth * 0.4, cy + 16 * unitScale);

  if (metricLabel) {
    ctx.font = `700 ${Math.round(11.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    const lbl = wrapTextLines(ctx, metricLabel, radius * 1.6, 1)[0] ?? metricLabel;
    ctx.fillText(lbl, cx, cy + 18 * unitScale);
  }

  ctx.restore();
}

function drawTimelineDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ExplainerDiagram,
  rect: { x: number; y: number; w: number; h: number },
  elapsedSec: number,
  animP: number,
  unitScale: number
): void {
  const items: DiagramItem[] =
    diagram.items.length >= 2
      ? diagram.items.slice(0, 5)
      : [
          { label: 'Năm 1', detail: 'Khởi đầu tích lũy' },
          { label: 'Năm 5', detail: 'Tăng tốc ổn định' },
          { label: 'Năm 15', detail: 'Bùng nổ lãi kép' },
        ];

  const n = items.length;
  const padX = Math.max(26 * unitScale, rect.w * 0.08);
  const trackY = rect.y + rect.h * 0.42;
  const startX = rect.x + padX;
  const endX = rect.x + rect.w - padX;
  const trackW = Math.max(40, endX - startX);
  const accent = diagram.accent ?? '#38bdf8';
  const reveal = easeOutCubic(animP);

  ctx.save();

  // Base track
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 3.5 * unitScale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, trackY);
  ctx.lineTo(endX, trackY);
  ctx.stroke();

  // Active glowing progress line
  const activeEndX = startX + trackW * reveal;
  const beamGrad = ctx.createLinearGradient(startX, trackY, endX, trackY);
  beamGrad.addColorStop(0, '#38bdf8');
  beamGrad.addColorStop(0.5, accent);
  beamGrad.addColorStop(1, '#fbbf24');
  ctx.strokeStyle = beamGrad;
  ctx.lineWidth = 3.8 * unitScale;
  ctx.beginPath();
  ctx.moveTo(startX, trackY);
  ctx.lineTo(activeEndX, trackY);
  ctx.stroke();

  const slotW = (rect.w - 12 * unitScale) / n;

  items.forEach((item, idx) => {
    const frac = n === 1 ? 0.5 : idx / (n - 1);
    const nx = startX + trackW * frac;
    const nodeP = easeOutBack((animP - frac * 0.45) / 0.55);
    const alpha = clamp01((animP - frac * 0.45) / 0.35);
    const color = item.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
    const pulse = 1 + 0.14 * Math.sin(elapsedSec * 4 - idx * 0.9);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Outer halo ring
    ctx.beginPath();
    ctx.arc(nx, trackY, 10.5 * unitScale * pulse * clamp01(nodeP), 0, Math.PI * 2);
    ctx.fillStyle = `${color}2e`;
    ctx.fill();

    // Milestone node
    ctx.beginPath();
    ctx.arc(nx, trackY, 6.5 * unitScale * clamp01(nodeP), 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 2.6 * unitScale;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Top date / milestone pill badge
    const badgeW = Math.min(slotW - 6 * unitScale, 82 * unitScale);
    const badgeH = 20 * unitScale;
    const badgeY = trackY - 34 * unitScale;
    roundRectPath(ctx, nx - badgeW * 0.5, badgeY, badgeW, badgeH, 6 * unitScale);
    ctx.fillStyle = `${color}28`;
    ctx.fill();
    ctx.strokeStyle = `${color}88`;
    ctx.lineWidth = 1.1 * unitScale;
    ctx.stroke();

    ctx.font = `800 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const topLabel = wrapTextLines(ctx, item.label, badgeW - 8 * unitScale, 1)[0] ?? item.label;
    ctx.fillText(topLabel, nx, badgeY + badgeH * 0.5);

    // Connector stem
    ctx.strokeStyle = `${color}88`;
    ctx.lineWidth = 1.2 * unitScale;
    ctx.beginPath();
    ctx.moveTo(nx, badgeY + badgeH);
    ctx.lineTo(nx, trackY - 7 * unitScale);
    ctx.stroke();

    // Bottom detail text
    const desc = item.detail || (item.displayValue ?? '');
    if (desc) {
      ctx.font = `600 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const lines = wrapTextLines(ctx, desc, Math.max(46 * unitScale, slotW - 6 * unitScale), 3);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, nx, trackY + 14 * unitScale + li * 13 * unitScale);
      });
    }

    ctx.restore();
  });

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

  switch (preset) {
    case 'earth_moon_tide': {
      const orbitRx = Math.min(rect.w * 0.36, rect.h * 0.44);
      const orbitRy = orbitRx * 0.68;
      const angle = elapsedSec * 1.15;
      const mx = cx + Math.cos(angle) * orbitRx;
      const my = cy + Math.sin(angle) * orbitRy;
      const earthR = Math.min(rect.w, rect.h) * 0.16;
      const moonR = earthR * 0.42;

      ctx.beginPath();
      ctx.ellipse(cx, cy, orbitRx, orbitRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.setLineDash([5 * unitScale, 5 * unitScale]);
      ctx.lineWidth = 1.5 * unitScale;
      ctx.stroke();
      ctx.setLineDash([]);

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

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2 * unitScale;
      ctx.setLineDash([4 * unitScale, 4 * unitScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      const earthGrad = ctx.createRadialGradient(cx - earthR * 0.3, cy - earthR * 0.3, earthR * 0.1, cx, cy, earthR);
      earthGrad.addColorStop(0, '#60a5fa');
      earthGrad.addColorStop(0.65, '#1d4ed8');
      earthGrad.addColorStop(1, '#1e3a8a');
      ctx.beginPath();
      ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
      ctx.fillStyle = earthGrad;
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(cx - earthR * 0.25, cy - earthR * 0.15, earthR * 0.32, 0, Math.PI * 2);
      ctx.arc(cx + earthR * 0.28, cy + earthR * 0.2, earthR * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(mx, my, moonR, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(mx - moonR * 0.25, my - moonR * 0.15, moonR * 0.24, 0, Math.PI * 2);
      ctx.arc(mx + moonR * 0.25, my + moonR * 0.2, moonR * 0.18, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `700 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('Triều cường (lực hút)', cx, rect.y + rect.h - 10 * unitScale);
      ctx.fillStyle = '#fde68a';
      ctx.fillText('Mặt Trăng', mx, my - moonR - 6 * unitScale);
      break;
    }

    case 'axis_tilt': {
      const leftX = rect.x + rect.w * 0.27;
      const rightX = rect.x + rect.w * 0.73;
      const r = Math.min(rect.w * 0.13, rect.h * 0.24);
      const drawTiltedGlobe = (gx: number, tiltRad: number, ringColor: string, topLabel: string, bottomLabel: string) => {
        ctx.beginPath();
        ctx.moveTo(gx, cy - r * 1.55);
        ctx.lineTo(gx, cy + r * 1.55);
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.setLineDash([3 * unitScale, 3 * unitScale]);
        ctx.lineWidth = 1.2 * unitScale;
        ctx.stroke();
        ctx.setLineDash([]);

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
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.26, 0, 0, Math.PI * 2);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 1.8 * unitScale;
        ctx.stroke();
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
      break;
    }

    case 'eclipse': {
      const sunX = rect.x + rect.w * 0.16;
      const earthX = rect.x + rect.w * 0.83;
      const sunR = Math.min(rect.w, rect.h) * 0.16;
      const earthR = sunR * 0.65;
      const moonR = earthR * 0.42;
      const moonX = rect.x + rect.w * 0.54;
      const moonY = cy + Math.sin(elapsedSec * 1.2) * earthR * 0.9;

      ctx.beginPath();
      ctx.moveTo(moonX, moonY - moonR);
      ctx.lineTo(earthX + earthR, cy - earthR * 0.45);
      ctx.lineTo(earthX + earthR, cy + earthR * 0.45);
      ctx.lineTo(moonX, moonY + moonR);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fill();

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

      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();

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
      break;
    }

    case 'greenhouse': {
      const groundY = rect.y + rect.h * 0.78;
      const atmoY = rect.y + rect.h * 0.34;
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

      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, rect.y + rect.h - groundY - 4 * unitScale);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, 5 * unitScale);

      const phase = (elapsedSec * 0.9) % 1;
      const sx1 = rect.x + rect.w * 0.18;
      const sx2 = rect.x + rect.w * 0.42;
      const sx3 = rect.x + rect.w * 0.64;
      const sx4 = rect.x + rect.w * 0.82;

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6 * unitScale;
      ctx.beginPath();
      ctx.moveTo(sx1, rect.y + 8 * unitScale);
      ctx.lineTo(sx2, groundY);
      ctx.stroke();

      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.6 * unitScale;
      ctx.beginPath();
      ctx.moveTo(sx2, groundY);
      ctx.lineTo(sx3, atmoY + 10 * unitScale);
      ctx.lineTo(sx4, groundY);
      ctx.stroke();

      const dotX = phase < 0.5 ? sx2 + (sx3 - sx2) * (phase * 2) : sx3 + (sx4 - sx3) * ((phase - 0.5) * 2);
      const dotY =
        phase < 0.5
          ? groundY + (atmoY + 10 * unitScale - groundY) * (phase * 2)
          : atmoY + 10 * unitScale + (groundY - (atmoY + 10 * unitScale)) * ((phase - 0.5) * 2);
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
      break;
    }

    case 'supply_demand': {
      const padL = 32 * unitScale;
      const padR = 16 * unitScale;
      const padT = 14 * unitScale;
      const padB = 24 * unitScale;
      const px = rect.x + padL;
      const py = rect.y + padT;
      const pw = Math.max(40, rect.w - padL - padR);
      const ph = Math.max(40, rect.h - padT - padB);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6 * unitScale;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py + ph);
      ctx.lineTo(px + pw, py + ph);
      ctx.stroke();

      const shift = Math.sin(elapsedSec * 1.4) * pw * 0.08;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.8 * unitScale;
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.12, py + ph * 0.85);
      ctx.lineTo(px + pw * 0.88, py + ph * 0.15);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.8 * unitScale;
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.12 + shift, py + ph * 0.15);
      ctx.lineTo(px + pw * 0.88 + shift, py + ph * 0.85);
      ctx.stroke();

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
      break;
    }

    case 'tsunami_wave': {
      const left = rect.x + 8 * unitScale;
      const right = rect.x + rect.w - 8 * unitScale;
      const bottom = rect.y + rect.h - 18 * unitScale;
      const waterLevel = rect.y + rect.h * 0.48;
      const shoreX = left + (right - left) * 0.8;
      const wSpan = right - left;

      // Water body with shoaling wave crest
      const phase = (elapsedSec * 0.45) % 1;
      const wavePeakX = left + wSpan * (0.12 + phase * 0.7);
      const shoalFactor = clamp01((wavePeakX - left) / (shoreX - left));
      const peakAmp = (8 + 38 * Math.pow(shoalFactor, 1.8)) * unitScale;
      const waveSpread = (36 - 18 * shoalFactor) * unitScale;

      const waterGrad = ctx.createLinearGradient(0, waterLevel - 30 * unitScale, 0, bottom);
      waterGrad.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
      waterGrad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');

      ctx.beginPath();
      ctx.moveTo(left, bottom);
      const steps = 44;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const wx = left + (shoreX - left) * t;
        const dist = (wx - wavePeakX) / Math.max(8, waveSpread);
        const bell = Math.exp(-dist * dist * 1.4) * peakAmp;
        const ripple = Math.sin(wx * 0.08 - elapsedSec * 5) * 2.2 * unitScale;
        const wy = waterLevel - bell + ripple;
        ctx.lineTo(wx, wy);
      }
      ctx.lineTo(shoreX, bottom);
      ctx.closePath();
      ctx.fillStyle = waterGrad;
      ctx.fill();

      // White crest highlight
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.4 * unitScale;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const wx = left + (shoreX - left) * t;
        const dist = (wx - wavePeakX) / Math.max(8, waveSpread);
        const bell = Math.exp(-dist * dist * 1.4) * peakAmp;
        const ripple = Math.sin(wx * 0.08 - elapsedSec * 5) * 2.2 * unitScale;
        const wy = waterLevel - bell + ripple;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // Seabed & coastal land slope
      ctx.beginPath();
      ctx.moveTo(left, bottom);
      ctx.lineTo(left + wSpan * 0.45, bottom - 8 * unitScale);
      ctx.lineTo(shoreX, waterLevel + 2 * unitScale);
      ctx.lineTo(right, waterLevel - 14 * unitScale);
      ctx.lineTo(right, bottom);
      ctx.closePath();
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5 * unitScale;
      ctx.stroke();

      // Tiny coastal house on land
      const houseX = shoreX + (right - shoreX) * 0.45;
      const houseY = waterLevel - 14 * unitScale;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(houseX - 7 * unitScale, houseY - 9 * unitScale, 14 * unitScale, 9 * unitScale);
      ctx.beginPath();
      ctx.moveTo(houseX - 10 * unitScale, houseY - 9 * unitScale);
      ctx.lineTo(houseX, houseY - 17 * unitScale);
      ctx.lineTo(houseX + 10 * unitScale, houseY - 9 * unitScale);
      ctx.closePath();
      ctx.fillStyle = '#fb7185';
      ctx.fill();

      // Seabed fault pulse on deep left
      const pulseR = ((elapsedSec * 18) % 24) * unitScale;
      ctx.beginPath();
      ctx.arc(left + wSpan * 0.14, bottom - 4 * unitScale, pulseR, Math.PI, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 113, 133, ${clamp01(1 - pulseR / (24 * unitScale))})`;
      ctx.lineWidth = 2 * unitScale;
      ctx.stroke();

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'left';
      ctx.fillText('Biển sâu: ~800 km/h (thấp)', left + 4 * unitScale, rect.y + 14 * unitScale);
      ctx.fillStyle = '#fda4af';
      ctx.textAlign = 'right';
      ctx.fillText('Gần bờ: Dâng cao 10–30m!', right - 4 * unitScale, rect.y + 14 * unitScale);
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'left';
      ctx.fillText('Đứt gãy đáy biển', left + 6 * unitScale, rect.y + rect.h - 4 * unitScale);
      break;
    }

    case 'compound_interest': {
      const padL = 24 * unitScale;
      const padR = 16 * unitScale;
      const padT = 18 * unitScale;
      const padB = 22 * unitScale;
      const px = rect.x + padL;
      const py = rect.y + padT;
      const pw = Math.max(40, rect.w - padL - padR);
      const ph = Math.max(40, rect.h - padT - padB);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = 1.4 * unitScale;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py + ph);
      ctx.lineTo(px + pw, py + ph);
      ctx.stroke();

      const sweep = 0.25 + 0.75 * ((Math.sin(elapsedSec * 1.0 - Math.PI * 0.5) + 1) * 0.5);
      const steps = 32;
      const expY = (t: number) => py + ph * (0.92 - 0.86 * (Math.pow(2.9, t * 2.2) - 1) / (Math.pow(2.9, 2.2) - 1));
      const linY = (t: number) => py + ph * (0.92 - 0.34 * t);

      // Gold area between exponential and linear curves
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * sweep;
        const x = px + pw * t;
        const y = expY(t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const t = (i / steps) * sweep;
        ctx.lineTo(px + pw * t, linY(t));
      }
      ctx.closePath();
      const fillG = ctx.createLinearGradient(px, py, px, py + ph);
      fillG.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
      fillG.addColorStop(1, 'rgba(52, 211, 153, 0.08)');
      ctx.fillStyle = fillG;
      ctx.fill();

      // Simple interest dashed line
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2 * unitScale;
      ctx.setLineDash([5 * unitScale, 4 * unitScale]);
      ctx.beginPath();
      ctx.moveTo(px, linY(0));
      ctx.lineTo(px + pw * sweep, linY(sweep));
      ctx.stroke();
      ctx.setLineDash([]);

      // Compound interest exponential curve
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.2 * unitScale;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * sweep;
        const x = px + pw * t;
        const y = expY(t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Active dots at frontier
      const fx = px + pw * sweep;
      ctx.beginPath();
      ctx.arc(fx, expY(sweep), 5 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(fx, linY(sweep), 4 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();

      ctx.font = `800 ${Math.round(10.5 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'left';
      ctx.fillText('Lãi kép (Lãi sinh lãi)', px + 8 * unitScale, py + 12 * unitScale);
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'right';
      ctx.fillText('Lãi đơn', px + pw - 4 * unitScale, linY(0.85) + 14 * unitScale);
      ctx.textAlign = 'center';
      ctx.fillText('Thời gian (Năm)', px + pw * 0.5, py + ph + 14 * unitScale);
      break;
    }

    case 'inflation_erosion': {
      const padL = 18 * unitScale;
      const padR = 18 * unitScale;
      const barBaseY = rect.y + rect.h - 28 * unitScale;
      const maxBarH = rect.h * 0.56;
      const eras = [
        { label: 'Năm 1', power: 1.0, price: '100k' },
        { label: 'Năm 5', power: 0.78, price: '128k' },
        { label: 'Năm 10', power: 0.61, price: '163k' },
        { label: 'Năm 20', power: 0.37, price: '265k' },
      ];
      const slotW = (rect.w - padL - padR) / eras.length;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.2);

      // Rising price trend line behind bars
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.4 * unitScale;
      ctx.beginPath();
      eras.forEach((e, i) => {
        const ex = rect.x + padL + slotW * i + slotW * 0.5;
        const ey = barBaseY - maxBarH * (0.22 + (1 - e.power) * 1.15);
        if (i === 0) ctx.moveTo(ex, ey);
        else ctx.lineTo(ex, ey);
      });
      ctx.stroke();

      eras.forEach((era, i) => {
        const bw = Math.min(slotW * 0.52, 34 * unitScale);
        const bx = rect.x + padL + slotW * i + (slotW - bw) * 0.5;
        const bh = maxBarH * era.power * (i === eras.length - 1 ? 0.92 + 0.08 * pulse : 1);
        const by = barBaseY - bh;

        const g = ctx.createLinearGradient(bx, by, bx, barBaseY);
        g.addColorStop(0, i === 0 ? '#34d399' : i < 2 ? '#38bdf8' : '#fbbf24');
        g.addColorStop(1, 'rgba(30, 41, 59, 0.5)');
        roundRectPath(ctx, bx, by, bw, bh, 5 * unitScale);
        ctx.fillStyle = g;
        ctx.fill();

        ctx.font = `800 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(era.power * 100)}%`, bx + bw * 0.5, by - 5 * unitScale);

        ctx.font = `600 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(era.label, bx + bw * 0.5, barBaseY + 13 * unitScale);
      });

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'left';
      ctx.fillText('Sức mua 100k giảm dần', rect.x + 12 * unitScale, rect.y + 12 * unitScale);
      ctx.fillStyle = '#fb7185';
      ctx.textAlign = 'right';
      ctx.fillText('Giá cả tăng ↑', rect.x + rect.w - 12 * unitScale, rect.y + 12 * unitScale);
      break;
    }

    case 'earthquake_fault': {
      const surfaceY = rect.y + rect.h * 0.3;
      const bottomY = rect.y + rect.h - 18 * unitScale;
      const shake = Math.sin(elapsedSec * 22) * 1.8 * unitScale;
      const hypoX = cx - rect.w * 0.04;
      const hypoY = rect.y + rect.h * 0.66;

      // Left tectonic block
      ctx.beginPath();
      ctx.moveTo(rect.x + 10 * unitScale, surfaceY + shake * 0.5);
      ctx.lineTo(cx + rect.w * 0.08, surfaceY);
      ctx.lineTo(cx - rect.w * 0.14, bottomY);
      ctx.lineTo(rect.x + 10 * unitScale, bottomY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(71, 85, 105, 0.85)';
      ctx.fill();

      // Right tectonic block (sliding up/down)
      const slip = Math.sin(elapsedSec * 2.5) * 4 * unitScale;
      ctx.beginPath();
      ctx.moveTo(cx + rect.w * 0.08, surfaceY - 5 * unitScale + slip);
      ctx.lineTo(rect.x + rect.w - 10 * unitScale, surfaceY - 5 * unitScale + slip);
      ctx.lineTo(rect.x + rect.w - 10 * unitScale, bottomY);
      ctx.lineTo(cx - rect.w * 0.14, bottomY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(51, 65, 85, 0.92)';
      ctx.fill();

      // Diagonal fault line
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.6 * unitScale;
      ctx.beginPath();
      ctx.moveTo(cx + rect.w * 0.08, surfaceY - 6 * unitScale);
      ctx.lineTo(cx - rect.w * 0.14, bottomY);
      ctx.stroke();

      // Concentric seismic P/S waves radiating from hypocenter
      for (let i = 0; i < 3; i++) {
        const waveP = (elapsedSec * 0.8 + i / 3) % 1;
        const r = (10 + waveP * Math.min(rect.w, rect.h) * 0.45);
        ctx.beginPath();
        ctx.arc(hypoX, hypoY, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - waveP) * 0.85})`;
        ctx.lineWidth = 2 * unitScale;
        ctx.stroke();
      }

      // Hypocenter core
      ctx.beginPath();
      ctx.arc(hypoX, hypoY, 6 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();

      // Epicenter pin on surface
      ctx.beginPath();
      ctx.arc(hypoX, surfaceY, 4.5 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'center';
      ctx.fillText('Chấn tâm (Mặt đất rung)', hypoX, surfaceY - 12 * unitScale);
      ctx.fillStyle = '#fda4af';
      ctx.textAlign = 'left';
      ctx.fillText('Tâm chấn (Đứt gãy)', hypoX + 12 * unitScale, hypoY + 4 * unitScale);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Mảng A', rect.x + 16 * unitScale, bottomY - 8 * unitScale);
      ctx.textAlign = 'right';
      ctx.fillText('Mảng B', rect.x + rect.w - 16 * unitScale, bottomY - 8 * unitScale);
      break;
    }

    case 'volcano_eruption': {
      const baseY = rect.y + rect.h - 20 * unitScale;
      const peakY = rect.y + rect.h * 0.32;
      const craterW = 20 * unitScale;
      const coneHalfW = Math.min(rect.w * 0.36, 110 * unitScale);

      // Ash plume rising from crater
      for (let i = 0; i < 5; i++) {
        const p = (elapsedSec * 0.55 + i * 0.2) % 1;
        const puffX = cx + Math.sin(elapsedSec * 2 + i) * 10 * unitScale * p;
        const puffY = peakY - p * (rect.h * 0.28);
        const puffR = (9 + p * 18) * unitScale;
        ctx.beginPath();
        ctx.arc(puffX, puffY, puffR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(148, 163, 184, ${(1 - p) * 0.45})`;
        ctx.fill();
      }

      // Volcano cone silhouette
      ctx.beginPath();
      ctx.moveTo(cx - coneHalfW, baseY);
      ctx.lineTo(cx - craterW * 0.5, peakY);
      ctx.lineTo(cx + craterW * 0.5, peakY);
      ctx.lineTo(cx + coneHalfW, baseY);
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4 * unitScale;
      ctx.stroke();

      // Magma conduit + glowing chamber
      const magGrad = ctx.createLinearGradient(cx, peakY, cx, baseY);
      magGrad.addColorStop(0, '#fde047');
      magGrad.addColorStop(0.5, '#f97316');
      magGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = magGrad;
      ctx.fillRect(cx - 5 * unitScale, peakY, 10 * unitScale, baseY - peakY - 4 * unitScale);

      const pulse = 1 + 0.08 * Math.sin(elapsedSec * 4.5);
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 2 * unitScale, 36 * unitScale * pulse, 13 * unitScale * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();

      // Animated lava sparks arcing out
      for (let i = 0; i < 6; i++) {
        const t = (elapsedSec * 0.9 + i * 0.17) % 1;
        const dir = i % 2 === 0 ? -1 : 1;
        const sx = cx + dir * t * (28 + (i % 3) * 14) * unitScale;
        const sy = peakY - Math.sin(t * Math.PI) * 26 * unitScale + t * 20 * unitScale;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2 * unitScale * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
      }

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'left';
      ctx.fillText('Tro bụi & khí', cx + 22 * unitScale, peakY - 12 * unitScale);
      ctx.fillStyle = '#fdba74';
      ctx.textAlign = 'right';
      ctx.fillText('Dung nham', cx - 18 * unitScale, peakY + 18 * unitScale);
      ctx.fillStyle = '#fca5a5';
      ctx.textAlign = 'center';
      ctx.fillText('Buồng Magma áp suất cao', cx, rect.y + rect.h - 4 * unitScale);
      break;
    }

    case 'water_cycle': {
      const groundY = rect.y + rect.h - 24 * unitScale;
      const seaRight = rect.x + rect.w * 0.46;

      // Sun top-left
      const sunX = rect.x + 28 * unitScale;
      const sunY = rect.y + 24 * unitScale;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 13 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();

      // Ocean bottom-left
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(rect.x + 8 * unitScale, groundY - 8 * unitScale, seaRight - rect.x - 8 * unitScale, 20 * unitScale);

      // Mountain right
      const mtnPeakX = rect.x + rect.w * 0.82;
      const mtnPeakY = rect.y + rect.h * 0.44;
      ctx.beginPath();
      ctx.moveTo(seaRight - 4 * unitScale, groundY + 12 * unitScale);
      ctx.lineTo(mtnPeakX, mtnPeakY);
      ctx.lineTo(rect.x + rect.w - 8 * unitScale, groundY + 12 * unitScale);
      ctx.closePath();
      ctx.fillStyle = '#475569';
      ctx.fill();

      // Cloud top-right
      const cloudX = rect.x + rect.w * 0.68;
      const cloudY = rect.y + 28 * unitScale;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cloudX - 16 * unitScale, cloudY + 3 * unitScale, 12 * unitScale, 0, Math.PI * 2);
      ctx.arc(cloudX, cloudY - 2 * unitScale, 15 * unitScale, 0, Math.PI * 2);
      ctx.arc(cloudX + 16 * unitScale, cloudY + 3 * unitScale, 11 * unitScale, 0, Math.PI * 2);
      ctx.fill();

      // 1. Evaporation rising wavy lines
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2 * unitScale;
      for (let i = 0; i < 3; i++) {
        const vx = rect.x + rect.w * (0.18 + i * 0.09);
        const offset = (elapsedSec * 22 + i * 8) % 24;
        const vy = groundY - 14 * unitScale - offset * unitScale;
        ctx.beginPath();
        ctx.moveTo(vx, vy + 10 * unitScale);
        ctx.quadraticCurveTo(vx + 4 * unitScale, vy + 5 * unitScale, vx, vy);
        ctx.stroke();
      }

      // 3. Rain drops from cloud to mountain
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 * unitScale;
      for (let i = 0; i < 4; i++) {
        const dropP = (elapsedSec * 1.4 + i * 0.25) % 1;
        const rx = cloudX - 14 * unitScale + i * 10 * unitScale;
        const ry = cloudY + 14 * unitScale + dropP * (mtnPeakY - cloudY);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 2 * unitScale, ry + 7 * unitScale);
        ctx.stroke();
      }

      // 4. River runoff back to sea
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4 * unitScale;
      ctx.beginPath();
      ctx.moveTo(mtnPeakX - 10 * unitScale, mtnPeakY + 18 * unitScale);
      ctx.lineTo(seaRight - 2 * unitScale, groundY - 2 * unitScale);
      ctx.stroke();

      ctx.font = `700 ${Math.round(9.8 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'left';
      ctx.fillText('1. Bốc hơi ↑', rect.x + 14 * unitScale, groundY - 28 * unitScale);
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText('2. Ngưng tụ', cloudX, cloudY - 16 * unitScale);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('3. Mưa ↓', cloudX - 12 * unitScale, mtnPeakY - 4 * unitScale);
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'right';
      ctx.fillText('4. Chảy về biển', rect.x + rect.w - 10 * unitScale, rect.y + rect.h - 4 * unitScale);
      break;
    }

    case 'lightning_storm': {
      const cloudY = rect.y + rect.h * 0.28;
      const groundY = rect.y + rect.h - 22 * unitScale;
      const flashCycle = (elapsedSec * 1.35) % 1;
      const isStrike = flashCycle > 0.62 && flashCycle < 0.86;

      // Ground
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, 14 * unitScale);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(rect.x + 8 * unitScale, groundY, rect.w - 16 * unitScale, 3 * unitScale);

      // Storm cloud
      ctx.fillStyle = isStrike ? '#475569' : '#334155';
      ctx.beginPath();
      ctx.arc(cx - 34 * unitScale, cloudY + 4 * unitScale, 20 * unitScale, 0, Math.PI * 2);
      ctx.arc(cx - 8 * unitScale, cloudY - 6 * unitScale, 25 * unitScale, 0, Math.PI * 2);
      ctx.arc(cx + 22 * unitScale, cloudY - 2 * unitScale, 22 * unitScale, 0, Math.PI * 2);
      ctx.arc(cx + 42 * unitScale, cloudY + 6 * unitScale, 16 * unitScale, 0, Math.PI * 2);
      ctx.fill();

      // Charge signs (+ top of cloud, - bottom of cloud, + on ground)
      ctx.font = `900 ${Math.round(12 * unitScale)}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fb7185';
      ctx.fillText('+   +   +', cx, cloudY - 10 * unitScale);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('−   −   −   −', cx, cloudY + 14 * unitScale);
      ctx.fillStyle = '#fb7185';
      ctx.fillText('+     +     +', cx, groundY + 11 * unitScale);

      // Jagged lightning bolt
      ctx.save();
      ctx.globalAlpha = isStrike ? 1 : 0.24;
      ctx.strokeStyle = isStrike ? '#fef08a' : '#38bdf8';
      ctx.lineWidth = (isStrike ? 4 : 1.6) * unitScale;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cloudY + 20 * unitScale);
      ctx.lineTo(cx - 14 * unitScale, cloudY + (groundY - cloudY) * 0.42);
      ctx.lineTo(cx + 10 * unitScale, cloudY + (groundY - cloudY) * 0.54);
      ctx.lineTo(cx - 6 * unitScale, cloudY + (groundY - cloudY) * 0.78);
      ctx.lineTo(cx + 4 * unitScale, groundY);
      ctx.stroke();
      ctx.restore();

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'left';
      ctx.fillText('Phóng điện 30.000°C', cx + 18 * unitScale, (cloudY + groundY) * 0.54);
      break;
    }

    case 'blood_circulation': {
      const rx = Math.min(rect.w * 0.29, 78 * unitScale);
      const upperCy = rect.y + rect.h * 0.32;
      const lowerCy = rect.y + rect.h * 0.72;
      const loopRy = rect.h * 0.19;
      const heartY = rect.y + rect.h * 0.52;

      // Upper pulmonary loop & lower systemic loop
      const drawHalfLoop = (ly: number, isLeft: boolean, color: string) => {
        ctx.beginPath();
        ctx.ellipse(
          cx,
          ly,
          rx,
          loopRy,
          0,
          isLeft ? Math.PI * 0.5 : -Math.PI * 0.5,
          isLeft ? Math.PI * 1.5 : Math.PI * 0.5
        );
        ctx.strokeStyle = color;
        ctx.lineWidth = 3 * unitScale;
        ctx.stroke();
      };
      drawHalfLoop(upperCy, true, '#38bdf8');
      drawHalfLoop(upperCy, false, '#fb7185');
      drawHalfLoop(lowerCy, true, '#fb7185');
      drawHalfLoop(lowerCy, false, '#38bdf8');

      // Animated flowing blood cells
      for (let i = 0; i < 6; i++) {
        const a = (elapsedSec * 1.9 + (i * Math.PI * 2) / 6) % (Math.PI * 2);
        const ux = cx + Math.cos(a) * rx;
        const uy = upperCy + Math.sin(a) * loopRy;
        ctx.beginPath();
        ctx.arc(ux, uy, 4 * unitScale, 0, Math.PI * 2);
        ctx.fillStyle = Math.cos(a) >= 0 ? '#fb7185' : '#38bdf8';
        ctx.fill();

        const lx = cx + Math.cos(-a) * rx;
        const ly = lowerCy + Math.sin(-a) * loopRy;
        ctx.beginPath();
        ctx.arc(lx, ly, 4 * unitScale, 0, Math.PI * 2);
        ctx.fillStyle = Math.cos(-a) <= 0 ? '#fb7185' : '#38bdf8';
        ctx.fill();
      }

      // Pumping Heart at center
      const beat = 1 + 0.14 * Math.pow(Math.max(0, Math.sin(elapsedSec * 5.2)), 4);
      ctx.beginPath();
      ctx.arc(cx, heartY, 13 * unitScale * beat, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.font = `900 ${Math.round(9.5 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TIM', cx, heartY);

      // Organ labels
      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('Phổi (Nhận O₂)', cx, rect.y + 11 * unitScale);
      ctx.fillText('Cơ thể (Dùng O₂)', cx, rect.y + rect.h - 7 * unitScale);
      ctx.fillStyle = '#fda4af';
      ctx.textAlign = 'left';
      ctx.fillText('Giàu O₂', rect.x + 8 * unitScale, lowerCy);
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'right';
      ctx.fillText('Giàu CO₂', rect.x + rect.w - 8 * unitScale, lowerCy);
      break;
    }

    case 'dopamine_loop': {
      const r = Math.min(rect.w * 0.28, rect.h * 0.34);
      const nodes = [
        { angle: -Math.PI * 0.5, label: '1. Tín hiệu', color: '#38bdf8' },
        { angle: 0, label: '2. Khao khát', color: '#a78bfa' },
        { angle: Math.PI * 0.5, label: '3. Hành động', color: '#34d399' },
        { angle: Math.PI, label: '4. Dopamine', color: '#fbbf24' },
      ];

      // Ring path
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 3 * unitScale;
      ctx.stroke();

      // Orbiting neural impulse packet
      const orbAngle = elapsedSec * 1.65 - Math.PI * 0.5;
      const ox = cx + Math.cos(orbAngle) * r;
      const oy = cy + Math.sin(orbAngle) * r;
      ctx.beginPath();
      ctx.arc(ox, oy, 7 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();

      // 4 Stage Nodes
      nodes.forEach((n) => {
        const nx = cx + Math.cos(n.angle) * r;
        const ny = cy + Math.sin(n.angle) * r;
        ctx.beginPath();
        ctx.arc(nx, ny, 9 * unitScale, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = n.color;
        ctx.lineWidth = 2.6 * unitScale;
        ctx.stroke();

        ctx.font = `800 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
        ctx.fillStyle = n.color;
        ctx.textAlign = Math.abs(Math.cos(n.angle)) < 0.2 ? 'center' : Math.cos(n.angle) > 0 ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        const lx = nx + Math.cos(n.angle) * 14 * unitScale;
        const ly = ny + Math.sin(n.angle) * 16 * unitScale;
        ctx.fillText(n.label, lx, ly);
      });

      // Mini dopamine pulse wave in center
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2 * unitScale;
      ctx.beginPath();
      const waveW = r * 0.85;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const wx = cx - waveW * 0.5 + waveW * t;
        const spike = Math.exp(-Math.pow((t - 0.5) * 6, 2)) * 12 * unitScale * (0.6 + 0.4 * Math.sin(elapsedSec * 4));
        const wy = cy + 4 * unitScale - spike;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      break;
    }

    case 'aerodynamics_lift': {
      const wingL = cx - rect.w * 0.24;
      const wingR = cx + rect.w * 0.28;
      const wingY = cy + 6 * unitScale;

      // Animated airflow streamlines above (faster) & below (slower)
      for (let s = 0; s < 3; s++) {
        const isTop = s < 2;
        const yOff = isTop ? (-26 - s * 14) * unitScale : 24 * unitScale;
        const speed = isTop ? 1.5 : 0.85;
        ctx.strokeStyle = isTop ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.6 * unitScale;
        ctx.beginPath();
        ctx.moveTo(rect.x + 12 * unitScale, wingY + yOff * 0.65);
        ctx.quadraticCurveTo(cx, wingY + yOff * (isTop ? 1.35 : 0.9), rect.x + rect.w - 12 * unitScale, wingY + yOff * 0.7);
        ctx.stroke();

        // Moving air particle along streamline
        const p = (elapsedSec * speed + s * 0.33) % 1;
        const ax = rect.x + 12 * unitScale + (rect.w - 24 * unitScale) * p;
        const arch = Math.sin(p * Math.PI) * (isTop ? -14 : 6) * unitScale;
        const ay = wingY + yOff * 0.7 + arch;
        ctx.beginPath();
        ctx.arc(ax, ay, 3.6 * unitScale, 0, Math.PI * 2);
        ctx.fillStyle = isTop ? '#38bdf8' : '#fbbf24';
        ctx.fill();
      }

      // Airfoil wing cross-section (cambered top, flatter bottom)
      ctx.beginPath();
      ctx.moveTo(wingL, wingY);
      ctx.bezierCurveTo(wingL + 10 * unitScale, wingY - 24 * unitScale, cx + 10 * unitScale, wingY - 18 * unitScale, wingR, wingY + 2 * unitScale);
      ctx.quadraticCurveTo(cx, wingY + 7 * unitScale, wingL, wingY);
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6 * unitScale;
      ctx.stroke();

      // Animated upward Lift vector arrow
      const liftPulse = 0.88 + 0.12 * Math.sin(elapsedSec * 4);
      const arrowH = 38 * unitScale * liftPulse;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3.2 * unitScale;
      ctx.beginPath();
      ctx.moveTo(cx, wingY - 6 * unitScale);
      ctx.lineTo(cx, wingY - 6 * unitScale - arrowH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 6 * unitScale, wingY - arrowH + 2 * unitScale);
      ctx.lineTo(cx, wingY - 6 * unitScale - arrowH);
      ctx.lineTo(cx + 6 * unitScale, wingY - arrowH + 2 * unitScale);
      ctx.stroke();

      ctx.font = `700 ${Math.round(10 * unitScale)}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'left';
      ctx.fillText('Lực nâng (Lift) ↑', cx + 10 * unitScale, wingY - arrowH);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('Nhanh · Áp suất thấp', rect.x + 12 * unitScale, rect.y + 14 * unitScale);
      ctx.fillStyle = '#fde68a';
      ctx.fillText('Chậm · Áp suất cao', rect.x + 12 * unitScale, rect.y + rect.h - 6 * unitScale);
      break;
    }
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
  const accent = diagram.accent ?? (diagram.type === 'stat' || diagram.type === 'ledger' ? '#fbbf24' : '#38bdf8');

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
    case 'ledger':
      drawLedgerDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'gauge':
      drawGaugeDiagram(ctx, diagram, contentRect, animP, unitScale);
      break;
    case 'timeline':
      drawTimelineDiagram(ctx, diagram, contentRect, elapsedSec, animP, unitScale);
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
