import React, { useState } from 'react';
import { Button, Field, Panel, Select } from '../../ui';
import { StagePreview } from '../preview/StagePreview';
import { useStudio } from '../store/studioState';

export const StageRoute: React.FC<{ onNavigate: (hash: string) => void }> = ({ onNavigate }) => {
  const { state, dispatch } = useStudio();
  const [showSafeArea, setShowSafeArea] = useState(true);
  const [info, setInfo] = useState<{ shotId: string; sceneId: string }>({ shotId: '—', sceneId: '—' });

  const totalFrames = state.plan
    ? Math.max(1, Math.round(state.plan.total_sec * state.outputFps))
    : 1;
  const shots = state.plan?.shots ?? [];

  return (
    <div className="grid h-full grid-cols-1 gap-4 p-4 lg:grid-cols-[220px_1fr_290px]">
      <Panel title={`Shot (${shots.length})`} className="overflow-y-auto">
        <ul className="flex flex-col gap-1.5 text-xs">
          {shots.map((shot) => {
            const shotStart = Math.round((shot.time.start_frame / 30) * state.outputFps);
            const active = info.shotId === shot.shot_id;
            return (
              <li key={shot.shot_id}>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'SET_FRAME', frame: shotStart })}
                  className={`w-full rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface-2)] text-[var(--text)] hover:opacity-90'
                  }`}
                >
                  <div className="font-semibold">{shot.shot_id}</div>
                  <div className="truncate opacity-80">{shot.env} · {shot.camera_intent}</div>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex min-h-[360px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--ui-stage-backdrop)] p-3">
          {state.plan && state.timings ? (
            <StagePreview
              plan={state.plan}
              timings={state.timings}
              ttsMap={state.ttsMap}
              aspect={state.aspect}
              quality={state.quality}
              outputFps={state.outputFps}
              frame={state.activeFrame}
              captionStyle={state.captionStyle}
              lookDev={state.lookDev}
              showSafeArea={showSafeArea}
              onFrameRendered={(m) => {
                if (m.shotId !== info.shotId || m.sceneId !== info.sceneId) {
                  setInfo({ shotId: m.shotId, sceneId: m.sceneId });
                }
              }}
            />
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Cần kịch bản hợp lệ để dựng sân khấu 2.5D.</p>
          )}
        </div>

        <Panel className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Frame {state.activeFrame} / {totalFrames - 1}</span>
            <span>{info.shotId} · {info.sceneId}</span>
          </div>
          <input
            type="range"
            aria-label="Timeline frame"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={Math.min(state.activeFrame, Math.max(0, totalFrames - 1))}
            onChange={(e) => dispatch({ type: 'SET_FRAME', frame: Number(e.target.value) })}
            className="w-full accent-[var(--accent)]"
          />
        </Panel>
      </div>

      <Panel
        title="Thanh thuộc tính"
        className="flex flex-col gap-3 overflow-y-auto"
        actions={
          <Button variant="primary" size="sm" onClick={() => onNavigate('#/qa')}>
            Tiếp: Kiểm tra
          </Button>
        }
      >
        <Field label="Chất lượng xem trước">
          <Select
            value={state.quality}
            onChange={(e) => dispatch({ type: 'SET_QUALITY', quality: e.target.value as 'low' | 'mid' | 'high' })}
          >
            <option value="low">Thấp (nhanh)</option>
            <option value="mid">Trung bình</option>
            <option value="high">Cao</option>
          </Select>
        </Field>
        <Field label="FPS xuất">
          <Select
            value={String(state.outputFps)}
            onChange={(e) => dispatch({ type: 'SET_FPS', fps: Number(e.target.value) === 60 ? 60 : 30 })}
          >
            <option value="30">30 fps</option>
            <option value="60">60 fps</option>
          </Select>
        </Field>
        <label className="flex min-h-[36px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showSafeArea}
            onChange={(e) => setShowSafeArea(e.target.checked)}
          />
          Hiển thị vùng an toàn (chỉ preview)
        </label>
        <label className="flex min-h-[36px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={state.lookDev.fx2d}
            onChange={(e) => dispatch({ type: 'SET_LOOKDEV', patch: { fx2d: e.target.checked } })}
          />
          Hiệu ứng FX2D & thời tiết
        </label>
      </Panel>
    </div>
  );
};
