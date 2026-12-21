// @ts-nocheck
import * as THREE from 'three';
import {
  Group,
  DirectionalLight,
  HemisphereLight,
  AmbientLight,
  PointLight,
  MeshBasicMaterial,
  Color,
  PlaneGeometry,
  Mesh,
  Fog,
} from 'three';
import type { SceneSpecV3, TimeOfDayV3 } from '../SceneSpec';
import { stabilizeDirectionalShadowFrustum } from '../../../studio-core/src/engine/textureFiltering';

export interface SceneLightingState {
  readonly clearColorHex: string;
  readonly fogColorHex: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly keyDir: readonly [number, number, number];
  readonly directionalCount: number;
}

export interface BuiltSceneLighting {
  readonly group: THREE.Group;
  readonly getState: () => SceneLightingState;
  readonly applyTimeOfDay: (time: TimeOfDayV3, targetScene?: THREE.Scene) => SceneLightingState;
  readonly setHiddenWalls: (hiddenWallIds: ReadonlySet<string>) => void;
}

/**
* SCENE V3 LIGHTING RIG (B6)
* Natural, biome- and scene-aware illumination with live day / dusk / night switching without rebuild.
* Enforces strictly 1 directional light & max 1 shadow caster (Gate B-G9),
* calibrated low flat ambient + expressive sky/ground Hemisphere bounce + indirect non-shadow fill PointLight,
* soft PCF shadows, practical pools, and subtle window light shafts.
*/
function getLightingRigParams(spec, time) {
	const fogSpec = spec.fog[time];
	const isInterior = spec.kind === "interior";
	const biome = spec.exterior?.biome ?? "village";
	const isNeon = spec.id === "night_street_neon" || spec.id === "alley_fog";
	const isSciFi = spec.id === "cyber_lab_sci_fi";
	const isUnderwater = spec.id === "underwater_reef";
	const isArena = spec.id === "gym_boxing_ring";
	const isWarmHeritage = spec.id === "ancient_palace" || spec.id === "martial_arts_dojo" || spec.id === "temple_courtyard" || spec.id === "old_study";
	const isRooftop = spec.id === "rooftop_skyline";
	if (time === "day") {
		const keyHex = isUnderwater ? "#a8ebff" : isSciFi ? "#e4f4ff" : isWarmHeritage ? "#ffeed0" : "#fff2da";
		const hemiSkyHex = isUnderwater ? "#6fd8f2" : isSciFi ? "#c8e6ff" : biome === "forest" ? "#c2e6d0" : "#c6e2ff";
		const hemiGroundHex = isUnderwater ? "#3a7d8a" : isSciFi ? "#58687c" : biome === "forest" ? "#5d724c" : biome === "city_skyline" ? "#7a7976" : "#96795a";
		const bounceHex = isUnderwater ? "#78e2f5" : isSciFi ? "#8ee4ff" : isArena ? "#ffe3ba" : "#ffe6c4";
		return {
			clearColorHex: isUnderwater ? "#237f9c" : "#70a6d8",
			fogColorHex: fogSpec.color,
			fogNear: Math.max(fogSpec.near, isInterior ? 22 : 30),
			fogFar: Math.max(fogSpec.far, isInterior ? 150 : 192),
			keyHex,
			keyIntensity: isInterior ? (isSciFi ? 1.52 : 1.72) : isUnderwater ? 1.68 : 2.08,
			keyPos: isInterior ? [14, 19, 12] : [16, 21, 11],
			hemiSkyHex,
			hemiGroundHex,
			hemiIntensity: isInterior ? 1.04 : 1.16,
			ambientIntensity: isInterior ? 0.19 : 0.16,
			bounceHex,
			bounceIntensity: isInterior ? 0.48 : 0.34,
			practicalMul: isSciFi ? 0.85 : isArena ? 0.78 : isInterior ? 0.56 : 0.24,
			shaftOpacity: isInterior ? 0.13 : 0.04,
			shaftHex: isSciFi ? "#c8f2ff" : "#ffebc0"
		};
	}
	if (time === "dusk") {
		const keyHex = isUnderwater ? "#78c8e6" : isSciFi ? "#a6dcff" : isRooftop ? "#ff984d" : "#ff9b50";
		const hemiSkyHex = isSciFi ? "#6e86b8" : isRooftop ? "#9a74b0" : "#927cb8";
		const hemiGroundHex = isSciFi ? "#3e4c60" : "#644438";
		const bounceHex = isSciFi ? "#74d8f2" : "#ffbe7d";
		return {
			clearColorHex: isUnderwater ? "#164d68" : "#3a2948",
			fogColorHex: fogSpec.color,
			fogNear: Math.max(fogSpec.near, isInterior ? 18 : 26),
			fogFar: Math.max(fogSpec.far, isInterior ? 138 : 176),
			keyHex,
			keyIntensity: isInterior ? 1.44 : 1.76,
			keyPos: [-18, 9.2, 13],
			hemiSkyHex,
			hemiGroundHex,
			hemiIntensity: 0.94,
			ambientIntensity: 0.17,
			bounceHex,
			bounceIntensity: isInterior ? 0.52 : 0.38,
			practicalMul: isSciFi ? 1.28 : 1.24,
			shaftOpacity: isInterior ? 0.16 : 0.06,
			shaftHex: isSciFi ? "#9de6ff" : "#ffae62"
		};
	}
	const nightKeyHex = isSciFi ? "#7ce4ff" : isNeon ? "#84b8ff" : isUnderwater ? "#5ec4de" : "#96b8ee";
	const nightHemiSky = isSciFi ? "#3e6a8c" : isNeon ? "#5064a8" : "#44649c";
	const nightHemiGround = isSciFi ? "#283848" : "#382c26";
	const nightBounceHex = isSciFi ? "#52d8f0" : isNeon ? "#d48cff" : "#ffcb8c";
	return {
		clearColorHex: isUnderwater ? "#0b2a3e" : "#080d18",
		fogColorHex: fogSpec.color,
		fogNear: Math.max(fogSpec.near, isInterior ? 17 : 25),
		fogFar: Math.max(fogSpec.far, isInterior ? 128 : 166),
		keyHex: nightKeyHex,
		keyIntensity: isInterior ? (isSciFi || isArena ? 1.02 : 0.88) : 1.06,
		keyPos: [-13, 17, -9],
		hemiSkyHex: nightHemiSky,
		hemiGroundHex: nightHemiGround,
		hemiIntensity: 0.84,
		ambientIntensity: isInterior ? 0.21 : 0.18,
		bounceHex: nightBounceHex,
		bounceIntensity: isInterior ? 0.56 : 0.40,
		practicalMul: isSciFi ? 1.68 : isRooftop ? 1.75 : 1.70,
		shaftOpacity: isInterior ? 0.07 : 0.02,
		shaftHex: isSciFi ? "#7ae6ff" : "#8db4ee"
	};
}
export function buildSceneLighting(
  spec: SceneSpecV3,
  initialTime: TimeOfDayV3,
  options?: { enableShadows?: boolean }
): BuiltSceneLighting {
	const group = new Group();
	group.name = `lighting_${spec.id}`;
	const maxSpan = Math.max(spec.dimsReal.w, spec.dimsReal.d);
	const shadowSpan = Math.max(10, Math.min(24, maxSpan * .85));
	const keyLight = new DirectionalLight("#fff4e0", 1.7);
	keyLight.name = "key_directional";
	keyLight.target.position.set(0, 0, 0);
	group.add(keyLight);
	group.add(keyLight.target);
	if (options?.enableShadows) {
		keyLight.castShadow = true;
		keyLight.shadow.radius = 3.2;
		stabilizeDirectionalShadowFrustum(keyLight, {
			sceneCenter: [
				0,
				0,
				0
			],
			keyDir: [
				.58,
				.70,
				.42
			],
			shadowSpanM: shadowSpan,
			mapSize: 2048,
			bias: -5e-4,
			normalBias: .02
		});
	}
	const hemi = new HemisphereLight("#c6e2ff", "#886f54", 1.05);
	hemi.name = "fill_hemisphere";
	group.add(hemi);
	const ambient = new AmbientLight("#f5efe6", 0.18);
	ambient.name = "fill_ambient";
	group.add(ambient);
	// Subtle indirect sky/wall bounce fill (non-shadow PointLight, preserves Gate B-G9 directionalCount===1)
	const bounceFill = new PointLight("#ffe6c4", 0.42, Math.max(16, maxSpan * 1.4), 1.2);
	bounceFill.name = "natural_bounce_fill";
	bounceFill.castShadow = false;
	bounceFill.position.set(-Math.min(6, spec.dimsReal.w * 0.35), Math.min(spec.dimsReal.h * 0.72, 3.6), Math.min(5.5, spec.dimsReal.d * 0.32));
	group.add(bounceFill);
	const practicalLights = [];
	const practicalAnchors = spec.lights.filter((l) => l.kind !== "window_sun").slice(0, 3);
	if (practicalAnchors.length === 0) {
		const pColor = spec.id === "cyber_lab_sci_fi" ? "#67e8f9" : "#ffcf91";
		const pLight = new PointLight(pColor, 1.25, Math.max(14, maxSpan * 1.15), 1.35);
		pLight.position.set(0, Math.min(spec.dimsReal.h - .35, 3), 0);
		pLight.name = "practical_center";
		group.add(pLight);
		practicalLights.push({
			light: pLight,
			baseIntensity: 1.25
		});
	} else practicalAnchors.forEach((anchor, idx) => {
		const color =
			spec.id === "night_street_neon"
				? idx % 2 === 0 ? "#ff70a6" : "#52e5ff"
				: spec.id === "cyber_lab_sci_fi"
				? idx % 2 === 0 ? "#5ce6ff" : "#ffd27d"
				: spec.id === "gym_boxing_ring"
				? "#fff0d1"
				: spec.id === "rooftop_skyline"
				? "#ffc978"
				: anchor.kind === "street_lantern"
				? "#ffbc6b"
				: "#ffd294";
		const baseInt = anchor.kind === "street_lantern" ? 1.72 : 1.48;
		const pLight = new PointLight(color, baseInt, Math.max(13, maxSpan * 1.02), 1.32);
		pLight.position.set(anchor.posM[0], anchor.posM[1], anchor.posM[2]);
		pLight.name = `practical_${anchor.id}`;
		group.add(pLight);
		practicalLights.push({
			light: pLight,
			baseIntensity: baseInt
		});
	});
	const shaftMats = [];
	const shaftMeshes = [];
	if (spec.kind === "interior") {
		const hw = spec.dimsReal.w * .5;
		const hd = spec.dimsReal.d * .5;
		for (const op of spec.shell.openings) {
			if (op.kind !== "window") continue;
			const shaftMat = new MeshBasicMaterial({
				color: new Color("#fff0cc"),
				transparent: true,
				opacity: .12,
				depthWrite: false,
				side: 2
			});
			shaftMats.push(shaftMat);
			const shaftLen = Math.min(3.4, Math.min(spec.dimsReal.w, spec.dimsReal.d) * .44);
			const geom = new PlaneGeometry(op.widthM * .9, shaftLen);
			const mesh = new Mesh(geom, shaftMat);
			mesh.name = `light_shaft_${op.id}`;
			mesh.userData = {
				isLightShaft: true,
				nonColliding: true,
				skipRaster: true,
				wallId: op.wall
			};
			mesh.rotation.order = "YXZ";
			const centerY = op.sillM + op.heightM * .45 - .3;
			if (op.wall === "north") {
				mesh.position.set(op.offsetM, centerY, -hd + shaftLen * .45);
				mesh.rotation.set(-Math.PI * .32, 0, 0);
			} else if (op.wall === "south") {
				mesh.position.set(op.offsetM, centerY, hd - shaftLen * .45);
				mesh.rotation.set(-Math.PI * .32, Math.PI, 0);
			} else if (op.wall === "west") {
				mesh.position.set(-hw + shaftLen * .45, centerY, op.offsetM);
				mesh.rotation.set(-Math.PI * .32, Math.PI * .5, 0);
			} else {
				mesh.position.set(hw - shaftLen * .45, centerY, op.offsetM);
				mesh.rotation.set(-Math.PI * .32, -Math.PI * .5, 0);
			}
			group.add(mesh);
			shaftMeshes.push({
				mesh,
				wallId: op.wall
			});
		}
	}
	let currentState = {
		clearColorHex: "#70a6d8",
		fogColorHex: spec.fog.day.color,
		fogNear: 22,
		fogFar: 155,
		keyDir: [
			.58,
			.70,
			.42
		],
		directionalCount: 1
	};
	const applyTimeOfDay = (time, targetScene) => {
		const p = getLightingRigParams(spec, time);
		keyLight.color.set(p.keyHex);
		keyLight.intensity = p.keyIntensity;
		const kLen = Math.hypot(p.keyPos[0], p.keyPos[1], p.keyPos[2]) || 1;
		const normKeyDir = [
			p.keyPos[0] / kLen,
			p.keyPos[1] / kLen,
			p.keyPos[2] / kLen
		];
		if (options?.enableShadows) {
			keyLight.shadow.radius = 3.2;
			stabilizeDirectionalShadowFrustum(keyLight, {
				sceneCenter: [
					0,
					0,
					0
				],
				keyDir: normKeyDir,
				shadowSpanM: shadowSpan,
				lightDistanceM: Math.max(18, kLen),
				mapSize: 2048,
				bias: -5e-4,
				normalBias: .02
			});
		} else {
			keyLight.position.set(p.keyPos[0], p.keyPos[1], p.keyPos[2]);
			keyLight.target.position.set(0, 0, 0);
		}
		hemi.color.set(p.hemiSkyHex);
		hemi.groundColor.set(p.hemiGroundHex);
		hemi.intensity = p.hemiIntensity;
		ambient.intensity = p.ambientIntensity;
		bounceFill.color.set(p.bounceHex);
		bounceFill.intensity = p.bounceIntensity;
		for (const item of practicalLights) item.light.intensity = item.baseIntensity * p.practicalMul;
		for (const sm of shaftMats) {
			sm.color.set(p.shaftHex);
			sm.opacity = p.shaftOpacity;
		}
		currentState = {
			clearColorHex: p.clearColorHex,
			fogColorHex: p.fogColorHex,
			fogNear: p.fogNear,
			fogFar: p.fogFar,
			keyDir: normKeyDir,
			directionalCount: 1
		};
		if (targetScene) {
			if (targetScene.background instanceof Color) targetScene.background.set(currentState.clearColorHex);
			else targetScene.background = new Color(currentState.clearColorHex);
			if (targetScene.fog instanceof Fog) {
				targetScene.fog.color.set(currentState.fogColorHex);
				targetScene.fog.near = currentState.fogNear;
				targetScene.fog.far = currentState.fogFar;
			} else targetScene.fog = new Fog(currentState.fogColorHex, currentState.fogNear, currentState.fogFar);
		}
		return currentState;
	};
	applyTimeOfDay(initialTime);
	return {
		group,
		getState: () => currentState,
		applyTimeOfDay,
		setHiddenWalls(hiddenWallIds) {
			for (const item of shaftMeshes) item.mesh.visible = !hiddenWallIds.has(item.wallId);
		}
	};
}

