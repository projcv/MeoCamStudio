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
import type { ExteriorBiome, SceneKind, TimeOfDayV3 } from '../../studio-core/src/scene/SceneSpec';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../../studio-core/src/scene/specs';
import type { StudioViewMode } from '../../studio-core/src/scene/camVolume';
import { CAMERA_PRESETS, UI_SLOT_PRESETS } from '../../studio-core/src/camera/presets';
import type { AspectPreset } from '../../studio-core/src/camera/solveShot';
import { StudioOrbitModeBar } from '../studio/StudioOrbit';
import {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  getInteractivePropMeta,
  getPropsByTheme,
  type InteractivePropMeta,
  type PropThemeId,
} from '../../studio-core/src/packs/storytelling/propCatalog';

export type SceneInteractionDemoId =
  | 'idle'
  | 'walk_sit_drink_stand_walk'
  | 'walk_sit_read_stand_walk'
  | 'walk_open_door_enter'
  | 'walk_pickup_handover'
  | 'walk_pickup_drink'
  | 'drink_cup'
  | 'read_prop'
  | 'sit_prop'
  | 'sit_drink'
  | 'sit_work_laptop'
  | 'hold_lamp_point'
  | 'open_door_lamp'
  | 'partner_handover';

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
  actorInteraction: SceneInteractionDemoId;
  selectedPropId: string;
  selectedSeatId: string;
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

type SceneTabId = 'environment' | 'interaction' | 'camera';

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

export const SCENE_INTERACTION_OPTIONS: readonly {
  id: SceneInteractionDemoId;
  label: string;
  hint: string;
  verbs: readonly string[];
}[] = [
  { id: 'idle', label: 'Đứng tự nhiên', hint: 'Tư thế nghỉ', verbs: ['look_at'] },
  {
    id: 'walk_sit_drink_stand_walk',
    label: 'Đi tới ghế → Ngồi → Cầm cốc uống → Đứng lên đi',
    hint: 'Chuỗi tương tác trọn vẹn với ghế & bàn trà',
    verbs: ['walk_to', 'sit', 'pick_up', 'drink', 'put_down', 'stand_up', 'walk_to'],
  },
  {
    id: 'walk_sit_read_stand_walk',
    label: 'Đi tới ghế → Ngồi → Đọc sách/báo → Đứng lên đi',
    hint: 'Tương tác đọc sách/báo/laptop trọn vòng đời',
    verbs: ['walk_to', 'sit', 'pick_up', 'read', 'put_down', 'stand_up', 'walk_to'],
  },
  {
    id: 'walk_open_door_enter',
    label: 'Đi tới cửa → Đẩy mở cửa → Bước qua phòng',
    hint: 'Tương tác mở cửa bản lề và di chuyển vào cảnh',
    verbs: ['walk_to', 'open_door', 'walk_to'],
  },
  {
    id: 'walk_pickup_handover',
    label: 'Đi tới bàn → Nhặt đồ → Mang trao đối tác',
    hint: 'Lấy đạo cụ trên bàn và chuyển tận tay nhân vật 2',
    verbs: ['walk_to', 'pick_up', 'walk_to', 'hand_over'],
  },
  {
    id: 'walk_pickup_drink',
    label: 'Bước tới → Nhặt → Dùng → Đặt',
    hint: 'Bám bàn, không trùng vật thể',
    verbs: ['walk_to', 'pick_up', 'drink', 'put_down'],
  },
  {
    id: 'drink_cup',
    label: 'Uống nước / Trà / Cà phê',
    hint: 'Giữ thẳng → Nghiêng nhấp cạn',
    verbs: ['drink'],
  },
  {
    id: 'read_prop',
    label: 'Cầm đọc sách / Thư / Máy',
    hint: 'Lia mắt + Đỡ 2 tay tự nhiên',
    verbs: ['read'],
  },
  {
    id: 'sit_prop',
    label: 'Ngồi ghế & Đọc sách',
    hint: 'Khớp mặt ghế + Đỡ sách',
    verbs: ['sit', 'read'],
  },
  {
    id: 'sit_drink',
    label: 'Ngồi ghế & Uống nước',
    hint: 'Khớp mặt ghế + Nhấp cốc',
    verbs: ['sit', 'drink'],
  },
  {
    id: 'sit_work_laptop',
    label: 'Ngồi ghế làm việc với Laptop',
    hint: 'Ngồi đọc số liệu & xử lý kịch bản',
    verbs: ['sit', 'read'],
  },
  {
    id: 'hold_lamp_point',
    label: 'Cầm đạo cụ & Chỉ điểm',
    hint: 'Tay phải cầm + Tay trái chỉ',
    verbs: ['carry', 'point_at'],
  },
  {
    id: 'open_door_lamp',
    label: 'Cầm đèn & Mở cửa',
    hint: 'Tay phải cầm + Tay trái đẩy cửa',
    verbs: ['hold', 'point_at', 'open_door'],
  },
  {
    id: 'partner_handover',
    label: 'Đọc & Trao tận tay đối tác',
    hint: 'Chuyển vật thể mượt 2 nhân vật',
    verbs: ['read', 'hand_over'],
  },
];

const KIND_BADGE_VI: Readonly<Record<InteractivePropMeta['kind'], string>> = {
  drinkware: 'Uống',
  readable: 'Đọc',
  handheld: 'Cầm tay',
  seat: 'Ghế ngồi',
  door: 'Cửa mở',
};

export function SceneStudioDrawer({
  preview,
  liveStatus,
  onChangePreview,
  onCaptureSceneStill,
  onResetOrbit,
  onClose,
}: SceneStudioDrawerProps) {
  const [activeTab, setActiveTab] = useState<SceneTabId>('environment');
  const [activeCategory, setActiveCategory] = useState<'all' | SceneCategoryId>('all');
  const [activePropTheme, setActivePropTheme] = useState<'all' | PropThemeId>('all');

  const spec = getSceneSpecV3(preview.sceneId);
  const filteredScenes =
    activeCategory === 'all'
      ? ALL_SCENE_SPECS_V3
      : ALL_SCENE_SPECS_V3.filter((s) => s.category === activeCategory);
  const filteredProps = getPropsByTheme(activePropTheme);
  const activePropMeta = getInteractivePropMeta(preview.selectedPropId);
  const activeSeatMeta = getInteractivePropMeta(preview.selectedSeatId);

  const handleSelectInteractiveProp = (prop: InteractivePropMeta) => {
    if (prop.kind === 'seat') {
      const keepSeatMode =
        preview.actorInteraction === 'sit_drink' ||
        preview.actorInteraction === 'sit_prop' ||
        preview.actorInteraction === 'sit_work_laptop' ||
        preview.actorInteraction === 'walk_sit_read_stand_walk' ||
        preview.actorInteraction === 'walk_sit_drink_stand_walk';
      onChangePreview({
        ...preview,
        selectedSeatId: prop.id,
        actorInteraction: keepSeatMode ? preview.actorInteraction : 'walk_sit_drink_stand_walk',
      });
      return;
    }
    if (prop.kind === 'door') {
      onChangePreview({
        ...preview,
        actorInteraction: 'walk_open_door_enter',
      });
      return;
    }
    if (prop.kind === 'drinkware') {
      const keepDrinkMode =
        preview.actorInteraction === 'drink_cup' ||
        preview.actorInteraction === 'sit_drink' ||
        preview.actorInteraction === 'walk_sit_drink_stand_walk' ||
        preview.actorInteraction === 'walk_pickup_drink';
      onChangePreview({
        ...preview,
        selectedPropId: prop.id,
        actorInteraction: keepDrinkMode ? preview.actorInteraction : 'walk_sit_drink_stand_walk',
      });
      return;
    }
    if (prop.kind === 'readable') {
      const keepReadMode =
        preview.actorInteraction === 'read_prop' ||
        preview.actorInteraction === 'sit_prop' ||
        preview.actorInteraction === 'sit_work_laptop' ||
        preview.actorInteraction === 'walk_sit_read_stand_walk' ||
        preview.actorInteraction === 'partner_handover' ||
        preview.actorInteraction === 'walk_pickup_handover' ||
        preview.actorInteraction === 'walk_pickup_drink';
      onChangePreview({
        ...preview,
        selectedPropId: prop.id,
        actorInteraction: keepReadMode
          ? preview.actorInteraction
          : prop.id === 'laptop_open'
            ? 'sit_work_laptop'
            : 'walk_sit_read_stand_walk',
      });
      return;
    }
    // handheld
    const keepHoldMode =
      preview.actorInteraction === 'hold_lamp_point' ||
      preview.actorInteraction === 'open_door_lamp' ||
      preview.actorInteraction === 'partner_handover' ||
      preview.actorInteraction === 'walk_pickup_handover' ||
      preview.actorInteraction === 'walk_pickup_drink';
    onChangePreview({
      ...preview,
      selectedPropId: prop.id,
      actorInteraction: keepHoldMode ? preview.actorInteraction : 'hold_lamp_point',
    });
  };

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
    <aside className="fixed top-14 right-0 bottom-0 z-30 w-full sm:w-[410px] bg-[var(--ui-surface)] border-l border-[var(--ui-border)] flex flex-col ui-panel-shadow">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--ui-border)] shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-[var(--ui-text)] truncate">
            Xưởng Bối Cảnh & Máy Quay V3
          </h2>
          <p className="text-[11px] text-[var(--ui-text-muted)] truncate tabular-nums">
            {spec.titleVi} · {preview.timeOfDay} · {preview.aspect}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng Xưởng Bối Cảnh"
          className="p-1.5 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Focused 3-Tab Ergonomic Navigation */}
      <div className="grid grid-cols-3 border-b border-[var(--ui-border)] bg-[var(--ui-bg)] text-xs shrink-0">
        {(
          [
            ['environment', 'Bối cảnh'],
            ['interaction', 'Tương tác'],
            ['camera', 'Máy quay'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === id
                ? 'border-[var(--ui-accent)] text-[var(--ui-highlight)] bg-[var(--ui-surface)] font-semibold'
                : 'border-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 text-xs">
        {/* TAB 1: ENVIRONMENT & LIGHTING */}
        {activeTab === 'environment' && (
          <>
            {/* Category filter & 14 Canonical V3 Scenes */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ui-text)]">
                  Chọn bối cảnh ({filteredScenes.length}/{ALL_SCENE_SPECS_V3.length})
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                    activeCategory === 'all'
                      ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                      : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                      className={`p-2.5 text-left rounded-md border transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-text)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <div className="font-medium truncate">{s.titleVi}</div>
                      <div className="text-[10px] font-mono text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
                        {SCENE_KIND_LABEL[s.kind]} · {s.dimsReal.w}×{s.dimsReal.d}m
                      </div>
                    </button>
                  );
                })}
              </div>

              {spec.summaryVi && (
                <p className="text-[11px] leading-relaxed text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-3 py-2">
                  {spec.summaryVi}
                </p>
              )}
            </section>

            {/* Time of Day (live switch — zero geometry rebuild) */}
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <span className="font-semibold text-[var(--ui-text)] block">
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
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-md border transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Deterministic Dressing Seed */}
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ui-text)]">
                  Seed trang trí (Poisson-disc)
                </span>
                <button
                  type="button"
                  onClick={() => onChangePreview({ ...preview, seed: preview.seed + 11 })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[var(--ui-highlight)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded-md transition-colors"
                >
                  <Dices className="w-3.5 h-3.5" />
                  Đổi bố cục #{preview.seed}
                </button>
              </div>
            </section>

            {/* Architectural Spec Summary */}
            <section className="p-3 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md space-y-1.5 text-[11px] text-[var(--ui-text-secondary)] tabular-nums">
              <div className="flex justify-between">
                <span className="text-[var(--ui-text-muted)]">Kích thước thực (R × C × S)</span>
                <span className="font-mono text-[var(--ui-text)]">
                  {spec.dimsReal.w}m × {spec.dimsReal.h}m × {spec.dimsReal.d}m
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ui-text-muted)]">Lỗ mở cửa/cửa sổ</span>
                <span className="font-mono text-[var(--ui-text)]">
                  {spec.shell.openings.length} ô mở
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ui-text-muted)]">Ngoại cảnh & Chân trời</span>
                <span className="text-[var(--ui-text)]">{BIOME_LABEL[spec.exterior.biome]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ui-text-muted)]">Vật thể bối cảnh</span>
                <span className="font-mono text-[var(--ui-text)]">{spec.props.length} món</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ui-text-muted)]">Vùng di chuyển máy quay</span>
                <span className="font-mono text-[var(--ui-text)]">
                  {spec.camVolume.length} camVolume
                </span>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: INTERACTIONS & PROPS */}
        {activeTab === 'interaction' && (
          <>
            {/* Stage Mark & Subject Tracking */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--ui-text)]">Điểm đứng (Stage Mark)</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangePreview({ ...preview, trackSubject: !preview.trackSubject })
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                    preview.trackSubject
                      ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                      : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-muted)]'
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
                className="w-full bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
              >
                {spec.stageMarks.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.label} ({m.pos[0].toFixed(1)}m, {m.pos[1].toFixed(1)}m · hướng{' '}
                    {Math.round((m.yaw * 180) / Math.PI)}°)
                  </option>
                ))}
              </select>
            </section>

            {/* Live Character & Prop Interaction Test (IK 3D) */}
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <span className="font-semibold text-[var(--ui-text)] block">
                Chuỗi tương tác nhân vật & cảnh (IK 3D)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {SCENE_INTERACTION_OPTIONS.map((opt) => {
                  const active = preview.actorInteraction === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangePreview({ ...preview, actorInteraction: opt.id })}
                      className={`px-2.5 py-1.5 text-left rounded-md border transition-colors ${
                        opt.id === 'idle' ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      <div className="font-medium text-[11px] truncate">{opt.label}</div>
                      <div className="text-[10px] text-[var(--ui-text-muted)] truncate">
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Multi-theme Interactive Prop & Furniture Catalog */}
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <span className="font-semibold text-[var(--ui-text)] block">
                Đạo cụ tương tác ({INTERACTIVE_PROP_CATALOG.length} món · {PROP_THEMES.length} chủ
                đề)
              </span>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setActivePropTheme('all')}
                  className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                    activePropTheme === 'all'
                      ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] border-[var(--ui-accent)] font-semibold'
                      : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] border-[var(--ui-border)] hover:text-[var(--ui-text)]'
                  }`}
                >
                  Tất cả ({INTERACTIVE_PROP_CATALOG.length})
                </button>
                {PROP_THEMES.map((th) => {
                  const active = activePropTheme === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setActivePropTheme(th.id)}
                      className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] border-[var(--ui-accent)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-secondary)] border-[var(--ui-border)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      {th.labelVi}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                {filteredProps.map((prop) => {
                  const isSelected =
                    prop.kind === 'seat'
                      ? preview.selectedSeatId === prop.id &&
                        (preview.actorInteraction === 'sit_prop' ||
                          preview.actorInteraction === 'sit_drink' ||
                          preview.actorInteraction === 'sit_work_laptop' ||
                          preview.actorInteraction === 'walk_sit_read_stand_walk' ||
                          preview.actorInteraction === 'walk_sit_drink_stand_walk')
                      : prop.kind === 'door'
                        ? preview.actorInteraction === 'open_door_lamp' ||
                          preview.actorInteraction === 'walk_open_door_enter'
                        : preview.selectedPropId === prop.id && preview.actorInteraction !== 'idle';
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      onClick={() => handleSelectInteractiveProp(prop)}
                      className={`px-2 py-1.5 text-left rounded-md border transition-colors ${
                        isSelected
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-text)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-medium text-[11px] truncate">{prop.labelVi}</span>
                        <span className="text-[9px] font-mono text-[var(--ui-highlight)] shrink-0">
                          {KIND_BADGE_VI[prop.kind]}
                        </span>
                      </div>
                      <div className="text-[9px] text-[var(--ui-text-muted)] truncate mt-0.5">
                        {prop.hintVi}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="px-2.5 py-2 rounded-md bg-[var(--ui-code-bg)] border border-[var(--ui-border)] text-[10px] text-[var(--ui-text-muted)] flex items-center justify-between gap-2">
                <span className="truncate">
                  Đạo cụ:{' '}
                  <strong className="text-[var(--ui-highlight)]">
                    {activePropMeta?.labelVi ?? preview.selectedPropId}
                  </strong>
                  {' · '}Ghế:{' '}
                  <strong className="text-[var(--ui-text)]">
                    {activeSeatMeta?.labelVi ?? preview.selectedSeatId}
                  </strong>
                </span>
                <span className="font-mono text-[var(--ui-text-muted)] shrink-0">
                  {preview.selectedPropId}
                </span>
              </div>
            </section>
          </>
        )}

        {/* TAB 3: CAMERA & LIVE QA */}
        {activeTab === 'camera' && (
          <>
            {/* Studio Orbit Mode + Aspect + Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ui-text)]">Chế độ xem Studio</span>
                <button
                  type="button"
                  onClick={onResetOrbit}
                  title="Đặt lại góc xoay về mặc định"
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded"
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
                <div className="inline-flex items-center p-0.5 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md">
                  {(['16:9', '9:16'] as const).map((asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => onChangePreview({ ...preview, aspect: asp })}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors ${
                        preview.aspect === asp
                          ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                          : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors ${
                    preview.showGridOverlay
                      ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                      : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  Lưới 1/3 & Safe 10%
                </button>
              </div>
            </section>

            {/* 4 Redefined Studio UI Camera Slots */}
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <span className="font-semibold text-[var(--ui-text)] block">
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
                      className={`px-2.5 py-2 text-left rounded-md border transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-text)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      <div className="font-medium truncate">{slot.labelVi}</div>
                      <div className="text-[10px] font-mono text-[var(--ui-text-muted)]">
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
                  className="text-[11px] text-[var(--ui-text-muted)] flex items-center gap-1"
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
                  className="w-full bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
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
            <section className="space-y-2 pt-3 border-t border-[var(--ui-border)]">
              <span className="font-semibold text-[var(--ui-text)] block">
                Tinh chỉnh cỡ cảnh & ống kính
              </span>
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
                  className="bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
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
                  className="bg-[var(--ui-surface-2)] text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md px-2 py-1.5 text-xs focus:outline-none focus:border-[var(--ui-accent)]"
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

            {/* Live Camera Solver Readout (K-G1..K-G5 / K-G12) */}
            {liveStatus && (
              <section className="p-3 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md space-y-2 text-[11px] text-[var(--ui-text-secondary)] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--ui-text)]">
                    Kiểm soát khung hình trực tiếp
                  </span>
                  {liveStatus.allPassed ? (
                    <span className="inline-flex items-center gap-1 text-[var(--ui-success)] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đạt K-G1..5,12
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[var(--ui-warning)] font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Cần chỉnh góc
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--ui-text-muted)]">FOV / Scale</span>
                    <span className="text-[var(--ui-text)]">
                      {liveStatus.fov.toFixed(1)}° · {liveStatus.scale}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ui-text-muted)]">Clearance</span>
                    <span className="text-[var(--ui-text)]">
                      {liveStatus.minClearanceM.toFixed(2)}m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ui-text-muted)]">Eye Y / Head</span>
                    <span className="text-[var(--ui-text)]">
                      {liveStatus.eyeScreenY !== null ? liveStatus.eyeScreenY.toFixed(2) : '—'} /{' '}
                      {liveStatus.headroomFrac !== null
                        ? `${(liveStatus.headroomFrac * 100).toFixed(1)}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ui-text-muted)]">Fill / Face</span>
                    <span className="text-[var(--ui-text)]">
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
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] border font-medium ${
                        ok
                          ? 'bg-[var(--ui-success-bg)] border-[var(--ui-success-border)] text-[var(--ui-success)]'
                          : 'bg-[var(--ui-danger-bg)] border-[var(--ui-danger-border)] text-[var(--ui-danger)]'
                      }`}
                    >
                      {code}
                    </span>
                  ))}
                  {liveStatus.cutawayWalls.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] border bg-[var(--ui-warning-bg)] border-[var(--ui-warning-border)] text-[var(--ui-warning)]">
                      cutaway:{liveStatus.cutawayWalls.join(',')}
                    </span>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Footer CTA */}
      <div className="px-4 py-3 border-t border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
        <button
          type="button"
          onClick={onCaptureSceneStill}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] rounded-md transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          Xuất ảnh bối cảnh PNG ({preview.aspect})
        </button>
      </div>
    </aside>
  );
}
