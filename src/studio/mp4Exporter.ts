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
