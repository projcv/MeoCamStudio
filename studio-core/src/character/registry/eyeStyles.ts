/**
 * REGISTRY 6.3 — EYE STYLES (9 distinct styles)
 */

import type { EyeStyleId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export type EyeRenderKind = 'oval' | 'dot' | 'halfLid' | 'arc' | 'ring';

export interface EyeStyleParams {
  readonly kind: EyeRenderKind;
  readonly rx: number;
  readonly ry: number;
  readonly spacing: number;
  readonly tiltDeg: number;
  readonly pupilRatio: number;
  readonly lidLine: boolean;
  readonly lashes: number;
}

export interface EyeStyleRecord extends RegistryRecordBase<EyeStyleId> {
  readonly params: EyeStyleParams;
}

const RECORDS: readonly EyeStyleRecord[] = [
  {
    id: 'big_round',
    label: 'To tròn',
    silhouetteHint: 'large_oval_eyes',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'oval', rx: 0.095, ry: 0.115, spacing: 0.30, tiltDeg: 0, pupilRatio: 0.55, lidLine: false, lashes: 0 },
  },
  {
    id: 'small_dot',
    label: 'Chấm nhỏ',
    silhouetteHint: 'ink_dot_eyes',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'dot', rx: 0.048, ry: 0.048, spacing: 0.34, tiltDeg: 0, pupilRatio: 1.0, lidLine: false, lashes: 0 },
  },
  {
    id: 'half_lid',
    label: 'Mắt hé trầm tư',
    silhouetteHint: 'heavy_lidded',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'halfLid', rx: 0.098, ry: 0.072, spacing: 0.32, tiltDeg: 0, pupilRatio: 0.60, lidLine: true, lashes: 0 },
  },
  {
    id: 'sharp_slant',
    label: 'Xếch nghiêm',
    silhouetteHint: 'angled_sharp',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'oval', rx: 0.105, ry: 0.068, spacing: 0.30, tiltDeg: -14, pupilRatio: 0.56, lidLine: true, lashes: 0 },
  },
  {
    id: 'droopy',
    label: 'Mắt rũ (Già / buồn)',
    silhouetteHint: 'droopy_outer',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'oval', rx: 0.092, ry: 0.090, spacing: 0.32, tiltDeg: 14, pupilRatio: 0.50, lidLine: true, lashes: 0 },
  },
  {
    id: 'squint_arc',
    label: 'Cười híp ^ ^',
    silhouetteHint: 'happy_arcs',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'arc', rx: 0.104, ry: 0.036, spacing: 0.32, tiltDeg: 0, pupilRatio: 0, lidLine: false, lashes: 0 },
  },
  {
    id: 'wide_ring',
    label: 'Tròn trắng (Sốc)',
    silhouetteHint: 'wide_sclera_ring',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'ring', rx: 0.118, ry: 0.128, spacing: 0.28, tiltDeg: 0, pupilRatio: 0.30, lidLine: false, lashes: 0 },
  },
  {
    id: 'lash_soft',
    label: 'Có mi mềm (Nữ)',
    silhouetteHint: 'soft_lashed',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'oval', rx: 0.092, ry: 0.108, spacing: 0.31, tiltDeg: 0, pupilRatio: 0.56, lidLine: true, lashes: 2 },
  },
  {
    id: 'tiny_wide',
    label: 'Nhỏ cách xa (Dân dã)',
    silhouetteHint: 'wide_set_small',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'eyeStyle', regionPixelDiffPct: CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle },
    params: { kind: 'oval', rx: 0.062, ry: 0.072, spacing: 0.40, tiltDeg: 0, pupilRatio: 0.62, lidLine: false, lashes: 0 },
  },
];

export const EYE_STYLES_REGISTRY = createStrictRegistry<EyeStyleId, EyeStyleRecord>(
  'eyeStyle',
  RECORDS
);
