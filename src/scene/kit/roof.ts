/**
 * B4 — ARCHITECTURAL KIT: EXPOSED INTERIOR ROOF (Mặt dưới mái ngói + đòn tay + vì kèo + cột gian)
 * Replaces flat grey ceilings (L3) with real Vietnamese timber trusses, purlins, and pitched tile underside!
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import { applyWorldMeterPlaneUVs, getCrispSceneTexture, TEXTURE_CYCLE_METERS } from '../build/textures';
import { createTimberTruss } from './beams';
import { createTimberColumn } from './columns';

export function createExposedInteriorRoof(params: {
  widthM: number;
  depthM: number;
  eaveHeightM: number;
  peakHeightM: number;
  beamCount: number;
  columnBayCount: number;
  woodHex: string;
  tileHex: string;
  stoneHex: string;
  seed: number;
}): THREE.Group {
  const {
    widthM,
    depthM,
    eaveHeightM,
    peakHeightM,
    beamCount,
    columnBayCount,
    woodHex,
    tileHex,
    stoneHex,
    seed,
  } = params;

  const g = new THREE.Group();
  g.name = 'exposed_interior_roof';
  const rise = Math.max(0.15, peakHeightM - eaveHeightM);
  const halfW = widthM * 0.5;
  const slopeLen = Math.hypot(halfW, rise);
  const slopeAng = Math.atan2(rise, halfW);

  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });
  const tileTex = getCrispSceneTexture('roof_tiles_vn', tileHex, seed + 13);
  const tileMat = createStyleToonMaterial({ color: tileHex, map: tileTex, layer: 'back' });
  tileMat.side = THREE.DoubleSide;

  // Underside pitched terracotta roof planes (segmented to stay small per B-G2)
  const depthSegs = Math.max(2, Math.ceil(depthM / 2.2));
  const segD = depthM / depthSegs;
  for (const side of [-1, 1]) {
    for (let s = 0; s < depthSegs; s++) {
      const sz = -depthM * 0.5 + (s + 0.5) * segD;
      const geo = new THREE.PlaneGeometry(slopeLen + 0.08, segD + 0.04);
      applyWorldMeterPlaneUVs(geo, slopeLen, segD, TEXTURE_CYCLE_METERS.roof_tiles_vn, 0, s * segD);
      const plane = new THREE.Mesh(geo, tileMat);
      plane.position.set(side * halfW * 0.5, eaveHeightM + rise * 0.5, sz);
      plane.rotation.x = Math.PI * 0.5;
      plane.rotation.y = side * slopeAng;
      plane.name = `roof_underside_${side < 0 ? 'w' : 'e'}_${s}`;
      plane.userData.wallId = 'roof';
      g.add(plane);
    }
  }

  // Ridge beam (đòn dông) & purlins (đòn tay) running along Z
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, depthM + 0.1), woodMat);
  ridge.position.set(0, peakHeightM - 0.06, 0);
  ridge.name = 'roof_ridge_beam';
  g.add(ridge);

  for (const side of [-1, 1]) {
    for (const frac of [0.33, 0.67]) {
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, depthM + 0.06), woodMat);
      purlin.position.set(side * halfW * frac, eaveHeightM + rise * (1 - frac) - 0.06, 0);
      purlin.name = `roof_purlin_${side < 0 ? 'w' : 'e'}_${Math.round(frac * 10)}`;
      g.add(purlin);
    }
  }

  // Timber trusses spaced along room depth
  const nTrusses = Math.max(2, beamCount);
  for (let i = 0; i < nTrusses; i++) {
    const t = nTrusses === 1 ? 0.5 : i / (nTrusses - 1);
    const z = -depthM * 0.5 + 0.25 + t * Math.max(0.2, depthM - 0.5);
    const truss = createTimberTruss({
      spanM: widthM - 0.06,
      riseM: rise,
      woodHex,
      name: `roof_truss_${i}`,
    });
    truss.position.set(0, eaveHeightM - 0.05, z);
    g.add(truss);
  }

  // Wall-edge timber columns along bays (tucked against wall edge so walkable clearance stays wide)
  const nColBays = Math.max(2, columnBayCount);
  for (let i = 0; i < nColBays; i++) {
    const t = nColBays === 1 ? 0.5 : i / (nColBays - 1);
    const z = -depthM * 0.5 + 0.22 + t * Math.max(0.2, depthM - 0.44);
    for (const side of [-1, 1]) {
      const col = createTimberColumn(
        eaveHeightM,
        woodHex,
        stoneHex,
        `bay_col_${side < 0 ? 'w' : 'e'}_${i}`
      );
      col.position.set(side * (halfW - 0.11), 0, z);
      g.add(col);
    }
  }

  return g;
}
