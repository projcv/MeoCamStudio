/**
 * B4 Kit — Visible Underside Tiled Pitched Roof & Overhanging Exterior Eaves
 * Replaces flat gray ceilings with authentic pitched timber/tile underside.
 */

import * as THREE from 'three';
import type { RoofSpec } from '../SceneSpec';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';
import { createTimberColumn } from './columns';
import { createLongitudinalPurlins, createTimberTrussFrame } from './beams';

export function buildArchitecturalRoofAndStructure(
  roof: RoofSpec,
  widthM: number,
  depthM: number,
  seed: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kit_roof_and_structure';
  group.userData.archDetail = 'roof_structure';

  const halfW = widthM * 0.5;
  const halfD = depthM * 0.5;
  const rise = Math.max(0, roof.peakHeightM - roof.eaveHeightM);

  // 1. Structural columns along east & west bay grid
  if (roof.hasColumns && roof.style !== 'open_sky') {
    const bays = Math.max(1, roof.bayCount);
    for (let i = 0; i <= bays; i++) {
      const z = -halfD + (i / bays) * depthM;
      const inset = 0.14;
      for (const side of [-1, 1] as const) {
        const col = createTimberColumn({
          heightM: roof.eaveHeightM,
          timberHex: roof.timberColorHex,
          name: `arch_col_${side > 0 ? 'e' : 'w'}_${i}`,
        });
        col.position.set(side * (halfW - inset), 0, z);
        col.userData.wallId = side > 0 ? 'wall_east' : 'wall_west';
        group.add(col);
      }
    }
  }

  // 2. Interior pitched timber roof (replaces flat ceiling!)
  if (roof.style === 'pitched_timber' || roof.style === 'flat_beam_corridor') {
    const bays = Math.max(1, roof.bayCount);
    for (let i = 0; i <= bays; i++) {
      const z = -halfD + (i / bays) * depthM;
      const truss = createTimberTrussFrame({
        spanWidthM: widthM,
        eaveHeightM: roof.eaveHeightM,
        peakHeightM: roof.peakHeightM,
        timberHex: roof.timberColorHex,
        name: `arch_truss_${i}`,
      });
      truss.position.set(0, 0, z);
      group.add(truss);
    }

    group.add(
      createLongitudinalPurlins(widthM, depthM, roof.eaveHeightM, roof.peakHeightM, roof.timberColorHex)
    );

    const { material: tileMat } = createWorldTexturedMaterial('roof_tile_clay', roof.tileColorHex, {
      side: THREE.FrontSide,
      seed: seed + 17,
      layer: 'back',
    });

    if (rise > 0.1) {
      // Two pitched roof underside slopes (single-sided inward facing so Dollhouse top view sees inside cleanly!)
      const slopeLen = Math.hypot(halfW + 0.15, rise);
      const slopeAng = Math.atan2(rise, halfW);
      for (const side of [-1, 1] as const) {
        const geo = applyWorldMeterBoxUVs(new THREE.PlaneGeometry(slopeLen, depthM + 0.2), 0.8);
        const panel = new THREE.Mesh(geo, tileMat);
        panel.position.set(side * halfW * 0.5, roof.eaveHeightM + rise * 0.5 + 0.05, 0);
        // Plane normal +Z; rotate so normal faces downward-inward into room
        panel.rotation.x = Math.PI * 0.5;
        panel.rotation.y = side * slopeAng;
        panel.name = `arch_roof_underside_${side > 0 ? 'east' : 'west'}`;
        panel.userData.wallId = 'roof';
        panel.userData.archDetail = 'pitched_tile_underside';
        group.add(panel);
      }
      // Gable end triangles (north & south)
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-halfW, 0);
      gableShape.lineTo(halfW, 0);
      gableShape.lineTo(0, rise + 0.06);
      gableShape.closePath();
      const { material: plasterMat } = createWorldTexturedMaterial('plaster_aged', '#c5b197', {
        side: THREE.FrontSide,
        seed: seed + 31,
        layer: 'back',
      });
      const northGable = new THREE.Mesh(
        applyWorldMeterBoxUVs(new THREE.ShapeGeometry(gableShape), 0.9),
        plasterMat
      );
      northGable.position.set(0, roof.eaveHeightM, -halfD);
      northGable.name = 'arch_gable_north';
      northGable.userData.wallId = 'wall_north';
      group.add(northGable);
    } else {
      // Corridor timber plank ceiling underside
      const { material: ceilWoodMat } = createWorldTexturedMaterial(
        'wood_plank_015',
        roof.timberColorHex,
        { side: THREE.FrontSide, seed: seed + 23, layer: 'back' }
      );
      const ceilGeo = applyWorldMeterBoxUVs(new THREE.PlaneGeometry(widthM + 0.1, depthM + 0.1), 0.9);
      const ceil = new THREE.Mesh(ceilGeo, ceilWoodMat);
      ceil.rotation.x = Math.PI * 0.5;
      ceil.position.set(0, roof.eaveHeightM + 0.04, 0);
      ceil.name = 'arch_corridor_timber_ceiling';
      ceil.userData.wallId = 'roof';
      ceil.userData.archDetail = 'corridor_timber_ceiling';
      group.add(ceil);
    }
  } else if (roof.style === 'eaves_overhang') {
    // Alley / Market overhanging tiled eaves projecting from side facades
    const { material: tileMat } = createWorldTexturedMaterial('roof_tile_clay', roof.tileColorHex, {
      side: THREE.DoubleSide,
      seed: seed + 41,
      layer: 'back',
    });
    const { material: woodMat } = createWorldTexturedMaterial('wood_wainscot', roof.timberColorHex, {
      layer: 'back',
    });
    const segCount = Math.max(3, roof.bayCount);
    const segLen = depthM / segCount;

    for (const side of [-1, 1] as const) {
      for (let i = 0; i < segCount; i++) {
        const z = -halfD + (i + 0.5) * segLen;
        const hOff = ((i + (side > 0 ? 1 : 0)) % 2) * 0.45;
        const eaveY = roof.eaveHeightM + hOff;
        const eaveGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.95, 0.10, segLen - 0.18), 0.8);
        const eave = new THREE.Mesh(eaveGeo, tileMat);
        eave.position.set(side * (halfW - 0.25), eaveY, z);
        eave.rotation.z = side * 0.28;
        eave.name = `arch_overhang_eave_${side > 0 ? 'e' : 'w'}_${i}`;
        eave.userData.archDetail = 'overhanging_tiled_eave';
        group.add(eave);

        // Timber corbel bracket under eave
        const brkGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.55, 0.08, 0.10), 0.8);
        const brk = new THREE.Mesh(brkGeo, woodMat);
        brk.position.set(side * (halfW - 0.12), eaveY - 0.14, z);
        brk.name = `arch_eave_bracket_${side > 0 ? 'e' : 'w'}_${i}`;
        group.add(brk);
      }
    }
  }

  return group;
}
