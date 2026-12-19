import type { Timings } from '../../studio-core/src/schemas';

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

interface KaraokeSlice {
  startIdx: number;
  endIdx: number;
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
 * TikTok/Shorts-style Karaoke caption renderer:
 * - Smart Vietnamese phrase grouping (5 words on 9:16, 7 words on 16:9)
 * - Dark translucent safe-zone pill container
 * - Active word highlighted with bright yellow pill + crisp dark text
 * - Spoken words in crisp white, upcoming words softly dimmed
 */
export function drawKaraokeCaptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  timings: Timings,
  timeSec: number,
  width: number,
  height: number,
  isPortrait: boolean
): void {
  const activeLine = timings.lines.find(
    (l) => timeSec >= l.start - 0.04 && timeSec <= l.end + 0.14
  );
  if (!activeLine || activeLine.words.length === 0) return;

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

  const safeSideRatio = isPortrait ? 0.1 : 0.12;
  const maxBoxW = Math.round(width * (1 - safeSideRatio * 2));
  const padX = Math.round(width * (isPortrait ? 0.032 : 0.02));
  const padY = Math.round(height * (isPortrait ? 0.012 : 0.016));
  const maxTextW = maxBoxW - padX * 2;
  const fontSize = isPortrait ? Math.round(width * 0.05) : Math.round(height * 0.044);
  const spaceW = Math.round(fontSize * 0.34);
  const lineH = Math.round(fontSize * 1.42);

  ctx.save();
  ctx.font = `800 ${fontSize}px "Be Vietnam Pro", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const measured = visibleWords.map((w, localIdx) => {
    const globalIdx = currentPage.startIdx + localIdx;
    const text = w.w.normalize('NFC');
    return {
      text,
      width: ctx.measureText(text).width,
      isActive: globalIdx === activeIdx,
      isSpoken: globalIdx < activeIdx,
    };
  });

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

  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.42));
  ctx.fillStyle = 'rgba(11, 14, 20, 0.74)';
  ctx.fill();
  ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.045));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  ctx.lineJoin = 'round';
  rows.forEach((r, rIdx) => {
    const rw = rowWidths[rIdx] ?? 0;
    let cursorX = (width - rw) / 2;
    const wy = boxY + padY + lineH * rIdx + lineH / 2;

    r.forEach((item) => {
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
      cursorX += item.width + spaceW;
    });
  });

  ctx.restore();
}
