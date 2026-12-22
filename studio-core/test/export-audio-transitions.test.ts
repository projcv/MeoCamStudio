import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxCatalogJson from '../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import { LightingController3D, LIGHTING_PRESETS as LIGHTING_PROFILES } from '../src/engine/environment/LightingController3D';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
} from '../../src/studio/projectRegistry';
import { buildAgentScriptPromptMarkdown } from '../../src/studio/agentScriptGuide';
import { applyTtsDurationsToTimings } from '../../src/studio/lipSync';
import {
  ACTION_IDS,
  ACT_VERBS,
  BGM_IDS,
  CHARACTER_IDS,
  FX_IDS,
  LIGHTING_PRESETS,
  LIGHTING_PRESET_ALIASES,
  OBJECT_3D_IDS,
  PROP_IDS,
  SCENE_IDS,
  SFX_IDS,
  WEATHER_PRESETS,
  resolveLightingPreset,
} from '../../src/studio/studioRegistry';
import {
  AUDIO_SAMPLE_RATE,
  decodeWavToStereoPcm,
  encodeStereoPcmToWav,
  extractAudioTimelineFromPlan,
  linearToDb,
  measureIntegratedLufs,
  mixThreeTrackMasterPcm,
  synthesizeBgmLoopPcm,
  synthesizeSfxPcm,
  type StereoPcmBuffer,
} from '../../src/studio/audioMixer';
import { buildFfmpegThreeTrackFilterGraph } from '../../src/server/ffmpegService';
import {
  compositeSceneTransition,
  resolveShotTransition,
} from '../../src/studio/sceneTransition';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const WORKSPACE = createDefaultProjectWorkspace();
const RUNTIME_MANIFEST = buildRuntimePackManifest(BASE_MANIFEST, WORKSPACE);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);

function makeTonePcm(freqHz: number, durationSec: number, amplitude: number, sr = AUDIO_SAMPLE_RATE): StereoPcmBuffer {
  const total = Math.round(durationSec * sr);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const s = Math.sin((2 * Math.PI * freqHz * i) / sr) * amplitude;
    left[i] = s;
    right[i] = s;
  }
  return { sampleRate: sr, left, right };
}

describe('CỤM 4 & CỤM 5 — SSOT Registry, 3-Track Audio Mix & Real Transitions', () => {
  it('SSOT exports all canonical registries and zero-drift Skill markdown matches Linter', () => {
    expect(LIGHTING_PRESETS.length).toBe(13);
    expect(WEATHER_PRESETS.length).toBe(15);
    expect(CHARACTER_IDS.length).toBeGreaterThanOrEqual(20);
    expect(SCENE_IDS.length).toBe(37);
    expect(PROP_IDS.length).toBeGreaterThanOrEqual(30);
    expect(OBJECT_3D_IDS.length).toBeGreaterThanOrEqual(100);
    expect(FX_IDS.length).toBe(17);
    expect(SFX_IDS.length).toBe(21);
    expect(BGM_IDS.length).toBe(10);
    expect(ACTION_IDS.length).toBe(54);
    expect(ACT_VERBS.length).toBe(60);

    // @lighting standard 10 + neon + storm_dark + cool_indoor -> cold_indoor alias
    const requiredStandard = [
      'daylight',
      'sunset',
      'sunrise',
      'night',
      'moonlight',
      'warm_indoor',
      'cold_indoor',
      'dramatic',
      'cinematic',
      'stage',
      'neon',
      'storm_dark',
    ];
    for (const p of requiredStandard) {
      expect(LIGHTING_PRESETS).toContain(p);
      expect(resolveLightingPreset(p)).toBe(p);
    }
    expect(LIGHTING_PRESET_ALIASES.cool_indoor).toBe('cold_indoor');
    expect(resolveLightingPreset('cool_indoor')).toBe('cold_indoor');

    // Verify Skill documentation generated from SSOT contains every lighting/weather/sfx/bgm/fx token
    const skillMd = buildAgentScriptPromptMarkdown({
      workspace: WORKSPACE,
      manifest: RUNTIME_MANIFEST,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
      targetFormat: '9x16',
    });

    for (const preset of LIGHTING_PRESETS) {
      expect(skillMd).toContain(preset);
    }
    for (const w of WEATHER_PRESETS) {
      expect(skillMd).toContain(w);
    }
    for (const sfx of SFX_IDS) {
      expect(skillMd).toContain(`\`${sfx}\``);
    }
    for (const bgm of BGM_IDS) {
      expect(skillMd).toContain(`\`${bgm}\``);
    }
    for (const fx of FX_IDS) {
      expect(skillMd).toContain(`\`${fx}\``);
    }
  });

  it('@lighting maps cool_indoor -> cold_indoor in parser & LightingController3D and supports neon & storm_dark', () => {
    const md = `---
slug: test-lighting-aliases
title: "Kiểm thử preset ánh sáng chuẩn và alias"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Unit test"]
target_duration_sec: 20
bgm: bgm_storytelling_lantern
highlights:
  - { id: h1, from: L001, to: L003, title: "Ánh sáng" }
---

## @scene modern_office time=day
@lighting cool_indoor intensity=1.1 duration=1.0
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Thử ánh sáng cool_indoor được map sang cold_indoor.

## @scene night_street_neon time=night
@transition fade
@lighting neon intensity=1.3 duration=1.0
@bgm bgm_modern_lofi
{#L002 mood=witty speaker=host_meocam cam=reaction visual=host action=wave sfx=traffic_city,phone_ring} Phố đêm neon rực rỡ sắc màu!

## @scene village_yard time=night
@transition wipe
@lighting storm_dark intensity=0.9 duration=1.0
{#L003 mood=dramatic speaker=host_meocam cam=low_angle visual=host action=point sfx=thunder_distant pause=2.2} Bão tối ập về ngay trên sân làng!
`;
    const parsed = parseAndValidateScript(md, RUNTIME_MANIFEST, voiceProfilesJson.supported_tags, {
      knownObjectIds: new Set(OBJECT_3D_IDS),
    });
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script?.lines[0]?.lighting?.preset).toBe('cold_indoor');
    expect(parsed.script?.lines[1]?.lighting?.preset).toBe('neon');
    expect(parsed.script?.lines[2]?.lighting?.preset).toBe('storm_dark');

    // Verify LightingController3D resolves cool_indoor identically to cold_indoor
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#222222');
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.0);
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#333333', 0.6);
    const rimLight = new THREE.DirectionalLight('#ffffff', 0.5);
    scene.add(keyLight, hemiLight, rimLight);

    const ctrl = new LightingController3D();
    ctrl.captureBaseline(scene, { keyLight, hemiLight, rimLight });
    ctrl.apply({
      scene,
      lighting: { preset: 'cool_indoor', intensity: 1.0, enabled: true, duration_sec: 0.5 },
      shotElapsedSec: 1.0,
    });
    expect(ctrl.getActiveState().preset).toBe('cold_indoor');
    expect(LIGHTING_PROFILES.cool_indoor.keyColor).toBe(LIGHTING_PROFILES.cold_indoor.keyColor);
  });

  it('honors pause=<sec> as real silent time in timings even when real TTS audio durations are applied', () => {
    const md = `---
slug: test-pause-timing
title: "Kiểm thử khoảng lặng pause thật"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Unit test"]
target_duration_sec: 15
bgm: bgm_storytelling_lantern
highlights:
  - { id: h1, from: L001, to: L002, title: "Pause test" }
---

## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk pause=2.4} Câu đầu tiên dừng lại hai phẩy tư giây.
{#L002 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk pause=1.5} Câu thứ hai sau khoảng lặng thật.
`;
    const parsed = parseAndValidateScript(md, RUNTIME_MANIFEST, voiceProfilesJson.supported_tags);
    expect(parsed.script).not.toBeNull();
    const base = generateDeterministicTimings(parsed.script!);

    // Verify base deterministic timings honor exact pause=2.4 between L001.end and L002.start
    expect(base.lines[1]!.start - base.lines[0]!.end).toBeCloseTo(2.4, 2);

    // Apply real TTS durations with lineMeta carrying pauseSec
    const ttsApplied = applyTtsDurationsToTimings(
      base,
      {
        L001: {
          lineId: 'L001',
          text: parsed.script!.lines[0]!.displayText,
          voice: 'binh',
          audioUrl: '/tts-cache/l1.wav',
          durationSec: 2.1,
          sampleRate: 24000,
          envelopeFps: 30,
          envelope: [0.5, 0.4],
          mode: 'vieneu',
        },
        L002: {
          lineId: 'L002',
          text: parsed.script!.lines[1]!.displayText,
          voice: 'binh',
          audioUrl: '/tts-cache/l2.wav',
          durationSec: 1.8,
          sampleRate: 24000,
          envelopeFps: 30,
          envelope: [0.5, 0.4],
          mode: 'vieneu',
        },
      },
      {
        lineMeta: {
          L001: { speaker: 'host_meocam', shotBreakBefore: false, pauseSec: 2.4 },
          L002: { speaker: 'host_meocam', shotBreakBefore: false, pauseSec: 1.5 },
        },
      }
    );

    const gapBetweenLines = ttsApplied.lines[1]!.start - ttsApplied.lines[0]!.end;
    expect(gapBetweenLines).toBeCloseTo(2.4, 2);
    expect(ttsApplied.total_sec - ttsApplied.lines[1]!.end).toBeGreaterThanOrEqual(1.5);
  });

  it('mixes Track 1 (-14 LUFS voice), Track 2 (multi-SFX -8dB), and Track 3 (BGM crossfade + -11dB auto-ducking)', () => {
    // Quiet speaker (-28 dBFS) vs loud speaker (-6 dBFS)
    const quietClip = makeTonePcm(260, 1.5, 0.04);
    const loudClip = makeTonePcm(340, 1.5, 0.55);

    const result = mixThreeTrackMasterPcm({
      durationSec: 8.0,
      sampleRate: AUDIO_SAMPLE_RATE,
      voiceClips: [
        { id: 'L001', startSec: 0.6, pcm: quietClip },
        // Real 2.5s silent pause between 2.1s and 4.6s!
        { id: 'L002', startSec: 4.6, pcm: loudClip },
      ],
      sfxCues: [
        { id: 'door_creak', startSec: 0.5 },
        { id: 'footsteps_wood', startSec: 0.55 },
      ],
      bgmSegments: [
        { id: 'bgm_storytelling_lantern', startSec: 0, endSec: 4.0 },
        { id: 'bgm_modern_lofi', startSec: 4.0, endSec: 8.0 },
      ],
    });

    // 1. Both quiet and loud voice clips normalized close to -14 LUFS
    const sliceVoice = (startSec: number, endSec: number): StereoPcmBuffer => ({
      sampleRate: AUDIO_SAMPLE_RATE,
      left: result.voiceBus.left.subarray(Math.round(startSec * AUDIO_SAMPLE_RATE), Math.round(endSec * AUDIO_SAMPLE_RATE)),
      right: result.voiceBus.right.subarray(Math.round(startSec * AUDIO_SAMPLE_RATE), Math.round(endSec * AUDIO_SAMPLE_RATE)),
    });
    const lufsQuietNorm = measureIntegratedLufs(sliceVoice(0.7, 2.0));
    const lufsLoudNorm = measureIntegratedLufs(sliceVoice(4.7, 6.0));
    expect(Math.abs(lufsQuietNorm - -14)).toBeLessThan(1.6);
    expect(Math.abs(lufsLoudNorm - -14)).toBeLessThan(1.6);
    expect(Math.abs(lufsQuietNorm - lufsLoudNorm)).toBeLessThan(1.2);

    // Silence during pause window (2.4s..4.3s) in voiceBus
    let pauseVoiceEnergy = 0;
    for (let i = Math.round(2.4 * AUDIO_SAMPLE_RATE); i < Math.round(4.3 * AUDIO_SAMPLE_RATE); i++) {
      pauseVoiceEnergy += Math.abs(result.voiceBus.left[i]!);
    }
    expect(pauseVoiceEnergy).toBe(0);

    // 2. SFX track has real energy at cue window and stays below voice (~-8dB)
    const sfxWindow: StereoPcmBuffer = {
      sampleRate: AUDIO_SAMPLE_RATE,
      left: result.sfxBus.left.subarray(Math.round(0.5 * AUDIO_SAMPLE_RATE), Math.round(2.0 * AUDIO_SAMPLE_RATE)),
      right: result.sfxBus.right.subarray(Math.round(0.5 * AUDIO_SAMPLE_RATE), Math.round(2.0 * AUDIO_SAMPLE_RATE)),
    };
    const sfxLufs = measureIntegratedLufs(sfxWindow);
    expect(sfxLufs).toBeGreaterThan(-42);
    expect(sfxLufs).toBeLessThan(-24);

    // 3. Auto-ducking drops BGM by -10..-12 dB during speech (t=1.4s) and lifts during pause (t=3.8s)
    const duckDuringSpeech = result.duckGainEnvelope[Math.round(1.4 * AUDIO_SAMPLE_RATE)]!;
    const duckDuringPause = result.duckGainEnvelope[Math.round(3.8 * AUDIO_SAMPLE_RATE)]!;
    const duckDbSpeech = linearToDb(duckDuringSpeech);
    expect(duckDbSpeech).toBeLessThan(-9.5);
    expect(duckDbSpeech).toBeGreaterThan(-12.5);
    expect(duckDuringPause).toBeGreaterThan(0.9);

    // 4. Master peaks never clip above 0.90 (-0.9 dBFS)
    let maxPeak = 0;
    for (let i = 0; i < result.master.left.length; i++) {
      const p = Math.max(Math.abs(result.master.left[i]!), Math.abs(result.master.right[i]!));
      if (p > maxPeak) maxPeak = p;
    }
    expect(maxPeak).toBeLessThanOrEqual(0.90);

    // 5. WAV encode/decode roundtrip works deterministically for SFX & BGM
    const sfxWav = encodeStereoPcmToWav(synthesizeSfxPcm('temple_bell'));
    const decodedSfx = decodeWavToStereoPcm(sfxWav);
    expect(decodedSfx?.sampleRate).toBe(AUDIO_SAMPLE_RATE);
    expect(decodedSfx?.left.length).toBeGreaterThan(AUDIO_SAMPLE_RATE);

    const bgmWav = encodeStereoPcmToWav(synthesizeBgmLoopPcm('bgm_storytelling_lantern'));
    const decodedBgm = decodeWavToStereoPcm(bgmWav);
    expect(decodedBgm?.sampleRate).toBe(AUDIO_SAMPLE_RATE);
    expect(decodedBgm?.left.length).toBeGreaterThan(AUDIO_SAMPLE_RATE * 4);
  });

  it('builds complete FFmpeg 3-track filtergraph with loudnorm -14, SFX -8dB, BGM acrossfade & sidechain ducking', () => {
    const graph = buildFfmpegThreeTrackFilterGraph({
      durationSec: 12.0,
      voiceClips: [
        { filePath: '/tmp/l1.wav', startMs: 400, trimStartSec: 0 },
        { filePath: '/tmp/l2.wav', startMs: 5800, trimStartSec: 0 },
      ],
      sfxCues: [
        { id: 'door_creak', filePath: '/tmp/door_creak.wav', startMs: 400 },
        { id: 'footsteps_wood', filePath: '/tmp/footsteps_wood.wav', startMs: 445 },
      ],
      bgmSegments: [
        { id: 'bgm_storytelling_lantern', filePath: '/tmp/bgm1.wav', startSec: 0, endSec: 6.0 },
        { id: 'bgm_modern_lofi', filePath: '/tmp/bgm2.wav', startSec: 6.0, endSec: 12.0 },
      ],
    });

    expect(graph.hasAudio).toBe(true);
    expect(graph.inputArgs).toContain('-stream_loop');
    expect(graph.filterComplex).toContain('loudnorm=I=-14.0:TP=-1.5:LRA=11');
    expect(graph.filterComplex).toContain('volume=-18.0dB');
    expect(graph.filterComplex).toContain('acrossfade=d=0.600');
    expect(graph.filterComplex).toContain('sidechaincompress=threshold=0.025:ratio=6:attack=220:release=320');
    expect(graph.filterComplex).toContain('alimiter=limit=0.891');
    expect(graph.filterComplex).toContain('[aout]');
  });

  it('resolves and composites real @transition fade and wipe (0.40s) at @scene boundaries', () => {
    const md = `---
slug: test-transitions
title: "Kiểm thử chuyển cảnh fade và wipe"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Unit test"]
target_duration_sec: 20
bgm: bgm_storytelling_lantern
highlights:
  - { id: h1, from: L001, to: L003, title: "Transitions" }
---

## @scene old_study time=dusk
@bgm bgm_storytelling_lantern
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk sfx=lamp_flicker} Cảnh mở đầu trong gian phòng cũ.

## @scene cafe_corner time=day
@transition fade
@bgm bgm_modern_lofi
{#L002 mood=witty speaker=host_meocam cam=reaction visual=host action=wave sfx=crowd_chatter,phone_ring} Chuyển cảnh mượt bằng hiệu ứng fade!

## @scene village_yard time=dusk
@transition wipe
{#L003 mood=dramatic speaker=host_meocam cam=low_angle visual=host action=point} Và chuyển sang sân làng bằng hiệu ứng wipe!
`;
    const parsed = parseAndValidateScript(md, RUNTIME_MANIFEST, voiceProfilesJson.supported_tags);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const timings = generateDeterministicTimings(parsed.script!);
    const plan = buildFullShotPlan(parsed.script!, timings, RUNTIME_MANIFEST);

    // Audio timeline extraction finds multi-SFX and 2 BGM segments
    const timeline = extractAudioTimelineFromPlan(plan, plan.total_sec);
    expect(timeline.sfxCues.length).toBe(3); // lamp_flicker + crowd_chatter + phone_ring
    expect(timeline.bgmSegments.length).toBe(2); // bgm_storytelling_lantern -> bgm_modern_lofi

    // Shot 0 has no transition
    expect(resolveShotTransition(plan, plan.shots[0]!.time.start_frame).active).toBe(false);

    // Shot 1 has @transition fade active for ~12 frames (0.40s @ 30fps)
    const fadeStartFrame = plan.shots[1]!.time.start_frame;
    const tFadeBegin = resolveShotTransition(plan, fadeStartFrame);
    const tFadeMid = resolveShotTransition(plan, fadeStartFrame + 6);
    const tFadeAfter = resolveShotTransition(plan, fadeStartFrame + 14);
    expect(tFadeBegin.active).toBe(true);
    expect(tFadeBegin.type).toBe('fade');
    expect(tFadeMid.active).toBe(true);
    expect(tFadeMid.progress).toBeGreaterThan(tFadeBegin.progress);
    expect(tFadeMid.progress).toBeLessThan(1);
    expect(tFadeAfter.active).toBe(false);

    // Shot 2 has @transition wipe active
    const wipeStartFrame = plan.shots[2]!.time.start_frame;
    const tWipe = resolveShotTransition(plan, wipeStartFrame + 5);
    expect(tWipe.active).toBe(true);
    expect(tWipe.type).toBe('wipe');
    expect(tWipe.prevShot?.shot_id).toBe(plan.shots[1]!.shot_id);

    // Verify compositeSceneTransition drives Canvas 2D API cleanly for fade & wipe
    const makeMockCtx = () => {
      const grad = { addColorStop: vi.fn() };
      return {
        globalAlpha: 1,
        fillStyle: '',
        save: vi.fn(),
        restore: vi.fn(),
        drawImage: vi.fn(),
        beginPath: vi.fn(),
        rect: vi.fn(),
        clip: vi.fn(),
        fillRect: vi.fn(),
        createLinearGradient: vi.fn(() => grad),
      };
    };

    const dummyCanvas = {} as HTMLCanvasElement;
    const fadeCtx = makeMockCtx();
    compositeSceneTransition(
      fadeCtx as unknown as CanvasRenderingContext2D,
      dummyCanvas,
      dummyCanvas,
      1080,
      1920,
      'fade',
      0.5
    );
    expect(fadeCtx.drawImage).toHaveBeenCalledTimes(2);
    expect(fadeCtx.globalAlpha).toBe(0.5);

    const wipeCtx = makeMockCtx();
    compositeSceneTransition(
      wipeCtx as unknown as CanvasRenderingContext2D,
      dummyCanvas,
      dummyCanvas,
      1080,
      1920,
      'wipe',
      0.5
    );
    expect(wipeCtx.rect).toHaveBeenCalledWith(0, 0, 540, 1920);
    expect(wipeCtx.clip).toHaveBeenCalledTimes(1);
    expect(wipeCtx.fillRect).toHaveBeenCalledTimes(1);
  });
});
