/**
 * B2 + B4 — ARCHITECTURAL KIT: REAL-METER TEXTURED FLOORS & WOVEN RUGS
 * 0.30m terracotta tile grid or 0.15m wooden planks via world-meter UVs (cycle <= 1.0m).
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import type { FloorSpec } from '../SceneSpec';
import { applyWorldMeterPlaneUVs, getCrispSceneTexture, TEXTURE_CYCLE_METERS } from '../builders/textures';

export function createSceneFloor(params: {
  widthM: number;
  depthM: number;
  floor: FloorSpec;
  floorHex: string;
  rugHex: string;
  seed: number;
  receiveShadow: boolean;
}): THREE.Group {
  const { widthM, depthM, floor, floorHex, rugHex, seed, receiveShadow } = params;
  const g = new THREE.Group();
  g.name = 'scene_floor_group';

  const tex = getCrispSceneTexture(floor.material, floorHex, seed + 7);
  const mat = createStyleToonMaterial({ color: floorHex, map: tex, layer: 'back' });
  const cycle = Math.min(floor.tileCycleM, TEXTURE_CYCLE_METERS[floor.material]);

  const geo = new THREE.PlaneGeometry(widthM, depthM, 4, 4);
  applyWorldMeterPlaneUVs(geo, widthM, depthM, cycle);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = 0.0;
  mesh.receiveShadow = receiveShadow;
  mesh.name = `scene_floor_${floor.material}`;
  mesh.userData.textureCycleM = cycle;
  g.add(mesh);

  if (floor.hasRug && floor.rugRect) {
    const r = floor.rugRect;
    const rugTex = getCrispSceneTexture('rug_woven', rugHex, seed + 17);
    const rugMat = createStyleToonMaterial({ color: rugHex, map: rugTex, layer: 'back' });
    const rugGeo = new THREE.PlaneGeometry(r.w, r.d);
    applyWorldMeterPlaneUVs(rugGeo, r.w, r.d, TEXTURE_CYCLE_METERS.rug_woven);
    const rug = new THREE.Mesh(rugGeo, rugMat);
    rug.rotation.x = -Math.PI * 0.5;
    rug.position.set(r.x, 0.008, r.z);
    rug.receiveShadow = receiveShadow;
    rug.name = 'scene_floor_rug';
    rug.userData.textureCycleM = TEXTURE_CYCLE_METERS.rug_woven;
    g.add(rug);
  }

  return g;
}
