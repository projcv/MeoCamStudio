/**
 * B4 — ARCHITECTURAL KIT: TIMBER TRUSSES, TIE BEAMS & PURLINS (Vì kèo, xà ngang, đòn tay)
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';

export function createTimberTruss(params: {
  spanM: number;
  riseM: number;
  woodHex: string;
  name: string;
}): THREE.Group {
  const { spanM, riseM, woodHex, name } = params;
  const g = new THREE.Group();
  g.name = name;
  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });

  // Horizontal tie beam (xà ngang)
  const tie = new THREE.Mesh(new THREE.BoxGeometry(spanM, 0.14, 0.13), woodMat);
  tie.position.set(0, 0, 0);
  tie.name = `${name}_tie`;
  g.add(tie);

  if (riseM > 0.12) {
    // King post (trụ trốn)
    const king = new THREE.Mesh(new THREE.BoxGeometry(0.12, riseM, 0.12), woodMat);
    king.position.set(0, riseM * 0.5, 0);
    king.name = `${name}_kingpost`;
    g.add(king);

    // Two sloped rafters (kèo mái)
    const halfSpan = spanM * 0.5;
    const rafterLen = Math.hypot(halfSpan, riseM);
    const slopeAng = Math.atan2(riseM, halfSpan);
    for (const side of [-1, 1]) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(rafterLen, 0.11, 0.11), woodMat);
      rafter.position.set(side * halfSpan * 0.5, riseM * 0.5, 0);
      rafter.rotation.z = -side * slopeAng;
      rafter.name = `${name}_rafter_${side < 0 ? 'w' : 'e'}`;
      g.add(rafter);
    }

    // Two knee struts (con rường)
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.09), woodMat);
      strut.position.set(side * spanM * 0.22, riseM * 0.25, 0);
      strut.rotation.z = side * 0.45;
      strut.name = `${name}_strut_${side < 0 ? 'w' : 'e'}`;
      g.add(strut);
    }
  }

  return g;
}
