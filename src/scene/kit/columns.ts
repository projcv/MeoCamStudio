/**
 * B4 — ARCHITECTURAL KIT: TRADITIONAL TIMBER COLUMNS (Cột gỗ lim + chân tảng đá)
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import { SCENE_TOKENS } from '../../../studio-core/src/tokens/scene.tokens';

export function createTimberColumn(
  heightM: number,
  woodHex: string,
  stoneHex: string,
  name: string
): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  const r = SCENE_TOKENS.arch.columnDiameter * 0.5;
  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });
  const stoneMat = createStyleToonMaterial({ color: stoneHex, layer: 'back' });

  // Stone plinth (chân tảng)
  const baseH = 0.16;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.38, baseH, 8), stoneMat);
  plinth.position.y = baseH * 0.5;
  plinth.name = `${name}_plinth`;
  g.add(plinth);

  // Tapered timber shaft
  const shaftH = Math.max(0.4, heightM - baseH - 0.12);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.04, shaftH, 10), woodMat);
  shaft.position.y = baseH + shaftH * 0.5;
  shaft.name = `${name}_shaft`;
  g.add(shaft);

  // Decorative wooden capital (đấu cột)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(r * 2.4, 0.12, r * 2.4), woodMat);
  cap.position.y = heightM - 0.06;
  cap.name = `${name}_capital`;
  g.add(cap);

  return g;
}
