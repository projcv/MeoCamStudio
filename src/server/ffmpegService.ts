import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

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

function buildEncoderArgs(encoder: FfmpegVideoEncoder, crf: number): string[] {
  const safeCrf = Math.max(14, Math.min(32, Math.round(crf)));
  const codecArgs =
    encoder === 'h264_nvenc'
      ? [
          '-c:v',
          'h264_nvenc',
          '-preset',
          'p5',
          '-rc',
          'vbr',
          '-cq',
          String(Math.min(34, safeCrf + 2)),
          '-b:v',
          '0',
        ]
      : ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(safeCrf)];

  return [
    ...codecArgs,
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
  private readonly outDir: string;
  private readonly ttsCacheDir: string;
  private readonly sessions = new Map<string, ActiveFfmpegSession>();
  private cachedStatus: FfmpegStatus | null = null;

  constructor(rootDir: string) {
    this.outDir = path.join(rootDir, 'public', 'video-exports');
    this.ttsCacheDir = path.join(rootDir, 'public', 'tts-cache');
    fs.mkdirSync(this.outDir, { recursive: true });
    fs.mkdirSync(this.ttsCacheDir, { recursive: true });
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
        nvencAvailable = stdout.includes('h264_nvenc');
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
      ...buildEncoderArgs(encoderUsed, crf),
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

  private resolveAudioFile(audioUrl: string): string | null {
    const clean = audioUrl.split('?')[0] ?? '';
    if (!clean.startsWith('/tts-cache/')) return null;
    const rel = clean.slice('/tts-cache/'.length);
    if (!rel || rel.includes('..') || rel.includes('\\')) return null;
    const full = path.resolve(this.ttsCacheDir, rel);
    if (!full.startsWith(path.resolve(this.ttsCacheDir) + path.sep)) return null;
    return fs.existsSync(full) ? full : null;
  }

  public async finishSession(
    jobId: string,
    params: { durationSec: number; audioClips?: FfmpegAudioClipInput[] }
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

      const validClips = (params.audioClips ?? [])
        .map((c) => {
          const filePath = this.resolveAudioFile(c.audioUrl);
          if (!filePath) return null;
          return {
            filePath,
            startMs: Math.max(0, Math.round(c.startSec * 1000)),
            trimStartSec: Math.max(0, c.trimStartSec ?? 0),
          };
        })
        .filter((x): x is { filePath: string; startMs: number; trimStartSec: number } => Boolean(x));

      const hasAudio = validClips.length > 0;
      const safeDuration = Math.max(0.5, params.durationSec);

      if (hasAudio) {
        const muxArgs: string[] = ['-y', '-i', session.tempSilentPath];
        for (const clip of validClips) {
          muxArgs.push('-i', clip.filePath);
        }

        const filterParts: string[] = [];
        const mixLabels: string[] = [];
        for (let i = 0; i < validClips.length; i++) {
          const clip = validClips[i]!;
          const inputIdx = i + 1;
          const trimPrefix =
            clip.trimStartSec > 0.005 ? `atrim=start=${clip.trimStartSec.toFixed(3)},asetpts=PTS-STARTPTS,` : '';
          filterParts.push(
            `[${inputIdx}:a]${trimPrefix}aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${clip.startMs}|${clip.startMs}[a${i}]`
          );
          mixLabels.push(`[a${i}]`);
        }

        if (mixLabels.length === 1) {
          filterParts.push(
            `${mixLabels[0]}apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[aout]`
          );
        } else {
          filterParts.push(
            `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${safeDuration.toFixed(3)},atrim=0:${safeDuration.toFixed(3)}[aout]`
          );
        }

        muxArgs.push(
          '-filter_complex',
          filterParts.join(';'),
          '-map',
          '0:v:0',
          '-map',
          '[aout]',
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-ar',
          '48000',
          '-b:a',
          '192k',
          '-shortest',
          '-movflags',
          '+faststart',
          session.finalOutputPath
        );

        await execFileAsync(getFfmpegBin(), muxArgs, {
          timeout: 120_000,
          maxBuffer: 8 * 1024 * 1024,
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
