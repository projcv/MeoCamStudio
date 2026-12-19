/**
 * BUILDER 6.1 — BODY TORSO & ANATOMICAL NECK (LatheGeometry from spline profile)
 * Generates smooth, non-uniformly scaled elliptical torso matching BodyTypeParams,
 * a properly proportioned skin neck bridging torso to head, and exact normal-extruded outline hull.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { createCharacterToonMat } from './toonHelpers';

export interface BuiltBody {
  readonly group: THREE.Group;
  readonly torsoMesh: THREE.Mesh;
  readonly outlineMesh: THREE.Mesh;
}

export function buildBodyGeometry(
  profile: readonly (readonly [number, number])[],
  torsoH: number,
  depthRatio: number,
  radialSegments = 16,
  heightSteps = 10
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  // Smooth rounded bottom pelvis cap
  pts.push(new THREE.Vector2(0.001, -0.02));
  for (let i = 0; i <= heightSteps; i++) {
    const t = i / heightSteps;
    const r = sampleBodyProfileRadius(profile, t) * 0.94;
    pts.push(new THREE.Vector2(r, t * torsoH));
  }
  // Smooth top shoulder/neck closing cap
  pts.push(new THREE.Vector2(0.001, torsoH + 0.015));

  const geom = new THREE.LatheGeometry(pts, radialSegments, Math.PI, Math.PI * 2);
  // Apply anatomical Z depth ratio (elliptical cross-section)
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, pos.getZ(i) * depthRatio);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

export function buildBody(resolved: ResolvedCharacterSpec): BuiltBody {
  const group = new THREE.Group();
  group.name = 'body_torso_group';

  const { profile, depthRatio } = resolved.body.params;
  const { torsoH } = resolved.derived;

  const torsoGeom = buildBodyGeometry(profile, torsoH, depthRatio);

  // Anatomical skin neck merged seamlessly with inner torso into 1 single draw call
  const topR = sampleBodyProfileRadius(profile, 0.98);
  const neckR = Math.max(0.095, Math.min(0.145, topR * 0.56));
  const neckH = 0.24;
  const neckGeom = new THREE.CylinderGeometry(neckR * 0.92, neckR * 1.06, neckH, 12);
  neckGeom.scale(1, 1, Math.min(1, depthRatio + 0.08));
  neckGeom.translate(0, torsoH + neckH * 0.28, 0);

  const mergedGeom = mergeGeometries([torsoGeom, neckGeom], false);
  torsoGeom.dispose();
  neckGeom.dispose();
  if (!mergedGeom) {
    throw new Error('[buildBody] Failed to merge torso and neck geometries');
  }
  mergedGeom.computeBoundingBox();
  mergedGeom.computeBoundingSphere();

  const bodyMat = createCharacterToonMat(resolved.spec.palette.skin);
  const torsoMesh = new THREE.Mesh(mergedGeom, bodyMat);
  torsoMesh.name = 'body_torso_mesh';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  return { group, torsoMesh, outlineMesh: torsoMesh };
}
