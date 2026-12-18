/**
 * B4 Kit — Calibrated Metric Floors (0.30m terracotta tile grid, 0.15m wood planks, woven rugs)
 */

import * as THREE from 'three';
import type { FloorSpec } from '../SceneSpec';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';

export function createArchitecturalFloor(
  floor: FloorSpec,
  widthM: number,
  depthM: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kit_floor_assembly';
  g.userData.archDetail = `floor_${floor.material}`;

  const { material: floorMat } = createWorldTexturedMaterial(floor.material, floor.baseHex, {
    side: THREE.FrontSide,
    seed: seed + 5,
    layer: 'back',
  });

  // Main interior/yard floor slab resting with top at y = 0.000
  const slabGeo = applyWorldMeterBoxUVs(
    new THREE.BoxGeometry(widthM + 0.4, 0.16, depthM + 0.4),
    floor.material === 'terracotta_tile_030' ? 0.90 : 0.90
  );
  const slab = new THREE.Mesh(slabGeo, floorMat);
  slab.position.set(0, -0.08, 0);
  slab.receiveShadow = true;
  slab.name = 'scene_floor_slab';
  g.add(slab);

  // Woven floor rug with border trim (offset +0.012m to eliminate z-fighting)
  if (floor.rug) {
    const rMat = new THREE.MeshToonMaterial({ color: floor.rug.colorHex });
    rMat.userData.toonCertified = true;
    const rugGeo = new THREE.BoxGeometry(floor.rug.sizeWM, 0.016, floor.rug.sizeDM);
    const rug = new THREE.Mesh(rugGeo, rMat);
    rug.position.set(floor.rug.posXZ[0], 0.008, floor.rug.posXZ[1]);
    rug.receiveShadow = true;
    rug.name = 'scene_woven_rug';
    g.add(rug);

    const trimMat = new THREE.MeshToonMaterial({ color: '#d4a654' });
    trimMat.userData.toonCertified = true;
    const trimGeo = new THREE.BoxGeometry(floor.rug.sizeWM - 0.16, 0.018, floor.rug.sizeDM - 0.16);
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(floor.rug.posXZ[0], 0.009, floor.rug.posXZ[1]);
    trim.name = 'scene_woven_rug_trim';
    g.add(trim);
  }

  return g;
}
