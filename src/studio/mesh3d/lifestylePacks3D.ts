import * as THREE from 'three';
import {
  addCurvedTube,
  addExpressiveEyes,
  addMesh,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Bespoke multi-part procedural 3D models for 5 Rich Storytelling & Lifestyle Theme Packs (40 assets):
 *  - Vietnamese Food & Dining (8): food_pho_bowl, food_banh_mi_cart, food_coffee_phin,
 *      food_hotpot_table, food_birthday_cake, food_bubble_tea, food_fruit_tray, food_bbq_grill
 *  - Sports, Music & Entertainment (8): sport_soccer_goal, sport_basketball_hoop, sport_dumbbell_rack,
 *      sport_trophy_gold, music_acoustic_guitar, music_grand_piano, music_drum_kit, music_dj_deck
 *  - Fairy Tales, Mythology & Tet Festival (8): myth_dragon_statue, myth_magic_wand, myth_treasure_chest,
 *      myth_peach_blossom, myth_tet_lantern_arch, myth_sword_stone, myth_flying_carpet, myth_potion_cauldron
 *  - Medical, Education & Professions (8): med_hospital_bed, med_first_aid_kit, med_heart_monitor,
 *      edu_chalkboard_stand, edu_graduation_cap, edu_bookshelf_tower, work_construction_crane, work_camera_cinema
 *  - Nature, Camping & Green Energy (8): nat_camping_tent, nat_waterfall_rock, nat_wind_turbine,
 *      nat_solar_panel_rig, nat_rainbow_cloud, nat_cactus_desert, nat_cherry_blossom, nat_beehive_tree
 */
export function buildLifestylePackAsset3D(
  shape: string,
  ctx: BuildContext3D
): CategoryBuildMetrics | null {
  const {
    mats,
    parts,
    bodyGroup,
    shadowMesh,
    primaryHex,
    secondaryHex,
    accentHex,
    makeMat,
    makeCanvasTexture,
  } = ctx;

  // =========================================================================
  // PACK 1: ẨM THỰC & QUÁN ĂN VIỆT (8 ASSETS)
  // =========================================================================

  if (shape === 'food_pho_bowl') {
    shadowMesh.scale.set(0.95, 0.95, 1);
    const ceramicMat = makeMat(primaryHex, { roughness: 0.25, metalness: 0.05 });
    const blueTrimMat = makeMat(secondaryHex, { roughness: 0.3, metalness: 0.08 });
    const brothMat = makeMat('#d97706', { roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.92 });
    const noodleMat = makeMat('#fef9c3', { roughness: 0.72 });
    const beefMat = makeMat('#7c2d12', { roughness: 0.65 });
    const herbMat = makeMat('#22c55e', { roughness: 0.7 });

    // Foot ring & flared ceramic bowl
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.15, 0.05, 20), ceramicMat, [0, 0.025, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.28, 0.14, 0.19, 24), ceramicMat, [0, 0.14, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.28, 0.016, 8, 24), blueTrimMat, [0, 0.235, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.23, 0.01, 8, 24), blueTrimMat, [0, 0.17, 0], [Math.PI / 2, 0, 0]);
    // Broth surface
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.26, 0.26, 0.02, 22), brothMat, [0, 0.21, 0]);
    // Pho noodles & beef slices & scallions
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.TorusGeometry(0.08, 0.015, 6, 12), noodleMat, [Math.cos(a) * 0.06, 0.225, Math.sin(a) * 0.06], [Math.PI / 2 + 0.15, a, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.09, 0.016, 0.06), beefMat, [Math.cos(a + 0.5) * 0.11, 0.23, Math.sin(a + 0.5) * 0.11], [0.05, a, 0.06]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 7, 6), herbMat, [Math.cos(a + 1.1) * 0.14, 0.232, Math.sin(a + 1.1) * 0.14]);
    }
    // Pair of wooden chopsticks resting across rim
    for (const off of [-0.028, 0.028]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.006, 0.01, 0.48, 8), mats.wood, [0.04, 0.26, off], [0, 0.12, Math.PI / 2]);
    }
    parts.groundedIdle = true;
    // Rising animated steam puffs (continuous curling rise above hot pho broth)
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const puffMat = makeMat('#f8fafc', {
        roughness: 0.92,
        transparent: true,
        opacity: 0.44,
      });
      const puff = addMesh(
        bodyGroup,
        new THREE.SphereGeometry(0.036 + (s % 2) * 0.01, 8, 6),
        puffMat,
        [Math.cos(a) * 0.055, 0.27, Math.sin(a) * 0.055]
      );
      puff.castShadow = false;
      puff.userData = {
        baseX: Math.cos(a) * 0.055,
        baseY: 0.27,
        baseZ: Math.sin(a) * 0.055,
        riseH: 0.34,
        driftR: 0.045,
        phase: s / 5,
        baseScale: 0.9,
        baseOpacity: 0.44,
      };
      parts.smokePlumes.push(puff);
    }

    return { interactHeight: 0.26, handHoldScale: 0.65, handHoldOffset: [0, 0.04, 0.06] };
  }

  if (shape === 'food_banh_mi_cart') {
    shadowMesh.scale.set(1.9, 1.35, 1);
    const bodyMat = makeMat(primaryHex, { roughness: 0.42, metalness: 0.22 });
    const trimMat = makeMat(accentHex, { roughness: 0.35, metalness: 0.25 });
    const glassMat = makeMat('#bae6fd', { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.42 });
    const breadMat = makeMat('#d97706', { roughness: 0.78 });
    const signTex = makeCanvasTexture(256, 96, (c, w, h) => {
      c.fillStyle = '#dc2626';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#fde047';
      c.lineWidth = 6;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#fef08a';
      c.font = '900 32px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('BÁNH MÌ', w / 2, h * 0.42);
      c.fillStyle = '#ffffff';
      c.font = '700 18px sans-serif';
      c.fillText('NÓNG GIÒN 20K', w / 2, h * 0.76);
    });
    const signMat = makeMat('#ffffff', { roughness: 0.35, map: signTex, emissive: '#f59e0b', emissiveIntensity: 0.2 });

    // Wheels
    for (const wx of [-0.46, 0.46]) {
      for (const wz of [-0.26, 0.26]) {
        const wheel = new THREE.Group();
        wheel.position.set(wx, 0.14, wz);
        addMesh(wheel, new THREE.CylinderGeometry(0.14, 0.14, 0.05, 14), mats.dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
        addMesh(wheel, new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), mats.metal, [0, 0, 0], [Math.PI / 2, 0, 0]);
        bodyGroup.add(wheel);
        parts.wheels.push(wheel);
      }
    }
    // Lower cart cabinet + push handle
    addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.66, 0.62), bodyMat, [0, 0.52, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.22, 0.06, 0.66), mats.metal, [0, 0.87, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), mats.metal, [-0.68, 0.84, 0], [Math.PI / 2, 0, 0]);
    // Glass display case + baguettes inside
    addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.48, 0.52), glassMat, [0, 1.14, 0]);
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.25, 0.25]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8), mats.metal, [sx, 1.32, sz]);
      }
    }
    for (let b = -2; b <= 2; b++) {
      addMesh(bodyGroup, new THREE.CapsuleGeometry(0.048, 0.18, 5, 8), breadMat, [b * 0.18, 0.98, 0.04], [0, 0.2, Math.PI / 2]);
    }
    // Awning roof + illuminated Bánh Mì sign
    addMesh(bodyGroup, new THREE.BoxGeometry(1.32, 0.08, 0.78), trimMat, [0, 1.78, 0], [0.1, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.12, 0.28, 0.08), signMat, [0, 1.56, 0.29]);

    return { interactHeight: 0.95, handHoldScale: 0.28 };
  }

  if (shape === 'food_coffee_phin') {
    shadowMesh.scale.set(0.85, 0.85, 1);
    const glassMat = makeMat('#e0f2fe', { roughness: 0.08, metalness: 0.08, transparent: true, opacity: 0.46 });
    const milkMat = makeMat('#fef3c7', { roughness: 0.35 });
    const coffeeMat = makeMat('#3b1c0a', { roughness: 0.18 });
    const chromeMat = makeMat('#cbd5e1', { roughness: 0.2, metalness: 0.85 });

    // Saucer plate & spoon
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.16, 0.026, 20), mats.white, [0, 0.013, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.01, 0.024), chromeMat, [0.1, 0.032, 0.09], [0, 0.45, 0]);
    // Glass cup + condensed milk bottom + dark coffee layer + ice cubes
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.11, 0.09, 0.28, 18), glassMat, [0, 0.17, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.092, 0.084, 0.075, 16), milkMat, [0, 0.072, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.102, 0.092, 0.13, 16), coffeeMat, [0, 0.17, 0]);
    // Aluminum Vietnamese phin filter perched on rim
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.14, 0.014, 20), chromeMat, [0, 0.315, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.105, 0.092, 0.14, 18), chromeMat, [0, 0.39, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.115, 0.115, 0.018, 18), chromeMat, [0, 0.468, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 10, 8), chromeMat, [0, 0.495, 0]);
    // Phin side handle
    addMesh(bodyGroup, new THREE.TorusGeometry(0.042, 0.008, 6, 14, Math.PI), chromeMat, [0.105, 0.39, 0], [0, 0, -Math.PI / 2]);

    return { interactHeight: 0.35, handHoldScale: 0.62, handHoldOffset: [0, 0.04, 0.05] };
  }

  if (shape === 'food_hotpot_table') {
    shadowMesh.scale.set(1.35, 1.35, 1);
    const stoveMat = makeMat(secondaryHex, { roughness: 0.45, metalness: 0.4 });
    const potMat = makeMat('#cbd5e1', { roughness: 0.22, metalness: 0.8 });
    const spicyMat = makeMat('#dc2626', { roughness: 0.2, emissive: '#7f1d1d', emissiveIntensity: 0.2 });
    const mildMat = makeMat('#fef08a', { roughness: 0.22 });
    const fireMat = makeMat('#38bdf8', { roughness: 0.2, emissive: '#38bdf8', emissiveIntensity: 0.9 });
    const vegMat = makeMat('#22c55e', { roughness: 0.72 });

    // Portable gas stove base + burner grate + glowing blue flame + knob
    addMesh(bodyGroup, new THREE.BoxGeometry(0.62, 0.14, 0.52), stoveMat, [0, 0.07, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), mats.dark, [0, 0.155, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.13, 0.016, 8, 18), fireMat, [0, 0.165, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.032, 0.035, 12), mats.accent, [0.22, 0.07, 0.27], [Math.PI / 2, 0, 0]);
    // Dual-flavor stainless steel pot + side handles
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.28, 0.25, 0.17, 22), potMat, [0, 0.255, 0]);
    for (const sx of [-0.3, 0.3]) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.045, 0.012, 6, 12), potMat, [sx, 0.29, 0], [0, Math.PI / 2, 0]);
    }
    // Two-compartment soup (spicy red + mild golden) + center divider
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.255, 0.255, 0.02, 20, 1, false, 0, Math.PI), spicyMat, [0, 0.325, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.255, 0.255, 0.02, 20, 1, false, Math.PI, Math.PI), mildMat, [0, 0.325, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.02, 0.05, 0.5), potMat, [0, 0.32, 0]);
    parts.groundedIdle = true;
    // Animated blue gas burner flame tips around ring
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2;
      const fx = Math.cos(a) * 0.135;
      const fz = Math.sin(a) * 0.135;
      const tip = addMesh(
        bodyGroup,
        new THREE.ConeGeometry(0.018, 0.042, 6),
        fireMat,
        [fx, 0.176, fz]
      );
      tip.castShadow = false;
      tip.userData = { baseX: fx, baseY: 0.176, baseZ: fz, phase: f * 1.05, flickerSpeed: 11 };
      parts.fireFlames.push(tip);
    }
    // Floating toppings (shrimp/veg/mushrooms) + continuous rising steam puffs
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.SphereGeometry(0.034, 8, 6), i % 2 === 0 ? vegMat : mats.primary, [Math.cos(a) * 0.12, 0.345, Math.sin(a) * 0.12]);
    }
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const puffMat = makeMat('#ffffff', { roughness: 0.9, transparent: true, opacity: 0.42 });
      const puff = addMesh(
        bodyGroup,
        new THREE.SphereGeometry(0.042 + (s % 2) * 0.012, 8, 6),
        puffMat,
        [Math.cos(a) * 0.09, 0.37, Math.sin(a) * 0.09]
      );
      puff.castShadow = false;
      puff.userData = {
        baseX: Math.cos(a) * 0.09,
        baseY: 0.37,
        baseZ: Math.sin(a) * 0.09,
        riseH: 0.44,
        driftR: 0.055,
        phase: s / 6,
        baseScale: 0.95,
        baseOpacity: 0.42,
      };
      parts.smokePlumes.push(puff);
    }

    return { interactHeight: 0.36, handHoldScale: 0.45 };
  }

  if (shape === 'food_birthday_cake') {
    shadowMesh.scale.set(1.05, 1.05, 1);
    const cakeMat = makeMat(primaryHex, { roughness: 0.68 });
    const icingMat = makeMat('#fff1f2', { roughness: 0.45 });
    const berryMat = makeMat('#e11d48', { roughness: 0.35 });
    const flameMat = makeMat('#fde047', { roughness: 0.15, emissive: '#f97316', emissiveIntensity: 1.1 });

    // Wooden cake stand
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.12, 0.16, 0.1, 16), mats.wood, [0, 0.05, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.32, 0.3, 0.03, 22), mats.wood, [0, 0.115, 0]);
    // Bottom & top cake tiers
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.26, 0.26, 0.18, 22), cakeMat, [0, 0.22, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.26, 0.022, 8, 22), icingMat, [0, 0.31, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.18, 0.15, 20), icingMat, [0, 0.385, 0]);
    // Strawberries around lower rim
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.ConeGeometry(0.026, 0.045, 8), berryMat, [Math.cos(a) * 0.22, 0.335, Math.sin(a) * 0.22]);
    }
    parts.groundedIdle = true;
    // 5 Glowing candles with individual flickering flames
    for (let c = 0; c < 5; c++) {
      const a = (c / 5) * Math.PI * 2;
      const r = c === 0 ? 0 : 0.095;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), c % 2 === 0 ? mats.accent : mats.secondary, [cx, 0.52, cz]);
      const candleFlame = addMesh(bodyGroup, new THREE.ConeGeometry(0.016, 0.044, 8), flameMat, [cx, 0.6, cz]);
      candleFlame.castShadow = false;
      candleFlame.userData = { baseX: cx, baseY: 0.6, baseZ: cz, phase: c * 1.37, flickerSpeed: 9.5 };
      parts.fireFlames.push(candleFlame);
    }

    return { interactHeight: 0.46, handHoldScale: 0.55, handHoldOffset: [0, 0.03, 0.06] };
  }

  if (shape === 'food_bubble_tea') {
    shadowMesh.scale.set(0.75, 0.75, 1);
    const cupMat = makeMat('#f8fafc', { roughness: 0.12, metalness: 0.06, transparent: true, opacity: 0.45 });
    const teaMat = makeMat(primaryHex, { roughness: 0.32 });
    const pearlMat = makeMat('#1c1917', { roughness: 0.18 });
    const lidMat = makeMat('#e2e8f0', { roughness: 0.14, transparent: true, opacity: 0.55 });

    // Outer clear cup + milk tea body
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.135, 0.095, 0.38, 20), cupMat, [0, 0.19, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.126, 0.088, 0.33, 20), teaMat, [0, 0.17, 0]);
    // Tapioca pearls clustered at bottom
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rad = i < 6 ? 0.065 : 0.03;
      addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 8, 6), pearlMat, [Math.cos(a) * rad, 0.038 + (i % 2) * 0.028, Math.sin(a) * rad]);
    }
    // Cream foam top + dome lid + rim + jumbo straw
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.128, 0.126, 0.045, 18), mats.white, [0, 0.355, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.138, 0.012, 8, 20), mats.accent, [0, 0.38, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.134, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidMat, [0, 0.38, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.58, 10), mats.secondary, [0.02, 0.34, 0], [0, 0, -0.1]);

    return { interactHeight: 0.36, handHoldScale: 0.58, handHoldOffset: [0, 0.04, 0.04] };
  }

  if (shape === 'food_fruit_tray') {
    shadowMesh.scale.set(1.2, 1.2, 1);
    const brassMat = makeMat('#d97706', { roughness: 0.25, metalness: 0.78 });
    const greenMat = makeMat('#22c55e', { roughness: 0.52 });
    const pomeloMat = makeMat('#84cc16', { roughness: 0.55 });
    const dragonMat = makeMat('#e11d48', { roughness: 0.45 });
    const mangoMat = makeMat('#facc15', { roughness: 0.42 });
    const orangeMat = makeMat('#f97316', { roughness: 0.48 });

    // Pedestal brass tray (mâm đồng ngũ quả)
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.15, 0.2, 0.12, 18), brassMat, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.36, 0.31, 0.04, 24), brassMat, [0, 0.14, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.355, 0.015, 8, 24), brassMat, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
    // Green banana hand arching at back
    for (let b = -2; b <= 2; b++) {
      addMesh(bodyGroup, new THREE.CapsuleGeometry(0.028, 0.16, 5, 8), greenMat, [b * 0.065, 0.24, -0.1], [0.55, b * 0.18, b * 0.12]);
    }
    // Center pomelo (bưởi)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.115, 16, 12), pomeloMat, [0, 0.29, -0.02]);
    // Dragon fruit, mangoes & tangerines
    addMesh(bodyGroup, new THREE.SphereGeometry(0.072, 12, 10), dragonMat, [-0.15, 0.23, 0.1], [0, 0, 0], [1, 1.2, 1]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.065, 12, 10), mangoMat, [0.15, 0.22, 0.1], [0, 0.3, 0.4], [1.25, 0.9, 0.85]);
    for (const tx of [-0.06, 0.06, 0.0]) {
      addMesh(bodyGroup, new THREE.SphereGeometry(0.044, 10, 8), orangeMat, [tx, 0.21 + (tx === 0 ? 0.06 : 0), 0.19]);
    }

    return { interactHeight: 0.32, handHoldScale: 0.52 };
  }

  if (shape === 'food_bbq_grill') {
    shadowMesh.scale.set(1.4, 1.15, 1);
    const bodyMat = makeMat(primaryHex, { roughness: 0.38, metalness: 0.65 });
    const coalMat = makeMat('#ef4444', { roughness: 0.7, emissive: '#f97316', emissiveIntensity: 0.95 });
    const meatMat = makeMat('#9a3412', { roughness: 0.52 });

    // 4 legs + 2 side wheels + lower wire shelf
    for (const lx of [-0.38, 0.38]) {
      for (const lz of [-0.22, 0.22]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 0.78, 8), mats.dark, [lx, 0.39, lz]);
      }
    }
    for (const wz of [-0.24, 0.24]) {
      const w = new THREE.Group();
      w.position.set(-0.42, 0.11, wz);
      addMesh(w, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), mats.dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.025, 0.44), mats.metal, [0, 0.24, 0]);
    // Firebox tub + open hinged lid + glowing coals
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.24, 0.52), bodyMat, [0, 0.86, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.18, 0.5), bodyMat, [0, 1.18, -0.28], [-1.05, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.06, 0.42), coalMat, [0, 0.94, 0]);
    // Chrome grill grate + meat skewers
    for (let i = -3; i <= 3; i++) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.008, 0.008, 0.46, 6), mats.metal, [i * 0.11, 0.99, 0], [Math.PI / 2, 0, 0]);
    }
    for (const sx of [-0.22, 0.0, 0.22]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.028, 0.26, 8), meatMat, [sx, 1.02, 0], [Math.PI / 2, 0, 0.1]);
    }

    return { interactHeight: 0.98, handHoldScale: 0.32 };
  }

  // =========================================================================
  // PACK 2: THỂ THAO, ÂM NHẠC & GIẢI TRÍ (8 ASSETS)
  // =========================================================================

  if (shape === 'sport_soccer_goal') {
    shadowMesh.scale.set(2.0, 1.2, 1);
    const postMat = makeMat('#f8fafc', { roughness: 0.28, metalness: 0.25 });
    const netMat = makeMat('#e2e8f0', { roughness: 0.85, transparent: true, opacity: 0.55 });
    const grassMat = makeMat('#16a34a', { roughness: 0.88 });

    // Turf strip
    addMesh(bodyGroup, new THREE.BoxGeometry(2.1, 0.04, 1.25), grassMat, [0, 0.02, 0]);
    // Goal posts + crossbar + rear frame
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 1.22, 12), postMat, [-0.9, 0.63, 0.2]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 1.22, 12), postMat, [0.9, 0.63, 0.2]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 1.88, 12), postMat, [0, 1.24, 0.2], [0, 0, Math.PI / 2]);
    for (const sx of [-0.9, 0.9]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8), postMat, [sx, 0.06, -0.14], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.025, 1.38, 8), postMat, [sx, 0.64, -0.14], [0.46, 0, 0]);
    }
    // Back & side net panels
    addMesh(bodyGroup, new THREE.BoxGeometry(1.78, 1.18, 0.02), netMat, [0, 0.62, -0.32], [0.22, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.02, 1.16, 0.56), netMat, [-0.89, 0.62, -0.08]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.02, 1.16, 0.56), netMat, [0.89, 0.62, -0.08]);
    // Soccer ball resting in front
    const ball = new THREE.Group();
    ball.position.set(0.18, 0.16, 0.44);
    addMesh(ball, new THREE.SphereGeometry(0.14, 16, 12), mats.white, [0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(ball, new THREE.DodecahedronGeometry(0.042, 0), mats.dark, [Math.cos(a) * 0.11, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.11]);
    }
    bodyGroup.add(ball);
    parts.rotors.push(ball);

    return { interactHeight: 0.7, handHoldScale: 0.25 };
  }

  if (shape === 'sport_basketball_hoop') {
    shadowMesh.scale.set(1.2, 1.2, 1);
    const poleMat = makeMat(secondaryHex, { roughness: 0.35, metalness: 0.68 });
    const boardMat = makeMat('#f8fafc', { roughness: 0.15, transparent: true, opacity: 0.82 });
    const rimMat = makeMat('#f97316', { roughness: 0.35, metalness: 0.45 });
    const netMat = makeMat('#ffffff', { roughness: 0.85, transparent: true, opacity: 0.72 });

    // Weighted base + upright pole + top arm
    addMesh(bodyGroup, new THREE.BoxGeometry(0.58, 0.18, 0.72), mats.dark, [0, 0.09, -0.1]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.068, 1.92, 12), poleMat, [0, 1.04, -0.18]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.09, 0.09, 0.42), poleMat, [0, 1.88, 0.0]);
    // Backboard with red target square
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.62, 0.04), boardMat, [0, 1.94, 0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.04, 0.055), rimMat, [0, 2.24, 0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.04, 0.055), rimMat, [0, 1.64, 0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.24, 0.05), rimMat, [0, 1.84, 0.23]);
    // Orange rim + net cone
    addMesh(bodyGroup, new THREE.TorusGeometry(0.18, 0.02, 8, 20), rimMat, [0, 1.72, 0.42], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.17, 0.1, 0.28, 12, 1, true), netMat, [0, 1.57, 0.42]);
    // Basketball on base
    addMesh(bodyGroup, new THREE.SphereGeometry(0.135, 16, 12), rimMat, [0.22, 0.31, 0.16]);

    return { interactHeight: 1.5, handHoldScale: 0.24 };
  }

  if (shape === 'sport_dumbbell_rack') {
    shadowMesh.scale.set(1.25, 1.0, 1);
    const frameMat = makeMat(secondaryHex, { roughness: 0.35, metalness: 0.72 });
    const plateMat = makeMat(primaryHex, { roughness: 0.48, metalness: 0.45 });
    const chromeMat = makeMat('#e2e8f0', { roughness: 0.18, metalness: 0.88 });

    // A-frame steel rack
    for (const sx of [-0.34, 0.34]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.06, 0.56), frameMat, [sx, 0.03, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.92, 0.08), frameMat, [sx, 0.48, -0.06], [0.12, 0, 0]);
    }
    // 3 shelves holding pairs of hex dumbbells
    const levels = [0.28, 0.56, 0.84];
    levels.forEach((ly, idx) => {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.04, 0.22), frameMat, [0, ly, 0.04 - idx * 0.04]);
      const weightR = 0.085 - idx * 0.015;
      for (const dx of [-0.2, 0.2]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), chromeMat, [dx, ly + weightR + 0.01, 0.04 - idx * 0.04], [0, 0, Math.PI / 2]);
        for (const side of [-0.09, 0.09]) {
          addMesh(bodyGroup, new THREE.CylinderGeometry(weightR, weightR, 0.055, 6), plateMat, [dx + side, ly + weightR + 0.01, 0.04 - idx * 0.04], [0, 0, Math.PI / 2]);
        }
      }
    });
    // Rolled yoga mat beside rack
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.075, 0.075, 0.62, 14), mats.accent, [0.5, 0.31, 0]);

    return { interactHeight: 0.72, handHoldScale: 0.36 };
  }

  if (shape === 'sport_trophy_gold') {
    shadowMesh.scale.set(0.85, 0.85, 1);
    const goldMat = makeMat('#facc15', { roughness: 0.16, metalness: 0.92, emissive: '#ca8a04', emissiveIntensity: 0.16 });
    const baseMat = makeMat(secondaryHex, { roughness: 0.35, metalness: 0.15 });

    // Tiered wooden pedestal + engraved gold nameplate
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.12, 0.32), baseMat, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.08, 0.24), baseMat, [0, 0.16, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.22, 0.06, 0.02), goldMat, [0, 0.06, 0.165]);
    // Stem + flared trophy chalice + twin curved handles
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.085, 0.22, 16), goldMat, [0, 0.31, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.08, 0.32, 20), goldMat, [0, 0.56, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.18, 0.018, 8, 22), goldMat, [0, 0.72, 0], [Math.PI / 2, 0, 0]);
    for (const sx of [-1, 1]) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.11, 0.018, 8, 16, Math.PI), goldMat, [sx * 0.17, 0.58, 0], [0, 0, sx * -Math.PI / 2]);
    }
    // Floating golden star crest above cup
    const star = new THREE.Group();
    star.position.set(0, 0.86, 0);
    addMesh(star, new THREE.OctahedronGeometry(0.085, 0), goldMat, [0, 0, 0]);
    bodyGroup.add(star);
    parts.rotors.push(star);

    return { interactHeight: 0.55, handHoldScale: 0.55, handHoldOffset: [0, 0.05, 0.05] };
  }

  if (shape === 'music_acoustic_guitar') {
    shadowMesh.scale.set(0.95, 0.95, 1);
    const woodMat = makeMat(primaryHex, { roughness: 0.35, metalness: 0.06 });
    const neckMat = makeMat(secondaryHex, { roughness: 0.48 });

    // A-frame guitar stand
    for (const sx of [-0.18, 0.18]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.55, 8), mats.dark, [sx, 0.25, -0.06], [0.22, 0, sx * 0.3]);
    }
    // Acoustic figure-8 body (lower bout + upper bout) + soundhole + bridge
    const guitar = new THREE.Group();
    guitar.position.set(0, 0.14, 0.04);
    guitar.rotation.x = -0.12;
    addMesh(guitar, new THREE.CylinderGeometry(0.24, 0.24, 0.11, 20), woodMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);
    addMesh(guitar, new THREE.CylinderGeometry(0.18, 0.18, 0.11, 18), woodMat, [0, 0.52, 0], [Math.PI / 2, 0, 0]);
    addMesh(guitar, new THREE.CylinderGeometry(0.072, 0.072, 0.02, 16), mats.dark, [0, 0.44, 0.055], [Math.PI / 2, 0, 0]);
    addMesh(guitar, new THREE.BoxGeometry(0.16, 0.045, 0.028), neckMat, [0, 0.23, 0.06]);
    // Neck + fretboard + headstock + tuning pegs
    addMesh(guitar, new THREE.BoxGeometry(0.075, 0.56, 0.04), neckMat, [0, 0.94, 0.02]);
    addMesh(guitar, new THREE.BoxGeometry(0.11, 0.18, 0.035), woodMat, [0, 1.3, 0.01]);
    for (const py of [1.25, 1.31, 1.37]) {
      addMesh(guitar, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), mats.metal, [0, py, 0.01], [0, 0, Math.PI / 2]);
    }
    bodyGroup.add(guitar);
    parts.swayParts.push(guitar);

    return { interactHeight: 0.72, handHoldScale: 0.45, handHoldOffset: [0, 0.04, 0.04] };
  }

  if (shape === 'music_grand_piano') {
    shadowMesh.scale.set(1.85, 1.65, 1);
    const lacquerMat = makeMat(primaryHex, { roughness: 0.14, metalness: 0.32 });
    const brassMat = makeMat('#facc15', { roughness: 0.22, metalness: 0.85 });

    // 3 sculpted legs + pedal lyre
    for (const [lx, lz] of [[-0.58, 0.36], [0.58, 0.36], [0, -0.52]]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.032, 0.68, 10), lacquerMat, [lx, 0.34, lz]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.58, 0.06), lacquerMat, [0, 0.32, 0.1]);
    for (const px of [-0.06, 0, 0.06]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.024, 0.02, 0.12), brassMat, [px, 0.08, 0.16]);
    }
    // Piano body + curved tail + open hinged lid & prop stick
    addMesh(bodyGroup, new THREE.BoxGeometry(1.32, 0.28, 0.96), lacquerMat, [0, 0.82, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.56, 0.56, 0.28, 20), lacquerMat, [-0.1, 0.82, -0.34]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.28, 0.04, 1.1), lacquerMat, [0.1, 1.24, -0.14], [0, 0, 0.48]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.014, 0.014, 0.64, 8), brassMat, [0.54, 1.18, -0.14], [0, 0, -0.22]);
    // White & black keys + music stand
    addMesh(bodyGroup, new THREE.BoxGeometry(1.12, 0.045, 0.22), mats.white, [0, 0.74, 0.54]);
    for (let k = -5; k <= 5; k++) {
      if (k === 0 || k === 3 || k === -3) continue;
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.035, 0.12), mats.dark, [k * 0.095, 0.775, 0.5]);
    }
    // Piano bench in front
    addMesh(bodyGroup, new THREE.BoxGeometry(0.64, 0.08, 0.32), mats.secondary, [0, 0.46, 0.88]);
    for (const bx of [-0.26, 0.26]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.026, 0.022, 0.44, 8), lacquerMat, [bx, 0.22, 0.88]);
    }

    return { seatHeight: 0.48, interactHeight: 0.78, handHoldScale: 0.22 };
  }

  if (shape === 'music_drum_kit') {
    shadowMesh.scale.set(1.65, 1.45, 1);
    const shellMat = makeMat(primaryHex, { roughness: 0.24, metalness: 0.42 });
    const brassMat = makeMat('#facc15', { roughness: 0.2, metalness: 0.88 });
    const chromeMat = makeMat('#e2e8f0', { roughness: 0.18, metalness: 0.88 });

    // Large bass drum on floor
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.38, 0.38, 0.34, 22), shellMat, [0, 0.38, -0.05], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.35, 0.35, 0.36, 20), mats.white, [0, 0.38, -0.05], [Math.PI / 2, 0, 0]);
    // Snare drum & floor tom
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), chromeMat, [-0.46, 0.31, 0.16]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.18, 0.14, 16), shellMat, [-0.46, 0.66, 0.16]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.22, 0.42, 16), shellMat, [0.46, 0.34, 0.12]);
    // 2 mounted rack toms
    for (const tx of [-0.18, 0.18]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.14, 0.18, 14), shellMat, [tx, 0.86, -0.04], [0.25, 0, 0]);
    }
    // 2 brass cymbals on chrome stands
    for (const [cx, cz, ch] of [[-0.58, -0.18, 1.18], [0.58, -0.16, 1.24]]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, ch, 8), chromeMat, [cx, ch * 0.5, cz]);
      const cym = new THREE.Group();
      cym.position.set(cx, ch, cz);
      addMesh(cym, new THREE.ConeGeometry(0.24, 0.05, 18), brassMat, [0, 0, 0]);
      bodyGroup.add(cym);
      parts.swayParts.push(cym);
    }
    // Drummer stool
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.17, 0.17, 0.07, 14), mats.dark, [0, 0.48, 0.5]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.03, 0.46, 8), chromeMat, [0, 0.23, 0.5]);

    return { seatHeight: 0.5, interactHeight: 0.8, handHoldScale: 0.24 };
  }

  if (shape === 'music_dj_deck') {
    shadowMesh.scale.set(1.45, 1.05, 1);
    const deckMat = makeMat(primaryHex, { roughness: 0.32, metalness: 0.58 });
    const neonMat = makeMat(accentHex, { roughness: 0.2, emissive: accentHex, emissiveIntensity: 0.9 });
    const padTex = makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      const colors = ['#38bdf8', '#a855f7', '#ec4899', '#22c55e', '#facc15'];
      for (let i = 0; i < 12; i++) {
        const bh = 22 + ((i * 29) % 72);
        c.fillStyle = colors[i % colors.length]!;
        c.fillRect(14 + i * 19, h - bh - 12, 13, bh);
      }
    });
    const screenMat = makeMat('#ffffff', { roughness: 0.18, map: padTex, emissive: '#38bdf8', emissiveIntensity: 0.25 });

    parts.groundedIdle = true;
    const vinylMat = makeMat('#0b1120', { roughness: 0.24, metalness: 0.35 });
    const labelMat = makeMat(accentHex, { roughness: 0.3, emissive: accentHex, emissiveIntensity: 0.45 });
    // Stand table + neon front panel
    for (const sx of [-0.54, 0.54]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.86, 0.48), mats.dark, [sx, 0.43, 0]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.1, 0.58), deckMat, [0, 0.88, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.48, 0.04), screenMat, [0, 0.56, 0.25]);
    // 2 horizontally spinning vinyl jog platters (strictly around Y axis — never flipping vertically!)
    for (const px of [-0.34, 0.34]) {
      const platter = new THREE.Group();
      platter.position.set(px, 0.945, 0.02);
      // Outer machined aluminum jog rim + glowing LED ring
      addMesh(platter, new THREE.CylinderGeometry(0.185, 0.195, 0.032, 24), mats.dark, [0, 0, 0]);
      addMesh(platter, new THREE.TorusGeometry(0.188, 0.011, 6, 24), neonMat, [0, 0.008, 0], [Math.PI / 2, 0, 0]);
      // Black grooved vinyl disc + colored center record label + chrome spindle + crisp rotation cue stripe
      addMesh(platter, new THREE.CylinderGeometry(0.168, 0.168, 0.008, 24), vinylMat, [0, 0.018, 0]);
      addMesh(platter, new THREE.CylinderGeometry(0.062, 0.062, 0.01, 18), labelMat, [0, 0.021, 0]);
      addMesh(platter, new THREE.CylinderGeometry(0.01, 0.01, 0.028, 10), mats.chrome, [0, 0.028, 0]);
      addMesh(platter, new THREE.BoxGeometry(0.115, 0.008, 0.018), mats.white, [0.088, 0.024, 0]);
      platter.userData = {
        spinAxis: 'y',
        spinSpeed: px < 0 ? 0.52 : -0.46,
        spinMode: px < 0 ? 'scratch' : 'continuous',
      };
      bodyGroup.add(platter);
      parts.rotors.push(platter);

      // Sleek metallic S-tonearm resting beside each turntable
      const armSide = px < 0 ? -0.52 : 0.52;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.026, 0.04, 10), mats.chrome, [armSide, 0.95, -0.14]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.007, 0.007, 0.22, 8), mats.chrome, [px + (px < 0 ? -0.14 : 0.14), 0.97, -0.04], [Math.PI / 2, 0, px < 0 ? -0.28 : 0.28]);
    }
    // Center mixer deck, crossfader, rotary EQ knobs, beat-reactive LED VU bars & angled laptop monitor
    addMesh(bodyGroup, new THREE.BoxGeometry(0.26, 0.032, 0.4), mats.secondary, [0, 0.945, 0.02]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.008, 0.016), mats.dark, [0, 0.964, 0.14]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.024, 0.024, 0.034), mats.white, [0.02, 0.972, 0.14]);
    for (const kx of [-0.07, 0, 0.07]) {
      for (const kz of [-0.1, -0.03, 0.04]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.015, 0.017, 0.022, 10), mats.dark, [kx, 0.97, kz]);
      }
    }
    // 5 animated neon EQ level bars along the front edge of the DJ booth
    const eqColors = ['#38bdf8', '#22c55e', '#facc15', '#a855f7', '#ec4899'];
    for (let i = 0; i < 5; i++) {
      const bx = -0.32 + i * 0.16;
      const barMat = makeMat(eqColors[i]!, { roughness: 0.2, emissive: eqColors[i]!, emissiveIntensity: 0.85 });
      const bar = addMesh(bodyGroup, new THREE.BoxGeometry(0.08, 0.24, 0.03), barMat, [bx, 0.46, 0.28]);
      bar.userData = { swayKind: 'eq_bar', baseY: 0.34, baseHeight: 0.24, phase: i * 1.15 };
      parts.swayParts.push(bar);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.28, 0.03), screenMat, [0, 1.12, -0.2], [-0.25, 0, 0]);

    return { interactHeight: 0.95, handHoldScale: 0.28 };
  }

  // =========================================================================
  // PACK 3: CỔ TÍCH, THẦN THOẠI & TẾT VIỆT (8 ASSETS)
  // =========================================================================

  if (shape === 'myth_dragon_statue') {
    shadowMesh.scale.set(1.5, 1.2, 1);
    const goldMat = makeMat(primaryHex, { roughness: 0.22, metalness: 0.84, emissive: '#b45309', emissiveIntensity: 0.18 });
    const maneMat = makeMat(secondaryHex, { roughness: 0.45 });
    const pearlMat = makeMat('#38bdf8', { roughness: 0.12, emissive: '#38bdf8', emissiveIntensity: 1.0 });

    // Cloud-carved stone pedestal
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.42, 0.48, 0.16, 16), mats.secondary, [0, 0.08, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.42, 0.045, 8, 18), mats.white, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
    // Serpentine golden dragon body along 3D curve
    addCurvedTube(
      bodyGroup,
      [
        [-0.36, 0.26, 0.16],
        [-0.18, 0.56, -0.14],
        [0.08, 0.38, 0.18],
        [0.26, 0.78, -0.06],
        [0.14, 1.08, 0.12],
      ],
      0.085,
      goldMat,
      24
    );
    // Dragon head + snout + antlers + crimson mane + expressive eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0.14, 1.12, 0.16);
    addMesh(headGroup, new THREE.BoxGeometry(0.22, 0.18, 0.28), goldMat, [0, 0, 0]);
    addMesh(headGroup, new THREE.BoxGeometry(0.16, 0.11, 0.16), goldMat, [0, -0.02, 0.18]);
    addMesh(headGroup, new THREE.DodecahedronGeometry(0.15, 0), maneMat, [0, 0.04, -0.12]);
    for (const sx of [-0.07, 0.07]) {
      addMesh(headGroup, new THREE.CylinderGeometry(0.012, 0.022, 0.2, 6), goldMat, [sx, 0.16, -0.04], [-0.35, 0, sx * 2.2]);
    }
    addExpressiveEyes(headGroup, mats, { x: 0.075, y: 0.04, z: 0.14, radius: 0.026 });
    bodyGroup.add(headGroup);
    parts.swayParts.push(headGroup);
    parts.groundedIdle = true;
    // Floating glowing Dragon Pearl orbiting horizontally
    const pearl = new THREE.Group();
    pearl.position.set(-0.22, 1.04, 0.26);
    addMesh(pearl, new THREE.SphereGeometry(0.085, 14, 12), pearlMat, [0, 0, 0]);
    addMesh(pearl, new THREE.TorusGeometry(0.13, 0.014, 6, 18), goldMat, [0, 0, 0], [0.6, 0.4, 0]);
    pearl.userData = { spinAxis: 'y', spinSpeed: 0.45 };
    bodyGroup.add(pearl);
    parts.rotors.push(pearl);

    return { interactHeight: 0.95, handHoldScale: 0.35 };
  }

  if (shape === 'myth_magic_wand') {
    shadowMesh.scale.set(0.95, 0.95, 1);
    const cushionMat = makeMat(secondaryHex, { roughness: 0.82 });
    const orbMat = makeMat(primaryHex, { roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.72, emissive: primaryHex, emissiveIntensity: 0.48 });
    const goldMat = makeMat('#facc15', { roughness: 0.18, metalness: 0.9, emissive: '#eab308', emissiveIntensity: 0.3 });

    // Velvet cushion + ornate gold ring base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.32, 0.36, 0.1, 18), cushionMat, [0, 0.05, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.17, 0.03, 8, 20), goldMat, [0, 0.13, 0], [Math.PI / 2, 0, 0]);
    // Glowing crystal ball + inner orbiting star halo
    addMesh(bodyGroup, new THREE.SphereGeometry(0.22, 20, 16), orbMat, [0, 0.34, 0]);
    const halo = new THREE.Group();
    halo.position.set(0, 0.34, 0);
    addMesh(halo, new THREE.TorusGeometry(0.28, 0.014, 6, 22), goldMat, [0, 0, 0], [0.75, 0.2, 0]);
    addMesh(halo, new THREE.OctahedronGeometry(0.045, 0), goldMat, [0.28, 0, 0]);
    addMesh(halo, new THREE.OctahedronGeometry(0.04, 0), goldMat, [-0.28, 0, 0]);
    halo.userData = { spinAxis: 'y', spinSpeed: 0.45 };
    bodyGroup.add(halo);
    parts.rotors.push(halo);
    // Magic wand resting diagonally with star tip
    const wand = new THREE.Group();
    wand.position.set(0.18, 0.24, 0.22);
    wand.rotation.set(0.2, 0.3, -0.65);
    addMesh(wand, new THREE.CylinderGeometry(0.015, 0.022, 0.56, 10), mats.wood, [0, 0, 0]);
    addMesh(wand, new THREE.OctahedronGeometry(0.07, 0), goldMat, [0, 0.31, 0]);
    bodyGroup.add(wand);
    parts.swayParts.push(wand);

    return { interactHeight: 0.42, handHoldScale: 0.56, handHoldOffset: [0, 0.04, 0.05] };
  }

  if (shape === 'myth_treasure_chest') {
    shadowMesh.scale.set(1.25, 1.0, 1);
    const woodMat = makeMat(primaryHex, { roughness: 0.72 });
    const goldMat = makeMat('#facc15', { roughness: 0.18, metalness: 0.9, emissive: '#ca8a04', emissiveIntensity: 0.25 });
    const gemRed = makeMat('#ef4444', { roughness: 0.12, metalness: 0.25, emissive: '#ef4444', emissiveIntensity: 0.4 });
    const gemBlue = makeMat('#38bdf8', { roughness: 0.12, metalness: 0.25, emissive: '#38bdf8', emissiveIntensity: 0.4 });

    // Chest bottom box + iron/gold bands + front lock plate
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.38, 0.48), woodMat, [0, 0.19, 0]);
    for (const bx of [-0.34, 0, 0.34]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.4, 0.51), goldMat, [bx, 0.19, 0]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.12, 0.14, 0.04), goldMat, [0, 0.32, 0.25]);
    // Open curved lid (wired to parts.doors so open/close animates!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.38, -0.24);
    lidPivot.rotation.x = -0.78;
    addMesh(lidPivot, new THREE.CylinderGeometry(0.24, 0.24, 0.76, 14, 1, false, 0, Math.PI), woodMat, [0, 0, 0.24], [0, 0, Math.PI / 2]);
    for (const bx of [-0.34, 0.34]) {
      addMesh(lidPivot, new THREE.CylinderGeometry(0.25, 0.25, 0.06, 14, 1, false, 0, Math.PI), goldMat, [bx, 0, 0.24], [0, 0, Math.PI / 2]);
    }
    bodyGroup.add(lidPivot);
    parts.doors.push(lidPivot);
    // Overflowing mound of gold coins & jewels
    addMesh(bodyGroup, new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), goldMat, [0, 0.34, 0], [0, 0, 0], [1.2, 0.55, 0.72]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.OctahedronGeometry(0.045, 0), i % 2 === 0 ? gemRed : gemBlue, [Math.cos(a) * 0.16, 0.44, Math.sin(a) * 0.1]);
    }

    return { interactHeight: 0.48, handHoldScale: 0.42 };
  }

  if (shape === 'myth_peach_blossom') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    const potMat = makeMat('#b91c1c', { roughness: 0.26, metalness: 0.14 });
    const goldMat = makeMat('#facc15', { roughness: 0.25, metalness: 0.8 });
    const blossomMat = makeMat(primaryHex, { roughness: 0.62, emissive: primaryHex, emissiveIntensity: 0.12 });
    const envelopeMat = makeMat('#dc2626', { roughness: 0.5, emissive: '#991b1b', emissiveIntensity: 0.2 });

    // Ornate Tet ceramic pot with gold rim
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.28, 0.2, 0.34, 16), potMat, [0, 0.17, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.28, 0.024, 8, 18), goldMat, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
    // Gnarled bonsai peach trunk & branches
    addCurvedTube(bodyGroup, [[0, 0.3, 0], [-0.08, 0.72, 0.04], [0.06, 1.18, -0.04], [0.16, 1.48, 0.05]], 0.052, mats.wood, 14);
    addCurvedTube(bodyGroup, [[-0.06, 0.78, 0.03], [-0.34, 1.06, 0.12], [-0.46, 1.24, 0.08]], 0.03, mats.wood, 10);
    addCurvedTube(bodyGroup, [[0.05, 1.02, -0.02], [0.36, 1.2, -0.1], [0.46, 1.36, 0.04]], 0.028, mats.wood, 10);
    // Clusters of pink peach/apricot blossoms & hanging red lucky envelopes (lì xì)
    const canopy = new THREE.Group();
    const blooms: Array<[number, number, number, number]> = [
      [0.14, 1.5, 0.04, 0.22],
      [-0.44, 1.24, 0.08, 0.2],
      [0.44, 1.34, 0.04, 0.19],
      [-0.16, 1.38, -0.1, 0.18],
      [0.24, 1.22, 0.18, 0.17],
      [-0.24, 1.04, 0.14, 0.15],
    ];
    for (const [bx, by, bz, br] of blooms) {
      addMesh(canopy, new THREE.DodecahedronGeometry(br, 1), blossomMat, [bx, by, bz]);
    }
    for (const [ex, ey, ez] of [[-0.36, 0.96, 0.14], [0.34, 1.04, 0.12], [0.05, 1.18, 0.16]]) {
      addMesh(canopy, new THREE.BoxGeometry(0.065, 0.11, 0.015), envelopeMat, [ex, ey, ez]);
      addMesh(canopy, new THREE.BoxGeometry(0.028, 0.028, 0.02), goldMat, [ex, ey, ez]);
    }
    bodyGroup.add(canopy);
    parts.swayParts.push(canopy);

    return { interactHeight: 1.0, handHoldScale: 0.28 };
  }

  if (shape === 'myth_tet_lantern_arch') {
    shadowMesh.scale.set(2.1, 1.1, 1);
    const redWood = makeMat(primaryHex, { roughness: 0.45 });
    const goldMat = makeMat('#facc15', { roughness: 0.22, metalness: 0.8 });
    const lanternMat = makeMat('#ef4444', { roughness: 0.35, emissive: '#f97316', emissiveIntensity: 0.72 });

    // Twin red pillars on stone plinths + top beam + curved pagoda roof
    for (const sx of [-0.95, 0.95]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.18, 0.24), mats.secondary, [sx, 0.09, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.075, 0.085, 2.0, 12), redWood, [sx, 1.15, 0]);
      // Red Tet couplet scroll (câu đối đỏ)
      addMesh(bodyGroup, new THREE.BoxGeometry(0.16, 0.95, 0.025), redWood, [sx, 1.12, 0.1]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.1, 0.76, 0.03), goldMat, [sx, 1.12, 0.105]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(2.3, 0.16, 0.22), redWood, [0, 2.12, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(2.55, 0.12, 0.56), mats.secondary, [0, 2.3, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.22, 0.06), goldMat, [0, 2.12, 0.12]);
    // 3 glowing Hội An silk lanterns swaying below beam
    const lanterns = new THREE.Group();
    for (const lx of [-0.52, 0, 0.52]) {
      const ly = lx === 0 ? 1.72 : 1.8;
      addMesh(lanterns, new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6), goldMat, [lx, ly + 0.22, 0]);
      addMesh(lanterns, new THREE.SphereGeometry(0.14, 14, 10), lanternMat, [lx, ly, 0], [0, 0, 0], [1, 1.18, 1]);
      addMesh(lanterns, new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), goldMat, [lx, ly - 0.16, 0]);
    }
    bodyGroup.add(lanterns);
    parts.swayParts.push(lanterns);

    return { interactHeight: 1.4, handHoldScale: 0.2 };
  }

  if (shape === 'myth_sword_stone') {
    shadowMesh.scale.set(1.2, 1.2, 1);
    const rockMat = makeMat(secondaryHex, { roughness: 0.92 });
    const mossMat = makeMat('#4d7c0f', { roughness: 0.88 });
    const bladeMat = makeMat('#e2e8f0', { roughness: 0.14, metalness: 0.92, emissive: '#38bdf8', emissiveIntensity: 0.24 });
    const goldMat = makeMat('#facc15', { roughness: 0.2, metalness: 0.88 });
    const runeMat = makeMat('#38bdf8', { roughness: 0.15, emissive: '#38bdf8', emissiveIntensity: 0.95 });

    // Ancient mossy boulder pedestal
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.42, 0), rockMat, [0, 0.22, 0], [0.2, 0.4, 0], [1.2, 0.72, 1.05]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.22, 0), mossMat, [-0.24, 0.16, 0.18], [0, 0.3, 0], [1.1, 0.65, 1]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.18, 0), rockMat, [0.28, 0.14, -0.14]);
    // Legendary sword embedded upright into stone
    addMesh(bodyGroup, new THREE.BoxGeometry(0.08, 0.72, 0.022), bladeMat, [0, 0.68, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.022, 0.56, 0.028), runeMat, [0, 0.68, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.055, 0.065), goldMat, [0, 1.04, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.028, 0.24, 10), mats.primary, [0, 1.18, 0]);
    addMesh(bodyGroup, new THREE.OctahedronGeometry(0.052, 0), goldMat, [0, 1.32, 0]);
    parts.groundedIdle = true;
    // Orbiting magic sparkles horizontally around blade
    const aura = new THREE.Group();
    aura.position.set(0, 0.82, 0);
    addMesh(aura, new THREE.TorusGeometry(0.28, 0.012, 6, 20), runeMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(aura, new THREE.OctahedronGeometry(0.036, 0), runeMat, [0.28, 0.02, 0]);
    addMesh(aura, new THREE.OctahedronGeometry(0.03, 0), goldMat, [-0.28, -0.02, 0]);
    aura.userData = { spinAxis: 'y', spinSpeed: 0.4 };
    bodyGroup.add(aura);
    parts.rotors.push(aura);

    return { interactHeight: 1.05, handHoldScale: 0.42, handHoldOffset: [0, 0.06, 0.04] };
  }

  if (shape === 'myth_flying_carpet') {
    shadowMesh.scale.set(1.85, 1.25, 1);
    const rugTex = makeCanvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#991b1b';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#facc15';
      c.lineWidth = 10;
      c.strokeRect(10, 10, w - 20, h - 20);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 4;
      c.strokeRect(24, 24, w - 48, h - 48);
      c.fillStyle = '#facc15';
      c.beginPath();
      c.moveTo(w / 2, 34);
      c.lineTo(w * 0.72, h / 2);
      c.lineTo(w / 2, h - 34);
      c.lineTo(w * 0.28, h / 2);
      c.closePath();
      c.fill();
      c.fillStyle = '#1d4ed8';
      c.beginPath();
      c.arc(w / 2, h / 2, 20, 0, Math.PI * 2);
      c.fill();
    });
    const rugMat = makeMat('#ffffff', { roughness: 0.78, map: rugTex });
    const goldMat = makeMat('#facc15', { roughness: 0.35, metalness: 0.65 });
    const magicMat = makeMat('#38bdf8', { roughness: 0.2, emissive: '#38bdf8', emissiveIntensity: 0.8, transparent: true, opacity: 0.5 });

    // Hovering carpet body (segmented slight wave) + 4 corner gold tassels + royal pillow
    const hover = new THREE.Group();
    hover.position.set(0, 0.42, 0);
    addMesh(hover, new THREE.BoxGeometry(0.68, 0.045, 0.88), rugMat, [0, 0, 0]);
    addMesh(hover, new THREE.BoxGeometry(0.46, 0.045, 0.88), rugMat, [-0.54, 0.04, 0], [0, 0, -0.18]);
    addMesh(hover, new THREE.BoxGeometry(0.46, 0.045, 0.88), rugMat, [0.54, 0.04, 0], [0, 0, 0.18]);
    for (const tx of [-0.78, 0.78]) {
      for (const tz of [-0.42, 0.42]) {
        addMesh(hover, new THREE.ConeGeometry(0.036, 0.12, 8), goldMat, [tx, 0.02, tz]);
      }
    }
    addMesh(hover, new THREE.BoxGeometry(0.32, 0.12, 0.32), mats.secondary, [-0.12, 0.09, 0], [0, 0.3, 0]);
    addMesh(hover, new THREE.TorusGeometry(0.52, 0.015, 6, 24), magicMat, [0, -0.18, 0], [Math.PI / 2, 0, 0]);
    bodyGroup.add(hover);
    parts.swayParts.push(hover);

    return { seatHeight: 0.48, interactHeight: 0.5, handHoldScale: 0.26 };
  }

  if (shape === 'myth_potion_cauldron') {
    shadowMesh.scale.set(1.2, 1.2, 1);
    const ironMat = makeMat('#1e293b', { roughness: 0.45, metalness: 0.72 });
    const potionMat = makeMat(accentHex, { roughness: 0.15, emissive: accentHex, emissiveIntensity: 0.95 });
    const fireMat = makeMat('#f97316', { roughness: 0.25, emissive: '#ef4444', emissiveIntensity: 0.95 });

    parts.groundedIdle = true;
    const flameYellowMat = makeMat('#fde047', { roughness: 0.18, emissive: '#facc15', emissiveIntensity: 1.1 });
    // Campfire logs & multi-tongue flickering flames underneath cauldron
    for (let i = 0; i < 3; i++) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.62, 8), mats.wood, [0, 0.05, 0], [0, (i * Math.PI) / 3, Math.PI / 2]);
    }
    const cauldronFlames: Array<[number, number, number, number, number, THREE.Material]> = [
      [0, 0.15, 0, 0.15, 0.24, fireMat],
      [0.08, 0.13, 0.06, 0.09, 0.18, flameYellowMat],
      [-0.07, 0.13, -0.05, 0.095, 0.19, fireMat],
    ];
    cauldronFlames.forEach(([fx, fy, fz, r, h, mat], idx) => {
      const f = addMesh(bodyGroup, new THREE.ConeGeometry(r, h, 8), mat, [fx, fy, fz]);
      f.castShadow = false;
      f.userData = { baseX: fx, baseY: fy, baseZ: fz, phase: idx * 1.9, flickerSpeed: 10.5 };
      parts.fireFlames.push(f);
    });
    // Iron cauldron belly + rim + 3 legs + side rings
    addMesh(bodyGroup, new THREE.SphereGeometry(0.34, 18, 14), ironMat, [0, 0.44, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.28, 0.042, 8, 20), ironMat, [0, 0.68, 0], [Math.PI / 2, 0, 0]);
    for (let l = 0; l < 3; l++) {
      const a = (l / 3) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.025, 0.26, 8), ironMat, [Math.cos(a) * 0.24, 0.14, Math.sin(a) * 0.24]);
    }
    // Glowing bubbling potion surface + rising glowing potion vapor/bubbles + wooden ladle
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.26, 0.26, 0.03, 18), potionMat, [0, 0.66, 0]);
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const vaporMat = makeMat(accentHex, {
        roughness: 0.25,
        emissive: accentHex,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.58,
      });
      const puff = addMesh(
        bodyGroup,
        new THREE.SphereGeometry(0.036 + (b % 3) * 0.012, 8, 6),
        vaporMat,
        [Math.cos(a) * 0.1, 0.72, Math.sin(a) * 0.1]
      );
      puff.castShadow = false;
      puff.userData = {
        baseX: Math.cos(a) * 0.1,
        baseY: 0.72,
        baseZ: Math.sin(a) * 0.1,
        riseH: 0.56,
        driftR: 0.07,
        phase: b / 6,
        baseScale: 0.95,
        baseOpacity: 0.58,
      };
      parts.smokePlumes.push(puff);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), mats.wood, [0.14, 0.82, 0.05], [0, 0, -0.45]);

    return { interactHeight: 0.72, handHoldScale: 0.36 };
  }

  // =========================================================================
  // PACK 4: Y TẾ, GIÁO DỤC & NGHỀ NGHIỆP (8 ASSETS)
  // =========================================================================

  if (shape === 'med_hospital_bed') {
    shadowMesh.scale.set(2.1, 1.35, 1);
    const frameMat = makeMat('#f1f5f9', { roughness: 0.3, metalness: 0.45 });
    const sheetMat = makeMat(primaryHex, { roughness: 0.78 });
    const chromeMat = makeMat('#cbd5e1', { roughness: 0.2, metalness: 0.85 });

    // 4 wheeled legs + bed frame + headboard/footboard
    for (const lx of [-0.78, 0.78]) {
      for (const lz of [-0.38, 0.38]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.028, 0.46, 8), chromeMat, [lx, 0.28, lz]);
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), mats.dark, [lx, 0.055, lz], [Math.PI / 2, 0, 0]);
      }
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(1.74, 0.09, 0.86), frameMat, [0, 0.5, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.56, 0.86), frameMat, [-0.86, 0.78, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.42, 0.86), frameMat, [0.86, 0.71, 0]);
    // Mattress + folded blanket + white pillow + side guard rail
    addMesh(bodyGroup, new THREE.BoxGeometry(1.62, 0.18, 0.78), mats.white, [0, 0.63, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.2, 0.8), sheetMat, [0.26, 0.64, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.12, 0.54), mats.white, [-0.62, 0.77, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.95, 0.22, 0.03), chromeMat, [-0.08, 0.78, 0.43]);
    // IV drip stand beside headboard
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.022, 1.65, 8), chromeMat, [-0.88, 0.84, -0.52]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10), makeMat('#bae6fd', { transparent: true, opacity: 0.7 }), [-0.8, 1.48, -0.52]);

    return { seatHeight: 0.68, interactHeight: 0.78, handHoldScale: 0.22 };
  }

  if (shape === 'med_first_aid_kit') {
    shadowMesh.scale.set(0.95, 0.85, 1);
    const boxMat = makeMat('#f8fafc', { roughness: 0.32, metalness: 0.08 });
    const crossMat = makeMat('#dc2626', { roughness: 0.38 });

    // Hard white medical case + latch clips + top handle
    addMesh(bodyGroup, new THREE.BoxGeometry(0.48, 0.34, 0.22), boxMat, [0, 0.17, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.085, 0.018, 6, 14, Math.PI), crossMat, [0, 0.34, 0]);
    for (const lx of [-0.14, 0.14]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.05, 0.06, 0.04), mats.metal, [lx, 0.31, 0.11]);
    }
    // Raised 3D Red Cross on front & back
    for (const sz of [0.118, -0.118]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.055, 0.018), crossMat, [0, 0.17, sz]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.055, 0.18, 0.018), crossMat, [0, 0.17, sz]);
    }
    // Bandage roll & medicine bottle resting alongside
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12), mats.white, [0.34, 0.055, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.042, 0.15, 12), makeMat('#38bdf8', { roughness: 0.25 }), [-0.32, 0.075, 0.04]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.036, 0.036, 0.035, 10), mats.white, [-0.32, 0.165, 0.04]);

    return { interactHeight: 0.36, handHoldScale: 0.56, handHoldOffset: [0, 0.02, 0.05] };
  }

  if (shape === 'med_heart_monitor') {
    shadowMesh.scale.set(1.05, 1.05, 1);
    const standMat = makeMat('#e2e8f0', { roughness: 0.3, metalness: 0.5 });
    const ecgTex = makeCanvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#020617';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(34, 197, 94, 0.2)';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 24) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
      c.strokeStyle = '#22c55e';
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(10, 88);
      c.lineTo(64, 88);
      c.lineTo(78, 62);
      c.lineTo(92, 124);
      c.lineTo(108, 28);
      c.lineTo(124, 102);
      c.lineTo(140, 88);
      c.lineTo(244, 88);
      c.stroke();
      c.fillStyle = '#4ade80';
      c.font = '900 28px monospace';
      c.fillText('72 BPM', 142, 42);
      c.fillStyle = '#38bdf8';
      c.font = '700 18px monospace';
      c.fillText('SpO2 99%', 142, 136);
    });
    const screenMat = makeMat('#ffffff', { roughness: 0.12, map: ecgTex, emissive: '#22c55e', emissiveIntensity: 0.22 });

    // Wheeled medical pole base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.28, 0.32, 0.06, 16), standMat, [0, 0.05, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.036, 0.044, 1.08, 12), standMat, [0, 0.59, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.04, 0.32), standMat, [0, 0.78, 0.04]);
    // Monitor chassis + live ECG screen + control knobs + glowing alert beacon
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.42, 0.24), standMat, [0, 1.24, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.3, 0.02), screenMat, [0, 1.26, 0.125]);
    for (let k = -2; k <= 2; k++) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.025, 10), k === 2 ? mats.emissiveRed : mats.emissiveBlue, [k * 0.08, 1.08, 0.128], [Math.PI / 2, 0, 0]);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), mats.emissive, [0.22, 1.47, 0]);

    return { interactHeight: 1.15, handHoldScale: 0.32 };
  }

  if (shape === 'edu_chalkboard_stand') {
    shadowMesh.scale.set(1.65, 1.05, 1);
    const frameMat = makeMat(secondaryHex, { roughness: 0.65 });
    const boardTex = makeCanvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#14532d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#f8fafc';
      c.font = '700 22px sans-serif';
      c.fillText('E = mc²', 20, 44);
      c.fillText('a² + b² = c²', 20, 84);
      c.strokeStyle = '#fde047';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(168, 128);
      c.lineTo(234, 128);
      c.lineTo(168, 56);
      c.closePath();
      c.stroke();
      c.fillStyle = '#bae6fd';
      c.font = '600 16px sans-serif';
      c.fillText('Bài học hôm nay', 20, 130);
    });
    const boardMat = makeMat('#ffffff', { roughness: 0.88, map: boardTex });

    // Twin wooden stand legs + crossbar + chalkboard frame + chalk tray
    for (const sx of [-0.66, 0.66]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 0.07, 0.58), frameMat, [sx, 0.035, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 1.62, 0.07), frameMat, [sx, 0.84, 0]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(1.36, 0.06, 0.06), frameMat, [0, 0.36, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.38, 0.88, 0.07), frameMat, [0, 1.24, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.26, 0.76, 0.085), boardMat, [0, 1.24, 0]);
    // Chalk ledge + eraser + white chalk sticks
    addMesh(bodyGroup, new THREE.BoxGeometry(1.28, 0.04, 0.14), frameMat, [0, 0.8, 0.08]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.045, 0.07), mats.accent, [-0.36, 0.84, 0.09]);
    for (const cx of [0.18, 0.28, 0.38]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.01, 0.01, 0.08, 6), mats.white, [cx, 0.83, 0.09], [0, 0, Math.PI / 2]);
    }

    return { interactHeight: 1.25, handHoldScale: 0.25 };
  }

  if (shape === 'edu_graduation_cap') {
    shadowMesh.scale.set(0.95, 0.95, 1);
    const capMat = makeMat(primaryHex, { roughness: 0.62 });
    const goldMat = makeMat('#facc15', { roughness: 0.25, metalness: 0.75 });
    const ribbonMat = makeMat('#dc2626', { roughness: 0.48 });

    // Display stand
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.24, 0.28, 0.08, 18), mats.wood, [0, 0.04, 0]);
    // Cap skull dome + flat mortarboard square + button + hanging gold tassel
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.16, 0.18, 0.14, 18), capMat, [0, 0.15, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.028, 0.42), capMat, [0, 0.24, 0], [0.06, Math.PI / 4, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10), goldMat, [0, 0.26, 0]);
    const tassel = new THREE.Group();
    tassel.position.set(0.16, 0.24, 0.16);
    addMesh(tassel, new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), goldMat, [0, -0.08, 0]);
    addMesh(tassel, new THREE.ConeGeometry(0.028, 0.07, 8), goldMat, [0, -0.17, 0]);
    bodyGroup.add(tassel);
    parts.swayParts.push(tassel);
    // Rolled diploma scroll with red ribbon
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.042, 0.44, 14), mats.white, [0, 0.11, 0.24], [0, 0.15, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.046, 0.012, 6, 14), ribbonMat, [0, 0.11, 0.24], [0, Math.PI / 2 + 0.15, 0]);

    return { interactHeight: 0.3, handHoldScale: 0.58, handHoldOffset: [0, 0.04, 0.05] };
  }

  if (shape === 'edu_bookshelf_tower') {
    shadowMesh.scale.set(1.35, 0.9, 1);
    const woodMat = makeMat(primaryHex, { roughness: 0.65 });
    const bookColors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4'];

    // Outer bookcase frame & back panel
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 1.56, 0.04), woodMat, [0, 0.78, -0.16]);
    for (const sx of [-0.44, 0.44]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.05, 1.56, 0.36), woodMat, [sx, 0.78, 0]);
    }
    // 5 shelves + colorful book rows
    for (let s = 0; s < 5; s++) {
      const sy = 0.06 + s * 0.37;
      addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.04, 0.36), woodMat, [0, sy, 0]);
      if (s < 4) {
        for (let b = 0; b < 6; b++) {
          const bh = 0.22 + ((s + b) % 3) * 0.035;
          const bMat = makeMat(bookColors[(s * 3 + b) % bookColors.length]!, { roughness: 0.6 });
          const tilt = b === 5 ? 0.18 : 0;
          addMesh(bodyGroup, new THREE.BoxGeometry(0.095, bh, 0.24), bMat, [-0.32 + b * 0.125, sy + 0.02 + bh * 0.5, 0.01], [0, 0, tilt]);
        }
      }
    }

    return { interactHeight: 1.0, handHoldScale: 0.26 };
  }

  if (shape === 'work_construction_crane') {
    shadowMesh.scale.set(1.65, 1.65, 1);
    const yellowMat = makeMat(primaryHex, { roughness: 0.38, metalness: 0.42 });
    const darkMat = makeMat('#1e293b', { roughness: 0.5, metalness: 0.5 });

    // Concrete foundation pad + hazard base + lattice mast tower
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.14, 0.76), mats.secondary, [0, 0.07, 0]);
    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.14, 0.14]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 1.65, 6), yellowMat, [lx, 0.96, lz]);
      }
    }
    for (let r = 0; r < 5; r++) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.035, 0.32), yellowMat, [0, 0.34 + r * 0.34, 0]);
    }
    // Rotating top cab + jib boom + counterweight + suspended hook & load
    const slewing = new THREE.Group();
    slewing.position.set(0, 1.82, 0);
    addMesh(slewing, new THREE.BoxGeometry(0.34, 0.28, 0.32), darkMat, [0.06, 0, 0.06]);
    addMesh(slewing, new THREE.BoxGeometry(1.75, 0.14, 0.16), yellowMat, [0.34, 0.16, 0]);
    addMesh(slewing, new THREE.ConeGeometry(0.18, 0.34, 4), yellowMat, [0, 0.38, 0]);
    addMesh(slewing, new THREE.BoxGeometry(0.32, 0.22, 0.24), mats.secondary, [-0.52, 0.12, 0]);
    parts.groundedIdle = true;
    // Hanging cable + steel beam payload
    addMesh(slewing, new THREE.CylinderGeometry(0.01, 0.01, 0.78, 6), darkMat, [0.95, -0.26, 0]);
    addMesh(slewing, new THREE.BoxGeometry(0.36, 0.14, 0.18), mats.accent, [0.95, -0.68, 0]);
    slewing.userData = { spinAxis: 'y', spinSpeed: 0.2, spinMode: 'oscillate', oscAmp: 0.85 };
    bodyGroup.add(slewing);
    parts.rotors.push(slewing);

    return { interactHeight: 1.25, handHoldScale: 0.24 };
  }

  if (shape === 'work_camera_cinema') {
    shadowMesh.scale.set(1.15, 1.15, 1);
    const bodyMat = makeMat(primaryHex, { roughness: 0.32, metalness: 0.62 });
    const lensMat = makeMat('#0284c7', { roughness: 0.08, metalness: 0.3, emissive: '#0284c7', emissiveIntensity: 0.35 });

    // 3-leg black aluminum tripod
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.024, 1.04, 8), bodyMat, [Math.cos(a) * 0.19, 0.5, Math.sin(a) * 0.19], [Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32]);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12), mats.metal, [0, 1.0, 0]);
    // Cinema camera rig (swivel head)
    const camHead = new THREE.Group();
    camHead.position.set(0, 1.18, 0);
    addMesh(camHead, new THREE.BoxGeometry(0.28, 0.24, 0.42), bodyMat, [0, 0, 0]);
    // Telephoto matte-box lens + glass front element
    addMesh(camHead, new THREE.CylinderGeometry(0.09, 0.08, 0.26, 16), mats.dark, [0, 0, 0.3], [Math.PI / 2, 0, 0]);
    addMesh(camHead, new THREE.BoxGeometry(0.24, 0.18, 0.09), mats.dark, [0, 0, 0.44]);
    addMesh(camHead, new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16), lensMat, [0, 0, 0.45], [Math.PI / 2, 0, 0]);
    // Top handle + twin film reels / monitor + red REC tally light
    addMesh(camHead, new THREE.BoxGeometry(0.06, 0.06, 0.3), mats.metal, [0, 0.18, 0]);
    addMesh(camHead, new THREE.BoxGeometry(0.22, 0.14, 0.03), lensMat, [-0.18, 0.12, -0.04], [0, 0.4, 0]);
    addMesh(camHead, new THREE.SphereGeometry(0.024, 8, 6), mats.emissiveRed, [0.1, 0.14, 0.18]);
    bodyGroup.add(camHead);
    parts.swayParts.push(camHead);

    return { interactHeight: 1.18, handHoldScale: 0.36 };
  }

  // =========================================================================
  // PACK 5: THIÊN NHIÊN, CẮM TRẠI & NĂNG LƯỢNG XANH (8 ASSETS)
  // =========================================================================

  if (shape === 'nat_camping_tent') {
    shadowMesh.scale.set(2.0, 1.6, 1);
    const tentMat = makeMat(primaryHex, { roughness: 0.76 });
    const trimMat = makeMat(accentHex, { roughness: 0.72 });
    const fireMat = makeMat('#f97316', { roughness: 0.22, emissive: '#ef4444', emissiveIntensity: 1.0 });

    // Ground tarp
    addMesh(bodyGroup, new THREE.BoxGeometry(1.55, 0.03, 1.35), mats.secondary, [0, 0.015, -0.1]);
    // A-frame pitched tent body (3-sided triangular prism via 3-segment cylinder)
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.76, 0.76, 1.28, 3), tentMat, [0, 0.4, -0.1], [Math.PI / 2, 0, 0]);
    // Dark interior entrance + rolled flap + ridge pole
    addMesh(bodyGroup, new THREE.ConeGeometry(0.32, 0.68, 3), mats.dark, [0, 0.35, 0.53]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.08, 1.32), trimMat, [0, 1.13, -0.1]);
    parts.groundedIdle = true;
    const warmFlameMat = makeMat('#fde047', { roughness: 0.16, emissive: '#facc15', emissiveIntensity: 1.15 });
    // Cozy campfire ring + multi-tongue flames + rising embers + campfire smoke + sitting log
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.07, 0), mats.secondary, [0.85 + Math.cos(a) * 0.2, 0.06, 0.45 + Math.sin(a) * 0.2]);
    }
    const campFlames: Array<[number, number, number, number, number, THREE.Material]> = [
      [0.85, 0.18, 0.45, 0.11, 0.3, fireMat],
      [0.89, 0.15, 0.48, 0.075, 0.22, warmFlameMat],
      [0.81, 0.14, 0.42, 0.07, 0.2, fireMat],
    ];
    campFlames.forEach(([fx, fy, fz, r, h, mat], idx) => {
      const fl = addMesh(bodyGroup, new THREE.ConeGeometry(r, h, 7), mat, [fx, fy, fz]);
      fl.castShadow = false;
      fl.userData = { baseX: fx, baseY: fy, baseZ: fz, phase: idx * 2.1, flickerSpeed: 10.5 };
      parts.fireFlames.push(fl);
    });
    for (let e = 0; e < 3; e++) {
      const ember = addMesh(bodyGroup, new THREE.SphereGeometry(0.018, 6, 5), warmFlameMat, [0.85, 0.24, 0.45]);
      ember.castShadow = false;
      ember.userData = { baseX: 0.85, baseY: 0.24, baseZ: 0.45, phase: e / 3, isEmber: true, riseH: 0.56, driftR: 0.09 };
      parts.fireFlames.push(ember);
    }
    for (let p = 0; p < 4; p++) {
      const smokeMat = makeMat('#cbd5e1', { roughness: 0.92, transparent: true, opacity: 0.42 });
      const puff = addMesh(bodyGroup, new THREE.SphereGeometry(0.055 + (p % 2) * 0.018, 8, 6), smokeMat, [0.85, 0.42, 0.45]);
      puff.castShadow = false;
      puff.userData = { baseX: 0.85, baseY: 0.42, baseZ: 0.45, riseH: 0.72, driftR: 0.1, phase: p / 4, baseScale: 1.0, baseOpacity: 0.42 };
      parts.smokePlumes.push(puff);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.1, 0.1, 0.62, 10), mats.wood, [0.85, 0.1, 0.92], [0, 0.2, Math.PI / 2]);

    return { seatHeight: 0.24, interactHeight: 0.72, handHoldScale: 0.22 };
  }

  if (shape === 'nat_waterfall_rock') {
    shadowMesh.scale.set(1.85, 1.5, 1);
    parts.groundedIdle = true;
    const rockMat = makeMat(secondaryHex, { roughness: 0.9 });
    const waterMat = makeMat(primaryHex, { roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.82, emissive: '#0284c7', emissiveIntensity: 0.22 });
    const foamMat = makeMat('#f0f9ff', { roughness: 0.45, transparent: true, opacity: 0.85 });
    const pineMat = makeMat('#15803d', { roughness: 0.8 });

    // Blue lagoon pool at base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.78, 0.84, 0.08, 22), waterMat, [0, 0.04, 0.16]);
    // Tiered rocky cliff behind pool
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.54, 0), rockMat, [-0.36, 0.48, -0.28], [0.1, 0.4, 0], [1.1, 1.25, 0.9]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.58, 0), rockMat, [0.34, 0.56, -0.3], [0, 0.2, 0.1], [1.1, 1.35, 0.9]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.52, 0.92, 0.46), rockMat, [0, 0.46, -0.36]);
    // Cascading waterfall curtain + continuous falling water streaks under gravity
    addMesh(bodyGroup, new THREE.BoxGeometry(0.38, 0.94, 0.08), waterMat, [0, 0.48, -0.1]);
    for (let d = 0; d < 6; d++) {
      const dx = -0.14 + (d % 3) * 0.14;
      const drop = addMesh(
        bodyGroup,
        new THREE.CapsuleGeometry(0.024, 0.12, 4, 6),
        foamMat,
        [dx, 0.9, -0.05]
      );
      drop.castShadow = false;
      drop.userData = {
        kind: 'cascade',
        baseX: dx,
        baseY: 0.92,
        baseZ: -0.045,
        dropH: 0.82,
        phase: d / 6,
        baseScale: 1,
      };
      parts.waterStreams.push(drop);
    }
    // Animated frothy splash foam puffs at plunge pool
    for (let f = -2; f <= 2; f++) {
      const sx = f * 0.11;
      const sz = 0.04 + Math.abs(f) * 0.03;
      const foam = addMesh(
        bodyGroup,
        new THREE.SphereGeometry(0.08 + (f === 0 ? 0.035 : 0), 8, 6),
        foamMat,
        [sx, 0.1, sz]
      );
      foam.castShadow = false;
      foam.userData = {
        kind: 'splash',
        baseX: sx,
        baseY: 0.1,
        baseZ: sz,
        phase: (f + 2) / 5,
        baseScale: 1,
      };
      parts.waterStreams.push(foam);
    }
    // 2 expanding concentric lagoon ripple rings
    for (let r = 0; r < 2; r++) {
      const ringMat = makeMat('#e0f2fe', { roughness: 0.25, transparent: true, opacity: 0.65 });
      const ring = addMesh(
        bodyGroup,
        new THREE.TorusGeometry(0.38, 0.015, 6, 22),
        ringMat,
        [0, 0.09, 0.18],
        [Math.PI / 2, 0, 0]
      );
      ring.castShadow = false;
      ring.userData = {
        kind: 'ripple',
        baseX: 0,
        baseY: 0.09,
        baseZ: 0.18,
        phase: r * 0.5,
        baseScale: 1,
        baseOpacity: 0.65,
      };
      parts.waterStreams.push(ring);
    }
    // Miniature cliffside pine tree
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.04, 0.26, 6), mats.wood, [0.46, 1.18, -0.28]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.2, 0.42, 8), pineMat, [0.46, 1.44, -0.28]);

    return { interactHeight: 0.78, handHoldScale: 0.24 };
  }

  if (shape === 'nat_wind_turbine') {
    shadowMesh.scale.set(1.1, 1.1, 1);
    parts.groundedIdle = true;
    const whiteMat = makeMat('#f8fafc', { roughness: 0.25, metalness: 0.22 });
    const grassMat = makeMat('#22c55e', { roughness: 0.88 });

    // Green hill base + tall tapered tower + nacelle housing
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.38, 0.48, 0.12, 18), grassMat, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.048, 0.095, 1.72, 16), whiteMat, [0, 0.94, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.16, 0.15, 0.34), whiteMat, [0, 1.82, 0.02]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.04, 8, 6), mats.emissiveRed, [0, 1.92, -0.06]);
    // 3 aerodynamic rotor blades spinning smoothly around Z
    const rotorHub = new THREE.Group();
    rotorHub.position.set(0, 1.82, 0.21);
    addMesh(rotorHub, new THREE.ConeGeometry(0.065, 0.14, 12), whiteMat, [0, 0, 0.04], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = a;
      addMesh(bladeWrap, new THREE.BoxGeometry(0.065, 0.72, 0.022), whiteMat, [0, 0.38, 0]);
      addMesh(bladeWrap, new THREE.BoxGeometry(0.055, 0.14, 0.024), mats.accent, [0, 0.66, 0]);
      rotorHub.add(bladeWrap);
    }
    rotorHub.userData = { spinAxis: 'z', spinSpeed: 0.65 };
    bodyGroup.add(rotorHub);
    parts.rotors.push(rotorHub);

    return { interactHeight: 1.35, handHoldScale: 0.26 };
  }

  if (shape === 'nat_solar_panel_rig') {
    shadowMesh.scale.set(1.5, 1.25, 1);
    const frameMat = makeMat('#cbd5e1', { roughness: 0.26, metalness: 0.82 });
    const cellTex = makeCanvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#0f2966';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#60a5fa';
      c.lineWidth = 3;
      for (let x = 0; x <= w; x += 32) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
      for (let y = 0; y <= h; y += 32) {
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      }
    });
    const panelMat = makeMat('#ffffff', { roughness: 0.14, metalness: 0.35, map: cellTex });

    // Concrete blocks + steel mounting tripod
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.12, 0.46), mats.secondary, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.048, 0.058, 0.78, 12), frameMat, [0, 0.48, 0]);
    // Tilted photovoltaic solar array + aluminum frame + battery inverter box
    const array = new THREE.Group();
    array.position.set(0, 0.92, 0);
    array.rotation.x = 0.52;
    addMesh(array, new THREE.BoxGeometry(1.26, 0.06, 0.82), frameMat, [0, 0, 0]);
    addMesh(array, new THREE.BoxGeometry(1.18, 0.07, 0.74), panelMat, [0, 0.01, 0]);
    bodyGroup.add(array);
    parts.swayParts.push(array);
    // Green charge status inverter box on stand
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.32, 0.18), mats.dark, [0.16, 0.42, -0.1]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.025, 8, 6), mats.emissive, [0.16, 0.5, 0.0]);

    return { interactHeight: 0.92, handHoldScale: 0.28 };
  }

  if (shape === 'nat_rainbow_cloud') {
    shadowMesh.scale.set(1.85, 1.0, 1);
    const cloudMat = makeMat('#f8fafc', { roughness: 0.82 });
    const arcColors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6'];

    const floatGroup = new THREE.Group();
    floatGroup.position.set(0, 0.25, 0);
    // 5 concentric rainbow arcs
    arcColors.forEach((hex, idx) => {
      const r = 0.76 - idx * 0.062;
      const mat = makeMat(hex, { roughness: 0.45, emissive: hex, emissiveIntensity: 0.22 });
      addMesh(floatGroup, new THREE.TorusGeometry(r, 0.032, 8, 28, Math.PI), mat, [0, 0.28, 0]);
    });
    // Fluffy twin clouds anchoring rainbow ends
    for (const sx of [-0.66, 0.66]) {
      addMesh(floatGroup, new THREE.SphereGeometry(0.22, 12, 10), cloudMat, [sx, 0.24, 0]);
      addMesh(floatGroup, new THREE.SphereGeometry(0.16, 10, 8), cloudMat, [sx - 0.16, 0.2, 0.04]);
      addMesh(floatGroup, new THREE.SphereGeometry(0.17, 10, 8), cloudMat, [sx + 0.16, 0.2, -0.03]);
    }
    // Warm sun peeking behind top-right
    addMesh(floatGroup, new THREE.SphereGeometry(0.16, 14, 12), makeMat('#fde047', { emissive: '#facc15', emissiveIntensity: 0.85 }), [0.58, 0.88, -0.14]);
    bodyGroup.add(floatGroup);
    parts.swayParts.push(floatGroup);

    return { interactHeight: 0.85, handHoldScale: 0.28 };
  }

  if (shape === 'nat_cactus_desert') {
    shadowMesh.scale.set(1.1, 1.1, 1);
    const sandMat = makeMat('#eab308', { roughness: 0.92 });
    const cactusMat = makeMat(primaryHex, { roughness: 0.74 });
    const flowerMat = makeMat('#facc15', { roughness: 0.45, emissive: '#eab308', emissiveIntensity: 0.25 });
    const rockMat = makeMat('#c2410c', { roughness: 0.88 });

    // Sandy dune base + red sandstone boulders
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.46, 0.56, 0.1, 16), sandMat, [0, 0.05, 0]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.18, 0), rockMat, [0.28, 0.14, 0.14]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.13, 0), rockMat, [-0.26, 0.11, -0.16]);
    // Main saguaro cactus trunk + 2 classic curved arms
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.115, 1.02, 8, 14), cactusMat, [0, 0.64, 0]);
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.075, 0.22, 6, 10), cactusMat, [-0.18, 0.58, 0], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.075, 0.36, 6, 10), cactusMat, [-0.28, 0.78, 0]);
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.072, 0.2, 6, 10), cactusMat, [0.17, 0.74, 0], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.072, 0.32, 6, 10), cactusMat, [0.26, 0.92, 0]);
    // Blooming desert flowers on top tips
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.068, 0), flowerMat, [0, 1.28, 0]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.05, 0), flowerMat, [-0.28, 1.04, 0]);

    return { interactHeight: 0.82, handHoldScale: 0.34 };
  }

  if (shape === 'nat_cherry_blossom') {
    shadowMesh.scale.set(1.65, 1.65, 1);
    const trunkMat = makeMat(secondaryHex, { roughness: 0.86 });
    const sakuraA = makeMat('#fbcfe8', { roughness: 0.66 });
    const sakuraB = makeMat(primaryHex, { roughness: 0.64 });
    const grassMat = makeMat('#4ade80', { roughness: 0.88 });

    // Spring grass mound + fallen pink petals
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.54, 0.62, 0.08, 18), grassMat, [0, 0.04, 0]);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 8), sakuraB, [Math.cos(a) * 0.38, 0.088, Math.sin(a) * 0.38]);
    }
    // Graceful curving sakura trunk & spreading branches
    addCurvedTube(bodyGroup, [[0, 0.06, 0], [-0.08, 0.65, 0.05], [0.06, 1.25, -0.04]], 0.09, trunkMat, 14);
    addCurvedTube(bodyGroup, [[-0.04, 0.88, 0.03], [-0.46, 1.24, 0.14]], 0.048, trunkMat, 10);
    addCurvedTube(bodyGroup, [[0.04, 1.04, -0.02], [0.48, 1.32, -0.1]], 0.045, trunkMat, 10);
    // Layered sakura pink blossom canopy
    const crown = new THREE.Group();
    const puffs: Array<[number, number, number, number, boolean]> = [
      [0.0, 1.54, 0.0, 0.44, true],
      [-0.44, 1.34, 0.14, 0.36, false],
      [0.46, 1.4, -0.1, 0.34, true],
      [0.14, 1.36, 0.34, 0.3, false],
      [-0.2, 1.44, -0.32, 0.3, false],
    ];
    for (const [px, py, pz, pr, alt] of puffs) {
      addMesh(crown, new THREE.DodecahedronGeometry(pr, 1), alt ? sakuraA : sakuraB, [px, py, pz]);
    }
    parts.groundedIdle = true;
    crown.userData = { swayKind: 'tree' };
    bodyGroup.add(crown);
    parts.swayParts.push(crown);

    return { interactHeight: 1.15, handHoldScale: 0.25 };
  }

  if (shape === 'nat_beehive_tree') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    parts.groundedIdle = true;
    const honeyMat = makeMat(primaryHex, { roughness: 0.48, emissive: '#ca8a04', emissiveIntensity: 0.14 });
    const leafMat = makeMat('#22c55e', { roughness: 0.78 });
    const wingMat = makeMat('#e0f2fe', { roughness: 0.15, transparent: true, opacity: 0.72 });

    // Tree branch post holding the hive
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.12, 1.42, 10), mats.wood, [-0.36, 0.71, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.06, 0.76, 8), mats.wood, [-0.04, 1.3, 0], [0, 0, Math.PI / 2 - 0.15]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.26, 0), leafMat, [-0.42, 1.48, 0.05]);
    // Tiered hanging golden beehive
    const hive = new THREE.Group();
    hive.position.set(0.18, 1.22, 0);
    const rings: Array<[number, number]> = [[0.14, -0.06], [0.21, -0.15], [0.24, -0.25], [0.2, -0.35], [0.13, -0.44]];
    for (const [rr, ry] of rings) {
      addMesh(hive, new THREE.TorusGeometry(rr, 0.055, 8, 18), honeyMat, [0, ry, 0], [Math.PI / 2, 0, 0]);
    }
    addMesh(hive, new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), mats.dark, [0, -0.25, 0.22], [Math.PI / 2, 0, 0]);
    hive.userData = { swayKind: 'pendulum' };
    bodyGroup.add(hive);
    parts.swayParts.push(hive);
    // 3 orbiting honeybees circling horizontally around hive
    const swarm = new THREE.Group();
    swarm.position.set(0.18, 0.96, 0);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2;
      const bx = Math.cos(a) * 0.42;
      const bz = Math.sin(a) * 0.42;
      const by = (b - 1) * 0.12;
      addMesh(swarm, new THREE.CapsuleGeometry(0.036, 0.055, 5, 8), honeyMat, [bx, by, bz], [0, -a, Math.PI / 2]);
      addMesh(swarm, new THREE.CylinderGeometry(0.038, 0.038, 0.025, 8), mats.dark, [bx, by, bz], [0, -a, Math.PI / 2]);
      addMesh(swarm, new THREE.BoxGeometry(0.04, 0.008, 0.09), wingMat, [bx, by + 0.04, bz], [0.2, -a, 0]);
    }
    swarm.userData = { spinAxis: 'y', spinSpeed: 0.45 };
    bodyGroup.add(swarm);
    parts.rotors.push(swarm);

    return { interactHeight: 0.96, handHoldScale: 0.34 };
  }

  return null;
}
