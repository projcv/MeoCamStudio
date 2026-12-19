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
  private activeBgmId = 'bgm_storytelling_lantern';

  // Scales per BGM preset (Hz)
  private readonly bgmProfiles: Readonly<
    Record<string, { scale: readonly number[]; intervalMs: number; wave: OscillatorType }>
  > = {
    bgm_storytelling_lantern: {
      scale: [261.63, 293.66, 349.23, 392.0, 440.0, 523.25],
      intervalMs: 1150,
      wave: 'triangle',
    },
    bgm_village_dusk: {
      scale: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
      intervalMs: 1050,
      wave: 'triangle',
    },
    bgm_comedy_upbeat: {
      scale: [329.63, 392.0, 440.0, 493.88, 523.25, 659.25],
      intervalMs: 560,
      wave: 'sine',
    },
    bgm_suspense_tension: {
      scale: [146.83, 155.56, 174.61, 185.0, 220.0, 233.08],
      intervalMs: 1350,
      wave: 'sine',
    },
    bgm_battle_epic: {
      scale: [130.81, 146.83, 174.61, 196.0, 233.08, 261.63],
      intervalMs: 620,
      wave: 'sawtooth',
    },
    bgm_adventure_quest: {
      scale: [261.63, 329.63, 392.0, 440.0, 523.25, 587.33],
      intervalMs: 740,
      wave: 'triangle',
    },
    bgm_sad_piano: {
      scale: [220.0, 246.94, 261.63, 293.66, 329.63, 392.0],
      intervalMs: 1450,
      wave: 'sine',
    },
    bgm_tropical_breeze: {
      scale: [293.66, 369.99, 440.0, 493.88, 587.33, 659.25],
      intervalMs: 680,
      wave: 'sine',
    },
    bgm_prehistoric_drums: {
      scale: [110.0, 130.81, 146.83, 164.81, 196.0, 220.0],
      intervalMs: 580,
      wave: 'triangle',
    },
    bgm_modern_lofi: {
      scale: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25],
      intervalMs: 920,
      wave: 'sine',
    },
  };

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setBgmTrack(bgmId?: string): void {
    const nextId = bgmId && this.bgmProfiles[bgmId] ? bgmId : 'bgm_storytelling_lantern';
    if (nextId === this.activeBgmId) return;
    this.activeBgmId = nextId;
    if (this.enabled) {
      this.stopBgm();
      this.startBgm();
    }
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
    const profile = this.bgmProfiles[this.activeBgmId] ?? this.bgmProfiles.bgm_storytelling_lantern!;
    const playPluck = () => {
      if (!this.enabled || !this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const seq = [0, 2, 3, 2, 4, 3, 1, 0];
      const freq = profile.scale[seq[this.noteIndex % seq.length] ?? 0] ?? 261.63;
      this.noteIndex += 1;

      osc.type = profile.wave;
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(profile.wave === 'sawtooth' ? 0.12 : 0.25, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.001, now + Math.min(1.4, profile.intervalMs / 900));

      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + Math.min(1.45, profile.intervalMs / 850));
    };
    playPluck();
    this.bgmTimer = window.setInterval(playPluck, profile.intervalMs);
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
    } else if (sfxId === 'footsteps_wood' || sfxId === 'footsteps_stone' || sfxId === 'door_slam') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const baseHz = sfxId === 'door_slam' ? 92 : sfxId === 'footsteps_stone' ? 165 : 110;
      const dur = sfxId === 'door_slam' ? 0.22 : 0.11;
      osc.frequency.setValueAtTime(baseHz, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + dur * 0.85);
      gain.gain.setValueAtTime(sfxId === 'door_slam' ? 0.2 : 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } else if (sfxId === 'temple_bell' || sfxId === 'phone_ring') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f0 = sfxId === 'temple_bell' ? 220 : 880;
      const dur = sfxId === 'temple_bell' ? 1.4 : 0.55;
      osc.frequency.setValueAtTime(f0, now);
      if (sfxId === 'phone_ring') {
        osc.frequency.setValueAtTime(1108, now + 0.18);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    } else if (sfxId === 'dino_roar' || sfxId === 'explosion_distant' || sfxId === 'thunder_distant') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const startHz = sfxId === 'dino_roar' ? 145 : 75;
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.85);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.94);
    } else {
      // Soft filtered ambience / wind / rain / waves / paper / birds / typing
      const bufferSize = Math.floor(ctx.sampleRate * 0.4);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.sin(i * 0.17) * 0.5 + Math.cos(i * 0.43) * 0.5) * 0.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value =
        sfxId === 'paper_rustle' || sfxId === 'keyboard_typing' || sfxId === 'birds_morning'
          ? 1850
          : sfxId === 'rain_soft' || sfxId === 'cooking_sizzle'
            ? 1400
            : 580;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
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
