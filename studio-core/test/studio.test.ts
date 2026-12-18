import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  AudioCatalogSchema,
  ChannelConfigSchema,
  PackManifestSchema,
  StudioConfigSchema,
} from '../src/schemas';
import { seededRandom } from '../src/engine/random';
import { evaluateActionPose, getAllActionNames } from '../src/engine/actions';
import { assertGrounded, isActorBlinking } from '../src/engine/actions/types';
import { buildCaptionGroups } from '../src/engine/WordPopCaptions';
import {
  CHARACTER_PRESETS,
  randomizeCharacterSpec,
} from '../src/content/characters/presets';
import { STORYTELLING_SCENES } from '../src/content/scenes/presets';
import { buildSceneFromSpec } from '../src/engine/scene/SceneBuilder';
import { checkFaceReadabilitySpec } from '../src/engine/face/FaceRig3D';
import { solveTwoBoneArmIK } from '../src/engine/rig/ik';
import {
  assertContact,
  evaluateInteractionSequence,
  parseActChain,
} from '../src/engine/interaction/verbs';
import {
  checkFastActionBudget,
  quantizeFrame,
  resolveActorSampleFrame,
} from '../src/engine/style/quantize';
import { STYLE } from '../src/tokens/style';
import { TIMING } from '../src/tokens/timing';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import {
  buildFullShotPlan,
  buildShortShotPlans,
  computeShotChunkHash,
} from '../../pipeline/planner';
import { runNineGateQa } from '../../pipeline/qaEngine';
import { buildReleasePackage } from '../../pipeline/packager';

const ROOT = process.cwd();
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf-8'));

describe('Méo Cam 3D Studio — End-to-End Verification (v1 M0–M10 & v2 V0–V8)', () => {
  const channelCfg = ChannelConfigSchema.parse(readJson('config/channel.config.json'));
  const studioCfg = StudioConfigSchema.parse(readJson('config/studio.config.json'));
  const manifest = PackManifestSchema.parse(
    readJson('studio-core/src/packs/storytelling/manifest.json')
  );
  const sfxCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/sfx/sfx-catalog.json')
  );
  const bgmCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/bgm/bgm-catalog.json')
  );
  const pilotRaw = fs.readFileSync(path.join(ROOT, 'episodes/lao-hac-pilot/script.md'), 'utf-8');
  const demoRaw = fs.readFileSync(path.join(ROOT, 'episodes/demo-30s/script.md'), 'utf-8');

  it('M0 & V6: validates configs, catalogs, and complete Storytelling manifest (6 scenes, 9 cast)', () => {
    expect(channelCfg.channelName).toBe('Méo Cam Studio');
    expect(studioCfg.fps).toBe(30);
    expect(manifest.status).toBe('complete');
    expect(manifest.environments.length).toBe(6);
    expect(manifest.hero_props.length).toBeGreaterThanOrEqual(5);
    expect(manifest.crowd.length).toBe(9);
  });

  it('M2: all 13 actions pass assertGrounded and deterministic PRNG repeats identically', () => {
    const r1 = seededRandom('host:S001');
    const r2 = seededRandom('host:S001');
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
    expect(isActorBlinking('host', 42)).toBe(isActorBlinking('host', 42));

    for (const action of getAllActionNames()) {
      for (const frame of [0, 7, 15, 29, 45]) {
        const poseA = evaluateActionPose(action, frame, {
          fps: 30,
          mood: 'dramatic',
          characterId: 'host',
          isTalking: true,
          hasProp: true,
        });
        const poseB = evaluateActionPose(action, frame, {
          fps: 30,
          mood: 'dramatic',
          characterId: 'host',
          isTalking: true,
          hasProp: true,
        });
        expect(poseA).toEqual(poseB);
        expect(assertGrounded(poseA).grounded).toBe(true);
      }
    }
  });

  it('V1B: Style Lock enforces 3-band cel, On Twos determinism, fast_action budget, and value hierarchy', () => {
    expect(STYLE.celBands).toBe(3);
    expect(TIMING.step).toBe(2);
    expect(quantizeFrame(10, 2)).toBe(quantizeFrame(11, 2));
    expect(resolveActorSampleFrame(14, { enabled: true })).toBe(
      resolveActorSampleFrame(15, { enabled: true })
    );
    expect(checkFastActionBudget(120, [{ startFrame: 0, endFrame: 7 }]).valid).toBe(true);
    expect(checkFastActionBudget(120, [{ startFrame: 0, endFrame: 29 }]).valid).toBe(false);
    expect(STYLE.valueHierarchy.char.satMul).toBeGreaterThan(STYLE.valueHierarchy.mid.satMul);
    expect(STYLE.valueHierarchy.mid.satMul).toBeGreaterThan(STYLE.valueHierarchy.back.satMul);
  });

  it('V2 & V7: all 9 character archetypes pass G12 face readability and deterministic seed randomization', () => {
    expect(CHARACTER_PRESETS.length).toBe(9);
    for (const c of CHARACTER_PRESETS) {
      const faceCheck = checkFaceReadabilitySpec(c.palette.skin);
      expect(faceCheck.pass).toBe(true);
      expect(faceCheck.eyeSkinContrast).toBeGreaterThanOrEqual(4.5);
    }
    const rndA = randomizeCharacterSpec(777, 'villager');
    const rndB = randomizeCharacterSpec(777, 'villager');
    expect(rndA).toEqual(rndB);
  });

  it('V3: 2-bone IK solver and pure interaction verbs pass assertContact (G13) on twos', () => {
    const ik = solveTwoBoneArmIK(new THREE.Vector3(0.15, -0.2, 0.42), 0.42, 0.42);
    expect(ik.reachable).toBe(true);
    expect(Number.isFinite(ik.elbowBend)).toBe(true);

    const steps = parseActChain('walk_to(desk_front);look_at(oil_lamp);pick_up(oil_lamp);hold(oil_lamp)');
    expect(steps.length).toBe(4);
    const stateA = evaluateInteractionSequence({
      frame: 24,
      shotStartFrame: 0,
      shotEndFrame: 96,
      steps,
      stageMarks: { center: [0, 0, 0.25], desk_front: [0, 0, -0.35] },
      propScenePositions: { oil_lamp: [0.45, 0.9, -1.0] },
    });
    const stateB = evaluateInteractionSequence({
      frame: 25,
      shotStartFrame: 0,
      shotEndFrame: 96,
      steps,
      stageMarks: { center: [0, 0, 0.25], desk_front: [0, 0, -0.35] },
      propScenePositions: { oil_lamp: [0.45, 0.9, -1.0] },
    });
    expect(stateA.quantizedFrameUsed).toBe(stateB.quantizedFrameUsed);
    expect(assertContact(stateA).pass).toBe(true);
  });

  it('V5 & V6: all 6 Storytelling scenes build closed shells with >=3 depth layers and 100% toon-certified meshes', () => {
    expect(STORYTELLING_SCENES.length).toBe(6);
    for (const spec of STORYTELLING_SCENES) {
      for (const tod of ['day', 'dusk', 'night'] as const) {
        const built = buildSceneFromSpec(spec, tod, spec.seed, 'mid');
        expect(built.closedShellValid).toBe(true);
        expect(built.depthLayersPresent).toBeGreaterThanOrEqual(3);
        expect(built.dressingCount).toBeGreaterThanOrEqual(8);
        expect(built.toonAudit.uncertifiedMeshes).toBe(0);
        expect(built.toonAudit.backHullViolations).toBe(0);
      }
    }
  });

  it('M4–M7: parses legacy lao-hac-pilot script.md backwards-compatibly and builds 16:9 + 9:16 plans', () => {
    const parsed = parseAndValidateScript(pilotRaw, manifest);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(parsed.script).not.toBeNull();

    const script = parsed.script!;
    const timings = generateDeterministicTimings(script);
    expect(timings.audio_sr).toBe(48000);

    const planA = buildFullShotPlan(script, timings, manifest);
    const planB = buildFullShotPlan(script, timings, manifest);
    expect(planA).toEqual(planB);
    expect(planA.shots[0]?.camera_intent).toBe('establishing_wide');

    const shorts = buildShortShotPlans(script, timings, manifest);
    expect(shorts.length).toBe(2);
    expect(shorts[0]?.format).toBe('short_9x16');

    const captions = buildCaptionGroups(timings);
    expect(captions.length).toBeGreaterThan(10);
    expect(captions.every((c) => c.endFrame - c.startFrame >= 6)).toBe(true);

    const h1 = computeShotChunkHash(planA.shots[0]!, script, manifest, 'mid');
    const h2 = computeShotChunkHash(planA.shots[0]!, script, manifest, 'mid');
    const h3 = computeShotChunkHash(planA.shots[0]!, script, manifest, 'high');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('V8: demo-30s v2 showcases >=3 scenes, >=3 cast, >=6 verbs, act=/fx= syntax, and passes 21-gate QA (G1–G21)', () => {
    const parsed = parseAndValidateScript(demoRaw, manifest);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    const script = parsed.script!;

    const scenes = new Set(script.lines.map((l) => l.scene));
    const cast = new Set(script.lines.flatMap((l) => [l.speaker, ...(l.partner ? [l.partner] : [])]));
    const verbs = new Set(script.lines.flatMap((l) => (l.act ?? []).map((a) => a.verb)));
    expect(scenes.size).toBeGreaterThanOrEqual(3);
    expect(cast.size).toBeGreaterThanOrEqual(3);
    expect(verbs.size).toBeGreaterThanOrEqual(6);

    const timings = generateDeterministicTimings(script);
    const fullPlan = buildFullShotPlan(script, timings, manifest);
    const { report } = runNineGateQa(script, timings, fullPlan, {
      manifest,
      sfxCatalog,
      bgmCatalog,
    });
    expect(report.gates.length).toBe(21);
    expect(report.overall_pass).toBe(true);
    expect(report.fix_shots).toBe(0);
  });

  it('M6–M9: lao-hac-pilot passes 21-Gate QA and builds compliant release package', () => {
    const script = parseAndValidateScript(pilotRaw, manifest).script!;
    const timings = generateDeterministicTimings(script);
    const fullPlan = buildFullShotPlan(script, timings, manifest);
    const shortPlans = buildShortShotPlans(script, timings, manifest);

    const { report } = runNineGateQa(script, timings, fullPlan, {
      manifest,
      sfxCatalog,
      bgmCatalog,
    });
    expect(report.gates.length).toBe(21);
    expect(report.overall_pass).toBe(true);
    expect(report.fix_shots).toBe(0);

    const pkg = buildReleasePackage(script, fullPlan, shortPlans, report, channelCfg, 1);
    expect(pkg.youtube.title.length).toBeLessThan(100);
    expect(pkg.files.fullVideo).toBe('product/lao-hac-pilot/lao-hac-pilot_full_16x9_v1.mp4');
    expect(pkg.files.shorts.length).toBe(2);
  });

  it('rejects invalid inline emotion tags, invalid mood-action pairings, and invalid v2 act/fx', () => {
    const badScript = `---
slug: bad-test
title: "Invalid test"
pack: storytelling
formats: [long_16x9]
rights: original
sources: []
target_duration_sec: 30
---
## @scene corridor_night
{#L001 mood=sad visual=oil_lamp action=laugh_bounce act=fly_away(sky) fx=laser_beam} [thẻ lạ] Câu này phải fail.
`;
    const res = parseAndValidateScript(badScript, manifest);
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain('MOOD_ACTION_MISMATCH');
    expect(codes).toContain('UNSUPPORTED_INLINE_TAG');
    expect(codes).toContain('INVALID_ACT_VERB');
    expect(codes).toContain('INVALID_FX2D');
  });
});
