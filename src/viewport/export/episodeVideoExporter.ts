import {
  DEFAULT_CAPTION_STYLE,
  type CaptionStyleId,
} from '../../studio/karaokeCaption';
import {
  checkFfmpegServerAvailable,
  computeRecommendedBitrate,
  exportFfmpegMp4,
  exportSeekableMp4,
  isWebCodecsMp4Supported,
} from '../../studio/mp4Exporter';
import { compositeSceneTransition } from '../../studio/sceneTransition';
import {
  buildUnifiedTimelineIndex,
  sampleUnifiedTimeline,
} from '../../studio/unifiedTimeline';
import type { TtsAudioMap } from '../../studio/lipSync';
import type { AspectMode } from '../../../studio-core/src/tokens/tokens';
import type { ShotPlan, Timings } from '../../../studio-core/src/schemas';
import {
  findShotForFrame,
  type ContactSheetStill,
  type RenderEpisodeVideoOptions,
  type RenderedEpisodeVideo,
  type StudioViewportProps,
  type ViewportEngineHost,
} from '../types';
import { createVignetteBuffer, drawFrameOverlay2D } from '../overlay/compositeOverlay2D';

export function captureCurrentStillFromHost(
  eng: ViewportEngineHost,
  currentFrame: number
): string {
  eng.renderDeterministicFrame(currentFrame, undefined, undefined, true);
  const url = eng.renderer.domElement.toDataURL('image/png');
  eng.renderDeterministicFrame(currentFrame);
  return url;
}

export function captureContactSheetFromHost(
  eng: ViewportEngineHost,
  targetPlan: ShotPlan,
  restoreFrame: number
): ContactSheetStill[] {
  const prevW = eng.renderer.domElement.clientWidth || 960;
  const prevH = eng.renderer.domElement.clientHeight || 540;
  const thumbW = targetPlan.format === 'short_9x16' ? 270 : 390;
  const thumbH = targetPlan.format === 'short_9x16' ? 480 : 220;
  const targetAspect: AspectMode = targetPlan.format === 'short_9x16' ? '9x16' : '16x9';

  eng.camera.aspect = thumbW / thumbH;
  eng.camera.updateProjectionMatrix();
  eng.renderer.setSize(thumbW, thumbH, false);

  const stills: ContactSheetStill[] = [];
  for (const shot of targetPlan.shots) {
    const midFrame = Math.floor((shot.time.start_frame + shot.time.end_frame) / 2);
    eng.renderDeterministicFrame(midFrame, shot, targetAspect);
    const shotDataUrl = eng.renderer.domElement.toDataURL('image/jpeg', 0.86);
    stills.push({
      shotId: shot.shot_id,
      env: shot.env,
      cameraIntent: shot.camera_intent,
      action: shot.action,
      dataUrl: shotDataUrl,
    });
  }

  eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
  eng.camera.updateProjectionMatrix();
  eng.renderer.setSize(prevW, prevH, false);
  eng.renderDeterministicFrame(restoreFrame);
  return stills;
}

/**
 * [CHỈ XEM NHÁP / DRAFT PREVIEW ONLY]
 * Đường xuất dự phòng thời gian thực bằng MediaRecorder — máy yếu có thể rớt frame.
 * Xuất video chính thức (offline, đủ frame 24/30/60fps) luôn dùng FFmpeg/WebCodecs (`mp4Exporter.ts`).
 */
export async function exportEpisodeVideoFromHost(
  eng: ViewportEngineHost,
  props: StudioViewportProps,
  options: RenderEpisodeVideoOptions
): Promise<RenderedEpisodeVideo> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('[Chỉ xem nháp] Trình duyệt hiện tại không hỗ trợ MediaRecorder để ghi nháp WebM.');
  }

  const {
    plan: targetPlan,
    timings: targetTimings,
    includeCaptions = true,
    captionStyle: requestedCaptionStyle,
    fps: requestedFps,
    resolution = 'hd',
    channelWatermark,
    onProgress,
    signal,
  } = options;
  const effectiveCaptionStyle: CaptionStyleId = includeCaptions
    ? requestedCaptionStyle ?? props.captionStyle ?? DEFAULT_CAPTION_STYLE
    : 'none';

  const isPortrait = targetPlan.format === 'short_9x16';
  const targetAspect: AspectMode = isPortrait ? '9x16' : '16x9';
  const width = isPortrait
    ? resolution === 'hd'
      ? 1080
      : 540
    : resolution === 'hd'
      ? 1920
      : 854;
  const height = isPortrait
    ? resolution === 'hd'
      ? 1920
      : 960
    : resolution === 'hd'
      ? 1080
      : 480;
  const exportFps = Math.max(12, Math.min(60, requestedFps ?? 30));
  const isHighFps = exportFps > 30;
  const frameStep = Math.max(0.25, targetPlan.fps / exportFps);
  const totalSourceFrames = Math.max(1, targetPlan.total_frames);
  const recommendedBitrate = computeRecommendedBitrate(resolution, exportFps);
  const fpsFilenameTag = exportFps >= 50 ? `_${exportFps}fps` : '';

  const prevW = eng.renderer.domElement.clientWidth || 1280;
  const prevH = eng.renderer.domElement.clientHeight || 720;

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const ctx = compositeCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể khởi tạo canvas 2D để ghép video.');
  }

  const vignetteCanvas = createVignetteBuffer(width, height);

  const transitionOutgoingShotIds = new Set<string>();
  for (let si = 1; si < targetPlan.shots.length; si++) {
    const curShot = targetPlan.shots[si]!;
    const prevShot = targetPlan.shots[si - 1]!;
    const tType = curShot.transition;
    if (tType && tType !== 'cut') {
      transitionOutgoingShotIds.add(prevShot.shot_id);
    }
  }

  const unifiedTimeline = buildUnifiedTimelineIndex(targetPlan, targetTimings);
  const unifiedBaseOffsetSec = unifiedTimeline.baseOffsetSec;
  const baseOffsetFrames = Math.round(unifiedBaseOffsetSec * targetPlan.fps);

  eng.resetForExport();

  const outgoingCanvas = document.createElement('canvas');
  outgoingCanvas.width = width;
  outgoingCanvas.height = height;
  const outgoingCtx = outgoingCanvas.getContext('2d');

  const incomingCanvas = document.createElement('canvas');
  incomingCanvas.width = width;
  incomingCanvas.height = height;
  const incomingCtx = incomingCanvas.getContext('2d');

  const lastRenderedCanvas = document.createElement('canvas');
  lastRenderedCanvas.width = width;
  lastRenderedCanvas.height = height;
  const lastRenderedCtx = lastRenderedCanvas.getContext('2d');
  let lastRenderedShotId = '';
  let cachedOutgoingBoundaryKey = '';

  const activeTtsMapForRender = options.ttsAudioMap ?? props.ttsAudioMap;
  const drawCompositeFrame = (frame: number) => {
    const timelineSec = frame / Math.max(1, targetPlan.fps);
    const unifiedSample = sampleUnifiedTimeline(unifiedTimeline, targetPlan, timelineSec);
    const trans = unifiedSample.transition;
    const shot = unifiedSample.shot;
    const needsOutgoingSnapshot =
      Boolean(lastRenderedCtx) &&
      transitionOutgoingShotIds.has(shot.shot_id) &&
      frame >= shot.time.end_frame - 2;

    if (trans.active && trans.prevShot && outgoingCtx && incomingCtx) {
      if (cachedOutgoingBoundaryKey !== trans.boundaryKey) {
        outgoingCtx.clearRect(0, 0, width, height);
        if (lastRenderedCtx && lastRenderedShotId === trans.prevShot.shot_id) {
          outgoingCtx.drawImage(lastRenderedCanvas, 0, 0, width, height);
        } else {
          eng.renderDeterministicFrame(
            trans.prevShotHoldFrame,
            trans.prevShot,
            targetAspect,
            true,
            {
              plan: targetPlan,
              timings: targetTimings,
              ttsAudioMap: activeTtsMapForRender,
              qualityTier: 'high',
              highFpsSmooth: isHighFps,
            }
          );
          outgoingCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
          eng.resetForExport();
        }
        cachedOutgoingBoundaryKey = trans.boundaryKey;
      }

      eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
        plan: targetPlan,
        timings: targetTimings,
        ttsAudioMap: activeTtsMapForRender,
        qualityTier: 'high',
        highFpsSmooth: isHighFps,
      });
      incomingCtx.clearRect(0, 0, width, height);
      incomingCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
      if (needsOutgoingSnapshot && lastRenderedCtx) {
        lastRenderedCtx.clearRect(0, 0, width, height);
        lastRenderedCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
        lastRenderedShotId = shot.shot_id;
      }

      compositeSceneTransition(
        ctx,
        outgoingCanvas,
        incomingCanvas,
        width,
        height,
        trans.type,
        trans.progress
      );
    } else {
      eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
        plan: targetPlan,
        timings: targetTimings,
        ttsAudioMap: activeTtsMapForRender,
        qualityTier: 'high',
        highFpsSmooth: isHighFps,
      });

      if (needsOutgoingSnapshot && lastRenderedCtx) {
        lastRenderedCtx.clearRect(0, 0, width, height);
        lastRenderedCtx.drawImage(eng.renderer.domElement, 0, 0, width, height);
        lastRenderedShotId = shot.shot_id;
      }

      ctx.drawImage(eng.renderer.domElement, 0, 0, width, height);
    }

    drawFrameOverlay2D({
      ctx,
      width,
      height,
      isPortrait,
      plan: targetPlan,
      timings: targetTimings,
      shot,
      frame,
      absTimeSec: unifiedSample.absTimeSec,
      captionStyle: effectiveCaptionStyle,
      channelWatermark,
      vignetteCanvas,
    });
    return shot;
  };

  // Preferred path 1: Backend FFmpeg or WebCodecs frame-by-frame offline MP4
  const ffmpegReady = await checkFfmpegServerAvailable();
  if (ffmpegReady || isWebCodecsMp4Supported()) {
    const outFrames = Math.max(1, Math.ceil(targetPlan.total_sec * exportFps));
    const formatSuffix = isPortrait ? '9x16' : '16x9';

    try {
      eng.camera.aspect = width / height;
      eng.camera.updateProjectionMatrix();
      eng.renderer.setSize(width, height, false);

      const exportArgs = {
        canvas: compositeCanvas,
        width,
        height,
        fps: exportFps,
        totalFrames: outFrames,
        durationSec: targetPlan.total_sec,
        bitrate: recommendedBitrate,
        plan: targetPlan,
        timings: targetTimings,
        baseOffsetSec: unifiedBaseOffsetSec,
        ttsAudioMap: activeTtsMapForRender,
        signal,
        renderFrame: (outIdx: number) => {
          const srcFrame = Math.min(
            Math.max(0, totalSourceFrames - 0.0001),
            (outIdx / exportFps) * targetPlan.fps
          );
          drawCompositeFrame(srcFrame);
        },
        onProgress: (done: number, total: number) => {
          const srcFrame = Math.min(
            totalSourceFrames - 1,
            Math.floor((done / exportFps) * targetPlan.fps)
          );
          const shot = findShotForFrame(targetPlan, srcFrame);
          onProgress?.({
            frame: done,
            totalFrames: total,
            percent: Math.min(99, Math.round((done / total) * 100)),
            shotId: shot.shot_id,
            env: shot.env,
          });
        },
      };

      const blob = ffmpegReady
        ? await exportFfmpegMp4({
            ...exportArgs,
            slug: targetPlan.slug,
            format: formatSuffix,
            crf: resolution === 'hd' ? 19 : 24,
          })
        : await exportSeekableMp4(exportArgs);

      const url = URL.createObjectURL(blob);
      onProgress?.({
        frame: outFrames,
        totalFrames: outFrames,
        percent: 100,
        shotId: targetPlan.shots[targetPlan.shots.length - 1]?.shot_id ?? 'DONE',
        env: targetPlan.shots[targetPlan.shots.length - 1]?.env ?? '',
      });

      return {
        blob,
        url,
        mimeType: 'video/mp4',
        filename: `${targetPlan.slug}_${formatSuffix}${fpsFilenameTag}.mp4`,
        durationSec: targetPlan.total_sec,
        width,
        height,
        totalFrames: outFrames,
        fps: exportFps,
      };
    } finally {
      eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
      eng.camera.updateProjectionMatrix();
      eng.renderer.setSize(prevW, prevH, false);
      eng.renderDeterministicFrame(props.currentFrame);
    }
  }

  // Fallback path (will be removed in GĐ6 per R12 once server-side offline export is mandatory)
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
  const fileExt = mimeType.includes('mp4') ? 'mp4' : 'webm';

  const stream = compositeCanvas.captureStream(exportFps);
  let exportAudioCtx: AudioContext | null = null;
  const audioSources: AudioBufferSourceNode[] = [];
  let hasExportAudio = false;

  if (
    activeTtsMapForRender &&
    Object.keys(activeTtsMapForRender).length > 0 &&
    typeof AudioContext !== 'undefined'
  ) {
    try {
      exportAudioCtx = new AudioContext();
      const dest = exportAudioCtx.createMediaStreamDestination();
      const baseOffsetSec =
        isPortrait && targetPlan.shots[0]
          ? (targetTimings.lines.find((l) => l.id === targetPlan.shots[0]!.line_ids[0])?.start ?? 0)
          : 0;
      const loadJobs = targetTimings.lines
        .map((line) => ({ line, entry: activeTtsMapForRender[line.id] }))
        .filter(
          (x): x is { line: Timings['lines'][number]; entry: NonNullable<TtsAudioMap[string]> } =>
            Boolean(x.entry?.audioUrl)
        );

      for (const { line, entry } of loadJobs) {
        const offset = line.start - baseOffsetSec;
        if (offset + entry.durationSec < 0 || offset > targetPlan.total_sec) continue;
        const resp = await fetch(entry.audioUrl);
        if (!resp.ok) continue;
        const buf = await exportAudioCtx.decodeAudioData(await resp.arrayBuffer());
        const src = exportAudioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
        audioSources.push(src);
        const startAt = exportAudioCtx.currentTime + Math.max(0.02, offset);
        const trimOffset = offset < 0 ? -offset : 0;
        src.start(startAt, trimOffset);
        hasExportAudio = true;
      }
      if (hasExportAudio) {
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
    } catch {
      // Fall back to video-only stream if audio decode fails
    }
  }

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: recommendedBitrate,
  });

  const chunks: BlobPart[] = [];
  const recorderDone = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => reject(new Error('Lỗi ghi hình MediaRecorder khi xuất video.'));
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const frameIntervalMs = Math.max(12, Math.round(1000 / exportFps));
  let recordedCount = 0;

  try {
    eng.camera.aspect = width / height;
    eng.camera.updateProjectionMatrix();
    eng.renderer.setSize(width, height, false);
    recorder.start(250);

    for (let srcFloat = 0; srcFloat < totalSourceFrames; srcFloat += frameStep) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy quá trình sinh video.', 'AbortError');
      }
      const frame = Math.min(Math.max(0, totalSourceFrames - 0.0001), srcFloat);
      const shot = findShotForFrame(targetPlan, frame);
      const tStart = performance.now();

      eng.renderDeterministicFrame(frame, shot, targetAspect, true, {
        plan: targetPlan,
        timings: targetTimings,
        ttsAudioMap: activeTtsMapForRender,
        qualityTier: 'high',
        highFpsSmooth: isHighFps,
      });

      ctx.drawImage(eng.renderer.domElement, 0, 0, width, height);
      drawFrameOverlay2D({
        ctx,
        width,
        height,
        isPortrait,
        plan: targetPlan,
        timings: targetTimings,
        shot,
        frame,
        absTimeSec: (frame + baseOffsetFrames) / targetPlan.fps,
        captionStyle: effectiveCaptionStyle,
        channelWatermark,
        vignetteCanvas,
      });

      recordedCount += 1;
      onProgress?.({
        frame: frame + 1,
        totalFrames: totalSourceFrames,
        percent: Math.min(99, Math.round(((frame + 1) / totalSourceFrames) * 100)),
        shotId: shot.shot_id,
        env: shot.env,
      });

      const elapsed = performance.now() - tStart;
      const waitMs = Math.max(4, frameIntervalMs - elapsed);
      await new Promise<void>((r) => window.setTimeout(r, waitMs));
    }

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const blob = await recorderDone;
    const url = URL.createObjectURL(blob);
    const formatSuffix = isPortrait ? '9x16' : '16x9';
    onProgress?.({
      frame: totalSourceFrames,
      totalFrames: totalSourceFrames,
      percent: 100,
      shotId: targetPlan.shots[targetPlan.shots.length - 1]?.shot_id ?? 'DONE',
      env: targetPlan.shots[targetPlan.shots.length - 1]?.env ?? '',
    });

    return {
      blob,
      url,
      mimeType,
      filename: `${targetPlan.slug}_${formatSuffix}${fpsFilenameTag}.${fileExt}`,
      durationSec: targetPlan.total_sec,
      width,
      height,
      totalFrames: recordedCount,
      fps: exportFps,
    };
  } finally {
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore cleanup stop errors
      }
    }
    audioSources.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore already stopped
      }
    });
    if (exportAudioCtx) {
      void exportAudioCtx.close().catch(() => {});
    }
    stream.getTracks().forEach((t) => t.stop());
    eng.camera.aspect = Math.max(1, prevW) / Math.max(1, prevH);
    eng.camera.updateProjectionMatrix();
    eng.renderer.setSize(prevW, prevH, false);
    eng.renderDeterministicFrame(props.currentFrame);
  }
}
