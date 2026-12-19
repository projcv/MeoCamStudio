import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { Timings } from '../../studio-core/src/schemas';
import type { TtsAudioMap } from './lipSync';

export interface Mp4ExportOptions {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
  bitrate?: number;
  timings: Timings;
  baseOffsetSec: number;
  ttsAudioMap?: TtsAudioMap;
  signal?: AbortSignal;
  renderFrame: (outputFrameIndex: number) => void;
  onProgress?: (outputFrameIndex: number, totalFrames: number) => void;
}

export function isWebCodecsMp4Supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  );
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<string> {
  const candidates = [
    'avc1.64002a', // High Profile Level 4.2 (1080p60/30)
    'avc1.640028', // High Profile Level 4.0 (1080p30)
    'avc1.4d002a', // Main Profile Level 4.2
    'avc1.4d0028', // Main Profile Level 4.0
    'avc1.42E028', // Baseline Level 4.0
    'avc1.42001f', // Baseline Level 3.1
  ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) return codec;
    } catch {
      // try next
    }
  }
  return 'avc1.42E01E';
}

async function mixTtsOfflineBuffer(
  timings: Timings,
  baseOffsetSec: number,
  durationSec: number,
  ttsAudioMap?: TtsAudioMap
): Promise<AudioBuffer | null> {
  if (!ttsAudioMap || typeof OfflineAudioContext === 'undefined') return null;

  const jobs = timings.lines
    .map((line) => ({ line, entry: ttsAudioMap[line.id] }))
    .filter(
      (x): x is { line: Timings['lines'][number]; entry: NonNullable<TtsAudioMap[string]> } =>
        Boolean(x.entry?.audioUrl)
    );

  if (jobs.length === 0) return null;

  const sampleRate = 48000;
  const totalSamples = Math.max(sampleRate, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  let loadedAny = false;

  for (const { line, entry } of jobs) {
    const offset = line.start - baseOffsetSec;
    if (offset + entry.durationSec < 0 || offset > durationSec) continue;
    try {
      const resp = await fetch(entry.audioUrl);
      if (!resp.ok) continue;
      const decoded = await offline.decodeAudioData(await resp.arrayBuffer());
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      const startAt = Math.max(0, offset);
      const trimOffset = offset < 0 ? -offset : 0;
      src.start(startAt, trimOffset);
      loadedAny = true;
    } catch {
      // skip unreadable clip
    }
  }

  if (!loadedAny) return null;
  return offline.startRendering();
}

export interface FfmpegMp4ExportOptions extends Mp4ExportOptions {
  slug: string;
  format: string;
  crf?: number;
}

export async function checkFfmpegServerAvailable(): Promise<boolean> {
  try {
    const resp = await fetch('/api/export/ffmpeg/status');
    if (!resp.ok) return false;
    const data = (await resp.json()) as { available?: boolean };
    return Boolean(data.available);
  } catch {
    return false;
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể nén frame JPEG từ canvas.'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Streams rendered JPEG frames (~40x lighter than raw RGBA) to the backend FFmpeg service
 * (NVENC / libx264) and muxes all VieNeu-TTS clips at exact timeline timestamps (48kHz AAC, faststart).
 */
export async function exportFfmpegMp4(opts: FfmpegMp4ExportOptions): Promise<Blob> {
  const {
    canvas,
    width,
    height,
    fps,
    totalFrames,
    durationSec,
    timings,
    baseOffsetSec,
    ttsAudioMap,
    slug,
    format,
    crf = 20,
    signal,
    renderFrame,
    onProgress,
  } = opts;

  const encW = width % 2 === 0 ? width : width - 1;
  const encH = height % 2 === 0 ? height : height - 1;

  const startResp = await fetch('/api/export/ffmpeg/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      width: encW,
      height: encH,
      fps,
      totalFrames,
      slug,
      format,
      crf,
      inputFormat: 'mjpeg',
    }),
  });
  if (!startResp.ok) {
    const errJson = (await startResp.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error ?? `Không khởi tạo được phiên FFmpeg (HTTP ${startResp.status}).`);
  }
  const { jobId } = (await startResp.json()) as { jobId: string };

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
      }

      renderFrame(i);
      const jpegBlob = await canvasToJpegBlob(canvas, 0.92);
      const frameResp = await fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/frame`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        signal,
        body: jpegBlob,
      });
      if (!frameResp.ok) {
        const errJson = (await frameResp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `Lỗi gửi frame ${i + 1} sang FFmpeg.`);
      }

      if (i % 2 === 0 || i === totalFrames - 1) {
        onProgress?.(i + 1, totalFrames);
      }
    }

    const audioClips = timings.lines
      .map((line) => {
        const entry = ttsAudioMap?.[line.id];
        if (!entry?.audioUrl) return null;
        const offset = line.start - baseOffsetSec;
        if (offset + entry.durationSec < 0 || offset > durationSec) return null;
        return {
          audioUrl: entry.audioUrl,
          startSec: Math.max(0, offset),
          durationSec: entry.durationSec,
          trimStartSec: offset < 0 ? -offset : 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const finishResp = await fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/finish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ durationSec, audioClips }),
    });
    if (!finishResp.ok) {
      const errJson = (await finishResp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error ?? `Lỗi hoàn tất video FFmpeg (HTTP ${finishResp.status}).`);
    }
    const finished = (await finishResp.json()) as { ok: boolean; url: string; filename?: string };
    const mp4Resp = await fetch(finished.url, { signal });
    if (!mp4Resp.ok) {
      throw new Error('Không thể tải file MP4 vừa xuất từ FFmpeg.');
    }
    const blob = await mp4Resp.blob();
    // Immediately remove temp rendered MP4 from disk so tool doesn't accumulate rendered files
    if (finished.filename) {
      fetch(`/api/export/ffmpeg/file/${encodeURIComponent(finished.filename)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
    return blob;
  } catch (err) {
    fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }).catch(() => {});
    throw err;
  }
}

export async function exportSeekableMp4(opts: Mp4ExportOptions): Promise<Blob> {
  const {
    canvas,
    width,
    height,
    fps,
    totalFrames,
    durationSec,
    bitrate = 8_000_000,
    timings,
    baseOffsetSec,
    ttsAudioMap,
    signal,
    renderFrame,
    onProgress,
  } = opts;

  // Ensure even dimensions required by H.264
  const encW = width % 2 === 0 ? width : width - 1;
  const encH = height % 2 === 0 ? height : height - 1;

  // 1. Pre-mix all VieNeu-TTS audio offline (instant, exact timeline, zero realtime drift!)
  const mixedAudio = await mixTtsOfflineBuffer(timings, baseOffsetSec, durationSec, ttsAudioMap);
  const canEncodeAudio =
    Boolean(mixedAudio) &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioData !== 'undefined';

  let audioConfigSupported = false;
  if (canEncodeAudio && mixedAudio) {
    try {
      const sup = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: mixedAudio.sampleRate,
        bitrate: 192_000,
      });
      audioConfigSupported = Boolean(sup.supported);
    } catch {
      audioConfigSupported = false;
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: encW,
      height: encH,
    },
    ...(audioConfigSupported && mixedAudio
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: 2,
            sampleRate: mixedAudio.sampleRate,
          },
        }
      : {}),
    fastStart: 'in-memory', // places moov atom at file start -> instant seeking everywhere!
  });

  // 2. Encode Video deterministically frame-by-frame
  let videoErr: Error | null = null;
  const videoCodec = await pickSupportedVideoCodec(encW, encH, fps, bitrate);
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      videoErr = e instanceof Error ? e : new Error(String(e));
    },
  });

  videoEncoder.configure({
    codec: videoCodec,
    width: encW,
    height: encH,
    bitrate,
    framerate: fps,
    avc: { format: 'avc' },
  });

  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyFrameInterval = fps * 2; // keyframe every 2 seconds for instant scrubbing

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
      }
      if (videoErr) throw videoErr;

      renderFrame(i);

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      videoEncoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      // Backpressure so GPU/RAM never blows up on long 1080p renders
      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 8));
      }

      if (i % 2 === 0 || i === totalFrames - 1) {
        onProgress?.(i + 1, totalFrames);
        // Yield to UI event loop so progress bar stays responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await videoEncoder.flush();
    if (videoErr) throw videoErr;

    // 3. Encode pre-mixed Audio offline (perfect sync with video timestamps!)
    if (audioConfigSupported && mixedAudio) {
      let audioErr: Error | null = null;
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          audioErr = e instanceof Error ? e : new Error(String(e));
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: mixedAudio.sampleRate,
        bitrate: 192_000,
      });

      const left = mixedAudio.getChannelData(0);
      const right = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : left;
      const chunkSize = 1024;
      const totalSamples = mixedAudio.length;
      const sr = mixedAudio.sampleRate;

      for (let offset = 0; offset < totalSamples; offset += chunkSize) {
        if (signal?.aborted) {
          throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
        }
        if (audioErr) throw audioErr;

        const frames = Math.min(chunkSize, totalSamples - offset);
        const planar = new Float32Array(frames * 2);
        planar.set(left.subarray(offset, offset + frames), 0);
        planar.set(right.subarray(offset, offset + frames), frames);

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: sr,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: Math.round((offset / sr) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 32) {
          await new Promise((r) => setTimeout(r, 4));
        }
      }

      await audioEncoder.flush();
      audioEncoder.close();
      if (audioErr) throw audioErr;
    }

    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore
      }
    }
  }
}
