// @ts-nocheck
import * as THREE from 'three';
import {
  Vector3,
  BufferAttribute,
  Group,
  SphereGeometry,
  CapsuleGeometry,
  MathUtils,
  TorusGeometry,
  CylinderGeometry,
  Mesh,
  BoxGeometry,
  QuadraticBezierCurve3,
  TubeGeometry,
  Quaternion,
  Matrix4,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import { createCharacterToonMat } from './toonHelpers';
import { getCachedArmTattooTexture } from './textures';

/**
* BUILDER 6.1b & 6.9 — ADAPTIVE LIMBS, 6 SCULPTED HAND GEOMETRIES & 6 FOOTWEAR GEOMETRIES
* Limbs emerge organically from torso shoulders with shoulder caps, perpendicular cuffs,
* zero boot/trouser Z-fighting, merged low-draw-call sub-geometries, and strict y=0 grounding.
*/
var UP_VEC = new Vector3(0, 1, 0);
/** Normalizes and merges an array of BufferGeometries safely into 1 low-vertex draw call (fast O(N)) */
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
	if (!merged) throw new Error("[buildLimbs] Failed to merge geometries");
	merged.computeBoundingBox();
	merged.computeBoundingSphere();
	return merged;
}
function buildHandGeometryGroup(resolved, side) {
	const g = new Group();
	g.name = side < 0 ? "hand_L_group" : "hand_R_group";
	const isCapsule = resolved.spec.rigStyle === "capsule_noodle";
	const { palmScale, thumbAngleDeg, fingerMode } = resolved.hands.params;
	const r = (isCapsule ? .086 : .072) * resolved.derived.limbScale;
	const skinMat = createCharacterToonMat(isCapsule ? "#f8fafc" : resolved.spec.palette.skin);
	const parts = [];
	const palmGeom = new SphereGeometry(r, 8, 6);
	palmGeom.scale(palmScale[0], palmScale[1], palmScale[2]);
	parts.push(palmGeom);
	const thumbGeom = new CapsuleGeometry(r * .34, r * .56, 3, 6);
	thumbGeom.rotateZ(side * MathUtils.degToRad(thumbAngleDeg));
	thumbGeom.translate(-side * r * .72, r * .12, r * .3);
	parts.push(thumbGeom);
	if (fingerMode === "mitten") {
		const mitt = new CapsuleGeometry(r * .58, r * .45, 3, 6);
		mitt.scale(1.05, 1, .72);
		mitt.translate(0, -r * .62, r * .06);
		parts.push(mitt);
	} else if (fingerMode === "open_splay") for (let f = 0; f < 4; f++) {
		const fGeom = new CapsuleGeometry(r * .22, r * .92, 3, 5);
		const spread = (f - 1.5) * .34;
		fGeom.rotateZ(spread * .52);
		fGeom.translate(spread * r * 1.42, -r * 1.14, r * .06);
		parts.push(fGeom);
	}
	else if (fingerMode === "index_point") {
		const idxGeom = new CapsuleGeometry(r * .28, r * 1.72, 3, 5);
		idxGeom.rotateX(.32);
		idxGeom.rotateZ(side * .2);
		idxGeom.translate(side * r * .18, -r * 1.54, r * .26);
		parts.push(idxGeom);
		const curl = new SphereGeometry(r * .68, 6, 6);
		curl.scale(1.05, .68, .8);
		curl.translate(side * r * .2, -r * .44, -r * .08);
		parts.push(curl);
	} else if (fingerMode === "fist") {
		const knuckle = new CapsuleGeometry(r * .58, r * .95, 3, 6);
		knuckle.rotateZ(Math.PI * .5);
		knuckle.translate(0, -r * .38, r * .22);
		parts.push(knuckle);
	} else if (fingerMode === "pinch_loop") {
		const ring = new TorusGeometry(r * .88, r * .28, 5, 10);
		ring.rotateY(Math.PI * .5);
		ring.translate(0, -r * .96, r * .52);
		parts.push(ring);
		const tip = new CapsuleGeometry(r * .24, r * .85, 3, 5);
		tip.rotateZ(side * .55);
		tip.translate(side * r * .72, -r * .65, r * .12);
		parts.push(tip);
	} else if (fingerMode === "grip_wrap") {
		const wrap = new CylinderGeometry(r * .88, r * .88, r * 1.52, 8);
		wrap.rotateZ(Math.PI * .5);
		wrap.translate(0, -r * .36, r * .46);
		parts.push(wrap);
	}
	const mergedHand = mergeParts(parts);
	const handMesh = new Mesh(mergedHand, skinMat);
	handMesh.name = side < 0 ? "hand_palm_L" : "hand_palm_R";
	handMesh.castShadow = true;
	g.add(handMesh);
	return g;
}
function buildFootwearGroup(resolved, side, effectiveLegR) {
	const g = new Group();
	g.name = side < 0 ? "foot_L_group" : "foot_R_group";
	const fw = resolved.footwear.params;
	const s = resolved.derived.limbScale;
	const upperMat = createCharacterToonMat(fw.colorMode === "skin" ? resolved.spec.palette.skin : fw.colorMode === "secondary" ? resolved.spec.palette.secondary : fw.fixedColor ?? "#4a3525");
	const soleMat = createCharacterToonMat(fw.soleColor);
	const w = fw.footWidth * s;
	const h = fw.soleHeight;
	const len = fw.footLength * s;
	const soleH = fw.hasThickSole ? h * .44 : h * .3;
	const upperH = Math.max(.028, h - soleH);
	const heelR = Math.max(w * .48, effectiveLegR * .92);
	const toeZ = len * .46;
	const midZ = len * .16;
	const soleParts = [];
	const soleMid = new BoxGeometry(w * 1.04, soleH, len * .62);
	soleMid.translate(0, soleH * .5, midZ);
	soleParts.push(soleMid);
	const soleHeel = new CylinderGeometry(heelR * 1.04, heelR * 1.06, soleH, 12);
	soleHeel.translate(0, soleH * .5, -len * .1);
	soleParts.push(soleHeel);
	const soleToe = new CylinderGeometry(w * .48, w * .5, soleH, 12);
	soleToe.scale(1.04, 1, 1.15);
	soleToe.translate(0, soleH * .5, toeZ);
	soleParts.push(soleToe);
	if (fw.hasStrap && resolved.footwear.id === "sandals") {
		const strapGeo = new CylinderGeometry(w * .52, w * .54, upperH * .52, 12, 1, false, -Math.PI * .5, Math.PI);
		strapGeo.scale(1.06, 1, .72);
		strapGeo.translate(0, soleH + upperH * .72, midZ + len * .08);
		soleParts.push(strapGeo);
	}
	const upperParts = [];
	const heelCyl = new CylinderGeometry(heelR * .96, heelR * 1.02, upperH * 1.05, 12);
	heelCyl.translate(0, soleH + upperH * .52, -len * .06);
	upperParts.push(heelCyl);
	const vamp = new BoxGeometry(w * .96, upperH * .94, len * .56);
	vamp.translate(0, soleH + upperH * .47, midZ);
	upperParts.push(vamp);
	const toeDome = new SphereGeometry(w * .48, 12, 8, 0, Math.PI * 2, 0, Math.PI * .55);
	toeDome.scale(1, upperH * (fw.hasToeCap ? 1.25 : 1.05) / Math.max(.01, w * .48), fw.hasToeCap ? 1.48 : 1.12);
	toeDome.translate(0, soleH + .002, toeZ - len * .04);
	upperParts.push(toeDome);
	const shaftR = Math.max(w * .49, effectiveLegR + .018);
	if (fw.shaftHeight > .025) {
		const shaftGeom = new CylinderGeometry(shaftR * 1.04, shaftR * .96, fw.shaftHeight + .02, 14);
		shaftGeom.translate(0, h + fw.shaftHeight * .5 - .015, 0);
		upperParts.push(shaftGeom);
		if (resolved.footwear.id === "boots_brown") {
			const collarGeo = new CylinderGeometry(shaftR * 1.13, shaftR * 1.09, .048, 14);
			collarGeo.translate(0, h + fw.shaftHeight - .015, 0);
			upperParts.push(collarGeo);
		}
	}
	if (resolved.footwear.id === "bare") {
		const bareMerged = mergeParts([...soleParts, ...upperParts]);
		const bareMesh = new Mesh(bareMerged, upperMat);
		bareMesh.name = side < 0 ? "foot_upper_L" : "foot_upper_R";
		bareMesh.castShadow = true;
		g.add(bareMesh);
	} else {
		if (fw.hasStrap && resolved.footwear.id === "sneakers") {
			const laceGeo = new CylinderGeometry(w * .5, w * .52, upperH * .48, 10, 1, false, -Math.PI * .45, Math.PI * .9);
			laceGeo.scale(1.04, 1, .68);
			laceGeo.translate(0, soleH + upperH * .72, midZ + len * .08);
			soleParts.push(laceGeo);
		}
		const soleMerged = mergeParts(soleParts);
		const soleMesh = new Mesh(soleMerged, soleMat);
		soleMesh.name = side < 0 ? "foot_sole_L" : "foot_sole_R";
		soleMesh.castShadow = true;
		g.add(soleMesh);
		const upperMerged = mergeParts(upperParts);
		const upperMesh = new Mesh(upperMerged, upperMat);
		upperMesh.name = side < 0 ? "foot_upper_L" : "foot_upper_R";
		upperMesh.castShadow = true;
		g.add(upperMesh);
	}
	return g;
}
export function buildLimbs(resolved) {
	const armsGroup = new Group();
	armsGroup.name = "arms_group";
	const legsGroup = new Group();
	legsGroup.name = "legs_group";
	const { torsoH, legLen, armLen, soleHeight, limbScale } = resolved.derived;
	const { hipSpacing, shoulderT, profile } = resolved.body.params;
	const shoulderYLocal = torsoH * shoulderT;
	const armR = .036 * limbScale;
	const legR = .04 * limbScale;
	const torsoRAtShoulder = sampleBodyProfileRadius(profile, shoulderT) * .94;
	const shoulderX = Math.max(.18, torsoRAtShoulder - armR * .25);
	const lowerStyle = resolved.outfit.params.lower;
	const sleeveStyle = resolved.outfit.params.sleeves;
	const fw = resolved.footwear.params;
	const skinMat = createCharacterToonMat(resolved.spec.palette.skin);
	const legMat = createCharacterToonMat(lowerStyle === "legs_bare" ? resolved.spec.palette.skin : resolved.spec.palette.secondary);
	const sleeveMat = createCharacterToonMat(resolved.outfit.id === "vest_scarf_host" ? resolved.spec.palette.accent : resolved.spec.palette.main);
	const isMuscular = resolved.body.id === "muscular_titan";
	const outfitPattern = resolved.outfit.params.pattern;
	const armTattooStyle = outfitPattern === "tattoo_dragon" ? "dragon" : outfitPattern === "tattoo_tiger" ? "tiger" : outfitPattern === "gym_tank_tattoo" ? "tribal" : null;
	const bareArmMat = armTattooStyle
		? createCharacterToonMat("#ffffff", {
			map: getCachedArmTattooTexture(resolved.slotCacheKeys.outfitTexture, armTattooStyle, resolved.spec.palette.skin)
		})
		: skinMat;
	const wrapMat = createCharacterToonMat(resolved.spec.palette.accent);
	const hasWristWraps = resolved.outfit.params.overlays.includes("wrist_wraps");
	const shellOff = resolved.outfit.params.shellOffsetH;
	// Sample MAXIMUM torso + outfit shell radius across ribcage, belly, and hips so arms NEVER stick or sink into torso!
	let maxBodyShellR = torsoRAtShoulder + shellOff;
	for (let st = .12; st <= .78; st += .11) {
		const flare = (1 - st) * resolved.outfit.params.hemFlare * .28;
		maxBodyShellR = Math.max(maxBodyShellR, sampleBodyProfileRadius(profile, st) + shellOff + flare);
	}
	const isCapsule = resolved.spec.rigStyle === "capsule_noodle";
	const noodleMat = createCharacterToonMat("#1e1e26");
	const noodleCuffMat = createCharacterToonMat(resolved.spec.palette.accent);
	const buildOneArm = (side) => {
		const pivot = new Group();
		pivot.name = side < 0 ? "arm_L_pivot" : "arm_R_pivot";
		const capMidR = sampleBodyProfileRadius(profile, .52);
		const capBodyR = Math.max(.22, Math.min(.36, capMidR * .92)) + .018;
		const effShoulderX = isCapsule ? capBodyR * .96 : shoulderX;
		const effShoulderY = isCapsule ? torsoH * .72 : shoulderYLocal;
		pivot.position.set(side * effShoulderX, effShoulderY, 0);
		const requiredClearance = Math.max(0, maxBodyShellR - effShoulderX) + armR * (isMuscular ? 1.85 : 1.45);
		const elbowOutX = isCapsule ? Math.max(.14, armR * 3.8) : Math.max(.155, requiredClearance + .045);
		const handOutX = isCapsule ? Math.max(.19, armR * 4.8) : Math.max(.185, requiredClearance + .075);
		const curve = new QuadraticBezierCurve3(
			new Vector3(0, 0, 0),
			new Vector3(side * elbowOutX, -armLen * .46, .035),
			new Vector3(side * handOutX, -armLen, .065)
		);
		const elbowPt = curve.getPoint(.5);
		const endPt = curve.getPoint(1);
		const upperMid = curve.getPoint(.25);
		const lowerMidLocal = curve.getPoint(.75).clone().sub(elbowPt);
		const handLocal = endPt.clone().sub(elbowPt);
		const upperCurve = new QuadraticBezierCurve3(new Vector3(0, 0, 0), upperMid, elbowPt);
		const lowerCurve = new QuadraticBezierCurve3(new Vector3(0, 0, 0), lowerMidLocal, handLocal);
		const elbowPivot = new Group();
		elbowPivot.name = side < 0 ? "elbow_L_pivot" : "elbow_R_pivot";
		elbowPivot.position.copy(elbowPt);
		pivot.add(elbowPivot);
		if (isCapsule) {
			const noodleR = .044 * limbScale;
			const upperNoodleParts = [
				new TubeGeometry(upperCurve, 10, noodleR, 10, false),
				new SphereGeometry(noodleR * 1.15, 10, 8)
			];
			const upperNoodle = new Mesh(mergeParts(upperNoodleParts), noodleMat);
			upperNoodle.name = side < 0 ? "arm_upper_L" : "arm_upper_R";
			upperNoodle.castShadow = true;
			pivot.add(upperNoodle);
			const wristPt = lowerCurve.getPoint(.92);
			const cuffGeo = new TorusGeometry(noodleR * 1.16, noodleR * .28, 6, 12);
			cuffGeo.rotateX(Math.PI * .5);
			cuffGeo.translate(wristPt.x, wristPt.y, wristPt.z);
			const lowerNoodleParts = [
				new TubeGeometry(lowerCurve, 10, noodleR * .96, 10, false),
				new SphereGeometry(noodleR * 1.06, 10, 8),
				cuffGeo
			];
			const lowerNoodle = new Mesh(mergeParts(lowerNoodleParts), noodleMat);
			lowerNoodle.name = side < 0 ? "arm_tube_L" : "arm_tube_R";
			lowerNoodle.castShadow = true;
			elbowPivot.add(lowerNoodle);
			const sleeveGroup = new Group();
			sleeveGroup.name = side < 0 ? "sleeve_L_group" : "sleeve_R_group";
			elbowPivot.add(sleeveGroup);
			const handGroup = buildHandGeometryGroup(resolved, side);
			handGroup.position.copy(handLocal);
			elbowPivot.add(handGroup);
			armsGroup.add(pivot);
			return {
				pivot,
				elbowPivot,
				handGroup,
				sleeveGroup
			};
		}
		if (!(sleeveStyle === "long" || sleeveStyle === "wide")) {
			if (sleeveStyle === "none") {
				const bareCapGeo = new SphereGeometry(armR * (isMuscular ? 1.82 : 1.5), 12, 8);
				bareCapGeo.scale(isMuscular ? 1.24 : 1.12, isMuscular ? 1.12 : 1, isMuscular ? 1.12 : .98);
				bareCapGeo.translate(-side * .014, .012, 0);
				const upperParts = [new TubeGeometry(upperCurve, 8, armR * (isMuscular ? 1.24 : 1.04), 10, false), bareCapGeo];
				if (isMuscular) {
					// Sculpted bicep peak bulge
					const bicepGeo = new SphereGeometry(armR * 1.42, 10, 8);
					bicepGeo.scale(1.05, 1.32, 1.12);
					bicepGeo.translate(upperMid.x, upperMid.y, upperMid.z + .012);
					upperParts.push(bicepGeo);
				}
				const upperMesh = new Mesh(mergeParts(upperParts), bareArmMat);
				upperMesh.name = side < 0 ? "arm_upper_L" : "arm_upper_R";
				upperMesh.castShadow = true;
				pivot.add(upperMesh);
			}
			const bareLowerCurve = sleeveStyle === "short" ? new QuadraticBezierCurve3(curve.getPoint(.36).clone().sub(elbowPt), lowerMidLocal, handLocal) : lowerCurve;
			const lowerParts = [
				new TubeGeometry(bareLowerCurve, 7, armR * (isMuscular ? 1.12 : .96), 10, false),
				new SphereGeometry(armR * (isMuscular ? 1.18 : 1.04), 10, 8)
			];
			const lowerMesh = new Mesh(mergeParts(lowerParts), bareArmMat);
			lowerMesh.name = side < 0 ? "arm_tube_L" : "arm_tube_R";
			lowerMesh.castShadow = true;
			elbowPivot.add(lowerMesh);
			if (hasWristWraps) {
				const wrapPt = bareLowerCurve.getPoint(.82);
				const wrapGeo = new CylinderGeometry(armR * 1.26, armR * 1.18, .075, 10);
				wrapGeo.translate(wrapPt.x, wrapPt.y, wrapPt.z);
				const wrapMesh = new Mesh(wrapGeo, wrapMat);
				wrapMesh.name = side < 0 ? "wrist_wrap_L" : "wrist_wrap_R";
				elbowPivot.add(wrapMesh);
			}
		}
		const sleeveGroup = new Group();
		sleeveGroup.name = side < 0 ? "sleeve_L_group" : "sleeve_R_group";
		if (sleeveStyle !== "none") {
			const sleeveRad = sleeveStyle === "wide" ? armR * 2.45 : sleeveStyle === "short" ? armR * 1.92 : armR * 1.78;
			const capGeo = new SphereGeometry(sleeveRad * 1.2, 12, 8);
			capGeo.scale(1.12, 1.02, .98);
			capGeo.translate(-side * .024, .012, 0);
			if (sleeveStyle === "short") {
				const pMid = curve.getPoint(.22);
				const pEnd = curve.getPoint(.44);
				const shortCurve = new QuadraticBezierCurve3(new Vector3(0, 0, 0), pMid, pEnd);
				const sGeom = new TubeGeometry(shortCurve, 8, sleeveRad, 12, false);
				const pos = sGeom.getAttribute("position");
				for (let i = 0; i < pos.count; i++) {
					const y = pos.getY(i);
					const frac = Math.max(0, Math.min(1, -y / Math.max(.1, armLen * .44)));
					const taper = 1.08 - frac * .16;
					const pt = shortCurve.getPoint(frac);
					pos.setX(i, pt.x + (pos.getX(i) - pt.x) * taper);
					pos.setZ(i, pt.z + (pos.getZ(i) - pt.z) * taper);
				}
				pos.needsUpdate = true;
				sGeom.computeVertexNormals();
				const sleeveMesh = new Mesh(mergeParts([sGeom, capGeo]), sleeveMat);
				sleeveMesh.name = side < 0 ? "sleeve_mesh_L" : "sleeve_mesh_R";
				sleeveMesh.castShadow = true;
				sleeveGroup.add(sleeveMesh);
				pivot.add(sleeveGroup);
			} else {
				const upperS = new TubeGeometry(upperCurve, 6, sleeveRad, 12, false);
				const uPos = upperS.getAttribute("position");
				for (let i = 0; i < uPos.count; i++) {
					const frac = Math.max(0, Math.min(1, -uPos.getY(i) / Math.max(.1, armLen * .5)));
					const scaleFactor = sleeveStyle === "wide" ? 1 + frac * .28 : 1.08 - frac * .12;
					const pt = upperCurve.getPoint(frac);
					uPos.setX(i, pt.x + (uPos.getX(i) - pt.x) * scaleFactor);
					uPos.setZ(i, pt.z + (uPos.getZ(i) - pt.z) * scaleFactor);
				}
				uPos.needsUpdate = true;
				upperS.computeVertexNormals();
				const elbowJointCap = new SphereGeometry(sleeveRad * (sleeveStyle === "wide" ? 1.24 : .96), 10, 8);
				elbowJointCap.translate(elbowPt.x, elbowPt.y, elbowPt.z);
				const upperSleeveMesh = new Mesh(mergeParts([
					upperS,
					capGeo,
					elbowJointCap
				]), sleeveMat);
				upperSleeveMesh.name = side < 0 ? "sleeve_upper_L" : "sleeve_upper_R";
				upperSleeveMesh.castShadow = true;
				pivot.add(upperSleeveMesh);
				const cuffEndPt = curve.getPoint(.94).clone().sub(elbowPt);
				const lowerSCurve = new QuadraticBezierCurve3(new Vector3(0, 0, 0), curve.getPoint(.72).clone().sub(elbowPt), cuffEndPt);
				const lowerS = new TubeGeometry(lowerSCurve, 7, sleeveRad, 12, false);
				const lPos = lowerS.getAttribute("position");
				const lowerSpan = Math.max(.08, -cuffEndPt.y);
				for (let i = 0; i < lPos.count; i++) {
					const localFrac = Math.max(0, Math.min(1, -lPos.getY(i) / lowerSpan));
					const totalFrac = .5 + localFrac * .5;
					const scaleFactor = sleeveStyle === "wide" ? 1 + totalFrac * .62 : 1.08 - totalFrac * .24;
					const pt = lowerSCurve.getPoint(localFrac);
					lPos.setX(i, pt.x + (lPos.getX(i) - pt.x) * scaleFactor);
					lPos.setZ(i, pt.z + (lPos.getZ(i) - pt.z) * scaleFactor);
				}
				lPos.needsUpdate = true;
				lowerS.computeVertexNormals();
				const sleeveParts = [lowerS];
				const endTangent = lowerSCurve.getTangent(1).normalize();
				const cuffRad = sleeveRad * (sleeveStyle === "wide" ? 1.45 : .86);
				const cuffGeo = new CylinderGeometry(cuffRad * 1.04, cuffRad * .98, .042, 12);
				const quat = new Quaternion().setFromUnitVectors(UP_VEC, endTangent.clone().negate());
				cuffGeo.applyMatrix4(new Matrix4().compose(cuffEndPt, quat, new Vector3(1, 1, 1)));
				sleeveParts.push(cuffGeo);
				const lowerSleeveMesh = new Mesh(mergeParts(sleeveParts), sleeveMat);
				lowerSleeveMesh.name = side < 0 ? "sleeve_mesh_L" : "sleeve_mesh_R";
				lowerSleeveMesh.castShadow = true;
				sleeveGroup.add(lowerSleeveMesh);
				elbowPivot.add(sleeveGroup);
			}
		} else elbowPivot.add(sleeveGroup);
		const handGroup = buildHandGeometryGroup(resolved, side);
		handGroup.position.copy(handLocal);
		elbowPivot.add(handGroup);
		armsGroup.add(pivot);
		return {
			pivot,
			elbowPivot,
			handGroup,
			sleeveGroup
		};
	};
	const effectiveLegR = lowerStyle === "pants_wide" ? legR * 2.25 : lowerStyle === "pants" ? legR * 1.72 : legR;
	const buildOneLeg = (side) => {
		const pivot = new Group();
		pivot.name = side < 0 ? "leg_L_pivot" : "leg_R_pivot";
		pivot.position.set(side * hipSpacing, 0, 0);
		const halfLeg = legLen * .5;
		const kneePivot = new Group();
		kneePivot.name = side < 0 ? "knee_L_pivot" : "knee_R_pivot";
		kneePivot.position.set(0, -halfLeg, 0);
		pivot.add(kneePivot);
		if (isCapsule) {
			const noodleLegR = .048 * limbScale;
			const thighParts = [
				new CylinderGeometry(noodleLegR * 1.06, noodleLegR, halfLeg + .04, 12),
				new SphereGeometry(noodleLegR * 1.08, 10, 8)
			];
			thighParts[0].translate(0, -halfLeg * .5 + .01, 0);
			thighParts[1].translate(0, -halfLeg, 0);
			const thighMesh = new Mesh(mergeParts(thighParts), noodleMat);
			thighMesh.name = side < 0 ? "leg_thigh_L" : "leg_thigh_R";
			thighMesh.castShadow = true;
			pivot.add(thighMesh);
			const shinGeo = new CylinderGeometry(noodleLegR, noodleLegR * .94, halfLeg + .02, 12);
			shinGeo.translate(0, -halfLeg * .5, 0);
			const shinMesh = new Mesh(shinGeo, noodleMat);
			shinMesh.name = side < 0 ? "leg_mesh_L" : "leg_mesh_R";
			shinMesh.castShadow = true;
			kneePivot.add(shinMesh);
			// Sleek 1-draw-call rounded pill shoe grounded flush at y = 0
			const footGroup = new Group();
			footGroup.name = side < 0 ? "foot_L_group" : "foot_R_group";
			const fwP = resolved.footwear.params;
			const shoeW = Math.max(.13, fwP.footWidth * limbScale * 1.04);
			const shoeH = Math.max(.085, soleHeight);
			const shoeLen = Math.max(.22, fwP.footLength * limbScale * 1.06);
			const shoeMat = createCharacterToonMat(
				fwP.colorMode === "skin"
					? resolved.spec.palette.skin
					: fwP.colorMode === "secondary"
						? resolved.spec.palette.secondary
						: fwP.fixedColor ?? "#262630"
			);
			const soleBase = new CylinderGeometry(shoeW * .48, shoeW * .5, shoeH * .55, 14);
			soleBase.scale(1, 1, shoeLen / Math.max(.08, shoeW));
			soleBase.translate(0, shoeH * .275, shoeLen * .16);
			const toeDome = new SphereGeometry(shoeW * .48, 12, 8, 0, Math.PI * 2, 0, Math.PI * .52);
			toeDome.scale(1, (shoeH * .72) / Math.max(.04, shoeW * .48), shoeLen / Math.max(.08, shoeW));
			toeDome.translate(0, shoeH * .44, shoeLen * .16);
			const shoeMesh = new Mesh(mergeParts([soleBase, toeDome]), shoeMat);
			shoeMesh.name = side < 0 ? "foot_upper_L" : "foot_upper_R";
			shoeMesh.castShadow = true;
			footGroup.add(shoeMesh);
			footGroup.position.set(0, -halfLeg - soleHeight, 0);
			kneePivot.add(footGroup);
			legsGroup.add(pivot);
			return {
				pivot,
				kneePivot,
				footGroup
			};
		}
		if (!(lowerStyle === "robe_floor")) {
			const tuckOffset = fw.shaftHeight > .12 ? Math.min(legLen * .32, fw.shaftHeight * .72) : 0;
			const topR = effectiveLegR * 1.06;
			const midR = lowerStyle === "pants_wide" ? effectiveLegR * 1.07 : effectiveLegR * .96;
			const botR = lowerStyle === "pants_wide" ? effectiveLegR * 1.08 : effectiveLegR * .88;
			if (lowerStyle === "legs_bare") {
				const shortLen = halfLeg * .92;
				const shortGeom = new CylinderGeometry(legR * 2.05, legR * 1.95, shortLen, 12);
				shortGeom.translate(0, -shortLen * .5 + .01, 0);
				const shortMesh = new Mesh(shortGeom, createCharacterToonMat(resolved.spec.palette.secondary));
				shortMesh.name = side < 0 ? "leg_thigh_L" : "leg_thigh_R";
				shortMesh.castShadow = true;
				pivot.add(shortMesh);
			} else {
				const thighParts = [];
				const thighGeo = new CylinderGeometry(topR, midR, halfLeg + .03, 12);
				thighGeo.translate(0, -halfLeg * .5 + .01, 0);
				thighParts.push(thighGeo);
				const kneeCap = new SphereGeometry(midR * 1.01, 10, 8);
				kneeCap.translate(0, -halfLeg, 0);
				thighParts.push(kneeCap);
				const thighMesh = new Mesh(mergeParts(thighParts), legMat);
				thighMesh.name = side < 0 ? "leg_thigh_L" : "leg_thigh_R";
				thighMesh.castShadow = true;
				pivot.add(thighMesh);
			}
			const shinLen = Math.max(.08, halfLeg - tuckOffset);
			const shinGeo = new CylinderGeometry(midR, botR, shinLen + .02, 12);
			shinGeo.translate(0, -shinLen * .5, 0);
			const shinMesh = new Mesh(shinGeo, legMat);
			shinMesh.name = side < 0 ? "leg_mesh_L" : "leg_mesh_R";
			shinMesh.castShadow = true;
			kneePivot.add(shinMesh);
		}
		const footGroup = buildFootwearGroup(resolved, side, effectiveLegR);
		footGroup.position.set(0, -halfLeg - soleHeight, 0);
		kneePivot.add(footGroup);
		legsGroup.add(pivot);
		return {
			pivot,
			kneePivot,
			footGroup
		};
	};
	const leftArm = buildOneArm(-1);
	const rightArm = buildOneArm(1);
	const leftLeg = buildOneLeg(-1);
	const rightLeg = buildOneLeg(1);
	return {
		armsGroup,
		legsGroup,
		leftArmPivot: leftArm.pivot,
		rightArmPivot: rightArm.pivot,
		leftElbowPivot: leftArm.elbowPivot,
		rightElbowPivot: rightArm.elbowPivot,
		leftHandGroup: leftArm.handGroup,
		rightHandGroup: rightArm.handGroup,
		leftLegPivot: leftLeg.pivot,
		rightLegPivot: rightLeg.pivot,
		leftKneePivot: leftLeg.kneePivot,
		rightKneePivot: rightLeg.kneePivot,
		leftFootGroup: leftLeg.footGroup,
		rightFootGroup: rightLeg.footGroup,
		leftSleeveGroup: leftArm.sleeveGroup,
		rightSleeveGroup: rightArm.sleeveGroup
	};
}

