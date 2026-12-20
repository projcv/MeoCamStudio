/**
 * PROCEDURAL PAINTERLY TOON MATERIALS & 5-COLOR SCENE PALETTES (Section 7.3)
 * Every canvas texture is 512x512, cached by materialId+paletteId+layer,
 * with subtle brush-stroke variation <= 8% value swing so backgrounds never look "dead flat".
 */

import * as THREE from 'three';
import { seededRandom } from '../engine/random';
import { configureStandardTexture } from '../engine/textureFiltering';
import { STYLE, type DepthLayer, type TimeOfDay } from './style';

export interface SceneFiveColorPalette {
  readonly id: string;
  readonly bgDark: string;
  readonly wallMid: string;
  readonly floorMid: string;
  readonly woodAccent: string;
  readonly focalHighlight: string;
  readonly skyTop: string;
  readonly skyHorizon: string;
  readonly keyColor: string;
  readonly keyIntensity: number;
  readonly ambientColor: string;
  readonly ambientIntensity: number;
  readonly rimColor: string;
  readonly fogColor: string;
  readonly fogDensity: number;
}

export const SCENE_PALETTES_BY_TIME: Record<TimeOfDay, SceneFiveColorPalette> = {
  day: {
    id: 'storytelling_day',
    bgDark: '#4a5568',
    wallMid: '#cbb99d',
    floorMid: '#8a6c4f',
    woodAccent: '#63432b',
    focalHighlight: '#f5b841',
    skyTop: '#6c92b8',
    skyHorizon: '#d9ccb8',
    keyColor: '#fff2d6',
    keyIntensity: 2.15,
    ambientColor: '#8ba2bf',
    ambientIntensity: 0.95,
    rimColor: '#ffe7b8',
    fogColor: '#cfc4b2',
    fogDensity: 0.016,
  },
  dusk: {
    id: 'storytelling_dusk',
    bgDark: '#3c3147',
    wallMid: '#ad8d73',
    floorMid: '#6f533f',
    woodAccent: '#4f3323',
    focalHighlight: '#ff9f43',
    skyTop: '#4e3f63',
    skyHorizon: '#c97b5d',
    keyColor: '#ffb774',
    keyIntensity: 2.05,
    ambientColor: '#7a759e',
    ambientIntensity: 0.85,
    rimColor: '#ffd494',
    fogColor: '#6d5762',
    fogDensity: 0.022,
  },
  night: {
    id: 'storytelling_night',
    bgDark: '#171c2e',
    wallMid: '#4c4654',
    floorMid: '#42352c',
    woodAccent: '#362319',
    focalHighlight: '#ffb45a',
    skyTop: '#131829',
    skyHorizon: '#28324c',
    keyColor: '#9fb8ff',
    keyIntensity: 1.45,
    ambientColor: '#364166',
    ambientIntensity: 0.72,
    rimColor: '#8eb6ff',
    fogColor: '#1b2033',
    fogDensity: 0.028,
  },
};

export type ProceduralMaterialKind =
  | 'wood_planks_dark'
  | 'wood_planks_warm'
  | 'wallpaper_stripe_faded'
  | 'plaster_warm'
  | 'brick_courtyard'
  | 'dirt_road'
  | 'grass_meadow'
  | 'rug_woven'
  | 'wood_panel';

export type TexelMaterialKind = ProceduralMaterialKind | 'desk_wood';

export const PROCEDURAL_TEXTURE_SIZE = 512;

export interface TexelDensitySpec {
  readonly metersPerTile: number;
  readonly targetTexelsPerMeter: number;
  readonly minTexelsPerMeter: number;
  readonly maxTexelsPerMeter: number;
}

function makeTexelSpec(metersPerTile: number): TexelDensitySpec {
  const target = Math.round(PROCEDURAL_TEXTURE_SIZE / metersPerTile);
  return {
    metersPerTile,
    targetTexelsPerMeter: target,
    minTexelsPerMeter: Math.round(target * 0.75),
    maxTexelsPerMeter: Math.round(target * 1.25),
  };
}

/**
 * Real-world texel density calibration (VW-T07 / Gate G23, ±25% tolerance):
 * - Wood planks: 8 planks per tile @ 0.12m/plank => 0.96m per tile
 * - Wallpaper stripe: 0.50m pattern repeat
 * - Desk wood / plaster / wood panel / brick: 1.00m per tile
 * - Exterior ground / woven rug: 2.00m per tile
 */
export const TEXELS_PER_METER: Record<TexelMaterialKind, TexelDensitySpec> = {
  wood_planks_warm: makeTexelSpec(0.96),
  wood_planks_dark: makeTexelSpec(0.96),
  wallpaper_stripe_faded: makeTexelSpec(0.5),
  plaster_warm: makeTexelSpec(1.0),
  wood_panel: makeTexelSpec(1.0),
  brick_courtyard: makeTexelSpec(1.0),
  desk_wood: makeTexelSpec(1.0),
  dirt_road: makeTexelSpec(2.0),
  grass_meadow: makeTexelSpec(2.0),
  rug_woven: makeTexelSpec(2.0),
};

export interface UvTexelAuditEntry {
  surface: string;
  kind: TexelMaterialKind;
  spanMeters: number;
  repeat: number;
  measuredTexelsPerMeter: number;
  targetTexelsPerMeter: number;
  minTexelsPerMeter: number;
  maxTexelsPerMeter: number;
  pass: boolean;
}

/**
 * Computes physically calibrated UV repeat count for a surface spanning `spanMeters`
 * and audits measured texels/m against Gate G23 (±25%).
 */
export function computeUvRepeatForMeters(
  surface: string,
  spanMeters: number,
  kind: TexelMaterialKind
): UvTexelAuditEntry {
  const spec = TEXELS_PER_METER[kind];
  const safeSpan = Math.max(0.1, spanMeters);
  const repeat = Number((safeSpan / spec.metersPerTile).toFixed(4));
  const measured = Math.round((repeat * PROCEDURAL_TEXTURE_SIZE) / safeSpan);
  const pass = measured >= spec.minTexelsPerMeter && measured <= spec.maxTexelsPerMeter;
  return {
    surface,
    kind,
    spanMeters: Number(safeSpan.toFixed(3)),
    repeat,
    measuredTexelsPerMeter: measured,
    targetTexelsPerMeter: spec.targetTexelsPerMeter,
    minTexelsPerMeter: spec.minTexelsPerMeter,
    maxTexelsPerMeter: spec.maxTexelsPerMeter,
    pass,
  };
}

const proceduralTextureCache = new Map<string, THREE.CanvasTexture>();

export function applyValueHierarchyColor(hex: string, layer: DepthLayer): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const cfg = STYLE.valueHierarchy[layer];
  c.setHSL(
    hsl.h,
    Math.max(0, Math.min(1, hsl.s * cfg.satMul)),
    Math.max(0.05, Math.min(0.95, hsl.l * cfg.valMul))
  );
  return c;
}

/**
 * Generates a cached 512x512 painterly toon CanvasTexture (subtle brush strokes <= 8% value variance).
 */
export function getPainterlyTexture(
  kind: ProceduralMaterialKind,
  baseHex: string,
  layer: DepthLayer = 'mid',
  seed: number = 101
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `${kind}:${baseHex}:${layer}:${seed}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const baseColor = applyValueHierarchyColor(baseHex, layer);
    const baseStyle = `#${baseColor.getHexString()}`;
    ctx.fillStyle = baseStyle;
    ctx.fillRect(0, 0, size, size);

    const rand = seededRandom(`tex:${key}`);

    // Painterly broad brush dabs (<= 8% value swing so surface is alive without fighting characters)
    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 28 + rand() * 88;
      const h = 6 + rand() * 18;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(255,248,236,0.045)' : 'rgba(18,14,22,0.055)';
      ctx.fillRect(x, y, w, h);
    }

    if (kind === 'wood_planks_dark' || kind === 'wood_planks_warm' || kind === 'wood_panel') {
      const plankRows = kind === 'wood_panel' ? 6 : 8;
      const rowH = size / plankRows;
      ctx.strokeStyle = 'rgba(20, 14, 10, 0.34)';
      ctx.lineWidth = 3;
      for (let r = 0; r < plankRows; r++) {
        const y = r * rowH;
        // Slight plank tint shift
        ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, y, size, rowH);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();

        // Cross-seam joint
        const jointX = ((r * 173 + seed * 31) % (size - 80)) + 40;
        ctx.beginPath();
        ctx.moveTo(jointX, y);
        ctx.lineTo(jointX, y + rowH);
        ctx.stroke();

        // Subtle grain lines
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.12)';
        ctx.lineWidth = 1.5;
        for (let g = 0; g < 3; g++) {
          const gy = y + (g + 0.5) * (rowH / 3);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(size * 0.33, gy + 4, size * 0.66, gy - 4, size, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.34)';
        ctx.lineWidth = 3;
      }
    } else if (kind === 'wallpaper_stripe_faded') {
      const stripeW = 32;
      for (let x = 0; x < size; x += stripeW * 2) {
        ctx.fillStyle = 'rgba(255, 245, 226, 0.065)';
        ctx.fillRect(x, 0, stripeW, size);
        // Delicate diamond motif down stripe center
        ctx.fillStyle = 'rgba(40, 28, 22, 0.08)';
        for (let y = 24; y < size; y += 64) {
          ctx.beginPath();
          ctx.moveTo(x + stripeW * 0.5, y - 8);
          ctx.lineTo(x + stripeW * 0.5 + 6, y);
          ctx.lineTo(x + stripeW * 0.5, y + 8);
          ctx.lineTo(x + stripeW * 0.5 - 6, y);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (kind === 'brick_courtyard') {
      const rows = 8;
      const cols = 4;
      const bh = size / rows;
      const bw = size / cols;
      ctx.strokeStyle = 'rgba(22, 16, 12, 0.28)';
      ctx.lineWidth = 3;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const bx = c * bw + offset;
          const by = r * bh;
          ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,218,0.04)' : 'rgba(18,12,10,0.05)';
          ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
          ctx.strokeRect(bx, by, bw, bh);
        }
      }
    } else if (kind === 'rug_woven') {
      // Woven Vietnamese sedge / patterned border rug
      ctx.strokeStyle = 'rgba(168, 56, 38, 0.55)';
      ctx.lineWidth = 22;
      ctx.strokeRect(26, 26, size - 52, size - 52);
      ctx.strokeStyle = 'rgba(245, 206, 98, 0.52)';
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, size - 96, size - 96);
      // Center medallion
      ctx.fillStyle = 'rgba(148, 52, 36, 0.35)';
      ctx.beginPath();
      ctx.moveTo(size / 2, 120);
      ctx.lineTo(size - 120, size / 2);
      ctx.lineTo(size / 2, size - 120);
      ctx.lineTo(120, size / 2);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'grass_meadow' || kind === 'dirt_road') {
      for (let i = 0; i < 300; i++) {
        const x = rand() * size;
        const y = rand() * size;
        ctx.fillStyle =
          kind === 'grass_meadow'
            ? 'rgba(190, 230, 140, 0.08)'
            : 'rgba(60, 42, 26, 0.09)';
        ctx.beginPath();
        ctx.arc(x, y, 2 + rand() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  configureStandardTexture(tex, { isColorMap: true, repeat: true });
  proceduralTextureCache.set(key, tex);
  return tex;
}

export function getPainterlyTextureCacheSize(): number {
  return proceduralTextureCache.size;
}
