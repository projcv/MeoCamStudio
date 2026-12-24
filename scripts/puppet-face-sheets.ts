/**
 * Expression & Viseme Contact Sheet Generator (P2-3)
 * Writes:
 *   - product/puppet/expressions-sheet.png (all 24 ExpressionIds)
 *   - product/puppet/visemes-sheet.png (all 9 VisemeIds)
 */

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { resolveCharacter } from '../src/puppet/fromCharacterSpec';
import { PUPPET_TOKENS } from '../src/puppet/tokens';
import { createRestPose, DEFAULT_FACE_STATE, draw } from '../src/puppet/draw';
import { ALL_EXPRESSION_IDS } from '../src/puppet/face/expressions';
import { ALL_VISEME_IDS } from '../src/puppet/face/lipsync';
import type { FaceState, PuppetCanvasContext } from '../src/puppet/types';

const OUT_DIR = path.resolve(process.cwd(), 'product/puppet');

function renderFaceGridSheet(
  title: string,
  items: readonly { label: string; face: FaceState }[],
  cols: number,
  outFileName: string
): string {
  const spec = resolveCharacter('host_meocam');
  const pose = createRestPose(spec, 'front');
  const rows = Math.ceil(items.length / cols);

  const cellW = 260;
  const cellH = 290;
  const pad = 18;
  const headerH = 66;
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
  sctx.fillText(title, pad, 42);

  const buf = createCanvas(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
  const bctx = buf.getContext('2d') as unknown as PuppetCanvasContext;

  // Crop head region from 1024x1536 puppet canvas
  const srcX = 240;
  const srcY = 300;
  const srcW = 544;
  const srcH = 544;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x0 = pad + col * (cellW + pad);
    const y0 = headerH + pad + row * (cellH + pad);

    sctx.fillStyle = '#ffffff';
    sctx.fillRect(x0, y0, cellW, cellH);
    sctx.strokeStyle = '#cbd5e1';
    sctx.lineWidth = 2;
    sctx.strokeRect(x0, y0, cellW, cellH);

    draw(bctx, spec, pose, item.face, 'front', 'body');
    sctx.drawImage(buf, srcX, srcY, srcW, srcH, x0 + 10, y0 + 8, cellW - 20, cellW - 20);

    // Label footer bar
    sctx.fillStyle = '#1e293b';
    sctx.fillRect(x0, y0 + cellH - 34, cellW, 34);
    sctx.fillStyle = '#f8fafc';
    sctx.font = 'bold 16px sans-serif';
    sctx.fillText(item.label, x0 + 12, y0 + cellH - 11);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, outFileName);
  fs.writeFileSync(outPath, sheet.toBuffer('image/png'));
  return outPath;
}

function main(): void {
  const exprItems = ALL_EXPRESSION_IDS.map((expression) => ({
    label: expression,
    face: { ...DEFAULT_FACE_STATE, expression },
  }));
  const exprOut = renderFaceGridSheet(
    `Méo Cam 2.5D — All ${ALL_EXPRESSION_IDS.length} Expressions (P2-3)`,
    exprItems,
    6,
    'expressions-sheet.png'
  );
  console.log(`[puppet:face] wrote ${path.relative(process.cwd(), exprOut)}`);

  const visemeItems = ALL_VISEME_IDS.map((viseme) => ({
    label: viseme,
    face: { ...DEFAULT_FACE_STATE, viseme },
  }));
  const visemeOut = renderFaceGridSheet(
    `Méo Cam 2.5D — All ${ALL_VISEME_IDS.length} Visemes (P2-3)`,
    visemeItems,
    3,
    'visemes-sheet.png'
  );
  console.log(`[puppet:face] wrote ${path.relative(process.cwd(), visemeOut)}`);
}

main();
