// @ts-nocheck
import * as THREE from 'three';
import { Vector3, Group, SphereGeometry, Color, Mesh } from 'three';
import { CHARACTER_TOKENS } from '../tokens';
import { createCharacterToonMat, createDeformedOutlineMesh } from './toonHelpers';

/**
* BUILDER 6.2 — DEFORMED HEAD ELLIPSOID & EXACT SURFACE PROJECTION
* Deforms base sphere via scale[x,y,z], jaw, crown, and cheek puff.
* Inverted-hull outline is built from the EXACT deformed geometry (zero offset bugs).
* Exports `projectToDeformedHeadSurface` so FaceRig decals NEVER float or clip.
*/
/**
* Pure vertex deformation function shared between buildHead and buildFace surface projection.
* Input: unit sphere point (ux, uy, uz) where ux^2 + uy^2 + uz^2 = 1.
*/
export function evaluateDeformedHeadPoint(ux, uy, uz, params, headRadius) {
	const [sx, sy, sz] = params.scale;
	let x = ux * headRadius * sx;
	const y = uy * headRadius * sy;
	let z = uz * headRadius * sz;
	if (uy < 0) {
		const jawWeight = Math.sin(Math.min(1, -uy) * Math.PI * .5);
		const jawFactor = 1 + (params.jaw - 1) * jawWeight;
		x *= jawFactor;
		z *= 1 + (params.jaw - 1) * jawWeight * .45;
	}
	if (uy > 0) {
		const crownWeight = Math.sin(Math.min(1, uy) * Math.PI * .5);
		const crownFactor = 1 + (params.crown - 1) * crownWeight;
		x *= crownFactor;
		z *= 1 + (params.crown - 1) * crownWeight * .4;
	}
	if (params.cheek > 0) {
		const yBand = Math.exp(-Math.pow((uy + .18) / .28, 2));
		const xBand = Math.pow(Math.abs(ux), 1.4);
		const frontBand = Math.max(0, (uz + .25) / 1.25);
		const puff = params.cheek * headRadius * yBand * xBand * frontBand;
		x += Math.sign(ux) * puff;
		z += puff * .55;
	}
	return new Vector3(x, y, z);
}
/**
* Projects spherical coordinates (azimuth from +Z toward +X, elevation from equator toward +Y)
* onto the EXACT deformed head surface plus a small outward surface-normal offset.
*/
export function createHeadSurfaceProjector(params, headRadius) {
	return (azimuthRad, elevationRad, normalOffsetH = CHARACTER_TOKENS.clearance.faceSurfaceOffsetH) => {
		const cosE = Math.cos(elevationRad);
		const ux = Math.sin(azimuthRad) * cosE;
		const uy = Math.sin(elevationRad);
		const p = evaluateDeformedHeadPoint(ux, uy, Math.cos(azimuthRad) * cosE, params, headRadius);
		const eps = .015;
		const pAz = evaluateDeformedHeadPoint(Math.sin(azimuthRad + eps) * cosE, uy, Math.cos(azimuthRad + eps) * cosE, params, headRadius);
		const cosE2 = Math.cos(elevationRad + eps);
		const pEl = evaluateDeformedHeadPoint(Math.sin(azimuthRad) * cosE2, Math.sin(elevationRad + eps), Math.cos(azimuthRad) * cosE2, params, headRadius);
		const tAz = pAz.sub(p);
		const tEl = pEl.sub(p);
		const normal = new Vector3().crossVectors(tAz, tEl).normalize();
		if (normal.dot(p) < 0) normal.negate();
		return {
			position: p.clone().addScaledVector(normal, normalOffsetH),
			normal
		};
	};
}
export function buildHead(resolved) {
	const group = new Group();
	group.name = "head_group";
	const headRadius = CHARACTER_TOKENS.headRadius * resolved.body.params.headScaleMul;
	const params = resolved.head.params;
	const geom = new SphereGeometry(1, 28, 20);
	const pos = geom.getAttribute("position");
	for (let i = 0; i < pos.count; i++) {
		const ux = pos.getX(i);
		const uy = pos.getY(i);
		const uz = pos.getZ(i);
		const len = Math.hypot(ux, uy, uz) || 1;
		const deformed = evaluateDeformedHeadPoint(ux / len, uy / len, uz / len, params, headRadius);
		pos.setXYZ(i, deformed.x, deformed.y, deformed.z);
	}
	pos.needsUpdate = true;
	geom.computeVertexNormals();
	geom.computeBoundingBox();
	geom.computeBoundingSphere();
	const baseSkin = new Color(resolved.spec.palette.skin);
	if (resolved.expression.params.angrySkinTintRatio > 0) baseSkin.lerp(new Color(resolved.expression.params.angrySkinHex), resolved.expression.params.angrySkinTintRatio);
	const headMaterial = createCharacterToonMat(`#${baseSkin.getHexString()}`);
	headMaterial.emissive.copy(baseSkin).lerp(new Color("#ffeedd"), .25);
	headMaterial.emissiveIntensity = .08;
	const headMesh = new Mesh(geom, headMaterial);
	headMesh.name = "head_deformed_mesh";
	headMesh.castShadow = true;
	headMesh.receiveShadow = true;
	const outlineMesh = createDeformedOutlineMesh(geom, .022, "head_deformed_outline");
	group.add(headMesh, outlineMesh);
	const projectSurface = createHeadSurfaceProjector(params, headRadius);
	return {
		group,
		headMesh,
		headMaterial,
		outlineMesh,
		baseSkinHex: resolved.spec.palette.skin,
		projectSurface
	};
}

