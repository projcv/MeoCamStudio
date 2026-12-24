/**
 * Single-Active-Job Server Render Queue (§9.5, P5-1/P5-3)
 * Spawns `scripts/render.ts` for headless MP4 / contact-sheet / still renders,
 * parses structured progress lines, supports cancellation, and guarantees one active job at a time.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import { assertValidSlug } from './studioStore';

export const StartRenderJobSchema = z.object({
  mode: z.enum(['video', 'sheet', 'still']).default('video'),
  ep: z.string().min(1).max(80),
  format: z.enum(['16x9', '9x16']).default('16x9'),
  fps: z.union([z.literal(30), z.literal(60)]).default(30),
  frame: z.number().int().min(0).optional(),
  short: z.string().min(1).optional(),
  fromSec: z.number().min(0).optional(),
  toSec: z.number().positive().optional(),
  allowMute: z.boolean().default(false),
});

export type StartRenderJobRequest = z.infer<typeof StartRenderJobSchema>;

export interface RenderJobStatus {
  readonly id: string;
  readonly mode: 'video' | 'sheet' | 'still';
  readonly ep: string;
  readonly format: '16x9' | '9x16';
  readonly fps: 30 | 60;
  status: 'running' | 'done' | 'failed' | 'canceled';
  progressPercent: number;
  currentFrame: number;
  totalFrames: number;
  startedAt: string;
  finishedAt: string | null;
  outputUrl: string | null;
  outputPath: string | null;
  error: string | null;
  logs: string[];
}

export class RenderJobManager {
  private readonly rootDir: string;
  private readonly jobs = new Map<string, RenderJobStatus>();
  private activeChild: ChildProcess | null = null;
  private activeJobId: string | null = null;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  listJobs(): RenderJobStatus[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  getJob(id: string): RenderJobStatus | null {
    return this.jobs.get(id) ?? null;
  }

  startJob(rawBody: unknown): RenderJobStatus {
    const req = StartRenderJobSchema.parse(rawBody);
    const slug = assertValidSlug(req.ep);

    if (this.activeJobId) {
      const active = this.jobs.get(this.activeJobId);
      if (active && active.status === 'running') {
        throw Object.assign(
          new Error(`Another render job (${active.id}) is already running. Cancel it or wait for completion.`),
          { status: 409 }
        );
      }
    }

    const id = `rj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const job: RenderJobStatus = {
      id,
      mode: req.mode,
      ep: slug,
      format: req.format,
      fps: req.fps,
      status: 'running',
      progressPercent: 0,
      currentFrame: 0,
      totalFrames: 0,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      outputUrl: null,
      outputPath: null,
      error: null,
      logs: [],
    };
    this.jobs.set(id, job);
    this.activeJobId = id;

    const tsxBin = path.join(this.rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
    const scriptPath = path.join(this.rootDir, 'scripts', 'render.ts');
    const args = [scriptPath, req.mode, '--ep', slug, '--format', req.format, '--fps', String(req.fps)];
    if (req.mode === 'still') args.push('--frame', String(req.frame ?? 0));
    if (req.short) args.push('--short', req.short);
    if (req.fromSec !== undefined) args.push('--from', String(req.fromSec));
    if (req.toSec !== undefined) args.push('--to', String(req.toSec));
    if (req.allowMute) args.push('--allow-mute');

    const child = spawn(tsxBin, args, {
      cwd: this.rootDir,
      shell: false,
      env: process.env,
    });
    this.activeChild = child;

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      job.logs.push(trimmed.slice(0, 300));
      if (job.logs.length > 60) job.logs.shift();

      const progMatch = trimmed.match(/^\[RENDER_PROGRESS\]\s+(\d+)\/(\d+)/);
      if (progMatch) {
        job.currentFrame = Number(progMatch[1]);
        job.totalFrames = Math.max(1, Number(progMatch[2]));
        job.progressPercent = Math.min(99, Math.round((job.currentFrame / job.totalFrames) * 100));
      }
      const outMatch = trimmed.match(/^\[RENDER_OUTPUT\]\s+(.+)$/);
      if (outMatch) {
        const rel = outMatch[1]!.trim().replace(/\\/g, '/');
        job.outputPath = rel;
        if (rel.startsWith('product/')) {
          job.outputUrl = '/' + rel.split('/').map(encodeURIComponent).join('/');
        }
      }
    };

    child.stdout?.on('data', (buf: Buffer) => {
      for (const l of buf.toString('utf8').split(/\r?\n/)) handleLine(l);
    });
    child.stderr?.on('data', (buf: Buffer) => {
      for (const l of buf.toString('utf8').split(/\r?\n/)) handleLine(l);
    });

    child.on('error', (err) => {
      if (job.status === 'running') {
        job.status = 'failed';
        job.error = err.message;
        job.finishedAt = new Date().toISOString();
      }
      if (this.activeJobId === id) {
        this.activeJobId = null;
        this.activeChild = null;
      }
    });

    child.on('close', (code) => {
      if (job.status === 'running') {
        if (code === 0) {
          job.status = 'done';
          job.progressPercent = 100;
        } else {
          job.status = 'failed';
          job.error = job.logs.slice(-4).join(' | ') || `Render process exited with code ${code}`;
        }
        job.finishedAt = new Date().toISOString();
      }
      if (this.activeJobId === id) {
        this.activeJobId = null;
        this.activeChild = null;
      }
    });

    return job;
  }

  cancelJob(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'running') return false;
    job.status = 'canceled';
    job.finishedAt = new Date().toISOString();
    if (this.activeJobId === id && this.activeChild) {
      try {
        this.activeChild.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.activeChild = null;
      this.activeJobId = null;
    }
    return true;
  }

  dispose(): void {
    if (this.activeJobId) {
      this.cancelJob(this.activeJobId);
    }
  }
}
