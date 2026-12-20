import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Film,
  ListChecks,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Unlock,
  X,
} from 'lucide-react';
import type { ScriptValidationIssue } from '../../pipeline/scriptParser';
import { computeShotChunkHash } from '../../pipeline/planner';
import type { PackManifest, ParsedScript, ShotPlan } from '../../studio-core/src/schemas';
import type { QualityTier } from '../../studio-core/src/tokens/tokens';
import type { AgentGuideData } from '../studio/agentScriptGuide';
import type { CaptionStyleId } from '../studio/karaokeCaption';
import { CaptionStylePicker } from './CaptionStylePicker';
import type { RenderedEpisodeVideo, VideoRenderProgress } from './StudioViewport3D';

type RightPanelTab = 'guide' | 'video' | 'plan';
type GuideSectionFilter =
  | 'all'
  | 'syntax'
  | 'characters'
  | 'scenes'
  | 'cameras'
  | 'objects3d'
  | 'props'
  | 'verbs'
  | 'fx_sfx';

export interface ScriptVideoGenerationRequest {
  planKey: string;
  includeCaptions: boolean;
  captionStyle?: CaptionStyleId;
  includeWatermark?: boolean;
  fps: 24 | 30;
  resolution: 'hd' | 'preview';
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
  const [guideFilter, setGuideFilter] = useState<GuideSectionFilter>('all');
  const [guideQuery, setGuideQuery] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [skillFormat, setSkillFormat] = useState<'9x16' | '16x9'>('9x16');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [videoPlanKey, setVideoPlanKey] = useState<string>('full_9x16');
  const [includeWatermark, setIncludeWatermark] = useState<boolean>(false);
  const [videoFps, setVideoFps] = useState<24 | 30>(30);
  const [videoResolution, setVideoResolution] = useState<'hd' | 'preview'>('hd');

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

  const q = guideQuery.trim().toLowerCase();

  const filteredCharacters = useMemo(() => {
    if (!q) return agentGuide.characters;
    return agentGuide.characters.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
    );
  }, [agentGuide.characters, q]);

  const filteredScenes = useMemo(() => {
    if (!q) return agentGuide.scenes;
    return agentGuide.scenes.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.stageMarks.some((m) => m.toLowerCase().includes(q))
    );
  }, [agentGuide.scenes, q]);

  const filteredCameras = useMemo(() => {
    if (!q) return agentGuide.cameras;
    return agentGuide.cameras.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.labelVi.toLowerCase().includes(q) ||
        c.descriptionVi.toLowerCase().includes(q)
    );
  }, [agentGuide.cameras, q]);

  const filteredObjects3D = useMemo(() => {
    if (!q) return agentGuide.objects3d;
    return agentGuide.objects3d.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.name.toLowerCase().includes(q) ||
        o.categoryLabel.toLowerCase().includes(q) ||
        o.subCategory.toLowerCase().includes(q) ||
        o.defaultInteract.toLowerCase().includes(q)
    );
  }, [agentGuide.objects3d, q]);

  const filteredProps = useMemo(() => {
    if (!q) return agentGuide.props;
    return agentGuide.props.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.labelVi.toLowerCase().includes(q) ||
        p.themeLabel.toLowerCase().includes(q) ||
        p.verbs.some((v) => v.toLowerCase().includes(q))
    );
  }, [agentGuide.props, q]);

  const filteredVerbs = useMemo(() => {
    if (!q) return agentGuide.verbs;
    return agentGuide.verbs.filter(
      (v) =>
        v.verb.toLowerCase().includes(q) ||
        v.syntax.toLowerCase().includes(q) ||
        v.descriptionVi.toLowerCase().includes(q)
    );
  }, [agentGuide.verbs, q]);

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
        setPasteNotice('Đã dán kịch bản mới vào trình soạn thảo.');
      }
    } catch {
      setPasteNotice('Trình duyệt chặn đọc clipboard — hãy nhấn Ctrl+V trực tiếp vào khung kịch bản.');
    }
    window.setTimeout(() => setPasteNotice(null), 3000);
  };

  const appendToScript = (snippet: string) => {
    const trimmed = scriptMarkdown.trimEnd();
    onChangeScript(`${trimmed}\n${snippet}\n`);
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
            Skill AI Đạo diễn, Kịch bản & Render Video 3D
          </h2>
          <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
            {parsedScript
              ? `${activePlan.shots.length} shot · ${activePlan.total_sec.toFixed(1)}s · ${agentGuide.characters.length} nhân vật · ${agentGuide.scenes.length} cảnh 3D · ${agentGuide.objects3d.length} vật thể 3D · ${agentGuide.cameras.length} góc quay`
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

        {/* RIGHT COLUMN (7/12): 3 Studio Tabs (Agent Guide / Video Generator / Shot Plan) */}
        <div className="lg:col-span-7 flex flex-col min-h-0 bg-[var(--ui-bg)]">
          {/* Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  ['video', 'Render Video 3D', Film],
                  ['guide', 'Skill AI & Kho tài nguyên', BookOpen],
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

            {rightTab === 'guide' && (
              <button
                type="button"
                onClick={() =>
                  onDownloadTextFile('studio-3d-director-SKILL.md', agentPromptMarkdown)
                }
                className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3 h-3" />
                Tải SKILL.md
              </button>
            )}
          </div>

          {/* TAB 1: AGENT SKILL & COMPLETE 3D INVENTORY */}
          {rightTab === 'guide' && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Workflow Strip + Search + Sub-filters */}
              <div className="px-5 py-3.5 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] space-y-3 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ui-text-secondary)]">
                  <span>
                    <strong className="text-[var(--ui-text)]">Quy trình 3 bước:</strong> 1. Chép{' '}
                    <span className="font-mono font-medium text-[var(--ui-highlight)]">
                      SKILL.md
                    </span>{' '}
                    gửi AI sinh kịch bản · 2. Dán{' '}
                    <span className="font-mono font-medium text-[var(--ui-highlight)]">
                      script.md
                    </span>{' '}
                    vào khung trái · 3. Bấm{' '}
                    <strong className="text-[var(--ui-accent)]">Sinh Video 3D</strong>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ui-text-muted)] tabular-nums">
                    Nhấn mục bất kỳ để chèn nhanh
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-[var(--ui-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={guideQuery}
                      onChange={(e) => setGuideQuery(e.target.value)}
                      placeholder="Tìm nhân vật, cảnh, góc quay, vật thể 3D (vd: corgi, motorbike, ots, tea_cup)..."
                      className="w-full bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md pl-8 pr-3 py-1.5 text-xs text-[var(--ui-text)] placeholder:text-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['all', 'Tất cả'],
                        ['syntax', 'Cú pháp'],
                        ['characters', `Nhân vật (${agentGuide.characters.length})`],
                        ['scenes', `Bối cảnh (${agentGuide.scenes.length})`],
                        ['cameras', `Góc quay (${agentGuide.cameras.length})`],
                        ['objects3d', `Vật thể 3D (${agentGuide.objects3d.length})`],
                        ['props', `Đạo cụ IK (${agentGuide.props.length})`],
                        ['verbs', `Tương tác (${agentGuide.verbs.length})`],
                        ['fx_sfx', 'FX & SFX'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setGuideFilter(id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          guideFilter === id
                            ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                            : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] border border-[var(--ui-border)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Scrollable Guide Content */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
                {/* Section A: Syntax & Mood-Action Contract */}
                {(guideFilter === 'all' || guideFilter === 'syntax') && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                      Quy ước cú pháp script.md (Cảnh, Nhiều nhân vật, Góc quay & Vật thể 3D)
                    </h3>
                    <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-3.5 space-y-2.5 text-xs">
                      <div className="font-mono text-[11px] text-[var(--ui-text)] leading-relaxed bg-[var(--ui-code-bg)] p-2.5 rounded border border-[var(--ui-border)] overflow-x-auto space-y-1">
                        <div>## @scene old_study time=dusk</div>
                        <div className="text-[var(--ui-text-secondary)]">
                          @bgm bgm_storytelling_lantern
                        </div>
                        <div className="text-[var(--ui-highlight)]">
                          @object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk
                          interact=follow_character actor=speaker
                        </div>
                        <div>
                          {
                            '{#L001 mood=neutral speaker=host_meocam partner=ong_giao extras=ba_lao cam=ots visual=oil_lamp+tea_cup action=walk act=walk_to(chair_spot);sit(chair_spot);pick_up(tea_cup);drink(tea_cup) fx=smoke_curl sfx=footsteps_wood} Nội dung lời thoại...'
                          }
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-[var(--ui-text-secondary)]">
                        {agentGuide.moodActions.map((row) => (
                          <div
                            key={row.mood}
                            className="bg-[var(--ui-surface-2)] rounded px-2.5 py-1.5 border border-[var(--ui-border)]"
                          >
                            <span className="font-mono font-semibold text-[var(--ui-highlight)]">
                              mood={row.mood}
                            </span>
                            <span className="text-[var(--ui-text-muted)]"> → </span>
                            <span className="font-mono text-[var(--ui-text)]">
                              {row.actions.join(', ')}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-[var(--ui-text-muted)]">
                        Thẻ biểu cảm hỗ trợ trong lời thoại:{' '}
                        <span className="font-mono text-[var(--ui-text-secondary)]">
                          {agentGuide.supportedVoiceTags.map((t) => `[${t}]`).join(' · ')}
                        </span>
                      </div>
                    </div>
                  </section>
                )}

                {/* Section B: Characters */}
                {(guideFilter === 'all' || guideFilter === 'characters') && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                        Nhân vật trong dự án ({filteredCharacters.length})
                      </h3>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Dùng cho speaker= hoặc partner=
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {filteredCharacters.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => appendToScript(c.insertSnippet)}
                          className="text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-text)] truncate">
                              {c.id}
                            </span>
                            <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--ui-highlight)] shrink-0">
                              {c.source === 'custom' ? 'Tự tạo' : 'Chuẩn'}
                              <Plus className="w-3 h-3 opacity-70 group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ui-text-secondary)] truncate mt-0.5">
                            {c.name} · {c.summary}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section C: Scenes & Stage Marks */}
                {(guideFilter === 'all' || guideFilter === 'scenes') && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                        Bối cảnh 3D & Điểm đứng Stage Marks ({filteredScenes.length})
                      </h3>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Dùng cho ## @scene &lt;id&gt; time=day|dusk|night
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {filteredScenes.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => appendToScript(`\n${s.insertSnippet}`)}
                          className="text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-text)] truncate">
                              {s.id}
                            </span>
                            <span className="flex items-center gap-1 text-[10px] text-[var(--ui-text-muted)] shrink-0">
                              time={s.defaultTime}
                              <Plus className="w-3 h-3 text-[var(--ui-highlight)] opacity-70 group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ui-text-secondary)] truncate mt-0.5">
                            {s.label}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate mt-0.5">
                            Marks: {s.stageMarks.join(', ')}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section C2: Camera Angles */}
                {(guideFilter === 'all' || guideFilter === 'cameras') && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                        Góc quay Camera 3D ({filteredCameras.length})
                      </h3>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Dùng cho cam=&lt;góc_máy&gt; trong dòng thoại
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      {filteredCameras.map((cam) => (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() => appendToScript(cam.insertSnippet)}
                          className="text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-highlight)] truncate">
                              cam={cam.id}
                            </span>
                            <Plus className="w-3 h-3 text-[var(--ui-highlight)] opacity-70 group-hover:opacity-100 shrink-0" />
                          </div>
                          <div className="text-[11px] font-medium text-[var(--ui-text)] mt-0.5">
                            {cam.labelVi}
                          </div>
                          <div className="text-[10px] text-[var(--ui-text-muted)] line-clamp-2 mt-0.5">
                            {cam.descriptionVi}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section C3: All 82+ Shared 3D Objects */}
                {(guideFilter === 'all' || guideFilter === 'objects3d') && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                        Thư viện Vật thể 3D & Tương tác ({filteredObjects3D.length})
                      </h3>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Chèn dòng @object vào cảnh (tự render 3D + tương tác)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {filteredObjects3D.map((obj) => (
                        <button
                          key={obj.id}
                          type="button"
                          onClick={() => appendToScript(obj.insertSnippet)}
                          className="text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-highlight)] truncate">
                              {obj.id}
                            </span>
                            <span className="flex items-center gap-1 text-[10px] text-[var(--ui-text-muted)] shrink-0">
                              {obj.categoryLabel}
                              <Plus className="w-3 h-3 text-[var(--ui-highlight)] opacity-70 group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ui-text-secondary)] truncate mt-0.5">
                            {obj.name} ·{' '}
                            <span className="font-mono text-[var(--ui-text-muted)]">
                              interact={obj.defaultInteract}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section D: All 36 Interactive Props */}
                {(guideFilter === 'all' || guideFilter === 'props') && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                        Đạo cụ & Nội thất tương tác ({filteredProps.length})
                      </h3>
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Dùng cho visual= và act=pick_up/drink/read/hold
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {filteredProps.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => appendToScript(p.insertSnippet)}
                          className="text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 transition-colors group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-highlight)] truncate">
                              {p.id}
                            </span>
                            <span className="flex items-center gap-1 text-[10px] text-[var(--ui-text-muted)] shrink-0">
                              {p.themeLabel}
                              <Plus className="w-3 h-3 text-[var(--ui-highlight)] opacity-70 group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ui-text-secondary)] truncate mt-0.5">
                            {p.labelVi} ·{' '}
                            <span className="font-mono text-[var(--ui-text-muted)]">
                              {p.verbs.join(', ')}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section E: 13 Interaction Verbs */}
                {(guideFilter === 'all' || guideFilter === 'verbs') && (
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                      13 Động từ tương tác cảnh IK ({filteredVerbs.length})
                    </h3>
                    <div className="space-y-1.5">
                      {filteredVerbs.map((v) => (
                        <button
                          key={v.verb}
                          type="button"
                          onClick={() =>
                            appendToScript(
                              `{#L099 mood=neutral speaker=host_meocam visual=tea_cup action=hold act=${v.syntax}} Thực hiện hành động ${v.verb}.`
                            )
                          }
                          className="w-full text-left bg-[var(--ui-surface)] hover:bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-border-strong)] rounded-md px-3 py-2 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-semibold text-[var(--ui-highlight)]">
                              {v.syntax}
                            </span>
                            <span className="text-[var(--ui-text-muted)]"> · </span>
                            <span className="text-xs text-[var(--ui-text-secondary)]">
                              {v.descriptionVi}
                            </span>
                          </div>
                          <Plus className="w-3.5 h-3.5 text-[var(--ui-highlight)] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Section F: FX2D & SFX */}
                {(guideFilter === 'all' || guideFilter === 'fx_sfx') && (
                  <section className="space-y-3">
                    <h3 className="text-xs font-semibold text-[var(--ui-highlight)]">
                      Hiệu ứng 2D (fx=) & Âm thanh (sfx=)
                    </h3>
                    <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-3.5 space-y-3 text-xs">
                      <div>
                        <div className="text-[11px] font-medium text-[var(--ui-text-secondary)] mb-1.5">
                          fx= ({agentGuide.fxTypes.length} hiệu ứng biểu cảm)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {agentGuide.fxTypes.map((fx) => (
                            <button
                              key={fx.id}
                              type="button"
                              title={fx.labelVi}
                              onClick={() =>
                                appendToScript(
                                  `{#L099 mood=witty speaker=host_meocam visual=host action=talk fx=${fx.id}} Minh họa hiệu ứng ${fx.labelVi}.`
                                )
                              }
                              className="px-2 py-1 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] font-mono text-[11px] text-[var(--ui-text)] transition-colors"
                            >
                              {fx.id}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="border-t border-[var(--ui-border)] pt-3">
                        <div className="text-[11px] font-medium text-[var(--ui-text-secondary)] mb-1.5">
                          sfx= ({agentGuide.sfxIds.length} hiệu ứng âm thanh)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {agentGuide.sfxIds.map((sfx) => (
                            <button
                              key={sfx.id}
                              type="button"
                              onClick={() =>
                                appendToScript(
                                  `{#L099 mood=dramatic speaker=host_meocam visual=host action=talk sfx=${sfx.id}} Âm thanh ${sfx.id} vang lên.`
                                )
                              }
                              className="px-2 py-1 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] font-mono text-[11px] text-[var(--ui-highlight)] transition-colors"
                            >
                              {sfx.id}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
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
                      {selectedVideoPlan.total_sec.toFixed(1)}s · {selectedVideoPlan.total_frames}{' '}
                      khung hình kèm tương tác nhân vật & phụ đề tiếng Việt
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
                      onChange={(e) => setVideoFps(Number(e.target.value) as 24 | 30)}
                      disabled={isRenderingVideo}
                      className="w-full bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2.5 py-2 text-xs text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                    >
                      <option value={24}>24 fps (Hoạt hình chuẩn)</option>
                      <option value={30}>30 fps (Mượt tối đa)</option>
                    </select>
                  </label>
                </div>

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
                        {renderedVideo.width}×{renderedVideo.height} ·{' '}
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
                    Gán kịch bản từ Agent vào khung bên trái, kiểm tra đạt 0 lỗi rồi nhấn{' '}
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
