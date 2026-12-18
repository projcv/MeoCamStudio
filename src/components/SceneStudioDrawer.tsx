import { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Compass,
  Dices,
  Grid3X3,
  Moon,
  RotateCcw,
  Sun,
  Sunset,
  Target,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { LensKind, ShotScale } from '../../studio-core/src/tokens/camera.tokens';
import {
  SCENE_CATEGORIES,
  type SceneCategoryId,
} from '../../studio-core/src/tokens/scene.tokens';
import type { ExteriorBiome, SceneKind, TimeOfDayV3 } from '../scene/SceneSpec';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../scene/specs';
import type { StudioViewMode } from '../scene/camVolume';
import { CAMERA_PRESETS, UI_SLOT_PRESETS } from '../camera/presets';
import type { AspectPreset } from '../camera/solveShot';
import { StudioOrbitModeBar } from '../studio/StudioOrbit';

export interface ScenePreviewState {
  sceneId: string;
  timeOfDay: TimeOfDayV3;
  seed: number;
  cameraPresetId: string;
  viewMode: StudioViewMode;
  activeMarkId: string;
  trackSubject: boolean;
  aspect: AspectPreset;
  showGridOverlay: boolean;
  scaleOverride: ShotScale | null;
  lensOverride: LensKind | null;
  azimuthOffsetDeg: number;
  elevationOffsetDeg: number;
}

export interface SceneCameraLiveStatus {
  readonly presetId: string;
  readonly aspect: AspectPreset;
  readonly scale: ShotScale;
  readonly fov: number;
  readonly eyeScreenY: number | null;
  readonly headroomFrac: number | null;
  readonly subjectFillFrac: number | null;
  readonly faceVisibilityPct: number;
  readonly minClearanceM: number;
  readonly collisionStep: string;
  readonly cutawayWalls: readonly string[];
  readonly kg1: boolean;
  readonly kg2: boolean;
  readonly kg3: boolean;
  readonly kg4: boolean;
  readonly kg5: boolean;
  readonly kg12: boolean;
  readonly allPassed: boolean;
  readonly issues: readonly string[];
}

interface SceneStudioDrawerProps {
  preview: ScenePreviewState;
  liveStatus: SceneCameraLiveStatus | null;
  onChangePreview: (next: ScenePreviewState) => void;
  onCaptureSceneStill: () => void;
  onResetOrbit: () => void;
  onClose: () => void;
}

const TIME_OPTIONS: readonly { id: TimeOfDayV3; label: string; icon: typeof Sun }[] = [
  { id: 'day', label: 'Ban ngày', icon: Sun },
  { id: 'dusk', label: 'Chiều tà', icon: Sunset },
  { id: 'night', label: 'Ban đêm', icon: Moon },
];

const SCENE_KIND_LABEL: Readonly<Record<SceneKind, string>> = {
  interior: 'Nội thất',
  street: 'Phố đêm',
  waterfront: 'Ven sông',
  forest: 'Rừng thông',
  temple: 'Sân đình',
  yard: 'Sân vườn',
  market: 'Chợ phố',
  alley: 'Ngõ nhỏ',
};

const BIOME_LABEL: Readonly<Record<ExteriorBiome, string>> = {
  city_skyline: 'Chân trời đô thị',
  riverside: 'Bờ sông & Đồi xa',
  forest: 'Rừng thông núi cao',
  campus: 'Khuôn viên trường',
  temple_hills: 'Đồi thông cổ tự',
  village: 'Làng quê & Đồng xa',
};

const SCALE_OPTIONS: readonly ShotScale[] = ['EWS', 'WS', 'MWS', 'MS', 'MCU', 'CU', 'ECU'];
const LENS_OPTIONS: readonly { id: LensKind; label: string }[] = [
  { id: 'wide', label: 'Wide (rộng)' },
  { id: 'normal', label: 'Normal (chuẩn)' },
  { id: 'portrait', label: 'Portrait (chân dung)' },
  { id: 'tele', label: 'Tele (xa)' },
];

const EXTRA_CINEMATIC_PRESETS = CAMERA_PRESETS.filter((p) => !p.isUiSlot);

export function SceneStudioDrawer({
  preview,
  liveStatus,
  onChangePreview,
  onCaptureSceneStill,
  onResetOrbit,
  onClose,
}: SceneStudioDrawerProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | SceneCategoryId>('all');
  const spec = getSceneSpecV3(preview.sceneId);
  const filteredScenes =
    activeCategory === 'all'
      ? ALL_SCENE_SPECS_V3
      : ALL_SCENE_SPECS_V3.filter((s) => s.category === activeCategory);

  const handleSelectScene = (nextSceneId: string) => {
    const nextSpec = getSceneSpecV3(nextSceneId);
    const defaultMark =
      nextSpec.stageMarks.find((m) => m.id === 'center')?.id ?? nextSpec.stageMarks[0]!.id;
    onResetOrbit();
    onChangePreview({
      ...preview,
      sceneId: nextSpec.id,
      activeMarkId: defaultMark,
      scaleOverride: null,
      lensOverride: null,
      azimuthOffsetDeg: 0,
      elevationOffsetDeg: 0,
    });
  };

  return (
    <aside className="fixed top-14 right-0 bottom-0 z-30 w-full sm:w-[410px] bg-[#161311] border-l border-white/10 flex flex-col shadow-2xl">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-base font-semibold text-[#f5f2eb]">
            Xưởng Bối Cảnh & Máy Quay V3
          </h2>
          <p className="text-[11px] text-[#9c9286] tabular-nums">
            {ALL_SCENE_SPECS_V3.length} bối cảnh đa thể loại · 16 góc máy 16:9 & 9:16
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
        {/* Category filter & 14 Canonical V3 Scenes */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#d6cec2]">
              Chọn bối cảnh ({filteredScenes.length}/{ALL_SCENE_SPECS_V3.length})
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                activeCategory === 'all'
                  ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a] font-medium'
                  : 'bg-[#1e1a17] border-white/8 text-[#9c9286] hover:text-[#f5f2eb]'
              }`}
            >
              Tất cả ({ALL_SCENE_SPECS_V3.length})
            </button>
            {SCENE_CATEGORIES.map((cat) => {
              const count = ALL_SCENE_SPECS_V3.filter((s) => s.category === cat.id).length;
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                    active
                      ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a] font-medium'
                      : 'bg-[#1e1a17] border-white/8 text-[#9c9286] hover:text-[#f5f2eb]'
                  }`}
                >
                  {cat.labelVi} ({count})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {filteredScenes.map((s) => {
              const active = s.id === spec.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectScene(s.id)}
                  className={`p-2.5 text-left rounded border transition-colors ${
                    active
                      ? 'bg-[#f97316]/15 border-[#f97316] text-[#f5f2eb]'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <div className="font-medium truncate">{s.titleVi}</div>
                  <div className="text-[10px] font-mono text-[#9c9286] mt-0.5 tabular-nums">
                    {SCENE_KIND_LABEL[s.kind]} · {s.dimsReal.w}×{s.dimsReal.d}m
                  </div>
                </button>
              );
            })}
          </div>

          {spec.summaryVi && (
            <p className="text-[11px] leading-relaxed text-[#a89f94] bg-[#1c1815] border border-white/8 rounded px-3 py-2">
              {spec.summaryVi}
            </p>
          )}
        </section>

        {/* Studio Orbit Mode + Aspect + Grid */}
        <section className="space-y-2.5 pt-3 border-t border-white/8">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#d6cec2]">Chế độ xem Studio</span>
            <button
              type="button"
              onClick={onResetOrbit}
              title="Đặt lại góc xoay về mặc định"
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[#b8afa3] hover:text-[#ffd84a] bg-[#24201c] border border-white/10 rounded"
            >
              <RotateCcw className="w-3 h-3" />
              Reset xoay
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StudioOrbitModeBar
              mode={preview.viewMode}
              onChange={(mode) => {
                onResetOrbit();
                onChangePreview({ ...preview, viewMode: mode });
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center p-0.5 bg-[#24201c] border border-white/10 rounded-md">
              {(['16:9', '9:16'] as const).map((asp) => (
                <button
                  key={asp}
                  type="button"
                  onClick={() => onChangePreview({ ...preview, aspect: asp })}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors ${
                    preview.aspect === asp
                      ? 'bg-[#ffd84a] text-[#141210] font-semibold'
                      : 'text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  {asp}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                onChangePreview({ ...preview, showGridOverlay: !preview.showGridOverlay })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] transition-colors ${
                preview.showGridOverlay
                  ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a]'
                  : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Lưới 1/3 & Safe 10%
            </button>
          </div>
        </section>

        {/* Time of Day (live switch — zero geometry rebuild) */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">
            Ánh sáng & Thời điểm (đổi tức thời)
          </span>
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

        {/* Stage Mark & Subject Tracking */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#d6cec2]">Điểm đứng (Stage Mark)</span>
            <button
              type="button"
              onClick={() => onChangePreview({ ...preview, trackSubject: !preview.trackSubject })}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
                preview.trackSubject
                  ? 'bg-[#f97316]/15 border-[#f97316] text-[#ffd84a]'
                  : 'bg-[#1e1a17] border-white/10 text-[#9c9286]'
              }`}
            >
              <Target className="w-3 h-3" />
              Bám chủ thể: {preview.trackSubject ? 'BẬT' : 'TẮT'}
            </button>
          </div>
          <select
            aria-label="Chọn điểm đứng chủ thể"
            value={preview.activeMarkId}
            onChange={(e) => onChangePreview({ ...preview, activeMarkId: e.target.value })}
            className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#f97316]"
          >
            {spec.stageMarks.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.label} ({m.pos[0].toFixed(1)}m, {m.pos[1].toFixed(1)}m · hướng{' '}
                {Math.round((m.yaw * 180) / Math.PI)}°)
              </option>
            ))}
          </select>
        </section>

        {/* 4 Redefined Studio UI Camera Slots */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">
            4 góc máy chuẩn cảnh (Camera Solver V3)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {UI_SLOT_PRESETS.map((slot) => {
              const active = preview.cameraPresetId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() =>
                    onChangePreview({
                      ...preview,
                      cameraPresetId: slot.id,
                      viewMode: 'Shot',
                      scaleOverride: null,
                      lensOverride: null,
                      azimuthOffsetDeg: 0,
                      elevationOffsetDeg: 0,
                    })
                  }
                  className={`px-2.5 py-2 text-left rounded border transition-colors ${
                    active
                      ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#f5f2eb]'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  <div className="font-medium truncate">{slot.labelVi}</div>
                  <div className="text-[10px] font-mono text-[#9c9286]">
                    {slot.scale} · {slot.lens}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 12 Additional Cinematic Presets */}
          <div className="pt-1.5 space-y-1">
            <label
              htmlFor="cinematic-preset-select"
              className="text-[11px] text-[#9c9286] flex items-center gap-1"
            >
              <Compass className="w-3 h-3" />
              12 preset điện ảnh bổ sung (tổng 16 góc máy)
            </label>
            <select
              id="cinematic-preset-select"
              value={
                EXTRA_CINEMATIC_PRESETS.some((p) => p.id === preview.cameraPresetId)
                  ? preview.cameraPresetId
                  : ''
              }
              onChange={(e) => {
                if (!e.target.value) return;
                onChangePreview({
                  ...preview,
                  cameraPresetId: e.target.value,
                  viewMode: 'Shot',
                  scaleOverride: null,
                  lensOverride: null,
                  azimuthOffsetDeg: 0,
                  elevationOffsetDeg: 0,
                });
              }}
              className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#f97316]"
            >
              <option value="">— Chọn preset điện ảnh mở rộng —</option>
              {EXTRA_CINEMATIC_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.labelVi} ({p.scale} · {p.lens})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Live Scale & Lens Tuning */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">Tinh chỉnh cỡ cảnh & ống kính</span>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Ghi đè cỡ cảnh"
              value={preview.scaleOverride ?? ''}
              onChange={(e) =>
                onChangePreview({
                  ...preview,
                  scaleOverride: (e.target.value || null) as ShotScale | null,
                })
              }
              className="bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2 py-1.5 text-xs focus:outline-none"
            >
              <option value="">Cỡ cảnh: Theo preset</option>
              {SCALE_OPTIONS.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
            <select
              aria-label="Ghi đè ống kính"
              value={preview.lensOverride ?? ''}
              onChange={(e) =>
                onChangePreview({
                  ...preview,
                  lensOverride: (e.target.value || null) as LensKind | null,
                })
              }
              className="bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded-md px-2 py-1.5 text-xs focus:outline-none"
            >
              <option value="">Ống kính: Theo preset</option>
              {LENS_OPTIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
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

        {/* Live Camera Solver Readout (K-G1..K-G5 / K-G12) */}
        {liveStatus && (
          <section className="p-3 bg-[#1c1815] border border-white/8 rounded-md space-y-2 text-[11px] text-[#b8afa3] tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#f5f2eb]">Kiểm soát khung hình trực tiếp</span>
              {liveStatus.allPassed ? (
                <span className="inline-flex items-center gap-1 text-[#4ade80] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đạt K-G1..5,12
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#fbbf24] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Cần chỉnh góc
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
              <div className="flex justify-between">
                <span className="text-[#8f857a]">FOV / Scale</span>
                <span className="text-[#f5f2eb]">
                  {liveStatus.fov.toFixed(1)}° · {liveStatus.scale}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8f857a]">Clearance</span>
                <span className="text-[#f5f2eb]">{liveStatus.minClearanceM.toFixed(2)}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8f857a]">Eye Y / Head</span>
                <span className="text-[#f5f2eb]">
                  {liveStatus.eyeScreenY !== null ? liveStatus.eyeScreenY.toFixed(2) : '—'} /{' '}
                  {liveStatus.headroomFrac !== null
                    ? `${(liveStatus.headroomFrac * 100).toFixed(1)}%`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8f857a]">Fill / Face</span>
                <span className="text-[#f5f2eb]">
                  {liveStatus.subjectFillFrac !== null
                    ? `${(liveStatus.subjectFillFrac * 100).toFixed(0)}%`
                    : '—'}{' '}
                  / {liveStatus.faceVisibilityPct.toFixed(0)}%
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1 pt-1">
              {(
                [
                  ['K-G1', liveStatus.kg1],
                  ['K-G2', liveStatus.kg2],
                  ['K-G3', liveStatus.kg3],
                  ['K-G4', liveStatus.kg4],
                  ['K-G5', liveStatus.kg5],
                  ['K-G12', liveStatus.kg12],
                ] as const
              ).map(([code, ok]) => (
                <span
                  key={code}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                    ok
                      ? 'bg-[#14532d]/30 border-[#4ade80]/30 text-[#86efac]'
                      : 'bg-[#7f1d1d]/30 border-[#f87171]/40 text-[#fca5a5]'
                  }`}
                >
                  {code}
                </span>
              ))}
              {liveStatus.cutawayWalls.length > 0 && (
                <span className="px-1.5 py-0.5 rounded font-mono text-[10px] border bg-[#78350f]/30 border-[#fbbf24]/30 text-[#fde68a]">
                  cutaway:{liveStatus.cutawayWalls.join(',')}
                </span>
              )}
            </div>
          </section>
        )}

        {/* Architectural Spec Summary */}
        <section className="p-3 bg-[#1c1815] border border-white/8 rounded-md space-y-1.5 text-[11px] text-[#b8afa3] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Kích thước thực (R × C × S)</span>
            <span className="font-mono text-[#f5f2eb]">
              {spec.dimsReal.w}m × {spec.dimsReal.h}m × {spec.dimsReal.d}m
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Lỗ mở cửa/cửa sổ</span>
            <span className="font-mono text-[#f5f2eb]">{spec.shell.openings.length} ô mở</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Ngoại cảnh & Chân trời</span>
            <span className="text-[#f5f2eb]">{BIOME_LABEL[spec.exterior.biome]}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Vật thể bối cảnh</span>
            <span className="font-mono text-[#f5f2eb]">{spec.props.length} món</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8f857a]">Vùng di chuyển máy quay</span>
            <span className="font-mono text-[#f5f2eb]">{spec.camVolume.length} camVolume</span>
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
          Xuất ảnh bối cảnh PNG ({preview.aspect})
        </button>
      </div>
    </aside>
  );
}
