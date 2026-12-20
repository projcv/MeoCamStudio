/**
 * PROCEDURAL PAINTERLY OUTFIT TEXTURES (512×512 in browser, deterministic DataTexture in Node)
 * Cache keyed strictly by `outfitTextureKey` (hash of outfit + bodyType + palette + revision).
 * Zero Math.random() — 100% deterministic.
 *
 * UV convention (matches LatheGeometry with phiStart = Math.PI):
 *   u = 0.5 -> FRONT CENTER (+Z), u = 0 / 1 -> BACK CENTER (-Z)
 *   v = 0.0 -> BOTTOM HEM,        v = 1.0   -> TOP COLLAR / NECK
 */

import * as THREE from 'three';
import { configureStandardTexture } from '../../engine/textureFiltering';
import type { OutfitPatternStyle } from '../registry/outfits';
import { mulberry32 } from '../registry/registryHelper';

const textureCache = new Map<string, THREE.Texture>();

/**
 * Parses a hex color strictly in sRGB [0..255] space (avoids Three.js Linear->sRGB double-darkening!).
 */
function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    if (!Number.isNaN(num)) {
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
    }
  } else if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b, 255];
    }
  }
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return [
    Math.max(0, Math.min(255, Math.round(c.r * 255))),
    Math.max(0, Math.min(255, Math.round(c.g * 255))),
    Math.max(0, Math.min(255, Math.round(c.b * 255))),
    255,
  ];
}

function mixRgb(
  a: [number, number, number, number],
  b: [number, number, number, number],
  t: number
): [number, number, number, number] {
  const ct = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * ct),
    Math.round(a[1] + (b[1] - a[1]) * ct),
    Math.round(a[2] + (b[2] - a[2]) * ct),
    255,
  ];
}

function shadeRgb(
  c: [number, number, number, number],
  factor: number
): [number, number, number, number] {
  return [
    Math.max(0, Math.min(255, Math.round(c[0] * factor))),
    Math.max(0, Math.min(255, Math.round(c[1] * factor))),
    Math.max(0, Math.min(255, Math.round(c[2] * factor))),
    255,
  ];
}

/** Deterministic pixel synthesizer used in both Node DataTexture and Canvas renderer */
function synthesizePatternPixels(
  size: number,
  pattern: OutfitPatternStyle,
  palette: { main: string; secondary: string; accent: string },
  seedNum: number
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const main = hexToRgba(palette.main);
  const sec = hexToRgba(palette.secondary);
  const acc = hexToRgba(palette.accent);
  const ink: [number, number, number, number] = [31, 26, 24, 255];
  const cream: [number, number, number, number] = [246, 241, 232, 255];
  const gold: [number, number, number, number] = [224, 174, 58, 255];
  const rng = mulberry32(seedNum);

  // Subtle cloth weave + painterly brush grain
  const noiseRow = new Float32Array(size);
  for (let i = 0; i < size; i++) noiseRow[i] = (rng() - 0.5) * 7;

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = bottom hem, 1 = top collar
    for (let x = 0; x < size; x++) {
      const u = x / size; // 0.5 = front center, 0/1 = back center
      const du = Math.abs(u - 0.5);
      let col: [number, number, number, number] = [...main];

      // Subtle vertical/horizontal fabric weave
      const weave = ((x + y) & 1) === 0 ? 1.02 : 0.98;

      switch (pattern) {
        case 'host_stripes': {
          // Tailored navy/slate knit cardigan-vest with fine subtle ribbing, cream inner shirt V-neck,
          // neat center placket, buttons, and warm accent piping along V-neck & hem
          const rib = Math.sin(u * Math.PI * 36) > 0.35 ? 1.06 : 0.96;
          col = shadeRgb(main, rib);
          // Subtle refined accent pinstripes (spaced cleanly)
          if (du > 0.045 && ((u * 20) % 1) < 0.08) {
            col = mixRgb(col, acc, 0.38);
          }
          // Bottom knit ribbing cuff band
          if (v < 0.085) {
            col = shadeRgb(sec, ((x & 2) === 0 ? 1.08 : 0.94));
            if (v > 0.070) col = acc;
          }
          // Cream inner shirt V-neck at upper front center
          const vWidth = v > 0.66 ? ((v - 0.66) / 0.34) * 0.105 : 0;
          if (v > 0.66 && du < vWidth) {
            col = cream;
          } else if (v > 0.65 && du < vWidth + 0.018 && du >= vWidth) {
            // Crisp accent V-neck trim piping
            col = acc;
          }
          // Center cardigan placket & buttons below V-neck
          if (v >= 0.085 && v <= 0.66) {
            if (du < 0.022) col = shadeRgb(sec, 0.92);
            if (du < 0.006) col = ink;
            // 4 neat buttons along center placket
            for (const by of [0.20, 0.34, 0.48, 0.60]) {
              if (Math.hypot((u - 0.5) * 1.6, v - by) < 0.020) {
                col = gold;
              }
            }
          }
          // Two small front hip pockets
          if (v > 0.14 && v < 0.27 && Math.abs(du - 0.13) < 0.055) {
            col = shadeRgb(main, 0.88);
            if (v > 0.25) col = acc;
          }
          break;
        }

        case 'plain_buttons': {
          // Classic Vietnamese Ao Ba Ba: soft woven cotton, front center seam, frog buttons, twin lower pockets
          col = shadeRgb(main, weave);
          if (du < 0.010) col = shadeRgb(main, 0.65);
          if (v > 0.18 && v < 0.92) {
            for (let b = 0; b < 5; b++) {
              const by = 0.24 + b * 0.145;
              if (Math.abs(v - by) < 0.012 && du < 0.036) col = acc;
              if (Math.hypot((u - 0.5) * 1.4, v - by) < 0.016) col = cream;
            }
          }
          // Twin rounded lower pockets
          if (v > 0.09 && v < 0.26 && Math.abs(du - 0.14) < 0.06) {
            col = shadeRgb(main, 0.90);
            if (v > 0.245 || v < 0.105) col = shadeRgb(main, 0.70);
          }
          // Subtle side slit piping
          if (Math.abs(du - 0.25) < 0.008 && v < 0.30) col = shadeRgb(main, 0.68);
          break;
        }

        case 'patched_brown':
        case 'ragged_patches': {
          // Homespun brown peasant tunic with coarse weave, stitched patches, and diagonal placket
          const coarse = ((x + y * 2) % 6 === 0) ? 0.93 : 1.02;
          col = shadeRgb(main, coarse);
          if (du < 0.010 && v > 0.30) col = ink;
          const patchA = u > 0.34 && u < 0.44 && v > 0.22 && v < 0.40;
          const patchB = u > 0.57 && u < 0.68 && v > 0.52 && v < 0.68;
          const patchC = pattern === 'ragged_patches' && u > 0.44 && u < 0.55 && v > 0.10 && v < 0.24;
          if (patchA) col = mixRgb(main, acc, 0.40);
          if (patchB) col = mixRgb(main, sec, 0.45);
          if (patchC) col = mixRgb(main, cream, 0.32);
          // Dashed stitch outline around patches
          const onEdgeA =
            patchA && (u < 0.352 || u > 0.428 || v < 0.232 || v > 0.388) && ((x + y) % 4 < 2);
          const onEdgeB =
            patchB && (u < 0.582 || u > 0.668 || v < 0.532 || v > 0.668) && ((x + y) % 4 < 2);
          if (onEdgeA || onEdgeB) col = ink;
          break;
        }

        case 'tuthan_yem':
        case 'yem_peasant': {
          // Outer dark tunic open at front revealing vibrant crimson/peach yếm diamond & silk sash
          col = shadeRgb(main, weave);
          if (du < 0.135 && v > 0.28 && v < 0.92) {
            col = acc;
            if (du > 0.122 || v > 0.89) col = mixRgb(acc, gold, 0.45);
          }
          // Silk waist sash band
          if (v > 0.28 && v < 0.38) col = mixRgb(acc, gold, 0.32);
          break;
        }

        case 'aodai_floral': {
          // Silky Ao Dai with graceful diagonal side closure + delicate lotus/floral motif on front panel
          col = shadeRgb(main, 1.0 + Math.sin(v * Math.PI) * 0.05);
          // Traditional diagonal neckline seam from collar to right underarm
          const diagU = 0.5 + (1 - v) * 0.42;
          if (v > 0.64 && Math.abs(u - diagU) < 0.012) col = gold;
          // Graceful floral motifs on front chest & lower front
          if (du < 0.22 && v > 0.14 && v < 0.84) {
            const gx = ((u * 9) % 1) - 0.5;
            const gy = ((v * 9) % 1) - 0.5;
            const d = Math.hypot(gx, gy);
            if (d < 0.11) col = gold;
            else if (d < 0.19) col = mixRgb(acc, cream, 0.45);
          }
          if (v < 0.05) col = gold;
          break;
        }

        case 'the_sheer':
        case 'scholar_ink': {
          // Dignified dark Ao The / Scholar robe with diagonal silk piping & subtle damask shimmer
          col = shadeRgb(main, ((x + y) % 6 === 0) ? 1.06 : 0.97);
          const seamU = 0.5 + Math.max(0, (0.94 - v) * 0.35);
          if (v > 0.62 && Math.abs(u - seamU) < 0.012) col = gold;
          if (v <= 0.62 && Math.abs(u - 0.61) < 0.010) col = shadeRgb(sec, 1.3);
          if (v < 0.06) col = mixRgb(sec, gold, 0.42);
          break;
        }

        case 'brocade_diamond': {
          // Rich merchant brocade with golden coin/diamond lattice & ornate hem border
          col = shadeRgb(main, weave);
          const dx = Math.abs(((u * 12) % 1) - 0.5);
          const dy = Math.abs(((v * 12) % 1) - 0.5);
          if (Math.abs(dx + dy - 0.44) < 0.045) col = mixRgb(main, gold, 0.65);
          if (Math.hypot(dx, dy) < 0.09) col = gold;
          if (v < 0.12) col = mixRgb(acc, gold, 0.58);
          if (v > 0.11 && v < 0.135) col = gold;
          break;
        }

        case 'mandarin_cloud': {
          // Imperial Mandarin robe with golden rank square (bổ tử) on front chest & sea-wave hem (thủy ba)
          col = shadeRgb(main, weave);
          if (du < 0.125 && v > 0.48 && v < 0.78) {
            col = gold;
            if (du < 0.105 && v > 0.51 && v < 0.75) col = sec;
            if (Math.hypot((u - 0.5) * 1.4, v - 0.63) < 0.065) col = acc;
            if (Math.hypot((u - 0.5) * 1.4, v - 0.63) < 0.032) col = gold;
          }
          if (v < 0.16) {
            const wave = Math.sin(u * Math.PI * 16 + v * 14);
            col = wave > 0.15 ? gold : mixRgb(acc, sec, 0.45);
          }
          break;
        }

        case 'armor_plates': {
          // Traditional Vietnamese lamellar scale armor with bronze rivets & dark leather trim
          const row = Math.floor(v * 11);
          col = row % 2 === 0 ? mixRgb(main, sec, 0.25) : shadeRgb(main, 0.94);
          if ((v * 11) % 1 < 0.10 || ((u * 14 + (row % 2) * 0.5) % 1) < 0.07) col = ink;
          if (Math.abs(((u * 14 + (row % 2) * 0.5) % 1) - 0.5) < 0.10 && Math.abs(((v * 11) % 1) - 0.5) < 0.12) {
            col = gold;
          }
          break;
        }

        case 'shirt_plaid': {
          // Crisp button-down office/plaid shirt with neat front placket & chest pocket
          col = shadeRgb(main, weave);
          if ((u * 14) % 1 < 0.10 || (v * 14) % 1 < 0.10) col = mixRgb(main, acc, 0.30);
          if (du < 0.022) col = mixRgb(main, cream, 0.45);
          if (du < 0.005) col = shadeRgb(main, 0.72);
          for (const by of [0.24, 0.42, 0.60, 0.78]) {
            if (Math.hypot((u - 0.5) * 1.5, v - by) < 0.015) col = cream;
          }
          // Left chest pocket
          if (u > 0.56 && u < 0.65 && v > 0.58 && v < 0.72) {
            col = shadeRgb(main, 0.92);
            if (v > 0.70) col = acc;
          }
          break;
        }

        case 'tee_graphic': {
          // Clean casual t-shirt with sporty double chest stripe & minimalist badge
          col = shadeRgb(main, weave);
          if (v > 0.54 && v < 0.67) col = acc;
          if (v > 0.68 && v < 0.71) col = cream;
          if (v > 0.56 && v < 0.65 && du < 0.065) col = cream;
          break;
        }

        case 'hoodie_pocket': {
          // Streetwear hoodie with ribbed waist hem, front pocket shading & cream drawstrings
          col = shadeRgb(main, weave);
          if (v < 0.10) col = shadeRgb(main, 0.86);
          if (du < 0.15 && v > 0.13 && v < 0.38) {
            col = shadeRgb(main, 0.90);
            if (du > 0.135 || v > 0.365) col = shadeRgb(main, 0.72);
          }
          if ((Math.abs(du - 0.042) < 0.008) && v > 0.58) col = cream;
          break;
        }

        case 'suit_tie': {
          // Tailored suit jacket with crisp cream shirt V, silk tie & double lapel lines
          col = shadeRgb(main, 0.98 + ((x & 1) === 0 ? 0.03 : -0.02));
          const shirtV = v > 0.44 ? ((v - 0.44) / 0.56) * 0.095 : 0;
          if (v > 0.44 && du < shirtV) {
            col = cream;
            if (du < 0.024) col = acc;
          } else if (v > 0.44 && du < shirtV + 0.024) {
            col = shadeRgb(sec, 0.85);
          }
          if (v <= 0.44 && du < 0.007) col = ink;
          for (const by of [0.22, 0.36]) {
            if (Math.hypot((u - 0.5) * 1.5, v - by) < 0.017) col = ink;
          }
          break;
        }

        case 'doctor_coat': {
          // Crisp white medical lab coat with light-blue inner shirt V, center seam & medical pocket emblem
          col = shadeRgb(cream, weave);
          const vW = v > 0.62 ? ((v - 0.62) / 0.38) * 0.085 : 0;
          if (v > 0.62 && du < vW) col = sec;
          if (v <= 0.62 && du < 0.008) col = shadeRgb(cream, 0.72);
          if (u > 0.56 && u < 0.66 && v > 0.58 && v < 0.70) {
            col = shadeRgb(cream, 0.92);
            if (Math.abs(u - 0.61) < 0.012 && v > 0.61 && v < 0.67) col = acc;
            if (Math.abs(v - 0.64) < 0.012 && u > 0.585 && u < 0.635) col = acc;
          }
          break;
        }

        case 'school_uniform': {
          // Crisp Vietnamese student white shirt with red pioneer neckerchief V & navy waist skirt/trouser band
          col = shadeRgb(cream, weave);
          if (v > 0.62 && du < ((v - 0.62) / 0.38) * 0.14) col = [212, 38, 38, 255];
          if (v < 0.14) col = sec;
          if (v >= 0.14 && v <= 0.62 && du < 0.007) col = shadeRgb(cream, 0.75);
          break;
        }

        case 'chef_apron': {
          // Double-breasted white chef jacket with dark apron over lower torso
          col = shadeRgb(cream, weave);
          if (du < 0.19 && v < 0.62) col = sec;
          if (v > 0.64) {
            for (const by of [0.70, 0.80, 0.90]) {
              if (Math.hypot((du - 0.065) * 1.4, v - by) < 0.015) col = ink;
            }
          }
          break;
        }

        case 'raincoat_gloss': {
          // Bright weatherproof raincoat with crisp high-vis silver/gold reflective chest & waist band
          col = shadeRgb(main, 1.04);
          if (v > 0.28 && v < 0.37) col = gold;
          if (v > 0.37 && v < 0.39) col = cream;
          if (du < 0.012) col = sec;
          break;
        }

        case 'shipper_stripe': {
          // Modern delivery jacket with center zipper, high-vis chest stripe & sporty shoulder accents
          col = shadeRgb(main, weave);
          if (v > 0.48 && v < 0.58) col = acc;
          if (v > 0.58 && v < 0.605) col = cream;
          if (du < 0.010) col = ink;
          if (v > 0.78) col = mixRgb(main, sec, 0.35);
          break;
        }

        case 'fisherman_worn': {
          // Sun-bleached woven work shirt above dark trouser waistband
          col = v > 0.58 ? mixRgb(main, cream, 0.18) : shadeRgb(main, weave);
          if (du < 0.010 && v > 0.48) col = ink;
          if (v < 0.16) col = sec;
          break;
        }

        case 'prehistoric_leopard': {
          // Warm ochre sabretooth/leopard hide with iconic bold dark brown rosettes & ragged bone-lace hem
          const basePelt: [number, number, number, number] = [214, 140, 56, 255];
          const spotDark: [number, number, number, number] = [66, 36, 18, 255];
          col = shadeRgb(mixRgb(basePelt, main, 0.28), weave);
          const gx = ((u * 8 + Math.floor(v * 7) * 0.42) % 1) - 0.5;
          const gy = ((v * 7) % 1) - 0.5;
          const d = Math.hypot(gx, gy);
          if (d < 0.24) col = spotDark;
          else if (d < 0.30) col = shadeRgb(col, 0.84);
          // Diagonal one-shoulder strap seam & rugged vine-rope waist belt
          if (v > 0.72 && u > 0.54 && u < 0.74) col = mixRgb(col, cream, 0.22);
          if (v < 0.14 && ((Math.floor(u * 16) + (v < 0.07 ? 1 : 0)) % 2 === 0)) {
            col = spotDark;
          }
          break;
        }

        case 'military_camo': {
          // Classic multi-tone woodland camouflage with olive, dark moss, and tan organic blotches
          const olive: [number, number, number, number] = [84, 102, 62, 255];
          const moss: [number, number, number, number] = [52, 66, 40, 255];
          const sand: [number, number, number, number] = [148, 134, 96, 255];
          const wave1 = Math.sin(u * 18 + Math.cos(v * 14) * 2.2) + Math.cos(v * 16 - u * 9);
          const wave2 = Math.cos(u * 11 - v * 21) + Math.sin(u * 23 + v * 12);
          if (wave1 > 0.65) col = moss;
          else if (wave2 > 0.85) col = sand;
          else col = mixRgb(olive, main, 0.25);
          // Center tactical button placket & twin chest flap pockets
          if (du < 0.014) col = shadeRgb(moss, 0.75);
          if (v > 0.56 && v < 0.74 && Math.abs(du - 0.13) < 0.055) {
            col = shadeRgb(col, 0.86);
            if (v > 0.71) col = ink;
          }
          break;
        }

        case 'island_tropical': {
          // Vibrant tropical turquoise/coral Hawaiian shirt with palm-frond & hibiscus silhouettes
          const aqua: [number, number, number, number] = [24, 168, 184, 255];
          const coral: [number, number, number, number] = [244, 92, 92, 255];
          const leaf: [number, number, number, number] = [34, 148, 82, 255];
          col = mixRgb(aqua, main, 0.32);
          const fx = ((u * 6) % 1) - 0.5;
          const fy = ((v * 6) % 1) - 0.5;
          const ang = Math.atan2(fy, fx);
          const r = Math.hypot(fx, fy);
          const petals = 0.22 + 0.09 * Math.cos(ang * 5);
          if (r < 0.07) col = gold;
          else if (r < petals) col = coral;
          else if (Math.abs(Math.sin((u * 10 + v * 8) * Math.PI)) < 0.16 && r > 0.26) col = leaf;
          // Crisp button placket down front center
          if (du < 0.018) col = mixRgb(col, cream, 0.35);
          if (du < 0.005) col = shadeRgb(col, 0.75);
          break;
        }

        case 'diver_neoprene': {
          // Sleek dark scuba wetsuit with aqua side panels, chest zipper & neon safety accents
          const suitDark: [number, number, number, number] = [24, 34, 48, 255];
          const neonAqua: [number, number, number, number] = [14, 186, 224, 255];
          col = mixRgb(suitDark, main, 0.2);
          if (Math.abs(du - 0.24) < 0.055) col = neonAqua;
          if (v > 0.68 && du < 0.16) col = mixRgb(suitDark, acc, 0.55);
          if (du < 0.012) col = gold;
          break;
        }

        case 'pirate_coat': {
          // Deep crimson/navy captain's longcoat open over cream ruffled shirt & gold trim buttons
          const coatBase: [number, number, number, number] = [138, 28, 36, 255];
          col = shadeRgb(mixRgb(coatBase, main, 0.35), weave);
          if (du < 0.085) {
            col = cream;
            // Criss-cross lace lines on pirate shirt
            if (Math.abs(((v * 14) % 1) - 0.5) < 0.09 && du < 0.045) col = ink;
          } else if (du < 0.115) {
            col = gold;
          }
          // Double row of brass captain buttons
          for (const by of [0.28, 0.44, 0.60, 0.76]) {
            if (Math.hypot((du - 0.14) * 1.5, v - by) < 0.022) col = gold;
          }
          break;
        }

        case 'mechanic_denim': {
          // Blue denim work overalls over bright tee with front bib pocket & brass rivets
          const denim: [number, number, number, number] = [48, 86, 138, 255];
          const tee: [number, number, number, number] = [234, 179, 8, 255];
          col = v > 0.74 && du > 0.14 ? mixRgb(tee, acc, 0.35) : shadeRgb(mixRgb(denim, main, 0.25), weave);
          // Overall shoulder straps on upper front
          if (v > 0.72 && Math.abs(du - 0.105) < 0.032) col = denim;
          // Bib chest pocket + brass rivet studs
          if (v > 0.50 && v < 0.68 && du < 0.11) {
            col = shadeRgb(denim, 0.85);
            if (v > 0.65) col = gold;
          }
          if (Math.abs(du - 0.105) < 0.022 && Math.abs(v - 0.72) < 0.024) col = gold;
          break;
        }
      }

      const n = noiseRow[(x + y * 3) % size]!;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(col[0] + n)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1] + n)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2] + n)));
      data[idx + 3] = 255;
    }
  }
  return data;
}

export function getCachedOutfitTextureV2(
  cacheKey: string,
  pattern: OutfitPatternStyle,
  palette: { main: string; secondary: string; accent: string },
  seedNum: number
): THREE.Texture {
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const lowRes = 128;
      const pixels = synthesizePatternPixels(lowRes, pattern, palette, seedNum);
      const off = document.createElement('canvas');
      off.width = lowRes;
      off.height = lowRes;
      const offCtx = off.getContext('2d');
      if (offCtx) {
        const imgData = offCtx.createImageData(lowRes, lowRes);
        imgData.data.set(pixels);
        offCtx.putImageData(imgData, 0, 0);
        // Flip Y when blitting to CanvasTexture so v=0 is bottom hem & v=1 is top collar
        ctx.save();
        ctx.translate(0, size);
        ctx.scale(1, -1);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, size, size);
        ctx.restore();
      }
    }
    tex = new THREE.CanvasTexture(canvas);
  } else {
    // Headless Node/Vitest deterministic DataTexture with pixel buffer readable by our CPU testkit!
    const size = 64;
    const pixels = synthesizePatternPixels(size, pattern, palette, seedNum);
    tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  }

  configureStandardTexture(tex, { isColorMap: true, repeat: true, clampY: true });
  tex.userData = { cacheKey, pattern };
  tex.needsUpdate = true;

  // Bounded LRU cache to prevent unbounded texture growth in C11 disposal checks
  if (textureCache.size > 48) {
    const oldest = textureCache.keys().next().value;
    if (oldest) {
      textureCache.get(oldest)?.dispose();
      textureCache.delete(oldest);
    }
  }
  textureCache.set(cacheKey, tex);
  return tex;
}

export function clearOutfitTextureCache(): void {
  textureCache.forEach((tex) => tex.dispose());
  textureCache.clear();
}

export function getOutfitTextureCacheSize(): number {
  return textureCache.size;
}
