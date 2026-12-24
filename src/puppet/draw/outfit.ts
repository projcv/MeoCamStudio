/**
 * Pure Canvas2D Outfit & Torso Accessory Drawing (P1-3)
 * Renders outfit patterns, collars, sashes, aprons, ties, scarves, and bags cleanly
 * clipped inside the 2D capsule torso silhouette with bold ink lines.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { PUPPET_TOKENS } from '../tokens';
import type { Pose2D, PuppetCanvasContext, PuppetSpec, View } from '../types';
import { traceCapsulePath, type TorsoBoxPx } from './body';

export function drawOutfit(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  _pose: Pose2D,
  view: View,
  box: TorsoBoxPx,
  secondary?: { readonly scarfSwayPx: number; readonly scarfTiltRad: number }
): void {
  const midY = (box.topY + box.bottomY) * 0.5;
  const w = box.halfW;
  const h = box.height;
  const frontShift = view === 'side' ? w * 0.34 : view === 'three_quarter' ? w * 0.18 : 0;
  const isBack = view === 'back';

  ctx.save();
  ctx.translate(box.cx, midY);
  ctx.rotate(box.tiltRad);

  // Clipped interior outfit details
  ctx.save();
  traceCapsulePath(ctx, w, h, spec.bodyType);
  ctx.clip();

  const outfit = spec.outfit;
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = PUPPET_TOKENS.detailStrokeWidthPx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Lower trousers / skirt split band
  if (outfit === 'ao_thun_jeans' || outfit === 'so_mi_quan_tay' || outfit === 'dong_phuc_hoc_sinh' || outfit === 'mechanic_overalls') {
    ctx.fillStyle = spec.palette.secondary;
    ctx.fillRect(-w * 1.2, h * 0.18, w * 2.4, h * 0.4);
    ctx.beginPath();
    ctx.moveTo(-w * 1.2, h * 0.18);
    ctx.lineTo(w * 1.2, h * 0.18);
    ctx.stroke();
  }

  // Host Méo Cam jacket stripes + vest front
  if (outfit === 'vest_scarf_host') {
    // Dark navy vest side panels over vibrant orange shirt core
    ctx.fillStyle = spec.palette.secondary;
    ctx.fillRect(-w * 1.2, -h * 0.52, w * 2.4, h * 1.05);
    // Crisp central orange accent stripe / vest opening
    if (!isBack) {
      ctx.fillStyle = spec.palette.main;
      ctx.fillRect(frontShift - w * 0.34, -h * 0.52, w * 0.68, h * 1.05);
      // Horizontal signature stripes
      ctx.fillStyle = spec.palette.accent;
      ctx.fillRect(-w * 1.2, h * 0.08, w * 2.4, h * 0.09);
      ctx.fillRect(-w * 1.2, h * 0.24, w * 2.4, h * 0.07);
      // Zipper / vest seam
      ctx.beginPath();
      ctx.moveTo(frontShift - w * 0.34, -h * 0.52);
      ctx.lineTo(frontShift - w * 0.34, h * 0.52);
      ctx.moveTo(frontShift + w * 0.34, -h * 0.52);
      ctx.lineTo(frontShift + w * 0.34, h * 0.52);
      ctx.stroke();
    } else {
      // Back accent stripe band
      ctx.fillStyle = spec.palette.accent;
      ctx.fillRect(-w * 1.2, h * 0.08, w * 2.4, h * 0.09);
    }
  } else if (outfit === 'ao_ba_ba' || outfit === 'ao_bong_ra_te' || outfit === 'ao_nau_song') {
    // Traditional peasant button placket + pockets / patches
    if (!isBack) {
      ctx.beginPath();
      ctx.moveTo(frontShift, -h * 0.45);
      ctx.lineTo(frontShift, h * 0.48);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = spec.palette.accent;
        ctx.beginPath();
        ctx.arc(frontShift + 10, -h * 0.28 + i * h * 0.16, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (outfit === 'ao_bong_ra_te') {
        // Worn fabric patches for Lão Hạc
        ctx.fillStyle = spec.palette.secondary;
        ctx.fillRect(frontShift - w * 0.62, -h * 0.06, w * 0.42, h * 0.18);
        ctx.strokeRect(frontShift - w * 0.62, -h * 0.06, w * 0.42, h * 0.18);
        ctx.fillStyle = spec.palette.accent;
        ctx.fillRect(frontShift + w * 0.16, h * 0.16, w * 0.34, h * 0.14);
        ctx.strokeRect(frontShift + w * 0.16, h * 0.16, w * 0.34, h * 0.14);
      }
    }
  } else if (outfit === 'ao_the_khan' || outfit === 'ao_thay_do_dai_den' || outfit === 'ao_dai_nu' || outfit === 'ao_gam_thuong_nhan' || outfit === 'ao_bao_quan') {
    // Scholar / traditional long tunic diagonal flap + gold collar trim
    ctx.fillStyle = spec.palette.accent;
    ctx.fillRect(-w * 1.2, -h * 0.5, w * 2.4, h * 0.12);
    if (!isBack) {
      ctx.beginPath();
      ctx.moveTo(frontShift - w * 0.25, -h * 0.42);
      ctx.lineTo(frontShift + w * 0.45, -h * 0.12);
      ctx.lineTo(frontShift + w * 0.45, h * 0.48);
      ctx.stroke();
      if (outfit === 'ao_bao_quan') {
        // Mandarin rank badge
        ctx.fillStyle = spec.palette.accent;
        ctx.fillRect(frontShift - w * 0.28, -h * 0.18, w * 0.56, h * 0.26);
        ctx.strokeRect(frontShift - w * 0.28, -h * 0.18, w * 0.56, h * 0.26);
      }
    }
    // Sash / belt
    ctx.fillStyle = spec.palette.secondary;
    ctx.fillRect(-w * 1.2, h * 0.12, w * 2.4, h * 0.1);
    ctx.strokeRect(-w * 1.2, h * 0.12, w * 2.4, h * 0.1);
  } else if (outfit === 'vest_com_le' || outfit === 'so_mi_quan_tay') {
    if (!isBack) {
      // Shirt V + tie
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(frontShift - w * 0.32, -h * 0.48);
      ctx.lineTo(frontShift + w * 0.32, -h * 0.48);
      ctx.lineTo(frontShift, -h * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.palette.accent;
      ctx.beginPath();
      ctx.moveTo(frontShift, -h * 0.4);
      ctx.lineTo(frontShift + 10, -h * 0.06);
      ctx.lineTo(frontShift, h * 0.08);
      ctx.lineTo(frontShift - 10, -h * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (outfit === 'blouse_bac_si') {
    if (!isBack) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(frontShift, -h * 0.46);
      ctx.lineTo(frontShift, h * 0.5);
      ctx.stroke();
      // Stethoscope loop
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(frontShift, -h * 0.34, w * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  } else if (outfit === 'tap_de_dau_bep') {
    if (!isBack) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(frontShift - w * 0.52, -h * 0.18, w * 1.04, h * 0.68);
      ctx.strokeRect(frontShift - w * 0.52, -h * 0.18, w * 1.04, h * 0.68);
    }
  } else if (outfit === 'ao_khoac_shipper') {
    ctx.fillStyle = '#e2f564';
    ctx.fillRect(-w * 1.2, h * 0.02, w * 2.4, h * 0.09);
    ctx.strokeRect(-w * 1.2, h * 0.02, w * 2.4, h * 0.09);
  } else if (outfit === 'giap_linh' || outfit === 'military_uniform') {
    ctx.fillStyle = spec.palette.secondary;
    ctx.fillRect(-w * 1.2, h * 0.1, w * 2.4, h * 0.11);
    ctx.strokeRect(-w * 1.2, h * 0.1, w * 2.4, h * 0.11);
    if (!isBack) {
      ctx.fillStyle = spec.palette.accent;
      ctx.fillRect(frontShift - 14, h * 0.11, 28, h * 0.09);
      ctx.strokeRect(frontShift - 14, h * 0.11, 28, h * 0.09);
    }
  } else if (outfit === 'prehistoric_fur') {
    ctx.fillStyle = spec.palette.accent;
    ctx.beginPath();
    ctx.moveTo(-w * 1.1, -h * 0.45);
    ctx.lineTo(w * 1.1, h * 0.05);
    ctx.lineTo(w * 1.1, h * 0.25);
    ctx.lineTo(-w * 1.1, -h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Clean minimalist collar ring + waist accent for all other outfits
    ctx.fillStyle = spec.palette.accent;
    ctx.fillRect(-w * 1.2, -h * 0.48, w * 2.4, h * 0.08);
  }

  ctx.restore(); // end clip

  // Re-stroke bold torso outline so interior fills never bleed across outline
  traceCapsulePath(ctx, w, h, spec.bodyType);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = PUPPET_TOKENS.outlineWidthPx;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Exterior torso accessories (scarf, satchel, backpack)
  const hasScarf =
    spec.accessories.includes('scarf_wool') ||
    spec.accessories.includes('scarf_red') ||
    spec.outfit === 'vest_scarf_host';
  if (hasScarf) {
    const scarfColor = spec.accessories.includes('scarf_red') ? '#dc2626' : '#f97316';
    ctx.fillStyle = scarfColor;
    ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    ctx.lineWidth = 7;

    // Hanging scarf tail with closed-form secondary sway
    const tailX = isBack ? w * 0.15 : view === 'side' ? -w * 0.45 : w * 0.34;
    const sway = secondary?.scarfSwayPx ?? 0;
    ctx.beginPath();
    ctx.moveTo(tailX - 18, -h * 0.42);
    ctx.lineTo(tailX + 20, -h * 0.42);
    ctx.lineTo(tailX + 28 + sway, -h * 0.04);
    ctx.lineTo(tailX - 10 + sway, -h * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scarf neck wrap
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.44, w * 0.78, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if ((spec.accessories.includes('backpack') || spec.accessories.includes('satchel')) && (isBack || view === 'side')) {
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    ctx.lineWidth = 7;
    const bx = isBack ? -w * 0.56 : -w * 1.02;
    const bw = isBack ? w * 1.12 : w * 0.42;
    ctx.beginPath();
    ctx.rect(bx, -h * 0.28, bw, h * 0.56);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
