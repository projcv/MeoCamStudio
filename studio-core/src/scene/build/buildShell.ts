/**
 * B2 — THICK ARCHITECTURAL SHELL WITH REAL WALL OPENINGS (Zero CSG)
 * - Segmented walls around openings (left, middle, right, sill below, lintel above)
 * - Single-sided inward-facing wall faces (normal pointing inside -> zero "box from outside")
 * - Wall thickness reveals (jambs/sill/lintel) + wainscot (1.0m) + skirting (0.12m) + cornice
 * - World-meter box UVs (cycle <= 1.0m, anisotropy 8) + age stain decals with polygonOffset
 */

import * as THREE from 'three';
import type { OpeningSpec, SceneSpecV3, WallSpec } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';
import { seededMulberry } from '../../world/coords';
import {
  MATERIAL_CYCLE_METERS,
  applyWorldMeterBoxUVs,
  createWorldTexturedMaterial,
} from './sceneTextures';
import { createArchitecturalWindow } from '../kit/windows';
import { createArchitecturalDoor } from '../kit/doors';
import { createArchitecturalFloor } from '../kit/floors';
import { buildArchitecturalRoofAndStructure } from '../kit/roof';
import { createTimberColumn } from '../kit/columns';

export interface OpeningPortalWorld {
  readonly opening: OpeningSpec;
  readonly wallId: string;
  readonly centerWorld: THREE.Vector3;
  readonly outwardNormal: THREE.Vector3;
  readonly rightAxis: THREE.Vector3;
  readonly widthM: number;
  readonly heightM: number;
}

export interface WallHandle {
  readonly wallId: string;
  readonly group: THREE.Group;
  readonly inwardNormal: THREE.Vector3;
  readonly isFrontFourthWall: boolean;
}

export interface BuiltShellV3 {
  readonly group: THREE.Group;
  readonly wallHandles: readonly WallHandle[];
  readonly openingPortals: readonly OpeningPortalWorld[];
  readonly archDetailTags: readonly string[];
}

function getWallTransform(
  wall: WallSpec,
  spec: SceneSpecV3
): { origin: THREE.Vector3; rotY: number; inwardNormal: THREE.Vector3; rightAxis: THREE.Vector3 } {
  const halfW = spec.dimsReal.w * 0.5;
  const halfD = spec.dimsReal.d * 0.5;

  if (spec.kind === 'yard' && wall.id === 'cottage_facade_north') {
    return {
      origin: new THREE.Vector3(0, 0, -4.2),
      rotY: 0,
      inwardNormal: new THREE.Vector3(0, 0, 1),
      rightAxis: new THREE.Vector3(1, 0, 0),
    };
  }

  switch (wall.side) {
    case 'north':
      return {
        origin: new THREE.Vector3(0, 0, -halfD),
        rotY: 0, // local +Z faces +Z (inward)
        inwardNormal: new THREE.Vector3(0, 0, 1),
        rightAxis: new THREE.Vector3(1, 0, 0),
      };
    case 'south':
      return {
        origin: new THREE.Vector3(0, 0, halfD),
        rotY: Math.PI, // local +Z faces -Z (inward)
        inwardNormal: new THREE.Vector3(0, 0, -1),
        rightAxis: new THREE.Vector3(-1, 0, 0),
      };
    case 'west':
      return {
        origin: new THREE.Vector3(-halfW, 0, 0),
        rotY: Math.PI * 0.5, // local +Z faces +X (inward)
        inwardNormal: new THREE.Vector3(1, 0, 0),
        rightAxis: new THREE.Vector3(0, 0, -1),
      };
    case 'east':
      return {
        origin: new THREE.Vector3(halfW, 0, 0),
        rotY: -Math.PI * 0.5, // local +Z faces -X (inward)
        inwardNormal: new THREE.Vector3(-1, 0, 0),
        rightAxis: new THREE.Vector3(0, 0, 1),
      };
  }
}

/**
 * Adds a single-sided inward-facing wall segment panel (with optional wainscot lower band & skirting).
 * Local coords: x along wall length, y up, z = 0 is inner face, z = -thickness is outer face.
 */
function addSegmentedWallRect(
  parent: THREE.Group,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  wall: WallSpec,
  upperMat: THREE.MeshToonMaterial,
  wainscotMat: THREE.MeshToonMaterial,
  trimMat: THREE.MeshToonMaterial,
  upperCycleM: number,
  segName: string,
  includeOuterFace: boolean
): void {
  const segW = x1 - x0;
  const segH = y1 - y0;
  if (segW < 0.03 || segH < 0.03) return;
  const cx = (x0 + x1) * 0.5;
  const wainscotTop = wall.wainscot ? SCENE_TOKENS.realDims.wainscotH : 0;

  // Split vertically at wainscot line (1.0m) so interior walls have real two-tone wood + plaster!
  const addBand = (by0: number, by1: number, mat: THREE.MeshToonMaterial, cycleM: number, suffix: string) => {
    const bh = by1 - by0;
    if (bh < 0.02) return;
    const cy = (by0 + by1) * 0.5;
    const planeGeo = new THREE.PlaneGeometry(segW, bh);
    // World-meter UV aligned to wall local (x, y)
    const pos = planeGeo.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) + cx) / cycleM;
      uv[i * 2 + 1] = (pos.getY(i) + cy) / cycleM;
    }
    planeGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

    const innerMesh = new THREE.Mesh(planeGeo, mat);
    innerMesh.position.set(cx, cy, 0);
    innerMesh.receiveShadow = true;
    innerMesh.name = `${wall.id}_${segName}_${suffix}`;
    innerMesh.userData.wallId = wall.id;
    // Only mark huge bare un-wainscoted single panels as flat wall; articulated bay segments stay crisp
    innerMesh.userData.isFlatWall = !wall.wainscot && segW > 3.5 && bh > 2.2;
    parent.add(innerMesh);

    // For exterior alleys/yard cottage facades, also add outer back face so wall has real 3D thickness
    if (includeOuterFace) {
      const outerMesh = new THREE.Mesh(planeGeo.clone(), mat);
      outerMesh.position.set(cx, cy, -wall.thicknessM);
      outerMesh.rotation.y = Math.PI;
      outerMesh.name = `${wall.id}_${segName}_${suffix}_outer`;
      outerMesh.userData.wallId = wall.id;
      parent.add(outerMesh);
    }
  };

  if (wainscotTop > y0 && y0 < wainscotTop) {
    const splitY = Math.min(y1, wainscotTop);
    addBand(y0, splitY, wainscotMat, MATERIAL_CYCLE_METERS.wood_wainscot, 'wainscot');
    if (y1 > splitY) {
      addBand(splitY, y1, upperMat, upperCycleM, 'plaster');
    }
    // Chair rail molding at wainscot top
    if (splitY >= wainscotTop - 0.02 && splitY <= wainscotTop + 0.02) {
      const railGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(segW, 0.055, 0.045), 0.8);
      const rail = new THREE.Mesh(railGeo, trimMat);
      rail.position.set(cx, wainscotTop, 0.022);
      rail.name = `${wall.id}_${segName}_chair_rail`;
      rail.userData.wallId = wall.id;
      parent.add(rail);
    }
  } else {
    addBand(y0, y1, upperMat, upperCycleM, 'upper');
  }

  // Skirting board along floor seam (y0 ≈ 0)
  if (wall.skirting && y0 < 0.05) {
    const skH = SCENE_TOKENS.realDims.skirtingH;
    const skGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(segW, skH, 0.032), 0.8);
    const sk = new THREE.Mesh(skGeo, trimMat);
    sk.position.set(cx, skH * 0.5, 0.016);
    sk.name = `${wall.id}_${segName}_skirting`;
    sk.userData.wallId = wall.id;
    parent.add(sk);
  }

  // Crown cornice near top
  if (wall.cornice && y1 >= wall.heightM - 0.05) {
    const corH = SCENE_TOKENS.realDims.corniceH;
    const corGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(segW, corH, 0.055), 0.8);
    const cor = new THREE.Mesh(corGeo, trimMat);
    cor.position.set(cx, wall.heightM - corH * 0.5, 0.028);
    cor.name = `${wall.id}_${segName}_cornice`;
    cor.userData.wallId = wall.id;
    parent.add(cor);
  }

  // Top cap for exterior standalone walls (shows real thickness!)
  if (includeOuterFace && y1 >= wall.heightM - 0.05) {
    const capGeo = applyWorldMeterBoxUVs(
      new THREE.BoxGeometry(segW, 0.08, wall.thicknessM + 0.06),
      0.8
    );
    const cap = new THREE.Mesh(capGeo, trimMat);
    cap.position.set(cx, y1 + 0.02, -wall.thicknessM * 0.5);
    cap.name = `${wall.id}_${segName}_coping`;
    cap.userData.wallId = wall.id;
    parent.add(cap);
  }
}

export function buildSceneShellV3(spec: SceneSpecV3, seed: number): BuiltShellV3 {
  const group = new THREE.Group();
  group.name = `shell_v3_${spec.id}`;
  const wallHandles: WallHandle[] = [];
  const openingPortals: OpeningPortalWorld[] = [];
  const archDetailTags = new Set<string>();
  const rand = seededMulberry(`shell:${spec.id}`, seed);

  // 1. Floor Assembly
  const floorGroup = createArchitecturalFloor(spec.floor, spec.dimsReal.w, spec.dimsReal.d, seed);
  group.add(floorGroup);
  archDetailTags.add(`floor_${spec.floor.material}`);

  // 2. Roof & Structural Columns/Beams/Eaves
  const roofGroup = buildArchitecturalRoofAndStructure(
    spec.shell.roof,
    spec.dimsReal.w,
    spec.dimsReal.d,
    seed
  );
  group.add(roofGroup);
  archDetailTags.add(`roof_${spec.shell.roof.style}`);
  if (spec.shell.roof.hasColumns) archDetailTags.add('timber_columns');

  // 3. Build every Wall with segmented openings & real wall thickness
  const wallBaseColors: Record<string, string> = {
    plaster_aged: '#cbb69a',
    brick_patched: '#9a5842',
    wood_wainscot: '#5c3c27',
    wood_plank_015: '#7d5b41',
    terracotta_tile_030: '#8a503a',
    roof_tile_clay: '#7a3c2d',
    dirt_lane: '#705e4b',
  };

  for (const wall of spec.shell.walls) {
    const wallGroup = new THREE.Group();
    wallGroup.name = `wall_group_${wall.id}`;
    wallGroup.userData.wallId = wall.id;

    const xf = getWallTransform(wall, spec);
    wallGroup.position.copy(xf.origin);
    wallGroup.rotation.y = xf.rotY;

    const upperBaseHex = wallBaseColors[wall.material] ?? '#c8b398';
    const { material: upperMat } = createWorldTexturedMaterial(wall.material, upperBaseHex, {
      side: THREE.FrontSide,
      seed: seed + wall.id.length * 13,
      layer: 'back',
    });
    const { material: wainscotMat } = createWorldTexturedMaterial('wood_wainscot', '#5b3c27', {
      side: THREE.FrontSide,
      seed: seed + 29,
      layer: 'back',
    });
    const { material: trimMat } = createWorldTexturedMaterial(
      'wood_wainscot',
      spec.shell.roof.timberColorHex,
      { side: THREE.FrontSide, seed: seed + 47, layer: 'mid' }
    );
    const upperCycleM = MATERIAL_CYCLE_METERS[wall.material];
    const includeOuterFace = spec.kind !== 'interior';

    const wallOpenings = spec.shell.openings
      .filter((o) => o.wallId === wall.id)
      .sort((a, b) => a.offsetM - b.offsetM);

    const halfL = wall.lengthM * 0.5;

    // For alley/market exterior walls with heightVariationM > 0, segment into varied bays with subtle curve
    if (wall.heightVariationM > 0 && wallOpenings.length === 0) {
      const bayCount = Math.max(4, Math.round(wall.lengthM / 3.0));
      const bayLen = wall.lengthM / bayCount;
      for (let b = 0; b < bayCount; b++) {
        const bx0 = -halfL + b * bayLen;
        const bx1 = bx0 + bayLen;
        const bayH = wall.heightM + ((b % 3) - 1) * (wall.heightVariationM * 0.45);
        const curveT = (b + 0.5) / bayCount - 0.5;
        const curveShift = spec.exterior.alleyCurvatureM * (curveT * curveT * 4 - 0.25);

        const bayGroup = new THREE.Group();
        bayGroup.position.z = wall.side === 'west' ? curveShift : -curveShift;
        addSegmentedWallRect(
          bayGroup,
          bx0,
          bx1,
          0,
          bayH,
          { ...wall, heightM: bayH },
          upperMat,
          wainscotMat,
          trimMat,
          upperCycleM,
          `bay_${b}`,
          true
        );
        wallGroup.add(bayGroup);
      }
      archDetailTags.add('stepped_exterior_walls');
    } else {
      // Exact non-CSG segmentation around openings
      let cursorX = -halfL;
      for (let oi = 0; oi < wallOpenings.length; oi++) {
        const op = wallOpenings[oi]!;
        const opLeft = Math.max(-halfL, op.offsetM - op.widthM * 0.5);
        const opRight = Math.min(halfL, op.offsetM + op.widthM * 0.5);
        const opBottom = op.sillM;
        const opTop = Math.min(wall.heightM, op.sillM + op.heightM);

        // 1. Solid strip left of opening
        addSegmentedWallRect(
          wallGroup,
          cursorX,
          opLeft,
          0,
          wall.heightM,
          wall,
          upperMat,
          wainscotMat,
          trimMat,
          upperCycleM,
          `left_${oi}`,
          includeOuterFace
        );

        // 2. Sill strip below opening (for windows)
        if (opBottom > 0.02) {
          addSegmentedWallRect(
            wallGroup,
            opLeft,
            opRight,
            0,
            opBottom,
            wall,
            upperMat,
            wainscotMat,
            trimMat,
            upperCycleM,
            `sill_${oi}`,
            includeOuterFace
          );
        }

        // 3. Lintel strip above opening
        if (opTop < wall.heightM - 0.02) {
          addSegmentedWallRect(
            wallGroup,
            opLeft,
            opRight,
            opTop,
            wall.heightM,
            wall,
            upperMat,
            wainscotMat,
            trimMat,
            upperCycleM,
            `lintel_${oi}`,
            includeOuterFace
          );
        }

        // 4. Mount real recessed Window or Door assembly inside the cutout
        const assembly =
          op.kind === 'window'
            ? createArchitecturalWindow(op, wall.thicknessM, spec.shell.roof.timberColorHex)
            : createArchitecturalDoor(op, wall.thicknessM, spec.shell.roof.timberColorHex);
        assembly.position.set(op.offsetM, op.sillM, -wall.thicknessM * 0.5);
        assembly.userData.wallId = wall.id;
        wallGroup.add(assembly);
        archDetailTags.add(op.kind === 'window' ? 'barred_window' : `opening_${op.kind}`);

        // Compute world-space portal record for Exterior portalRoom & B-G7 checks
        const localCenter = new THREE.Vector3(op.offsetM, op.sillM + op.heightM * 0.5, 0);
        const worldCenter = localCenter.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), xf.rotY).add(xf.origin);
        openingPortals.push({
          opening: op,
          wallId: wall.id,
          centerWorld: worldCenter,
          outwardNormal: xf.inwardNormal.clone().negate(),
          rightAxis: xf.rightAxis.clone(),
          widthM: op.widthM,
          heightM: op.heightM,
        });

        cursorX = opRight;
      }

      // Trailing solid wall strip right of last opening
      addSegmentedWallRect(
        wallGroup,
        cursorX,
        halfL,
        0,
        wall.heightM,
        wall,
        upperMat,
        wainscotMat,
        trimMat,
        upperCycleM,
        'right_end',
        includeOuterFace
      );
    }

    // Subtle painterly age/stain decals on wall with polygonOffset (zero z-fighting)
    if (!wall.isFrontFourthWall) {
      const decalMat = new THREE.MeshBasicMaterial({
        color: '#4e3c2e',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      decalMat.userData.toonCertified = true;
      for (let d = 0; d < 2; d++) {
        const dx = (rand() - 0.5) * Math.max(0.6, wall.lengthM - 1.2);
        const dy = 1.2 + rand() * Math.max(0.4, wall.heightM - 1.7);
        const hitsOpening = wallOpenings.some(
          (op) => Math.abs(dx - op.offsetM) < op.widthM * 0.65 && dy > op.sillM - 0.1 && dy < op.sillM + op.heightM + 0.1
        );
        if (hitsOpening) continue;
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.32), decalMat);
        decal.position.set(dx, dy, 0.004);
        decal.name = `${wall.id}_age_decal_${d}`;
        decal.userData.wallId = wall.id;
        decal.userData.nonColliding = true;
        wallGroup.add(decal);
      }
    }

    if (wall.wainscot) archDetailTags.add('wainscot_paneling');
    if (wall.skirting) archDetailTags.add('skirting_trim');
    if (wall.cornice) archDetailTags.add('cornice_molding');

    group.add(wallGroup);
    wallHandles.push({
      wallId: wall.id,
      group: wallGroup,
      inwardNormal: xf.inwardNormal,
      isFrontFourthWall: wall.isFrontFourthWall,
    });
  }

  // 4. For Village Yard: complete traditional 3-bay cottage roof + veranda behind facade
  if (spec.kind === 'yard') {
    const cottageGroup = new THREE.Group();
    cottageGroup.name = 'kit_village_cottage_body';
    cottageGroup.userData.archDetail = 'village_cottage_facade';
    const { material: plasterMat } = createWorldTexturedMaterial('plaster_aged', '#c9b497', {
      side: THREE.DoubleSide,
      seed: seed + 71,
      layer: 'back',
    });
    const { material: tileMat } = createWorldTexturedMaterial('roof_tile_clay', spec.shell.roof.tileColorHex, {
      side: THREE.DoubleSide,
      seed: seed + 73,
      layer: 'back',
    });

    // Side & back walls of cottage behind facade (z from -4.2 to -7.4)
    const sideGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.24, 2.9, 3.2), 0.9);
    for (const s of [-1, 1] as const) {
      const sw = new THREE.Mesh(sideGeo, plasterMat);
      sw.position.set(s * 3.7, 1.45, -5.8);
      sw.name = `cottage_side_${s > 0 ? 'e' : 'w'}`;
      cottageGroup.add(sw);
    }
    const backGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(7.6, 2.9, 0.24), 0.9);
    const bw = new THREE.Mesh(backGeo, plasterMat);
    bw.position.set(0, 1.45, -7.4);
    bw.name = 'cottage_back';
    cottageGroup.add(bw);

    // Pitched tiled gable roof over cottage + overhanging front veranda
    const roofSlopeGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(8.4, 0.14, 3.4), 0.8);
    const frontSlope = new THREE.Mesh(roofSlopeGeo, tileMat);
    frontSlope.position.set(0, 3.55, -4.35);
    frontSlope.rotation.x = 0.44;
    frontSlope.name = 'cottage_roof_front';
    cottageGroup.add(frontSlope);

    const backSlope = new THREE.Mesh(roofSlopeGeo, tileMat);
    backSlope.position.set(0, 3.55, -7.15);
    backSlope.rotation.x = -0.44;
    backSlope.name = 'cottage_roof_back';
    cottageGroup.add(backSlope);

    // 4 Veranda wooden columns along porch edge (z = -3.15)
    for (const cx of [-3.3, -1.15, 1.15, 3.3]) {
      const col = createTimberColumn({
        heightM: 2.55,
        timberHex: spec.shell.roof.timberColorHex,
        name: `veranda_col_${cx}`,
      });
      col.position.set(cx, 0, -3.15);
      cottageGroup.add(col);
    }
    group.add(cottageGroup);
    archDetailTags.add('traditional_cottage_veranda');
  }

  return {
    group,
    wallHandles,
    openingPortals,
    archDetailTags: Array.from(archDetailTags),
  };
}
