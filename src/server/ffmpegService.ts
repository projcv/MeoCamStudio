import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  AUDIO_SAMPLE_RATE,
  BGM_CROSSFADE_SEC,
  BGM_DUCK_ATTACK_MS,
  BGM_DUCK_RELEASE_MS,
  TARGET_SFX_REL_VOICE_DB,
  TARGET_VOICE_LUFS,
  encodeStereoPcmToWav,
  isValidBgmId,
  isValidSfxId,
  synthesizeBgmLoopPcm,
  synthesizeSfxPcm,
} from '../studio/audioMixer';

const execFileAsync = promisify(execFile);

export type FfmpegVideoEncoder = 'h264_nvenc' | 'libx264';

export interface FfmpegStatus {
  available: boolean;
  version: string | null;
  ffprobeAvailable: boolean;
  preferredEncoder: FfmpegVideoEncoder;
  nvencAvailable: boolean;
}

export interface FfmpegAudioClipInput {
  audioUrl: string;
  startSec: number;
  durationSec?: number;
  trimStartSec?: number;
}

export interface FfmpegSfxCueInput {
  id: string;
  startSec: number;
}

export interface FfmpegBgmSegmentInput {
  id: string;
  startSec: number;
  endSec: number;
}

export interface ResolvedVoiceClip {
  filePath: string;
  startMs: number;
  trimStartSec: number;
}

export interface ResolvedSfxCue {
  id: string;
  filePath: string;
  startMs: number;
}

export interface ResolvedBgmSegment {
  id: string;
  filePath: string;
  startSec: number;
  endSec: number;
}

export interface FfmpegThreeTrackGraphResult {
  inputArgs: string[];
  filterComplex: string;
  hasAudio: boolean;
}

/**
 * Pure, deterministic FFmpeg 3-track audio filtergraph builder:
 *   - Track 1 (TTS Voice): `loudnorm=I=-14:TP=-1.5:LRA=11` per clip + `adelay` at exact timestamps
 *                          (naturally preserves silent `pause=<sec>` intervals!).
 *   - Track 2 (SFX):       `volume=-8dB` (within -6..-10 dB vs voice) + `adelay` per cue (multi-SFX supported).
 *   - Track 3 (BGM):       `-stream_loop -1` per scene segment, `acrossfade=d=0.60` when `@bgm` switches,
 *                          and smooth `sidechaincompress` auto-ducking (-10..-12 dB, attack 220ms, release 320ms)
 *                          keyed by Track 1 voice bus.
 */
export function buildFfmpegThreeTrackFilterGraph(params: {
  durationSec: number;
  voiceClips: readonly ResolvedVoiceClip[];
  sfxCues: readonly ResolvedSfxCue[];
  bgmSegments: readonly ResolvedBgmSegment[];
  voiceTargetLufs?: number;
  sfxVolumeDb?: number;
  crossfadeSec?: number;
  duckAttackMs?: number;
  duckReleaseMs?: number;
}): FfmpegThreeTrackGraphResult {
  const safeDuration = Math.max(0.5, params.durationSec);
  const voiceLufs = params.voiceTargetLufs ?? TARGET_VOICE_LUFS;
  const sfxVolDb = params.sfxVolumeDb ?? TARGET_SFX_REL_VOICE_DB;
  const crossfadeSec = params.crossfadeSec ?? BGM_CROSSFADE_SEC;
  const attackMs = params.duckAttackMs ?? BGM_DUCK_ATTACK_MS;
  const releaseMs = params.duckReleaseMs ?? BGM_DUCK_RELEASE_MS;

  const hasVoice = params.voiceClips.length > 0;
  const hasSfx = params.sfxCues.length > 0;
  const hasBgm = params.bgmSegments.length > 0;
  if (!hasVoice && !hasSfx && !hasBgm) {
    return { inputArgs: [], filterComplex: '', hasAudio: false };
  }

  const inputArgs: string[] = [];
  const filterParts: string[] = [];
  let nextInputIdx = 1; // 0 is silent video MP4

  // --------------------------------------------------------------------------
  // TRACK 1: TTS VOICE BUS (Normalized ~-14 LUFS, exact timestamp placement)
  // --------------------------------------------------------------------------
  let voiceBusLabel: string | null = null;
  if (hasVoice) {
    const voiceLabels: string[] = [];
    for (let i = 0; i < params.voiceClips.length; i++) {
      const clip = params.voiceClips[i]!;
      const idx = nextInputIdx++;
      inputArgs.push('-i', clip.filePath);
      const trimPrefix =
        clip.trimStartSec > 0.005
          ? `atrim=start=${clip.trimStartSec.toFixed(3)},asetpts=PTS-STARTPTS,`
          : '';
      filterParts.push(
        `[${idx}:a]${trimPrefix}aresample=${AUDIO_SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=${voiceLufs.toFixed(1)}:TP=-1.5:LRA=11,adelay=${clip.startMs}|${clip.startMs}[v${i}]`
      );
      voiceLabels.push(`[v${i}]`);
    }

    if (voiceLabels.length === 1) {
      filterParts.push(
        `${voiceLabels[0]}apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[voice_bus]`
      );
    } else {
      filterParts.push(
        `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[voice_bus]`
      );
    }
    voiceBusLabel = '[voice_bus]';
  }

  // --------------------------------------------------------------------------
  // TRACK 2: SFX BUS (-8 dB relative to voice, exact cue timestamps)
  // --------------------------------------------------------------------------
  let sfxBusLabel: string | null = null;
  if (hasSfx) {
    const sfxLabels: string[] = [];
    for (let i = 0; i < params.sfxCues.length; i++) {
      const cue = params.sfxCues[i]!;
      const idx = nextInputIdx++;
      inputArgs.push('-i', cue.filePath);
      filterParts.push(
        `[${idx}:a]aresample=${AUDIO_SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${sfxVolDb.toFixed(1)}dB,adelay=${cue.startMs}|${cue.startMs}[s${i}]`
      );
      sfxLabels.push(`[s${i}]`);
    }

    if (sfxLabels.length === 1) {
      filterParts.push(
        `${sfxLabels[0]}apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[sfx_bus]`
      );
    } else {
      filterParts.push(
        `${sfxLabels.join('')}amix=inputs=${sfxLabels.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[sfx_bus]`
      );
    }
    sfxBusLabel = '[sfx_bus]';
  }

  // --------------------------------------------------------------------------
  // TRACK 3: BGM BUS (Looped per scene + acrossfade on switch + sidechain auto-ducking)
  // --------------------------------------------------------------------------
  let bgmBusLabel: string | null = null;
  if (hasBgm) {
    const sortedBgm = [...params.bgmSegments]
      .filter((seg) => seg.endSec > seg.startSec + 0.05)
      .sort((a, b) => a.startSec - b.startSec);

    if (sortedBgm.length > 0) {
      const segLabels: string[] = [];
      const segDurations: number[] = [];

      for (let i = 0; i < sortedBgm.length; i++) {
        const seg = sortedBgm[i]!;
        const idx = nextInputIdx++;
        // Loop BGM seamlessly across long scenes
        inputArgs.push('-stream_loop', '-1', '-i', seg.filePath);
        const segDur = Math.max(0.25, seg.endSec - seg.startSec);
        const nextSeg = sortedBgm[i + 1];
        const overlapsNext = Boolean(nextSeg && nextSeg.startSec <= seg.endSec + 0.15);
        const trimDur = overlapsNext ? segDur + crossfadeSec * 0.5 : segDur;
        const fadeOutDur = Math.min(0.4, trimDur * 0.25);
        const fadeOutStart = Math.max(0, trimDur - fadeOutDur);
        const fadeIn = i === 0 ? `afade=t=in:st=0:d=${Math.min(0.35, trimDur * 0.2).toFixed(3)},` : '';
        const fadeOut =
          !overlapsNext && i === sortedBgm.length - 1
            ? `,afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOutDur.toFixed(3)}`
            : '';

        filterParts.push(
          `[${idx}:a]atrim=0:${trimDur.toFixed(3)},asetpts=PTS-STARTPTS,aresample=${AUDIO_SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,${fadeIn}volume=1.0${fadeOut}[bseg${i}]`
        );
        segLabels.push(`[bseg${i}]`);
        segDurations.push(trimDur);
      }

      // Chain BGM segments with smooth equal-power acrossfade when switching @bgm
      let currentBgmLabel = segLabels[0]!;
      let currentChainDur = segDurations[0]!;
      const firstStartMs = Math.max(0, Math.round(sortedBgm[0]!.startSec * 1000));

      for (let i = 1; i < segLabels.length; i++) {
        const segDur = segDurations[i]!;
        const xfDur = Math.max(0.1, Math.min(crossfadeSec, currentChainDur * 0.35, segDur * 0.35));
        const outLabel = `[bxf${i}]`;
        filterParts.push(
          `${currentBgmLabel}${segLabels[i]}acrossfade=d=${xfDur.toFixed(3)}:c1=tri:c2=tri${outLabel}`
        );
        currentBgmLabel = outLabel;
        currentChainDur = Math.max(0.25, currentChainDur + segDur - xfDur);
      }

      const delayPrefix = firstStartMs > 0 ? `adelay=${firstStartMs}|${firstStartMs},` : '';
      filterParts.push(
        `${currentBgmLabel}${delayPrefix}apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[bgm_raw]`
      );

      if (voiceBusLabel) {
        // Split voice bus so one branch goes to final mix and one drives smooth BGM auto-ducking (-11 dB, 220/320ms)
        filterParts.push(`[voice_bus]asplit=2[voice_mix][voice_sc]`);
        filterParts.push(
          `[bgm_raw][voice_sc]sidechaincompress=threshold=0.025:ratio=6:attack=${attackMs}:release=${releaseMs}:knee=2.5:makeup=1[bgm_bus]`
        );
        voiceBusLabel = '[voice_mix]';
        bgmBusLabel = '[bgm_bus]';
      } else {
        bgmBusLabel = '[bgm_raw]';
      }
    }
  }

  // --------------------------------------------------------------------------
  // FINAL MASTER BUS: Mix all active tracks + True-Peak Limiter (-1.0 dBFS)
  // --------------------------------------------------------------------------
  const activeBuses = [voiceBusLabel, sfxBusLabel, bgmBusLabel].filter((x): x is string => Boolean(x));
  if (activeBuses.length === 0) {
    return { inputArgs: [], filterComplex: '', hasAudio: false };
  }

  if (activeBuses.length === 1) {
    filterParts.push(
      `${activeBuses[0]}alimiter=limit=0.891:attack=5:release=50,apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[aout]`
    );
  } else {
    filterParts.push(
      `${activeBuses.join('')}amix=inputs=${activeBuses.length}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.891:attack=5:release=50,apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[aout]`
    );
  }

  return {
    inputArgs,
    filterComplex: filterParts.join(';'),
    hasAudio: true,
  };
}

interface ActiveFfmpegSession {
  jobId: string;
  width: number;
  height: number;
  fps: number;
  inputFormat: 'mjpeg' | 'rgba';
  totalFrames: number;
  receivedFrames: number;
  encoderUsed: FfmpegVideoEncoder;
  tempSilentPath: string;
  finalOutputPath: string;
  finalFilename: string;
  process: ChildProcessWithoutNullStreams;
  stderrLines: string[];
  closed: boolean;
  closePromise: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
  errorMessage: string | null;
  idleTimer: NodeJS.Timeout | null;
  state: 'running' | 'finalizing' | 'done' | 'failed' | 'canceled';
}

const MAX_STDERR_LINES = 50;
const IDLE_TIMEOUT_MS = 3 * 60 * 1000;

function getFfmpegBin(): string {
  return process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
}

function getFfprobeBin(): string {
  const custom = process.env.FFMPEG_PATH?.trim();
  if (custom) {
    return path.join(path.dirname(custom), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  }
  return 'ffprobe';
}

function buildEncoderArgs(encoder: FfmpegVideoEncoder, crf: number, fps: number): string[] {
  const safeCrf = Math.max(14, Math.min(32, Math.round(crf)));
  const isHighFps = fps >= 48;
  const gop = Math.max(24, Math.round(fps * 2));
  const codecArgs =
    encoder === 'h264_nvenc'
      ? [
          '-c:v',
          'h264_nvenc',
          '-preset',
          isHighFps ? 'p4' : 'p5',
          '-profile:v',
          'high',
          '-level:v',
          isHighFps ? '4.2' : '4.0',
          '-rc',
          'vbr',
          '-cq',
          String(Math.min(34, safeCrf + 2)),
          '-b:v',
          '0',
          '-g',
          String(gop),
        ]
      : [
          '-c:v',
          'libx264',
          '-preset',
          isHighFps ? 'fast' : 'medium',
          '-profile:v',
          'high',
          '-level:v',
          isHighFps ? '4.2' : '4.0',
          '-crf',
          String(safeCrf),
          '-g',
          String(gop),
          '-bf',
          '2',
        ];

  return [
    ...codecArgs,
    '-r',
    String(fps),
    '-pix_fmt',
    'yuv420p',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
  ];
}

function sanitizeSlug(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'meocam';
}

export class FfmpegExportService {
  private readonly rootDir: string;
  private readonly outDir: string;
  private readonly ttsCacheDir: string;
  private readonly audioAssetCacheDir: string;
  private readonly sessions = new Map<string, ActiveFfmpegSession>();
  private cachedStatus: FfmpegStatus | null = null;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.outDir = path.join(rootDir, 'public', 'video-exports');
    this.ttsCacheDir = path.join(rootDir, 'public', 'tts-cache');
    this.audioAssetCacheDir = path.join(rootDir, 'public', 'audio-cache');
    fs.mkdirSync(this.outDir, { recursive: true });
    fs.mkdirSync(this.ttsCacheDir, { recursive: true });
    fs.mkdirSync(path.join(this.audioAssetCacheDir, 'sfx'), { recursive: true });
    fs.mkdirSync(path.join(this.audioAssetCacheDir, 'bgm'), { recursive: true });
    this.cleanupOldTempFiles();
  }

  public getOutputDir(): string {
    return this.outDir;
  }

  private cleanupOldTempFiles(): void {
    try {
      const now = Date.now();
      for (const entry of fs.readdirSync(this.outDir)) {
        if (!entry.startsWith('.tmp-')) continue;
        const full = path.join(this.outDir, entry);
        const st = fs.statSync(full);
        if (now - st.mtimeMs > 30 * 60 * 1000) {
          fs.rmSync(full, { force: true });
        }
      }
    } catch {
      // ignore cleanup failures
    }
  }

  public async detectStatus(forceRefresh = false): Promise<FfmpegStatus> {
    if (this.cachedStatus && !forceRefresh) return this.cachedStatus;

    let available = false;
    let version: string | null = null;
    let ffprobeAvailable = false;
    let nvencAvailable = false;

    try {
      const { stdout } = await execFileAsync(getFfmpegBin(), ['-version'], { timeout: 3000 });
      available = true;
      version = stdout.split(/\r?\n/)[0]?.trim() ?? 'ffmpeg';
    } catch {
      available = false;
    }

    if (available) {
      try {
        await execFileAsync(getFfprobeBin(), ['-version'], { timeout: 3000 });
        ffprobeAvailable = true;
      } catch {
        ffprobeAvailable = false;
      }
      try {
        const { stdout } = await execFileAsync(getFfmpegBin(), ['-hide_banner', '-encoders'], {
          timeout: 4000,
        });
        if (stdout.includes('h264_nvenc')) {
          try {
            await execFileAsync(
              getFfmpegBin(),
              ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-frames:v', '1', '-c:v', 'h264_nvenc', '-f', 'null', '-'],
              { timeout: 4000 }
            );
            nvencAvailable = true;
          } catch {
            nvencAvailable = false;
          }
        }
      } catch {
        nvencAvailable = false;
      }
    }

    this.cachedStatus = {
      available,
      version,
      ffprobeAvailable,
      nvencAvailable,
      preferredEncoder: nvencAvailable ? 'h264_nvenc' : 'libx264',
    };
    return this.cachedStatus;
  }

  private resetIdleTimer(session: ActiveFfmpegSession): void {
    if (session.idleTimer) clearTimeout(session.idleTimer);
    session.idleTimer = setTimeout(() => {
      if (session.state === 'running') {
        session.errorMessage = 'Phiên xuất video FFmpeg quá thời gian chờ khung hình (timeout).';
        this.cancelSession(session.jobId);
      }
    }, IDLE_TIMEOUT_MS);
    session.idleTimer.unref?.();
  }

  public async startSession(params: {
    width: number;
    height: number;
    fps: number;
    totalFrames: number;
    slug: string;
    format: string;
    crf?: number;
    inputFormat?: 'mjpeg' | 'rgba';
  }): Promise<{ jobId: string; filename: string; encoderUsed: FfmpegVideoEncoder; inputFormat: 'mjpeg' | 'rgba' }> {
    const status = await this.detectStatus();
    if (!status.available) {
      throw new Error('FFmpeg chưa sẵn sàng trên hệ thống.');
    }

    const width = Math.max(2, params.width % 2 === 0 ? params.width : params.width - 1);
    const height = Math.max(2, params.height % 2 === 0 ? params.height : params.height - 1);
    const fps = Math.max(12, Math.min(60, Math.round(params.fps)));
    const crf = params.crf ?? 20;
    const inputFormat: 'mjpeg' | 'rgba' = params.inputFormat ?? 'mjpeg';
    const encoderUsed: FfmpegVideoEncoder = status.preferredEncoder;

    const jobId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const safeSlug = sanitizeSlug(params.slug);
    const safeFormat = sanitizeSlug(params.format);
    const finalFilename = `${safeSlug}_${safeFormat}_${jobId.slice(-5)}.mp4`;
    const tempSilentPath = path.join(this.outDir, `.tmp-${jobId}-silent.mp4`);
    const finalOutputPath = path.join(this.outDir, finalFilename);

    const inputArgs =
      inputFormat === 'mjpeg'
        ? ['-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps), '-i', '-']
        : ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-'];

    const args = [
      '-y',
      ...inputArgs,
      '-an',
      ...buildEncoderArgs(encoderUsed, crf, fps),
      '-movflags',
      '+faststart',
      tempSilentPath,
    ];

    const child = spawn(getFfmpegBin(), args, { shell: false });
    const stderrLines: string[] = [];
    let resolveClose!: (info: { code: number | null; signal: NodeJS.Signals | null }) => void;
    const closePromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
      (resolve) => {
        resolveClose = resolve;
      }
    );

    const session: ActiveFfmpegSession = {
      jobId,
      width,
      height,
      fps,
      inputFormat,
      totalFrames: Math.max(1, params.totalFrames),
      receivedFrames: 0,
      encoderUsed,
      tempSilentPath,
      finalOutputPath,
      finalFilename,
      process: child,
      stderrLines,
      closed: false,
      closePromise,
      errorMessage: null,
      idleTimer: null,
      state: 'running',
    };

    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (!text) return;
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        stderrLines.push(line.slice(0, 400));
        if (stderrLines.length > MAX_STDERR_LINES) stderrLines.shift();
      }
    });

    child.stdin.on('error', (err: Error) => {
      if (session.state === 'canceled' || session.state === 'done') return;
      if (!session.errorMessage) session.errorMessage = `Lỗi ghi frame vào FFmpeg: ${err.message}`;
    });

    child.on('error', (err: Error) => {
      session.errorMessage = `Không thể chạy FFmpeg: ${err.message}`;
      session.closed = true;
      session.state = 'failed';
      resolveClose({ code: -1, signal: null });
    });

    child.on('close', (code, signal) => {
      session.closed = true;
      resolveClose({ code, signal });
      if (session.state === 'running' && code !== 0 && !session.errorMessage) {
        const tail = session.stderrLines.slice(-4).join(' ');
        session.errorMessage = `FFmpeg dừng sớm (code ${code ?? signal})${tail ? `: ${tail}` : ''}`;
        session.state = 'failed';
      }
    });

    this.sessions.set(jobId, session);
    this.resetIdleTimer(session);

    await new Promise<void>((r) => setImmediate(r));
    if (session.state === 'failed') {
      this.cleanupSession(session, true);
      throw new Error(session.errorMessage ?? 'Không khởi tạo được FFmpeg.');
    }

    return { jobId, filename: finalFilename, encoderUsed, inputFormat };
  }

  public async writeFrame(jobId: string, frameBuffer: Buffer): Promise<{ receivedFrames: number }> {
    const session = this.sessions.get(jobId);
    if (!session) throw new Error('Phiên xuất FFmpeg không tồn tại hoặc đã kết thúc.');
    if (session.state !== 'running') {
      throw new Error(session.errorMessage ?? 'Phiên xuất FFmpeg không còn hoạt động.');
    }
    if (session.inputFormat === 'rgba') {
      const expectedBytes = session.width * session.height * 4;
      if (frameBuffer.length !== expectedBytes) {
        throw new Error(
          `Kích thước frame không khớp (${frameBuffer.length} vs ${expectedBytes} bytes).`
        );
      }
    } else if (frameBuffer.length < 32) {
      throw new Error('Dữ liệu frame JPEG rỗng hoặc bị hỏng.');
    }

    this.resetIdleTimer(session);

    const stdin = session.process.stdin;
    if (stdin.destroyed || stdin.writableEnded) {
      throw new Error(session.errorMessage ?? 'Luồng FFmpeg đã đóng.');
    }

    const ok = stdin.write(frameBuffer);
    if (!ok) {
      await new Promise<void>((resolve, reject) => {
        const onDrain = () => {
          cleanup();
          resolve();
        };
        const onClose = () => {
          cleanup();
          reject(new Error(session.errorMessage ?? 'Luồng FFmpeg đã đóng khi chờ drain.'));
        };
        const cleanup = () => {
          stdin.off('drain', onDrain);
          stdin.off('close', onClose);
          stdin.off('error', onClose);
        };
        stdin.once('drain', onDrain);
        stdin.once('close', onClose);
        stdin.once('error', onClose);
      });
    }

    session.receivedFrames += 1;
    return { receivedFrames: session.receivedFrames };
  }

  /**
   * High-throughput binary batch frame ingestion for 60fps exports.
   * Format: repeating [uint32_be byteLength][frameBytes] records.
   * Cuts HTTP round-trips by 4x-8x while preserving exact frame ordering and stdin backpressure.
   */
  public async writeFramesBatch(
    jobId: string,
    packedBuffer: Buffer
  ): Promise<{ receivedFrames: number; batchCount: number }> {
    let offset = 0;
    let batchCount = 0;
    let lastReceived = 0;
    while (offset + 4 <= packedBuffer.length) {
      const frameLen = packedBuffer.readUInt32BE(offset);
      offset += 4;
      if (frameLen < 32 || offset + frameLen > packedBuffer.length) {
        throw new Error('Dữ liệu batch frame không hợp lệ hoặc bị cắt cụt.');
      }
      const slice = packedBuffer.subarray(offset, offset + frameLen);
      offset += frameLen;
      const res = await this.writeFrame(jobId, slice);
      lastReceived = res.receivedFrames;
      batchCount += 1;
    }
    if (batchCount === 0) {
      throw new Error('Batch frame rỗng.');
    }
    return { receivedFrames: lastReceived, batchCount };
  }

  private resolveAudioFile(audioUrl: string): string | null {
    const clean = audioUrl.split('?')[0] ?? '';
    if (clean.startsWith('/tts-cache/')) {
      const rel = clean.slice('/tts-cache/'.length);
      if (!rel || rel.includes('..') || rel.includes('\\')) return null;
      const full = path.resolve(this.ttsCacheDir, rel);
      if (!full.startsWith(path.resolve(this.ttsCacheDir) + path.sep)) return null;
      return fs.existsSync(full) ? full : null;
    }
    if (clean.startsWith('/episodes-audio/')) {
      const rest = clean.slice('/episodes-audio/'.length);
      const parts = rest.split('/').map(decodeURIComponent);
      if (parts.length !== 2) return null;
      const [slug, file] = parts;
      if (!slug || !file || slug.includes('..') || file.includes('..') || slug.includes('/') || file.includes('/')) {
        return null;
      }
      const epAudioDir = path.resolve(this.rootDir, 'episodes', slug, 'audio');
      const full = path.resolve(epAudioDir, file);
      if (!full.startsWith(epAudioDir + path.sep)) return null;
      return fs.existsSync(full) ? full : null;
    }
    return null;
  }

  /**
   * Resolves a canonical SFX or BGM WAV file safely (SSOT allowlist check, zero path traversal).
   * Uses real WAV from `studio-core/public/audio/{sfx,bgm}/<id>.wav` if present, otherwise
   * materializes and caches a deterministic 48kHz stereo WAV from our procedural synthesizer.
   */
  private ensureAudioAssetWav(kind: 'sfx' | 'bgm', rawId: string): string | null {
    const id = path.basename(rawId.trim());
    if (!id || id !== rawId.trim()) return null;
    if (kind === 'sfx' && !isValidSfxId(id)) return null;
    if (kind === 'bgm' && !isValidBgmId(id)) return null;

    const studioAssetPath = path.resolve(this.rootDir, 'studio-core', 'public', 'audio', kind, `${id}.wav`);
    if (fs.existsSync(studioAssetPath)) {
      return studioAssetPath;
    }

    const cacheDir = path.resolve(this.audioAssetCacheDir, kind);
    const cachedWav = path.resolve(cacheDir, `${id}.wav`);
    if (!cachedWav.startsWith(cacheDir + path.sep)) return null;
    if (fs.existsSync(cachedWav)) {
      return cachedWav;
    }

    fs.mkdirSync(cacheDir, { recursive: true });
    const pcm =
      kind === 'sfx'
        ? synthesizeSfxPcm(id, AUDIO_SAMPLE_RATE)
        : synthesizeBgmLoopPcm(id, AUDIO_SAMPLE_RATE);
    const wavBytes = encodeStereoPcmToWav(pcm);
    fs.writeFileSync(cachedWav, Buffer.from(wavBytes));
    return cachedWav;
  }

  public async finishSession(
    jobId: string,
    params: {
      durationSec: number;
      audioClips?: FfmpegAudioClipInput[];
      sfxCues?: FfmpegSfxCueInput[];
      bgmSegments?: FfmpegBgmSegmentInput[];
    }
  ): Promise<{
    ok: true;
    url: string;
    filename: string;
    encoderUsed: FfmpegVideoEncoder;
    hasAudio: boolean;
  }> {
    const session = this.sessions.get(jobId);
    if (!session) throw new Error('Phiên xuất FFmpeg không tồn tại hoặc đã kết thúc.');
    if (session.state !== 'running') {
      throw new Error(session.errorMessage ?? 'Phiên xuất FFmpeg không thể hoàn tất.');
    }

    session.state = 'finalizing';
    if (session.idleTimer) {
      clearTimeout(session.idleTimer);
      session.idleTimer = null;
    }

    try {
      if (!session.process.stdin.destroyed && !session.process.stdin.writableEnded) {
        session.process.stdin.end();
      }
      const { code, signal } = await session.closePromise;
      if (code !== 0) {
        const tail = session.stderrLines.slice(-6).join(' ');
        throw new Error(
          `FFmpeg mã hóa video thất bại (code ${code ?? signal})${tail ? `: ${tail}` : ''}`
        );
      }

      const validClips: ResolvedVoiceClip[] = (params.audioClips ?? [])
        .map((c) => {
          const filePath = this.resolveAudioFile(c.audioUrl);
          if (!filePath) return null;
          return {
            filePath,
            startMs: Math.max(0, Math.round(c.startSec * 1000)),
            trimStartSec: Math.max(0, c.trimStartSec ?? 0),
          };
        })
        .filter((x): x is ResolvedVoiceClip => Boolean(x));

      const validSfx: ResolvedSfxCue[] = (params.sfxCues ?? [])
        .map((c) => {
          const filePath = this.ensureAudioAssetWav('sfx', c.id);
          if (!filePath) return null;
          return {
            id: c.id,
            filePath,
            startMs: Math.max(0, Math.round(c.startSec * 1000)),
          };
        })
        .filter((x): x is ResolvedSfxCue => Boolean(x));

      const validBgm: ResolvedBgmSegment[] = (params.bgmSegments ?? [])
        .map((seg) => {
          const filePath = this.ensureAudioAssetWav('bgm', seg.id);
          if (!filePath || seg.endSec <= seg.startSec + 0.05) return null;
          return {
            id: seg.id,
            filePath,
            startSec: Math.max(0, seg.startSec),
            endSec: Math.max(seg.startSec + 0.1, seg.endSec),
          };
        })
        .filter((x): x is ResolvedBgmSegment => Boolean(x));

      const safeDuration = Math.max(0.5, params.durationSec);
      const graph = buildFfmpegThreeTrackFilterGraph({
        durationSec: safeDuration,
        voiceClips: validClips,
        sfxCues: validSfx,
        bgmSegments: validBgm,
      });

      const hasAudio = graph.hasAudio;

      if (hasAudio) {
        const muxArgs: string[] = [
          '-y',
          '-i',
          session.tempSilentPath,
          ...graph.inputArgs,
          '-filter_complex',
          graph.filterComplex,
          '-map',
          '0:v:0',
          '-map',
          '[aout]',
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-ar',
          String(AUDIO_SAMPLE_RATE),
          '-b:a',
          '192k',
          '-shortest',
          '-movflags',
          '+faststart',
          session.finalOutputPath,
        ];

        await execFileAsync(getFfmpegBin(), muxArgs, {
          timeout: 180_000,
          maxBuffer: 12 * 1024 * 1024,
        });
        fs.rmSync(session.tempSilentPath, { force: true });
      } else {
        fs.renameSync(session.tempSilentPath, session.finalOutputPath);
      }

      session.state = 'done';
      this.cleanupSession(session, false);
      return {
        ok: true,
        url: `/video-exports/${encodeURIComponent(session.finalFilename)}`,
        filename: session.finalFilename,
        encoderUsed: session.encoderUsed,
        hasAudio,
      };
    } catch (err) {
      session.state = 'failed';
      this.cleanupSession(session, true);
      throw err;
    }
  }

  public deleteOutputFile(filename: string): boolean {
    const clean = path.basename(filename);
    if (!clean || clean === '.' || clean === '..') return false;
    const full = path.resolve(this.outDir, clean);
    if (!full.startsWith(path.resolve(this.outDir) + path.sep)) return false;
    try {
      if (fs.existsSync(full)) {
        fs.rmSync(full, { force: true });
        return true;
      }
    } catch {
      // ignore delete errors
    }
    return false;
  }

  public clearAllGeneratedFiles(): { removedTts: number; removedVideos: number } {
    for (const jobId of Array.from(this.sessions.keys())) {
      this.cancelSession(jobId);
    }
    let removedTts = 0;
    let removedVideos = 0;
    const wipeDir = (dir: string): number => {
      let count = 0;
      try {
        for (const entry of fs.readdirSync(dir)) {
          const full = path.join(dir, entry);
          const st = fs.statSync(full);
          if (st.isFile()) {
            fs.rmSync(full, { force: true });
            count += 1;
          }
        }
      } catch {
        // ignore wipe errors
      }
      return count;
    };
    removedTts = wipeDir(this.ttsCacheDir);
    removedVideos = wipeDir(this.outDir);
    return { removedTts, removedVideos };
  }

  public cancelSession(jobId: string): void {
    const session = this.sessions.get(jobId);
    if (!session) return;
    session.state = 'canceled';
    if (session.idleTimer) {
      clearTimeout(session.idleTimer);
      session.idleTimer = null;
    }
    if (!session.closed) {
      try {
        session.process.stdin.destroy();
      } catch {
        // ignore
      }
      try {
        session.process.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
    this.cleanupSession(session, true);
  }

  private cleanupSession(session: ActiveFfmpegSession, removeTemp: boolean): void {
    if (session.idleTimer) {
      clearTimeout(session.idleTimer);
      session.idleTimer = null;
    }
    if (removeTemp) {
      try {
        if (fs.existsSync(session.tempSilentPath)) {
          fs.rmSync(session.tempSilentPath, { force: true });
        }
      } catch {
        // ignore
      }
    }
    this.sessions.delete(session.jobId);
  }
}
