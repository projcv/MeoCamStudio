// @ts-nocheck
import * as THREE from 'three';
import { DataTexture, Color, CanvasTexture, RGBAFormat } from 'three';
import { configureStandardTexture } from '../../engine/textureFiltering';
import { mulberry32 } from '../registry/registryHelper';

/**
* PROCEDURAL PAINTERLY OUTFIT TEXTURES (512×512 in browser, deterministic DataTexture in Node)
* Cache keyed strictly by `outfitTextureKey` (hash of outfit + bodyType + palette + revision).
* Zero Math.random() — 100% deterministic.
*
* UV convention (matches LatheGeometry with phiStart = Math.PI):
*   u = 0.5 -> FRONT CENTER (+Z), u = 0 / 1 -> BACK CENTER (-Z)
*   v = 0.0 -> BOTTOM HEM,        v = 1.0   -> TOP COLLAR / NECK
*/
var textureCache = /* @__PURE__ */ new Map();
/**
* Parses a hex color strictly in sRGB [0..255] space (avoids Three.js Linear->sRGB double-darkening!).
*/
function hexToRgba(hex) {
	const clean = hex.trim().replace(/^#/, "");
	if (clean.length === 6) {
		const num = parseInt(clean, 16);
		if (!Number.isNaN(num)) return [
			num >> 16 & 255,
			num >> 8 & 255,
			num & 255,
			255
		];
	} else if (clean.length === 3) {
		const r = parseInt(clean[0] + clean[0], 16);
		const g = parseInt(clean[1] + clean[1], 16);
		const b = parseInt(clean[2] + clean[2], 16);
		if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [
			r,
			g,
			b,
			255
		];
	}
	const c = new Color(hex).convertLinearToSRGB();
	return [
		Math.max(0, Math.min(255, Math.round(c.r * 255))),
		Math.max(0, Math.min(255, Math.round(c.g * 255))),
		Math.max(0, Math.min(255, Math.round(c.b * 255))),
		255
	];
}
function mixRgb(a, b, t) {
	const ct = Math.max(0, Math.min(1, t));
	return [
		Math.round(a[0] + (b[0] - a[0]) * ct),
		Math.round(a[1] + (b[1] - a[1]) * ct),
		Math.round(a[2] + (b[2] - a[2]) * ct),
		255
	];
}
function shadeRgb(c, factor) {
	return [
		Math.max(0, Math.min(255, Math.round(c[0] * factor))),
		Math.max(0, Math.min(255, Math.round(c[1] * factor))),
		Math.max(0, Math.min(255, Math.round(c[2] * factor))),
		255
	];
}
/** Deterministic pixel synthesizer used in both Node DataTexture and Canvas renderer */
function synthesizePatternPixels(size, pattern, palette, seedNum) {
	const data = new Uint8Array(size * size * 4);
	const main = hexToRgba(palette.main);
	const sec = hexToRgba(palette.secondary);
	const acc = hexToRgba(palette.accent);
	const skin = hexToRgba(palette.skin ?? "#e9c6a4");
	const skinShadow = shadeRgb(skin, .84);
	const skinHighlight = mixRgb(skin, [255, 244, 232, 255], .22);
	const tattooInk = [24, 34, 46, 255];
	const tattooTeal = [22, 118, 128, 255];
	const tattooCrimson = [196, 38, 36, 255];
	const ink = [
		31,
		26,
		24,
		255
	];
	const cream = [
		246,
		241,
		232,
		255
	];
	const gold = [
		224,
		174,
		58,
		255
	];
	const rng = mulberry32(seedNum);
	const noiseRow = new Float32Array(size);
	for (let i = 0; i < size; i++) noiseRow[i] = (rng() - .5) * 7;
	for (let y = 0; y < size; y++) {
		const v = y / size;
		for (let x = 0; x < size; x++) {
			const u = x / size;
			const du = Math.abs(u - .5);
			let col = [...main];
			const weave = (x + y & 1) === 0 ? 1.02 : .98;
			switch (pattern) {
				case "host_stripes": {
					col = shadeRgb(main, Math.sin(u * Math.PI * 36) > .35 ? 1.06 : .96);
					if (du > .045 && u * 20 % 1 < .08) col = mixRgb(col, acc, .38);
					if (v < .085) {
						col = shadeRgb(sec, (x & 2) === 0 ? 1.08 : .94);
						if (v > .07) col = acc;
					}
					const vWidth = v > .66 ? (v - .66) / .34 * .105 : 0;
					if (v > .66 && du < vWidth) col = cream;
					else if (v > .65 && du < vWidth + .018 && du >= vWidth) col = acc;
					if (v >= .085 && v <= .66) {
						if (du < .022) col = shadeRgb(sec, .92);
						if (du < .006) col = ink;
						for (const by of [
							.2,
							.34,
							.48,
							.6
						]) if (Math.hypot((u - .5) * 1.6, v - by) < .02) col = gold;
					}
					if (v > .14 && v < .27 && Math.abs(du - .13) < .055) {
						col = shadeRgb(main, .88);
						if (v > .25) col = acc;
					}
					break;
				}
				case "plain_buttons":
					col = shadeRgb(main, weave);
					if (du < .01) col = shadeRgb(main, .65);
					if (v > .18 && v < .92) for (let b = 0; b < 5; b++) {
						const by = .24 + b * .145;
						if (Math.abs(v - by) < .012 && du < .036) col = acc;
						if (Math.hypot((u - .5) * 1.4, v - by) < .016) col = cream;
					}
					if (v > .09 && v < .26 && Math.abs(du - .14) < .06) {
						col = shadeRgb(main, .9);
						if (v > .245 || v < .105) col = shadeRgb(main, .7);
					}
					if (Math.abs(du - .25) < .008 && v < .3) col = shadeRgb(main, .68);
					break;
				case "patched_brown":
				case "ragged_patches": {
					col = shadeRgb(main, (x + y * 2) % 6 === 0 ? .93 : 1.02);
					if (du < .01 && v > .3) col = ink;
					const patchA = u > .34 && u < .44 && v > .22 && v < .4;
					const patchB = u > .57 && u < .68 && v > .52 && v < .68;
					const patchC = pattern === "ragged_patches" && u > .44 && u < .55 && v > .1 && v < .24;
					if (patchA) col = mixRgb(main, acc, .4);
					if (patchB) col = mixRgb(main, sec, .45);
					if (patchC) col = mixRgb(main, cream, .32);
					const onEdgeA = patchA && (u < .352 || u > .428 || v < .232 || v > .388) && (x + y) % 4 < 2;
					const onEdgeB = patchB && (u < .582 || u > .668 || v < .532 || v > .668) && (x + y) % 4 < 2;
					if (onEdgeA || onEdgeB) col = ink;
					break;
				}
				case "tuthan_yem":
				case "yem_peasant":
					col = shadeRgb(main, weave);
					if (du < .135 && v > .28 && v < .92) {
						col = acc;
						if (du > .122 || v > .89) col = mixRgb(acc, gold, .45);
					}
					if (v > .28 && v < .38) col = mixRgb(acc, gold, .32);
					break;
				case "aodai_floral": {
					col = shadeRgb(main, 1 + Math.sin(v * Math.PI) * .05);
					const diagU = .5 + (1 - v) * .42;
					if (v > .64 && Math.abs(u - diagU) < .012) col = gold;
					if (du < .22 && v > .14 && v < .84) {
						const gx = u * 9 % 1 - .5;
						const gy = v * 9 % 1 - .5;
						const d = Math.hypot(gx, gy);
						if (d < .11) col = gold;
						else if (d < .19) col = mixRgb(acc, cream, .45);
					}
					if (v < .05) col = gold;
					break;
				}
				case "the_sheer":
				case "scholar_ink": {
					col = shadeRgb(main, (x + y) % 6 === 0 ? 1.06 : .97);
					const seamU = .5 + Math.max(0, (.94 - v) * .35);
					if (v > .62 && Math.abs(u - seamU) < .012) col = gold;
					if (v <= .62 && Math.abs(u - .61) < .01) col = shadeRgb(sec, 1.3);
					if (v < .06) col = mixRgb(sec, gold, .42);
					break;
				}
				case "brocade_diamond": {
					col = shadeRgb(main, weave);
					const dx = Math.abs(u * 12 % 1 - .5);
					const dy = Math.abs(v * 12 % 1 - .5);
					if (Math.abs(dx + dy - .44) < .045) col = mixRgb(main, gold, .65);
					if (Math.hypot(dx, dy) < .09) col = gold;
					if (v < .12) col = mixRgb(acc, gold, .58);
					if (v > .11 && v < .135) col = gold;
					break;
				}
				case "mandarin_cloud":
					col = shadeRgb(main, weave);
					if (du < .125 && v > .48 && v < .78) {
						col = gold;
						if (du < .105 && v > .51 && v < .75) col = sec;
						if (Math.hypot((u - .5) * 1.4, v - .63) < .065) col = acc;
						if (Math.hypot((u - .5) * 1.4, v - .63) < .032) col = gold;
					}
					if (v < .16) col = Math.sin(u * Math.PI * 16 + v * 14) > .15 ? gold : mixRgb(acc, sec, .45);
					break;
				case "armor_plates": {
					const row = Math.floor(v * 11);
					col = row % 2 === 0 ? mixRgb(main, sec, .25) : shadeRgb(main, .94);
					if (v * 11 % 1 < .1 || (u * 14 + row % 2 * .5) % 1 < .07) col = ink;
					if (Math.abs((u * 14 + row % 2 * .5) % 1 - .5) < .1 && Math.abs(v * 11 % 1 - .5) < .12) col = gold;
					break;
				}
				case "shirt_plaid":
					col = shadeRgb(main, weave);
					if (u * 14 % 1 < .1 || v * 14 % 1 < .1) col = mixRgb(main, acc, .3);
					if (du < .022) col = mixRgb(main, cream, .45);
					if (du < .005) col = shadeRgb(main, .72);
					for (const by of [
						.24,
						.42,
						.6,
						.78
					]) if (Math.hypot((u - .5) * 1.5, v - by) < .015) col = cream;
					if (u > .56 && u < .65 && v > .58 && v < .72) {
						col = shadeRgb(main, .92);
						if (v > .7) col = acc;
					}
					break;
				case "tee_graphic":
					col = shadeRgb(main, weave);
					if (v > .54 && v < .67) col = acc;
					if (v > .68 && v < .71) col = cream;
					if (v > .56 && v < .65 && du < .065) col = cream;
					break;
				case "hoodie_pocket":
					col = shadeRgb(main, weave);
					if (v < .1) col = shadeRgb(main, .86);
					if (du < .15 && v > .13 && v < .38) {
						col = shadeRgb(main, .9);
						if (du > .135 || v > .365) col = shadeRgb(main, .72);
					}
					if (Math.abs(du - .042) < .008 && v > .58) col = cream;
					break;
				case "suit_tie": {
					col = shadeRgb(main, .98 + ((x & 1) === 0 ? .03 : -.02));
					const shirtV = v > .44 ? (v - .44) / .56 * .095 : 0;
					if (v > .44 && du < shirtV) {
						col = cream;
						if (du < .024) col = acc;
					} else if (v > .44 && du < shirtV + .024) col = shadeRgb(sec, .85);
					if (v <= .44 && du < .007) col = ink;
					for (const by of [.22, .36]) if (Math.hypot((u - .5) * 1.5, v - by) < .017) col = ink;
					break;
				}
				case "doctor_coat": {
					col = shadeRgb(cream, weave);
					const vW = v > .62 ? (v - .62) / .38 * .085 : 0;
					if (v > .62 && du < vW) col = sec;
					if (v <= .62 && du < .008) col = shadeRgb(cream, .72);
					if (u > .56 && u < .66 && v > .58 && v < .7) {
						col = shadeRgb(cream, .92);
						if (Math.abs(u - .61) < .012 && v > .61 && v < .67) col = acc;
						if (Math.abs(v - .64) < .012 && u > .585 && u < .635) col = acc;
					}
					break;
				}
				case "school_uniform":
					col = shadeRgb(cream, weave);
					if (v > .62 && du < (v - .62) / .38 * .14) col = [
						212,
						38,
						38,
						255
					];
					if (v < .14) col = sec;
					if (v >= .14 && v <= .62 && du < .007) col = shadeRgb(cream, .75);
					break;
				case "chef_apron":
					col = shadeRgb(cream, weave);
					if (du < .19 && v < .62) col = sec;
					if (v > .64) {
						for (const by of [
							.7,
							.8,
							.9
						]) if (Math.hypot((du - .065) * 1.4, v - by) < .015) col = ink;
					}
					break;
				case "raincoat_gloss":
					col = shadeRgb(main, 1.04);
					if (v > .28 && v < .37) col = gold;
					if (v > .37 && v < .39) col = cream;
					if (du < .012) col = sec;
					break;
				case "shipper_stripe":
					col = shadeRgb(main, weave);
					if (v > .48 && v < .58) col = acc;
					if (v > .58 && v < .605) col = cream;
					if (du < .01) col = ink;
					if (v > .78) col = mixRgb(main, sec, .35);
					break;
				case "fisherman_worn":
					col = v > .58 ? mixRgb(main, cream, .18) : shadeRgb(main, weave);
					if (du < .01 && v > .48) col = ink;
					if (v < .16) col = sec;
					break;
				case "prehistoric_leopard": {
					const basePelt = [
						214,
						140,
						56,
						255
					];
					const spotDark = [
						66,
						36,
						18,
						255
					];
					col = shadeRgb(mixRgb(basePelt, main, .28), weave);
					const gx = (u * 8 + Math.floor(v * 7) * .42) % 1 - .5;
					const gy = v * 7 % 1 - .5;
					const d = Math.hypot(gx, gy);
					if (d < .24) col = spotDark;
					else if (d < .3) col = shadeRgb(col, .84);
					if (v > .72 && u > .54 && u < .74) col = mixRgb(col, cream, .22);
					if (v < .14 && (Math.floor(u * 16) + (v < .07 ? 1 : 0)) % 2 === 0) col = spotDark;
					break;
				}
				case "military_camo": {
					const olive = [
						84,
						102,
						62,
						255
					];
					const moss = [
						52,
						66,
						40,
						255
					];
					const sand = [
						148,
						134,
						96,
						255
					];
					const wave1 = Math.sin(u * 18 + Math.cos(v * 14) * 2.2) + Math.cos(v * 16 - u * 9);
					const wave2 = Math.cos(u * 11 - v * 21) + Math.sin(u * 23 + v * 12);
					if (wave1 > .65) col = moss;
					else if (wave2 > .85) col = sand;
					else col = mixRgb(olive, main, .25);
					if (du < .014) col = shadeRgb(moss, .75);
					if (v > .56 && v < .74 && Math.abs(du - .13) < .055) {
						col = shadeRgb(col, .86);
						if (v > .71) col = ink;
					}
					break;
				}
				case "island_tropical": {
					const aqua = [
						24,
						168,
						184,
						255
					];
					const coral = [
						244,
						92,
						92,
						255
					];
					const leaf = [
						34,
						148,
						82,
						255
					];
					col = mixRgb(aqua, main, .32);
					const fx = u * 6 % 1 - .5;
					const fy = v * 6 % 1 - .5;
					const ang = Math.atan2(fy, fx);
					const r = Math.hypot(fx, fy);
					const petals = .22 + .09 * Math.cos(ang * 5);
					if (r < .07) col = gold;
					else if (r < petals) col = coral;
					else if (Math.abs(Math.sin((u * 10 + v * 8) * Math.PI)) < .16 && r > .26) col = leaf;
					if (du < .018) col = mixRgb(col, cream, .35);
					if (du < .005) col = shadeRgb(col, .75);
					break;
				}
				case "diver_neoprene": {
					const suitDark = [
						24,
						34,
						48,
						255
					];
					const neonAqua = [
						14,
						186,
						224,
						255
					];
					col = mixRgb(suitDark, main, .2);
					if (Math.abs(du - .24) < .055) col = neonAqua;
					if (v > .68 && du < .16) col = mixRgb(suitDark, acc, .55);
					if (du < .012) col = gold;
					break;
				}
				case "pirate_coat":
					col = shadeRgb(mixRgb([
						138,
						28,
						36,
						255
					], main, .35), weave);
					if (du < .085) {
						col = cream;
						if (Math.abs(v * 14 % 1 - .5) < .09 && du < .045) col = ink;
					} else if (du < .115) col = gold;
					for (const by of [
						.28,
						.44,
						.6,
						.76
					]) if (Math.hypot((du - .14) * 1.5, v - by) < .022) col = gold;
					break;
				case "mechanic_denim": {
					const denim = [
						48,
						86,
						138,
						255
					];
					col = v > .74 && du > .14 ? mixRgb([
						234,
						179,
						8,
						255
					], acc, .35) : shadeRgb(mixRgb(denim, main, .25), weave);
					if (v > .72 && Math.abs(du - .105) < .032) col = denim;
					if (v > .5 && v < .68 && du < .11) {
						col = shadeRgb(denim, .85);
						if (v > .65) col = gold;
					}
					if (Math.abs(du - .105) < .022 && Math.abs(v - .72) < .024) col = gold;
					break;
				}
				case "tattoo_dragon": {
					// Muscular bare torso skin with sculpted pec/abs shading + Eastern Coiling Dragon (Thanh Long)
					col = skin;
					// Sculpted pectoral & 6-pack abs shading on front (u around 0.5)
					if (du < .24) {
						const pecL = Math.hypot((u - .41) * 2.1, (v - .73) * 2.6);
						const pecR = Math.hypot((u - .59) * 2.1, (v - .73) * 2.6);
						if (pecL < .20 || pecR < .20) col = skinHighlight;
						if (v > .62 && v < .655 && du < .18 && du > .02) col = skinShadow;
						if (du < .014 && v > .28 && v < .76) col = skinShadow;
						if (v > .26 && v < .58 && du < .125) {
							const abBand = Math.abs(((v - .26) / .11) % 1 - .5);
							if (abBand > .41 || Math.abs(du - .11) < .012) col = skinShadow;
							else if (abBand < .22 && du > .025 && du < .095) col = skinHighlight;
						}
					}
					// Dragon sinuous S-curve sweeping across chest/ribs & full back
					const chestWaveU = .48 + .16 * Math.sin(v * Math.PI * 3.1 + .35);
					const distChestDragon = Math.abs(u - chestWaveU);
					const backU = u < .5 ? u : u - 1;
					const backWaveU = .10 * Math.sin(v * Math.PI * 3.6);
					const distBackDragon = Math.abs(backU - backWaveU);
					const inChestBody = v > .22 && v < .91 && distChestDragon < .048;
					const inBackBody = v > .18 && v < .92 && distBackDragon < .068;
					if (inChestBody || inBackBody) {
						const localD = inChestBody ? distChestDragon / .048 : distBackDragon / .068;
						const scalePat = Math.sin(u * 95 + v * 65) * Math.cos(v * 85 - u * 40);
						if (localD > .76) col = tattooInk;
						else if (scalePat > .22) col = mixRgb(tattooTeal, tattooInk, .38);
						else col = mixRgb(tattooInk, tattooTeal, .55);
						// Dorsal golden spine ridge
						if (localD < .20 && Math.sin(v * 58) > 0) col = mixRgb(gold, tattooCrimson, .35);
					}
					// Dragon head over left chest (u ~ 0.37, v ~ 0.74) & upper back
					const headDist = Math.hypot((u - .37) * 1.4, v - .74);
					if (headDist < .075) {
						col = tattooInk;
						if (headDist < .052) col = tattooTeal;
						if (Math.hypot(u - .39, v - .755) < .014) col = tattooCrimson;
						if (Math.hypot(u - .39, v - .755) < .006) col = gold;
					}
					// Swirling cloud & wind aura lines around dragon
					const cloudWave = Math.sin(u * 26 + Math.cos(v * 20) * 1.6);
					if (v > .42 && v < .88 && du > .16 && du < .34 && Math.abs(cloudWave) < .09) {
						col = mixRgb(skin, tattooInk, .65);
					}
					// Dark martial waist wrap at bottom hem
					if (v < .14) col = shadeRgb(sec, .92);
					break;
				}
				case "tattoo_tiger": {
					// Muscular bare torso skin + Roaring Tiger (Bach Ho) stripes & crest
					col = skin;
					if (du < .24) {
						const pecL = Math.hypot((u - .41) * 2.1, (v - .73) * 2.6);
						const pecR = Math.hypot((u - .59) * 2.1, (v - .73) * 2.6);
						if (pecL < .20 || pecR < .20) col = skinHighlight;
						if (v > .62 && v < .655 && du < .18 && du > .02) col = skinShadow;
						if (du < .014 && v > .28 && v < .76) col = skinShadow;
						if (v > .26 && v < .58 && du < .125) {
							const abBand = Math.abs(((v - .26) / .11) % 1 - .5);
							if (abBand > .41 || Math.abs(du - .11) < .012) col = skinShadow;
						}
					}
					// Bold diagonal tiger stripes sweeping across right chest, shoulders & back
					const stripeCoord = (u - .5) * 24 + Math.sin(v * 18) * 1.3 + v * 12;
					const stripeMask = Math.sin(stripeCoord * Math.PI);
					const inChestRegion = v > .34 && v < .92 && u > .44 && u < .78;
					const inShoulderSweep = v > .68 && v < .94 && du < .36;
					const inBackTiger = v > .22 && v < .90 && (u < .22 || u > .78);
					if ((inChestRegion || inShoulderSweep || inBackTiger) && stripeMask > .58) {
						col = tattooInk;
					}
					// Tiger roaring head emblem on right chest (u ~ 0.60, v ~ 0.72)
					const tigerD = Math.hypot((u - .60) * 1.35, v - .72);
					if (tigerD < .095) {
						const whiteFur = mixRgb(cream, skin, .22);
						col = tigerD > .076 ? tattooInk : whiteFur;
						if (Math.sin((u - .60) * 90) > .45 && v > .72) col = tattooInk;
						// Fierce amber eyes + crimson mouth roar
						if (Math.hypot(u - .575, v - .745) < .013 || Math.hypot(u - .625, v - .745) < .013) col = gold;
						if (Math.hypot((u - .60) * 1.5, v - .685) < .024) col = tattooCrimson;
					}
					// Crimson martial claw accents on left ribs
					if (u > .28 && u < .42 && v > .40 && v < .62) {
						const slash = Math.abs((u - .35) * 1.8 + (v - .51));
						if (Math.abs(slash - .04) < .012 || Math.abs(slash) < .012 || Math.abs(slash + .04) < .012) {
							col = tattooCrimson;
						}
					}
					if (v < .14) col = shadeRgb(sec, .92);
					break;
				}
				case "gym_tank_tattoo": {
					// Sleeveless athletic gym tank top exposing tattooed muscular shoulders & collarbone
					const isNeckCutout = v > .76 && du < .12;
					const isArmholeCutout = v > .56 && du > .19 && du < .34;
					if (isNeckCutout || isArmholeCutout) {
						col = skin;
						// Peeking dragon/tiger ink near collarbone & shoulder edge
						const inkWave = Math.sin(u * 42 + v * 28);
						if (inkWave > .55 && v > .62) col = mixRgb(tattooInk, tattooTeal, .35);
					} else {
						col = shadeRgb(main, weave);
						// Side athletic racing stripes
						if (Math.abs(du - .24) < .028) col = acc;
						// Chest bold barbell/crest graphic
						if (v > .56 && v < .66 && du < .12) {
							if (Math.abs(v - .61) < .016 || Math.abs(du - .095) < .02) col = acc;
						}
						// Trim piping along neckline & armholes
						if ((v > .74 && v <= .77 && du < .13) || (v > .55 && Math.abs(du - .19) < .014)) col = sec;
					}
					break;
				}
			}
			const n = noiseRow[(x + y * 3) % size];
			const idx = (y * size + x) * 4;
			data[idx] = Math.max(0, Math.min(255, Math.round(col[0] + n)));
			data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1] + n)));
			data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2] + n)));
			data[idx + 3] = 255;
		}
	}
	return data;
}
function drawHighResTattooOverlay(ctx, size, pattern) {
	ctx.save();
	if (pattern === "tattoo_dragon") {
		// Crisp Eastern Dragon ink linework across front chest (x ~ 0.5*size) & back (x near 0/size)
		const drawDragonLine = (cx, scaleX) => {
			ctx.strokeStyle = "rgba(18, 28, 38, 0.92)";
			ctx.lineWidth = size * .028;
			ctx.lineCap = "round";
			ctx.beginPath();
			ctx.moveTo(cx - size * .14 * scaleX, size * .26);
			ctx.bezierCurveTo(cx + size * .16 * scaleX, size * .36, cx - size * .16 * scaleX, size * .56, cx + size * .12 * scaleX, size * .72);
			ctx.stroke();
			ctx.strokeStyle = "rgba(28, 148, 152, 0.85)";
			ctx.lineWidth = size * .014;
			ctx.stroke();
			// Golden fiery pearl & whiskers near head
			ctx.fillStyle = "#e11d48";
			ctx.beginPath();
			ctx.arc(cx - size * .11 * scaleX, size * .26, size * .016, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#facc15";
			ctx.beginPath();
			ctx.arc(cx - size * .11 * scaleX, size * .26, size * .007, 0, Math.PI * 2);
			ctx.fill();
			// Dragon whiskers & horns
			ctx.strokeStyle = "rgba(18, 28, 38, 0.9)";
			ctx.lineWidth = size * .006;
			ctx.beginPath();
			ctx.moveTo(cx - size * .12 * scaleX, size * .24);
			ctx.quadraticCurveTo(cx - size * .19 * scaleX, size * .19, cx - size * .22 * scaleX, size * .23);
			ctx.moveTo(cx - size * .10 * scaleX, size * .23);
			ctx.quadraticCurveTo(cx - size * .05 * scaleX, size * .18, cx - size * .02 * scaleX, size * .21);
			ctx.stroke();
		};
		drawDragonLine(size * .50, 1);
		drawDragonLine(size * .03, .9);
		drawDragonLine(size * .97, -.9);
	} else if (pattern === "tattoo_tiger") {
		// Crisp Roaring Tiger emblem & bold calligraphic stripes
		const hx = size * .60;
		const hy = size * .28;
		ctx.strokeStyle = "rgba(18, 22, 28, 0.92)";
		ctx.lineWidth = size * .014;
		ctx.lineCap = "round";
		for (let i = -3; i <= 3; i++) {
			const sy = size * (.22 + (i + 3) * .065);
			ctx.beginPath();
			ctx.moveTo(size * .46, sy);
			ctx.quadraticCurveTo(size * .60, sy - size * .03, size * .74, sy + size * .02);
			ctx.stroke();
		}
		// Tiger ears & eyes accent
		ctx.fillStyle = "#181c22";
		ctx.beginPath();
		ctx.arc(hx, hy, size * .058, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = "#f8f4ec";
		ctx.beginPath();
		ctx.arc(hx, hy + size * .005, size * .046, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = "#f59e0b";
		ctx.beginPath();
		ctx.arc(hx - size * .018, hy - size * .006, size * .009, 0, Math.PI * 2);
		ctx.arc(hx + size * .018, hy - size * .006, size * .009, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = "#dc2626";
		ctx.beginPath();
		ctx.arc(hx, hy + size * .022, size * .014, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}
export function getCachedOutfitTextureV2(cacheKey, pattern, palette, seedNum) {
	const existing = textureCache.get(cacheKey);
	if (existing) return existing;
	let tex;
	if (typeof document !== "undefined") {
		const size = 512;
		const canvas = document.createElement("canvas");
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext("2d");
		if (ctx) {
			const lowRes = 128;
			const pixels = synthesizePatternPixels(lowRes, pattern, palette, seedNum);
			const off = document.createElement("canvas");
			off.width = lowRes;
			off.height = lowRes;
			const offCtx = off.getContext("2d");
			if (offCtx) {
				const imgData = offCtx.createImageData(lowRes, lowRes);
				imgData.data.set(pixels);
				offCtx.putImageData(imgData, 0, 0);
				ctx.save();
				ctx.translate(0, size);
				ctx.scale(1, -1);
				ctx.imageSmoothingEnabled = true;
				ctx.drawImage(off, 0, 0, size, size);
				ctx.restore();
			}
			if (pattern === "tattoo_dragon" || pattern === "tattoo_tiger") {
				drawHighResTattooOverlay(ctx, size, pattern);
			}
		}
		tex = new CanvasTexture(canvas);
	} else {
		const size = 64;
		const pixels = synthesizePatternPixels(size, pattern, palette, seedNum);
		tex = new DataTexture(pixels, size, size, RGBAFormat);
	}
	configureStandardTexture(tex, {
		isColorMap: true,
		repeat: true,
		clampY: true
	});
	tex.userData = {
		cacheKey,
		pattern
	};
	tex.needsUpdate = true;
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

/**
 * Procedural Dragon / Tiger / Tribal tattoo sleeve texture for bare muscular arms.
 */
export function getCachedArmTattooTexture(cacheKey, style, skinHex) {
	const fullKey = `arm_tattoo:${cacheKey}:${style}:${skinHex}`;
	const existing = textureCache.get(fullKey);
	if (existing) return existing;
	const skin = hexToRgba(skinHex || "#e9c6a4");
	const ink = [22, 30, 42, 255];
	const teal = [22, 124, 134, 255];
	const crimson = [194, 42, 38, 255];
	const gold = [228, 178, 52, 255];
	const makePixels = (size) => {
		const data = new Uint8Array(size * size * 4);
		for (let y = 0; y < size; y++) {
			const v = y / size;
			for (let x = 0; x < size; x++) {
				const u = x / size;
				let col = skin;
				if (style === "dragon") {
					const coil = Math.abs(Math.sin((u * 2 + v * 3.2) * Math.PI));
					if (v > .12 && v < .88 && coil < .32) {
						col = coil < .12 ? teal : ink;
						if (coil < .05 && Math.sin(v * 48) > .3) col = gold;
					} else if (v > .42 && v < .58 && Math.sin(u * 24) > .75) {
						col = crimson;
					}
				} else if (style === "tiger") {
					const band = Math.sin(v * 26 + Math.sin(u * 12) * 1.4);
					if (v > .14 && v < .86 && band > .52) col = ink;
					if (v > .44 && v < .52 && Math.abs(u - .5) < .16) col = crimson;
				} else {
					// Tribal / athletic band
					if ((v > .42 && v < .56 && Math.sin(u * 18 + v * 12) > .15) || Math.abs(v - .66) < .03) {
						col = ink;
					}
				}
				const idx = (y * size + x) * 4;
				data[idx] = col[0];
				data[idx + 1] = col[1];
				data[idx + 2] = col[2];
				data[idx + 3] = 255;
			}
		}
		return data;
	};
	let tex;
	if (typeof document !== "undefined") {
		const size = 256;
		const canvas = document.createElement("canvas");
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext("2d");
		if (ctx) {
			const lowRes = 64;
			const pixels = makePixels(lowRes);
			const off = document.createElement("canvas");
			off.width = lowRes;
			off.height = lowRes;
			const offCtx = off.getContext("2d");
			if (offCtx) {
				const img = offCtx.createImageData(lowRes, lowRes);
				img.data.set(pixels);
				offCtx.putImageData(img, 0, 0);
				ctx.drawImage(off, 0, 0, size, size);
			}
		}
		tex = new CanvasTexture(canvas);
	} else {
		const size = 32;
		tex = new DataTexture(makePixels(size), size, size, RGBAFormat);
	}
	configureStandardTexture(tex, { isColorMap: true, repeat: true, clampY: true });
	tex.userData = { cacheKey: fullKey, pattern: `arm_tattoo_${style}` };
	tex.needsUpdate = true;
	textureCache.set(fullKey, tex);
	return tex;
}

export function clearOutfitTextureCache(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
