import React, { useMemo } from 'react';
import { Button, EmptyState, Panel } from '../../ui';
import { useStudio } from '../store/studioState';

export const VoiceRoute: React.FC<{ onNavigate: (hash: string) => void }> = ({ onNavigate }) => {
  const { state, notify } = useStudio();
  const lines = state.parsedScript?.lines ?? [];

  const speakers = useMemo(() => {
    const set = new Set<string>();
    for (const l of lines) set.add(l.speaker);
    return Array.from(set);
  }, [lines]);

  return (
    <div className="grid h-full grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_290px]">
      <Panel
        title={`Bảng giọng đọc (${lines.length} câu)`}
        className="overflow-y-auto"
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => notify('Để tạo WAV mới, dùng máy chủ VieNeu-TTS cục bộ (/api/tts/*).', 'info')}
          >
            Tạo giọng còn thiếu
          </Button>
        }
      >
        {lines.length === 0 ? (
          <EmptyState
            title="Chưa có câu thoại"
            description="Hãy mở mục Kịch bản để tải hoặc viết script.md."
            action={<Button onClick={() => onNavigate('#/script')}>Về Kịch bản</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Nhân vật</th>
                  <th className="py-2 pr-3">Nội dung</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const hasAudio = Boolean(state.ttsMap[line.id]?.audioUrl);
                  return (
                    <tr key={line.id} className="border-b border-[var(--border)]">
                      <td className="py-2.5 pr-3 font-mono">{line.id}</td>
                      <td className="py-2.5 pr-3">{line.speaker}</td>
                      <td className="py-2.5 pr-3 text-[var(--text)]">{line.displayText}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            hasAudio
                              ? 'bg-[var(--ui-success-bg)] text-[var(--success)]'
                              : 'bg-[var(--ui-warning-bg)] text-[var(--warning)]'
                          }`}
                        >
                          {hasAudio ? 'Đã có WAV' : 'Chưa có'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Giọng theo nhân vật">
        {speakers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Không có nhân vật nào.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-xs">
            {speakers.map((sp) => (
              <li
                key={sp}
                className="flex items-center justify-between rounded-lg bg-[var(--surface-2)] px-3 py-2"
              >
                <span className="font-medium">{sp}</span>
                <span className="text-[var(--text-muted)]">Tự động gán</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
