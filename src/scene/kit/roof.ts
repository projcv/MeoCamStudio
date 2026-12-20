/**
 * B4 — ARCHITECTURAL KIT: EXPOSED INTERIOR ROOF (Mặt dưới mái ngói + đòn tay + vì kèo + cột gian)
 * Replaces flat grey ceilings (L3) with real Vietnamese timber trusses, purlins, and pitched tile underside!
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import { applyWorldMeterPlaneUVs, getCrispSceneTexture, TEXTURE_CYCLE_METERS } from '../builders/textures';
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

  // Underside & outer pitched terracotta roof planes (segmented to stay small per B-G2)
  // Euler 'XYZ': Rx(+pi/2) * Ry(beta) maps local (x, y, 0) -> (x cos b, +x sin b, y).
  // West slope (side = -1): local +x goes toward ridge (x=0), so beta = +slopeAng (-side * slopeAng) lifts ridge UP.
  // East slope (side = +1): local -x goes toward ridge (x=0), so beta = -slopeAng (-side * slopeAng) lifts ridge UP.
  const eaveOverhang = 0.22;
  const depthOverhang = 0.24;
  const totalDepth = depthM + depthOverhang * 2;
  const depthSegs = Math.max(2, Math.ceil(totalDepth / 2.2));
  const segD = totalDepth / depthSegs;
  const roofThicknessOffset = 0.08;
  for (const side of [-1, 1]) {
    const extSlopeLen = slopeLen + eaveOverhang;
    const centerShift = eaveOverhang * 0.5;
    const cx = side * (halfW * 0.5 + centerShift * Math.cos(slopeAng));
    const cy = eaveHeightM + rise * 0.5 - centerShift * Math.sin(slopeAng) + roofThicknessOffset;
    for (let s = 0; s < depthSegs; s++) {
      const sz = -totalDepth * 0.5 + (s + 0.5) * segD;
      const geo = new THREE.PlaneGeometry(extSlopeLen, segD + 0.04);
      applyWorldMeterPlaneUVs(geo, extSlopeLen, segD, TEXTURE_CYCLE_METERS.roof_tiles_vn, 0, s * segD);
      const plane = new THREE.Mesh(geo, tileMat);
      plane.position.set(cx, cy, sz);
      plane.rotation.x = Math.PI * 0.5;
      plane.rotation.y = -side * slopeAng;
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

/**
 * Modern Architectural Ceiling — Clean segmented ceiling deck with structural beams,
 * acoustic timber baffles (for podcast/studio) or suspended linear light bars (for office/classroom/café).
 */
export function createModernInteriorCeiling(params: {
  kind: 'modern_flat_beams' | 'acoustic_baffle';
  widthM: number;
  depthM: number;
  ceilingHeightM: number;
  beamCount: number;
  ceilingHex: string;
  beamHex: string;
  accentHex: string;
  glowHex: string;
  seed: number;
}): THREE.Group {
  const {
    kind,
    widthM,
    depthM,
    ceilingHeightM,
    beamCount,
    ceilingHex,
    beamHex,
    accentHex,
    glowHex,
    seed,
  } = params;

  const g = new THREE.Group();
  g.name = `modern_ceiling_${kind}`;

  const ceilTex = getCrispSceneTexture('concrete_modern', ceilingHex, seed + 53);
  const ceilMat = createStyleToonMaterial({ color: ceilingHex, map: ceilTex, layer: 'back' });
  ceilMat.side = THREE.DoubleSide;
  const beamMat = createStyleToonMaterial({ color: beamHex, layer: 'back' });
  const accentMat = createStyleToonMaterial({ color: accentHex, layer: 'back' });
  const glowMat = createStyleToonMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.72,
    layer: 'mid',
  });

  // Segmented ceiling planes (kept <= 2.2m per panel so B-G2 stays clean)
  const xSegs = Math.max(2, Math.ceil(widthM / 2.2));
  const zSegs = Math.max(2, Math.ceil(depthM / 2.2));
  const segW = widthM / xSegs;
  const segD = depthM / zSegs;
  for (let ix = 0; ix < xSegs; ix++) {
    for (let iz = 0; iz < zSegs; iz++) {
      const geo = new THREE.PlaneGeometry(segW + 0.02, segD + 0.02);
      applyWorldMeterPlaneUVs(geo, segW, segD, TEXTURE_CYCLE_METERS.concrete_modern, ix * segW, iz * segD);
      const p = new THREE.Mesh(geo, ceilMat);
      p.rotation.x = Math.PI * 0.5;
      p.position.set(
        -widthM * 0.5 + (ix + 0.5) * segW,
        ceilingHeightM,
        -depthM * 0.5 + (iz + 0.5) * segD
      );
      p.name = `modern_ceil_${ix}_${iz}`;
      p.userData.wallId = 'roof';
      g.add(p);
    }
  }

  const nBeams = Math.max(2, beamCount);
  for (let i = 0; i < nBeams; i++) {
    const t = nBeams === 1 ? 0.5 : (i + 0.5) / nBeams;
    const z = -depthM * 0.5 + t * depthM;
    const beamH = kind === 'acoustic_baffle' ? 0.18 : 0.14;
    const beamD = kind === 'acoustic_baffle' ? 0.07 : 0.15;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(widthM - 0.12, beamH, beamD), beamMat);
    beam.position.set(0, ceilingHeightM - beamH * 0.5, z);
    beam.name = `modern_beam_${i}`;
    g.add(beam);

    // Suspended LED light bar or studio acoustic accent strip between beams
    if (i < nBeams - 1 || nBeams <= 3) {
      const barW = Math.min(widthM * 0.58, 2.4);
      const fixtureZ = kind === 'acoustic_baffle' ? z : z + (depthM / nBeams) * 0.45;
      if (Math.abs(fixtureZ) < depthM * 0.44) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.045, 0.09), accentMat);
        housing.position.set(0, ceilingHeightM - 0.24, fixtureZ);
        housing.name = `ceil_light_housing_${i}`;
        g.add(housing);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(barW - 0.06, 0.02, 0.06), glowMat);
        strip.position.set(0, ceilingHeightM - 0.27, fixtureZ);
        strip.name = `ceil_light_strip_${i}`;
        g.add(strip);

        for (const sx of [-1, 1]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), accentMat);
          rod.position.set(sx * (barW * 0.38), ceilingHeightM - 0.12, fixtureZ);
          g.add(rod);
        }
      }
    }
  }

  // Acoustic studio ceiling baffles running lengthwise for rich studio geometry
  if (kind === 'acoustic_baffle') {
    const slats = 6;
    for (let s = 0; s < slats; s++) {
      const sx = -widthM * 0.36 + (s / (slats - 1)) * (widthM * 0.72);
      const baffle = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.12, depthM * 0.86),
        s % 2 === 0 ? beamMat : accentMat
      );
      baffle.position.set(sx, ceilingHeightM - 0.08, 0);
      baffle.name = `acoustic_ceil_baffle_${s}`;
      g.add(baffle);
    }
  }

  return g;
}

