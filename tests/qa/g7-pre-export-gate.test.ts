import { describe, it, expect } from 'vitest';
import { runPreExportQaGate } from '../../studio-core/src/qa/preExportGate';

describe('GĐ7 — Pre-export QA gate', () => {
  it('allows export when scene, verbs, fps, and @impact rules pass', () => {
    const res = runPreExportQaGate({
      aspect: '9x16',
      fps: 30,
      shots: [
        {
          shot_id: 'S01',
          line: 10,
          env: 'cafe_corner',
          text: 'Chào mừng đến với Méo Cam Studio!',
          startSec: 0,
          actVerbs: ['wave'],
          impactLine: '@impact "CHÀO BẠN!" style=slam on="chào" intensity=1.5',
        },
        {
          shot_id: 'S02',
          line: 14,
          env: 'cafe_corner',
          text: 'Hôm nay chúng ta cùng khám phá một mẹo nhỏ cực hay.',
          startSec: 10,
          actVerbs: ['point_at'],
        },
      ],
    });

    expect(res.allowed).toBe(true);
    expect(res.fatalCount).toBe(0);
  });

  it('blocks export on fatal unknown scene, unknown verb, invalid fps, and @impact cooldown violation', () => {
    const res = runPreExportQaGate({
      aspect: '9x16',
      fps: 5,
      shots: [
        {
          shot_id: 'S01',
          line: 12,
          env: 'nonexistent_scene',
          text: 'Test',
          startSec: 0,
          actVerbs: ['teleport_magic'],
          impactLine: '@impact "CÚ MỘT" style=slam',
        },
        {
          shot_id: 'S02',
          line: 16,
          env: 'cafe_corner',
          text: 'Test hai',
          startSec: 3,
          impactLine: '@impact "CÚ HAI" style=punch',
        },
      ],
    });

    expect(res.allowed).toBe(false);
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain('EXPORT_INVALID_FPS');
    expect(codes).toContain('UNKNOWN_SCENE');
    expect(codes).toContain('UNKNOWN_VERB');
    expect(codes).toContain('IMPACT_COOLDOWN');
    expect(res.issues.find((i) => i.code === 'UNKNOWN_SCENE')?.line).toBe(12);
    expect(res.issues.find((i) => i.code === 'IMPACT_COOLDOWN')?.line).toBe(16);
  });
});
