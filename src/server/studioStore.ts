/**
 * Disk Persistence & Studio REST API (§5.5 & §9.5, P5-1)
 * - Strict path confinement to `episodes/`, `project/`, `product/`.
 * - Zod validation on every write.
 * - Atomic writes (temp file + rename).
 * - Script conflict detection (`baseHash` -> HTTP 409).
 * - Persistent episode audio under `episodes/<slug>/audio/<lineId>.wav` + `tts-map.json`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Router } from 'express';
import { z } from 'zod';

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const LINE_ID_RE = /^L\d{3,6}$/;
const ALLOWED_ROOT_DIRS = new Set(['episodes', 'project', 'product']);

export function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function normalizeTextHash(text: string): string {
  return sha256Hex(text.trim().replace(/\s+/g, ' '));
}

export function assertValidSlug(rawSlug: string): string {
  const slug = String(rawSlug ?? '').trim();
  if (!SLUG_RE.test(slug) || slug.includes('..') || slug.includes('/') || slug.includes('\\')) {
    throw new Error(`Invalid episode slug "${rawSlug}". Allowed: lowercase letters, digits, hyphen, underscore.`);
  }
  return slug;
}

export function assertValidLineId(rawId: string): string {
  const id = String(rawId ?? '').trim();
  if (!LINE_ID_RE.test(id)) {
    throw new Error(`Invalid line id "${rawId}". Expected L001..L9999.`);
  }
  return id;
}

/**
 * Resolves a path strictly inside one of the three allowed top-level directories
 * (`episodes/`, `project/`, `product/`). Rejects absolute paths and `..` traversal.
 */
export function resolveSafeProjectPath(
  rootDir: string,
  topDir: 'episodes' | 'project' | 'product',
  ...segments: string[]
): string {
  if (!ALLOWED_ROOT_DIRS.has(topDir)) {
    throw new Error(`Disallowed storage root "${topDir}"`);
  }
  for (const seg of segments) {
    if (
      !seg ||
      path.isAbsolute(seg) ||
      seg.includes('..') ||
      seg.includes('\0') ||
      seg.includes('\\')
    ) {
      throw new Error(`Rejected unsafe path segment "${seg}"`);
    }
  }
  const base = path.resolve(rootDir, topDir);
  const full = path.resolve(base, ...segments);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error(`Path traversal rejected: "${segments.join('/')}" escapes ${topDir}/`);
  }
  return full;
}

/** Atomic write: writes to sibling temp file, then renames into place. */
export function writeFileAtomic(targetPath: string, data: string | Buffer): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(dir, tmpName);
  try {
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export const StageConfigSchema = z.object({
  version: z.literal(1).default(1),
  lockedShots: z.array(z.string().min(1)).default([]),
  captionStyle: z.string().min(1).default('classic_yellow'),
  lookDev: z
    .object({
      steppedTwos: z.boolean().default(true),
      lineBoil: z.boolean().default(false),
      fx2d: z.boolean().default(true),
      postFx: z.boolean().default(false),
    })
    .default({ steppedTwos: true, lineBoil: false, fx2d: true, postFx: false }),
  outputFps: z.union([z.literal(30), z.literal(60)]).default(30),
  aspect: z.enum(['16:9', '9:16']).optional(),
});

export type StageConfig = z.infer<typeof StageConfigSchema>;

export const TtsLineDiskEntrySchema = z.object({
  lineId: z.string().regex(LINE_ID_RE),
  voice: z.string().min(1),
  audioUrl: z.string().min(1),
  durationSec: z.number().positive(),
  sampleRate: z.number().int().positive(),
  envelopeFps: z.number().positive(),
  envelope: z.array(z.number()),
  mode: z.enum(['vieneu', 'fallback']),
  text: z.string().optional(),
  textHash: z.string().min(8),
  scriptSlug: z.string().optional(),
  cached: z.boolean().optional(),
  warning: z.string().optional(),
});

export const TtsMapFileSchema = z.object({
  version: z.literal(1).default(1),
  scriptSlug: z.string().min(1),
  lines: z.record(z.string(), TtsLineDiskEntrySchema).default({}),
});

export type TtsMapFile = z.infer<typeof TtsMapFileSchema>;

const CreateEpisodeSchema = z.object({
  slug: z.string().min(1).max(80),
  markdown: z.string().optional(),
});

const PutScriptSchema = z.object({
  markdown: z.string().min(1),
  baseHash: z.string().optional(),
});

const WorkspaceFileSchema = z.object({
  version: z.literal(1),
  projectName: z.string().min(1),
  projectNotes: z.string().default(''),
  updatedAt: z.string().min(1),
  customCharacters: z.array(z.unknown()).default([]),
  customEpisodes: z.array(z.unknown()).default([]),
  pinnedUids: z.array(z.string()).default([]),
  assetNotes: z.record(z.string(), z.string()).default({}),
  projectGraphicStyle: z.string().default('2d_cartoon'),
  customAssets: z.array(z.unknown()).default([]),
  assetCollections: z.array(z.unknown()).default([]),
  favoriteAssetIds: z.array(z.string()).default([]),
  sceneAssets: z.array(z.unknown()).default([]),
});

export class StudioDiskStore {
  readonly rootDir: string;
  private readonly ttsCacheDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    this.ttsCacheDir = path.join(this.rootDir, 'public', 'tts-cache');
  }

  listEpisodes(): Array<{
    slug: string;
    hasScript: boolean;
    hasStage: boolean;
    hasTts: boolean;
    updatedAt: string | null;
    renders: Array<{ name: string; url: string; sizeBytes: number }>;
  }> {
    const epRoot = resolveSafeProjectPath(this.rootDir, 'episodes');
    if (!fs.existsSync(epRoot)) return [];
    const entries = fs.readdirSync(epRoot, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !SLUG_RE.test(entry.name)) continue;
      const slug = entry.name;
      const scriptPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'script.md');
      const stagePath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'stage.json');
      const ttsPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'audio', 'tts-map.json');
      const hasScript = fs.existsSync(scriptPath);
      const updatedAt = hasScript ? fs.statSync(scriptPath).mtime.toISOString() : null;

      const renders: Array<{ name: string; url: string; sizeBytes: number }> = [];
      const prodDir = resolveSafeProjectPath(this.rootDir, 'product', slug);
      if (fs.existsSync(prodDir)) {
        for (const f of fs.readdirSync(prodDir)) {
          if (f.endsWith('.mp4') || f.endsWith('.png')) {
            const st = fs.statSync(path.join(prodDir, f));
            renders.push({
              name: f,
              url: `/product/${encodeURIComponent(slug)}/${encodeURIComponent(f)}`,
              sizeBytes: st.size,
            });
          }
        }
      }

      out.push({
        slug,
        hasScript,
        hasStage: fs.existsSync(stagePath),
        hasTts: fs.existsSync(ttsPath),
        updatedAt,
        renders,
      });
    }
    return out.sort((a, b) => a.slug.localeCompare(b.slug));
  }

  createEpisode(rawSlug: string, markdown?: string): { slug: string; hash: string } {
    const slug = assertValidSlug(rawSlug);
    const scriptPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'script.md');
    if (fs.existsSync(scriptPath)) {
      throw Object.assign(new Error(`Episode "${slug}" already exists`), { status: 409 });
    }
    const content =
      markdown && markdown.trim().length > 0
        ? markdown
        : `---\ntitle: "${slug}"\npack: "storytelling"\nformat: "16:9"\nrig_style: "puppet_2d5"\n---\n\n## Scene 1\n@env podcast_studio\n@speaker host_meocam\n@mood warm\n@action talk\nXin chào mọi người, chào mừng đến với tập mới của Méo Cam!\n`;
    writeFileAtomic(scriptPath, content);
    return { slug, hash: sha256Hex(content) };
  }

  readScript(rawSlug: string): { slug: string; markdown: string; hash: string; updatedAt: string } {
    const slug = assertValidSlug(rawSlug);
    const scriptPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'script.md');
    if (!fs.existsSync(scriptPath)) {
      throw Object.assign(new Error(`Script not found for episode "${slug}"`), { status: 404 });
    }
    const markdown = fs.readFileSync(scriptPath, 'utf8');
    const st = fs.statSync(scriptPath);
    return {
      slug,
      markdown,
      hash: sha256Hex(markdown),
      updatedAt: st.mtime.toISOString(),
    };
  }

  writeScript(
    rawSlug: string,
    markdown: string,
    baseHash?: string
  ): { ok: true; slug: string; hash: string } | { ok: false; conflict: true; currentHash: string; currentMarkdown: string } {
    const slug = assertValidSlug(rawSlug);
    const scriptPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'script.md');
    if (fs.existsSync(scriptPath) && baseHash) {
      const currentMarkdown = fs.readFileSync(scriptPath, 'utf8');
      const currentHash = sha256Hex(currentMarkdown);
      if (currentHash !== baseHash) {
        return {
          ok: false,
          conflict: true,
          currentHash,
          currentMarkdown,
        };
      }
    }
    writeFileAtomic(scriptPath, markdown);
    return { ok: true, slug, hash: sha256Hex(markdown) };
  }

  readStage(rawSlug: string): StageConfig {
    const slug = assertValidSlug(rawSlug);
    const stagePath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'stage.json');
    if (!fs.existsSync(stagePath)) {
      return StageConfigSchema.parse({});
    }
    const raw = JSON.parse(fs.readFileSync(stagePath, 'utf8'));
    return StageConfigSchema.parse(raw);
  }

  writeStage(rawSlug: string, data: unknown): StageConfig {
    const slug = assertValidSlug(rawSlug);
    const parsed = StageConfigSchema.parse(data);
    const stagePath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'stage.json');
    writeFileAtomic(stagePath, JSON.stringify(parsed, null, 2) + '\n');
    return parsed;
  }

  readTtsMap(rawSlug: string): TtsMapFile {
    const slug = assertValidSlug(rawSlug);
    const mapPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'audio', 'tts-map.json');
    if (!fs.existsSync(mapPath)) {
      return { version: 1, scriptSlug: slug, lines: {} };
    }
    const raw = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
    return TtsMapFileSchema.parse(raw);
  }

  /**
   * Writes `episodes/<slug>/audio/tts-map.json` atomically and persists referenced `/tts-cache/*.wav`
   * files into `episodes/<slug>/audio/<lineId>.wav` so clearing temporary cache never loses episode audio!
   */
  writeTtsMap(rawSlug: string, rawBody: unknown): TtsMapFile {
    const slug = assertValidSlug(rawSlug);
    const input = TtsMapFileSchema.parse({
      ...(typeof rawBody === 'object' && rawBody !== null ? rawBody : {}),
      version: 1,
      scriptSlug: slug,
    });

    const persistedLines: Record<string, z.infer<typeof TtsLineDiskEntrySchema>> = {};
    for (const [key, entry] of Object.entries(input.lines)) {
      const lineId = assertValidLineId(entry.lineId || key);
      let finalAudioUrl = entry.audioUrl;

      // If audioUrl points to /tts-cache/<file>, copy atomically into episodes/<slug>/audio/<lineId>.wav
      const cleanUrl = entry.audioUrl.split('?')[0] ?? '';
      if (cleanUrl.startsWith('/tts-cache/')) {
        const cacheFile = path.basename(cleanUrl.slice('/tts-cache/'.length));
        const srcPath = path.resolve(this.ttsCacheDir, cacheFile);
        if (srcPath.startsWith(path.resolve(this.ttsCacheDir) + path.sep) && fs.existsSync(srcPath)) {
          const dstPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'audio', `${lineId}.wav`);
          writeFileAtomic(dstPath, fs.readFileSync(srcPath));
          finalAudioUrl = `/episodes-audio/${encodeURIComponent(slug)}/${encodeURIComponent(`${lineId}.wav`)}`;
        }
      }

      persistedLines[lineId] = {
        ...entry,
        lineId,
        scriptSlug: slug,
        audioUrl: finalAudioUrl,
        textHash: entry.textHash || normalizeTextHash(entry.text ?? ''),
      };
    }

    const finalMap: TtsMapFile = {
      version: 1,
      scriptSlug: slug,
      lines: persistedLines,
    };
    const mapPath = resolveSafeProjectPath(this.rootDir, 'episodes', slug, 'audio', 'tts-map.json');
    writeFileAtomic(mapPath, JSON.stringify(finalMap, null, 2) + '\n');
    return finalMap;
  }

  readWorkspace(): Record<string, unknown> | null {
    const wsPath = resolveSafeProjectPath(this.rootDir, 'project', 'workspace.json');
    if (!fs.existsSync(wsPath)) return null;
    return JSON.parse(fs.readFileSync(wsPath, 'utf8')) as Record<string, unknown>;
  }

  writeWorkspace(rawData: unknown): z.infer<typeof WorkspaceFileSchema> {
    const parsed = WorkspaceFileSchema.parse(rawData);
    const wsPath = resolveSafeProjectPath(this.rootDir, 'project', 'workspace.json');
    writeFileAtomic(wsPath, JSON.stringify(parsed, null, 2) + '\n');
    return parsed;
  }
}

export interface StudioRouterDeps {
  readonly store: StudioDiskStore;
  readonly renderJobs?: {
    listJobs(): unknown[];
    getJob(id: string): unknown | null;
    startJob(req: unknown): unknown;
    cancelJob(id: string): boolean;
  };
}

export function createStudioApiRouter(deps: StudioRouterDeps): Router {
  const router = express.Router();
  const { store, renderJobs } = deps;

  router.get('/episodes', (_req, res) => {
    try {
      res.json({ episodes: store.listEpisodes() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/episodes', (req, res) => {
    const parsed = CreateEpisodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid episode payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const created = store.createEpisode(parsed.data.slug, parsed.data.markdown);
      res.status(201).json({ ok: true, ...created });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status ?? 400;
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/episodes/:slug/script', (req, res) => {
    try {
      res.json(store.readScript(req.params.slug));
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status ?? 400;
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.put('/episodes/:slug/script', (req, res) => {
    const parsed = PutScriptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid script payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = store.writeScript(req.params.slug, parsed.data.markdown, parsed.data.baseHash);
      if (!result.ok) {
        res.status(409).json({
          error: 'Script file changed externally on disk. Reload or overwrite explicitly.',
          conflict: true,
          currentHash: result.currentHash,
          currentMarkdown: result.currentMarkdown,
        });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/episodes/:slug/stage', (req, res) => {
    try {
      res.json(store.readStage(req.params.slug));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.put('/episodes/:slug/stage', (req, res) => {
    try {
      const saved = store.writeStage(req.params.slug, req.body);
      res.json({ ok: true, stage: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/episodes/:slug/tts', (req, res) => {
    try {
      res.json(store.readTtsMap(req.params.slug));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.put('/episodes/:slug/tts', (req, res) => {
    try {
      const saved = store.writeTtsMap(req.params.slug, req.body);
      res.json({ ok: true, tts: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/workspace', (_req, res) => {
    try {
      const workspace = store.readWorkspace();
      res.json({ exists: workspace !== null, workspace });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.put('/workspace', (req, res) => {
    try {
      const saved = store.writeWorkspace(req.body);
      res.json({ ok: true, workspace: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  if (renderJobs) {
    router.get('/render/jobs', (_req, res) => {
      res.json({ jobs: renderJobs.listJobs() });
    });

    router.post('/render/jobs', (req, res) => {
      try {
        const job = renderJobs.startJob(req.body);
        res.status(202).json({ ok: true, job });
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status ?? 400;
        res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
      }
    });

    router.get('/render/jobs/:id', (req, res) => {
      const job = renderJobs.getJob(req.params.id);
      if (!job) {
        res.status(404).json({ error: 'Render job not found' });
        return;
      }
      res.json({ job });
    });

    router.delete('/render/jobs/:id', (req, res) => {
      const canceled = renderJobs.cancelJob(req.params.id);
      res.json({ ok: true, canceled });
    });
  }

  return router;
}
