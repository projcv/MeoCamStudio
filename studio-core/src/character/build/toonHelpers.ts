/**
 * SHARED TOON MATERIAL & INVERTED-HULL OUTLINE HELPERS
 * Keeps every character mesh consistent with Style Bible 3-band toon shading
 * and crisp #1f1a18 inverted-hull outlines generated from the EXACT deformed geometry.
 */

import * as THREE from 'three';
import { TOKENS } from '../../tokens/tokens';
import { CHARACTER_TOKENS } from '../tokens';

let sharedToonGradient: THREE.DataTexture | null = null;

export function getCharacterToonGradient(): THREE.DataTexture {
  if (sharedToonGradient) return sharedToonGradient;
  const stops = TOKENS.toon.gradientStops;
  const data = new Uint8Array(stops.length * 4);
  for (let i = 0; i < stops.length; i++) {
    const v = stops[i]!;
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, stops.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

export function createCharacterToonMat(
  color: string,
  options?: {
    map?: THREE.Texture | null;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
    polygonOffset?: boolean;
    polygonOffsetFactor?: number;
  }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: getCharacterToonGradient(),
    map: options?.map ?? null,
    side: options?.side ?? THREE.FrontSide,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1.0,
    polygonOffset: options?.polygonOffset ?? false,
    polygonOffsetFactor: options?.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: options?.polygonOffsetFactor ?? 0,
  });
}

/**
 * Creates a BackSide inverted-hull outline mesh directly from the exact deformed geometry.
 * Displaces vertices smoothly along vertex normals so even non-uniform deformed shapes
 * (pear head, belly torso, flared robes) have uniform crisp outlines with zero offset mismatch.
 */
export function createDeformedOutlineMesh(
  sourceGeom: THREE.BufferGeometry,
  thickness = 0.022,
  name = 'outline_hull'
): THREE.Mesh {
  const hullGeom = sourceGeom.clone();
  hullGeom.computeVertexNormals();
  const pos = hullGeom.getAttribute('position');
  const norm = hullGeom.getAttribute('normal');
  if (pos && norm) {
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + norm.getX(i) * thickness,
        pos.getY(i) + norm.getY(i) * thickness,
        pos.getZ(i) + norm.getZ(i) * thickness
      );
    }
    pos.needsUpdate = true;
  }
  hullGeom.computeBoundingBox();
  hullGeom.computeBoundingSphere();

  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(CHARACTER_TOKENS.outline.color),
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(hullGeom, mat);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Recursively disposes geometries and non-shared materials of an Object3D subtree */
export function disposeObjectTree(root: THREE.Object3D): void {
  const seenGeoms = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      if (obj.geometry) seenGeoms.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) seenMats.add(m);
      }
    }
  });

  seenGeoms.forEach((g) => g.dispose());
  seenMats.forEach((m) => m.dispose());
}
