// @ts-nocheck
import * as THREE from 'three';
import {
  DataTexture,
  RGBAFormat,
  NearestFilter,
  MeshToonMaterial,
  Color,
  BackSide,
  MeshBasicMaterial,
  Mesh,
} from 'three';
import { TOKENS } from '../../tokens/tokens';
import { CHARACTER_TOKENS } from '../tokens';

/**
* SHARED TOON MATERIAL & INVERTED-HULL OUTLINE HELPERS
* Keeps every character mesh consistent with Style Bible 3-band toon shading
* and crisp #1f1a18 inverted-hull outlines generated from the EXACT deformed geometry.
*/
var sharedToonGradient = null;
export function getCharacterToonGradient() {
	if (sharedToonGradient) return sharedToonGradient;
	const stops = TOKENS.toon.gradientStops;
	const data = new Uint8Array(stops.length * 4);
	for (let i = 0; i < stops.length; i++) {
		const v = stops[i];
		data[i * 4] = v;
		data[i * 4 + 1] = v;
		data[i * 4 + 2] = v;
		data[i * 4 + 3] = 255;
	}
	const tex = new DataTexture(data, stops.length, 1, RGBAFormat);
	tex.minFilter = NearestFilter;
	tex.magFilter = NearestFilter;
	tex.generateMipmaps = false;
	tex.needsUpdate = true;
	sharedToonGradient = tex;
	return tex;
}
export function createCharacterToonMat(color, options) {
	return new MeshToonMaterial({
		color: new Color(color),
		gradientMap: getCharacterToonGradient(),
		map: options?.map ?? null,
		side: options?.side ?? 0,
		transparent: options?.transparent ?? false,
		opacity: options?.opacity ?? 1,
		polygonOffset: options?.polygonOffset ?? false,
		polygonOffsetFactor: options?.polygonOffsetFactor ?? 0,
		polygonOffsetUnits: options?.polygonOffsetFactor ?? 0
	});
}
/**
* Creates a BackSide inverted-hull outline mesh directly from the exact deformed geometry.
* Displaces vertices smoothly along vertex normals so even non-uniform deformed shapes
* (pear head, belly torso, flared robes) have uniform crisp outlines with zero offset mismatch.
*/
export function createDeformedOutlineMesh(sourceGeom, thickness = .022, name = "outline_hull") {
	const hullGeom = sourceGeom.clone();
	hullGeom.computeVertexNormals();
	const pos = hullGeom.getAttribute("position");
	const norm = hullGeom.getAttribute("normal");
	if (pos && norm) {
		for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + norm.getX(i) * thickness, pos.getY(i) + norm.getY(i) * thickness, pos.getZ(i) + norm.getZ(i) * thickness);
		pos.needsUpdate = true;
	}
	hullGeom.computeBoundingBox();
	hullGeom.computeBoundingSphere();
	const mat = new MeshBasicMaterial({
		color: new Color(CHARACTER_TOKENS.outline.color),
		side: 1
	});
	const mesh = new Mesh(hullGeom, mat);
	mesh.name = name;
	mesh.castShadow = false;
	mesh.receiveShadow = false;
	return mesh;
}

