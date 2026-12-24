/**
 * Puppet 4-View Contact Sheet Generator (P1-4)
 * Usage: npm run puppet:sheet -- <id|all>
 * Writes product/puppet/<id>.png showing front, three_quarter, side, and back views.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../studio-core/src/character/spec/archetypes';
import { resolveCharacter } from '../src/puppet/fromCharacterSpec';
import { PUPPET_TOKENS } from '../src/puppet/tokens';
import { createRestPose, DEFAULT_FACE_STATE, draw } from '../src/puppet/draw';
import type { PuppetCanvasContext, View } from '../src/puppet/types';

const VIEWS: readonly View[] = ['front', 'three_quarter', 'side', 'back'];
const VIEW_LABELS: Record<View, string> = {
  front: 'FRONT',
  three_quarter: '3/4',
  side: 'SIDE',
  back: 'BACK',
};

const OUT_DIR = path.resolve(process.cwd(), 'product/puppet');

function renderPuppetSheet(id: string): string {
  const spec = resolveCharacter(id);
  const cellW = 460;
  const cellH = 690;
  const pad = 28;
  const headerH = 74;
  const sheetW = pad + VIEWS.length * (cellW + pad);
  const sheetH = headerH + cellH + pad * 2;

  const sheetCanvas = createCanvas(sheetW, sheetH);
  const sctx = sheetCanvas.getContext('2d');

  // Neutral studio matte background
  sctx.fillStyle = '#f1f5f9';
  sctx.fillRect(0, 0, sheetW, sheetH);

  // Header strip
  sctx.fillStyle = '#0f172a';
  sctx.fillRect(0, 0, sheetW, headerH);
  sctx.fillStyle = '#f8fafc';
  sctx.font = 'bold 26px sans-serif';
  sctx.fillText(`Méo Cam 2.5D Puppet Sheet — ${spec.id}`, pad, 34);
  sctx.fillStyle = '#94a3b8';
  sctx.font = '15px sans-serif';
  sctx.fillText(
    `body=${spec.bodyType}  |  head=${spec.headShape}  |  outfit=${spec.outfit}  |  headwear=${spec.headwear}  |  scale=${spec.heightScale.toFixed(2)}`,
    pad,
    58
  );

  // Offscreen full-res puppet buffer (1024x1536)
  const buf = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const bctx = buf.getContext('2d') as unknown as PuppetCanvasContext;

  const scaleX = cellW / PUPPET_TOKENS.canvasWidth;
  const scaleY = cellH / PUPPET_TOKENS.canvasHeight;
  const footLineCellY = PUPPET_TOKENS.footLineY * scaleY;

  for (let i = 0; i < VIEWS.length; i++) {
    const view = VIEWS[i];
    const x0 = pad + i * (cellW + pad);
    const y0 = headerH + pad;

    // Cell card
    sctx.fillStyle = '#ffffff';
    sctx.fillRect(x0, y0, cellW, cellH);
    sctx.strokeStyle = '#cbd5e1';
    sctx.lineWidth = 2;
    sctx.strokeRect(x0, y0, cellW, cellH);

    // Ground footLine guide
    sctx.strokeStyle = '#e2e8f0';
    sctx.lineWidth = 2;
    sctx.beginPath();
    sctx.moveTo(x0 + 18, y0 + footLineCellY);
    sctx.lineTo(x0 + cellW - 18, y0 + footLineCellY);
    sctx.stroke();

    // Draw puppet onto 1024x1536 buffer and blit scaled
    const pose = createRestPose(spec, view);
    draw(bctx, spec, pose, DEFAULT_FACE_STATE, view, 'body');
    sctx.drawImage(buf, x0, y0, PUPPET_TOKENS.canvasWidth * scaleX, PUPPET_TOKENS.canvasHeight * scaleY);

    // View label badge
    sctx.fillStyle = '#1e293b';
    sctx.fillRect(x0 + 12, y0 + 12, 86, 30);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 16px sans-serif';
    sctx.fillText(VIEW_LABELS[view], x0 + 24, y0 + 32);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, `${spec.id}.png`);
  fs.writeFileSync(outPath, sheetCanvas.toBuffer('image/png'));
  return outPath;
}

function getAllCharacterIds(): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const preset of CHARACTER_PRESETS) {
    if (!seen.has(preset.id)) {
      seen.add(preset.id);
      ids.push(preset.id);
    }
  }
  for (const arch of CHARACTER_ARCHETYPES) {
    if (!seen.has(arch.id)) {
      seen.add(arch.id);
      ids.push(arch.id);
    }
  }
  return ids;
}

function main(): void {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const targets =
    args.length === 0
      ? ['host_meocam', 'lao_hac', 'ong_giao']
      : args.includes('all')
        ? getAllCharacterIds()
        : args;

  for (const id of targets) {
    const out = renderPuppetSheet(id);
    console.log(`[puppet:sheet] wrote ${path.relative(process.cwd(), out)}`);
  }
}

main();
