/**
 * Pure Canvas2D Head Silhouette Drawing (P1-3)
 * Renders the iconic bold-outlined 2D head shape for all 8 headShapes & 4 views.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { getScaledBodyMetrics, metresToCanvas, PUPPET_TOKENS } from '../tokens';
import type { Pose2D, PuppetCanvasContext, PuppetSpec, View } from '../types';

export interface HeadMetricsPx {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly tiltRad: number;
}

export function computeHeadMetricsPx(spec: PuppetSpec, pose: Pose2D, view: View): HeadMetricsPx {
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const c = metresToCanvas(pose.joints.head);
  let sx = 1.0;
  let sy = 1.0;
  switch (spec.headShape) {
    case 'round_cat':
      sx = 1.06;
      sy = 0.98;
      break;
    case 'wide_round':
      sx = 1.12;
      sy = 0.94;
      break;
    case 'long_face':
      sx = 0.88;
      sy = 1.1;
      break;
    case 'square_jaw':
      sx = 1.02;
      sy = 1.02;
      break;
    case 'pear':
      sx = 1.0;
      sy = 1.04;
      break;
    case 'inv_egg':
      sx = 0.96;
      sy = 1.06;
      break;
    case 'baby_round':
      sx = 1.08;
      sy = 1.0;
      break;
    default:
      sx = 0.98;
      sy = 1.03;
  }
  const viewRxScale = view === 'side' ? 0.92 : view === 'three_quarter' ? 0.97 : 1.0;
  return {
    cx: c.x,
    cy: c.y,
    rx: m.headRadiusXM * PUPPET_TOKENS.pixelsPerMetre * sx * viewRxScale,
    ry: m.headRadiusYM * PUPPET_TOKENS.pixelsPerMetre * sy,
    tiltRad: pose.headTilt,
  };
}

export function traceHeadPath(ctx: PuppetCanvasContext, rx: number, ry: number, headShape: string): void {
  if (headShape === 'square_jaw') {
    ctx.beginPath();
    ctx.moveTo(-rx * 0.96, -ry * 0.1);
    ctx.quadraticCurveTo(-rx, -ry, 0, -ry);
    ctx.quadraticCurveTo(rx, -ry, rx * 0.96, -ry * 0.1);
    ctx.quadraticCurveTo(rx * 0.92, ry * 0.95, 0, ry * 0.98);
    ctx.quadraticCurveTo(-rx * 0.92, ry * 0.95, -rx * 0.96, -ry * 0.1);
    ctx.closePath();
    return;
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
}

export function drawHead(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  view: View
): HeadMetricsPx {
  const hm = computeHeadMetricsPx(spec, pose, view);

  ctx.save();
  ctx.translate(hm.cx, hm.cy);
  ctx.rotate(hm.tiltRad);

  traceHeadPath(ctx, hm.rx, hm.ry, spec.headShape);
  ctx.fillStyle = spec.palette.skin;
  ctx.fill();

  // Subtle flat cel shadow crescent on back/left edge
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.beginPath();
  ctx.ellipse(-hm.rx * 0.42, hm.ry * 0.08, hm.rx * 0.85, hm.ry * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bold 9px ink outline (§5.3)
  traceHeadPath(ctx, hm.rx, hm.ry, spec.headShape);
  ctx.strokeStyle = PUPPET_TOKENS.inkColor;
  ctx.lineWidth = PUPPET_TOKENS.outlineWidthPx;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
  return hm;
}
