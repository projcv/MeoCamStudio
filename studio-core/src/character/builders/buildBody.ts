// @ts-nocheck
import * as THREE from 'three';
import { Group, CylinderGeometry, CapsuleGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import { createCharacterToonMat } from './toonHelpers';

/**
 * BUILDER 6.1 — PURE CAPSULE-NOODLE 3D PILL TORSO & ANATOMICAL NECK
 * Builds the signature smooth rounded pill/bean capsule torso shaped cleanly by BodyTypeParams
 * so all 11 body silhouettes remain distinct while keeping pure Capsule-Noodle 3D proportions.
 */
export function buildCapsuleTorsoGeometry(
	profile,
	torsoH,
	depthRatio,
	radialOffset = 0,
	hemFlare = 0,
	capSegments = 10,
	radialSegments = 20
) {
	const botR = sampleBodyProfileRadius(profile, .20) * .94 + radialOffset;
	const midR = sampleBodyProfileRadius(profile, .52) * .94 + radialOffset;
	const topR = sampleBodyProfileRadius(profile, .80) * .94 + radialOffset;
	const baseR = Math.max(.18, Math.min(.54, (botR + midR * 2 + topR) * .25));
	const capStraight = Math.max(.14, torsoH - baseR * 1.42);
	const geom = new CapsuleGeometry(baseR, capStraight, capSegments, radialSegments);
	const pos = geom.getAttribute("position");
	const halfSpan = Math.max(.15, capStraight * .5 + baseR);
	const zScale = Math.min(1.06, Math.max(.78, depthRatio + .05));

	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		const z = pos.getZ(i);
		const t = Math.max(0, Math.min(1, (y + halfSpan) / (2 * halfSpan)));
		// Smooth pill-shaped radial profile following bodyType width cues + optional dress/robe flare
		const targetR = sampleBodyProfileRadius(profile, Math.max(.08, Math.min(.92, t))) * .94 + radialOffset;
		const flare = hemFlare > 0 ? Math.pow(Math.max(0, 1 - t), 1.35) * hemFlare * .26 : 0;
		// Blend 72% bodyType profile + 28% pure pill base so dome caps stay silky-smooth capsule rounds
		const blendedR = baseR * .28 + (targetR + flare) * .72;
		const ratio = blendedR / Math.max(.08, baseR);
		pos.setXYZ(i, x * ratio, (y + halfSpan) / (2 * halfSpan) * torsoH, z * ratio * zScale);
	}
	pos.needsUpdate = true;
	geom.computeVertexNormals();
	geom.computeBoundingBox();
	geom.computeBoundingSphere();
	return geom;
}

export function buildBodyGeometry(profile, torsoH, depthRatio, radialSegments = 20, capSegments = 10) {
	return buildCapsuleTorsoGeometry(profile, torsoH, depthRatio, 0, 0, capSegments, radialSegments);
}

export function buildBody(resolved) {
	const group = new Group();
	group.name = "body_torso_group";
	const { profile, depthRatio } = resolved.body.params;
	const { torsoH } = resolved.derived;

	const capGeom = buildCapsuleTorsoGeometry(profile, torsoH, depthRatio, -.004, 0, 8, 18);
	const topR = sampleBodyProfileRadius(profile, .92);
	const neckR = Math.max(.085, Math.min(.135, topR * .38));
	const neckH = .20;
	const neckGeom = new CylinderGeometry(neckR * .92, neckR * 1.04, neckH, 12);
	neckGeom.translate(0, torsoH + neckH * .24, 0);

	const mergedCap = mergeGeometries([capGeom, neckGeom], false);
	capGeom.dispose();
	neckGeom.dispose();
	if (!mergedCap) throw new Error("[buildBody] Failed to merge capsule torso and neck geometries");
	mergedCap.computeBoundingBox();
	mergedCap.computeBoundingSphere();

	const bodyMat = createCharacterToonMat(resolved.spec.palette.skin);
	const torsoMesh = new Mesh(mergedCap, bodyMat);
	torsoMesh.name = "body_torso_mesh";
	torsoMesh.castShadow = true;
	torsoMesh.receiveShadow = true;
	group.add(torsoMesh);

	return {
		group,
		torsoMesh,
		outlineMesh: torsoMesh
	};
}
