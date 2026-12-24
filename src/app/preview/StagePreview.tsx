import React, { useEffect, useRef } from 'react';
import { createStage, type Stage } from '../../stage/createStage';
import { DEFAULT_CAPTION_STYLE } from '../../studio/karaokeCaption';
import type { PreviewPortProps } from './PreviewPort';

export const StagePreview: React.FC<PreviewPortProps> = ({
  plan,
  timings,
  ttsMap,
  workspace,
  aspect,
  quality,
  outputFps,
  frame,
  captionStyle = DEFAULT_CAPTION_STYLE,
  lookDev = { steppedTwos: true, lineBoil: true, fx2d: true, postFx: false },
  showSafeArea = false,
  showCaptions = true,
  onFrameRendered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<Stage | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !plan || !timings) return;

    const stage = createStage(canvas, {
      plan,
      timings,
      ttsMap,
      workspace,
      aspect,
      quality,
      outputFps,
      captionStyle,
      lookDev,
      showSafeArea,
      showCaptions,
    });
    stageRef.current = stage;
    let alive = true;

    void stage.ready().then(() => {
      if (!alive) return;
      const meta = stage.renderFrame(frame);
      if (onFrameRendered) {
        onFrameRendered({ frame: meta.frame, shotId: meta.shotId, sceneId: meta.sceneId });
      }
    });

    return () => {
      alive = false;
      stage.dispose();
      stageRef.current = null;
    };
  }, [plan, timings, aspect, quality, outputFps]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setOptions({
      ttsMap,
      workspace,
      captionStyle,
      lookDev,
      showSafeArea,
      showCaptions,
    });
    const meta = stage.renderFrame(frame);
    if (onFrameRendered) {
      onFrameRendered({ frame: meta.frame, shotId: meta.shotId, sceneId: meta.sceneId });
    }
  }, [frame, ttsMap, workspace, captionStyle, lookDev, showSafeArea, showCaptions]);

  const width = aspect === '9:16' ? 540 : 960;
  const height = aspect === '9:16' ? 960 : 540;

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="block max-h-full max-w-full rounded-lg border border-[var(--border)] bg-black shadow-sm"
    />
  );
};
