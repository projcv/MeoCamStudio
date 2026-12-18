/**
 * REGISTRY 6.7 — HEADWEAR & HAIR (20 distinct styles)
 * Every style adapts dynamically to the resolved deformed head radii + 0.02H clearance.
 */

import type { HeadwearId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export type HeadwearKind =
  | 'wool_cap_cat'
  | 'beanie'
  | 'non_la'
  | 'non_cut'
  | 'khan_dong'
  | 'khan_mo_qua'
  | 'khan_van'
  | 'mu_canh_chuon'
  | 'mu_coi'
  | 'mu_phot'
  | 'mu_noi'
  | 'mu_bao_hiem'
  | 'hair_short'
  | 'hair_bun'
  | 'hair_ponytail'
  | 'hair_tradao'
  | 'hair_slick'
  | 'hair_bald_wisps'
  | 'hair_curly'
  | 'none';

export interface HeadwearParams {
  readonly kind: HeadwearKind;
  readonly hidesHair: boolean;
  readonly isHardHat: boolean;
  readonly requiresCatEarsInHeadwear: boolean;
  readonly allowsSideburns: boolean;
  readonly colorSlot: 'accent' | 'main' | 'secondary' | 'fixed';
  readonly fixedColor?: string;
  readonly secondaryColor?: string;
  readonly brimRadiusMul: number;
  readonly crownHeightH: number;
  readonly tiltDeg: number;
  readonly note: string;
}

export interface HeadwearRecord extends RegistryRecordBase<HeadwearId> {
  readonly params: HeadwearParams;
}

const RECORDS: readonly HeadwearRecord[] = [
  {
    id: 'wool_cap_cat',
    label: 'Mũ len cam + tai mèo',
    silhouetteHint: 'cat_ear_beanie',
    requires: ['catFeatures.ears=in_headwear'],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'wool_cap_cat',
      hidesHair: true,
      isHardHat: false,
      requiresCatEarsInHeadwear: true,
      allowsSideburns: false,
      colorSlot: 'accent',
      brimRadiusMul: 1.07,
      crownHeightH: 0.42,
      tiltDeg: 0,
      note: 'bán cầu + gập mép + 2 tai mèo',
    },
  },
  {
    id: 'beanie',
    label: 'Mũ len thường',
    silhouetteHint: 'knit_beanie',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'beanie',
      hidesHair: true,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'accent',
      brimRadiusMul: 1.09,
      crownHeightH: 0.36,
      tiltDeg: -6,
      note: 'mũ len tròn + pom-pom đỉnh',
    },
  },
  {
    id: 'non_la',
    label: 'Nón lá',
    silhouetteHint: 'tall_conical_hat',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'non_la',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#e2c48d',
      secondaryColor: '#b7894c',
      brimRadiusMul: 1.72,
      crownHeightH: 0.52,
      tiltDeg: -3,
      note: 'nón chóp R=0.85H · cao 0.50H + quai',
    },
  },
  {
    id: 'non_cut',
    label: 'Nón lá rộng nghiêng',
    silhouetteHint: 'wide_tilted_conical',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'non_cut',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#d7b57c',
      secondaryColor: '#9c723e',
      brimRadiusMul: 1.92,
      crownHeightH: 0.34,
      tiltDeg: 11,
      note: 'nón rộng thấp nghiêng 11°',
    },
  },
  {
    id: 'khan_dong',
    label: 'Khăn đóng / xếp',
    silhouetteHint: 'wrapped_turban_crown',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'khan_dong',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'secondary',
      brimRadiusMul: 1.14,
      crownHeightH: 0.34,
      tiltDeg: 0,
      note: 'trụ vát + nếp quấn chữ Nhân',
    },
  },
  {
    id: 'khan_mo_qua',
    label: 'Khăn mỏ quạ',
    silhouetteHint: 'crow_beak_kerchief',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'khan_mo_qua',
      hidesHair: true,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#1f1b19',
      secondaryColor: '#3a322d',
      brimRadiusMul: 1.12,
      crownHeightH: 0.38,
      tiltDeg: 0,
      note: 'quấn đen + mỏ tam giác nhô trán',
    },
  },
  {
    id: 'khan_van',
    label: 'Khăn vấn tròn',
    silhouetteHint: 'thick_ring_turban',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'khan_van',
      hidesHair: true,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#2c2420',
      secondaryColor: '#8d5b3c',
      brimRadiusMul: 1.24,
      crownHeightH: 0.24,
      tiltDeg: -5,
      note: 'vòng khăn vấn dày quanh đầu',
    },
  },
  {
    id: 'mu_canh_chuon',
    label: 'Mũ cánh chuồn (Quan)',
    silhouetteHint: 'mandarin_winged_cap',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'mu_canh_chuon',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#1e1b18',
      secondaryColor: '#eab308',
      brimRadiusMul: 1.08,
      crownHeightH: 0.44,
      tiltDeg: 0,
      note: 'chụp quan + 2 cánh chuồn ngang',
    },
  },
  {
    id: 'mu_coi',
    label: 'Mũ cối (Lính)',
    silhouetteHint: 'pith_helmet',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'mu_coi',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#5c6b42',
      secondaryColor: '#3f4a2d',
      brimRadiusMul: 1.38,
      crownHeightH: 0.38,
      tiltDeg: -4,
      note: 'bán cầu xanh rêu + vành mũ cối',
    },
  },
  {
    id: 'mu_phot',
    label: 'Mũ phớt',
    silhouetteHint: 'fedora_hat',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'mu_phot',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'secondary',
      brimRadiusMul: 1.48,
      crownHeightH: 0.36,
      tiltDeg: -6,
      note: 'chỏm trụ + vành phớt + dải ruy băng',
    },
  },
  {
    id: 'mu_noi',
    label: 'Mũ nồi (Beret)',
    silhouetteHint: 'tilted_beret',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'mu_noi',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'accent',
      brimRadiusMul: 1.32,
      crownHeightH: 0.20,
      tiltDeg: 18,
      note: 'đĩa dẹt nghiêng lệch 18° + cuống',
    },
  },
  {
    id: 'mu_bao_hiem',
    label: 'Mũ bảo hiểm (Shipper)',
    silhouetteHint: 'visor_helmet',
    requires: [],
    conflicts: ['outfit.collar=hood'],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'mu_bao_hiem',
      hidesHair: true,
      isHardHat: true,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'accent',
      brimRadiusMul: 1.22,
      crownHeightH: 0.42,
      tiltDeg: 0,
      note: 'vỏ cầu bảo hộ + kính chắn gió',
    },
  },
  {
    id: 'hair_short',
    label: 'Tóc ngắn',
    silhouetteHint: 'short_cap_bangs',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_short',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#231e1b',
      brimRadiusMul: 1.07,
      crownHeightH: 0.22,
      tiltDeg: 0,
      note: 'vỏ tóc gọn + mái xéo 3 lọn',
    },
  },
  {
    id: 'hair_bun',
    label: 'Búi tóc cao',
    silhouetteHint: 'top_bun_hair',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_bun',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#211c19',
      secondaryColor: '#e11d48',
      brimRadiusMul: 1.07,
      crownHeightH: 0.42,
      tiltDeg: 0,
      note: 'vỏ tóc ôm + búi tròn lớn + trâm cài',
    },
  },
  {
    id: 'hair_ponytail',
    label: 'Tóc đuôi gà',
    silhouetteHint: 'swept_ponytail',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_ponytail',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#26201c',
      secondaryColor: '#f59e0b',
      brimRadiusMul: 1.07,
      crownHeightH: 0.28,
      tiltDeg: 0,
      note: 'vỏ tóc + chùm đuôi 3 đoạn sau gáy',
    },
  },
  {
    id: 'hair_tradao',
    label: 'Tóc trái đào (2 chỏm)',
    silhouetteHint: 'twin_buns',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_tradao',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#1f1a18',
      secondaryColor: '#ef4444',
      brimRadiusMul: 1.07,
      crownHeightH: 0.34,
      tiltDeg: 0,
      note: 'hai búi trái đào hai bên + nơ đỏ',
    },
  },
  {
    id: 'hair_slick',
    label: 'Chải bóng rẽ ngôi',
    silhouetteHint: 'pompadour_parted',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_slick',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#1b1715',
      secondaryColor: '#4a413b',
      brimRadiusMul: 1.09,
      crownHeightH: 0.30,
      tiltDeg: 0,
      note: 'mái chải phồng rẽ ngôi lệch',
    },
  },
  {
    id: 'hair_bald_wisps',
    label: 'Hói lơ thơ bạc',
    silhouetteHint: 'elder_side_wisps',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_bald_wisps',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: true,
      colorSlot: 'fixed',
      fixedColor: '#d9d4cc',
      brimRadiusMul: 1.06,
      crownHeightH: 0.14,
      tiltDeg: 0,
      note: 'vành tóc bạc hai bên + 3 sợi trên đỉnh',
    },
  },
  {
    id: 'hair_curly',
    label: 'Tóc xoăn xù',
    silhouetteHint: 'curly_cloud_crown',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'hair_curly',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'fixed',
      fixedColor: '#29211c',
      brimRadiusMul: 1.24,
      crownHeightH: 0.36,
      tiltDeg: 0,
      note: 'cụm cầu xoăn bồng bềnh quanh đỉnh',
    },
  },
  {
    id: 'none',
    label: 'Không mũ / đầu trơn',
    silhouetteHint: 'bare_head',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'headwear', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.headwear },
    params: {
      kind: 'none',
      hidesHair: false,
      isHardHat: false,
      requiresCatEarsInHeadwear: false,
      allowsSideburns: false,
      colorSlot: 'main',
      brimRadiusMul: 1.0,
      crownHeightH: 0,
      tiltDeg: 0,
      note: 'đầu trơn không phụ kiện',
    },
  },
];

export const HEADWEAR_REGISTRY = createStrictRegistry<HeadwearId, HeadwearRecord>(
  'headwear',
  RECORDS
);
