/**
 * Shared Playwright Chromium Launcher (§6)
 * Uses OS-appropriate WebGL flags (Windows: --use-angle=d3d11; Linux: SwiftShader)
 * and resolves preinstalled Playwright or system Chromium binaries deterministically.
 */

import fs from 'node:fs';
import { chromium, type Browser } from 'playwright';

export function resolveChromiumExecutable(): string | undefined {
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

export async function launchStageBrowser(): Promise<Browser> {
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
