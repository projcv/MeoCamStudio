// @ts-nocheck
import * as THREE from 'three';
import {
  Group,
  PlaneGeometry,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  SphereGeometry,
  ConeGeometry,
  TorusGeometry,
  Shape,
  ExtrudeGeometry,
} from 'three';
import type { SceneSpecV3 } from '../SceneSpec';
import type { Vec3 } from '../../../studio-core/src/world/coords';
import {
  getCrispSceneTexture,
  applyWorldMeterPlaneUVs,
  TEXTURE_CYCLE_METERS,
} from './textures';
import { SceneMaterialPool, SceneGeometryBatcher } from './sceneGeoUtils';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import {
  createSceneFloor,
  createExposedInteriorRoof,
  createModernInteriorCeiling,
  createTrueWindowFrame,
  createTrueDoorFrame,
  createPortalRoom,
  createTimberColumn,
  createTimberTruss,
} from '../kit';

export interface BuiltShell {
  readonly group: THREE.Group;
  readonly getHiddenWallIds: () => ReadonlySet<string>;
  readonly setCutawayWalls: (wallIds: readonly string[]) => void;
  readonly updateDollhouseFade: (camPos: Vec3, enabled: boolean) => void;
}

/**
* SCENE V3 ARCHITECTURAL SHELL BUILDER (B2 + B4 + B7)
* Hand-crafted architectural richness across all 14 scenes with ZERO copy-paste repetition:
* - Thick-walled interiors with pilasters, molded wainscot, recessed openings, deep portal rooms,
*   and seamless exterior veranda/terrace aprons with tiled eaves & flowering planters.
* - Multi-archetype Vietnamese shophouses (colonial balconies, pitched clay-tile gables, retro
*   brise-soleil facades, terraced vine setbacks), varied warm-cool palettes, striped fabric
*   awnings, framed horizontal/vertical shop signage, AC units, rooftop water tanks, road lane
*   markings, curb stones & storm drains.
* - Ornate 3-bay village houses, double-eaved temples with upturned finials & plaques, planked
*   riverside piers with bamboo-canopy sampans, and multi-species forest clearings.
*/
function makePrng(seed) {
	let s = seed >>> 0 || 1;
	return () => {
		s = s + 0x6d2b79f5 >>> 0;
		let t = Math.imul(s ^ s >>> 15, 1 | s);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
function getShellPalette(spec) {
	switch (spec.id) {
		case "cafe_corner": return {
			wallHex: "#ebd9ba",
			wainscotHex: "#6c4529",
			floorHex: "#d7cab1",
			rugHex: "#a14f38",
			woodHex: "#593720",
			stoneHex: "#928a7c",
			tileHex: "#bc5937",
			accentHex: "#d48b3f",
			glowHex: "#ffd185",
			apronHex: "#a39784"
		};
		case "podcast_studio": return {
			wallHex: "#464d59",
			wainscotHex: "#735133",
			floorHex: "#845e3d",
			rugHex: "#334a63",
			woodHex: "#543823",
			stoneHex: "#62666f",
			tileHex: "#3c414a",
			accentHex: "#e67a38",
			glowHex: "#ffbc73",
			apronHex: "#7f8188"
		};
		case "classroom_vn": return {
			wallHex: "#efe3be",
			wainscotHex: "#739870",
			floorHex: "#dfd5bc",
			rugHex: "#8f6e4e",
			woodHex: "#6e492a",
			stoneHex: "#9a9385",
			tileHex: "#bc5a38",
			accentHex: "#d89b42",
			glowHex: "#fff1c4",
			apronHex: "#cabd9d"
		};
		case "modern_office": return {
			wallHex: "#d9dee4",
			wainscotHex: "#566473",
			floorHex: "#bab5aa",
			rugHex: "#415d7a",
			woodHex: "#644832",
			stoneHex: "#838b96",
			tileHex: "#4b5563",
			accentHex: "#488ec9",
			glowHex: "#eaf4ff",
			apronHex: "#9aa2ac"
		};
		case "old_study": return {
			wallHex: "#e4d3aa",
			wainscotHex: "#5c3b23",
			floorHex: "#bc6442",
			rugHex: "#943a2b",
			woodHex: "#4d2f1c",
			stoneHex: "#918778",
			tileHex: "#b24f31",
			accentHex: "#cf943e",
			glowHex: "#ffd080",
			apronHex: "#b36646"
		};
		case "bedroom_old": return {
			wallHex: "#e8d9b7",
			wainscotHex: "#6e492d",
			floorHex: "#be6947",
			rugHex: "#915c3e",
			woodHex: "#573620",
			stoneHex: "#92887b",
			tileHex: "#b35132",
			accentHex: "#cf9044",
			glowHex: "#ffd692",
			apronHex: "#b66d4a"
		};
		case "corridor_night": return {
			wallHex: "#d9c69b",
			wainscotHex: "#5e3d26",
			floorHex: "#af5f40",
			rugHex: "#7c4131",
			woodHex: "#4b2d1b",
			stoneHex: "#847c6f",
			tileHex: "#a44c30",
			accentHex: "#cf8e3b",
			glowHex: "#ffbf64",
			apronHex: "#9f8e75"
		};
		case "night_street_neon": return {
			wallHex: "#c89d5b",
			wainscotHex: "#5b4b43",
			floorHex: "#3e4450",
			rugHex: "#6e4552",
			woodHex: "#4c3426",
			stoneHex: "#8d8b84",
			tileHex: "#a85139",
			accentHex: "#e66c58",
			glowHex: "#ffd68a",
			apronHex: "#7b7c79"
		};
		case "alley_fog": return {
			wallHex: "#cdb684",
			wainscotHex: "#806951",
			floorHex: "#7c7264",
			rugHex: "#7d4f37",
			woodHex: "#523623",
			stoneHex: "#867e71",
			tileHex: "#a85437",
			accentHex: "#d98e40",
			glowHex: "#ffc06b",
			apronHex: "#81776a"
		};
		case "market_edge": return {
			wallHex: "#e2cc9b",
			wainscotHex: "#8a5c3c",
			floorHex: "#9d8d75",
			rugHex: "#ab4833",
			woodHex: "#634026",
			stoneHex: "#948a7b",
			tileHex: "#bf5735",
			accentHex: "#df7b36",
			glowHex: "#ffd380",
			apronHex: "#a29175"
		};
		case "riverside_dock": return {
			wallHex: "#d0bd96",
			wainscotHex: "#6b492e",
			floorHex: "#8c6642",
			rugHex: "#725138",
			woodHex: "#5c3c22",
			stoneHex: "#8d877b",
			tileHex: "#b05434",
			accentHex: "#cf8f42",
			glowHex: "#ffd485",
			apronHex: "#817c71"
		};
		case "forest_clearing": return {
			wallHex: "#9d9375",
			wainscotHex: "#59442e",
			floorHex: "#667d47",
			rugHex: "#7c5d3a",
			woodHex: "#593c23",
			stoneHex: "#807e74",
			tileHex: "#735236",
			accentHex: "#d69040",
			glowHex: "#ffc166",
			apronHex: "#5d7340"
		};
		case "temple_courtyard": return {
			wallHex: "#e2cfa4",
			wainscotHex: "#843829",
			floorHex: "#a39a8a",
			rugHex: "#9f362a",
			woodHex: "#5a281d",
			stoneHex: "#948d80",
			tileHex: "#b6472c",
			accentHex: "#dea542",
			glowHex: "#ffcc72",
			apronHex: "#928a7b"
		};
		case "war_battlefield": return {
			wallHex: "#8d836b",
			wainscotHex: "#524938",
			floorHex: "#7d7258",
			rugHex: "#615742",
			woodHex: "#523b26",
			stoneHex: "#777368",
			tileHex: "#635c4b",
			accentHex: "#c28b38",
			glowHex: "#ffb85c",
			apronHex: "#6e644d"
		};
		case "prehistoric_valley": return {
			wallHex: "#84785f",
			wainscotHex: "#4f4030",
			floorHex: "#56753f",
			rugHex: "#6e5234",
			woodHex: "#4e3522",
			stoneHex: "#575350",
			tileHex: "#7c482c",
			accentHex: "#ea580c",
			glowHex: "#ff9442",
			apronHex: "#4b6637"
		};
		case "tropical_island": return {
			wallHex: "#e6d3a7",
			wainscotHex: "#8a623c",
			floorHex: "#e2c587",
			rugHex: "#c7a465",
			woodHex: "#755032",
			stoneHex: "#9c9689",
			tileHex: "#c96f3a",
			accentHex: "#0ea5e9",
			glowHex: "#ffe08a",
			apronHex: "#d9bc7e"
		};
		case "kitchen_home": return {
			wallHex: "#f5ebd6",
			wainscotHex: "#8fa99b",
			floorHex: "#dfd3bc",
			rugHex: "#c46c4e",
			woodHex: "#6c492b",
			stoneHex: "#a5a198",
			tileHex: "#b86240",
			accentHex: "#e09843",
			glowHex: "#ffe1a6",
			apronHex: "#c5b89d"
		};
		case "living_room_modern": return {
			wallHex: "#ece7df",
			wainscotHex: "#6d7b8a",
			floorHex: "#b99368",
			rugHex: "#3f6a7d",
			woodHex: "#5c4028",
			stoneHex: "#8b9099",
			tileHex: "#535f6d",
			accentHex: "#d98c3e",
			glowHex: "#ffdf9e",
			apronHex: "#a8a399"
		};
		case "rice_field_farm": return {
			wallHex: "#e6d7aa",
			wainscotHex: "#7a5430",
			floorHex: "#9a8458",
			rugHex: "#859c44",
			woodHex: "#5e3d21",
			stoneHex: "#8b8577",
			tileHex: "#c25b34",
			accentHex: "#d9a438",
			glowHex: "#ffe084",
			apronHex: "#7f9940"
		};
		case "workshop_garage": return {
			wallHex: "#aeb5bd",
			wainscotHex: "#4f5a66",
			floorHex: "#798088",
			rugHex: "#b83d2e",
			woodHex: "#444b54",
			stoneHex: "#6b727a",
			tileHex: "#3c434c",
			accentHex: "#e67c2e",
			glowHex: "#eef6ff",
			apronHex: "#6e757d"
		};
		case "hospital_clinic": return {
			wallHex: "#e6f1f0",
			wainscotHex: "#78b0b3",
			floorHex: "#d8e3e4",
			rugHex: "#4f96a0",
			woodHex: "#557680",
			stoneHex: "#9db0b5",
			tileHex: "#4d828c",
			accentHex: "#e04f4f",
			glowHex: "#f0fcff",
			apronHex: "#c3d2d4"
		};
		case "train_station": return {
			wallHex: "#dfd4be",
			wainscotHex: "#4e5d6b",
			floorHex: "#9c9a93",
			rugHex: "#d9a326",
			woodHex: "#4d3b2b",
			stoneHex: "#888b8f",
			tileHex: "#8f4732",
			accentHex: "#d9a326",
			glowHex: "#ffe599",
			apronHex: "#7c7e80"
		};
		case "underwater_reef": return {
			wallHex: "#1f7a96",
			wainscotHex: "#155a75",
			floorHex: "#c9be97",
			rugHex: "#3fa9b8",
			woodHex: "#3d5866",
			stoneHex: "#4a7a8c",
			tileHex: "#2e8da6",
			accentHex: "#f43f5e",
			glowHex: "#67e8f9",
			apronHex: "#9eb8a8"
		};
		case "city_street_day": return {
			wallHex: "#e6d8be",
			wainscotHex: "#727b85",
			floorHex: "#4e545e",
			rugHex: "#9ea5ae",
			woodHex: "#5e4633",
			stoneHex: "#9da1a6",
			tileHex: "#bd603e",
			accentHex: "#2b8ed9",
			glowHex: "#fff4cf",
			apronHex: "#8c9096"
		};
		case "park_garden": return {
			wallHex: "#d8e0c5",
			wainscotHex: "#5a7a48",
			floorHex: "#69914b",
			rugHex: "#b3aa96",
			woodHex: "#5f4226",
			stoneHex: "#999487",
			tileHex: "#b85337",
			accentHex: "#e87954",
			glowHex: "#ffe596",
			apronHex: "#5d8342"
		};
		case "mountain_pass": return {
			wallHex: "#8f9aa3",
			wainscotHex: "#555d63",
			floorHex: "#575c63",
			rugHex: "#6e7655",
			woodHex: "#4f3a27",
			stoneHex: "#767d82",
			tileHex: "#5c666e",
			accentHex: "#ea8c2e",
			glowHex: "#ffe29c",
			apronHex: "#5f7349"
		};
		case "rooftop_skyline": return {
			wallHex: "#cbd5e1",
			wainscotHex: "#475569",
			floorHex: "#8a857b",
			rugHex: "#5b4a3a",
			woodHex: "#634128",
			stoneHex: "#7c838d",
			tileHex: "#3b4452",
			accentHex: "#f59e0b",
			glowHex: "#ffd685",
			apronHex: "#6e747e"
		};
		case "martial_arts_dojo": return {
			wallHex: "#eadbb8",
			wainscotHex: "#5e361e",
			floorHex: "#9e6b3e",
			rugHex: "#8c3528",
			woodHex: "#4a2916",
			stoneHex: "#8f887b",
			tileHex: "#9e4128",
			accentHex: "#d69232",
			glowHex: "#ffd382",
			apronHex: "#9e8d74"
		};
		case "gym_boxing_ring": return {
			wallHex: "#adb6c2",
			wainscotHex: "#374151",
			floorHex: "#4b5563",
			rugHex: "#2d4c7c",
			woodHex: "#333c48",
			stoneHex: "#64748b",
			tileHex: "#2a323d",
			accentHex: "#dc2626",
			glowHex: "#fff2d1",
			apronHex: "#525b68"
		};
		case "ancient_palace": return {
			wallHex: "#efe0ba",
			wainscotHex: "#9e251e",
			floorHex: "#b8b09e",
			rugHex: "#a8241d",
			woodHex: "#6e2018",
			stoneHex: "#a8a193",
			tileHex: "#d49b24",
			accentHex: "#eab308",
			glowHex: "#ffdb78",
			apronHex: "#a59d8d"
		};
		case "cyber_lab_sci_fi": return {
			wallHex: "#cfdbe8",
			wainscotHex: "#2c3d52",
			floorHex: "#8d9ead",
			rugHex: "#1e4b66",
			woodHex: "#263648",
			stoneHex: "#647a91",
			tileHex: "#1e2e40",
			accentHex: "#06b6d4",
			glowHex: "#67e8f9",
			apronHex: "#596e82"
		};
		case "tra_da_via_he": return {
			wallHex: "#e5cf9b",
			wainscotHex: "#7b6c58",
			floorHex: "#b8b0a1",
			rugHex: "#9b968a",
			woodHex: "#5c3d22",
			stoneHex: "#8d877c",
			tileHex: "#bc5a36",
			accentHex: "#ea580c",
			glowHex: "#ffdf99",
			apronHex: "#a8a195"
		};
		case "quan_pho_dem": return {
			wallHex: "#f0e1be",
			wainscotHex: "#658f74",
			floorHex: "#d5cbb5",
			rugHex: "#a83326",
			woodHex: "#5e3c23",
			stoneHex: "#979184",
			tileHex: "#b84b30",
			accentHex: "#d97706",
			glowHex: "#ffe194",
			apronHex: "#b6aa94"
		};
		case "tiem_tap_hoa_vn": return {
			wallHex: "#eee2be",
			wainscotHex: "#598a88",
			floorHex: "#dbd1b8",
			rugHex: "#c25236",
			woodHex: "#634227",
			stoneHex: "#949085",
			tileHex: "#ba5635",
			accentHex: "#dc2626",
			glowHex: "#ffe7a3",
			apronHex: "#baa98f"
		};
		case "ben_do_que": return {
			wallHex: "#d8c499",
			wainscotHex: "#6d4c2f",
			floorHex: "#8c6742",
			rugHex: "#755537",
			woodHex: "#593b21",
			stoneHex: "#8d8679",
			tileHex: "#b05130",
			accentHex: "#c98a38",
			glowHex: "#ffd686",
			apronHex: "#7a7568"
		};
		case "endless_highway": return {
			wallHex: "#88a0b5",
			wainscotHex: "#5a7254",
			floorHex: "#464d56",
			rugHex: "#3c434b",
			woodHex: "#735436",
			stoneHex: "#9aa0a6",
			tileHex: "#e5c158",
			accentHex: "#facc15",
			glowHex: "#fff2b2",
			apronHex: "#6d9d54"
		};
		default: return {
			wallHex: "#e5d4aa",
			wainscotHex: "#6d4529",
			floorHex: "#bd6543",
			rugHex: "#944d35",
			woodHex: "#54341e",
			stoneHex: "#92897c",
			tileHex: "#bc5332",
			accentHex: "#d6903c",
			glowHex: "#ffd080",
			apronHex: "#a18d6d"
		};
	}
}
function getShophouseStyles(kind) {
	if (kind === "street") return [
		{
			wallHex: "#d2a85f",
			trimHex: "#f1e4c6",
			shutterHex: "#2f5d50",
			awningHex: "#b84237",
			signBgHex: "#1f2b3a",
			signGlowHex: "#ffcf66",
			roofHex: "#a84f34"
		},
		{
			wallHex: "#c3755a",
			trimHex: "#ead8be",
			shutterHex: "#3b4a5e",
			awningHex: "#2f7268",
			signBgHex: "#2d1c2e",
			signGlowHex: "#ff79a8",
			roofHex: "#8c4230"
		},
		{
			wallHex: "#5d8287",
			trimHex: "#e5dec9",
			shutterHex: "#5c3b28",
			awningHex: "#c88034",
			signBgHex: "#192a38",
			signGlowHex: "#66e3ff",
			roofHex: "#505b68"
		},
		{
			wallHex: "#ddd0b6",
			trimHex: "#7d5a3c",
			shutterHex: "#346652",
			awningHex: "#355c82",
			signBgHex: "#331e1c",
			signGlowHex: "#ffb05e",
			roofHex: "#aa5438"
		},
		{
			wallHex: "#9c5652",
			trimHex: "#ecdcc3",
			shutterHex: "#2e454f",
			awningHex: "#b58a3a",
			signBgHex: "#1e2836",
			signGlowHex: "#7ef0c4",
			roofHex: "#7d3f32"
		},
		{
			wallHex: "#7c947d",
			trimHex: "#efe5cd",
			shutterHex: "#573926",
			awningHex: "#a84740",
			signBgHex: "#2a2033",
			signGlowHex: "#ffd86b",
			roofHex: "#965038"
		}
	];
	if (kind === "market") return [
		{
			wallHex: "#dfba69",
			trimHex: "#f4e9cf",
			shutterHex: "#2e614e",
			awningHex: "#c24835",
			signBgHex: "#4f2b1c",
			signGlowHex: "#ffe08a",
			roofHex: "#b85432"
		},
		{
			wallHex: "#ce7b59",
			trimHex: "#f0dfc5",
			shutterHex: "#493729",
			awningHex: "#2d7564",
			signBgHex: "#233b35",
			signGlowHex: "#ffd178",
			roofHex: "#a64d30"
		},
		{
			wallHex: "#83a384",
			trimHex: "#f2e8d2",
			shutterHex: "#5c3d26",
			awningHex: "#d18432",
			signBgHex: "#3d2a1d",
			signGlowHex: "#ffe499",
			roofHex: "#b05736"
		},
		{
			wallHex: "#e6d8bc",
			trimHex: "#825d3d",
			shutterHex: "#345e78",
			awningHex: "#36658c",
			signBgHex: "#1f364a",
			signGlowHex: "#ffcf73",
			roofHex: "#ba5a38"
		},
		{
			wallHex: "#c89a6e",
			trimHex: "#f0e2c8",
			shutterHex: "#3c5e4b",
			awningHex: "#a8423f",
			signBgHex: "#472520",
			signGlowHex: "#ffda85",
			roofHex: "#9c4c30"
		}
	];
	return [
		{
			wallHex: "#cfb67e",
			trimHex: "#e8dcc0",
			shutterHex: "#2f5444",
			awningHex: "#8f4736",
			signBgHex: "#3b281c",
			signGlowHex: "#ffc670",
			roofHex: "#9c4e32"
		},
		{
			wallHex: "#bc7d5d",
			trimHex: "#e4d5ba",
			shutterHex: "#3a4954",
			awningHex: "#3d6356",
			signBgHex: "#2b2421",
			signGlowHex: "#ffbe68",
			roofHex: "#8f472e"
		},
		{
			wallHex: "#859880",
			trimHex: "#e6ddc7",
			shutterHex: "#523825",
			awningHex: "#9e6c36",
			signBgHex: "#34261c",
			signGlowHex: "#ffd182",
			roofHex: "#995035"
		},
		{
			wallHex: "#d8ccb2",
			trimHex: "#7d634a",
			shutterHex: "#325247",
			awningHex: "#4b5f73",
			signBgHex: "#2c231e",
			signGlowHex: "#ffc46e",
			roofHex: "#a35234"
		}
	];
}
/**
* Splits a wall `[ -span/2, +span/2 ] × [ 0, wallH ]` cleanly around all openings,
* and further subdivides into `<= 2.15m` horizontal bays and dado/upper vertical bands
* so no single flat mesh ever dominates the viewport (Gate B-G2).
*/
function buildWallSegments(spanM, wallH, wainscotH, openings) {
	const halfSpan = spanM * .5;
	const sorted = [...openings].sort((a, b) => a.offsetM - b.offsetM);
	const uCuts = /* @__PURE__ */ new Set([-halfSpan, halfSpan]);
	for (const op of sorted) {
		uCuts.add(Math.max(-halfSpan, op.offsetM - op.widthM * .5));
		uCuts.add(Math.min(halfSpan, op.offsetM + op.widthM * .5));
	}
	const uVals = Array.from(uCuts).sort((a, b) => a - b);
	const rawRects = [];
	for (let i = 0; i < uVals.length - 1; i++) {
		const u0 = uVals[i];
		const u1 = uVals[i + 1];
		if (u1 - u0 < .04) continue;
		const midU = (u0 + u1) * .5;
		const hitOp = sorted.find((op) => midU >= op.offsetM - op.widthM * .5 && midU <= op.offsetM + op.widthM * .5);
		const pushYBand = (y0, y1) => {
			if (y1 - y0 < .04) return;
			if (wainscotH > .08 && y0 < wainscotH && y1 > wainscotH) {
				rawRects.push({
					u0,
					u1,
					y0,
					y1: wainscotH,
					isWainscot: true
				});
				rawRects.push({
					u0,
					u1,
					y0: wainscotH,
					y1,
					isWainscot: false
				});
			} else rawRects.push({
				u0,
				u1,
				y0,
				y1,
				isWainscot: wainscotH > .08 && y1 <= wainscotH + .02
			});
		};
		if (!hitOp) pushYBand(0, wallH);
		else {
			if (hitOp.sillM > .04) pushYBand(0, hitOp.sillM);
			const headY = hitOp.sillM + hitOp.heightM;
			if (headY < wallH - .04) pushYBand(headY, wallH);
		}
	}
	const out = [];
	for (const r of rawRects) {
		const w = r.u1 - r.u0;
		const cols = Math.max(1, Math.ceil(w / 2.15));
		const step = w / cols;
		for (let c = 0; c < cols; c++) out.push({
			u0: r.u0 + c * step,
			u1: r.u0 + (c + 1) * step,
			y0: r.y0,
			y1: r.y1,
			isWainscot: r.isWainscot
		});
	}
	return out;
}
function getWallPlacement(side, hw, hd, thickness) {
	const halfT = thickness * .5;
	switch (side) {
		case "north": return {
			pos: [
				0,
				0,
				-hd - halfT
			],
			rotY: 0,
			span: hw * 2,
			outwardDir: [0, -1]
		};
		case "south": return {
			pos: [
				0,
				0,
				hd + halfT
			],
			rotY: Math.PI,
			span: hw * 2,
			outwardDir: [0, 1]
		};
		case "west": return {
			pos: [
				-hw - halfT,
				0,
				0
			],
			rotY: Math.PI * .5,
			span: hd * 2,
			outwardDir: [-1, 0]
		};
		case "east": return {
			pos: [
				hw + halfT,
				0,
				0
			],
			rotY: -Math.PI * .5,
			span: hd * 2,
			outwardDir: [1, 0]
		};
	}
}
/**
* Adds a seamless exterior transition veranda / sidewalk / garden terrace right outside interior rooms
* with tiled eaves, balustrade posts, and flowering window planters.
*/
function buildSeamlessExteriorApron(spec, pal, seed, receiveShadow) {
	const apron = new Group();
	apron.name = "seamless_exterior_apron";
	const porchGroups = /* @__PURE__ */ new Map();
	const { w, d } = spec.dimsReal;
	const hw = w * .5;
	const hd = d * .5;
	const margin = 6.2;
	const apronTexKind = spec.exterior.biome === "city_skyline" ? "stone_courtyard" : spec.exterior.biome === "campus" ? "classroom_tile" : spec.exterior.biome === "forest" ? "dirt_cobble" : "brick_tile_030m";
	const tex = getCrispSceneTexture(apronTexKind, pal.apronHex, seed + 141);
	const apronMat = createStyleToonMaterial({
		color: pal.apronHex,
		map: tex,
		layer: "back"
	});
	const woodMat = createStyleToonMaterial({
		color: pal.woodHex,
		layer: "back"
	});
	const curbMat = createStyleToonMaterial({
		color: pal.stoneHex,
		layer: "back"
	});
	const tileTex = getCrispSceneTexture("roof_tiles_vn", pal.tileHex, seed + 149);
	const tileMat = createStyleToonMaterial({
		color: pal.tileHex,
		map: tileTex,
		layer: "back"
	});
	const terracottaMat = createStyleToonMaterial({
		color: "#b85c3c",
		layer: "back"
	});
	const greenA = createStyleToonMaterial({
		color: "#467841",
		layer: "back"
	});
	const greenB = createStyleToonMaterial({
		color: "#61914e",
		layer: "back"
	});
	const bloomCoral = createStyleToonMaterial({
		color: "#df6055",
		layer: "mid"
	});
	const bloomGold = createStyleToonMaterial({
		color: "#ebb646",
		layer: "mid"
	});
	const strips = [
		{
			x: 0,
			z: -hd - margin * .5,
			sw: w + margin * 2,
			sd: margin,
			name: "apron_n"
		},
		{
			x: 0,
			z: hd + margin * .5,
			sw: w + margin * 2,
			sd: margin,
			name: "apron_s"
		},
		{
			x: -hw - margin * .5,
			z: 0,
			sw: margin,
			sd: d,
			name: "apron_w"
		},
		{
			x: hw + margin * .5,
			z: 0,
			sw: margin,
			sd: d,
			name: "apron_e"
		}
	];
	for (const s of strips) {
		const geo = new PlaneGeometry(s.sw, s.sd);
		applyWorldMeterPlaneUVs(geo, s.sw, s.sd, TEXTURE_CYCLE_METERS[apronTexKind]);
		const mesh = new Mesh(geo, apronMat);
		mesh.rotation.x = -Math.PI * .5;
		mesh.position.set(s.x, -.015, s.z);
		mesh.receiveShadow = receiveShadow;
		mesh.name = s.name;
		mesh.userData = { nonColliding: true };
		apron.add(mesh);
	}
	const batch = new SceneGeometryBatcher();
	const outerW = hw + margin;
	const outerD = hd + margin;
	batch.add(curbMat, new BoxGeometry(outerW * 2, .14, .26), { pos: [
		0,
		.06,
		-outerD
	] });
	batch.add(curbMat, new BoxGeometry(outerW * 2, .14, .26), { pos: [
		0,
		.06,
		outerD
	] });
	batch.add(curbMat, new BoxGeometry(.26, .14, outerD * 2), { pos: [
		-outerW,
		.06,
		0
	] });
	batch.add(curbMat, new BoxGeometry(.26, .14, outerD * 2), { pos: [
		outerW,
		.06,
		0
	] });
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
		batch.add(curbMat, new BoxGeometry(.36, .42, .36), { pos: [
			sx * outerW,
			.21,
			sz * outerD
		] });
		batch.add(terracottaMat, new CylinderGeometry(.24, .18, .34, 8), { pos: [
			sx * (outerW - .6),
			.17,
			sz * (outerD - .6)
		] });
		batch.add(greenA, new DodecahedronGeometry(.34, 0), { pos: [
			sx * (outerW - .6),
			.52,
			sz * (outerD - .6)
		] });
	}
	if (spec.exterior.biome === "village" || spec.exterior.biome === "campus" || spec.exterior.biome === "temple_hills") {
		const postDist = 1.65;
		const postH = Math.min(spec.dimsReal.h, 3.1);
		for (const sz of [-1, 1]) {
			const sideId = sz < 0 ? "north" : "south";
			const porchGroup = new Group();
			porchGroup.name = `porch_${sideId}`;
			const porchBatch = new SceneGeometryBatcher();
			for (const px of [
				-(hw + .35),
				0,
				hw + .35
			]) {
				porchBatch.add(curbMat, new CylinderGeometry(.13, .15, .2, 8), { pos: [
					px,
					.1,
					sz * (hd + postDist)
				] });
				porchBatch.add(woodMat, new CylinderGeometry(.075, .09, postH, 8), { pos: [
					px,
					postH * .5,
					sz * (hd + postDist)
				] });
				porchBatch.add(woodMat, new BoxGeometry(.1, .11, 1.8299999999999998), { pos: [
					px,
					postH - .12,
					sz * (hd + postDist * .5)
				] });
			}
			porchBatch.add(woodMat, new BoxGeometry((hw + .45) * 2, .13, .13), { pos: [
				0,
				postH - .08,
				sz * (hd + postDist)
			] });
			porchBatch.add(tileMat, new BoxGeometry((hw + .72) * 2, .1, 2.2), {
				pos: [
					0,
					postH + .14,
					sz * (hd + postDist * .54)
				],
				rot: [
					sz * .24,
					0,
					0
				]
			});
			porchBatch.flushToGroup(porchGroup, {
				namePrefix: `porch_${sideId}_part`,
				userData: {
					nonColliding: true,
					wallId: sideId
				},
				castShadow: false,
				receiveShadow
			});
			porchGroups.set(sideId, porchGroup);
			apron.add(porchGroup);
		}
	}
	for (let oIdx = 0; oIdx < spec.shell.openings.length; oIdx++) {
		const op = spec.shell.openings[oIdx];
		if (op.leadsTo !== "exterior" || op.kind !== "window") continue;
		const distOut = 1.65;
		let px = 0;
		let pz = 0;
		let rotY = 0;
		if (op.wall === "north") {
			px = op.offsetM;
			pz = -hd - distOut;
		} else if (op.wall === "south") {
			px = op.offsetM;
			pz = hd + distOut;
		} else if (op.wall === "west") {
			px = -hw - distOut;
			pz = op.offsetM;
			rotY = Math.PI * .5;
		} else {
			px = hw + distOut;
			pz = op.offsetM;
			rotY = Math.PI * .5;
		}
		const alongX = op.wall === "north" || op.wall === "south";
		batch.add(terracottaMat, new BoxGeometry(op.widthM * 1.15, .44, .56), {
			pos: [
				px,
				.22,
				pz
			],
			rot: [
				0,
				rotY,
				0
			]
		});
		batch.add(curbMat, new BoxGeometry(op.widthM * 1.22, .07, .64), {
			pos: [
				px,
				.45,
				pz
			],
			rot: [
				0,
				rotY,
				0
			]
		});
		for (let k = -1; k <= 1; k++) {
			const ox = alongX ? k * .36 : 0;
			const oz = alongX ? 0 : k * .36;
			batch.add(k === 0 ? greenB : greenA, new DodecahedronGeometry(.32 + (k === 0 ? .07 : 0), 0), { pos: [
				px + ox,
				.66 + (k === 0 ? .08 : 0),
				pz + oz
			] });
			batch.add((oIdx + k) % 2 === 0 ? bloomCoral : bloomGold, new SphereGeometry(.11, 6, 5), { pos: [
				px + ox + .1,
				.88 + (k === 0 ? .06 : 0),
				pz + oz + .08
			] });
		}
	}
	batch.flushToGroup(apron, {
		namePrefix: "apron_detail",
		userData: { nonColliding: true },
		castShadow: false,
		receiveShadow
	});
	return {
		apron,
		porchGroups
	};
}
/**
* Helper to create a UV-tiled box in world meters for textured architectural walls/roofs/awnings.
*/
function makeTexturedBox(w, h, d, cycleM) {
	const geo = new BoxGeometry(w, h, d);
	applyWorldMeterPlaneUVs(geo, Math.max(w, d), Math.max(h, d), cycleM);
	return geo;
}
/**
* Builds rich, genuinely varied exterior architecture (ZERO copy-paste!):
* - Streets / Alleys / Markets: 4 distinct shophouse architectural archetypes with 6 vibrant
*   Vietnamese color palettes, textured plaster/brick/tile/awning fabrics, colonial balconies &
*   iron railings, louvered wooden shutters, framed signage, AC units, rooftop water tanks,
*   sidewalk curbs, road lane dashes, crosswalks, drains, and curb greenery.
* - Village / Temple: 3-bay tiled pavilion with double curved eaves, transom lattices, crimson/gold
*   plaques, carved Tam Quan gate, and courtyard flowering beds.
* - Waterfront: Individually planked timber pier, rope-wrapped pilings, dock lanterns, detailed sampan.
* - Forest: Multi-species pine & broadleaf woodland, wildflowers, mossy rocks & winding stone trail.
*/
function buildExteriorArchitecture(spec, pal, seed, receiveShadow) {
	const g = new Group();
	g.name = `ext_arch_${spec.kind}`;
	const { w, h, d } = spec.dimsReal;
	const hw = w * .5;
	const hd = d * .5;
	const rng = makePrng(seed + spec.id.length * 733);
	const pool = new SceneMaterialPool();
	const solidBatch = new SceneGeometryBatcher();
	const detailBatch = new SceneGeometryBatcher();
	const plasterTex = getCrispSceneTexture("plaster_aged", "#ffffff", seed + 11);
	const brickTex = getCrispSceneTexture("brick_wall_aged", "#ffffff", seed + 23);
	const tileTex = getCrispSceneTexture("roof_tiles_vn", "#ffffff", seed + 37);
	const stoneTex = getCrispSceneTexture("stone_courtyard", "#ffffff", seed + 43);
	const woodTex = getCrispSceneTexture("wood_planks_015m", "#ffffff", seed + 59);
	const awningTex = getCrispSceneTexture("cloth_awning", "#ffffff", seed + 71);
	const woodMat = pool.getToon({
		color: pal.woodHex,
		map: woodTex,
		layer: "back"
	});
	const woodDarkMat = pool.getToon({
		color: "#3b2416",
		layer: "back"
	});
	const tileMat = pool.getToon({
		color: pal.tileHex,
		map: tileTex,
		layer: "back"
	});
	const stoneMat = pool.getToon({
		color: pal.stoneHex,
		map: stoneTex,
		layer: "back"
	});
	const curbLightMat = pool.getToon({
		color: "#c8c2b4",
		layer: "back"
	});
	const curbWarnMat = pool.getToon({
		color: "#d4a644",
		layer: "back"
	});
	const ironDarkMat = pool.getToon({
		color: "#2b3038",
		layer: "back"
	});
	const steelMat = pool.getToon({
		color: "#bfc7cf",
		layer: "back"
	});
	const acBoxMat = pool.getToon({
		color: "#dcd8cc",
		layer: "back"
	});
	const glassDarkMat = pool.getToon({
		color: "#263847",
		layer: "back"
	});
	const accentMat = pool.getToon({
		color: pal.accentHex,
		layer: "mid"
	});
	const warmGlowMat = pool.getToon({
		color: "#ffe2a6",
		emissive: "#ffbd59",
		emissiveIntensity: .72,
		layer: "mid"
	});
	const warmAmberMat = pool.getToon({
		color: "#ffbe6b",
		emissive: "#ff9638",
		emissiveIntensity: .78,
		layer: "mid"
	});
	const foliageA = pool.getToon({
		color: "#3c6e3b",
		layer: "back"
	});
	const foliageB = pool.getToon({
		color: "#588c49",
		layer: "back"
	});
	const foliageC = pool.getToon({
		color: "#789e4c",
		layer: "back"
	});
	const bougainvilleaMat = pool.getToon({
		color: "#d94d78",
		layer: "mid"
	});
	const terracottaPotMat = pool.getToon({
		color: "#b85b3a",
		layer: "back"
	});
	const roadLineMat = pool.getToon({
		color: "#dfd6b8",
		layer: "back"
	});
	if (spec.id === "tra_da_via_he") {
		// Dedicated, focused Vietnamese sidewalk iced-tea corner ("Quán Trà Đá Vỉa Hè"):
		// Clean tiled sidewalk at y=0, weathered yellow-ochre garden wall with clay-tile coping & old Hanoi house behind,
		// real brick sidewalk tree planter, clean grey stone curb + quiet narrow lane on east — ZERO neon highway clutter.
		const totalLen = d + 6;
		const ochreWallMat = pool.getToon({
			color: "#dfc78e",
			map: plasterTex,
			layer: "back"
		});
		const oldHouseMat = pool.getToon({
			color: "#e6d5ab",
			map: plasterTex,
			layer: "back"
		});
		const oppHouseMat = pool.getToon({
			color: "#d9cbb0",
			map: plasterTex,
			layer: "back"
		});
		const shutterGreenMat = pool.getToon({
			color: "#2c5b49",
			layer: "back"
		});
		const trimCreamMat = pool.getToon({
			color: "#efe4ca",
			layer: "back"
		});
		const brickPlanterMat = pool.getToon({
			color: "#9f4d35",
			map: brickTex,
			layer: "back"
		});
		const soilMat = pool.getToon({
			color: "#4d3826",
			layer: "back"
		});
		const asphaltTex = getCrispSceneTexture("asphalt_road", "#555b63", seed + 97);
		const quietLaneMat = pool.getToon({
			color: "#575d66",
			map: asphaltTex,
			layer: "back"
		});

		// 1. WEST SIDE (x = -4.58): Timeless weathered yellow-ochre Vietnamese garden wall + clay-tile coping + pilasters
		const wallX = -hw - .08;
		const wallH = 3.15;
		solidBatch.add(ochreWallMat, makeTexturedBox(.34, wallH, totalLen, .95), {
			pos: [wallX - .17, wallH * .5, 0]
		});
		// Stone damp-proof plinth base along bottom of wall (proud by 4cm, zero overlap)
		solidBatch.add(stoneMat, new BoxGeometry(.08, .44, totalLen - .08), {
			pos: [wallX + .03, .225, 0]
		});
		// Sloped terracotta tile coping capping the garden wall
		detailBatch.add(tileMat, makeTexturedBox(.52, .12, totalLen + .04, .55), {
			pos: [wallX - .12, wallH + .06, 0],
			rot: [0, 0, -.18]
		});
		// Evenly spaced plaster wall pilasters breaking up the span naturally
		for (let pz = -10.5; pz <= 10.5; pz += 4.2) {
			solidBatch.add(trimCreamMat, new BoxGeometry(.14, wallH - .42, .26), {
				pos: [wallX + .05, .44 + (wallH - .42) * .5, pz]
			});
		}

		// Subtle old Hanoi 2-story ochre-cream house rising behind the garden wall behind the stall (z ∈ [-5.6, +3.0])
		const houseW = 3.6;
		const houseH = 6.2;
		const houseD = 8.8;
		const houseX = wallX - .36 - houseW * .5;
		solidBatch.add(oldHouseMat, makeTexturedBox(houseW, houseH, houseD, 1.0), {
			pos: [houseX, houseH * .5, -1.2]
		});
		// Pitched terracotta clay-tile gable roof on old house
		detailBatch.add(tileMat, makeTexturedBox(houseW + .42, .18, houseD + .35, .65), {
			pos: [houseX, houseH + .14, -1.2],
			rot: [0, 0, -.16]
		});
		// 2 classic upper-floor green louvered wooden shutter windows (cửa chớp xanh) — calm, authentic, zero neon
		for (const wz of [-3.3, .85]) {
			const winFaceX = wallX - .34;
			solidBatch.add(trimCreamMat, new BoxGeometry(.1, 1.56, 1.24), {
				pos: [winFaceX, 4.45, wz]
			});
			solidBatch.add(shutterGreenMat, new BoxGeometry(.08, 1.38, 1.04), {
				pos: [winFaceX + .05, 4.45, wz]
			});
			detailBatch.add(trimCreamMat, new BoxGeometry(.18, .1, 1.36), {
				pos: [winFaceX + .06, 3.66, wz]
			});
		}
		// Subtle green foliage + soft bougainvillea peeking gently over the garden wall at north & south ends
		for (const [bz, hasBloom] of [[-7.2, true], [5.8, false]]) {
			detailBatch.add(foliageA, new DodecahedronGeometry(.82, 0), { pos: [wallX - .1, wallH + .55, bz] });
			detailBatch.add(foliageB, new DodecahedronGeometry(.62, 0), { pos: [wallX + .15, wallH + .28, bz + .65] });
			if (hasBloom) {
				detailBatch.add(bougainvilleaMat, new SphereGeometry(.26, 7, 5), { pos: [wallX + .24, wallH + .22, bz - .2] });
				detailBatch.add(bougainvilleaMat, new SphereGeometry(.2, 7, 5), { pos: [wallX + .3, wallH + .45, bz + .42] });
			}
		}

		// 2. SIDEWALK BRICK TREE PLANTER around tra_da_shade_tree at [2.05, 0, -4.9]
		const planterX = 2.05;
		const planterZ = -4.9;
		solidBatch.add(brickPlanterMat, makeTexturedBox(.98, .18, .98, .35), {
			pos: [planterX, .09, planterZ]
		});
		solidBatch.add(soilMat, new BoxGeometry(.82, .05, .82), {
			pos: [planterX, .17, planterZ]
		});

		// 3. EAST SIDEWALK EDGE (x = +2.88): Clean grey stone curbstones + quiet neighborhood asphalt lane (NO zebra crosswalks!)
		const curbX = 2.9;
		const curbCount = Math.floor(totalLen / 1.45);
		const curbStep = totalLen / curbCount;
		for (let c = 0; c < curbCount; c++) {
			const cz = -totalLen * .5 + (c + .5) * curbStep;
			const cMat = c % 2 === 0 ? curbLightMat : stoneMat;
			detailBatch.add(cMat, new BoxGeometry(.14, .095, curbStep - .04), {
				pos: [curbX, .052, cz]
			});
		}
		// Quiet narrow asphalt lane right outside the curb (x ∈ [2.98, 9.2])
		solidBatch.add(quietLaneMat, makeTexturedBox(6.2, .024, totalLen, .85), {
			pos: [6.08, .014, 0]
		});

		// 4. ACROSS THE QUIET LANE (x = +9.1): Understated cream-ochre neighborhood wall & 2 calm low-rise houses (provides depth with zero noise)
		const oppWallX = 9.1;
		solidBatch.add(oppHouseMat, makeTexturedBox(.32, 2.75, totalLen, .95), {
			pos: [oppWallX, 1.375, 0]
		});
		detailBatch.add(tileMat, makeTexturedBox(.46, .1, totalLen, .55), {
			pos: [oppWallX - .06, 2.8, 0],
			rot: [0, 0, .16]
		});
		for (const hz of [-5.8, 2.2]) {
			const ohH = hz < 0 ? 5.6 : 5.1;
			solidBatch.add(hz < 0 ? oppHouseMat : oldHouseMat, makeTexturedBox(3.4, ohH, 6.2, 1.0), {
				pos: [oppWallX + 1.86, ohH * .5, hz]
			});
			detailBatch.add(tileMat, makeTexturedBox(3.7, .16, 6.4, .65), {
				pos: [oppWallX + 1.82, ohH + .12, hz],
				rot: [0, 0, .16]
			});
			for (const oz of [hz - 1.5, hz + 1.5]) {
				solidBatch.add(shutterGreenMat, new BoxGeometry(.08, 1.25, .92), {
					pos: [oppWallX + .12, 3.9, oz]
				});
			}
		}

		// 5. Single understated vintage dark-iron sidewalk lamp post at far curb edge (z = +5.6)
		const lampX = 2.66;
		const lampZ = 5.6;
		detailBatch.add(ironDarkMat, new CylinderGeometry(.055, .08, 3.85, 8), { pos: [lampX, 1.925, lampZ] });
		detailBatch.add(ironDarkMat, new BoxGeometry(.52, .05, .05), { pos: [lampX - .24, 3.82, lampZ] });
		detailBatch.add(warmGlowMat, new SphereGeometry(.13, 8, 7), { pos: [lampX - .46, 3.74, lampZ] });
	} else if (spec.kind === "alley" || spec.kind === "street" || spec.kind === "market") {
		const styles = getShophouseStyles(spec.kind);
		const sidewalkW = spec.kind === "alley" ? .75 : 1.75;
		const totalLen = d + 8;
		const swTex = getCrispSceneTexture(spec.kind === "street" ? "terrazzo_tile" : "stone_courtyard", spec.kind === "street" ? "#9e9b94" : "#968b7c", seed + 83);
		const swMat = pool.getToon({
			color: spec.kind === "street" ? "#9e9b94" : "#968b7c",
			map: swTex,
			layer: "back"
		});
		for (const side of [-1, 1]) {
			const curbCount = Math.floor(totalLen / 1.4);
			const curbStep = totalLen / curbCount;
			const curbEdgeX = side * (hw - .06);
			// Curb stones sit strictly in [hw - 0.13, hw + 0.01] and Y ∈ [0.005, 0.155] (zero floor/sidewalk overlap)
			for (let c = 0; c < curbCount; c++) {
				const cz = -totalLen * .5 + (c + .5) * curbStep;
				const cMat = spec.kind === "street" && c % 2 === 0 ? curbWarnMat : c % 2 === 0 ? curbLightMat : ironDarkMat;
				detailBatch.add(cMat, new BoxGeometry(.14, .15, curbStep - .04), { pos: [
					curbEdgeX,
					.08,
					cz
				] });
				if (c % 5 === 2) detailBatch.add(ironDarkMat, new BoxGeometry(.32, .036, .58), { pos: [
					curbEdgeX - side * .26,
					.022,
					cz
				] });
			}
			// Sidewalk starts strictly behind the curb outer face (hw + 0.012) at Y ∈ [0.005, 0.135]
			const swCenterX = side * (hw + .012 + sidewalkW * .5);
			solidBatch.add(swMat, makeTexturedBox(sidewalkW, .13, totalLen, .6), { pos: [
				swCenterX,
				.07,
				0
			] });
		}
		if (spec.kind === "street") {
			const dashCount = Math.floor(totalLen / 2.8);
			for (let i = 0; i < dashCount; i++) {
				const dz = -totalLen * .5 + (i + .5) * 2.8;
				if (Math.abs(dz) > hd - 1.8) continue;
				detailBatch.add(roadLineMat, new BoxGeometry(.14, .015, 1.35), { pos: [
					0,
					.008,
					dz
				] });
			}
			for (const endZ of [-hd + .8, hd - .8]) for (let bar = -3; bar <= 3; bar++) detailBatch.add(roadLineMat, new BoxGeometry(.46, .015, 1.8), { pos: [
				bar * .92,
				.008,
				endZ
			] });
		}
		for (const side of [-1, 1]) {
			let cursorZ = -totalLen * .5;
			let bIdx = 0;
			while (cursorZ < totalLen * .5 - 1.2) {
				let lotW = (spec.kind === "alley" ? 2.75 : 3.35) + (rng() - .35) * 1.45;
				const remain = totalLen * .5 - cursorZ;
				if (remain < lotW + 1.8) lotW = remain;
				const bz = cursorZ + lotW * .5;
				cursorZ += lotW;
				bIdx++;
				if (bIdx === 5 && side === 1 && spec.kind !== "alley") continue;
				const style = styles[(bIdx * 2 + (side > 0 ? 3 : 0) + Math.floor(rng() * 2)) % styles.length];
				const archType = (bIdx + (side > 0 ? 2 : 0)) % 4;
				const bldgH = spec.kind === "street" ? h + 1 + rng() * 3.8 + (archType === 2 ? 1.4 : 0) : spec.kind === "market" ? h + .5 + rng() * 2.1 : h + .4 + rng() * 2.4;
				const bldgD = 3.2 + bIdx % 3 * .55;
				const recess = (archType === 3 ? .22 : 0) + (bIdx % 2 === 0 ? .08 : 0);
				const faceX = side * (hw + sidewalkW - .12 + recess);
				const bx = faceX + side * (bldgD * .5);
				const wallMat = pool.getToon({
					color: style.wallHex,
					map: archType === 1 && bIdx % 2 === 0 ? brickTex : plasterTex,
					layer: "back"
				});
				const trimMat = pool.getToon({
					color: style.trimHex,
					layer: "back"
				});
				const shutterMat = pool.getToon({
					color: style.shutterHex,
					layer: "back"
				});
				const awningMat = pool.getToon({
					color: style.awningHex,
					map: awningTex,
					layer: "mid"
				});
				const roofMat = pool.getToon({
					color: style.roofHex,
					map: tileTex,
					layer: "back"
				});
				const signFrameMat = pool.getToon({
					color: style.signBgHex,
					layer: "mid"
				});
				const signGlowMat = pool.getToon({
					color: style.signGlowHex,
					emissive: style.signGlowHex,
					emissiveIntensity: spec.kind === "street" ? .85 : .48,
					layer: "mid"
				});
				solidBatch.add(wallMat, makeTexturedBox(bldgD, bldgH, lotW - .08, .9), { pos: [
					bx,
					bldgH * .5,
					bz
				] });
				// Stone base plinth: front face at faceX - side*0.09, Y ∈ [0.01, 0.49] (cleanly behind shopfront layers)
				solidBatch.add(stoneMat, new BoxGeometry(.1, .48, lotW - .12), { pos: [
					faceX - side * .04,
					.25,
					bz
				] });
				// Corner pilasters: front face at faceX - side*0.20, resting on sidewalk top (y = 0.135), spaced inside lotW
				const pilasterH = Math.min(bldgH, 3.2) - .135;
				const pilasterZ = Math.max(.2, lotW * .5 - .13);
				for (const pzOff of [-pilasterZ, pilasterZ]) solidBatch.add(trimMat, new BoxGeometry(.22, pilasterH, .22), { pos: [
					faceX - side * .09,
					.135 + pilasterH * .5,
					bz + pzOff
				] });
				const shopW = lotW * .68;
				// Dark wood shopfront frame: front face at faceX - side*0.13 (4cm proud of stone plinth), resting on sidewalk
				solidBatch.add(woodDarkMat, new BoxGeometry(.14, 2.35, shopW + .14), { pos: [
					faceX - side * .06,
					1.31,
					bz
				] });
				if (bIdx % 3 !== 2) {
					// Shopfront warm glass: front face at faceX - side*0.16 (3cm proud of frame) & Y ∈ [0.54, 2.32] (above plinth!)
					solidBatch.add(bIdx % 2 === 0 ? warmGlowMat : warmAmberMat, new BoxGeometry(.06, 1.78, shopW - .14), { pos: [
						faceX - side * .13,
						1.43,
						bz
					] });
					// Transom & vertical mullion: front face at faceX - side*0.19 (3cm proud of glass)
					detailBatch.add(woodDarkMat, new BoxGeometry(.05, .07, shopW - .08), { pos: [
						faceX - side * .165,
						1.92,
						bz
					] });
					detailBatch.add(woodDarkMat, new BoxGeometry(.05, 1.78, .07), { pos: [
						faceX - side * .165,
						1.43,
						bz
					] });
				} else {
					// Closed shutter: front face at faceX - side*0.165 (3.5cm proud of frame, 7.5cm proud of stone plinth)
					solidBatch.add(shutterMat, new BoxGeometry(.07, 2.2, shopW - .08), { pos: [
						faceX - side * .13,
						1.24,
						bz
					] });
					detailBatch.add(trimMat, new BoxGeometry(.1, .32, shopW + .06), { pos: [
						faceX - side * .14,
						2.42,
						bz
					] });
				}
				const awningY = 2.78 + bIdx % 2 * .08;
				const awningOut = spec.kind === "alley" ? .72 : 1.18;
				if (archType === 0 || archType === 1) {
					detailBatch.add(awningMat, makeTexturedBox(awningOut, .09, lotW - .22, .64), {
						pos: [
							faceX - side * (awningOut * .48),
							awningY,
							bz
						],
						rot: [
							0,
							0,
							side * .28
						]
					});
					detailBatch.add(awningMat, new BoxGeometry(.05, .22, lotW - .22), { pos: [
						faceX - side * (awningOut * .94),
						awningY - .22,
						bz
					] });
					for (const brOff of [-lotW * .38, lotW * .38]) detailBatch.add(ironDarkMat, new BoxGeometry(awningOut * .8, .04, .04), {
						pos: [
							faceX - side * (awningOut * .42),
							awningY - .22,
							bz + brOff
						],
						rot: [
							0,
							0,
							-side * .45
						]
					});
				} else if (archType === 2) {
					detailBatch.add(trimMat, new BoxGeometry(.85, .16, lotW - .14), { pos: [
						faceX - side * .4,
						awningY + .14,
						bz
					] });
					detailBatch.add(signFrameMat, new BoxGeometry(.18, .62, lotW * .78), { pos: [
						faceX - side * .84,
						awningY + .34,
						bz
					] });
					detailBatch.add(signGlowMat, new BoxGeometry(.06, .46, lotW * .7), { pos: [
						faceX - side * .92,
						awningY + .34,
						bz
					] });
					detailBatch.add(signFrameMat, new BoxGeometry(.04, .09, lotW * .48), { pos: [
						faceX - side * .96,
						awningY + .4,
						bz - .15
					] });
					detailBatch.add(signFrameMat, new BoxGeometry(.04, .07, lotW * .32), { pos: [
						faceX - side * .96,
						awningY + .25,
						bz + .22
					] });
				} else detailBatch.add(roofMat, makeTexturedBox(.95, .14, lotW - .14, .64), {
					pos: [
						faceX - side * .44,
						awningY + .08,
						bz
					],
					rot: [
						0,
						0,
						side * .34
					]
				});
				const floorCount = bldgH > 6.8 ? 2 : 1;
				for (let fl = 0; fl < floorCount; fl++) {
					const fy = 3.55 + fl * 2.75;
					if (fy + 1.45 > bldgH) break;
					detailBatch.add(trimMat, new BoxGeometry(.16, .14, lotW - .04), { pos: [
						faceX - side * .06,
						fy - .22,
						bz
					] });
					if (archType === 0 && fl === 0) {
						const balcOut = .72;
						const balcW = lotW * .82;
						detailBatch.add(trimMat, new BoxGeometry(balcOut, .14, balcW), { pos: [
							faceX - side * (balcOut * .5),
							fy - .08,
							bz
						] });
						detailBatch.add(ironDarkMat, new BoxGeometry(.05, .06, balcW), { pos: [
							faceX - side * .6599999999999999,
							fy + .78,
							bz
						] });
						for (const endZ of [-balcW * .48, balcW * .48]) detailBatch.add(ironDarkMat, new BoxGeometry(balcOut, .06, .05), { pos: [
							faceX - side * (balcOut * .5),
							fy + .78,
							bz + endZ
						] });
						const barCount = Math.max(5, Math.round(balcW / .32));
						for (let b = 0; b <= barCount; b++) {
							const barZ = bz - balcW * .47 + b / barCount * (balcW * .94);
							detailBatch.add(ironDarkMat, new BoxGeometry(.035, .82, .035), { pos: [
								faceX - side * .6599999999999999,
								fy + .38,
								barZ
							] });
						}
						const doorH = 1.85;
						detailBatch.add(woodDarkMat, new BoxGeometry(.12, doorH, 1.05), { pos: [
							faceX - side * .05,
							fy + doorH * .5,
							bz
						] });
						detailBatch.add(bIdx % 2 === 0 ? warmGlowMat : glassDarkMat, new BoxGeometry(.06, 1.61, .82), { pos: [
							faceX - side * .11,
							fy + doorH * .5,
							bz
						] });
						for (const shSide of [-1, 1]) detailBatch.add(shutterMat, new BoxGeometry(.06, 1.77, .42), { pos: [
							faceX - side * .12,
							fy + doorH * .5,
							bz + shSide * .76
						] });
						detailBatch.add(terracottaPotMat, new BoxGeometry(.26, .24, .85), { pos: [
							faceX - side * .5,
							fy + .12,
							bz + balcW * .26
						] });
						detailBatch.add(foliageB, new DodecahedronGeometry(.28, 0), { pos: [
							faceX - side * .58,
							fy + .42,
							bz + balcW * .26
						] });
						detailBatch.add(bougainvilleaMat, new SphereGeometry(.15, 6, 5), { pos: [
							faceX - side * .74,
							fy + .54,
							bz + balcW * .22
						] });
					} else if (archType === 2) {
						const winW = lotW * .68;
						const winY = fy + .92;
						detailBatch.add(trimMat, new BoxGeometry(.38, .1, winW + .24), { pos: [
							faceX - side * .18,
							winY + .62,
							bz
						] });
						detailBatch.add(trimMat, new BoxGeometry(.38, .1, winW + .24), { pos: [
							faceX - side * .18,
							winY - .62,
							bz
						] });
						detailBatch.add(fl === 0 && bIdx % 2 === 0 ? warmGlowMat : glassDarkMat, new BoxGeometry(.08, 1.12, winW), { pos: [
							faceX - side * .06,
							winY,
							bz
						] });
						const finCount = 4;
						for (let fn = 0; fn <= finCount; fn++) {
							const fz = bz - winW * .5 + fn / finCount * winW;
							detailBatch.add(trimMat, new BoxGeometry(.34, 1.24, .07), { pos: [
								faceX - side * .16,
								winY,
								fz
							] });
						}
					} else {
						const offsets = lotW > 3.6 ? [-lotW * .22, lotW * .22] : [0];
						for (let wi = 0; wi < offsets.length; wi++) {
							const wz = bz + offsets[wi];
							const winW = offsets.length === 1 ? 1.25 : .82;
							const winH = 1.28;
							const wy = fy + .92;
							detailBatch.add(trimMat, new BoxGeometry(.24, .11, winW + .34), { pos: [
								faceX - side * .1,
								wy + winH * .5 + .06,
								wz
							] });
							detailBatch.add(trimMat, new BoxGeometry(.22, .09, winW + .26), { pos: [
								faceX - side * .09,
								wy - winH * .5 - .05,
								wz
							] });
							detailBatch.add(woodDarkMat, new BoxGeometry(.1, winH, winW), { pos: [
								faceX - side * .04,
								wy,
								wz
							] });
							const isLit = (bIdx + fl + wi) % 3 !== 1;
							detailBatch.add(isLit ? warmGlowMat : glassDarkMat, new BoxGeometry(.06, 1.1, winW - .18), { pos: [
								faceX - side * .095,
								wy,
								wz
							] });
							for (const sh of [-1, 1]) detailBatch.add(shutterMat, new BoxGeometry(.06, 1.24, .28), { pos: [
								faceX - side * .095,
								wy,
								wz + sh * (winW * .5 + .16)
							] });
						}
					}
					if ((bIdx + fl) % 3 === 1 && fl === 0 && archType !== 2) {
						detailBatch.add(acBoxMat, new BoxGeometry(.32, .48, .64), { pos: [
							faceX - side * .18,
							fy + .35,
							bz + lotW * .36
						] });
						detailBatch.add(ironDarkMat, new CylinderGeometry(.16, .16, .05, 10), {
							pos: [
								faceX - side * .35,
								fy + .35,
								bz + lotW * .36 + .08
							],
							rot: [
								0,
								0,
								Math.PI * .5
							]
						});
					}
				}
				if (archType === 1) {
					detailBatch.add(roofMat, makeTexturedBox(bldgD * .62, .22, lotW + .06, .64), {
						pos: [
							bx - side * (bldgD * .22),
							bldgH + .42,
							bz
						],
						rot: [
							0,
							0,
							side * .36
						]
					});
					detailBatch.add(roofMat, makeTexturedBox(bldgD * .62, .22, lotW + .06, .64), {
						pos: [
							bx + side * (bldgD * .22),
							bldgH + .42,
							bz
						],
						rot: [
							0,
							0,
							-side * .36
						]
					});
					detailBatch.add(trimMat, new BoxGeometry(.24, .24, lotW + .12), { pos: [
						bx,
						bldgH + .92,
						bz
					] });
				} else {
					detailBatch.add(trimMat, new BoxGeometry(.32, .55, lotW - .04), { pos: [
						faceX + side * .12,
						bldgH + .27,
						bz
					] });
					detailBatch.add(wallMat, new BoxGeometry(.22, .32, lotW * .55), { pos: [
						faceX + side * .12,
						bldgH + .68,
						bz
					] });
					detailBatch.add(trimMat, new BoxGeometry(.38, .1, lotW + .04), { pos: [
						faceX + side * .1,
						bldgH + .54,
						bz
					] });
					if (archType === 2) {
						detailBatch.add(ironDarkMat, new BoxGeometry(.85, .45, .85), { pos: [
							bx,
							bldgH + .22,
							bz - .35
						] });
						detailBatch.add(steelMat, new CylinderGeometry(.46, .46, 1.15, 10), {
							pos: [
								bx,
								bldgH + .95,
								bz - .35
							],
							rot: [
								Math.PI * .5,
								0,
								0
							]
						});
					} else if (archType === 3) {
						for (let p = -1; p <= 1; p++) detailBatch.add(woodDarkMat, new BoxGeometry(.1, 1.1, .1), { pos: [
							faceX + side * .5,
							bldgH + .55,
							bz + p * (lotW * .32)
						] });
						detailBatch.add(woodDarkMat, new BoxGeometry(1.1, .1, lotW * .78), { pos: [
							faceX + side * .55,
							bldgH + 1.12,
							bz
						] });
						detailBatch.add(foliageA, new DodecahedronGeometry(.42, 0), { pos: [
							faceX + side * .32,
							bldgH + .42,
							bz - .4
						] });
						detailBatch.add(bougainvilleaMat, new SphereGeometry(.22, 6, 5), { pos: [
							faceX + side * .18,
							bldgH + .62,
							bz + .3
						] });
					}
				}
				if (spec.kind === "street" && (bIdx % 3 === 1 || bIdx % 4 === 0)) {
					const signH = 1.45 + bIdx % 2 * .55;
					const signY = 3.85 + bIdx % 3 * .45;
					const signX = faceX - side * .88;
					detailBatch.add(ironDarkMat, new BoxGeometry(.88, .06, .06), { pos: [
						faceX - side * .44,
						signY + signH * .35,
						bz + .32
					] });
					detailBatch.add(ironDarkMat, new BoxGeometry(.88, .06, .06), { pos: [
						faceX - side * .44,
						signY - signH * .35,
						bz + .32
					] });
					detailBatch.add(signFrameMat, new BoxGeometry(.56, signH, .18), { pos: [
						signX,
						signY,
						bz + .32
					] });
					detailBatch.add(signGlowMat, new BoxGeometry(.44, signH - .18, .22), { pos: [
						signX,
						signY,
						bz + .32
					] });
					for (let gBar = 0; gBar < 3; gBar++) detailBatch.add(signFrameMat, new BoxGeometry(.3, .12, .25), { pos: [
						signX,
						signY + (gBar - 1) * (signH * .24),
						bz + .32
					] });
				} else if (spec.kind !== "street" && bIdx % 2 === 1) {
					detailBatch.add(ironDarkMat, new CylinderGeometry(.02, .02, .34, 6), { pos: [
						faceX - side * .62,
						awningY - .18,
						bz
					] });
					detailBatch.add(warmAmberMat, new SphereGeometry(.19, 8, 6), { pos: [
						faceX - side * .62,
						awningY - .4,
						bz
					] });
					detailBatch.add(ironDarkMat, new CylinderGeometry(.09, .09, .05, 8), { pos: [
						faceX - side * .62,
						awningY - .59,
						bz
					] });
				}
				if (bIdx % 2 === 0) {
					detailBatch.add(terracottaPotMat, new CylinderGeometry(.22, .17, .34, 8), { pos: [
						faceX - side * .36,
						.305,
						bz - lotW * .38
					] });
					detailBatch.add(bIdx % 4 === 0 ? foliageB : foliageA, new DodecahedronGeometry(.32, 0), { pos: [
						faceX - side * .36,
						.635,
						bz - lotW * .38
					] });
				}
			}
		}
		const wireCount = 4;
		for (let k = 0; k < wireCount; k++) {
			const kz = -hd * .72 + k / 3 * (hd * 1.44);
			const wy = Math.min(h + .55, 4.65) + k % 2 * .25;
			detailBatch.add(ironDarkMat, new BoxGeometry(w + sidewalkW * 1.85, .025, .025), { pos: [
				0,
				wy,
				kz
			] });
			if (spec.kind !== "street" || k % 2 === 1) for (const lx of [
				-w * .26,
				0,
				w * .26
			]) detailBatch.add(Math.abs(lx) < .1 ? warmGlowMat : accentMat, new SphereGeometry(.14, 8, 6), { pos: [
				lx,
				wy - .18,
				kz
			] });
		}
	} else if (spec.id === "rooftop_skyline") {
		const parapetMat = pool.getToon({
			color: "#525c6b",
			map: stoneTex,
			layer: "back"
		});
		const glassRailMat = pool.getToon({
			color: "#93c5fd",
			transparent: true,
			opacity: 0.42,
			layer: "mid"
		});
		const steelMat = pool.getToon({
			color: "#2a323e",
			layer: "mid"
		});
		const towerA = pool.getToon({
			color: "#43536b",
			layer: "back"
		});
		const towerB = pool.getToon({
			color: "#576882",
			layer: "back"
		});
		const warmBulbMat = pool.getToon({
			color: "#ffe49e",
			emissive: "#f59e0b",
			emissiveIntensity: 0.85,
			layer: "mid"
		});
		// Perimeter rooftop concrete curb & sleek glass balustrade around the terrace
		const pW = w * 0.86;
		const pD = d * 0.86;
		const hPW = pW * 0.5;
		const hPD = pD * 0.5;
		for (const sz of [-hPD, hPD]) {
			solidBatch.add(parapetMat, new BoxGeometry(pW + 0.4, 0.42, 0.34), { pos: [0, 0.21, sz] });
			detailBatch.add(glassRailMat, new BoxGeometry(pW, 0.72, 0.05), { pos: [0, 0.78, sz] });
			detailBatch.add(steelMat, new BoxGeometry(pW + 0.2, 0.06, 0.09), { pos: [0, 1.15, sz] });
		}
		for (const sx of [-hPW, hPW]) {
			solidBatch.add(parapetMat, new BoxGeometry(0.34, 0.42, pD), { pos: [sx, 0.21, 0] });
			detailBatch.add(glassRailMat, new BoxGeometry(0.05, 0.72, pD), { pos: [sx, 0.78, 0] });
			detailBatch.add(steelMat, new BoxGeometry(0.09, 0.06, pD), { pos: [sx, 1.15, 0] });
		}
		// Timber rooftop pergola pavilion on west lounge side + warm overhead bistro string lights
		const pergX = -5.6;
		const pergZ = -2.4;
		for (const dx of [-2.4, 2.4]) {
			for (const dz of [-2.2, 2.2]) {
				solidBatch.add(woodDarkMat, new BoxGeometry(0.18, 3.25, 0.18), { pos: [pergX + dx, 1.625, pergZ + dz] });
			}
		}
		for (let sl = -2.2; sl <= 2.2; sl += 0.55) {
			detailBatch.add(woodDarkMat, new BoxGeometry(5.1, 0.11, 0.10), { pos: [pergX, 3.25, pergZ + sl] });
		}
		for (let b = -4.5; b <= 4.5; b += 1.5) {
			detailBatch.add(warmBulbMat, new SphereGeometry(0.11, 8, 6), { pos: [b, 3.35, -4.2] });
			detailBatch.add(warmBulbMat, new SphereGeometry(0.11, 8, 6), { pos: [b, 3.35, 3.8] });
		}
		// Rooftop stairwell / bar penthouse bulkhead on east-north corner
		solidBatch.add(parapetMat, new BoxGeometry(3.8, 3.4, 3.2), { pos: [7.6, 1.7, -7.2] });
		detailBatch.add(steelMat, new BoxGeometry(4.1, 0.22, 3.5), { pos: [7.6, 3.45, -7.2] });
		// Neighboring mid-distance skyline glass skyscrapers outside parapet
		const skylineSpecs = [
			[-17, -18, 5.2, 16, 5.2],
			[-8, -22, 6.0, 21, 5.5],
			[4, -24, 6.4, 24, 6.0],
			[15, -19, 5.5, 18, 5.2],
			[-20, -4, 5.0, 14, 5.5],
			[20, -2, 5.4, 17, 5.8],
			[-15, 18, 5.8, 15, 5.2],
			[14, 19, 5.6, 19, 5.6]
		];
		skylineSpecs.forEach(([tx, tz, tw, th, td], idx) => {
			detailBatch.add(idx % 2 === 0 ? towerA : towerB, new BoxGeometry(tw, th, td), { pos: [tx, th * 0.5 - 3.0, tz] });
			detailBatch.add(warmBulbMat, new BoxGeometry(tw * 0.72, 0.32, td * 1.01), { pos: [tx, th - 4.2, tz] });
		});
	} else if (spec.kind === "yard" || spec.kind === "temple") {
		const houseW = Math.min(w * .74, 14.6);
		const houseD = 5;
		const houseH = spec.kind === "temple" ? 4.5 : 3.65;
		const backZ = -hd + 1.9;
		const wallMat = pool.getToon({
			color: pal.wallHex,
			map: plasterTex,
			layer: "back"
		});
		const lacquerRedMat = pool.getToon({
			color: "#9c2c24",
			layer: "mid"
		});
		const goldMat = pool.getToon({
			color: "#e6b447",
			layer: "mid"
		});
		solidBatch.add(stoneMat, makeTexturedBox(houseW + 1.6, .4, 7, .84), { pos: [
			0,
			.2,
			backZ
		] });
		for (let st = 0; st < 3; st++) solidBatch.add(stoneMat, new BoxGeometry(3.6 + st * .34, .13, .44), { pos: [
			0,
			.33 - st * .115,
			backZ + houseD * .5 + 1.15 + st * .4
		] });
		for (const sx of [-1, 1]) detailBatch.add(stoneMat, new BoxGeometry(.28, .56, 1.45), { pos: [
			sx * 2.1,
			.28,
			backZ + houseD * .5 + 1.55
		] });
		solidBatch.add(wallMat, makeTexturedBox(houseW, houseH, 3.8, .9), { pos: [
			0,
			.4 + houseH * .5,
			backZ - .6
		] });
		for (const dx of [
			-houseW * .29,
			0,
			houseW * .29
		]) {
			const doorZ = backZ + houseD * .5 - 1.15;
			solidBatch.add(woodDarkMat, new BoxGeometry(1.95, 2.55, .24), { pos: [
				dx,
				.4 + 1.28,
				doorZ
			] });
			solidBatch.add(warmGlowMat, new BoxGeometry(1.52, 2.05, .1), { pos: [
				dx,
				1.62,
				doorZ + .08
			] });
			detailBatch.add(woodDarkMat, new BoxGeometry(1.54, .07, .14), { pos: [
				dx,
				2.25,
				doorZ + .11
			] });
			detailBatch.add(woodDarkMat, new BoxGeometry(.08, 2.05, .14), { pos: [
				dx,
				1.62,
				doorZ + .11
			] });
		}
		detailBatch.add(lacquerRedMat, new BoxGeometry(2.35, .58, .12), { pos: [
			0,
			.4 + houseH - .55,
			backZ + houseD * .5 + .58
		] });
		detailBatch.add(goldMat, new BoxGeometry(2.15, .42, .15), { pos: [
			0,
			.4 + houseH - .55,
			backZ + houseD * .5 + .58
		] });
		detailBatch.add(lacquerRedMat, new BoxGeometry(1.95, .28, .18), { pos: [
			0,
			.4 + houseH - .55,
			backZ + houseD * .5 + .58
		] });
		for (const sx of [-1, 1]) {
			detailBatch.add(lacquerRedMat, new BoxGeometry(.26, 2.1, .1), { pos: [
				sx * 1.48,
				2.15,
				backZ + houseD * .5 + .58
			] });
			detailBatch.add(goldMat, new BoxGeometry(.1, 1.75, .13), { pos: [
				sx * 1.48,
				2.15,
				backZ + houseD * .5 + .58
			] });
		}
		for (let c = 0; c < 6; c++) {
			const cx = -houseW * .45 + c / 5 * houseW * .9;
			const col = createTimberColumn(houseH, spec.kind === "temple" ? "#7d281f" : pal.woodHex, pal.stoneHex, `veranda_col_${c}`);
			col.position.set(cx, .4, backZ + houseD * .5 + .55);
			col.userData = { nonColliding: true };
			g.add(col);
		}
		const roofW = houseW + 2.6;
		const roofD = 7.8;
		solidBatch.add(tileMat, makeTexturedBox(roofW, .26, roofD * .58, .64), {
			pos: [
				0,
				.4 + houseH + .68,
				backZ + roofD * .22
			],
			rot: [
				.32,
				0,
				0
			]
		});
		solidBatch.add(tileMat, makeTexturedBox(roofW, .26, roofD * .58, .64), {
			pos: [
				0,
				.4 + houseH + .68,
				backZ - roofD * .22
			],
			rot: [
				-.32,
				0,
				0
			]
		});
		detailBatch.add(goldMat, new BoxGeometry(roofW + .4, .26, .28), { pos: [
			0,
			.4 + houseH + 1.54,
			backZ
		] });
		if (spec.kind === "temple") {
			solidBatch.add(tileMat, makeTexturedBox(roofW * .66, .24, roofD * .4, .64), {
				pos: [
					0,
					.4 + houseH + 2.28,
					backZ + roofD * .12
				],
				rot: [
					.3,
					0,
					0
				]
			});
			solidBatch.add(tileMat, makeTexturedBox(roofW * .66, .24, roofD * .4, .64), {
				pos: [
					0,
					.4 + houseH + 2.28,
					backZ - roofD * .12
				],
				rot: [
					-.3,
					0,
					0
				]
			});
			detailBatch.add(goldMat, new BoxGeometry(roofW * .68, .24, .24), { pos: [
				0,
				.4 + houseH + 2.84,
				backZ
			] });
			for (const sx of [-1, 1]) for (const sz of [-1, 1]) detailBatch.add(goldMat, new ConeGeometry(.2, .65, 5), {
				pos: [
					sx * (roofW * .5 + .12),
					.4 + houseH + .35,
					backZ + sz * (roofD * .48)
				],
				rot: [
					sz * .35,
					0,
					-sx * .55
				]
			});
		}
		for (const side of [-1, 1]) {
			solidBatch.add(wallMat, makeTexturedBox(.34, 1.38, d * .36, .9), { pos: [
				side * (hw - .18),
				.69,
				-hd * .35
			] });
			solidBatch.add(wallMat, makeTexturedBox(.34, 1.38, d * .36, .9), { pos: [
				side * (hw - .18),
				.69,
				hd * .45
			] });
			detailBatch.add(tileMat, makeTexturedBox(.52, .18, d * .37, .64), { pos: [
				side * (hw - .18),
				1.46,
				-hd * .35
			] });
			detailBatch.add(tileMat, makeTexturedBox(.52, .18, d * .37, .64), { pos: [
				side * (hw - .18),
				1.46,
				hd * .45
			] });
			detailBatch.add(foliageA, new DodecahedronGeometry(.85, 0), { pos: [
				side * (hw - 1.05),
				.72,
				-hd * .02
			] });
			detailBatch.add(bougainvilleaMat, new SphereGeometry(.28, 6, 5), { pos: [
				side * (hw - 1.15),
				1.25,
				-hd * .06
			] });
		}
		for (const sx of [-1, 1]) {
			solidBatch.add(wallMat, makeTexturedBox(.72, 3.25, .72, .9), { pos: [
				sx * 2.2,
				1.62,
				hd - .38
			] });
			detailBatch.add(tileMat, new ConeGeometry(.76, .62, 4), {
				pos: [
					sx * 2.2,
					3.55,
					hd - .38
				],
				rot: [
					0,
					Math.PI * .25,
					0
				]
			});
			solidBatch.add(wallMat, makeTexturedBox(.55, 2.35, .55, .9), { pos: [
				sx * 4.3,
				1.18,
				hd - .38
			] });
			detailBatch.add(tileMat, makeTexturedBox(2.4, .24, .95, .64), { pos: [
				sx * 3.25,
				2.52,
				hd - .38
			] });
		}
		detailBatch.add(tileMat, makeTexturedBox(5.9, .34, 1.28, .64), { pos: [
			0,
			3.38,
			hd - .38
		] });
		detailBatch.add(lacquerRedMat, new BoxGeometry(2.1, .44, .18), { pos: [
			0,
			2.86,
			hd - .38
		] });
	} else if (spec.id === "tropical_island") {
		const sandMat = pool.getToon({
			color: "#e6ca8e",
			layer: "back"
		});
		const lagoonMat = pool.getToon({
			color: "#29b6c7",
			layer: "back"
		});
		const palmTrunkMat = pool.getToon({
			color: "#825b38",
			map: woodTex,
			layer: "back"
		});
		const palmLeafMatA = pool.getToon({
			color: "#2b8a3e",
			layer: "back"
		});
		const palmLeafMatB = pool.getToon({
			color: "#40a84c",
			layer: "back"
		});
		const coconutMat = pool.getToon({
			color: "#5c3a1e",
			layer: "mid"
		});
		solidBatch.add(lagoonMat, new CylinderGeometry(18.5, 20.5, .08, 28), { pos: [
			0,
			-.02,
			0
		] });
		solidBatch.add(sandMat, new CylinderGeometry(13.2, 15.2, .22, 24), { pos: [
			0,
			-.08,
			.5
		] });
		const jettyW = 3.8;
		const jettyLen = 8.4;
		for (let i = 0; i < 16; i++) {
			const pz = -5.6 - i * (jettyLen / 16);
			solidBatch.add(woodMat, new BoxGeometry(jettyW, .11, .44), { pos: [
				0,
				.14,
				pz
			] });
		}
		for (let p = 0; p < 4; p++) {
			const pz = -6 - p * 2.5;
			for (const sx of [-1, 1]) {
				solidBatch.add(woodDarkMat, new CylinderGeometry(.11, .13, 1.45, 8), { pos: [
					sx * (jettyW * .46),
					.18,
					pz
				] });
				if (p === 0 || p === 3) detailBatch.add(warmAmberMat, new SphereGeometry(.14, 8, 6), { pos: [
					sx * (jettyW * .46),
					1.05,
					pz
				] });
			}
		}
		const palmCount = 14;
		for (let i = 0; i < palmCount; i++) {
			const ang = i / palmCount * Math.PI * 2 + .18;
			if (ang > 4.2 && ang < 5.2 || ang > 1.25 && ang < 1.9) continue;
			const rad = 9.4 + i % 3 * 1.4;
			const px = Math.cos(ang) * rad;
			const pz = Math.sin(ang) * rad;
			const leanDirX = -Math.cos(ang) * .35;
			const leanDirZ = -Math.sin(ang) * .35;
			const segs = 5;
			let cx = px;
			let cz = pz;
			let cy = 0;
			for (let s = 0; s < segs; s++) {
				const segH = 1.05;
				cx += leanDirX * (.28 + s * .06);
				cz += leanDirZ * (.28 + s * .06);
				cy += segH * .88;
				detailBatch.add(palmTrunkMat, new CylinderGeometry(.15 - s * .014, .19 - s * .014, segH, 7), { pos: [
					cx,
					cy - segH * .35,
					cz
				] });
			}
			for (let c = 0; c < 3; c++) {
				const ca = c / 3 * Math.PI * 2;
				detailBatch.add(coconutMat, new SphereGeometry(.15, 7, 6), { pos: [
					cx + Math.cos(ca) * .22,
					cy + .08,
					cz + Math.sin(ca) * .22
				] });
			}
			for (let f = 0; f < 6; f++) {
				const fa = f / 6 * Math.PI * 2 + i * .3;
				detailBatch.add(f % 2 === 0 ? palmLeafMatA : palmLeafMatB, new BoxGeometry(.46, .08, 2.35), {
					pos: [
						cx + Math.cos(fa) * 1.12,
						cy - .12,
						cz + Math.sin(fa) * 1.12
					],
					rot: [
						.26,
						Math.PI * .5 - fa,
						0
					],
					order: "YXZ"
				});
			}
			if (i % 2 === 0) detailBatch.add(stoneMat, new DodecahedronGeometry(.68 + i % 3 * .2, 0), { pos: [
				px * .92,
				.28,
				pz * .92
			] });
		}
	} else if (spec.kind === "waterfront") {
		const pierW = 5.6;
		const pierD = d * .56;
		const plankCount = 26;
		const plankStep = pierD / plankCount;
		const plankMatA = pool.getToon({
			color: "#7a5738",
			map: woodTex,
			layer: "back"
		});
		const plankMatB = pool.getToon({
			color: "#69492e",
			map: woodTex,
			layer: "back"
		});
		const ropeMat = pool.getToon({
			color: "#c8ab76",
			layer: "mid"
		});
		const bambooMat = pool.getToon({
			color: "#c4a468",
			layer: "back"
		});
		for (let i = 0; i < plankCount; i++) {
			const pz = -hd * .15 - pierD * .5 + (i + .5) * plankStep;
			solidBatch.add(i % 2 === 0 ? plankMatA : plankMatB, new BoxGeometry(pierW, .12, plankStep - .04), { pos: [
				0,
				.1,
				pz
			] });
		}
		for (const bx of [
			-2.352,
			0,
			pierW * .42
		]) solidBatch.add(woodDarkMat, new BoxGeometry(.18, .2, pierD), { pos: [
			bx,
			-.02,
			-hd * .15
		] });
		for (let p = 0; p < 5; p++) {
			const pz = -hd * .42 + p * (pierD / 4.2);
			for (const sx of [-1, 1]) {
				const px = sx * (pierW * .47);
				solidBatch.add(woodDarkMat, new CylinderGeometry(.13, .15, 1.75, 8), { pos: [
					px,
					.22,
					pz
				] });
				detailBatch.add(ropeMat, new TorusGeometry(.15, .032, 6, 12), {
					pos: [
						px,
						.68,
						pz
					],
					rot: [
						Math.PI * .5,
						0,
						0
					]
				});
				if (p === 0 || p === 2) {
					detailBatch.add(woodMat, new CylinderGeometry(.045, .055, 1.35, 6), { pos: [
						px,
						1.38,
						pz
					] });
					detailBatch.add(warmAmberMat, new SphereGeometry(.16, 8, 6), { pos: [
						px,
						2.08,
						pz
					] });
				}
			}
		}
		solidBatch.add(stoneMat, makeTexturedBox(w + 12, .46, 4.8, .84), { pos: [
			0,
			-.04,
			hd * .42
		] });
		const boatX = pierW * .78;
		const boatZ = -2.3;
		detailBatch.add(woodMat, new BoxGeometry(1.42, .36, 4.9), {
			pos: [
				boatX,
				-.04,
				boatZ
			],
			rot: [
				0,
				.18,
				0
			]
		});
		detailBatch.add(woodDarkMat, new BoxGeometry(1.52, .1, 5.1), {
			pos: [
				boatX,
				.15,
				boatZ
			],
			rot: [
				0,
				.18,
				0
			]
		});
		detailBatch.add(bambooMat, new CylinderGeometry(.62, .64, 1.9, 10, 1, false, -Math.PI * .5, Math.PI), {
			pos: [
				boatX,
				.18,
				-2.4
			],
			rot: [
				-Math.PI * .5,
				.18,
				0
			],
			order: "YXZ"
		});
		detailBatch.add(warmGlowMat, new SphereGeometry(.13, 8, 6), { pos: [
			4.247999999999999,
			.56,
			-1.2999999999999998
		] });
	} else if (spec.id === "war_battlefield") {
		const sandbagMatA = pool.getToon({
			color: "#bca272",
			layer: "back"
		});
		const sandbagMatB = pool.getToon({
			color: "#a88f62",
			layer: "back"
		});
		const oliveSteelMat = pool.getToon({
			color: "#4c5b3c",
			layer: "back"
		});
		const rustedSteelMat = pool.getToon({
			color: "#474c52",
			layer: "back"
		});
		const crateWoodMat = pool.getToon({
			color: "#6b5336",
			map: woodTex,
			layer: "back"
		});
		const sectorCount = 12;
		for (let i = 0; i < sectorCount; i++) {
			const ang = i / sectorCount * Math.PI * 2;
			if (ang > 1.15 && ang < 1.98) continue;
			const rad = 9.8 + i % 2 * 1.25;
			const sx = Math.cos(ang) * rad;
			const sz = Math.sin(ang) * rad;
			const yaw = -ang + Math.PI * .5;
			for (let row = 0; row < 3; row++) for (let b = -1; b <= 1; b++) {
				const off = (b + row % 2 * .28) * .72;
				const bx = sx + Math.cos(yaw) * off;
				const bz = sz - Math.sin(yaw) * off;
				detailBatch.add((row + b) % 2 === 0 ? sandbagMatA : sandbagMatB, new BoxGeometry(.68, .26, .42), {
					pos: [
						bx,
						.14 + row * .24,
						bz
					],
					rot: [
						0,
						yaw,
						0
					]
				});
			}
			if (i % 2 === 0) {
				const hx = Math.cos(ang) * (rad + 1.85);
				const hz = Math.sin(ang) * (rad + 1.85);
				detailBatch.add(rustedSteelMat, new BoxGeometry(.14, 1.55, .14), {
					pos: [
						hx,
						.65,
						hz
					],
					rot: [
						.62,
						ang,
						.45
					]
				});
				detailBatch.add(rustedSteelMat, new BoxGeometry(.14, 1.55, .14), {
					pos: [
						hx,
						.65,
						hz
					],
					rot: [
						-.62,
						ang + 1.05,
						.45
					]
				});
				detailBatch.add(rustedSteelMat, new BoxGeometry(.14, 1.55, .14), {
					pos: [
						hx,
						.65,
						hz
					],
					rot: [
						.45,
						ang + 2.1,
						-.62
					]
				});
			}
		}
		for (const side of [-1, 1]) {
			const tx = side * 9.5;
			const tz = -9.2;
			for (const lx of [-.75, .75]) for (const lz of [-.75, .75]) solidBatch.add(woodDarkMat, new CylinderGeometry(.09, .11, 4.4, 6), { pos: [
				tx + lx,
				2.2,
				tz + lz
			] });
			solidBatch.add(crateWoodMat, new BoxGeometry(2.1, .18, 2.1), { pos: [
				tx,
				3.25,
				tz
			] });
			solidBatch.add(oliveSteelMat, new BoxGeometry(2.45, .22, 2.45), { pos: [
				tx,
				4.65,
				tz
			] });
			detailBatch.add(warmAmberMat, new SphereGeometry(.16, 8, 6), { pos: [
				tx,
				4.18,
				-8.35
			] });
		}
		for (let k = 0; k < 10; k++) detailBatch.add(crateWoodMat, new BoxGeometry(1.45, .06, .34), { pos: [
			0,
			.03,
			2.8 + k * .85
		] });
	} else if (spec.id === "prehistoric_valley") {
		const basaltMat = pool.getToon({
			color: "#4b4744",
			map: stoneTex,
			layer: "back"
		});
		const volcanoMat = pool.getToon({
			color: "#3b3432",
			layer: "back"
		});
		const lavaGlowMat = pool.getToon({
			color: "#ff6a1a",
			emissive: "#ff4500",
			emissiveIntensity: .95,
			layer: "mid"
		});
		const fernMatA = pool.getToon({
			color: "#2b6b3f",
			layer: "back"
		});
		const fernMatB = pool.getToon({
			color: "#468c4c",
			layer: "back"
		});
		for (const [vx, vz, vr, vh] of [
			[
				-11.5,
				-16.5,
				5.4,
				9.2
			],
			[
				1.2,
				-19,
				6.8,
				12.2
			],
			[
				12.8,
				-15.5,
				4.8,
				8
			]
		]) {
			solidBatch.add(volcanoMat, new CylinderGeometry(vr * .22, vr, vh, 8), { pos: [
				vx,
				vh * .5 - .1,
				vz
			] });
			detailBatch.add(lavaGlowMat, new CylinderGeometry(vr * .2, vr * .14, .35, 8), { pos: [
				vx,
				vh - .15,
				vz
			] });
			detailBatch.add(lavaGlowMat, new BoxGeometry(.55, vh * .72, .35), {
				pos: [
					vx,
					vh * .52,
					vz + vr * .44
				],
				rot: [
					-.38,
					0,
					0
				]
			});
		}
		const ringCount = 16;
		for (let i = 0; i < ringCount; i++) {
			const ang = i / ringCount * Math.PI * 2 + .15;
			if (ang > 1.2 && ang < 1.9) continue;
			const rad = 9.8 + i % 3 * 1.6;
			const fx = Math.cos(ang) * rad;
			const fz = Math.sin(ang) * rad;
			if (i % 3 === 0) {
				const spireH = 2.6 + i % 4 * .9;
				detailBatch.add(basaltMat, new CylinderGeometry(.45, 1.15, spireH, 6), { pos: [
					fx,
					spireH * .5,
					fz
				] });
				detailBatch.add(basaltMat, new CylinderGeometry(.32, .78, spireH * .65, 6), { pos: [
					fx + .9,
					spireH * .32,
					fz - .4
				] });
			} else {
				const trunkH = 3.2 + i % 3 * .85;
				detailBatch.add(woodDarkMat, new CylinderGeometry(.18, .34, trunkH, 7), { pos: [
					fx,
					trunkH * .5,
					fz
				] });
				for (let f = 0; f < 6; f++) {
					const fa = f / 6 * Math.PI * 2;
					detailBatch.add(f % 2 === 0 ? fernMatA : fernMatB, new BoxGeometry(.68, .12, 2.45), {
						pos: [
							fx + Math.cos(fa) * 1.18,
							trunkH - .22,
							fz + Math.sin(fa) * 1.18
						],
						rot: [
							.26,
							Math.PI * .5 - fa,
							0
						],
						order: "YXZ"
					});
				}
			}
		}
	} else if (spec.id === "underwater_reef") {
		const reefRockMat = pool.getToon({
			color: "#396d82",
			map: stoneTex,
			layer: "back"
		});
		const coralTeal = pool.getToon({
			color: "#14b8a6",
			layer: "mid"
		});
		const coralRose = pool.getToon({
			color: "#fb7185",
			layer: "mid"
		});
		const coralGold = pool.getToon({
			color: "#f59e0b",
			layer: "mid"
		});
		const causticMat = createStyleToonMaterial({
			color: "#7dd3fc",
			emissive: "#38bdf8",
			emissiveIntensity: .6,
			layer: "back"
		});
		causticMat.transparent = true;
		causticMat.opacity = .16;
		causticMat.side = 2;
		solidBatch.add(reefRockMat, new CylinderGeometry(1.1, 1.8, 7.2, 8), { pos: [
			-5.8,
			3.6,
			-9.8
		] });
		solidBatch.add(reefRockMat, new CylinderGeometry(1.1, 1.8, 7.2, 8), { pos: [
			5.8,
			3.6,
			-9.8
		] });
		solidBatch.add(reefRockMat, new BoxGeometry(13.2, 1.8, 2.4), { pos: [
			0,
			7.1,
			-9.8
		] });
		for (let i = 0; i < 16; i++) {
			const ang = i / 16 * Math.PI * 2 + .18;
			if (ang > 1.15 && ang < 2) continue;
			const rad = 9.4 + i % 3 * 1.5;
			const rx = Math.cos(ang) * rad;
			const rz = Math.sin(ang) * rad;
			const rh = 1.8 + i % 4 * .9;
			detailBatch.add(reefRockMat, new DodecahedronGeometry(1.6 + i % 2 * .6, 0), {
				pos: [
					rx,
					rh * .45,
					rz
				],
				scale: [
					1.1,
					rh * .42,
					1
				]
			});
			const cMat = i % 3 === 0 ? coralRose : i % 3 === 1 ? coralTeal : coralGold;
			detailBatch.add(cMat, new DodecahedronGeometry(.68, 0), { pos: [
				rx * .92,
				rh * .85,
				rz * .92
			] });
		}
		for (let r = -2; r <= 2; r++) detailBatch.add(causticMat, new ConeGeometry(1.5, 11.5, 8, 1, true), {
			pos: [
				r * 3.4,
				5.8,
				-3.5 + r % 2 * 2.4
			],
			rot: [
				.12,
				0,
				-.18
			]
		});
	} else if (spec.id === "rice_field_farm") {
		const paddyGreen = pool.getToon({
			color: "#6ea842",
			layer: "back"
		});
		const paddyGold = pool.getToon({
			color: "#cfa33e",
			layer: "back"
		});
		const bundDirt = pool.getToon({
			color: "#7d623d",
			map: stoneTex,
			layer: "back"
		});
		const canalWater = pool.getToon({
			color: "#3b8fb0",
			layer: "back"
		});
		for (let s = -1; s <= 1; s += 2) for (let row = 0; row < 3; row++) {
			const rx = s * (8.4 + row * 2.8);
			detailBatch.add(row % 2 === 0 ? paddyGold : paddyGreen, new BoxGeometry(2.5, .36, 18), { pos: [
				rx,
				.18 + row * .14,
				-1
			] });
			detailBatch.add(bundDirt, new BoxGeometry(.32, .44, 18.2), { pos: [
				rx - s * 1.32,
				.22 + row * .12,
				-1
			] });
		}
		detailBatch.add(canalWater, new BoxGeometry(24, .12, 1.5), { pos: [
			0,
			.04,
			-8.8
		] });
		const barnWall = pool.getToon({
			color: "#c49b6c",
			map: woodTex,
			layer: "back"
		});
		const thatchRoof = pool.getToon({
			color: "#c29a3b",
			layer: "back"
		});
		solidBatch.add(barnWall, new BoxGeometry(5.6, 2.8, 3.6), { pos: [
			-5.6,
			1.4,
			-11.4
		] });
		solidBatch.add(thatchRoof, new ConeGeometry(4.4, 2.1, 4), {
			pos: [
				-5.6,
				3.85,
				-11.4
			],
			rot: [
				0,
				Math.PI * .25,
				0
			]
		});
	} else if (spec.id === "train_station") {
		const railSteel = pool.getToon({
			color: "#64748b",
			layer: "back"
		});
		const safetyYellow = pool.getToon({
			color: "#eab308",
			layer: "mid"
		});
		const canopyMat = pool.getToon({
			color: "#334155",
			layer: "back"
		});
		const glassCanopy = pool.getToon({
			color: "#93c5fd",
			layer: "back"
		});
		solidBatch.add(stoneMat, new BoxGeometry(5.8, .42, 24), { pos: [
			-3.1,
			.21,
			0
		] });
		detailBatch.add(safetyYellow, new BoxGeometry(.28, .03, 24), { pos: [
			-.45,
			.43,
			0
		] });
		for (let z = -9; z <= 9; z += 4.5) solidBatch.add(canopyMat, new CylinderGeometry(.14, .16, 4.4, 8), { pos: [
			-4.2,
			2.4,
			z
		] });
		solidBatch.add(canopyMat, new BoxGeometry(5.4, .22, 22), { pos: [
			-3.2,
			4.6,
			0
		] });
		detailBatch.add(glassCanopy, new BoxGeometry(2.4, .08, 21), { pos: [
			-1.4,
			4.72,
			0
		] });
		for (const railX of [1.4, 2.85]) detailBatch.add(railSteel, new BoxGeometry(.11, .12, 24), { pos: [
			railX,
			.14,
			0
		] });
		for (let z = -11.5; z <= 11.5; z += .85) detailBatch.add(woodDarkMat, new BoxGeometry(2.35, .08, .22), { pos: [
			2.12,
			.05,
			z
		] });
		const stationWallMat = pool.getToon({
			color: pal.wallHex,
			map: stoneTex,
			layer: "back"
		});
		solidBatch.add(stationWallMat, new BoxGeometry(.4, 3.6, 24), { pos: [
			5.6,
			1.8,
			0
		] });
	} else if (spec.id === "park_garden") {
		const pathMat = pool.getToon({
			color: "#c4baa4",
			map: stoneTex,
			layer: "back"
		});
		const hedgeMat = pool.getToon({
			color: "#2f6d34",
			layer: "back"
		});
		const blossomMat = pool.getToon({
			color: "#f472b6",
			layer: "mid"
		});
		detailBatch.add(pathMat, new CylinderGeometry(4.4, 4.5, .06, 20), { pos: [
			0,
			.03,
			0
		] });
		detailBatch.add(pathMat, new BoxGeometry(2.6, .05, 22), { pos: [
			0,
			.025,
			0
		] });
		detailBatch.add(pathMat, new BoxGeometry(22, .05, 2.6), { pos: [
			0,
			.025,
			0
		] });
		for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
			solidBatch.add(hedgeMat, new BoxGeometry(5.2, .72, .58), { pos: [
				sx * 5.6,
				.36,
				sz * 2.2
			] });
			solidBatch.add(hedgeMat, new BoxGeometry(.58, .72, 5.2), { pos: [
				sx * 2.2,
				.36,
				sz * 5.6
			] });
		}
		for (let i = 0; i < 14; i++) {
			const ang = i / 14 * Math.PI * 2 + .22;
			if (ang > 1.25 && ang < 1.85) continue;
			const rad = 10.2 + i % 2 * 1.4;
			const tx = Math.cos(ang) * rad;
			const tz = Math.sin(ang) * rad;
			detailBatch.add(woodDarkMat, new CylinderGeometry(.16, .24, 3.4, 7), { pos: [
				tx,
				1.7,
				tz
			] });
			detailBatch.add(i % 3 === 0 ? blossomMat : foliageB, new DodecahedronGeometry(1.75, 0), { pos: [
				tx,
				4.1,
				tz
			] });
		}
	} else if (spec.id === "mountain_pass") {
		const cliffMat = pool.getToon({
			color: "#6b727a",
			map: stoneTex,
			layer: "back"
		});
		const cliffDark = pool.getToon({
			color: "#4b5563",
			layer: "back"
		});
		const laneYellow = pool.getToon({
			color: "#facc15",
			layer: "mid"
		});
		for (let z = -10.5; z <= 10.5; z += 2.6) detailBatch.add(laneYellow, new BoxGeometry(.18, .025, 1.3), { pos: [
			0,
			.015,
			z
		] });
		for (let z = -10; z <= 10; z += 3.6) {
			const ch = 6.2 + Math.abs(Math.round(z)) * 3 % 4 * 1.2;
			solidBatch.add(cliffMat, new BoxGeometry(5.5, ch, 4.2), { pos: [
				-9.2,
				ch * .5,
				z
			] });
			detailBatch.add(cliffDark, new DodecahedronGeometry(2.4, 0), { pos: [
				-7.2,
				ch * .35,
				z + .8
			] });
		}
		for (let p = -1; p <= 1; p++) detailBatch.add(cliffDark, new ConeGeometry(7.5, 11.5 + Math.abs(p) * 2.5, 6), { pos: [
			17.5,
			4.2,
			p * 9.5 - 4
		] });
		for (let z = -9; z <= 9; z += 4.5) {
			detailBatch.add(woodDarkMat, new CylinderGeometry(.14, .24, 3.2, 6), { pos: [
				-6.4,
				1.6,
				z
			] });
			detailBatch.add(foliageA, new ConeGeometry(1.4, 3.2, 7), { pos: [
				-6.4,
				3.8,
				z
			] });
		}
	} else if (spec.id === "endless_highway") {
		const laneYellow = pool.getToon({
			color: "#facc15",
			layer: "mid"
		});
		const laneWhite = pool.getToon({
			color: "#f8fafc",
			layer: "mid"
		});
		const asphaltExtMat = pool.getToon({
			color: "#434a53",
			layer: "back"
		});
		const grassShoulderMat = pool.getToon({
			color: "#6b9e4f",
			layer: "back"
		});
		const hillFarMat = pool.getToon({
			color: "#558246",
			layer: "back"
		});
		const fenceWoodMat = pool.getToon({
			color: "#8c6540",
			layer: "mid"
		});
		const poleMat = pool.getToon({
			color: "#68513c",
			layer: "back"
		});
		// Extend endless asphalt highway ribbon far toward horizon (+/- 72m)
		detailBatch.add(asphaltExtMat, new BoxGeometry(7.4, .016, 144), { pos: [
			0,
			.004,
			0
		] });
		// Sunlit green grass shoulders flanking both edges of the 7.4m asphalt highway
		detailBatch.add(grassShoulderMat, new BoxGeometry(16.0, .014, 144), { pos: [
			-11.7,
			.002,
			0
		] });
		detailBatch.add(grassShoulderMat, new BoxGeometry(16.0, .014, 144), { pos: [
			11.7,
			.002,
			0
		] });
		// Crisp dashed golden-yellow centerline + solid white lane edges
		for (let z = -66; z <= 66; z += 3.2) {
			detailBatch.add(laneYellow, new BoxGeometry(.16, .022, 1.55), { pos: [
				0,
				.015,
				z
			] });
		}
		detailBatch.add(laneWhite, new BoxGeometry(.12, .02, 140), { pos: [
			-3.45,
			.015,
			0
		] });
		detailBatch.add(laneWhite, new BoxGeometry(.12, .02, 140), { pos: [
			3.45,
			.015,
			0
		] });
		// Low pasture fence posts & horizontal rails set well back at x = ±7.8m
		for (const sx of [-7.8, 7.8]) {
			for (let z = -36; z <= 36; z += 3.6) {
				detailBatch.add(fenceWoodMat, new BoxGeometry(.11, .92, .11), { pos: [
					sx,
					.46,
					z
				] });
			}
			detailBatch.add(fenceWoodMat, new BoxGeometry(.06, .08, 72), { pos: [
				sx,
				.74,
				0
			] });
			detailBatch.add(fenceWoodMat, new BoxGeometry(.06, .08, 72), { pos: [
				sx,
				.42,
				0
			] });
		}
		// Distant utility poles along west roadside & rolling emerald hills in far background
		for (let z = -48; z <= 48; z += 16) {
			detailBatch.add(poleMat, new CylinderGeometry(.09, .13, 5.4, 6), { pos: [
				-9.4,
				2.7,
				z
			] });
			detailBatch.add(poleMat, new BoxGeometry(1.15, .09, .09), { pos: [
				-9.4,
				5.15,
				z
			] });
		}
		for (let hIdx = -2; hIdx <= 2; hIdx++) {
			detailBatch.add(hillFarMat, new ConeGeometry(11.5, 6.2 + Math.abs(hIdx) * 1.4, 7), { pos: [
				-24,
				2.6,
				hIdx * 18
			] });
			detailBatch.add(hillFarMat, new ConeGeometry(12.5, 5.8 + (2 - Math.abs(hIdx)) * 1.2, 7), { pos: [
				25,
				2.4,
				hIdx * 19 + 5
			] });
		}
	} else if (spec.kind === "forest") {
		const mossRockMat = pool.getToon({
			color: "#6b7265",
			map: stoneTex,
			layer: "back"
		});
		const autumnLeafMat = pool.getToon({
			color: "#c4833e",
			layer: "back"
		});
		const wildFlowerMat = pool.getToon({
			color: "#efd067",
			layer: "mid"
		});
		const ringCount = 18;
		for (let i = 0; i < ringCount; i++) {
			const ang = i / ringCount * Math.PI * 2 + (rng() - .5) * .12;
			if (ang > 1.2 && ang < 1.85) continue;
			const rad = Math.max(hw, hd) * .82 + i % 3 * 1.65;
			const tx = Math.cos(ang) * rad;
			const tz = Math.sin(ang) * rad;
			const trunkH = 4.2 + rng() * 2.8;
			detailBatch.add(woodDarkMat, new CylinderGeometry(.16, .32, trunkH, 7), { pos: [
				tx,
				trunkH * .5,
				tz
			] });
			if (i % 3 === 0) {
				detailBatch.add(foliageA, new ConeGeometry(2 + rng() * .5, 3.6, 7), { pos: [
					tx,
					trunkH * .78,
					tz
				] });
				detailBatch.add(foliageB, new ConeGeometry(1.5, 3, 7), { pos: [
					tx,
					trunkH * .78 + 1.6,
					tz
				] });
				detailBatch.add(foliageC, new ConeGeometry(.95, 2.2, 7), { pos: [
					tx,
					trunkH * .78 + 3,
					tz
				] });
			} else {
				const primaryCrown = i % 5 === 1 ? autumnLeafMat : i % 2 === 0 ? foliageB : foliageA;
				const secCrown = i % 5 === 1 ? foliageC : foliageC;
				detailBatch.add(primaryCrown, new DodecahedronGeometry(1.85 + rng() * .45, 0), { pos: [
					tx,
					trunkH + .75,
					tz
				] });
				detailBatch.add(secCrown, new DodecahedronGeometry(1.35, 0), { pos: [
					tx + .95,
					trunkH + .35,
					tz + .45
				] });
				detailBatch.add(foliageA, new DodecahedronGeometry(1.25, 0), { pos: [
					tx - .85,
					trunkH + .45,
					tz - .55
				] });
			}
			if (i % 2 === 0) detailBatch.add(mossRockMat, new DodecahedronGeometry(.55 + rng() * .35, 0), { pos: [
				tx * .88,
				.25,
				tz * .88
			] });
		}
		for (let s = 0; s < 9; s++) {
			const sx = Math.sin(s * .58) * 1;
			const sz = hd * .22 + s * 1.38;
			detailBatch.add(stoneMat, new CylinderGeometry(.46, .54, .09, 7), { pos: [
				sx,
				.035,
				sz
			] });
			if (s % 2 === 0) {
				detailBatch.add(foliageB, new DodecahedronGeometry(.28, 0), { pos: [
					sx + (s % 4 === 0 ? .85 : -.85),
					.16,
					sz + .2
				] });
				detailBatch.add(wildFlowerMat, new SphereGeometry(.09, 6, 5), { pos: [
					sx + (s % 4 === 0 ? .92 : -.92),
					.34,
					sz + .22
				] });
			}
		}
	}
	solidBatch.flushToGroup(g, {
		namePrefix: `ext_arch_solid_${spec.kind}`,
		userData: { nonColliding: spec.kind === "waterfront" || spec.kind === "forest" },
		castShadow: true,
		receiveShadow
	});
	detailBatch.flushToGroup(g, {
		namePrefix: `ext_arch_detail_${spec.kind}`,
		userData: { nonColliding: true },
		castShadow: false,
		receiveShadow
	});
	return g;
}
export function buildSceneShell(
  spec: SceneSpecV3,
  seed: number,
  options?: { receiveShadow?: boolean }
): BuiltShell {
	const receiveShadow = options?.receiveShadow ?? true;
	const group = new Group();
	group.name = `shell_${spec.id}`;
	const pal = getShellPalette(spec);
	const { w, h, peakH, d } = spec.dimsReal;
	const hw = w * .5;
	const hd = d * .5;
	const floorGroup = createSceneFloor({
		widthM: w,
		depthM: d,
		floor: spec.floor,
		floorHex: pal.floorHex,
		rugHex: pal.rugHex,
		seed,
		receiveShadow
	});
	group.add(floorGroup);
	const wallGroups = /* @__PURE__ */ new Map();
	const porchSideGroups = /* @__PURE__ */ new Map();
	const gableFills = [];
	const portalGroups = [];
	let explicitCutaways = /* @__PURE__ */ new Set();
	let dollhouseHidden = /* @__PURE__ */ new Set();
	let dollhouseActive = false;
	const getHiddenWallIds = () => {
		const combined = /* @__PURE__ */ new Set();
		for (const id of explicitCutaways) combined.add(id);
		for (const id of dollhouseHidden) combined.add(id);
		return combined;
	};
	const syncWallVisibility = () => {
		const hiddenWalls = getHiddenWallIds();
		for (const [id, wg] of wallGroups.entries()) wg.visible = !hiddenWalls.has(id);
		for (const [sideId, pg] of porchSideGroups.entries()) pg.visible = !hiddenWalls.has(sideId);
		const roofVisible = !hiddenWalls.has("roof");
		for (const gable of gableFills) gable.visible = roofVisible;
		for (const portal of portalGroups) portal.visible = !dollhouseActive;
	};
	if (spec.shell.walls.length > 0) {
		const skirtMat = createStyleToonMaterial({
			color: pal.woodHex,
			layer: "back"
		});
		const trimAccentMat = createStyleToonMaterial({
			color: pal.accentHex,
			layer: "back"
		});
		const wainTex = getCrispSceneTexture("wainscot_wood", pal.wainscotHex, seed + 31);
		const wainMat = createStyleToonMaterial({
			color: pal.wainscotHex,
			map: wainTex,
			layer: "back"
		});
		for (const wallSpec of spec.shell.walls) {
			const wg = new Group();
			wg.name = `wall_group_${wallSpec.id}`;
			wg.userData.wallId = wallSpec.id;
			const wallH = wallSpec.heightOverrideM ?? h;
			const placement = getWallPlacement(wallSpec.id, hw, hd, wallSpec.thicknessM);
			wg.position.set(placement.pos[0], placement.pos[1], placement.pos[2]);
			wg.rotation.y = placement.rotY;
			const wallOpenings = spec.shell.openings.filter((op) => op.wall === wallSpec.id);
			const wallTex = getCrispSceneTexture(wallSpec.material, pal.wallHex, seed + wallSpec.id.length * 19);
			const wallMat = createStyleToonMaterial({
				color: pal.wallHex,
				map: wallTex,
				layer: "back"
			});
			const cycleM = TEXTURE_CYCLE_METERS[wallSpec.material];
			buildWallSegments(placement.span, wallH, wallSpec.wainscotHeightM, wallOpenings).forEach((seg, sIdx) => {
				const segW = seg.u1 - seg.u0;
				const segH = seg.y1 - seg.y0;
				const geo = new BoxGeometry(segW, segH, wallSpec.thicknessM);
				applyWorldMeterPlaneUVs(geo, segW, segH, seg.isWainscot ? TEXTURE_CYCLE_METERS.wainscot_wood : cycleM, seg.u0 + placement.span * .5, seg.y0);
				const mesh = new Mesh(geo, seg.isWainscot ? wainMat : wallMat);
				mesh.position.set((seg.u0 + seg.u1) * .5, (seg.y0 + seg.y1) * .5, 0);
				mesh.receiveShadow = receiveShadow;
				mesh.castShadow = true;
				mesh.name = `wall_${wallSpec.id}_${seg.isWainscot ? "wain" : "upper"}_${sIdx}`;
				mesh.userData = {
					wallId: wallSpec.id,
					isFlatPlane: true,
					textureCycleM: seg.isWainscot ? TEXTURE_CYCLE_METERS.wainscot_wood : cycleM
				};
				wg.add(mesh);
			});
			if (wallSpec.skirtingHeightM > .02) {
				const skirt = new Mesh(new BoxGeometry(placement.span, wallSpec.skirtingHeightM, .032), skirtMat);
				skirt.position.set(0, wallSpec.skirtingHeightM * .5, wallSpec.thicknessM * .5 + .015);
				skirt.name = `wall_${wallSpec.id}_skirting`;
				skirt.userData = {
					wallId: wallSpec.id,
					nonColliding: true
				};
				wg.add(skirt);
			}
			if (wallSpec.wainscotHeightM > .1) {
				const rail = new Mesh(new BoxGeometry(placement.span, .06, .05), skirtMat);
				rail.position.set(0, wallSpec.wainscotHeightM + .025, wallSpec.thicknessM * .5 + .022);
				rail.name = `wall_${wallSpec.id}_dado_rail`;
				rail.userData = {
					wallId: wallSpec.id,
					nonColliding: true
				};
				wg.add(rail);
			}
			const cornice = new Mesh(new BoxGeometry(placement.span, .09, .08), skirtMat);
			cornice.position.set(0, wallH - .045, wallSpec.thicknessM * .5 + .032);
			cornice.name = `wall_${wallSpec.id}_cornice`;
			cornice.userData = {
				wallId: wallSpec.id,
				nonColliding: true
			};
			wg.add(cornice);
			for (const endU of [-placement.span * .5 + .08, placement.span * .5 - .08]) {
				const pilaster = new Mesh(new BoxGeometry(.14, wallH - .08, .045), spec.id === "modern_office" ? trimAccentMat : skirtMat);
				pilaster.position.set(endU, wallH * .5, wallSpec.thicknessM * .5 + .02);
				pilaster.name = `wall_${wallSpec.id}_pilaster_${endU > 0 ? "r" : "l"}`;
				pilaster.userData = {
					wallId: wallSpec.id,
					nonColliding: true
				};
				wg.add(pilaster);
			}
			for (const op of wallOpenings) if (op.kind === "window") {
				const winFrame = createTrueWindowFrame({
					id: op.id,
					widthM: op.widthM,
					heightM: op.heightM,
					wallThicknessM: wallSpec.thicknessM,
					woodHex: pal.woodHex,
					hasBars: op.hasBars,
					barCount: op.barCount
				});
				winFrame.position.set(op.offsetM, op.sillM + op.heightM * .5, 0);
				wg.add(winFrame);
			} else {
				const doorFrame = createTrueDoorFrame({
					id: op.id,
					widthM: op.widthM,
					heightM: op.heightM,
					wallThicknessM: wallSpec.thicknessM,
					woodHex: pal.woodHex,
					accentHex: pal.accentHex,
					doorOpenDeg: op.doorOpenDeg,
					isArchway: op.kind === "archway"
				});
				doorFrame.position.set(op.offsetM, op.sillM, 0);
				wg.add(doorFrame);
				if (op.leadsTo === "portalRoom") {
					const portal = createPortalRoom({
						id: op.id,
						wallHex: pal.wallHex,
						floorHex: pal.floorHex,
						woodHex: pal.woodHex,
						glowHex: pal.glowHex
					});
					portal.position.set(op.offsetM, 0, -wallSpec.thicknessM * .5);
					wg.add(portal);
					portalGroups.push(portal);
				}
			}
			if ((spec.shell.roof.kind === "exposed_timber_gable" || spec.shell.roof.kind === "beamed_corridor") && (wallSpec.id === "north" || wallSpec.id === "south")) {
				const gablePeak = Math.max(h + .25, peakH) + .06;
				const gableShape = new Shape();
				gableShape.moveTo(-placement.span * .5, wallH);
				gableShape.lineTo(placement.span * .5, wallH);
				gableShape.lineTo(0, gablePeak);
				gableShape.closePath();
				const gableGeo = new ExtrudeGeometry(gableShape, {
					depth: wallSpec.thicknessM,
					bevelEnabled: false
				});
				gableGeo.translate(0, 0, -wallSpec.thicknessM * .5);
				const gableMesh = new Mesh(gableGeo, wallMat);
				gableMesh.name = `wall_${wallSpec.id}_gable`;
				gableMesh.receiveShadow = receiveShadow;
				gableMesh.castShadow = true;
				gableMesh.userData = {
					wallId: wallSpec.id,
					nonColliding: true
				};
				wg.add(gableMesh);
				gableFills.push(gableMesh);
			}
			wallGroups.set(wallSpec.id, wg);
			group.add(wg);
		}
	}
	if (spec.shell.roof.kind === "exposed_timber_gable" || spec.shell.roof.kind === "beamed_corridor") {
		const roofGroup = createExposedInteriorRoof({
			widthM: w,
			depthM: d,
			eaveHeightM: h,
			peakHeightM: Math.max(h + .25, peakH),
			beamCount: spec.shell.roof.beamCount,
			columnBayCount: spec.shell.roof.columnBayCount,
			woodHex: pal.woodHex,
			tileHex: pal.tileHex,
			stoneHex: pal.stoneHex,
			seed
		});
		wallGroups.set("roof", roofGroup);
		group.add(roofGroup);
	} else if (spec.shell.roof.kind === "modern_flat_beams" || spec.shell.roof.kind === "acoustic_baffle") {
		const ceilGroup = createModernInteriorCeiling({
			kind: spec.shell.roof.kind,
			widthM: w,
			depthM: d,
			ceilingHeightM: h,
			beamCount: spec.shell.roof.beamCount,
			ceilingHex: pal.wallHex,
			beamHex: pal.woodHex,
			accentHex: pal.accentHex,
			glowHex: pal.glowHex,
			seed
		});
		wallGroups.set("roof", ceilGroup);
		group.add(ceilGroup);
	}
	if (spec.kind === "interior") {
		const { apron, porchGroups } = buildSeamlessExteriorApron(spec, pal, seed, receiveShadow);
		for (const [sideId, pg] of porchGroups.entries()) porchSideGroups.set(sideId, pg);
		group.add(apron);
	} else group.add(buildExteriorArchitecture(spec, pal, seed, receiveShadow));
	return {
		group,
		getHiddenWallIds,
		setCutawayWalls(wallIds) {
			explicitCutaways = new Set(wallIds);
			syncWallVisibility();
		},
		updateDollhouseFade(camPos, enabled) {
			dollhouseActive = enabled;
			dollhouseHidden.clear();
			if (enabled && spec.kind === "interior") {
				const margin = .25;
				if (camPos[2] > hd - margin) dollhouseHidden.add("south");
				if (camPos[2] < -hd + margin) dollhouseHidden.add("north");
				if (camPos[0] > hw - margin) dollhouseHidden.add("east");
				if (camPos[0] < -hw + margin) dollhouseHidden.add("west");
				if (camPos[1] > h - .15) dollhouseHidden.add("roof");
			}
			syncWallVisibility();
		}
	};
}

