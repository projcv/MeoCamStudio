import {
  Armchair,
  ArrowDown,
  ArrowUp,
  Box,
  Clipboard,
  ClipboardPaste,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  FlipHorizontal,
  Footprints,
  Hand,
  Layers,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ANIMATION_STATE_LABELS,
  interpolateAssetTransform,
  upsertAssetKeyframe,
  type AssetAnimationState,
  type Character3DInteraction,
  type PlacedSceneAsset,
  type StudioAsset,
} from '../studio/assetLibrary';

interface SceneAssetLayerBarProps {
  placedAssets: readonly PlacedSceneAsset[];
  assetById: ReadonlyMap<string, StudioAsset>;
  selectedInstanceId: string | null;
  currentFrame: number;
  totalFrames: number;
  hasClipboard: boolean;
  onSelectInstance: (id: string | null) => void;
  onUpdatePlaced: (next: PlacedSceneAsset) => void;
  onDeletePlaced: (instanceId: string) => void;
  onDuplicatePlaced: (placed: PlacedSceneAsset) => void;
  onCopyPlaced: (placed: PlacedSceneAsset) => void;
  onPastePlaced: () => void;
  onJumpToFrame: (frame: number) => void;
  onOpenAssetLibrary: () => void;
  onClose: () => void;
}

const INTERACTION_3D_MODES: ReadonlyArray<{
  id: Character3DInteraction;
  label: string;
  hint: string;
}> = [
  { id: 'none', label: 'Độc lập', hint: 'Đặt tự do trong không gian 3D' },
  { id: 'hold_in_hand', label: 'Cầm trên tay', hint: 'Gắn trực tiếp vào tay phải nhân vật 3D' },
  { id: 'walk_and_interact', label: 'Đi tới & Tương tác', hint: 'Nhân vật đi tới, vươn tay kích hoạt vật' },
  { id: 'sit_on', label: 'Ngồi lên', hint: 'Nhân vật ngồi đúng cao độ mặt ghế/giường' },
  { id: 'look_at', label: 'Nhìn về phía vật', hint: 'Đầu & ánh mắt nhân vật dõi theo vật 3D' },
  { id: 'follow_character', label: 'Đi theo nhân vật', hint: 'Thú cưng/vật thể di chuyển cạnh nhân vật' },
];

function getRecommendedInteraction(asset: StudioAsset | null | undefined): Character3DInteraction {
  if (!asset) return 'walk_and_interact';
  if (
    asset.shapeKind === 'furn_chair' ||
    asset.shapeKind === 'furn_sofa' ||
    asset.shapeKind === 'furn_bed'
  ) {
    return 'sit_on';
  }
  if (
    asset.category === 'tools' ||
    asset.shapeKind === 'prop_cup' ||
    asset.shapeKind === 'prop_book' ||
    asset.shapeKind === 'prop_phone' ||
    asset.shapeKind === 'prop_guitar' ||
    asset.shapeKind === 'prop_camera' ||
    asset.shapeKind === 'prop_bag' ||
    asset.shapeKind === 'prop_key'
  ) {
    return 'hold_in_hand';
  }
  if (asset.category === 'animals') {
    return 'follow_character';
  }
  return 'walk_and_interact';
}

export function SceneAssetLayerBar({
  placedAssets,
  assetById,
  selectedInstanceId,
  currentFrame,
  totalFrames,
  hasClipboard,
  onSelectInstance,
  onUpdatePlaced,
  onDeletePlaced,
  onDuplicatePlaced,
  onCopyPlaced,
  onPastePlaced,
  onJumpToFrame,
  onOpenAssetLibrary,
  onClose,
}: SceneAssetLayerBarProps) {
  const sortedLayers = [...placedAssets].sort((a, b) => b.zIndex - a.zIndex);
  const selected =
    placedAssets.find((p) => p.instanceId === selectedInstanceId) ?? sortedLayers[0] ?? null;
  const selectedAssetDef = selected ? assetById.get(selected.assetId) : null;
  const evaluated = selected ? interpolateAssetTransform(selected, currentFrame) : null;
  const recommendedMode = getRecommendedInteraction(selectedAssetDef);

  const updateTransformField = (
    field: 'worldX' | 'worldY' | 'worldZ' | 'rotationY' | 'scale',
    val: number
  ) => {
    if (!selected) return;
    const next: PlacedSceneAsset = { ...selected, [field]: val };
    const hasKfHere = selected.keyframes.some((k) => k.frame === currentFrame);
    if (hasKfHere) {
      next.keyframes = selected.keyframes.map((k) =>
        k.frame === currentFrame ? { ...k, [field]: val } : k
      );
    }
    onUpdatePlaced(next);
  };

  return (
    <aside className="fixed right-0 top-14 bottom-0 w-full sm:w-[372px] z-30 bg-[var(--ui-surface)] border-l border-[var(--ui-border-strong)] ui-panel-shadow flex flex-col text-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--ui-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Box className="w-4 h-4 text-[var(--ui-highlight)] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-[var(--ui-text)] truncate">
              Vật thể 3D trên Cảnh ({placedAssets.length})
            </div>
            <div className="text-[10px] text-[var(--ui-text-muted)]">
              Kéo trực tiếp trong không gian 3D · Tương tác với nhân vật
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {hasClipboard && (
            <button
              type="button"
              onClick={onPastePlaced}
              title="Dán vật thể 3D đã sao chép vào cảnh này"
              className="p-1.5 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-highlight)]"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAssetLibrary}
            title="Thêm vật thể 3D từ Kho Tài nguyên 8 nhóm"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] font-semibold text-[11px]"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm 3D
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng vật thể 3D"
            className="p-1.5 rounded text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3D Object Stack List */}
      <div className="max-h-40 overflow-y-auto border-b border-[var(--ui-border)] p-2 space-y-1 bg-[var(--ui-bg)] shrink-0">
        {sortedLayers.length === 0 ? (
          <div className="py-5 text-center text-[var(--ui-text-muted)] space-y-2">
            <p>Chưa có vật thể 3D nào trên sân khấu.</p>
            <button
              type="button"
              onClick={onOpenAssetLibrary}
              className="px-3 py-1.5 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-highlight)] font-medium"
            >
              Mở Kho Tài nguyên 3D
            </button>
          </div>
        ) : (
          sortedLayers.map((layer) => {
            const active = selected?.instanceId === layer.instanceId;
            const interactMode = layer.characterInteraction ?? 'none';
            const interactShort =
              interactMode === 'hold_in_hand'
                ? 'Cầm'
                : interactMode === 'sit_on'
                  ? 'Ngồi'
                  : interactMode === 'walk_and_interact'
                    ? 'Tương tác'
                    : interactMode === 'follow_character'
                      ? 'Đi theo'
                      : interactMode === 'look_at'
                        ? 'Nhìn'
                        : null;
            return (
              <div
                key={layer.instanceId}
                onClick={() => onSelectInstance(layer.instanceId)}
                className={`px-2.5 py-1.5 rounded-md border flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-text)]'
                    : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:border-[var(--ui-border-strong)]'
                }`}
              >
                <Layers className="w-3 h-3 text-[var(--ui-text-muted)] shrink-0" />
                <span className="flex-1 truncate font-medium">{layer.name}</span>
                {interactShort && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--ui-highlight-bg)] border border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] text-[10px] font-medium shrink-0">
                    {interactShort}
                  </span>
                )}
                {layer.keyframes.length > 0 && (
                  <span
                    title={`${layer.keyframes.length} keyframes 3D`}
                    className="text-[10px] font-mono text-[var(--ui-highlight)] shrink-0"
                  >
                    ◆{layer.keyframes.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdatePlaced({ ...layer, visible: !layer.visible });
                  }}
                  aria-label={layer.visible ? 'Ẩn vật thể' : 'Hiện vật thể'}
                  className="p-0.5 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdatePlaced({ ...layer, locked: !layer.locked });
                  }}
                  aria-label={layer.locked ? 'Mở khóa vị trí' : 'Khóa vị trí'}
                  className="p-0.5 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
                >
                  {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Selected 3D Object Controls */}
      {selected && evaluated && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* Quick Actions */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdatePlaced({ ...selected, zIndex: selected.zIndex + 1 })}
                title="Đưa lên trên danh sách"
                className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdatePlaced({ ...selected, zIndex: Math.max(0, selected.zIndex - 1) })
                }
                title="Đưa xuống dưới danh sách"
                className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePlaced({ ...selected, flipX: !selected.flipX })}
                title="Lật gương 3D"
                className={`p-1.5 rounded border ${
                  selected.flipX
                    ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                    : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicatePlaced(selected)}
                title="Nhân bản vật thể 3D"
                className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onCopyPlaced(selected)}
                title="Sao chép sang cảnh khác"
                className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
              >
                <Clipboard className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onDeletePlaced(selected.instanceId)}
              title="Xóa vật thể 3D khỏi cảnh"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa
            </button>
          </div>

          {/* 3D Character Interaction Block (Primary Feature!) */}
          <div className="space-y-2.5 p-3 rounded-lg bg-[var(--ui-surface-2)] border border-[var(--ui-highlight-border)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ui-text)]">
                <UserCheck className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
                Tương tác Nhân vật 3D
              </div>
              {selected.characterInteraction !== recommendedMode && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePlaced({ ...selected, characterInteraction: recommendedMode })
                  }
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ui-highlight-bg)] border border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] text-[10px] font-medium hover:bg-[var(--ui-accent)] hover:text-[var(--ui-accent-fg)] transition-colors"
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  Gợi ý nhanh
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {INTERACTION_3D_MODES.map((m) => {
                const active = (selected.characterInteraction ?? 'none') === m.id;
                const Icon =
                  m.id === 'hold_in_hand'
                    ? Hand
                    : m.id === 'sit_on'
                      ? Armchair
                      : m.id === 'walk_and_interact' || m.id === 'follow_character'
                        ? Footprints
                        : m.id === 'look_at'
                          ? Eye
                          : Box;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.hint}
                    onClick={() =>
                      onUpdatePlaced({
                        ...selected,
                        characterInteraction: m.id,
                      })
                    }
                    className={`px-2 py-1.5 rounded-md border text-left flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--ui-accent)] border-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                        : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate text-[11px]">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {(selected.characterInteraction ?? 'none') !== 'none' && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--ui-border)]">
                <span className="text-[11px] text-[var(--ui-text-muted)]">Nhân vật tương tác</span>
                <div className="flex items-center p-0.5 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)]">
                  {(
                    [
                      ['speaker', 'Nhân vật chính'],
                      ['partner', 'Bạn diễn'],
                    ] as const
                  ).map(([role, label]) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => onUpdatePlaced({ ...selected, interactActor: role })}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                        (selected.interactActor ?? 'speaker') === role
                          ? 'bg-[var(--ui-highlight-bg)] text-[var(--ui-highlight)] font-semibold'
                          : 'text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3D Transform Sliders (World Meters X/Y/Z + Yaw + Scale) */}
          <div className="space-y-2.5 p-3 rounded-lg bg-[var(--ui-surface-2)] border border-[var(--ui-border)] tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--ui-text)]">Tọa độ 3D (m)</span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePlaced({
                    ...selected,
                    worldX: 0.95,
                    worldY: 0,
                    worldZ: 0.45,
                    rotationY: 0,
                    scale: 1,
                  })
                }
                className="text-[10px] text-[var(--ui-text-muted)] hover:text-[var(--ui-highlight)]"
              >
                Đặt lại
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--ui-text-muted)]">
                  <span>Ngang X</span>
                  <span className="font-mono text-[var(--ui-text)]">
                    {evaluated.worldX.toFixed(2)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.05}
                  value={evaluated.worldX}
                  onChange={(e) => updateTransformField('worldX', Number(e.target.value))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--ui-text-muted)]">
                  <span>Cao Y</span>
                  <span className="font-mono text-[var(--ui-text)]">
                    {evaluated.worldY.toFixed(2)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.4}
                  step={0.04}
                  value={evaluated.worldY}
                  onChange={(e) => updateTransformField('worldY', Number(e.target.value))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--ui-text-muted)]">
                  <span>Sâu Z</span>
                  <span className="font-mono text-[var(--ui-text)]">
                    {evaluated.worldZ.toFixed(2)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.05}
                  value={evaluated.worldZ}
                  onChange={(e) => updateTransformField('worldZ', Number(e.target.value))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--ui-text-muted)]">
                  <span>Xoay 3D (Yaw)</span>
                  <span className="font-mono text-[var(--ui-text)]">
                    {Math.round(evaluated.rotationY)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={2}
                  value={evaluated.rotationY}
                  onChange={(e) => updateTransformField('rotationY', Number(e.target.value))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--ui-text-muted)]">
                  <span>Tỉ lệ 3D</span>
                  <span className="font-mono text-[var(--ui-text)]">
                    {evaluated.scale.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  value={evaluated.scale}
                  onChange={(e) => updateTransformField('scale', Number(e.target.value))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </label>
            </div>
          </div>

          {/* 3D Keyframe Animation Controls */}
          <div className="space-y-2 p-3 rounded-lg bg-[var(--ui-surface-2)] border border-[var(--ui-border)]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--ui-text)]">
                Keyframe 3D (Frame {currentFrame})
              </span>
              <button
                type="button"
                onClick={() => onUpdatePlaced(upsertAssetKeyframe(selected, currentFrame))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold text-[11px]"
              >
                <Diamond className="w-3 h-3" />
                Gắn Keyframe
              </button>
            </div>

            {selected.keyframes.length === 0 ? (
              <p className="text-[11px] text-[var(--ui-text-muted)] leading-snug">
                Kéo vật thể 3D trên sân khấu ở các mốc frame khác nhau rồi bấm &ldquo;Gắn Keyframe&rdquo; để vật tự di chuyển mượt trong không gian 3D.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selected.keyframes.map((kf) => (
                  <div
                    key={kf.frame}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] ${
                      kf.frame === currentFrame
                        ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                        : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                    }`}
                  >
                    <button type="button" onClick={() => onJumpToFrame(kf.frame)}>
                      F{kf.frame}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlaced({
                          ...selected,
                          keyframes: selected.keyframes.filter((k) => k.frame !== kf.frame),
                        })
                      }
                      aria-label={`Xóa keyframe F${kf.frame}`}
                      className="text-[var(--ui-text-muted)] hover:text-[var(--ui-danger)]"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3D Animation State, Speed, Variants & Timeline Window */}
          <div className="space-y-2.5 p-3 rounded-lg bg-[var(--ui-surface-2)] border border-[var(--ui-border)]">
            <div className="font-semibold text-[var(--ui-text)]">Hoạt ảnh 3D & Thời lượng</div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-[var(--ui-text-muted)] block mb-1">
                  Trạng thái 3D
                </label>
                <select
                  value={selected.animationState}
                  onChange={(e) =>
                    onUpdatePlaced({
                      ...selected,
                      animationState: e.target.value as AssetAnimationState,
                    })
                  }
                  className="w-full px-2 py-1.5 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                >
                  {(selectedAssetDef?.animationList ?? ['idle', 'move', 'interact']).map((st) => (
                    <option key={st} value={st}>
                      {ANIMATION_STATE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-[var(--ui-text-muted)] block mb-1">
                  Tốc độ ({selected.animationSpeed.toFixed(1)}x)
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.1}
                  value={selected.animationSpeed}
                  onChange={(e) =>
                    onUpdatePlaced({ ...selected, animationSpeed: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--ui-accent)] mt-1.5"
                />
              </div>
            </div>

            {selectedAssetDef && selectedAssetDef.variants.length > 1 && (
              <div>
                <label className="text-[10px] text-[var(--ui-text-muted)] block mb-1">
                  Biến thể màu sắc 3D
                </label>
                <div className="flex flex-wrap gap-1">
                  {selectedAssetDef.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onUpdatePlaced({ ...selected, variantId: v.id })}
                      className={`px-2 py-1 rounded border text-[11px] ${
                        selected.variantId === v.id
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline Appearance Window */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="text-[10px] text-[var(--ui-text-muted)] block mb-1">
                  Xuất hiện từ Frame
                </label>
                <input
                  type="number"
                  min={0}
                  max={Math.max(1, totalFrames)}
                  value={selected.startFrame}
                  onChange={(e) =>
                    onUpdatePlaced({ ...selected, startFrame: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)] font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--ui-text-muted)] block mb-1">
                  Ẩn sau Frame
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(10, totalFrames + 600)}
                  value={selected.endFrame}
                  onChange={(e) =>
                    onUpdatePlaced({ ...selected, endFrame: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)] font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
