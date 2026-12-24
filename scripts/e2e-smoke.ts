/**
 * Lightweight Playwright E2E Smoke & Responsive Check (U0/U4/U5)
 * Serves `dist/` locally, mocks `/api/*` read endpoints, visits every new route
 * at 1440x900, 1024x768, and 390x844, checks for page errors & horizontal overflow,
 * and saves key screenshots under `product/ui/`.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launchStageBrowser } from './lib/chromium';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'product', 'ui');

const ROUTES = [
  { hash: '#/script', name: 'script' },
  { hash: '#/voice', name: 'voice' },
  { hash: '#/stage', name: 'stage' },
  { hash: '#/qa', name: 'qa' },
  { hash: '#/publish', name: 'publish' },
  { hash: '#/library', name: 'library' },
  { hash: '#/dev/ui', name: 'dev-ui' },
] as const;

const WIDTHS = [
  { width: 1440, height: 900, label: '1440' },
  { width: 1024, height: 768, label: '1024' },
  { width: 390, height: 844, label: '390' },
] as const;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startStaticServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const sampleScript = fs.readFileSync(path.join(ROOT, 'episodes', 'demo-30s', 'script.md'), 'utf-8');
  const server = http.createServer((req, res) => {
    const reqUrl = (req.url ?? '/').split('?')[0]!;
    if (reqUrl === '/api/episodes') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ episodes: [{ slug: 'demo-30s', hasScript: true, hasAudio: false, hasStage: false }] }));
      return;
    }
    if (reqUrl === '/api/episodes/demo-30s/script') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ markdown: sampleScript, hash: 'smoke-hash' }));
      return;
    }
    if (reqUrl === '/api/episodes/demo-30s/stage') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: 1, lockedShots: [], outputFps: 30 }));
      return;
    }
    if (reqUrl === '/api/episodes/demo-30s/tts') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: 1, scriptSlug: 'demo-30s', lines: {} }));
      return;
    }

    const rel = reqUrl === '/' ? 'index.html' : reqUrl.replace(/^\/+/, '');
    let full = path.join(DIST_DIR, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      full = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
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
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const srv = await startStaticServer();
  const browser = await launchStageBrowser();
  const errors: string[] = [];

  try {
    for (const vp of WIDTHS) {
      for (const theme of ['dark', 'light'] as const) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const page = await context.newPage();
        page.on('pageerror', (err) => errors.push(`[${vp.label}/${theme}] pageerror: ${err.message}`));

        for (const route of ROUTES) {
          await page.goto(`${srv.url}/${route.hash}`, { waitUntil: 'networkidle' });
          await page.evaluate((t) => {
            document.documentElement.classList.toggle('dark', t === 'dark');
          }, theme);
          await page.waitForTimeout(150);
          const overflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth > window.innerWidth + 2;
          });
          if (overflow) {
            errors.push(`[${vp.label}/${theme}] horizontal overflow on ${route.hash}`);
          }
          if (vp.label === '1440' && theme === 'dark') {
            await page.screenshot({ path: path.join(OUT_DIR, `${route.name}-${vp.label}.png`) });
          } else if (vp.label === '1440' && theme === 'light' && (route.name === 'script' || route.name === 'stage')) {
            await page.screenshot({ path: path.join(OUT_DIR, `${route.name}-${vp.label}-light.png`) });
          } else if (vp.label === '390' && theme === 'dark' && (route.name === 'script' || route.name === 'stage')) {
            await page.screenshot({ path: path.join(OUT_DIR, `${route.name}-${vp.label}.png`) });
          }
        }

        // Interactive flow verification on 1440 dark
        if (vp.label === '1440' && theme === 'dark') {
          await page.goto(`${srv.url}/#/script`, { waitUntil: 'networkidle' });
          const editor = page.locator('textarea[aria-label="Trình soạn thảo script.md"]');
          await editor.waitFor({ timeout: 5000 });
          const original = await editor.inputValue();
          await editor.fill(original + '\n# e2e check');
          await page.goto(`${srv.url}/#/stage`, { waitUntil: 'networkidle' });
          const slider = page.locator('input[aria-label="Timeline frame"]');
          await slider.waitFor({ timeout: 5000 });
          await slider.fill('10');
          await page.locator('button:has-text("⋯")').click();
          await page.locator('[role="dialog"]').waitFor({ timeout: 3000 });
          await page.locator('button:has-text("Huỷ")').click();
        }

        await context.close();
      }
    }
  } finally {
    await browser.close();
    await srv.close();
  }

  if (errors.length > 0) {
    console.error('[e2e-smoke] FAIL:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log(`[e2e-smoke] PASS (${ROUTES.length} routes x ${WIDTHS.length} widths x 2 themes + interactive flows, 0 errors, screenshots -> product/ui/)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
