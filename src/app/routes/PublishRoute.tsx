import React, { useEffect, useState } from 'react';
import { Button, Field, Panel, Progress, Select } from '../../ui';
import { useStudio } from '../store/studioState';

interface JobStatus {
  id: string;
  status: 'running' | 'done' | 'failed' | 'canceled';
  progressPercent: number;
  currentFrame: number;
  totalFrames: number;
  outputUrl: string | null;
  error: string | null;
}

export const PublishRoute: React.FC = () => {
  const { state, dispatch, notify } = useStudio();
  const [allowMute, setAllowMute] = useState(false);
  const [job, setJob] = useState<JobStatus | null>(null);

  useEffect(() => {
    if (!state.activeJobId) return;
    let alive = true;
    const timer = window.setInterval(() => {
      void fetch(`/api/render/jobs/${encodeURIComponent(state.activeJobId!)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: JobStatus | null) => {
          if (!alive || !data) return;
          setJob(data);
          if (data.status !== 'running') {
            dispatch({ type: 'SET_ACTIVE_JOB', jobId: null });
          }
        })
        .catch(() => {});
    }, 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [state.activeJobId, dispatch]);

  const startRender = async () => {
    try {
      const res = await fetch('/api/render/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'video',
          ep: state.activeSlug,
          format: state.aspect === '9:16' ? '9x16' : '16x9',
          fps: state.outputFps,
          allowMute,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        notify(err.error ?? 'Không thể bắt đầu render.', 'error');
        return;
      }
      const created = (await res.json()) as JobStatus;
      setJob(created);
      dispatch({ type: 'SET_ACTIVE_JOB', jobId: created.id });
      notify('Đã bắt đầu render MP4.', 'success');
    } catch {
      notify('Lỗi kết nối server render.', 'error');
    }
  };

  const cancelRender = async () => {
    if (!job || job.status !== 'running') return;
    await fetch(`/api/render/jobs/${encodeURIComponent(job.id)}`, { method: 'DELETE' });
    dispatch({ type: 'SET_ACTIVE_JOB', jobId: null });
    notify('Đã huỷ tác vụ render.', 'warning');
  };

  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 p-4 md:grid-cols-2">
      <Panel
        title="Xuất video MP4 (H.264 / AAC 48kHz)"
        className="flex flex-col gap-3"
        actions={
          <Button
            variant="primary"
            disabled={job?.status === 'running'}
            onClick={() => void startRender()}
          >
            Render video
          </Button>
        }
      >
        <Field label="Định dạng">
          <Select
            value={state.aspect}
            onChange={(e) => dispatch({ type: 'SET_ASPECT', aspect: e.target.value as '9:16' | '16:9' })}
          >
            <option value="9:16">Dọc 9:16 (1080×1920)</option>
            <option value="16:9">Ngang 16:9 (1920×1080)</option>
          </Select>
        </Field>
        <Field label="Tốc độ khung hình">
          <Select
            value={String(state.outputFps)}
            onChange={(e) => dispatch({ type: 'SET_FPS', fps: Number(e.target.value) === 60 ? 60 : 30 })}
          >
            <option value="30">30 fps (mặc định)</option>
            <option value="60">60 fps</option>
          </Select>
        </Field>
        <label className="flex min-h-[36px] items-center gap-2 text-sm">
          <input type="checkbox" checked={allowMute} onChange={(e) => setAllowMute(e.target.checked)} />
          Cho phép xuất không có thoại (`--allow-mute`)
        </label>
        {job ? (
          <div className="mt-2 flex flex-col gap-2 rounded-lg bg-[var(--surface-2)] p-3 text-xs">
            <Progress value={job.progressPercent} label={`Trạng thái: ${job.status}`} />
            {job.status === 'running' ? (
              <Button size="sm" variant="danger" onClick={() => void cancelRender()}>
                Huỷ render
              </Button>
            ) : null}
            {job.error ? <p className="text-[var(--error)]">{job.error}</p> : null}
            {job.outputUrl ? (
              <a
                href={job.outputUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[var(--accent)] underline"
              >
                Tải file MP4
              </a>
            ) : null}
          </div>
        ) : null}
      </Panel>

      <Panel title="Thông tin xuất bản">
        <dl className="flex flex-col gap-2 text-sm">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Tiêu đề</dt>
            <dd className="font-medium">{state.parsedScript?.frontmatter.title ?? state.activeSlug}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Số câu / Số shot</dt>
            <dd>{state.parsedScript?.lines.length ?? 0} câu · {state.plan?.shots.length ?? 0} shot</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Thời lượng dự kiến</dt>
            <dd>{state.plan ? `${state.plan.total_sec.toFixed(1)}s` : '—'}</dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
};
