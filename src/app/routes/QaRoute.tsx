import React, { useState } from 'react';
import { Button, EmptyState, Panel, Progress } from '../../ui';
import { useStudio } from '../store/studioState';

export const QaRoute: React.FC<{ onNavigate: (hash: string) => void }> = ({ onNavigate }) => {
  const { state, notify } = useStudio();
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const runContactSheet = async () => {
    setRunning(true);
    try {
      const fmt = state.aspect === '9:16' ? '9x16' : '16x9';
      const res = await fetch('/api/render/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'sheet',
          ep: state.activeSlug,
          format: fmt,
          fps: state.outputFps,
        }),
      });
      if (!res.ok) {
        notify('Không thể khởi chạy contact sheet QA.', 'error');
        return;
      }
      setSheetUrl(`/product/${encodeURIComponent(state.activeSlug)}/sheet-${fmt}.png?t=${Date.now()}`);
      notify('Đã gửi yêu cầu tạo bảng ảnh QA.', 'success');
    } catch {
      notify('Lỗi kết nối tới server render.', 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 p-4 lg:grid-cols-[320px_1fr]">
      <Panel
        title="Kiểm tra QA (§7)"
        actions={
          <Button variant="primary" size="sm" disabled={running} onClick={() => void runContactSheet()}>
            Chạy kiểm tra
          </Button>
        }
      >
        <ul className="flex flex-col gap-2 text-xs">
          {[
            'speaker-safe (đầu trong vùng an toàn)',
            'speaker-size (≥ 25% chiều cao ở close/medium)',
            'speaker-occluded (che mặt ≤ 10%)',
            'speaker-facing (không quay lưng trừ khi yêu cầu)',
            'caption-face (phụ đề không đè mặt)',
            'camera-volume (không xuyên tường / khoảng trống)',
          ].map((label) => (
            <li key={label} className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-[var(--text)]">
              {label}
            </li>
          ))}
        </ul>
        {running ? (
          <div className="mt-4">
            <Progress value={50} label="Đang tạo bảng ảnh QA..." />
          </div>
        ) : null}
      </Panel>

      <Panel title="Bảng ảnh các shot (Contact Sheet)">
        {sheetUrl ? (
          <img
            src={sheetUrl}
            alt="Contact sheet QA"
            className="max-h-[70vh] w-full rounded-lg border border-[var(--border)] object-contain"
          />
        ) : (
          <EmptyState
            title="Chưa chạy contact sheet"
            description="Nhấn “Chạy kiểm tra” để render ảnh từng shot của tập hiện tại."
            action={<Button onClick={() => onNavigate('#/stage')}>Mở Dàn dựng</Button>}
          />
        )}
      </Panel>
    </div>
  );
};
