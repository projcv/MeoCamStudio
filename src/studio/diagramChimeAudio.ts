/**
 * Procedural WebAudio "TING!" Bell Chime Synthesizer for 3D Explainer Charts & Slot-Reel Counters.
 * Zero external files / 404 risk — works in real-time browser preview AND offline MP4 audio mixing.
 */

let sharedChimeCtx: AudioContext | null = null;

function getChimeAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedChimeCtx) {
    try {
      sharedChimeCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedChimeCtx.state === 'suspended') {
    sharedChimeCtx.resume().catch(() => {});
  }
  return sharedChimeCtx;
}

/**
 * Play a crisp, bright arcade/game-show "TING!" chime when a 3D slot reel or stat locks in.
 */
export function playDiagramTingChime(volume = 0.24): void {
  const ctx = getChimeAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + 0.005;
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.01, Math.min(0.45, volume)), now);
    master.connect(ctx.destination);

    // Dual-harmonic crystalline bell (G6 1567.98Hz + G7 3135.96Hz + sparkling B6 overtone)
    const freqs = [
      { f: 1567.98, amp: 0.62, decay: 0.48 },
      { f: 3135.96, amp: 0.34, decay: 0.32 },
      { f: 2349.32, amp: 0.18, decay: 0.24 },
      { f: 4698.63, amp: 0.10, decay: 0.14 },
    ];

    for (const part of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(part.f, now);
      osc.frequency.exponentialRampToValueAtTime(part.f * 1.003, now + 0.03);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(part.amp, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + part.decay);

      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + part.decay + 0.02);
    }
  } catch {
    // Audio playback blocked before user gesture — fail silently
  }
}

/**
 * Synthesize a deterministic stereo PCM "TING!" bell chime directly into offline export buffers
 * at `startSec` so exported MP4 videos contain the exact same crisp bell chime synced to the 3D lock-in!
 */
export function mixDiagramTingIntoStereo(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  startSec: number,
  gain = 0.24
): void {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const durSamples = Math.floor(0.52 * sampleRate);
  const endIdx = Math.min(left.length, startIdx + durSamples);
  if (startIdx >= endIdx) return;

  const twoPi = Math.PI * 2;
  for (let i = startIdx; i < endIdx; i++) {
    const t = (i - startIdx) / sampleRate;
    const attack = t < 0.005 ? t / 0.005 : 1.0;
    const s1 = Math.sin(twoPi * 1567.98 * t) * Math.exp(-t * 7.2) * 0.62;
    const s2 = Math.sin(twoPi * 3135.96 * t) * Math.exp(-t * 11.5) * 0.34;
    const s3 = Math.sin(twoPi * 2349.32 * t) * Math.exp(-t * 14.0) * 0.18;
    const s4 = Math.sin(twoPi * 4698.63 * t) * Math.exp(-t * 22.0) * 0.10;
    const val = (s1 + s2 + s3 + s4) * attack * gain;
    left[i] = Math.max(-0.98, Math.min(0.98, left[i]! + val));
    right[i] = Math.max(-0.98, Math.min(0.98, right[i]! + val));
  }
}
