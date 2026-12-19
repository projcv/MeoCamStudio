import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import channelConfigJson from '../config/channel.config.json';
import studioConfigJson from '../config/studio.config.json';
import storytellingManifestJson from '../studio-core/src/packs/storytelling/manifest.json';
import sfxCatalogJson from '../studio-core/public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../studio-core/public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../voice-engine/profiles.json';
import { EPISODE_PRESETS } from '../episodes/presets';
import { parseAndValidateScript } from '../pipeline/scriptParser';
import { generateDeterministicTimings } from '../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../pipeline/planner';
import { runNineGateQa } from '../pipeline/qaEngine';
import { buildReleasePackage } from '../pipeline/packager';
import { StudioAudioEngine } from '../pipeline/audioPreview';
import {
  AudioCatalogSchema,
  ChannelConfigSchema,
  PackManifestSchema,
  StudioConfigSchema,
  type ShotPlan,
} from '../studio-core/src/schemas';
import {
  ALL_ACTIONS,
  ALL_CAMERA_INTENTS,
  type ActionType,
  type AspectMode,
  type CameraIntent,
  type QualityTier,
} from '../studio-core/src/tokens/tokens';
import { WORKSHOP } from '../studio-core/src/tokens/workshop';
import {
  exportCharacterSheetDataUrl,
  EXPRESSIONS_REGISTRY,
  HOST_DEFAULT_SPEC,
  resolveSpec,
} from '../studio-core/src/character';
import {
  StudioViewport3D,
  type ContactSheetStill,
  type LookDevSettings,
  type RenderTelemetry,
  type StudioViewportHandle,
} from './components/StudioViewport3D';
import { ScriptPlannerDrawer } from './components/ScriptPlannerDrawer';
import { QaContactSheetDrawer } from './components/QaContactSheetDrawer';
import { ExportPackageDrawer } from './components/ExportPackageDrawer';
import {
  CharacterCreatorDrawer,
  type CharacterPreviewState,
  type CharacterWorkshopLiveStats,
} from './components/CharacterCreatorDrawer';
import {
  SceneStudioDrawer,
  type SceneCameraLiveStatus,
  type ScenePreviewState,
} from './components/SceneStudioDrawer';
import { UI_SLOT_PRESETS } from './camera/presets';
import { getSceneSpecV3 } from './scene/specs';

type ActiveDrawer = 'none' | 'character' | 'scene' | 'script' | 'qa' | 'export';

const CHANNEL_CONFIG = ChannelConfigSchema.parse(channelConfigJson);
const STUDIO_CONFIG = StudioConfigSchema.parse(studioConfigJson);
const STORYTELLING_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);

function formatTimecode(frame: number, fps: number): string {
  const sec = frame / Math.max(1, fps);
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

export default function App() {
  const [selectedPresetSlug, setSelectedPresetSlug] = useState(EPISODE_PRESETS[1]?.slug ?? EPISODE_PRESETS[0]!.slug);
  const [scriptMarkdown, setScriptMarkdown] = useState(EPISODE_PRESETS[1]?.markdown ?? EPISODE_PRESETS[0]!.markdown);
  const [activeFormatKey, setActiveFormatKey] = useState<string>('full_16x9');
  const [qualityTier, setQualityTier] = useState<QualityTier>(STUDIO_CONFIG.defaultQualityTier);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [showSafeArea, setShowSafeArea] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);

  const [lookDev, setLookDev] = useState<LookDevSettings>({
    steppedTwos: true,
    lineBoil: true,
    fx2d: true,
    postFx: true,
  });

  const [characterPreview, setCharacterPreview] = useState<CharacterPreviewState>({
    spec: HOST_DEFAULT_SPEC,
    referenceArchetypeId: HOST_DEFAULT_SPEC.archetype,
    actionMode: 'idle',
    turnaroundYawDeg: 0,
    autoSweepActive: false,
    workshopMode: WORKSHOP.defaultMode,
    cameraPreset: 'full',
    showMobileFrame390: false,
    showScaleGrid: false,
    backdropHex: WORKSHOP.stage.backdrop,
    fitTrigger: 0,
  });
  const [characterLiveStats, setCharacterLiveStats] =
    useState<CharacterWorkshopLiveStats | null>(null);

  const [scenePreview, setScenePreview] = useState<ScenePreviewState>({
    sceneId: 'cafe_corner',
    timeOfDay: 'day',
    seed: 245,
    cameraPresetId: UI_SLOT_PRESETS[0]!.id,
    viewMode: 'Shot',
    activeMarkId: 'center',
    trackSubject: true,
    aspect: '16:9',
    showGridOverlay: true,
    scaleOverride: null,
    lensOverride: null,
    azimuthOffsetDeg: 0,
    elevationOffsetDeg: 0,
    actorInteraction: 'idle',
    selectedPropId: 'tea_cup',
    selectedSeatId: 'wooden_chair',
  });
  const [sceneCameraStatus, setSceneCameraStatus] = useState<SceneCameraLiveStatus | null>(null);

  const [overrideAction, setOverrideAction] = useState<ActionType | null>(null);
  const [overrideCamera, setOverrideCamera] = useState<CameraIntent | null>(null);
  const [lockedShotIds, setLockedShotIds] = useState<Record<string, boolean>>({});
  const [mutedApproved, setMutedApproved] = useState(false);

  const [contactStills, setContactStills] = useState<ContactSheetStill[]>([]);
  const [isCapturingSheet, setIsCapturingSheet] = useState(false);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<RenderTelemetry>({
    drawCalls: 0,
    triangles: 0,
    grounded: true,
    minFootY: 0,
    isSoftwareGl: false,
  });

  const viewportRef = useRef<StudioViewportHandle | null>(null);
  const audioRef = useRef<StudioAudioEngine | null>(null);
  const lastTriggeredSfxRef = useRef<string>('');

  useEffect(() => {
    const engine = new StudioAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const parseResult = useMemo(
    () =>
      parseAndValidateScript(
        scriptMarkdown,
        STORYTELLING_MANIFEST,
        voiceProfilesJson.supported_tags
      ),
    [scriptMarkdown]
  );

  const lastValidScriptRef = useRef(parseResult.script);
  if (parseResult.script) {
    lastValidScriptRef.current = parseResult.script;
  }
  const activeScript = parseResult.script ?? lastValidScriptRef.current!;

  const timings = useMemo(() => generateDeterministicTimings(activeScript), [activeScript]);

  const fullPlan = useMemo(() => {
    const built = buildFullShotPlan(activeScript, timings, STORYTELLING_MANIFEST);
    return {
      ...built,
      shots: built.shots.map((s) => ({
        ...s,
        locked: Boolean(lockedShotIds[s.shot_id]),
        muted_ok: mutedApproved ? true : s.muted_ok,
      })),
    };
  }, [activeScript, timings, lockedShotIds, mutedApproved]);

  const shortPlans = useMemo(
    () => buildShortShotPlans(activeScript, timings, STORYTELLING_MANIFEST),
    [activeScript, timings]
  );

  const activePlan: ShotPlan = useMemo(() => {
    if (activeFormatKey === 'full_16x9') return fullPlan;
    const found = shortPlans.find((sp) => `short_${sp.highlight_id}` === activeFormatKey);
    return found ?? fullPlan;
  }, [activeFormatKey, fullPlan, shortPlans]);

  const aspect: AspectMode = activePlan.format === 'short_9x16' ? '9x16' : '16x9';

  const qaResult = useMemo(
    () =>
      runNineGateQa(activeScript, timings, activePlan, {
        manifest: STORYTELLING_MANIFEST,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
      }),
    [activeScript, timings, activePlan]
  );

  const releasePackage = useMemo(
    () =>
      buildReleasePackage(
        activeScript,
        fullPlan,
        shortPlans,
        qaResult.report,
        CHANNEL_CONFIG,
        1
      ),
    [activeScript, fullPlan, shortPlans, qaResult.report]
  );

  const currentShot = useMemo(() => {
    for (const s of activePlan.shots) {
      if (currentFrame >= s.time.start_frame && currentFrame < s.time.end_frame) {
        return s;
      }
    }
    return activePlan.shots[activePlan.shots.length - 1] ?? activePlan.shots[0]!;
  }, [activePlan, currentFrame]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioEnabled) return;
    audio.setVoiceDucking(isPlaying);
    for (const cue of currentShot.sfx) {
      if (Math.abs(currentFrame - cue.at_frame) <= 2) {
        const key = `${currentShot.shot_id}:${cue.id}:${cue.at_frame}`;
        if (lastTriggeredSfxRef.current !== key) {
          lastTriggeredSfxRef.current = key;
          audio.triggerSfx(cue.id);
        }
      }
    }
  }, [currentFrame, currentShot, audioEnabled, isPlaying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'ArrowRight') {
        setIsPlaying(false);
        setCurrentFrame((f) => Math.min(activePlan.total_frames - 1, f + 2));
      } else if (e.code === 'ArrowLeft') {
        setIsPlaying(false);
        setCurrentFrame((f) => Math.max(0, f - 2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePlan.total_frames]);

  const handleSelectEpisode = (slug: string) => {
    const found = EPISODE_PRESETS.find((p) => p.slug === slug);
    if (!found) return;
    setSelectedPresetSlug(found.slug);
    setScriptMarkdown(found.markdown);
    setActiveFormatKey('full_16x9');
    setCurrentFrame(0);
    setIsPlaying(false);
    setContactStills([]);
    setThumbnailDataUrl(null);
  };

  const handleStepShot = (dir: -1 | 1) => {
    const idx = activePlan.shots.findIndex((s) => s.shot_id === currentShot.shot_id);
    const nextIdx = Math.max(0, Math.min(activePlan.shots.length - 1, idx + dir));
    const target = activePlan.shots[nextIdx];
    if (target) {
      setIsPlaying(false);
      setCurrentFrame(target.time.start_frame);
    }
  };

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    audioRef.current?.toggle(next);
  };

  const downloadDataUrl = useCallback((filename: string, dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, []);

  const downloadTextFile = useCallback((filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleExportStill = () => {
    const dataUrl = viewportRef.current?.captureCurrentStill();
    if (dataUrl) {
      const prefix =
        activeDrawer === 'character'
          ? `char_${characterPreview.spec.id}`
          : activeDrawer === 'scene'
            ? `scene_${scenePreview.sceneId}_${scenePreview.timeOfDay}`
            : `${activePlan.slug}_${currentShot.shot_id}_f${currentFrame}`;
      downloadDataUrl(`${prefix}.png`, dataUrl);
    }
  };

  const handleCaptureCharacterSheet = () => {
    const sheet = exportCharacterSheetDataUrl(characterPreview.spec);
    downloadDataUrl(
      `sheet_${characterPreview.spec.id}_${sheet.signature.slice(0, 8)}.png`,
      sheet.dataUrl
    );
  };

  const handleExportCharacterSpecJson = () => {
    const resolved = resolveSpec(characterPreview.spec);
    const payload = {
      specRevision: characterPreview.spec.specRevision,
      signature: resolved.specSignature,
      spec: resolved.spec,
      resolved,
    };
    downloadTextFile(
      `${characterPreview.spec.id}.character.json`,
      JSON.stringify(payload, null, 2)
    );
  };

  const handleGenerateContactSheet = () => {
    setIsPlaying(false);
    setIsCapturingSheet(true);
    requestAnimationFrame(() => {
      const stills = viewportRef.current?.captureContactSheet(activePlan) ?? [];
      setContactStills(stills);
      setIsCapturingSheet(false);
    });
  };

  const handleGenerateThumbnail = () => {
    setIsPlaying(false);
    const url = viewportRef.current?.captureThumbnail1280x720(
      activeScript.frontmatter.title,
      CHANNEL_CONFIG.channelName
    );
    if (url) {
      setThumbnailDataUrl(url);
    }
  };

  const handleFrameAdvance = useCallback((next: number) => {
    setCurrentFrame(next);
  }, []);

  const inspectorMode: 'stage' | 'character' | 'scene' =
    activeDrawer === 'character'
      ? 'character'
      : activeDrawer === 'scene'
        ? 'scene'
        : 'stage';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#141210] text-[#f5f2eb] overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract (Wordmark — 5 clean nav tabs — 1 primary CTA) */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-6 px-6 border-b border-white/10 bg-[#181512] z-40">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveDrawer('none')}
          className="font-display text-lg font-bold tracking-tight text-[#f5f2eb] whitespace-nowrap shrink-0 hover:text-[#ffd84a] transition-colors"
        >
          {CHANNEL_CONFIG.channelName}
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {(
            [
              ['none', 'Sân khấu'],
              ['character', 'Nhân vật'],
              ['scene', 'Bối cảnh'],
              ['script', 'Kịch bản'],
              ['qa', 'QA 21 cổng'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'character' || id === 'scene') setIsPlaying(false);
                setActiveDrawer(id === 'none' ? 'none' : activeDrawer === id ? 'none' : id);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeDrawer === id
                  ? 'text-[#ffd84a]'
                  : 'text-[#b8afa3] hover:text-[#f5f2eb]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setActiveDrawer(activeDrawer === 'export' ? 'none' : 'export')}
            className="px-4 py-2 text-xs font-semibold text-[#141210] bg-[#f97316] hover:bg-[#ea580c] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Đóng gói
          </button>
        </div>
      </header>

      {/* Main Unobstructed 3D Stage */}
      <main className="relative flex-1 min-h-0">
        {/* Quiet top-left metadata strip (no pills, no dots) */}
        <div className="pointer-events-none absolute top-4 left-5 z-20 flex flex-wrap items-center gap-2 text-xs text-[#d6cec2] bg-[#141210]/85 px-3 py-1.5 rounded-md border border-white/10 tabular-nums">
          {inspectorMode === 'stage' ? (
            <>
              <span className="font-mono font-semibold text-[#ffd84a]">{currentShot.shot_id}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>{currentShot.env}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>{currentShot.speaker}{currentShot.partner ? ` + ${currentShot.partner}` : ''}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>{overrideAction ?? currentShot.action}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span className="font-mono text-[#9c9286]">
                {telemetry.drawCalls} draw calls · {lookDev.steppedTwos ? 'On Twos' : 'Smooth'} ·{' '}
                {telemetry.grounded ? 'Bám sàn OK' : 'Lệch sàn'}
              </span>
            </>
          ) : inspectorMode === 'character' ? (
            <>
              <span className="font-mono font-semibold text-[#ffd84a]">
                {characterPreview.spec.name}
              </span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>
                {EXPRESSIONS_REGISTRY.getOrThrow(characterPreview.spec.expression).label} /{' '}
                {characterPreview.spec.viseme}
              </span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>Xoay {characterPreview.turnaroundYawDeg}°</span>
              {characterLiveStats && (
                <>
                  <span aria-hidden="true" className="text-[#787066]">
                    ·
                  </span>
                  <span className="font-mono text-[#a89f94]">
                    SIG {characterLiveStats.signature.slice(0, 8)} · {characterLiveStats.drawCalls} DC
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span className="font-semibold text-[#ffd84a]">
                {getSceneSpecV3(scenePreview.sceneId).titleVi}
              </span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>{scenePreview.timeOfDay}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>{scenePreview.viewMode}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span className="font-mono">{scenePreview.aspect}</span>
              <span aria-hidden="true" className="text-[#787066]">
                ·
              </span>
              <span>Seed #{scenePreview.seed}</span>
            </>
          )}
        </div>

        <StudioViewport3D
          ref={viewportRef}
          plan={activePlan}
          timings={timings}
          currentFrame={currentFrame}
          isPlaying={isPlaying}
          aspect={aspect}
          qualityTier={qualityTier}
          showSafeArea={showSafeArea}
          overrideAction={overrideAction}
          overrideCamera={overrideCamera}
          lookDev={lookDev}
          inspectorMode={inspectorMode}
          characterPreview={characterPreview}
          onChangeCharacterPreview={setCharacterPreview}
          onCharacterWorkshopStats={setCharacterLiveStats}
          scenePreview={scenePreview}
          onChangeScenePreview={setScenePreview}
          onSceneCameraStatus={setSceneCameraStatus}
          onFrameAdvance={handleFrameAdvance}
          onTelemetryUpdate={setTelemetry}
        />

        {/* Collapsible Bottom Control Dock (only in Stage mode so Character/Scene workshops stay clean) */}
        {inspectorMode === 'stage' && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-[1020px] transition-transform duration-200 ${
              dockCollapsed ? 'translate-y-[calc(100%-26px)] bottom-3' : 'bottom-4 translate-y-0'
            }`}
          >
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-[#b8afa3] hover:text-[#f5f2eb] bg-[#1a1714] border border-b-0 border-white/12 rounded-t-md transition-colors whitespace-nowrap"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Hiện điều khiển (H)
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Ẩn điều khiển (H)
                  </>
                )}
              </button>
            </div>

            <div className="bg-[#1a1714] border border-white/12 rounded-lg p-3.5 shadow-2xl space-y-2.5">
              {/* Row 1: Transport & Shot-Segmented Timeline */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepShot(-1)}
                    aria-label="Shot trước"
                    className="p-2 text-[#c2b9ad] hover:text-[#f5f2eb] hover:bg-white/5 rounded-md transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                    className="p-2 text-[#141210] bg-[#ffd84a] hover:bg-[#facc15] rounded-md transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepShot(1)}
                    aria-label="Shot tiếp theo"
                    className="p-2 text-[#c2b9ad] hover:text-[#f5f2eb] hover:bg-white/5 rounded-md transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 flex flex-col gap-1 min-w-0">
                  <div className="flex h-2.5 w-full rounded overflow-hidden bg-[#2b2621] gap-px">
                    {activePlan.shots.map((s) => {
                      const widthPct =
                        ((s.time.end_frame - s.time.start_frame) /
                          Math.max(1, activePlan.total_frames)) *
                        100;
                      const active = s.shot_id === currentShot.shot_id;
                      return (
                        <button
                          key={s.shot_id}
                          type="button"
                          title={`${s.shot_id} · ${s.env} · ${s.speaker}`}
                          onClick={() => {
                            setIsPlaying(false);
                            setCurrentFrame(s.time.start_frame);
                          }}
                          style={{ width: `${widthPct}%` }}
                          className={`h-full transition-colors ${
                            active ? 'bg-[#f97316]' : 'bg-[#463f38] hover:bg-[#665c52]'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, activePlan.total_frames - 1)}
                    value={currentFrame}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentFrame(Number(e.target.value));
                    }}
                    aria-label="Thanh thời gian khung hình"
                    className="w-full accent-[#ffd84a] h-1.5 cursor-pointer"
                  />
                </div>

                <div className="font-mono text-xs text-[#d6cec2] tabular-nums whitespace-nowrap shrink-0">
                  {formatTimecode(currentFrame, activePlan.fps)} /{' '}
                  {formatTimecode(activePlan.total_frames, activePlan.fps)}
                </div>
              </div>

              {/* Row 2: Episode, Format, Tier, Look-Dev A/B switches, Actions & Quick Still */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Chọn tập phim"
                    value={selectedPresetSlug}
                    onChange={(e) => handleSelectEpisode(e.target.value)}
                    className="bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#f97316]"
                  >
                    {EPISODE_PRESETS.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Chọn định dạng khung hình"
                    value={activeFormatKey}
                    onChange={(e) => {
                      setActiveFormatKey(e.target.value);
                      setCurrentFrame(0);
                      setIsPlaying(false);
                    }}
                    className="bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#f97316]"
                  >
                    <option value="full_16x9">FULL 16:9</option>
                    {shortPlans.map((sp, i) => (
                      <option key={sp.highlight_id ?? i} value={`short_${sp.highlight_id}`}>
                        Short {i + 1} (9:16)
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center p-0.5 bg-[#24201c] border border-white/10 rounded-md">
                    {(['low', 'mid', 'high'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setQualityTier(tier)}
                        className={`px-2 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                          qualityTier === tier
                            ? 'bg-[#f97316] text-[#141210] font-semibold'
                            : 'text-[#b8afa3] hover:text-[#f5f2eb]'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>

                  {/* Look-Dev 3D-2D Toon A/B Toggles */}
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['steppedTwos', 'Twos'],
                        ['lineBoil', 'Boil'],
                        ['fx2d', 'FX2D'],
                        ['postFx', 'Grain'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setLookDev((prev) => ({ ...prev, [k]: !prev[k] }))}
                        className={`px-2 py-1 rounded border text-[11px] transition-colors whitespace-nowrap ${
                          lookDev[k]
                            ? 'border-[#ffd84a]/60 text-[#ffd84a] bg-[#ffd84a]/10'
                            : 'border-white/10 text-[#8f857a] bg-[#24201c]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Thử hành động Actor3D"
                    value={overrideAction ?? ''}
                    onChange={(e) =>
                      setOverrideAction((e.target.value || null) as ActionType | null)
                    }
                    className="bg-[#24201c] text-[#d6cec2] border border-white/10 rounded-md px-2 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="">Hành động: Shot</option>
                    {ALL_ACTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Thử góc máy CameraRig3D"
                    value={overrideCamera ?? ''}
                    onChange={(e) =>
                      setOverrideCamera((e.target.value || null) as CameraIntent | null)
                    }
                    className="bg-[#24201c] text-[#d6cec2] border border-white/10 rounded-md px-2 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="">Góc máy: Shot</option>
                    {ALL_CAMERA_INTENTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  {aspect === '9x16' && (
                    <button
                      type="button"
                      onClick={() => setShowSafeArea((s) => !s)}
                      className={`px-2 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
                        showSafeArea
                          ? 'border-[#ffd84a]/60 text-[#ffd84a] bg-[#ffd84a]/10'
                          : 'border-white/10 text-[#9c9286] bg-[#24201c]'
                      }`}
                    >
                      An toàn
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleExportStill}
                    title="Chụp ảnh tĩnh khung hình hiện tại (PNG)"
                    className="p-1.5 rounded-md border border-white/10 text-[#d6cec2] bg-[#24201c] hover:text-[#ffd84a] transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    title="Bật/tắt âm thanh SFX & nhạc nền"
                    className={`p-1.5 rounded-md border transition-colors ${
                      audioEnabled
                        ? 'border-[#ffd84a]/60 text-[#ffd84a] bg-[#ffd84a]/10'
                        : 'border-white/10 text-[#9c9286] bg-[#24201c] hover:text-[#f5f2eb]'
                    }`}
                  >
                    {audioEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOverrideAction(null);
                      setOverrideCamera(null);
                      viewportRef.current?.resetOrbitOffset();
                    }}
                    title="Đặt lại góc máy về mặc định"
                    className="p-1.5 rounded-md border border-white/10 text-[#9c9286] bg-[#24201c] hover:text-[#f5f2eb] transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Studio Drawers */}
      {activeDrawer === 'character' && (
        <CharacterCreatorDrawer
          open={activeDrawer === 'character'}
          preview={characterPreview}
          liveStats={characterLiveStats}
          onChangePreview={setCharacterPreview}
          onExportSpecJson={handleExportCharacterSpecJson}
          onCaptureCharacterSheet={handleCaptureCharacterSheet}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'scene' && (
        <SceneStudioDrawer
          preview={scenePreview}
          liveStatus={sceneCameraStatus}
          onChangePreview={setScenePreview}
          onCaptureSceneStill={handleExportStill}
          onResetOrbit={() => viewportRef.current?.resetOrbitOffset()}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'script' && (
        <ScriptPlannerDrawer
          scriptMarkdown={scriptMarkdown}
          onChangeScript={setScriptMarkdown}
          onResetScript={() => handleSelectEpisode(selectedPresetSlug)}
          parsedScript={parseResult.script}
          issues={parseResult.issues}
          plan={activePlan}
          manifest={STORYTELLING_MANIFEST}
          qualityTier={qualityTier}
          currentShotId={currentShot.shot_id}
          onJumpToShot={(startFrame) => {
            setIsPlaying(false);
            setCurrentFrame(startFrame);
          }}
          onToggleLockShot={(shotId) =>
            setLockedShotIds((prev) => ({ ...prev, [shotId]: !prev[shotId] }))
          }
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'qa' && (
        <QaContactSheetDrawer
          report={qaResult.report}
          activeSceneId={scenePreview.sceneId}
          stills={contactStills}
          isCapturingSheet={isCapturingSheet}
          onGenerateContactSheet={handleGenerateContactSheet}
          onApproveMutedPreview={() => setMutedApproved(true)}
          onJumpToShotId={(shotId) => {
            const target = activePlan.shots.find((s) => s.shot_id === shotId);
            if (target) {
              setIsPlaying(false);
              setCurrentFrame(target.time.start_frame);
            }
          }}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'export' && (
        <ExportPackageDrawer
          pkg={releasePackage}
          qaReport={qaResult.report}
          thumbnailDataUrl={thumbnailDataUrl}
          onGenerateThumbnail={handleGenerateThumbnail}
          onDownloadTextFile={downloadTextFile}
          onDownloadDataUrl={downloadDataUrl}
          onClose={() => setActiveDrawer('none')}
        />
      )}
    </div>
  );
}
