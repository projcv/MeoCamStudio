import { Ban, Check } from 'lucide-react';
import {
  CAPTION_STYLE_PRESETS,
  type CaptionStyleId,
} from '../studio/karaokeCaption';

interface CaptionStylePickerProps {
  value: CaptionStyleId;
  onChange: (next: CaptionStyleId) => void;
  disabled?: boolean;
  compact?: boolean;
}

const OUTLINE_BLACK_SHADOW =
  '-2px -2px 0 #09090B, 2px -2px 0 #09090B, -2px 2px 0 #09090B, 2px 2px 0 #09090B, 0 -2px 0 #09090B, 0 2px 0 #09090B, -2px 0 0 #09090B, 2px 0 0 #09090B, 0 3px 6px rgba(0,0,0,0.65)';

function CaptionStyleMiniPreview({ styleId }: { styleId: CaptionStyleId }) {
  if (styleId === 'none') {
    return (
      <div className="flex items-center justify-center gap-1.5 h-10 rounded bg-[linear-gradient(135deg,#2a211b_0%,#3c2f25_55%,#1f1a17_100%)] border border-white/10 text-[11px] text-white/65">
        <Ban className="w-3.5 h-3.5" />
        <span>Ẩn chữ</span>
      </div>
    );
  }

  if (styleId === 'tiktok_pill') {
    return (
      <div className="flex items-center justify-center h-10 rounded bg-[linear-gradient(135deg,#5a3b22_0%,#85613d_55%,#2b2623_100%)] border border-white/10 px-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0b0e14]/80 border border-white/15 font-display text-[13px] font-extrabold leading-tight">
          <span className="px-1.5 py-0.5 rounded bg-[#FFD84A] text-[#0B0E14]">mọi</span>
          <span className="text-white/75">thứ</span>
        </span>
      </div>
    );
  }

  if (styleId === 'minimal_clean') {
    return (
      <div className="flex items-center justify-center h-10 rounded bg-[linear-gradient(135deg,#5a3b22_0%,#85613d_55%,#2b2623_100%)] border border-white/10 px-2">
        <span
          className="inline-flex items-center gap-1.5 font-display text-[14px] font-bold tracking-tight"
          style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.85)' }}
        >
          <span className="text-[#FACC15]">mọi</span>
          <span className="text-white">thứ</span>
        </span>
      </div>
    );
  }

  if (styleId === 'outline_progressive') {
    return (
      <div className="flex items-center justify-center h-10 rounded bg-[linear-gradient(135deg,#5a3b22_0%,#85613d_55%,#2b2623_100%)] border border-white/10 px-2">
        <span
          className="inline-flex items-center gap-1 font-display text-[15px] font-black tracking-tight"
          style={{ textShadow: OUTLINE_BLACK_SHADOW }}
        >
          <span className="text-[#FFE135]">tất</span>
          <span className="text-[#FFE135]">cả</span>
          <span className="text-white">mọi</span>
        </span>
      </div>
    );
  }

  // Default: outline_yellow (classic borderless black stroke + active yellow word)
  return (
    <div className="flex items-center justify-center h-10 rounded bg-[linear-gradient(135deg,#5a3b22_0%,#85613d_55%,#2b2623_100%)] border border-white/10 px-2">
      <span
        className="inline-flex items-center gap-1.5 font-display text-[15px] font-black tracking-tight"
        style={{ textShadow: OUTLINE_BLACK_SHADOW }}
      >
        <span className="text-[#FFE135]">mọi</span>
        <span className="text-white">thứ</span>
      </span>
    </div>
  );
}

export function CaptionStylePicker({
  value,
  onChange,
  disabled = false,
  compact = false,
}: CaptionStylePickerProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--ui-text)]">
          Kiểu phụ đề (xem trực tiếp & xuất video)
        </span>
        <span className="text-[11px] text-[var(--ui-text-muted)]">
          {CAPTION_STYLE_PRESETS.find((p) => p.id === value)?.shortLabel}
        </span>
      </div>

      <div
        className={`grid gap-2 ${
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
        }`}
      >
        {CAPTION_STYLE_PRESETS.map((preset) => {
          const selected = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(preset.id)}
              title={preset.description}
              className={`group text-left rounded-md border p-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                selected
                  ? 'border-[var(--ui-accent)] bg-[var(--ui-accent)]/10 ring-1 ring-[var(--ui-accent)]/40'
                  : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-hover)]'
              }`}
            >
              <CaptionStyleMiniPreview styleId={preset.id} />
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] font-semibold leading-tight truncate ${
                    selected ? 'text-[var(--ui-highlight)]' : 'text-[var(--ui-text-secondary)]'
                  }`}
                >
                  {preset.shortLabel}
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-[var(--ui-accent)] shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
