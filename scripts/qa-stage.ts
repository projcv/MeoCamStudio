/**
 * Automated P6-3 Stage QA Gate Runner (first / middle / last frame per shot)
 * Runs `src/stage/qa/gates.ts` inside headless Chromium on any episode and writes
 * `product/<slug>/stage-qa-report.json`.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseAndValidateScript } from '../pipeline/scriptParser';
import { generateDeterministicTimings } from '../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../pipeline/planner';
import { PackManifestSchema } from '../studio-core/src/schemas';
import storytellingManifestJson from '../studio-core/src/packs/storytelling/manifest.json';
import { buildStageQaReport, getShotSampleFrames, type StageQaFrameInput } from '../src/stage/qa/gates';
import { launchStageBrowser } from './lib/chromium';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const MANIFEST = PackManifestSchema.parse(storytellingManifestJson);

const ep = process.argv[2] || 'lao-hac-pilot';
const format = (process.argv[3] || '16x9') === '9x16' ? '9x16' : '16x9';
const aspect: '9:16' | '16:9' = format === '9x16' ? '9:16' : '16:9';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function startDistServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const reqUrl = (req.url ?? '/').split('?')[0]!;
    const rel = reqUrl === '/' ? 'render.html' : reqUrl.replace(/^\/+/, '');
    const full = path.join(DIST_DIR, rel);
    if (!fs.existsSync(full)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] ?? 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

async function main() {
  const raw = fs.readFileSync(path.join(ROOT, 'episodes', ep, 'script.md'), 'utf-8');
  const parsed = parseAndValidateScript(raw, MANIFEST);
  if (!parsed.script) throw new Error(`Invalid script: ${ep}`);
  const timings = generateDeterministicTimings(parsed.script);
  const plan = buildFullShotPlan(parsed.script, timings, MANIFEST);

  const srv = await startDistServer();
  const browser = await launchStageBrowser();
  const samples: StageQaFrameInput[] = [];

  try {
    const width = aspect === '9:16' ? 540 : 960;
    const height = aspect === '9:16' ? 960 : 540;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${srv.url}/render.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean((window as unknown as { __stage?: unknown }).__stage));
    await page.evaluate(
      async ({ planArg, timingsArg, aspectArg, widthArg, heightArg }) => {
        const api = (window as unknown as { __stage?: { load: (o: unknown) => Promise<unknown> } }).__stage;
        if (!api) throw new Error('__stage missing');
        await api.load({
          plan: planArg,
          timings: timingsArg,
          ttsMap: {},
          aspect: aspectArg,
          quality: 'mid',
          outputFps: 30,
          width: widthArg,
          height: heightArg,
        });
      },
      { planArg: plan, timingsArg: timings, aspectArg: aspect, widthArg: width, heightArg: height }
    );

    for (const shot of plan.shots) {
      const pts = getShotSampleFrames(shot.time.start_frame, shot.time.end_frame, 30);
      const shotSize = shot.camera_intent === 'reaction' || shot.camera_intent === 'insert'
        ? 'close'
        : shot.camera_intent === 'establishing_wide'
          ? 'wide'
          : 'medium';
      for (const pt of pts) {
        const meta = await page.evaluate((f) => {
          const api = (window as unknown as { __stage?: { renderFrame: (n: number) => unknown } }).__stage;
          return api?.renderFrame(f) ?? null;
        }, pt.frame);
        if (meta) {
          samples.push({
            shotId: shot.shot_id,
            sample: pt.sample,
            shotSize,
            hasCaption: true,
            meta: meta as StageQaFrameInput['meta'],
          });
        }
      }
    }
  } finally {
    await browser.close();
    await srv.close();
  }

  const report = buildStageQaReport(aspect, samples);
  const outDir = path.join(ROOT, 'product', ep);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `stage-qa-${format}.json`);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`[qa-stage] ${ep} (${format}): ${report.passedShots}/${report.totalShots} shots pass, ${report.violations.length} violations -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
