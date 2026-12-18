import { Camera, Dices, Download, RotateCw, X } from 'lucide-react';
import {
  CHARACTER_PRESETS,
  randomizeCharacterSpec,
} from '../../studio-core/src/content/characters/presets';
import type { CharacterSpec } from '../../studio-core/src/schemas/v2';
import { checkFaceReadabilitySpec } from '../../studio-core/src/engine/face/FaceRig3D';
import type { ExpressionId } from '../../studio-core/src/tokens/face';
import type { WorkshopMode, WorkshopPresetId } from '../../studio-core/src/tokens/workshop';

export interface CharacterPreviewState {
  spec: CharacterSpec;
  expression: ExpressionId;
  mouthOpen: number;
  turnaroundYawDeg: number;
  workshopMode: WorkshopMode;
  cameraPreset: WorkshopPresetId;
  showMobileFrame390: boolean;
  showScaleGrid: boolean;
  backdropHex: string;
  fitTrigger: number;
}

interface CharacterCreatorDrawerProps {
  preview: CharacterPreviewState;
  onChangePreview: (next: CharacterPreviewState) => void;
  onExportSpecJson: (spec: CharacterSpec) => void;
  onCaptureCharacterSheet: () => void;
  onClose: () => void;
}

const EXPRESSIONS: readonly { id: ExpressionId; label: string }[] = [
  { id: 'neutral', label: 'Trung tính' },
  { id: 'happy', label: 'Vui vẻ' },
  { id: 'sad', label: 'Buồn bã' },
  { id: 'angry', label: 'Giận dữ' },
  { id: 'surprised', label: 'Ngạc nhiên' },
  { id: 'scared', label: 'Hoảng sợ' },
  { id: 'smug', label: 'Tự đắc' },
  { id: 'thinking', label: 'Suy ngẫm' },
];

const HEAD_SHAPES: readonly { id: CharacterSpec['head']['shape']; label: string }[] = [
  { id: 'round_cat', label: 'Mặt mèo tròn' },
  { id: 'oval_soft', label: 'Trái xoan mềm' },
  { id: 'square_jaw', label: 'Vuông chữ điền' },
  { id: 'elder_narrow', label: 'Gầy khắc khổ' },
  { id: 'round_child', label: 'Tròn trẻ thơ' },
];

const EYE_STYLES: readonly { id: CharacterSpec['face']['eyes']; label: string }[] = [
  { id: 'oval_big', label: 'To tròn' },
  { id: 'oval', label: 'Trái xoan' },
  { id: 'dot', label: 'Chấm mực' },
  { id: 'sleepy', label: 'Trầm buồn' },
  { id: 'glasses_round', label: 'Kính tròn' },
  { id: 'cat_sharp', label: 'Sắc sảo' },
];

const HATS: readonly { id: CharacterSpec['hair_or_hat']['id']; label: string }[] = [
  { id: 'beanie_orange', label: 'Mũ len cam' },
  { id: 'khan_dong', label: 'Khăn đóng' },
  { id: 'conical_hat', label: 'Nón lá' },
  { id: 'bun_elder', label: 'Búi tóc cụ già' },
  { id: 'scholar_cap', label: 'Mũ tú tài' },
  { id: 'bowl_cut', label: 'Tóc gáo dừa' },
  { id: 'merchant_hat', label: 'Mũ thương nhân' },
  { id: 'side_part', label: 'Rẽ ngôi' },
  { id: 'braids', label: 'Tết bím' },
  { id: 'none', label: 'Không đội' },
];

const TOPS: readonly { id: CharacterSpec['outfit']['top']; label: string }[] = [
  { id: 'jacket_stripes', label: 'Áo khoác kẻ sọc' },
  { id: 'ao_ba_ba', label: 'Áo bà ba nâu' },
  { id: 'ao_dai_scholar', label: 'Áo dài đồ nho' },
  { id: 'tunic_merchant', label: 'Áo gấm thương nhân' },
  { id: 'vest_village', label: 'Áo cánh làng quê' },
];

const BODIES: readonly { id: CharacterSpec['body']['type']; label: string }[] = [
  { id: 'standard', label: 'Tiêu chuẩn' },
  { id: 'elder', label: 'Gầy còng' },
  { id: 'belly_chief', label: 'Bệ vệ' },
  { id: 'woman_tuthan', label: 'Thon dáng' },
];

export function CharacterCreatorDrawer({
  preview,
  onChangePreview,
  onExportSpecJson,
  onCaptureCharacterSheet,
  onClose,
}: CharacterCreatorDrawerProps) {
  const { spec } = preview;
  const faceCheck = checkFaceReadabilitySpec(spec.palette.skin);

  const patchSpec = (updater: (prev: CharacterSpec) => CharacterSpec) => {
    onChangePreview({ ...preview, spec: updater(spec) });
  };

  return (
    <aside className="fixed top-14 right-0 bottom-0 z-30 w-full sm:w-[410px] bg-[#161311] border-l border-white/10 flex flex-col shadow-2xl">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-base font-semibold text-[#f5f2eb]">
            Xưởng Nhân Vật 3D–2D
          </h2>
          <p className="text-[11px] text-[#9c9286] tabular-nums">
            G12 Mắt/Da {faceCheck.eyeSkinContrast}:1 · {faceCheck.eyePxAt390}px @ 390px ·{' '}
            {spec.height_ch.toFixed(2)} CH
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng Xưởng Nhân Vật"
          className="p-1.5 text-[#9c9286] hover:text-[#f5f2eb] rounded-md transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5 text-xs">
        {/* 9 Archetype Presets */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#d6cec2]">9 Nguyên mẫu nhân vật</span>
            <button
              type="button"
              onClick={() =>
                onChangePreview({
                  ...preview,
                  spec: randomizeCharacterSpec(spec.seed + 17, spec.archetype),
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#ffd84a] bg-[#24201c] hover:bg-[#302a25] border border-white/10 rounded transition-colors"
            >
              <Dices className="w-3.5 h-3.5" />
              Ngẫu nhiên theo seed
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {CHARACTER_PRESETS.map((preset) => {
              const active = preset.id === spec.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangePreview({
                      ...preview,
                      spec: preset,
                      fitTrigger: preview.fitTrigger + 1,
                    })
                  }
                  className={`px-2 py-2 text-left rounded border transition-colors truncate ${
                    active
                      ? 'bg-[#f97316]/15 border-[#f97316] text-[#f5f2eb] font-medium'
                      : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Live 360° Turnaround & 2D-on-3D Face Slide Test */}
        <section className="space-y-2.5 pt-3 border-t border-white/8">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#d6cec2] inline-flex items-center gap-1.5">
              <RotateCw className="w-3.5 h-3.5 text-[#ffd84a]" />
              Xoay 360° & Kiểm tra trượt mặt (&gt; 35°)
            </span>
            <span className="font-mono text-[#ffd84a] tabular-nums">
              {preview.turnaroundYawDeg}°
            </span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={5}
            value={preview.turnaroundYawDeg}
            onChange={(e) =>
              onChangePreview({ ...preview, turnaroundYawDeg: Number(e.target.value) })
            }
            className="w-full accent-[#f97316] cursor-pointer"
          />
          <div className="flex items-center gap-1.5">
            {[-90, -45, 0, 45, 90, 180].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => onChangePreview({ ...preview, turnaroundYawDeg: deg })}
                className={`flex-1 py-1 font-mono text-[11px] rounded border transition-colors ${
                  preview.turnaroundYawDeg === deg
                    ? 'border-[#ffd84a] text-[#ffd84a] bg-[#ffd84a]/10'
                    : 'border-white/8 text-[#9c9286] bg-[#1e1a17]'
                }`}
              >
                {deg}°
              </button>
            ))}
          </div>
        </section>

        {/* 8 Expressions + Lip-sync Mouth Test */}
        <section className="space-y-2.5 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">Biểu cảm khuôn mặt 3D (8 trạng thái)</span>
          <div className="grid grid-cols-4 gap-1.5">
            {EXPRESSIONS.map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => onChangePreview({ ...preview, expression: exp.id })}
                className={`px-2 py-1.5 rounded border text-[11px] transition-colors ${
                  preview.expression === exp.id
                    ? 'bg-[#ffd84a]/15 border-[#ffd84a] text-[#ffd84a] font-medium'
                    : 'bg-[#1e1a17] border-white/8 text-[#b8afa3] hover:text-[#f5f2eb]'
                }`}
              >
                {exp.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[#9c9286]">Độ mở miệng (9 khẩu hình)</span>
            <span className="font-mono text-[#d6cec2] tabular-nums">
              {Math.round(preview.mouthOpen * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={preview.mouthOpen}
            onChange={(e) => onChangePreview({ ...preview, mouthOpen: Number(e.target.value) })}
            className="w-full accent-[#ffd84a] cursor-pointer"
          />
        </section>

        {/* Form, Head, Hair/Hat, Outfit */}
        <section className="space-y-3 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">Hình khối & Trang phục</span>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">Dáng đầu</span>
              <select
                value={spec.head.shape}
                onChange={(e) =>
                  patchSpec((p) => ({
                    ...p,
                    head: { ...p.head, shape: e.target.value as CharacterSpec['head']['shape'] },
                  }))
                }
                className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2 py-1.5 text-xs"
              >
                {HEAD_SHAPES.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">Kiểu mắt 3D</span>
              <select
                value={spec.face.eyes}
                onChange={(e) =>
                  patchSpec((p) => ({
                    ...p,
                    face: { ...p.face, eyes: e.target.value as CharacterSpec['face']['eyes'] },
                  }))
                }
                className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2 py-1.5 text-xs"
              >
                {EYE_STYLES.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">Mũ / Tóc</span>
              <select
                value={spec.hair_or_hat.id}
                onChange={(e) =>
                  patchSpec((p) => ({
                    ...p,
                    hair_or_hat: {
                      ...p.hair_or_hat,
                      id: e.target.value as CharacterSpec['hair_or_hat']['id'],
                    },
                  }))
                }
                className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2 py-1.5 text-xs"
              >
                {HATS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">Áo trang phục</span>
              <select
                value={spec.outfit.top}
                onChange={(e) =>
                  patchSpec((p) => ({
                    ...p,
                    outfit: { ...p.outfit, top: e.target.value as CharacterSpec['outfit']['top'] },
                  }))
                }
                className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2 py-1.5 text-xs"
              >
                {TOPS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">Dáng thân</span>
              <select
                value={spec.body.type}
                onChange={(e) =>
                  patchSpec((p) => ({
                    ...p,
                    body: { ...p.body, type: e.target.value as CharacterSpec['body']['type'] },
                  }))
                }
                className="w-full bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2 py-1.5 text-xs"
              >
                {BODIES.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9c9286]">
                Chiều cao ({spec.height_ch.toFixed(2)} CH)
              </span>
              <input
                type="range"
                min={0.72}
                max={1.15}
                step={0.02}
                value={spec.height_ch}
                onChange={(e) =>
                  patchSpec((p) => ({ ...p, height_ch: Number(e.target.value) }))
                }
                className="w-full accent-[#f97316] mt-2 cursor-pointer"
              />
            </label>
          </div>
        </section>

        {/* 4-Color Palette */}
        <section className="space-y-2 pt-3 border-t border-white/8">
          <span className="font-medium text-[#d6cec2] block">Bảng màu nhân vật (1.25x Value Hierarchy)</span>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ['skin', 'Da'],
                ['primary', 'Chính'],
                ['secondary', 'Phụ'],
                ['accent', 'Nhấn'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex flex-col items-center gap-1 p-1.5 bg-[#1e1a17] border border-white/8 rounded cursor-pointer"
              >
                <input
                  type="color"
                  value={spec.palette[key]}
                  onChange={(e) =>
                    patchSpec((p) => ({
                      ...p,
                      palette: { ...p.palette, [key]: e.target.value },
                    }))
                  }
                  className="w-8 h-6 bg-transparent border-0 cursor-pointer"
                />
                <span className="text-[10px] text-[#b8afa3]">{label}</span>
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Footer Export Actions */}
      <div className="px-5 py-3 border-t border-white/10 bg-[#1a1714] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onExportSpecJson(spec)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#f5f2eb] bg-[#26221e] hover:bg-[#322d28] border border-white/10 rounded-md transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Xuất JSON
        </button>
        <button
          type="button"
          onClick={onCaptureCharacterSheet}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#141210] bg-[#f97316] hover:bg-[#ea580c] rounded-md transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          Chụp Sheet PNG
        </button>
      </div>
    </aside>
  );
}
