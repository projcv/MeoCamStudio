// @ts-nocheck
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
  QuadraticBezierCurve3,
  TubeGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import { createCharacterToonMat } from './toonHelpers';

/**
 * BUILDER 6.1b & 6.9 — UNIVERSAL CAPSULE-NOODLE 3D LIMBS (@RicksClips3000 Style)
 * Clean dark rubber-hose Bezier arms/legs, sculpted expressive cartoon hands,
 * sleek 1-draw-call pill shoes, embedded shoulder sockets (zero gap), and strict y=0 grounding.
 */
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
	const { palmScale, thumbAngleDeg, fingerMode } = resolved.hands.params;
	const r = .086 * resolved.derived.limbScale;
	const gloveMat = createCharacterToonMat("#f8fafc");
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
	} else if (fingerMode === "open_splay") {
		for (let f = 0; f < 4; f++) {
			const fGeom = new CapsuleGeometry(r * .22, r * .92, 3, 5);
			const spread = (f - 1.5) * .34;
			fGeom.rotateZ(spread * .52);
			fGeom.translate(spread * r * 1.42, -r * 1.14, r * .06);
			parts.push(fGeom);
		}
	} else if (fingerMode === "index_point") {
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
	const handMesh = new Mesh(mergedHand, gloveMat);
	handMesh.name = side < 0 ? "hand_palm_L" : "hand_palm_R";
	handMesh.castShadow = true;
	g.add(handMesh);
	return g;
}

export function buildLimbs(resolved) {
	const armsGroup = new Group();
	armsGroup.name = "arms_group";
	const legsGroup = new Group();
	legsGroup.name = "legs_group";
	const { torsoH, legLen, armLen, soleHeight, limbScale } = resolved.derived;
	const { hipSpacing, shoulderT, profile } = resolved.body.params;
	const armR = .036 * limbScale;
	const torsoRAtShoulder = sampleBodyProfileRadius(profile, shoulderT) * .94;
	const noodleMat = createCharacterToonMat("#1e1e26");

	const buildOneArm = (side) => {
		const pivot = new Group();
		pivot.name = side < 0 ? "arm_L_pivot" : "arm_R_pivot";
		const capMidR = sampleBodyProfileRadius(profile, .52);
		const capBodyR = Math.max(.22, Math.min(.36, capMidR * .92)) + .018;
		// Keep shoulder socket strictly inside torso surface across ALL 11 bodyTypes (zero gap)
		const effShoulderX = Math.min(capBodyR * .94, torsoRAtShoulder * .96);
		const effShoulderY = torsoH * .72;
		pivot.position.set(side * effShoulderX, effShoulderY, 0);

		const elbowOutX = Math.max(.145, armR * 3.9);
		const handOutX = Math.max(.195, armR * 4.9);
		const curve = new QuadraticBezierCurve3(
			new Vector3(0, 0, 0),
			new Vector3(side * elbowOutX, -armLen * .46, .038),
			new Vector3(side * handOutX, -armLen, .068)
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
	};

	const buildOneLeg = (side) => {
		const pivot = new Group();
		pivot.name = side < 0 ? "leg_L_pivot" : "leg_R_pivot";
		pivot.position.set(side * hipSpacing, 0, 0);
		const halfLeg = legLen * .5;
		const kneePivot = new Group();
		kneePivot.name = side < 0 ? "knee_L_pivot" : "knee_R_pivot";
		kneePivot.position.set(0, -halfLeg, 0);
		pivot.add(kneePivot);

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
