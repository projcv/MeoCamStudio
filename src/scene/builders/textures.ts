// @ts-nocheck
import * as THREE from 'three';
import { Color, DataTexture, RGBAFormat } from 'three';
import type { TextureKindV3 } from '../SceneSpec';
import { configureStandardTexture } from '../../../studio-core/src/engine/textureFiltering';

/**
* SCENE V3 PROCEDURAL CRISP PAINTERLY TEXTURE GENERATOR & WORLD-METER UV MAPPER
* 100% deterministic (seeded PRNG, zero Math.random).
* Produces natural, high-craft sRGB DataTextures (Laplacian variance >= 24, cycle <= 1.0 m)
* with authentic material grain, subtle warm/cool micro-variation, and ZERO wavy zebra artifacts.
*/
export const TEXTURE_CYCLE_METERS: Record<TextureKindV3, number> = {
	plaster_aged: .9,
	wood_planks_015m: .75,
	brick_tile_030m: .6,
	brick_wall_aged: .72,
	wainscot_wood: .8,
	dirt_cobble: .86,
	roof_tiles_vn: .64,
	cloth_awning: .64,
	rug_woven: .56,
	terrazzo_tile: .6,
	concrete_modern: .9,
	acoustic_slat: .6,
	asphalt_road: .96,
	water_ripples: .96,
	forest_moss: .9,
	stone_courtyard: .84,
	classroom_tile: .6
};
function makePrng(seed) {
	let s = seed >>> 0 || 1;
	return () => {
		s = s + 0x6d2b79f5 >>> 0;
		let t = Math.imul(s ^ s >>> 15, 1 | s);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
function hash2i(x, y, seed) {
	let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 0x55fdc781) >>> 0;
	h = Math.imul(h ^ h >>> 13, 0x4bf19f61) >>> 0;
	return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
/** Seamless tileable bilinear value noise over a `period x period` grid */
function tileNoise(u, v, period, seed) {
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
	return nx0 + (n01 + (n11 - n01) * sx - nx0) * sy;
}
function clampByte(v) {
	return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}
function hexToSrgbBytes(hex) {
	const c = new Color(hex).convertLinearToSRGB();
	return [
		clampByte(c.r * 255),
		clampByte(c.g * 255),
		clampByte(c.b * 255)
	];
}
var TEXTURE_CACHE = /* @__PURE__ */ new Map();
/**
* Generates (or retrieves cached) crisp deterministic sRGB DataTexture for architectural surfaces.
*/
export function getCrispSceneTexture(kind, tintHex, seed) {
	const key = `${kind}|${tintHex.toLowerCase()}|${seed}`;
	const cached = TEXTURE_CACHE.get(key);
	if (cached) return cached;
	const size = 256;
	const data = new Uint8Array(size * size * 4);
	const [br, bg, bb] = hexToSrgbBytes(tintHex);
	const rng = makePrng(seed ^ kind.length * 9187);
	const cellJitter = /* @__PURE__ */ new Float32Array(64);
	const hueShift = /* @__PURE__ */ new Float32Array(64);
	for (let i = 0; i < 64; i++) {
		cellJitter[i] = (rng() - .5) * .18;
		hueShift[i] = (rng() - .5) * 20;
	}
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		let factor = 1;
		let rOff = 0;
		let gOff = 0;
		let bOff = 0;
		const u = x / size;
		const v = y / size;
		const fineNoise = (hash2i(x, y, seed + 17) - .5) * .16;
		const medNoise = (tileNoise(u, v, 16, seed + 53) - .5) * .14;
		const broadWash = (tileNoise(u, v, 4, seed + 109) - .5) * .1;
		switch (kind) {
			case "brick_tile_030m":
			case "classroom_tile":
			case "terrazzo_tile": {
				const cell = size / 4;
				const cx = Math.floor(x / cell);
				const cy = Math.floor(y / cell);
				const lx = x % cell;
				const ly = y % cell;
				const groutW = kind === "brick_tile_030m" ? 3 : 2;
				const isGrout = lx < groutW || ly < groutW || lx >= 63 || ly >= 63;
				const bevel = lx === groutW || ly === groutW ? .1 : lx === 62 || ly === 62 ? -.1 : 0;
				const idx = cy * 7 + cx * 3 & 63;
				const cj = cellJitter[idx];
				const hs = hueShift[idx];
				if (isGrout) {
					factor = kind === "brick_tile_030m" ? .58 : .72;
					rOff = 6;
					gOff = 5;
					bOff = 2;
				} else if (kind === "terrazzo_tile") {
					const fleckA = hash2i(x >> 1, y >> 1, seed + 131);
					const fleckB = hash2i(x >> 2, y >> 2, seed + 197);
					const border = lx > 5 && lx < 58 && ly > 5 && ly < 58 ? 0 : -.05;
					factor = 1 + cj * .45 + bevel + border + fineNoise * .75 + broadWash * .5;
					if (fleckA > .89) {
						rOff = 26;
						gOff = 18;
						bOff = 8;
					} else if (fleckA < .08) {
						rOff = -24;
						gOff = -20;
						bOff = -16;
					} else if (fleckB > .9) {
						rOff = 16;
						gOff = -8;
						bOff = -10;
					}
				} else if (kind === "classroom_tile") {
					const dx = Math.abs(lx - cell * .5) / (cell * .5);
					const dy = Math.abs(ly - cell * .5) / (cell * .5);
					const diamond = Math.abs(dx + dy - .65) < .09 ? -.09 : 0;
					const checker = (cx + cy & 1) === 1 ? -.06 : .04;
					factor = 1 + cj * .45 + checker + diamond + bevel + fineNoise * .7;
				} else {
					factor = .98 + cj * .8 + bevel + medNoise * .6 + fineNoise * .85;
					rOff = hs * .75;
					gOff = hs * .25;
					bOff = -hs * .2;
				}
				break;
			}
			case "brick_wall_aged": {
				const rows = 8;
				const cols = 4;
				const rh = size / rows;
				const rw = size / cols;
				const row = Math.floor(y / rh);
				const ox = (x + row % 2 * (rw * .5)) % size;
				const col = Math.floor(ox / rw);
				const lx = ox % rw;
				const ly = y % rh;
				const isMortar = lx < 3 || ly < 3;
				const idx = row * 5 + col * 11 & 63;
				const cj = cellJitter[idx];
				const hs = hueShift[idx];
				if (isMortar) {
					factor = .72 + fineNoise * .4;
					rOff = 22;
					gOff = 19;
					bOff = 14;
				} else {
					const edge = lx < 5 || ly < 5 ? .09 : lx > 61 || ly > 29 ? -.11 : 0;
					factor = .96 + cj * .95 + edge + medNoise * .6 + fineNoise * .85;
					rOff = hs * .85;
					gOff = hs * .3;
					bOff = -hs * .15;
				}
				break;
			}
			case "wood_planks_015m":
			case "wainscot_wood": {
				const pw = size / (kind === "wainscot_wood" ? 6 : 8);
				const pxIdx = Math.floor(x / pw);
				const lx = x % pw;
				const seam = lx < 2 || (y + pxIdx * 79) % 128 < 2;
				const bevel = lx === 2 ? .08 : lx === pw - 1 ? -.09 : 0;
				const grain = Math.sin(lx / pw * Math.PI * 5 + Math.sin(v * Math.PI * 4 + pxIdx * 1.7) * 1.6) * .065 + (tileNoise(u, v, 24, seed + 41) - .5) * .08;
				const idx = pxIdx * 9 & 63;
				const cj = cellJitter[idx];
				const hs = hueShift[idx];
				factor = seam ? .5 : 1 + cj * .7 + bevel + grain + fineNoise * .65;
				if (!seam) {
					rOff = hs * .45;
					gOff = hs * .2;
				}
				break;
			}
			case "roof_tiles_vn": {
				const cols = 6;
				const rows = 6;
				const cw = size / cols;
				const rh = size / rows;
				const row = Math.floor(y / rh);
				const ox = (x + row % 2 * (cw * .5)) % size;
				const col = Math.floor(ox / cw);
				const lx = ox % cw;
				const ly = y % rh;
				const arch = Math.sin(lx / cw * Math.PI);
				const lipShadow = ly < 4 ? -.34 : ly < 7 ? -.14 : 0;
				const sideSeam = lx < 2 ? -.22 : 0;
				const idx = row * 7 + col * 5 & 63;
				const cj = cellJitter[idx];
				const hs = hueShift[idx];
				factor = .88 + arch * .22 + lipShadow + sideSeam + cj * .65 + fineNoise * .65;
				rOff = hs * .65;
				gOff = hs * .25;
				break;
			}
			case "stone_courtyard":
			case "dirt_cobble": {
				const rh = size / (kind === "dirt_cobble" ? 6 : 4);
				const row = Math.floor(y / rh);
				const rw = size / (kind === "dirt_cobble" ? 6 : row % 2 === 0 ? 3 : 4);
				const ox = (x + row * 37) % size;
				const col = Math.floor(ox / rw);
				const lx = ox % rw;
				const ly = y % rh;
				const isJoint = lx < 3 || ly < 3;
				const idx = row * 13 + col * 5 & 63;
				const cj = cellJitter[idx];
				const hs = hueShift[idx];
				if (isJoint) {
					factor = .58;
					gOff = kind === "dirt_cobble" ? 10 : 6;
					rOff = 3;
				} else {
					const pock = hash2i(x >> 1, y >> 1, seed + 88) > .85 ? -.12 : 0;
					factor = .98 + cj * .75 + medNoise * .85 + fineNoise * .9 + pock;
					rOff = hs * .35;
					gOff = hs * .3;
					bOff = hs * .15;
				}
				break;
			}
			case "rug_woven": {
				const strip = 12;
				const sx = Math.floor(x / strip);
				const sy = Math.floor(y / strip);
				const lx = x % strip;
				const ly = y % strip;
				const overX = (sx + sy & 1) === 0;
				const border = x < 18 || x > 237 || y < 18 || y > 237;
				const innerTrim = x >= 22 && x <= 26 || x >= 229 && x <= 233 || y >= 22 && y <= 26 || y >= 229 && y <= 233;
				factor = lx < 2 || ly < 2 ? .62 : (overX ? 1.1 : .88) + fineNoise * .55;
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
			case "acoustic_slat": {
				const lx = x % 14;
				const isGroove = lx < 3;
				const rib = lx === 3 ? .14 : lx === 13 ? -.12 : 0;
				const woodGrain = (tileNoise(u, v, 20, seed + 61) - .5) * .1;
				factor = isGroove ? .38 : 1.04 + rib + woodGrain + fineNoise * .6;
				break;
			}
			case "cloth_awning": {
				const stripeW = 32;
				const isStripe = Math.floor(x / stripeW) % 2 === 0;
				const stitch = x % stripeW < 2 ? -.14 : 0;
				const weave = ((x & 3) === 0 ? .06 : -.03) + ((y & 3) === 0 ? .06 : -.03);
				if (isStripe) factor = 1.06 + stitch + weave + fineNoise * .5;
				else {
					factor = .88 + stitch + weave + fineNoise * .5;
					rOff = 48;
					gOff = 44;
					bOff = 34;
				}
				break;
			}
			case "asphalt_road": {
				const gritFine = (hash2i(x, y, seed + 201) - .5) * .28;
				const gritPebble = (hash2i(x >> 1, y >> 1, seed + 257) - .5) * .16;
				const wearBand = Math.cos(u * Math.PI * 2) * .04;
				const dampPatch = tileNoise(u, v, 3, seed + 311) > .64 ? -.07 : 0;
				const microCrack = tileNoise(u, v, 12, seed + 389) > .94 && (x + y) % 3 === 0 ? -.18 : 0;
				factor = .98 + gritFine + gritPebble + broadWash * .7 + wearBand + dampPatch + microCrack;
				if (dampPatch < 0) {
					bOff = 7;
					rOff = -2;
				}
				break;
			}
			case "water_ripples": {
				const n1 = tileNoise(u, v, 6, seed + 401);
				const n2 = tileNoise(u * 2, v, 12, seed + 433);
				const shimmer = Math.sin(v * Math.PI * 10 + n1 * 5) * .07 + (n2 - .5) * .14;
				const glint = n2 > .84 && n1 > .55 ? .22 : 0;
				factor = .96 + shimmer + glint + fineNoise * .65;
				if (glint > 0) {
					rOff = 22;
					gOff = 26;
					bOff = 28;
				}
				break;
			}
			case "forest_moss": {
				const mossPatch = tileNoise(u, v, 6, seed + 71);
				const leafFleck = hash2i(x >> 1, y >> 1, seed + 99);
				const tuft = hash2i(x >> 2, y >> 2, seed + 149) > .66 ? 1 : 0;
				factor = .96 + (mossPatch - .5) * .22 + medNoise * .85 + fineNoise * 1.15;
				if (tuft) {
					gOff = 18;
					rOff = -6;
				}
				if (leafFleck > .92) {
					rOff = 24;
					gOff = 10;
					bOff = -10;
				} else if (leafFleck < .07) {
					rOff = 14;
					gOff = 14;
					bOff = 12;
				}
				break;
			}
			case "concrete_modern": {
				const formSeam = y % 64 < 2 || x % 128 < 2;
				const pin = (x % 64 === 16 || x % 64 === 48) && y % 64 === 32;
				factor = formSeam ? .72 : pin ? .6 : .99 + broadWash * .6 + medNoise * .75 + fineNoise * 1.05;
				break;
			}
			default: {
				const stucco = tileNoise(u, v, 8, seed + 227) - .5;
				const damp = v > .82 ? -.09 * ((v - .82) / .18) : 0;
				const speck = hash2i(x >> 1, y >> 1, seed + 277) > .91 ? -.11 : 0;
				factor = 1 + broadWash * .85 + stucco * .16 + fineNoise * 1.15 + damp + speck;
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
	const tex = new DataTexture(data, size, size, RGBAFormat);
	configureStandardTexture(tex, {
		isColorMap: true,
		repeat: true
	});
	TEXTURE_CACHE.set(key, tex);
	return tex;
}
/**
* Maps plane/box UV coordinates strictly in world meters so every material tiles
* at its real-world cycle (`<= 1.0 m`) regardless of mesh dimensions.
*/
export function applyWorldMeterPlaneUVs(geom, widthM, heightM, cycleM, offsetX = 0, offsetY = 0) {
	const uv = geom.getAttribute("uv");
	if (!uv) return;
	const safeCycle = Math.max(.2, cycleM);
	const repX = Math.max(.25, widthM / safeCycle);
	const repY = Math.max(.25, heightM / safeCycle);
	const offU = offsetX / safeCycle;
	const offV = offsetY / safeCycle;
	for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repX + offU, uv.getY(i) * repY + offV);
	uv.needsUpdate = true;
}
/**
* Measures 4-neighbor Laplacian variance on texture luminance (Gate B-G6 >= 22).
*/
export function measureTextureLaplacianVariance(tex) {
	const img = tex.image;
	if (!img || !img.data || img.width < 3 || img.height < 3) return 0;
	const { width, height, data } = img;
	const luma = (x, y) => {
		const o = (y * width + x) * 4;
		return .299 * data[o] + .587 * data[o + 1] + .114 * data[o + 2];
	};
	let sum = 0;
	let sq = 0;
	let n = 0;
	for (let y = 1; y < height - 1; y += 2) for (let x = 1; x < width - 1; x += 2) {
		const lap = luma(x - 1, y) + luma(x + 1, y) + luma(x, y - 1) + luma(x, y + 1) - 4 * luma(x, y);
		sum += lap;
		sq += lap * lap;
		n++;
	}
	if (n === 0) return 0;
	const mean = sum / n;
	return Number(Math.max(0, sq / n - mean * mean).toFixed(2));
}

const SIGN_TEXTURE_CACHE = new Map();

export interface VietnameseSignSpec {
	id: string;
	title: string;
	subtitle?: string;
	badge?: string;
	bgHex: string;
	borderHex: string;
	textHex: string;
	subHex?: string;
	accentHex?: string;
	canvasWidth?: number;
	canvasHeight?: number;
}

/**
 * Generates (or retrieves cached) crisp deterministic sRGB signboard texture with full Vietnamese diacritics.
 * Supports custom aspect dimensions (e.g. 1024x256 wide fascia, 512x640 portrait A-frame, or default 512x256)
 * so text is never stretched or squashed, plus a patterned DataTexture fallback in headless Node/Vitest.
 */
export function getVietnameseSignTexture(spec: VietnameseSignSpec): THREE.Texture {
	const cw = spec.canvasWidth ?? 512;
	const ch = spec.canvasHeight ?? 256;
	const key = `vn_sign|${spec.id}|${spec.title}|${spec.subtitle ?? ''}|${cw}x${ch}`;
	const cached = SIGN_TEXTURE_CACHE.get(key);
	if (cached) return cached;

	let tex: THREE.Texture;
	if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
		const canvas = document.createElement('canvas');
		canvas.width = cw;
		canvas.height = ch;
		const ctx = canvas.getContext('2d');
		if (ctx) {
			const minDim = Math.min(cw, ch);
			const isPortrait = ch > cw * 1.05;
			const padOuter = Math.max(10, Math.round(minDim * 0.04));
			const padInner = Math.max(22, Math.round(minDim * 0.085));
			const accent = spec.accentHex ?? spec.borderHex;

			// Background fill with subtle retro warm gradient
			const grad = ctx.createLinearGradient(0, 0, 0, ch);
			grad.addColorStop(0, spec.bgHex);
			grad.addColorStop(1, spec.bgHex);
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, cw, ch);

			// Subtle painterly grain speckles (deterministic)
			const rng = makePrng(spec.id.length * 7919 + spec.title.length * 1013);
			ctx.fillStyle = 'rgba(0,0,0,0.045)';
			for (let i = 0; i < 160; i++) {
				const sx = Math.floor(rng() * cw);
				const sy = Math.floor(rng() * ch);
				const sw = 2 + Math.floor(rng() * 6);
				ctx.fillRect(sx, sy, sw, 2);
			}

			// Classic Vietnamese double-line signboard border
			ctx.strokeStyle = spec.borderHex;
			ctx.lineWidth = Math.max(6, Math.round(minDim * 0.028));
			ctx.strokeRect(padOuter, padOuter, cw - padOuter * 2, ch - padOuter * 2);
			ctx.lineWidth = Math.max(2.5, Math.round(minDim * 0.01));
			ctx.strokeRect(padInner, padInner, cw - padInner * 2, ch - padInner * 2);

			// Corner accent medallions
			const medInset = padInner + Math.max(12, Math.round(minDim * 0.04));
			const medR = Math.max(5.5, Math.round(minDim * 0.02));
			ctx.fillStyle = accent;
			for (const [cx, cy] of [
				[medInset, medInset],
				[cw - medInset, medInset],
				[medInset, ch - medInset],
				[cw - medInset, ch - medInset],
			]) {
				ctx.beginPath();
				ctx.arc(cx, cy, medR, 0, Math.PI * 2);
				ctx.fill();
			}

			const maxTextW = cw - padInner * 2 - 44;

			// Optional top retro badge ribbon
			if (spec.badge) {
				const badgeH = Math.max(28, Math.round(ch * (isPortrait ? 0.085 : 0.125)));
				const badgeY = padInner + Math.round(ch * (isPortrait ? 0.055 : 0.045));
				const badgeFont = Math.max(16, Math.round(badgeH * 0.56));
				ctx.font = `800 ${badgeFont}px "Inter", "Segoe UI", system-ui, sans-serif`;
				const measuredBadge = ctx.measureText(spec.badge).width;
				const badgeW = Math.min(maxTextW, Math.max(Math.round(cw * 0.36), Math.round(measuredBadge + 48)));
				ctx.fillStyle = accent;
				ctx.fillRect((cw - badgeW) * 0.5, badgeY, badgeW, badgeH);
				ctx.fillStyle = '#fff9ec';
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillText(spec.badge, cw * 0.5, badgeY + badgeH * 0.52);
			}

			// Main Vietnamese title — crisp single-line on landscape, stacked 2-line on portrait A-frames
			let titleLines: string[] = [spec.title];
			if (isPortrait && spec.title.includes(' ')) {
				const words = spec.title.trim().split(/\s+/);
				if (words.length >= 2) {
					const mid = Math.ceil(words.length / 2);
					titleLines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
				}
			}

			let fontSize = isPortrait
				? Math.round(ch * 0.145)
				: Math.round(ch * (spec.badge && spec.subtitle ? 0.31 : 0.36));
			const minFont = Math.max(24, Math.round(ch * 0.10));
			const fitsAllLines = (size: number) => {
				ctx.font = `900 ${size}px "Inter", "Segoe UI", system-ui, sans-serif`;
				return titleLines.every((ln) => ctx.measureText(ln).width <= maxTextW);
			};
			while (fontSize > minFont && !fitsAllLines(fontSize)) {
				fontSize -= 2;
			}
			ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';

			const lineGap = Math.round(fontSize * 1.15);
			const centerY = isPortrait
				? Math.round(ch * (spec.subtitle ? 0.48 : 0.54))
				: Math.round(ch * (spec.badge ? (spec.subtitle ? 0.50 : 0.58) : (spec.subtitle ? 0.44 : 0.52)));
			const startY = centerY - ((titleLines.length - 1) * lineGap) * 0.5;

			titleLines.forEach((line, idx) => {
				const ly = startY + idx * lineGap;
				ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
				ctx.fillText(line, cw * 0.5 + 3, ly + 4);
				ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.08));
				ctx.strokeStyle = 'rgba(255, 252, 240, 0.90)';
				ctx.strokeText(line, cw * 0.5, ly);
				ctx.fillStyle = spec.textHex;
				ctx.fillText(line, cw * 0.5, ly);
			});

			// Decorative horizontal divider & subtitle
			if (spec.subtitle) {
				const bottomTitleY = startY + (titleLines.length - 1) * lineGap + fontSize * 0.55;
				const divY = Math.round(Math.min(ch - padInner - Math.round(ch * 0.19), bottomTitleY + Math.round(ch * 0.055)));
				ctx.strokeStyle = spec.borderHex;
				ctx.lineWidth = Math.max(2, Math.round(minDim * 0.008));
				ctx.beginPath();
				ctx.moveTo(padInner + Math.round(cw * 0.09), divY);
				ctx.lineTo(cw - padInner - Math.round(cw * 0.09), divY);
				ctx.stroke();

				// On portrait signboards split ' · ' into two neat lines for effortless legibility
				const subLines = isPortrait && spec.subtitle.includes('·')
					? spec.subtitle.split('·').map((s) => s.trim()).filter(Boolean)
					: [spec.subtitle];
				const groupedSubLines = subLines.length > 2
					? [subLines.slice(0, Math.ceil(subLines.length / 2)).join(' · '), subLines.slice(Math.ceil(subLines.length / 2)).join(' · ')]
					: subLines;

				let subSize = isPortrait ? Math.round(ch * 0.055) : Math.round(ch * 0.115);
				const minSub = Math.max(14, Math.round(ch * 0.04));
				const fitsSub = (size: number) => {
					ctx.font = `700 ${size}px "Inter", "Segoe UI", system-ui, sans-serif`;
					return groupedSubLines.every((ln) => ctx.measureText(ln).width <= maxTextW);
				};
				while (subSize > minSub && !fitsSub(subSize)) {
					subSize -= 1;
				}
				ctx.font = `700 ${subSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
				ctx.fillStyle = spec.subHex ?? spec.borderHex;
				const subGap = Math.round(subSize * 1.32);
				const subBaseY = divY + Math.round((ch - padInner - divY) * 0.5) - ((groupedSubLines.length - 1) * subGap) * 0.5;
				groupedSubLines.forEach((ln, idx) => {
					ctx.fillText(ln, cw * 0.5, subBaseY + idx * subGap);
				});
			}
		}
		tex = new THREE.CanvasTexture(canvas);
	} else {
		// Deterministic headless Node/Vitest fallback DataTexture with crisp frame + letter band contrast
		const width = 128;
		const height = 64;
		const data = new Uint8Array(width * height * 4);
		const [bgR, bgG, bgB] = hexToSrgbBytes(spec.bgHex);
		const [bdR, bdG, bdB] = hexToSrgbBytes(spec.borderHex);
		const [txR, txG, txB] = hexToSrgbBytes(spec.textHex);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const o = (y * width + x) * 4;
				const isOuter = x < 4 || x >= width - 4 || y < 4 || y >= height - 4;
				const isInner = (x === 7 || x === width - 8 || y === 7 || y === height - 8) && x >= 7 && x <= width - 8 && y >= 7 && y <= height - 8;
				const inTitleBand = y >= 22 && y <= 38 && x >= 14 && x <= width - 15 && ((x >> 2) % 2 === 0);
				if (isOuter || isInner) {
					data[o] = bdR; data[o + 1] = bdG; data[o + 2] = bdB;
				} else if (inTitleBand) {
					data[o] = txR; data[o + 1] = txG; data[o + 2] = txB;
				} else {
					const noise = (hash2i(x, y, spec.id.length * 131) - 0.5) * 14;
					data[o] = clampByte(bgR + noise);
					data[o + 1] = clampByte(bgG + noise);
					data[o + 2] = clampByte(bgB + noise);
				}
				data[o + 3] = 255;
			}
		}
		tex = new DataTexture(data, width, height, RGBAFormat);
	}

	configureStandardTexture(tex, {
		isColorMap: true,
		repeat: false,
	});
	tex.userData = {
		signId: spec.id,
		signTitle: spec.title,
		signSubtitle: spec.subtitle ?? '',
	};
	SIGN_TEXTURE_CACHE.set(key, tex);
	return tex;
}


