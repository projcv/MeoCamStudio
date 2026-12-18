/**
 * REGISTRY 6.9b — FOOTWEAR (6 distinct shoe/foot geometries, grounded at y=0)
 */

import type { FootwearId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface FootwearParams {
  readonly soleHeight: number;
  readonly footLength: number;
  readonly footWidth: number;
  readonly shaftHeight: number;
  readonly hasStrap: boolean;
  readonly hasThickSole: boolean;
  readonly hasToeCap: boolean;
  readonly colorMode: 'skin' | 'secondary' | 'fixed';
  readonly fixedColor?: string;
  readonly soleColor: string;
  readonly note: string;
}

export interface FootwearRecord extends RegistryRecordBase<FootwearId> {
  readonly params: FootwearParams;
}

const RECORDS: readonly FootwearRecord[] = [
  {
    id: 'bare',
    label: 'Chân đất',
    silhouetteHint: 'bare_foot',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.06,
      footLength: 0.21,
      footWidth: 0.11,
      shaftHeight: 0,
      hasStrap: false,
      hasThickSole: false,
      hasToeCap: false,
      colorMode: 'skin',
      soleColor: '#d4bfa6',
      note: 'bàn chân trần thấp 0.06H',
    },
  },
  {
    id: 'sandals',
    label: 'Dép quai ngang',
    silhouetteHint: 'strapped_sandal',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.075,
      footLength: 0.25,
      footWidth: 0.135,
      shaftHeight: 0,
      hasStrap: true,
      hasThickSole: false,
      hasToeCap: false,
      colorMode: 'fixed',
      fixedColor: '#8c6239',
      soleColor: '#5c3d21',
      note: 'đế phẳng + quai ngang nổi',
    },
  },
  {
    id: 'cloth_shoes',
    label: 'Giày vải mềm',
    silhouetteHint: 'low_cloth_slipper',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.09,
      footLength: 0.24,
      footWidth: 0.13,
      shaftHeight: 0.02,
      hasStrap: false,
      hasThickSole: false,
      hasToeCap: false,
      colorMode: 'secondary',
      soleColor: '#f3efe6',
      note: 'giày vải cổ thấp đế trắng',
    },
  },
  {
    id: 'leather_shoes',
    label: 'Giày da mũi dài',
    silhouetteHint: 'pointed_dress_shoe',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.10,
      footLength: 0.30,
      footWidth: 0.125,
      shaftHeight: 0.04,
      hasStrap: false,
      hasThickSole: false,
      hasToeCap: true,
      colorMode: 'fixed',
      fixedColor: '#261d18',
      soleColor: '#14100e',
      note: 'mũi dài 0.30H + gót da',
    },
  },
  {
    id: 'boots_brown',
    label: 'Ủng nâu cao cổ',
    silhouetteHint: 'tall_cuffed_boot',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.115,
      footLength: 0.28,
      footWidth: 0.155,
      shaftHeight: 0.24,
      hasStrap: false,
      hasThickSole: true,
      hasToeCap: true,
      colorMode: 'fixed',
      fixedColor: '#6e4323',
      soleColor: '#2b1b12',
      note: 'cổ ủng cao 0.24H + đế dày',
    },
  },
  {
    id: 'sneakers',
    label: 'Giày thể thao đế dày',
    silhouetteHint: 'chunky_sneaker',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'footwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.footwear },
    params: {
      soleHeight: 0.13,
      footLength: 0.29,
      footWidth: 0.165,
      shaftHeight: 0.08,
      hasStrap: true,
      hasThickSole: true,
      hasToeCap: true,
      colorMode: 'fixed',
      fixedColor: '#e2e8f0',
      soleColor: '#f8fafc',
      note: 'đế chunky 0.13H + mũi bo rộng',
    },
  },
];

export const FOOTWEAR_REGISTRY = createStrictRegistry<FootwearId, FootwearRecord>(
  'footwear',
  RECORDS
);
