/**
 * B4 Kit — Timber Roof Trusses, Tie Beams, Rafters & Purlins (`xà, kèo, đòn tay`)
 */

import * as THREE from 'three';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';

export interface BeamTrussOptions {
  readonly spanWidthM: number;
  readonly eaveHeightM: number;
  readonly peakHeightM: number;
  readonly timberHex?: string;
  readonly name?: string;
}

export function createTimberTrussFrame(opts: BeamTrussOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = opts.name ?? 'kit_timber_truss';
  g.userData.archDetail = 'timber_beam_truss';

  const { material: woodMat } = createWorldTexturedMaterial(
    'wood_wainscot',
    opts.timberHex ?? '#4d3020',
    { layer: 'back' }
  );

  const halfW = opts.spanWidthM * 0.5;
  const rise = Math.max(0.05, opts.peakHeightM - opts.eaveHeightM);

  // Main horizontal tie beam (xà ngang)
  const tieGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(opts.spanWidthM, 0.16, 0.14), 0.8);
  const tieBeam = new THREE.Mesh(tieGeo, woodMat);
  tieBeam.position.set(0, opts.eaveHeightM - 0.08, 0);
  tieBeam.name = `${g.name}_tie_beam`;
  g.add(tieBeam);

  if (rise > 0.12) {
    // Central king post (trụ trốn)
    const kingGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.13, rise, 0.13), 0.8);
    const kingPost = new THREE.Mesh(kingGeo, woodMat);
    kingPost.position.set(0, opts.eaveHeightM + rise * 0.5 - 0.04, 0);
    kingPost.name = `${g.name}_king_post`;
    g.add(kingPost);

    // Pitched rafters (kèo trái & phải)
    const rafterLen = Math.hypot(halfW, rise) + 0.14;
    const slopeAng = Math.atan2(rise, halfW);
    for (const side of [-1, 1] as const) {
      const rafGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(rafterLen, 0.11, 0.11), 0.8);
      const rafter = new THREE.Mesh(rafGeo, woodMat);
      rafter.position.set(side * halfW * 0.5, opts.eaveHeightM + rise * 0.5, 0);
      rafter.rotation.z = -side * slopeAng;
      rafter.name = `${g.name}_rafter_${side > 0 ? 'r' : 'l'}`;
      g.add(rafter);
    }
  }

  return g;
}

export function createLongitudinalPurlins(
  spanWidthM: number,
  lengthM: number,
  eaveHeightM: number,
  peakHeightM: number,
  timberHex = '#4d3020'
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kit_roof_purlins';
  g.userData.archDetail = 'roof_purlins';

  const { material: woodMat } = createWorldTexturedMaterial('wood_wainscot', timberHex, { layer: 'back' });
  const halfW = spanWidthM * 0.5;
  const rise = Math.max(0, peakHeightM - eaveHeightM);

  // Ridge beam + 2 intermediate purlins per slope
  const fracs = rise > 0.12 ? [-0.72, -0.36, 0, 0.36, 0.72] : [-0.65, 0, 0.65];
  for (let i = 0; i < fracs.length; i++) {
    const f = fracs[i]!;
    const x = f * halfW;
    const y = eaveHeightM + rise * (1 - Math.abs(f)) - 0.04;
    const pGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.09, 0.09, lengthM), 0.8);
    const purlin = new THREE.Mesh(pGeo, woodMat);
    purlin.position.set(x, y, 0);
    purlin.name = `kit_purlin_${i}`;
    g.add(purlin);
  }
  return g;
}
