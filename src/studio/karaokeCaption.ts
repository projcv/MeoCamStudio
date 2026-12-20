import type { Timings } from '../../studio-core/src/schemas';

export type CaptionStyleId =
  | 'outline_yellow'
  | 'outline_progressive'
  | 'tiktok_pill'
  | 'minimal_clean'
  | 'none';

export const DEFAULT_CAPTION_STYLE: CaptionStyleId = 'outline_yellow';
export const CAPTION_STYLE_STORAGE_KEY = 'studio3d_caption_style_v1';

export interface CaptionStylePreset {
  id: CaptionStyleId;
  label: string;
  shortLabel: string;
  description: string;
}

export const CAPTION_STYLE_PRESETS: readonly CaptionStylePreset[] = [
  {
    id: 'outline_yellow',
    label: 'Viền đen không nền · Bôi vàng từng chữ',
    shortLabel: 'Không nền · Chữ vàng',
    description: 'Kiểu cổ điển trong suốt, viền đen dày sắc nét, tới chữ nào chữ đó đổi sang màu vàng.',
  },
  {
    id: 'outline_progressive',
    label: 'Viền đen không nền · Karaoke nối tiếp',
    shortLabel: 'Không nền · Nối tiếp',
    description: 'Không khung nền, viền đen dày, chữ đã đọc và đang đọc giữ màu vàng nổi bật.',
  },
  {
    id: 'tiktok_pill',
    label: 'Hộp nền tối · Ô vàng TikTok',
    shortLabel: 'Nền tối · Ô vàng',
    description: 'Khung bo tối bán trong suốt kết hợp ô nền vàng nổi bật chữ đang đọc.',
  },
  {
    id: 'minimal_clean',
    label: 'Điện ảnh gọn nhẹ · Đổ bóng mịn',
    shortLabel: 'Gọn nhẹ · Điện ảnh',
    description: 'Chữ trắng thanh thoát không nền, đổ bóng mềm, chữ đang nói đổi màu vàng ấm.',
  },
  {
    id: 'none',
    label: 'Tắt phụ đề',
    shortLabel: 'Không phụ đề',
    description: 'Ẩn hoàn toàn phụ đề khi xem sân khấu và khi xuất video.',
  },
] as const;

const VALID_CAPTION_STYLE_IDS = new Set<string>(CAPTION_STYLE_PRESETS.map((p) => p.id));

export function isCaptionStyleId(value: unknown): value is CaptionStyleId {
  return typeof value === 'string' && VALID_CAPTION_STYLE_IDS.has(value);
}

export function loadSavedCaptionStyle(): CaptionStyleId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_CAPTION_STYLE;
    const raw = window.localStorage.getItem(CAPTION_STYLE_STORAGE_KEY);
    return isCaptionStyleId(raw) ? raw : DEFAULT_CAPTION_STYLE;
  } catch {
    return DEFAULT_CAPTION_STYLE;
  }
}

export function saveCaptionStyle(styleId: CaptionStyleId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CAPTION_STYLE_STORAGE_KEY, styleId);
  } catch {
    // Ignore storage quota / sandbox denial
  }
}

const VI_TRAILING_CONNECTORS = new Set([
  'và', 'của', 'là', 'với', 'nhưng', 'để', 'tại', 'trong', 'hoặc', 'thì', 'mà',
  'về', 'khi', 'nếu', 'cho', 'từ', 'đến', 'bằng', 'vì', 'như', 'rằng', 'còn',
]);

function normalizeCaptionToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:…"'()[\]]+|[.,!?;:…"'()[\]]+$/g, '');
}

export interface KaraokeSlice {
  startIdx: number;
  endIdx: number;
}

export interface ActiveKaraokeWord {
  text: string;
  globalIdx: number;
  isActive: boolean;
  isSpoken: boolean;
}

export interface ActiveKaraokeDisplay {
  lineId: string;
  words: ActiveKaraokeWord[];
  activeLocalIdx: number;
}

export function partitionKaraokePhrases(
  words: readonly { w: string; s: number; e: number }[],
  targetSize: number
): KaraokeSlice[] {
  if (words.length === 0) return [];
  const safeTarget = Math.max(2, Math.round(targetSize));
  const pages: KaraokeSlice[] = [];
  let cursor = 0;

  while (cursor < words.length) {
    const remaining = words.length - cursor;
    if (remaining <= safeTarget) {
      pages.push({ startIdx: cursor, endIdx: words.length });
      break;
    }

    let end = cursor + safeTarget;
    let punctuatedEnd = -1;
    for (let i = Math.min(words.length - 1, cursor + safeTarget - 1); i >= cursor + 2; i -= 1) {
      if (/[,;:.!?…]$/.test(words[i]?.w ?? '')) {
        punctuatedEnd = i + 1;
        break;
      }
    }
    if (punctuatedEnd > cursor + 2 && words.length - punctuatedEnd >= 2) {
      end = punctuatedEnd;
    } else {
      let lastNorm = normalizeCaptionToken(words[end - 1]?.w ?? '');
      while (end - cursor > 3 && VI_TRAILING_CONNECTORS.has(lastNorm)) {
        end -= 1;
        lastNorm = normalizeCaptionToken(words[end - 1]?.w ?? '');
      }
      if (words.length - end === 1 && end - cursor >= 4) {
        end -= 1;
      }
    }

    pages.push({ startIdx: cursor, endIdx: end });
    cursor = end;
  }
  return pages;
}

/**
 * Resolves the exact phrase and active word for a timestamp so live 3D preview
 * and exported video canvas frames always stay 100% synchronized.
 */
export function getActiveKaraokeDisplay(
  timings: Timings,
  timeSec: number,
  isPortrait: boolean
): ActiveKaraokeDisplay | null {
  const activeLine = timings.lines.find(
    (l) => timeSec >= l.start - 0.04 && timeSec <= l.end + 0.14
  );
  if (!activeLine || activeLine.words.length === 0) return null;

  const words = activeLine.words;
  let activeIdx = words.findIndex((w) => timeSec >= w.s && timeSec < w.e);
  if (activeIdx < 0) {
    activeIdx = timeSec >= (words[words.length - 1]?.e ?? 0) ? words.length - 1 : 0;
  }

  const maxWordsPerPhrase = isPortrait ? 5 : 7;
  const pages = partitionKaraokePhrases(words, maxWordsPerPhrase);
  const currentPage =
    pages.find((p) => activeIdx >= p.startIdx && activeIdx < p.endIdx) ?? pages[0]!;
  const visibleWords = words.slice(currentPage.startIdx, currentPage.endIdx);

  return {
    lineId: activeLine.id,
    activeLocalIdx: activeIdx - currentPage.startIdx,
    words: visibleWords.map((w, localIdx) => {
      const globalIdx = currentPage.startIdx + localIdx;
      return {
        text: w.w.normalize('NFC'),
        globalIdx,
        isActive: globalIdx === activeIdx,
        isSpoken: globalIdx < activeIdx,
      };
    }),
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Multi-style Vietnamese Karaoke caption renderer for Canvas 2D video export:
 * - `outline_yellow` (default): No background box, thick crisp black outline,
 *   active spoken word highlighted in bright yellow (#FFE135), other words white.
 * - `outline_progressive`: No background box, thick black outline, spoken + active words yellow.
 * - `tiktok_pill`: Dark translucent pill container + yellow highlight pill behind active word.
 * - `minimal_clean`: Borderless clean text with soft cinema shadow & gold active word.
 * - `none`: Renders nothing.
 */
export function drawKaraokeCaptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  timings: Timings,
  timeSec: number,
  width: number,
  height: number,
  isPortrait: boolean,
  styleId: CaptionStyleId = DEFAULT_CAPTION_STYLE
): void {
  if (styleId === 'none') return;

  const display = getActiveKaraokeDisplay(timings, timeSec, isPortrait);
  if (!display || display.words.length === 0) return;

  const isBorderlessOutline =
    styleId === 'outline_yellow' || styleId === 'outline_progressive';
  const safeSideRatio = isPortrait ? 0.09 : 0.11;
  const maxBoxW = Math.round(width * (1 - safeSideRatio * 2));
  const padX = styleId === 'tiktok_pill' ? Math.round(width * (isPortrait ? 0.032 : 0.02)) : 0;
  const padY = styleId === 'tiktok_pill' ? Math.round(height * (isPortrait ? 0.012 : 0.016)) : 0;
  const maxTextW = maxBoxW - padX * 2;
  const fontSize = isBorderlessOutline
    ? isPortrait
      ? Math.round(width * 0.056)
      : Math.round(height * 0.052)
    : isPortrait
      ? Math.round(width * 0.05)
      : Math.round(height * 0.044);
  const fontWeight = isBorderlessOutline ? 900 : styleId === 'minimal_clean' ? 700 : 800;
  const spaceW = Math.round(fontSize * 0.34);
  const lineH = Math.round(fontSize * (isBorderlessOutline ? 1.36 : 1.42));

  ctx.save();
  ctx.font = `${fontWeight} ${fontSize}px "Be Vietnam Pro", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const measured = display.words.map((item) => ({
    ...item,
    width: ctx.measureText(item.text).width,
  }));

  const rows: (typeof measured)[] = [];
  let row: typeof measured = [];
  let rowW = 0;
  for (const item of measured) {
    const addW = row.length === 0 ? item.width : spaceW + item.width;
    if (row.length > 0 && rowW + addW > maxTextW) {
      rows.push(row);
      row = [item];
      rowW = item.width;
    } else {
      row.push(item);
      rowW += addW;
    }
  }
  if (row.length > 0) rows.push(row);

  const rowWidths = rows.map(
    (r) => r.reduce((sum, it) => sum + it.width, 0) + Math.max(0, r.length - 1) * spaceW
  );
  const widestRow = Math.max(120, ...rowWidths);
  const boxW = Math.min(maxBoxW, widestRow + padX * 2 + Math.round(fontSize * 0.25));
  const boxH = rows.length * lineH + padY * 2;
  const centerY = Math.round(height * (isPortrait ? 0.74 : 0.855));
  const boxX = Math.round((width - boxW) / 2);
  const boxY = Math.round(centerY - boxH / 2);

  if (styleId === 'tiktok_pill') {
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.42));
    ctx.fillStyle = 'rgba(11, 14, 20, 0.74)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.045));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.miterLimit = 2;

  rows.forEach((r, rIdx) => {
    const rw = rowWidths[rIdx] ?? 0;
    let cursorX = (width - rw) / 2;
    const wy = boxY + padY + lineH * rIdx + lineH / 2;

    r.forEach((item) => {
      if (styleId === 'tiktok_pill') {
        if (item.isActive) {
          const pillPadX = Math.round(fontSize * 0.18);
          const pillPadY = Math.round(fontSize * 0.16);
          const pillH = Math.round(fontSize * 1.18);
          drawRoundedRectPath(
            ctx,
            cursorX - pillPadX,
            wy - pillH / 2 + pillPadY * 0.08,
            item.width + pillPadX * 2,
            pillH,
            Math.round(fontSize * 0.24)
          );
          ctx.fillStyle = '#FFD84A';
          ctx.fill();
          ctx.fillStyle = '#0B0E14';
          ctx.fillText(item.text, cursorX, wy);
        } else {
          ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.14));
          ctx.strokeStyle = 'rgba(11, 14, 20, 0.92)';
          ctx.strokeText(item.text, cursorX, wy);
          ctx.fillStyle = item.isSpoken ? '#FFFFFF' : 'rgba(255, 255, 255, 0.68)';
          ctx.fillText(item.text, cursorX, wy);
        }
      } else if (styleId === 'minimal_clean') {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = Math.max(8, Math.round(fontSize * 0.28));
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.max(2, Math.round(fontSize * 0.06));
        ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.075));
        ctx.strokeStyle = 'rgba(10, 10, 14, 0.82)';
        ctx.strokeText(item.text, cursorX, wy);
        ctx.fillStyle = item.isActive ? '#FACC15' : '#F8FAFC';
        ctx.fillText(item.text, cursorX, wy);
        ctx.restore();
      } else {
        // Classic borderless bold black outline (`outline_yellow` or `outline_progressive`)
        const isHighlighted =
          styleId === 'outline_progressive' ? item.isActive || item.isSpoken : item.isActive;
        const scale = item.isActive ? 1.05 : 1;
        const wordCenterX = cursorX + item.width / 2;

        ctx.save();
        ctx.translate(wordCenterX, wy);
        if (scale !== 1) {
          ctx.scale(scale, scale);
        }
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = Math.max(6, Math.round(fontSize * 0.16));
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.max(3, Math.round(fontSize * 0.08));

        ctx.lineWidth = Math.max(7, Math.round(fontSize * 0.22));
        ctx.strokeStyle = '#09090B';
        ctx.strokeText(item.text, -item.width / 2, 0);

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        ctx.fillStyle = isHighlighted ? '#FFE135' : '#FFFFFF';
        ctx.fillText(item.text, -item.width / 2, 0);
        ctx.restore();
      }

      cursorX += item.width + spaceW;
    });
  });

  ctx.restore();
}
