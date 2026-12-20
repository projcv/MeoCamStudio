// @ts-nocheck
import * as THREE from 'three';
import { LatheGeometry, Vector2, Group, CylinderGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import { createCharacterToonMat } from './toonHelpers';

/**
* BUILDER 6.1 — BODY TORSO & ANATOMICAL NECK (LatheGeometry from spline profile)
* Generates smooth, non-uniformly scaled elliptical torso matching BodyTypeParams,
* a properly proportioned skin neck bridging torso to head, and exact normal-extruded outline hull.
*/
export function buildBodyGeometry(profile, torsoH, depthRatio, radialSegments = 16, heightSteps = 10) {
	const pts = [];
	pts.push(new Vector2(.001, -.02));
	for (let i = 0; i <= heightSteps; i++) {
		const t = i / heightSteps;
		const r = sampleBodyProfileRadius(profile, t) * .94;
		pts.push(new Vector2(r, t * torsoH));
	}
	pts.push(new Vector2(.001, torsoH + .015));
	const geom = new LatheGeometry(pts, radialSegments, Math.PI, Math.PI * 2);
	const pos = geom.getAttribute("position");
	for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * depthRatio);
	pos.needsUpdate = true;
	geom.computeVertexNormals();
	geom.computeBoundingBox();
	geom.computeBoundingSphere();
	return geom;
}
export function buildBody(resolved) {
	const group = new Group();
	group.name = "body_torso_group";
	const { profile, depthRatio } = resolved.body.params;
	const { torsoH } = resolved.derived;
	const torsoGeom = buildBodyGeometry(profile, torsoH, depthRatio);
	const topR = sampleBodyProfileRadius(profile, .98);
	const neckR = Math.max(.095, Math.min(.145, topR * .56));
	const neckH = .24;
	const neckGeom = new CylinderGeometry(neckR * .92, neckR * 1.06, neckH, 12);
	neckGeom.scale(1, 1, Math.min(1, depthRatio + .08));
	neckGeom.translate(0, torsoH + neckH * .28, 0);
	const mergedGeom = mergeGeometries([torsoGeom, neckGeom], false);
	torsoGeom.dispose();
	neckGeom.dispose();
	if (!mergedGeom) throw new Error("[buildBody] Failed to merge torso and neck geometries");
	mergedGeom.computeBoundingBox();
	mergedGeom.computeBoundingSphere();
	const bodyMat = createCharacterToonMat(resolved.spec.palette.skin);
	const torsoMesh = new Mesh(mergedGeom, bodyMat);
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

