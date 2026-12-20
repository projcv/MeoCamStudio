import * as THREE from 'three';
import { createToonMesh } from '../../engine/toonMaterials';
import type { QualityTier } from '../../tokens/tokens';

export {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  getInteractivePropMeta,
  getPropsByTheme,
  type InteractivePropKind,
  type InteractivePropMeta,
  type PropThemeId,
  type PropThemeMeta,
} from './propCatalog';

/**
 * Composite 3-10 part procedural Interactive Props & Furniture across 6 themes.
 * - Handheld / Drinkware / Readable props are pivoted cleanly at their right-hand grip origin.
 * - Seating furniture & doors are pivoted strictly at bottom-center (y = 0) in real meters, facing +Z.
 */
export function createStorytellingProp(
  propId: string,
  tier: QualityTier = 'mid'
): THREE.Group | null {
  switch (propId) {
    // 1. Đời sống & Quán xá (Drinkware)
    case 'water_glass':
      return createWaterGlassProp(tier);
    case 'tea_cup':
      return createTeaCupProp(tier);
    case 'coffee_mug':
      return createCoffeeMugProp(tier);
    case 'iced_drink':
      return createIcedDrinkProp(tier);
    case 'boba_tea':
      return createBobaTeaProp(tier);
    case 'ceramic_teapot':
      return createCeramicTeapotProp(tier);
    case 'rice_bowl_chopsticks':
      return createRiceBowlChopsticksProp(tier);

    // 2. Ghế ngồi & Cửa (Furniture & Architecture)
    case 'wooden_stool':
      return createWoodenStoolProp(tier);
    case 'wooden_chair':
      return createWoodenChairProp(tier);
    case 'armchair_lounge':
      return createArmchairLoungeProp(tier);
    case 'park_bench':
      return createParkBenchProp(tier);
    case 'bar_stool':
      return createBarStoolProp(tier);
    case 'bamboo_chair':
      return createBambooChairProp(tier);
    case 'rocking_chair':
      return createRockingChairProp(tier);
    case 'wooden_door':
      return createWoodenDoorProp(tier);

    // 3. Học tập & Đọc sách (Study & Reading)
    case 'open_book':
      return createOpenBookProp(tier);
    case 'notebook_pen':
      return createNotebookPenProp(tier);
    case 'letter':
      return createLetterProp(tier);
    case 'scroll_map':
      return createScrollMapProp(tier);
    case 'newspaper_folded':
      return createNewspaperFoldedProp(tier);

    // 4. Văn phòng & Podcast (Office & Studio)
    case 'smartphone':
      return createSmartphoneProp(tier);
    case 'tablet_pad':
      return createTabletPadProp(tier);
    case 'laptop_open':
      return createLaptopOpenProp(tier);
    case 'hand_mic':
      return createHandMicProp(tier);
    case 'briefcase_folder':
      return createBriefcaseFolderProp(tier);
    case 'camera_vintage':
      return createCameraVintageProp(tier);

    // 5. Dân gian & Hoài cổ Việt Nam
    case 'oil_lamp':
      return createOilLampProp(tier);
    case 'paper_fan':
      return createPaperFanProp(tier);
    case 'bamboo_pipe':
      return createBambooPipeProp(tier);
    case 'lantern_red':
      return createLanternRedProp(tier);
    case 'umbrella_folded':
      return createUmbrellaFoldedProp(tier);

    // 6. Phiêu lưu & Dã ngoại
    case 'flashlight':
      return createFlashlightProp(tier);
    case 'canteen_bottle':
      return createCanteenBottleProp(tier);
    case 'magnifying_glass':
      return createMagnifyingGlassProp(tier);
    case 'compass_pocket':
      return createCompassPocketProp(tier);
    case 'acoustic_guitar':
      return createAcousticGuitarProp(tier);
    case 'wooden_club':
      return createWoodenClubProp(tier);
    case 'stone_spear':
      return createStoneSpearProp(tier);

    default:
      return null;
  }
}

// ============================================================================
// 1. ĐỜI SỐNG & QUÁN XÁ (DRINKWARE — all include dynamic `tea_liquid` mesh!)
// ============================================================================

function createWaterGlassProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_water_glass';

  const bodyX = -0.055;
  const baseY = -0.055;

  // Heavy clear glass base disc
  const baseDisc = createToonMesh(new THREE.CylinderGeometry(0.052, 0.048, 0.022, 16), {
    color: '#d8eff8',
    qualityTier: tier,
    name: 'water_glass_base',
  });
  baseDisc.group.position.set(bodyX, baseY + 0.011, 0);
  group.add(baseDisc.group);

  // Inner animated clear-blue water volume (name='tea_liquid' scales/lowers during sipping)
  const waterCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.053, 0.045, 0.115, 16),
    new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.72,
    })
  );
  waterCol.position.set(bodyX, baseY + 0.08, 0);
  group.add(waterCol);

  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.053, 16),
    new THREE.MeshBasicMaterial({ color: '#bae6fd', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(bodyX, baseY + 0.138, 0);
  liquid.userData.baseY = baseY + 0.045;
  liquid.userData.fullY = baseY + 0.138;
  group.add(liquid);

  // Floating translucent ice cubes
  const iceMat = new THREE.MeshBasicMaterial({
    color: '#f0f9ff',
    transparent: true,
    opacity: 0.78,
  });
  const ice1 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 0.024), iceMat);
  ice1.position.set(bodyX - 0.014, baseY + 0.122, 0.01);
  ice1.rotation.set(0.25, 0.4, 0.18);
  const ice2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.022), iceMat);
  ice2.position.set(bodyX + 0.015, baseY + 0.118, -0.012);
  ice2.rotation.set(-0.2, 0.65, -0.22);
  group.add(ice1, ice2);

  // Outer transparent glass tumbler shell
  const glassWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.050, 0.165, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glassWall.position.set(bodyX, baseY + 0.095, 0);
  glassWall.renderOrder = 4;
  group.add(glassWall);

  // Crisp glass rim ring
  const rim = createToonMesh(new THREE.TorusGeometry(0.062, 0.0055, 8, 18), {
    color: '#e8f7ff',
    qualityTier: tier,
    outline: false,
    name: 'water_glass_rim',
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(bodyX, baseY + 0.176, 0);
  group.add(rim.group);

  return group;
}

function createTeaCupProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_tea_cup';

  const cupBodyOffsetX = -0.085;
  const cupBaseY = -0.045;

  const cupPts = [
    new THREE.Vector2(0.008, 0.0),
    new THREE.Vector2(0.052, 0.0),
    new THREE.Vector2(0.066, 0.045),
    new THREE.Vector2(0.074, 0.115),
    new THREE.Vector2(0.065, 0.122),
  ];
  const cup = createToonMesh(new THREE.LatheGeometry(cupPts, 18), {
    color: '#88b39c',
    qualityTier: tier,
    name: 'tea_cup',
  });
  cup.group.position.set(cupBodyOffsetX, cupBaseY, 0);
  group.add(cup.group);

  const rim = createToonMesh(new THREE.TorusGeometry(0.070, 0.007, 8, 18), {
    color: '#e8dfc9',
    qualityTier: tier,
    outline: false,
    name: 'tea_cup_rim',
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(cupBodyOffsetX, cupBaseY + 0.118, 0);
  group.add(rim.group);

  const handle = createToonMesh(
    new THREE.TorusGeometry(0.036, 0.011, 8, 14, Math.PI * 1.15),
    {
      color: '#7aa48e',
      qualityTier: tier,
      outline: false,
      name: 'tea_cup_handle',
    }
  );
  handle.group.rotation.z = -Math.PI * 0.57;
  handle.group.position.set(cupBodyOffsetX + 0.068, cupBaseY + 0.062, 0);
  group.add(handle.group);

  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.062, 16),
    new THREE.MeshBasicMaterial({ color: '#9c6e24', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(cupBodyOffsetX, cupBaseY + 0.102, 0);
  liquid.userData.baseY = cupBaseY + 0.042;
  liquid.userData.fullY = cupBaseY + 0.102;
  group.add(liquid);

  return group;
}

function createCoffeeMugProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_coffee_mug';

  const bodyX = -0.088;
  const baseY = -0.052;

  const body = createToonMesh(new THREE.CylinderGeometry(0.068, 0.064, 0.138, 18), {
    color: '#d97736',
    qualityTier: tier,
    name: 'coffee_mug_body',
  });
  body.group.position.set(bodyX, baseY + 0.069, 0);
  group.add(body.group);

  // Cream ceramic band around center
  const band = createToonMesh(new THREE.CylinderGeometry(0.070, 0.069, 0.036, 18), {
    color: '#f5ead6',
    qualityTier: tier,
    outline: false,
    name: 'coffee_mug_band',
  });
  band.group.position.set(bodyX, baseY + 0.072, 0);
  group.add(band.group);

  // Rim & sturdy D-handle
  const rim = createToonMesh(new THREE.TorusGeometry(0.066, 0.008, 8, 18), {
    color: '#f5ead6',
    qualityTier: tier,
    outline: false,
    name: 'coffee_mug_rim',
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(bodyX, baseY + 0.138, 0);
  group.add(rim.group);

  const handle = createToonMesh(
    new THREE.TorusGeometry(0.042, 0.012, 8, 14, Math.PI * 1.15),
    {
      color: '#c46224',
      qualityTier: tier,
      outline: false,
      name: 'coffee_mug_handle',
    }
  );
  handle.group.rotation.z = -Math.PI * 0.57;
  handle.group.position.set(bodyX + 0.066, baseY + 0.072, 0);
  group.add(handle.group);

  // Rich espresso + crema liquid surface
  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.060, 16),
    new THREE.MeshBasicMaterial({ color: '#4a2511', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(bodyX, baseY + 0.122, 0);
  liquid.userData.baseY = baseY + 0.045;
  liquid.userData.fullY = baseY + 0.122;
  group.add(liquid);

  return group;
}

function createIcedDrinkProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_iced_drink';

  const bodyX = -0.056;
  const baseY = -0.06;

  // Inner iced milk-coffee / milk-tea body
  const drinkFill = createToonMesh(new THREE.CylinderGeometry(0.058, 0.044, 0.145, 16), {
    color: '#c98a52',
    qualityTier: tier,
    name: 'iced_drink_fill',
  });
  drinkFill.group.position.set(bodyX, baseY + 0.078, 0);
  group.add(drinkFill.group);

  // Translucent cup sleeve
  const sleeve = createToonMesh(new THREE.CylinderGeometry(0.062, 0.055, 0.058, 16), {
    color: '#e7d7be',
    qualityTier: tier,
    outline: false,
    name: 'iced_drink_sleeve',
  });
  sleeve.group.position.set(bodyX, baseY + 0.074, 0);
  group.add(sleeve.group);

  // Dynamic liquid surface
  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.057, 16),
    new THREE.MeshBasicMaterial({ color: '#dfaa76', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(bodyX, baseY + 0.152, 0);
  liquid.userData.baseY = baseY + 0.05;
  liquid.userData.fullY = baseY + 0.152;
  group.add(liquid);

  // Dome clear lid
  const lid = new THREE.Mesh(
    new THREE.SphereGeometry(0.063, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  lid.position.set(bodyX, baseY + 0.155, 0);
  lid.renderOrder = 4;
  group.add(lid);

  // Striped café straw
  const straw = createToonMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.15, 8), {
    color: '#16a34a',
    qualityTier: tier,
    outline: false,
    name: 'iced_drink_straw',
  });
  straw.group.position.set(bodyX + 0.012, baseY + 0.215, 0.008);
  straw.group.rotation.z = -0.18;
  group.add(straw.group);

  return group;
}

// ============================================================================
// 2. GHẾ NGỒI & CỬA (FURNITURE — real meters, pivoted at bottom-center y = 0!)
// ============================================================================

function createWoodenStoolProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_wooden_stool';

  const seat = createToonMesh(new THREE.CylinderGeometry(0.21, 0.20, 0.045, 16), {
    color: '#8b5e34',
    qualityTier: tier,
    name: 'stool_seat',
  });
  seat.group.position.set(0, 0.34, 0);
  group.add(seat.group);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const leg = createToonMesh(new THREE.CylinderGeometry(0.022, 0.017, 0.34, 8), {
      color: '#5a3a1e',
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(Math.cos(ang) * 0.135, 0.17, Math.sin(ang) * 0.135);
    leg.group.rotation.z = -Math.cos(ang) * 0.08;
    leg.group.rotation.x = Math.sin(ang) * 0.08;
    group.add(leg.group);
  }

  // Footrest stretcher ring
  const ring = createToonMesh(new THREE.TorusGeometry(0.145, 0.012, 8, 16), {
    color: '#4a2e16',
    qualityTier: tier,
    outline: false,
  });
  ring.group.rotation.x = Math.PI / 2;
  ring.group.position.set(0, 0.13, 0);
  group.add(ring.group);

  return group;
}

function createWoodenChairProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_wooden_chair';

  const seatY = 0.38;
  // Seat slab + apron
  const seat = createToonMesh(new THREE.BoxGeometry(0.46, 0.045, 0.44), {
    color: '#8c5a32',
    qualityTier: tier,
    name: 'chair_seat',
  });
  seat.group.position.set(0, seatY, 0);
  group.add(seat.group);

  // Four legs (back two extend upward as backrest stiles)
  const frontCoords: readonly [number, number][] = [
    [-0.19, 0.18],
    [0.19, 0.18],
  ];
  for (const [lx, lz] of frontCoords) {
    const leg = createToonMesh(new THREE.BoxGeometry(0.042, seatY, 0.042), {
      color: '#5d391e',
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(lx, seatY * 0.5, lz);
    group.add(leg.group);
  }

  for (const lx of [-0.19, 0.19]) {
    const post = createToonMesh(new THREE.BoxGeometry(0.044, 0.86, 0.044), {
      color: '#5d391e',
      qualityTier: tier,
      outline: false,
    });
    post.group.position.set(lx, 0.43, -0.19);
    group.add(post.group);
  }

  // Horizontal backrest rails & vertical slats
  for (const ry of [0.56, 0.72, 0.84]) {
    const rail = createToonMesh(new THREE.BoxGeometry(0.40, 0.048, 0.032), {
      color: '#7a4d2a',
      qualityTier: tier,
      outline: false,
    });
    rail.group.position.set(0, ry, -0.19);
    group.add(rail.group);
  }

  return group;
}

function createArmchairLoungeProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_armchair_lounge';

  // Sturdy wooden legs
  for (const [lx, lz] of [
    [-0.26, 0.22],
    [0.26, 0.22],
    [-0.26, -0.22],
    [0.26, -0.22],
  ] as const) {
    const leg = createToonMesh(new THREE.CylinderGeometry(0.026, 0.018, 0.24, 8), {
      color: '#4a2e1a',
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(lx, 0.12, lz);
    group.add(leg.group);
  }

  // Thick tufted seat cushion
  const cushion = createToonMesh(new THREE.BoxGeometry(0.58, 0.16, 0.54), {
    color: '#8f3a2e',
    qualityTier: tier,
    name: 'armchair_cushion',
  });
  cushion.group.position.set(0, 0.32, 0.02);
  group.add(cushion.group);

  // Curved plush backrest
  const back = createToonMesh(new THREE.BoxGeometry(0.58, 0.56, 0.14), {
    color: '#7a2f24',
    qualityTier: tier,
    name: 'armchair_back',
  });
  back.group.position.set(0, 0.62, -0.22);
  back.group.rotation.x = -0.12;
  group.add(back.group);

  // Left & right padded armrests with wood trim
  for (const side of [-1, 1] as const) {
    const arm = createToonMesh(new THREE.BoxGeometry(0.11, 0.28, 0.54), {
      color: '#6e2a20',
      qualityTier: tier,
      outline: false,
    });
    arm.group.position.set(side * 0.30, 0.44, 0.0);
    group.add(arm.group);

    const cap = createToonMesh(new THREE.BoxGeometry(0.12, 0.036, 0.56), {
      color: '#5a3820',
      qualityTier: tier,
      outline: false,
    });
    cap.group.position.set(side * 0.30, 0.59, 0.0);
    group.add(cap.group);
  }

  return group;
}

function createParkBenchProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_park_bench';

  // Wrought-iron end leg frames
  for (const lx of [-0.54, 0.54]) {
    const legF = createToonMesh(new THREE.BoxGeometry(0.045, 0.40, 0.05), {
      color: '#2b2d30',
      qualityTier: tier,
      outline: false,
    });
    legF.group.position.set(lx, 0.20, 0.18);
    const legB = createToonMesh(new THREE.BoxGeometry(0.045, 0.82, 0.05), {
      color: '#2b2d30',
      qualityTier: tier,
      outline: false,
    });
    legB.group.position.set(lx, 0.41, -0.20);
    const armBar = createToonMesh(new THREE.BoxGeometry(0.045, 0.04, 0.44), {
      color: '#2b2d30',
      qualityTier: tier,
      outline: false,
    });
    armBar.group.position.set(lx, 0.54, -0.01);
    group.add(legF.group, legB.group, armBar.group);
  }

  // 3 Wooden seat slats
  for (const sz of [-0.10, 0.04, 0.17]) {
    const slat = createToonMesh(new THREE.BoxGeometry(1.26, 0.036, 0.11), {
      color: '#8f5e36',
      qualityTier: tier,
      name: 'bench_seat_slat',
    });
    slat.group.position.set(0, 0.39, sz);
    group.add(slat.group);
  }

  // 2 Wooden backrest slats
  for (const by of [0.58, 0.74]) {
    const slat = createToonMesh(new THREE.BoxGeometry(1.26, 0.11, 0.032), {
      color: '#7d502c',
      qualityTier: tier,
      outline: false,
    });
    slat.group.position.set(0, by, -0.19);
    slat.group.rotation.x = -0.14;
    group.add(slat.group);
  }

  return group;
}

function createWoodenDoorProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_wooden_door';

  const frame = createToonMesh(new THREE.BoxGeometry(1.75, 2.75, 0.22), {
    color: '#3b2416',
    qualityTier: tier,
    name: 'door_frame',
  });
  frame.group.position.set(0, 1.375, 0);
  group.add(frame.group);

  const leaf = createToonMesh(new THREE.BoxGeometry(1.42, 2.52, 0.12), {
    color: '#6b4228',
    qualityTier: tier,
    name: 'door_leaf',
  });
  leaf.group.position.set(0, 1.28, 0.07);
  group.add(leaf.group);

  for (const y of [0.55, 1.3, 2.05]) {
    const bar = createToonMesh(new THREE.BoxGeometry(1.38, 0.14, 0.06), {
      color: '#4e2e1b',
      qualityTier: tier,
      outline: false,
    });
    bar.group.position.set(0, y, 0.14);
    group.add(bar.group);
  }

  const knocker = createToonMesh(new THREE.TorusGeometry(0.09, 0.02, 8, 16), {
    color: '#d4a24a',
    qualityTier: tier,
    outline: false,
  });
  knocker.group.position.set(0.38, 1.28, 0.17);
  group.add(knocker.group);

  return group;
}

// ============================================================================
// 3. HỌC TẬP & ĐỌC SÁCH (STUDY & READING)
// ============================================================================

function createOpenBookProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_open_book';

  // Spine center
  const spine = createToonMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 10), {
    color: '#6b2722',
    qualityTier: tier,
    name: 'book_spine',
  });
  group.add(spine.group);

  // Splayed left & right hardcovers + cream paper page blocks + dark ink text lines
  for (const side of [-1, 1] as const) {
    const wing = new THREE.Group();
    wing.rotation.y = -side * 0.30;

    const cover = createToonMesh(new THREE.BoxGeometry(0.20, 0.28, 0.014), {
      color: '#7c2d26',
      qualityTier: tier,
      name: side < 0 ? 'book_cover_l' : 'book_cover_r',
    });
    cover.group.position.set(side * 0.105, 0, -0.008);
    wing.add(cover.group);

    const pages = createToonMesh(new THREE.BoxGeometry(0.185, 0.26, 0.022), {
      color: '#f7efd8',
      qualityTier: tier,
      outline: false,
    });
    pages.group.position.set(side * 0.098, 0, 0.008);
    wing.add(pages.group);

    for (const ty of [0.075, 0.03, -0.015, -0.06]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.135, 0.008, 0.003),
        new THREE.MeshBasicMaterial({ color: '#47423a' })
      );
      line.position.set(side * 0.098, ty, 0.021);
      wing.add(line);
    }

    group.add(wing);
  }

  // Crimson silk ribbon bookmark
  const ribbon = createToonMesh(new THREE.BoxGeometry(0.016, 0.22, 0.005), {
    color: '#dc2626',
    qualityTier: tier,
    outline: false,
  });
  ribbon.group.position.set(0.01, -0.09, 0.02);
  ribbon.group.rotation.z = 0.08;
  group.add(ribbon.group);

  group.rotation.set(-0.22, 0.0, 0.0);
  return group;
}

function createNotebookPenProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_notebook_pen';

  const cover = createToonMesh(new THREE.BoxGeometry(0.22, 0.28, 0.022), {
    color: '#2b4c6f',
    qualityTier: tier,
    name: 'notebook_cover',
  });
  group.add(cover.group);

  const pageFace = createToonMesh(new THREE.BoxGeometry(0.195, 0.255, 0.008), {
    color: '#f8f5ec',
    qualityTier: tier,
    outline: false,
  });
  pageFace.group.position.set(0.006, 0, 0.013);
  group.add(pageFace.group);

  // Spiral binding rings along left spine
  for (const ry of [-0.10, -0.05, 0, 0.05, 0.10]) {
    const coil = createToonMesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12), {
      color: '#cbd5e1',
      qualityTier: tier,
      outline: false,
    });
    coil.group.rotation.y = Math.PI / 2;
    coil.group.position.set(-0.11, ry, 0.004);
    group.add(coil.group);
  }

  // Ruled lines
  for (const ty of [0.08, 0.04, 0, -0.04, -0.08]) {
    const rule = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.005, 0.002),
      new THREE.MeshBasicMaterial({ color: '#64748b' })
    );
    rule.position.set(0.008, ty, 0.018);
    group.add(rule);
  }

  // Clipped gold-accent fountain pen on right edge
  const pen = createToonMesh(new THREE.CylinderGeometry(0.009, 0.008, 0.22, 8), {
    color: '#1e293b',
    qualityTier: tier,
    outline: false,
    name: 'notebook_pen',
  });
  pen.group.position.set(0.112, 0.01, 0.018);
  group.add(pen.group);

  const penTip = createToonMesh(new THREE.ConeGeometry(0.008, 0.028, 8), {
    color: '#eab308',
    qualityTier: tier,
    outline: false,
  });
  penTip.group.rotation.x = Math.PI;
  penTip.group.position.set(0.112, -0.112, 0.018);
  group.add(penTip.group);

  group.rotation.set(-0.20, 0.08, 0.0);
  return group;
}

function createLetterProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_letter';

  const paper = createToonMesh(new THREE.BoxGeometry(0.32, 0.22, 0.018), {
    color: '#efe2c3',
    qualityTier: tier,
    name: 'letter_paper',
  });
  group.add(paper.group);

  const flap = createToonMesh(new THREE.ConeGeometry(0.16, 0.11, 3), {
    color: '#dfd0ad',
    qualityTier: tier,
    outline: false,
    name: 'letter_flap',
  });
  flap.group.rotation.z = Math.PI;
  flap.group.scale.set(1, 1, 0.14);
  flap.group.position.set(0, 0.05, 0.012);
  group.add(flap.group);

  const seal = createToonMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14), {
    color: '#b83227',
    qualityTier: tier,
    outline: false,
    name: 'letter_seal',
  });
  seal.group.rotation.x = Math.PI / 2;
  seal.group.position.set(0, 0.0, 0.016);
  group.add(seal.group);

  group.rotation.set(-0.25, 0.2, 0.08);
  return group;
}

function createScrollMapProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_scroll_map';

  // Unrolled aged parchment sheet
  const sheet = createToonMesh(new THREE.BoxGeometry(0.38, 0.24, 0.012), {
    color: '#e8d5a9',
    qualityTier: tier,
    name: 'scroll_sheet',
  });
  group.add(sheet.group);

  // Left & right turned wooden rollers with finials
  for (const side of [-1, 1] as const) {
    const roller = createToonMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.29, 10), {
      color: '#6b3e1e',
      qualityTier: tier,
      outline: false,
    });
    roller.group.position.set(side * 0.195, 0, 0.008);
    group.add(roller.group);

    for (const fy of [-0.155, 0.155]) {
      const finial = createToonMesh(new THREE.SphereGeometry(0.026, 10, 8), {
        color: '#d4a24a',
        qualityTier: tier,
        outline: false,
      });
      finial.group.position.set(side * 0.195, fy, 0.008);
      group.add(finial.group);
    }
  }

  // Painted map trail & landmark X
  const trail = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.014, 0.003),
    new THREE.MeshBasicMaterial({ color: '#b91c1c' })
  );
  trail.position.set(-0.02, 0.02, 0.009);
  trail.rotation.z = 0.22;
  const mark = new THREE.Mesh(
    new THREE.RingGeometry(0.018, 0.028, 12),
    new THREE.MeshBasicMaterial({ color: '#b91c1c', side: THREE.DoubleSide })
  );
  mark.position.set(0.09, 0.05, 0.009);
  group.add(trail, mark);

  group.rotation.set(-0.22, 0, 0);
  return group;
}

// ============================================================================
// 4. VĂN PHÒNG & PODCAST (OFFICE & STUDIO)
// ============================================================================

function createSmartphoneProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_smartphone';

  const chassis = createToonMesh(new THREE.BoxGeometry(0.11, 0.21, 0.016), {
    color: '#1e293b',
    qualityTier: tier,
    name: 'phone_body',
  });
  group.add(chassis.group);

  // Glowing UI screen
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.096, 0.188),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  screen.position.set(0, 0, 0.009);
  group.add(screen);

  // Chat / card UI bars on screen
  const bar1 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.026),
    new THREE.MeshBasicMaterial({ color: '#f8fafc' })
  );
  bar1.position.set(-0.006, 0.045, 0.0105);
  const bar2 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.068, 0.026),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  bar2.position.set(0.008, 0.005, 0.0105);
  group.add(bar1, bar2);

  // Rear dual-lens camera island
  const camIsland = createToonMesh(new THREE.BoxGeometry(0.036, 0.052, 0.008), {
    color: '#0f172a',
    qualityTier: tier,
    outline: false,
  });
  camIsland.group.position.set(-0.024, 0.065, -0.010);
  group.add(camIsland.group);

  group.rotation.set(-0.24, 0.1, 0);
  return group;
}

function createTabletPadProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_tablet_pad';

  const chassis = createToonMesh(new THREE.BoxGeometry(0.30, 0.22, 0.016), {
    color: '#334155',
    qualityTier: tier,
    name: 'tablet_body',
  });
  group.add(chassis.group);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.275, 0.195),
    new THREE.MeshBasicMaterial({ color: '#0f172a' })
  );
  screen.position.set(0, 0, 0.009);
  group.add(screen);

  // Multi-panel studio dashboard preview on screen
  const leftCard = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.16),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  leftCard.position.set(-0.07, 0, 0.0105);
  const rightTop = new THREE.Mesh(
    new THREE.PlaneGeometry(0.13, 0.072),
    new THREE.MeshBasicMaterial({ color: '#f97316' })
  );
  rightTop.position.set(0.062, 0.044, 0.0105);
  const rightBot = new THREE.Mesh(
    new THREE.PlaneGeometry(0.13, 0.072),
    new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
  );
  rightBot.position.set(0.062, -0.044, 0.0105);
  group.add(leftCard, rightTop, rightBot);

  group.rotation.set(-0.22, 0, 0);
  return group;
}

function createHandMicProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_hand_mic';

  // Tapered grip handle
  const handle = createToonMesh(new THREE.CylinderGeometry(0.028, 0.021, 0.24, 12), {
    color: '#1f2937',
    qualityTier: tier,
    name: 'mic_handle',
  });
  handle.group.position.set(0, 0.02, 0);
  group.add(handle.group);

  // Orange studio accent ring
  const ring = createToonMesh(new THREE.TorusGeometry(0.032, 0.006, 8, 16), {
    color: '#f97316',
    qualityTier: tier,
    outline: false,
  });
  ring.group.rotation.x = Math.PI / 2;
  ring.group.position.set(0, 0.145, 0);
  group.add(ring.group);

  // Metallic mesh capsule grille
  const capsule = createToonMesh(new THREE.SphereGeometry(0.052, 16, 12), {
    color: '#94a3b8',
    qualityTier: tier,
    name: 'mic_capsule',
  });
  capsule.group.position.set(0, 0.19, 0);
  group.add(capsule.group);

  // Equatorial grille band
  const band = createToonMesh(new THREE.TorusGeometry(0.052, 0.006, 8, 16), {
    color: '#475569',
    qualityTier: tier,
    outline: false,
  });
  band.group.rotation.x = Math.PI / 2;
  band.group.position.set(0, 0.19, 0);
  group.add(band.group);

  group.rotation.x = -0.35;
  return group;
}

function createBriefcaseFolderProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_briefcase_folder';

  const body = createToonMesh(new THREE.BoxGeometry(0.32, 0.24, 0.055), {
    color: '#5c3a21',
    qualityTier: tier,
    name: 'folder_body',
  });
  body.group.position.set(0, -0.06, 0);
  group.add(body.group);

  // Top flap seam
  const flap = createToonMesh(new THREE.BoxGeometry(0.326, 0.095, 0.062), {
    color: '#6e472a',
    qualityTier: tier,
    outline: false,
  });
  flap.group.position.set(0, 0.015, 0);
  group.add(flap.group);

  // Brass latch & top carry handle
  const latch = createToonMesh(new THREE.BoxGeometry(0.045, 0.04, 0.016), {
    color: '#eab308',
    qualityTier: tier,
    outline: false,
  });
  latch.group.position.set(0, -0.03, 0.034);
  group.add(latch.group);

  const grip = createToonMesh(new THREE.TorusGeometry(0.055, 0.011, 8, 14, Math.PI), {
    color: '#3b2416',
    qualityTier: tier,
    outline: false,
  });
  grip.group.position.set(0, 0.065, 0);
  group.add(grip.group);

  return group;
}

// ============================================================================
// 5. DÂN GIAN & HOÀI CỔ VIỆT NAM
// ============================================================================

function createOilLampProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_oil_lamp';

  const basePts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.13, 0.08),
    new THREE.Vector2(0.08, 0.14),
    new THREE.Vector2(0.06, 0.16),
  ];
  const base = createToonMesh(new THREE.LatheGeometry(basePts, 16), {
    color: '#c88b3a',
    qualityTier: tier,
    name: 'lamp_base',
  });
  group.add(base.group);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.036, 0.1, 10),
    new THREE.MeshBasicMaterial({ color: '#ffd84a' })
  );
  flame.position.set(0, 0.21, 0);
  group.add(flame);

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.072, 0.22, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffe5a3',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glass.position.set(0, 0.27, 0);
  glass.renderOrder = 4;
  group.add(glass);

  const rim = createToonMesh(new THREE.TorusGeometry(0.056, 0.01, 8, 16), {
    color: '#9e6b27',
    qualityTier: tier,
    outline: false,
    name: 'lamp_rim',
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(0, 0.38, 0);
  group.add(rim.group);

  const handle = createToonMesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI * 1.4), {
    color: '#8f5d20',
    qualityTier: tier,
    outline: false,
    name: 'lamp_handle',
  });
  handle.group.position.set(-0.11, 0.1, 0);
  handle.group.rotation.z = Math.PI * 0.6;
  group.add(handle.group);

  const glow = new THREE.PointLight('#ffba52', 1.8, 5.5, 1.8);
  glow.position.set(0, 0.24, 0);
  glow.castShadow = false;
  group.add(glow);

  group.position.set(0, -0.08, 0.06);
  return group;
}

function createPaperFanProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_paper_fan';

  // Bamboo pivot guard sticks
  for (const ang of [-0.72, 0.72]) {
    const rib = createToonMesh(new THREE.BoxGeometry(0.016, 0.24, 0.01), {
      color: '#8f6232',
      qualityTier: tier,
      outline: false,
    });
    rib.group.position.set(Math.sin(ang) * 0.11, Math.cos(ang) * 0.11, 0);
    rib.group.rotation.z = -ang;
    group.add(rib.group);
  }

  // Painted giấy dó paper fan arc
  const fanShape = new THREE.CircleGeometry(0.24, 18, Math.PI * 0.27, Math.PI * 0.46);
  const paper = createToonMesh(fanShape, {
    color: '#f5ead0',
    qualityTier: tier,
    name: 'paper_fan_leaf',
  });
  group.add(paper.group);

  // Decorative vermilion blossom dot & inner bamboo pivot pin
  const accent = new THREE.Mesh(
    new THREE.CircleGeometry(0.034, 12),
    new THREE.MeshBasicMaterial({ color: '#dc2626', side: THREE.DoubleSide })
  );
  accent.position.set(0, 0.165, 0.006);
  group.add(accent);

  const pin = createToonMesh(new THREE.SphereGeometry(0.016, 10, 8), {
    color: '#d4a24a',
    qualityTier: tier,
    outline: false,
  });
  group.add(pin.group);

  group.rotation.set(-0.12, 0.25, 0.06);
  return group;
}

function createBambooPipeProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_bamboo_pipe';

  const tube = createToonMesh(new THREE.CylinderGeometry(0.045, 0.052, 0.68, 12), {
    color: '#9c7c48',
    qualityTier: tier,
    name: 'pipe_tube',
  });
  tube.group.position.set(0, 0.24, 0);
  group.add(tube.group);

  for (const y of [0.06, 0.3, 0.52]) {
    const ring = createToonMesh(new THREE.TorusGeometry(0.049, 0.008, 6, 14), {
      color: '#6b4f26',
      qualityTier: tier,
      outline: false,
    });
    ring.group.rotation.x = Math.PI / 2;
    ring.group.position.set(0, y, 0);
    group.add(ring.group);
  }

  const bowl = createToonMesh(new THREE.CylinderGeometry(0.022, 0.015, 0.14, 10), {
    color: '#5c4022',
    qualityTier: tier,
    outline: false,
  });
  bowl.group.position.set(0, 0.12, 0.07);
  bowl.group.rotation.x = 0.72;
  group.add(bowl.group);

  group.rotation.x = 0.45;
  return group;
}

function createLanternRedProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_lantern_red';

  // Carry stick extending forward
  const stick = createToonMesh(new THREE.CylinderGeometry(0.011, 0.012, 0.34, 8), {
    color: '#6b4423',
    qualityTier: tier,
    outline: false,
    name: 'lantern_stick',
  });
  stick.group.rotation.x = Math.PI * 0.42;
  stick.group.position.set(0, 0.08, 0.12);
  group.add(stick.group);

  // Crimson silk ribbed lantern globe hanging from stick tip
  const globe = createToonMesh(new THREE.SphereGeometry(0.115, 16, 12), {
    color: '#dc2626',
    qualityTier: tier,
    name: 'lantern_globe',
  });
  globe.group.scale.set(1.0, 1.12, 1.0);
  globe.group.position.set(0, -0.02, 0.26);
  group.add(globe.group);

  // Gold top & bottom caps + silk tassel
  for (const cy of [0.105, -0.145]) {
    const cap = createToonMesh(new THREE.CylinderGeometry(0.056, 0.056, 0.026, 14), {
      color: '#eab308',
      qualityTier: tier,
      outline: false,
    });
    cap.group.position.set(0, cy, 0.26);
    group.add(cap.group);
  }

  const tassel = createToonMesh(new THREE.ConeGeometry(0.024, 0.09, 10), {
    color: '#f59e0b',
    qualityTier: tier,
    outline: false,
  });
  tassel.group.position.set(0, -0.20, 0.26);
  group.add(tassel.group);

  const glow = new THREE.PointLight('#ff6b4a', 1.6, 5.2, 1.8);
  glow.position.set(0, -0.02, 0.26);
  glow.castShadow = false;
  group.add(glow);

  return group;
}

// ============================================================================
// 6. PHIÊU LƯU & DÃ NGOẠI (ADVENTURE & OUTDOOR)
// ============================================================================

function createFlashlightProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_flashlight';

  const barrel = createToonMesh(new THREE.CylinderGeometry(0.030, 0.028, 0.24, 12), {
    color: '#334155',
    qualityTier: tier,
    name: 'flashlight_body',
  });
  barrel.group.rotation.x = Math.PI / 2;
  barrel.group.position.set(0, 0, 0.06);
  group.add(barrel.group);

  const bezel = createToonMesh(new THREE.CylinderGeometry(0.048, 0.032, 0.065, 14), {
    color: '#f59e0b',
    qualityTier: tier,
    name: 'flashlight_bezel',
  });
  bezel.group.rotation.x = Math.PI / 2;
  bezel.group.position.set(0, 0, 0.20);
  group.add(bezel.group);

  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 14),
    new THREE.MeshBasicMaterial({ color: '#fef9c3' })
  );
  lens.position.set(0, 0, 0.234);
  group.add(lens);

  const switchBtn = createToonMesh(new THREE.BoxGeometry(0.016, 0.014, 0.032), {
    color: '#ef4444',
    qualityTier: tier,
    outline: false,
  });
  switchBtn.group.position.set(0, 0.032, 0.11);
  group.add(switchBtn.group);

  const beamLight = new THREE.PointLight('#fef08a', 1.7, 6.0, 1.8);
  beamLight.position.set(0, 0, 0.30);
  beamLight.castShadow = false;
  group.add(beamLight);

  return group;
}

function createCanteenBottleProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_canteen_bottle';

  const bodyX = -0.056;
  const baseY = -0.065;

  // Rugged outdoor anodized flask body
  const flask = createToonMesh(new THREE.CylinderGeometry(0.054, 0.056, 0.165, 14), {
    color: '#3f6212',
    qualityTier: tier,
    name: 'canteen_body',
  });
  flask.group.position.set(bodyX, baseY + 0.082, 0);
  group.add(flask.group);

  // Leather grip band
  const band = createToonMesh(new THREE.CylinderGeometry(0.057, 0.057, 0.046, 14), {
    color: '#78350f',
    qualityTier: tier,
    outline: false,
  });
  band.group.position.set(bodyX, baseY + 0.082, 0);
  group.add(band.group);

  // Tapered bottle neck & spout rim
  const neck = createToonMesh(new THREE.CylinderGeometry(0.028, 0.052, 0.045, 14), {
    color: '#4d7c0f',
    qualityTier: tier,
    outline: false,
  });
  neck.group.position.set(bodyX, baseY + 0.184, 0);
  group.add(neck.group);

  // Dynamic water level inside neck opening
  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.025, 12),
    new THREE.MeshBasicMaterial({ color: '#7dd3fc', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(bodyX, baseY + 0.204, 0);
  liquid.userData.baseY = baseY + 0.172;
  liquid.userData.fullY = baseY + 0.204;
  group.add(liquid);

  // Hinged side loop cap
  const cap = createToonMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 12), {
    color: '#1e293b',
    qualityTier: tier,
    outline: false,
  });
  cap.group.position.set(bodyX - 0.042, baseY + 0.188, 0);
  cap.group.rotation.z = 0.65;
  group.add(cap.group);

  return group;
}

function createMagnifyingGlassProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_magnifying_glass';

  // Turned mahogany handle
  const handle = createToonMesh(new THREE.CylinderGeometry(0.017, 0.022, 0.18, 10), {
    color: '#5c2d16',
    qualityTier: tier,
    name: 'magnifier_handle',
  });
  handle.group.position.set(0, -0.02, 0);
  group.add(handle.group);

  // Brass collar & round lens bezel
  const collar = createToonMesh(new THREE.CylinderGeometry(0.022, 0.020, 0.026, 10), {
    color: '#d4a24a',
    qualityTier: tier,
    outline: false,
  });
  collar.group.position.set(0, 0.08, 0);
  group.add(collar.group);

  const bezel = createToonMesh(new THREE.TorusGeometry(0.088, 0.014, 10, 22), {
    color: '#c89235',
    qualityTier: tier,
    name: 'magnifier_bezel',
  });
  bezel.group.position.set(0, 0.18, 0);
  group.add(bezel.group);

  // Optical glass lens disc
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.082, 20),
    new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  lens.position.set(0, 0.18, 0);
  lens.renderOrder = 4;
  group.add(lens);

  group.rotation.x = -0.18;
  return group;
}

function createCompassPocketProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_compass_pocket';

  // Brass pocket casing
  const casing = createToonMesh(new THREE.CylinderGeometry(0.078, 0.078, 0.026, 18), {
    color: '#c89235',
    qualityTier: tier,
    name: 'compass_casing',
  });
  group.add(casing.group);

  // Ivory compass dial face
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(0.066, 18),
    new THREE.MeshBasicMaterial({ color: '#f8f4e6' })
  );
  dial.rotation.x = -Math.PI / 2;
  dial.position.set(0, 0.014, 0);
  group.add(dial);

  // Red North / Dark South needle
  const northNeedle = new THREE.Mesh(
    new THREE.ConeGeometry(0.012, 0.052, 4),
    new THREE.MeshBasicMaterial({ color: '#dc2626' })
  );
  northNeedle.rotation.x = -Math.PI / 2;
  northNeedle.position.set(0, 0.018, -0.022);
  const southNeedle = new THREE.Mesh(
    new THREE.ConeGeometry(0.012, 0.048, 4),
    new THREE.MeshBasicMaterial({ color: '#1e293b' })
  );
  southNeedle.rotation.x = Math.PI / 2;
  southNeedle.position.set(0, 0.018, 0.020);
  group.add(northNeedle, southNeedle);

  // Open hinged brass lid
  const lid = createToonMesh(new THREE.CylinderGeometry(0.074, 0.074, 0.012, 16), {
    color: '#b07b24',
    qualityTier: tier,
    outline: false,
  });
  lid.group.position.set(0, 0.072, -0.076);
  lid.group.rotation.x = Math.PI * 0.42;
  group.add(lid.group);

  group.rotation.set(0.35, 0, 0);
  return group;
}

// ============================================================================
// 7. EXPANDED CATALOG BUILDERS (11 ADDITIONAL COMPOSITE INTERACTIVE PROPS)
// ============================================================================

function createBobaTeaProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_boba_tea';

  const bodyX = -0.056;
  const baseY = -0.06;

  // Creamy milk-tea fill
  const milkTea = createToonMesh(new THREE.CylinderGeometry(0.058, 0.044, 0.145, 16), {
    color: '#e6c39c',
    qualityTier: tier,
    name: 'boba_tea_fill',
  });
  milkTea.group.position.set(bodyX, baseY + 0.078, 0);
  group.add(milkTea.group);

  // Dark tapioca pearls clustered at the bottom rim
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const pearl = createToonMesh(new THREE.SphereGeometry(0.011, 8, 6), {
      color: '#2b1b12',
      qualityTier: tier,
      outline: false,
    });
    pearl.group.position.set(
      bodyX + Math.cos(ang) * 0.032,
      baseY + 0.020,
      Math.sin(ang) * 0.032
    );
    group.add(pearl.group);
  }

  // Dynamic liquid surface (`tea_liquid`)
  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.057, 16),
    new THREE.MeshBasicMaterial({ color: '#f3d8b6', side: THREE.DoubleSide })
  );
  liquid.name = 'tea_liquid';
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.set(bodyX, baseY + 0.152, 0);
  liquid.userData.baseY = baseY + 0.048;
  liquid.userData.fullY = baseY + 0.152;
  group.add(liquid);

  // Heat-sealed flat rim & thick boba straw
  const rim = createToonMesh(new THREE.TorusGeometry(0.060, 0.006, 8, 16), {
    color: '#f8fafc',
    qualityTier: tier,
    outline: false,
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(bodyX, baseY + 0.156, 0);
  group.add(rim.group);

  const straw = createToonMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 10), {
    color: '#ea580c',
    qualityTier: tier,
    outline: false,
    name: 'boba_straw',
  });
  straw.group.position.set(bodyX + 0.010, baseY + 0.21, 0.006);
  straw.group.rotation.z = -0.16;
  group.add(straw.group);

  return group;
}

function createCeramicTeapotProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_ceramic_teapot';

  const body = createToonMesh(new THREE.SphereGeometry(0.105, 16, 12), {
    color: '#8c3f2b',
    qualityTier: tier,
    name: 'teapot_body',
  });
  body.group.scale.set(1.05, 0.82, 1.05);
  body.group.position.set(-0.08, 0.0, 0);
  group.add(body.group);

  const lid = createToonMesh(new THREE.CylinderGeometry(0.046, 0.056, 0.024, 14), {
    color: '#733120',
    qualityTier: tier,
    outline: false,
  });
  lid.group.position.set(-0.08, 0.086, 0);
  group.add(lid.group);

  const knob = createToonMesh(new THREE.SphereGeometry(0.018, 10, 8), {
    color: '#d4a24a',
    qualityTier: tier,
    outline: false,
  });
  knob.group.position.set(-0.08, 0.108, 0);
  group.add(knob.group);

  // Curved spout & rear D-handle
  const spout = createToonMesh(new THREE.CylinderGeometry(0.014, 0.026, 0.11, 10), {
    color: '#8c3f2b',
    qualityTier: tier,
    outline: false,
  });
  spout.group.position.set(-0.20, 0.03, 0);
  spout.group.rotation.z = 0.85;
  group.add(spout.group);

  const handle = createToonMesh(new THREE.TorusGeometry(0.054, 0.014, 8, 14, Math.PI * 1.15), {
    color: '#733120',
    qualityTier: tier,
    outline: false,
  });
  handle.group.rotation.z = -Math.PI * 0.57;
  handle.group.position.set(0.015, 0.005, 0);
  group.add(handle.group);

  return group;
}

function createRiceBowlChopsticksProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_rice_bowl_chopsticks';

  const bowlPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.052, 0),
    new THREE.Vector2(0.095, 0.045),
    new THREE.Vector2(0.115, 0.095),
    new THREE.Vector2(0.105, 0.102),
  ];
  const bowl = createToonMesh(new THREE.LatheGeometry(bowlPts, 18), {
    color: '#f5f2eb',
    qualityTier: tier,
    name: 'rice_bowl',
  });
  bowl.group.position.set(0, -0.045, 0);
  group.add(bowl.group);

  // Cobalt blue ceramic decorative stripe
  const stripe = createToonMesh(new THREE.TorusGeometry(0.112, 0.006, 8, 18), {
    color: '#2563eb',
    qualityTier: tier,
    outline: false,
  });
  stripe.group.rotation.x = Math.PI / 2;
  stripe.group.position.set(0, 0.048, 0);
  group.add(stripe.group);

  // Steaming mound of white rice
  const rice = createToonMesh(new THREE.SphereGeometry(0.098, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), {
    color: '#fefce8',
    qualityTier: tier,
    outline: false,
  });
  rice.group.scale.set(1.0, 0.52, 1.0);
  rice.group.position.set(0, 0.040, 0);
  group.add(rice.group);

  // Bamboo chopsticks resting across rim
  for (const dz of [-0.012, 0.012]) {
    const stick = createToonMesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.28, 8), {
      color: '#b48347',
      qualityTier: tier,
      outline: false,
    });
    stick.group.rotation.z = Math.PI / 2 + 0.08;
    stick.group.rotation.y = dz * 5.0;
    stick.group.position.set(0.02, 0.068, dz);
    group.add(stick.group);
  }

  return group;
}

function createBarStoolProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_bar_stool';

  // Cushioned dark leather round top at y = 0.45m
  const cushion = createToonMesh(new THREE.CylinderGeometry(0.20, 0.19, 0.06, 18), {
    color: '#5c2c1d',
    qualityTier: tier,
    name: 'bar_stool_cushion',
  });
  cushion.group.position.set(0, 0.42, 0);
  group.add(cushion.group);

  const rim = createToonMesh(new THREE.TorusGeometry(0.198, 0.010, 8, 18), {
    color: '#d4a24a',
    qualityTier: tier,
    outline: false,
  });
  rim.group.rotation.x = Math.PI / 2;
  rim.group.position.set(0, 0.395, 0);
  group.add(rim.group);

  // 4 slender steel legs + footrest ring
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const leg = createToonMesh(new THREE.CylinderGeometry(0.016, 0.014, 0.40, 8), {
      color: '#27272a',
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(Math.cos(ang) * 0.135, 0.20, Math.sin(ang) * 0.135);
    leg.group.rotation.z = -Math.cos(ang) * 0.07;
    leg.group.rotation.x = Math.sin(ang) * 0.07;
    group.add(leg.group);
  }

  const footrest = createToonMesh(new THREE.TorusGeometry(0.155, 0.011, 8, 18), {
    color: '#71717a',
    qualityTier: tier,
    outline: false,
  });
  footrest.group.rotation.x = Math.PI / 2;
  footrest.group.position.set(0, 0.15, 0);
  group.add(footrest.group);

  return group;
}

function createBambooChairProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_bamboo_chair';

  const seatY = 0.35;
  // Woven bamboo slat seat
  for (const sz of [-0.14, -0.05, 0.04, 0.13]) {
    const slat = createToonMesh(new THREE.BoxGeometry(0.42, 0.032, 0.072), {
      color: '#c29b57',
      qualityTier: tier,
      name: 'bamboo_seat_slat',
    });
    slat.group.position.set(0, seatY, sz);
    group.add(slat.group);
  }

  // Round bamboo legs & rear backrest poles
  for (const [lx, lz] of [
    [-0.18, 0.16],
    [0.18, 0.16],
  ] as const) {
    const leg = createToonMesh(new THREE.CylinderGeometry(0.022, 0.020, seatY, 10), {
      color: '#9c7838',
      qualityTier: tier,
      outline: false,
    });
    leg.group.position.set(lx, seatY * 0.5, lz);
    group.add(leg.group);
  }

  for (const lx of [-0.18, 0.18]) {
    const post = createToonMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.80, 10), {
      color: '#9c7838',
      qualityTier: tier,
      outline: false,
    });
    post.group.position.set(lx, 0.40, -0.17);
    group.add(post.group);
  }

  for (const by of [0.54, 0.72]) {
    const rail = createToonMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 10), {
      color: '#b08b46',
      qualityTier: tier,
      outline: false,
    });
    rail.group.rotation.z = Math.PI / 2;
    rail.group.position.set(0, by, -0.17);
    group.add(rail.group);
  }

  return group;
}

function createRockingChairProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_rocking_chair';

  const seatY = 0.38;
  // Curved wooden rocker runners flush at y = 0
  for (const lx of [-0.21, 0.21]) {
    const runner = createToonMesh(new THREE.BoxGeometry(0.036, 0.038, 0.76), {
      color: '#4e2e18',
      qualityTier: tier,
      name: 'rocker_runner',
    });
    runner.group.position.set(lx, 0.019, 0.0);
    group.add(runner.group);

    const legF = createToonMesh(new THREE.CylinderGeometry(0.020, 0.020, seatY - 0.02, 8), {
      color: '#6b3f20',
      qualityTier: tier,
      outline: false,
    });
    legF.group.position.set(lx, seatY * 0.5, 0.18);
    group.add(legF.group);

    const postB = createToonMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.90, 8), {
      color: '#6b3f20',
      qualityTier: tier,
      outline: false,
    });
    postB.group.position.set(lx, 0.46, -0.20);
    postB.group.rotation.x = -0.10;
    group.add(postB.group);

    const armrest = createToonMesh(new THREE.BoxGeometry(0.05, 0.03, 0.44), {
      color: '#7c4b27',
      qualityTier: tier,
      outline: false,
    });
    armrest.group.position.set(lx, 0.56, 0.0);
    group.add(armrest.group);
  }

  const seat = createToonMesh(new THREE.BoxGeometry(0.46, 0.055, 0.44), {
    color: '#8f5830',
    qualityTier: tier,
    name: 'rocker_seat',
  });
  seat.group.position.set(0, seatY, 0);
  group.add(seat.group);

  for (const by of [0.60, 0.78]) {
    const rail = createToonMesh(new THREE.BoxGeometry(0.42, 0.065, 0.03), {
      color: '#7c4b27',
      qualityTier: tier,
      outline: false,
    });
    rail.group.position.set(0, by, -0.22);
    rail.group.rotation.x = -0.10;
    group.add(rail.group);
  }

  return group;
}

function createNewspaperFoldedProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_newspaper_folded';

  const crease = createToonMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 8), {
    color: '#d6d0c0',
    qualityTier: tier,
    outline: false,
    name: 'news_spine',
  });
  group.add(crease.group);

  for (const side of [-1, 1] as const) {
    const wing = new THREE.Group();
    wing.rotation.y = -side * 0.24;

    const sheet = createToonMesh(new THREE.BoxGeometry(0.22, 0.30, 0.008), {
      color: '#ebe6d8',
      qualityTier: tier,
      name: side < 0 ? 'news_page_l' : 'news_page_r',
    });
    sheet.group.position.set(side * 0.11, 0, 0);
    wing.add(sheet.group);

    // Masthead banner + headline + text columns
    const mast = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.026, 0.003),
      new THREE.MeshBasicMaterial({ color: '#1e293b' })
    );
    mast.position.set(side * 0.11, 0.105, 0.006);
    wing.add(mast);

    for (const ty of [0.05, 0.0, -0.05, -0.095]) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.012, 0.002),
        new THREE.MeshBasicMaterial({ color: '#64748b' })
      );
      col.position.set(side * 0.11, ty, 0.006);
      wing.add(col);
    }

    group.add(wing);
  }

  group.rotation.set(-0.20, 0, 0);
  return group;
}

function createLaptopOpenProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_laptop_open';

  // Aluminum keyboard deck
  const base = createToonMesh(new THREE.BoxGeometry(0.32, 0.016, 0.22), {
    color: '#94a3b8',
    qualityTier: tier,
    name: 'laptop_base',
  });
  base.group.position.set(0, -0.04, 0.02);
  group.add(base.group);

  const keys = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.004, 0.12),
    new THREE.MeshBasicMaterial({ color: '#1e293b' })
  );
  keys.position.set(0, -0.030, 0.0);
  group.add(keys);

  // Hinged display lid & glowing UI panel
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, -0.032, -0.088);
  lidGroup.rotation.x = -0.26;

  const lid = createToonMesh(new THREE.BoxGeometry(0.32, 0.21, 0.012), {
    color: '#64748b',
    qualityTier: tier,
    name: 'laptop_lid',
  });
  lid.group.position.set(0, 0.105, 0);
  lidGroup.add(lid.group);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.29, 0.18),
    new THREE.MeshBasicMaterial({ color: '#0f172a' })
  );
  screen.position.set(0, 0.105, 0.007);
  lidGroup.add(screen);

  const chart = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.10),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  chart.position.set(0, 0.11, 0.0085);
  lidGroup.add(chart);

  group.add(lidGroup);
  return group;
}

function createCameraVintageProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_camera_vintage';

  const body = createToonMesh(new THREE.BoxGeometry(0.18, 0.11, 0.068), {
    color: '#1e293b',
    qualityTier: tier,
    name: 'camera_body',
  });
  group.add(body.group);

  const topPlate = createToonMesh(new THREE.BoxGeometry(0.182, 0.032, 0.070), {
    color: '#cbd5e1',
    qualityTier: tier,
    outline: false,
  });
  topPlate.group.position.set(0, 0.044, 0);
  group.add(topPlate.group);

  const prism = createToonMesh(new THREE.BoxGeometry(0.062, 0.034, 0.056), {
    color: '#cbd5e1',
    qualityTier: tier,
    outline: false,
  });
  prism.group.position.set(0, 0.072, 0);
  group.add(prism.group);

  const lensBarrel = createToonMesh(new THREE.CylinderGeometry(0.042, 0.046, 0.065, 16), {
    color: '#334155',
    qualityTier: tier,
    name: 'camera_lens',
  });
  lensBarrel.group.rotation.x = Math.PI / 2;
  lensBarrel.group.position.set(0, -0.004, 0.056);
  group.add(lensBarrel.group);

  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.034, 16),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  glass.position.set(0, -0.004, 0.090);
  group.add(glass);

  return group;
}

function createUmbrellaFoldedProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_umbrella_folded';

  // Folded fabric canopy shaft
  const canopy = createToonMesh(new THREE.ConeGeometry(0.046, 0.56, 10), {
    color: '#991b1b',
    qualityTier: tier,
    name: 'umbrella_canopy',
  });
  canopy.group.rotation.x = Math.PI;
  canopy.group.position.set(0, -0.26, 0);
  group.add(canopy.group);

  // Brass tie band & tip ferrule
  const strap = createToonMesh(new THREE.TorusGeometry(0.036, 0.007, 6, 12), {
    color: '#eab308',
    qualityTier: tier,
    outline: false,
  });
  strap.group.rotation.x = Math.PI / 2;
  strap.group.position.set(0, -0.18, 0);
  group.add(strap.group);

  // Wooden shaft & curved J-hook handle
  const shaft = createToonMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), {
    color: '#5c3418',
    qualityTier: tier,
    outline: false,
  });
  shaft.group.position.set(0, 0.08, 0);
  group.add(shaft.group);

  const hook = createToonMesh(new THREE.TorusGeometry(0.038, 0.012, 8, 12, Math.PI), {
    color: '#5c3418',
    qualityTier: tier,
    outline: false,
  });
  hook.group.position.set(0.038, 0.155, 0);
  group.add(hook.group);

  group.rotation.x = 0.25;
  return group;
}

function createAcousticGuitarProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_acoustic_guitar';

  // Lower & upper wooden acoustic body bouts
  const lowerBout = createToonMesh(new THREE.CylinderGeometry(0.145, 0.145, 0.068, 16), {
    color: '#c6833e',
    qualityTier: tier,
    name: 'guitar_body_lower',
  });
  lowerBout.group.rotation.x = Math.PI / 2;
  lowerBout.group.position.set(0, -0.18, 0);
  group.add(lowerBout.group);

  const upperBout = createToonMesh(new THREE.CylinderGeometry(0.112, 0.112, 0.068, 16), {
    color: '#c6833e',
    qualityTier: tier,
    name: 'guitar_body_upper',
  });
  upperBout.group.rotation.x = Math.PI / 2;
  upperBout.group.position.set(0, -0.02, 0);
  group.add(upperBout.group);

  // Soundhole & dark rosewood bridge
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(0.044, 16),
    new THREE.MeshBasicMaterial({ color: '#27170d' })
  );
  hole.position.set(0, -0.06, 0.036);
  group.add(hole);

  const bridge = createToonMesh(new THREE.BoxGeometry(0.095, 0.022, 0.012), {
    color: '#3f2312',
    qualityTier: tier,
    outline: false,
  });
  bridge.group.position.set(0, -0.18, 0.036);
  group.add(bridge.group);

  // Fretboard neck & headstock
  const neck = createToonMesh(new THREE.BoxGeometry(0.046, 0.34, 0.024), {
    color: '#4a2b17',
    qualityTier: tier,
    name: 'guitar_neck',
  });
  neck.group.position.set(0, 0.22, 0.01);
  group.add(neck.group);

  const headstock = createToonMesh(new THREE.BoxGeometry(0.062, 0.095, 0.022), {
    color: '#3a2011',
    qualityTier: tier,
    outline: false,
  });
  headstock.group.position.set(0, 0.42, 0.01);
  group.add(headstock.group);

  group.rotation.set(-0.12, 0.18, -0.45);
  return group;
}

function createWoodenClubProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_wooden_club';

  // Tapered gnarled caveman club body (grip at y = 0, bulbous studded head upward)
  const shaft = createToonMesh(new THREE.CylinderGeometry(0.068, 0.024, 0.56, 10), {
    color: '#6b4226',
    qualityTier: tier,
    name: 'club_shaft',
  });
  shaft.group.position.set(0, 0.24, 0);
  group.add(shaft.group);

  // Leather grip wrap near hand origin
  const grip = createToonMesh(new THREE.CylinderGeometry(0.031, 0.029, 0.14, 10), {
    color: '#3f2614',
    qualityTier: tier,
    outline: false,
  });
  grip.group.position.set(0, 0.01, 0);
  group.add(grip.group);

  // Heavy knotted cap at the top
  const cap = createToonMesh(new THREE.SphereGeometry(0.072, 10, 8), {
    color: '#5a351d',
    qualityTier: tier,
    name: 'club_head',
  });
  cap.group.position.set(0, 0.51, 0);
  cap.group.scale.set(1.05, 0.9, 1.05);
  group.add(cap.group);

  // Prehistoric bone / stone spikes around the head
  const spikeCoords: Array<[number, number, number, number, number, number]> = [
    [0.068, 0.46, 0, 0, 0, -Math.PI / 2],
    [-0.068, 0.42, 0.02, 0, 0, Math.PI / 2],
    [0, 0.48, 0.068, Math.PI / 2, 0, 0],
    [0.02, 0.39, -0.066, -Math.PI / 2, 0, 0],
    [0.048, 0.54, 0.048, 0.55, 0, -0.55],
  ];
  for (const [x, y, z, rx, ry, rz] of spikeCoords) {
    const spike = createToonMesh(new THREE.ConeGeometry(0.016, 0.055, 6), {
      color: '#f4ebd0',
      qualityTier: tier,
      outline: false,
    });
    spike.group.position.set(x, y, z);
    spike.group.rotation.set(rx, ry, rz);
    group.add(spike.group);
  }

  group.rotation.set(0.25, 0, -0.15);
  return group;
}

function createStoneSpearProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_stone_spear';

  // Long rustic hardwood pole (hand grip at y = 0)
  const pole = createToonMesh(new THREE.CylinderGeometry(0.018, 0.021, 1.38, 10), {
    color: '#6b4226',
    qualityTier: tier,
    name: 'spear_pole',
  });
  pole.group.position.set(0, 0.14, 0);
  group.add(pole.group);

  // Rawhide cord lashing below the flint head
  const lash = createToonMesh(new THREE.CylinderGeometry(0.027, 0.025, 0.09, 10), {
    color: '#a16207',
    qualityTier: tier,
    outline: false,
  });
  lash.group.position.set(0, 0.80, 0);
  group.add(lash.group);

  // Chipped flint spearhead
  const blade = createToonMesh(new THREE.ConeGeometry(0.052, 0.22, 4), {
    color: '#cbd5e1',
    qualityTier: tier,
    name: 'spear_blade',
  });
  blade.group.position.set(0, 0.94, 0);
  blade.group.scale.set(1.0, 1.0, 0.42);
  group.add(blade.group);

  // Red tribal feather tuft tied below spearhead
  const feather = createToonMesh(new THREE.ConeGeometry(0.022, 0.11, 5), {
    color: '#dc2626',
    qualityTier: tier,
    outline: false,
  });
  feather.group.position.set(0.036, 0.73, 0);
  feather.group.rotation.z = 2.45;
  group.add(feather.group);

  group.rotation.set(0.18, 0, -0.08);
  return group;
}


