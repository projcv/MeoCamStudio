/**
 * Pure Canvas2D Headwear & Hair Drawing (P1-3)
 * Covers all 25 headwear IDs across all 4 views, including original Méo Cam orange cat-ear cap.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { PUPPET_TOKENS } from '../tokens';
import type { PuppetCanvasContext, PuppetSpec, View } from '../types';
import type { HeadMetricsPx } from './head';

export function drawHeadwear(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  view: View,
  hm: HeadMetricsPx
): void {
  const hw = spec.headwear;
  if (hw === 'none') return;

  const { rx, ry } = hm;
  const isBack = view === 'back';
  const isSide = view === 'side';
  const is3Q = view === 'three_quarter';
  const shiftX = isSide ? rx * 0.14 : is3Q ? rx * 0.08 : 0;

  ctx.save();
  ctx.translate(hm.cx, hm.cy);
  ctx.rotate(hm.tiltRad);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = PUPPET_TOKENS.outlineWidthPx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (hw === 'wool_cap_cat' || hw === 'beanie') {
    const capColor = hw === 'wool_cap_cat' ? '#ff7a1a' : spec.palette.main;
    const ribColor = hw === 'wool_cap_cat' ? '#ea580c' : spec.palette.accent;

    // Original Méo Cam pointed cat ears on cap
    if (hw === 'wool_cap_cat' || spec.catFeatures.ears === 'in_headwear') {
      const earPositions = isSide
        ? [shiftX - rx * 0.16, shiftX + rx * 0.16]
        : [-rx * 0.52 + shiftX * 0.4, rx * 0.52 + shiftX * 0.4];
      for (const ex of earPositions) {
        const tilt = ex < 0 ? -0.22 : 0.22;
        ctx.save();
        ctx.translate(ex, -ry * 0.98);
        ctx.rotate(tilt);
        ctx.fillStyle = capColor;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.24, ry * 0.22);
        ctx.lineTo(0, -ry * 0.42);
        ctx.lineTo(rx * 0.24, ry * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner pink cat ear triangle (visible from front/3Q)
        if (!isBack) {
          ctx.fillStyle = '#fca5a5';
          ctx.beginPath();
          ctx.moveTo(-rx * 0.11, ry * 0.1);
          ctx.lineTo(0, -ry * 0.22);
          ctx.lineTo(rx * 0.11, ry * 0.1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Knit cap dome sitting cleanly on upper crown (above eyebrows)
    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.5, rx * 0.96, ry * 0.66, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(rx * 0.96, -ry * 0.44);
    ctx.quadraticCurveTo(0, -ry * (isBack ? 0.34 : 0.58), -rx * 0.96, -ry * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed cuff band
    ctx.fillStyle = ribColor;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.5, rx * 0.99, ry * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hw === 'khan_dong') {
    // Traditional Vietnamese scholar/elder wrapped turban (khăn đóng) above forehead
    const wrapColor = spec.palette.secondary;
    ctx.fillStyle = wrapColor;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.56, rx * 0.98, ry * 0.54, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(rx * 0.98, -ry * 0.44);
    ctx.quadraticCurveTo(0, -ry * 0.56, -rx * 0.98, -ry * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered folds across crown
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.9, -ry * 0.64);
    ctx.quadraticCurveTo(0, -ry * 0.5, rx * 0.9, -ry * 0.64);
    ctx.moveTo(-rx * 0.82, -ry * 0.8);
    ctx.quadraticCurveTo(0, -ry * 0.66, rx * 0.82, -ry * 0.8);
    ctx.stroke();
    if (!isBack) {
      // Iconic front V fold of khăn đóng
      ctx.beginPath();
      ctx.moveTo(shiftX - rx * 0.32, -ry * 0.72);
      ctx.lineTo(shiftX, -ry * 0.48);
      ctx.lineTo(shiftX + rx * 0.32, -ry * 0.72);
      ctx.stroke();
    }
  } else if (hw === 'non_la' || hw === 'non_cut' || hw === 'straw_sunhat') {
    // Vietnamese conical hat (nón lá) perched cleanly above brows
    const brimW = hw === 'non_cut' ? rx * 1.4 : rx * 1.62;
    const peakH = hw === 'straw_sunhat' ? ry * 1.32 : ry * 1.56;
    ctx.fillStyle = '#e6c88a';
    ctx.beginPath();
    ctx.moveTo(-brimW, -ry * 0.46);
    ctx.lineTo(0, -peakH);
    ctx.lineTo(brimW, -ry * 0.46);
    ctx.quadraticCurveTo(0, -ry * 0.32, -brimW, -ry * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-brimW * 0.65, -ry * 0.78);
    ctx.quadraticCurveTo(0, -ry * 0.66, brimW * 0.65, -ry * 0.78);
    ctx.moveTo(-brimW * 0.35, -ry * 1.1);
    ctx.quadraticCurveTo(0, -ry * 1.0, brimW * 0.35, -ry * 1.1);
    ctx.stroke();
  } else if (hw === 'mu_canh_chuon') {
    // Mandarin winged cap
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.52, rx * 0.96, ry * 0.58, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(rx * 0.96, -ry * 0.22);
    ctx.lineTo(-rx * 0.96, -ry * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Two horizontal dragonfly wings
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(-rx * 1.38, -ry * 0.48, rx * 0.48, ry * 0.14, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(rx * 1.38, -ry * 0.48, rx * 0.48, ry * 0.14, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hw === 'mu_bao_hiem' || hw === 'steel_helmet_war' || hw === 'mu_coi') {
    const fill = hw === 'mu_coi' ? '#4d6b3c' : hw === 'steel_helmet_war' ? '#4b5563' : spec.palette.main;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.46, rx * 1.02, ry * 0.68, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(rx * 1.06, -ry * 0.38);
    ctx.quadraticCurveTo(0, -ry * 0.48, -rx * 1.06, -ry * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (hw === 'mu_bao_hiem' && !isBack) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.beginPath();
      ctx.rect(shiftX - rx * 0.72, -ry * 0.42, rx * 1.44, ry * 0.32);
      ctx.fill();
      ctx.stroke();
    }
  } else if (hw === 'mu_noi') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-rx * 0.42, -ry * 1.12, rx * 0.42, 0, Math.PI * 2);
    ctx.arc(0, -ry * 1.24, rx * 0.48, 0, Math.PI * 2);
    ctx.arc(rx * 0.42, -ry * 1.12, rx * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-rx * 0.78, -ry * 0.96, rx * 1.56, ry * 0.48);
    ctx.strokeRect(-rx * 0.78, -ry * 0.96, rx * 1.56, ry * 0.48);
  } else if (hw === 'hair_bald_wisps') {
    ctx.fillStyle = '#e5e7eb';
    if (isBack) {
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.18, rx * 0.94, ry * 0.55, 0, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
    } else {
      for (const side of [-1, 1]) {
        if (isSide && side > 0) continue;
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.96, -ry * 0.08, rx * 0.2, ry * 0.32, side * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (hw === 'khan_mo_qua' || hw === 'khan_van') {
    ctx.fillStyle = spec.palette.secondary;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.44, rx * 1.0, ry * 0.68, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const hairColor = hw === 'mu_phot' || hw === 'pirate_tricorn' ? spec.palette.secondary : '#1f232c';
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.46, rx * 1.0, ry * 0.68, 0, Math.PI, Math.PI * 2);
    if (isBack) {
      ctx.lineTo(rx * 1.02, ry * 0.38);
      ctx.quadraticCurveTo(0, ry * 0.58, -rx * 1.02, ry * 0.38);
    } else {
      ctx.lineTo(rx * 0.98, -ry * 0.38);
      ctx.quadraticCurveTo(shiftX, -ry * 0.62, -rx * 0.98, -ry * 0.38);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (hw === 'hair_bun' || hw === 'hair_ponytail') {
      const bx = isSide ? -rx * 0.95 : 0;
      ctx.beginPath();
      ctx.arc(bx, -ry * 1.08, rx * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hw === 'mu_phot' || hw === 'pirate_tricorn') {
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.46, rx * 1.36, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hw === 'diving_goggles' && !isBack) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(shiftX - rx * 0.34, -ry * 0.58, rx * 0.26, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(shiftX + rx * 0.34, -ry * 0.58, rx * 0.26, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}
