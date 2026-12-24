import { describe, it, expect } from 'vitest';
import {
  IMPACT_LIMITS,
  getSafeAreaRect,
  layoutText,
  parseImpactDirective,
  validateImpactCooldown,
} from '../../studio-core/src/text/layoutText';

describe('GĐ5 — Text layout, safe area & @impact contracts', () => {
  it('wraps and shrinks Vietnamese diacritic text without truncation or overflow across 9:16 & 16:9', () => {
    const samples = [
      '42%',
      'Chi phí tăng đột biến trong quý 3',
      'Tiếng Việt đầy đủ dấu: Ắ Ằ Ẳ Ẵ Ặ Ế Ề Ể Ễ Ệ Ớ Ờ Ở Ỡ Ợ Ứ Ừ Ử Ữ Ự Đ',
      '1.234.567.890 đồng',
    ];

    for (const aspect of ['9x16', '16x9'] as const) {
      const dims = aspect === '9x16' ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
      const safe = getSafeAreaRect(dims.w, dims.h, aspect);
      const box = { x: safe.x, y: safe.y, width: safe.width, height: safe.height * 0.25 };

      for (const text of samples) {
        const res = layoutText(text, box, {
          maxFontSize: 56,
          minFontSize: 20,
          maxLines: 4,
          paddingX: 24,
          paddingY: 16,
          fontWeight: 700,
        });
        expect(res.ok, `${aspect} "${text}" should fit`).toBe(true);
        expect(res.code).toBe('OK');
        expect(res.overflowX).toBe(0);
        expect(res.overflowY).toBe(0);
        expect(res.lines.join(' ')).not.toContain('...');
      }
    }
  });

  it('returns TEXT_OVERFLOW instead of silently truncating with ellipsis when text cannot fit', () => {
    const tinyBox = { x: 0, y: 0, width: 120, height: 48 };
    const veryLong = 'Đây là một câu tiêu đề quá dài để có thể nhét vừa vào một ô nhỏ mà không bị tràn chữ ra ngoài biên';
    const res = layoutText(veryLong, tinyBox, {
      maxFontSize: 36,
      minFontSize: 18,
      maxLines: 2,
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('TEXT_OVERFLOW');
    expect(res.message).toContain('TEXT_OVERFLOW');
    expect(res.lines.join(' ')).not.toContain('...');
  });

  it('parses valid @impact directives with Vietnamese text and options', () => {
    const res = parseImpactDirective('@impact "KHÔNG THỂ NÀO!" style=slam on="không thể" intensity=2', 14);
    expect(res.errors).toHaveLength(0);
    expect(res.cue).toEqual({
      text: 'KHÔNG THỂ NÀO!',
      style: 'slam',
      on: 'không thể',
      intensity: 2,
      line: 14,
    });
  });

  it('rejects @impact with too many words, invalid style, or cooldown violation', () => {
    const tooMany = parseImpactDirective('@impact "một hai ba bốn năm sáu bảy tám" style=slam', 5);
    expect(tooMany.cue).toBeNull();
    expect(tooMany.errors[0]?.code).toBe('IMPACT_TOO_MANY_WORDS');

    const badStyle = parseImpactDirective('@impact "ĐÚNG RỒI" style=explode', 8);
    expect(badStyle.cue).toBeNull();
    expect(badStyle.errors[0]?.code).toBe('IMPACT_INVALID_STYLE');

    const cooldownErrs = validateImpactCooldown([
      { cue: { text: 'MỘT', style: 'slam', intensity: 1.5, line: 10 }, timeSec: 2.0 },
      { cue: { text: 'HAI', style: 'punch', intensity: 1.5, line: 14 }, timeSec: 2.0 + IMPACT_LIMITS.minCooldownSec - 2 },
    ]);
    expect(cooldownErrs).toHaveLength(1);
    expect(cooldownErrs[0]?.code).toBe('IMPACT_COOLDOWN');
  });
});
