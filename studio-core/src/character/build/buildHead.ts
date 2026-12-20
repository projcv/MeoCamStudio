/**
 * BUILDER 6.2 — DEFORMED HEAD ELLIPSOID & EXACT SURFACE PROJECTION
 * Deforms base sphere via scale[x,y,z], jaw, crown, and cheek puff.
 * Inverted-hull outline is built from the EXACT deformed geometry (zero offset bugs).
 * Exports `projectToDeformedHeadSurface` so FaceRig decals NEVER float or clip.
 */

import * as THREE from 'three';
import type { HeadShapeParams } from '../registry/headShapes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createCharacterToonMat, createDeformedOutlineMesh } from './toonHelpers';

export interface BuiltHead {
  readonly group: THREE.Group;
  readonly headMesh: THREE.Mesh;
  readonly headMaterial: THREE.MeshToonMaterial;
  readonly outlineMesh: THREE.Mesh;
  readonly baseSkinHex: string;
  readonly projectSurface: (
    azimuthRad: number,
    elevationRad: number,
    normalOffsetH?: number
  ) => { position: THREE.Vector3; normal: THREE.Vector3 };
}

/**
 * Pure vertex deformation function shared between buildHead and buildFace surface projection.
 * Input: unit sphere point (ux, uy, uz) where ux^2 + uy^2 + uz^2 = 1.
 */
export function evaluateDeformedHeadPoint(
  ux: number,
  uy: number,
  uz: number,
  params: HeadShapeParams,
  headRadius: number
): THREE.Vector3 {
  const [sx, sy, sz] = params.scale;
  let x = ux * headRadius * sx;
  const y = uy * headRadius * sy;
  let z = uz * headRadius * sz;

  // Jaw width modulation on lower hemisphere (uy < 0)
  if (uy < 0) {
    const jawWeight = Math.sin(Math.min(1, -uy) * Math.PI * 0.5);
    const jawFactor = 1 + (params.jaw - 1) * jawWeight;
    x *= jawFactor;
    z *= 1 + (params.jaw - 1) * jawWeight * 0.45;
  }

  // Crown width modulation on upper hemisphere (uy > 0)
  if (uy > 0) {
    const crownWeight = Math.sin(Math.min(1, uy) * Math.PI * 0.5);
    const crownFactor = 1 + (params.crown - 1) * crownWeight;
    x *= crownFactor;
    z *= 1 + (params.crown - 1) * crownWeight * 0.4;
  }

  // Cheek puff around lower-side front (uy in [-0.45, 0.05], |ux| > 0.35, uz > -0.1)
  if (params.cheek > 0) {
    const yBand = Math.exp(-Math.pow((uy + 0.18) / 0.28, 2));
    const xBand = Math.pow(Math.abs(ux), 1.4);
    const frontBand = Math.max(0, (uz + 0.25) / 1.25);
    const puff = params.cheek * headRadius * yBand * xBand * frontBand;
    x += Math.sign(ux) * puff;
    z += puff * 0.55;
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * Projects spherical coordinates (azimuth from +Z toward +X, elevation from equator toward +Y)
 * onto the EXACT deformed head surface plus a small outward surface-normal offset.
 */
export function createHeadSurfaceProjector(
  params: HeadShapeParams,
  headRadius: number
): (
  azimuthRad: number,
  elevationRad: number,
  normalOffsetH?: number
) => { position: THREE.Vector3; normal: THREE.Vector3 } {
  return (azimuthRad: number, elevationRad: number, normalOffsetH = CHARACTER_TOKENS.clearance.faceSurfaceOffsetH) => {
    const cosE = Math.cos(elevationRad);
    const ux = Math.sin(azimuthRad) * cosE;
    const uy = Math.sin(elevationRad);
    const uz = Math.cos(azimuthRad) * cosE;

    const p = evaluateDeformedHeadPoint(ux, uy, uz, params, headRadius);
    // Finite-difference tangent basis for accurate outward surface normal
    const eps = 0.015;
    const pAz = evaluateDeformedHeadPoint(
      Math.sin(azimuthRad + eps) * cosE,
      uy,
      Math.cos(azimuthRad + eps) * cosE,
      params,
      headRadius
    );
    const cosE2 = Math.cos(elevationRad + eps);
    const pEl = evaluateDeformedHeadPoint(
      Math.sin(azimuthRad) * cosE2,
      Math.sin(elevationRad + eps),
      Math.cos(azimuthRad) * cosE2,
      params,
      headRadius
    );

    const tAz = pAz.sub(p);
    const tEl = pEl.sub(p);
    const normal = new THREE.Vector3().crossVectors(tAz, tEl).normalize();
    if (normal.dot(p) < 0) normal.negate();

    const position = p.clone().addScaledVector(normal, normalOffsetH);
    return { position, normal };
  };
}

export function buildHead(resolved: ResolvedCharacterSpec): BuiltHead {
  const group = new THREE.Group();
  group.name = 'head_group';

  const headRadius = CHARACTER_TOKENS.headRadius * resolved.body.params.headScaleMul;
  const params = resolved.head.params;

  // Build base sphere and deform EVERY vertex deterministically
  const geom = new THREE.SphereGeometry(1, 28, 20);
  const pos = geom.getAttribute('position');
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

  // Apply angry skin purple tint (#7b3fe4 35%) if expression is angry
  const baseSkin = new THREE.Color(resolved.spec.palette.skin);
  if (resolved.expression.params.angrySkinTintRatio > 0) {
    baseSkin.lerp(
      new THREE.Color(resolved.expression.params.angrySkinHex),
      resolved.expression.params.angrySkinTintRatio
    );
  }

  const headMaterial = createCharacterToonMat(`#${baseSkin.getHexString()}`);
  headMaterial.emissive.copy(baseSkin).lerp(new THREE.Color('#ffeedd'), 0.25);
  headMaterial.emissiveIntensity = 0.08;
  const headMesh = new THREE.Mesh(geom, headMaterial);
  headMesh.name = 'head_deformed_mesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;

  // Outline hull built from the EXACT deformed head geometry!
  const outlineMesh = createDeformedOutlineMesh(geom, 0.022, 'head_deformed_outline');
  group.add(headMesh, outlineMesh);

  const projectSurface = createHeadSurfaceProjector(params, headRadius);

  return {
    group,
    headMesh,
    headMaterial,
    outlineMesh,
    baseSkinHex: resolved.spec.palette.skin,
    projectSurface,
  };
}
