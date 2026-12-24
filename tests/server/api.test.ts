import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertValidSlug,
  createStudioApiRouter,
  normalizeTextHash,
  resolveSafeProjectPath,
  StudioDiskStore,
} from '../../src/server/studioStore';

const tmpDirs: string[] = [];

function makeTempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meocam-store-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('P5-1 Disk Persistence & §9.5 Server API', () => {
  it('rejects path traversal, absolute paths, and invalid slugs', () => {
    const root = makeTempRoot();
    expect(() => assertValidSlug('../etc/passwd')).toThrow();
    expect(() => assertValidSlug('a/b')).toThrow();
    expect(() => assertValidSlug('UPPER')).toThrow();
    expect(() => resolveSafeProjectPath(root, 'episodes', '..', 'server.ts')).toThrow();
    expect(() => resolveSafeProjectPath(root, 'episodes', '/etc/passwd')).toThrow();
    expect(() => resolveSafeProjectPath(root, 'project', 'a\\..\\b')).toThrow();
  });

  it('persists scripts atomically and returns 409 conflict when baseHash is stale', async () => {
    const root = makeTempRoot();
    const store = new StudioDiskStore(root);
    const app = express();
    app.use(express.json());
    app.use('/api', createStudioApiRouter({ store }));

    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}/api`;

    try {
      // 1. Create episode
      const createRes = await fetch(`${base}/episodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'test-ep', markdown: '# Hello\nLine 1\n' }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as { slug: string; hash: string };
      expect(created.slug).toBe('test-ep');

      // 2. Read back script
      const readRes = await fetch(`${base}/episodes/test-ep/script`);
      expect(readRes.status).toBe(200);
      const readData = (await readRes.json()) as { markdown: string; hash: string };
      expect(readData.markdown).toBe('# Hello\nLine 1\n');
      expect(readData.hash).toBe(created.hash);

      // 3. Valid update with matching baseHash succeeds
      const okPut = await fetch(`${base}/episodes/test-ep/script`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: '# Hello\nLine 2\n', baseHash: readData.hash }),
      });
      expect(okPut.status).toBe(200);

      // 4. Stale baseHash MUST return 409 Conflict
      const conflictPut = await fetch(`${base}/episodes/test-ep/script`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: '# Stale edit\n', baseHash: readData.hash }),
      });
      expect(conflictPut.status).toBe(409);
      const conflictBody = (await conflictPut.json()) as { conflict: boolean; currentMarkdown: string };
      expect(conflictBody.conflict).toBe(true);
      expect(conflictBody.currentMarkdown).toBe('# Hello\nLine 2\n');

      // 5. Stage & workspace round-trip
      const stagePut = await fetch(`${base}/episodes/test-ep/stage`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, lockedShots: ['S001'], outputFps: 60 }),
      });
      expect(stagePut.status).toBe(200);
      const stageGet = await (await fetch(`${base}/episodes/test-ep/stage`)).json();
      expect((stageGet as { outputFps: number; lockedShots: string[] }).outputFps).toBe(60);
      expect((stageGet as { lockedShots: string[] }).lockedShots).toEqual(['S001']);

      // 6. Persisting TTS map copies /tts-cache/<wav> into episodes/<slug>/audio/<lineId>.wav
      const ttsCacheDir = path.join(root, 'public', 'tts-cache');
      fs.mkdirSync(ttsCacheDir, { recursive: true });
      fs.writeFileSync(path.join(ttsCacheDir, 'sample.wav'), Buffer.from('RIFFfakewav'));

      const ttsPut = await fetch(`${base}/episodes/test-ep/tts`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: 1,
          scriptSlug: 'test-ep',
          lines: {
            L001: {
              lineId: 'L001',
              voice: 'Binh',
              audioUrl: '/tts-cache/sample.wav',
              durationSec: 2.4,
              sampleRate: 24000,
              envelopeFps: 30,
              envelope: [0.2, 0.5],
              mode: 'vieneu',
              text: 'Xin chào',
              textHash: normalizeTextHash('Xin chào'),
            },
          },
        }),
      });
      expect(ttsPut.status).toBe(200);
      const persistedWav = path.join(root, 'episodes', 'test-ep', 'audio', 'L001.wav');
      expect(fs.existsSync(persistedWav)).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
