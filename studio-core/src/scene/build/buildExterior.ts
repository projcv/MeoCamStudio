/**
 * B3 — EXTERIOR WORLD OUTSIDE THE SHELL (Zero void, zero "box" in Studio orbit)
 * 1. Clear color matched to time-of-day sky/fog (never flat blue).
 * 2. Extended ground >= 220m fading into horizon fog.
 * 3. 4-layer parallax backdrop at 8 / 20 / 50 / 120 m around full 360° (+ stars & lamps at night).
 * 4. Portal rooms (>= 2.4 × 2.8 × 3.2 m) behind interior doors so openings always show real depth.
 * 5. Market crowd silhouettes when enabled.
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../SceneSpec';
import type { TimeOfDay } from '../../tokens/style';
import { SCENE_TOKENS } from '../scene.tokens';
import type { OpeningPortalWorld } from './buildShell';
import { seededMulberry } from '../../world/coords';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from './sceneTextures';

export interface BuiltExteriorV3 {
  readonly group: THREE.Group;
  readonly skyDomeMat: THREE.MeshBasicMaterial;
  readonly horizonRingMat: THREE.MeshBasicMaterial;
  readonly starGroup: THREE.Group;
  readonly distantLampGroup: THREE.Group;
  readonly updateForTime: (time: TimeOfDay) => void;
}

function buildSkyDomeGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 24, 14);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function paintSkyDomeColors(geo: THREE.BufferGeometry, time: TimeOfDay): void {
  const preset = SCENE_TOKENS.lightingPresets[time];
  const topC = new THREE.Color(preset.skyTopHex);
  const midC = new THREE.Color(preset.skyMidHex);
  const horC = new THREE.Color(preset.skyHorizonHex);
  const tmp = new THREE.Color();

  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const ny = Math.max(0, Math.min(1, (pos.getY(i) / SCENE_TOKENS.exterior.skyRadiusM + 0.12) / 1.12));
    if (ny < 0.35) {
      tmp.copy(horC).lerp(midC, ny / 0.35);
    } else {
      tmp.copy(midC).lerp(topC, (ny - 0.35) / 0.65);
    }
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
}

/**
 * Builds an interior portal room (>= 2.4 × 2.8 × 3.2 m) directly behind an interior door opening
 * so looking through the door shows warm lit interior architecture instead of empty void.
 */
function buildPortalRoomBehindDoor(
  portal: OpeningPortalWorld,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  g.name = `portal_room_${portal.opening.id}`;
  g.userData.isExteriorBackdrop = true;
  g.userData.archDetail = 'portal_room_depth';

  const { w, h, d } = SCENE_TOKENS.realDims.portalRoomMin;
  const { material: wallMat } = createWorldTexturedMaterial('plaster_aged', '#b39a80', {
    side: THREE.BackSide,
    seed: seed + 91,
    layer: 'back',
  });
  const { material: floorMat } = createWorldTexturedMaterial('terracotta_tile_030', '#6d4433', {
    side: THREE.FrontSide,
    seed: seed + 97,
    layer: 'back',
  });

  // Orient room outward along portal.outwardNormal
  const yaw = Math.atan2(portal.outwardNormal.x, portal.outwardNormal.z);
  g.position.set(portal.centerWorld.x, 0, portal.centerWorld.z);
  g.rotation.y = yaw;

  // Enclosed room box (BackSide so inside is visible through the doorway!)
  const boxGeo = applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, h, d), 0.9);
  const roomShell = new THREE.Mesh(boxGeo, wallMat);
  roomShell.position.set(0, h * 0.5, d * 0.5 + 0.14);
  roomShell.name = `${g.name}_shell`;
  roomShell.userData.isExteriorBackdrop = true;
  g.add(roomShell);

  // Portal room floor slab
  const flGeo = applyWorldMeterBoxUVs(new THREE.PlaneGeometry(w + 0.2, d + 0.4), 0.9);
  const fl = new THREE.Mesh(flGeo, floorMat);
  fl.rotation.x = -Math.PI * 0.5;
  fl.position.set(0, 0.004, d * 0.5 + 0.1);
  fl.name = `${g.name}_floor`;
  fl.userData.isExteriorBackdrop = true;
  g.add(fl);

  // Dim warm lantern silhouette inside the back of portal room for spatial depth cue
  const glowMat = new THREE.MeshBasicMaterial({ color: '#e6a65c' });
  glowMat.userData.toonCertified = true;
  glowMat.userData.isExteriorBackdrop = true;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glowMat);
  lamp.position.set(0.35, 1.95, d * 0.72);
  lamp.name = `${g.name}_dim_lamp`;
  lamp.userData.isExteriorBackdrop = true;
  g.add(lamp);

  return g;
}

export function buildSceneExteriorV3(
  spec: SceneSpecV3,
  portals: readonly OpeningPortalWorld[],
  timeOfDay: TimeOfDay,
  seed: number
): BuiltExteriorV3 {
  const group = new THREE.Group();
  group.name = `exterior_world_${spec.id}`;
  const rand = seededMulberry(`ext_world:${spec.id}`, seed);
  const [d1, d2, d3, d4] = SCENE_TOKENS.exterior.backdropDistancesM; // [8, 20, 50, 120]

  // 1. Extended Ground Plane (>= 220m × 220m) slightly below interior floor (y = -0.025m)
  const groundSize = SCENE_TOKENS.exterior.groundExtentM;
  const groundMat = new THREE.MeshToonMaterial({
    color: spec.exterior.groundHex,
    side: THREE.FrontSide,
  });
  groundMat.userData.toonCertified = true;
  groundMat.userData.isExteriorBackdrop = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), groundMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = -0.025;
  ground.name = 'exterior_ground_220m';
  ground.userData.isExteriorBackdrop = true;
  ground.userData.nonColliding = true;
  group.add(ground);

  // 2. Gradient Sky Dome (180m radius) + Horizon Haze Band
  const skyGeo = buildSkyDomeGeometry(SCENE_TOKENS.exterior.skyRadiusM);
  paintSkyDomeColors(skyGeo, timeOfDay);
  const skyDomeMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
  });
  skyDomeMat.userData.toonCertified = true;
  const skyDome = new THREE.Mesh(skyGeo, skyDomeMat);
  skyDome.name = 'exterior_sky_gradient_dome';
  skyDome.userData.isSky = true;
  skyDome.userData.isExteriorBackdrop = true;
  skyDome.userData.nonColliding = true;
  group.add(skyDome);

  const preset = SCENE_TOKENS.lightingPresets[timeOfDay];
  const horizonRingMat = new THREE.MeshBasicMaterial({
    color: preset.skyHorizonHex,
    side: THREE.BackSide,
    fog: false,
  });
  horizonRingMat.userData.toonCertified = true;
  const horizonRing = new THREE.Mesh(
    new THREE.CylinderGeometry(165, 165, 38, 28, 1, true),
    horizonRingMat
  );
  horizonRing.position.y = 14;
  horizonRing.name = 'exterior_horizon_band';
  horizonRing.userData.isSky = true;
  horizonRing.userData.isExteriorBackdrop = true;
  horizonRing.userData.nonColliding = true;
  group.add(horizonRing);

  // 3. LAYER 1 (8m): Near garden bamboo/trees & wooden courtyard fence ring around scene
  const nearRingRadius = Math.max(d1, Math.max(spec.dimsReal.w, spec.dimsReal.d) * 0.62 + 2.6);
  if (spec.exterior.hasBambooGrove) {
    const treeCount = 24;
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.13, 3.6, 7);
    const trunkMat = new THREE.MeshToonMaterial({ color: '#4c3828' });
    trunkMat.userData.toonCertified = true;
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.name = 'ext_layer1_8m_trunks';
    trunkInst.userData.isExteriorBackdrop = true;
    trunkInst.userData.nonColliding = true;

    const canopyGeo = new THREE.SphereGeometry(1.15, 9, 7);
    const canopyMat = new THREE.MeshToonMaterial({ color: spec.exterior.foliageHex });
    canopyMat.userData.toonCertified = true;
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    canopyInst.name = 'ext_layer1_8m_canopies';
    canopyInst.userData.isExteriorBackdrop = true;
    canopyInst.userData.nonColliding = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const rad = nearRingRadius + rand() * 3.5;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const hScale = 0.85 + rand() * 0.55;
      dummy.position.set(x, 1.75 * hScale, z);
      dummy.scale.set(1, hScale, 1);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 3.4 * hScale, z);
      dummy.scale.set(1.1 + rand() * 0.5, 0.85 + rand() * 0.35, 1.1 + rand() * 0.5);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst);
  }

  // 4. LAYER 2 (20m): Neighboring village roofs & plaster gable houses
  if (spec.exterior.hasDistantVillage) {
    const houseCount = 16;
    const wallGeo = new THREE.BoxGeometry(5.6, 3.2, 3.8);
    const wallMat = new THREE.MeshToonMaterial({ color: '#b49e84' });
    wallMat.userData.toonCertified = true;
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, houseCount);
    wallInst.name = 'ext_layer2_20m_village_walls';
    wallInst.userData.isExteriorBackdrop = true;
    wallInst.userData.nonColliding = true;

    const roofGeo = new THREE.ConeGeometry(4.4, 1.9, 4);
    const roofMat = new THREE.MeshToonMaterial({ color: spec.exterior.villageRoofHex });
    roofMat.userData.toonCertified = true;
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, houseCount);
    roofInst.name = 'ext_layer2_20m_village_roofs';
    roofInst.userData.isExteriorBackdrop = true;
    roofInst.userData.nonColliding = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < houseCount; i++) {
      const ang = (i / houseCount) * Math.PI * 2 + 0.12;
      const rad = Math.max(d2, nearRingRadius + 9.0) + rand() * 5.0;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const scale = 0.85 + rand() * 0.45;
      dummy.position.set(x, 1.55 * scale, z);
      dummy.rotation.set(0, -ang + Math.PI * 0.5, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 3.9 * scale, z);
      dummy.rotation.set(0, -ang + Math.PI * 0.25, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);
    }
    wallInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    roofInst.computeBoundingSphere();
    group.add(wallInst, roofInst);
  }

  // 5. LAYER 3 (50m): Rolling near-mid hills silhouette ring
  const hillNearCount = 14;
  const hillNearGeo = new THREE.SphereGeometry(14, 12, 8);
  const hillNearMat = new THREE.MeshToonMaterial({ color: spec.exterior.hillNearHex });
  hillNearMat.userData.toonCertified = true;
  const hillNearInst = new THREE.InstancedMesh(hillNearGeo, hillNearMat, hillNearCount);
  hillNearInst.name = 'ext_layer3_50m_hills';
  hillNearInst.userData.isExteriorBackdrop = true;
  hillNearInst.userData.nonColliding = true;
  const dummyHill = new THREE.Object3D();
  for (let i = 0; i < hillNearCount; i++) {
    const ang = (i / hillNearCount) * Math.PI * 2;
    const rad = d3 + (rand() - 0.5) * 6;
    dummyHill.position.set(Math.cos(ang) * rad, -2.5, Math.sin(ang) * rad);
    dummyHill.scale.set(1.8 + rand() * 0.8, 0.55 + rand() * 0.35, 1.2);
    dummyHill.rotation.set(0, -ang, 0);
    dummyHill.updateMatrix();
    hillNearInst.setMatrixAt(i, dummyHill.matrix);
  }
  hillNearInst.instanceMatrix.needsUpdate = true;
  hillNearInst.computeBoundingSphere();
  group.add(hillNearInst);

  // 6. LAYER 4 (120m): Far atmospheric mountain ridges
  const hillFarCount = 16;
  const hillFarGeo = new THREE.SphereGeometry(28, 12, 8);
  const hillFarMat = new THREE.MeshToonMaterial({ color: spec.exterior.hillFarHex });
  hillFarMat.userData.toonCertified = true;
  const hillFarInst = new THREE.InstancedMesh(hillFarGeo, hillFarMat, hillFarCount);
  hillFarInst.name = 'ext_layer4_120m_mountains';
  hillFarInst.userData.isExteriorBackdrop = true;
  hillFarInst.userData.nonColliding = true;
  for (let i = 0; i < hillFarCount; i++) {
    const ang = (i / hillFarCount) * Math.PI * 2 + 0.18;
    const rad = d4 + (rand() - 0.5) * 10;
    dummyHill.position.set(Math.cos(ang) * rad, -4.0, Math.sin(ang) * rad);
    dummyHill.scale.set(2.2 + rand() * 0.9, 0.72 + rand() * 0.45, 1.1);
    dummyHill.rotation.set(0, -ang, 0);
    dummyHill.updateMatrix();
    hillFarInst.setMatrixAt(i, dummyHill.matrix);
  }
  hillFarInst.instanceMatrix.needsUpdate = true;
  hillFarInst.computeBoundingSphere();
  group.add(hillFarInst);

  // 7. Night Stars & Distant Warm Village Lamps (toggled by timeOfDay)
  const starGroup = new THREE.Group();
  starGroup.name = 'ext_night_stars';
  const starGeo = new THREE.SphereGeometry(0.42, 5, 4);
  const starMat = new THREE.MeshBasicMaterial({ color: '#f2f4ff', fog: false });
  starMat.userData.toonCertified = true;
  const starInst = new THREE.InstancedMesh(starGeo, starMat, SCENE_TOKENS.exterior.starCountNight);
  starInst.userData.isSky = true;
  starInst.userData.isExteriorBackdrop = true;
  starInst.userData.nonColliding = true;
  for (let i = 0; i < SCENE_TOKENS.exterior.starCountNight; i++) {
    const az = rand() * Math.PI * 2;
    const el = 0.22 + rand() * 1.15;
    const r = 155;
    dummyHill.position.set(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r);
    dummyHill.scale.setScalar(0.7 + rand() * 1.1);
    dummyHill.rotation.set(0, 0, 0);
    dummyHill.updateMatrix();
    starInst.setMatrixAt(i, dummyHill.matrix);
  }
  starInst.instanceMatrix.needsUpdate = true;
  starInst.computeBoundingSphere();
  starGroup.add(starInst);
  starGroup.visible = timeOfDay === 'night';
  group.add(starGroup);

  const distantLampGroup = new THREE.Group();
  distantLampGroup.name = 'ext_distant_village_lamps';
  const lampGeo = new THREE.SphereGeometry(0.28, 6, 5);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffbe66', fog: false });
  lampMat.userData.toonCertified = true;
  const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, SCENE_TOKENS.exterior.distantLampCountNight);
  lampInst.userData.isExteriorBackdrop = true;
  lampInst.userData.nonColliding = true;
  for (let i = 0; i < SCENE_TOKENS.exterior.distantLampCountNight; i++) {
    const az = (i / SCENE_TOKENS.exterior.distantLampCountNight) * Math.PI * 2 + 0.1;
    const rad = d2 + 2.5 + rand() * 8;
    dummyHill.position.set(Math.cos(az) * rad, 1.65 + rand() * 0.8, Math.sin(az) * rad);
    dummyHill.scale.setScalar(1.0);
    dummyHill.rotation.set(0, 0, 0);
    dummyHill.updateMatrix();
    lampInst.setMatrixAt(i, dummyHill.matrix);
  }
  lampInst.instanceMatrix.needsUpdate = true;
  lampInst.computeBoundingSphere();
  distantLampGroup.add(lampInst);
  distantLampGroup.visible = timeOfDay !== 'day';
  group.add(distantLampGroup);

  // 8. Portal Rooms behind interior doors (so NO door opens to empty void)
  for (const portal of portals) {
    if (portal.opening.leadsTo === 'portal_room') {
      group.add(buildPortalRoomBehindDoor(portal, seed));
    }
  }

  // 9. Optional Market Background Crowd Silhouettes (for market_dawn)
  if (spec.exterior.hasCrowdSilhouettes) {
    const crowdGroup = new THREE.Group();
    crowdGroup.name = 'ext_market_crowd_silhouettes';
    crowdGroup.userData.isExteriorBackdrop = true;
    crowdGroup.userData.archDetail = 'market_crowd_silhouettes';
    const crowdColors = ['#5b4b43', '#495a5c', '#745341', '#4f4654'];
    for (let i = 0; i < 8; i++) {
      const col = crowdColors[i % crowdColors.length]!;
      const mat = new THREE.MeshToonMaterial({ color: col });
      mat.userData.toonCertified = true;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.15, 8), mat);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 10), new THREE.MeshToonMaterial({ color: '#c4a66a' }));
      (hat.material as THREE.Material).userData.toonCertified = true;
      const person = new THREE.Group();
      body.position.y = 0.58;
      hat.position.y = 1.48;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat);
      head.position.y = 1.32;
      person.add(body, head, hat);
      const x = ((i % 2 === 0 ? -1 : 1) * (0.45 + (i % 3) * 0.42));
      const z = -6.8 - Math.floor(i / 2) * 1.45;
      person.position.set(x, 0, z);
      person.userData.isExteriorBackdrop = true;
      crowdGroup.add(person);
    }
    group.add(crowdGroup);
  }

  const updateForTime = (nextTime: TimeOfDay) => {
    const p = SCENE_TOKENS.lightingPresets[nextTime];
    paintSkyDomeColors(skyGeo, nextTime);
    horizonRingMat.color.set(p.skyHorizonHex);
    starGroup.visible = nextTime === 'night';
    distantLampGroup.visible = nextTime !== 'day';
  };

  return {
    group,
    skyDomeMat,
    horizonRingMat,
    starGroup,
    distantLampGroup,
    updateForTime,
  };
}
