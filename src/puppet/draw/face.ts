/**
 * Pure Canvas2D Face Drawing (P1-3 & P2 integration)
 * Renders eyes, brows, nose, cat whiskers, glasses, beard, all 24 expressions, and all 9 visemes.
 * Back view skips facial features cleanly.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { PUPPET_TOKENS } from '../tokens';
import type { FaceState, PuppetCanvasContext, PuppetSpec, View } from '../types';
import type { HeadMetricsPx } from './head';
import { getExpressionParams, type FaceParams } from '../face/expressions';

export function drawFace(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  face: FaceState,
  view: View,
  hm: HeadMetricsPx
): void {
  if (view === 'back') return;

  const { rx, ry } = hm;
  const isSide = view === 'side';
  const is3Q = view === 'three_quarter';
  const faceShiftX = isSide ? rx * 0.46 : is3Q ? rx * 0.24 : 0;
  const eyeSpreadX = isSide ? rx * 0.12 : is3Q ? rx * 0.3 : rx * 0.34;
  const eyeY = ry * 0.04;
  const mouthY = ry * 0.45;

  const expr = getExpressionParams(face.expression);
  const blink = Math.max(0, Math.min(1, face.blink));
  const eyeOpen = Math.max(0, expr.eyeOpen * (1 - blink));
  const gazeX = Math.max(-1, Math.min(1, face.lookX + (expr.lookBiasX ?? 0))) * rx * 0.075;
  const gazeY = Math.max(-1, Math.min(1, face.lookY + (expr.lookBiasY ?? 0))) * ry * 0.06;

  ctx.save();
  ctx.translate(hm.cx, hm.cy);
  ctx.rotate(hm.tiltRad);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Forehead gloom shadow for shocked / scared / suffering
  if (expr.foreheadShadow) {
    ctx.save();
    ctx.fillStyle = 'rgba(51, 65, 85, 0.28)';
    ctx.beginPath();
    ctx.ellipse(faceShiftX * 0.3, -ry * 0.48, rx * 0.72, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Optional blush / anger flush / dizzy tint
  if (expr.blushAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = expr.blushAlpha;
    ctx.fillStyle = expr.blushColor;
    const cheekYs = eyeY + ry * 0.28;
    const drawCheek = (cx: number) => {
      ctx.beginPath();
      ctx.ellipse(cx, cheekYs, rx * 0.17, ry * 0.095, 0, 0, Math.PI * 2);
      ctx.fill();
      if (expr.blushHatch) {
        ctx.strokeStyle = '#be123c';
        ctx.lineWidth = 3.5;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(cx + k * 10 - 4, cheekYs + 9);
          ctx.lineTo(cx + k * 10 + 4, cheekYs - 9);
          ctx.stroke();
        }
      }
    };
    if (isSide) {
      drawCheek(faceShiftX - rx * 0.12);
    } else {
      drawCheek(faceShiftX - eyeSpreadX * 1.28);
      drawCheek(faceShiftX + eyeSpreadX * 1.28);
    }
    ctx.restore();
  }

  // Beard behind mouth
  const hasLongBeard = spec.accessories.includes('beard_long_white');
  const hasGoatBeard = spec.accessories.includes('beard_goat');
  if (hasLongBeard || hasGoatBeard) {
    ctx.fillStyle = hasLongBeard ? '#f1f5f9' : '#4b5563';
    ctx.lineWidth = 6.5;
    const bLen = hasLongBeard ? ry * 0.85 : ry * 0.36;
    const bW = hasLongBeard ? rx * 0.44 : rx * 0.24;
    ctx.beginPath();
    ctx.moveTo(faceShiftX - bW, mouthY + ry * 0.08);
    ctx.quadraticCurveTo(faceShiftX, mouthY + ry * 0.25 + bLen, faceShiftX + bW, mouthY + ry * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes (1 visible in strict side profile, 2 in front/3Q)
  const eyeConfigs = isSide
    ? [{ x: faceShiftX + rx * 0.06, side: 1 as const, scaleX: 0.78 }]
    : [
        { x: faceShiftX - eyeSpreadX, side: -1 as const, scaleX: is3Q ? 0.92 : 1 },
        { x: faceShiftX + eyeSpreadX, side: 1 as const, scaleX: is3Q ? 0.86 : 1 },
      ];

  const baseEyeR = (spec.eyes === 'small_dot' || spec.eyes === 'tiny_wide' ? 14 : 26) * expr.eyeScale;

  for (const ec of eyeConfigs) {
    const ex = ec.x;
    const asymMul = expr.eyeAsym ? (ec.side < 0 ? 0.78 : 1.24) : 1.0;
    const erX = baseEyeR * ec.scaleX * asymMul;
    const erY = baseEyeR * Math.max(0.12, eyeOpen) * asymMul;

    if (expr.eyeMode === 'cool_shades') {
      continue;
    }

    if (expr.eyeMode === 'squeeze_x') {
      // Tightly squeezed > < eyes (crying, suffering)
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
      ctx.beginPath();
      const dir = ec.side < 0 ? 1 : -1;
      ctx.moveTo(ex - dir * erX * 0.75, eyeY - erX * 0.58);
      ctx.lineTo(ex + dir * erX * 0.6, eyeY);
      ctx.lineTo(ex - dir * erX * 0.75, eyeY + erX * 0.58);
      ctx.stroke();
    } else if (expr.eyeMode === 'heart') {
      ctx.fillStyle = '#ef4444';
      ctx.lineWidth = 5;
      const hs = erX * 1.02;
      ctx.beginPath();
      ctx.moveTo(ex, eyeY + hs * 0.72);
      ctx.bezierCurveTo(ex - hs * 1.32, eyeY - hs * 0.1, ex - hs * 0.62, eyeY - hs * 1.02, ex, eyeY - hs * 0.3);
      ctx.bezierCurveTo(ex + hs * 0.62, eyeY - hs * 1.02, ex + hs * 1.32, eyeY - hs * 0.1, ex, eyeY + hs * 0.72);
      ctx.fill();
      ctx.stroke();
    } else if (expr.eyeMode === 'spiral') {
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4.2; a += 0.32) {
        const sr = (a / (Math.PI * 4.2)) * erX;
        const px = ex + Math.cos(a) * sr;
        const py = eyeY + Math.sin(a) * sr;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (expr.eyeMode === 'target_lock') {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erX * 1.15, erX * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ex + gazeX, eyeY + gazeY, erX * 0.65, 0, Math.PI * 2);
      ctx.moveTo(ex + gazeX - erX * 0.95, eyeY + gazeY);
      ctx.lineTo(ex + gazeX + erX * 0.95, eyeY + gazeY);
      ctx.moveTo(ex + gazeX, eyeY + gazeY - erX * 0.95);
      ctx.lineTo(ex + gazeX, eyeY + gazeY + erX * 0.95);
      ctx.stroke();
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    } else if (expr.eyeMode === 'happy_arc' || eyeOpen <= 0.18) {
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      if (expr.eyeMode === 'happy_arc') {
        ctx.arc(ex, eyeY + 8, erX * 0.88, Math.PI * 1.1, Math.PI * 1.9);
      } else {
        // Drooping sleepy / blinked shut line
        ctx.moveTo(ex - erX * 0.88, eyeY + 2);
        ctx.quadraticCurveTo(ex, eyeY + 12, ex + erX * 0.88, eyeY + 2);
      }
      ctx.stroke();
    } else {
      // Sclera + ink outline
      ctx.fillStyle = expr.eyeMode === 'fire' ? '#fef08a' : '#ffffff';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erX, erY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupil + bright catchlight
      const pR = erX * (expr.pupilScale * 0.46);
      ctx.fillStyle = expr.eyeMode === 'fire' ? '#ea580c' : PUPPET_TOKENS.inkColor;
      ctx.beginPath();
      ctx.arc(ex + gazeX, eyeY + gazeY, Math.max(4, Math.min(erY * 0.82, pR)), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + gazeX - pR * 0.35, eyeY + gazeY - pR * 0.35, Math.max(2.5, pR * 0.3), 0, Math.PI * 2);
      ctx.fill();

      // Eyelid cutoff for half_lid / droopy / sleepy / smug / suspicious / tired
      if (expr.lidCover > 0 || spec.eyes === 'half_lid' || spec.eyes === 'droopy') {
        const lid = Math.max(expr.lidCover, spec.eyes === 'half_lid' || spec.eyes === 'droopy' ? 0.28 : 0);
        ctx.fillStyle = spec.palette.skin;
        ctx.beginPath();
        ctx.rect(ex - erX - 4, eyeY - erY - 4, erX * 2 + 8, erY * 2 * lid);
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(ex - erX, eyeY - erY + erY * 2 * lid);
        ctx.lineTo(ex + erX, eyeY - erY + erY * 2 * lid);
        ctx.stroke();
      }
    }

    // Dark tired under-eye bags
    if (expr.eyeBags) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(ex, eyeY + erX * 0.38, erX * 0.82, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    }

    // Tears for crying
    if (expr.tearStreams) {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + erX + 28, 11, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    }
  }

  // Cool sunglasses overlay
  if (expr.eyeMode === 'cool_shades') {
    ctx.fillStyle = '#111827';
    ctx.lineWidth = 6;
    if (isSide) {
      ctx.fillRect(faceShiftX - rx * 0.16, eyeY - 24, rx * 0.46, 42);
      ctx.strokeRect(faceShiftX - rx * 0.16, eyeY - 24, rx * 0.46, 42);
    } else {
      const gW = rx * 0.56;
      ctx.fillRect(faceShiftX - eyeSpreadX - gW * 0.5, eyeY - 24, gW, 44);
      ctx.strokeRect(faceShiftX - eyeSpreadX - gW * 0.5, eyeY - 24, gW, 44);
      ctx.fillRect(faceShiftX + eyeSpreadX - gW * 0.5, eyeY - 24, gW, 44);
      ctx.strokeRect(faceShiftX + eyeSpreadX - gW * 0.5, eyeY - 24, gW, 44);
      // Glint stripe across lenses
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(faceShiftX - eyeSpreadX - gW * 0.25, eyeY + 12);
      ctx.lineTo(faceShiftX - eyeSpreadX + gW * 0.1, eyeY - 16);
      ctx.moveTo(faceShiftX + eyeSpreadX - gW * 0.25, eyeY + 12);
      ctx.lineTo(faceShiftX + eyeSpreadX + gW * 0.1, eyeY - 16);
      ctx.stroke();
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(faceShiftX - eyeSpreadX + gW * 0.5, eyeY - 6);
      ctx.lineTo(faceShiftX + eyeSpreadX - gW * 0.5, eyeY - 6);
      ctx.stroke();
    }
  }

  // Eyebrows
  if (spec.brows !== 'none') {
    const browThickness = spec.brows === 'bushy_elder' ? 12 : spec.brows === 'thick_flat' ? 9 : 6.5;
    ctx.lineWidth = browThickness;
    ctx.strokeStyle = spec.brows === 'bushy_elder' ? '#d1d5db' : PUPPET_TOKENS.inkColor;
    for (const ec of eyeConfigs) {
      const bx = ec.x;
      const asymY = expr.browAsym ? (ec.side > 0 ? -16 : 8) : 0;
      const by = eyeY - baseEyeR * 1.42 + expr.browOffsetY * ry * 0.18 + asymY;
      const tilt = expr.browAsym ? expr.browTilt * (ec.side > 0 ? -0.5 : 0.7) : -expr.browTilt * ec.side;
      const bw = 27 * ec.scaleX;
      ctx.beginPath();
      ctx.moveTo(bx - bw, by - tilt * 18);
      ctx.quadraticCurveTo(bx, by - expr.browArch * 17, bx + bw, by + tilt * 18);
      ctx.stroke();
    }
    ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  }

  // Sweat drop accent (scared, embarrassed, suffering)
  if (expr.sweatDrop) {
    const sx = faceShiftX + rx * 0.58;
    const sy = eyeY - ry * 0.28;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 24);
    ctx.quadraticCurveTo(sx + 16, sy + 4, sx, sy + 16);
    ctx.quadraticCurveTo(sx - 16, sy + 4, sx, sy - 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  }

  // Cartoon anger cross-vein on temple (angry)
  if (expr.angerVein) {
    const vx = faceShiftX + rx * 0.54;
    const vy = eyeY - ry * 0.42;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(vx - 14, vy - 4);
    ctx.quadraticCurveTo(vx - 4, vy - 4, vx - 4, vy - 14);
    ctx.moveTo(vx + 14, vy - 4);
    ctx.quadraticCurveTo(vx + 4, vy - 4, vx + 4, vy - 14);
    ctx.moveTo(vx - 14, vy + 6);
    ctx.quadraticCurveTo(vx - 4, vy + 6, vx - 4, vy + 16);
    ctx.moveTo(vx + 14, vy + 6);
    ctx.quadraticCurveTo(vx + 4, vy + 6, vx + 4, vy + 16);
    ctx.stroke();
    ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  }

  // Glasses accessory (Ông Giáo)
  if (spec.accessories.includes('glasses_round') || spec.accessories.includes('glasses_square')) {
    const round = spec.accessories.includes('glasses_round');
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#1f2937';
    for (const ec of eyeConfigs) {
      ctx.beginPath();
      if (round) {
        ctx.ellipse(ec.x, eyeY, 34 * ec.scaleX, 32, 0, 0, Math.PI * 2);
      } else {
        ctx.rect(ec.x - 34 * ec.scaleX, eyeY - 26, 68 * ec.scaleX, 52);
      }
      ctx.stroke();
    }
    if (!isSide) {
      ctx.beginPath();
      ctx.moveTo(faceShiftX - eyeSpreadX + 32, eyeY);
      ctx.lineTo(faceShiftX + eyeSpreadX - 32, eyeY);
      ctx.stroke();
    }
  }

  // Original Méo Cam cat nose + whiskers
  if (spec.catFeatures.whiskers) {
    ctx.fillStyle = '#fb7185';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(faceShiftX - 10, eyeY + ry * 0.2);
    ctx.lineTo(faceShiftX + 10, eyeY + ry * 0.2);
    ctx.lineTo(faceShiftX, eyeY + ry * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 5;
    const whiskerSides = isSide ? [-1] : [-1, 1];
    for (const ws of whiskerSides) {
      for (let i = -1; i <= 1; i++) {
        const sx = faceShiftX + ws * rx * 0.44;
        const sy = eyeY + ry * 0.28 + i * 14;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + ws * rx * 0.38, sy + i * 9);
        ctx.stroke();
      }
    }
  }

  // Mustache
  if (spec.accessories.includes('mustache')) {
    ctx.fillStyle = '#374151';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(faceShiftX - 16, mouthY - 12, 20, 9, -0.2, 0, Math.PI * 2);
    ctx.ellipse(faceShiftX + 16, mouthY - 12, 20, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mouth driven by Viseme (9 visemes) + Expression style
  drawMouth(ctx, faceShiftX, mouthY, rx, face.viseme, expr, isSide);

  // Anger fire brow flames overlay
  if (expr.flameAura) {
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4.5;
    for (const ec of eyeConfigs) {
      ctx.beginPath();
      ctx.moveTo(ec.x - 18, eyeY - 36);
      ctx.quadraticCurveTo(ec.x, eyeY - 88, ec.x + 18, eyeY - 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawMouth(
  ctx: PuppetCanvasContext,
  mx: number,
  my: number,
  rx: number,
  viseme: FaceState['viseme'],
  expr: FaceParams,
  isSide: boolean
): void {
  const widthScale = isSide ? 0.62 : 1.0;
  const mw = rx * 0.28 * widthScale;

  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = 6.5;

  if (viseme === 'MBP') {
    // Pressed closed lips with distinct corner ticks
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.9, my);
    ctx.lineTo(mx + mw * 0.9, my);
    ctx.moveTo(mx - mw * 0.9, my - 5);
    ctx.lineTo(mx - mw * 0.9, my + 5);
    ctx.moveTo(mx + mw * 0.9, my - 5);
    ctx.lineTo(mx + mw * 0.9, my + 5);
    ctx.stroke();
    return;
  }

  if (viseme !== 'rest') {
    const openMap: Record<string, [number, number]> = {
      AH: [mw * 1.05, 34],
      EH: [mw * 1.18, 22],
      IH: [mw * 1.24, 14],
      OH: [mw * 0.72, 30],
      UW: [mw * 0.42, 20],
      FV: [mw * 0.96, 13],
      LTH: [mw * 1.0, 19],
    };
    const [ow, oh] = openMap[viseme] ?? [mw * 0.85, 20];
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(mx, my + oh * 0.18, ow, oh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (viseme === 'FV' || viseme === 'IH' || viseme === 'EH' || viseme === 'AH') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.rect(mx - ow * 0.68, my - oh * 0.72, ow * 1.36, Math.min(10, oh * 0.5));
      ctx.fill();
    }
    if (viseme === 'LTH' || viseme === 'AH') {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, my + oh * 0.72, ow * 0.56, oh * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (viseme === 'UW') {
      // Pursed inner lip ring
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(mx, my + oh * 0.18, ow * 0.52, oh * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = PUPPET_TOKENS.inkColor;
    }
    return;
  }

  // Viseme === 'rest': follow expression style
  const style = expr.mouthStyle ?? (expr.mouthOpen > 0.25 ? 'open' : 'curve');
  const skew = (expr.mouthSkew ?? 0) * 14;

  if (style === 'grit_teeth') {
    const gw = mw * 1.1;
    const gh = 16;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.rect(mx - gw, my - gh * 0.5, gw * 2, gh);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mx - gw, my);
    ctx.lineTo(mx + gw, my);
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(mx + i * (gw * 0.38), my - gh * 0.5);
      ctx.lineTo(mx + i * (gw * 0.38), my + gh * 0.5);
    }
    ctx.stroke();
  } else if (style === 'teeth_grin') {
    const gw = mw * 1.12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(mx - gw, my - 4 + skew * 0.3);
    ctx.lineTo(mx + gw, my - 4 - skew * 0.3);
    ctx.quadraticCurveTo(mx + skew * 0.5, my + 32, mx - gw, my - 4 + skew * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'small_o') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(mx, my + 4, mw * 0.42, 16 + expr.mouthOpen * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (style === 'wavy') {
    ctx.beginPath();
    ctx.moveTo(mx - mw, my + skew * 0.3);
    ctx.bezierCurveTo(
      mx - mw * 0.35,
      my - 14,
      mx + mw * 0.35,
      my + 14,
      mx + mw,
      my - skew * 0.3
    );
    ctx.stroke();
  } else if (style === 'open' || expr.mouthOpen > 0.25) {
    const oh = 12 + expr.mouthOpen * 24;
    const ow = mw * (0.68 + expr.mouthOpen * 0.38);
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(mx, my + oh * 0.15, ow, oh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(mx, my + oh * 0.72, ow * 0.52, oh * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(mx - mw, my - expr.mouthCurve * 10 + skew * 0.5);
    ctx.quadraticCurveTo(mx + skew * 0.4, my + expr.mouthCurve * 26, mx + mw, my - expr.mouthCurve * 10 - skew * 0.5);
    ctx.stroke();
  }
}
