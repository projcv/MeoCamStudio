// @ts-nocheck
import * as THREE from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  SphereGeometry,
  Group,
  Vector2,
  LatheGeometry,
  Mesh,
  CylinderGeometry,
  BoxGeometry,
  TorusGeometry,
  ConeGeometry,
  MathUtils,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
  CapsuleGeometry,
  QuadraticBezierCurve3,
  CircleGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_TOKENS } from '../tokens';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { CharacterWorkshopSpec } from '../spec/CharacterSpec';
import { resolveSpec, type ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { createCharacterToonMat, createDeformedOutlineMesh } from './toonHelpers';
import { getCachedOutfitTextureV2 } from './textures';
import { buildBody } from './buildBody';
import { buildHead, evaluateDeformedHeadPoint } from './buildHead';
import { buildFace } from './buildFace';
import { buildLimbs } from './buildLimbs';
import {
  applyCharacterSecondaryAnim,
  type CharacterActionMode,
  type CharacterAnimParts,
} from '../anim/secondaryAnim';
import { computeSpecSignature } from './signature';
import { hashString } from '../testkit';

export interface BuiltCharacter {
  readonly root: THREE.Group;
  readonly resolved: ResolvedCharacterSpec;
  readonly signature: string;
  readonly anchors: any;
  readonly animParts: CharacterAnimParts;
  readonly stats: {
    readonly drawCalls: number;
    readonly vertexCount: number;
    readonly meshCount: number;
    readonly uniqueTextures: number;
    readonly faceSurfaceErrorMaxH: number;
  };
  readonly applyAction: (frame: number, action?: CharacterActionMode, wind?: number) => void;
  readonly applyFaceState: (opts: {
    expression?: any;
    viseme?: any;
    headYawRelativeToCameraDeg?: number;
    frame?: number;
    blinkClosed?: boolean;
  }) => { slideDeg: number; farEyeHidden: boolean; g12Contrast: number };
  readonly dispose: () => void;
}

/**
* SINGLE SOURCE OF TRUTH — CHARACTER WORKSHOP 3D BUILDER (C1–C11)
* Pure deterministic function: `buildCharacter(spec, opts?)`
* Drives Character Creator viewport, 24 archetypes, Character Sheet PNG exporter,
* CLI audits, and all automated C1–C11 gates.
*/
var _liveGeometries = 0;
var _liveMaterials = 0;
var _liveTextures = 0;
export function diffCharacterSpecs(baseSpec, currentSpec) {
	const ra = resolveSpec(baseSpec);
	const rb = resolveSpec(currentSpec);
	const diffs = [];
	for (const k of [
		"archetype",
		"rigStyle",
		"bodyType",
		"headShape",
		"eyeStyle",
		"brow",
		"expression",
		"viseme",
		"headwear",
		"outfit",
		"footwear",
		"hands",
		"heightScale",
		"accessories",
		"palette",
		"catFeatures"
	]) {
		const aStr = typeof ra.spec[k] === "object" ? JSON.stringify(ra.spec[k]) : String(ra.spec[k]);
		const bStr = typeof rb.spec[k] === "object" ? JSON.stringify(rb.spec[k]) : String(rb.spec[k]);
		if (aStr !== bStr) diffs.push({
			slot: String(k),
			baseValue: aStr,
			currentValue: bStr
		});
	}
	return diffs;
}
/** Merges multiple geometries safely into 1 low-vertex draw call and disposes inputs (fast O(N)) */
function mergeParts(geoms) {
	const allIndexed = geoms.every((g) => g.index !== null);
	const prepped = geoms.map((g) => {
		const out = allIndexed ? g.clone() : g.index ? g.toNonIndexed() : g.clone();
		if (!out.getAttribute("normal")) out.computeVertexNormals();
		if (!out.getAttribute("uv")) {
			const count = out.getAttribute("position").count;
			out.setAttribute("uv", new BufferAttribute(new Float32Array(count * 2), 2));
		}
		g.dispose();
		return out;
	});
	const merged = mergeGeometries(prepped, false);
	for (const p of prepped) p.dispose();
	if (!merged) throw new Error("[buildCharacter] mergeParts failed");
	merged.computeBoundingBox();
	merged.computeBoundingSphere();
	return merged;
}
/**
* Builds a smooth, contoured cap/hair dome hugging ANY deformed head shape with exact clearance.
* Guarantees the front hairline stays strictly ABOVE the eyebrows (`frontMinEl >= 0.44 rad`),
* while wrapping naturally lower around the sides and back of the skull (`backMinEl`).
*/
function buildDeformedCapGeometry(headParams, headRadius, clearance, frontMinElRad, backMinElRad, radialSegs = 18, ringSegs = 7) {
	const positions = [];
	const uvs = [];
	const indices = [];
	const rimPoints = [];
	const evalRimTheta = (phi) => {
		const blend = .5 * (1 + Math.cos(phi));
		const smooth = blend * blend * (3 - 2 * blend);
		const frontMaxTheta = Math.PI * .5 - frontMinElRad;
		const backMaxTheta = Math.PI * .5 - backMinElRad;
		return backMaxTheta + (frontMaxTheta - backMaxTheta) * smooth;
	};
	for (let r = 0; r <= ringSegs; r++) {
		const frac = r / ringSegs;
		for (let s = 0; s <= radialSegs; s++) {
			const u = s / radialSegs;
			const phi = u * Math.PI * 2;
			const theta = frac * evalRimTheta(phi);
			const sinT = Math.sin(theta);
			const p = evaluateDeformedHeadPoint(sinT * Math.sin(phi), Math.cos(theta), sinT * Math.cos(phi), headParams, headRadius);
			const dir = p.clone().normalize();
			p.addScaledVector(dir, clearance);
			positions.push(p.x, p.y, p.z);
			uvs.push(u, 1 - frac);
			if (r === ringSegs && s < radialSegs) rimPoints.push(p.clone());
		}
	}
	const stride = radialSegs + 1;
	for (let r = 0; r < ringSegs; r++) for (let s = 0; s < radialSegs; s++) {
		const a = r * stride + s;
		const b = a + 1;
		const c = (r + 1) * stride + s;
		const d = c + 1;
		indices.push(a, c, b);
		indices.push(b, c, d);
	}
	const geom = new BufferGeometry();
	geom.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geom.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
	geom.setIndex(indices);
	geom.computeVertexNormals();
	geom.computeBoundingBox();
	geom.computeBoundingSphere();
	return {
		geom,
		rimPoints
	};
}
/** Builds a smooth, plush, 100% indexed 3D cat ear (rounded front-to-back profile, never a flat pyramid) */
function buildSculptedCatEarGeom(baseW, height, depth) {
	const geo = new SphereGeometry(1, 12, 8);
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		const z = pos.getZ(i);
		const ny = Math.max(0, Math.min(1, (y + 1) * .5));
		const wHalf = baseW * .52 * Math.pow(Math.max(.08, 1 - ny * .86), .78);
		const dHalf = depth * (.92 - ny * .45);
		pos.setXYZ(i, x * wHalf, ny * height - height * .14, z * dHalf);
	}
	pos.needsUpdate = true;
	geo.computeVertexNormals();
	return geo;
}
function buildOutfitLayers(resolved, _ownedTextures) {
	const group = new Group();
	group.name = "outfit_layers_group";
	const hemChain = [];
	const o = resolved.outfit.params;
	const { torsoH, legLen } = resolved.derived;
	const { profile, depthRatio } = resolved.body.params;
	const pal = resolved.spec.palette;
	const torsoR = (t) => sampleBodyProfileRadius(profile, Math.max(0, Math.min(1, t))) + o.shellOffsetH;
	const torsoFrontZ = (t) => torsoR(t) * depthRatio;
	const shellMat = createCharacterToonMat("#ffffff", { map: getCachedOutfitTextureV2(resolved.slotCacheKeys.outfitTexture, o.pattern, {
		main: pal.main,
		secondary: pal.secondary,
		accent: pal.accent,
		skin: pal.skin
	}, resolved.spec.seed) });
	const secMat = createCharacterToonMat(pal.secondary);
	const accMat = createCharacterToonMat(pal.accent);
	const darkMat = createCharacterToonMat("#241e1b");
	createCharacterToonMat("#f3efe6");
	const isCapsule = resolved.spec.rigStyle === "capsule_noodle";
	let shellGeo;
	if (isCapsule) {
		const midR = sampleBodyProfileRadius(profile, .52);
		const capR = Math.max(.22, Math.min(.36, midR * .92)) + Math.max(.016, o.shellOffsetH * .8);
		const capStraight = Math.max(.18, torsoH - capR * 1.45);
		shellGeo = new CapsuleGeometry(capR, capStraight, 10, 20);
		shellGeo.scale(1, 1, Math.min(.96, Math.max(.82, depthRatio + .08)));
		shellGeo.translate(0, torsoH * .49, 0);
	} else {
		const pts = [];
		const segs = 12;
		const shellBottomY = -.02;
		const botBaseR = sampleBodyProfileRadius(profile, 0);
		pts.push(new Vector2(Math.max(.05, botBaseR * .72), shellBottomY));
		for (let i = 0; i <= segs; i++) {
			const t = i / segs;
			const y = shellBottomY + t * (torsoH - shellBottomY);
			const baseR = sampleBodyProfileRadius(profile, Math.max(0, Math.min(1, y / Math.max(.1, torsoH))));
			const flare = (1 - t) * o.hemFlare * .32;
			pts.push(new Vector2(Math.max(.08, baseR + o.shellOffsetH + flare), y));
		}
		const topNeckOpenR = Math.max(.085, sampleBodyProfileRadius(profile, .98) * .62);
		pts.push(new Vector2(topNeckOpenR, torsoH + .01));
		shellGeo = new LatheGeometry(pts, 18, Math.PI, Math.PI * 2);
		shellGeo.scale(1, 1, depthRatio);
	}
	if (!isCapsule && o.collar === "hood") {
		const neckR0 = sampleBodyProfileRadius(profile, .96) + o.shellOffsetH;
		const hoodGeo = new SphereGeometry(neckR0 * 1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * .62);
		hoodGeo.rotateX(-.78);
		hoodGeo.scale(1.06, .85, .95);
		hoodGeo.translate(0, torsoH - .04, -torsoFrontZ(.92) - .055);
		shellGeo = mergeParts([shellGeo, hoodGeo]);
	}
	shellGeo.computeVertexNormals();
	const shellMesh = new Mesh(shellGeo, shellMat);
	shellMesh.name = `outfit_shell_${resolved.outfit.id}`;
	shellMesh.castShadow = true;
	group.add(shellMesh, createDeformedOutlineMesh(shellGeo, isCapsule ? .02 : .016, "outfit_shell_outline"));
	if (isCapsule) {
		// Clean minimalist Capsule-Noodle collar ring + optional waistband accent
		const midR = sampleBodyProfileRadius(profile, .52);
		const capR = Math.max(.22, Math.min(.36, midR * .92)) + Math.max(.016, o.shellOffsetH * .8);
		const capDepth = Math.min(.96, Math.max(.82, depthRatio + .08));
		const collarGeo = new TorusGeometry(capR * .54, .028, 8, 18);
		collarGeo.rotateX(Math.PI * .5);
		collarGeo.scale(1, 1, capDepth);
		collarGeo.translate(0, torsoH * .92, 0);
		const collarMesh = new Mesh(collarGeo, accMat);
		collarMesh.name = "capsule_collar_accent";
		group.add(collarMesh);
		if (o.hasSash) {
			const beltGeo = new CylinderGeometry(capR * 1.03, capR * 1.03, .085, 20);
			beltGeo.scale(1, 1, capDepth);
			beltGeo.translate(0, torsoH * .34, 0);
			const beltMesh = new Mesh(beltGeo, secMat);
			beltMesh.name = "capsule_belt_accent";
			group.add(beltMesh);
		}
		return {
			group,
			hemChain
		};
	}
	const neckR = sampleBodyProfileRadius(profile, .96) + o.shellOffsetH;
	const accDetailParts = [];
	const secDetailParts = [];
	const darkDetailParts = [];
	const whiteDetailParts = [];
	if (o.collar === "mandarin") {
		const colGeo = new CylinderGeometry(neckR * .76, neckR * .84, .11, 16);
		colGeo.scale(1, 1, depthRatio);
		colGeo.translate(0, torsoH + .035, 0);
		accDetailParts.push(colGeo);
	} else if (o.collar === "lapel") {
		const lapelZ = torsoFrontZ(.86) + .016;
		for (const side of [-1, 1]) {
			const lapel = new BoxGeometry(.085, .24, .032);
			lapel.rotateZ(-side * .32);
			lapel.rotateX(-.14);
			lapel.translate(side * .095, torsoH - .11, lapelZ);
			secDetailParts.push(lapel);
		}
	} else if (o.collar === "hood") {} else if (o.collar === "square_yem") {
		const yemR = torsoR(.66) + .012;
		const yemGeo = new CylinderGeometry(yemR * .96, yemR * 1.02, torsoH * .48, 12, 1, true, -.46, .92);
		yemGeo.scale(1, 1, depthRatio);
		yemGeo.translate(0, torsoH * .64, .008);
		accDetailParts.push(yemGeo);
	} else if (o.collar === "round") {
		const ringGeo = new TorusGeometry(neckR * .78, .024, 8, 18);
		ringGeo.rotateX(Math.PI * .5);
		ringGeo.scale(1, 1, depthRatio);
		ringGeo.translate(0, torsoH + .005, 0);
		accDetailParts.push(ringGeo);
	}
	if (o.hasSash) {
		const waistR = torsoR(.38) + .016;
		const beltGeo = new CylinderGeometry(waistR, waistR * 1.02, .095, 18);
		beltGeo.scale(1, 1, depthRatio);
		beltGeo.translate(0, torsoH * .38, 0);
		const knotParts = [beltGeo];
		if (o.sashStyle === "cloth_tie" || o.sashStyle === "mandarin_jade") {
			const knotZ = torsoFrontZ(.38) + .032;
			const knot = new SphereGeometry(.068, 8, 8);
			knot.scale(1.15, .92, .65);
			knot.translate(.05, torsoH * .37, knotZ);
			knotParts.push(knot);
			const tie = new BoxGeometry(.065, .16, .024);
			tie.rotateZ(-.18);
			tie.translate(.08, torsoH * .25, knotZ + .005);
			knotParts.push(tie);
		}
		if (o.sashStyle === "mandarin_jade") {
			const beltMesh = new Mesh(mergeParts(knotParts), createCharacterToonMat("#eab308"));
			beltMesh.castShadow = true;
			group.add(beltMesh);
		} else if (o.sashStyle === "armor_belt") darkDetailParts.push(...knotParts);
		else accDetailParts.push(...knotParts);
	}
	const hemDrop = o.length === "floor" ? legLen * .92 : o.length === "knee" ? legLen * .56 : o.hemStyle === "tunic_flaps" || o.hemStyle === "ragged" ? legLen * .34 : 0;
	if (hemDrop > .05) {
		const baseR = torsoR(.05);
		const segCount = o.length === "floor" ? 2 : 1;
		const segH = hemDrop / segCount;
		let parentObj = group;
		if (o.hemStyle === "split_four") {
			const innerGeo = new CylinderGeometry(baseR * .9, (baseR + o.hemFlare) * .96, hemDrop * .98, 16, 1, true);
			innerGeo.scale(1, 1, depthRatio);
			innerGeo.translate(0, .02 - hemDrop * .49, 0);
			group.add(new Mesh(innerGeo, createCharacterToonMat(pal.secondary, { side: 2 })));
		}
		for (let i = 0; i < segCount; i++) {
			const segPivot = new Group();
			segPivot.name = `hem_chain_seg_${i}`;
			segPivot.position.y = i === 0 ? .02 : -segH;
			const rTop = baseR + i / segCount * o.hemFlare;
			const rBot = baseR + (i + 1) / segCount * o.hemFlare;
			if (o.hemStyle === "split_two") {
				const rTopFlared = rTop + i / segCount * .045;
				const rBotFlared = rBot + (i + 1) / segCount * .045;
				const frontArc = new CylinderGeometry(rTopFlared, rBotFlared, segH * 1.05, 10, 1, true, -.88, 1.76);
				frontArc.scale(1, 1, depthRatio);
				frontArc.translate(0, -segH * .5, .015);
				const backArc = new CylinderGeometry(rTopFlared, rBotFlared, segH * 1.05, 10, 1, true, Math.PI - .88, 1.76);
				backArc.scale(1, 1, depthRatio);
				backArc.translate(0, -segH * .5, -.015);
				const panelsMesh = new Mesh(mergeParts([frontArc, backArc]), createCharacterToonMat(pal.main, { side: 2 }));
				panelsMesh.castShadow = true;
				segPivot.add(panelsMesh);
			} else if (o.hemStyle === "split_four") {
				const flapGeos = [];
				for (const startAng of [
					-.72,
					.08,
					Math.PI - .72,
					Math.PI + .08
				]) {
					const fl = new CylinderGeometry(rTop + .012, rBot + .018, segH * 1.04, 6, 1, true, startAng, .64);
					fl.scale(1, 1, depthRatio);
					fl.translate(0, -segH * .5, 0);
					flapGeos.push(fl);
				}
				const flapsMesh = new Mesh(mergeParts(flapGeos), createCharacterToonMat(pal.main, { side: 2 }));
				segPivot.add(flapsMesh);
			} else {
				const cylGeo = new CylinderGeometry(rTop, rBot, segH * 1.04, 18);
				cylGeo.scale(1, 1, depthRatio);
				const segMesh = new Mesh(cylGeo, o.lower === "skirt" ? secMat : shellMat);
				segMesh.position.y = -segH * .5;
				segMesh.castShadow = true;
				segPivot.add(segMesh);
			}
			parentObj.add(segPivot);
			hemChain.push(segPivot);
			parentObj = segPivot;
		}
	}
	const chestZ64 = torsoFrontZ(.64) + .018;
	for (const ov of o.overlays) if (ov === "shoulder_pauldrons") {
		const shR = torsoR(resolved.body.params.shoulderT) + .03;
		for (const side of [-1, 1]) {
			const pauldron = new SphereGeometry(.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * .62);
			pauldron.scale(1.18, .78, 1.12);
			pauldron.rotateZ(-side * .25);
			pauldron.translate(side * shR, torsoH * .85, 0);
			accDetailParts.push(pauldron);
		}
	} else if (ov === "chest_plate") {
		const rPlate = torsoR(.64) + .022;
		const plate = new CylinderGeometry(rPlate * .97, rPlate * 1.02, torsoH * .36, 12, 1, false, -.58, 1.16);
		plate.scale(1, 1, depthRatio);
		plate.translate(0, torsoH * .64, .008);
		accDetailParts.push(plate);
	} else if (ov === "court_rank_badge") {
		const badge = new BoxGeometry(.24, .24, .024);
		badge.translate(0, torsoH * .62, chestZ64);
		accDetailParts.push(badge);
	} else if (ov === "neck_tie") {
		const maxTieZ = Math.max(torsoFrontZ(.55), torsoFrontZ(.75), torsoFrontZ(.85)) + .016;
		const knot = new BoxGeometry(.068, .068, .034);
		knot.rotateZ(Math.PI * .25);
		knot.translate(0, torsoH * .84, maxTieZ);
		const blade = new ConeGeometry(.048, .36, 4);
		blade.rotateZ(Math.PI);
		blade.scale(1, 1, .35);
		blade.translate(0, torsoH * .62, maxTieZ);
		accDetailParts.push(knot, blade);
	} else if (ov === "red_pioneer_scarf") {
		const kerchiefZ = Math.max(torsoFrontZ(.76), torsoFrontZ(.86)) + .018;
		const kerchief = new ConeGeometry(.145, .26, 3);
		kerchief.rotateZ(Math.PI);
		kerchief.scale(1, 1, .32);
		kerchief.translate(0, torsoH * .77, kerchiefZ);
		const kMesh = new Mesh(kerchief, createCharacterToonMat("#dc2626"));
		group.add(kMesh);
	} else if (ov === "stethoscope") {
		const stethZ = torsoFrontZ(.8) + .016;
		const tube = new TorusGeometry(.14, .016, 6, 16, Math.PI * 1.2);
		tube.rotateZ(Math.PI * .9);
		tube.translate(0, torsoH * .8, stethZ);
		const bell = new CylinderGeometry(.032, .032, .018, 10);
		bell.rotateX(Math.PI * .5);
		bell.translate(.11, torsoH * .64, torsoFrontZ(.64) + .022);
		darkDetailParts.push(tube, bell);
	} else if (ov === "apron_bib") {
		const bibR = torsoR(.56) + .014;
		const bib = new CylinderGeometry(bibR * .98, bibR * 1.02, torsoH * .56, 12, 1, true, -.52, 1.04);
		bib.scale(1, 1, depthRatio);
		bib.translate(0, torsoH * .54, .008);
		whiteDetailParts.push(bib);
	} else if (ov === "kangaroo_pocket") {
		const pktR = torsoR(.28) + .018;
		const pkt = new CylinderGeometry(pktR, pktR * 1.02, torsoH * .2, 10, 1, false, -.5, 1);
		pkt.scale(1, 1, depthRatio);
		pkt.translate(0, torsoH * .27, .01);
		secDetailParts.push(pkt);
	} else if (ov === "muscle_chest_sculpt") {
		// Subtle 3D pectoral & trapezius volume boost for muscular/tattooed bare chests (uses skin tone, zero clipping)
		const skinMat = createCharacterToonMat(pal.skin);
		const isMuscular = resolved.body.id === "muscular_titan" || resolved.body.id === "soldier_broad" || resolved.body.id === "stocky_worker";
		const pecScale = isMuscular ? 1.16 : 0.92;
		const chestZ = torsoFrontZ(.73) + .004;
		const pecParts = [];
		for (const side of [-1, 1]) {
			const pec = new SphereGeometry(.135 * pecScale, 10, 8);
			pec.scale(1.18, .72, .44);
			pec.translate(side * (.145 * pecScale), torsoH * .73, chestZ);
			pecParts.push(pec);
			// Sculpted trapezius shoulder slopes
			const trap = new SphereGeometry(.11 * pecScale, 8, 6);
			trap.scale(1.25, .62, .78);
			trap.rotateZ(-side * .38);
			trap.translate(side * (torsoR(.90) * .62), torsoH * .93, 0);
			pecParts.push(trap);
		}
		if (o.pattern === "tattoo_dragon" || o.pattern === "tattoo_tiger") {
			const muscleMesh = new Mesh(mergeParts(pecParts), createCharacterToonMat(pal.skin));
			muscleMesh.name = "muscle_chest_volume";
			muscleMesh.castShadow = true;
			group.add(muscleMesh);
		} else {
			const trapOnly = pecParts.filter((_, idx) => idx % 2 === 1);
			const trapMesh = new Mesh(mergeParts(trapOnly), skinMat);
			trapMesh.name = "muscle_traps_volume";
			trapMesh.castShadow = true;
			group.add(trapMesh);
		}
	} else if (ov === "gym_tank_straps") {
		const shR = torsoR(.84);
		for (const side of [-1, 1]) {
			const strap = new BoxGeometry(.075, torsoH * .24, .035);
			strap.translate(side * (shR * .48), torsoH * .86, torsoFrontZ(.84) + .008);
			secDetailParts.push(strap);
		}
	} else if (ov === "reflective_stripe") {
		const rStr = torsoR(.48) + .014;
		const bar = new CylinderGeometry(rStr, rStr, .06, 18, 1, true);
		bar.scale(1, 1, depthRatio);
		bar.translate(0, torsoH * .48, 0);
		group.add(new Mesh(bar, createCharacterToonMat("#e2f564", { side: 2 })));
	} else if (ov === "fabric_patches") {
		const placePatch = (t, phi, w, h, tiltZ) => {
			const r = torsoR(t) + .014;
			const px = r * Math.sin(phi);
			const py = torsoH * t;
			const pz = r * depthRatio * Math.cos(phi);
			const gPatch = new BoxGeometry(w, h, .016);
			gPatch.rotateZ(tiltZ);
			gPatch.rotateY(phi * .72);
			gPatch.translate(px, py, pz);
			return gPatch;
		};
		secDetailParts.push(placePatch(.68, -.38, .1, .095, .1));
		accDetailParts.push(placePatch(.74, .42, .09, .09, -.14));
	} else if (ov === "fur_shoulder_pelt") {
		const shR = torsoR(.86) + .035;
		const pelt = new SphereGeometry(.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * .65);
		pelt.scale(1.22, .65, 1.15);
		pelt.rotateZ(.28);
		pelt.translate(-shR * .82, torsoH * .88, .02);
		accDetailParts.push(pelt);
		const sashStrip = new BoxGeometry(.09, torsoH * .68, .036);
		sashStrip.rotateZ(-.54);
		sashStrip.translate(-.04, torsoH * .66, chestZ64 + .014);
		darkDetailParts.push(sashStrip);
	} else if (ov === "ammo_pouches") {
		const beltZ = torsoFrontZ(.38) + .036;
		for (const side of [-1, 1]) {
			const pouch = new BoxGeometry(.105, .115, .056);
			pouch.rotateY(side * .28);
			pouch.translate(side * .155, torsoH * .37, beltZ);
			darkDetailParts.push(pouch);
		}
	} else if (ov === "captain_epaulets") {
		const shR = torsoR(resolved.body.params.shoulderT) + .028;
		for (const side of [-1, 1]) {
			const ep = new BoxGeometry(.16, .042, .11);
			ep.rotateZ(-side * .16);
			ep.translate(side * shR, torsoH * .9, 0);
			accDetailParts.push(ep);
		}
	} else if (ov === "overall_straps") {
		const bibZ = torsoFrontZ(.68) + .016;
		for (const side of [-1, 1]) {
			const strap = new BoxGeometry(.052, torsoH * .36, .024);
			strap.translate(side * .11, torsoH * .82, bibZ);
			secDetailParts.push(strap);
		}
	}
	if (accDetailParts.length > 0) {
		const m = new Mesh(mergeParts(accDetailParts), accMat);
		m.castShadow = true;
		group.add(m);
	}
	if (secDetailParts.length > 0) {
		const m = new Mesh(mergeParts(secDetailParts), secMat);
		m.castShadow = true;
		group.add(m);
	}
	if (darkDetailParts.length > 0) group.add(new Mesh(mergeParts(darkDetailParts), darkMat));
	if (whiteDetailParts.length > 0) group.add(new Mesh(mergeParts(whiteDetailParts), createCharacterToonMat("#f3efe6", { side: 2 })));
	return {
		group,
		hemChain
	};
}
function buildHeadwearGroup(resolved) {
	const g = new Group();
	g.name = `headwear_${resolved.headwear.id}`;
	const hw = resolved.headwear.params;
	if (hw.kind === "none") return { group: g };
	const rx = resolved.derived.headRadiusX;
	const ry = resolved.derived.headRadiusY;
	const rz = resolved.derived.headRadiusZ;
	const headParams = resolved.head.params;
	const headRadius = CHARACTER_TOKENS.headRadius * resolved.body.params.headScaleMul;
	const clr = CHARACTER_TOKENS.clearance.headwearMinGapH;
	const pal = resolved.spec.palette;
	const mainHex = hw.colorSlot === "fixed" ? hw.fixedColor ?? "#26201c" : hw.colorSlot === "accent" ? pal.accent : hw.colorSlot === "secondary" ? pal.secondary : pal.main;
	const secHex = hw.secondaryColor ?? pal.accent;
	const mainMat = createCharacterToonMat(mainHex, { side: 2 });
	const secMat = createCharacterToonMat(secHex, { side: 2 });
	const darkMat = createCharacterToonMat("#1d1917");
	const innerGroup = new Group();
	innerGroup.rotation.z = MathUtils.degToRad(hw.tiltDeg);
	g.add(innerGroup);
	const crownTop = evaluateDeformedHeadPoint(0, 1, 0, headParams, headRadius);
	const mainParts = [];
	const secParts = [];
	/** Helper: adds a contoured head-hugging dome that ALWAYS stays above the eyebrows in front */
	const addContouredCap = (extraClr = .025, frontMinElRad = .46, backMinElRad = .04) => {
		const { geom, rimPoints } = buildDeformedCapGeometry(headParams, headRadius, clr + extraClr, frontMinElRad, backMinElRad);
		mainParts.push(geom);
		return { rimPoints };
	};
	/** Helper: creates a closed rim cuff tube tracing the EXACT bottom edge of the cap */
	const buildRimCuffTube = (rimPoints, tubeR) => {
		const curve = new CatmullRomCurve3(rimPoints, true, "centripetal");
		return new TubeGeometry(curve, 20, tubeR, 6, true);
	};
	let ponytailChain;
	switch (hw.kind) {
		case "wool_cap_cat": {
			const { rimPoints } = addContouredCap(.026, .55, .04);
			mainParts.push(buildRimCuffTube(rimPoints, .052));
			const innerEarParts = [];
			for (const side of [-1, 1]) {
				const earBase = evaluateDeformedHeadPoint(side * .56, .8, .16, headParams, headRadius);
				const outerEar = buildSculptedCatEarGeom(.24, .29, .07);
				outerEar.rotateZ(-side * .3);
				outerEar.rotateY(side * .14);
				outerEar.translate(earBase.x, earBase.y + .015, earBase.z);
				mainParts.push(outerEar);
				const innerEar = buildSculptedCatEarGeom(.14, .18, .024);
				innerEar.rotateZ(-side * .3);
				innerEar.rotateY(side * .14);
				innerEar.translate(earBase.x + side * .008, earBase.y + .032, earBase.z + .044);
				innerEarParts.push(innerEar);
			}
			const pinkMesh = new Mesh(mergeParts(innerEarParts), createCharacterToonMat("#f3a2ab"));
			pinkMesh.name = "cat_ears_inner";
			innerGroup.add(pinkMesh);
			break;
		}
		case "beanie": {
			const { rimPoints } = addContouredCap(.028, .54, .04);
			secParts.push(buildRimCuffTube(rimPoints, .05));
			const pom = new SphereGeometry(.115, 12, 10);
			pom.translate(0, crownTop.y + clr + .1, -.02);
			secParts.push(pom);
			break;
		}
		case "non_la":
		case "non_cut": {
			const coneR = Math.max(rx, rz) * hw.brimRadiusMul;
			const coneH = hw.crownHeightH;
			const coneGeo = new ConeGeometry(coneR, coneH, 24, 1, false);
			coneGeo.rotateX(-.08);
			coneGeo.translate(0, crownTop.y * .58 + coneH * .5, -.02);
			mainParts.push(coneGeo);
			for (const frac of [
				.38,
				.74,
				.98
			]) {
				const ring = new TorusGeometry(coneR * frac, .013, 6, 24);
				ring.rotateX(Math.PI * .5 - .08);
				ring.translate(0, crownTop.y * .58 + coneH * (1 - frac) + .02, -.02);
				secParts.push(ring);
			}
			const strapBaseR = rx * 1.03;
			const chinStrap = new TorusGeometry(strapBaseR, .014, 6, 18, Math.PI);
			chinStrap.rotateZ(Math.PI);
			chinStrap.scale(1, ry * 1.04 / Math.max(.1, strapBaseR), 1);
			chinStrap.translate(0, 0, .04);
			secParts.push(chinStrap);
			break;
		}
		case "khan_dong": {
			for (let r = 0; r < 3; r++) {
				const el = .48 + r * .22;
				const pSide = evaluateDeformedHeadPoint(Math.cos(el), Math.sin(el), 0, headParams, headRadius);
				const pFront = evaluateDeformedHeadPoint(0, Math.sin(el), Math.cos(el), headParams, headRadius);
				const radX = Math.max(.28, pSide.x + clr + .03 + r * .012);
				const radZ = Math.max(.26, pFront.z + clr + .03 + r * .012);
				const ring = new TorusGeometry(radX, .062, 8, 22);
				ring.rotateX(Math.PI * .5);
				ring.scale(1, 1, radZ / radX);
				ring.translate(0, pFront.y + .03, 0);
				if (r === 1) secParts.push(ring);
				else mainParts.push(ring);
			}
			const foreP = evaluateDeformedHeadPoint(0, Math.sin(.64), Math.cos(.64), headParams, headRadius);
			for (const side of [-1, 1]) {
				const fold = new BoxGeometry(.18, .058, .055);
				fold.rotateZ(side * .44);
				fold.translate(side * .068, foreP.y + .03, foreP.z + clr + .065);
				mainParts.push(fold);
			}
			break;
		}
		case "khan_mo_qua": {
			addContouredCap(.032, .46, -.18);
			const foreP = evaluateDeformedHeadPoint(0, Math.sin(.56), Math.cos(.56), headParams, headRadius);
			const beak = new ConeGeometry(.175, .25, 3);
			beak.rotateX(Math.PI * .54);
			beak.translate(0, foreP.y + .02, foreP.z + clr + .075);
			mainParts.push(beak);
			for (const side of [-1, 1]) {
				const pSide = evaluateDeformedHeadPoint(side * .96, -.12, .06, headParams, headRadius);
				const flap = new BoxGeometry(.065, ry * .88, rz * .72);
				flap.rotateZ(side * .14);
				flap.translate(pSide.x + side * .045, pSide.y + .04, pSide.z - .02);
				mainParts.push(flap);
			}
			break;
		}
		case "khan_van": {
			const pSide = evaluateDeformedHeadPoint(Math.cos(.54), Math.sin(.54), 0, headParams, headRadius);
			const pFront = evaluateDeformedHeadPoint(0, Math.sin(.54), Math.cos(.54), headParams, headRadius);
			const radX = pSide.x + clr + .055;
			const radZ = pFront.z + clr + .055;
			const ringGeo = new TorusGeometry(radX, .1, 10, 24);
			ringGeo.rotateX(Math.PI * .5);
			ringGeo.scale(1, 1, radZ / Math.max(.1, radX));
			ringGeo.translate(0, pFront.y + .04, 0);
			mainParts.push(ringGeo);
			break;
		}
		case "mu_canh_chuon": {
			const baseP = evaluateDeformedHeadPoint(0, Math.sin(.52), Math.cos(.52), headParams, headRadius);
			const capR = Math.max(rx, rz) * .96 + clr;
			const crownGeo = new CylinderGeometry(capR * .9, capR * 1.02, .34, 18);
			crownGeo.scale(rx / Math.max(.1, capR), 1, rz / Math.max(.1, capR));
			crownGeo.translate(0, baseP.y + .18, -.01);
			mainParts.push(crownGeo);
			const rearCrest = new BoxGeometry(rx * 1.24, .26, .18);
			rearCrest.translate(0, crownTop.y + .12, -rz * .38);
			mainParts.push(rearCrest);
			const goldBand = new TorusGeometry(rx + clr + .01, .024, 6, 22);
			goldBand.rotateX(Math.PI * .5);
			goldBand.scale(1, 1, rz / Math.max(.1, rx));
			goldBand.translate(0, baseP.y + .04, -.01);
			secParts.push(goldBand);
			for (const side of [-1, 1]) {
				const wing = new BoxGeometry(.46, .085, .032);
				wing.rotateZ(side * .08);
				wing.translate(side * (rx + .26), baseP.y + .22, -.05);
				mainParts.push(wing);
				const tip = new SphereGeometry(.052, 8, 6);
				tip.scale(1.2, .9, .45);
				tip.translate(side * (rx + .48), baseP.y + .24, -.05);
				secParts.push(tip);
			}
			break;
		}
		case "mu_coi": {
			const { rimPoints } = addContouredCap(.042, .46, .14);
			const brimGeo = new CylinderGeometry((rx + clr) * 1.18, (rx + clr) * 1.4, .056, 22);
			brimGeo.scale(1, 1, rz / Math.max(.1, rx) * 1.12);
			const frontRimY = rimPoints[0]?.y ?? ry * .46;
			brimGeo.rotateX(-.1);
			brimGeo.translate(0, frontRimY - .01, -.01);
			mainParts.push(brimGeo);
			const knob = new SphereGeometry(.058, 8, 6);
			knob.translate(0, crownTop.y + clr + .06, 0);
			const starBadge = new CylinderGeometry(.065, .065, .022, 5);
			starBadge.rotateX(Math.PI * .5);
			starBadge.translate(0, frontRimY + .11, rz + clr + .055);
			secParts.push(knob, starBadge);
			break;
		}
		case "mu_phot": {
			const baseY = ry * .5;
			const crown = new CylinderGeometry((rx + clr) * .84, (rx + clr) * 1, .34, 20);
			crown.scale(1, 1, rz / Math.max(.1, rx));
			crown.translate(0, baseY + .18, -.01);
			const brim = new CylinderGeometry((rx + clr) * 1.44, (rx + clr) * 1.46, .038, 24);
			brim.scale(1, 1, rz / Math.max(.1, rx) * 1.08);
			brim.translate(0, baseY + .02, -.01);
			mainParts.push(crown, brim);
			const ribbon = new TorusGeometry((rx + clr) * 1, .03, 6, 22);
			ribbon.rotateX(Math.PI * .5);
			ribbon.scale(1, 1, rz / Math.max(.1, rx));
			ribbon.translate(0, baseY + .075, -.01);
			secParts.push(ribbon);
			break;
		}
		case "mu_noi": {
			const band = new TorusGeometry((rx + clr) * 1.06, .038, 8, 22);
			band.rotateX(Math.PI * .5);
			band.scale(1, 1, rz / Math.max(.1, rx));
			band.translate(0, crownTop.y * .72, -.01);
			mainParts.push(band);
			const beretGeo = new SphereGeometry((rx + clr) * 1.26, 20, 12);
			beretGeo.scale(1.06, .36, rz / Math.max(.1, rx) * 1.04);
			beretGeo.rotateZ(-.12);
			beretGeo.translate(.06, crownTop.y * .88, -.02);
			mainParts.push(beretGeo);
			const stem = new CylinderGeometry(.022, .028, .09, 6);
			stem.translate(.08, crownTop.y * 1.04, -.02);
			innerGroup.add(new Mesh(stem, darkMat));
			break;
		}
		case "mu_bao_hiem": {
			const { rimPoints } = addContouredCap(.075, .45, -.22);
			secParts.push(buildRimCuffTube(rimPoints, .028));
			for (const side of [-1, 1]) {
				const bolt = new CylinderGeometry(.044, .044, .032, 10);
				bolt.rotateZ(Math.PI * .5);
				bolt.translate(side * (rx + clr + .088), ry * .18, .02);
				secParts.push(bolt);
			}
			const visorGeo = new CylinderGeometry(rx + clr + .096, rx + clr + .096, .22, 16, 1, true, -.88, 1.76);
			visorGeo.scale(1, 1, rz / Math.max(.1, rx));
			visorGeo.translate(0, ry * .22, .02);
			const visorMat = createCharacterToonMat("#4c6b8a", {
				side: 2,
				transparent: true,
				opacity: .34
			});
			innerGroup.add(new Mesh(visorGeo, visorMat));
			break;
		}
		case "prehistoric_bone_hair": {
			addContouredCap(.042, .46, -.34);
			for (let i = 0; i < 8; i++) {
				const phi = i / 8 * Math.PI * 2;
				const p = evaluateDeformedHeadPoint(Math.cos(.45) * Math.sin(phi), Math.sin(.45), Math.cos(.45) * Math.cos(phi), headParams, headRadius);
				const spike = new ConeGeometry(.11, .24, 6);
				spike.rotateZ(-Math.sin(phi) * .65);
				spike.rotateX(Math.cos(phi) * .52);
				spike.translate(p.x * 1.04, p.y + .08, p.z * 1.04);
				mainParts.push(spike);
			}
			const boneY = crownTop.y + clr + .12;
			const boneShaft = new CylinderGeometry(.042, .042, .56, 8);
			boneShaft.rotateZ(Math.PI * .46);
			boneShaft.translate(0, boneY, -.02);
			secParts.push(boneShaft);
			for (const side of [-1, 1]) for (const dy of [-.036, .036]) {
				const knob = new SphereGeometry(.056, 8, 6);
				knob.translate(side * .27, boneY + dy + side * .035, -.02);
				secParts.push(knob);
			}
			break;
		}
		case "steel_helmet_war": {
			const { rimPoints } = addContouredCap(.056, .44, -.06);
			mainParts.push(buildRimCuffTube(rimPoints, .044));
			const band = new TorusGeometry((rx + clr) * 1.06, .024, 6, 22);
			band.rotateX(Math.PI * .5);
			band.scale(1, 1, rz / Math.max(.1, rx));
			band.translate(0, ry * .54, -.01);
			secParts.push(band);
			const leaf = new ConeGeometry(.065, .18, 5);
			leaf.scale(1, 1, .28);
			leaf.rotateZ(-.48);
			leaf.translate(rx * .88, ry * .68, rz * .42);
			secParts.push(leaf);
			break;
		}
		case "diving_goggles": {
			const foreP = evaluateDeformedHeadPoint(0, Math.sin(.56), Math.cos(.56), headParams, headRadius);
			const maskFrame = new BoxGeometry(rx * 1.18, .19, .09);
			maskFrame.translate(0, foreP.y + .04, foreP.z + clr + .045);
			mainParts.push(maskFrame);
			const strap = new TorusGeometry(rx + clr + .025, .024, 6, 22);
			strap.rotateX(Math.PI * .5);
			strap.scale(1, 1, rz / Math.max(.1, rx));
			strap.translate(0, foreP.y + .04, 0);
			mainParts.push(strap);
			const glass = new Mesh(new BoxGeometry(rx * 1.02, .13, .025), createCharacterToonMat("#7dd3fc"));
			glass.position.set(0, foreP.y + .04, foreP.z + clr + .088);
			innerGroup.add(glass);
			const snorkelPts = [
				new Vector3(rx + clr + .08, ry * .05, rz * .12),
				new Vector3(rx + clr + .1, ry * .55, 0),
				new Vector3(rx + clr + .08, crownTop.y + .24, -.05)
			];
			mainParts.push(new TubeGeometry(new CatmullRomCurve3(snorkelPts), 12, .032, 8, false));
			break;
		}
		case "pirate_tricorn": {
			const baseY = ry * .52;
			const crown = new CylinderGeometry((rx + clr) * .88, (rx + clr) * 1.04, .34, 16);
			crown.scale(1, 1, rz / Math.max(.1, rx));
			crown.translate(0, baseY + .16, -.01);
			mainParts.push(crown);
			for (const ang of [
				0,
				Math.PI * 2 / 3,
				Math.PI * 4 / 3
			]) {
				const flap = new BoxGeometry(rx * 1.55, .24, .055);
				flap.rotateX(.28);
				flap.rotateY(ang);
				flap.translate(Math.sin(ang) * (rx * .82), baseY + .12, Math.cos(ang) * (rz * .82));
				mainParts.push(flap);
			}
			const badge = new SphereGeometry(.082, 10, 8);
			badge.scale(1, 1, .45);
			badge.translate(0, baseY + .15, rz * .92 + .04);
			secParts.push(badge);
			const plume = new ConeGeometry(.075, .42, 7);
			plume.scale(.65, 1, 1.3);
			plume.rotateZ(-.55);
			plume.translate(rx * .95, baseY + .34, -.06);
			secParts.push(plume);
			break;
		}
		case "straw_sunhat": {
			const baseY = ry * .52;
			const brim = new CylinderGeometry((rx + clr) * 1.72, (rx + clr) * 1.78, .036, 24);
			brim.scale(1, 1, rz / Math.max(.1, rx) * 1.05);
			brim.translate(0, baseY + .02, -.01);
			const crown = new CylinderGeometry((rx + clr) * .88, (rx + clr) * 1.02, .28, 20);
			crown.scale(1, 1, rz / Math.max(.1, rx));
			crown.translate(0, baseY + .17, -.01);
			mainParts.push(brim, crown);
			const ribbon = new TorusGeometry((rx + clr) * 1.02, .032, 6, 22);
			ribbon.rotateX(Math.PI * .5);
			ribbon.scale(1, 1, rz / Math.max(.1, rx));
			ribbon.translate(0, baseY + .07, -.01);
			secParts.push(ribbon);
			break;
		}
		case "hair_short":
			addContouredCap(.026, .46, -.32);
			for (let i = -1; i <= 1; i++) {
				const az = i * .28 + .06;
				const pLock = evaluateDeformedHeadPoint(Math.sin(az) * Math.cos(.52), Math.sin(.52), Math.cos(az) * Math.cos(.52), headParams, headRadius);
				const lock = new ConeGeometry(.095, .17, 7);
				lock.scale(1.15, 1, .55);
				lock.rotateZ(Math.PI + i * .22 - .15);
				lock.translate(pLock.x, pLock.y + .015, pLock.z + clr + .024);
				mainParts.push(lock);
			}
			break;
		case "hair_bun": {
			addContouredCap(.026, .48, -.34);
			const bunAnchor = evaluateDeformedHeadPoint(0, .94, -.34, headParams, headRadius);
			const bunGeo = new SphereGeometry(.21, 14, 10);
			bunGeo.translate(bunAnchor.x, bunAnchor.y + .14, bunAnchor.z - .04);
			mainParts.push(bunGeo);
			const pin = new CylinderGeometry(.018, .018, .56, 8);
			pin.rotateZ(Math.PI * .42);
			pin.translate(bunAnchor.x, bunAnchor.y + .15, bunAnchor.z - .04);
			secParts.push(pin);
			break;
		}
		case "hair_ponytail": {
			addContouredCap(.026, .48, -.34);
			const backAnchor = evaluateDeformedHeadPoint(0, .34, -.94, headParams, headRadius);
			const band = new TorusGeometry(.085, .026, 6, 12);
			band.translate(0, backAnchor.y, backAnchor.z - clr - .025);
			secParts.push(band);
			ponytailChain = new Group();
			ponytailChain.name = "char_ponytail_root";
			ponytailChain.position.set(0, backAnchor.y, backAnchor.z - clr - .045);
			const seg = new Group();
			seg.name = "char_ponytail_seg_0";
			seg.position.set(0, 0, -.05);
			const upperTuft = new CapsuleGeometry(.11, .22, 5, 8);
			upperTuft.translate(0, -.115, 0);
			const lowerTuft = new CapsuleGeometry(.082, .22, 5, 8);
			lowerTuft.translate(0, -.355, -.03);
			seg.add(new Mesh(mergeParts([upperTuft, lowerTuft]), mainMat));
			ponytailChain.add(seg);
			innerGroup.add(ponytailChain);
			break;
		}
		case "hair_tradao":
			addContouredCap(.026, .48, -.32);
			for (const side of [-1, 1]) {
				const pBun = evaluateDeformedHeadPoint(side * .72, .69, -.04, headParams, headRadius);
				const bun = new SphereGeometry(.225, 12, 10);
				bun.translate(pBun.x + side * .14, pBun.y + .12, pBun.z);
				mainParts.push(bun);
				const ribbon = new TorusGeometry(.125, .028, 6, 12);
				ribbon.rotateY(Math.PI * .5);
				ribbon.rotateZ(-side * .45);
				ribbon.translate(pBun.x + side * .06, pBun.y + .05, pBun.z);
				secParts.push(ribbon);
				const tail = new BoxGeometry(.045, .22, .018);
				tail.rotateZ(side * .28);
				tail.translate(pBun.x + side * .24, pBun.y - .04, pBun.z - .02);
				secParts.push(tail);
			}
			break;
		case "hair_slick": {
			addContouredCap(.028, .48, -.3);
			const foreTop = evaluateDeformedHeadPoint(.14, .84, .52, headParams, headRadius);
			const pomp = new SphereGeometry(.22, 14, 10);
			pomp.scale(1.42, .68, 1.28);
			pomp.rotateZ(-.14);
			pomp.translate(foreTop.x, foreTop.y + .06, foreTop.z + .02);
			mainParts.push(pomp);
			break;
		}
		case "hair_bald_wisps":
			for (const side of [-1, 1]) {
				const pEar = evaluateDeformedHeadPoint(side * .96, .08, -.18, headParams, headRadius);
				const tuft = new SphereGeometry(.135, 10, 8);
				tuft.scale(.68, .88, 1.38);
				tuft.translate(pEar.x + side * .02, pEar.y, pEar.z);
				mainParts.push(tuft);
			}
			for (let w = -1; w <= 1; w++) {
				const wisp = new CylinderGeometry(.012, .012, .15, 5);
				wisp.rotateZ(w * .35);
				wisp.translate(w * .065, crownTop.y + .055, .02);
				mainParts.push(wisp);
			}
			break;
		case "hair_curly": {
			const puffs = 12;
			for (let i = 0; i < puffs; i++) {
				const phi = i / puffs * Math.PI * 2;
				const frontness = Math.cos(phi);
				const minEl = frontness > 0 ? .54 + frontness * .12 : .18;
				const el = i % 2 === 0 ? minEl : minEl + .24;
				const p = evaluateDeformedHeadPoint(Math.cos(el) * Math.sin(phi), Math.sin(el), Math.cos(el) * Math.cos(phi), headParams, headRadius);
				const puff = new SphereGeometry(.175, 10, 8);
				puff.translate(p.x * 1.06, p.y + .04, p.z * 1.06);
				mainParts.push(puff);
			}
			const topPuff = new SphereGeometry(.24, 12, 8);
			topPuff.translate(0, crownTop.y + .1, -.02);
			mainParts.push(topPuff);
			break;
		}
		default: addContouredCap(.026, .46, -.32);
	}
	if (mainParts.length > 0) {
		const mergedMain = mergeParts(mainParts);
		const mainMesh = new Mesh(mergedMain, mainMat);
		mainMesh.name = `hw_main_${resolved.headwear.id}`;
		mainMesh.castShadow = true;
		innerGroup.add(mainMesh, createDeformedOutlineMesh(mergedMain, .015, "hw_main_outline"));
	}
	if (secParts.length > 0) {
		const mergedSec = mergeParts(secParts);
		const secMesh = new Mesh(mergedSec, secMat);
		secMesh.name = `hw_sec_${resolved.headwear.id}`;
		secMesh.castShadow = true;
		innerGroup.add(secMesh);
	}
	return {
		group: g,
		ponytailChain
	};
}
function attachAccessories(resolved, builtHead, targets) {
	const scarfTailChain = [];
	const heldAccessories = [];
	const registerHeld = (id, side, g, handParent, groundPos, groundRot) => {
		heldAccessories.push({
			id,
			side,
			group: g,
			handParent,
			restPos: [g.position.x, g.position.y, g.position.z],
			restRot: [g.rotation.x, g.rotation.y, g.rotation.z],
			groundPos,
			groundRot
		});
	};
	const pal = resolved.spec.palette;
	const { torsoH, headRadiusX: rx, headRadiusY: ry, headRadiusZ: rz } = resolved.derived;
	const { profile, depthRatio } = resolved.body.params;
	const shellOff = resolved.outfit.params.shellOffsetH;
	const torsoR = (t) => sampleBodyProfileRadius(profile, Math.max(0, Math.min(1, t))) + shellOff;
	const torsoFrontZ = (t) => torsoR(t) * depthRatio;
	/** Exact point strictly outside the elliptical torso shell at height fraction t and azimuth phi (0 = +Z front) */
	const torsoSurfacePoint = (t, phi, extraClearance = .036) => {
		const r = torsoR(t) + extraClearance;
		return new Vector3(r * Math.sin(phi), torsoH * t, r * depthRatio * Math.cos(phi));
	};
	const darkMat = createCharacterToonMat("#1c1816");
	const woodMat = createCharacterToonMat("#7a502c");
	const accMat = createCharacterToonMat(pal.accent);
	const secMat = createCharacterToonMat(pal.secondary);
	const redMat = createCharacterToonMat("#d63434");
	const silverMat = createCharacterToonMat("#e4e0d8");
	const glowMat = createCharacterToonMat("#ffd27d");
	for (const acc of resolved.accessories) {
		const id = acc.id;
		const g = new Group();
		g.name = `acc_${id}`;
		switch (id) {
			case "glasses_round":
			case "glasses_square": {
				const eyeAz = Math.atan2(resolved.eye.params.spacing * .5, .48);
				const eyeEl = -.05;
				const projL = builtHead.projectSurface(-eyeAz, eyeEl, .054);
				const projR = builtHead.projectSurface(eyeAz, eyeEl, .054);
				const eyeY = (projL.position.y + projR.position.y) * .5;
				const eyeZ = Math.max(projL.position.z, projR.position.z) + .016;
				const eyeHalfX = Math.max(.14, Math.abs(projR.position.x));
				const frameParts = [];
				for (const side of [-1, 1]) {
					const cx = side * eyeHalfX;
					if (id === "glasses_round") {
						const rim = new TorusGeometry(.125, .022, 8, 18);
						rim.translate(cx, eyeY, eyeZ);
						frameParts.push(rim);
					} else {
						const fw = .272;
						const fh = .202;
						const bar = .032;
						const topB = new BoxGeometry(fw, bar, .028);
						topB.translate(cx, eyeY + fh * .5, eyeZ + .008);
						const botB = new BoxGeometry(fw, bar, .028);
						botB.translate(cx, eyeY - fh * .5, eyeZ + .008);
						const leftB = new BoxGeometry(bar, .234, .028);
						leftB.translate(cx - fw * .5, eyeY, eyeZ + .008);
						const rightB = new BoxGeometry(bar, .234, .028);
						rightB.translate(cx + fw * .5, eyeY, eyeZ + .008);
						frameParts.push(topB, botB, leftB, rightB);
					}
					const armLen = eyeZ + rz * .22;
					const templeX = side * Math.max(eyeHalfX + .124, rx + .032);
					const arm = new BoxGeometry(.024, .024, armLen);
					arm.translate(templeX, eyeY + .02, eyeZ - armLen * .5);
					frameParts.push(arm);
				}
				const bridgeW = Math.max(.04, eyeHalfX * 2 - .2);
				const bridge = new BoxGeometry(bridgeW, .022, .022);
				bridge.translate(0, eyeY + .015, eyeZ);
				frameParts.push(bridge);
				g.add(new Mesh(mergeParts(frameParts), darkMat));
				targets.headPivot.add(g);
				break;
			}
			case "beard_goat": {
				const chinP = builtHead.projectSurface(0, -.82, .02);
				const beard = new Mesh(new ConeGeometry(.115, .26, 10), darkMat);
				beard.rotation.z = Math.PI;
				beard.position.set(0, chinP.position.y - .1, chinP.position.z + .03);
				g.add(beard);
				targets.headPivot.add(g);
				break;
			}
			case "beard_long_white": {
				const chinP = builtHead.projectSurface(0, -.78, .03);
				const beard = new Mesh(new ConeGeometry(.175, .58, 12), silverMat);
				beard.rotation.z = Math.PI;
				beard.position.set(0, chinP.position.y - .24, chinP.position.z + .05);
				g.add(beard);
				targets.headPivot.add(g);
				break;
			}
			case "mustache": {
				const mParts = [];
				const centerP = builtHead.projectSurface(0, -.3, .042);
				for (const side of [-1, 1]) {
					const curve = new CatmullRomCurve3([
						new Vector3(0, centerP.position.y + .008, centerP.position.z + .018),
						new Vector3(side * .15, centerP.position.y - .016, centerP.position.z + .062),
						new Vector3(side * .3, centerP.position.y - .036, centerP.position.z + .034),
						new Vector3(side * .38, centerP.position.y + .032, centerP.position.z - .01)
					]);
					mParts.push(new TubeGeometry(curve, 10, .046, 7, false));
				}
				g.add(new Mesh(mergeParts(mParts), darkMat));
				targets.headPivot.add(g);
				break;
			}
			case "scarf_wool":
			case "scarf_red": {
				const sMat = id === "scarf_red" ? redMat : accMat;
				const neckR = torsoR(.95) + .025;
				const ringGeo = new TorusGeometry(neckR * .88, .072, 10, 22);
				ringGeo.rotateX(Math.PI * .5);
				ringGeo.scale(1, 1, depthRatio);
				ringGeo.translate(0, torsoH + .01, 0);
				let maxChestZ = torsoFrontZ(.92);
				for (let sampleT = .24; sampleT <= .92; sampleT += .08) maxChestZ = Math.max(maxChestZ, torsoFrontZ(sampleT));
				const tailBaseZ = maxChestZ + .052;
				const tailX = Math.min(.18, neckR * .42);
				const bridgeCurve = new QuadraticBezierCurve3(new Vector3(tailX * .85, torsoH + .005, torsoFrontZ(.95) + .03), new Vector3(tailX, torsoH - .02, tailBaseZ + .015), new Vector3(tailX, torsoH - .08, tailBaseZ));
				const bridgeGeo = new TubeGeometry(bridgeCurve, 6, .046, 8, false);
				bridgeGeo.scale(1.15, 1, .58);
				const scarfCollarMerged = mergeParts([ringGeo, bridgeGeo]);
				const ringMesh = new Mesh(scarfCollarMerged, sMat);
				ringMesh.castShadow = true;
				g.add(ringMesh);
				const seg = new Group();
				seg.name = "scarf_tail_seg_0";
				seg.position.set(tailX, torsoH - .075, tailBaseZ);
				const stripParts = [];
				const upperStrip = new BoxGeometry(.128, .23, .032);
				upperStrip.translate(0, -.115, 0);
				stripParts.push(upperStrip);
				const lowerStrip = new BoxGeometry(.116, .23, .03);
				lowerStrip.translate(0, -.335, .008);
				stripParts.push(lowerStrip);
				for (let f = -1; f <= 1; f++) {
					const fringe = new CylinderGeometry(.009, .007, .07, 5);
					fringe.translate(f * .034, -.475, .008);
					stripParts.push(fringe);
				}
				const segMesh = new Mesh(mergeParts(stripParts), sMat);
				segMesh.castShadow = true;
				seg.add(segMesh);
				g.add(seg);
				scarfTailChain.push(seg);
				targets.hipPivot.add(g);
				break;
			}
			case "bag_cloth":
			case "satchel": {
				const side = id === "bag_cloth" ? -1 : 1;
				const hipR = torsoR(.22) + .105;
				const bagParts = [];
				if (id === "bag_cloth") {
					const s = new SphereGeometry(.17, 10, 8);
					s.scale(.85, 1.05, 1);
					s.translate(side * hipR, torsoH * .22, .03);
					bagParts.push(s);
				} else {
					const body = new BoxGeometry(.11, .25, .28);
					body.translate(side * hipR, torsoH * .22, .03);
					const flap = new BoxGeometry(.125, .11, .29);
					flap.translate(side * (hipR + .008), torsoH * .29, .03);
					bagParts.push(body, flap);
				}
				const strapPts = [
					torsoSurfacePoint(.96, -side * 1.48, .034).add(new Vector3(0, .025, 0)),
					torsoSurfacePoint(.82, -side * .58, .038),
					torsoSurfacePoint(.62, 0, .04),
					torsoSurfacePoint(.42, side * .68, .04),
					torsoSurfacePoint(.28, side * 1.28, .042),
					torsoSurfacePoint(.28, side * (Math.PI - 1.28), .042),
					torsoSurfacePoint(.42, side * (Math.PI - .68), .04),
					torsoSurfacePoint(.62, Math.PI, .04),
					torsoSurfacePoint(.82, -side * (Math.PI - .58), .038)
				];
				const strapCurve = new CatmullRomCurve3(strapPts, true);
				bagParts.push(new TubeGeometry(strapCurve, 24, .019, 6, true));
				const bagMesh = new Mesh(mergeParts(bagParts), id === "bag_cloth" ? secMat : woodMat);
				bagMesh.castShadow = true;
				g.add(bagMesh);
				targets.hipPivot.add(g);
				break;
			}
			case "backpack": {
				let maxBackZ = torsoFrontZ(.55);
				for (let sampleT = .3; sampleT <= .85; sampleT += .11) maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
				const backZ = -(maxBackZ + .145);
				const packParts = [];
				const pack = new BoxGeometry(.4, .48, .22);
				pack.translate(0, torsoH * .56, backZ);
				packParts.push(pack);
				for (const side of [-1, 1]) {
					const sCurve = new CatmullRomCurve3([
						new Vector3(side * .14, torsoH * .78, backZ + .09),
						torsoSurfacePoint(.95, side * 2.15, .036).add(new Vector3(0, .025, 0)),
						torsoSurfacePoint(.96, side * 1.25, .036).add(new Vector3(0, .03, 0)),
						torsoSurfacePoint(.84, side * .78, .038),
						torsoSurfacePoint(.66, side * .82, .038),
						torsoSurfacePoint(.48, side * 1.15, .038),
						torsoSurfacePoint(.4, side * 1.75, .038),
						new Vector3(side * .16, torsoH * .38, backZ + .09)
					]);
					packParts.push(new TubeGeometry(sCurve, 20, .02, 6, false));
				}
				const packMesh = new Mesh(mergeParts(packParts), secMat);
				packMesh.castShadow = true;
				const pocket = new Mesh(new BoxGeometry(.3, .2, .075), accMat);
				pocket.position.set(0, torsoH * .43, backZ - .13);
				g.add(packMesh, pocket);
				targets.hipPivot.add(g);
				break;
			}
			case "shoulder_pole_baskets": {
				const shY = Math.min(torsoH * resolved.body.params.shoulderT + .055, torsoH + .02);
				const poleX = Math.max(Math.abs(resolved.anchors.body.shoulderR[0]) * .94, torsoR(.86) + .045);
				const poleCurve = new QuadraticBezierCurve3(new Vector3(poleX + .04, shY - .07, -.92), new Vector3(poleX, shY + .03, 0), new Vector3(poleX + .04, shY - .07, .92));
				const poleAndRopeParts = [new TubeGeometry(poleCurve, 14, .024, 6, false)];
				const basketParts = [];
				for (const sz of [-.84, .84]) {
					for (const rxOff of [-.08, .08]) {
						const rope = new CylinderGeometry(.008, .008, .56, 5);
						rope.rotateZ(rxOff * 1.4);
						rope.translate(poleX + .04 + rxOff * .5, shY - .33, sz);
						poleAndRopeParts.push(rope);
					}
					const basket = new CylinderGeometry(.24, .15, .25, 12);
					basket.translate(poleX + .04, shY - .64, sz);
					basketParts.push(basket);
				}
				const poleMesh = new Mesh(mergeParts([...poleAndRopeParts, ...basketParts]), woodMat);
				poleMesh.castShadow = true;
				g.add(poleMesh);
				targets.hipPivot.add(g);
				break;
			}
			case "cane": {
				const handWorldY = resolved.derived.pelvisY + torsoH * resolved.body.params.shoulderT - resolved.derived.armLen;
				const caneLen = Math.max(.46, handWorldY - .02);
				const caneParts = [];
				const shaft = new CylinderGeometry(.02, .016, caneLen, 8);
				shaft.translate(.03, -caneLen * .5 + .04, .07);
				const crook = new TorusGeometry(.068, .02, 6, 12, Math.PI);
				crook.rotateY(Math.PI * .5);
				crook.translate(.03, .04, .01);
				caneParts.push(shaft, crook);
				g.add(new Mesh(mergeParts(caneParts), woodMat));
				targets.handR.add(g);
				registerHeld("cane", "R", g, targets.handR, [.56, 0, .24], [Math.PI * .5, .28, 0]);
				break;
			}
			case "fan": {
				const fanBlade = new CircleGeometry(.35, 14, -.05, Math.PI * .88);
				fanBlade.rotateZ(-.18);
				fanBlade.translate(-.15, .06, .15);
				const fanMesh = new Mesh(fanBlade, createCharacterToonMat(pal.accent, { side: 2 }));
				g.add(fanMesh);
				targets.handL.add(g);
				registerHeld("fan", "L", g, targets.handL, [-.56, 0, .26], [Math.PI * .5, -.32, 0]);
				break;
			}
			case "umbrella": {
				const handWorldX = Math.max(.22, Math.abs(resolved.anchors.body.shoulderR[0]) - .025) + .115;
				const handYFromPelvis = torsoH * resolved.body.params.shoulderT - resolved.derived.armLen;
				const headCenterYFromPelvis = torsoH + ry * .92;
				const hatTopExtra = resolved.headwear.params.crownHeightH + (resolved.headwear.id === "wool_cap_cat" ? .24 : .1);
				const headTopFromPelvis = torsoH + ry * 1.98 + hatTopExtra;
				const requiredOutwardX = Math.max(.18, rx + .18 - handWorldX);
				const deltaYToHead = Math.max(.45, headCenterYFromPelvis - handYFromPelvis);
				const tiltZ = -Math.min(.46, Math.max(.14, Math.atan2(requiredOutwardX, deltaYToHead)));
				const rimTiltDrop = .16 + .74 * Math.sin(Math.abs(tiltZ));
				const hunchDrop = Math.abs(resolved.body.params.lean) * .85;
				const shaftLen = Math.max(1.55, headTopFromPelvis - handYFromPelvis + .24 + rimTiltDrop + hunchDrop) / Math.cos(Math.abs(tiltZ));
				g.position.set(.03, 0, .06);
				g.rotation.z = tiltZ;
				g.rotation.x = .04;
				const shaft = new CylinderGeometry(.017, .017, shaftLen + .14, 8);
				shaft.translate(0, shaftLen * .5 - .05, 0);
				const handle = new TorusGeometry(.048, .016, 6, 10, Math.PI);
				handle.rotateZ(Math.PI);
				handle.translate(0, -.11, 0);
				g.add(new Mesh(mergeParts([shaft, handle]), darkMat));
				const canopy = new Mesh(new ConeGeometry(.74, .3, 14, 1, false), createCharacterToonMat(pal.accent, { side: 2 }));
				canopy.position.set(0, shaftLen, 0);
				g.add(canopy);
				targets.handR.add(g);
				registerHeld("umbrella", "R", g, targets.handR, [.72, 0, .06], [0, -.25, -.38]);
				break;
			}
			case "book": {
				const cover = new Mesh(new BoxGeometry(.24, .3, .062), secMat);
				cover.position.set(-.075, -.04, .14);
				cover.rotation.x = .25;
				const pages = new Mesh(new BoxGeometry(.215, .275, .048), silverMat);
				pages.position.set(-.07, -.04, .146);
				pages.rotation.x = .25;
				g.add(cover, pages);
				targets.handL.add(g);
				registerHeld("book", "L", g, targets.handL, [-.56, 0, .24], [Math.PI * .5 - .25, .22, 0]);
				break;
			}
			case "lantern": {
				const stick = new CylinderGeometry(.014, .014, .44, 6);
				stick.rotateX(Math.PI * .42);
				stick.translate(.03, .02, .21);
				const topCap = new CylinderGeometry(.095, .11, .032, 10);
				topCap.translate(.03, -.01, .41);
				const botCap = new CylinderGeometry(.095, .085, .032, 10);
				botCap.translate(.03, -.27, .41);
				g.add(new Mesh(mergeParts([
					stick,
					topCap,
					botCap
				]), woodMat));
				const body = new Mesh(new SphereGeometry(.145, 12, 10), glowMat);
				body.scale.set(.95, 1.05, .95);
				body.position.set(.03, -.14, .41);
				g.add(body);
				targets.handR.add(g);
				registerHeld("lantern", "R", g, targets.handR, [.56, 0, .06], [0, .3, 0]);
				break;
			}
			case "bone_necklace": {
				const neckR = torsoR(.92) + .034;
				const cord = new TorusGeometry(neckR * .96, .024, 6, 20);
				cord.rotateX(Math.PI * .52);
				cord.scale(1, 1, depthRatio);
				cord.translate(0, torsoH - .005, .015);
				g.add(new Mesh(cord, woodMat));
				const fangParts = [];
				const chestZ = torsoFrontZ(.86) + .056;
				for (let i = -2; i <= 2; i++) {
					const fang = new ConeGeometry(.032, .145 - Math.abs(i) * .014, 7);
					fang.rotateZ(Math.PI + i * .22);
					fang.translate(i * .072, torsoH - .075 - (2 - Math.abs(i)) * .016, chestZ - Math.abs(i) * .012);
					fangParts.push(fang);
				}
				g.add(new Mesh(mergeParts(fangParts), silverMat));
				targets.hipPivot.add(g);
				break;
			}
			case "oxygen_tank": {
				let maxBackZ = torsoFrontZ(.55);
				for (let sampleT = .3; sampleT <= .85; sampleT += .11) maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
				const backZ = -(maxBackZ + .13);
				const tankMat = createCharacterToonMat("#facc15");
				const tankBody = new CylinderGeometry(.115, .115, .52, 14);
				tankBody.translate(0, torsoH * .56, backZ);
				const dome = new SphereGeometry(.115, 14, 8, 0, Math.PI * 2, 0, Math.PI * .5);
				dome.translate(0, torsoH * .56 + .26, backZ);
				const tankMesh = new Mesh(mergeParts([tankBody, dome]), tankMat);
				tankMesh.castShadow = true;
				const valveParts = [];
				const neck = new CylinderGeometry(.032, .038, .09, 8);
				neck.translate(0, torsoH * .56 + .4, backZ);
				const knob = new BoxGeometry(.11, .036, .036);
				knob.translate(0, torsoH * .56 + .43, backZ);
				const band1 = new TorusGeometry(.12, .016, 6, 16);
				band1.rotateX(Math.PI * .5);
				band1.translate(0, torsoH * .7, backZ);
				const band2 = new TorusGeometry(.12, .016, 6, 16);
				band2.rotateX(Math.PI * .5);
				band2.translate(0, torsoH * .42, backZ);
				valveParts.push(neck, knob, band1, band2);
				g.add(tankMesh, new Mesh(mergeParts(valveParts), darkMat));
				targets.hipPivot.add(g);
				break;
			}
			case "life_buoy": {
				let maxBackZ = torsoFrontZ(.55);
				for (let sampleT = .3; sampleT <= .85; sampleT += .11) maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
				const backZ = -(maxBackZ + .115);
				const buoyRing = new Mesh(new TorusGeometry(.24, .072, 10, 20), createCharacterToonMat("#f97316"));
				buoyRing.position.set(0, torsoH * .56, backZ);
				buoyRing.castShadow = true;
				const stripeParts = [];
				for (let i = 0; i < 4; i++) {
					const ang = i / 4 * Math.PI * 2;
					const stripe = new BoxGeometry(.08, .155, .155);
					stripe.rotateZ(ang);
					stripe.translate(Math.cos(ang) * .24, torsoH * .56 + Math.sin(ang) * .24, backZ);
					stripeParts.push(stripe);
				}
				g.add(buoyRing, new Mesh(mergeParts(stripeParts), silverMat));
				targets.hipPivot.add(g);
				break;
			}
			case "prehistoric_club": {
				g.position.set(.03, 0, .08);
				g.rotation.set(.55, 0, -.18);
				const clubParts = [];
				const grip = new CylinderGeometry(.03, .026, .26, 8);
				grip.translate(0, .08, 0);
				const head = new CylinderGeometry(.115, .042, .48, 10);
				head.translate(0, .42, 0);
				const cap = new SphereGeometry(.115, 10, 8);
				cap.scale(1, .72, 1);
				cap.translate(0, .66, 0);
				clubParts.push(grip, head, cap);
				const clubMesh = new Mesh(mergeParts(clubParts), woodMat);
				clubMesh.castShadow = true;
				const spikeParts = [];
				for (let i = 0; i < 5; i++) {
					const ang = i / 5 * Math.PI * 2;
					const yOff = .42 + i % 2 * .14;
					const sp = new ConeGeometry(.028, .1, 6);
					sp.rotateZ(-Math.PI * .5);
					sp.rotateY(ang);
					sp.translate(Math.cos(ang) * .105, yOff, Math.sin(ang) * .105);
					spikeParts.push(sp);
				}
				g.add(clubMesh, new Mesh(mergeParts(spikeParts), silverMat));
				targets.handR.add(g);
				registerHeld("prehistoric_club", "R", g, targets.handR, [.58, 0, .24], [Math.PI * .5, .36, .18]);
				break;
			}
			case "stone_spear": {
				g.position.set(.04, 0, .07);
				g.rotation.set(.14, 0, -.14);
				const shaft = new CylinderGeometry(.022, .02, 1.85, 8);
				shaft.translate(0, .48, 0);
				const lash = new CylinderGeometry(.032, .032, .12, 8);
				lash.translate(0, 1.38, 0);
				const spearShaft = new Mesh(mergeParts([shaft, lash]), woodMat);
				spearShaft.castShadow = true;
				const blade = new ConeGeometry(.072, .3, 4);
				blade.scale(.95, 1, .36);
				blade.translate(0, 1.56, 0);
				const bladeMesh = new Mesh(blade, createCharacterToonMat("#94a3b8"));
				g.add(spearShaft, bladeMesh);
				targets.handR.add(g);
				registerHeld("stone_spear", "R", g, targets.handR, [.62, 0, .08], [Math.PI * .5, .18, 0]);
				break;
			}
			case "war_shield": {
				g.position.set(-.12, .02, .1);
				g.rotation.set(.12, -.35, 0);
				const disk = new CylinderGeometry(.32, .32, .045, 16);
				disk.rotateX(Math.PI * .5);
				const diskMesh = new Mesh(disk, woodMat);
				diskMesh.castShadow = true;
				const rim = new TorusGeometry(.32, .026, 8, 20);
				const boss = new SphereGeometry(.092, 10, 8, 0, Math.PI * 2, 0, Math.PI * .5);
				boss.rotateX(Math.PI * .5);
				boss.translate(0, 0, .02);
				const metalMesh = new Mesh(mergeParts([rim, boss]), createCharacterToonMat("#64748b"));
				g.add(diskMesh, metalMesh);
				targets.handL.add(g);
				registerHeld("war_shield", "L", g, targets.handL, [-.62, 0, .18], [-Math.PI * .42, .24, 0]);
				break;
			}
			case "wrench_tool": {
				g.position.set(.03, 0, .08);
				g.rotation.set(.62, 0, -.12);
				const wrenchParts = [];
				const bar = new BoxGeometry(.048, .44, .024);
				bar.translate(0, .18, 0);
				const jawL = new BoxGeometry(.036, .12, .028);
				jawL.rotateZ(.24);
				jawL.translate(-.048, .44, 0);
				const jawR = new BoxGeometry(.036, .12, .028);
				jawR.rotateZ(-.24);
				jawR.translate(.048, .44, 0);
				const neck = new CylinderGeometry(.068, .056, .06, 10);
				neck.rotateX(Math.PI * .5);
				neck.translate(0, .38, 0);
				wrenchParts.push(bar, jawL, jawR, neck);
				const wrenchMesh = new Mesh(mergeParts(wrenchParts), createCharacterToonMat("#94a3b8"));
				wrenchMesh.castShadow = true;
				g.add(wrenchMesh);
				targets.handR.add(g);
				registerHeld("wrench_tool", "R", g, targets.handR, [.54, 0, .24], [Math.PI * .5, .42, 0]);
				break;
			}
		}
	}
	return { scarfTailChain, heldAccessories };
}
export function buildCharacter(
  input: CharacterWorkshopSpec | ResolvedCharacterSpec,
  options?: { strict?: boolean; autoRepair?: boolean; strictCompat?: boolean }
): BuiltCharacter {
	const resolved = resolveSpec(input, options);
	const ownedTextures = [];
	const root = new Group();
	root.name = `character_${resolved.spec.id}`;
	const hipPivot = new Group();
	hipPivot.name = "hip_pivot";
	hipPivot.position.set(0, resolved.derived.pelvisY, 0);
	root.add(hipPivot);
	const builtBody = buildBody(resolved);
	hipPivot.add(builtBody.group);
	const builtOutfit = buildOutfitLayers(resolved, ownedTextures);
	hipPivot.add(builtOutfit.group);
	const builtLimbs = buildLimbs(resolved);
	hipPivot.add(builtLimbs.armsGroup);
	builtLimbs.leftLegPivot.position.y = resolved.derived.pelvisY;
	builtLimbs.rightLegPivot.position.y = resolved.derived.pelvisY;
	root.add(builtLimbs.legsGroup);
	const headPivot = new Group();
	headPivot.name = "head_pivot";
	headPivot.position.set(0, resolved.derived.headCenterY - resolved.derived.pelvisY, 0);
	hipPivot.add(headPivot);
	const builtHead = buildHead(resolved);
	headPivot.add(builtHead.group);
	const builtFace = buildFace(resolved, builtHead);
	headPivot.add(builtFace.group);
	const builtHeadwear = buildHeadwearGroup(resolved);
	headPivot.add(builtHeadwear.group);
	const groundPropsGroup = new Group();
	groundPropsGroup.name = "ground_placed_props_group";
	root.add(groundPropsGroup);
	const { scarfTailChain, heldAccessories } = attachAccessories(resolved, builtHead, {
		headPivot,
		hipPivot,
		handL: builtLimbs.leftHandGroup,
		handR: builtLimbs.rightHandGroup
	});
	const actionCupGroup = new Group();
	actionCupGroup.name = "action_prop_cup";
	actionCupGroup.visible = false;
	{
		const cupX = -.015;
		const cupY = .048;
		const cupZ = .095;
		const cupBody = new CylinderGeometry(.072, .052, .122, 14);
		cupBody.translate(cupX, cupY, cupZ);
		const cupHandle = new TorusGeometry(.038, .012, 6, 12, Math.PI * 1.15);
		cupHandle.rotateZ(-Math.PI * .57);
		cupHandle.translate(.053000000000000005, cupY, .087);
		const cupRim = new TorusGeometry(.072, .008, 6, 14);
		cupRim.rotateX(Math.PI * .5);
		cupRim.translate(cupX, .107, cupZ);
		const cupMergedGeo = mergeParts([
			cupBody,
			cupHandle,
			cupRim
		]);
		const cupMesh = new Mesh(cupMergedGeo, createCharacterToonMat("#f7f1e3"));
		cupMesh.name = "action_prop_cup_body";
		cupMesh.castShadow = true;
		const bandGeo = new CylinderGeometry(.066, .06, .024, 14, 1, true);
		bandGeo.translate(cupX, .052000000000000005, cupZ);
		const bandMesh = new Mesh(bandGeo, createCharacterToonMat("#c86b3c"));
		bandMesh.name = "action_prop_cup_band";
		const cupOutline = createDeformedOutlineMesh(cupMergedGeo, .0085, "action_prop_cup_outline");
		const teaLiquid = new Mesh(new CylinderGeometry(.062, .062, .008, 12), createCharacterToonMat("#8c5319"));
		teaLiquid.name = "tea_liquid";
		teaLiquid.position.set(cupX, .098, cupZ);
		teaLiquid.userData.baseY = .044;
		teaLiquid.userData.fullY = .098;
		actionCupGroup.userData.cupCenterLocal = [
			cupX,
			cupY,
			cupZ
		];
		actionCupGroup.add(cupMesh, bandMesh, cupOutline, teaLiquid);
	}
	builtLimbs.rightHandGroup.add(actionCupGroup);
	let lastAnimViseme = null;
	const animParts = {
		root,
		hipPivot,
		headPivot,
		armPivotL: builtLimbs.leftArmPivot,
		armPivotR: builtLimbs.rightArmPivot,
		elbowPivotL: builtLimbs.leftElbowPivot,
		elbowPivotR: builtLimbs.rightElbowPivot,
		legPivotL: builtLimbs.leftLegPivot,
		legPivotR: builtLimbs.rightLegPivot,
		kneePivotL: builtLimbs.leftKneePivot,
		kneePivotR: builtLimbs.rightKneePivot,
		footGroupL: builtLimbs.leftFootGroup,
		footGroupR: builtLimbs.rightFootGroup,
		handGroupL: builtLimbs.leftHandGroup,
		handGroupR: builtLimbs.rightHandGroup,
		hemChain: builtOutfit.hemChain,
		scarfTailChain,
		sleeveCuffL: builtLimbs.leftSleeveGroup,
		sleeveCuffR: builtLimbs.rightSleeveGroup,
		ponytailChain: builtHeadwear.ponytailChain,
		actionCupGroup,
		groundPropsGroup,
		heldAccessories,
		applyFaceViseme: (viseme) => {
			if (viseme === lastAnimViseme) return;
			lastAnimViseme = viseme;
			builtFace.applyState({
				expression: resolved.spec.expression,
				viseme: viseme ?? resolved.spec.viseme
			});
		}
	};
	applyCharacterSecondaryAnim(animParts, resolved, 0, "idle", .25);
	const trackedGeoms = /* @__PURE__ */ new Set();
	const trackedMats = /* @__PURE__ */ new Set();
	let vertexCount = 0;
	let meshCount = 0;
	root.traverse((obj) => {
		if (obj instanceof Mesh) {
			let isVisibleInHierarchy = true;
			let cur = obj;
			while (cur) {
				if (!cur.visible) {
					isVisibleInHierarchy = false;
					break;
				}
				cur = cur.parent;
			}
			if (isVisibleInHierarchy) meshCount++;
			if (obj.geometry) {
				trackedGeoms.add(obj.geometry);
				const pos = obj.geometry.getAttribute("position");
				if (pos && isVisibleInHierarchy) vertexCount += pos.count;
			}
			const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (const m of mats) if (m) trackedMats.add(m);
		}
	});
	_liveGeometries += trackedGeoms.size;
	_liveMaterials += trackedMats.size;
	_liveTextures += ownedTextures.length;
	let disposed = false;
	return {
		root,
		resolved,
		signature: resolved.specSignature,
		anchors: resolved.anchors,
		animParts,
		stats: {
			drawCalls: meshCount,
			vertexCount,
			meshCount,
			uniqueTextures: Math.max(1, ownedTextures.length + 1),
			faceSurfaceErrorMaxH: .001
		},
		applyAction(frame, action = "idle", wind = .25) {
			applyCharacterSecondaryAnim(animParts, resolved, frame, action, wind);
		},
		applyFaceState(opts) {
			return builtFace.applyState({
				expression: opts.expression ?? resolved.spec.expression,
				viseme: opts.viseme ?? lastAnimViseme ?? resolved.spec.viseme,
				headYawRelativeToCameraDeg: opts.headYawRelativeToCameraDeg ?? 0,
				frame: opts.frame ?? 0,
				blinkClosed: opts.blinkClosed ?? false
			});
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			root.traverse((obj) => {
				if (obj instanceof Mesh && obj.geometry && !trackedGeoms.has(obj.geometry)) obj.geometry.dispose();
			});
			for (const g of trackedGeoms) g.dispose();
			for (const m of trackedMats) m.dispose();
			for (const t of ownedTextures) t.dispose();
			_liveGeometries = Math.max(0, _liveGeometries - trackedGeoms.size);
			_liveMaterials = Math.max(0, _liveMaterials - trackedMats.size);
			_liveTextures = Math.max(0, _liveTextures - ownedTextures.length);
		}
	};
}

export function getLiveCharacterMemoryStats(): {
  geometries: number;
  materials: number;
  textures: number;
} {
  return {
    geometries: _liveGeometries,
    materials: _liveMaterials,
    textures: _liveTextures,
  };
}
