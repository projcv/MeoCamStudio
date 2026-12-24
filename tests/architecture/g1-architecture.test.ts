/**
 * GĐ1 — ARCHITECTURE & SINGLE SOURCE OF TRUTH VERIFICATION SUITE
 *
 * Verifies every GĐ1 exit criterion from the unified upgrade plan:
 *   1. R2: Zero duplicate camera/scene/engine directories (`src/camera`, `src/scene`, `src/engine` removed;
 *      canonical home in `studio-core/src/`; `tsconfig.json` has zero `studio-core/src/*` excludes).
 *   2. R1: `src/components/StudioViewport3D.tsx` decomposed into modular subsystems under
 *      `src/viewport/{director,camera,interaction,overlay,export}` and reduced strictly below 800 lines.
 *   3. Pure `compile → evaluate(t)` core (`studio-core/src/director/`) produces structured diagnostics,
 *      `WorldTimeline`, and `TextPlan`, and is strictly order-independent.
 *   4. R9: 100 random frames rendered directly via `evaluate(t)` match sequential rendering `0..f`
 *      with 0.000m transform delta AND 0 differing RGBA pixels across 9:16 and 16:9 benchmarks.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BENCHMARK_CATALOG, loadBenchmarkMarkdown } from '../../benchmarks';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import {
  compileEpisodeTimeline,
  evaluateCompiledTimeline,
} from '../../studio-core/src/director';
import {
  loadPipelineContext,
  verifyDirectVsSequentialFrames,
} from '../../scripts/render-probe';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickUniqueRandomFrames(totalFrames: number, count: number, seed: number): number[] {
  const rng = mulberry32(seed);
  const picked = new Set<number>();
  const maxF = Math.max(1, totalFrames - 1);
  // Always include boundary frames + random interior frames
  picked.add(0);
  picked.add(maxF);
  let guard = 0;
  while (picked.size < Math.min(count, totalFrames) && guard < 10_000) {
    guard++;
    picked.add(Math.floor(rng() * totalFrames));
  }
  return [...picked];
}

describe('GĐ1 — Single Source of Truth (R2) & Viewport Decomposition (R1)', () => {
  it('removes all duplicate scene/camera/engine directories and tsconfig exclusions (R2)', () => {
    const removedPaths = [
      'src/scene',
      'src/camera',
      'src/engine',
      'studio-core/test/scene',
      'studio-core/test/camera',
    ];
    for (const rel of removedPaths) {
      expect(fs.existsSync(path.resolve(rel)), `${rel} must not exist`).toBe(false);
    }

    const canonicalPaths = [
      'studio-core/src/scene/buildScene.ts',
      'studio-core/src/scene/specs/index.ts',
      'studio-core/src/camera/solveShot.ts',
      'studio-core/src/camera/applySolvedShot.ts',
      'studio-core/src/engine/ShotRunner.ts',
    ];
    for (const rel of canonicalPaths) {
      expect(fs.existsSync(path.resolve(rel)), `${rel} must exist`).toBe(true);
    }

    const tsconfig = JSON.parse(fs.readFileSync(path.resolve('tsconfig.json'), 'utf8')) as {
      exclude?: string[];
    };
    const excludes = tsconfig.exclude ?? [];
    expect(excludes.some((e) => e.includes('studio-core'))).toBe(false);
  });

  it('reduces StudioViewport3D.tsx below 800 lines with extracted viewport subsystems (R1)', () => {
    const viewportSrc = fs.readFileSync(
      path.resolve('src/components/StudioViewport3D.tsx'),
      'utf8'
    );
    const lineCount = viewportSrc.split('\n').length;
    expect(lineCount).toBeLessThan(800);

    const extractedModules = [
      'src/viewport/types.ts',
      'src/viewport/director/StageEngineHost.ts',
      'src/viewport/camera/viewportCameraControls.ts',
      'src/viewport/interaction/interactionStageAdapter.ts',
      'src/viewport/overlay/compositeOverlay2D.ts',
      'src/viewport/export/episodeVideoExporter.ts',
      'studio-core/src/director/compileTimeline.ts',
      'studio-core/src/director/evaluateFrame.ts',
    ];
    for (const rel of extractedModules) {
      expect(fs.existsSync(path.resolve(rel)), `${rel} must exist`).toBe(true);
    }
  });

  it('compiles WorldTimeline + TextPlan with structured diagnostics and pure evaluate(t)', () => {
    const ctx = loadPipelineContext();
    const entry = BENCHMARK_CATALOG.find((b) => b.slug === 'bench-07-explainer-charts')!;
    const md = loadBenchmarkMarkdown(entry);
    const parsed = parseAndValidateScript(md, ctx.manifest, ctx.supportedTags, ctx.validationOptions);
    expect(parsed.script).not.toBeNull();
    const timings = generateDeterministicTimings(parsed.script!);
    const plan = buildFullShotPlan(parsed.script!, timings, ctx.manifest);

    const compiled = compileEpisodeTimeline(plan, { aspect: '16x9' });
    expect(compiled.shots.length).toBe(plan.shots.length);
    expect(compiled.textPlan.diagrams.length).toBeGreaterThan(0);
    expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);

    // Forward vs reverse evaluation produces identical contexts
    const mid = Math.floor(compiled.totalFrames * 0.5);
    const evA = evaluateCompiledTimeline(compiled, mid);
    evaluateCompiledTimeline(compiled, 0);
    evaluateCompiledTimeline(compiled, compiled.totalFrames - 1);
    const evB = evaluateCompiledTimeline(compiled, mid);
    expect(evA).toEqual(evB);
  });
});

describe('GĐ1 — Pure Deterministic evaluate(t): 100 Random Frames Direct === Sequential (R9)', () => {
  it(
    'matches sequential rendering with 0.000m transform delta and 0 pixel diff across 100 random frames',
    { timeout: 120_000 },
    () => {
      const suites: { slug: string; aspect: '9x16' | '16x9'; count: number; seed: number }[] = [
        { slug: 'bench-05-monologue', aspect: '9x16', count: 25, seed: 101 },
        { slug: 'bench-01-eatery-roles', aspect: '9x16', count: 25, seed: 202 },
        { slug: 'bench-03-living-sit-lie', aspect: '16x9', count: 25, seed: 303 },
        { slug: 'bench-06-group-4', aspect: '16x9', count: 25, seed: 404 },
      ];

      let totalRandomFramesVerified = 0;

      for (const s of suites) {
        const entry = BENCHMARK_CATALOG.find((b) => b.slug === s.slug)!;
        // Generate 25 unique random frames across the episode timeline
        const ctx = loadPipelineContext();
        const parsed = parseAndValidateScript(
          loadBenchmarkMarkdown(entry),
          ctx.manifest,
          ctx.supportedTags,
          ctx.validationOptions
        );
        const timings = generateDeterministicTimings(parsed.script!);
        const plan =
          s.aspect === '9x16'
            ? (buildShortShotPlans(parsed.script!, timings, ctx.manifest)[0] ??
              buildFullShotPlan(parsed.script!, timings, ctx.manifest))
            : buildFullShotPlan(parsed.script!, timings, ctx.manifest);
        const sampleFrames = pickUniqueRandomFrames(plan.total_frames, s.count, s.seed);

        const report = verifyDirectVsSequentialFrames({
          entry,
          aspect: s.aspect,
          sampleFrames,
        });

        totalRandomFramesVerified += report.testedFrames;
        expect(report.testedFrames).toBe(s.count);
        expect(
          report.maxCameraDeltaM,
          `${s.slug}[${s.aspect}] camera delta`
        ).toBeLessThanOrEqual(1e-6);
        expect(
          report.maxTargetDeltaM,
          `${s.slug}[${s.aspect}] target delta`
        ).toBeLessThanOrEqual(1e-6);
        expect(
          report.maxFovDeltaDeg,
          `${s.slug}[${s.aspect}] fov delta`
        ).toBeLessThanOrEqual(1e-6);
        expect(
          report.maxActorPosDeltaM,
          `${s.slug}[${s.aspect}] actor pos delta`
        ).toBeLessThanOrEqual(1e-6);
        expect(
          report.maxActorYawDeltaRad,
          `${s.slug}[${s.aspect}] actor yaw delta`
        ).toBeLessThanOrEqual(1e-6);
        expect(
          report.maxDifferingRgbaBytes,
          `${s.slug}[${s.aspect}] pixel diff bytes`
        ).toBe(0);
      }

      expect(totalRandomFramesVerified).toBe(100);
    }
  );
});
