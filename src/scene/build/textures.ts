/**
 * SCENE V3 PROCEDURAL CRISP PAINTERLY TEXTURE GENERATOR & WORLD-METER UV MAPPER
 * 100% deterministic (seeded PRNG, zero Math.random).
 * Produces natural, high-craft sRGB DataTextures (Laplacian variance >= 24, cycle <= 1.0 m)
 * with authentic material grain, subtle warm/cool micro-variation, and ZERO wavy zebra artifacts.
 */

import * as THREE from 'three';
import type { TextureKindV3 } from '../SceneSpec';

export const TEXTURE_CYCLE_METERS: Record<TextureKindV3, number> = {
  plaster_aged: 0.90,
  wood_planks_015m: 0.75,
  brick_tile_030m: 0.60,
  brick_wall_aged: 0.72,
  wainscot_wood: 0.80,
  dirt_cobble: 0.86,
  roof_tiles_vn: 0.64,
  cloth_awning: 0.64,
  rug_woven: 0.56,
  terrazzo_tile: 0.60,
  concrete_modern: 0.90,
  acoustic_slat: 0.60,
  asphalt_road: 0.96,
  water_ripples: 0.96,
  forest_moss: 0.90,
  stone_courtyard: 0.84,
  classroom_tile: 0.60,
};

function makePrng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Seamless tileable bilinear value noise over a `period x period` grid */
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx) % period;
  const y0 = Math.floor(gy) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = gx - Math.floor(gx);
  const fy = gy - Math.floor(gy);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x1, y0, seed);
  const n01 = hash2i(x0, y1, seed);
  const n11 = hash2i(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function hexToSrgbBytes(hex: string): [number, number, number] {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return [clampByte(c.r * 255), clampByte(c.g * 255), clampByte(c.b * 255)];
}

const TEXTURE_CACHE = new Map<string, THREE.DataTexture>();

/**
 * Generates (or retrieves cached) crisp deterministic sRGB DataTexture for architectural surfaces.
 */
export function getCrispSceneTexture(
  kind: TextureKindV3,
  tintHex: string,
  seed: number
): THREE.DataTexture {
  const key = `${kind}|${tintHex.toLowerCase()}|${seed}`;
  const cached = TEXTURE_CACHE.get(key);
  if (cached) return cached;

  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const [br, bg, bb] = hexToSrgbBytes(tintHex);
  const rng = makePrng(seed ^ (kind.length * 9187));

  const cellJitter = new Float32Array(64);
  const hueShift = new Float32Array(64);
  for (let i = 0; i < 64; i++) {
    cellJitter[i] = (rng() - 0.5) * 0.18;
    hueShift[i] = (rng() - 0.5) * 20;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let factor = 1.0;
      let rOff = 0;
      let gOff = 0;
      let bOff = 0;

      const u = x / size;
      const v = y / size;
      const fineNoise = (hash2i(x, y, seed + 17) - 0.5) * 0.16;
      const medNoise = (tileNoise(u, v, 16, seed + 53) - 0.5) * 0.14;
      const broadWash = (tileNoise(u, v, 4, seed + 109) - 0.5) * 0.10;

      switch (kind) {
        case 'brick_tile_030m':
        case 'classroom_tile':
        case 'terrazzo_tile': {
          const tiles = 4;
          const cell = size / tiles;
          const cx = Math.floor(x / cell);
          const cy = Math.floor(y / cell);
          const lx = x % cell;
          const ly = y % cell;
          const groutW = kind === 'brick_tile_030m' ? 3 : 2;
          const isGrout = lx < groutW || ly < groutW || lx >= cell - 1 || ly >= cell - 1;
          const bevel =
            lx === groutW || ly === groutW ? 0.10 : lx === cell - 2 || ly === cell - 2 ? -0.10 : 0;
          const idx = (cy * 7 + cx * 3) & 63;
          const cj = cellJitter[idx]!;
          const hs = hueShift[idx]!;
          if (isGrout) {
            factor = kind === 'brick_tile_030m' ? 0.58 : 0.72;
            rOff = 6;
            gOff = 5;
            bOff = 2;
          } else if (kind === 'terrazzo_tile') {
            const fleckA = hash2i(x >> 1, y >> 1, seed + 131);
            const fleckB = hash2i(x >> 2, y >> 2, seed + 197);
            const border = lx > 5 && lx < cell - 6 && ly > 5 && ly < cell - 6 ? 0 : -0.05;
            factor = 1.0 + cj * 0.45 + bevel + border + fineNoise * 0.75 + broadWash * 0.5;
            if (fleckA > 0.89) {
              rOff = 26;
              gOff = 18;
              bOff = 8;
            } else if (fleckA < 0.08) {
              rOff = -24;
              gOff = -20;
              bOff = -16;
            } else if (fleckB > 0.90) {
              rOff = 16;
              gOff = -8;
              bOff = -10;
            }
          } else if (kind === 'classroom_tile') {
            // Classic Vietnamese vintage cement encaustic tile with subtle diamond inlay
            const dx = Math.abs(lx - cell * 0.5) / (cell * 0.5);
            const dy = Math.abs(ly - cell * 0.5) / (cell * 0.5);
            const diamond = Math.abs(dx + dy - 0.65) < 0.09 ? -0.09 : 0;
            const checker = ((cx + cy) & 1) === 1 ? -0.06 : 0.04;
            factor = 1.0 + cj * 0.45 + checker + diamond + bevel + fineNoise * 0.7;
          } else {
            // Warm kiln-fired terracotta courtyard tile with rich warm earth variation
            factor = 0.98 + cj * 0.8 + bevel + medNoise * 0.6 + fineNoise * 0.85;
            rOff = hs * 0.75;
            gOff = hs * 0.25;
            bOff = -hs * 0.2;
          }
          break;
        }

        case 'brick_wall_aged': {
          const rows = 8;
          const cols = 4;
          const rh = size / rows;
          const rw = size / cols;
          const row = Math.floor(y / rh);
          const ox = (x + (row % 2) * (rw * 0.5)) % size;
          const col = Math.floor(ox / rw);
          const lx = ox % rw;
          const ly = y % rh;
          const isMortar = lx < 3 || ly < 3;
          const idx = (row * 5 + col * 11) & 63;
          const cj = cellJitter[idx]!;
          const hs = hueShift[idx]!;
          if (isMortar) {
            factor = 0.72 + fineNoise * 0.4;
            rOff = 22;
            gOff = 19;
            bOff = 14;
          } else {
            const edge = lx < 5 || ly < 5 ? 0.09 : lx > rw - 3 || ly > rh - 3 ? -0.11 : 0;
            factor = 0.96 + cj * 0.95 + edge + medNoise * 0.6 + fineNoise * 0.85;
            rOff = hs * 0.85;
            gOff = hs * 0.3;
            bOff = -hs * 0.15;
          }
          break;
        }

        case 'wood_planks_015m':
        case 'wainscot_wood': {
          const planks = kind === 'wainscot_wood' ? 6 : 8;
          const pw = size / planks;
          const pxIdx = Math.floor(x / pw);
          const lx = x % pw;
          const seam = lx < 2 || ((y + pxIdx * 79) % 128) < 2;
          const bevel = lx === 2 ? 0.08 : lx === pw - 1 ? -0.09 : 0;
          const grainWave = Math.sin(
            (lx / pw) * Math.PI * 5 + Math.sin(v * Math.PI * 4 + pxIdx * 1.7) * 1.6
          );
          const grain = grainWave * 0.065 + (tileNoise(u, v, 24, seed + 41) - 0.5) * 0.08;
          const idx = (pxIdx * 9) & 63;
          const cj = cellJitter[idx]!;
          const hs = hueShift[idx]!;
          factor = seam ? 0.50 : 1.0 + cj * 0.7 + bevel + grain + fineNoise * 0.65;
          if (!seam) {
            rOff = hs * 0.45;
            gOff = hs * 0.2;
          }
          break;
        }

        case 'roof_tiles_vn': {
          const cols = 6;
          const rows = 6;
          const cw = size / cols;
          const rh = size / rows;
          const row = Math.floor(y / rh);
          const ox = (x + (row % 2) * (cw * 0.5)) % size;
          const col = Math.floor(ox / cw);
          const lx = ox % cw;
          const ly = y % rh;
          const arch = Math.sin((lx / cw) * Math.PI);
          const lipShadow = ly < 4 ? -0.34 : ly < 7 ? -0.14 : 0;
          const sideSeam = lx < 2 ? -0.22 : 0;
          const idx = (row * 7 + col * 5) & 63;
          const cj = cellJitter[idx]!;
          const hs = hueShift[idx]!;
          factor = 0.88 + arch * 0.22 + lipShadow + sideSeam + cj * 0.65 + fineNoise * 0.65;
          rOff = hs * 0.65;
          gOff = hs * 0.25;
          break;
        }

        case 'stone_courtyard':
        case 'dirt_cobble': {
          const rows = kind === 'dirt_cobble' ? 6 : 4;
          const rh = size / rows;
          const row = Math.floor(y / rh);
          const cols = kind === 'dirt_cobble' ? 6 : row % 2 === 0 ? 3 : 4;
          const rw = size / cols;
          const ox = (x + row * 37) % size;
          const col = Math.floor(ox / rw);
          const lx = ox % rw;
          const ly = y % rh;
          const isJoint = lx < 3 || ly < 3;
          const idx = (row * 13 + col * 5) & 63;
          const cj = cellJitter[idx]!;
          const hs = hueShift[idx]!;
          if (isJoint) {
            factor = 0.58;
            // Subtle warm moss/earth in cobblestone joints
            gOff = kind === 'dirt_cobble' ? 10 : 6;
            rOff = 3;
          } else {
            const pock = hash2i(x >> 1, y >> 1, seed + 88) > 0.85 ? -0.12 : 0;
            factor = 0.98 + cj * 0.75 + medNoise * 0.85 + fineNoise * 0.9 + pock;
            rOff = hs * 0.35;
            gOff = hs * 0.3;
            bOff = hs * 0.15;
          }
          break;
        }

        case 'rug_woven': {
          const strip = 12;
          const sx = Math.floor(x / strip);
          const sy = Math.floor(y / strip);
          const lx = x % strip;
          const ly = y % strip;
          const overX = ((sx + sy) & 1) === 0;
          const border = x < 18 || x > size - 19 || y < 18 || y > size - 19;
          const innerTrim =
            (x >= 22 && x <= 26) ||
            (x >= size - 27 && x <= size - 23) ||
            (y >= 22 && y <= 26) ||
            (y >= size - 27 && y <= size - 23);
          const edge = lx < 2 || ly < 2;
          factor = edge ? 0.62 : (overX ? 1.10 : 0.88) + fineNoise * 0.55;
          if (border) {
            rOff = 24;
            gOff = 15;
            bOff = -8;
          } else if (innerTrim) {
            rOff = 32;
            gOff = 24;
            bOff = 2;
          }
          break;
        }

        case 'acoustic_slat': {
          const slat = 14;
          const lx = x % slat;
          const isGroove = lx < 3;
          const rib = lx === 3 ? 0.14 : lx === slat - 1 ? -0.12 : 0;
          const woodGrain = (tileNoise(u, v, 20, seed + 61) - 0.5) * 0.10;
          factor = isGroove ? 0.38 : 1.04 + rib + woodGrain + fineNoise * 0.6;
          break;
        }

        case 'cloth_awning': {
          const stripeW = 32;
          const stripeIdx = Math.floor(x / stripeW);
          const isStripe = stripeIdx % 2 === 0;
          const stitch = x % stripeW < 2 ? -0.14 : 0;
          const weave = ((x & 3) === 0 ? 0.06 : -0.03) + ((y & 3) === 0 ? 0.06 : -0.03);
          if (isStripe) {
            factor = 1.06 + stitch + weave + fineNoise * 0.5;
          } else {
            // Warm cream alternating fabric stripe for vibrant street market & cafe awnings
            factor = 0.88 + stitch + weave + fineNoise * 0.5;
            rOff = 48;
            gOff = 44;
            bOff = 34;
          }
          break;
        }

        case 'asphalt_road': {
          // Authentic weathered mineral asphalt aggregate — ZERO wavy zebra stripes!
          const gritFine = (hash2i(x, y, seed + 201) - 0.5) * 0.28;
          const gritPebble = (hash2i(x >> 1, y >> 1, seed + 257) - 0.5) * 0.16;
          const wearBand = Math.cos(u * Math.PI * 2) * 0.04; // subtle longitudinal wheel track
          const dampPatch = tileNoise(u, v, 3, seed + 311) > 0.64 ? -0.07 : 0;
          const microCrack =
            tileNoise(u, v, 12, seed + 389) > 0.94 && (x + y) % 3 === 0 ? -0.18 : 0;
          factor = 0.98 + gritFine + gritPebble + broadWash * 0.7 + wearBand + dampPatch + microCrack;
          if (dampPatch < 0) {
            bOff = 7;
            rOff = -2;
          }
          break;
        }

        case 'water_ripples': {
          // Natural layered river shimmer without harsh zebra bands
          const n1 = tileNoise(u, v, 6, seed + 401);
          const n2 = tileNoise(u * 2, v, 12, seed + 433);
          const shimmer = Math.sin(v * Math.PI * 10 + n1 * 5.0) * 0.07 + (n2 - 0.5) * 0.14;
          const glint = n2 > 0.84 && n1 > 0.55 ? 0.22 : 0;
          factor = 0.96 + shimmer + glint + fineNoise * 0.65;
          if (glint > 0) {
            rOff = 22;
            gOff = 26;
            bOff = 28;
          }
          break;
        }

        case 'forest_moss': {
          const mossPatch = tileNoise(u, v, 6, seed + 71);
          const leafFleck = hash2i(x >> 1, y >> 1, seed + 99);
          const tuft = hash2i(x >> 2, y >> 2, seed + 149) > 0.66 ? 1 : 0;
          factor = 0.96 + (mossPatch - 0.5) * 0.22 + medNoise * 0.85 + fineNoise * 1.15;
          if (tuft) {
            gOff = 18;
            rOff = -6;
          }
          if (leafFleck > 0.92) {
            // Warm fallen autumn leaf / bark fleck
            rOff = 24;
            gOff = 10;
            bOff = -10;
          } else if (leafFleck < 0.07) {
            // Pale mossy pebble
            rOff = 14;
            gOff = 14;
            bOff = 12;
          }
          break;
        }

        case 'concrete_modern': {
          const formSeam = y % 64 < 2 || x % 128 < 2;
          const pin = (x % 64 === 16 || x % 64 === 48) && y % 64 === 32;
          factor = formSeam ? 0.72 : pin ? 0.60 : 0.99 + broadWash * 0.6 + medNoise * 0.75 + fineNoise * 1.05;
          break;
        }

        case 'plaster_aged':
        default: {
          // Painterly Vietnamese limewash stucco with subtle brush patina & weathered grit
          const stucco = tileNoise(u, v, 8, seed + 227) - 0.5;
          const damp = v > 0.82 ? -0.09 * ((v - 0.82) / 0.18) : 0;
          const speck = hash2i(x >> 1, y >> 1, seed + 277) > 0.91 ? -0.11 : 0;
          factor = 1.0 + broadWash * 0.85 + stucco * 0.16 + fineNoise * 1.15 + damp + speck;
          if (damp < 0) {
            gOff = 4;
            rOff = -3;
          }
          break;
        }
      }

      const o = (y * size + x) * 4;
      data[o] = clampByte(br * factor + rOff);
      data[o + 1] = clampByte(bg * factor + gOff);
      data[o + 2] = clampByte(bb * factor + bOff);
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  TEXTURE_CACHE.set(key, tex);
  return tex;
}

/**
 * Maps plane/box UV coordinates strictly in world meters so every material tiles
 * at its real-world cycle (`<= 1.0 m`) regardless of mesh dimensions.
 */
export function applyWorldMeterPlaneUVs(
  geom: THREE.BufferGeometry,
  widthM: number,
  heightM: number,
  cycleM: number,
  offsetX = 0,
  offsetY = 0
): void {
  const uv = geom.getAttribute('uv');
  if (!uv) return;
  const safeCycle = Math.max(0.2, cycleM);
  const repX = Math.max(0.25, widthM / safeCycle);
  const repY = Math.max(0.25, heightM / safeCycle);
  const offU = offsetX / safeCycle;
  const offV = offsetY / safeCycle;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repX + offU, uv.getY(i) * repY + offV);
  }
  uv.needsUpdate = true;
}

/**
 * Measures 4-neighbor Laplacian variance on texture luminance (Gate B-G6 >= 22).
 */
export function measureTextureLaplacianVariance(tex: THREE.DataTexture): number {
  const img = tex.image as { width: number; height: number; data: Uint8Array } | undefined;
  if (!img || !img.data || img.width < 3 || img.height < 3) return 0;
  const { width, height, data } = img;
  const luma = (x: number, y: number): number => {
    const o = (y * width + x) * 4;
    return 0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!;
  };
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const lap =
        luma(x - 1, y) + luma(x + 1, y) + luma(x, y - 1) + luma(x, y + 1) - 4 * luma(x, y);
      sum += lap;
      sq += lap * lap;
      n++;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return Number(Math.max(0, sq / n - mean * mean).toFixed(2));
}
