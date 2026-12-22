import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { ShotPlan, Timings } from '../../studio-core/src/schemas';
import type { TtsAudioMap } from './lipSync';
import {
  AUDIO_SAMPLE_RATE,
  collectTtsClipTimings,
  decodeWavToStereoPcm,
  extractAudioTimelineFromPlan,
  mixThreeTrackMasterPcm,
  type StereoPcmBuffer,
  type VoiceClipPcm,
} from './audioMixer';
import {
  computeDiagramTingTimeSec,
  shouldRenderDiagramIn3D,
} from '../../studio-core/src/engine/props/ExplainerDiagram3D';
import { mixDiagramTingIntoStereo } from './diagramChimeAudio';

export interface Mp4ExportOptions {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
  bitrate?: number;
  plan?: ShotPlan;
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

export function computeRecommendedBitrate(
  resolution: 'hd' | 'preview',
  fps: number
): number {
  const safeFps = Math.max(12, Math.min(60, fps));
  if (resolution === 'hd') {
    if (safeFps >= 50) return 12_000_000;
    if (safeFps >= 28) return 8_000_000;
    return 6_500_000;
  }
  if (safeFps >= 50) return 4_000_000;
  return 2_500_000;
}

/**
 * Packs a list of JPEG frame buffers into a compact binary stream:
 * repeating [uint32_be length][frame bytes]. Zero base64 overhead.
 */
export function packJpegFramesBatch(frames: readonly Uint8Array[]): Uint8Array {
  let totalBytes = 0;
  for (const f of frames) totalBytes += 4 + f.byteLength;
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  let offset = 0;
  for (const f of frames) {
    view.setUint32(offset, f.byteLength, false);
    offset += 4;
    out.set(f, offset);
    offset += f.byteLength;
  }
  return out;
}

/**
 * Unpacks a binary batch produced by `packJpegFramesBatch`.
 */
export function unpackJpegFramesBatch(packed: Uint8Array): Uint8Array[] {
  const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  const frames: Uint8Array[] = [];
  let offset = 0;
  while (offset + 4 <= packed.byteLength) {
    const len = view.getUint32(offset, false);
    offset += 4;
    if (offset + len > packed.byteLength) {
      throw new Error('Dữ liệu batch JPEG bị cắt cụt.');
    }
    frames.push(packed.subarray(offset, offset + len));
    offset += len;
  }
  return frames;
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<string> {
  const candidates =
    fps >= 48
      ? [
          'avc1.640032', // High Profile Level 5.0 (1080p60+ high bitrate)
          'avc1.64002a', // High Profile Level 4.2 (1080p60 standard)
          'avc1.4d002a', // Main Profile Level 4.2 (1080p60)
          'avc1.640028', // High Profile Level 4.0
          'avc1.4d0028', // Main Profile Level 4.0
          'avc1.42E028', // Baseline Level 4.0
        ]
      : [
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
        hardwareAcceleration: 'prefer-hardware',
      });
      if (support.supported) return codec;
    } catch {
      // try next
    }
  }
  return 'avc1.42E01E';
}

async function decodeFetchedAudioToStereoPcm(
  arrayBuffer: ArrayBuffer,
  offlineCtx: OfflineAudioContext | null
): Promise<StereoPcmBuffer | null> {
  // Fast deterministic WAV decode first (zero browser decode drift)
  const wavDecoded = decodeWavToStereoPcm(new Uint8Array(arrayBuffer));
  if (wavDecoded && wavDecoded.left.length > 0) {
    return wavDecoded;
  }
  if (!offlineCtx) return null;
  try {
    const decoded = await offlineCtx.decodeAudioData(arrayBuffer.slice(0));
    const left = new Float32Array(decoded.getChannelData(0));
    const right =
      decoded.numberOfChannels > 1
        ? new Float32Array(decoded.getChannelData(1))
        : new Float32Array(left);
    return { sampleRate: decoded.sampleRate, left, right };
  } catch {
    return null;
  }
}

/**
 * Full 3-track offline master mix for WebCodecs MP4 export:
 *   - Track 1 (TTS Voice): normalized to ~-14 LUFS, honoring real `pause=<sec>` silence
 *   - Track 2 (SFX): all `sfx=` cues at exact timestamps (-8 dB vs voice), multi-SFX supported
 *   - Track 3 (BGM): looped per `@scene`, crossfaded on `@bgm` switch, auto-ducked (-11 dB, 220ms/320ms)
 */
async function mixThreeTrackOfflineForWebCodecs(
  plan: ShotPlan | undefined,
  timings: Timings,
  baseOffsetSec: number,
  durationSec: number,
  ttsAudioMap?: TtsAudioMap
): Promise<StereoPcmBuffer | null> {
  const ttsClips = collectTtsClipTimings(timings, baseOffsetSec, durationSec, ttsAudioMap);
  const { sfxCues, bgmSegments } = extractAudioTimelineFromPlan(plan, durationSec);

  if (ttsClips.length === 0 && sfxCues.length === 0 && bgmSegments.length === 0) {
    return null;
  }

  const offlineCtx =
    typeof OfflineAudioContext !== 'undefined'
      ? new OfflineAudioContext(2, AUDIO_SAMPLE_RATE, AUDIO_SAMPLE_RATE)
      : null;

  const voiceClips: VoiceClipPcm[] = [];
  for (const clip of ttsClips) {
    try {
      const resp = await fetch(clip.audioUrl);
      if (!resp.ok) continue;
      const pcm = await decodeFetchedAudioToStereoPcm(await resp.arrayBuffer(), offlineCtx);
      if (!pcm) continue;
      voiceClips.push({
        id: clip.id,
        startSec: clip.startSec,
        trimStartSec: clip.trimStartSec,
        durationSec: clip.durationSec,
        pcm,
      });
    } catch {
      // skip unreadable clip
    }
  }

  const diagramTingTimesSec: number[] = [];
  if (plan) {
    const fps = Math.max(1, plan.fps || 30);
    for (const s of plan.shots) {
      if (shouldRenderDiagramIn3D(s.diagram)) {
        const shotStartSec = s.time.start_frame / fps;
        const shotDurSec = Math.max(1, s.time.end_frame - s.time.start_frame) / fps;
        const t = shotStartSec + computeDiagramTingTimeSec(s.diagram!, shotDurSec);
        if (t >= 0 && t < durationSec) {
          diagramTingTimesSec.push(t);
        }
      }
    }
  }

  if (
    voiceClips.length === 0 &&
    sfxCues.length === 0 &&
    bgmSegments.length === 0 &&
    diagramTingTimesSec.length === 0
  ) {
    return null;
  }

  const mixed = mixThreeTrackMasterPcm({
    durationSec,
    sampleRate: AUDIO_SAMPLE_RATE,
    voiceClips,
    sfxCues,
    bgmSegments,
  });
  for (const tingSec of diagramTingTimesSec) {
    mixDiagramTingIntoStereo(
      mixed.master.left,
      mixed.master.right,
      AUDIO_SAMPLE_RATE,
      tingSec,
      0.22
    );
  }
  return mixed.master;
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
 * (NVENC / libx264) and muxes all 3 audio tracks (normalized -14 LUFS TTS voice + SFX cues +
 * looped/crossfaded/auto-ducked BGM) at exact timeline timestamps (48kHz AAC, faststart).
 */
export async function exportFfmpegMp4(opts: FfmpegMp4ExportOptions): Promise<Blob> {
  const {
    canvas,
    width,
    height,
    fps,
    totalFrames,
    durationSec,
    plan,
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

  const isHighFps = fps >= 48;
  const jpegQuality = isHighFps ? 0.90 : 0.92;
  const batchSize = isHighFps ? 8 : 4;
  let useBatchEndpoint = true;
  let pendingUpload: Promise<void> | null = null;
  let batchFrames: Uint8Array[] = [];

  const uploadBatch = async (framesToSend: Uint8Array[], lastFrameIndex: number): Promise<void> => {
    if (framesToSend.length === 0) return;
    if (useBatchEndpoint) {
      const packed = packJpegFramesBatch(framesToSend);
      const batchResp = await fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/frames-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        signal,
        body: packed as unknown as BodyInit,
      });
      if (batchResp.ok) {
        onProgress?.(lastFrameIndex + 1, totalFrames);
        return;
      }
      if (batchResp.status !== 404) {
        const errJson = (await batchResp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `Lỗi gửi batch frame tại khung ${lastFrameIndex + 1} sang FFmpeg.`);
      }
      // Graceful fallback if an older server only exposes /frame
      useBatchEndpoint = false;
    }

    for (let k = 0; k < framesToSend.length; k++) {
      const fBytes = framesToSend[k]!;
      const frameResp = await fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/frame`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        signal,
        body: fBytes as unknown as BodyInit,
      });
      if (!frameResp.ok) {
        const errJson = (await frameResp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `Lỗi gửi frame ${lastFrameIndex + 1} sang FFmpeg.`);
      }
    }
    onProgress?.(lastFrameIndex + 1, totalFrames);
  };

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
      }

      renderFrame(i);
      const jpegBlob = await canvasToJpegBlob(canvas, jpegQuality);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      batchFrames.push(jpegBytes);

      const isBatchReady = batchFrames.length >= batchSize || i === totalFrames - 1;
      if (isBatchReady) {
        // Pipeline: wait for previous batch HTTP upload to finish right before dispatching the next batch
        // so GPU rendering & JPEG compression overlap with server FFmpeg H.264 encoding!
        if (pendingUpload) {
          await pendingUpload;
          pendingUpload = null;
        }
        const toSend = batchFrames;
        batchFrames = [];
        pendingUpload = uploadBatch(toSend, i);
      }
    }

    if (pendingUpload) {
      await pendingUpload;
      pendingUpload = null;
    }

    const audioClips = collectTtsClipTimings(timings, baseOffsetSec, durationSec, ttsAudioMap).map(
      ({ audioUrl, startSec, durationSec: clipDur, trimStartSec }) => ({
        audioUrl,
        startSec,
        durationSec: clipDur,
        trimStartSec,
      })
    );
    const { sfxCues, bgmSegments } = extractAudioTimelineFromPlan(plan, durationSec);

    const finishResp = await fetch(`/api/export/ffmpeg/${encodeURIComponent(jobId)}/finish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ durationSec, audioClips, sfxCues, bgmSegments }),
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
    plan,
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

  // 1. Pre-mix all 3 audio tracks offline (TTS -14 LUFS + SFX -8 dB + BGM crossfade & -11 dB auto-ducking)
  const mixedAudio = await mixThreeTrackOfflineForWebCodecs(
    plan,
    timings,
    baseOffsetSec,
    durationSec,
    ttsAudioMap
  );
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
    hardwareAcceleration: 'prefer-hardware',
    avc: { format: 'avc' },
  });

  const isHighFps = fps >= 48;
  const keyFrameInterval = Math.max(24, Math.round(fps * 2)); // keyframe every 2 seconds for instant scrubbing
  const maxEncodeQueue = isHighFps ? 14 : 8;
  const uiYieldStride = Math.max(2, Math.round(fps / 12)); // ~12 UI progress updates/sec without stalling 60fps loops

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
      }
      if (videoErr) throw videoErr;

      renderFrame(i);

      // Drift-free exact microsecond timestamps (critical at 60fps where 1_000_000 / 60 = 16666.67us)
      const timestampUs = Math.round((i * 1_000_000) / fps);
      const nextTimestampUs = Math.round(((i + 1) * 1_000_000) / fps);
      const durationUs = Math.max(1, nextTimestampUs - timestampUs);

      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: durationUs,
      });

      videoEncoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      // Backpressure so GPU/RAM never blows up on long 1080p60 renders
      while (videoEncoder.encodeQueueSize > maxEncodeQueue) {
        await new Promise((r) => setTimeout(r, 4));
      }

      if (i % uiYieldStride === 0 || i === totalFrames - 1) {
        onProgress?.(i + 1, totalFrames);
        // Yield to UI event loop so progress bar stays responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await videoEncoder.flush();
    if (videoErr) throw videoErr;

    // 3. Encode pre-mixed 3-track Audio offline (perfect sync with video timestamps!)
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

      const left = mixedAudio.left;
      const right = mixedAudio.right;
      const chunkSize = 1024;
      const totalSamples = Math.min(left.length, right.length);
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
