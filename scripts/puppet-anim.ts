/**
 * Puppet Animation Strip & Bend Sheet Generator (P3-1 & P3-5)
 * Usage:
 *   npm run puppet:anim -- <action>       -> writes product/puppet/anim-<action>.png (12 frames)
 *   npm run puppet:anim -- --bend-sheet   -> writes product/puppet/bend-sheet.png (bend 0..1)
 */

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { resolveCharacter } from '../src/puppet/fromCharacterSpec';
import { getScaledBodyMetrics, PUPPET_TOKENS } from '../src/puppet/tokens';
import { DEFAULT_FACE_STATE, draw } from '../src/puppet/draw';
import { evaluateActionPose } from '../src/puppet/anim/actionTable';
import { solveTwoBoneIK2D } from '../src/puppet/anim/ik2d';
import { evaluateSecondaryMotion } from '../src/puppet/anim/secondary';
import type { Pose2D, PuppetCanvasContext, View } from '../src/puppet/types';

const OUT_DIR = path.resolve(process.cwd(), 'product/puppet');

function renderBendSheet(): string {
  const spec = resolveCharacter('host_meocam');
  const view: View = 'three_quarter';
  const bends = [0.0, 0.25, 0.5, 0.75, 1.0];

  // Use a clear seated + raised-forearm pose so both elbow and knee bends are unobstructed
  const sitPose = evaluateActionPose('sit', spec, view, 0);
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const armR = solveTwoBoneIK2D(
    sitPose.joints.shoulderR,
    { x: sitPose.joints.shoulderR.x + 0.28, y: sitPose.joints.shoulderR.y + 0.14 },
    m.upperArmM,
    m.lowerArmM,
    -1
  );
  const basePose: Pose2D = {
    ...sitPose,
    joints: {
      ...sitPose.joints,
      elbowR: armR.mid,
      handR: armR.end,
    },
    handShapeR: 'open',
  };

  const cellW = 360;
  const cellH = 540;
  const pad = 22;
  const headerH = 74;
  const sheetW = pad + bends.length * (cellW + pad);
  const sheetH = headerH + cellH + pad * 2;

  const sheet = createCanvas(sheetW, sheetH);
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#f1f5f9';
  sctx.fillRect(0, 0, sheetW, sheetH);

  sctx.fillStyle = '#0f172a';
  sctx.fillRect(0, 0, sheetW, headerH);
  sctx.fillStyle = '#f8fafc';
  sctx.font = 'bold 24px sans-serif';
  sctx.fillText('Méo Cam 2.5D — Limb Bend Curve Sheet (P3-1 / §5.3a)', pad, 34);
  sctx.fillStyle = '#94a3b8';
  sctx.font = '15px sans-serif';
  sctx.fillText('Same pose rendered at bend = 0.0 (soft rubber-hose) through 1.0 (crisp joint) for arms & legs', pad, 58);

  const buf = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const bctx = buf.getContext('2d') as unknown as PuppetCanvasContext;

  for (let i = 0; i < bends.length; i++) {
    const b = bends[i];
    const x0 = pad + i * (cellW + pad);
    const y0 = headerH + pad;

    sctx.fillStyle = '#ffffff';
    sctx.fillRect(x0, y0, cellW, cellH);
    sctx.strokeStyle = '#cbd5e1';
    sctx.lineWidth = 2;
    sctx.strokeRect(x0, y0, cellW, cellH);

    const pose: Pose2D = {
      ...basePose,
      bend: { armL: b, armR: b, legL: b, legR: b },
    };
    draw(bctx, spec, pose, DEFAULT_FACE_STATE, view, 'body');
    sctx.drawImage(buf, x0, y0, cellW, cellH);

    sctx.fillStyle = '#1e293b';
    sctx.fillRect(x0 + 12, y0 + 12, 132, 32);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 16px sans-serif';
    sctx.fillText(`bend = ${b.toFixed(2)}`, x0 + 22, y0 + 34);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, 'bend-sheet.png');
  fs.writeFileSync(outPath, sheet.toBuffer('image/png'));
  return outPath;
}

function renderAnimStrip(actionId: string, characterId = 'host_meocam', view: View = 'three_quarter'): string {
  const spec = resolveCharacter(characterId);
  const frames = 12;
  const cols = 6;
  const rows = 2;
  const cycleSec = 1.0;

  const cellW = 280;
  const cellH = 420;
  const pad = 16;
  const headerH = 68;
  const sheetW = pad + cols * (cellW + pad);
  const sheetH = headerH + pad + rows * (cellH + pad);

  const sheet = createCanvas(sheetW, sheetH);
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#f1f5f9';
  sctx.fillRect(0, 0, sheetW, sheetH);

  sctx.fillStyle = '#0f172a';
  sctx.fillRect(0, 0, sheetW, headerH);
  sctx.fillStyle = '#f8fafc';
  sctx.font = 'bold 24px sans-serif';
  sctx.fillText(`Méo Cam 2.5D — Action Strip: ${actionId} (${characterId}, ${view})`, pad, 42);

  const buf = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const bctx = buf.getContext('2d') as unknown as PuppetCanvasContext;

  const scaleY = cellH / PUPPET_TOKENS.canvasHeight;
  const footLineCellY = PUPPET_TOKENS.footLineY * scaleY;

  for (let f = 0; f < frames; f++) {
    const t = (f / frames) * cycleSec;
    const col = f % cols;
    const row = Math.floor(f / cols);
    const x0 = pad + col * (cellW + pad);
    const y0 = headerH + pad + row * (cellH + pad);

    sctx.fillStyle = '#ffffff';
    sctx.fillRect(x0, y0, cellW, cellH);
    sctx.strokeStyle = '#cbd5e1';
    sctx.lineWidth = 2;
    sctx.strokeRect(x0, y0, cellW, cellH);

    // Foot ground line
    sctx.strokeStyle = '#e2e8f0';
    sctx.lineWidth = 2;
    sctx.beginPath();
    sctx.moveTo(x0 + 14, y0 + footLineCellY);
    sctx.lineTo(x0 + cellW - 14, y0 + footLineCellY);
    sctx.stroke();

    const pose = evaluateActionPose(actionId, spec, view, t);
    const secondary = evaluateSecondaryMotion(spec, actionId, t);
    // Offset vertically on sheet by rootLift so jumps visually rise off footLine
    const liftPx = pose.rootLift * PUPPET_TOKENS.pixelsPerMetre * scaleY;
    draw(bctx, spec, pose, DEFAULT_FACE_STATE, view, 'body', secondary);
    sctx.drawImage(buf, x0, y0 - liftPx, cellW, cellH);
    if (pose.frontHand) {
      draw(bctx, spec, pose, DEFAULT_FACE_STATE, view, 'frontHand', secondary);
      sctx.drawImage(buf, x0, y0 - liftPx, cellW, cellH);
    }

    sctx.fillStyle = '#1e293b';
    sctx.fillRect(x0 + 8, y0 + 8, 92, 26);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 13px sans-serif';
    sctx.fillText(`f${String(f).padStart(2, '0')} ${(t * 1000).toFixed(0)}ms`, x0 + 14, y0 + 26);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, `anim-${actionId}.png`);
  fs.writeFileSync(outPath, sheet.toBuffer('image/png'));
  return outPath;
}

function main(): void {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  if (args.includes('--bend-sheet')) {
    const out = renderBendSheet();
    console.log(`[puppet:anim] wrote ${path.relative(process.cwd(), out)}`);
    return;
  }
  const action = args[0] ?? 'walk';
  const out = renderAnimStrip(action);
  console.log(`[puppet:anim] wrote ${path.relative(process.cwd(), out)}`);
}

main();
