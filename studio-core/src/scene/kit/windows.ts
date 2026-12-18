/**
 * B4 Kit — Recessed Window Assembly (jambs, projecting sill, lintel, turned bars `song tiện`, shutters)
 * Fits directly into REAL wall cutouts (never blocks the view to exterior world!).
 */

import * as THREE from 'three';
import type { OpeningSpec } from '../SceneSpec';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';

export function createArchitecturalWindow(
  opening: OpeningSpec,
  wallThicknessM: number,
  timberHex = '#523422'
): THREE.Group {
  const g = new THREE.Group();
  g.name = `kit_window_${opening.id}`;
  g.userData.archDetail = 'barred_window';
  g.userData.openingId = opening.id;

  const w = opening.widthM;
  const h = opening.heightM;
  const frameT = 0.075;
  const depth = wallThicknessM + 0.06;

  const { material: woodMat } = createWorldTexturedMaterial('wood_wainscot', timberHex, { layer: 'mid' });

  // Jambs (left & right)
  for (const side of [-1, 1] as const) {
    const jGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(frameT, h + frameT, depth), 0.8);
    const jamb = new THREE.Mesh(jGeo, woodMat);
    jamb.position.set(side * (w * 0.5 + frameT * 0.4), h * 0.5, 0);
    jamb.name = `${g.name}_jamb_${side > 0 ? 'r' : 'l'}`;
    g.add(jamb);
  }

  // Projecting sill (bệ cửa sổ)
  const sillGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + frameT * 2.8, frameT * 1.15, depth + 0.08), 0.8);
  const sill = new THREE.Mesh(sillGeo, woodMat);
  sill.position.set(0, -frameT * 0.45, 0.02);
  sill.name = `${g.name}_sill`;
  g.add(sill);

  // Heavy timber lintel (lanh-tô)
  const lintelGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + frameT * 3.4, frameT * 1.4, depth + 0.04), 0.8);
  const lintel = new THREE.Mesh(lintelGeo, woodMat);
  lintel.position.set(0, h + frameT * 0.65, 0);
  lintel.name = `${g.name}_lintel`;
  g.add(lintel);

  // Turned vertical wooden bars (`song tiện`)
  const bars = Math.max(0, opening.barsCount);
  for (let i = 1; i <= bars; i++) {
    const bx = -w * 0.5 + (i / (bars + 1)) * w;
    const barGeo = new THREE.CylinderGeometry(0.018, 0.022, h, 8);
    const bar = new THREE.Mesh(barGeo, woodMat);
    bar.position.set(bx, h * 0.5, 0);
    bar.name = `${g.name}_bar_${i}`;
    g.add(bar);
  }

  // Mid horizontal muntin bar
  if (bars > 0) {
    const crossGeo = new THREE.BoxGeometry(w, 0.032, 0.036);
    const cross = new THREE.Mesh(crossGeo, woodMat);
    cross.position.set(0, h * 0.52, 0);
    cross.name = `${g.name}_crossbar`;
    g.add(cross);
  }

  // Open wooden louvered shutters flanking the exterior opening
  if (opening.hasShutters) {
    const shutterW = w * 0.44;
    const { material: shutterMat } = createWorldTexturedMaterial('wood_plank_015', '#5e3d28', { layer: 'mid' });
    for (const side of [-1, 1] as const) {
      const sGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(shutterW, h - 0.04, 0.035), 0.8);
      const shutter = new THREE.Mesh(sGeo, shutterMat);
      shutter.position.set(side * (w * 0.5 + shutterW * 0.46), h * 0.5, -wallThicknessM * 0.55);
      shutter.rotation.y = side * -0.35;
      shutter.name = `${g.name}_shutter_${side > 0 ? 'r' : 'l'}`;
      g.add(shutter);
    }
  }

  return g;
}
