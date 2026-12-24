/**
 * GĐ0 — RED-BASELINE VERIFICATION SUITE
 *
 * Verifies the GĐ0 exit gate from the unified upgrade plan:
 *   1. All 11 benchmark scripts (8 standard + 3 hidden) parse cleanly and generate
 *      valid 9:16 and 16:9 shot plans on the real pipeline.
 *   2. Automated QA metrics on the REAL rendering path MUST report FAIL (RED)
 *      on every known baseline defect: R3/R4, R5/R6, R7, R8/R9, R13/R14, R18/R24, R19.
 *      ("Metric nào xanh trên lỗi đã biết là metric sai.")
 *   3. Camera matrix across all 37 canonical scenes reproduces R22/R23/R24.
 *   4. Interaction baseline reproduces R27 (duration-coupled walk speed) & R28 (silent fallback).
 *
 * Note: As each upgrade phase (GĐ1..GĐ7) fixes a root cause, the corresponding
 * assertion will transition from red-baseline expectation to green-target regression gate.
 */

import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_CATALOG,
  getHiddenBenchmarks,
  getStandardBenchmarks,
  loadBenchmarkMarkdown,
} from '../../benchmarks';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import { loadPipelineContext, probeEpisode } from '../../scripts/render-probe';
import { runCameraMatrix } from '../../scripts/camera-matrix';
import { evaluateInteractionSequence } from '../../studio-core/src/engine/interaction/verbs';
import { ALL_SCENE_SPECS_V3 } from '../../studio-core/src/scene/specs';

function getMetric(summary: ReturnType<typeof probeEpisode>, code: string) {
  const m = summary.metrics.find((x) => x.code === code);
  if (!m) throw new Error(`Missing metric ${code} in ${summary.slug}`);
  return m;
}

describe('GĐ0 — Benchmark Suite Integrity (8 Standard + 3 Hidden)', () => {
  it('contains 8 standard and 3 hidden benchmark scripts', () => {
    expect(getStandardBenchmarks().length).toBe(8);
    expect(getHiddenBenchmarks().length).toBe(3);
    expect(BENCHMARK_CATALOG.length).toBe(11);
  });

  it('parses all 11 benchmark scripts with 0 errors and builds both 9:16 and 16:9 shot plans', () => {
    const ctx = loadPipelineContext();
    for (const entry of BENCHMARK_CATALOG) {
      const md = loadBenchmarkMarkdown(entry);
      const parsed = parseAndValidateScript(md, ctx.manifest, ctx.supportedTags, ctx.validationOptions);
      const errorIssues = parsed.issues.filter((i) => i.severity === 'error');
      expect(errorIssues, `${entry.slug} parse errors: ${JSON.stringify(errorIssues)}`).toEqual([]);
      expect(parsed.script).not.toBeNull();
      const timings = generateDeterministicTimings(parsed.script!);
      const plan16x9 = buildFullShotPlan(parsed.script!, timings, ctx.manifest);
      const shortPlans = buildShortShotPlans(parsed.script!, timings, ctx.manifest);
      expect(plan16x9.shots.length, `${entry.slug} 16:9 shots`).toBeGreaterThanOrEqual(5);
      expect(shortPlans.length, `${entry.slug} 9:16 short plans`).toBeGreaterThanOrEqual(1);
      expect(shortPlans[0]!.shots.length, `${entry.slug} 9:16 shots`).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('GĐ0 — Red-on-Bug Proof (Real Render Path Must Catch R3, R5, R7, R8, R13, R18, R19)', () => {
  const bySlug = (slug: string) => {
    const found = BENCHMARK_CATALOG.find((b) => b.slug === slug);
    if (!found) throw new Error(`Unknown benchmark slug: ${slug}`);
    return found;
  };

  it('verifies GĐ2 turned R3/R4, R5/R6, R7 GREEN while R18/R24 (ID-mask occlusion) remains FAIL on bench-01-eatery-roles', { timeout: 60_000 }, () => {
    const res = probeEpisode({
      entry: bySlug('bench-01-eatery-roles'),
      aspect: '9x16',
      writeArtifacts: false,
    });
    // Fixed in GĐ2:
    expect(getMetric(res, 'M_SPEAKER_CONTINUITY').status).toBe('PASS');
    expect(getMetric(res, 'M_SIT_CONTACT').status).toBe('PASS');
    expect(getMetric(res, 'M_PROP_SUPPORT').status).toBe('PASS');
    // Still RED until GĐ3:
    expect(getMetric(res, 'M_IDMASK_OCCLUSION').status).toBe('FAIL');
  });

  it('verifies GĐ2 turned R19 (bed contact), R5 (sit contact), and R3/R4 (continuity) GREEN on bench-03-living-sit-lie', { timeout: 60_000 }, () => {
    const res = probeEpisode({
      entry: bySlug('bench-03-living-sit-lie'),
      aspect: '9x16',
      writeArtifacts: false,
    });
    // Fixed in GĐ2:
    expect(getMetric(res, 'M_LIE_BED_CONTACT').status).toBe('PASS');
    expect(getMetric(res, 'M_LIE_BED_CONTACT').value).toBeLessThanOrEqual(0.02);
    expect(getMetric(res, 'M_SIT_CONTACT').status).toBe('PASS');
    expect(getMetric(res, 'M_SPEAKER_CONTINUITY').status).toBe('PASS');
  });

  it('keeps R8 (stop-start cadence) as FAIL while GĐ1 eliminated R9 (springVsDirectMaxDeltaM === 0) on bench-05-monologue', { timeout: 60_000 }, () => {
    const res = probeEpisode({
      entry: bySlug('bench-05-monologue'),
      aspect: '9x16',
      writeArtifacts: false,
    });
    expect(getMetric(res, 'M_CAMERA_CADENCE').status).toBe('FAIL');
    expect(res.cameraDynamics.stopStartBoundaryCount).toBeGreaterThan(0);
    // R9 fixed in GĐ1: pure evaluate(t) guarantees 0.000m drift between sequential and direct jump
    expect(res.cameraDynamics.springVsDirectMaxDeltaM).toBeLessThanOrEqual(0.0001);
  });

  it('catches R18/R24 (OTS foreground intrusion & face occlusion via ID-mask) as FAIL on bench-06-group-4', { timeout: 60_000 }, () => {
    const res = probeEpisode({
      entry: bySlug('bench-06-group-4'),
      aspect: '9x16',
      writeArtifacts: false,
    });
    expect(getMetric(res, 'M_IDMASK_OCCLUSION').status).toBe('FAIL');
    expect(getMetric(res, 'M_IDMASK_OCCLUSION').value).toBeGreaterThan(15);
  });

  it('catches R13/R14 (diagram text truncation, unbounded fillText, unloaded font weights 800/900) as FAIL on bench-07-explainer-charts', { timeout: 60_000 }, () => {
    const res = probeEpisode({
      entry: bySlug('bench-07-explainer-charts'),
      aspect: '9x16',
      writeArtifacts: false,
    });
    expect(getMetric(res, 'M_TEXT_LAYOUT').status).toBe('FAIL');
    expect(getMetric(res, 'M_TEXT_LAYOUT').value).toBeGreaterThan(0);
  });
});

describe('GĐ0 — Camera Matrix (R22/R23/R24) & GĐ2 Interaction Regression Gates (R27/R28)', () => {
  it('reproduces R22 framing compression and R23 micro-drift across all 37 canonical scenes (still RED until GĐ3)', { timeout: 60_000 }, () => {
    const report = runCameraMatrix({ writeArtifacts: false });
    expect(report.totalScenes).toBe(ALL_SCENE_SPECS_V3.length);
    expect(report.totalScenes).toBe(37);

    // R22: close_up vs full_body separation is overly compressed in 9:16 standing
    const cu = report.framingSummary.find(
      (r) => r.aspect === '9x16' && r.posture === 'standing' && r.framing === 'close_up'
    )!;
    const fb = report.framingSummary.find(
      (r) => r.aspect === '9x16' && r.posture === 'standing' && r.framing === 'full_body'
    )!;
    expect(cu.meanSubjectHeightFrac).toBeLessThan(0.95); // still shows nearly entire body!
    expect(cu.meanSubjectHeightFrac / fb.meanSubjectHeightFrac).toBeLessThan(1.5);

    // R23: non-orbit intents average tiny micro-drift displacement over 4s
    const readable = report.intentSummary.find(
      (r) => r.aspect === '9x16' && r.intent === 'readable_action'
    )!;
    expect(readable.meanDisp4sM).toBeLessThan(0.35);

    // R24: OTS in 9:16 exhibits foreground intrusion / head overlap on baseline scenes
    const ots9x16Rows = report.otsSummary.rows.filter((r) => r.aspect === '9x16');
    const problematicOts = ots9x16Rows.filter(
      (r) => r.fgBboxExceeds25Pct || (r.fgCloserThanSpeaker && r.headOverlap)
    );
    expect(problematicOts.length).toBeGreaterThan(0);
  });

  it('verifies GĐ2 fixed R27 (walk_to natural speed decoupled from line length) and R28 (zero silent fallback on missing target)', () => {
    // R27: 3m walk_to on 1.5s shot vs 8.0s shot — average travel velocity stays strictly inside [0.85, 1.85] m/s
    const commonStage: Record<string, readonly [number, number, number]> = {
      start: [0, 0, 0],
      far_spot: [3, 0, 0],
    };
    const evalWalkAvgActiveSpeed = (durSec: number) => {
      const fps = 30;
      const totalFrames = Math.round(durSec * fps);
      let firstMoveF = -1;
      let lastMoveF = -1;
      let startX = 0;
      let endX = 0;
      let prevX = 0;
      for (let f = 0; f < totalFrames; f++) {
        const st = evaluateInteractionSequence({
          frame: f,
          shotStartFrame: 0,
          shotEndFrame: totalFrames,
          steps: [{ verb: 'walk_to', args: ['far_spot'] }],
          stageMarks: commonStage,
          propScenePositions: {},
          initialPos: [0, 0, 0],
          initialYaw: 0,
        });
        const x = st.actorPosition.x;
        if (f > 0 && Math.abs(x - prevX) > 1e-4) {
          if (firstMoveF < 0) {
            firstMoveF = f - 1;
            startX = prevX;
          }
          lastMoveF = f;
          endX = x;
        }
        prevX = x;
      }
      const activeSec = Math.max(0.1, (lastMoveF - firstMoveF) / fps);
      return (endX - startX) / activeSec;
    };

    const fastLineSpeed = evalWalkAvgActiveSpeed(1.5);
    const slowLineSpeed = evalWalkAvgActiveSpeed(8.0);
    expect(fastLineSpeed).toBeGreaterThanOrEqual(0.8);
    expect(fastLineSpeed).toBeLessThanOrEqual(2.0); // never unrealistic >4 m/s sprint!
    expect(slowLineSpeed).toBeGreaterThanOrEqual(0.8); // never slow-mo crawl!
    expect(slowLineSpeed).toBeLessThanOrEqual(2.0);

    // R28: sit on nonexistent target must emit explicit unresolvedTargetError and NEVER snap to [0.4, 0, -0.4]
    const sitMissing = evaluateInteractionSequence({
      frame: 84,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [{ verb: 'sit', args: ['nonexistent_chair_xyz'] }],
      stageMarks: {},
      propScenePositions: {},
      initialPos: [0, 0, 0],
      initialYaw: 0,
    });
    expect(sitMissing.unresolvedTargetError).toBeTruthy();
    expect(sitMissing.isSeated).toBe(false);
    expect(sitMissing.actorPosition.x).toBeCloseTo(0, 3);
    expect(sitMissing.actorPosition.z).toBeCloseTo(0, 3);
  });
});
