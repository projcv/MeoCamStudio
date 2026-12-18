/**
 * REGISTRY 6.4 — BROW STYLES (7 distinct styles)
 */

import type { BrowStyleId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface BrowStyleParams {
  readonly thickness: number;
  readonly length: number;
  readonly baseAngleDeg: number;
  readonly archLift: number;
  readonly colorMode: 'dark' | 'elder_white' | 'secondary';
  readonly visible: boolean;
}

export interface BrowStyleRecord extends RegistryRecordBase<BrowStyleId> {
  readonly params: BrowStyleParams;
}

const RECORDS: readonly BrowStyleRecord[] = [
  {
    id: 'thick_flat',
    label: 'Dày ngang',
    silhouetteHint: 'thick_horizontal',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.044, length: 0.21, baseAngleDeg: 0, archLift: 0.0, colorMode: 'dark', visible: true },
  },
  {
    id: 'arched',
    label: 'Cong mềm',
    silhouetteHint: 'curved_arch',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.032, length: 0.22, baseAngleDeg: -4, archLift: 0.032, colorMode: 'dark', visible: true },
  },
  {
    id: 'thin_arched',
    label: 'Mảnh thanh tú',
    silhouetteHint: 'delicate_thin_arch',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.018, length: 0.20, baseAngleDeg: -6, archLift: 0.036, colorMode: 'secondary', visible: true },
  },
  {
    id: 'bushy_elder',
    label: 'Rậm bạc (Cụ già)',
    silhouetteHint: 'bushy_white',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.062, length: 0.25, baseAngleDeg: 5, archLift: 0.012, colorMode: 'elder_white', visible: true },
  },
  {
    id: 'slanted_down',
    label: 'Xếch nghiêm nghị',
    silhouetteHint: 'stern_inward_slant',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.046, length: 0.22, baseAngleDeg: -18, archLift: 0.0, colorMode: 'dark', visible: true },
  },
  {
    id: 'slanted_up',
    label: 'Chếch buồn bã',
    silhouetteHint: 'worried_upward_inner',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0.034, length: 0.21, baseAngleDeg: 18, archLift: 0.015, colorMode: 'dark', visible: true },
  },
  {
    id: 'none',
    label: 'Không lông mày',
    silhouetteHint: 'browless',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'brow', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow },
    params: { thickness: 0, length: 0, baseAngleDeg: 0, archLift: 0, colorMode: 'dark', visible: false },
  },
];

export const BROWS_REGISTRY = createStrictRegistry<BrowStyleId, BrowStyleRecord>(
  'brow',
  RECORDS
);
