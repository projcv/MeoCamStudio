/**
 * GEOMETRY, MATERIAL & OUTLINE UTILITIES FOR HYBRID 3D-2D TOON CHARACTERS
 * Zero DOM/WebGL-only dependencies: works identically in Browser WebGL and Node CPU rasterizer.
 */

import * as THREE from 'three';
import { CHARACTER_TOKENS } from '../tokens';

let sharedToonGradient: THREE.DataTexture | null = null;

/**
 * Shared 3-band toon gradient map (singleton, never leaked across rebuilds).
 */
export function getSharedToonGradient(): THREE.DataTexture {
  if (!sharedToonGradient) {
    const data = new Uint8Array([
      138, 138, 138, 255,
      208, 208, 208, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    tex.userData.sharedSingleton = true;
    sharedToonGradient = tex;
  }
  return sharedToonGradient;
}

export function createCharToonMaterial(
  colorHex: string,
  options?: {
    map?: THREE.Texture | null;
    side?: THREE.Side;
    polygonOffset?: boolean;
    polygonOffsetFactor?: number;
    polygonOffsetUnits?: number;
    transparent?: boolean;
    opacity?: number;
  }
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: new THREE.Color(colorHex),
    gradientMap: getSharedToonGradient(),
    map: options?.map ?? null,
    side: options?.side ?? THREE.FrontSide,
    polygonOffset: options?.polygonOffset ?? false,
    polygonOffsetFactor: options?.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: options?.polygonOffsetUnits ?? 0,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
  });
  return mat;
}

export function createOutlineMaterial(colorHex: string = CHARACTER_TOKENS.outline.color): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    side: THREE.BackSide,
  });
}

/**
 * Creates a true inverted-hull outline directly from a deformed geometry by extruding
 * vertices along smooth normals (never drifts on deformed heads or tapered bodies).
 */
export function createNormalExtrudedOutlineGeometry(
  source: THREE.BufferGeometry,
  thickness: number
): THREE.BufferGeometry {
  const cloned = source.clone();
  if (!cloned.getAttribute('normal')) {
    cloned.computeVertexNormals();
  }
  const pos = cloned.getAttribute('position');
  const norm = cloned.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness
    );
  }
  pos.needsUpdate = true;
  cloned.computeBoundingBox();
  cloned.computeBoundingSphere();
  return cloned;
}

export function createOutlineMesh(
  sourceGeom: THREE.BufferGeometry,
  thickness: number,
  name: string,
  colorHex: string = CHARACTER_TOKENS.outline.color
): THREE.Mesh {
  const outlineGeom = createNormalExtrudedOutlineGeometry(sourceGeom, thickness);
  const mesh = new THREE.Mesh(outlineGeom, createOutlineMaterial(colorHex));
  mesh.name = name;
  return mesh;
}

/**
 * Merges an array of BufferGeometries into a single clean non-indexed BufferGeometry
 * (keeping draw calls <= 40 per character) and disposes all temporary input geometries.
 */
export function mergeAndDisposeGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geoms.length === 0) {
    return new THREE.BufferGeometry();
  }

  const prepared: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const raw of geoms) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (!g.getAttribute('uv')) {
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i) + 0.5;
        uvs[i * 2 + 1] = pos.getY(i) + 0.5;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    totalVerts += pos.count;
    prepared.push(g);
    raw.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of prepared) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      uvs[i2] = uv.getX(i);
      uvs[i2 + 1] = uv.getY(i);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Helper to translate, rotate, or scale a geometry in place and return it for chaining.
 */
export function transformGeom(
  geom: THREE.BufferGeometry,
  opts: {
    pos?: readonly [number, number, number];
    rot?: readonly [number, number, number];
    scale?: readonly [number, number, number];
  }
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (opts.rot) {
    q.setFromEuler(new THREE.Euler(opts.rot[0], opts.rot[1], opts.rot[2], 'XYZ'));
  }
  const s = opts.scale ? new THREE.Vector3(opts.scale[0], opts.scale[1], opts.scale[2]) : new THREE.Vector3(1, 1, 1);
  const p = opts.pos ? new THREE.Vector3(opts.pos[0], opts.pos[1], opts.pos[2]) : new THREE.Vector3(0, 0, 0);
  m.compose(p, q, s);
  geom.applyMatrix4(m);
  return geom;
}

/**
 * Blends two hex colors by ratio t in [0..1].
 */
export function blendHex(hexA: string, hexB: string, t: number): string {
  const cA = new THREE.Color(hexA);
  const cB = new THREE.Color(hexB);
  cA.lerp(cB, Math.max(0, Math.min(1, t)));
  return `#${cA.getHexString()}`;
}

/**
 * Darkens or lightens a hex color deterministically.
 */
export function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  if (factor >= 1) {
    c.lerp(new THREE.Color('#ffffff'), Math.min(1, factor - 1));
  } else {
    c.multiplyScalar(Math.max(0, factor));
  }
  return `#${c.getHexString()}`;
}
