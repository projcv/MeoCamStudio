import { describe, expect, it } from 'vitest';
import {
  ASSET_ALLOWED_SHOT_SIZES,
  computeFramingDistance,
  getQaConfig,
  isShotSizeAllowedForAsset,
  type QaAspectPreset,
} from '../../qa.config';
import {
  BGM_DUCK_DB,
  MASTER_TRUE_PEAK_CEILING,
  TARGET_VOICE_LUFS,
} from '../../src/studio/audioMixer';
import { validateShotPlanPreRender } from '../../pipeline/qaPreRender';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';

describe('QA Contracts (qa.config.ts + Framing + Pacing + Audio)', () => {
  it('defines consistent safe framing & pacing presets for 9:16, 16:9, and 1:1', () => {
    const aspects: QaAspectPreset[] = ['9:16', '16:9', '1:1'];
    for (const aspect of aspects) {
      const cfg = getQaConfig(aspect);
      expect(cfg.framing.safeXMin).toBeLessThan(cfg.framing.safeXMax);
      expect(cfg.framing.safeYMin).toBeLessThan(cfg.framing.safeYMax);
      expect(cfg.framing.eyeLineMin).toBeGreaterThanOrEqual(0.2);
      expect(cfg.framing.eyeLineMax).toBeLessThanOrEqual(0.45);
      expect(cfg.framing.minFaceHeightRatio.close).toBeGreaterThanOrEqual(0.22);
      expect(cfg.framing.minFaceHeightRatio.medium).toBeGreaterThanOrEqual(0.1);
      expect(cfg.framing.minFaceHeightRatio.wide).toBeGreaterThanOrEqual(0.04);
      expect(cfg.pacing.maxStaticCameraRatio).toBeLessThanOrEqual(0.35);
      expect(cfg.pacing.maxStaticShotSec).toBeLessThanOrEqual(4.0);
      expect(cfg.pacing.maxMovingShotSec).toBeLessThanOrEqual(7.0);
      expect(cfg.pacing.maxCutsPer1s).toBeLessThanOrEqual(3);
      expect(cfg.pacing.maxCutsPer5s).toBeLessThanOrEqual(6);
      expect(cfg.pacing.minOutroShots).toBeGreaterThanOrEqual(2);
    }
    // 9:16 vertical FOV must be wider than 16:9
    expect(getQaConfig('9:16').framing.defaultVFovDeg).toBeGreaterThan(
      getQaConfig('16:9').framing.defaultVFovDeg
    );
  });

  it('computes framing distance deterministically with cushion factor', () => {
    const dTight = computeFramingDistance(1.7, 50, 1.0);
    const dPadded = computeFramingDistance(1.7, 50, 1.15);
    expect(dPadded).toBeCloseTo(dTight * 1.15, 5);
    expect(dPadded).toBeGreaterThan(1.5);
  });

  it('enforces allowedShotSizes guardrails on low-poly assets', () => {
    expect(ASSET_ALLOWED_SHOT_SIZES.animal_tabby_cat).toBeDefined();
    expect(isShotSizeAllowedForAsset('animal_tabby_cat', 'close')).toBe(false);
    expect(isShotSizeAllowedForAsset('animal_tabby_cat', 'medium')).toBe(true);
    expect(isShotSizeAllowedForAsset('animal_tabby_cat', 'wide')).toBe(true);
    expect(isShotSizeAllowedForAsset('unknown_asset', 'close')).toBe(true);
  });

  it('enforces -14 LUFS voice target, -1.0 dBTP limiter ceiling, and BGM ducking', () => {
    const cfg = getQaConfig('9:16').audio;
    expect(Math.abs(TARGET_VOICE_LUFS - cfg.targetLufs)).toBeLessThanOrEqual(cfg.lufsTolerance);
    // 0.891 linear ≈ -1.0 dBFS ceiling
    const ceilingDb = 20 * Math.log10(MASTER_TRUE_PEAK_CEILING);
    expect(ceilingDb).toBeLessThanOrEqual(cfg.maxTruePeakDbtp + 0.01);
    expect(BGM_DUCK_DB).toBeLessThanOrEqual(-8.0);
  });

  it('runs pre-render validator deterministically on a sample dialogue script', () => {
    const manifest = PackManifestSchema.parse(storytellingManifestJson);
    const md = `---
slug: qa-smoke-test
title: "QA Smoke Test"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Test"]
target_duration_sec: 15
---

## @scene old_study time=day
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Xin chào các bạn!
{#L002 mood=witty speaker=host_meocam cam=reaction visual=host action=wave} Hôm nay chúng ta kiểm tra nhịp camera tự động.
{#L003 mood=happy speaker=host_meocam cam=readable_action visual=host action=talk} Mọi thứ chạy rất mượt mà và rõ nét.
`;
    const parsed = parseAndValidateScript(md, manifest);
    expect(parsed.script).toBeTruthy();
    const timings = generateDeterministicTimings(parsed.script!);
    const plan = buildFullShotPlan(parsed.script!, timings, manifest);
    const report = validateShotPlanPreRender(plan, '9:16');
    expect(report.totalShots).toBeGreaterThanOrEqual(2);
    expect(report.maxCutsIn1s).toBeLessThanOrEqual(3);
    expect(['PASS', 'WARN']).toContain(report.status);
  });
});
