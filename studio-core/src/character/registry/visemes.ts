/**
 * REGISTRY 6.6 — VISEMES (9 distinct lip-sync mouth shapes)
 */

import type { VisemeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface VisemeParams {
  readonly open: number;
  readonly width: number;
  readonly round: number;
  readonly teeth: number;
  readonly tongue: number;
  readonly lipPinch: number;
}

export interface VisemeRecord extends RegistryRecordBase<VisemeId> {
  readonly params: VisemeParams;
}

const RECORDS: readonly VisemeRecord[] = [
  {
    id: 'rest',
    label: 'Nghỉ (rest)',
    silhouetteHint: 'closed_line',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.0, width: 0.16, round: 0.0, teeth: 0.0, tongue: 0.0, lipPinch: 0.0 },
  },
  {
    id: 'MBP',
    label: 'M / B / P (Khép chặt)',
    silhouetteHint: 'pressed_lips',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.04, width: 0.21, round: 0.0, teeth: 0.0, tongue: 0.0, lipPinch: 1.0 },
  },
  {
    id: 'AH',
    label: 'A / Ă (Há rộng)',
    silhouetteHint: 'wide_open_oval',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.96, width: 0.24, round: 0.55, teeth: 0.35, tongue: 0.75, lipPinch: 0.0 },
  },
  {
    id: 'EH',
    label: 'E / Ê (Mở ngang)',
    silhouetteHint: 'wide_mid_open',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.56, width: 0.27, round: 0.25, teeth: 0.65, tongue: 0.35, lipPinch: 0.0 },
  },
  {
    id: 'IH',
    label: 'I (Cười hẹp)',
    silhouetteHint: 'narrow_wide_smile',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.34, width: 0.30, round: 0.10, teeth: 0.90, tongue: 0.0, lipPinch: 0.0 },
  },
  {
    id: 'OH',
    label: 'O / Ô (Tròn lớn)',
    silhouetteHint: 'large_circle',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.80, width: 0.16, round: 1.0, teeth: 0.0, tongue: 0.30, lipPinch: 0.0 },
  },
  {
    id: 'UW',
    label: 'U / Ư (Tròn nhỏ)',
    silhouetteHint: 'small_pucker',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.42, width: 0.10, round: 1.0, teeth: 0.0, tongue: 0.0, lipPinch: 0.35 },
  },
  {
    id: 'FV',
    label: 'F / V (Răng trên môi)',
    silhouetteHint: 'upper_teeth_bite',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.24, width: 0.23, round: 0.0, teeth: 1.0, tongue: 0.0, lipPinch: 0.6 },
  },
  {
    id: 'LTH',
    label: 'L / TH (Lưỡi răng)',
    silhouetteHint: 'tongue_tip_visible',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'viseme', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme },
    params: { open: 0.48, width: 0.21, round: 0.30, teeth: 0.55, tongue: 1.0, lipPinch: 0.0 },
  },
];

export const VISEMES_REGISTRY = createStrictRegistry<VisemeId, VisemeRecord>(
  'viseme',
  RECORDS
);

/** Maps continuous mouthOpen [0..1] slider to one of the 9 visemes deterministically */
export function mouthOpenToViseme(mouthOpen: number): VisemeId {
  if (mouthOpen <= 0.04) return 'rest';
  if (mouthOpen <= 0.14) return 'MBP';
  if (mouthOpen <= 0.26) return 'FV';
  if (mouthOpen <= 0.38) return 'IH';
  if (mouthOpen <= 0.50) return 'UW';
  if (mouthOpen <= 0.62) return 'LTH';
  if (mouthOpen <= 0.74) return 'EH';
  if (mouthOpen <= 0.86) return 'OH';
  return 'AH';
}
