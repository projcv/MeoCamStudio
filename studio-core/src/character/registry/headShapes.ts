/**
 * REGISTRY 6.2 — HEAD SHAPES (8 deformed ellipsoids)
 * Deformed via scale[x,y,z], jaw (lower half width), crown (upper half width), cheek puff.
 */

import type { HeadShapeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface HeadShapeParams {
  readonly scale: readonly [number, number, number];
  readonly jaw: number;
  readonly crown: number;
  readonly cheek: number;
  readonly note: string;
}

export interface HeadShapeRecord extends RegistryRecordBase<HeadShapeId> {
  readonly params: HeadShapeParams;
}

const RECORDS: readonly HeadShapeRecord[] = [
  {
    id: 'round_cat',
    label: 'Mặt mèo tròn',
    silhouetteHint: 'cat_round_cheeks',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.10, 1.00, 0.96],
      jaw: 1.00,
      crown: 1.00,
      cheek: 0.055,
      note: '1.10×1.00 · má phồng 0.055',
    },
  },
  {
    id: 'oval',
    label: 'Trái xoan (Trứng)',
    silhouetteHint: 'soft_oval',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [0.96, 1.08, 0.94],
      jaw: 0.94,
      crown: 1.00,
      cheek: 0.0,
      note: '0.96×1.08 · cằm thon',
    },
  },
  {
    id: 'wide_round',
    label: 'Tròn bè',
    silhouetteHint: 'broad_round',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.18, 0.95, 0.98],
      jaw: 1.06,
      crown: 1.01,
      cheek: 0.065,
      note: '1.18×0.95 · bầu bĩnh',
    },
  },
  {
    id: 'square_jaw',
    label: 'Hàm vuông',
    silhouetteHint: 'angular_jaw',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.05, 1.01, 0.96],
      jaw: 1.15,
      crown: 0.97,
      cheek: 0.0,
      note: 'hàm vuông ×1.15',
    },
  },
  {
    id: 'pear',
    label: 'Quả lê',
    silhouetteHint: 'heavy_jowl',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.04, 1.00, 0.97],
      jaw: 1.16,
      crown: 0.89,
      cheek: 0.04,
      note: 'trán hẹp 0.89 · hàm rộng 1.16',
    },
  },
  {
    id: 'inv_egg',
    label: 'Trán rộng (Học giả)',
    silhouetteHint: 'broad_forehead',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.02, 1.03, 0.95],
      jaw: 0.85,
      crown: 1.13,
      cheek: 0.0,
      note: 'trán rộng 1.13 · cằm nhọn 0.85',
    },
  },
  {
    id: 'long_face',
    label: 'Mặt dài khắc khổ',
    silhouetteHint: 'narrow_elongated',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [0.86, 1.14, 0.91],
      jaw: 0.92,
      crown: 0.98,
      cheek: 0.0,
      note: '0.86×1.14 · thon dài',
    },
  },
  {
    id: 'baby_round',
    label: 'Tròn em bé',
    silhouetteHint: 'chubby_baby',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headShape', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headShape },
    params: {
      scale: [1.14, 0.97, 1.02],
      jaw: 1.04,
      crown: 1.00,
      cheek: 0.085,
      note: 'má phính 0.085 · đầy tròn',
    },
  },
];

export const HEAD_SHAPES_REGISTRY = createStrictRegistry<HeadShapeId, HeadShapeRecord>(
  'headShape',
  RECORDS
);
