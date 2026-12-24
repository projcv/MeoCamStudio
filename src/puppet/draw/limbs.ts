/**
 * Pure Canvas2D Limb, Hand & Footwear Drawing (§5.3 & §5.3a)
 * Implements two-bone IK geometry rendered as ONE continuous noodle/jointed curve:
 *   k  = lerp(1.0, 0.12, bend)
 *   P1 = E + (S - E) * k
 *   P2 = E + (H - E) * k
 *   path: moveTo(S) -> lineTo(P1) -> quadraticCurveTo(E, P2) -> lineTo(H)
 * MUST NOT import React or use non-deterministic APIs.
 */

import { metresToCanvas, PUPPET_TOKENS } from '../tokens';
import type { Pose2D, Pt, PuppetCanvasContext, PuppetSpec, View } from '../types';

export interface LimbCurvePoints {
  readonly S: Pt;
  readonly E: Pt;
  readonly H: Pt;
  readonly P1: Pt;
  readonly P2: Pt;
  readonly k: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Computes exact §5.3a curve control points for a two-bone limb.
 * Guaranteed: curve starts strictly at S and ends strictly at H for any bend in [0, 1].
 */
export function computeLimbCurvePoints(S: Pt, E: Pt, H: Pt, bend: number): LimbCurvePoints {
  const b = clamp01(bend);
  const k = PUPPET_TOKENS.bendCurveKSoft + (PUPPET_TOKENS.bendCurveKCrisp - PUPPET_TOKENS.bendCurveKSoft) * b;
  const P1: Pt = {
    x: E.x + (S.x - E.x) * k,
    y: E.y + (S.y - E.y) * k,
  };
  const P2: Pt = {
    x: E.x + (H.x - E.x) * k,
    y: E.y + (H.y - E.y) * k,
  };
  return { S, E, H, P1, P2, k };
}

/** Strokes a single continuous limb curve with 14px round lineCap & lineJoin (§5.3a). */
export function drawStickLimb(
  ctx: PuppetCanvasContext,
  S: Pt,
  E: Pt,
  H: Pt,
  bend: number,
  strokeColor: string = PUPPET_TOKENS.inkColor,
  widthPx: number = PUPPET_TOKENS.limbStrokeWidthPx
): void {
  const pts = computeLimbCurvePoints(S, E, H, bend);
  const cS = metresToCanvas(pts.S);
  const cE = metresToCanvas(pts.E);
  const cH = metresToCanvas(pts.H);
  const cP1 = metresToCanvas(pts.P1);
  const cP2 = metresToCanvas(pts.P2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cS.x, cS.y);
  ctx.lineTo(cP1.x, cP1.y);
  ctx.quadraticCurveTo(cE.x, cE.y, cP2.x, cP2.y);
  ctx.lineTo(cH.x, cH.y);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = widthPx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Draws a crisp cartoon hand at end joint H oriented along the lower arm tangent. */
export function drawHand(
  ctx: PuppetCanvasContext,
  E: Pt,
  H: Pt,
  handShape: string,
  side: 'L' | 'R',
  scale: number,
  fillColor: string = PUPPET_TOKENS.gloveFill
): void {
  const cE = metresToCanvas(E);
  const cH = metresToCanvas(H);
  const angle = Math.atan2(cH.y - cE.y, cH.x - cE.x);
  const r = 24 * Math.max(0.75, Math.min(1.2, scale));
  const flip = side === 'L' ? -1 : 1;

  ctx.save();
  ctx.translate(cH.x, cH.y);
  ctx.rotate(angle);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (handShape === 'fist' || handShape === 'grip_handle') {
    ctx.beginPath();
    ctx.ellipse(r * 0.25, 0, r * 0.85, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Thumb wrap
    ctx.beginPath();
    ctx.ellipse(r * 0.1, -flip * r * 0.55, r * 0.38, r * 0.28, flip * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (handShape === 'point') {
    // Palm
    ctx.beginPath();
    ctx.ellipse(r * 0.15, 0, r * 0.72, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Extended index finger
    ctx.beginPath();
    ctx.moveTo(r * 0.55, -flip * r * 0.12);
    ctx.lineTo(r * 1.65, -flip * r * 0.12);
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (handShape === 'open') {
    ctx.beginPath();
    ctx.ellipse(r * 0.2, 0, r * 0.85, r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Splayed cartoon fingers
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(r * 0.75, i * r * 0.36);
      ctx.lineTo(r * 1.38, i * r * 0.55);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -flip * r * 0.55);
    ctx.lineTo(r * 0.55, -flip * r * 1.05);
    ctx.stroke();
  } else if (handShape === 'pinch') {
    ctx.beginPath();
    ctx.ellipse(r * 0.2, 0, r * 0.78, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.95, -flip * r * 0.2, r * 0.32, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Default 'mitten'
    ctx.beginPath();
    ctx.ellipse(r * 0.28, 0, r * 0.92, r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * 0.05, -flip * r * 0.62, r * 0.44, r * 0.3, -flip * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws grounded 2D footwear whose bottom edge touches footLineY (y = foot.y). */
export function drawFootwear(
  ctx: PuppetCanvasContext,
  footPt: Pt,
  spec: PuppetSpec,
  side: 'L' | 'R',
  view: View
): void {
  const c = metresToCanvas(footPt);
  const s = Math.max(0.7, Math.min(1.25, spec.heightScale));
  const shoeH = 34 * s;
  const shoeW = (view === 'side' ? 76 : view === 'three_quarter' ? 68 : 56) * s;
  const dir = view === 'front' ? (side === 'L' ? -1 : 1) : view === 'back' ? (side === 'L' ? -1 : 1) : 1;
  const xOffset = view === 'side' ? shoeW * 0.26 : view === 'three_quarter' ? shoeW * 0.16 : dir * shoeW * 0.1;

  const fw = spec.footwear;
  let fill = '#27272e';
  if (fw === 'bare') fill = spec.palette.skin;
  else if (fw === 'sandals') fill = '#8b5e34';
  else if (fw === 'boots_brown') fill = '#5c3a21';
  else if (fw === 'cloth_shoes') fill = '#333642';
  else if (fw === 'sneakers') fill = spec.palette.accent;
  else if (fw === 'leather_shoes') fill = '#1e1b18';

  ctx.save();
  ctx.translate(c.x + xOffset, c.y);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Boot ankle cuff for boots_brown
  if (fw === 'boots_brown') {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.rect(-shoeW * 0.28 - xOffset * 0.45, -shoeH * 1.45, shoeW * 0.46, shoeH * 0.85);
    ctx.fill();
    ctx.stroke();
  }

  // Main rounded pill shoe resting strictly on y = 0 (c.y = footLineY when planted!)
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-shoeW * 0.46, -2);
  ctx.lineTo(shoeW * 0.46, -2);
  ctx.quadraticCurveTo(shoeW * 0.54, -shoeH * 0.92, shoeW * 0.08, -shoeH);
  ctx.quadraticCurveTo(-shoeW * 0.48, -shoeH * 0.92, -shoeW * 0.46, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sole accent for sneakers / sandals
  if (fw === 'sneakers') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.rect(-shoeW * 0.44, -9 * s, shoeW * 0.88, 7 * s);
    ctx.fill();
    ctx.stroke();
  } else if (fw === 'sandals') {
    ctx.fillStyle = spec.palette.skin;
    ctx.beginPath();
    ctx.ellipse(0, -shoeH * 0.56, shoeW * 0.34, shoeH * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-shoeW * 0.25, -shoeH * 0.62);
    ctx.lineTo(shoeW * 0.25, -shoeH * 0.45);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawLegs(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  view: View
): void {
  const { joints, bend } = pose;
  // Back leg first in 3/4 and side views for clean overlap depth
  const order: readonly ('L' | 'R')[] = view === 'side' || view === 'three_quarter' ? ['L', 'R'] : ['L', 'R'];
  for (const side of order) {
    const hip = side === 'L' ? joints.hipL : joints.hipR;
    const knee = side === 'L' ? joints.kneeL : joints.kneeR;
    const foot = side === 'L' ? joints.footL : joints.footR;
    const b = side === 'L' ? bend.legL : bend.legR;
    drawStickLimb(ctx, hip, knee, foot, b);
    drawFootwear(ctx, foot, spec, side, view);
  }
}

export function drawArm(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  side: 'L' | 'R'
): void {
  const { joints, bend } = pose;
  const S = side === 'L' ? joints.shoulderL : joints.shoulderR;
  const E = side === 'L' ? joints.elbowL : joints.elbowR;
  const H = side === 'L' ? joints.handL : joints.handR;
  const b = side === 'L' ? bend.armL : bend.armR;
  const handShape = side === 'L' ? pose.handShapeL : pose.handShapeR;

  drawStickLimb(ctx, S, E, H, b);
  drawHand(ctx, E, H, handShape, side, spec.heightScale, PUPPET_TOKENS.gloveFill);
}
