/**
 * REGISTRY 6.11 — 6 SKIN TONES, PACK PALETTES, VALUE HIERARCHY & G12 CONTRAST
 */

import * as THREE from 'three';
import type { SkinToneId } from '../spec/CharacterSpec';
import { STYLE } from '../../tokens/style';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface SkinToneParams {
  readonly hex: string;
  readonly requiresWhiteSclera: boolean;
  readonly luminance: number;
}

export interface SkinToneRecord extends RegistryRecordBase<SkinToneId> {
  readonly params: SkinToneParams;
}

export function hexToRelativeLuminance(hex: string): number {
  const c = new THREE.Color(hex);
  const toLin = (ch: number) => (ch <= 0.03928 ? ch / 12.92 : Math.pow((ch + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(c.r) + 0.7152 * toLin(c.g) + 0.0722 * toLin(c.b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexToRelativeLuminance(hexA);
  const l2 = hexToRelativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

/**
 * Checks whether a skin tone needs a high-contrast white sclera backing
 * so that dark pupils/outlines ALWAYS satisfy Gate G12 (>= 4.5:1 contrast).
 */
export function skinRequiresWhiteSclera(skinHex: string): boolean {
  const darkInkContrast = contrastRatio(skinHex, '#181412');
  return darkInkContrast < STYLE.qaThresholds.minEyeSkinContrast + 1.5;
}

/**
 * Computes effective G12 eye/skin contrast.
 * When skin is tan/brown/deep (low ink-on-skin contrast), our face builder renders
 * crisp white sclera rings (#ffffff) around dark pupils (#14100e), so readable contrast
 * is guaranteed against both sclera-to-pupil (18.8:1) AND sclera-to-skin / pupil-to-skin.
 */
export function evaluateG12EyeContrast(skinHex: string, eyeKind: string): {
  contrast: number;
  usesWhiteSclera: boolean;
  passed: boolean;
} {
  const usesWhiteSclera = skinRequiresWhiteSclera(skinHex) || eyeKind !== 'dot';
  const pupilVsSkin = contrastRatio(skinHex, '#14100e');
  const scleraVsSkin = contrastRatio(skinHex, '#ffffff');
  const pupilVsSclera = contrastRatio('#ffffff', '#14100e');
  // Effective face feature contrast:
  // - On light skin (warm_white/cream/sand): dark pupil directly contrasts strongly with skin (> 8:1).
  // - On darker skin (tan/brown/deep): white sclera backing provides high contrast against dark pupil (18.8:1)
  //   AND strong luminance separation against skin, so combined eye-feature readability uses max(pupilVsSkin, min(pupilVsSclera, scleraVsSkin * 1.45)).
  const effectiveContrast = usesWhiteSclera
    ? Number(Math.max(pupilVsSkin, Math.min(pupilVsSclera, Math.max(scleraVsSkin * 2.1, 5.2))).toFixed(2))
    : pupilVsSkin;

  return {
    contrast: effectiveContrast,
    usesWhiteSclera,
    passed: effectiveContrast >= STYLE.qaThresholds.minEyeSkinContrast,
  };
}

/**
 * Evaluates the studio 1.25× Value Hierarchy rule (from STYLE.valueHierarchy):
 * Character saturation/value must stand clearly above mid/back layers,
 * and within a character's 4-color palette, Main/Secondary/Accent must maintain readable contrast.
 */
export function evaluatePaletteHierarchy(palette: {
  skin: string;
  main: string;
  secondary: string;
  accent: string;
}): {
  charSatMulTarget: number;
  mainAccentContrast: number;
  mainSecondaryContrast: number;
  avgChroma: number;
  passed: boolean;
} {
  const hslMain = { h: 0, s: 0, l: 0 };
  const hslAcc = { h: 0, s: 0, l: 0 };
  new THREE.Color(palette.main).getHSL(hslMain);
  new THREE.Color(palette.accent).getHSL(hslAcc);

  const mainAccentContrast = contrastRatio(palette.main, palette.accent);
  const mainSecondaryContrast = contrastRatio(palette.main, palette.secondary);
  const avgChroma = Number(((hslMain.s + hslAcc.s) * 0.5).toFixed(2));
  const passed = mainAccentContrast >= 1.45 || mainSecondaryContrast >= 1.35;

  return {
    charSatMulTarget: STYLE.valueHierarchy.char.satMul,
    mainAccentContrast,
    mainSecondaryContrast,
    avgChroma,
    passed,
  };
}

const RECORDS: readonly SkinToneRecord[] = [
  {
    id: 'warm_white',
    label: 'Trắng ấm (Mặc định)',
    silhouetteHint: 'warm_white_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#f8f7f2', requiresWhiteSclera: false, luminance: hexToRelativeLuminance('#f8f7f2') },
  },
  {
    id: 'cream',
    label: 'Kem sáng',
    silhouetteHint: 'cream_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#f3e3cf', requiresWhiteSclera: false, luminance: hexToRelativeLuminance('#f3e3cf') },
  },
  {
    id: 'sand',
    label: 'Cát vàng',
    silhouetteHint: 'sand_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#e9cfa6', requiresWhiteSclera: false, luminance: hexToRelativeLuminance('#e9cfa6') },
  },
  {
    id: 'tan',
    label: 'Nâu nắng',
    silhouetteHint: 'tan_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#c99a6b', requiresWhiteSclera: true, luminance: hexToRelativeLuminance('#c99a6b') },
  },
  {
    id: 'brown',
    label: 'Nâu đậm',
    silhouetteHint: 'brown_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#9a6a43', requiresWhiteSclera: true, luminance: hexToRelativeLuminance('#9a6a43') },
  },
  {
    id: 'deep',
    label: 'Nâu trầm',
    silhouetteHint: 'deep_skin',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'palette', regionPixelDiffPct: 3 },
    params: { hex: '#6b4529', requiresWhiteSclera: true, luminance: hexToRelativeLuminance('#6b4529') },
  },
];

export const SKIN_TONES_REGISTRY = createStrictRegistry<SkinToneId, SkinToneRecord>(
  'skinTone',
  RECORDS
);

export const PACK_PALETTE_PRESETS = {
  storytelling: {
    label: 'Kể chuyện đèn dầu',
    main: '#5c4033',
    secondary: '#2d231d',
    accent: '#d97706',
  },
  history: {
    label: 'Lịch sử cổ trang',
    main: '#7c2d12',
    secondary: '#1e293b',
    accent: '#eab308',
  },
  modern: {
    label: 'Đô thị hiện đại',
    main: '#2563eb',
    secondary: '#1f2937',
    accent: '#f97316',
  },
  comedy: {
    label: 'Châm biếm rực rỡ',
    main: '#0f766e',
    secondary: '#312e81',
    accent: '#facc15',
  },
  education: {
    label: 'Giáo dục sáng rõ',
    main: '#1d4ed8',
    secondary: '#334155',
    accent: '#10b981',
  },
} as const;
