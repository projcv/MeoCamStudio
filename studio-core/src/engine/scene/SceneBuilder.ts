import * as THREE from 'three';
import type { SceneSpec } from '../../schemas/v2';
import type { QualityTier } from '../../tokens/tokens';
import type { TimeOfDay } from '../../tokens/style';
import { SCALE, metersToWorld } from '../../tokens/scale';
import {
  SCENE_PALETTES_BY_TIME,
  computeUvRepeatForMeters,
  getPainterlyTexture,
  type SceneFiveColorPalette,
  type UvTexelAuditEntry,
} from '../../tokens/materials';
import {
  createStyleToonMaterial,
  createStyleToonMesh,
  type StyleToonBundle,
} from '../style/ToonMaterialFactory';
import { seededRandom } from '../random';
import type { ObstacleAABB } from '../interaction/nav';

export interface BuiltSceneV2 {
  spec: SceneSpec;
  timeOfDay: TimeOfDay;
  seed: number;
  group: THREE.Group;
  palette: SceneFiveColorPalette;
  dressingCount: number;
  depthLayersPresent: number;
  closedShellValid: boolean;
  toonAudit: { totalMeshes: number; uncertifiedMeshes: number; backHullViolations: number };
  uvAudit: { entries: UvTexelAuditEntry[]; violations: number; pass: boolean };
  dustMoteRadiusWorld: number;
  propWorldPositions: Record<string, [number, number, number]>;
  stageMarksWorld: Record<string, [number, number, number]>;
  navObstacles: ObstacleAABB[];
  practicalLightPos: [number, number, number] | null;
  setQualityTier: (tier: QualityTier) => void;
  updateAtmosphere: (frame: number) => void;
  syncInteractiveState: (opts: {
    hiddenPropId?: string | null;
    placedPropOverride?: { propId: string; position: THREE.Vector3 } | null;
    doorOpenAngleRad?: number;
  }) => void;
}

interface DustMoteData {
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  scale: number;
}

function addWallTrimBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  pos: [number, number, number],
  color: string,
  tier: QualityTier,
  bundles: StyleToonBundle[],
  name: string
) {
  const b = createStyleToonMesh(new THREE.BoxGeometry(w, h, d), {
    color,
    layer: 'back',
    outline: false,
    qualityTier: tier,
    castShadow: false,
    receiveShadow: true,
    name,
  });
  b.group.position.set(pos[0], pos[1], pos[2]);
  parent.add(b.group);
  bundles.push(b);
}

function createWindowAssembly(
  w: number,
  h: number,
  frameColor: string,
  skyColor: string,
  tier: QualityTier,
  bundles: StyleToonBundle[]
): THREE.Group {
  const win = new THREE.Group();
  win.name = 'recessed_window';

  // Glowing exterior sky plane recessed inside the frame
  const glassMat = new THREE.MeshBasicMaterial({ color: skyColor });
  glassMat.userData.toonCertified = true;
  glassMat.userData.depthLayer = 'back';
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.12, h - 0.12),
    glassMat
  );
  glass.position.z = 0.02;
  win.add(glass);

  const frameT = 0.09;
  const frameD = 0.16;
  // Top, bottom sill, left, right jambs + wooden mullions
  addWallTrimBox(win, w + 0.14, frameT, frameD + 0.06, [0, -h / 2, 0.04], frameColor, tier, bundles, 'win_sill');
  addWallTrimBox(win, w + 0.08, frameT, frameD, [0, h / 2, 0.02], frameColor, tier, bundles, 'win_header');
  addWallTrimBox(win, frameT, h, frameD, [-w / 2, 0, 0.02], frameColor, tier, bundles, 'win_left');
  addWallTrimBox(win, frameT, h, frameD, [w / 2, 0, 0.02], frameColor, tier, bundles, 'win_right');
  // Cross mullions
  addWallTrimBox(win, 0.05, h - 0.1, 0.06, [0, 0, 0.05], frameColor, tier, bundles, 'win_mullion_v');
  addWallTrimBox(win, w - 0.1, 0.05, 0.06, [0, 0.08, 0.05], frameColor, tier, bundles, 'win_mullion_h');

  return win;
}

function createDoorAssembly(
  w: number,
  h: number,
  woodColor: string,
  accentColor: string,
  tier: QualityTier,
  bundles: StyleToonBundle[]
): THREE.Group {
  const door = new THREE.Group();
  door.name = 'recessed_door';
  const frameT = 0.11;
  const frameD = 0.18;

  // Outer door frame
  addWallTrimBox(door, w + 0.18, frameT, frameD, [0, h + frameT * 0.4, 0.02], woodColor, tier, bundles, 'door_header');
  addWallTrimBox(door, frameT, h, frameD, [-w / 2 - frameT * 0.4, h / 2, 0.02], woodColor, tier, bundles, 'door_jamb_l');
  addWallTrimBox(door, frameT, h, frameD, [w / 2 + frameT * 0.4, h / 2, 0.02], woodColor, tier, bundles, 'door_jamb_r');

  // Hinged door pivot at left jamb edge so door leaf & knob swing physically during open_door!
  const hingePivot = new THREE.Group();
  hingePivot.name = 'door_hinge_pivot';
  hingePivot.position.set(-w * 0.5 + 0.02, 0, 0.02);
  door.add(hingePivot);

  // Door leaf (mid layer, subtle hero feel)
  const leaf = createStyleToonMesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.09), {
    color: woodColor,
    layer: 'mid',
    outline: false,
    qualityTier: tier,
    name: 'door_leaf',
  });
  leaf.group.position.set(w * 0.5 - 0.02, h / 2, 0);
  hingePivot.add(leaf.group);
  bundles.push(leaf);

  // Brass doorknob mounted on swinging door leaf
  const knob = createStyleToonMesh(new THREE.SphereGeometry(0.055, 10, 8), {
    color: accentColor,
    layer: 'mid',
    isHeroProp: true,
    qualityTier: tier,
    name: 'door_knob',
  });
  knob.group.position.set(w * 0.86 - 0.02, metersToWorld(1.0), 0.09);
  hingePivot.add(knob.group);
  bundles.push(knob);

  return door;
}

function buildInteriorShell(
  spec: SceneSpec,
  palette: SceneFiveColorPalette,
  seed: number,
  tier: QualityTier,
  bundles: StyleToonBundle[],
  propWorldPositions: Record<string, [number, number, number]>,
  uvAuditEntries: UvTexelAuditEntry[]
): THREE.Group {
  const shellGroup = new THREE.Group();
  shellGroup.name = `shell_interior_${spec.id}`;

  const [wMeters, hMeters, dMeters] = spec.shell.size_m;
  const W = metersToWorld(wMeters);
  const H = metersToWorld(hMeters);
  const D = metersToWorld(dMeters);
  const wallT = metersToWorld(SCALE.realMeters.wallThickness);

  // Calibrated UV repeats per real-world meter (VW-T07 / Gate G23)
  const floorU = computeUvRepeatForMeters('room_floor.u', wMeters, spec.shell.floor_material);
  const floorV = computeUvRepeatForMeters('room_floor.v', dMeters, spec.shell.floor_material);
  const wallU = computeUvRepeatForMeters('wall_back.u', wMeters, spec.shell.wall_material);
  const wallV = computeUvRepeatForMeters('wall_back.v', hMeters, spec.shell.wall_material);
  uvAuditEntries.push(floorU, floorV, wallU, wallV);

  const floorTexBase = getPainterlyTexture(spec.shell.floor_material, palette.floorMid, 'back', seed);
  const floorTex = floorTexBase ? floorTexBase.clone() : null;
  if (floorTex) {
    floorTex.repeat.set(floorU.repeat, floorV.repeat);
    floorTex.needsUpdate = true;
  }
  const wallTexBase = getPainterlyTexture(spec.shell.wall_material, palette.wallMid, 'back', seed + 7);
  const wallTex = wallTexBase ? wallTexBase.clone() : null;
  if (wallTex) {
    wallTex.repeat.set(wallU.repeat, wallV.repeat);
    wallTex.needsUpdate = true;
  }

  // Floor (back layer, NO outline)
  const floorMat = createStyleToonMaterial({
    color: palette.floorMid,
    map: floorTex,
    layer: 'back',
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + wallT * 2, 0.2, D + wallT * 2), floorMat);
  floor.position.set(0, -0.1, 0);
  floor.receiveShadow = tier === 'high';
  floor.name = 'room_floor';
  shellGroup.add(floor);

  // Ceiling (closed shell top, prevents void leaks on low-angle shots)
  const ceilingMat = createStyleToonMaterial({
    color: palette.bgDark,
    layer: 'back',
  });
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W + wallT * 2, 0.18, D + wallT * 2), ceilingMat);
  ceiling.position.set(0, H + 0.09, 0);
  ceiling.name = 'room_ceiling';
  shellGroup.add(ceiling);

  // Exposed wooden ceiling beams for architectural warmth
  for (let i = -1; i <= 1; i++) {
    addWallTrimBox(
      shellGroup,
      W,
      0.16,
      0.18,
      [0, H - 0.08, i * (D * 0.28)],
      palette.woodAccent,
      tier,
      bundles,
      `ceiling_beam_${i}`
    );
  }

  // 4 Thick Walls (back, left, right, plus front back-wall behind camera so 360 turnaround sees a closed room!)
  const wallMat = createStyleToonMaterial({
    color: palette.wallMid,
    map: wallTex,
    layer: 'back',
  });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + wallT * 2, H, wallT), wallMat);
  backWall.position.set(0, H / 2, -D / 2 - wallT / 2);
  backWall.receiveShadow = tier === 'high';
  backWall.name = 'wall_back';
  shellGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, D + wallT * 2), wallMat);
  leftWall.position.set(-W / 2 - wallT / 2, H / 2, 0);
  leftWall.receiveShadow = tier === 'high';
  leftWall.name = 'wall_left';
  shellGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, D + wallT * 2), wallMat);
  rightWall.position.set(W / 2 + wallT / 2, H / 2, 0);
  rightWall.receiveShadow = tier === 'high';
  rightWall.name = 'wall_right';
  shellGroup.add(rightWall);

  // Front wall positioned behind the wide camera (BackSide plane so outside camera can always see inside cleanly)
  const frontWallMat = createStyleToonMaterial({
    color: palette.wallMid,
    layer: 'back',
  });
  frontWallMat.side = THREE.BackSide;
  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W + wallT * 2, H), frontWallMat);
  frontWall.position.set(0, H / 2, D / 2 + 1.8);
  frontWall.name = 'wall_front_backface';
  frontWall.userData.wall_4th = true;
  shellGroup.add(frontWall);

  // Wainscot, Baseboard, Crown molding along back, left, right walls
  const wainscotH = metersToWorld(SCALE.realMeters.wainscotHeight);
  const baseH = metersToWorld(SCALE.realMeters.baseboardHeight);
  const crownH = metersToWorld(SCALE.realMeters.crownHeight);

  if (spec.shell.wainscot) {
    addWallTrimBox(shellGroup, W, wainscotH, 0.05, [0, wainscotH / 2, -D / 2 + 0.025], palette.woodAccent, tier, bundles, 'wainscot_back');
    addWallTrimBox(shellGroup, 0.05, wainscotH, D, [-W / 2 + 0.025, wainscotH / 2, 0], palette.woodAccent, tier, bundles, 'wainscot_left');
    addWallTrimBox(shellGroup, 0.05, wainscotH, D, [W / 2 - 0.025, wainscotH / 2, 0], palette.woodAccent, tier, bundles, 'wainscot_right');
    // Chair rail cap
    addWallTrimBox(shellGroup, W, 0.06, 0.09, [0, wainscotH, -D / 2 + 0.04], palette.floorMid, tier, bundles, 'rail_back');
    addWallTrimBox(shellGroup, 0.09, 0.06, D, [-W / 2 + 0.04, wainscotH, 0], palette.floorMid, tier, bundles, 'rail_left');
    addWallTrimBox(shellGroup, 0.09, 0.06, D, [W / 2 - 0.04, wainscotH, 0], palette.floorMid, tier, bundles, 'rail_right');
  }
  if (spec.shell.baseboard) {
    addWallTrimBox(shellGroup, W, baseH, 0.08, [0, baseH / 2, -D / 2 + 0.04], palette.bgDark, tier, bundles, 'base_back');
    addWallTrimBox(shellGroup, 0.08, baseH, D, [-W / 2 + 0.04, baseH / 2, 0], palette.bgDark, tier, bundles, 'base_left');
    addWallTrimBox(shellGroup, 0.08, baseH, D, [W / 2 - 0.04, baseH / 2, 0], palette.bgDark, tier, bundles, 'base_right');
  }
  if (spec.shell.crown) {
    addWallTrimBox(shellGroup, W, crownH, 0.1, [0, H - crownH / 2, -D / 2 + 0.05], palette.woodAccent, tier, bundles, 'crown_back');
    addWallTrimBox(shellGroup, 0.1, crownH, D, [-W / 2 + 0.05, H - crownH / 2, 0], palette.woodAccent, tier, bundles, 'crown_left');
    addWallTrimBox(shellGroup, 0.1, crownH, D, [W / 2 - 0.05, H - crownH / 2, 0], palette.woodAccent, tier, bundles, 'crown_right');
  }

  // Subtle ambient-occlusion grounding strips along floor-wall seams
  const aoMat = new THREE.MeshBasicMaterial({
    color: '#120f1c',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  aoMat.userData.toonCertified = true;
  const aoBack = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.42), aoMat);
  aoBack.rotation.x = -Math.PI / 2;
  aoBack.position.set(0, 0.004, -D / 2 + 0.21);
  shellGroup.add(aoBack);

  // Woven floor rug if defined
  if (spec.shell.rug) {
    const rw = metersToWorld(spec.shell.rug.size_m[0]);
    const rd = metersToWorld(spec.shell.rug.size_m[1]);
    const rugTex = getPainterlyTexture('rug_woven', '#9b4b3a', 'mid', seed + 19);
    const rugMat = createStyleToonMaterial({
      color: '#9b4b3a',
      map: rugTex,
      layer: 'mid',
    });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.025, rd), rugMat);
    rug.position.set(metersToWorld(spec.shell.rug.pos_m[0]), 0.012, metersToWorld(spec.shell.rug.pos_m[1]));
    rug.receiveShadow = tier === 'high';
    rug.name = 'woven_rug';
    shellGroup.add(rug);
  }

  // Openings (recessed windows & doors + hard-edged cel window light pool on floor!)
  for (const op of spec.shell.openings) {
    const ow = metersToWorld(op.size_m[0]);
    const oh = metersToWorld(op.size_m[1]);
    const sill = metersToWorld(op.sill_m);
    const posOffset = metersToWorld(op.pos_m);

    const assembly =
      op.kind === 'window'
        ? createWindowAssembly(ow, oh, palette.woodAccent, palette.skyHorizon, tier, bundles)
        : createDoorAssembly(ow, oh, palette.woodAccent, palette.focalHighlight, tier, bundles);

    const yPos = op.kind === 'window' ? sill + oh / 2 : 0;

    if (op.wall === 'left') {
      assembly.position.set(-W / 2 + 0.04, yPos, posOffset);
      assembly.rotation.y = Math.PI / 2;
      if (op.kind === 'door') {
        propWorldPositions.wooden_door = [-W / 2 + 0.16, 1.05, posOffset];
      }
      if (op.kind === 'window' && spec.lighting.window_light_pool) {
        const poolMat = new THREE.MeshBasicMaterial({
          color: palette.keyColor,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        poolMat.userData.toonCertified = true;
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(ow * 1.45, ow * 1.15), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(-W / 2 + ow * 0.95, 0.016, posOffset + 0.25);
        pool.name = 'window_light_pool';
        shellGroup.add(pool);
      }
    } else if (op.wall === 'right') {
      assembly.position.set(W / 2 - 0.04, yPos, posOffset);
      assembly.rotation.y = -Math.PI / 2;
      if (op.kind === 'door') {
        propWorldPositions.wooden_door = [W / 2 - 0.16, 1.05, posOffset];
      }
      if (op.kind === 'window' && spec.lighting.window_light_pool) {
        const poolMat = new THREE.MeshBasicMaterial({
          color: palette.keyColor,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        poolMat.userData.toonCertified = true;
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(ow * 1.45, ow * 1.15), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(W / 2 - ow * 0.95, 0.016, posOffset + 0.25);
        pool.name = 'window_light_pool';
        shellGroup.add(pool);
      }
    } else {
      assembly.position.set(posOffset, yPos, -D / 2 + 0.04);
      if (op.kind === 'door') {
        propWorldPositions.wooden_door = [posOffset, 1.05, -D / 2 + 0.18];
      }
    }

    shellGroup.add(assembly);
  }

  return shellGroup;
}

function buildExteriorShell(
  spec: SceneSpec,
  palette: SceneFiveColorPalette,
  seed: number,
  tier: QualityTier,
  bundles: StyleToonBundle[],
  uvAuditEntries: UvTexelAuditEntry[]
): THREE.Group {
  const shellGroup = new THREE.Group();
  shellGroup.name = `shell_${spec.type}_${spec.id}`;
  const rand = seededRandom(`ext:${spec.id}:${seed}`);

  // Extended painterly ground plane calibrated by real meters (64 world units / 1.2 = 53.33m)
  const groundSpanMeters = 64 / SCALE.metersToWorld;
  const groundU = computeUvRepeatForMeters('exterior_ground.u', groundSpanMeters, spec.shell.floor_material);
  const groundV = computeUvRepeatForMeters('exterior_ground.v', groundSpanMeters, spec.shell.floor_material);
  uvAuditEntries.push(groundU, groundV);

  const groundTexBase = getPainterlyTexture(spec.shell.floor_material, palette.floorMid, 'back', seed);
  const groundTex = groundTexBase ? groundTexBase.clone() : null;
  if (groundTex) {
    groundTex.repeat.set(groundU.repeat, groundV.repeat);
    groundTex.needsUpdate = true;
  }
  const groundMat = createStyleToonMaterial({
    color: palette.floorMid,
    map: groundTex,
    layer: 'back',
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = tier === 'high';
  ground.name = 'exterior_ground';
  shellGroup.add(ground);

  // Stylized sky dome backdrop
  const skyMat = new THREE.MeshBasicMaterial({
    color: palette.skyTop,
    side: THREE.BackSide,
    fog: false,
  });
  skyMat.userData.toonCertified = true;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(42, 20, 12), skyMat);
  sky.name = 'sky_dome';
  shellGroup.add(sky);

  // Horizon atmospheric band for depth layering
  const horizonBandMat = new THREE.MeshBasicMaterial({
    color: palette.skyHorizon,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.72,
    fog: false,
  });
  horizonBandMat.userData.toonCertified = true;
  const horizonBand = new THREE.Mesh(new THREE.CylinderGeometry(39, 39, 13, 24, 1, true), horizonBandMat);
  horizonBand.position.y = 4.2;
  shellGroup.add(horizonBand);

  if (spec.type === 'exterior_street') {
    // Lined old-quarter shophouse facades flanking the street (back layer, zero dark void!)
    const wallTex = getPainterlyTexture('plaster_warm', palette.wallMid, 'back', seed + 3);
    const houseColors = [palette.wallMid, '#b89f82', '#9d876f', '#c7ae8e'];

    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = -9.5 + i * 4.4;
        const h = 3.6 + (i % 2) * 0.65;
        const x = side * 4.35;
        const house = new THREE.Group();
        const body = createStyleToonMesh(new THREE.BoxGeometry(2.8, h, 4.05), {
          color: houseColors[(i + (side > 0 ? 1 : 0)) % houseColors.length],
          map: wallTex,
          layer: 'back',
          outline: false,
          qualityTier: tier,
          name: `shophouse_${side}_${i}`,
        });
        body.group.position.set(0, h / 2, 0);
        house.add(body.group);
        bundles.push(body);

        // Sloped tiled roof overhang
        const roof = createStyleToonMesh(new THREE.BoxGeometry(3.45, 0.24, 4.3), {
          color: '#7e3b2e',
          layer: 'back',
          outline: false,
          qualityTier: tier,
          name: `shophouse_roof_${side}_${i}`,
        });
        roof.group.position.set(-side * 0.22, h + 0.14, 0);
        roof.group.rotation.z = side * 0.24;
        house.add(roof.group);
        bundles.push(roof);

        // Warm lit shuttered window on second story
        const winGlowMat = new THREE.MeshBasicMaterial({ color: palette.focalHighlight });
        winGlowMat.userData.toonCertified = true;
        const winGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.85, 0.95),
          winGlowMat
        );
        winGlow.position.set(-side * 1.42, h * 0.64, 0);
        winGlow.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        house.add(winGlow);

        house.position.set(x, 0, z);
        shellGroup.add(house);
      }
    }

    // Far end gatehouse silhouette closing the alley horizon cleanly
    const farHouse = createStyleToonMesh(new THREE.BoxGeometry(9.5, 4.2, 1.8), {
      color: palette.bgDark,
      layer: 'back',
      outline: false,
      qualityTier: tier,
      name: 'alley_horizon_backdrop',
    });
    farHouse.group.position.set(0, 2.1, -12.5);
    shellGroup.add(farHouse.group);
    bundles.push(farHouse);
  } else {
    // exterior_open (village_yard): traditional cottage, courtyard pad, instanced bamboo grove
    const yardPad = createStyleToonMesh(new THREE.BoxGeometry(8.6, 0.08, 6.8), {
      color: palette.floorMid,
      map: getPainterlyTexture('brick_courtyard', palette.floorMid, 'back', seed + 11),
      layer: 'back',
      outline: false,
      qualityTier: tier,
      name: 'courtyard_brick_pad',
    });
    yardPad.group.position.set(0, 0.04, -0.4);
    shellGroup.add(yardPad.group);
    bundles.push(yardPad);

    // Traditional Vietnamese cottage behind the yard
    const cottage = createStyleToonMesh(new THREE.BoxGeometry(7.2, 2.9, 3.2), {
      color: palette.wallMid,
      map: getPainterlyTexture('plaster_warm', palette.wallMid, 'back', seed + 5),
      layer: 'back',
      outline: false,
      qualityTier: tier,
      name: 'village_cottage',
    });
    cottage.group.position.set(-0.6, 1.45, -4.6);
    shellGroup.add(cottage.group);
    bundles.push(cottage);

    const roof = createStyleToonMesh(new THREE.ConeGeometry(5.5, 1.85, 4), {
      color: '#8b3e2f',
      layer: 'back',
      outline: false,
      qualityTier: tier,
      name: 'cottage_roof',
    });
    roof.group.position.set(-0.6, 3.7, -4.6);
    roof.group.rotation.y = Math.PI / 4;
    shellGroup.add(roof.group);
    bundles.push(roof);

    // Instanced Bamboo Grove & distant rolling hills (1 draw call for 26 bamboo stalks!)
    const stalkCount = 26;
    const stalkGeo = new THREE.CylinderGeometry(0.06, 0.085, 4.8, 7);
    const stalkMat = createStyleToonMaterial({ color: '#4c7742', layer: 'back' });
    const stalkInst = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stalkCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.4 + rand() * 3.2);
      const z = -6.8 + rand() * 8.2;
      dummy.position.set(x, 2.35, z);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.16);
      dummy.scale.set(1, 0.8 + rand() * 0.5, 1);
      dummy.updateMatrix();
      stalkInst.setMatrixAt(i, dummy.matrix);
    }
    stalkInst.instanceMatrix.needsUpdate = true;
    stalkInst.name = 'instanced_bamboo_grove';
    shellGroup.add(stalkInst);

    // Distant stylized hill silhouettes
    for (let h = 0; h < 3; h++) {
      const hill = createStyleToonMesh(new THREE.SphereGeometry(7 + h * 2.2, 16, 10), {
        color: palette.bgDark,
        layer: 'back',
        outline: false,
        qualityTier: tier,
        name: `distant_hill_${h}`,
      });
      hill.group.scale.set(2.1, 0.48, 0.8);
      hill.group.position.set(-9 + h * 9.5, -0.5, -18 - h * 2);
      shellGroup.add(hill.group);
      bundles.push(hill);
    }
  }

  return shellGroup;
}

function createPropMesh(
  id: string,
  palette: SceneFiveColorPalette,
  tier: QualityTier,
  bundles: StyleToonBundle[],
  uvAuditEntries?: UvTexelAuditEntry[]
): THREE.Group {
  const g = new THREE.Group();
  g.name = `prop_${id}`;
  const isHero = id === 'oil_lamp' || id === 'tea_set' || id === 'paper_stack';

  switch (id) {
    case 'desk_wood': {
      const w = metersToWorld(SCALE.realMeters.deskWidth);
      const h = metersToWorld(SCALE.realMeters.deskHeight);
      const d = metersToWorld(SCALE.realMeters.deskDepth);
      const deskU = computeUvRepeatForMeters('desk_wood.u', SCALE.realMeters.deskWidth, 'desk_wood');
      const deskV = computeUvRepeatForMeters('desk_wood.v', SCALE.realMeters.deskDepth, 'desk_wood');
      uvAuditEntries?.push(deskU, deskV);
      const deskTexBase = getPainterlyTexture('wood_panel', palette.woodAccent, 'mid', 41);
      const deskTex = deskTexBase ? deskTexBase.clone() : null;
      if (deskTex) {
        deskTex.repeat.set(deskU.repeat, deskV.repeat);
        deskTex.needsUpdate = true;
      }
      const top = createStyleToonMesh(new THREE.BoxGeometry(w, 0.08, d), {
        color: palette.woodAccent,
        map: deskTex,
        layer: 'mid',
        qualityTier: tier,
        name: 'desk_top',
      });
      top.group.position.y = h - 0.04;
      g.add(top.group);
      bundles.push(top);
      const apron = createStyleToonMesh(new THREE.BoxGeometry(w - 0.14, 0.16, d - 0.14), {
        color: palette.floorMid,
        layer: 'mid',
        qualityTier: tier,
        name: 'desk_apron',
      });
      apron.group.position.y = h - 0.15;
      g.add(apron.group);
      bundles.push(apron);
      for (const lx of [-w / 2 + 0.08, w / 2 - 0.08]) {
        for (const lz of [-d / 2 + 0.08, d / 2 - 0.08]) {
          const leg = createStyleToonMesh(new THREE.BoxGeometry(0.08, h - 0.06, 0.08), {
            color: palette.woodAccent,
            layer: 'mid',
            qualityTier: tier,
            name: 'desk_leg',
          });
          leg.group.position.set(lx, (h - 0.06) / 2, lz);
          g.add(leg.group);
          bundles.push(leg);
        }
      }
      break;
    }
    case 'chair_wood': {
      const seatH = metersToWorld(SCALE.realMeters.chairSeatHeight);
      const backH = metersToWorld(SCALE.realMeters.chairBackHeight);
      const seat = createStyleToonMesh(new THREE.BoxGeometry(0.56, 0.07, 0.56), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'chair_seat',
      });
      seat.group.position.y = seatH;
      g.add(seat.group);
      bundles.push(seat);
      const back = createStyleToonMesh(new THREE.BoxGeometry(0.54, backH - seatH, 0.06), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'chair_back',
      });
      back.group.position.set(0, seatH + (backH - seatH) / 2, -0.25);
      g.add(back.group);
      bundles.push(back);
      for (const lx of [-0.22, 0.22]) {
        for (const lz of [-0.22, 0.22]) {
          const leg = createStyleToonMesh(new THREE.BoxGeometry(0.06, seatH, 0.06), {
            color: palette.floorMid,
            layer: 'mid',
            qualityTier: tier,
            name: 'chair_leg',
          });
          leg.group.position.set(lx, seatH / 2, lz);
          g.add(leg.group);
          bundles.push(leg);
        }
      }
      break;
    }
    case 'bookshelf_tall': {
      const w = metersToWorld(SCALE.realMeters.bookshelfWidth);
      const h = metersToWorld(SCALE.realMeters.bookshelfHeight);
      const d = metersToWorld(SCALE.realMeters.bookshelfDepth);
      const frame = createStyleToonMesh(new THREE.BoxGeometry(w, h, d), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'bookshelf_frame',
      });
      frame.group.position.y = h / 2;
      g.add(frame.group);
      bundles.push(frame);
      // Instanced colorful vintage books across 4 shelves
      const bookCount = 24;
      const bookGeo = new THREE.BoxGeometry(0.09, 0.34, d * 0.72);
      const bookMat = createStyleToonMaterial({ color: '#9c4131', layer: 'mid' });
      const books = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
      const dummy = new THREE.Object3D();
      const colors = [new THREE.Color('#9c4131'), new THREE.Color('#3b5d6c'), new THREE.Color('#b48636'), new THREE.Color('#5a6b48')];
      for (let i = 0; i < bookCount; i++) {
        const shelf = Math.floor(i / 6);
        const slot = i % 6;
        dummy.position.set(-w * 0.36 + slot * 0.19, 0.36 + shelf * 0.54, 0.06);
        dummy.rotation.z = slot === 5 ? 0.14 : 0;
        dummy.scale.set(1, 0.85 + (i % 3) * 0.12, 1);
        dummy.updateMatrix();
        books.setMatrixAt(i, dummy.matrix);
        books.setColorAt(i, colors[i % colors.length]);
      }
      books.instanceMatrix.needsUpdate = true;
      if (books.instanceColor) books.instanceColor.needsUpdate = true;
      g.add(books);
      break;
    }
    case 'oil_lamp': {
      const base = createStyleToonMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.1, 12), {
        color: '#b87433',
        layer: 'mid',
        isHeroProp: true,
        qualityTier: tier,
        name: 'lamp_base',
      });
      base.group.position.y = 0.05;
      g.add(base.group);
      bundles.push(base);
      const chimney = createStyleToonMesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 12), {
        color: '#ffdf9a',
        emissive: '#ffaa3b',
        emissiveIntensity: 0.75,
        layer: 'mid',
        isHeroProp: true,
        qualityTier: tier,
        name: 'lamp_chimney',
      });
      chimney.group.position.y = 0.22;
      g.add(chimney.group);
      bundles.push(chimney);
      break;
    }
    case 'wooden_bed': {
      const frame = createStyleToonMesh(new THREE.BoxGeometry(1.75, 0.52, 2.2), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'bed_frame',
      });
      frame.group.position.y = 0.26;
      g.add(frame.group);
      bundles.push(frame);
      const quilt = createStyleToonMesh(new THREE.BoxGeometry(1.64, 0.22, 1.85), {
        color: '#9e4738',
        layer: 'mid',
        qualityTier: tier,
        name: 'bed_quilt',
      });
      quilt.group.position.set(0, 0.58, 0.1);
      g.add(quilt.group);
      bundles.push(quilt);
      const headBoard = createStyleToonMesh(new THREE.BoxGeometry(1.82, 1.15, 0.1), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'bed_headboard',
      });
      headBoard.group.position.set(0, 0.58, -1.08);
      g.add(headBoard.group);
      bundles.push(headBoard);
      break;
    }
    case 'market_stall': {
      const counter = createStyleToonMesh(new THREE.BoxGeometry(2.3, 0.92, 0.95), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'stall_counter',
      });
      counter.group.position.y = 0.46;
      g.add(counter.group);
      bundles.push(counter);
      const awning = createStyleToonMesh(new THREE.BoxGeometry(2.65, 0.12, 1.45), {
        color: '#b54632',
        layer: 'mid',
        qualityTier: tier,
        name: 'stall_awning',
      });
      awning.group.position.set(0, 2.38, 0.12);
      awning.group.rotation.x = 0.22;
      g.add(awning.group);
      bundles.push(awning);
      for (const px of [-1.1, 1.1]) {
        const pole = createStyleToonMesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), {
          color: '#7a5c3a',
          layer: 'mid',
          qualityTier: tier,
          name: 'stall_pole',
        });
        pole.group.position.set(px, 1.2, -0.4);
        g.add(pole.group);
        bundles.push(pole);
      }
      break;
    }
    case 'lantern_post': {
      const post = createStyleToonMesh(new THREE.CylinderGeometry(0.07, 0.09, 2.9, 8), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'lantern_pole',
      });
      post.group.position.y = 1.45;
      g.add(post.group);
      bundles.push(post);
      const arm = createStyleToonMesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: 'lantern_arm',
      });
      arm.group.position.set(0.28, 2.75, 0);
      g.add(arm.group);
      bundles.push(arm);
      const lantern = createStyleToonMesh(new THREE.SphereGeometry(0.22, 12, 10), {
        color: '#ff9642',
        emissive: '#ff9c3b',
        emissiveIntensity: 0.9,
        layer: 'mid',
        isHeroProp: true,
        qualityTier: tier,
        name: 'lantern_glow',
      });
      lantern.group.scale.set(0.9, 1.22, 0.9);
      lantern.group.position.set(0.52, 2.42, 0);
      g.add(lantern.group);
      bundles.push(lantern);
      break;
    }
    case 'clay_jar': {
      const jar = createStyleToonMesh(new THREE.SphereGeometry(0.42, 14, 12), {
        color: '#7e4830',
        layer: 'mid',
        qualityTier: tier,
        name: 'clay_jar',
      });
      jar.group.scale.set(1, 1.15, 1);
      jar.group.position.y = 0.46;
      g.add(jar.group);
      bundles.push(jar);
      const rim = createStyleToonMesh(new THREE.TorusGeometry(0.26, 0.055, 8, 16), {
        color: '#5a3220',
        layer: 'mid',
        qualityTier: tier,
        name: 'clay_jar_rim',
      });
      rim.group.rotation.x = Math.PI / 2;
      rim.group.position.y = 0.92;
      g.add(rim.group);
      bundles.push(rim);
      break;
    }
    case 'bamboo_bench': {
      const top = createStyleToonMesh(new THREE.BoxGeometry(1.55, 0.09, 0.44), {
        color: '#9c834f',
        layer: 'mid',
        qualityTier: tier,
        name: 'bench_top',
      });
      top.group.position.y = 0.52;
      g.add(top.group);
      bundles.push(top);
      for (const lx of [-0.58, 0.58]) {
        const leg = createStyleToonMesh(new THREE.CylinderGeometry(0.05, 0.055, 0.52, 8), {
          color: '#7c6538',
          layer: 'mid',
          qualityTier: tier,
          name: 'bench_leg',
        });
        leg.group.position.set(lx, 0.26, 0);
        g.add(leg.group);
        bundles.push(leg);
      }
      break;
    }
    case 'tea_table':
    case 'console_table':
    case 'nightstand': {
      const w = id === 'nightstand' ? 0.62 : 1.05;
      const h = id === 'tea_table' ? 0.62 : 0.84;
      const top = createStyleToonMesh(new THREE.BoxGeometry(w, 0.08, 0.58), {
        color: palette.woodAccent,
        layer: 'mid',
        qualityTier: tier,
        name: `${id}_top`,
      });
      top.group.position.y = h;
      g.add(top.group);
      bundles.push(top);
      const body = createStyleToonMesh(new THREE.BoxGeometry(w - 0.12, h - 0.08, 0.48), {
        color: palette.floorMid,
        layer: 'mid',
        qualityTier: tier,
        name: `${id}_body`,
      });
      body.group.position.y = (h - 0.08) / 2;
      g.add(body.group);
      bundles.push(body);
      break;
    }
    case 'tea_set': {
      const pot = createStyleToonMesh(new THREE.SphereGeometry(0.11, 10, 8), {
        color: '#4f7a65',
        layer: 'mid',
        isHeroProp: isHero,
        qualityTier: tier,
        name: 'tea_pot',
      });
      pot.group.position.set(-0.08, 0.1, 0);
      g.add(pot.group);
      bundles.push(pot);
      const cup = createStyleToonMesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 10), {
        color: '#d9d0be',
        layer: 'mid',
        isHeroProp: true,
        qualityTier: tier,
        name: 'tea_cup_mesh',
      });
      cup.group.name = 'tea_cup_prop';
      cup.group.position.set(0.12, 0.04, 0.06);
      g.add(cup.group);
      bundles.push(cup);
      break;
    }
    case 'paper_stack': {
      const stack = createStyleToonMesh(new THREE.BoxGeometry(0.28, 0.04, 0.22), {
        color: '#ebe0c8',
        layer: 'mid',
        isHeroProp: true,
        qualityTier: tier,
        name: 'paper_stack',
      });
      stack.group.position.y = 0.02;
      g.add(stack.group);
      bundles.push(stack);
      break;
    }
    case 'wall_picture': {
      const frame = createStyleToonMesh(new THREE.BoxGeometry(0.78, 0.96, 0.05), {
        color: palette.woodAccent,
        layer: 'back',
        outline: false,
        qualityTier: tier,
        name: 'wall_frame',
      });
      g.add(frame.group);
      bundles.push(frame);
      const canvas = createStyleToonMesh(new THREE.BoxGeometry(0.64, 0.82, 0.06), {
        color: '#d9c8a5',
        layer: 'back',
        outline: false,
        qualityTier: tier,
        name: 'wall_canvas',
      });
      g.add(canvas.group);
      bundles.push(canvas);
      break;
    }
    default: {
      // Generic storytelling decor props (bamboo_basket, ceramic_vase, wooden_stool, wooden_crate, book_stack, etc.)
      const isRound = id.includes('vase') || id.includes('basket') || id.includes('stool') || id.includes('hay');
      const colorMap: Record<string, string> = {
        bamboo_basket: '#b08b4f',
        ceramic_vase: '#476878',
        wooden_stool: palette.woodAccent,
        wooden_crate: '#825c39',
        crate_small: '#7a5534',
        book_stack: '#8a3d33',
        lantern_stand: '#c47b35',
        hay_bundle: '#bda058',
        wooden_chest: '#5c3c24',
      };
      const geo = isRound
        ? new THREE.CylinderGeometry(0.2, 0.25, 0.42, 10)
        : new THREE.BoxGeometry(0.46, 0.36, 0.42);
      const mesh = createStyleToonMesh(geo, {
        color: colorMap[id] ?? '#7c5d41',
        layer: 'mid',
        qualityTier: tier,
        name: `decor_${id}`,
      });
      mesh.group.position.y = isRound ? 0.21 : 0.18;
      g.add(mesh.group);
      bundles.push(mesh);
      break;
    }
  }

  return g;
}

function buildForegroundOccluders(
  spec: SceneSpec,
  palette: SceneFiveColorPalette,
  tier: QualityTier,
  bundles: StyleToonBundle[]
): THREE.Group {
  const fg = new THREE.Group();
  fg.name = 'foreground_occluders';
  const W = metersToWorld(spec.shell.size_m[0]);
  const H = metersToWorld(spec.shell.size_m[1]);
  const D = metersToWorld(spec.shell.size_m[2]);

  spec.dressing.foreground_occluders.forEach((id, idx) => {
    const isLeft = id.includes('left') || idx % 2 === 0;
    const x = (isLeft ? -1 : 1) * Math.min(W * 0.44, 2.7);
    const z = Math.min(D * 0.36, 2.05);

    if (id.includes('curtain')) {
      const curtain = createStyleToonMesh(new THREE.CylinderGeometry(0.24, 0.34, H * 0.85, 10), {
        color: '#6b332c',
        layer: 'mid',
        outline: false,
        qualityTier: tier,
        name: id,
      });
      curtain.group.position.set(x, H * 0.48, z);
      fg.add(curtain.group);
      bundles.push(curtain);
    } else if (id.includes('branch')) {
      const branch = createStyleToonMesh(new THREE.SphereGeometry(0.68, 10, 8), {
        color: '#345431',
        layer: 'mid',
        outline: false,
        qualityTier: tier,
        name: id,
      });
      branch.group.scale.set(1.3, 0.58, 0.7);
      branch.group.position.set(x, 2.75, z);
      fg.add(branch.group);
      bundles.push(branch);
    } else {
      const pillar = createStyleToonMesh(new THREE.BoxGeometry(0.24, H, 0.24), {
        color: palette.woodAccent,
        layer: 'mid',
        outline: false,
        qualityTier: tier,
        name: id,
      });
      pillar.group.position.set(x, H / 2, z);
      fg.add(pillar.group);
      bundles.push(pillar);
    }
  });

  return fg;
}

/**
 * Data-driven v2 Scene Builder (V5):
 * Builds closed-shell interiors or horizon-complete exteriors, deterministic Poisson-disc dressing,
 * foreground occluders (>= 3 depth layers), instanced floating dust motes, and certifies toon materials.
 */
export function buildSceneFromSpec(
  spec: SceneSpec,
  timeOfDay: TimeOfDay = spec.lighting.default_time,
  seed: number = spec.seed,
  qualityTier: QualityTier = 'mid'
): BuiltSceneV2 {
  const group = new THREE.Group();
  group.name = `scene_v2_${spec.id}_${timeOfDay}_${seed}`;
  const palette = SCENE_PALETTES_BY_TIME[timeOfDay];
  const bundles: StyleToonBundle[] = [];
  const propWorldPositions: Record<string, [number, number, number]> = {};
  const navObstacles: ObstacleAABB[] = [];
  const uvAuditEntries: UvTexelAuditEntry[] = [];

  // Stage marks in world units
  const stageMarksWorld: Record<string, [number, number, number]> = {};
  for (const [k, v] of Object.entries(spec.zones.stage_marks)) {
    stageMarksWorld[k] = [metersToWorld(v[0]), metersToWorld(v[1]), metersToWorld(v[2])];
  }

  // Layer 1 (Background Shell)
  const shell =
    spec.type === 'interior_room'
      ? buildInteriorShell(spec, palette, seed, qualityTier, bundles, propWorldPositions, uvAuditEntries)
      : buildExteriorShell(spec, palette, seed, qualityTier, bundles, uvAuditEntries);
  group.add(shell);

  // Layer 2 (Midground Hero Furniture + Semantic Props + Deterministic Poisson Decor)
  const dressGroup = new THREE.Group();
  dressGroup.name = 'dressing_layer';
  const rand = seededRandom(`dress:${spec.id}:${seed}`);
  let dressingCount = 0;

  const focalWorld: [number, number, number] = [
    metersToWorld(spec.zones.focal_pos_m[0]),
    metersToWorld(spec.zones.focal_pos_m[1]),
    metersToWorld(spec.zones.focal_pos_m[2]),
  ];
  const W = metersToWorld(spec.shell.size_m[0]);
  const D = metersToWorld(spec.shell.size_m[2]);

  let practicalLightPos: [number, number, number] | null = null;
  let deskSurfaceY = metersToWorld(SCALE.realMeters.deskHeight);

  const interactiveProps = new Map<string, { obj: THREE.Object3D; defaultPos: THREE.Vector3 }>();

  // 1) Must-have focal items placed deterministically at narrative anchors
  spec.dressing.must_have.forEach((itemId, idx) => {
    if (itemId === 'wooden_door') {
      // Already embedded in architectural shell opening
      dressingCount++;
      return;
    }
    const prop = createPropMesh(itemId, palette, qualityTier, bundles, uvAuditEntries);
    let px = focalWorld[0];
    let py = 0;
    let pz = focalWorld[2];

    if (itemId === 'desk_wood' || itemId === 'console_table' || itemId === 'market_stall' || itemId === 'wooden_bed') {
      px = focalWorld[0];
      pz = focalWorld[2];
      deskSurfaceY = itemId === 'desk_wood' ? metersToWorld(SCALE.realMeters.deskHeight) : 0.86;
      navObstacles.push({ id: itemId, minX: px - 0.9, maxX: px + 0.9, minZ: pz - 0.55, maxZ: pz + 0.55 });
    } else if (itemId === 'chair_wood') {
      px = focalWorld[0] + 0.05;
      pz = focalWorld[2] - 0.52;
      prop.rotation.y = 0.12;
    } else if (itemId === 'bookshelf_tall') {
      px = -W * 0.34;
      pz = -D * 0.42;
      navObstacles.push({ id: itemId, minX: px - 0.75, maxX: px + 0.75, minZ: pz - 0.3, maxZ: pz + 0.3 });
    } else if (itemId === 'oil_lamp') {
      px = focalWorld[0] + 0.48;
      py = spec.type === 'interior_room' ? deskSurfaceY : 0.62;
      pz = focalWorld[2] + 0.08;
      practicalLightPos = [px, py + 0.32, pz];
    } else if (itemId === 'lantern_post') {
      px = -1.95;
      pz = -1.45;
      practicalLightPos = [px + 0.52, 2.42, pz];
    } else if (itemId === 'bamboo_bench') {
      px = -1.45;
      pz = -1.35;
      prop.rotation.y = 0.25;
    } else if (itemId === 'tea_table') {
      px = 0.85;
      pz = -1.15;
      deskSurfaceY = 0.65;
    } else if (itemId === 'clay_jar') {
      px = 2.05;
      pz = -1.65;
    } else if (itemId === 'nightstand') {
      px = focalWorld[0] + 1.25;
      pz = focalWorld[2] - 0.45;
      deskSurfaceY = 0.86;
    } else {
      px = -1.6 + idx * 1.1;
      pz = focalWorld[2] - 0.2;
    }

    prop.position.set(px, py, pz);
    dressGroup.add(prop);
    propWorldPositions[itemId] = [px, py, pz];
    if (itemId === 'oil_lamp' || itemId === 'bamboo_pipe') {
      interactiveProps.set(itemId, { obj: prop, defaultPos: prop.position.clone() });
    }
    dressingCount++;
  });

  // 2) Semantic storytelling props placed on surfaces or walls
  spec.dressing.semantic.forEach((itemId, idx) => {
    const prop = createPropMesh(itemId, palette, qualityTier, bundles);
    if (itemId === 'tea_set') {
      prop.position.set(focalWorld[0] - 0.35, deskSurfaceY, focalWorld[2] + 0.12);
      propWorldPositions.tea_cup = [focalWorld[0] - 0.23, deskSurfaceY + 0.04, focalWorld[2] + 0.18];
      const cupObj = prop.getObjectByName('tea_cup_prop');
      if (cupObj) {
        interactiveProps.set('tea_cup', { obj: cupObj, defaultPos: cupObj.position.clone() });
      }
    } else if (itemId === 'paper_stack') {
      prop.position.set(focalWorld[0] + 0.06, deskSurfaceY, focalWorld[2] + 0.14);
      propWorldPositions.letter = [focalWorld[0] + 0.06, deskSurfaceY + 0.04, focalWorld[2] + 0.14];
      interactiveProps.set('letter', { obj: prop, defaultPos: prop.position.clone() });
    } else if (itemId === 'wall_picture') {
      prop.position.set(W * 0.22, 1.95, -D / 2 + 0.06);
    } else {
      const side = idx % 2 === 0 ? -1 : 1;
      const px = side * (Math.min(W * 0.34, 2.4) - (idx % 3) * 0.28);
      const pz = -D * 0.28 + idx * 0.45;
      prop.position.set(px, 0, pz);
      prop.rotation.y = (rand() - 0.5) * 0.14; // Subtle ±4° jitter
      propWorldPositions[itemId] = [px, 0, pz];
    }
    dressGroup.add(prop);
    dressingCount++;
  });

  // Ensure standard hero props always have a reachable pickup coordinate
  if (!propWorldPositions.oil_lamp) {
    propWorldPositions.oil_lamp = [focalWorld[0] + 0.45, deskSurfaceY, focalWorld[2] + 0.1];
  }
  if (!propWorldPositions.letter) {
    propWorldPositions.letter = [focalWorld[0], deskSurfaceY, focalWorld[2] + 0.15];
  }
  if (!propWorldPositions.tea_cup) {
    propWorldPositions.tea_cup = [focalWorld[0] - 0.28, deskSurfaceY, focalWorld[2] + 0.15];
  }
  if (!propWorldPositions.bamboo_pipe) {
    propWorldPositions.bamboo_pipe = [focalWorld[0] + 0.85, 0.28, focalWorld[2] + 0.25];
  }

  // 3) Deterministic Poisson-disc perimeter decor (never overlapping stage center marks)
  const [minDecor, maxDecor] = spec.dressing.decor_count;
  const targetDecor = minDecor + Math.floor(rand() * Math.max(1, maxDecor - minDecor + 1));
  const placedPoints: Array<[number, number]> = [[0, 0.25], [1.15, 0.1], [focalWorld[0], focalWorld[2]]];
  const minDist = 0.92;
  const maxX = Math.min(W * 0.42, 3.3);
  const minZ = -Math.min(D * 0.42, 3.2);
  const maxZ = Math.min(D * 0.25, 1.5);

  let attempts = 0;
  let placed = 0;
  while (placed < targetDecor && attempts < 90 && spec.dressing.decor_pool.length > 0) {
    attempts++;
    // Bias toward walls / edges so center acting zone stays spacious and clear
    const side = rand() > 0.5 ? 1 : -1;
    const x = side * (1.35 + rand() * Math.max(0.4, maxX - 1.35));
    const z = minZ + rand() * (maxZ - minZ);
    const tooClose = placedPoints.some(([px, pz]) => Math.hypot(px - x, pz - z) < minDist);
    if (tooClose) continue;
    placedPoints.push([x, z]);
    const poolItem = spec.dressing.decor_pool[placed % spec.dressing.decor_pool.length];
    const decor = createPropMesh(poolItem, palette, qualityTier, bundles);
    decor.position.set(x, 0, z);
    decor.rotation.y = (rand() - 0.5) * 0.4;
    dressGroup.add(decor);
    dressingCount++;
    placed++;
  }

  group.add(dressGroup);

  // Layer 3 (Foreground Occluders framing camera edges)
  const fgGroup = buildForegroundOccluders(spec, palette, qualityTier, bundles);
  group.add(fgGroup);

  // Atmospheric Instanced Dust Motes (subtle <= 1.5px @ 1080p, muted opacity 0.28, hidden in workshop!)
  const moteCount = spec.atmosphere.dust_motes;
  const dustMoteRadiusWorld = 0.008;
  const moteData: DustMoteData[] = [];
  let moteMesh: THREE.InstancedMesh | null = null;
  const moteDummy = new THREE.Object3D();

  if (moteCount > 0) {
    const moteGeo = new THREE.SphereGeometry(dustMoteRadiusWorld, 5, 4);
    const moteMat = new THREE.MeshBasicMaterial({
      color: '#f0e4cc',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    moteMat.userData.toonCertified = true;
    moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    moteMesh.name = 'atmosphere_dust_motes';
    for (let i = 0; i < moteCount; i++) {
      const m: DustMoteData = {
        baseX: (rand() - 0.5) * Math.min(W * 0.78, 5.4),
        baseY: 0.45 + rand() * 2.3,
        baseZ: -2.2 + rand() * 4.2,
        phase: rand() * Math.PI * 2,
        speed: 0.02 + rand() * 0.03,
        scale: 0.65 + rand() * 0.75,
      };
      moteData.push(m);
      moteDummy.position.set(m.baseX, m.baseY, m.baseZ);
      moteDummy.scale.setScalar(m.scale);
      moteDummy.updateMatrix();
      moteMesh.setMatrixAt(i, moteDummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
    group.add(moteMesh);
  }

  // Audit scene graph for Gate G15 (100% toon-certified materials, 0 back-layer hull outlines)
  let totalMeshes = 0;
  let uncertifiedMeshes = 0;
  let backHullViolations = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      totalMeshes++;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat?.userData?.toonCertified) {
        uncertifiedMeshes++;
      }
      if (obj.name.endsWith('_hull') && obj.parent?.userData?.depthLayer === 'back') {
        backHullViolations++;
      }
    }
  });

  const closedShellValid =
    spec.type === 'interior_room'
      ? Boolean(
          group.getObjectByName('room_floor') &&
            group.getObjectByName('room_ceiling') &&
            group.getObjectByName('wall_back') &&
            group.getObjectByName('wall_left') &&
            group.getObjectByName('wall_right')
        )
      : Boolean(group.getObjectByName('exterior_ground') && group.getObjectByName('sky_dome'));

  const depthLayersPresent = fgGroup.children.length > 0 ? 3 : 2;

  const setQualityTier = (tier: QualityTier) => {
    for (const b of bundles) b.setQualityTier(tier);
    if (moteMesh) moteMesh.visible = tier !== 'low';
  };

  const updateAtmosphere = (frame: number) => {
    if (!moteMesh || !moteMesh.visible) return;
    for (let i = 0; i < moteData.length; i++) {
      const m = moteData[i];
      const t = frame * m.speed + m.phase;
      moteDummy.position.set(
        m.baseX + Math.sin(t * 0.7) * 0.18,
        m.baseY + Math.cos(t * 0.5) * 0.14,
        m.baseZ + Math.sin(t * 0.4 + 1.1) * 0.12
      );
      moteDummy.scale.setScalar(m.scale);
      moteDummy.updateMatrix();
      moteMesh.setMatrixAt(i, moteDummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
  };

  const uvViolations = uvAuditEntries.filter((e) => !e.pass).length;

  const doorHingePivot = group.getObjectByName('door_hinge_pivot') ?? null;

  const placedPropTmp = new THREE.Vector3();

  const syncInteractiveState: BuiltSceneV2['syncInteractiveState'] = (opts) => {
    // 1. Hide scene prop while held in character hand (zero duplicate ghost props!)
    interactiveProps.forEach((entry, id) => {
      entry.obj.visible = opts.hiddenPropId !== id;
      entry.obj.position.copy(entry.defaultPos);
      if (opts.placedPropOverride && opts.placedPropOverride.propId === id) {
        if (entry.obj.parent) {
          entry.obj.parent.updateMatrixWorld(true);
          placedPropTmp.copy(opts.placedPropOverride.position);
          entry.obj.parent.worldToLocal(placedPropTmp);
          entry.obj.position.copy(placedPropTmp);
        } else {
          entry.obj.position.copy(opts.placedPropOverride.position);
        }
      }
    });
    // 2. Swing architectural door leaf smoothly around its jamb hinge
    if (doorHingePivot) {
      doorHingePivot.rotation.y = opts.doorOpenAngleRad ?? 0;
    }
  };

  return {
    spec,
    timeOfDay,
    seed,
    group,
    palette,
    dressingCount,
    depthLayersPresent,
    closedShellValid,
    toonAudit: { totalMeshes, uncertifiedMeshes, backHullViolations },
    uvAudit: {
      entries: uvAuditEntries,
      violations: uvViolations,
      pass: uvViolations === 0,
    },
    dustMoteRadiusWorld,
    propWorldPositions,
    stageMarksWorld,
    navObstacles,
    practicalLightPos,
    setQualityTier,
    updateAtmosphere,
    syncInteractiveState,
  };
}
