/**
 * B2 — WORLD-METER PROCEDURAL HAND-PAINTED TEXTURES (Node & WebGL identical DataTexture)
 * - Cycle <= 1.0m on all wall/floor textures (Gate B-G6)
 * - Anisotropy 8 + mipmaps + SRGBColorSpace
 * - Crisp hand-painted detail (plaster trowel/cracks, 0.15m wood planks, 0.30m tiles, brick, wainscot)
 * - Exact box/triplanar world-meter UV mapper so textures never stretch or blur
 */

import * as THREE from 'three';
import type { MaterialKindV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';
import { seededMulberry } from '../../world/coords';
import { computeLaplacianVariance } from '../renderTestkit';

export interface ProceduralTextureRecord {
  readonly kind: MaterialKindV3;
  readonly cycleMeters: number;
  readonly texture: THREE.DataTexture;
  readonly width: number;
  readonly height: number;
  readonly laplacianVariance: number;
}

export const MATERIAL_CYCLE_METERS: Record<MaterialKindV3, number> = {
  plaster_aged: 0.90,
  wood_plank_015: 0.90, // 6 planks × 0.15m = 0.90m (<= 1.0m)
  terracotta_tile_030: 0.90, // 3×3 tiles × 0.30m = 0.90m (<= 1.0m)
  wood_wainscot: 0.80,
  brick_patched: 0.90,
  roof_tile_clay: 0.80,
  dirt_lane: 0.95,
};

const textureCache = new Map<string, ProceduralTextureRecord>();

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function setPixel(
  data: Uint8Array,
  size: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha = 1.0
): void {
  const wx = ((x % size) + size) % size;
  const wy = ((y % size) + size) % size;
  const idx = (wy * size + wx) * 4;
  if (alpha >= 0.999) {
    data[idx] = clampByte(r);
    data[idx + 1] = clampByte(g);
    data[idx + 2] = clampByte(b);
    data[idx + 3] = 255;
  } else {
    const inv = 1 - alpha;
    data[idx] = clampByte(r * alpha + data[idx]! * inv);
    data[idx + 1] = clampByte(g * alpha + data[idx + 1]! * inv);
    data[idx + 2] = clampByte(b * alpha + data[idx + 2]! * inv);
    data[idx + 3] = 255;
  }
}

function fillRect(
  data: Uint8Array,
  size: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  alpha = 1.0
): void {
  const ix0 = Math.floor(x0);
  const iy0 = Math.floor(y0);
  const iw = Math.ceil(w);
  const ih = Math.ceil(h);
  for (let dy = 0; dy < ih; dy++) {
    for (let dx = 0; dx < iw; dx++) {
      setPixel(data, size, ix0 + dx, iy0 + dy, r, g, b, alpha);
    }
  }
}

function drawLine(
  data: Uint8Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
  thickness = 1
): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cy = Math.round(y0 + (y1 - y0) * t);
    for (let oy = -thickness; oy <= thickness; oy++) {
      for (let ox = -thickness; ox <= thickness; ox++) {
        if (ox * ox + oy * oy <= thickness * thickness + 0.5) {
          setPixel(data, size, cx + ox, cy + oy, r, g, b, alpha);
        }
      }
    }
  }
}

/**
 * Generates a crisp, hand-painted procedural DataTexture calibrated to real meters.
 * Cached deterministically by (kind, baseHex, seed).
 */
export function getSceneMaterialTexture(
  kind: MaterialKindV3,
  baseHex: string,
  seed = 101
): ProceduralTextureRecord {
  const key = `${kind}:${baseHex}:${seed}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  // 256×256 crisp DataTexture (fast in Node & sharp with 0.8–0.95m cycle + anisotropy 8)
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const [br, bg, bb] = hexToRgbTuple(baseHex);
  const rand = seededMulberry(`scene_tex:${key}`, seed);

  // Base fill + subtle fine painterly tooth
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (rand() - 0.5) * 14;
      setPixel(data, size, x, y, br + n, bg + n, bb + n, 1.0);
    }
  }

  if (kind === 'plaster_aged') {
    // Crisp limewash trowel patches + subtle vertical rain streaks + fine hairline plaster cracks
    for (let i = 0; i < 65; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const pw = 12 + rand() * 34;
      const ph = 8 + rand() * 24;
      const delta = (rand() - 0.48) * 34;
      fillRect(data, size, px, py, pw, ph, br + delta, bg + delta, bb + delta, 0.35);
    }
    // Crisp horizontal limewash brush ribs
    for (let i = 0; i < 36; i++) {
      const y = rand() * size;
      const x = rand() * size;
      const len = 18 + rand() * 52;
      drawLine(data, size, x, y, x + len, y + (rand() - 0.5) * 3, br + 24, bg + 20, bb + 14, 0.32, 1);
    }
    // Hand-drawn hairline age cracks (sharp contrast so walls never look blurry!)
    for (let c = 0; c < 6; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      for (let seg = 0; seg < 6; seg++) {
        const nx = cx + (rand() - 0.5) * 26;
        const ny = cy + 6 + rand() * 18;
        drawLine(data, size, cx, cy, nx, ny, br - 55, bg - 52, bb - 48, 0.65, 0);
        cx = nx;
        cy = ny;
      }
    }
  } else if (kind === 'wood_plank_015' || kind === 'wood_wainscot') {
    const isVertical = kind === 'wood_wainscot';
    const plankCount = isVertical ? 5 : 6;
    const plankSpan = size / plankCount;

    for (let p = 0; p < plankCount; p++) {
      const tint = ((p % 3) - 1) * 14 + (rand() - 0.5) * 10;
      if (isVertical) {
        fillRect(data, size, p * plankSpan, 0, plankSpan, size, br + tint, bg + tint * 0.9, bb + tint * 0.8, 0.5);
      } else {
        fillRect(data, size, 0, p * plankSpan, size, plankSpan, br + tint, bg + tint * 0.9, bb + tint * 0.8, 0.5);
      }
      // Crisp plank bevel seam (warm umber groove + warm catchlight edge, never crushed black)
      const seamPos = Math.round(p * plankSpan);
      const gr = Math.max(22, br - 46);
      const gg = Math.max(16, bg - 42);
      const gb = Math.max(12, bb - 36);
      if (isVertical) {
        fillRect(data, size, seamPos, 0, 3, size, gr, gg, gb, 0.82);
        fillRect(data, size, seamPos + 3, 0, 2, size, br + 28, bg + 24, bb + 18, 0.45);
      } else {
        fillRect(data, size, 0, seamPos, size, 3, gr, gg, gb, 0.82);
        fillRect(data, size, 0, seamPos + 3, size, 2, br + 28, bg + 24, bb + 18, 0.45);
        // End butt-joint per plank
        const jx = Math.floor(((p * 97 + seed * 19) % (size - 40)) + 20);
        fillRect(data, size, jx, seamPos, 2, plankSpan, Math.max(24, br - 42), Math.max(18, bg - 38), Math.max(14, bb - 34), 0.75);
      }
      // Crisp hand-drawn wood grain lines
      for (let g = 0; g < 5; g++) {
        const offset = (g + 0.5) * (plankSpan / 5);
        if (isVertical) {
          drawLine(data, size, p * plankSpan + offset, 0, p * plankSpan + offset + (rand() - 0.5) * 4, size, br - 28, bg - 26, bb - 22, 0.42, 0);
        } else {
          drawLine(data, size, 0, p * plankSpan + offset, size, p * plankSpan + offset + (rand() - 0.5) * 4, br - 28, bg - 26, bb - 22, 0.42, 0);
        }
      }
    }
  } else if (kind === 'terracotta_tile_030') {
    // 3×3 grid of 0.30m terracotta tiles per 0.90m cycle
    const grid = 3;
    const cell = size / grid;
    for (let ry = 0; ry < grid; ry++) {
      for (let rx = 0; rx < grid; rx++) {
        const delta = (rand() - 0.5) * 26;
        const x0 = rx * cell;
        const y0 = ry * cell;
        fillRect(data, size, x0 + 3, y0 + 3, cell - 6, cell - 6, br + delta, bg + delta * 0.85, bb + delta * 0.75, 0.65);
        // Inner tile highlight & weathered corner
        fillRect(data, size, x0 + 4, y0 + 4, cell - 8, 2, br + 32, bg + 24, bb + 18, 0.5);
        fillRect(data, size, x0 + 4, y0 + 4, 2, cell - 8, br + 24, bg + 18, bb + 14, 0.4);
        // Mortar groove
        fillRect(data, size, x0, y0, cell, 4, br - 54, bg - 48, bb - 42, 0.9);
        fillRect(data, size, x0, y0, 4, cell, br - 54, bg - 48, bb - 42, 0.9);
      }
    }
  } else if (kind === 'brick_patched') {
    const rows = 8;
    const cols = 4;
    const bh = size / rows;
    const bw = size / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let c = 0; c < cols; c++) {
        const bx = (c * bw + shift) % size;
        const by = r * bh;
        const delta = (rand() - 0.45) * 38;
        fillRect(data, size, bx + 2, by + 2, bw - 4, bh - 4, br + delta, bg + delta * 0.8, bb + delta * 0.7, 0.82);
        // Mortar lines
        fillRect(data, size, bx, by, bw, 3, br + 38, bg + 34, bb + 26, 0.75);
        fillRect(data, size, bx, by, 3, bh, br + 38, bg + 34, bb + 26, 0.75);
      }
    }
    // Patched lime plaster spot
    fillRect(data, size, 32, 86, 78, 52, 186, 168, 142, 0.58);
  } else if (kind === 'roof_tile_clay') {
    const rows = 8;
    const cols = 6;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let c = 0; c < cols; c++) {
        const tx = (c * cw + shift) % size;
        const ty = r * rh;
        const delta = (rand() - 0.5) * 28;
        fillRect(data, size, tx + 2, ty + 2, cw - 3, rh - 3, br + delta, bg + delta * 0.8, bb + delta * 0.75, 0.85);
        fillRect(data, size, tx, ty + rh - 3, cw, 3, br - 52, bg - 42, bb - 36, 0.92);
        fillRect(data, size, tx, ty, 2, rh, br - 36, bg - 30, bb - 26, 0.72);
      }
    }
  } else if (kind === 'dirt_lane') {
    // Packed earth pebbles, wagon ruts & subtle dry grass specks
    for (let i = 0; i < 190; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 2 + rand() * 5;
      const d = (rand() - 0.5) * 52;
      fillRect(data, size, px, py, rad, rad, br + d, bg + d * 0.9, bb + d * 0.8, 0.7);
    }
    // Wheel/foot path ruts
    for (let i = 0; i < 12; i++) {
      const x = 36 + (i % 2) * 140 + (rand() - 0.5) * 18;
      drawLine(data, size, x, 0, x + (rand() - 0.5) * 10, size, br - 34, bg - 30, bb - 24, 0.45, 2);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = SCENE_TOKENS.textures.anisotropy;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const laplacianVariance = computeLaplacianVariance(data, size, size);
  const record: ProceduralTextureRecord = {
    kind,
    cycleMeters: MATERIAL_CYCLE_METERS[kind],
    texture,
    width: size,
    height: size,
    laplacianVariance,
  };
  textureCache.set(key, record);
  return record;
}

/**
 * Applies exact box/triplanar world-meter UV projection to any BufferGeometry
 * so 1 texture repeat = `cycleMeters` (<= 1.0m), regardless of mesh dimensions.
 */
export function applyWorldMeterBoxUVs(
  geometry: THREE.BufferGeometry,
  cycleMeters: number
): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position');
  let norm = geometry.getAttribute('normal');
  if (!norm) {
    geometry.computeVertexNormals();
    norm = geometry.getAttribute('normal');
  }
  const uvArr = new Float32Array(pos.count * 2);
  const invCycle = 1 / Math.max(0.1, cycleMeters);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      // Top/bottom horizontal surface -> XZ
      u = x * invCycle;
      v = z * invCycle;
    } else if (nx >= ny && nx >= nz) {
      // East/West vertical wall -> ZY
      u = z * invCycle;
      v = y * invCycle;
    } else {
      // North/South vertical wall -> XY
      u = x * invCycle;
      v = y * invCycle;
    }
    uvArr[i * 2] = u;
    uvArr[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return geometry;
}

export function createWorldTexturedMaterial(
  kind: MaterialKindV3,
  baseHex: string,
  options?: {
    side?: THREE.Side;
    seed?: number;
    layer?: 'back' | 'mid';
  }
): { material: THREE.MeshToonMaterial; record: ProceduralTextureRecord } {
  const record = getSceneMaterialTexture(kind, baseHex, options?.seed ?? 101);
  const material = new THREE.MeshToonMaterial({
    color: '#ffffff',
    map: record.texture,
    side: options?.side ?? THREE.FrontSide,
  });
  material.userData.toonCertified = true;
  material.userData.depthLayer = options?.layer ?? 'back';
  material.userData.textureCycleMeters = record.cycleMeters;
  material.userData.laplacianVariance = record.laplacianVariance;
  return { material, record };
}

export function auditAllSceneMaterialTextures(): {
  pass: boolean;
  entries: readonly { kind: MaterialKindV3; cycleMeters: number; laplacianVariance: number; pass: boolean }[];
} {
  const kinds: MaterialKindV3[] = [
    'plaster_aged',
    'wood_plank_015',
    'terracotta_tile_030',
    'wood_wainscot',
    'brick_patched',
    'roof_tile_clay',
    'dirt_lane',
  ];
  const sampleHex: Record<MaterialKindV3, string> = {
    plaster_aged: '#cbb79c',
    wood_plank_015: '#846144',
    terracotta_tile_030: '#8d533d',
    wood_wainscot: '#5c3c27',
    brick_patched: '#9c5a44',
    roof_tile_clay: '#7a3c2d',
    dirt_lane: '#73614e',
  };
  const entries = kinds.map((kind) => {
    const rec = getSceneMaterialTexture(kind, sampleHex[kind], 101);
    const pass =
      rec.cycleMeters <= SCENE_TOKENS.gates.maxTextureCycleM &&
      rec.laplacianVariance >= SCENE_TOKENS.textures.minLaplacianVariance;
    return {
      kind,
      cycleMeters: rec.cycleMeters,
      laplacianVariance: rec.laplacianVariance,
      pass,
    };
  });
  return { pass: entries.every((e) => e.pass), entries };
}
