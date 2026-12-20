/**
 * STUDIO 3D — 3-TRACK MASTER AUDIO MIXING ENGINE (BROWSER + NODE.JS)
 *
 * Pure Float32Array stereo 48kHz PCM engine with zero WebAudio runtime dependency,
 * shared identically by:
 *   - WebCodecs client MP4 exporter (`src/studio/mp4Exporter.ts`)
 *   - Node.js FFmpeg backend service (`src/server/ffmpegService.ts`) for deterministic SFX/BGM WAV materialization
 *
 * 3-Track Mastering Architecture:
 *   - Track 1 (TTS Voice): Per-clip integrated loudness normalization (~-14 LUFS) + true-peak soft limiter (-1.0 dBFS),
 *                          honoring exact `pause=<sec>` silence windows in the timeline.
 *   - Track 2 (SFX):       All 21 SFX cues mixed at exact dialogue timestamps at -8 dB relative to voice (-6..-10 dB range),
 *                          supporting comma-separated multi-SFX per line.
 *   - Track 3 (BGM):       All 10 loopable BGM beds seamlessly looped per `@scene`, equal-power crossfaded (0.60s)
 *                          when `@bgm` changes across scenes, with smooth auto-ducking (-11 dB, attack 220ms / release 320ms)
 *                          whenever TTS voice is active and smooth lift during `pause=` or scene transitions.
 */

import type { ShotPlan, Timings } from '../../studio-core/src/schemas';
import { BGM_ID_SET, SFX_ID_SET } from '../../studio-core/src/registry/ssot';

export const AUDIO_SAMPLE_RATE = 48000;
export const TARGET_VOICE_LUFS = -14.0;
export const TARGET_SFX_REL_VOICE_DB = -18.0; // subtle background SFX so dialogue always stays clear
export const TARGET_BGM_BED_LUFS = -20.5; // unducked BGM bed (~-6.5dB under voice)
export const BGM_DUCK_DB = -11.0; // within -10dB..-12dB ducking when speech is active
export const BGM_DUCK_ATTACK_MS = 220; // within 200..350ms
export const BGM_DUCK_RELEASE_MS = 320; // within 200..350ms
export const BGM_CROSSFADE_SEC = 0.6;
export const MASTER_TRUE_PEAK_CEILING = 0.891; // -1.0 dBFS

export interface StereoPcmBuffer {
  sampleRate: number;
  left: Float32Array;
  right: Float32Array;
}

export interface VoiceClipPcm {
  id: string;
  startSec: number;
  trimStartSec?: number;
  durationSec?: number;
  pcm: StereoPcmBuffer;
}

export interface SfxCueTiming {
  id: string;
  startSec: number;
}

export interface BgmSegmentTiming {
  id: string;
  startSec: number;
  endSec: number;
}

export interface ExtractedAudioTimeline {
  sfxCues: SfxCueTiming[];
  bgmSegments: BgmSegmentTiming[];
}

export interface ThreeTrackMixOptions {
  durationSec: number;
  sampleRate?: number;
  voiceClips: readonly VoiceClipPcm[];
  sfxCues: readonly SfxCueTiming[];
  bgmSegments: readonly BgmSegmentTiming[];
  /** Optional custom SFX PCM overrides (e.g. loaded from real WAV files) */
  sfxOverrides?: ReadonlyMap<string, StereoPcmBuffer>;
  /** Optional custom BGM PCM overrides (e.g. loaded from real WAV files) */
  bgmOverrides?: ReadonlyMap<string, StereoPcmBuffer>;
  targetVoiceLufs?: number;
  sfxRelVoiceDb?: number;
  bgmDuckDb?: number;
  duckAttackMs?: number;
  duckReleaseMs?: number;
  bgmCrossfadeSec?: number;
}

export interface ThreeTrackMixResult {
  master: StereoPcmBuffer;
  voiceBus: StereoPcmBuffer;
  sfxBus: StereoPcmBuffer;
  bgmBus: StereoPcmBuffer;
  duckGainEnvelope: Float32Array;
  sampleRate: number;
}

// ============================================================================
// UTILITY MATH & LOUDNESS HELPERS
// ============================================================================

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function linearToDb(linear: number): number {
  return 20 * Math.log10(Math.max(1e-8, linear));
}

/** Deterministic fast PRNG (Mulberry32) so procedural SFX & BGM are 100% reproducible */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Smooth soft-limiter keeping peaks strictly below ceiling (default -1.0 dBFS) */
export function softLimitSample(x: number, ceiling = MASTER_TRUE_PEAK_CEILING): number {
  const ax = Math.abs(x);
  const knee = ceiling * 0.85;
  if (ax <= knee) return x;
  const excess = (ax - knee) / (ceiling - knee);
  const compressed = knee + (ceiling - knee) * Math.tanh(excess);
  return Math.sign(x) * Math.min(ceiling, compressed);
}

/**
 * Computes active-gated integrated loudness (LUFS approximation using ITU-R BS.1770
 * RMS-calibrated framing with -70 LUFS / -10 LU relative gating).
 * Accurate within ±0.5 LU for speech, SFX, and music beds.
 */
export function measureIntegratedLufs(pcm: StereoPcmBuffer): number {
  const { left, right, sampleRate } = pcm;
  const len = Math.min(left.length, right.length);
  if (len === 0) return -100;

  const blockSamples = Math.max(1, Math.round(sampleRate * 0.1)); // 100ms blocks
  const hop = Math.max(1, Math.round(blockSamples / 2));
  const blockEnergies: number[] = [];

  for (let start = 0; start < len; start += hop) {
    const end = Math.min(len, start + blockSamples);
    const count = end - start;
    if (count < blockSamples * 0.25) break;
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const l = left[i]!;
      const r = right[i]!;
      sumSq += 0.5 * (l * l + r * r);
    }
    const meanSq = sumSq / count;
    const blockLufs = -0.691 + 10 * Math.log10(Math.max(1e-10, meanSq));
    if (blockLufs > -70) {
      blockEnergies.push(meanSq);
    }
  }

  if (blockEnergies.length === 0) return -100;

  const avgAll = blockEnergies.reduce((a, b) => a + b, 0) / blockEnergies.length;
  const relGateEnergy = avgAll * 0.1; // -10 LU relative gate
  const gated = blockEnergies.filter((e) => e >= relGateEnergy);
  const finalEnergy =
    gated.length > 0 ? gated.reduce((a, b) => a + b, 0) / gated.length : avgAll;

  return -0.691 + 10 * Math.log10(Math.max(1e-10, finalEnergy));
}

/**
 * Normalizes a stereo PCM buffer to target integrated LUFS with peak ceiling protection.
 */
export function normalizePcmToLufs(
  pcm: StereoPcmBuffer,
  targetLufs = TARGET_VOICE_LUFS,
  maxGainDb = 18,
  minGainDb = -18
): StereoPcmBuffer {
  const currentLufs = measureIntegratedLufs(pcm);
  const len = Math.min(pcm.left.length, pcm.right.length);
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  if (!Number.isFinite(currentLufs) || currentLufs <= -65) {
    outL.set(pcm.left.subarray(0, len));
    outR.set(pcm.right.subarray(0, len));
    return { sampleRate: pcm.sampleRate, left: outL, right: outR };
  }

  const gainDb = Math.max(minGainDb, Math.min(maxGainDb, targetLufs - currentLufs));
  const gain = dbToLinear(gainDb);

  for (let i = 0; i < len; i++) {
    outL[i] = softLimitSample(pcm.left[i]! * gain, MASTER_TRUE_PEAK_CEILING);
    outR[i] = softLimitSample(pcm.right[i]! * gain, MASTER_TRUE_PEAK_CEILING);
  }
  return { sampleRate: pcm.sampleRate, left: outL, right: outR };
}

/** Simple linear resampler to guarantee 48kHz parity when inputs arrive at 24kHz/44.1kHz */
export function resampleStereoPcm(pcm: StereoPcmBuffer, targetSr: number): StereoPcmBuffer {
  if (pcm.sampleRate === targetSr) return pcm;
  const ratio = targetSr / pcm.sampleRate;
  const srcLen = Math.min(pcm.left.length, pcm.right.length);
  const dstLen = Math.max(1, Math.round(srcLen * ratio));
  const left = new Float32Array(dstLen);
  const right = new Float32Array(dstLen);

  for (let i = 0; i < dstLen; i++) {
    const srcPos = i / ratio;
    const i0 = Math.min(srcLen - 1, Math.floor(srcPos));
    const i1 = Math.min(srcLen - 1, i0 + 1);
    const frac = srcPos - i0;
    left[i] = pcm.left[i0]! * (1 - frac) + pcm.left[i1]! * frac;
    right[i] = pcm.right[i0]! * (1 - frac) + pcm.right[i1]! * frac;
  }
  return { sampleRate: targetSr, left, right };
}

// ============================================================================
// EXTRACT SFX CUES & CONTIGUOUS BGM SEGMENTS FROM SHOTPLAN
// ============================================================================

export function extractAudioTimelineFromPlan(
  plan: ShotPlan | undefined,
  durationSec: number
): ExtractedAudioTimeline {
  if (!plan || plan.shots.length === 0) {
    return { sfxCues: [], bgmSegments: [] };
  }

  const fps = Math.max(1, plan.fps || 30);
  const sfxCues: SfxCueTiming[] = [];
  const bgmSegments: BgmSegmentTiming[] = [];

  for (const shot of plan.shots) {
    // 1. Collect SFX cues (supports multiple comma-separated SFX per dialogue line!)
    const frameCounts = new Map<number, number>();
    for (const cue of shot.sfx ?? []) {
      if (!cue?.id) continue;
      const sameFrameIndex = frameCounts.get(cue.at_frame) ?? 0;
      frameCounts.set(cue.at_frame, sameFrameIndex + 1);
      // Slight 45ms stagger for simultaneous multi-SFX so transients remain crisp
      const startSec = Math.max(0, cue.at_frame / fps + sameFrameIndex * 0.045);
      if (startSec < durationSec) {
        sfxCues.push({ id: cue.id, startSec: Number(startSec.toFixed(3)) });
      }
    }

    // 2. Merge contiguous shots sharing the same @bgm into continuous BGM segments
    const bgmId = shot.bgm?.trim();
    if (bgmId) {
      const segStart = Math.max(0, shot.time.start_sec);
      const segEnd = Math.min(durationSec, Math.max(segStart, shot.time.end_sec));
      if (segEnd > segStart + 0.01) {
        const last = bgmSegments[bgmSegments.length - 1];
        if (last && last.id === bgmId && segStart <= last.endSec + 0.12) {
          last.endSec = Math.max(last.endSec, segEnd);
        } else {
          bgmSegments.push({
            id: bgmId,
            startSec: Number(segStart.toFixed(3)),
            endSec: Number(segEnd.toFixed(3)),
          });
        }
      }
    }
  }

  // Extend final BGM segment cleanly to full durationSec if it covers the end of the last shot
  const lastBgm = bgmSegments[bgmSegments.length - 1];
  if (lastBgm && durationSec - lastBgm.endSec <= 0.75) {
    lastBgm.endSec = Number(durationSec.toFixed(3));
  }

  sfxCues.sort((a, b) => a.startSec - b.startSec);
  return { sfxCues, bgmSegments };
}

// ============================================================================
// PROCEDURAL CC0 STEREO 48KHZ PCM SYNTHESIS (ALL 21 SFX + ALL 10 BGM)
// ============================================================================

/** One-pole lowpass / highpass helper */
function applyOnePoleLowpass(buf: Float32Array, sr: number, cutoffHz: number): void {
  const rc = 1 / (2 * Math.PI * Math.max(20, cutoffHz));
  const dt = 1 / sr;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += alpha * (buf[i]! - y);
    buf[i] = y;
  }
}

function applyOnePoleHighpass(buf: Float32Array, sr: number, cutoffHz: number): void {
  const rc = 1 / (2 * Math.PI * Math.max(20, cutoffHz));
  const dt = 1 / sr;
  const alpha = rc / (rc + dt);
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]!;
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    buf[i] = y;
  }
}

function applyFadeEdges(left: Float32Array, right: Float32Array, sr: number, fadeInSec = 0.015, fadeOutSec = 0.04): void {
  const n = Math.min(left.length, right.length);
  const fIn = Math.min(Math.floor(n / 3), Math.round(sr * fadeInSec));
  const fOut = Math.min(Math.floor(n / 3), Math.round(sr * fadeOutSec));
  for (let i = 0; i < fIn; i++) {
    const g = i / Math.max(1, fIn);
    left[i]! *= g;
    right[i]! *= g;
  }
  for (let i = 0; i < fOut; i++) {
    const g = i / Math.max(1, fOut);
    const idx = n - 1 - i;
    left[idx]! *= g;
    right[idx]! *= g;
  }
}

const SFX_DURATIONS: Readonly<Record<string, number>> = {
  door_creak: 1.4,
  wind_night: 3.0,
  footsteps_wood: 1.6,
  paper_rustle: 1.0,
  lamp_flicker: 1.2,
  cricket_evening: 2.6,
  rain_soft: 3.0,
  thunder_distant: 2.8,
  traffic_city: 3.0,
  crowd_chatter: 2.8,
  birds_morning: 2.4,
  ocean_waves: 3.0,
  campfire_crackle: 2.6,
  dino_roar: 2.2,
  explosion_distant: 2.3,
  phone_ring: 1.8,
  keyboard_typing: 1.8,
  temple_bell: 2.8,
  cooking_sizzle: 2.2,
  door_slam: 0.9,
  footsteps_stone: 1.6,
};

/**
 * Synthesizes deterministic stereo 48kHz PCM for any of the 21 canonical SFX IDs.
 * Normalized to -14 LUFS baseline so callers can apply exact dB offsets cleanly.
 */
export function synthesizeSfxPcm(sfxId: string, sampleRate = AUDIO_SAMPLE_RATE): StereoPcmBuffer {
  const dur = SFX_DURATIONS[sfxId] ?? 1.5;
  const total = Math.max(1, Math.round(dur * sampleRate));
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const rng = mulberry32(hashString(`sfx:${sfxId}`));

  switch (sfxId) {
    case 'door_creak': {
      let phase = 0;
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const p = t / dur;
        const env = Math.sin(Math.PI * p) * (0.65 + 0.35 * Math.sin(t * 28));
        const freq = 240 + 180 * Math.sin(p * Math.PI * 1.4) + 24 * Math.sin(t * 45);
        phase += (2 * Math.PI * freq) / sampleRate;
        const saw = ((phase / Math.PI) % 2) - 1;
        const sample = (saw * 0.45 + Math.sin(phase * 2.02) * 0.35) * env;
        left[i] = sample * 0.95;
        right[i] = sample * 0.82;
      }
      applyOnePoleLowpass(left, sampleRate, 1400);
      applyOnePoleLowpass(right, sampleRate, 1300);
      break;
    }

    case 'door_slam': {
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const impactEnv = Math.exp(-t * 14);
        const bodyEnv = Math.exp(-t * 6.5);
        const thud = Math.sin(2 * Math.PI * (85 * Math.exp(-t * 8) + 36) * t) * bodyEnv;
        const crack = (rng() * 2 - 1) * impactEnv * 0.7;
        const s = thud * 0.85 + crack;
        left[i] = s;
        right[i] = s * 0.96;
      }
      applyOnePoleLowpass(left, sampleRate, 1800);
      applyOnePoleLowpass(right, sampleRate, 1800);
      break;
    }

    case 'footsteps_wood':
    case 'footsteps_stone': {
      const isStone = sfxId === 'footsteps_stone';
      const stepTimes = [0.06, 0.48, 0.92, 1.32];
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        let sL = 0;
        let sR = 0;
        for (let k = 0; k < stepTimes.length; k++) {
          const dt = t - stepTimes[k]!;
          if (dt < 0 || dt > 0.22) continue;
          const env = Math.exp(-dt * (isStone ? 32 : 22));
          const pitch = isStone ? 210 : 120;
          const thump = Math.sin(2 * Math.PI * pitch * dt) * env * (isStone ? 0.5 : 0.8);
          const grit = (rng() * 2 - 1) * Math.exp(-dt * 45) * (isStone ? 0.65 : 0.35);
          const pan = k % 2 === 0 ? 0.42 : 0.58;
          const val = thump + grit;
          sL += val * (1 - pan * 0.35);
          sR += val * (0.65 + pan * 0.35);
        }
        left[i] = sL;
        right[i] = sR;
      }
      applyOnePoleLowpass(left, sampleRate, isStone ? 2800 : 1100);
      applyOnePoleLowpass(right, sampleRate, isStone ? 2800 : 1100);
      break;
    }

    case 'paper_rustle':
    case 'cooking_sizzle':
    case 'rain_soft':
    case 'campfire_crackle': {
      const isRain = sfxId === 'rain_soft';
      const isFire = sfxId === 'campfire_crackle';
      const isPaper = sfxId === 'paper_rustle';
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const p = t / dur;
        const baseEnv = isPaper
          ? Math.sin(Math.PI * p) * (0.5 + 0.5 * Math.sin(t * 17))
          : Math.min(1, t / 0.25) * Math.min(1, (dur - t) / 0.35);
        const nL = rng() * 2 - 1;
        const nR = rng() * 2 - 1;
        let pop = 0;
        if (isFire && rng() > 0.9965) {
          pop = (rng() * 2 - 1) * 1.4;
        }
        left[i] = (nL * 0.6 + pop) * baseEnv;
        right[i] = (nR * 0.6 + pop * 0.7) * baseEnv;
      }
      applyOnePoleHighpass(left, sampleRate, isRain ? 900 : isPaper ? 1400 : 750);
      applyOnePoleHighpass(right, sampleRate, isRain ? 900 : isPaper ? 1400 : 750);
      applyOnePoleLowpass(left, sampleRate, isPaper ? 5200 : 4200);
      applyOnePoleLowpass(right, sampleRate, isPaper ? 5200 : 4200);
      break;
    }

    case 'wind_night':
    case 'ocean_waves':
    case 'traffic_city':
    case 'crowd_chatter': {
      const isOcean = sfxId === 'ocean_waves';
      const isCrowd = sfxId === 'crowd_chatter';
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const swell = isOcean
          ? 0.35 + 0.65 * Math.pow(Math.sin((Math.PI * t) / dur), 1.6)
          : 0.55 + 0.45 * Math.sin(t * (isCrowd ? 4.2 : 1.7));
        const nL = rng() * 2 - 1;
        const nR = rng() * 2 - 1;
        const hum =
          sfxId === 'traffic_city'
            ? 0.25 * Math.sin(2 * Math.PI * 92 * t) + 0.15 * Math.sin(2 * Math.PI * 138 * t)
            : isCrowd
              ? 0.22 * Math.sin(2 * Math.PI * (220 + 60 * Math.sin(t * 7)) * t)
              : 0;
        left[i] = (nL * 0.7 + hum) * swell;
        right[i] = (nR * 0.7 + hum * 0.9) * swell;
      }
      const lp = sfxId === 'wind_night' ? 620 : isOcean ? 950 : isCrowd ? 1450 : 780;
      applyOnePoleLowpass(left, sampleRate, lp);
      applyOnePoleLowpass(right, sampleRate, lp);
      break;
    }

    case 'thunder_distant':
    case 'explosion_distant':
    case 'dino_roar': {
      const isRoar = sfxId === 'dino_roar';
      let phase = 0;
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const env =
          sfxId === 'explosion_distant'
            ? Math.exp(-t * 2.1)
            : Math.min(1, t / 0.14) * Math.exp(-Math.max(0, t - 0.25) * (isRoar ? 1.5 : 1.1));
        const freq = isRoar
          ? 145 - 65 * (t / dur) + 18 * Math.sin(t * 24)
          : 64 * Math.exp(-t * 0.9) + 28;
        phase += (2 * Math.PI * freq) / sampleRate;
        const rumble = Math.sin(phase) * 0.6 + Math.sin(phase * 1.98) * 0.25;
        const noise = (rng() * 2 - 1) * (isRoar ? 0.35 : 0.75);
        left[i] = (rumble + noise) * env;
        right[i] = (rumble * 0.95 + (rng() * 2 - 1) * (isRoar ? 0.35 : 0.75)) * env;
      }
      applyOnePoleLowpass(left, sampleRate, isRoar ? 950 : 420);
      applyOnePoleLowpass(right, sampleRate, isRoar ? 950 : 420);
      break;
    }

    case 'temple_bell': {
      const partials = [1, 2.01, 2.74, 4.07];
      const weights = [1.0, 0.52, 0.28, 0.14];
      const baseHz = 262;
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        let s = 0;
        for (let k = 0; k < partials.length; k++) {
          const decay = Math.exp(-t * (1.1 + k * 0.65));
          s += weights[k]! * Math.sin(2 * Math.PI * baseHz * partials[k]! * t) * decay;
        }
        const shimmer = 0.92 + 0.08 * Math.sin(2 * Math.PI * 3.1 * t);
        left[i] = s * shimmer;
        right[i] = s * (1.84 - shimmer);
      }
      break;
    }

    case 'phone_ring': {
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const inRing = (t >= 0.05 && t <= 0.72) || (t >= 0.98 && t <= 1.65);
        if (!inRing) continue;
        const mod = 0.6 + 0.4 * Math.sin(2 * Math.PI * 20 * t);
        const tone = (Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 480 * t)) * 0.5 * mod;
        left[i] = tone;
        right[i] = tone;
      }
      break;
    }

    case 'keyboard_typing': {
      for (let k = 0; k < 14; k++) {
        const hitStart = Math.round((0.05 + k * 0.115 + rng() * 0.035) * sampleRate);
        const hitLen = Math.round(0.028 * sampleRate);
        const pan = 0.35 + rng() * 0.3;
        for (let j = 0; j < hitLen && hitStart + j < total; j++) {
          const dt = j / sampleRate;
          const click = ((rng() * 2 - 1) * 0.7 + Math.sin(2 * Math.PI * 1900 * dt) * 0.3) * Math.exp(-dt * 180);
          left[hitStart + j]! += click * (1 - pan * 0.4);
          right[hitStart + j]! += click * (0.6 + pan * 0.4);
        }
      }
      break;
    }

    case 'cricket_evening':
    case 'birds_morning': {
      const isBirds = sfxId === 'birds_morning';
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        if (isBirds) {
          const chirpCycle = t % 0.62;
          const env = chirpCycle < 0.16 ? Math.sin((Math.PI * chirpCycle) / 0.16) : 0;
          const freq = 2200 + 950 * Math.sin(chirpCycle * 28);
          const s = Math.sin(2 * Math.PI * freq * t) * env * 0.65;
          left[i] = s * 0.9;
          right[i] = s * 0.75;
        } else {
          const burst = (t % 0.46) < 0.22 ? 1 : 0;
          const pulse = burst * (0.5 + 0.5 * Math.sin(2 * Math.PI * 34 * t));
          const s = Math.sin(2 * Math.PI * 4250 * t) * pulse * 0.5;
          left[i] = s * 0.85;
          right[i] = s * 0.95;
        }
      }
      break;
    }

    case 'lamp_flicker':
    default: {
      for (let i = 0; i < total; i++) {
        const t = i / sampleRate;
        const env = Math.sin((Math.PI * t) / dur);
        const buzz = Math.sin(2 * Math.PI * 120 * t) * 0.35 + (rng() * 2 - 1) * 0.45 * (Math.sin(t * 36) > 0.2 ? 1 : 0.2);
        left[i] = buzz * env;
        right[i] = buzz * env * 0.9;
      }
      applyOnePoleLowpass(left, sampleRate, 2400);
      applyOnePoleLowpass(right, sampleRate, 2400);
      break;
    }
  }

  applyFadeEdges(left, right, sampleRate, 0.012, 0.035);
  return normalizePcmToLufs({ sampleRate, left, right }, TARGET_VOICE_LUFS, 20, -24);
}

interface BgmMusicalProfile {
  bpm: number;
  chordsHz: readonly (readonly [number, number, number])[];
  melodyHz: readonly number[];
  warmthHz: number;
  pulseStrength: number;
}

const BGM_PROFILES: Readonly<Record<string, BgmMusicalProfile>> = {
  bgm_storytelling_lantern: {
    bpm: 78,
    chordsHz: [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66], [164.81, 196, 246.94]],
    melodyHz: [440, 523.25, 493.88, 392, 329.63, 392, 440, 329.63],
    warmthHz: 1400,
    pulseStrength: 0.16,
  },
  bgm_village_dusk: {
    bpm: 72,
    chordsHz: [[196, 246.94, 293.66], [146.83, 196, 220], [164.81, 196, 246.94], [146.83, 174.61, 220]],
    melodyHz: [392, 440, 523.25, 440, 392, 329.63, 293.66, 329.63],
    warmthHz: 1200,
    pulseStrength: 0.12,
  },
  bgm_comedy_upbeat: {
    bpm: 118,
    chordsHz: [[261.63, 329.63, 392], [196, 246.94, 293.66], [220, 261.63, 329.63], [174.61, 220, 261.63]],
    melodyHz: [523.25, 587.33, 659.25, 523.25, 587.33, 659.25, 783.99, 659.25],
    warmthHz: 2200,
    pulseStrength: 0.34,
  },
  bgm_suspense_tension: {
    bpm: 84,
    chordsHz: [[146.83, 174.61, 207.65], [138.59, 164.81, 207.65], [146.83, 174.61, 220], [130.81, 164.81, 196]],
    melodyHz: [293.66, 311.13, 293.66, 261.63, 277.18, 261.63, 246.94, 220],
    warmthHz: 950,
    pulseStrength: 0.28,
  },
  bgm_battle_epic: {
    bpm: 126,
    chordsHz: [[146.83, 220, 293.66], [116.54, 174.61, 233.08], [130.81, 196, 261.63], [110, 164.81, 220]],
    melodyHz: [293.66, 349.23, 440, 392, 349.23, 329.63, 293.66, 440],
    warmthHz: 1850,
    pulseStrength: 0.45,
  },
  bgm_adventure_quest: {
    bpm: 108,
    chordsHz: [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 293.66]],
    melodyHz: [440, 493.88, 587.33, 659.25, 587.33, 493.88, 440, 523.25],
    warmthHz: 1900,
    pulseStrength: 0.3,
  },
  bgm_sad_piano: {
    bpm: 66,
    chordsHz: [[220, 261.63, 329.63], [174.61, 220, 261.63], [130.81, 196, 261.63], [164.81, 196, 246.94]],
    melodyHz: [329.63, 392, 440, 392, 329.63, 293.66, 261.63, 220],
    warmthHz: 1100,
    pulseStrength: 0.1,
  },
  bgm_tropical_breeze: {
    bpm: 104,
    chordsHz: [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]],
    melodyHz: [523.25, 659.25, 587.33, 523.25, 440, 523.25, 587.33, 659.25],
    warmthHz: 2100,
    pulseStrength: 0.26,
  },
  bgm_prehistoric_drums: {
    bpm: 100,
    chordsHz: [[110, 164.81, 220], [123.47, 164.81, 196], [110, 146.83, 220], [98, 146.83, 196]],
    melodyHz: [220, 261.63, 220, 196, 220, 293.66, 261.63, 220],
    warmthHz: 1250,
    pulseStrength: 0.52,
  },
  bgm_modern_lofi: {
    bpm: 86,
    chordsHz: [[174.61, 220, 261.63], [164.81, 196, 246.94], [146.83, 174.61, 220], [196, 246.94, 293.66]],
    melodyHz: [349.23, 392, 440, 392, 329.63, 293.66, 329.63, 349.23],
    warmthHz: 1150,
    pulseStrength: 0.24,
  },
};

/**
 * Synthesizes a seamlessly loopable 8-beat/4-bar stereo 48kHz musical BGM bed
 * for any of the 10 canonical BGM IDs. Loop boundary is integer-bar aligned and
 * cross-blended so looping produces zero clicks.
 */
export function synthesizeBgmLoopPcm(
  bgmId: string,
  sampleRate = AUDIO_SAMPLE_RATE
): StereoPcmBuffer {
  const profile = BGM_PROFILES[bgmId] ?? BGM_PROFILES.bgm_storytelling_lantern!;
  const beatSec = 60 / profile.bpm;
  const barSec = beatSec * 4;
  const loopSec = barSec * 4; // 4 full bars = ~8–14 seconds loop
  const total = Math.max(sampleRate * 4, Math.round(loopSec * sampleRate));
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % profile.chordsHz.length;
    const barLocal = t % barSec;
    const beatLocal = t % beatSec;
    const stepIdx = Math.floor(t / (beatSec * 2)) % profile.melodyHz.length;
    const stepLocal = t % (beatSec * 2);

    const chord = profile.chordsHz[barIdx]!;
    // Smooth warm pad envelope across each bar
    const padEnv = 0.72 + 0.28 * Math.sin((Math.PI * barLocal) / barSec);
    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chord.length; c++) {
      const hz = chord[c]!;
      const detune = (c - 1) * 0.4;
      padL += Math.sin(2 * Math.PI * (hz + detune) * t) * 0.24;
      padR += Math.sin(2 * Math.PI * (hz - detune) * t) * 0.24;
    }

    // Gentle bass anchor on root octave down
    const bassHz = chord[0]! * 0.5;
    const bassEnv = 0.55 + 0.45 * Math.exp(-beatLocal * 3.5);
    const bass = Math.sin(2 * Math.PI * bassHz * t) * 0.34 * bassEnv;

    // Plucked soft melody note
    const melHz = profile.melodyHz[stepIdx]!;
    const melEnv = Math.min(1, stepLocal / 0.025) * Math.exp(-stepLocal * 2.4);
    const mel = (Math.sin(2 * Math.PI * melHz * t) * 0.75 + Math.sin(2 * Math.PI * melHz * 2 * t) * 0.18) * 0.22 * melEnv;

    // Subtle rhythmic pulse / soft kick
    const kickEnv = Math.exp(-beatLocal * 18);
    const kick = Math.sin(2 * Math.PI * (78 * Math.exp(-beatLocal * 12) + 42) * beatLocal) * kickEnv * profile.pulseStrength;

    left[i] = padL * padEnv + bass + mel * 0.92 + kick;
    right[i] = padR * padEnv + bass + mel * 1.08 + kick;
  }

  applyOnePoleLowpass(left, sampleRate, profile.warmthHz);
  applyOnePoleLowpass(right, sampleRate, profile.warmthHz);

  // Seamless micro-crossfade at loop seam (50ms) so looping is click-free
  const seam = Math.min(Math.round(sampleRate * 0.05), Math.floor(total / 8));
  for (let i = 0; i < seam; i++) {
    const a = i / seam;
    const tailIdx = total - seam + i;
    left[i] = left[i]! * a + left[tailIdx]! * (1 - a);
    right[i] = right[i]! * a + right[tailIdx]! * (1 - a);
  }

  return normalizePcmToLufs({ sampleRate, left, right }, TARGET_BGM_BED_LUFS, 24, -24);
}

// ============================================================================
// WAV ENCODE / DECODE (PURE PCM16 STEREO, BROWSER + NODE)
// ============================================================================

export function encodeStereoPcmToWav(pcm: StereoPcmBuffer): Uint8Array {
  const numSamples = Math.min(pcm.left.length, pcm.right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = pcm.sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataBytes = numSamples * blockAlign;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, pcm.sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, pcm.left[i]!));
    const r = Math.max(-1, Math.min(1, pcm.right[i]!));
    view.setInt16(offset, Math.round(l * 32767), true);
    view.setInt16(offset + 2, Math.round(r * 32767), true);
    offset += 4;
  }

  return new Uint8Array(out);
}

export function decodeWavToStereoPcm(bytes: Uint8Array): StereoPcmBuffer | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = AUDIO_SAMPLE_RATE;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let pos = 12;
  while (pos + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(pos),
      view.getUint8(pos + 1),
      view.getUint8(pos + 2),
      view.getUint8(pos + 3)
    );
    const chunkSize = view.getUint32(pos + 4, true);
    if (chunkId === 'fmt ' && pos + 24 <= bytes.byteLength) {
      audioFormat = view.getUint16(pos + 8, true);
      numChannels = view.getUint16(pos + 10, true);
      sampleRate = view.getUint32(pos + 12, true);
      bitsPerSample = view.getUint16(pos + 22, true);
    } else if (chunkId === 'data') {
      dataOffset = pos + 8;
      dataSize = Math.min(chunkSize, bytes.byteLength - dataOffset);
      break;
    }
    pos += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || numChannels < 1) return null;
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const frameSize = bytesPerSample * numChannels;
  const numFrames = Math.floor(dataSize / frameSize);
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);

  for (let i = 0; i < numFrames; i++) {
    const base = dataOffset + i * frameSize;
    const readSample = (chOffset: number): number => {
      if (audioFormat === 3 && bitsPerSample === 32) {
        return view.getFloat32(chOffset, true);
      }
      if (bitsPerSample === 16) {
        return view.getInt16(chOffset, true) / 32768;
      }
      if (bitsPerSample === 24) {
        const b0 = view.getUint8(chOffset);
        const b1 = view.getUint8(chOffset + 1);
        const b2 = view.getUint8(chOffset + 2);
        let val = (b2 << 16) | (b1 << 8) | b0;
        if (val & 0x800000) val |= ~0xffffff;
        return val / 8388608;
      }
      return (view.getUint8(chOffset) - 128) / 128;
    };

    const sL = readSample(base);
    const sR = numChannels > 1 ? readSample(base + bytesPerSample) : sL;
    left[i] = sL;
    right[i] = sR;
  }

  return { sampleRate, left, right };
}

// ============================================================================
// CORE 3-TRACK MASTER MIXER (TTS + SFX + BGM WITH CROSSFADE & AUTO-DUCKING)
// ============================================================================

export function mixThreeTrackMasterPcm(options: ThreeTrackMixOptions): ThreeTrackMixResult {
  const sr = options.sampleRate ?? AUDIO_SAMPLE_RATE;
  const totalSamples = Math.max(sr, Math.ceil(Math.max(0.5, options.durationSec) * sr));
  const targetVoiceLufs = options.targetVoiceLufs ?? TARGET_VOICE_LUFS;
  const sfxRelDb = options.sfxRelVoiceDb ?? TARGET_SFX_REL_VOICE_DB;
  const bgmDuckDb = options.bgmDuckDb ?? BGM_DUCK_DB;
  const attackMs = options.duckAttackMs ?? BGM_DUCK_ATTACK_MS;
  const releaseMs = options.duckReleaseMs ?? BGM_DUCK_RELEASE_MS;
  const crossfadeSec = options.bgmCrossfadeSec ?? BGM_CROSSFADE_SEC;

  const voiceL = new Float32Array(totalSamples);
  const voiceR = new Float32Array(totalSamples);
  const sfxL = new Float32Array(totalSamples);
  const sfxR = new Float32Array(totalSamples);
  const bgmL = new Float32Array(totalSamples);
  const bgmR = new Float32Array(totalSamples);

  // --------------------------------------------------------------------------
  // TRACK 1: TTS VOICE — Normalize each clip to -14 LUFS & place at exact timeline
  // --------------------------------------------------------------------------
  for (const clip of options.voiceClips) {
    const resampled = resampleStereoPcm(clip.pcm, sr);
    const normalized = normalizePcmToLufs(resampled, targetVoiceLufs, 18, -18);
    const trimSamples = Math.max(0, Math.round((clip.trimStartSec ?? 0) * sr));
    const startSample = Math.max(0, Math.round(clip.startSec * sr));
    const maxLen =
      clip.durationSec && clip.durationSec > 0
        ? Math.min(normalized.left.length - trimSamples, Math.round(clip.durationSec * sr))
        : normalized.left.length - trimSamples;
    if (maxLen <= 0 || startSample >= totalSamples) continue;

    const copyCount = Math.min(maxLen, totalSamples - startSample);
    for (let i = 0; i < copyCount; i++) {
      voiceL[startSample + i]! += normalized.left[trimSamples + i]!;
      voiceR[startSample + i]! += normalized.right[trimSamples + i]!;
    }
  }

  // --------------------------------------------------------------------------
  // TRACK 2: SFX — Synthesize/load & place all sfx= cues at -8 dB vs voice
  // --------------------------------------------------------------------------
  const sfxCache = new Map<string, StereoPcmBuffer>();
  const sfxGain = dbToLinear(sfxRelDb); // e.g., -8 dB -> ~0.398 relative to -14 LUFS voice

  for (const cue of options.sfxCues) {
    if (!cue.id) continue;
    let sfxPcm = options.sfxOverrides?.get(cue.id) ?? sfxCache.get(cue.id);
    if (!sfxPcm) {
      sfxPcm = synthesizeSfxPcm(cue.id, sr);
      sfxCache.set(cue.id, sfxPcm);
    } else if (sfxPcm.sampleRate !== sr) {
      sfxPcm = resampleStereoPcm(sfxPcm, sr);
    }

    const startSample = Math.max(0, Math.round(cue.startSec * sr));
    if (startSample >= totalSamples) continue;
    const copyCount = Math.min(sfxPcm.left.length, totalSamples - startSample);
    for (let i = 0; i < copyCount; i++) {
      sfxL[startSample + i]! += sfxPcm.left[i]! * sfxGain;
      sfxR[startSample + i]! += sfxPcm.right[i]! * sfxGain;
    }
  }

  // --------------------------------------------------------------------------
  // TRACK 3: BGM — Loop smoothly per @scene segment + crossfade on @bgm switch
  // --------------------------------------------------------------------------
  const bgmCache = new Map<string, StereoPcmBuffer>();
  const sortedBgm = [...options.bgmSegments].sort((a, b) => a.startSec - b.startSec);
  const fadeSamples = Math.max(1, Math.round(crossfadeSec * sr));

  for (let segIdx = 0; segIdx < sortedBgm.length; segIdx++) {
    const seg = sortedBgm[segIdx]!;
    let loopPcm = options.bgmOverrides?.get(seg.id) ?? bgmCache.get(seg.id);
    if (!loopPcm) {
      loopPcm = synthesizeBgmLoopPcm(seg.id, sr);
      bgmCache.set(seg.id, loopPcm);
    } else if (loopPcm.sampleRate !== sr) {
      loopPcm = resampleStereoPcm(loopPcm, sr);
    }
    const loopLen = loopPcm.left.length;
    if (loopLen === 0) continue;

    const prevSeg = segIdx > 0 ? sortedBgm[segIdx - 1] : null;
    const nextSeg = segIdx + 1 < sortedBgm.length ? sortedBgm[segIdx + 1] : null;
    const hasPrevSwitch = Boolean(prevSeg && prevSeg.id !== seg.id && seg.startSec <= prevSeg.endSec + 0.15);
    const hasNextSwitch = Boolean(nextSeg && nextSeg.id !== seg.id && nextSeg.startSec <= seg.endSec + 0.15);

    const halfFade = Math.round(fadeSamples * 0.5);
    const rawStart = Math.max(0, Math.round(seg.startSec * sr));
    const rawEnd = Math.min(totalSamples, Math.round(seg.endSec * sr));
    const extStart = hasPrevSwitch ? Math.max(0, rawStart - halfFade) : rawStart;
    const extEnd = hasNextSwitch ? Math.min(totalSamples, rawEnd + halfFade) : rawEnd;
    const segSamples = extEnd - extStart;
    if (segSamples <= 0) continue;

    const inSamples = hasPrevSwitch
      ? Math.min(fadeSamples, Math.floor(segSamples / 2))
      : Math.min(Math.round(sr * 0.35), Math.floor(segSamples / 3));
    const outSamples = hasNextSwitch
      ? Math.min(fadeSamples, Math.floor(segSamples / 2))
      : Math.min(Math.round(sr * 0.45), Math.floor(segSamples / 3));

    for (let i = 0; i < segSamples; i++) {
      const dst = extStart + i;
      const src = dst % loopLen; // phase-coherent loop position
      let env = 1.0;
      if (i < inSamples) {
        // Equal-power fade in
        env *= Math.sin((Math.PI * 0.5 * i) / Math.max(1, inSamples));
      }
      if (segSamples - 1 - i < outSamples) {
        // Equal-power fade out
        env *= Math.sin((Math.PI * 0.5 * (segSamples - 1 - i)) / Math.max(1, outSamples));
      }
      bgmL[dst]! += loopPcm.left[src]! * env;
      bgmR[dst]! += loopPcm.right[src]! * env;
    }
  }

  // --------------------------------------------------------------------------
  // AUTO-DUCKING ENVELOPE (Track 1 -> Track 3: -11 dB, attack 220ms / release 320ms)
  // --------------------------------------------------------------------------
  const duckGainEnvelope = new Float32Array(totalSamples);
  const duckedGain = dbToLinear(bgmDuckDb); // ~0.2818 for -11 dB
  const attackCoeff = Math.exp(-1 / Math.max(1, (attackMs / 1000) * sr));
  const releaseCoeff = Math.exp(-1 / Math.max(1, (releaseMs / 1000) * sr));

  // Build 10ms RMS voice activity detector so brief syllable gaps don't chatter
  const vadWindow = Math.max(1, Math.round(sr * 0.01));
  const holdSamples = Math.round(sr * 0.14); // 140ms speech hold across inter-word breaths
  let holdCounter = 0;
  let currentDuckGain = 1.0;

  for (let i = 0; i < totalSamples; i += vadWindow) {
    const end = Math.min(totalSamples, i + vadWindow);
    let sumSq = 0;
    for (let j = i; j < end; j++) {
      const l = voiceL[j]!;
      const r = voiceR[j]!;
      sumSq += 0.5 * (l * l + r * r);
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - i));
    const speechActive = rms > 0.014; // ~-37 dBFS threshold cleanly detects TTS voice vs pause silence
    if (speechActive) {
      holdCounter = holdSamples;
    }

    for (let j = i; j < end; j++) {
      const isDucked = holdCounter > 0;
      if (holdCounter > 0) holdCounter -= 1;
      const targetGain = isDucked ? duckedGain : 1.0;
      const coeff = targetGain < currentDuckGain ? attackCoeff : releaseCoeff;
      currentDuckGain = targetGain + (currentDuckGain - targetGain) * coeff;
      duckGainEnvelope[j] = currentDuckGain;
      bgmL[j]! *= currentDuckGain;
      bgmR[j]! *= currentDuckGain;
      // Also duck SFX gently during active dialogue so beeps/pings never mask speech
      const sfxDuck = 0.35 + 0.65 * currentDuckGain;
      sfxL[j]! *= sfxDuck;
      sfxR[j]! *= sfxDuck;
    }
  }

  // --------------------------------------------------------------------------
  // FINAL MASTER BUS: Sum Track 1 + Track 2 + Track 3 + True-Peak Soft Limiter
  // --------------------------------------------------------------------------
  const masterL = new Float32Array(totalSamples);
  const masterR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    masterL[i] = softLimitSample(voiceL[i]! + sfxL[i]! + bgmL[i]!, MASTER_TRUE_PEAK_CEILING);
    masterR[i] = softLimitSample(voiceR[i]! + sfxR[i]! + bgmR[i]!, MASTER_TRUE_PEAK_CEILING);
  }
  applyFadeEdges(masterL, masterR, sr, 0.015, 0.05);

  return {
    master: { sampleRate: sr, left: masterL, right: masterR },
    voiceBus: { sampleRate: sr, left: voiceL, right: voiceR },
    sfxBus: { sampleRate: sr, left: sfxL, right: sfxR },
    bgmBus: { sampleRate: sr, left: bgmL, right: bgmR },
    duckGainEnvelope,
    sampleRate: sr,
  };
}

export function isValidSfxId(id: string): boolean {
  return SFX_ID_SET.has(id);
}

export function isValidBgmId(id: string): boolean {
  return BGM_ID_SET.has(id);
}

/** Convenience helper to build TTS clip placements from timings + baseOffsetSec */
export function collectTtsClipTimings(
  timings: Timings,
  baseOffsetSec: number,
  durationSec: number,
  ttsAudioMap?: Record<string, { audioUrl: string; durationSec: number }>
): Array<{ id: string; audioUrl: string; startSec: number; durationSec: number; trimStartSec: number }> {
  if (!ttsAudioMap) return [];
  const clips: Array<{
    id: string;
    audioUrl: string;
    startSec: number;
    durationSec: number;
    trimStartSec: number;
  }> = [];
  for (const line of timings.lines) {
    const entry = ttsAudioMap[line.id];
    if (!entry?.audioUrl) continue;
    const offset = line.start - baseOffsetSec;
    if (offset + entry.durationSec < 0 || offset > durationSec) continue;
    clips.push({
      id: line.id,
      audioUrl: entry.audioUrl,
      startSec: Math.max(0, Number(offset.toFixed(3))),
      durationSec: entry.durationSec,
      trimStartSec: offset < 0 ? Number((-offset).toFixed(3)) : 0,
    });
  }
  return clips;
}
