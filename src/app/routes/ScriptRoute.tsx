import React, { useState } from 'react';
import { Button, EmptyState, Panel } from '../../ui';
import { useStudio } from '../store/studioState';

export const ScriptRoute: React.FC<{ onNavigate: (hash: string) => void }> = ({ onNavigate }) => {
  const { state, dispatch, saveScriptNow, notify } = useStudio();
  const [helperOpen, setHelperOpen] = useState(false);

  const errors = state.issues.filter((i) => i.severity === 'error');
  const warnings = state.issues.filter((i) => i.severity === 'warning');

  return (
    <div className="grid h-full grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_320px]">
      <Panel
        title={`Kịch bản: ${state.activeSlug}`}
        className="flex min-h-0 flex-col"
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setHelperOpen((v) => !v)}>
              Trợ lý viết
            </Button>
            <Button size="sm" onClick={() => void saveScriptNow()}>
              Lưu ngay
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate('#/voice')}>
              Tiếp: Giọng đọc
            </Button>
          </div>
        }
      >
        {helperOpen ? (
          <div className="mb-3 flex flex-wrap gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText('Đọc .agents/skills/meocam-studio/SKILL.md trước khi viết script.md.');
                notify('Đã sao chép hướng dẫn SKILL.md', 'success');
              }}
            >
              Sao chép chỉ dẫn AI
            </Button>
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(state.scriptMarkdown);
                notify('Đã sao chép nội dung kịch bản', 'success');
              }}
            >
              Sao chép script.md
            </Button>
          </div>
        ) : null}
        <textarea
          aria-label="Trình soạn thảo script.md"
          value={state.scriptMarkdown}
          onChange={(e) => dispatch({ type: 'SET_SCRIPT', markdown: e.target.value })}
          spellCheck={false}
          className="min-h-[420px] flex-1 resize-none rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-sm leading-relaxed text-[var(--text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        />
      </Panel>

      <div className="flex flex-col gap-4 overflow-y-auto">
        <Panel title={`Kiểm tra cú pháp (${errors.length} lỗi, ${warnings.length} cảnh báo)`}>
          {state.issues.length === 0 ? (
            <EmptyState
              title="Kịch bản hợp lệ"
              description="Không có lỗi cú pháp hoặc cảnh báo nào."
            />
          ) : (
            <ul className="flex flex-col gap-2 text-xs">
              {state.issues.slice(0, 30).map((issue, idx) => (
                <li
                  key={`${issue.code}-${idx}`}
                  className={`rounded-lg border p-2.5 ${
                    issue.severity === 'error'
                      ? 'border-[var(--error)] text-[var(--text)]'
                      : 'border-[var(--warning)] text-[var(--text)]'
                  }`}
                >
                  <div className="font-semibold">
                    {issue.lineId ?? `Dòng ${issue.lineNumber ?? '?'}`} · {issue.code}
                  </div>
                  <div className="mt-0.5 text-[var(--text-muted)]">{issue.message}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Danh sách shot (${state.plan?.shots.length ?? 0})`}>
          {!state.plan ? (
            <p className="text-xs text-[var(--text-muted)]">Sửa lỗi kịch bản để sinh danh sách shot.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-xs">
              {state.plan.shots.map((shot) => (
                <li
                  key={shot.shot_id}
                  className="flex items-center justify-between rounded-lg bg-[var(--surface-2)] px-3 py-2"
                >
                  <span className="font-medium">{shot.shot_id} · {shot.env}</span>
                  <span className="text-[var(--text-muted)]">{shot.camera_intent}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};
