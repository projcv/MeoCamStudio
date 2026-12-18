import { Camera, Dices, Moon, Sun, Sunset, X } from 'lucide-react';
import { STORYTELLING_SCENES, getSceneSpecById } from '../../studio-core/src/content/scenes/presets';
import type { TimeOfDay } from '../../studio-core/src/tokens/style';

export interface ScenePreviewState {
  sceneId: string;
  timeOfDay: TimeOfDay;
  seed: number;
  cameraSlotId: string;
}

interface SceneStudioDrawerProps {
  preview: ScenePreviewState;
  onChangePreview: (next: ScenePreviewState) => void;
  onCaptureSceneStill: () => void;
  onClose: () => void;
}

const TIME_OPTIONS: readonly { id: TimeOfDay; label: string; icon: typeof Sun }[] = [
  { id: 'day', label: 'Ban ngày', icon: Sun },
  { id: 'dusk', label: 'Chiều tà', icon: Sunset },
  { id: 'night', label: 'Ban đêm', icon: Moon },
];

export function SceneStudioDrawer({
  preview,
  onChangePreview,
  onCaptureSceneStill,
  onClose,
}: SceneStudioDrawerProps) {
  const spec = getSceneSpecById(preview.sceneId);

  return (
    <aside className="fixed top-14 right-0 bottom-0 z-30 w-full sm:w-[400px] bg-[#161311] border-l border-white/10 flex flex-col shadow-2xl">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-base font-semibold text-[#f5f2eb]">
            Xưởng Bối Cảnh Đóng Vỏ
          </h2>
          <p className="text-[11px] text-[#9c9286] tabular-nums">
            6 bối cảnh Storytelling · Tỷ lệ thực mét (1 CH = 1.70m)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng Xưởng Bối Cảnh"
          className="p-1.5 text-[#9c9286] hover:text-[#f5f2eb] rounded-md transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5 text-xs">
        {/* 6 Storytelling Scenes */}
        <section className="space-y-2">
          <span className="font-medium text-[#d6cec2] block">Chọn bối cảnh (6 không gian)</span>
          <div className="grid grid-cols-2 gap-2">
            {STORYTELLING_SCENES.map((s) => {
              const active = s.id === spec.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    onChangePreview({
                      sceneId: s.id,
                      timeOfDay: s.lighting.default_time,
                      seed: s.seed,
                      cameraSlotId: s.camera_slots[0]!.id,
                    })
                  }
                  className={`p-2.5 text-left rounded border transition-colors ${
                    active
                      ? 'bg-[#f97316]/15 border-[#f97316] text-[#f5f2eb]'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <div className="font-medium truncate">{s.label}</div>
                  <div className="text-[10px] font-mono text-[#9c9286] mt-0.5">
                    {s.type === 'interior_room'
                      ? 'Nội thất vỏ kín'
                      : s.type === 'exterior_street'
                        ? 'Phố ngõ ngoại cảnh'
                        : 'Sân vườn mở'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Time of Day (day / dusk / night) */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">Ánh sáng & Thời điểm trong ngày</span>
          <div className="grid grid-cols-3 gap-2">
            {TIME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = preview.timeOfDay === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePreview({ ...preview, timeOfDay: opt.id })}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded border transition-colors ${
                    active
                      ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a] font-medium'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Camera Slots */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">
            Góc máy chuẩn cảnh ({spec.camera_slots.length} camera slots)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {spec.camera_slots.map((slot) => {
              const active = preview.cameraSlotId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => onChangePreview({ ...preview, cameraSlotId: slot.id })}
                  className={`px-2.5 py-2 text-left rounded border transition-colors ${
                    active
                      ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#f5f2eb]'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <div className="font-medium truncate">{slot.label}</div>
                  <div className="text-[10px] font-mono text-[#9c9286]">
                    FOV {slot.fov}° · {slot.shot_size}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Deterministic Dressing Seed */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#d6cec2]">Seed trang trí (Poisson-disc)</span>
            <button
              type="button"
              onClick={() => onChangePreview({ ...preview, seed: preview.seed + 11 })}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#ffd84a] bg-[#24201c] hover:bg-[#302a25] border border-white/10 rounded"
            >
              <Dices className="w-3.5 h-3.5" />
              Đổi bố cục #{preview.seed}
            </button>
          </div>
        </section>

        {/* Architectural & QA Spec Summary */}
        <section className="p-3 bg-[#1c1815] border border-white/8 rounded-md space-y-1.5 text-[11px] text-[#b8afa3] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Kích thước thực (R × C × S)</span>
            <span className="font-mono text-[#f5f2eb]">
              {spec.shell.size_m[0]}m × {spec.shell.size_m[1]}m × {spec.shell.size_m[2]}m
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Vật thể chính (must-have)</span>
            <span className="font-mono text-[#f5f2eb]">{spec.dressing.must_have.length} món</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Lớp tiền cảnh (occluders)</span>
            <span className="font-mono text-[#f5f2eb]">
              {spec.dressing.foreground_occluders.length} khung viền
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Hạt bụi khí quyển</span>
            <span className="font-mono text-[#f5f2eb]">{spec.atmosphere.dust_motes} motes</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Điểm đứng (stage marks)</span>
            <span className="font-mono text-[#f5f2eb]">
              {Object.keys(spec.zones.stage_marks).join(', ')}
            </span>
          </div>
        </section>
      </div>

      <div className="px-5 py-3 border-t border-white/10 bg-[#1a1714] shrink-0">
        <button
          type="button"
          onClick={onCaptureSceneStill}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#141210] bg-[#f97316] hover:bg-[#ea580c] rounded-md transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          Xuất ảnh bối cảnh PNG
        </button>
      </div>
    </aside>
  );
}
