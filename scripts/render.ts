/**
 * Méo Cam 2.5D Headless Render CLI (P5-2 & P5-3, §6)
 *
 * Commands:
 *   npm run render:still -- --ep <slug> --frame <n> --format 16x9|9x16 [--fps 30|60]
 *   npm run render:sheet -- --ep <slug> [--format 16x9|9x16] [--fps 30|60]
 *   npm run render:video -- --ep <slug> --format 16x9|9x16 [--fps 30|60]
 *                           [--short <highlightId>] [--from <sec>] [--to <sec>] [--allow-mute]
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { parseAndValidateScript } from '../pipeline/scriptParser';
import { generateDeterministicTimings } from '../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../pipeline/planner';
import { PackManifestSchema, type ShotPlan, type Timings } from '../studio-core/src/schemas';
import storytellingManifestJson from '../studio-core/src/packs/storytelling/manifest.json';
import { applyTtsDurationsToTimings, type TtsAudioMap } from '../src/studio/lipSync';
import { FfmpegExportService, type FfmpegAudioClipInput, type FfmpegBgmSegmentInput, type FfmpegSfxCueInput } from '../src/server/ffmpegService';
import { assertValidSlug, normalizeTextHash, resolveSafeProjectPath, StudioDiskStore, writeFileAtomic } from '../src/server/studioStore';
import { launchStageBrowser } from './lib/chromium';

const ROOT = process.cwd();
const MANIFEST = PackManifestSchema.parse(storytellingManifestJson);

type Mode = 'still' | 'sheet' | 'video';

interface CliArgs {
  mode: Mode;
  ep: string;
  format: '16x9' | '9x16';
  fps: 30 | 60;
  frame: number;
  short?: string;
  fromSec?: number;
  toSec?: number;
  allowMute: boolean;
  quality: 'low' | 'mid' | 'high';
  outPath?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const modeRaw = argv[0];
  if (modeRaw !== 'still' && modeRaw !== 'sheet' && modeRaw !== 'video') {
    throw new Error(`Usage: tsx scripts/render.ts <still|sheet|video> --ep <slug> [--format 16x9|9x16] [--fps 30|60]`);
  }
  const map = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        map.set(key, next);
        i++;
      } else {
        flags.add(key);
      }
    }
  }
  const ep = assertValidSlug(map.get('ep') ?? '');
  const fmtRaw = (map.get('format') ?? '16x9').replace(':', 'x');
  const format: '16x9' | '9x16' = fmtRaw === '9x16' ? '9x16' : '16x9';
  const fpsNum = Number(map.get('fps') ?? '30');
  const fps: 30 | 60 = fpsNum === 60 ? 60 : 30;
  const frame = Math.max(0, Math.floor(Number(map.get('frame') ?? '0')));
  const qualityRaw = map.get('quality') ?? 'high';
  const quality: 'low' | 'mid' | 'high' =
    qualityRaw === 'low' || qualityRaw === 'mid' || qualityRaw === 'high' ? qualityRaw : 'high';

  return {
    mode: modeRaw,
    ep,
    format,
    fps,
    frame,
    short: map.get('short'),
    fromSec: map.has('from') ? Number(map.get('from')) : undefined,
    toSec: map.has('to') ? Number(map.get('to')) : undefined,
    allowMute: flags.has('allow-mute') || map.get('allow-mute') === 'true',
    quality,
    outPath: map.get('out'),
  };
}

async function resolveRenderBaseUrl(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const envUrl = process.env.STAGE_RENDER_URL ?? 'http://127.0.0.1:3000';
  try {
    const res = await fetch(`${envUrl}/render.html`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      return { baseUrl: envUrl, close: async () => {} };
    }
  } catch {
    // Fallback to serving dist/ directly if dev server is not running
  }

  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(distDir, 'render.html'))) {
    throw new Error('Neither dev server (127.0.0.1:3000) nor built dist/render.html is available. Run `npm run build` first.');
  }

  const MIME: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
  };

  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url ?? '/').split('?')[0]!;
    const rel = cleanUrl === '/' ? 'render.html' : cleanUrl.replace(/^\/+/, '');
    const full = path.resolve(distDir, rel);
    if (!full.startsWith(distDir + path.sep) && full !== distDir) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function collectAudioTracks(
  plan: ShotPlan,
  timings: Timings,
  ttsMap: TtsAudioMap
): {
  audioClips: FfmpegAudioClipInput[];
  sfxCues: FfmpegSfxCueInput[];
  bgmSegments: FfmpegBgmSegmentInput[];
} {
  const audioClips: FfmpegAudioClipInput[] = [];
  for (const line of timings.lines) {
    const entry = ttsMap[line.id];
    if (entry && entry.audioUrl) {
      audioClips.push({
        audioUrl: entry.audioUrl,
        startSec: line.start,
        durationSec: entry.durationSec,
      });
    }
  }

  const sfxCues: FfmpegSfxCueInput[] = [];
  const bgmSegments: FfmpegBgmSegmentInput[] = [];
  for (const shot of plan.shots) {
    for (const cue of shot.sfx ?? []) {
      sfxCues.push({
        id: cue.id,
        startSec: cue.at_frame / Math.max(1, plan.fps),
      });
    }
    if (shot.bgm) {
      const prev = bgmSegments[bgmSegments.length - 1];
      if (prev && prev.id === shot.bgm && Math.abs(prev.endSec - shot.time.start_sec) < 0.08) {
        prev.endSec = shot.time.end_sec;
      } else {
        bgmSegments.push({
          id: shot.bgm,
          startSec: shot.time.start_sec,
          endSec: shot.time.end_sec,
        });
      }
    }
  }

  return { audioClips, sfxCues, bgmSegments };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const store = new StudioDiskStore(ROOT);

  // 1. Parse script.md -> Timings -> ShotPlan (§3.2)
  const { markdown } = store.readScript(args.ep);
  const parsed = parseAndValidateScript(markdown, MANIFEST);
  const errIssues = parsed.issues.filter((i) => i.severity === 'error');
  if (!parsed.script || errIssues.length > 0) {
    console.error(`[RENDER] Script validation failed for "${args.ep}":`);
    for (const issue of errIssues) {
      console.error(`  Line ${issue.lineNumber ?? '?'}: ${issue.message}`);
    }
    process.exit(1);
  }
  const script = parsed.script;

  // Load persisted TTS map & stage config & workspace
  const ttsFile = store.readTtsMap(args.ep);
  const stageCfg = store.readStage(args.ep);
  const workspace = store.readWorkspace();

  const ttsMap: TtsAudioMap = {};
  for (const [id, entry] of Object.entries(ttsFile.lines)) {
    ttsMap[id] = entry;
  }

  // §6 Missing / stale audio verification for video renders
  if (args.mode === 'video' && !args.allowMute) {
    const missingOrStale: string[] = [];
    for (const line of script.lines) {
      const entry = ttsFile.lines[line.id];
      const expectedHash = normalizeTextHash(line.displayText);
      if (!entry) {
        missingOrStale.push(`${line.id} (missing audio)`);
        continue;
      }
      if (entry.textHash !== expectedHash) {
        missingOrStale.push(`${line.id} (stale textHash)`);
        continue;
      }
      // Verify file exists on disk
      const cleanUrl = entry.audioUrl.split('?')[0] ?? '';
      let exists = false;
      if (cleanUrl.startsWith('/episodes-audio/')) {
        const relFile = path.basename(decodeURIComponent(cleanUrl));
        const full = resolveSafeProjectPath(ROOT, 'episodes', args.ep, 'audio', relFile);
        exists = fs.existsSync(full);
      } else if (cleanUrl.startsWith('/tts-cache/')) {
        const relFile = path.basename(decodeURIComponent(cleanUrl));
        const full = path.join(ROOT, 'public', 'tts-cache', relFile);
        exists = fs.existsSync(full);
      }
      if (!exists) {
        missingOrStale.push(`${line.id} (wav file not found on disk)`);
      }
    }
    if (missingOrStale.length > 0) {
      console.error(`[RENDER] Missing or stale TTS audio for "${args.ep}" (pass --allow-mute to bypass):`);
      for (const item of missingOrStale) console.error(`  - ${item}`);
      process.exit(1);
    }
  }

  let timings: Timings = generateDeterministicTimings(script);
  if (Object.keys(ttsMap).length > 0) {
    timings = applyTtsDurationsToTimings(timings, ttsMap);
  }

  let plan: ShotPlan;
  if (args.short) {
    const shorts = buildShortShotPlans(script, timings, MANIFEST);
    const matched = shorts.find((s) => s.highlight_id === args.short);
    if (!matched) {
      throw new Error(`Highlight "${args.short}" not found in "${args.ep}". Available: ${shorts.map((s) => s.highlight_id).join(', ')}`);
    }
    plan = matched;
  } else {
    plan = buildFullShotPlan(script, timings, MANIFEST);
  }

  const aspect: '16:9' | '9:16' = args.format === '9x16' ? '9:16' : '16:9';
  const outWidth = args.quality === 'low' ? (aspect === '9:16' ? 540 : 960) : args.quality === 'mid' ? (aspect === '9:16' ? 720 : 1280) : aspect === '9:16' ? 1080 : 1920;
  const outHeight = args.quality === 'low' ? (aspect === '9:16' ? 960 : 540) : args.quality === 'mid' ? (aspect === '9:16' ? 1280 : 720) : aspect === '9:16' ? 1920 : 1080;

  const { baseUrl, close: closeStatic } = await resolveRenderBaseUrl();
  const browser = await launchStageBrowser();
  const pageErrors: string[] = [];

  try {
    const page = await browser.newPage({ viewport: { width: outWidth, height: outHeight } });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
      console.error(`[RENDER] Page error: ${err.message}`);
    });

    await page.goto(`${baseUrl}/render.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean((window as unknown as { __stageReady?: boolean }).__stageReady), {
      timeout: 20_000,
    });

    const loadInfo = await page.evaluate(
      async ({ planArg, timingsArg, ttsArg, workspaceArg, aspectArg, fpsArg, qualityArg, widthArg, heightArg, stageCfgArg }) => {
        const bridge = (window as unknown as { __stage: {
          load(o: unknown): Promise<{ totalFrames: number; width: number; height: number; rendererName: string }>;
        } }).__stage;
        return bridge.load({
          plan: planArg,
          timings: timingsArg,
          ttsMap: ttsArg,
          workspace: workspaceArg,
          aspect: aspectArg,
          quality: qualityArg,
          outputFps: fpsArg,
          width: widthArg,
          height: heightArg,
          captionStyle: stageCfgArg.captionStyle,
          lookDev: stageCfgArg.lookDev,
          showSafeArea: false,
        });
      },
      {
        planArg: plan,
        timingsArg: timings,
        ttsArg: ttsMap,
        workspaceArg: workspace,
        aspectArg: aspect,
        fpsArg: args.fps,
        qualityArg: args.quality,
        widthArg: outWidth,
        heightArg: outHeight,
        stageCfgArg: stageCfg,
      }
    );

    console.log(`[RENDER] WebGL renderer: ${loadInfo.rendererName}`);
    console.log(`[RENDER] Loaded "${args.ep}" (${args.format}, ${outWidth}x${outHeight} @ ${args.fps}fps, totalFrames=${loadInfo.totalFrames})`);

    if (args.mode === 'still') {
      const dataUrl = await page.evaluate((f) => {
        const bridge = (window as unknown as { __stage: {
          renderFrame(n: number): unknown;
          getFrameDataUrl(mime: 'image/png'): string;
        } }).__stage;
        bridge.renderFrame(f);
        return bridge.getFrameDataUrl('image/png');
      }, args.frame);

      if (pageErrors.length > 0) throw new Error(`Page errors during still render: ${pageErrors.join('; ')}`);

      const pngBuf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
      const outPath = args.outPath
        ? path.resolve(ROOT, args.outPath)
        : resolveSafeProjectPath(ROOT, 'product', args.ep, `still-f${args.frame}-${args.format}.png`);
      writeFileAtomic(outPath, pngBuf);
      const rel = path.relative(ROOT, outPath).replace(/\\/g, '/');
      console.log(`[RENDER_OUTPUT] ${rel}`);
      return;
    }

    if (args.mode === 'sheet') {
      const thumbW = aspect === '9:16' ? 270 : 480;
      const thumbH = aspect === '9:16' ? 480 : 270;
      const cols = aspect === '9:16' ? 4 : 3;
      const rows = Math.max(1, Math.ceil(plan.shots.length / cols));
      const pad = 16;
      const headerH = 44;
      const labelH = 26;
      const sheetW = cols * (thumbW + pad) + pad;
      const sheetH = headerH + rows * (thumbH + labelH + pad) + pad;

      const sheetCanvas = createCanvas(sheetW, sheetH);
      const sctx = sheetCanvas.getContext('2d');
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(0, 0, sheetW, sheetH);
      sctx.fillStyle = '#f8fafc';
      sctx.font = 'bold 20px sans-serif';
      sctx.fillText(`Méo Cam 2.5D Contact Sheet — ${args.ep} (${args.format}, ${plan.shots.length} shots)`, pad, 29);

      for (let i = 0; i < plan.shots.length; i++) {
        const shot = plan.shots[i]!;
        const midSec = (shot.time.start_sec + shot.time.end_sec) * 0.5;
        const midFrame = Math.max(0, Math.min(loadInfo.totalFrames - 1, Math.round(midSec * args.fps)));

        const dataUrl = await page.evaluate((f) => {
          const bridge = (window as unknown as { __stage: {
            renderFrame(n: number): unknown;
            getFrameDataUrl(mime: 'image/png'): string;
          } }).__stage;
          bridge.renderFrame(f);
          return bridge.getFrameDataUrl('image/png');
        }, midFrame);

        const img = await loadImage(Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (thumbW + pad);
        const y = headerH + pad + row * (thumbH + labelH + pad);
        sctx.drawImage(img, x, y, thumbW, thumbH);
        sctx.strokeStyle = '#334155';
        sctx.lineWidth = 2;
        sctx.strokeRect(x, y, thumbW, thumbH);

        sctx.save();
        sctx.beginPath();
        sctx.rect(x, y + thumbH, thumbW, labelH);
        sctx.clip();
        sctx.fillStyle = '#e2e8f0';
        sctx.font = '13px sans-serif';
        sctx.fillText(
          `${shot.shot_id} · ${shot.env} · ${shot.speaker}/${shot.action} (f=${midFrame})`,
          x + 4,
          y + thumbH + 18
        );
        sctx.restore();
        console.log(`[RENDER_PROGRESS] ${i + 1}/${plan.shots.length}`);
      }

      if (pageErrors.length > 0) throw new Error(`Page errors during sheet render: ${pageErrors.join('; ')}`);

      const outPath = args.outPath
        ? path.resolve(ROOT, args.outPath)
        : resolveSafeProjectPath(ROOT, 'product', args.ep, `sheet-${args.format}.png`);
      writeFileAtomic(outPath, sheetCanvas.toBuffer('image/png'));
      const rel = path.relative(ROOT, outPath).replace(/\\/g, '/');
      console.log(`[RENDER_OUTPUT] ${rel}`);
      return;
    }

    // Mode === 'video'
    const startFrame = args.fromSec !== undefined ? Math.max(0, Math.floor(args.fromSec * args.fps)) : 0;
    const endFrameExclusive =
      args.toSec !== undefined
        ? Math.min(loadInfo.totalFrames, Math.ceil(args.toSec * args.fps))
        : loadInfo.totalFrames;
    const renderCount = Math.max(1, endFrameExclusive - startFrame);
    const durationSec = renderCount / args.fps;

    const ffmpeg = new FfmpegExportService(ROOT);
    const session = await ffmpeg.startSession({
      width: outWidth,
      height: outHeight,
      fps: args.fps,
      totalFrames: renderCount,
      slug: args.ep,
      format: args.format,
      crf: 20,
      inputFormat: 'mjpeg',
    });

    const t0 = Date.now();
    try {
      for (let i = 0; i < renderCount; i++) {
        const frameIdx = startFrame + i;
        const jpegDataUrl = await page.evaluate((f) => {
          const bridge = (window as unknown as { __stage: {
            renderFrame(n: number): unknown;
            getFrameDataUrl(mime: 'image/jpeg', q: number): string;
          } }).__stage;
          bridge.renderFrame(f);
          return bridge.getFrameDataUrl('image/jpeg', 0.94);
        }, frameIdx);

        const jpegBuf = Buffer.from(jpegDataUrl.replace(/^data:image\/jpeg;base64,/, ''), 'base64');
        await ffmpeg.writeFrame(session.jobId, jpegBuf);

        if ((i + 1) % 30 === 0 || i + 1 === renderCount) {
          const elapsedSec = Math.max(0.001, (Date.now() - t0) / 1000);
          const speedFps = (i + 1) / elapsedSec;
          console.log(`[RENDER_PROGRESS] ${i + 1}/${renderCount} (${speedFps.toFixed(2)} out-fps)`);
        }
      }

      if (pageErrors.length > 0) {
        ffmpeg.cancelSession(session.jobId);
        throw new Error(`Page errors during video render: ${pageErrors.join('; ')}`);
      }

      const { audioClips, sfxCues, bgmSegments } = collectAudioTracks(plan, timings, ttsMap);
      const trimShift = startFrame / args.fps;
      const shiftedVoice = audioClips
        .map((c) => ({ ...c, startSec: c.startSec - trimShift }))
        .filter((c) => c.startSec + (c.durationSec ?? 1) > 0 && c.startSec < durationSec)
        .map((c) => (c.startSec < 0 ? { ...c, trimStartSec: -c.startSec, startSec: 0 } : c));
      const shiftedSfx = sfxCues
        .map((s) => ({ ...s, startSec: s.startSec - trimShift }))
        .filter((s) => s.startSec >= 0 && s.startSec < durationSec);
      const shiftedBgm = bgmSegments
        .map((b) => ({
          ...b,
          startSec: Math.max(0, b.startSec - trimShift),
          endSec: Math.min(durationSec, b.endSec - trimShift),
        }))
        .filter((b) => b.endSec > b.startSec + 0.05);

      const finished = await ffmpeg.finishSession(session.jobId, {
        durationSec,
        audioClips: shiftedVoice,
        sfxCues: shiftedSfx,
        bgmSegments: shiftedBgm,
      });

      const srcMp4 = path.join(ffmpeg.getOutputDir(), finished.filename);
      const defaultName = args.short
        ? `${args.short}-${args.format}${args.fps === 60 ? '-60fps' : ''}.mp4`
        : `${args.format}${args.fps === 60 ? '-60fps' : ''}.mp4`;
      const finalOutPath = args.outPath
        ? path.resolve(ROOT, args.outPath)
        : resolveSafeProjectPath(ROOT, 'product', args.ep, defaultName);

      fs.mkdirSync(path.dirname(finalOutPath), { recursive: true });
      writeFileAtomic(finalOutPath, fs.readFileSync(srcMp4));
      fs.rmSync(srcMp4, { force: true });

      const totalElapsed = Math.max(0.001, (Date.now() - t0) / 1000);
      const rel = path.relative(ROOT, finalOutPath).replace(/\\/g, '/');
      console.log(
        `[RENDER] Done in ${totalElapsed.toFixed(2)}s (${(renderCount / totalElapsed).toFixed(2)} output fps, encoder=${finished.encoderUsed}, hasAudio=${finished.hasAudio})`
      );
      console.log(`[RENDER_OUTPUT] ${rel}`);
    } catch (err) {
      ffmpeg.cancelSession(session.jobId);
      throw err;
    }
  } finally {
    await browser.close();
    await closeStatic();
  }
}

main().catch((err) => {
  console.error('[RENDER] Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
