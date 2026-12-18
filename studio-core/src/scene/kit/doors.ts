/**
 * B4 Kit — Recessed Door & Archway Assembly (jambs, lintel, threshold, paneled leaf ajar into portalRoom)
 */

import * as THREE from 'three';
import type { OpeningSpec } from '../SceneSpec';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';

export function createArchitecturalDoor(
  opening: OpeningSpec,
  wallThicknessM: number,
  timberHex = '#4f3222',
  brassHex = '#d8a547'
): THREE.Group {
  const g = new THREE.Group();
  g.name = `kit_${opening.kind}_${opening.id}`;
  g.userData.archDetail = opening.kind === 'archway' ? 'corridor_archway' : 'paneled_door';
  g.userData.openingId = opening.id;

  const w = opening.widthM;
  const h = opening.heightM;
  const frameT = 0.09;
  const depth = wallThicknessM + 0.06;

  const { material: woodMat } = createWorldTexturedMaterial('wood_wainscot', timberHex, { layer: 'mid' });

  // Jambs (left & right)
  for (const side of [-1, 1] as const) {
    const jGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(frameT, h + frameT * 0.5, depth), 0.8);
    const jamb = new THREE.Mesh(jGeo, woodMat);
    jamb.position.set(side * (w * 0.5 + frameT * 0.45), h * 0.5, 0);
    jamb.name = `${g.name}_jamb_${side > 0 ? 'r' : 'l'}`;
    g.add(jamb);
  }

  // Timber header lintel
  const lintelGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + frameT * 3.0, frameT * 1.35, depth + 0.04), 0.8);
  const lintel = new THREE.Mesh(lintelGeo, woodMat);
  lintel.position.set(0, h + frameT * 0.6, 0);
  lintel.name = `${g.name}_lintel`;
  g.add(lintel);

  // Threshold sill on floor
  const threshGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + frameT, 0.045, depth), 0.8);
  const thresh = new THREE.Mesh(threshGeo, woodMat);
  thresh.position.set(0, 0.022, 0);
  thresh.name = `${g.name}_threshold`;
  g.add(thresh);

  // Paneled door leaf slightly ajar (32°) so viewer sees real depth into portalRoom behind!
  if (opening.kind === 'door') {
    const pivot = new THREE.Group();
    pivot.position.set(-w * 0.5 + 0.02, 0, -wallThicknessM * 0.32);
    const swingDir = opening.doorSwingSide === 'outward' ? -1 : 1;
    pivot.rotation.y = swingDir * 0.58; // ~33 deg open into portal room

    const { material: panelMat } = createWorldTexturedMaterial('wood_plank_015', '#5e3b25', { layer: 'mid' });
    const leafGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w - 0.04, h - 0.05, 0.055), 0.8);
    const leaf = new THREE.Mesh(leafGeo, panelMat);
    leaf.position.set((w - 0.04) * 0.5, (h - 0.05) * 0.5 + 0.04, 0);
    leaf.name = `${g.name}_leaf`;
    pivot.add(leaf);

    // Raised wooden stiles/rails (cửa panô detail)
    for (const py of [0.55, 1.42]) {
      const railGeo = new THREE.BoxGeometry(w * 0.68, 0.54, 0.075);
      const rail = new THREE.Mesh(railGeo, woodMat);
      rail.position.set((w - 0.04) * 0.5, py, 0);
      rail.name = `${g.name}_panel_${py}`;
      pivot.add(rail);
    }

    // Brass handle ring
    const brassMat = new THREE.MeshToonMaterial({ color: brassHex });
    brassMat.userData.toonCertified = true;
    const knob = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 12), brassMat);
    knob.position.set(w * 0.82, 1.0, 0.045);
    knob.name = `${g.name}_brass_ring`;
    pivot.add(knob);

    g.add(pivot);
  }

  return g;
}
