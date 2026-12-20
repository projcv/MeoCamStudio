import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export interface VieNeuVoiceEntry {
  id: string;
  name: string;
  gender: string;
  region: string;
  style: string;
  featured: number;
  description: string;
  engine: string;
  sample_rate: number;
}

export interface VieNeuCatalog {
  version: number;
  engine: string;
  default_voice: string;
  sample_rate: number;
  count: number;
  voices: VieNeuVoiceEntry[];
}

export interface TtsSynthesizeRequest {
  text: string;
  voice?: string;
  temperature?: number;
  top_k?: number;
  top_p?: number;
  seed?: number;
  ref_audio?: string;
  ref_text?: string;
}

export interface TtsSynthesizeResult {
  ok: boolean;
  mode: 'vieneu' | 'fallback';
  voice: string;
  audioUrl: string;
  filename: string;
  durationSec: number;
  sampleRate: number;
  envelopeFps: number;
  envelope: number[];
  cached: boolean;
  warning?: string;
}

interface PendingJob {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export class LocalVieNeuService {
  private readonly rootDir: string;
  private readonly voiceEngineDir: string;
  private readonly cacheDir: string;
  private readonly bridgePath: string;
  private readonly catalogPath: string;
  private readonly pythonExe: string | null;
  private worker: ChildProcessWithoutNullStreams | null = null;
  private workerScriptMtimeMs = 0;
  private queue: PendingJob[] = [];
  private rl: readline.Interface | null = null;
  private jobCounter = 0;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.voiceEngineDir = path.join(rootDir, 'voice-engine');
    this.cacheDir = path.join(rootDir, 'public', 'tts-cache');
    this.bridgePath = path.join(this.voiceEngineDir, 'tts_bridge.py');
    this.catalogPath = path.join(this.voiceEngineDir, 'vieneu_voices.json');
    this.pythonExe = this.resolvePython();
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.cleanupOldCache(7);
  }

  private cleanupOldCache(maxAgeDays = 7): void {
    try {
      const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
      for (const entry of fs.readdirSync(this.cacheDir)) {
        const full = path.join(this.cacheDir, entry);
        const st = fs.statSync(full);
        if (st.isFile() && st.mtimeMs < cutoffMs) {
          fs.rmSync(full, { force: true });
        }
      }
    } catch {
      // ignore startup cache cleanup errors
    }
  }

  private resolvePython(): string | null {
    const candidates = [
      process.env.VIENEU_PYTHON,
      path.join(this.voiceEngineDir, '.venv', 'Scripts', 'python.exe'),
      path.join(this.voiceEngineDir, '.venv', 'bin', 'python'),
      'd:\\05. TTS Tool\\VieNeu-TTS\\.venv\\Scripts\\python.exe',
      'd:\\07. RenderVidTool\\VideoTool\\services\\tts\\.venv\\Scripts\\python.exe',
    ].filter((v): v is string => Boolean(v));

    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return null;
  }

  public getStatus() {
    const catalog = this.getCatalog();
    return {
      pythonPath: this.pythonExe,
      pythonAvailable: Boolean(this.pythonExe),
      localPackageAvailable: fs.existsSync(path.join(this.voiceEngineDir, 'vieneu_local', 'vieneu')),
      workerRunning: Boolean(this.worker && !this.worker.killed),
      voicesCount: catalog.count,
      defaultVoice: catalog.default_voice,
      engine: catalog.engine,
      sampleRate: catalog.sample_rate,
    };
  }

  public getCatalog(): VieNeuCatalog {
    const raw = fs.readFileSync(this.catalogPath, 'utf-8');
    return JSON.parse(raw) as VieNeuCatalog;
  }

  private getLatestScriptMtime(): number {
    try {
      const m1 = fs.statSync(this.bridgePath).mtimeMs;
      const m2 = fs.statSync(path.join(this.voiceEngineDir, 'providers', 'vieneu.py')).mtimeMs;
      return Math.max(m1, m2);
    } catch {
      return 0;
    }
  }

  private ensureWorker(): ChildProcessWithoutNullStreams {
    const latestMtime = this.getLatestScriptMtime();
    if (
      this.worker &&
      !this.worker.killed &&
      this.worker.exitCode === null &&
      latestMtime <= this.workerScriptMtimeMs
    ) {
      return this.worker;
    }
    if (this.worker && !this.worker.killed) {
      this.dispose();
    }
    this.workerScriptMtimeMs = latestMtime;
    if (!this.pythonExe) {
      throw new Error(
        'Không tìm thấy Python venv của VieNeu-TTS. Hãy đặt biến môi trường VIENEU_PYTHON trỏ tới python.exe có cài VieNeu-TTS.'
      );
    }

    const child = spawn(this.pythonExe, [this.bridgePath, '--daemon'], {
      cwd: this.voiceEngineDir,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        HF_HUB_OFFLINE: process.env.HF_HUB_OFFLINE ?? '1',
      },
    });

    this.rl = readline.createInterface({ input: child.stdout });
    this.rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) return;
      const job = this.queue.shift();
      if (!job) return;
      clearTimeout(job.timer);
      try {
        job.resolve(JSON.parse(trimmed) as Record<string, unknown>);
      } catch (err) {
        job.reject(new Error(`Phản hồi JSON lỗi từ VieNeu worker: ${String(err)}`));
      }
    });

    child.on('exit', (code) => {
      this.worker = null;
      this.rl?.close();
      this.rl = null;
      while (this.queue.length > 0) {
        const job = this.queue.shift()!;
        clearTimeout(job.timer);
        job.reject(new Error(`VieNeu worker đã thoát (code ${code ?? 'unknown'}).`));
      }
    });

    this.worker = child;
    return child;
  }

  private sendToWorker(payload: Record<string, unknown>, timeoutMs = 180_000): Promise<Record<string, unknown>> {
    const worker = this.ensureWorker();
    this.jobCounter += 1;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.queue.findIndex((j) => j.timer === timer);
        if (idx >= 0) this.queue.splice(idx, 1);
        reject(new Error(`Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) khi tạo giọng nói.`));
      }, timeoutMs);
      this.queue.push({ resolve, reject, timer });
      worker.stdin.write(`${JSON.stringify(payload)}\n`, 'utf-8');
    });
  }

  public getCacheDir(): string {
    return this.cacheDir;
  }

  public async synthesize(req: TtsSynthesizeRequest): Promise<TtsSynthesizeResult> {
    const text = req.text.trim();
    if (!text) {
      throw new Error('Nội dung lời thoại không được để trống.');
    }

    const catalog = this.getCatalog();
    const voice = req.voice && req.voice.trim() ? req.voice.trim() : catalog.default_voice;
    const hash = crypto
      .createHash('sha256')
      .update(`${text}|${voice}|${req.temperature ?? 0.65}|${req.ref_audio ?? ''}|v3t`)
      .digest('hex')
      .slice(0, 16);

    const filename = `tts_${hash}.wav`;
    const metaFilename = `tts_${hash}.json`;
    const outWav = path.join(this.cacheDir, filename);
    const metaPath = path.join(this.cacheDir, metaFilename);

    if (fs.existsSync(outWav) && fs.existsSync(metaPath)) {
      try {
        const cached = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as TtsSynthesizeResult;
        return { ...cached, cached: true };
      } catch {
        // Re-synthesize if cache meta is corrupted
      }
    }

    const rawResp = await this.sendToWorker({
      text,
      voice,
      temperature: req.temperature ?? 0.65,
      top_k: req.top_k ?? 40,
      top_p: req.top_p ?? 0.95,
      seed: req.seed ?? 4201,
      ref_audio: req.ref_audio,
      ref_text: req.ref_text,
      out_wav: outWav,
    });

    if (!rawResp.ok) {
      throw new Error(String(rawResp.error || 'Lỗi không xác định khi tạo giọng nói.'));
    }

    const result: TtsSynthesizeResult = {
      ok: true,
      mode: rawResp.mode === 'fallback' ? 'fallback' : 'vieneu',
      voice,
      audioUrl: `/tts-cache/${filename}`,
      filename,
      durationSec: Number(rawResp.duration_sec ?? 0),
      sampleRate: Number(rawResp.sample_rate ?? 48000),
      envelopeFps: Number(rawResp.envelope_fps ?? 30),
      envelope: Array.isArray(rawResp.envelope) ? (rawResp.envelope as number[]) : [],
      cached: false,
      warning: typeof rawResp.warning === 'string' ? rawResp.warning : undefined,
    };

    if (result.mode === 'vieneu') {
      fs.writeFileSync(metaPath, JSON.stringify(result), 'utf-8');
    }
    return result;
  }

  public dispose() {
    if (this.worker && !this.worker.killed) {
      try {
        this.worker.stdin.write('{"cmd":"quit"}\n');
      } catch {
        // ignore
      }
      this.worker.kill();
    }
    this.worker = null;
  }
}
