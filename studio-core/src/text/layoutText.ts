/**
 * GĐ5 — SHARED TEXT LAYOUT ENGINE & @impact PARSER (R13, R14, R15)
 *
 * Single source of truth for:
 *  - Safe-area boxes for 9:16 and 16:9
 *  - Font readiness waiting (`await ensureStudioFontsReady()`)
 *  - `layoutText(text, box, style)` returning wrapped lines & shrunk font size OR `TEXT_OVERFLOW`
 *    (NEVER silently truncating with `...` or overflowing out of the box!)
 *  - `@impact` command parsing and validation (<= 6 words, <= 2 lines, <= 1 per 8s, flash <= 3/s)
 */

export type TextAspect = '9x16' | '16x9';

export interface TextBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TextLayoutStyle {
  readonly fontFamily?: string;
  readonly fontWeight?: 400 | 500 | 600 | 700 | 800 | 900;
  readonly maxFontSize: number;
  readonly minFontSize: number;
  readonly lineHeight?: number;
  readonly maxLines?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  /** Optional custom measure callback (e.g. Canvas2D `ctx.measureText(s).width`). */
  readonly measureWidth?: (line: string, fontSizePx: number) => number;
}

export interface TextLayoutResult {
  readonly ok: boolean;
  readonly code: 'OK' | 'TEXT_OVERFLOW';
  readonly lines: readonly string[];
  readonly fontSize: number;
  readonly lineHeightPx: number;
  readonly blockWidth: number;
  readonly blockHeight: number;
  readonly overflowX: number;
  readonly overflowY: number;
  readonly message?: string;
}

export const STUDIO_FONT_WEIGHTS_LOADED = [400, 500, 600, 700, 800, 900] as const;

export const SAFE_AREAS: Record<
  TextAspect,
  { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number }
> = {
  '9x16': { top: 0.08, bottom: 0.16, left: 0.06, right: 0.12 },
  '16x9': { top: 0.06, bottom: 0.12, left: 0.06, right: 0.06 },
};

export function getSafeAreaRect(
  canvasWidth: number,
  canvasHeight: number,
  aspect: TextAspect
): TextBox {
  const m = SAFE_AREAS[aspect];
  const x = canvasWidth * m.left;
  const y = canvasHeight * m.top;
  return {
    x,
    y,
    width: canvasWidth * (1 - m.left - m.right),
    height: canvasHeight * (1 - m.top - m.bottom),
  };
}

let _fontsReadyPromise: Promise<void> | null = null;

export async function ensureStudioFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  if (!_fontsReadyPromise) {
    _fontsReadyPromise = (async () => {
      try {
        await document.fonts.ready;
      } catch {
        // Non-browser or sandboxed font API failure
      }
    })();
  }
  await _fontsReadyPromise;
}

/**
 * Deterministic fallback text-width estimator for headless/Node validation
 * (accounts for Vietnamese diacritics and uppercase/wide glyphs).
 */
export function estimateTextWidthPx(text: string, fontSizePx: number, weight = 600): number {
  const weightFactor = weight >= 800 ? 1.08 : weight >= 700 ? 1.04 : 1.0;
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') units += 0.3;
    else if (/[ilI1!.,:;'|]/.test(ch)) units += 0.32;
    else if (/[mwMW]/.test(ch)) units += 0.88;
    else if (/[A-ZĐƠƯĂÂÊÔ]/.test(ch)) units += 0.68;
    else if (/[0-9]/.test(ch)) units += 0.58;
    else units += 0.56;
  }
  return units * fontSizePx * weightFactor;
}

function wrapWordsIntoLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: (s: string, px: number) => number
): { lines: string[]; maxLineW: number } {
  const paragraphs = text.replace(/\r/g, '').split('\n');
  const lines: string[] = [];
  let maxLineW = 0;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (measure(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        maxLineW = Math.max(maxLineW, measure(current, fontSize));
        current = words[i]!;
      }
    }
    lines.push(current);
    maxLineW = Math.max(maxLineW, measure(current, fontSize));
  }
  return { lines, maxLineW };
}

/**
 * Shared text layout function required by GĐ5 §5.1.
 * Measures text, wraps lines, shrinks font size down to `minFontSize`,
 * and returns `TEXT_OVERFLOW` if text still doesn't fit (NO ellipsis truncation!).
 */
export function layoutText(
  text: string,
  box: TextBox,
  style: TextLayoutStyle
): TextLayoutResult {
  const padX = style.paddingX ?? 0;
  const padY = style.paddingY ?? 0;
  const innerW = Math.max(1, box.width - padX * 2);
  const innerH = Math.max(1, box.height - padY * 2);
  const lineHeightRatio = style.lineHeight ?? 1.25;
  const maxLines = style.maxLines ?? 99;
  const weight = style.fontWeight ?? 600;
  const measure =
    style.measureWidth ?? ((line: string, px: number) => estimateTextWidthPx(line, px, weight));

  const maxFs = Math.max(1, Math.floor(style.maxFontSize));
  const minFs = Math.max(1, Math.min(maxFs, Math.ceil(style.minFontSize)));

  for (let fs = maxFs; fs >= minFs; fs--) {
    const { lines, maxLineW } = wrapWordsIntoLines(text, innerW, fs, measure);
    const lh = fs * lineHeightRatio;
    const totalH = lines.length * lh;
    if (lines.length <= maxLines && maxLineW <= innerW + 0.5 && totalH <= innerH + 0.5) {
      return {
        ok: true,
        code: 'OK',
        lines,
        fontSize: fs,
        lineHeightPx: lh,
        blockWidth: maxLineW,
        blockHeight: totalH,
        overflowX: 0,
        overflowY: 0,
      };
    }
  }

  // Still overflowing at minimum readable font size — report TEXT_OVERFLOW (never truncate with "...")
  const { lines, maxLineW } = wrapWordsIntoLines(text, innerW, minFs, measure);
  const lh = minFs * lineHeightRatio;
  const totalH = lines.length * lh;
  const overflowX = Math.max(0, maxLineW - innerW);
  const overflowY = Math.max(0, totalH - innerH);
  return {
    ok: false,
    code: 'TEXT_OVERFLOW',
    lines,
    fontSize: minFs,
    lineHeightPx: lh,
    blockWidth: maxLineW,
    blockHeight: totalH,
    overflowX,
    overflowY,
    message: `TEXT_OVERFLOW: chữ "${text.slice(0, 32)}${text.length > 32 ? '…' : ''}" không vừa khung ${Math.round(innerW)}×${Math.round(innerH)}px ở cỡ tối thiểu ${minFs}px (${lines.length}/${maxLines} dòng). Hãy rút ngắn nội dung.`,
  };
}

// ---------------------------------------------------------------------------
// GĐ5 §5.3 — @impact directive parser & validation
// ---------------------------------------------------------------------------

export const IMPACT_STYLES = ['slam', 'punch', 'stack', 'shatter', 'number'] as const;
export type ImpactStyle = (typeof IMPACT_STYLES)[number];

export const IMPACT_LIMITS = {
  maxWords: 6,
  maxLines: 2,
  minCooldownSec: 8,
  maxFlashesPerSec: 3,
} as const;

export interface ImpactCue {
  readonly text: string;
  readonly style: ImpactStyle;
  readonly on?: string;
  readonly intensity: number;
  readonly line?: number;
}

export interface ImpactParseResult {
  readonly cue: ImpactCue | null;
  readonly errors: readonly { readonly code: string; readonly line?: number; readonly message: string }[];
}

export function parseImpactDirective(rawLine: string, lineNumber?: number): ImpactParseResult {
  const trimmed = rawLine.trim();
  if (!trimmed.startsWith('@impact')) {
    return { cue: null, errors: [] };
  }
  const errors: { code: string; line?: number; message: string }[] = [];
  const textMatch = trimmed.match(/^@impact\s+"([^"]+)"(.*)$/);
  if (!textMatch) {
    return {
      cue: null,
      errors: [
        {
          code: 'IMPACT_SYNTAX',
          line: lineNumber,
          message: 'Cú pháp @impact phải là: @impact "CHỮ NGẮN" style=slam|punch|stack|shatter|number on="..." intensity=1..3',
        },
      ],
    };
  }
  const text = textMatch[1]!.trim();
  const rest = textMatch[2] ?? '';

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount > IMPACT_LIMITS.maxWords) {
    errors.push({
      code: 'IMPACT_TOO_MANY_WORDS',
      line: lineNumber,
      message: `@impact có ${wordCount} từ (tối đa ${IMPACT_LIMITS.maxWords} từ).`,
    });
  }
  const lineCount = text.split('\\n').length;
  if (lineCount > IMPACT_LIMITS.maxLines) {
    errors.push({
      code: 'IMPACT_TOO_MANY_LINES',
      line: lineNumber,
      message: `@impact có ${lineCount} dòng (tối đa ${IMPACT_LIMITS.maxLines} dòng).`,
    });
  }

  const styleMatch = rest.match(/style=(\w+)/);
  const rawStyle = styleMatch ? styleMatch[1]! : 'slam';
  const style = (IMPACT_STYLES as readonly string[]).includes(rawStyle)
    ? (rawStyle as ImpactStyle)
    : (() => {
        errors.push({
          code: 'IMPACT_INVALID_STYLE',
          line: lineNumber,
          message: `style=${rawStyle} không hợp lệ. Chọn một trong: ${IMPACT_STYLES.join(', ')}.`,
        });
        return 'slam' as ImpactStyle;
      })();

  const onMatch = rest.match(/on="([^"]+)"/);
  const intensityMatch = rest.match(/intensity=([0-9.]+)/);
  const rawIntensity = intensityMatch ? Number(intensityMatch[1]) : 1.5;
  const intensity = Number.isFinite(rawIntensity) ? Math.max(0.5, Math.min(3.0, rawIntensity)) : 1.5;

  if (errors.length > 0) {
    return { cue: null, errors };
  }
  return {
    cue: {
      text: text.replace(/\\n/g, '\n'),
      style,
      on: onMatch?.[1],
      intensity,
      line: lineNumber,
    },
    errors: [],
  };
}

export function validateImpactCooldown(
  cues: readonly { readonly cue: ImpactCue; readonly timeSec: number }[]
): readonly { readonly code: string; readonly line?: number; readonly message: string }[] {
  const sorted = [...cues].sort((a, b) => a.timeSec - b.timeSec);
  const errors: { code: string; line?: number; message: string }[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i]!.timeSec - sorted[i - 1]!.timeSec;
    if (gap < IMPACT_LIMITS.minCooldownSec) {
      errors.push({
        code: 'IMPACT_COOLDOWN',
        line: sorted[i]!.cue.line,
        message: `Hai @impact cách nhau ${gap.toFixed(1)}s (< ${IMPACT_LIMITS.minCooldownSec}s tối thiểu).`,
      });
    }
  }
  return errors;
}
