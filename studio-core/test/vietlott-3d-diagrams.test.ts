import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { runNineGateQa } from '../../pipeline/qaEngine';
import { validateShotPlanPreRender } from '../../pipeline/qaPreRender';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
} from '../../src/studio/projectRegistry';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxJson from '../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import vietlottScriptRaw from '../../episodes/vietlott-xac-suat-3d/script.md?raw';
import {
  ExplainerDiagram3DStage,
  computeDiagramTingTimeSec,
  shouldRenderDiagramIn3D,
} from '../src/engine/props/ExplainerDiagram3D';
import { mixDiagramTingIntoStereo } from '../../src/studio/diagramChimeAudio';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const RUNTIME = buildRuntimePackManifest(BASE_MANIFEST, createDefaultProjectWorkspace());
const KNOWN_OBJECTS = new Set<string>(mergeAssetCatalog([]).map((a) => a.assetId));

describe('3D Diegetic Explainer Charts, Slot-Reel "TING!" Counter & Vietlott Episode', () => {
  it('auto-clears @diagram after a single dialogue line by default (fixes sticky-across-video bug) unless persist=true', () => {
    const script = `---
slug: diagram-scope-check
title: "Check Shot-Scoped Diagrams"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16]
rights: original
sources: ["Internal"]
target_duration_sec: 20
bgm: bgm_storytelling_lantern
highlights:
  - { id: h1, from: L001, to: L004, title: "Scope" }
---

## @scene tra_da_via_he time=day
@diagram stat style=slot title="Mega 6/45" value="1 / 8.145.060" pos=top
{#L001 mood=witty speaker=ong_giao cam=readable_action visual=host action=point} Cảnh một có máy quay số ba chiều.
{#L002 mood=surprised speaker=host_meocam cam=reaction visual=host action=shock_jump} Cảnh hai không khai báo diagram nên phải tự ẩn sạch!
@diagram bar persist=true title="Giữ hai cảnh" data="A:10|B:20" pos=top
{#L003 mood=neutral speaker=ong_giao cam=low_angle visual=host action=point} Cảnh ba có persist nên giữ sang cảnh bốn.
{#L004 mood=happy speaker=host_meocam cam=establishing_wide visual=host action=wave} Cảnh bốn vẫn giữ biểu đồ vì persist=true.
`;
    const parsed = parseAndValidateScript(script, RUNTIME, voiceProfilesJson.supported_tags, KNOWN_OBJECTS);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const lines = parsed.script!.lines;
    expect(lines[0]!.diagram?.style).toBe('slot');
    expect(lines[1]!.diagram).toBeUndefined(); // Auto-cleared!
    expect(lines[2]!.diagram?.persist).toBe(true);
    expect(lines[3]!.diagram?.title).toBe('Giữ hai cảnh');
  });

  it('parses Vietlott 3D Probability Explainer with 0 errors/warnings, passes 21/21 QA gates, and mixes 3D charts with clean diagram-free shots', () => {
    const parsed = parseAndValidateScript(
      vietlottScriptRaw,
      RUNTIME,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECTS
    );
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    const warnings = parsed.issues.filter((i) => i.severity === 'warning');
    expect(errors, `Errors: ${JSON.stringify(errors)}`).toEqual([]);
    expect(warnings, `Warnings: ${JSON.stringify(warnings)}`).toEqual([]);

    const script = parsed.script!;
    expect(script.lines).toHaveLength(13);
    // Verify clean diagram-free storytelling beats (L001, L004, L008, L013) never get cluttered!
    expect(script.lines[0]!.diagram).toBeUndefined();
    expect(script.lines[3]!.diagram).toBeUndefined();
    expect(script.lines[7]!.diagram).toBeUndefined();
    expect(script.lines[12]!.diagram).toBeUndefined();

    // Verify 3D slot-reel, 3D bar, 3D compare, 3D pie, 3D gauge, and 3D ledger beats
    expect(script.lines[1]!.diagram?.style).toBe('slot');
    expect(script.lines[2]!.diagram?.value).toBe('1 / 28.989.675');
    expect(script.lines[4]!.diagram?.type).toBe('bar');
    expect(script.lines[6]!.diagram?.type).toBe('compare');
    expect(script.lines[9]!.diagram?.type).toBe('pie');
    expect(script.lines[10]!.diagram?.type).toBe('gauge');
    expect(script.lines[11]!.diagram?.type).toBe('ledger');

    const timings = generateDeterministicTimings(script);
    const plan = buildFullShotPlan(script, timings, RUNTIME);
    const qa = runNineGateQa(script, timings, plan, {
      manifest: RUNTIME,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
    });
    const failed = qa.report.gates.filter((g) => g.status === 'fix');
    expect(failed, `Failed gates: ${JSON.stringify(failed)}`).toEqual([]);
    expect(qa.report.overall_pass).toBe(true);

    const pre = validateShotPlanPreRender(plan, '9:16');
    expect(pre.violations.filter((v) => v.severity === 'critical')).toEqual([]);
  });

  it('animates 3D slot-reel cylindrical drums, fires TING burst on lock-in, renders all 3D chart archetypes, and mixes clean stereo TING audio', () => {
    const stage = new ExplainerDiagram3DStage();
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);
    cam.position.set(0, 1.5, 4.2);
    cam.lookAt(0, 1.2, 0);
    cam.updateMatrixWorld(true);

    const slotDiag = {
      type: 'stat' as const,
      style: 'slot' as const,
      title: 'Jackpot 1 Power 6/55',
      value: '1 / 28.989.675',
      subtitle: 'Gần 29 triệu vé mới có 1 vé trúng',
      items: [],
      position: 'top' as const,
      accent: '#ef4444',
    };
    expect(shouldRenderDiagramIn3D(slotDiag)).toBe(true);
    const tingAt = computeDiagramTingTimeSec(slotDiag, 4.8);
    expect(tingAt).toBeGreaterThan(1.0);
    expect(tingAt).toBeLessThan(2.8);

    // Mid-spin before TING: visible, reels still spinning
    const midSpin = stage.updateFrame(slotDiag, {
      camera: cam,
      actorWorldPos: [0, 0, 0],
      actorHeadTopY: 1.75,
      isPortrait: true,
      shotElapsedSec: 0.45,
      shotDurationSec: 4.8,
    });
    expect(midSpin.visible).toBe(true);
    expect(midSpin.totalReels).toBe(9); // 1,2,8,9,8,9,6,7,5
    expect(midSpin.lockedReels).toBeLessThan(midSpin.totalReels);
    expect(midSpin.isTingActive).toBe(false);
    expect(stage.root.getObjectByName('slot_reel_drum_0')).toBeTruthy();

    // Right after TING lock-in: all reels locked + golden halo ring burst active!
    const atTing = stage.updateFrame(slotDiag, {
      camera: cam,
      actorWorldPos: [0, 0, 0],
      actorHeadTopY: 1.75,
      isPortrait: true,
      shotElapsedSec: tingAt + 0.08,
      shotDurationSec: 4.8,
    });
    expect(atTing.lockedReels).toBe(atTing.totalReels);
    expect(atTing.isTingActive).toBe(true);
    expect(atTing.justTriggeredTing).toBe(true);
    const burstRing = stage.root.getObjectByName('diagram_ting_ring');
    expect(burstRing?.visible).toBe(true);

    // Verify 3D Bar, Pie, Gauge, and Holo Compare archetypes build & animate cleanly
    const extraDiagrams = [
      {
        type: 'bar' as const,
        style: '3d' as const,
        title: 'So sánh độ hiếm',
        items: [
          { label: 'Sét đánh', value: 58 },
          { label: 'Mega 6/45', value: 3.6 },
          { label: 'Power 6/55', value: 1 },
        ],
        unit: 'x',
        position: 'top' as const,
      },
      {
        type: 'pie' as const,
        style: '3d' as const,
        title: '10.000đ đi đâu?',
        items: [
          { label: 'Quỹ thưởng', value: 55 },
          { label: 'Ngân sách', value: 30 },
          { label: 'Vận hành', value: 15 },
        ],
        position: 'top' as const,
      },
      {
        type: 'gauge' as const,
        style: '3d' as const,
        title: 'Hoàn vốn',
        items: [
          { label: 'Hoàn vốn', value: 55 },
          { label: 'Max', value: 100 },
        ],
        position: 'top' as const,
      },
      {
        type: 'compare' as const,
        style: '3d' as const,
        title: 'Power 6/55 vs Tung xu',
        items: [
          { label: 'Power 6/55', detail: '1 / 28.989.675' },
          { label: 'Tung xu', detail: '25 lần ngửa liên tiếp' },
        ],
        position: 'top' as const,
      },
    ];

    for (const d of extraDiagrams) {
      const ev = stage.updateFrame(d, {
        camera: cam,
        actorWorldPos: [0, 0, 0],
        actorHeadTopY: 1.75,
        isPortrait: true,
        shotElapsedSec: 2.2,
        shotDurationSec: 4.5,
      });
      expect(ev.visible).toBe(true);
      expect(Number.isFinite(ev.worldCenter.x)).toBe(true);
      expect(Number.isFinite(ev.worldCenter.y)).toBe(true);
      expect(Number.isFinite(ev.worldCenter.z)).toBe(true);
    }

    // Hides completely when shot has no diagram
    const hidden = stage.updateFrame(undefined, {
      camera: cam,
      actorWorldPos: [0, 0, 0],
      actorHeadTopY: 1.75,
      isPortrait: true,
      shotElapsedSec: 0.5,
      shotDurationSec: 4.0,
    });
    expect(hidden.visible).toBe(false);
    expect(stage.root.visible).toBe(false);
    stage.dispose();

    // Verify offline PCM "TING!" bell chime produces crisp non-zero finite audio right at tingAt
    const sr = 48000;
    const left = new Float32Array(sr * 3);
    const right = new Float32Array(sr * 3);
    mixDiagramTingIntoStereo(left, right, sr, 1.0, 0.24);
    let peak = 0;
    for (let i = sr; i < sr + 10000; i++) {
      expect(Number.isFinite(left[i]!)).toBe(true);
      peak = Math.max(peak, Math.abs(left[i]!));
    }
    expect(peak).toBeGreaterThan(0.12);
    expect(peak).toBeLessThan(0.95);
  });
});
