import { Lock, Unlock, X, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import type { ScriptValidationIssue } from '../../pipeline/scriptParser';
import { computeShotChunkHash } from '../../pipeline/planner';
import type { PackManifest, ParsedScript, ShotPlan } from '../../studio-core/src/schemas';
import type { QualityTier } from '../../studio-core/src/tokens/tokens';

interface ScriptPlannerDrawerProps {
  scriptMarkdown: string;
  onChangeScript: (next: string) => void;
  onResetScript: () => void;
  parsedScript: ParsedScript | null;
  issues: ScriptValidationIssue[];
  plan: ShotPlan;
  manifest: PackManifest;
  qualityTier: QualityTier;
  currentShotId: string;
  onJumpToShot: (startFrame: number) => void;
  onToggleLockShot: (shotId: string) => void;
  onClose: () => void;
}

export function ScriptPlannerDrawer({
  scriptMarkdown,
  onChangeScript,
  onResetScript,
  parsedScript,
  issues,
  plan,
  manifest,
  qualityTier,
  currentShotId,
  onJumpToShot,
  onToggleLockShot,
  onClose,
}: ScriptPlannerDrawerProps) {
  const errorCount = issues.filter((i) => i.severity === 'error').length;

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[#141210] border-t border-white/10 flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2eb]">
            Kịch bản & Lập kế hoạch Shot
          </h2>
          <p className="text-xs text-[#9c9286] mt-0.5 tabular-nums">
            {parsedScript
              ? `${parsedScript.frontmatter.slug} · ${parsedScript.lines.length} câu thoại · ${plan.shots.length} shot · ${plan.total_sec.toFixed(1)}s`
              : 'Kịch bản có lỗi cú pháp cần chỉnh sửa'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetScript}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6cec2] bg-[#24201c] hover:bg-[#302a25] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục mẫu
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng kịch bản"
            className="p-2 text-[#9c9286] hover:text-[#f5f2eb] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* Left: Live script.md editor + Zod validation log */}
        <div className="flex flex-col min-h-0">
          <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-[#1a1714]">
            <span className="text-xs font-medium text-[#d6cec2]">script.md (Chỉnh sửa trực tiếp)</span>
            <span
              className={`flex items-center gap-1.5 text-xs font-medium tabular-nums ${
                errorCount === 0 ? 'text-[#4ade80]' : 'text-[#f87171]'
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
                  {errorCount} lỗi kiểm duyệt
                </>
              )}
            </span>
          </div>

          <textarea
            value={scriptMarkdown}
            onChange={(e) => onChangeScript(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full bg-[#141210] text-[#ede7dd] font-mono text-xs leading-relaxed p-5 resize-none focus:outline-none"
          />

          {issues.length > 0 && (
            <div className="max-h-40 overflow-y-auto border-t border-white/10 bg-[#1c1412] px-5 py-3 space-y-1.5">
              {issues.map((issue, idx) => (
                <div key={`${issue.code}-${idx}`} className="text-xs text-[#fca5a5] flex gap-2">
                  <span className="font-mono text-[#f87171] shrink-0">
                    {issue.lineId ? `[${issue.lineId}]` : `L${issue.lineNumber ?? 1}`}
                  </span>
                  <span>{issue.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Deterministic shot-plan.json table with chunk cache hash & lock toggle */}
        <div className="flex flex-col min-h-0 bg-[#171411]">
          <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-[#1a1714]">
            <span className="text-xs font-medium text-[#d6cec2]">
              shot-plan.json ({plan.format === 'short_9x16' ? 'Shorts 9:16' : 'FULL 16:9'})
            </span>
            <span className="text-xs text-[#9c9286] tabular-nums">
              Nhấn shot để nhảy tới khung hình trên sân khấu
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {plan.shots.map((shot) => {
              const isCurrent = shot.shot_id === currentShotId;
              const chunkHash = parsedScript
                ? computeShotChunkHash(shot, parsedScript, manifest, qualityTier)
                : '--------';
              return (
                <div
                  key={shot.shot_id}
                  className={`px-6 py-3.5 flex items-start justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-[#f97316]/12' : 'hover:bg-white/[0.03]'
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
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#ffd84a]">
                        {shot.shot_id}
                      </span>
                      <span className="text-[#787066]">·</span>
                      <span className="font-mono text-[#b8afa3] tabular-nums">
                        {shot.time.start_sec.toFixed(1)}s–{shot.time.end_sec.toFixed(1)}s
                      </span>
                      <span className="text-[#787066]">·</span>
                      <span className="text-[#f5f2eb] font-medium">{shot.env}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#9c9286] flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>Góc máy: {shot.camera_intent}</span>
                      <span>·</span>
                      <span>Hành động: {shot.action}</span>
                      <span>·</span>
                      <span>Mood: {shot.mood}</span>
                      {shot.holding_prop && (
                        <>
                          <span>·</span>
                          <span className="text-[#fdba74]">Cầm: {shot.holding_prop}</span>
                        </>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-[#787066] tabular-nums">
                      Câu: {shot.line_ids.join(', ')} · Chunk hash: {chunkHash.slice(0, 10)}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleLockShot(shot.shot_id)}
                    title={shot.locked ? 'Mở khóa shot' : 'Khóa shot (ep:plan không ghi đè)'}
                    className={`p-2 rounded-md transition-colors shrink-0 ${
                      shot.locked
                        ? 'text-[#ffd84a] bg-[#ffd84a]/10'
                        : 'text-[#787066] hover:text-[#d6cec2]'
                    }`}
                  >
                    {shot.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
