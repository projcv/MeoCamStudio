import React, { useEffect, useState } from 'react';
import { Button, Dialog, Select, Toast } from '../ui';
import { DevUiRoute } from './routes/DevUiRoute';
import { LibraryRoute } from './routes/LibraryRoute';
import { PublishRoute } from './routes/PublishRoute';
import { QaRoute } from './routes/QaRoute';
import { ScriptRoute } from './routes/ScriptRoute';
import { StageRoute } from './routes/StageRoute';
import { VoiceRoute } from './routes/VoiceRoute';
import { StudioProvider, useStudio } from './store/studioState';

const NAV_ITEMS = [
  { hash: '#/script', label: '1 Kịch bản' },
  { hash: '#/voice', label: '2 Giọng đọc' },
  { hash: '#/stage', label: '3 Dàn dựng' },
  { hash: '#/qa', label: '4 Kiểm tra' },
  { hash: '#/publish', label: '5 Xuất bản' },
  { hash: '#/library', label: 'Thư viện' },
] as const;

const SAVE_LABEL: Record<string, string> = {
  idle: 'Sẵn sàng',
  saving: 'Đang lưu...',
  saved: 'Đã lưu',
  conflict: 'Xung đột (409)',
  error: 'Lỗi lưu',
};

const ShellInner: React.FC = () => {
  const { state, dispatch, loadEpisode, notify } = useStudio();
  const [hash, setHash] = useState<string>(() => window.location.hash || '#/script');
  const [clearOpen, setClearOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#/script');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        dispatch({ type: 'SET_FRAME', frame: state.activeFrame + 1 });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dispatch({ type: 'SET_FRAME', frame: Math.max(0, state.activeFrame - 1) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.activeFrame, dispatch]);

  const navigate = (next: string) => {
    window.location.hash = next;
    setHash(next);
  };

  let content: React.ReactNode;
  if (hash.startsWith('#/voice')) content = <VoiceRoute onNavigate={navigate} />;
  else if (hash.startsWith('#/stage')) content = <StageRoute onNavigate={navigate} />;
  else if (hash.startsWith('#/qa')) content = <QaRoute onNavigate={navigate} />;
  else if (hash.startsWith('#/publish')) content = <PublishRoute />;
  else if (hash.startsWith('#/library')) content = <LibraryRoute />;
  else if (hash.startsWith('#/dev/ui')) content = <DevUiRoute />;
  else content = <ScriptRoute onNavigate={navigate} />;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <header className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="font-display text-base font-bold text-[var(--accent)]">Méo Cam Studio</span>
          <Select
            aria-label="Chọn tập"
            value={state.activeSlug}
            onChange={(e) => void loadEpisode(e.target.value)}
            className="max-w-[220px]"
          >
            {state.episodes.length === 0 ? (
              <option value={state.activeSlug}>{state.activeSlug}</option>
            ) : (
              state.episodes.map((ep) => (
                <option key={ep.slug} value={ep.slug}>
                  {ep.slug}
                </option>
              ))
            )}
          </Select>
          <span className="text-xs text-[var(--text-muted)]">{SAVE_LABEL[state.saveState]}</span>
        </div>

        <div className="flex items-center gap-2">
          <Select
            aria-label="Tỉ lệ khung hình"
            value={state.aspect}
            onChange={(e) => dispatch({ type: 'SET_ASPECT', aspect: e.target.value as '9:16' | '16:9' })}
          >
            <option value="9:16">9:16</option>
            <option value="16:9">16:9</option>
          </Select>
          <Button
            size="sm"
            onClick={() => dispatch({ type: 'SET_THEME', theme: state.theme === 'dark' ? 'light' : 'dark' })}
          >
            {state.theme === 'dark' ? 'Sáng' : 'Tối'}
          </Button>
          <Button size="sm" onClick={() => setClearOpen(true)}>
            ⋯
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          aria-label="Điều hướng chính"
          className="order-2 flex shrink-0 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)] p-2 md:order-1 md:w-[176px] md:flex-col md:border-r md:border-t-0"
        >
          {NAV_ITEMS.map((item) => {
            const active = hash.startsWith(item.hash) || (item.hash === '#/script' && !NAV_ITEMS.some((n) => hash.startsWith(n.hash)) && !hash.startsWith('#/dev/ui'));
            return (
              <button
                key={item.hash}
                type="button"
                onClick={() => navigate(item.hash)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3 text-left text-xs font-medium transition-colors cursor-pointer md:mb-1 md:w-full ${
                  active
                    ? 'bg-[var(--ui-accent-bg)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <a
            href="?ui=old"
            className="mt-auto hidden rounded-lg px-3 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text)] md:block"
          >
            Giao diện cũ (?ui=old)
          </a>
        </nav>

        <main className="order-1 min-h-0 flex-1 overflow-auto md:order-2">{content}</main>
      </div>

      <Dialog
        open={clearOpen}
        title="Xoá dữ liệu tạm"
        onClose={() => setClearOpen(false)}
        footer={
          <>
            <Button onClick={() => setClearOpen(false)}>Huỷ</Button>
            <Button
              variant="danger"
              onClick={() => {
                localStorage.clear();
                setClearOpen(false);
                notify('Đã xoá bộ nhớ tạm trình duyệt (không xoá file WAV của tập trên ổ đĩa).', 'info');
              }}
            >
              Xoá bộ nhớ tạm
            </Button>
          </>
        }
      >
        Thao tác này chỉ xoá cache trên trình duyệt (`localStorage`). Các file `script.md` và `audio/*.wav` trên ổ đĩa được giữ nguyên an toàn.
      </Dialog>

      <Toast
        message={state.toast?.message ?? null}
        tone={state.toast?.tone}
        onDismiss={() => dispatch({ type: 'SET_TOAST', toast: null })}
      />
    </div>
  );
};

export const AppShell: React.FC = () => (
  <StudioProvider>
    <ShellInner />
  </StudioProvider>
);
