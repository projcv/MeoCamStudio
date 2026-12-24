/**
 * Pure Canvas2D Capsule Torso Drawing (P1-3)
 * Renders the flat 2D capsule torso silhouette with bold 9px ink outline and cel shading.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { getScaledBodyMetrics, metresToCanvas, PUPPET_TOKENS } from '../tokens';
import type { Pose2D, PuppetCanvasContext, PuppetSpec, View } from '../types';

export interface TorsoBoxPx {
  readonly cx: number;
  readonly topY: number;
  readonly bottomY: number;
  readonly halfW: number;
  readonly height: number;
  readonly tiltRad: number;
}

/** Computes torso canvas bounds from hip & chest joints + bodyType metrics. */
export function computeTorsoBoxPx(spec: PuppetSpec, pose: Pose2D, view: View): TorsoBoxPx {
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const hipPx = metresToCanvas(pose.joints.hip);
  const neckPx = metresToCanvas(pose.joints.neck);
  const viewWidthFactor = view === 'side' ? 0.72 : view === 'three_quarter' ? 0.92 : 1.0;
  const halfW = (m.torsoWidthM * 0.5 * PUPPET_TOKENS.pixelsPerMetre * viewWidthFactor) / Math.sqrt(Math.max(0.7, pose.squash));
  const bottomY = hipPx.y + 18 * spec.heightScale;
  const topY = neckPx.y + 8 * spec.heightScale;
  const height = Math.max(80, bottomY - topY);
  const cx = (hipPx.x + neckPx.x) * 0.5;
  const dx = neckPx.x - hipPx.x;
  const dy = hipPx.y - neckPx.y;
  const tiltRad = Math.atan2(dx, Math.max(10, dy));

  return { cx, topY, bottomY, halfW, height, tiltRad };
}

/** Traces a clean rounded pill/capsule path centered at (0, 0) in local torso coords. */
export function traceCapsulePath(
  ctx: PuppetCanvasContext,
  halfW: number,
  height: number,
  bodyType: string
): void {
  const r = Math.min(halfW, height * 0.44);
  const topHalfW =
    bodyType === 'muscular_titan' || bodyType === 'soldier_broad'
      ? halfW * 1.08
      : bodyType === 'belly_chief' || bodyType === 'round_plump'
        ? halfW * 0.92
        : halfW;
  const botHalfW =
    bodyType === 'woman_tuthan'
      ? halfW * 1.12
      : bodyType === 'belly_chief' || bodyType === 'round_plump'
        ? halfW * 1.08
        : bodyType === 'muscular_titan'
          ? halfW * 0.88
          : halfW;
  const halfH = height * 0.5;

  ctx.beginPath();
  ctx.moveTo(-topHalfW, -halfH + r);
  ctx.quadraticCurveTo(-topHalfW, -halfH, 0, -halfH);
  ctx.quadraticCurveTo(topHalfW, -halfH, topHalfW, -halfH + r);
  ctx.lineTo(botHalfW, halfH - r);
  ctx.quadraticCurveTo(botHalfW, halfH, 0, halfH);
  ctx.quadraticCurveTo(-botHalfW, halfH, -botHalfW, halfH - r);
  ctx.closePath();
}

export function drawBodyBase(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  view: View
): TorsoBoxPx {
  const box = computeTorsoBoxPx(spec, pose, view);
  const midY = (box.topY + box.bottomY) * 0.5;

  ctx.save();
  ctx.translate(box.cx, midY);
  ctx.rotate(box.tiltRad);

  traceCapsulePath(ctx, box.halfW, box.height, spec.bodyType);
  ctx.fillStyle = spec.palette.main;
  ctx.fill();

  // Subtle flat cel-shaded rim on trailing edge
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(-box.halfW * 1.25, -box.height * 0.55, box.halfW * 0.55, box.height * 1.1);
  ctx.restore();

  traceCapsulePath(ctx, box.halfW, box.height, spec.bodyType);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = PUPPET_TOKENS.outlineWidthPx;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
  return box;
}
