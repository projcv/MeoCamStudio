import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Grid3X3, Maximize2, Smartphone } from 'lucide-react';
import {
  DEFAULT_CAPTION_STYLE,
  getActiveKaraokeDisplay,
  type CaptionStyleId,
} from '../studio/karaokeCaption';
import {
  evaluateStylizedPostState,
  getPaperGrainDataUrl,
} from '../../studio-core/src/engine/style/post';
import { TOKENS } from '../../studio-core/src/tokens/tokens';
import { ALL_WORKSHOP_PRESETS, WORKSHOP } from '../../studio-core/src/tokens/workshop';
import { StudioOrbitModeBar } from '../studio/StudioOrbit';
import {
  compileEpisodeTimeline,
  evaluateCompiledTimeline,
} from '../../studio-core/src/director';
import { createStageEngineHost } from '../viewport/director/StageEngineHost';
import {
  renderLiveDiagramOverlay,
  renderThumbnail1280x720,
} from '../viewport/overlay/compositeOverlay2D';
import {
  captureContactSheetFromHost,
  captureCurrentStillFromHost,
  exportEpisodeVideoFromHost,
} from '../viewport/export/episodeVideoExporter';
import type {
  StudioViewportHandle,
  StudioViewportProps,
  ViewportEngineHost,
  ViewportOrbitState,
} from '../viewport/types';

export type {
  ContactSheetStill,
  LookDevSettings,
  RenderEpisodeVideoOptions,
  RenderedEpisodeVideo,
  RenderTelemetry,
  StudioViewportHandle,
  StudioViewportProps,
  VideoRenderProgress,
} from '../viewport/types';

export const StudioViewport3D = forwardRef<StudioViewportHandle, StudioViewportProps>(
  function StudioViewport3D(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    const [contextLost, setContextLost] = useState(false);

    const orbitRef = useRef<ViewportOrbitState>({
      azimuth: 0,
      elevation: 0,
      zoom: 1,
      dragging: false,
      lastX: 0,
      lastY: 0,
    });

    const engineRef = useRef<ViewportEngineHost | null>(null);

    // Mount Three.js engine host ONCE and delegate deterministic rendering to StageEngineHost
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const host = createStageEngineHost({
        container,
        propsRef,
        orbitRef,
        onContextLostChange: setContextLost,
      });
      engineRef.current = host;

      return () => {
        host.dispose();
        engineRef.current = null;
      };
    }, []);

    // Trigger on-demand render whenever live parameters or 3D placed assets change
    useEffect(() => {
      if (!props.isPlaying || props.inspectorMode !== 'stage') {
        engineRef.current?.requestRender();
      }
    }, [
      props.currentFrame,
      props.aspect,
      props.qualityTier,
      props.overrideAction,
      props.overrideCamera,
      props.plan,
      props.isPlaying,
      props.lookDev,
      props.inspectorMode,
      props.characterPreview,
      props.scenePreview,
      props.placedAssets,
      props.assetById,
      props.selectedPlacedAssetId,
      props.projectGraphicStyle,
    ]);

    // Expose imperative capture & export handles delegated to viewport/export & viewport/overlay
    useImperativeHandle(ref, () => ({
      captureCurrentStill: () => {
        const eng = engineRef.current;
        if (!eng) return null;
        return captureCurrentStillFromHost(eng, propsRef.current.currentFrame);
      },

      captureThumbnail1280x720: (headline: string, channelName: string) => {
        const eng = engineRef.current;
        if (!eng) return null;
        return renderThumbnail1280x720(eng, propsRef.current, headline, channelName);
      },

      captureContactSheet: (targetPlan) => {
        const eng = engineRef.current;
        if (!eng) return [];
        return captureContactSheetFromHost(eng, targetPlan, propsRef.current.currentFrame);
      },

      renderEpisodeVideo: async (options) => {
        const eng = engineRef.current;
        if (!eng) {
          throw new Error('Khung render 3D chưa sẵn sàng.');
        }
        return exportEpisodeVideoFromHost(eng, propsRef.current, options);
      },

      resetOrbitOffset: () => {
        orbitRef.current.azimuth = 0;
        orbitRef.current.elevation = 0;
        orbitRef.current.zoom = 1;
        const eng = engineRef.current;
        if (eng) {
          eng.renderDeterministicFrame(propsRef.current.currentFrame);
        }
      },
    }));

    // Deterministic Paper Grain + Halation + Vignette post state
    const paperGrainUrl = useMemo(() => getPaperGrainDataUrl(), []);
    const postState = evaluateStylizedPostState(
      props.currentFrame,
      props.qualityTier,
      props.lookDev.postFx
    );

    const compiledTimeline = useMemo(
      () => compileEpisodeTimeline(props.plan, { aspect: props.aspect }),
      [props.plan, props.aspect]
    );

    const baseOffsetFrames =
      props.plan.format === 'short_9x16' && props.plan.shots[0]
        ? Math.round(
            (props.timings.lines.find((l) => l.id === props.plan.shots[0]!.line_ids[0])?.start ??
              0) * props.plan.fps
          )
        : 0;
    const liveCaptionStyle: CaptionStyleId = props.captionStyle ?? DEFAULT_CAPTION_STYLE;
    const liveAbsTimeSec = (props.currentFrame + baseOffsetFrames) / Math.max(1, props.plan.fps);
    const activeCaption =
      props.inspectorMode === 'stage' && liveCaptionStyle !== 'none'
        ? getActiveKaraokeDisplay(props.timings, liveAbsTimeSec, props.aspect === '9x16')
        : null;

    const diagramCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeStageShot = useMemo(() => {
      if (props.inspectorMode !== 'stage' || compiledTimeline.shots.length === 0) return null;
      return evaluateCompiledTimeline(compiledTimeline, props.currentFrame).shot;
    }, [props.inspectorMode, compiledTimeline, props.currentFrame]);

    useEffect(() => {
      const canvas = diagramCanvasRef.current;
      if (!canvas) return;

      const redraw = () => {
        renderLiveDiagramOverlay({
          canvas,
          inspectorMode: props.inspectorMode,
          plan: props.plan,
          activeStageShot,
          currentFrame: props.currentFrame,
          aspect: props.aspect,
        });
      };

      redraw();
      const ro = new ResizeObserver(redraw);
      ro.observe(canvas);
      return () => ro.disconnect();
    }, [
      props.inspectorMode,
      props.currentFrame,
      props.plan,
      props.aspect,
      activeStageShot,
    ]);

    const isPortraitFrame =
      (props.aspect === '9x16' && props.inspectorMode === 'stage') ||
      (props.inspectorMode === 'scene' && props.scenePreview.aspect === '9:16');
    const frameAspectClass = isPortraitFrame
      ? 'h-full aspect-[9/16] max-w-full'
      : 'w-full max-w-[1280px] aspect-[16/9] max-h-full';

    const sidePadding = props.inspectorMode !== 'stage' ? 'sm:pr-[410px]' : '';

    return (
      <div
        className={`relative w-full h-full flex items-center justify-center bg-[var(--ui-stage-backdrop)] overflow-hidden select-none transition-[padding,background-color] duration-200 ${sidePadding}`}
      >
        <div
          className={`relative ${frameAspectClass} bg-[#161b2e] overflow-hidden border border-[var(--ui-border-strong)] ui-panel-shadow`}
        >
          {/* Isolated WebGL Mount Container (renders 3D Stage, Characters, and interactive 3D Shared Assets) */}
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Live Explainer Diagram / Chart / Mechanism Overlay (1:1 synced with MP4 export) */}
          <canvas
            ref={diagramCanvasRef}
            className="pointer-events-none absolute inset-0 z-[9] w-full h-full"
          />

          {/* Deterministic Painterly Paper Grain Layer (disabled in pure Studio Workshop mode) */}
          {!(props.inspectorMode === 'character' && props.characterPreview.workshopMode === 'studio') &&
            postState.grainVisible &&
            paperGrainUrl && (
              <div
                className="pointer-events-none absolute inset-0 z-[5] mix-blend-overlay"
                style={{
                  opacity: postState.grainOpacity,
                  backgroundImage: `url(${paperGrainUrl})`,
                  backgroundRepeat: 'repeat',
                  backgroundPosition: `${postState.grainOffsetX}px ${postState.grainOffsetY}px`,
                }}
              />
            )}

          {/* Warm Halation Glow on High Tier + Subtle Painterly Vignette */}
          {!(props.inspectorMode === 'character' && props.characterPreview.workshopMode === 'studio') &&
            postState.vignetteOpacity > 0 && (
              <div
                className="pointer-events-none absolute inset-0 z-[6]"
                style={{
                  background: postState.halationVisible
                    ? `radial-gradient(circle at 50% 42%, rgba(255, 198, 128, 0.08) 0%, transparent 48%, rgba(12, 10, 14, ${postState.vignetteOpacity}) 100%)`
                    : `radial-gradient(circle at 50% 50%, transparent 56%, rgba(12, 10, 14, ${postState.vignetteOpacity}) 100%)`,
                }}
              />
            )}

          {/* 390px Mobile Portrait Framing Guide Overlay (Character Workshop only) */}
          {props.inspectorMode === 'character' && props.characterPreview.showMobileFrame390 && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="h-[92%] aspect-[9/16] border-2 border-dashed border-[#ffd84a]/85 rounded-sm relative shadow-[0_0_0_9999px_rgba(12,10,9,0.48)]">
                <span className="absolute top-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[#141210]/90 text-[10px] font-mono text-[#ffd84a] whitespace-nowrap rounded border border-[#ffd84a]/40">
                  Khung 390px (9:16)
                </span>
              </div>
            </div>
          )}

          {/* Scene V3 Composition Overlay: Rule of Thirds + 10% Safe Area + Eye-line band */}
          {props.inspectorMode === 'scene' && props.scenePreview.showGridOverlay && (
            <div className="pointer-events-none absolute inset-0 z-10">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/15" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/15" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/15" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/15" />
              <div className="absolute left-0 right-0 top-[28%] h-[12%] border-y border-dashed border-[#38bdf8]/35 bg-[#38bdf8]/5" />
              <div className="absolute inset-[10%] border border-dashed border-[#ffd84a]/50" />
              {props.scenePreview.aspect === '16:9' && (
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 aspect-[9/16] border-x border-dashed border-[#f97316]/45" />
              )}
            </div>
          )}

          {/* Scene V3 Floating Studio Orbit Bar */}
          {props.inspectorMode === 'scene' && props.onChangeScenePreview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
              <StudioOrbitModeBar
                mode={props.scenePreview.viewMode}
                onChange={(mode) => {
                  orbitRef.current.azimuth = 0;
                  orbitRef.current.elevation = 0;
                  orbitRef.current.zoom = 1;
                  props.onChangeScenePreview?.({ ...props.scenePreview, viewMode: mode });
                }}
              />
            </div>
          )}

          {/* Floating Character Workshop Toolbar */}
          {props.inspectorMode === 'character' && props.onChangeCharacterPreview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[96%] bg-[var(--ui-surface)]/95 backdrop-blur-sm border border-[var(--ui-border-strong)] rounded-lg px-2.5 py-2 ui-panel-shadow flex flex-wrap items-center justify-center gap-2 text-[11px]">
              <div className="flex items-center p-0.5 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md">
                {(
                  [
                    ['studio', 'Studio'],
                    ['context', 'Bối cảnh'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      props.onChangeCharacterPreview?.({
                        ...props.characterPreview,
                        workshopMode: m,
                      })
                    }
                    className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                      props.characterPreview.workshopMode === m
                        ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                        : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="w-px h-4 bg-[var(--ui-border)] hidden sm:block" />

              <div className="flex items-center flex-wrap gap-1">
                {ALL_WORKSHOP_PRESETS.map((preset) => {
                  const active = props.characterPreview.cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        props.onChangeCharacterPreview?.({
                          ...props.characterPreview,
                          cameraPreset: preset.id,
                        })
                      }
                      className={`px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-hover)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-4 bg-[var(--ui-border)] hidden sm:block" />

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    orbitRef.current.azimuth = 0;
                    orbitRef.current.elevation = 0;
                    orbitRef.current.zoom = 1;
                    props.onChangeCharacterPreview?.({
                      ...props.characterPreview,
                      fitTrigger: props.characterPreview.fitTrigger + 1,
                    });
                  }}
                  title="Tự căn gọn nhân vật vào khung hình (Fit)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-text)] hover:border-[var(--ui-highlight-border)] hover:text-[var(--ui-highlight)] transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  Fit
                </button>

                <button
                  type="button"
                  onClick={() =>
                    props.onChangeCharacterPreview?.({
                      ...props.characterPreview,
                      showMobileFrame390: !props.characterPreview.showMobileFrame390,
                    })
                  }
                  title="Bật/tắt khung kiểm tra di động 390px"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                    props.characterPreview.showMobileFrame390
                      ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                      : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  390px
                </button>

                {props.characterPreview.workshopMode === 'studio' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        props.onChangeCharacterPreview?.({
                          ...props.characterPreview,
                          showScaleGrid: !props.characterPreview.showScaleGrid,
                        })
                      }
                      title="Bật/tắt lưới tỷ lệ 1.0 CH, cửa 2.0m & bàn 0.75m"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border transition-colors whitespace-nowrap ${
                        props.characterPreview.showScaleGrid
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      <Grid3X3 className="w-3 h-3" />
                      Lưới tỷ lệ
                    </button>

                    <div className="flex items-center gap-1 pl-1">
                      {WORKSHOP.stage.backdropOptions.map((opt) => {
                        const active = props.characterPreview.backdropHex === opt.hex;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={`Màu nền: ${opt.label}`}
                            aria-label={`Màu nền ${opt.label}`}
                            onClick={() =>
                              props.onChangeCharacterPreview?.({
                                ...props.characterPreview,
                                backdropHex: opt.hex,
                              })
                            }
                            style={{ backgroundColor: opt.hex }}
                            className={`w-4 h-4 rounded-sm border transition-transform ${
                              active
                                ? 'border-[var(--ui-accent)] ring-1 ring-[var(--ui-accent)] scale-110'
                                : 'border-[var(--ui-border-strong)] hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* WebGL Context Lost Fallback */}
          {contextLost && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--ui-bg)] text-center p-6">
              <p className="font-display text-lg font-semibold text-[var(--ui-text)]">
                WebGL tạm gián đoạn
              </p>
              <p className="text-sm text-[var(--ui-text-muted)] mt-1">
                Đang chờ khôi phục ngữ cảnh đồ họa 3D.
              </p>
            </div>
          )}

          {/* 9:16 Shorts Safe Area Guide (bottom 20%, right 15%) */}
          {props.inspectorMode === 'stage' && props.showSafeArea && props.aspect === '9x16' && (
            <div className="pointer-events-none absolute inset-0 z-10">
              <div
                className="absolute bottom-0 left-0 right-0 bg-[#ef4444]/15 border-t border-dashed border-[#ef4444]/70 flex items-center justify-center"
                style={{ height: `${TOKENS.safeArea.short9x16.bottomRatio * 100}%` }}
              >
                <span className="text-[11px] font-mono text-[#fca5a5]">
                  Vùng giao diện Shorts (20% đáy)
                </span>
              </div>
              <div
                className="absolute top-0 bottom-0 right-0 bg-[#ef4444]/15 border-l border-dashed border-[#ef4444]/70 flex items-center justify-center"
                style={{ width: `${TOKENS.safeArea.short9x16.rightRatio * 100}%` }}
              >
                <span className="text-[10px] font-mono text-[#fca5a5] -rotate-90 whitespace-nowrap">
                  15% nút tương tác
                </span>
              </div>
            </div>
          )}

          {/* Live Karaoke Caption Overlay synced 1:1 with video export captionStyle */}
          {activeCaption && liveCaptionStyle !== 'none' && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-10 flex justify-center px-6"
              style={{
                top: `${
                  props.aspect === '9x16'
                    ? Math.min(TOKENS.caption.yRatio, 0.7) * 100
                    : TOKENS.caption.yRatio * 100
                }%`,
                paddingRight: props.aspect === '9x16' ? '14%' : undefined,
              }}
            >
              {liveCaptionStyle === 'tiktok_pill' ? (
                <div className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-4 py-2 rounded-xl bg-[#0b0e14]/75 border border-white/15 font-display font-extrabold tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => (
                    <span
                      key={`${activeCaption.lineId}-${item.globalIdx}`}
                      className={`inline-block transition-transform duration-75 ${
                        props.aspect === '9x16' ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                      } ${
                        item.isActive
                          ? 'px-2 py-0.5 rounded-lg bg-[#FFD84A] text-[#0B0E14]'
                          : item.isSpoken
                            ? 'text-white'
                            : 'text-white/70'
                      }`}
                      style={
                        item.isActive
                          ? undefined
                          : {
                              textShadow:
                                '-2px -2px 0 rgba(11,14,20,0.92), 2px -2px 0 rgba(11,14,20,0.92), -2px 2px 0 rgba(11,14,20,0.92), 2px 2px 0 rgba(11,14,20,0.92)',
                            }
                      }
                    >
                      {item.text}
                    </span>
                  ))}
                </div>
              ) : liveCaptionStyle === 'minimal_clean' ? (
                <div className="text-center font-display font-bold tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => (
                    <span
                      key={`${activeCaption.lineId}-${item.globalIdx}`}
                      className={`inline-block mx-1 ${
                        props.aspect === '9x16' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                      }`}
                      style={{
                        color: item.isActive ? '#FACC15' : '#F8FAFC',
                        textShadow:
                          '0 2px 10px rgba(0,0,0,0.88), -1px -1px 0 rgba(10,10,14,0.82), 1px -1px 0 rgba(10,10,14,0.82), -1px 1px 0 rgba(10,10,14,0.82), 1px 1px 0 rgba(10,10,14,0.82)',
                      }}
                    >
                      {item.text}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-center font-display font-black tracking-tight leading-snug max-w-[92%]">
                  {activeCaption.words.map((item) => {
                    const isHighlighted =
                      liveCaptionStyle === 'outline_progressive'
                        ? item.isActive || item.isSpoken
                        : item.isActive;
                    return (
                      <span
                        key={`${activeCaption.lineId}-${item.globalIdx}`}
                        className={`inline-block mx-1 transition-transform duration-75 ${
                          props.aspect === '9x16' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                        } ${item.isActive ? 'scale-105' : ''}`}
                        style={{
                          color: isHighlighted ? '#FFE135' : '#FFFFFF',
                          WebkitTextStroke: '3px #09090B',
                          paintOrder: 'stroke fill',
                          textShadow:
                            '-3px -3px 0 #09090B, 3px -3px 0 #09090B, -3px 3px 0 #09090B, 3px 3px 0 #09090B, 0 -3px 0 #09090B, 0 3px 0 #09090B, -3px 0 0 #09090B, 3px 0 0 #09090B, 0 5px 10px rgba(0,0,0,0.58)',
                        }}
                      >
                        {item.text}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
);
