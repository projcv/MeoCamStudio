// @ts-nocheck
import * as THREE from 'three';
import {
  Group,
  SphereGeometry,
  BufferAttribute,
  MeshBasicMaterial,
  Mesh,
  CircleGeometry,
  OctahedronGeometry,
  PlaneGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  BoxGeometry,
  ConeGeometry,
  Color,
} from 'three';
import type { SceneSpecV3, TimeOfDayV3 } from '../SceneSpec';
import {
  getCrispSceneTexture,
  applyWorldMeterPlaneUVs,
  TEXTURE_CYCLE_METERS,
} from './textures';
import { SceneMaterialPool, SceneGeometryBatcher } from './sceneGeoUtils';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';

export interface BuiltExterior {
  readonly group: THREE.Group;
  readonly applyTimeOfDay: (time: TimeOfDayV3) => void;
}

/**
* SCENE V3 WORLD EXTERIOR & SKY DOME BUILDER (B3)
* Builds a continuous 300m 360-degree seamless exterior world tailored to each of the 6 biomes:
*   village | city_skyline | riverside | forest | campus | temple_hills
* Art-directed with varied multi-story urban facades (window bands, ledges, setbacks, penthouses,
* rooftop water tanks), multi-lobe trees with tropical blooms, detailed Vietnamese cottages,
* and atmospheric depth separation across day, dusk, and night.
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
function getBiomeGroundHex(spec) {
	switch (spec.exterior.biome) {
		case "city_skyline": return "#454c57";
		case "riverside": return "#41718a";
		case "forest": return "#4a6838";
		case "campus": return "#678449";
		case "temple_hills": return "#5c7445";
		default: return "#6d844b";
	}
}
export function buildSceneExterior(
  spec: SceneSpecV3,
  seed: number,
  initialTime: TimeOfDayV3
): BuiltExterior {
	const group = new Group();
	group.name = `exterior_${spec.id}`;
	const rng = makePrng(seed + spec.id.length * 131);
	const skyGeo = new SphereGeometry(165, 24, 16);
	const skyPos = skyGeo.getAttribute("position");
	const skyColors = new Float32Array(skyPos.count * 3);
	skyGeo.setAttribute("color", new BufferAttribute(skyColors, 3));
	const skyMat = new MeshBasicMaterial({
		vertexColors: true,
		side: 1,
		fog: false,
		depthWrite: false
	});
	const skyDome = new Mesh(skyGeo, skyMat);
	skyDome.name = "exterior_sky_dome";
	skyDome.userData = {
		isSky: true,
		nonColliding: true
	};
	group.add(skyDome);
	const orbMat = new MeshBasicMaterial({
		color: "#fff3c4",
		fog: false
	});
	const celestialOrb = new Mesh(new CircleGeometry(6.5, 16), orbMat);
	celestialOrb.name = "exterior_celestial_orb";
	celestialOrb.userData = {
		isSky: true,
		nonColliding: true
	};
	group.add(celestialOrb);
	const starBatch = new SceneGeometryBatcher();
	const starMat = new MeshBasicMaterial({
		color: "#f2f6ff",
		fog: false
	});
	for (let i = 0; i < 48; i++) {
		const theta = rng() * Math.PI * 2;
		const phi = .22 + rng() * .95;
		const r = 152;
		starBatch.add(starMat, new OctahedronGeometry(.4 + rng() * .35, 0), { pos: [
			Math.cos(theta) * Math.cos(phi) * r,
			Math.sin(phi) * r,
			Math.sin(theta) * Math.cos(phi) * r
		] });
	}
	const starGroup = new Group();
	starGroup.name = "exterior_stars";
	starBatch.flushToGroup(starGroup, {
		namePrefix: "star",
		userData: {
			isSky: true,
			nonColliding: true
		},
		castShadow: false,
		receiveShadow: false
	});
	group.add(starGroup);
	const extentM = Math.max(280, spec.exterior.groundExtentM);
	const groundHex = getBiomeGroundHex(spec);
	const groundMat = createStyleToonMaterial({
		color: groundHex,
		map: getCrispSceneTexture(spec.exterior.groundMaterial, groundHex, seed + 211),
		layer: "back"
	});
	const groundGeo = new PlaneGeometry(extentM, extentM, 8, 8);
	applyWorldMeterPlaneUVs(groundGeo, extentM, extentM, Math.min(1, TEXTURE_CYCLE_METERS[spec.exterior.groundMaterial]));
	const groundMesh = new Mesh(groundGeo, groundMat);
	groundMesh.rotation.x = -Math.PI * .5;
	groundMesh.position.y = -.045;
	groundMesh.name = "exterior_world_ground";
	groundMesh.userData = { nonColliding: true };
	group.add(groundMesh);
	const pool = new SceneMaterialPool();
	const worldBatch = new SceneGeometryBatcher();
	const windowLightsBatch = new SceneGeometryBatcher();
	const [r1, r2, r3, r4] = spec.exterior.layersM;
	const minClear = Math.max(spec.dimsReal.w, spec.dimsReal.d) * .65 + 4.8;
	const nearR = Math.max(minClear, r1);
	const midR = Math.max(nearR + 8, r2);
	const farR = Math.max(midR + 14, r3);
	const horizonR = Math.max(farR + 24, r4);
	const biome = spec.exterior.biome;
	const plasterTex = getCrispSceneTexture("plaster_aged", "#ffffff", seed + 307);
	const concreteTex = getCrispSceneTexture("concrete_modern", "#ffffff", seed + 313);
	const treeFoliageA = pool.getToon({
		color: biome === "forest" ? "#345e33" : "#43763e",
		layer: "back"
	});
	const treeFoliageB = pool.getToon({
		color: "#5c8f4a",
		layer: "back"
	});
	const treeFoliageSun = pool.getToon({
		color: "#7da852",
		layer: "back"
	});
	const bloomRedMat = pool.getToon({
		color: "#d44b3b",
		layer: "mid"
	});
	const bloomGoldMat = pool.getToon({
		color: "#e6b843",
		layer: "mid"
	});
	const trunkMat = pool.getToon({
		color: "#5b3d25",
		layer: "back"
	});
	const cityPalettes = [
		pool.getToon({
			color: "#d9c6a3",
			map: plasterTex,
			layer: "back"
		}),
		pool.getToon({
			color: "#be7d60",
			map: plasterTex,
			layer: "back"
		}),
		pool.getToon({
			color: "#61778c",
			map: concreteTex,
			layer: "back"
		}),
		pool.getToon({
			color: "#7b9485",
			map: plasterTex,
			layer: "back"
		}),
		pool.getToon({
			color: "#cfb58d",
			map: plasterTex,
			layer: "back"
		}),
		pool.getToon({
			color: "#8a929e",
			map: concreteTex,
			layer: "back"
		})
	];
	const ledgeMat = pool.getToon({
		color: "#e8dec9",
		layer: "back"
	});
	const dayGlassMat = pool.getToon({
		color: "#334d63",
		layer: "back"
	});
	const steelTankMat = pool.getToon({
		color: "#bcc5ce",
		layer: "back"
	});
	const wallLightMat = pool.getToon({
		color: "#e1d3b4",
		map: plasterTex,
		layer: "back"
	});
	const wallWarmMat = pool.getToon({
		color: "#cfa97c",
		map: plasterTex,
		layer: "back"
	});
	const roofTileMat = pool.getToon({
		color: "#b55233",
		layer: "back"
	});
	const roofDarkMat = pool.getToon({
		color: "#455161",
		layer: "back"
	});
	const hillNearMat = pool.getToon({
		color: biome === "city_skyline" ? "#4d5c70" : "#4c7146",
		layer: "back"
	});
	const hillFarMat = pool.getToon({
		color: biome === "city_skyline" ? "#3d4c63" : "#5e7d7b",
		layer: "back"
	});
	const litWinWarm = pool.getToon({
		color: "#ffd782",
		emissive: "#ffbd57",
		emissiveIntensity: .85,
		layer: "mid"
	});
	const litWinCool = pool.getToon({
		color: "#9ee6ff",
		emissive: "#6ad5ff",
		emissiveIntensity: .72,
		layer: "mid"
	});
	const addMultiLobeTree = (tx, tz, scale, withBloom = "none") => {
		const trunkH = 2.4 * scale;
		worldBatch.add(trunkMat, new CylinderGeometry(.14 * scale, .24 * scale, trunkH, 6), { pos: [
			tx,
			trunkH * .5,
			tz
		] });
		worldBatch.add(treeFoliageA, new DodecahedronGeometry(1.45 * scale, 0), { pos: [
			tx,
			trunkH + .9 * scale,
			tz
		] });
		worldBatch.add(treeFoliageB, new DodecahedronGeometry(1.12 * scale, 0), { pos: [
			tx + .75 * scale,
			trunkH + .55 * scale,
			tz + .4 * scale
		] });
		worldBatch.add(treeFoliageSun, new DodecahedronGeometry(.95 * scale, 0), { pos: [
			tx - .65 * scale,
			trunkH + 1.1 * scale,
			tz - .35 * scale
		] });
		if (withBloom !== "none") {
			const bMat = withBloom === "red" ? bloomRedMat : bloomGoldMat;
			worldBatch.add(bMat, new DodecahedronGeometry(.75 * scale, 0), { pos: [
				tx + .35 * scale,
				trunkH + 1.35 * scale,
				tz + .3 * scale
			] });
		}
	};
	if (biome === "city_skyline") {
		const blockCount = 28;
		for (let i = 0; i < blockCount; i++) {
			const ang = i / blockCount * Math.PI * 2 + (rng() - .5) * .08;
			const isNear = i % 2 === 0;
			const dist = isNear ? nearR + 2 + rng() * 6 : midR + rng() * 15;
			const bw = 4.4 + rng() * 5.2;
			const bd = 4.2 + rng() * 4.6;
			const bh = isNear ? 8 + rng() * 9.5 : 14.5 + rng() * 21;
			const bx = Math.cos(ang) * dist;
			const bz = Math.sin(ang) * dist;
			const bMat = cityPalettes[i % cityPalettes.length];
			const rotY = -ang;
			worldBatch.add(bMat, new BoxGeometry(bw, bh, bd), {
				pos: [
					bx,
					bh * .5 - .04,
					bz
				],
				rot: [
					0,
					rotY,
					0
				]
			});
			worldBatch.add(ledgeMat, new BoxGeometry(bw + .32, .35, bd + .32), {
				pos: [
					bx,
					bh + .14,
					bz
				],
				rot: [
					0,
					rotY,
					0
				]
			});
			if (i % 3 === 0) {
				const capH = 2.4 + rng() * 2.2;
				worldBatch.add(roofDarkMat, new BoxGeometry(bw * .62, capH, bd * .62), {
					pos: [
						bx,
						bh + capH * .5,
						bz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
			} else if (i % 3 === 1 && isNear) worldBatch.add(roofTileMat, new ConeGeometry(Math.max(bw, bd) * .72, 2.2, 4), {
				pos: [
					bx,
					bh + 1.15,
					bz
				],
				rot: [
					0,
					rotY + Math.PI * .25,
					0
				]
			});
			else {
				worldBatch.add(steelTankMat, new CylinderGeometry(.65, .65, 1.5, 8), { pos: [
					bx,
					bh + .9,
					bz
				] });
				worldBatch.add(roofDarkMat, new CylinderGeometry(.06, .1, 3.6, 6), { pos: [
					bx,
					bh + 2,
					bz
				] });
			}
			const winRows = Math.min(6, Math.max(2, Math.floor((bh - 1.5) / 3.1)));
			for (let r = 0; r < winRows; r++) {
				const wy = 2.5 + r * 3;
				worldBatch.add(dayGlassMat, new BoxGeometry(bw + .1, .85, bd * .76), {
					pos: [
						bx,
						wy,
						bz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				worldBatch.add(dayGlassMat, new BoxGeometry(bw * .76, .85, bd + .1), {
					pos: [
						bx,
						wy,
						bz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				if (r % 2 === 0) worldBatch.add(ledgeMat, new BoxGeometry(bw + .24, .16, bd + .24), {
					pos: [
						bx,
						wy - .52,
						bz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				if ((i + r) % 2 === 0) {
					windowLightsBatch.add((i + r) % 4 === 0 ? litWinCool : litWinWarm, new BoxGeometry(bw * .62, .62, bd + .16), {
						pos: [
							bx,
							wy,
							bz
						],
						rot: [
							0,
							rotY,
							0
						]
					});
					windowLightsBatch.add((i + r) % 3 === 0 ? litWinWarm : litWinCool, new BoxGeometry(bw + .16, .62, bd * .62), {
						pos: [
							bx,
							wy,
							bz
						],
						rot: [
							0,
							rotY,
							0
						]
					});
				}
			}
		}
		for (let t = 0; t < 20; t++) {
			const ang = t / 20 * Math.PI * 2 + .12;
			const dist = nearR - 1 + t % 3 * 2.4;
			const bloom = t % 5 === 0 ? "gold" : t % 7 === 0 ? "red" : "none";
			addMultiLobeTree(Math.cos(ang) * dist, Math.sin(ang) * dist, .95 + t % 3 * .18, bloom);
		}
	} else if (biome === "riverside") {
		const bankZ = -midR - 6;
		worldBatch.add(hillNearMat, new BoxGeometry(190, 1.5, 30), { pos: [
			0,
			.45,
			bankZ - 12
		] });
		for (let i = 0; i < 22; i++) {
			const ang = i / 22 * Math.PI * 2;
			const dist = nearR + 4 + i % 3 * 8;
			const px = Math.cos(ang) * dist;
			const pz = Math.sin(ang) * dist;
			if (pz < -4) {
				if (i % 3 === 0) {
					worldBatch.add(trunkMat, new BoxGeometry(1.45, .36, 4.6), {
						pos: [
							px,
							.08,
							pz
						],
						rot: [
							0,
							ang + .6,
							0
						]
					});
					worldBatch.add(wallWarmMat, new CylinderGeometry(.55, .55, 1.7, 8, 1, false, -Math.PI * .5, Math.PI), {
						pos: [
							px,
							.26,
							pz
						],
						rot: [
							-Math.PI * .5,
							ang + .6,
							0
						],
						order: "YXZ"
					});
				}
			} else {
				addMultiLobeTree(px, pz, 1.15 + i % 2 * .25, i % 6 === 0 ? "gold" : "none");
				if (i % 2 === 0) {
					worldBatch.add(i % 4 === 0 ? wallWarmMat : wallLightMat, new BoxGeometry(4.4, 2.9, 3.6), { pos: [
						px + 3.4,
						1.4,
						pz + 2.4
					] });
					worldBatch.add(roofTileMat, new ConeGeometry(3.4, 1.65, 4), {
						pos: [
							px + 3.4,
							3.6,
							pz + 2.4
						],
						rot: [
							0,
							Math.PI * .25,
							0
						]
					});
					worldBatch.add(dayGlassMat, new BoxGeometry(.9, .85, 3.68), { pos: [
						px + 3.4,
						1.6,
						pz + 2.4
					] });
					windowLightsBatch.add(litWinWarm, new BoxGeometry(.75, .72, 3.74), { pos: [
						px + 3.4,
						1.6,
						pz + 2.4
					] });
				}
			}
		}
	} else if (biome === "forest") {
		const rings = [
			{
				r: nearR + 1.5,
				count: 22,
				hBase: 6.2
			},
			{
				r: midR + 4,
				count: 30,
				hBase: 8.6
			},
			{
				r: farR + 6,
				count: 32,
				hBase: 11.4
			}
		];
		for (const ring of rings) for (let i = 0; i < ring.count; i++) {
			const ang = i / ring.count * Math.PI * 2 + (rng() - .5) * .14;
			const dist = ring.r + (rng() - .5) * 5;
			const tx = Math.cos(ang) * dist;
			const tz = Math.sin(ang) * dist;
			const th = ring.hBase + rng() * 3.8;
			worldBatch.add(trunkMat, new CylinderGeometry(.2, .34, th * .65, 6), { pos: [
				tx,
				th * .32,
				tz
			] });
			if (i % 3 === 0) {
				worldBatch.add(treeFoliageA, new ConeGeometry(2.1 + rng() * .9, th * .68, 7), { pos: [
					tx,
					th * .68,
					tz
				] });
				worldBatch.add(treeFoliageB, new ConeGeometry(1.5 + rng() * .5, th * .45, 7), { pos: [
					tx,
					th * .96,
					tz
				] });
			} else worldBatch.add(i % 2 === 0 ? treeFoliageB : treeFoliageSun, new DodecahedronGeometry(2.3 + rng() * .8, 0), { pos: [
				tx,
				th * .74,
				tz
			] });
		}
	} else {
		const itemCount = 26;
		for (let i = 0; i < itemCount; i++) {
			const ang = i / itemCount * Math.PI * 2 + (rng() - .5) * .1;
			const dist = i % 2 === 0 ? nearR + 2.5 + rng() * 5 : midR + rng() * 11;
			const px = Math.cos(ang) * dist;
			const pz = Math.sin(ang) * dist;
			if (i % 3 !== 0) {
				const bloom = biome === "campus" && i % 3 === 1 ? "red" : i % 5 === 2 ? "gold" : "none";
				addMultiLobeTree(px, pz, 1.15 + rng() * .45, bloom);
			} else {
				const cw = 5 + rng() * 3.4;
				const cd = 4 + rng() * 2.2;
				const ch = biome === "campus" ? 5.4 : 3.2 + rng() * 1.4;
				const houseMat = i % 2 === 0 ? wallLightMat : wallWarmMat;
				const rotY = -ang + Math.PI * .5;
				worldBatch.add(houseMat, new BoxGeometry(cw, ch, cd), {
					pos: [
						px,
						ch * .5,
						pz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				worldBatch.add(ledgeMat, new BoxGeometry(cw + .25, .18, cd + .25), {
					pos: [
						px,
						ch - .08,
						pz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				worldBatch.add(roofTileMat, new ConeGeometry(Math.max(cw, cd) * .8, 1.95, 4), {
					pos: [
						px,
						ch + .95,
						pz
					],
					rot: [
						0,
						rotY + Math.PI * .25,
						0
					]
				});
				worldBatch.add(dayGlassMat, new BoxGeometry(cw * .54, .84, cd + .08), {
					pos: [
						px,
						ch * .54,
						pz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
				windowLightsBatch.add(litWinWarm, new BoxGeometry(cw * .46, .7, cd + .12), {
					pos: [
						px,
						ch * .54,
						pz
					],
					rot: [
						0,
						rotY,
						0
					]
				});
			}
		}
	}
	const ridgeCount = 24;
	for (let i = 0; i < ridgeCount; i++) {
		const ang = i / ridgeCount * Math.PI * 2;
		const distNear = farR + 8 + i % 3 * 6;
		const distFar = horizonR + 14 + i % 2 * 12;
		if (biome === "city_skyline") {
			const tw = 9 + i % 4 * 3;
			const th = 22 + i % 5 * 9;
			const tx = Math.cos(ang) * distFar;
			const tz = Math.sin(ang) * distFar;
			worldBatch.add(i % 2 === 0 ? hillFarMat : hillNearMat, new BoxGeometry(tw, th, tw), {
				pos: [
					tx,
					th * .5 - .1,
					tz
				],
				rot: [
					0,
					-ang,
					0
				]
			});
			if (i % 2 === 0) worldBatch.add(hillFarMat, new BoxGeometry(tw * .58, th * .22, tw * .58), {
				pos: [
					tx,
					th + th * .1,
					tz
				],
				rot: [
					0,
					-ang,
					0
				]
			});
		} else {
			const hillH1 = 10 + i % 4 * 4.5;
			worldBatch.add(hillNearMat, new ConeGeometry(18 + i % 3 * 5, hillH1, 7), { pos: [
				Math.cos(ang) * distNear,
				hillH1 * .45 - .2,
				Math.sin(ang) * distNear
			] });
			const hillH2 = 18 + (i + 2) % 4 * 6.5;
			worldBatch.add(hillFarMat, new ConeGeometry(28 + i % 3 * 7, hillH2, 7), { pos: [
				Math.cos(ang + .13) * distFar,
				hillH2 * .45 - .2,
				Math.sin(ang + .13) * distFar
			] });
		}
	}
	worldBatch.flushToGroup(group, {
		namePrefix: "exterior_world",
		userData: { nonColliding: true },
		castShadow: false,
		receiveShadow: false
	});
	const distantLightsGroup = new Group();
	distantLightsGroup.name = "exterior_distant_lights";
	windowLightsBatch.flushToGroup(distantLightsGroup, {
		namePrefix: "distant_light",
		userData: { nonColliding: true },
		castShadow: false,
		receiveShadow: false
	});
	group.add(distantLightsGroup);
	const tmpTop = new Color();
	const tmpHor = new Color();
	const tmpBot = new Color();
	const tmpMix = new Color();
	const applyTimeOfDay = (time) => {
		const fogSpec = spec.fog[time];
		tmpTop.set(fogSpec.skyTop);
		tmpHor.set(fogSpec.skyHorizon);
		tmpBot.set(fogSpec.color).lerp(tmpHor, .35);
		const colAttr = skyGeo.getAttribute("color");
		for (let i = 0; i < skyPos.count; i++) {
			const ny = skyPos.getY(i) / 165;
			if (ny >= 0) {
				const t = Math.pow(Math.min(1, ny), .62);
				tmpMix.copy(tmpHor).lerp(tmpTop, t);
			} else {
				const t = Math.min(1, -ny * 3);
				tmpMix.copy(tmpHor).lerp(tmpBot, t);
			}
			colAttr.setXYZ(i, tmpMix.r, tmpMix.g, tmpMix.b);
		}
		colAttr.needsUpdate = true;
		if (time === "day") {
			celestialOrb.position.set(62, 92, -98);
			orbMat.color.set("#fff6d1");
			starGroup.visible = false;
			distantLightsGroup.visible = false;
		} else if (time === "dusk") {
			celestialOrb.position.set(-88, 34, -108);
			orbMat.color.set("#ff9955");
			starGroup.visible = false;
			distantLightsGroup.visible = true;
			litWinWarm.emissiveIntensity = .68;
			litWinCool.emissiveIntensity = .55;
		} else {
			celestialOrb.position.set(-54, 86, -112);
			orbMat.color.set("#e8f1ff");
			starGroup.visible = spec.exterior.hasStarsAtNight;
			distantLightsGroup.visible = spec.exterior.hasDistantVillageLights || biome === "city_skyline";
			litWinWarm.emissiveIntensity = .95;
			litWinCool.emissiveIntensity = .85;
		}
		celestialOrb.lookAt(0, 0, 0);
	};
	applyTimeOfDay(initialTime);
	return {
		group,
		applyTimeOfDay
	};
}

