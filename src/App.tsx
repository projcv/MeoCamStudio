import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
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
  type RenderedEpisodeVideo,
  type RenderTelemetry,
  type StudioViewportHandle,
  type VideoRenderProgress,
} from './components/StudioViewport3D';
import {
  ScriptPlannerDrawer,
  type ScriptVideoGenerationRequest,
} from './components/ScriptPlannerDrawer';
import { SceneAssetLayerBar } from './components/SceneAssetLayerBar';
import {
  createPlacedSceneAsset,
  mergeAssetCatalog,
  type PlacedSceneAsset,
  type StudioAsset,
} from './studio/assetLibrary';
import { QaContactSheetDrawer } from './components/QaContactSheetDrawer';
import { ExportPackageDrawer } from './components/ExportPackageDrawer';
import { VoiceStudioDrawer, type TtsStatus } from './components/VoiceStudioDrawer';
import { applyTtsDurationsToTimings, type TtsAudioMap, type TtsLineAudioEntry } from './studio/lipSync';
import {
  loadSavedCaptionStyle,
  saveCaptionStyle,
  type CaptionStyleId,
} from './studio/karaokeCaption';
import {
  autoAssignVoicesByGender,
  sortVoicesByPriority,
  type VoiceCatalogItem,
} from './studio/voiceAssigner';
import {
  CharacterCreatorDrawer,
  type CharacterPreviewState,
  type CharacterWorkshopLiveStats,
} from './components/CharacterCreatorDrawer';
import {
  SceneStudioDrawer,
  type SceneCameraLiveStatus,
  type SceneInteractionDemoId,
  type ScenePreviewState,
} from './components/SceneStudioDrawer';
import { ProjectManagerDrawer } from './components/ProjectManagerDrawer';
import {
  buildRuntimePackManifest,
  buildUnifiedProjectCatalog,
  createDefaultProjectWorkspace,
  deleteCustomCharacter,
  upsertCustomCharacter,
  type ProjectWorkspaceState,
} from './studio/projectRegistry';
import {
  buildAgentGuideData,
  buildAgentScriptPromptMarkdown,
  createAgentStarterScript,
} from './studio/agentScriptGuide';
import type { InteractivePropMeta } from '../studio-core/src/packs/storytelling/propCatalog';
import type { CharacterActionMode, CharacterWorkshopSpec } from '../studio-core/src/character';
import type { TimeOfDayV3 } from './scene/SceneSpec';
import { UI_SLOT_PRESETS } from './camera/presets';
import { getSceneSpecV3 } from './scene/specs';
import { useStudioTheme } from './studio/theme';

type ActiveDrawer = 'none' | 'project' | 'character' | 'scene' | 'script' | 'voice' | 'qa' | 'export';

const NAV_TABS: readonly { id: Exclude<ActiveDrawer, 'none' | 'qa' | 'export'>; label: string }[] = [
  { id: 'script', label: 'Kịch bản' },
  { id: 'voice', label: 'Lời thoại & TTS' },
  { id: 'character', label: 'Nhân vật' },
  { id: 'scene', label: 'Bối cảnh' },
  { id: 'project', label: 'Thư viện' },
];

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
  const { theme, toggleTheme } = useStudioTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedPresetSlug, setSelectedPresetSlug] = useState(EPISODE_PRESETS[1]?.slug ?? EPISODE_PRESETS[0]!.slug);
  const [scriptMarkdown, setScriptMarkdown] = useState(EPISODE_PRESETS[1]?.markdown ?? EPISODE_PRESETS[0]!.markdown);
  const [activeFormatKey, setActiveFormatKey] = useState<string>('full_9x16');
  const [qualityTier, setQualityTier] = useState<QualityTier>('high');
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('script');
  const [showSafeArea, setShowSafeArea] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);

  const [lookDev, setLookDev] = useState<LookDevSettings>({
    steppedTwos: true,
    lineBoil: true,
    fx2d: true,
    postFx: true,
    rigStyle: 'auto',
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

  const [projectWorkspace, setProjectWorkspace] = useState<ProjectWorkspaceState>(() =>
    createDefaultProjectWorkspace()
  );

  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState<VideoRenderProgress | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [renderedVideo, setRenderedVideo] = useState<RenderedEpisodeVideo | null>(null);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleId>(() => loadSavedCaptionStyle());

  const handleChangeCaptionStyle = useCallback((next: CaptionStyleId) => {
    setCaptionStyle(next);
    saveCaptionStyle(next);
  }, []);

  const [layerBarOpen, setLayerBarOpen] = useState(false);
  const [selectedPlacedAssetId, setSelectedPlacedAssetId] = useState<string | null>(null);
  const [clipboardPlacedAsset, setClipboardPlacedAsset] = useState<PlacedSceneAsset | null>(null);

  const viewportRef = useRef<StudioViewportHandle | null>(null);
  const audioRef = useRef<StudioAudioEngine | null>(null);
  const lastTriggeredSfxRef = useRef<string>('');
  const videoAbortRef = useRef<AbortController | null>(null);
  const renderedVideoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      videoAbortRef.current?.abort();
      if (renderedVideoUrlRef.current) {
        URL.revokeObjectURL(renderedVideoUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const engine = new StudioAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const runtimeManifest = useMemo(
    () => buildRuntimePackManifest(STORYTELLING_MANIFEST, projectWorkspace),
    [projectWorkspace]
  );

  const agentGuide = useMemo(
    () =>
      buildAgentGuideData({
        workspace: projectWorkspace,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
        voiceProfiles: voiceProfilesJson,
      }),
    [projectWorkspace]
  );

  const agentPromptMarkdown9x16 = useMemo(
    () =>
      buildAgentScriptPromptMarkdown({
        workspace: projectWorkspace,
        manifest: runtimeManifest,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
        voiceProfiles: voiceProfilesJson,
        targetFormat: '9x16',
      }),
    [projectWorkspace, runtimeManifest]
  );

  const agentPromptMarkdown16x9 = useMemo(
    () =>
      buildAgentScriptPromptMarkdown({
        workspace: projectWorkspace,
        manifest: runtimeManifest,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
        voiceProfiles: voiceProfilesJson,
        targetFormat: '16x9',
      }),
    [projectWorkspace, runtimeManifest]
  );

  const sharedAssetById = useMemo(() => {
    const merged = mergeAssetCatalog(projectWorkspace.customAssets);
    return new Map<string, StudioAsset>(merged.map((a) => [a.assetId, a]));
  }, [projectWorkspace.customAssets]);

  const scriptValidationOptions = useMemo(
    () => ({
      knownObjectIds: new Set<string>(sharedAssetById.keys()),
      knownObjectAnims: new Map<string, readonly string[]>(
        Array.from(sharedAssetById.entries()).map(([id, asset]) => [id, asset.animationList])
      ),
      knownCharIds: new Set<string>(agentGuide.characters.map((c) => c.id)),
      knownSfxIds: new Set<string>(SFX_CATALOG.items.map((s) => s.id)),
      knownBgmIds: new Set<string>(BGM_CATALOG.items.map((b) => b.id)),
    }),
    [sharedAssetById, agentGuide.characters]
  );

  const parseResult = useMemo(
    () =>
      parseAndValidateScript(
        scriptMarkdown,
        runtimeManifest,
        voiceProfilesJson.supported_tags,
        scriptValidationOptions
      ),
    [scriptMarkdown, runtimeManifest, scriptValidationOptions]
  );

  const lastValidScriptRef = useRef(parseResult.script);
  if (parseResult.script) {
    lastValidScriptRef.current = parseResult.script;
  }
  const activeScript = parseResult.script ?? lastValidScriptRef.current!;

  const [ttsAudioMap, setTtsAudioMap] = useState<TtsAudioMap>({});
  const [ttsVoices, setTtsVoices] = useState<VoiceCatalogItem[]>([]);
  const [ttsStatus, setTtsStatus] = useState<TtsStatus | null>(null);
  const [ttsLoadingVoices, setTtsLoadingVoices] = useState<boolean>(true);
  const [ttsVoicesError, setTtsVoicesError] = useState<string | null>(null);
  const [ttsDefaultVoice, setTtsDefaultVoice] = useState<string>('Hải Đăng');
  const [speakerVoices, setSpeakerVoices] = useState<Record<string, string>>({});
  const [manualVoiceSpeakers, setManualVoiceSpeakers] = useState<Record<string, boolean>>({});

  const loadTtsVoices = useCallback(async () => {
    setTtsLoadingVoices(true);
    setTtsVoicesError(null);
    try {
      const resp = await fetch('/api/tts/voices');
      const data = (await resp.json()) as {
        voices?: VoiceCatalogItem[];
        status?: TtsStatus;
        default_voice?: string;
      };
      const list = sortVoicesByPriority(Array.isArray(data.voices) ? data.voices : []);
      setTtsVoices(list);
      if (data.status) setTtsStatus(data.status);
      if (data.default_voice) setTtsDefaultVoice(String(data.default_voice));
    } catch (err) {
      setTtsVoicesError(`Không tải được danh sách giọng VieNeu-TTS: ${String(err)}`);
    } finally {
      setTtsLoadingVoices(false);
    }
  }, []);

  useEffect(() => {
    void loadTtsVoices();
  }, [loadTtsVoices]);

  const activeScriptSpeakers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const line of activeScript.lines) {
      if (line.speaker && !seen.has(line.speaker)) {
        seen.add(line.speaker);
        list.push(line.speaker);
      }
    }
    return list;
  }, [activeScript.lines]);

  // Auto-assign voices for newly detected script speakers while preserving user overrides
  useEffect(() => {
    if (ttsVoices.length === 0 || activeScriptSpeakers.length === 0) return;
    setSpeakerVoices((prev) => {
      const missing = activeScriptSpeakers.filter((spk) => !prev[spk]);
      if (missing.length === 0) return prev;
      const assigned = autoAssignVoicesByGender(activeScriptSpeakers, ttsVoices, false);
      const next = { ...prev };
      for (const spk of missing) {
        if (assigned[spk]) next[spk] = assigned[spk];
      }
      return next;
    });
  }, [ttsVoices, activeScriptSpeakers]);

  const invalidateAudioForSpeakers = useCallback(
    (speakerToVoice: Record<string, string>) => {
      const lineSpeakerById = new Map(activeScript.lines.map((l) => [l.id, l.speaker]));
      setTtsAudioMap((prev) => {
        const entries = Object.entries(prev);
        if (entries.length === 0) return prev;
        let changed = false;
        const next: TtsAudioMap = {};
        for (const [id, entry] of entries) {
          const spk = lineSpeakerById.get(id);
          const expectedVoice = spk ? speakerToVoice[spk] : undefined;
          if (expectedVoice && entry.voice !== expectedVoice) {
            changed = true;
          } else {
            next[id] = entry;
          }
        }
        return changed ? next : prev;
      });
    },
    [activeScript.lines]
  );

  const handleChangeSpeakerVoice = useCallback(
    (speakerId: string, voiceId: string) => {
      setSpeakerVoices((prev) => ({ ...prev, [speakerId]: voiceId }));
      setManualVoiceSpeakers((prev) => ({ ...prev, [speakerId]: true }));
      invalidateAudioForSpeakers({ [speakerId]: voiceId });
    },
    [invalidateAudioForSpeakers]
  );

  const handleRandomizeSpeakerVoices = useCallback(() => {
    if (ttsVoices.length === 0 || activeScriptSpeakers.length === 0) return;
    const assigned = autoAssignVoicesByGender(activeScriptSpeakers, ttsVoices, true);
    setSpeakerVoices((prev) => ({ ...prev, ...assigned }));
    setManualVoiceSpeakers({});
    invalidateAudioForSpeakers(assigned);
  }, [ttsVoices, activeScriptSpeakers, invalidateAudioForSpeakers]);

  const handleResetAutoSpeakerVoices = useCallback(() => {
    if (ttsVoices.length === 0 || activeScriptSpeakers.length === 0) return;
    const assigned = autoAssignVoicesByGender(activeScriptSpeakers, ttsVoices, false);
    setSpeakerVoices((prev) => ({ ...prev, ...assigned }));
    setManualVoiceSpeakers({});
    invalidateAudioForSpeakers(assigned);
  }, [ttsVoices, activeScriptSpeakers, invalidateAudioForSpeakers]);

  const handleSwapScriptCharacter = useCallback(
    (oldId: string, newId: string) => {
      if (!oldId || !newId || oldId === newId) return;
      const escaped = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      setScriptMarkdown((prev) =>
        prev.replace(/\{#[^}]+\}/g, (metaBlock) => {
          let updated = metaBlock.replace(
            new RegExp(`\\b(speaker|partner)=${escaped}(?=[\\s}])`, 'g'),
            `$1=${newId}`
          );
          updated = updated.replace(/\bextras=([^\s}]+)/g, (_m, rawList: string) => {
            const parts = rawList.split(',').map((p) => (p === oldId ? newId : p));
            return `extras=${parts.join(',')}`;
          });
          return updated;
        })
      );
      setSpeakerVoices((prev) => {
        if (!prev[oldId] || prev[newId]) return prev;
        return { ...prev, [newId]: prev[oldId] };
      });
    },
    []
  );

  // Reset cached TTS audio whenever the user switches to a different script slug
  const activeSlug = activeScript.frontmatter.slug;
  useEffect(() => {
    setTtsAudioMap((prev) => {
      const entries = Object.entries(prev);
      if (entries.length === 0) return prev;
      const lineTextById = new Map(activeScript.lines.map((l) => [l.id, l.displayText]));
      let changed = false;
      const next: TtsAudioMap = {};
      for (const [id, entry] of entries) {
        const expectedText = lineTextById.get(id);
        if (
          expectedText !== undefined &&
          entry.scriptSlug === activeSlug &&
          entry.text === expectedText
        ) {
          next[id] = entry;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeSlug, activeScript.lines]);
  const lineMetaForTts = useMemo(() => {
    const meta: Record<string, { speaker?: string; shotBreakBefore?: boolean; pauseSec?: number }> = {};
    let prevScene: string | undefined;
    let prevCam: string | undefined;
    for (let i = 0; i < activeScript.lines.length; i++) {
      const l = activeScript.lines[i]!;
      const shotBreakBefore =
        i > 0 &&
        ((Boolean(l.scene) && l.scene !== prevScene) ||
          (Boolean(l.camera_intent) && l.camera_intent !== prevCam));
      meta[l.id] = { speaker: l.speaker, shotBreakBefore, pauseSec: l.pause_sec };
      if (l.scene) prevScene = l.scene;
      if (l.camera_intent) prevCam = l.camera_intent;
    }
    return meta;
  }, [activeScript]);
  const timings = useMemo(
    () =>
      applyTtsDurationsToTimings(generateDeterministicTimings(activeScript), ttsAudioMap, {
        lineMeta: lineMetaForTts,
      }),
    [activeScript, ttsAudioMap, lineMetaForTts]
  );

  const fullPlan = useMemo(() => {
    const built = buildFullShotPlan(activeScript, timings, runtimeManifest);
    return {
      ...built,
      shots: built.shots.map((s) => ({
        ...s,
        locked: Boolean(lockedShotIds[s.shot_id]),
        muted_ok: mutedApproved ? true : s.muted_ok,
      })),
    };
  }, [activeScript, timings, runtimeManifest, lockedShotIds, mutedApproved]);

  const activeEpisodePlacedAssets = useMemo(() => {
    const slug = activeScript.frontmatter.slug;
    return projectWorkspace.sceneAssets.filter(
      (p) => p.episodeSlug === slug || p.episodeSlug === '*'
    );
  }, [projectWorkspace.sceneAssets, activeScript.frontmatter.slug]);

  const handleAddAssetToScene = useCallback(
    (asset: StudioAsset) => {
      const slug = activeScript.frontmatter.slug;
      const existingInEpisode = projectWorkspace.sceneAssets.filter(
        (p) => p.episodeSlug === slug || p.episodeSlug === '*'
      );
      const maxZ = projectWorkspace.sceneAssets.reduce((m, p) => Math.max(m, p.zIndex), 9);
      const basePlaced = createPlacedSceneAsset(
        asset,
        slug,
        Math.max(24, fullPlan.total_frames),
        maxZ + 1
      );
      const slots: ReadonlyArray<readonly [number, number]> = [
        [0.95, 0.45],
        [-0.95, 0.45],
        [1.55, -0.35],
        [-1.45, -0.35],
        [0.65, 1.15],
        [-0.65, 1.15],
      ];
      const slot = slots[existingInEpisode.length % slots.length]!;
      const placed: PlacedSceneAsset = {
        ...basePlaced,
        worldX: slot[0],
        worldZ: slot[1],
      };
      setProjectWorkspace((prev) => ({
        ...prev,
        sceneAssets: [...prev.sceneAssets, placed],
      }));
      setSelectedPlacedAssetId(placed.instanceId);
      setLayerBarOpen(true);
      setActiveDrawer('none');
    },
    [activeScript.frontmatter.slug, fullPlan.total_frames, projectWorkspace.sceneAssets]
  );

  const handleUpdatePlacedAsset = useCallback((next: PlacedSceneAsset) => {
    setProjectWorkspace((prev) => ({
      ...prev,
      sceneAssets: prev.sceneAssets.map((p) => (p.instanceId === next.instanceId ? next : p)),
    }));
  }, []);

  const handleDeletePlacedAsset = useCallback((instanceId: string) => {
    setProjectWorkspace((prev) => ({
      ...prev,
      sceneAssets: prev.sceneAssets.filter((p) => p.instanceId !== instanceId),
    }));
    setSelectedPlacedAssetId((cur) => (cur === instanceId ? null : cur));
  }, []);

  const handleDuplicatePlacedAsset = useCallback((placed: PlacedSceneAsset) => {
    const copy: PlacedSceneAsset = {
      ...placed,
      instanceId: `inst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${placed.name} (Sao)`,
      x: Math.min(92, placed.x + 5),
      y: Math.min(90, placed.y + 4),
      worldX: Number(Math.min(3.5, (placed.worldX ?? 0.95) + 0.55).toFixed(2)),
      worldZ: Number(Math.min(3.5, (placed.worldZ ?? 0.45) + 0.25).toFixed(2)),
      zIndex: placed.zIndex + 1,
      characterInteraction: 'none',
      keyframes: placed.keyframes.map((k) => ({ ...k })),
    };
    setProjectWorkspace((prev) => ({
      ...prev,
      sceneAssets: [...prev.sceneAssets, copy],
    }));
    setSelectedPlacedAssetId(copy.instanceId);
  }, []);

  const handleCopyPlacedAsset = useCallback((placed: PlacedSceneAsset) => {
    setClipboardPlacedAsset({ ...placed, keyframes: placed.keyframes.map((k) => ({ ...k })) });
  }, []);

  const handlePastePlacedAsset = useCallback(() => {
    if (!clipboardPlacedAsset) return;
    const slug = activeScript.frontmatter.slug;
    const pasted: PlacedSceneAsset = {
      ...clipboardPlacedAsset,
      instanceId: `inst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      episodeSlug: slug,
      x: Math.min(92, clipboardPlacedAsset.x + 4),
      y: Math.min(90, clipboardPlacedAsset.y + 3),
      worldX: Number(Math.min(3.5, (clipboardPlacedAsset.worldX ?? 0.95) + 0.45).toFixed(2)),
      worldZ: Number(Math.min(3.5, (clipboardPlacedAsset.worldZ ?? 0.45) + 0.2).toFixed(2)),
      zIndex: clipboardPlacedAsset.zIndex + 1,
      keyframes: clipboardPlacedAsset.keyframes.map((k) => ({ ...k })),
    };
    setProjectWorkspace((prev) => ({
      ...prev,
      sceneAssets: [...prev.sceneAssets, pasted],
    }));
    setSelectedPlacedAssetId(pasted.instanceId);
  }, [clipboardPlacedAsset, activeScript.frontmatter.slug]);

  const shortPlans = useMemo(
    () => buildShortShotPlans(activeScript, timings, runtimeManifest),
    [activeScript, timings, runtimeManifest]
  );

  const activePlan: ShotPlan = useMemo(() => {
    if (activeFormatKey === 'full_9x16') {
      return { ...fullPlan, format: 'short_9x16' as const };
    }
    if (activeFormatKey === 'full_16x9') return fullPlan;
    const found = shortPlans.find((sp) => `short_${sp.highlight_id}` === activeFormatKey);
    return found ?? { ...fullPlan, format: 'short_9x16' as const };
  }, [activeFormatKey, fullPlan, shortPlans]);

  const aspect: AspectMode = activePlan.format === 'short_9x16' ? '9x16' : '16x9';

  const qaResult = useMemo(
    () =>
      runNineGateQa(activeScript, timings, activePlan, {
        manifest: runtimeManifest,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
      }),
    [activeScript, timings, activePlan, runtimeManifest]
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

  const projectCatalog = useMemo(
    () =>
      buildUnifiedProjectCatalog({
        workspace: projectWorkspace,
        sfxCatalog: SFX_CATALOG,
        bgmCatalog: BGM_CATALOG,
        voiceProfiles: voiceProfilesJson,
        episodes: EPISODE_PRESETS,
      }),
    [projectWorkspace]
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
    audio.setBgmTrack(currentShot.bgm ?? activeScript.frontmatter.bgm);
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
  }, [currentFrame, currentShot, activeScript.frontmatter.bgm, audioEnabled, isPlaying]);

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
    setActiveFormatKey('full_9x16');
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

  const handleCancelRenderVideo = useCallback(() => {
    videoAbortRef.current?.abort();
  }, []);

  const handleStartRenderVideo = useCallback(
    async (req: ScriptVideoGenerationRequest) => {
      const handle = viewportRef.current;
      if (!handle) {
        setVideoError('Sân khấu 3D chưa khởi tạo xong để kết xuất video.');
        return;
      }

      const targetPlan =
        req.planKey === 'full_9x16'
          ? { ...fullPlan, format: 'short_9x16' as const }
          : req.planKey === 'full_16x9'
            ? fullPlan
            : shortPlans.find((sp) => `short_${sp.highlight_id}` === req.planKey) ?? {
                ...fullPlan,
                format: 'short_9x16' as const,
              };

      videoAbortRef.current?.abort();
      const controller = new AbortController();
      videoAbortRef.current = controller;

      setIsPlaying(false);
      setVideoError(null);
      setIsRenderingVideo(true);
      setVideoProgress({
        frame: 0,
        totalFrames: targetPlan.total_frames,
        percent: 0,
        shotId: 'TTS',
        env: 'Đang tạo thoại nhân vật...',
      });

      try {
        // 1. Resolve final per-speaker voices (respect user selections in speakerVoices first!)
        let catalogVoices = ttsVoices;
        let defaultVoice = ttsDefaultVoice || 'Hải Đăng';
        if (catalogVoices.length === 0) {
          try {
            const vr = await fetch('/api/tts/voices', { signal: controller.signal });
            if (vr.ok) {
              const vdata = (await vr.json()) as {
                voices?: VoiceCatalogItem[];
                default_voice?: string;
              };
              if (vdata.default_voice) defaultVoice = vdata.default_voice;
              if (Array.isArray(vdata.voices) && vdata.voices.length > 0) {
                catalogVoices = sortVoicesByPriority(vdata.voices);
              }
            }
          } catch {
            // proceed with default voice
          }
        }
        const allSpeakers = Array.from(new Set(activeScript.lines.map((l) => l.speaker)));
        const fallbackAssigned =
          catalogVoices.length > 0
            ? autoAssignVoicesByGender(allSpeakers, catalogVoices, false)
            : {};
        const effectiveVoiceForSpeaker = (spk: string): string =>
          speakerVoices[spk] || fallbackAssigned[spk] || defaultVoice;

        // 2. Synthesize VieNeu-TTS audio for any line that is missing OR whose script/text/voice changed
        const currentSlug = activeScript.frontmatter.slug;
        const targetLineIds = new Set(targetPlan.shots.flatMap((s) => s.line_ids));
        const lineById = new Map(activeScript.lines.map((l) => [l.id, l]));
        const isEntryValid = (lineId: string, entry: TtsLineAudioEntry | undefined): boolean => {
          if (!entry) return false;
          const line = lineById.get(lineId);
          if (!line) return false;
          const expectedVoice = effectiveVoiceForSpeaker(line.speaker);
          return (
            entry.scriptSlug === currentSlug &&
            entry.text === line.displayText &&
            entry.voice === expectedVoice
          );
        };

        // Start from ONLY valid entries matching the current script slug + exact text + exact chosen voice
        const mergedTtsMap: TtsAudioMap = {};
        for (const [id, entry] of Object.entries(ttsAudioMap)) {
          if (isEntryValid(id, entry)) {
            mergedTtsMap[id] = entry;
          }
        }

        const missingLines = activeScript.lines.filter(
          (l) => targetLineIds.has(l.id) && !mergedTtsMap[l.id]
        );

        if (missingLines.length > 0) {
          const synthResp = await fetch('/api/tts/synthesize-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              defaultVoice,
              lines: missingLines.map((l) => ({
                id: l.id,
                text: l.displayText,
                voice: effectiveVoiceForSpeaker(l.speaker),
              })),
            }),
          });
          if (!synthResp.ok) {
            const errJson = (await synthResp.json().catch(() => ({}))) as { error?: string };
            throw new Error(
              `Không tạo được giọng nói VieNeu-TTS: ${errJson.error ?? `HTTP ${synthResp.status}`}`
            );
          }
          const synthData = (await synthResp.json()) as {
            ok?: boolean;
            error?: string;
            lines?: TtsLineAudioEntry[];
          };
          if (!synthData.ok || !Array.isArray(synthData.lines)) {
            throw new Error(synthData.error ?? 'Phản hồi TTS không hợp lệ.');
          }
          for (const entry of synthData.lines) {
            mergedTtsMap[entry.lineId] = {
              ...entry,
              scriptSlug: currentSlug,
              text: lineById.get(entry.lineId)?.displayText,
            };
          }
          setTtsAudioMap(mergedTtsMap);
        }

        // Rebuild BOTH timings AND shot plan from final mergedTtsMap so cuts & lip-sync match real WAV durations!
        const renderTimings = applyTtsDurationsToTimings(
          generateDeterministicTimings(activeScript),
          mergedTtsMap,
          { lineMeta: lineMetaForTts }
        );
        const rebuiltFullRaw = buildFullShotPlan(activeScript, renderTimings, runtimeManifest);
        const rebuiltFullPlan: ShotPlan = {
          ...rebuiltFullRaw,
          shots: rebuiltFullRaw.shots.map((s) => ({
            ...s,
            locked: Boolean(lockedShotIds[s.shot_id]),
            muted_ok: mutedApproved ? true : s.muted_ok,
          })),
        };
        const rebuiltShortPlans = buildShortShotPlans(activeScript, renderTimings, runtimeManifest);
        const finalRenderPlan: ShotPlan =
          req.planKey === 'full_9x16'
            ? { ...rebuiltFullPlan, format: 'short_9x16' as const }
            : req.planKey === 'full_16x9'
              ? rebuiltFullPlan
              : rebuiltShortPlans.find((sp) => `short_${sp.highlight_id}` === req.planKey) ?? {
                  ...rebuiltFullPlan,
                  format: 'short_9x16' as const,
                };

        setVideoProgress({
          frame: 0,
          totalFrames: finalRenderPlan.total_frames,
          percent: 5,
          shotId: finalRenderPlan.shots[0]?.shot_id ?? 'S001',
          env: finalRenderPlan.shots[0]?.env ?? '',
        });

        const effectiveCaptionStyle = req.captionStyle ?? captionStyle;
        const result = await handle.renderEpisodeVideo({
          plan: finalRenderPlan,
          timings: renderTimings,
          ttsAudioMap: mergedTtsMap,
          includeCaptions: req.includeCaptions && effectiveCaptionStyle !== 'none',
          captionStyle: effectiveCaptionStyle,
          fps: req.fps,
          resolution: req.resolution,
          channelWatermark: req.includeWatermark === true ? CHANNEL_CONFIG.channelName : undefined,
          signal: controller.signal,
          onProgress: (prog) => setVideoProgress(prog),
        });
        if (renderedVideoUrlRef.current) {
          URL.revokeObjectURL(renderedVideoUrlRef.current);
        }
        renderedVideoUrlRef.current = result.url;
        setRenderedVideo(result);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setVideoError('Đã hủy quá trình sinh video.');
        } else {
          setVideoError(
            err instanceof Error ? err.message : 'Không thể sinh video từ kịch bản hiện tại.'
          );
        }
      } finally {
        setIsRenderingVideo(false);
        videoAbortRef.current = null;
      }
    },
    [
      activeScript,
      captionStyle,
      fullPlan,
      lineMetaForTts,
      lockedShotIds,
      mutedApproved,
      runtimeManifest,
      shortPlans,
      speakerVoices,
      ttsAudioMap,
      ttsDefaultVoice,
      ttsVoices,
    ]
  );

  const handleLoadStarterScript = useCallback(() => {
    const starter = createAgentStarterScript({
      primarySpeakerId: projectWorkspace.customCharacters[0]?.spec.id ?? 'host_meocam',
      partnerId: projectWorkspace.customCharacters[1]?.spec.id ?? 'ong_giao',
      sceneId: 'old_study',
    });
    setScriptMarkdown(starter);
    setActiveFormatKey('full_9x16');
    setCurrentFrame(0);
    setIsPlaying(false);
  }, [projectWorkspace.customCharacters]);

  const handleFrameAdvance = useCallback((next: number) => {
    setCurrentFrame(next);
  }, []);

  const handleSaveCurrentCharacterToProject = useCallback(() => {
    setProjectWorkspace((prev) => upsertCustomCharacter(prev, characterPreview.spec).workspace);
  }, [characterPreview.spec]);

  const handleDuplicateCharacterToProject = useCallback((spec: CharacterWorkshopSpec) => {
    const suffix = Math.floor(Date.now() % 10000);
    const cloned: CharacterWorkshopSpec = {
      ...spec,
      id: `${spec.id}_copy_${suffix}`,
      name: `${spec.name} (Bản sao)`,
      accessories: [...spec.accessories],
      catFeatures: { ...spec.catFeatures },
      palette: { ...spec.palette },
    };
    setProjectWorkspace((prev) => upsertCustomCharacter(prev, cloned).workspace);
  }, []);

  const handleOpenCharacterInWorkshop = useCallback(
    (spec: CharacterWorkshopSpec, actionMode?: CharacterActionMode) => {
      setIsPlaying(false);
      setCharacterPreview((prev) => ({
        ...prev,
        spec: {
          ...spec,
          accessories: [...spec.accessories],
          catFeatures: { ...spec.catFeatures },
          palette: { ...spec.palette },
        },
        referenceArchetypeId: spec.archetype,
        actionMode: actionMode ?? prev.actionMode,
        fitTrigger: prev.fitTrigger + 1,
      }));
      setActiveDrawer('character');
    },
    []
  );

  const handleOpenSceneInStudio = useCallback((sceneId: string, timeOfDay?: TimeOfDayV3) => {
    const nextSpec = getSceneSpecV3(sceneId);
    const defaultMark =
      nextSpec.stageMarks.find((m) => m.id === 'center')?.id ?? nextSpec.stageMarks[0]!.id;
    setIsPlaying(false);
    viewportRef.current?.resetOrbitOffset();
    setScenePreview((prev) => ({
      ...prev,
      sceneId: nextSpec.id,
      timeOfDay: timeOfDay ?? prev.timeOfDay,
      activeMarkId: defaultMark,
      scaleOverride: null,
      lensOverride: null,
      azimuthOffsetDeg: 0,
      elevationOffsetDeg: 0,
    }));
    setActiveDrawer('scene');
  }, []);

  const handleTestPropInSceneStudio = useCallback((prop: InteractivePropMeta) => {
    setIsPlaying(false);
    setScenePreview((prev) => {
      if (prop.kind === 'seat') {
        return {
          ...prev,
          selectedSeatId: prop.id,
          actorInteraction: 'walk_sit_drink_stand_walk',
        };
      }
      if (prop.kind === 'door') {
        return {
          ...prev,
          actorInteraction: 'walk_open_door_enter',
        };
      }
      if (prop.kind === 'drinkware') {
        return {
          ...prev,
          selectedPropId: prop.id,
          actorInteraction: 'walk_sit_drink_stand_walk',
        };
      }
      if (prop.kind === 'readable') {
        return {
          ...prev,
          selectedPropId: prop.id,
          actorInteraction: prop.id === 'laptop_open' ? 'sit_work_laptop' : 'walk_sit_read_stand_walk',
        };
      }
      return {
        ...prev,
        selectedPropId: prop.id,
        actorInteraction: 'hold_lamp_point',
      };
    });
    setActiveDrawer('scene');
  }, []);

  const handleRunChoreographyInSceneStudio = useCallback((choreoId: SceneInteractionDemoId) => {
    setIsPlaying(false);
    setScenePreview((prev) => ({
      ...prev,
      actorInteraction: choreoId,
    }));
    setActiveDrawer('scene');
  }, []);

  const handlePreviewSfxFromProject = useCallback((sfxId: string) => {
    if (!audioRef.current) return;
    audioRef.current.toggle(true);
    setAudioEnabled(true);
    audioRef.current.triggerSfx(sfxId);
  }, []);

  const handleInsertSnippetIntoScript = useCallback((snippet: string) => {
    setScriptMarkdown((prev) => `${prev.trimEnd()}\n${snippet}\n`);
  }, []);

  const inspectorMode: 'stage' | 'character' | 'scene' =
    activeDrawer === 'character'
      ? 'character'
      : activeDrawer === 'scene'
        ? 'scene'
        : 'stage';

  const [isClearingGenerated, setIsClearingGenerated] = useState(false);

  const handleClearGenerated = useCallback(async () => {
    if (isClearingGenerated || isRenderingVideo) return;
    setIsClearingGenerated(true);
    try {
      await fetch('/api/project/clear-generated', { method: 'POST' }).catch(() => {});
      setTtsAudioMap({});
      if (renderedVideoUrlRef.current) {
        URL.revokeObjectURL(renderedVideoUrlRef.current);
        renderedVideoUrlRef.current = null;
      }
      setRenderedVideo(null);
      setVideoError(null);
      setVideoProgress(null);
    } finally {
      setIsClearingGenerated(false);
    }
  }, [isClearingGenerated, isRenderingVideo]);

  const handleSelectNav = (id: Exclude<ActiveDrawer, 'none' | 'qa' | 'export'>) => {
    if (id === 'character' || id === 'scene' || id === 'project') setIsPlaying(false);
    setActiveDrawer(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--ui-bg)] text-[var(--ui-text)] overflow-hidden transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract (Wordmark — 5 clean nav tabs — Theme Toggle + 1 primary CTA) */}
      <header className="relative h-14 shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] z-40 transition-colors duration-200">
        {/* Zone 1: Brand Wordmark + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label={mobileNavOpen ? 'Đóng điều hướng' : 'Mở điều hướng'}
            className="md:hidden p-1.5 rounded-md text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] transition-colors"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveDrawer('script');
              setMobileNavOpen(false);
            }}
            className="font-display text-lg font-bold tracking-tight text-[var(--ui-text)] whitespace-nowrap shrink-0 hover:text-[var(--ui-highlight)] transition-colors"
          >
            {CHANNEL_CONFIG.channelName}
          </button>
        </div>

        {/* Zone 2: 5 concise single-line nav links with crisp active underline */}
        <nav className="hidden md:flex items-center gap-6 h-full text-sm font-medium" aria-label="Điều hướng Studio">
          {NAV_TABS.map((tab) => {
            const active = activeDrawer === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectNav(tab.id)}
                className={`relative h-full flex items-center whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[var(--ui-highlight)] font-semibold'
                    : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--ui-accent)] rounded-t"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Clear Generated + Theme Switcher + 1 Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClearGenerated}
            disabled={isClearingGenerated || isRenderingVideo}
            title="Xóa toàn bộ TTS & file video tạm đã sinh (giữ nguyên nhân vật, bối cảnh, kịch bản)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-danger)] hover:border-[var(--ui-danger-border)] hover:bg-[var(--ui-danger-bg)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isClearingGenerated ? 'Đang xóa...' : 'Clear'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'
            }
            title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
                <span className="hidden sm:inline">Sáng</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
                <span className="hidden sm:inline">Tối</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setActiveDrawer(activeDrawer === 'export' ? 'script' : 'export');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'export'
                ? 'bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] ring-2 ring-[var(--ui-accent-border)]'
                : 'bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)]'
            }`}
          >
            Đóng gói
          </button>
        </div>

        {/* Mobile Navigation Dropdown (<md) */}
        {mobileNavOpen && (
          <div className="md:hidden absolute top-14 left-0 right-0 z-50 border-b border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto ui-panel-shadow">
            {NAV_TABS.map((tab) => {
              const active = activeDrawer === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectNav(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--ui-highlight-bg)] text-[var(--ui-highlight)] border border-[var(--ui-highlight-border)] font-semibold'
                      : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Unobstructed 3D Stage */}
      <main className="relative flex-1 min-h-0">
        {/* Quiet top-left metadata strip (no pills, no dots) */}
        <div className="pointer-events-none absolute top-4 left-4 sm:left-5 z-20 flex flex-wrap items-center gap-2 text-xs text-[var(--ui-text-secondary)] bg-[var(--ui-surface)]/92 backdrop-blur-sm px-3 py-1.5 rounded-md border border-[var(--ui-border)] shadow-sm tabular-nums">
          {inspectorMode === 'stage' ? (
            <>
              <span className="font-mono font-semibold text-[var(--ui-highlight)]">
                {currentShot.shot_id}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>{currentShot.env}</span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>
                {currentShot.speaker}
                {currentShot.partner ? ` + ${currentShot.partner}` : ''}
                {currentShot.extras && currentShot.extras.length > 0
                  ? ` (+${currentShot.extras.length})`
                  : ''}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>{overrideAction ?? currentShot.action}</span>
              {currentShot.scene_objects && currentShot.scene_objects.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                    ·
                  </span>
                  <span>{currentShot.scene_objects.length} vật thể 3D</span>
                </>
              )}
              <span aria-hidden="true" className="text-[var(--ui-text-muted)] hidden sm:inline">
                ·
              </span>
              <span className="font-mono text-[var(--ui-text-muted)] hidden sm:inline">
                {telemetry.drawCalls} DC · {lookDev.steppedTwos ? 'On Twos' : 'Smooth'} ·{' '}
                {telemetry.grounded ? 'Bám sàn OK' : 'Lệch sàn'}
              </span>
            </>
          ) : inspectorMode === 'character' ? (
            <>
              <span className="font-mono font-semibold text-[var(--ui-highlight)]">
                {characterPreview.spec.name}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>
                {EXPRESSIONS_REGISTRY.getOrThrow(characterPreview.spec.expression).label} /{' '}
                {characterPreview.spec.viseme}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>Xoay {characterPreview.turnaroundYawDeg}°</span>
              {characterLiveStats && (
                <>
                  <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                    ·
                  </span>
                  <span className="font-mono text-[var(--ui-text-muted)]">
                    SIG {characterLiveStats.signature.slice(0, 8)} · {characterLiveStats.drawCalls}{' '}
                    DC
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span className="font-semibold text-[var(--ui-highlight)]">
                {getSceneSpecV3(scenePreview.sceneId).titleVi}
              </span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>{scenePreview.timeOfDay}</span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span>{scenePreview.viewMode}</span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
                ·
              </span>
              <span className="font-mono">{scenePreview.aspect}</span>
              <span aria-hidden="true" className="text-[var(--ui-text-muted)]">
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
          ttsAudioMap={ttsAudioMap}
          currentFrame={currentFrame}
          isPlaying={isPlaying}
          aspect={aspect}
          qualityTier={qualityTier}
          showSafeArea={showSafeArea}
          captionStyle={captionStyle}
          overrideAction={overrideAction}
          overrideCamera={overrideCamera}
          lookDev={lookDev}
          inspectorMode={inspectorMode}
          characterPreview={characterPreview}
          customCharacters={projectWorkspace.customCharacters}
          onChangeCharacterPreview={setCharacterPreview}
          onCharacterWorkshopStats={setCharacterLiveStats}
          scenePreview={scenePreview}
          onChangeScenePreview={setScenePreview}
          onSceneCameraStatus={setSceneCameraStatus}
          onFrameAdvance={handleFrameAdvance}
          onTelemetryUpdate={setTelemetry}
          placedAssets={activeEpisodePlacedAssets}
          assetById={sharedAssetById}
          projectGraphicStyle={projectWorkspace.projectGraphicStyle}
          selectedPlacedAssetId={layerBarOpen ? selectedPlacedAssetId : null}
          onSelectPlacedAsset={(id) => {
            setSelectedPlacedAssetId(id);
            if (id) setLayerBarOpen(true);
          }}
          onUpdatePlacedAsset={handleUpdatePlacedAsset}
        />

        {/* Collapsible Bottom Control Dock (only in Stage mode so Character/Scene workshops stay clean) */}
        {inspectorMode === 'stage' && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-[1040px] transition-transform duration-200 ${
              dockCollapsed ? 'translate-y-[calc(100%-26px)] bottom-3' : 'bottom-4 translate-y-0'
            }`}
          >
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] bg-[var(--ui-surface)] border border-b-0 border-[var(--ui-border-strong)] rounded-t-md transition-colors whitespace-nowrap"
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

            <div className="bg-[var(--ui-surface)]/96 backdrop-blur-sm border border-[var(--ui-border-strong)] rounded-lg p-3.5 ui-panel-shadow space-y-2.5">
              {/* Row 1: Transport & Shot-Segmented Timeline */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepShot(-1)}
                    aria-label="Shot trước"
                    title="Shot trước"
                    className="p-2 text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                    title="Phát / Tạm dừng (Space)"
                    className="p-2 text-[var(--ui-play-fg)] bg-[var(--ui-play-bg)] hover:bg-[var(--ui-play-hover)] rounded-md transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepShot(1)}
                    aria-label="Shot tiếp theo"
                    title="Shot tiếp theo"
                    className="p-2 text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div className="flex h-2.5 w-full rounded overflow-hidden bg-[var(--ui-track)] gap-px">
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
                            active
                              ? 'bg-[var(--ui-accent)]'
                              : 'bg-[var(--ui-segment)] hover:bg-[var(--ui-segment-hover)]'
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
                    className="w-full accent-[var(--ui-accent)] h-1.5 cursor-pointer"
                  />
                </div>

                <div className="font-mono text-xs text-[var(--ui-text-secondary)] tabular-nums whitespace-nowrap shrink-0">
                  {formatTimecode(currentFrame, activePlan.fps)} /{' '}
                  {formatTimecode(activePlan.total_frames, activePlan.fps)}
                </div>
              </div>

              {/* Row 2: Episode, Format, Tier, Look-Dev A/B switches, Actions & Quick Still */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--ui-border)] text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Chọn tập phim"
                    value={selectedPresetSlug}
                    onChange={(e) => handleSelectEpisode(e.target.value)}
                    className="bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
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
                    className="bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
                  >
                    <option value="full_9x16">FULL 9:16</option>
                    <option value="full_16x9">FULL 16:9</option>
                    {shortPlans.map((sp, i) => (
                      <option key={sp.highlight_id ?? i} value={`short_${sp.highlight_id}`}>
                        Short {i + 1} (9:16)
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center p-0.5 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md">
                    {(['low', 'mid', 'high'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setQualityTier(tier)}
                        className={`px-2 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                          qualityTier === tier
                            ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                            : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                        className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                          lookDev[k]
                            ? 'border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)]'
                            : 'border-[var(--ui-border)] text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Universal Rig Style Switcher (Auto / Classic Chibi / Capsule Noodle 3D) */}
                  <div
                    className="flex items-center rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-0.5"
                    title="Kiểu hình thể nhân vật 3D"
                  >
                    {(
                      [
                        ['auto', 'Auto'],
                        ['chibi_classic', 'Chibi'],
                        ['capsule_noodle', 'Capsule 3D'],
                      ] as const
                    ).map(([mode, label]) => {
                      const active = (lookDev.rigStyle ?? 'auto') === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setLookDev((prev) => ({ ...prev, rigStyle: mode }))}
                          className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                              : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Thử hành động Actor3D"
                    value={overrideAction ?? ''}
                    onChange={(e) =>
                      setOverrideAction((e.target.value || null) as ActionType | null)
                    }
                    className={`rounded-md px-2 py-1.5 text-xs border focus:outline-none ${
                      overrideAction
                        ? 'bg-[var(--ui-highlight-bg)] text-[var(--ui-highlight)] border-[var(--ui-highlight-border)] font-medium'
                        : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] border-[var(--ui-border)]'
                    }`}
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
                    className={`rounded-md px-2 py-1.5 text-xs border focus:outline-none ${
                      overrideCamera
                        ? 'bg-[var(--ui-highlight-bg)] text-[var(--ui-highlight)] border-[var(--ui-highlight-border)] font-medium'
                        : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] border-[var(--ui-border)]'
                    }`}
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
                      className={`px-2 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                        showSafeArea
                          ? 'border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)]'
                          : 'border-[var(--ui-border)] text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      An toàn
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setLayerBarOpen((v) => !v)}
                    title="Quản lý lớp tài nguyên, transform & keyframe trên Cảnh"
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      layerBarOpen || activeEpisodePlacedAssets.length > 0
                        ? 'border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)]'
                        : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Lớp ({activeEpisodePlacedAssets.length})
                  </button>

                  <button
                    type="button"
                    onClick={handleExportStill}
                    title="Chụp ảnh tĩnh khung hình hiện tại (PNG)"
                    aria-label="Chụp ảnh tĩnh khung hình hiện tại"
                    className="p-1.5 rounded-md border border-[var(--ui-border)] text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-highlight)] hover:border-[var(--ui-highlight-border)] transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    title="Bật/tắt âm thanh SFX & nhạc nền"
                    aria-label={audioEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                    className={`p-1.5 rounded-md border transition-colors ${
                      audioEnabled
                        ? 'border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)]'
                        : 'border-[var(--ui-border)] text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)]'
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
                    title="Đặt lại góc máy và hành động về mặc định"
                    aria-label="Đặt lại góc máy và hành động về mặc định"
                    className="p-1.5 rounded-md border border-[var(--ui-border)] text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] transition-colors"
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
      {activeDrawer === 'project' && (
        <ProjectManagerDrawer
          workspace={projectWorkspace}
          catalog={projectCatalog}
          activeCharacterSpec={characterPreview.spec}
          onUpdateWorkspace={setProjectWorkspace}
          onSaveCurrentCharacterToProject={handleSaveCurrentCharacterToProject}
          onDuplicateCharacter={handleDuplicateCharacterToProject}
          onDeleteCustomCharacter={(uid) =>
            setProjectWorkspace((prev) => deleteCustomCharacter(prev, uid))
          }
          onOpenCharacterInWorkshop={handleOpenCharacterInWorkshop}
          onOpenSceneInStudio={handleOpenSceneInStudio}
          onTestPropInSceneStudio={handleTestPropInSceneStudio}
          onRunChoreographyInSceneStudio={handleRunChoreographyInSceneStudio}
          onApplyStageAction={(act) => {
            setOverrideAction(act);
            setActiveDrawer('none');
            setIsPlaying(true);
          }}
          onPreviewSfx={handlePreviewSfxFromProject}
          onInsertSnippetIntoScript={handleInsertSnippetIntoScript}
          onAddAssetToScene={handleAddAssetToScene}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {inspectorMode === 'stage' && layerBarOpen && (
        <SceneAssetLayerBar
          placedAssets={activeEpisodePlacedAssets}
          assetById={sharedAssetById}
          selectedInstanceId={selectedPlacedAssetId}
          currentFrame={currentFrame}
          totalFrames={activePlan.total_frames}
          hasClipboard={clipboardPlacedAsset !== null}
          onSelectInstance={setSelectedPlacedAssetId}
          onUpdatePlaced={handleUpdatePlacedAsset}
          onDeletePlaced={handleDeletePlacedAsset}
          onDuplicatePlaced={handleDuplicatePlacedAsset}
          onCopyPlaced={handleCopyPlacedAsset}
          onPastePlaced={handlePastePlacedAsset}
          onJumpToFrame={(frame) => {
            setIsPlaying(false);
            setCurrentFrame(Math.max(0, Math.min(activePlan.total_frames - 1, frame)));
          }}
          onOpenAssetLibrary={() => setActiveDrawer('project')}
          onClose={() => setLayerBarOpen(false)}
        />
      )}

      {activeDrawer === 'character' && (
        <CharacterCreatorDrawer
          open={activeDrawer === 'character'}
          preview={characterPreview}
          liveStats={characterLiveStats}
          onChangePreview={setCharacterPreview}
          onExportSpecJson={handleExportCharacterSpecJson}
          onCaptureCharacterSheet={handleCaptureCharacterSheet}
          onSaveToProject={handleSaveCurrentCharacterToProject}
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

      {activeDrawer === 'voice' && (
        <VoiceStudioDrawer
          parsedScript={activeScript}
          ttsAudioMap={ttsAudioMap}
          voices={ttsVoices}
          loadingVoices={ttsLoadingVoices}
          ttsStatus={ttsStatus}
          voicesError={ttsVoicesError}
          defaultVoice={ttsDefaultVoice}
          onChangeDefaultVoice={setTtsDefaultVoice}
          speakerVoices={speakerVoices}
          onChangeSpeakerVoice={handleChangeSpeakerVoice}
          onRandomizeSpeakerVoices={handleRandomizeSpeakerVoices}
          onResetAutoSpeakerVoices={handleResetAutoSpeakerVoices}
          onUpdateTtsAudioMap={setTtsAudioMap}
          onAppendDialogueLine={(speakerId, text) => {
            const nextIdx = (activeScript?.lines.length ?? 0) + 1;
            const id = `L${String(nextIdx).padStart(3, '0')}`;
            const line = `{#${id} speaker=${speakerId} mood=neutral} ${text}`;
            setScriptMarkdown((prev) => `${prev.trimEnd()}\n${line}\n`);
          }}
          onOpenVideoExport={() => setActiveDrawer('script')}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {activeDrawer === 'script' && (
        <ScriptPlannerDrawer
          scriptMarkdown={scriptMarkdown}
          onChangeScript={setScriptMarkdown}
          onResetScript={() => handleSelectEpisode(selectedPresetSlug)}
          onLoadStarterScript={handleLoadStarterScript}
          parsedScript={parseResult.script}
          issues={parseResult.issues}
          fullPlan={fullPlan}
          shortPlans={shortPlans}
          activePlan={activePlan}
          manifest={runtimeManifest}
          qualityTier={qualityTier}
          currentShotId={currentShot.shot_id}
          agentGuide={agentGuide}
          agentPromptMarkdown={agentPromptMarkdown9x16}
          agentPromptMarkdown16x9={agentPromptMarkdown16x9}
          voices={ttsVoices}
          loadingVoices={ttsLoadingVoices}
          voicesError={ttsVoicesError}
          defaultVoice={ttsDefaultVoice}
          speakerVoices={speakerVoices}
          manualVoiceSpeakers={manualVoiceSpeakers}
          onChangeSpeakerVoice={handleChangeSpeakerVoice}
          onRandomizeSpeakerVoices={handleRandomizeSpeakerVoices}
          onResetAutoSpeakerVoices={handleResetAutoSpeakerVoices}
          onRefreshVoices={loadTtsVoices}
          onSwapScriptCharacter={handleSwapScriptCharacter}
          isRenderingVideo={isRenderingVideo}
          videoProgress={videoProgress}
          videoError={videoError}
          renderedVideo={renderedVideo}
          captionStyle={captionStyle}
          onChangeCaptionStyle={handleChangeCaptionStyle}
          onStartRenderVideo={handleStartRenderVideo}
          onCancelRenderVideo={handleCancelRenderVideo}
          onDownloadTextFile={downloadTextFile}
          onDownloadDataUrl={downloadDataUrl}
          onJumpToShot={(startFrame) => {
            setIsPlaying(false);
            setCurrentFrame(startFrame);
          }}
          onPreviewOnStage={() => {
            setCurrentFrame(0);
            setActiveDrawer('none');
            setIsPlaying(true);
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
          renderedVideo={renderedVideo}
          isRenderingVideo={isRenderingVideo}
          videoProgress={videoProgress}
          captionStyle={captionStyle}
          onChangeCaptionStyle={handleChangeCaptionStyle}
          onGenerateThumbnail={handleGenerateThumbnail}
          onRenderFullVideo={() =>
            handleStartRenderVideo({
              planKey: 'full_9x16',
              includeCaptions: captionStyle !== 'none',
              captionStyle,
              fps: 24,
              resolution: 'hd',
            })
          }
          onCancelRenderVideo={handleCancelRenderVideo}
          onDownloadTextFile={downloadTextFile}
          onDownloadDataUrl={downloadDataUrl}
          onClose={() => setActiveDrawer('none')}
        />
      )}
    </div>
  );
}
