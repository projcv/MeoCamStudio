/**
 * B4 Kit — Wooden Structural Columns (`cột gỗ` dia 0.20m with stone plinth & corbel capital)
 */

import * as THREE from 'three';
import { SCENE_TOKENS } from '../scene.tokens';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';

export interface ColumnBuildOptions {
  readonly heightM: number;
  readonly diameterM?: number;
  readonly timberHex?: string;
  readonly plinthHex?: string;
  readonly name?: string;
}

export function createTimberColumn(opts: ColumnBuildOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = opts.name ?? 'kit_timber_column';
  g.userData.archDetail = 'timber_column';

  const dia = opts.diameterM ?? SCENE_TOKENS.realDims.columnDiameter;
  const r = dia * 0.5;
  const plinthH = 0.14;
  const capH = 0.14;
  const shaftH = Math.max(0.4, opts.heightM - plinthH - capH);

  // Carved stone plinth base
  const plinthGeo = new THREE.CylinderGeometry(r * 1.25, r * 1.42, plinthH, 8);
  const plinthMat = new THREE.MeshToonMaterial({ color: opts.plinthHex ?? '#78726a' });
  plinthMat.userData.toonCertified = true;
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = plinthH * 0.5;
  plinth.name = `${g.name}_plinth`;
  g.add(plinth);

  // Tapered timber shaft
  const shaftGeo = applyWorldMeterBoxUVs(
    new THREE.CylinderGeometry(r * 0.92, r * 1.04, shaftH, 12),
    0.8
  );
  const { material: woodMat } = createWorldTexturedMaterial(
    'wood_wainscot',
    opts.timberHex ?? '#4e3120',
    { layer: 'mid' }
  );
  const shaft = new THREE.Mesh(shaftGeo, woodMat);
  shaft.position.y = plinthH + shaftH * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  shaft.name = `${g.name}_shaft`;
  g.add(shaft);

  // Corbel capital block supporting tie beam
  const capGeo = applyWorldMeterBoxUVs(
    new THREE.BoxGeometry(dia * 1.65, capH, dia * 1.35),
    0.8
  );
  const cap = new THREE.Mesh(capGeo, woodMat);
  cap.position.y = plinthH + shaftH + capH * 0.5;
  cap.name = `${g.name}_capital`;
  g.add(cap);

  return g;
}
