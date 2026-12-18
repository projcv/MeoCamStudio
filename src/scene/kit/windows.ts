/**
 * B2 + B4 — ARCHITECTURAL KIT: RECESSED TRUE WINDOW FRAME (Khuôn cửa sổ, bệ, lanh-tô, song tiện)
 * Zero flat-sticker glass: open real aperture revealing exterior parallax world (B3 / B-G7).
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';

export function createTrueWindowFrame(params: {
  id: string;
  widthM: number;
  heightM: number;
  wallThicknessM: number;
  woodHex: string;
  hasBars: boolean;
  barCount: number;
}): THREE.Group {
  const { id, widthM, heightM, wallThicknessM, woodHex, hasBars, barCount } = params;
  const g = new THREE.Group();
  g.name = `window_frame_${id}`;
  const frameDepth = Math.max(0.18, wallThicknessM + 0.04);
  const jambT = 0.065;
  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });

  // Left & right jambs (khuôn đứng)
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, heightM + 0.04, frameDepth), woodMat);
    jamb.position.set(side * (widthM * 0.5 - jambT * 0.4), 0, 0);
    jamb.name = `${id}_jamb_${side < 0 ? 'l' : 'r'}`;
    g.add(jamb);
  }

  // Lintel (lanh-tô trên)
  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.14, 0.085, frameDepth + 0.03),
    woodMat
  );
  lintel.position.set(0, heightM * 0.5 + 0.02, 0);
  lintel.name = `${id}_lintel`;
  g.add(lintel);

  // Recessed protruding window sill (bệ cửa sổ)
  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.16, 0.065, frameDepth + 0.08),
    woodMat
  );
  sill.position.set(0, -heightM * 0.5 - 0.015, 0.02);
  sill.name = `${id}_sill`;
  g.add(sill);

  // Turned wooden vertical bars (song tiện) + horizontal transom
  if (hasBars && barCount > 0) {
    const innerW = widthM - jambT * 2;
    for (let i = 1; i <= barCount; i++) {
      const x = -innerW * 0.5 + (i / (barCount + 1)) * innerW;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, heightM - 0.06, 6), woodMat);
      bar.position.set(x, 0, -0.01);
      bar.name = `${id}_bar_${i}`;
      g.add(bar);
    }
    const transom = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.035, 0.035), woodMat);
    transom.position.set(0, heightM * 0.14, -0.01);
    transom.name = `${id}_transom`;
    g.add(transom);
  }

  return g;
}
