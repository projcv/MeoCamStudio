import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Film,
  ListChecks,
  Loader2,
  Lock,
  Mic,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  Unlock,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { ScriptValidationIssue } from '../../pipeline/scriptParser';
import { computeShotChunkHash } from '../../pipeline/planner';
import type { PackManifest, ParsedScript, ShotPlan } from '../../studio-core/src/schemas';
import type { QualityTier } from '../../studio-core/src/tokens/tokens';
import type { AgentGuideData } from '../studio/agentScriptGuide';
import type { CaptionStyleId } from '../studio/karaokeCaption';
import {
  inferCharacterGender,
  isStarredVoice,
  type VoiceCatalogItem,
} from '../studio/voiceAssigner';
import { CaptionStylePicker } from './CaptionStylePicker';
import type { RenderedEpisodeVideo, VideoRenderProgress } from './StudioViewport3D';

type RightPanelTab = 'video' | 'characters' | 'plan';

export interface ScriptVideoGenerationRequest {
  planKey: string;
  includeCaptions: boolean;
  captionStyle?: CaptionStyleId;
  includeWatermark?: boolean;
  fps: 24 | 30 | 60;
  resolution: 'hd' | 'preview';
}

interface DetectedScriptCharacter {
  id: string;
  displayName: string;
  summary: string;
  gender: 'male' | 'female';
  lineCount: number;
  firstLineText: string | null;
  appearsAsPartner: boolean;
  appearsAsExtra: boolean;
  isKnownPreset: boolean;
  orderIndex: number;
}

interface ScriptPlannerDrawerProps {
  scriptMarkdown: string;
  onChangeScript: (next: string) => void;
  onResetScript: () => void;
  onLoadStarterScript: () => void;
  parsedScript: ParsedScript | null;
  issues: ScriptValidationIssue[];
  fullPlan: ShotPlan;
  shortPlans: ShotPlan[];
  activePlan: ShotPlan;
  manifest: PackManifest;
  qualityTier: QualityTier;
  currentShotId: string;
  agentGuide: AgentGuideData;
  agentPromptMarkdown: string;
  agentPromptMarkdown16x9?: string;
  voices: VoiceCatalogItem[];
  loadingVoices: boolean;
  voicesError: string | null;
  defaultVoice: string;
  speakerVoices: Record<string, string>;
  manualVoiceSpeakers: Record<string, boolean>;
  onChangeSpeakerVoice: (speakerId: string, voiceId: string) => void;
  onRandomizeSpeakerVoices: () => void;
  onResetAutoSpeakerVoices: () => void;
  onRefreshVoices: () => void;
  onSwapScriptCharacter: (oldId: string, newId: string) => void;
  isRenderingVideo: boolean;
  videoProgress: VideoRenderProgress | null;
  videoError: string | null;
  renderedVideo: RenderedEpisodeVideo | null;
  captionStyle: CaptionStyleId;
  onChangeCaptionStyle: (next: CaptionStyleId) => void;
  onStartRenderVideo: (req: ScriptVideoGenerationRequest) => void;
  onCancelRenderVideo: () => void;
  onDownloadTextFile: (filename: string, content: string) => void;
  onDownloadDataUrl: (filename: string, dataUrl: string) => void;
  onJumpToShot: (startFrame: number) => void;
  onPreviewOnStage: () => void;
  onToggleLockShot: (shotId: string) => void;
  onClose: () => void;
}

function buildPreviewSampleText(firstLineText: string | null, displayName: string): string {
  const cleaned = (firstLineText ?? '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return `Xin chào, tôi là ${displayName}. Rất vui được đồng hành cùng bạn trong câu chuyện hôm nay.`;
  }
  if (cleaned.length <= 130) return cleaned;
  const slice = cleaned.slice(0, 130);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 60 ? slice.slice(0, lastSpace) : slice).trim();
}

export function ScriptPlannerDrawer({
  scriptMarkdown,
  onChangeScript,
  onResetScript,
  onLoadStarterScript,
  parsedScript,
  issues,
  fullPlan,
  shortPlans,
  activePlan,
  manifest,
  qualityTier,
  currentShotId,
  agentGuide,
  agentPromptMarkdown,
  agentPromptMarkdown16x9,
  voices,
  loadingVoices,
  voicesError,
  defaultVoice,
  speakerVoices,
  manualVoiceSpeakers,
  onChangeSpeakerVoice,
  onRandomizeSpeakerVoices,
  onResetAutoSpeakerVoices,
  onRefreshVoices,
  onSwapScriptCharacter,
  isRenderingVideo,
  videoProgress,
  videoError,
  renderedVideo,
  captionStyle,
  onChangeCaptionStyle,
  onStartRenderVideo,
  onCancelRenderVideo,
  onDownloadTextFile,
  onDownloadDataUrl,
  onJumpToShot,
  onPreviewOnStage,
  onToggleLockShot,
  onClose,
}: ScriptPlannerDrawerProps) {
  const [rightTab, setRightTab] = useState<RightPanelTab>('video');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [skillFormat, setSkillFormat] = useState<'9x16' | '16x9'>('9x16');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [videoPlanKey, setVideoPlanKey] = useState<string>('full_9x16');
  const [includeWatermark, setIncludeWatermark] = useState<boolean>(false);
  const [videoFps, setVideoFps] = useState<24 | 30 | 60>(60);
  const [videoResolution, setVideoResolution] = useState<'hd' | 'preview'>('hd');

  // Inline voice preview state
  const [previewingCharId, setPreviewingCharId] = useState<string | null>(null);
  const [playingCharId, setPlayingCharId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
    };
  }, []);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const canGenerateVideo = Boolean(parsedScript) && errorCount === 0;

  const selectedVideoPlan = useMemo(() => {
    if (videoPlanKey === 'full_9x16') {
      return { ...fullPlan, format: 'short_9x16' as const };
    }
    if (videoPlanKey === 'full_16x9') return fullPlan;
    const found = shortPlans.find((sp) => `short_${sp.highlight_id}` === videoPlanKey);
    return found ?? { ...fullPlan, format: 'short_9x16' as const };
  }, [videoPlanKey, fullPlan, shortPlans]);

  const guideCharById = useMemo(() => {
    const map = new Map(agentGuide.characters.map((c) => [c.id, c]));
    return map;
  }, [agentGuide.characters]);

  const voiceById = useMemo(() => {
    return new Map(voices.map((v) => [v.id, v]));
  }, [voices]);

  const scriptCharacters = useMemo<DetectedScriptCharacter[]>(() => {
    if (!parsedScript) return [];
    const map = new Map<string, DetectedScriptCharacter>();
    let order = 0;

    const ensureChar = (id: string): DetectedScriptCharacter => {
      const existing = map.get(id);
      if (existing) return existing;
      const guideInfo = guideCharById.get(id);
      const item: DetectedScriptCharacter = {
        id,
        displayName: guideInfo?.name ?? id,
        summary: guideInfo?.summary ?? 'Nhân vật trong kịch bản',
        gender: inferCharacterGender(id),
        lineCount: 0,
        firstLineText: null,
        appearsAsPartner: false,
        appearsAsExtra: false,
        isKnownPreset: Boolean(guideInfo),
        orderIndex: order++,
      };
      map.set(id, item);
      return item;
    };

    for (const line of parsedScript.lines) {
      if (line.speaker) {
        const c = ensureChar(line.speaker);
        c.lineCount += 1;
        if (!c.firstLineText && line.displayText) {
          c.firstLineText = line.displayText;
        }
      }
      if (line.partner) {
        const p = ensureChar(line.partner);
        p.appearsAsPartner = true;
      }
      if (Array.isArray(line.extras)) {
        for (const ex of line.extras) {
          if (ex) {
            const e = ensureChar(ex);
            e.appearsAsExtra = true;
          }
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const aSpeaks = a.lineCount > 0 ? 0 : 1;
      const bSpeaks = b.lineCount > 0 ? 0 : 1;
      if (aSpeaks !== bSpeaks) return aSpeaks - bSpeaks;
      return a.orderIndex - b.orderIndex;
    });
  }, [parsedScript, guideCharById]);

  const speakingCharacters = useMemo(
    () => scriptCharacters.filter((c) => c.lineCount > 0),
    [scriptCharacters]
  );

  const silentCharacters = useMemo(
    () => scriptCharacters.filter((c) => c.lineCount === 0),
    [scriptCharacters]
  );

  const activeSkillPrompt =
    skillFormat === '16x9' && agentPromptMarkdown16x9
      ? agentPromptMarkdown16x9
      : agentPromptMarkdown;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(activeSkillPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      onDownloadTextFile(`studio-3d-director-${skillFormat}-SKILL.md`, activeSkillPrompt);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setPasteNotice('Clipboard đang trống.');
      } else {
        onChangeScript(text);
        setRightTab('characters');
        setPasteNotice('Đã dán kịch bản mới — kiểm tra nhân vật & giọng nói ở khung bên phải.');
      }
    } catch {
      setPasteNotice('Trình duyệt chặn đọc clipboard — hãy nhấn Ctrl+V trực tiếp vào khung kịch bản.');
    }
    window.setTimeout(() => setPasteNotice(null), 3500);
  };

  const handlePreviewVoice = async (char: DetectedScriptCharacter) => {
    setPreviewError(null);
    if (playingCharId === char.id) {
      previewAudioRef.current?.pause();
      setPlayingCharId(null);
      return;
    }
    previewAudioRef.current?.pause();
    setPlayingCharId(null);

    const voiceId = speakerVoices[char.id] || defaultVoice;
    const sampleText = buildPreviewSampleText(char.firstLineText, char.displayName);
    const cacheKey = `${voiceId}::${sampleText}`;

    const playAudioUrl = (url: string) => {
      if (!previewAudioRef.current) {
        previewAudioRef.current = new Audio();
        previewAudioRef.current.onended = () => setPlayingCharId(null);
        previewAudioRef.current.onerror = () => setPlayingCharId(null);
      }
      previewAudioRef.current.src = url;
      previewAudioRef.current.play().catch(() => setPlayingCharId(null));
      setPlayingCharId(char.id);
    };

    const cachedUrl = previewCacheRef.current.get(cacheKey);
    if (cachedUrl) {
      playAudioUrl(cachedUrl);
      return;
    }

    setPreviewingCharId(char.id);
    try {
      const resp = await fetch('/api/tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleText,
          voice: voiceId,
          temperature: 0.65,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; audioUrl?: string; error?: string };
      if (!resp.ok || !data.ok || !data.audioUrl) {
        throw new Error(data.error || 'Không tạo được đoạn nghe thử.');
      }
      previewCacheRef.current.set(cacheKey, data.audioUrl);
      playAudioUrl(data.audioUrl);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : String(err));
    } finally {
      setPreviewingCharId(null);
    }
  };

  const triggerVideoGeneration = () => {
    setRightTab('video');
    if (!canGenerateVideo || isRenderingVideo) return;
    onStartRenderVideo({
      planKey: videoPlanKey,
      includeCaptions: captionStyle !== 'none',
      captionStyle,
      includeWatermark,
      fps: videoFps,
      resolution: videoResolution,
    });
  };

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[var(--ui-bg)] border-t border-[var(--ui-border)] flex flex-col">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3.5 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-[var(--ui-text)] truncate">
            Kịch bản, Nhân vật &amp; Render Video 3D
          </h2>
          <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
            {parsedScript
              ? `${activePlan.shots.length} shot · ${activePlan.total_sec.toFixed(1)}s · ${speakingCharacters.length} nhân vật có thoại · ${voices.length} giọng VieNeu-TTS`
              : 'Kịch bản có lỗi cú pháp cần chỉnh sửa trước khi sinh video'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="inline-flex rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setSkillFormat('9x16')}
              className={`px-2 py-1 rounded transition-colors ${
                skillFormat === '9x16'
                  ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
              }`}
            >
              9:16 Dọc
            </button>
            <button
              type="button"
              onClick={() => setSkillFormat('16x9')}
              className={`px-2 py-1 rounded transition-colors ${
                skillFormat === '16x9'
                  ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
              }`}
            >
              16:9 Ngang
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-highlight-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedPrompt ? `Đã chép Skill ${skillFormat}` : `Sao chép Skill ${skillFormat}`}
          </button>

          <button
            type="button"
            onClick={() =>
              onDownloadTextFile(`studio-3d-director-${skillFormat}-SKILL.md`, activeSkillPrompt)
            }
            title={`Tải tệp SKILL.md (${skillFormat})`}
            aria-label={`Tải tệp SKILL.md (${skillFormat})`}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            SKILL.md
          </button>

          <button
            type="button"
            onClick={onLoadStarterScript}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Kịch bản mẫu chuẩn
          </button>

          <button
            type="button"
            disabled={!canGenerateVideo || isRenderingVideo}
            onClick={triggerVideoGeneration}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Film className="w-3.5 h-3.5" />
            {isRenderingVideo
              ? `Đang sinh (${videoProgress?.percent ?? 0}%)`
              : 'Sinh Video 3D'}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng kịch bản"
            className="p-2 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--ui-border)]">
        {/* LEFT COLUMN (5/12): Live script.md Editor + Validation */}
        <div className="lg:col-span-5 flex flex-col min-h-0">
          <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-mono font-semibold text-[var(--ui-text)] whitespace-nowrap">
                script.md
              </span>
              <span className="text-[var(--ui-text-muted)]">·</span>
              <span
                className={`flex items-center gap-1 text-xs font-medium tabular-nums whitespace-nowrap ${
                  errorCount === 0 ? 'text-[var(--ui-success)]' : 'text-[var(--ui-danger)]'
                }`}
              >
                {errorCount === 0 ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Hợp lệ (0 lỗi)
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {errorCount} lỗi
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded transition-colors whitespace-nowrap"
              >
                <ClipboardPaste className="w-3 h-3" />
                Dán kịch bản
              </button>
              <button
                type="button"
                onClick={onResetScript}
                title="Khôi phục kịch bản gốc của tập đang chọn"
                className="flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Gốc
              </button>
            </div>
          </div>

          {pasteNotice && (
            <div className="px-5 py-1.5 bg-[var(--ui-highlight-bg)] border-b border-[var(--ui-border)] text-[11px] font-medium text-[var(--ui-highlight)]">
              {pasteNotice}
            </div>
          )}

          <textarea
            value={scriptMarkdown}
            onChange={(e) => onChangeScript(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (pasted && (pasted.includes('{#L') || pasted.includes('@scene'))) {
                setRightTab('characters');
              }
            }}
            spellCheck={false}
            placeholder="Dán nội dung script.md do Agent tạo vào đây..."
            className="flex-1 w-full bg-[var(--ui-code-bg)] text-[var(--ui-text)] font-mono text-xs leading-relaxed p-5 resize-none focus:outline-none"
          />

          {issues.length > 0 && (
            <div className="max-h-44 overflow-y-auto border-t border-[var(--ui-border)] bg-[var(--ui-surface)] px-5 py-3 space-y-1.5 shrink-0">
              {issues.map((issue, idx) => {
                const isErr = issue.severity === 'error';
                const isInfo = issue.severity === 'info';
                return (
                  <div
                    key={`${issue.code}-${idx}`}
                    className={`text-xs flex items-start gap-2 rounded px-2 py-1 border ${
                      isErr
                        ? 'text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border-[var(--ui-danger-border)]'
                        : isInfo
                          ? 'text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] border-[var(--ui-border)]'
                          : 'text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)]'
                    }`}
                  >
                    <span className="font-mono font-semibold shrink-0">
                      {issue.lineId ? `[${issue.lineId}]` : `L${issue.lineNumber ?? 1}`}
                    </span>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wide shrink-0 mt-0.5 opacity-90">
                      {issue.code}
                    </span>
                    <span className="leading-snug">{issue.message}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (7/12): 3 Studio Tabs (Render Video 3D / Nhân vật / Kế hoạch Shot) */}
        <div className="lg:col-span-7 flex flex-col min-h-0 bg-[var(--ui-bg)]">
          {/* Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  ['video', 'Render Video 3D', Film],
                  ['characters', `Nhân vật (${scriptCharacters.length})`, Users],
                  ['plan', `Kế hoạch Shot (${activePlan.shots.length})`, ListChecks],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRightTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    rightTab === id
                      ? 'bg-[var(--ui-highlight-bg)] text-[var(--ui-highlight)] border border-[var(--ui-highlight-border)] font-semibold'
                      : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {rightTab === 'characters' && speakingCharacters.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onResetAutoSpeakerVoices}
                  disabled={voices.length === 0 || isRenderingVideo}
                  title="Gán lại giọng mặc định ưu tiên theo giới tính"
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] disabled:opacity-45 border border-[var(--ui-border)] rounded transition-colors whitespace-nowrap"
                >
                  <Wand2 className="w-3 h-3" />
                  Tự động theo giới tính
                </button>
                <button
                  type="button"
                  onClick={onRandomizeSpeakerVoices}
                  disabled={voices.length === 0 || isRenderingVideo}
                  title="Đổi ngẫu nhiên giọng nói phù hợp giới tính cho từng nhân vật"
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)] hover:bg-[var(--ui-surface-hover)] disabled:opacity-45 border border-[var(--ui-highlight-border)] rounded transition-colors whitespace-nowrap"
                >
                  <Shuffle className="w-3 h-3" />
                  Random lại
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: CHARACTERS & VOICES DETECTED FROM SCRIPT */}
          {rightTab === 'characters' && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Header Info Strip */}
              <div className="px-5 py-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-[var(--ui-text-secondary)]">
                  <strong className="text-[var(--ui-text)]">
                    Nhân vật &amp; Giọng nói trong kịch bản
                  </strong>
                  <span className="text-[var(--ui-text-muted)]"> · </span>
                  <span className="tabular-nums">
                    {speakingCharacters.length} có thoại
                    {silentCharacters.length > 0 ? ` · ${silentCharacters.length} vai phụ` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[var(--ui-text-muted)]">
                  {loadingVoices ? (
                    <span className="flex items-center gap-1 text-[var(--ui-highlight)]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Đang tải giọng đọc...
                    </span>
                  ) : (
                    <span>
                      Giọng đã chọn được dùng trực tiếp khi bấm{' '}
                      <strong className="text-[var(--ui-accent)]">Sinh Video 3D</strong>
                    </span>
                  )}
                </div>
              </div>

              {(voicesError || previewError) && (
                <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-md border border-[var(--ui-danger-border)] bg-[var(--ui-danger-bg)] px-3.5 py-2 text-xs text-[var(--ui-danger)] shrink-0">
                  <span>{previewError || voicesError}</span>
                  {voicesError && (
                    <button
                      type="button"
                      onClick={onRefreshVoices}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-danger-border)] text-[11px] font-medium hover:bg-[var(--ui-surface-2)] shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Tải lại
                    </button>
                  )}
                </div>
              )}

              {/* Character Cards List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {!parsedScript || scriptCharacters.length === 0 ? (
                  <div className="border border-dashed border-[var(--ui-border-strong)] rounded-lg p-8 text-center space-y-2 bg-[var(--ui-surface)]">
                    <Users className="w-7 h-7 text-[var(--ui-text-muted)] mx-auto" />
                    <p className="text-sm font-medium text-[var(--ui-text)]">
                      Chưa nhận diện được nhân vật nào trong kịch bản
                    </p>
                    <p className="text-xs text-[var(--ui-text-muted)] max-w-md mx-auto leading-relaxed">
                      Dán nội dung <span className="font-mono">script.md</span> hợp lệ vào khung bên
                      trái — danh sách nhân vật và giọng nói tương ứng sẽ tự động hiển thị tại đây
                      để bạn nghe thử và tùy chỉnh trước khi xuất video.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Speaking Characters Section */}
                    {speakingCharacters.length > 0 && (
                      <section className="space-y-2.5">
                        {speakingCharacters.map((char) => {
                          const assignedVoiceId = speakerVoices[char.id] || defaultVoice;
                          const selectedVoiceObj = voiceById.get(assignedVoiceId);
                          const isManual = Boolean(manualVoiceSpeakers[char.id]);
                          const isPreviewLoading = previewingCharId === char.id;
                          const isPlayingThis = playingCharId === char.id;

                          return (
                            <div
                              key={char.id}
                              className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-4 space-y-3"
                            >
                              {/* Character Identity Row */}
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-[var(--ui-text)]">
                                      {char.displayName}
                                    </span>
                                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]">
                                      {char.id}
                                    </span>
                                    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)]">
                                      {char.gender === 'female' ? 'Nữ' : 'Nam'}
                                    </span>
                                    <span className="text-[11px] font-medium tabular-nums text-[var(--ui-highlight)]">
                                      {char.lineCount} câu thoại
                                    </span>
                                  </div>
                                  <p className="text-xs text-[var(--ui-text-muted)] truncate">
                                    {char.summary}
                                  </p>
                                </div>

                                {/* Optional 3D Character Swapper */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] text-[var(--ui-text-muted)]">
                                    Nhân vật 3D:
                                  </span>
                                  <select
                                    value={char.id}
                                    disabled={isRenderingVideo}
                                    onChange={(e) => onSwapScriptCharacter(char.id, e.target.value)}
                                    title="Đổi nhân vật 3D trong kịch bản"
                                    className="max-w-[180px] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded px-2 py-1 text-[11px] text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                                  >
                                    {!char.isKnownPreset && (
                                      <option value={char.id}>{char.id} (hiện tại)</option>
                                    )}
                                    {agentGuide.characters.map((opt) => (
                                      <option key={opt.id} value={opt.id}>
                                        {opt.name} ({opt.id})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {/* Sample Dialogue Line */}
                              {char.firstLineText && (
                                <div className="text-xs text-[var(--ui-text-secondary)] bg-[var(--ui-code-bg)] border border-[var(--ui-border)] rounded px-3 py-2 line-clamp-2 italic">
                                  &ldquo;{char.firstLineText}&rdquo;
                                </div>
                              )}

                              {/* Voice Selector + Preview Row */}
                              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ui-text-secondary)] shrink-0">
                                  <Mic className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
                                  <span>Giọng nói:</span>
                                </div>

                                <select
                                  value={assignedVoiceId}
                                  disabled={isRenderingVideo || voices.length === 0}
                                  onChange={(e) => onChangeSpeakerVoice(char.id, e.target.value)}
                                  className="flex-1 min-w-[210px] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                                >
                                  {voices.length === 0 ? (
                                    <option value={assignedVoiceId}>{assignedVoiceId}</option>
                                  ) : (
                                    voices.map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {isStarredVoice(v) ? '★ ' : ''}
                                        {v.name} (
                                        {v.gender === 'female'
                                          ? 'Nữ'
                                          : v.gender === 'male'
                                            ? 'Nam'
                                            : 'Tùy'}{' '}
                                        · {v.region})
                                      </option>
                                    ))
                                  )}
                                </select>

                                <button
                                  type="button"
                                  disabled={isPreviewLoading || voices.length === 0}
                                  onClick={() => void handlePreviewVoice(char)}
                                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                                    isPlayingThis
                                      ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] border-transparent'
                                      : 'bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] text-[var(--ui-text)] border-[var(--ui-border)]'
                                  } disabled:opacity-45`}
                                >
                                  {isPreviewLoading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isPlayingThis ? (
                                    <Square className="w-3.5 h-3.5" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  )}
                                  {isPreviewLoading
                                    ? 'Đang tạo...'
                                    : isPlayingThis
                                      ? 'Dừng'
                                      : 'Nghe thử'}
                                </button>

                                <span
                                  className={`text-[10px] font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                    isManual
                                      ? 'text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)]'
                                      : 'text-[var(--ui-text-muted)] bg-[var(--ui-surface-2)] border-[var(--ui-border)]'
                                  }`}
                                >
                                  {isManual ? 'Đã chọn tay' : 'Gán tự động'}
                                </span>
                              </div>

                              {selectedVoiceObj?.description && (
                                <div className="text-[11px] text-[var(--ui-text-muted)]">
                                  {selectedVoiceObj.description}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </section>
                    )}

                    {/* Silent / Supporting Characters Section */}
                    {silentCharacters.length > 0 && (
                      <section className="space-y-2 pt-2 border-t border-[var(--ui-border)]">
                        <h3 className="text-xs font-semibold text-[var(--ui-text-secondary)]">
                          Nhân vật phụ xuất hiện trong cảnh ({silentCharacters.length})
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {silentCharacters.map((char) => (
                            <div
                              key={char.id}
                              className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-[var(--ui-text)] truncate">
                                    {char.displayName}
                                  </span>
                                  <span className="font-mono text-[10px] text-[var(--ui-text-muted)] truncate">
                                    {char.id}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--ui-text-muted)] mt-0.5">
                                  {char.appearsAsPartner ? 'Bạn diễn (partner)' : 'Quần chúng (extras)'}{' '}
                                  · Không có lời thoại
                                </div>
                              </div>
                              <select
                                value={char.id}
                                disabled={isRenderingVideo}
                                onChange={(e) => onSwapScriptCharacter(char.id, e.target.value)}
                                title="Đổi nhân vật 3D trong kịch bản"
                                className="max-w-[140px] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded px-2 py-1 text-[11px] text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)] shrink-0"
                              >
                                {!char.isKnownPreset && (
                                  <option value={char.id}>{char.id}</option>
                                )}
                                {agentGuide.characters.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: 3D VIDEO GENERATOR FROM ASSIGNED SCRIPT */}
          {rightTab === 'video' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--ui-text)]">
                      Sinh Video 3D trực tiếp từ Kịch bản
                    </h3>
                    <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
                      Kết xuất toàn bộ {selectedVideoPlan.shots.length} shot ·{' '}
                      {selectedVideoPlan.total_sec.toFixed(1)}s ·{' '}
                      {Math.max(1, Math.ceil(selectedVideoPlan.total_sec * videoFps))} khung hình ({videoFps} fps)
                      kèm tương tác nhân vật &amp; phụ đề tiếng Việt
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onPreviewOnStage}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Xem trên Sân khấu
                  </button>
                </div>

                {/* Config Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1 block">
                    <span className="text-[var(--ui-text-secondary)] block font-medium">
                      Định dạng Video
                    </span>
                    <select
                      value={videoPlanKey}
                      onChange={(e) => setVideoPlanKey(e.target.value)}
                      disabled={isRenderingVideo}
                      className="w-full bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2.5 py-2 text-xs text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                    >
                      <option value="full_9x16">
                        FULL 9:16 Dọc ({fullPlan.total_sec.toFixed(1)}s)
                      </option>
                      <option value="full_16x9">
                        FULL 16:9 Ngang ({fullPlan.total_sec.toFixed(1)}s)
                      </option>
                      {shortPlans.map((sp, i) => (
                        <option key={sp.highlight_id ?? i} value={`short_${sp.highlight_id}`}>
                          Shorts 9:16 #{i + 1} ({sp.total_sec.toFixed(1)}s)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[var(--ui-text-secondary)] block font-medium">
                      Độ phân giải
                    </span>
                    <select
                      value={videoResolution}
                      onChange={(e) => setVideoResolution(e.target.value as 'hd' | 'preview')}
                      disabled={isRenderingVideo}
                      className="w-full bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2.5 py-2 text-xs text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                    >
                      <option value="hd">Full HD (1920×1080 / 1080×1920)</option>
                      <option value="preview">Nhanh (854×480 / 540×960)</option>
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[var(--ui-text-secondary)] block font-medium">
                      Tốc độ khung hình
                    </span>
                    <select
                      value={videoFps}
                      onChange={(e) => setVideoFps(Number(e.target.value) as 24 | 30 | 60)}
                      disabled={isRenderingVideo}
                      className="w-full bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2.5 py-2 text-xs text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                    >
                      <option value={24}>24 fps (Hoạt hình điện ảnh)</option>
                      <option value={30}>30 fps (Chuẩn mượt)</option>
                      <option value={60}>60 fps (Siêu mượt · Shorts/TikTok/YouTube)</option>
                    </select>
                  </label>
                </div>

                {/* Cast Voices Quick Summary */}
                {speakingCharacters.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-3.5 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      <span className="font-medium text-[var(--ui-text-secondary)] flex items-center gap-1 shrink-0">
                        <Mic className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
                        Giọng nhân vật:
                      </span>
                      {speakingCharacters.map((c) => {
                        const vId = speakerVoices[c.id] || defaultVoice;
                        const vName = voiceById.get(vId)?.name ?? vId;
                        return (
                          <span key={c.id} className="text-[var(--ui-text)]">
                            <span className="font-medium">{c.displayName}</span>
                            <span className="text-[var(--ui-text-muted)]"> → </span>
                            <span className="text-[var(--ui-highlight)] font-medium">{vName}</span>
                          </span>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRightTab('characters')}
                      className="text-[11px] font-semibold text-[var(--ui-highlight)] hover:underline whitespace-nowrap shrink-0"
                    >
                      Đổi giọng →
                    </button>
                  </div>
                )}

                <div className="pt-1 border-t border-[var(--ui-border)]">
                  <CaptionStylePicker
                    value={captionStyle}
                    onChange={onChangeCaptionStyle}
                    disabled={isRenderingVideo}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs text-[var(--ui-text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!includeWatermark}
                        disabled={isRenderingVideo}
                        onChange={(e) => setIncludeWatermark(!e.target.checked)}
                        className="accent-[var(--ui-accent)] rounded"
                      />
                      Loại bỏ watermark
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    {isRenderingVideo ? (
                      <button
                        type="button"
                        onClick={onCancelRenderVideo}
                        className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] rounded-md transition-colors whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Hủy sinh video
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canGenerateVideo}
                        onClick={triggerVideoGeneration}
                        className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
                      >
                        <Film className="w-3.5 h-3.5" />
                        Bắt đầu Sinh Video 3D
                      </button>
                    )}
                  </div>
                </div>

                {!canGenerateVideo && (
                  <div className="text-xs text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] rounded-md px-3.5 py-2.5">
                    Kịch bản bên trái còn {errorCount} lỗi kiểm duyệt. Hãy sửa các dòng báo lỗi
                    (hoặc bấm &quot;Kịch bản mẫu chuẩn&quot;) để mở khóa nút Sinh Video 3D.
                  </div>
                )}

                {isRenderingVideo && videoProgress && (
                  <div className="space-y-2 pt-2 border-t border-[var(--ui-border)]">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[var(--ui-highlight)] font-semibold">
                        Đang kết xuất {videoProgress.shotId} · {videoProgress.env}
                      </span>
                      <span className="font-mono text-[var(--ui-text-secondary)]">
                        Khung {videoProgress.frame}/{videoProgress.totalFrames} ·{' '}
                        {videoProgress.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--ui-track)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--ui-accent)] transition-all duration-150"
                        style={{ width: `${videoProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {videoError && (
                  <div className="text-xs text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] rounded-md px-3.5 py-2.5">
                    {videoError}
                  </div>
                )}
              </div>

              {/* Rendered Video Player & Download Card */}
              {renderedVideo ? (
                <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-[var(--ui-text)]">
                        Video đã sinh xong: {renderedVideo.filename}
                      </h4>
                      <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
                        {renderedVideo.width}×{renderedVideo.height}
                        {renderedVideo.fps ? ` · ${renderedVideo.fps}fps` : ''} ·{' '}
                        {renderedVideo.durationSec.toFixed(1)}s ·{' '}
                        {(renderedVideo.blob.size / (1024 * 1024)).toFixed(2)} MB ·{' '}
                        {renderedVideo.mimeType.includes('mp4') ? 'MP4' : 'WebM'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDownloadDataUrl(renderedVideo.filename, renderedVideo.url)}
                      className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--ui-play-fg)] bg-[var(--ui-play-bg)] hover:bg-[var(--ui-play-hover)] rounded-md transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Tải Video ({renderedVideo.mimeType.includes('mp4') ? '.mp4' : '.webm'})
                    </button>
                  </div>

                  <div className="bg-[#0d0b0a] rounded-lg overflow-hidden border border-[var(--ui-border)] flex justify-center">
                    <video
                      key={renderedVideo.url}
                      src={renderedVideo.url}
                      controls
                      playsInline
                      className="max-h-[400px] w-auto max-w-full"
                    />
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-[var(--ui-border-strong)] rounded-lg p-8 text-center space-y-2 bg-[var(--ui-surface)]">
                  <Film className="w-7 h-7 text-[var(--ui-text-muted)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--ui-text)]">
                    Chưa có video được kết xuất cho kịch bản này
                  </p>
                  <p className="text-xs text-[var(--ui-text-muted)] max-w-md mx-auto leading-relaxed">
                    Gán kịch bản từ Agent vào khung bên trái, kiểm tra nhân vật &amp; giọng nói rồi
                    nhấn{' '}
                    <span className="text-[var(--ui-accent)] font-semibold">
                      Bắt đầu Sinh Video 3D
                    </span>{' '}
                    để dựng video hoàn chỉnh có chuyển cảnh, tương tác 3D và phụ đề.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DETERMINISTIC SHOT PLAN */}
          {rightTab === 'plan' && (
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ui-border)]">
              {activePlan.shots.map((shot) => {
                const isCurrent = shot.shot_id === currentShotId;
                const chunkHash = parsedScript
                  ? computeShotChunkHash(shot, parsedScript, manifest, qualityTier)
                  : '--------';
                return (
                  <div
                    key={shot.shot_id}
                    className={`px-6 py-3.5 flex items-start justify-between gap-4 transition-colors ${
                      isCurrent
                        ? 'bg-[var(--ui-accent-bg)]'
                        : 'bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToShot(shot.time.start_frame);
                        onClose();
                      }}
                      className="flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[var(--ui-highlight)]">
                          {shot.shot_id}
                        </span>
                        <span className="text-[var(--ui-text-muted)]">·</span>
                        <span className="font-mono text-[var(--ui-text-secondary)] tabular-nums">
                          {shot.time.start_sec.toFixed(1)}s–{shot.time.end_sec.toFixed(1)}s
                        </span>
                        <span className="text-[var(--ui-text-muted)]">·</span>
                        <span className="text-[var(--ui-text)] font-medium">{shot.env}</span>
                        <span className="text-[var(--ui-text-muted)]">·</span>
                        <span className="text-[var(--ui-text-secondary)]">
                          {shot.speaker}
                          {shot.partner ? ` + ${shot.partner}` : ''}
                          {shot.extras && shot.extras.length > 0
                            ? ` (+${shot.extras.length}: ${shot.extras.join(', ')})`
                            : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[var(--ui-text-muted)] flex flex-wrap gap-x-2 gap-y-0.5">
                        <span>Góc máy: {shot.camera_intent}</span>
                        <span>·</span>
                        <span>Hành động: {shot.action}</span>
                        <span>·</span>
                        <span>Mood: {shot.mood}</span>
                        {shot.holding_prop && (
                          <>
                            <span>·</span>
                            <span className="text-[var(--ui-highlight)] font-medium">
                              Đạo cụ: {shot.holding_prop}
                            </span>
                          </>
                        )}
                      </div>
                      {shot.act && shot.act.length > 0 && (
                        <div className="mt-1 text-[11px] font-mono text-[var(--ui-success)]">
                          act={shot.act.map((s) => `${s.verb}(${s.args.join(',')})`).join(';')}
                        </div>
                      )}
                      {shot.scene_objects && shot.scene_objects.length > 0 && (
                        <div className="mt-1 text-[11px] font-mono text-[var(--ui-highlight)]">
                          3D:{' '}
                          {shot.scene_objects
                            .map((o) =>
                              o.interact !== 'none' ? `${o.asset_id}[${o.interact}]` : o.asset_id
                            )
                            .join(' · ')}
                        </div>
                      )}
                      {shot.diagram && (
                        <div className="mt-1 text-[11px] font-mono text-sky-400">
                          Biểu đồ [{shot.diagram.type}
                          {shot.diagram.preset ? `:${shot.diagram.preset}` : ''}]:{' '}
                          {shot.diagram.title}
                        </div>
                      )}
                      <div className="mt-1 text-[11px] font-mono text-[var(--ui-text-muted)] tabular-nums">
                        Câu: {shot.line_ids.join(', ')} · Chunk hash: {chunkHash.slice(0, 10)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleLockShot(shot.shot_id)}
                      title={shot.locked ? 'Mở khóa shot' : 'Khóa shot (ep:plan không ghi đè)'}
                      aria-label={shot.locked ? 'Mở khóa shot' : 'Khóa shot'}
                      className={`p-2 rounded-md transition-colors shrink-0 ${
                        shot.locked
                          ? 'text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)]'
                          : 'text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)]'
                      }`}
                    >
                      {shot.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
