/**
 * P0-3 Baseline Screenshot Capture (`npm run ui:shots`)
 * Opens a fresh Playwright page per screen, captures Script, Voice, Character,
 * Scene, Library, Package, and Stage at 1440x900 and 390x844, plus the middle
 * frame of every `demo-30s` shot.
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';

const BASE_URL = process.env.UI_SHOTS_URL ?? 'http://127.0.0.1:3000';
const OUT_ROOT = path.resolve(process.cwd(), 'product', 'baseline');
const UI_DIR = path.join(OUT_ROOT, 'ui');
const DEMO_DIR = path.join(OUT_ROOT, 'demo-30s');

interface ShotPlanFile {
  slug: string;
  fps: number;
  total_frames: number;
  shots: Array<{
    shot_id: string;
    time: { start_frame: number; end_frame: number };
  }>;
}

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900, mobile: false },
  { name: '390x844', width: 390, height: 844, mobile: true },
] as const;

type ScreenId = 'script' | 'voice' | 'character' | 'scene' | 'library' | 'package' | 'stage';

const SCREENS: readonly { id: ScreenId; navLabel?: string }[] = [
  { id: 'script', navLabel: 'Kịch bản' },
  { id: 'voice', navLabel: 'Lời thoại & TTS' },
  { id: 'character', navLabel: 'Nhân vật' },
  { id: 'scene', navLabel: 'Bối cảnh' },
  { id: 'library', navLabel: 'Thư viện' },
  { id: 'package' },
  { id: 'stage' },
];

function resolveChromiumExecutable(): string | undefined {
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) {
    return defaultPath;
  }
  const candidates = [
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function launchBrowser(): Promise<Browser> {
  const isWin = process.platform === 'win32';
  const args = isWin
    ? ['--use-angle=d3d11']
    : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'];
  const executablePath = resolveChromiumExecutable();
  return chromium.launch({
    headless: true,
    executablePath,
    args,
  });
}

async function waitForAppReady(page: Page): Promise<void> {
  await page.waitForSelector('header', { timeout: 20_000 });
  await page.waitForTimeout(800);
}

async function clickReliable(locator: ReturnType<Page['locator']>): Promise<void> {
  await locator.waitFor({ state: 'visible', timeout: 15_000 });
  await locator.evaluate((el) => (el as HTMLElement).click());
}

async function navigateToScreen(page: Page, screen: ScreenId, mobile: boolean): Promise<void> {
  if (screen === 'script') {
    return;
  }
  if (screen === 'package') {
    await clickReliable(page.getByRole('button', { name: 'Đóng gói' }));
    await page.waitForTimeout(800);
    return;
  }
  if (screen === 'stage') {
    const closeBtn = page.locator('button[aria-label="Đóng bảng kịch bản"]');
    if (await closeBtn.isVisible()) {
      await clickReliable(closeBtn);
    }
    await page.waitForTimeout(1200);
    return;
  }

  const label = SCREENS.find((s) => s.id === screen)?.navLabel;
  if (!label) return;
  if (mobile) {
    await clickReliable(page.locator('button[aria-label="Mở điều hướng"]'));
    await page.waitForTimeout(300);
    await clickReliable(page.locator('header').getByRole('button', { name: label, exact: true }).last());
  } else {
    await clickReliable(page.locator('header nav').getByRole('button', { name: label, exact: true }));
  }
  await page.waitForTimeout(1200);
}

async function main(): Promise<void> {
  fs.mkdirSync(UI_DIR, { recursive: true });
  fs.mkdirSync(DEMO_DIR, { recursive: true });

  const browser = await launchBrowser();
  const capturedPaths: string[] = [];

  try {
    // Log WebGL renderer string
    const probeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const probePage = await probeCtx.newPage();
    await probePage.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    const webglRenderer = await probePage.evaluate(() => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return 'NO_WEBGL';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    });
    console.log(`[ui:shots] WebGL renderer: ${webglRenderer}`);
    await probeCtx.close();

    // 1. Fresh page per screen x viewport
    for (const vp of VIEWPORTS) {
      for (const screen of SCREENS) {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
        });
        const page = await ctx.newPage();
        const pageErrors: string[] = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        await waitForAppReady(page);
        await navigateToScreen(page, screen.id, vp.mobile);

        const outFile = path.join(UI_DIR, `${screen.id}-${vp.name}.png`);
        await page.screenshot({ path: outFile, fullPage: false });
        const rel = path.relative(process.cwd(), outFile).replace(/\\/g, '/');
        capturedPaths.push(rel);
        console.log(`[ui:shots] captured ${rel}${pageErrors.length ? ` (errors=${pageErrors.length})` : ''}`);
        await ctx.close();
      }
    }

    // 2. Capture middle frame of each `demo-30s` shot on Stage (1440x900, 16:9)
    const demoPlanPath = path.resolve(process.cwd(), 'episodes', 'demo-30s', 'shot-plan.json');
    const demoPlan = JSON.parse(fs.readFileSync(demoPlanPath, 'utf8')) as ShotPlanFile;

    const demoCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const demoPage = await demoCtx.newPage();
    await demoPage.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await waitForAppReady(demoPage);
    await navigateToScreen(demoPage, 'stage', false);

    // Select demo-30s and 16:9 format
    const epSelect = demoPage.locator('select[aria-label="Chọn tập phim"]');
    await epSelect.selectOption('demo-30s');
    await demoPage.waitForTimeout(800);
    const fmtSelect = demoPage.locator('select[aria-label="Chọn định dạng khung hình"]');
    await fmtSelect.selectOption('full_16x9');
    await demoPage.waitForTimeout(800);

    for (const shot of demoPlan.shots) {
      const midFrame = Math.floor((shot.time.start_frame + shot.time.end_frame) / 2);
      await demoPage.evaluate((frameVal) => {
        const input = document.querySelector<HTMLInputElement>(
          'input[aria-label="Thanh thời gian khung hình"]'
        );
        if (!input) throw new Error('Timeline range input not found');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, String(frameVal));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, midFrame);
      await demoPage.waitForTimeout(900);

      const outFile = path.join(DEMO_DIR, `${shot.shot_id}-f${midFrame}.png`);
      await demoPage.screenshot({ path: outFile, fullPage: false });
      const rel = path.relative(process.cwd(), outFile).replace(/\\/g, '/');
      capturedPaths.push(rel);
      console.log(`[ui:shots] captured ${rel}`);
    }
    await demoCtx.close();

    console.log(`[ui:shots] total captured: ${capturedPaths.length}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[ui:shots] failed:', err);
  process.exit(1);
});
