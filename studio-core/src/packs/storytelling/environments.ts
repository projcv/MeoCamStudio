import * as THREE from 'three';
import { createToonMesh } from '../../engine/toonMaterials';
import { seededRandom } from '../../engine/random';
import { PACK_PALETTES, type PackPaletteId } from '../../tokens/palettes';
import type { QualityTier } from '../../tokens/tokens';
import { createStorytellingProp } from './props';

export interface EnvironmentBuildResult {
  group: THREE.Group;
  paletteId: PackPaletteId;
  setQualityTier: (tier: QualityTier) => void;
}

/**
 * Builds one of the 3 MVP Storytelling Pack environments with >=3 depth parallax layers
 * and InstancedMesh for repeated elements (rafters, bamboo stalks, bookshelves, stepping stones).
 */
export function buildStorytellingEnvironment(
  envId: string,
  tier: QualityTier = 'mid'
): EnvironmentBuildResult {
  switch (envId) {
    case 'village_yard':
      return buildVillageYard(tier);
    case 'old_study':
      return buildOldStudy(tier);
    case 'corridor_night':
    default:
      return buildCorridorNight(tier);
  }
}

function buildCorridorNight(tier: QualityTier): EnvironmentBuildResult {
  const palette = PACK_PALETTES.storytelling_night;
  const group = new THREE.Group();
  group.name = 'env_corridor_night';
  const tierUpdaters: Array<(t: QualityTier) => void> = [];

  // Extended timber plank floor (y = 0)
  const floorGeo = new THREE.PlaneGeometry(24, 34);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshToonMaterial({ color: palette.floorBase });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = tier === 'high';
  group.add(floor);

  // Floor plank accent runners (InstancedMesh)
  const plankGeo = new THREE.BoxGeometry(5.6, 0.025, 0.58);
  const plankMat = new THREE.MeshToonMaterial({ color: palette.woodDark });
  const plankCount = 26;
  const planks = new THREE.InstancedMesh(plankGeo, plankMat, plankCount);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  const rand = seededRandom('corridor_planks');
  for (let i = 0; i < plankCount; i++) {
    dummy.position.set(0, 0.012, -10 + i * 0.82);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 0.94);
    dummy.updateMatrix();
    planks.setMatrixAt(i, dummy.matrix);
    c.set(palette.woodDark).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
    planks.setColorAt(i, c);
  }
  planks.instanceMatrix.needsUpdate = true;
  if (planks.instanceColor) planks.instanceColor.needsUpdate = true;
  planks.computeBoundingSphere();
  group.add(planks);

  // Side walls (open foreground for clear camera sightlines)
  const wallGeo = new THREE.BoxGeometry(0.35, 4.6, 22);
  for (const side of [-1, 1]) {
    const wall = createToonMesh(wallGeo, {
      color: palette.wallPrimary,
      qualityTier: tier,
      outline: false,
      receiveShadow: true,
    });
    wall.group.position.set(side * 3.55, 2.3, -2.5);
    tierUpdaters.push(wall.setQualityTier);
    group.add(wall.group);
  }

  // Back wall + iconic wooden door focal anchor
  const backWall = createToonMesh(new THREE.BoxGeometry(7.6, 4.8, 0.35), {
    color: palette.wallAccent,
    qualityTier: tier,
    outline: false,
  });
  backWall.group.position.set(0, 2.4, -7.2);
  tierUpdaters.push(backWall.setQualityTier);
  group.add(backWall.group);

  const door = createStorytellingProp('wooden_door', tier);
  if (door) {
    door.position.set(0, 0, -6.92);
    group.add(door);
  }

  // Instanced timber columns + ceiling rafters (low draw calls!)
  const pillarGeo = new THREE.CylinderGeometry(0.16, 0.19, 4.5, 10);
  const pillarMat = new THREE.MeshToonMaterial({ color: palette.woodWarm });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, 12);
  let idx = 0;
  for (let z = -6.2; z <= 4.0; z += 2.0) {
    for (const side of [-1, 1]) {
      if (idx < 12) {
        dummy.position.set(side * 3.15, 2.25, z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(idx++, dummy.matrix);
      }
    }
  }
  pillars.instanceMatrix.needsUpdate = true;
  pillars.computeBoundingSphere();
  group.add(pillars);

  // Hanging warm corridor lanterns (parallax midground + background)
  const lanternBodyGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.32, 10);
  for (const [x, z] of [
    [-2.5, -4.4],
    [2.5, -2.4],
    [-2.5, 0.4],
  ]) {
    const lantern = createToonMesh(lanternBodyGeo, {
      color: palette.lampGlow,
      emissive: palette.lampGlow,
      emissiveIntensity: 0.7,
      qualityTier: tier,
    });
    lantern.group.position.set(x, 3.05, z);
    tierUpdaters.push(lantern.setQualityTier);
    group.add(lantern.group);
  }

  // Foreground wooden bench on left for parallax depth
  const bench = createToonMesh(new THREE.BoxGeometry(0.62, 0.52, 1.9), {
    color: palette.woodWarm,
    qualityTier: tier,
  });
  bench.group.position.set(-2.4, 0.26, 1.5);
  tierUpdaters.push(bench.setQualityTier);
  group.add(bench.group);

  return {
    group,
    paletteId: 'storytelling_night',
    setQualityTier: (nextTier) => {
      floor.receiveShadow = nextTier === 'high';
      tierUpdaters.forEach((fn) => fn(nextTier));
    },
  };
}

function buildVillageYard(tier: QualityTier): EnvironmentBuildResult {
  const palette = PACK_PALETTES.storytelling_dusk;
  const group = new THREE.Group();
  group.name = 'env_village_yard';
  const tierUpdaters: Array<(t: QualityTier) => void> = [];

  // Open outdoor ground plane extending to horizon fog (NO indoor box walls!)
  const groundGeo = new THREE.PlaneGeometry(75, 75);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshToonMaterial({ color: palette.floorBase })
  );
  ground.receiveShadow = tier === 'high';
  group.add(ground);

  // Brick-paved village courtyard pad (offset +0.02 Y to prevent Z-fighting)
  const yardGeo = new THREE.CylinderGeometry(5.6, 5.8, 0.06, 28);
  const yard = createToonMesh(yardGeo, {
    color: '#9a7a5c',
    qualityTier: tier,
    outline: false,
    receiveShadow: true,
  });
  yard.group.position.set(0, 0.03, -0.5);
  tierUpdaters.push(yard.setQualityTier);
  group.add(yard.group);

  // Traditional tiled-roof cottage facade in background-left
  const houseGroup = new THREE.Group();
  houseGroup.position.set(-4.2, 0, -6.2);
  houseGroup.rotation.y = 0.28;
  const walls = createToonMesh(new THREE.BoxGeometry(5.4, 2.8, 3.6), {
    color: palette.wallPrimary,
    qualityTier: tier,
  });
  walls.group.position.set(0, 1.4, 0);
  tierUpdaters.push(walls.setQualityTier);
  houseGroup.add(walls.group);

  const roof = createToonMesh(new THREE.ConeGeometry(4.4, 1.65, 4), {
    color: '#8f3f2b',
    qualityTier: tier,
  });
  roof.group.rotation.y = Math.PI / 4;
  roof.group.position.set(0, 3.55, 0);
  tierUpdaters.push(roof.setQualityTier);
  houseGroup.add(roof.group);
  group.add(houseGroup);

  // Terracotta water jar (chum nước) grounded on right midground
  const jarPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.5, 0.45),
    new THREE.Vector2(0.42, 0.82),
    new THREE.Vector2(0.34, 0.94),
  ];
  const jar = createToonMesh(new THREE.LatheGeometry(jarPts, 16), {
    color: '#73422b',
    qualityTier: tier,
  });
  jar.group.position.set(2.9, 0, -2.1);
  tierUpdaters.push(jar.setQualityTier);
  group.add(jar.group);

  // Natural outdoor perimeter: InstancedMesh bamboo grove with ±15% scale & tint variation
  const rand = seededRandom('village_bamboo_grove');
  const stalkCount = 54;
  const stalkGeo = new THREE.CylinderGeometry(0.065, 0.095, 6.2, 7);
  stalkGeo.translate(0, 3.1, 0);
  const stalkMat = new THREE.MeshToonMaterial({ color: '#ffffff' });
  const bamboo = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkCount);

  const foliageGeo = new THREE.DodecahedronGeometry(0.68, 0);
  const foliageMat = new THREE.MeshToonMaterial({ color: '#ffffff' });
  const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, stalkCount);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < stalkCount; i++) {
    const angle = -Math.PI * 0.92 + (i / (stalkCount - 1)) * Math.PI * 1.15;
    const radius = 8.2 + rand() * 5.8;
    const x = Math.cos(angle) * radius + 1.2;
    const z = Math.sin(angle) * radius - 3.5;
    const scaleY = 0.85 + rand() * 0.3;
    const scaleXZ = 0.88 + rand() * 0.24;

    dummy.position.set(x, 0, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);

    color.set(palette.foliage).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);
    bamboo.setColorAt(i, color);

    dummy.position.set(x, 5.4 * scaleY, z);
    dummy.scale.setScalar(0.85 + rand() * 0.45);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    canopies.setColorAt(i, color.clone().offsetHSL(0.01, 0.04, 0.04));
  }
  bamboo.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (bamboo.instanceColor) bamboo.instanceColor.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  bamboo.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(bamboo);
  group.add(canopies);

  // Bamboo fence stakes (InstancedMesh)
  const stakeGeo = new THREE.CylinderGeometry(0.045, 0.05, 1.25, 6);
  stakeGeo.translate(0, 0.625, 0);
  const stakeMat = new THREE.MeshToonMaterial({ color: palette.woodWarm });
  const stakeCount = 22;
  const stakes = new THREE.InstancedMesh(stakeGeo, stakeMat, stakeCount);
  for (let i = 0; i < stakeCount; i++) {
    dummy.position.set(-4.5 + i * 0.52, 0, -5.2 - Math.sin(i * 0.2) * 0.6);
    dummy.rotation.set(0, 0, (rand() - 0.5) * 0.06);
    dummy.scale.set(1, 0.92 + rand() * 0.16, 1);
    dummy.updateMatrix();
    stakes.setMatrixAt(i, dummy.matrix);
  }
  stakes.instanceMatrix.needsUpdate = true;
  stakes.computeBoundingSphere();
  group.add(stakes);

  return {
    group,
    paletteId: 'storytelling_dusk',
    setQualityTier: (nextTier) => {
      ground.receiveShadow = nextTier === 'high';
      tierUpdaters.forEach((fn) => fn(nextTier));
    },
  };
}

function buildOldStudy(tier: QualityTier): EnvironmentBuildResult {
  const palette = PACK_PALETTES.storytelling_study;
  const group = new THREE.Group();
  group.name = 'env_old_study';
  const tierUpdaters: Array<(t: QualityTier) => void> = [];

  // Wooden floor
  const floorGeo = new THREE.PlaneGeometry(18, 18);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshToonMaterial({ color: palette.floorBase })
  );
  floor.receiveShadow = tier === 'high';
  group.add(floor);

  // Woven sedge mat (chiếu cói) slightly above floor
  const matMesh = createToonMesh(new THREE.BoxGeometry(4.6, 0.03, 3.4), {
    color: '#ccb68b',
    qualityTier: tier,
    outline: false,
    receiveShadow: true,
  });
  matMesh.group.position.set(0, 0.02, 0.2);
  tierUpdaters.push(matMesh.setQualityTier);
  group.add(matMesh.group);

  // Back & side plaster walls
  const backWall = createToonMesh(new THREE.BoxGeometry(10.5, 4.8, 0.3), {
    color: palette.wallPrimary,
    qualityTier: tier,
    outline: false,
  });
  backWall.group.position.set(0, 2.4, -4.2);
  tierUpdaters.push(backWall.setQualityTier);
  group.add(backWall.group);

  const leftWall = createToonMesh(new THREE.BoxGeometry(0.3, 4.8, 10.5), {
    color: palette.wallAccent,
    qualityTier: tier,
    outline: false,
  });
  leftWall.group.position.set(-5.1, 2.4, 0.8);
  tierUpdaters.push(leftWall.setQualityTier);
  group.add(leftWall.group);

  // Scholar's wooden desk in midground-right
  const deskTop = createToonMesh(new THREE.BoxGeometry(2.1, 0.12, 1.05), {
    color: palette.woodWarm,
    qualityTier: tier,
  });
  deskTop.group.position.set(2.1, 0.92, -1.8);
  tierUpdaters.push(deskTop.setQualityTier);
  group.add(deskTop.group);

  for (const [lx, lz] of [
    [1.18, -2.2],
    [3.02, -2.2],
    [1.18, -1.4],
    [3.02, -1.4],
  ]) {
    const leg = createToonMesh(new THREE.BoxGeometry(0.11, 0.9, 0.11), {
      color: palette.woodDark,
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(lx, 0.45, lz);
    tierUpdaters.push(leg.setQualityTier);
    group.add(leg.group);
  }

  // Lamp & tea cup on desk
  const deskLamp = createStorytellingProp('oil_lamp', tier);
  if (deskLamp) {
    deskLamp.position.set(2.6, 1.06, -1.9);
    group.add(deskLamp);
  }

  // Bookshelf + InstancedMesh books on back-left
  const shelf = createToonMesh(new THREE.BoxGeometry(2.4, 2.9, 0.55), {
    color: palette.woodDark,
    qualityTier: tier,
  });
  shelf.group.position.set(-2.3, 1.45, -3.75);
  tierUpdaters.push(shelf.setQualityTier);
  group.add(shelf.group);

  const bookCount = 36;
  const bookGeo = new THREE.BoxGeometry(0.12, 0.36, 0.34);
  const bookMat = new THREE.MeshToonMaterial({ color: '#ffffff' });
  const books = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
  const rand = seededRandom('study_books');
  const dummy = new THREE.Object3D();
  const bookPalette = ['#9b3d2b', '#2f5d62', '#c89b3c', '#5b436e', '#6f523b'];
  const c = new THREE.Color();

  for (let i = 0; i < bookCount; i++) {
    const row = Math.floor(i / 12);
    const col = i % 12;
    dummy.position.set(-3.22 + col * 0.165, 0.65 + row * 0.85, -3.65);
    dummy.rotation.set(0, 0, (rand() - 0.5) * 0.08);
    dummy.scale.set(0.85 + rand() * 0.3, 0.82 + rand() * 0.25, 1);
    dummy.updateMatrix();
    books.setMatrixAt(i, dummy.matrix);
    c.set(bookPalette[Math.floor(rand() * bookPalette.length)] ?? '#9b3d2b');
    books.setColorAt(i, c);
  }
  books.instanceMatrix.needsUpdate = true;
  if (books.instanceColor) books.instanceColor.needsUpdate = true;
  books.computeBoundingSphere();
  group.add(books);

  // Hanging calligraphy scroll on back wall
  const scroll = createToonMesh(new THREE.BoxGeometry(0.76, 1.55, 0.04), {
    color: '#ede0c2',
    qualityTier: tier,
  });
  scroll.group.position.set(0.1, 2.5, -4.02);
  tierUpdaters.push(scroll.setQualityTier);
  group.add(scroll.group);

  return {
    group,
    paletteId: 'storytelling_study',
    setQualityTier: (nextTier) => {
      floor.receiveShadow = nextTier === 'high';
      tierUpdaters.forEach((fn) => fn(nextTier));
    },
  };
}
