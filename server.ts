import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { LocalVieNeuService } from './voice-engine/serverTts.ts';
import { FfmpegExportService } from './src/server/ffmpegService.ts';
import { createStudioApiRouter, StudioDiskStore } from './src/server/studioStore.ts';
import { RenderJobManager } from './src/server/renderJobs.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GenerateAssetRequestSchema = z.object({
  prompt: z.string().min(2).max(500),
  category: z.enum([
    'animals',
    'vehicles',
    'tools',
    'equipment',
    'plants',
    'props',
    'furniture',
    'environment',
  ]),
  style: z
    .enum(['2d_cartoon', 'pixel_art', 'flat_design', 'hand_drawn', 'vector_2d'])
    .default('2d_cartoon'),
  facing: z.enum(['left', 'right', 'front', 'back']).default('right'),
  variantCount: z.number().int().min(1).max(3).default(2),
  animations: z.array(z.string()).default(['idle', 'interact']),
  transparentBackground: z.boolean().default(true),
});

function sanitizeSvg(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  let clean = rawSvg.trim();
  clean = clean.replace(
    /<\s*(script|foreignObject|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  clean = clean.replace(/<\s*(script|foreignObject|iframe|object|embed)[^>]*\/\s*>/gi, '');
  clean = clean.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(
    /(?:href|xlink:href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi,
    ''
  );
  const start = clean.indexOf('<svg');
  const end = clean.lastIndexOf('</svg>');
  if (start === -1 || end === -1) return '';
  return clean.slice(start, end + 6);
}

const STYLE_DIRECTIONS: Record<string, string> = {
  '2d_cartoon':
    '2D cartoon animation style with bold dark ink outlines (stroke="#17131a" stroke-width="4" stroke-linejoin="round"), cel shading highlights, expressive charming proportions.',
  pixel_art:
    'Crisp 16-bit Pixel Art constructed strictly out of aligned square <rect> pixels on a 24x24 grid scaled inside viewBox="0 0 240 240" (each pixel = 10x10), shape-rendering="crispEdges", zero blurry gradients.',
  flat_design:
    'Modern geometric Flat Design with clean vector shapes, subtle tonal layering, and no heavy black outlines.',
  hand_drawn:
    'Warm storybook hand-drawn illustration with soft organic paths and charcoal brown outlines (#2b221e).',
  vector_2d:
    'Polished clean Vector 2D graphic with crisp balanced strokes (#1e293b) and clean specular highlights.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const ttsService = new LocalVieNeuService(__dirname);
  app.use('/tts-cache', express.static(ttsService.getCacheDir()));

  const ffmpegService = new FfmpegExportService(__dirname);
  app.use('/video-exports', express.static(ffmpegService.getOutputDir()));

  const studioStore = new StudioDiskStore(__dirname);
  const renderJobs = new RenderJobManager(__dirname);
  app.use('/api', createStudioApiRouter({ store: studioStore, renderJobs }));
  app.use('/product', express.static(path.join(__dirname, 'product')));
  app.get('/episodes-audio/:slug/:file', (req, res) => {
    try {
      const slug = req.params.slug;
      const file = req.params.file;
      if (
        !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug) ||
        !/^[A-Za-z0-9_.-]{1,80}\.wav$/.test(file)
      ) {
        res.status(400).json({ error: 'Invalid episode audio path' });
        return;
      }
      const dir = path.resolve(__dirname, 'episodes', slug, 'audio');
      const full = path.resolve(dir, file);
      if (!full.startsWith(dir + path.sep)) {
        res.status(400).json({ error: 'Path traversal rejected' });
        return;
      }
      res.sendFile(full);
    } catch {
      res.status(404).end();
    }
  });

  const FfmpegStartSchema = z.object({
    width: z.number().int().min(128).max(3840),
    height: z.number().int().min(128).max(3840),
    fps: z.number().min(12).max(60),
    totalFrames: z.number().int().min(1),
    slug: z.string().min(1).max(120),
    format: z.string().min(1).max(40),
    crf: z.number().min(14).max(32).optional(),
    inputFormat: z.enum(['mjpeg', 'rgba']).optional(),
  });

  const FfmpegFinishSchema = z.object({
    durationSec: z.number().positive(),
    audioClips: z
      .array(
        z.object({
          audioUrl: z.string().min(1),
          startSec: z.number().min(0),
          durationSec: z.number().positive().optional(),
          trimStartSec: z.number().min(0).optional(),
        })
      )
      .optional(),
    sfxCues: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9_-]{1,64}$/),
          startSec: z.number().min(0),
        })
      )
      .max(200)
      .optional(),
    bgmSegments: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9_-]{1,64}$/),
          startSec: z.number().min(0),
          endSec: z.number().positive(),
        })
      )
      .max(60)
      .optional(),
  });

  app.get('/api/export/ffmpeg/status', async (_req, res) => {
    try {
      res.json(await ffmpegService.detectStatus());
    } catch (err) {
      res.status(500).json({ available: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/export/ffmpeg/start', async (req, res) => {
    const parsed = FfmpegStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Thông số xuất FFmpeg không hợp lệ.', details: parsed.error.flatten() });
      return;
    }
    try {
      const started = await ffmpegService.startSession(parsed.data);
      res.json({ ok: true, ...started });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post(
    '/api/export/ffmpeg/:jobId/frame',
    express.raw({ type: ['image/jpeg', 'application/octet-stream'], limit: '32mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.status(400).json({ ok: false, error: 'Dữ liệu frame RGBA phải là nhị phân.' });
          return;
        }
        const result = await ffmpegService.writeFrame(req.params.jobId, req.body);
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
  );

  app.post(
    '/api/export/ffmpeg/:jobId/frames-batch',
    express.raw({ type: ['application/octet-stream'], limit: '48mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.status(400).json({ ok: false, error: 'Dữ liệu batch frame phải là nhị phân.' });
          return;
        }
        const result = await ffmpegService.writeFramesBatch(req.params.jobId, req.body);
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
  );

  app.post('/api/export/ffmpeg/:jobId/finish', async (req, res) => {
    const parsed = FfmpegFinishSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Thông số hoàn tất FFmpeg không hợp lệ.', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = await ffmpegService.finishSession(req.params.jobId, parsed.data);
      res.json(result);
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/export/ffmpeg/:jobId/cancel', (req, res) => {
    ffmpegService.cancelSession(req.params.jobId);
    res.json({ ok: true });
  });

  app.delete('/api/export/ffmpeg/file/:filename', (req, res) => {
    const deleted = ffmpegService.deleteOutputFile(req.params.filename);
    res.json({ ok: true, deleted });
  });

  app.post('/api/project/clear-generated', (_req, res) => {
    const result = ffmpegService.clearAllGeneratedFiles();
    res.json({ ok: true, ...result });
  });

  const TtsSynthSchema = z.object({
    text: z.string().min(1).max(2000),
    voice: z.string().optional(),
    temperature: z.number().min(0.1).max(1.5).optional(),
    top_k: z.number().int().min(1).max(200).optional(),
    top_p: z.number().min(0.1).max(1.0).optional(),
    seed: z.number().int().optional(),
    ref_audio: z.string().optional(),
    ref_text: z.string().optional(),
  });

  const TtsBatchSchema = z.object({
    lines: z.array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1).max(2000),
        voice: z.string().optional(),
        temperature: z.number().min(0.1).max(1.5).optional(),
      })
    ).min(1).max(200),
    defaultVoice: z.string().optional(),
  });

  app.get('/api/tts/status', (_req, res) => {
    try {
      res.json(ttsService.getStatus());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/tts/voices', (_req, res) => {
    try {
      const catalog = ttsService.getCatalog();
      const status = ttsService.getStatus();
      res.json({ ...catalog, status });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/tts/synthesize', async (req, res) => {
    const parsed = TtsSynthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Thông số TTS không hợp lệ.', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = await ttsService.synthesize(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/tts/synthesize-batch', async (req, res) => {
    const parsed = TtsBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Danh sách câu thoại không hợp lệ.', details: parsed.error.flatten() });
      return;
    }
    try {
      const results = [];
      for (const line of parsed.data.lines) {
        const result = await ttsService.synthesize({
          text: line.text,
          voice: line.voice || parsed.data.defaultVoice,
          temperature: line.temperature,
        });
        results.push({ lineId: line.id, ...result });
      }
      res.json({ ok: true, count: results.length, lines: results });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  process.on('exit', () => {
    ttsService.dispose();
    renderJobs.dispose();
  });

  app.post('/api/assets/generate', async (req, res) => {
    const parsed = GenerateAssetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Thông số yêu cầu tạo tài nguyên không hợp lệ.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy thiết lập biến môi trường GEMINI_API_KEY để sử dụng tính năng tạo tài nguyên bằng AI.',
      });
      return;
    }

    const { prompt, category, style, facing, variantCount, animations } = parsed.data;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const responseSchema = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          subCategory: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          recommendedAnimations: {
            type: 'array',
            items: {
              type: 'string',
              enum: [
                'idle',
                'move',
                'walk',
                'run',
                'jump',
                'rotate',
                'interact',
                'activate',
                'deactivate',
                'custom',
              ],
            },
          },
          recommendedInteractions: { type: 'array', items: { type: 'string' } },
          variants: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                primaryColor: { type: 'string' },
                secondaryColor: { type: 'string' },
                accentColor: { type: 'string' },
                svgCode: { type: 'string' },
              },
              required: ['label', 'primaryColor', 'secondaryColor', 'accentColor', 'svgCode'],
            },
          },
        },
        required: [
          'name',
          'description',
          'subCategory',
          'tags',
          'recommendedAnimations',
          'recommendedInteractions',
          'variants',
        ],
      };

      const systemInstruction = `You are a senior 2D Animation Studio asset artist.
Generate crisp, richly detailed, self-contained SVG sprites with 100% TRANSPARENT background (NO background rectangle, NO sky, NO ground box).
Every SVG MUST use xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240", centered cleanly within coordinates 24..216, with zero <script> or external links.
Output Vietnamese name, description, subCategory, tags, and variant labels.`;

      const userPrompt = `Create ${variantCount} distinct color/design variant(s) of an animation studio asset:
- Subject: ${prompt}
- Category: ${category}
- Visual Style: ${STYLE_DIRECTIONS[style] ?? STYLE_DIRECTIONS['2d_cartoon']}
- Facing Direction: ${facing}
- Planned Animation States: ${animations.join(', ')}
Make each variant visually expressive, clean, layered, and immediately usable on an animated stage with transparent background.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: userPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
      });

      const outputText = interaction.output_text;
      if (!outputText) {
        throw new Error('Gemini không trả về nội dung JSON hợp lệ.');
      }

      const rawResult = JSON.parse(outputText);
      const variants = Array.isArray(rawResult.variants)
        ? rawResult.variants
            .map((v: Record<string, unknown>, idx: number) => ({
              label: typeof v.label === 'string' && v.label ? v.label : `Biến thể ${idx + 1}`,
              primaryColor: typeof v.primaryColor === 'string' ? v.primaryColor : '#e07b39',
              secondaryColor: typeof v.secondaryColor === 'string' ? v.secondaryColor : '#334155',
              accentColor: typeof v.accentColor === 'string' ? v.accentColor : '#ffd84a',
              svgCode: sanitizeSvg(typeof v.svgCode === 'string' ? v.svgCode : ''),
            }))
            .filter((v: { svgCode: string }) => v.svgCode.length > 0)
        : [];

      if (variants.length === 0) {
        throw new Error('Không trích xuất được đồ họa SVG hợp lệ từ phản hồi AI.');
      }

      res.json({
        name: typeof rawResult.name === 'string' ? rawResult.name : prompt.slice(0, 40),
        description: typeof rawResult.description === 'string' ? rawResult.description : prompt,
        subCategory: typeof rawResult.subCategory === 'string' ? rawResult.subCategory : category,
        tags: Array.isArray(rawResult.tags) ? rawResult.tags.map(String) : [category],
        recommendedAnimations: Array.isArray(rawResult.recommendedAnimations)
          ? rawResult.recommendedAnimations
          : animations,
        recommendedInteractions: Array.isArray(rawResult.recommendedInteractions)
          ? rawResult.recommendedInteractions
          : ['pick_up', 'interact'],
        variants,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({
        error: `Lỗi khi gọi Gemini AI tạo tài nguyên: ${msg}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST?.trim() || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`Méo Cam 3D Studio server listening on http://${host}:${port}`);
  });
}

void startServer();
