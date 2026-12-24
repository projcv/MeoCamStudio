import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { PackManifestSchema } from '../../studio-core/src/schemas';
import storytellingManifestJson from '../../studio-core/src/packs/storytelling/manifest.json';
import { PuppetActor, selectPuppetView } from '../../src/puppet/PuppetActor';
import { resolveCharacter } from '../../src/puppet/fromCharacterSpec';
import { evaluateActionPose } from '../../src/puppet/anim/actionTable';
import { DEFAULT_FACE_STATE } from '../../src/puppet/draw';
import { resolveSubjectAnchorsFromPuppet } from '../../src/camera/subjects';
import { getSceneSpecV3 } from '../../src/scene/specs';
import { frameToSeconds, quantizePoseTime, findShotAtTime } from '../../src/stage/time';
import { toShotSpec } from '../../src/stage/toShotSpec';
import { solveShot } from '../../src/camera/solveShot';

const ROOT = process.cwd();
const STORYTELLING_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('P4 Stage Core Unit Tests', () => {
  it('src/stage/ has ZERO React imports and ZERO non-deterministic calls', () => {
    const files = collectTsFiles(path.join(ROOT, 'src/stage'));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `${file} must not import React`).not.toMatch(/from\s+['"]react['"]/);
      expect(text, `${file} must not call Math.random`).not.toMatch(/Math\.random/);
      expect(text, `${file} must not call Date.now`).not.toMatch(/Date\.now/);
      expect(text, `${file} must not call performance.now`).not.toMatch(/performance\.now/);
    }
  });

  it('frameToSeconds and quantizePoseTime keep 60fps frame 2k === 30fps frame k', () => {
    for (const k of [0, 1, 15, 50, 100, 250, 500]) {
      expect(frameToSeconds(2 * k, 60)).toBeCloseTo(frameToSeconds(k, 30), 10);
      expect(quantizePoseTime(frameToSeconds(2 * k, 60), 12)).toBeCloseTo(
        quantizePoseTime(frameToSeconds(k, 30), 12),
        10
      );
    }
  });

  it('PuppetActor selects views with 8 deg hysteresis, caches redraws, and computes world anchors', () => {
    expect(selectPuppetView(0, null).view).toBe('front');
    expect(selectPuppetView(32, 'front').view).toBe('front'); // within 28 + 8 hysteresis
    expect(selectPuppetView(45, null).view).toBe('three_quarter');
    expect(selectPuppetView(95, null).view).toBe('side');
    expect(selectPuppetView(165, null).view).toBe('back');

    const spec = resolveCharacter('host_meocam');
    const actor = new PuppetActor(spec, {
      canvasFactory: (w, h) => createCanvas(w, h) as unknown as {
        width: number;
        height: number;
        getContext(type: '2d'): never;
      },
    });
    actor.setWorldTransform([1, 0, -0.5], 0);
    const pose = evaluateActionPose('idle', spec, 'front', 0);
    const camPos = new THREE.Vector3(1, 1.4, 3.0);

    actor.update({ cameraPos: camPos, pose, face: DEFAULT_FACE_STATE });
    expect(actor.getRedrawCount()).toBe(1);

    // Identical inputs MUST NOT trigger a second Canvas2D redraw
    actor.update({ cameraPos: camPos, pose, face: DEFAULT_FACE_STATE });
    expect(actor.getRedrawCount()).toBe(1);

    const anchors = actor.getWorldAnchors();
    expect(anchors.footCenter.y).toBeCloseTo(0, 2);
    expect(anchors.headTop.y).toBeGreaterThan(1.4);

    const sceneSpec = getSceneSpecV3('podcast_studio');
    const subject = resolveSubjectAnchorsFromPuppet(
      sceneSpec,
      { id: 'speaker', mark: sceneSpec.stageMarks[0]!.id, heightScale: spec.heightScale },
      anchors
    );
    expect(subject.crown[1]).toBeGreaterThan(1.4);

    actor.dispose();
  });

  it('toShotSpec + solveShot solves every demo-30s shot cleanly in 16:9 and 9:16 with dialogue azimuth within +-60 deg', () => {
    const md = fs.readFileSync(path.join(ROOT, 'episodes/demo-30s/script.md'), 'utf8');
    const parsed = parseAndValidateScript(md, STORYTELLING_MANIFEST);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script).toBeTruthy();
    const timings = generateDeterministicTimings(parsed.script!);
    const plan = buildFullShotPlan(parsed.script!, timings, STORYTELLING_MANIFEST);

    for (const shot of plan.shots) {
      const sceneSpec = getSceneSpecV3(shot.env);
      const spec = toShotSpec(shot, sceneSpec, { fps: 30 });
      expect(Math.abs(spec.angle.azimuth_rel)).toBeLessThanOrEqual(60);

      const solved16 = solveShot(spec, { aspect: '16:9', sceneSpec });
      const solved9 = solveShot(spec, { aspect: '9:16', sceneSpec });
      expect(solved16.keyframes.length).toBeGreaterThan(0);
      expect(solved9.keyframes.length).toBeGreaterThan(0);
      expect(Number.isFinite(solved16.C[0])).toBe(true);
      expect(Number.isFinite(solved9.C[0])).toBe(true);
    }

    const found0 = findShotAtTime(plan, 0);
    expect(found0.index).toBe(0);
    expect(found0.shot.shot_id).toBe(plan.shots[0]!.shot_id);
  });

  it(
    'render.html produces pixel-identical frames for direct seek vs sequential (0, 100, 500) and 60fps 2k vs 30fps k',
    async () => {
      const { launchStageBrowser } = await import('../../scripts/lib/chromium');
      const md = fs.readFileSync(path.join(ROOT, 'episodes/demo-30s/script.md'), 'utf8');
      const parsed = parseAndValidateScript(md, STORYTELLING_MANIFEST);
      const timings = generateDeterministicTimings(parsed.script!);
      const plan = buildFullShotPlan(parsed.script!, timings, STORYTELLING_MANIFEST);

      const browser = await launchStageBrowser();
      const pageErrors: string[] = [];
      try {
        const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto('http://127.0.0.1:3000/render.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => Boolean((window as unknown as { __stageReady?: boolean }).__stageReady), {
          timeout: 20_000,
        });

        const result = await page.evaluate(
          async ({ planArg, timingsArg }) => {
            const bridge = (window as unknown as { __stage: {
              load(opts: unknown): Promise<{ totalFrames: number; rendererName: string }>;
              renderFrame(n: number): { cameraPos: number[]; cameraTarget: number[]; cameraFov: number; drawCalls: number; shotId: string };
              getFrameHash(): string;
              dispose(): void;
            } }).__stage;

            // 1. Direct seek at 30fps (frames 0, 100, 500)
            const info30 = await bridge.load({
              plan: planArg,
              timings: timingsArg,
              aspect: '16:9',
              quality: 'low',
              outputFps: 30,
              width: 480,
              height: 270,
              showSafeArea: false,
            });

            const directTargets = [0, 100, 500];
            const directHashes: Record<number, string> = {};
            const directMetas: Record<number, { cameraPos: number[]; cameraTarget: number[]; cameraFov: number; drawCalls: number }> = {};
            for (const f of directTargets) {
              const m = bridge.renderFrame(f);
              directHashes[f] = bridge.getFrameHash();
              directMetas[f] = { cameraPos: m.cameraPos, cameraTarget: m.cameraTarget, cameraFov: m.cameraFov, drawCalls: m.drawCalls };
            }

            // 2. Fresh stage sequential render 0..500 (stepped through intermediate frames)
            await bridge.load({
              plan: planArg,
              timings: timingsArg,
              aspect: '16:9',
              quality: 'low',
              outputFps: 30,
              width: 480,
              height: 270,
              showSafeArea: false,
            });
            const seqHashes: Record<number, string> = {};
            for (let f = 0; f <= 500; f += 25) {
              bridge.renderFrame(f);
              if (directTargets.includes(f)) {
                seqHashes[f] = bridge.getFrameHash();
              }
            }

            // 3. Fresh stage at 60fps: frame 2k MUST match 30fps frame k pixel-for-pixel
            await bridge.load({
              plan: planArg,
              timings: timingsArg,
              aspect: '16:9',
              quality: 'low',
              outputFps: 60,
              width: 480,
              height: 270,
              showSafeArea: false,
            });
            const fps60Hashes: Record<number, string> = {};
            const fps60Metas: Record<number, { cameraPos: number[]; cameraTarget: number[]; cameraFov: number }> = {};
            for (const k of directTargets) {
              const m = bridge.renderFrame(2 * k);
              fps60Hashes[k] = bridge.getFrameHash();
              fps60Metas[k] = { cameraPos: m.cameraPos, cameraTarget: m.cameraTarget, cameraFov: m.cameraFov };
            }

            bridge.dispose();
            return { info30, directHashes, directMetas, seqHashes, fps60Hashes, fps60Metas };
          },
          { planArg: plan, timingsArg: timings }
        );

        expect(pageErrors).toEqual([]);
        expect(result.info30.totalFrames).toBeGreaterThan(500);
        for (const f of [0, 100, 500]) {
          expect(result.directHashes[f], `direct vs sequential frame ${f}`).toBe(result.seqHashes[f]);
          expect(result.fps60Hashes[f], `60fps 2*${f} vs 30fps ${f}`).toBe(result.directHashes[f]);
          expect(result.fps60Metas[f]!.cameraPos).toEqual(result.directMetas[f]!.cameraPos);
          expect(result.fps60Metas[f]!.cameraTarget).toEqual(result.directMetas[f]!.cameraTarget);
          expect(result.fps60Metas[f]!.cameraFov).toEqual(result.directMetas[f]!.cameraFov);
          expect(result.directMetas[f]!.drawCalls).toBeLessThanOrEqual(250);
        }
      } finally {
        await browser.close();
      }
    },
    60_000
  );
});
