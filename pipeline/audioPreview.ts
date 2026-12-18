/**
 * Zero-dependency Web Audio procedural Foley SFX & Vietnamese pentatonic BGM previewer.
 * Simulates Section 5.1 mix ratios (VO 1.0, SFX 0.45, BGM 0.35 ducked -8dB during speech).
 */

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private enabled = false;
  private noteIndex = 0;

  // Vietnamese northern pentatonic scale (C4, D4, F4, G4, A4, C5)
  private readonly pentatonicHz = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25];

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(enable: boolean): void {
    this.enabled = enable;
    if (!enable) {
      this.stopBgm();
      return;
    }
    this.ensureContext();
    this.startBgm();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.08;
      this.bgmGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVoiceDucking(isSpeaking: boolean): void {
    if (!this.ctx || !this.bgmGain) return;
    const targetGain = isSpeaking ? 0.045 : 0.11; // ~8dB duck when VO active
    this.bgmGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);
  }

  private startBgm(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    const playPluck = () => {
      if (!this.enabled || !this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const seq = [0, 2, 3, 2, 4, 3, 1, 0];
      const freq = this.pentatonicHz[seq[this.noteIndex % seq.length] ?? 0] ?? 261.63;
      this.noteIndex += 1;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.28, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 1.4);
    };
    playPluck();
    this.bgmTimer = window.setInterval(playPluck, 1150);
  }

  private stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public triggerSfx(sfxId: string): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (sfxId === 'door_creak') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.72);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.78);
    } else if (sfxId === 'footsteps_wood') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      // Soft filtered wind / paper / lamp shimmer
      const bufferSize = Math.floor(ctx.sampleRate * 0.35);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.sin(i * 0.17) * 0.5 + Math.cos(i * 0.43) * 0.5) * 0.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = sfxId === 'paper_rustle' ? 1800 : 650;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      src.connect(filter);
      filter.connect(gain);
      src.start(now);
    }
  }

  public dispose(): void {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
