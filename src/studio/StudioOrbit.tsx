/**
 * B7 — STUDIO ORBIT MODE BAR & CAMERA CONTROLLER HELPER
 * Provides the 3 Studio viewing modes:
 * - Shot: locked to active solved ShotSpec camera
 * - FreeLook: bounded inside `camVolume`, yaw ±70°, pitch -15°..+25°, pivot at selected stageMark
 * - Dollhouse: 360° exterior inspection with facing-wall fade (`updateDollhouseFade`) + live world backdrop
 */

import React from 'react';
import { Camera, Eye, Box } from 'lucide-react';
import type { StudioViewMode } from '../../studio-core/src/scene/camVolume';

export interface StudioOrbitModeBarProps {
  readonly mode: StudioViewMode;
  readonly onChange: (mode: StudioViewMode) => void;
}

const MODES: readonly {
  id: StudioViewMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'Shot', label: 'Shot', hint: 'Khóa theo solver khung hình', icon: Camera },
  { id: 'FreeLook', label: 'FreeLook', hint: 'Xoay tự do trong camVolume (±70°)', icon: Eye },
  { id: 'Dollhouse', label: 'Dollhouse', hint: 'Xem mô hình 360° ẩn tường chắn', icon: Box },
];

export const StudioOrbitModeBar: React.FC<StudioOrbitModeBarProps> = ({ mode, onChange }) => {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface)]/95 backdrop-blur-sm p-1 ui-panel-shadow"
      role="group"
      aria-label="Chế độ xem Studio"
    >
      {MODES.map((m) => {
        const Icon = m.icon;
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            title={m.hint}
            onClick={() => onChange(m.id)}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] font-semibold'
                : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
};
