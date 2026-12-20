/**
 * BROWSER CHARACTER SHEET PNG EXPORTER (C5 / C10)
 * Uses the exact same single-source-of-truth `buildCharacter(spec)` pipeline
 * and CPU color rasterizer to composite a labeled Character Sheet PNG with:
 * - 4 turnaround views (0°, 38°, 90°, 180°) + H height ruler
 * - 8 expressions grid
 * - 9 visemes lip-sync strip
 * - 4-color palette swatches + Value Hierarchy & G12 Eye/Skin contrast + Signature stamp
 */

import * as THREE from 'three';
import { assertCharacterGrounded } from './anim/secondaryAnim';
import { buildCharacter } from './builders/buildCharacter';
import { ACCESSORIES_REGISTRY } from './registry/accessories';
import { BODY_TYPES_REGISTRY } from './registry/bodyTypes';
import { EXPRESSIONS_REGISTRY } from './registry/expressions';
import { HEAD_SHAPES_REGISTRY } from './registry/headShapes';
import { HEADWEAR_REGISTRY } from './registry/headwear';
import { OUTFITS_REGISTRY } from './registry/outfits';
import { evaluateG12EyeContrast, evaluatePaletteHierarchy } from './registry/palettes';
import { VISEMES_REGISTRY } from './registry/visemes';
import { CHARACTER_ARCHETYPES } from './spec/archetypes';
import {
  EXPRESSION_IDS,
  VISEME_IDS,
  type CharacterWorkshopSpec,
} from './spec/CharacterSpec';
import { renderColorBuffer, type ColorBuffer, type RasterCameraPreset } from './testkit';

export interface CharacterSheetExportResult {
  readonly dataUrl: string;
  readonly width: number;
  readonly height: number;
  readonly signature: string;
  readonly drawCalls: number;
  readonly vertices: number;
}

function drawColorBufferToCanvas(
  ctx: CanvasRenderingContext2D,
  buf: ColorBuffer,
  destX: number,
  destY: number,
  bgRgb: [number, number, number] = [24, 21, 19]
): void {
  const imgData = ctx.createImageData(buf.width, buf.height);
  const d = imgData.data;
  for (let i = 0; i < buf.width * buf.height; i++) {
    const p4 = i * 4;
    if (buf.mask[i] === 1) {
      d[p4] = buf.rgb[i * 3]!;
      d[p4 + 1] = buf.rgb[i * 3 + 1]!;
      d[p4 + 2] = buf.rgb[i * 3 + 2]!;
      d[p4 + 3] = 255;
    } else {
      d[p4] = bgRgb[0];
      d[p4 + 1] = bgRgb[1];
      d[p4 + 2] = bgRgb[2];
      d[p4 + 3] = 255;
    }
  }
  ctx.putImageData(imgData, destX, destY);
}

function renderBuiltView(
  root: THREE.Object3D,
  preset: RasterCameraPreset,
  yawDeg: number
): ColorBuffer {
  const prevY = root.rotation.y;
  root.rotation.y = THREE.MathUtils.degToRad(yawDeg);
  root.updateMatrixWorld(true);
  const buf = renderColorBuffer(root, preset);
  root.rotation.y = prevY;
  root.updateMatrixWorld(true);
  return buf;
}

/**
 * Generates a high-resolution, fully labeled Character Sheet PNG data URL in the browser.
 * Guarantees 100% signature equivalence with the live Workshop viewport and JSON export (C5).
 */
export function exportCharacterSheetDataUrl(
  spec: CharacterWorkshopSpec
): CharacterSheetExportResult {
  const width = 1280;
  const height = 1480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể khởi tạo 2D canvas để xuất Character Sheet.');
  }

  // Background
  ctx.fillStyle = '#141210';
  ctx.fillRect(0, 0, width, height);

  const mainBuilt = buildCharacter(spec);
  try {
    const resolved = mainBuilt.resolved;
    const cSpec = resolved.spec;
    const headY = mainBuilt.anchors.head.center[1];
    const totalH = Math.max(1.8, resolved.derived.totalHeightH);
    const centerY = totalH * 0.49;
    const bodyCamDist = Math.max(5.0, totalH * 2.25);

    const g12 = evaluateG12EyeContrast(cSpec.palette.skin, resolved.eye.params.kind);
    const hierarchy = evaluatePaletteHierarchy(cSpec.palette);
    const grounding = assertCharacterGrounded(mainBuilt.animParts);

    const turnPreset: RasterCameraPreset = {
      width: 260,
      height: 390,
      fov: 32,
      position: [0, centerY + 0.08, bodyCamDist],
      target: [0, centerY, 0],
    };

    const facePreset: RasterCameraPreset = {
      width: 136,
      height: 136,
      fov: 28,
      position: [0, headY + 0.04, 2.35 * Math.max(0.85, cSpec.heightScale)],
      target: [0, headY, 0],
    };

    // ─── HEADER BAR ──────────────────────────────────────────────────────────
    ctx.fillStyle = '#1c1815';
    ctx.fillRect(0, 0, width, 96);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 94, width, 2);

    ctx.fillStyle = '#f5f2eb';
    ctx.font = '700 28px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MÉO CAM 3D STUDIO — CHARACTER SHEET', 28, 40);

    const archObj = CHARACTER_ARCHETYPES.find((a) => a.id === cSpec.archetype);
    const archLabel = archObj?.name ?? cSpec.archetype;
    const bodyLabel = BODY_TYPES_REGISTRY.getOrThrow(cSpec.bodyType).label;
    const headLabel = HEAD_SHAPES_REGISTRY.getOrThrow(cSpec.headShape).label;
    const outfitLabel = OUTFITS_REGISTRY.getOrThrow(cSpec.outfit).label;
    const headwearLabel = HEADWEAR_REGISTRY.getOrThrow(cSpec.headwear).label;

    ctx.fillStyle = '#ffd84a';
    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `${cSpec.name}  •  Nguyên mẫu: ${archLabel}  •  Cao: ${cSpec.heightScale.toFixed(2)} CH (${totalH.toFixed(2)}H)`,
      28,
      72
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#d4cbc0';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(
      `SIG: ${mainBuilt.signature}  |  DC: ${mainBuilt.stats.drawCalls}  |  VERTS: ${mainBuilt.stats.vertexCount}`,
      width - 28,
      36
    );
    ctx.fillStyle = g12.passed ? '#4ade80' : '#f87171';
    ctx.fillText(
      `G12 Eye/Skin: ${g12.contrast.toFixed(2)}:1  |  Palette Contrast: ${hierarchy.mainAccentContrast.toFixed(2)}:1 (${hierarchy.passed ? 'PASS' : 'WARN'})`,
      width - 28,
      64
    );
    ctx.textAlign = 'left';

    // ─── SECTION 1: 4 TURNAROUND VIEWS + H RULER ─────────────────────────────
    ctx.fillStyle = '#a89f94';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('01 / BẢNG XOAY 4 GÓC NHÌN & THƯỚC CHIỀU CAO (H = 1.0 ĐẦU)', 28, 128);

    const turnViews: ReadonlyArray<{ label: string; yaw: number }> = [
      { label: 'Chính diện (0°)', yaw: 0 },
      { label: 'Góc 3/4 (38°)', yaw: 38 },
      { label: 'Nghiêng (90°)', yaw: 90 },
      { label: 'Sau lưng (180°)', yaw: 180 },
    ];

    const rulerX = 28;
    const tileY = 142;
    const tileH = 390;
    ctx.fillStyle = '#1b1816';
    ctx.fillRect(rulerX, tileY, 72, tileH);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeRect(rulerX, tileY, 72, tileH);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    for (let hTick = 0; hTick <= 3; hTick++) {
      const frac = hTick / 3.2;
      const yPos = tileY + tileH - 22 - frac * (tileH - 44);
      ctx.strokeStyle = hTick === 0 ? '#f97316' : 'rgba(255,216,74,0.35)';
      ctx.beginPath();
      ctx.moveTo(rulerX + 8, yPos);
      ctx.lineTo(rulerX + 64, yPos);
      ctx.stroke();
      ctx.fillStyle = hTick === 0 ? '#f97316' : '#d4cbc0';
      ctx.fillText(`${hTick}.0H`, rulerX + 12, yPos - 4);
    }

    turnViews.forEach((v, idx) => {
      const x = 116 + idx * 282;
      const buf = renderBuiltView(mainBuilt.root, turnPreset, v.yaw);
      drawColorBufferToCanvas(ctx, buf, x, tileY, [28, 25, 22]);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.strokeRect(x, tileY, turnPreset.width, turnPreset.height);
      ctx.fillStyle = '#141210cc';
      ctx.fillRect(x, tileY + turnPreset.height - 28, turnPreset.width, 28);
      ctx.fillStyle = '#f5f2eb';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(v.label, x + 10, tileY + turnPreset.height - 9);
    });

    // ─── SECTION 2: 8 EXPRESSIONS GRID ───────────────────────────────────────
    const exprSectionY = 564;
    ctx.fillStyle = '#a89f94';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('02 / LƯỚI 8 BIỂU CẢM (EXPRESSIONS)', 28, exprSectionY);

    EXPRESSION_IDS.forEach((exprId, idx) => {
      const x = 28 + idx * 154;
      const y = exprSectionY + 14;
      const sub = buildCharacter({ ...cSpec, expression: exprId, viseme: 'rest' });
      try {
        const buf = renderBuiltView(sub.root, facePreset, 0);
        drawColorBufferToCanvas(ctx, buf, x, y, [26, 23, 21]);
      } finally {
        sub.dispose();
      }
      ctx.strokeStyle = exprId === cSpec.expression ? '#ffd84a' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = exprId === cSpec.expression ? 2 : 1;
      ctx.strokeRect(x, y, facePreset.width, facePreset.height);
      ctx.lineWidth = 1;

      ctx.fillStyle = '#141210d8';
      ctx.fillRect(x, y + facePreset.height - 24, facePreset.width, 24);
      ctx.fillStyle = exprId === cSpec.expression ? '#ffd84a' : '#f5f2eb';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        EXPRESSIONS_REGISTRY.getOrThrow(exprId).label,
        x + 8,
        y + facePreset.height - 8
      );
    });

    // ─── SECTION 3: 9 VISEMES LIP-SYNC STRIP ─────────────────────────────────
    const visSectionY = 746;
    ctx.fillStyle = '#a89f94';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('03 / DẢI 9 KHẨU HÌNH NHÉP MÔI (VISEMES)', 28, visSectionY);

    const visPreset: RasterCameraPreset = {
      ...facePreset,
      width: 124,
      height: 124,
    };

    VISEME_IDS.forEach((visId, idx) => {
      const x = 28 + idx * 137;
      const y = visSectionY + 14;
      const sub = buildCharacter({ ...cSpec, expression: 'neutral', viseme: visId });
      try {
        const buf = renderBuiltView(sub.root, visPreset, 0);
        drawColorBufferToCanvas(ctx, buf, x, y, [26, 23, 21]);
      } finally {
        sub.dispose();
      }
      ctx.strokeStyle = visId === cSpec.viseme ? '#f97316' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = visId === cSpec.viseme ? 2 : 1;
      ctx.strokeRect(x, y, visPreset.width, visPreset.height);
      ctx.lineWidth = 1;

      ctx.fillStyle = '#141210d8';
      ctx.fillRect(x, y + visPreset.height - 22, visPreset.width, 22);
      ctx.fillStyle = visId === cSpec.viseme ? '#f97316' : '#f5f2eb';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(
        `${visId} • ${VISEMES_REGISTRY.getOrThrow(visId).label.slice(0, 9)}`,
        x + 6,
        y + visPreset.height - 7
      );
    });

    // ─── SECTION 4: PALETTE SWATCHES & OUTFIT LAYERS SPEC ────────────────────
    const metaY = 922;
    ctx.fillStyle = '#a89f94';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('04 / BẢNG MÀU, VALUE HIERARCHY & CẤU HÌNH 12 SLOT', 28, metaY);

    const cardY = metaY + 14;
    const cardH = 516;
    ctx.fillStyle = '#1b1815';
    ctx.fillRect(28, cardY, width - 56, cardH);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeRect(28, cardY, width - 56, cardH);

    const swatches: ReadonlyArray<{ label: string; hex: string; detail: string }> = [
      {
        label: 'Màu da (Skin)',
        hex: cSpec.palette.skin,
        detail: g12.usesWhiteSclera ? 'Bật Sclera G12' : 'Tương phản trực tiếp',
      },
      { label: 'Áo chính (Main)', hex: cSpec.palette.main, detail: 'Lớp thân áo' },
      { label: 'Màu phụ (Secondary)', hex: cSpec.palette.secondary, detail: 'Quần / lót / viền' },
      { label: 'Điểm nhấn (Accent)', hex: cSpec.palette.accent, detail: 'Thắt lưng / phụ kiện' },
    ];
    swatches.forEach((sw, idx) => {
      const sx = 52 + idx * 296;
      const sy = cardY + 24;
      ctx.fillStyle = sw.hex;
      ctx.fillRect(sx, sy, 272, 64);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(sx, sy, 272, 64);

      ctx.fillStyle = '#f5f2eb';
      ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(sw.label, sx, sy + 88);
      ctx.fillStyle = '#ffd84a';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(`${sw.hex.toUpperCase()}  (${sw.detail})`, sx, sy + 110);
    });

    const accNames =
      cSpec.accessories.length > 0
        ? cSpec.accessories.map((a) => ACCESSORIES_REGISTRY.getOrThrow(a).label).join(', ')
        : 'Không có';
    const specRows: ReadonlyArray<[string, string]> = [
      ['Thân hình (bodyType)', `${bodyLabel} (${cSpec.bodyType})`],
      ['Dáng đầu (headShape)', `${headLabel} (${cSpec.headShape})`],
      ['Kiểu mắt / Lông mày', `${cSpec.eyeStyle} / ${cSpec.brow}`],
      [
        'Biểu cảm / Khẩu hình',
        `${EXPRESSIONS_REGISTRY.getOrThrow(cSpec.expression).label} / ${cSpec.viseme}`,
      ],
      ['Tóc & Mũ (headwear)', `${headwearLabel} (${cSpec.headwear})`],
      ['Trang phục (outfit)', `${outfitLabel} (${cSpec.outfit})`],
      ['Giày / Tay', `${cSpec.footwear} / ${cSpec.hands}`],
      ['Phụ kiện (accessories)', accNames],
      [
        'Đặc trưng mèo (catFeatures)',
        `Tai: ${cSpec.catFeatures.ears} • Ria: ${cSpec.catFeatures.whiskers ? 'Bật' : 'Tắt'}`,
      ],
      [
        'Ngân sách & Grounding',
        `${mainBuilt.stats.drawCalls} DC (<=40) • ${mainBuilt.stats.vertexCount} verts (<=25k) • Grounded: ${grounding.grounded ? 'PASS' : 'FAIL'}`,
      ],
    ];

    specRows.forEach(([k, val], idx) => {
      const col = idx < 5 ? 0 : 1;
      const row = idx % 5;
      const rx = 52 + col * 600;
      const ry = cardY + 178 + row * 60;
      ctx.fillStyle = '#a89f94';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(k.toUpperCase(), rx, ry);
      ctx.fillStyle = '#f5f2eb';
      ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(val.slice(0, 56), rx, ry + 24);
    });

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width,
      height,
      signature: mainBuilt.signature,
      drawCalls: mainBuilt.stats.drawCalls,
      vertices: mainBuilt.stats.vertexCount,
    };
  } finally {
    mainBuilt.dispose();
  }
}
