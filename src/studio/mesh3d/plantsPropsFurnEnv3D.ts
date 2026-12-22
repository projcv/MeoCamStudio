import * as THREE from 'three';
import {
  addCurvedTube,
  addMesh,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Builds 12 bespoke 3D Plants/Produce, 8 bespoke 3D Props,
 * 8 bespoke 3D Furniture pieces, and 8 bespoke 3D Environment landmarks.
 */
export function buildPlantPropFurnEnv3D(
  shape: string,
  ctx: BuildContext3D
): CategoryBuildMetrics {
  const { mats, parts, bodyGroup, shadowMesh } = ctx;

  // ==================== 5. PLANTS & PRODUCE (12 BESPOKE ITEMS) ====================
  if (shape.startsWith('plant_')) {
    const metrics: CategoryBuildMetrics = {
      interactHeight: 0.52,
      handHoldScale: shape === 'plant_tree' ? 0.18 : 0.62,
    };

    if (shape === 'plant_tree') {
      shadowMesh.scale.setScalar(1.95);
      // Grounded buttress roots & lower stump (`part_stump`) so chopping leaves a clean stump!
      const stump = new THREE.Group();
      stump.name = 'part_stump';
      bodyGroup.add(stump);
      addMesh(stump, new THREE.CylinderGeometry(0.18, 0.24, 0.28, 12), mats.wood, [0, 0.14, 0]);
      // Light inner wood cut-ring top visible after chopping
      addMesh(stump, new THREE.CylinderGeometry(0.165, 0.165, 0.015, 12), mats.cream, [0, 0.28, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        addMesh(stump, new THREE.CylinderGeometry(0.05, 0.08, 0.24, 8), mats.wood, [Math.cos(a) * 0.16, 0.12, Math.sin(a) * 0.16], [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62]);
      }

      // Upper trunk, Y-branches, and layered canopy grouped under `part_upper_trunk` pivoted at stump top (y = 0.26)
      // so `state=grow` scales smoothly upward and `state=chop_fall` topples cleanly onto the ground!
      const upperTrunk = new THREE.Group();
      upperTrunk.name = 'part_upper_trunk';
      upperTrunk.position.set(0, 0.26, 0);
      bodyGroup.add(upperTrunk);
      addMesh(upperTrunk, new THREE.CylinderGeometry(0.11, 0.185, 0.72, 12), mats.wood, [0, 0.36, 0]);
      addMesh(upperTrunk, new THREE.CylinderGeometry(0.06, 0.09, 0.48, 8), mats.wood, [-0.18, 0.66, 0.06], [0.1, 0, 0.55]);
      addMesh(upperTrunk, new THREE.CylinderGeometry(0.055, 0.085, 0.45, 8), mats.wood, [0.18, 0.68, -0.05], [-0.1, 0, -0.52]);

      const crown = new THREE.Group();
      crown.position.set(0, 0.79, 0);
      upperTrunk.add(crown);
      const puffs: Array<[number, number, number, number, THREE.Material]> = [
        [0, 0.3, 0, 0.52, mats.primary],
        [-0.42, 0.14, 0.18, 0.38, mats.primary],
        [0.44, 0.16, -0.14, 0.38, mats.primary],
        [-0.2, 0.22, -0.34, 0.36, mats.secondary],
        [0.24, 0.2, 0.34, 0.35, mats.secondary],
        [0.05, 0.62, 0.08, 0.34, mats.accent],
      ];
      for (const [x, y, z, r, m] of puffs) {
        addMesh(crown, new THREE.DodecahedronGeometry(r, 1), m, [x, y, z]);
      }
      // Cute red apples/blossoms nestled in canopy
      for (const [fx, fy, fz] of [[-0.26, 0.18, 0.46], [0.34, 0.26, 0.32], [-0.36, 0.34, -0.18]] as const) {
        addMesh(crown, new THREE.SphereGeometry(0.055, 8, 8), mats.red, [fx, fy, fz]);
      }
      parts.groundedIdle = true;
      crown.userData = { swayKind: 'tree' };
      parts.swayParts.push(crown);
      return { interactHeight: 0.95, handHoldScale: 0.18 };
    }

    if (shape === 'plant_potted') {
      // Terracotta rimmed pot + dark soil + arched stems + large sculpted tropical Monstera leaves!
      const terraMat = ctx.makeMat('#c25934', { roughness: 0.78 });
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.15, 0.34, 16), terraMat, [0, 0.17, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.245, 0.235, 0.07, 16), terraMat, [0, 0.32, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 14), mats.dark, [0, 0.345, 0]);
      const foliage = new THREE.Group();
      foliage.position.set(0, 0.35, 0);
      bodyGroup.add(foliage);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const h = 0.26 + (i % 2) * 0.16;
        addCurvedTube(foliage, [[0, 0, 0], [Math.cos(a) * 0.12, h * 0.65, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, h, Math.sin(a) * 0.24]], 0.015, mats.green, 8, 6);
        addMesh(
          foliage,
          new THREE.SphereGeometry(0.16, 12, 8),
          i % 2 === 0 ? mats.primary : mats.green,
          [Math.cos(a) * 0.28, h + 0.02, Math.sin(a) * 0.28],
          [Math.sin(a) * 0.55, a, -Math.cos(a) * 0.55],
          [1.1, 0.18, 1.35]
        );
      }
      parts.groundedIdle = true;
      foliage.userData = { swayKind: 'tree' };
      parts.swayParts.push(foliage);
      return metrics;
    }

    if (shape === 'plant_flower') {
      // Lush mound of green leaves + 3 varied-height daisies with bright golden domes & 10 crisp white petals each!
      const bouquet = new THREE.Group();
      bodyGroup.add(bouquet);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addMesh(bouquet, new THREE.SphereGeometry(0.13, 10, 8), mats.green, [Math.cos(a) * 0.14, 0.08, Math.sin(a) * 0.14], [0, a, 0], [1.4, 0.35, 0.7]);
      }
      const blooms: [number, number, number, number][] = [
        [0, 0.56, 0, 1.0],
        [-0.2, 0.42, 0.12, 0.78],
        [0.2, 0.46, -0.08, 0.84],
      ];
      for (const [bx, by, bz, sc] of blooms) {
        addCurvedTube(bouquet, [[0, 0.05, 0], [bx * 0.5, by * 0.55, bz * 0.5], [bx, by, bz]], 0.018 * sc, mats.green, 8, 6);
        const head = new THREE.Group();
        head.position.set(bx, by, bz);
        head.rotation.x = 0.28;
        head.scale.setScalar(sc);
        bouquet.add(head);
        addMesh(head, new THREE.SphereGeometry(0.085, 12, 10), mats.yellow, [0, 0, 0], [0, 0, 0], [1, 0.55, 1]);
        for (let p = 0; p < 10; p++) {
          const a = (p * Math.PI * 2) / 10;
          addMesh(head, new THREE.SphereGeometry(0.068, 8, 6), mats.white, [Math.cos(a) * 0.135, 0, Math.sin(a) * 0.135], [0, -a, 0], [1.35, 0.28, 0.55]);
        }
      }
      parts.swayParts.push(bouquet);
      return metrics;
    }

    if (shape === 'plant_carrot') {
      // Ribbed bright-orange tapered carrot root w/ horizontal root crease texture + lush feathery green fronds!
      const carrotTex = ctx.makeCanvasTexture(128, 256, (c, w, h) => {
        c.fillStyle = '#f97316';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#c2410c';
        for (let y = 18; y < h; y += 22) {
          c.fillRect(10 + (y % 30), y, 42, 4);
        }
      });
      const carrotMat = ctx.makeMat('#ffffff', { map: carrotTex, roughness: 0.62 });
      const grp = new THREE.Group();
      bodyGroup.add(grp);
      addMesh(grp, new THREE.ConeGeometry(0.13, 0.46, 16), carrotMat, [0, 0.24, 0], [Math.PI, 0, 0]);
      addMesh(grp, new THREE.SphereGeometry(0.128, 12, 8), carrotMat, [0, 0.46, 0], [0, 0, 0], [1, 0.45, 1]);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addMesh(grp, new THREE.ConeGeometry(0.045, 0.26, 6), mats.green, [Math.cos(a) * 0.06, 0.58, Math.sin(a) * 0.06], [Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45]);
      }
      parts.swayParts.push(grp);
      return metrics;
    }

    if (shape === 'plant_pumpkin') {
      // Deeply ribbed 8-lobe Halloween/farm pumpkin + gnarled curved woody stem + curly green vine tendril!
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addMesh(bodyGroup, new THREE.SphereGeometry(0.19, 14, 12), mats.primary, [Math.cos(a) * 0.095, 0.2, Math.sin(a) * 0.095], [0, 0, 0], [0.85, 0.92, 0.85]);
      }
      addCurvedTube(bodyGroup, [[0, 0.36, 0], [0.02, 0.46, 0.02], [0.09, 0.51, 0.05]], 0.036, mats.wood, 10, 8);
      addCurvedTube(bodyGroup, [[0.03, 0.39, 0.03], [0.16, 0.43, 0.12], [0.24, 0.38, 0.04], [0.22, 0.44, -0.05]], 0.012, mats.green, 12, 6);
      return metrics;
    }

    if (shape === 'plant_watermelon') {
      // Oval striped watermelon (procedural dark-green zigzag stripes!) + FRESH CUT RED WEDGE WITH BLACK SEEDS right beside it!
      const melonTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
        c.fillStyle = '#22c55e';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#14532d';
        for (let x = 8; x < w; x += 26) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x + 12, 0);
          c.lineTo(x + 6, h * 0.35);
          c.lineTo(x + 14, h * 0.65);
          c.lineTo(x + 8, h);
          c.lineTo(x - 2, h);
          c.lineTo(x + 4, h * 0.65);
          c.lineTo(x - 4, h * 0.35);
          c.closePath();
          c.fill();
        }
      });
      const melonMat = ctx.makeMat('#ffffff', { map: melonTex, roughness: 0.42 });
      addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 18, 14), melonMat, [-0.1, 0.22, -0.04], [0, 0, 0], [1.28, 0.92, 0.95]);
      // Cut red watermelon wedge slice next to whole melon for INSTANT recognition!
      const slice = new THREE.Group();
      slice.position.set(0.22, 0.06, 0.2);
      slice.rotation.set(0.22, -0.55, 0);
      bodyGroup.add(slice);
      addMesh(slice, new THREE.CylinderGeometry(0.18, 0.18, 0.055, 16, 1, false, 0, Math.PI), mats.green, [0, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(slice, new THREE.CylinderGeometry(0.16, 0.16, 0.06, 14, 1, false, 0, Math.PI), mats.white, [0, 0.005, 0], [0, 0, Math.PI / 2]);
      addMesh(slice, new THREE.CylinderGeometry(0.145, 0.145, 0.066, 14, 1, false, 0, Math.PI), mats.red, [0, 0.01, 0], [0, 0, Math.PI / 2]);
      for (const [sx, sy] of [[-0.04, 0.05], [0, 0.09], [0.04, 0.05]] as const) {
        addMesh(slice, new THREE.SphereGeometry(0.012, 6, 6), mats.dark, [0, sy, sx]);
      }
      return metrics;
    }

    if (shape === 'plant_leafy') {
      // Tied bunch of crisp Vietnamese mustard greens (bó rau cải): pale cream stalks + red straw tie + fanned ruffled emerald leaves!
      const veg = new THREE.Group();
      bodyGroup.add(veg);
      addMesh(veg, new THREE.CylinderGeometry(0.11, 0.095, 0.22, 12), mats.cream, [0, 0.11, 0]);
      addMesh(veg, new THREE.TorusGeometry(0.105, 0.018, 6, 16), mats.red, [0, 0.14, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addMesh(veg, new THREE.SphereGeometry(0.14, 10, 8), i % 2 === 0 ? mats.primary : mats.green, [Math.cos(a) * 0.12, 0.34, Math.sin(a) * 0.12], [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4], [0.75, 1.35, 0.32]);
      }
      parts.swayParts.push(veg);
      return metrics;
    }

    if (shape === 'plant_cabbage') {
      // Round layered cabbage head: pale core + 8 overlapping cupped outer leaves with white midribs!
      const cab = new THREE.Group();
      bodyGroup.add(cab);
      addMesh(cab, new THREE.SphereGeometry(0.19, 14, 12), mats.cream, [0, 0.21, 0]);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addMesh(cab, new THREE.SphereGeometry(0.19, 12, 10), i % 2 === 0 ? mats.primary : mats.green, [Math.cos(a) * 0.075, 0.21, Math.sin(a) * 0.075], [Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3], [1.05, 1.08, 0.65]);
      }
      parts.swayParts.push(cab);
      return metrics;
    }

    if (shape === 'plant_potato') {
      // Mini woven farm basket overflowing with earthy speckled golden potatoes!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.24, 0.18, 0.16, 14), mats.wood, [0, 0.08, 0]);
      const spuds: [number, number, number, number][] = [
        [-0.1, 0.18, 0.05, 0.3],
        [0.11, 0.17, -0.04, -0.4],
        [0, 0.26, 0.02, 0.15],
        [-0.04, 0.17, -0.1, 0.5],
      ];
      for (const [px, py, pz, r] of spuds) {
        addMesh(bodyGroup, new THREE.SphereGeometry(0.11, 12, 10), mats.primary, [px, py, pz], [0, r, 0.2], [1.3, 0.78, 0.9]);
      }
      return metrics;
    }

    if (shape === 'plant_tomato') {
      // Glossy plump red vine tomato + distinct 5-pointed green star calyx sepals + stem!
      addMesh(bodyGroup, new THREE.SphereGeometry(0.21, 18, 14), mats.red, [0, 0.19, 0], [0, 0, 0], [1.08, 0.9, 1.08]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.022, 0.1, 8), mats.green, [0, 0.39, 0]);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        addMesh(bodyGroup, new THREE.ConeGeometry(0.036, 0.14, 5), mats.green, [Math.cos(a) * 0.06, 0.37, Math.sin(a) * 0.06], [Math.sin(a) * 1.1, a, -Math.cos(a) * 1.1]);
      }
      return metrics;
    }

    if (shape === 'plant_mango') {
      // Iconic curved asymmetric golden-yellow mango with warm coral blush + veined leaf!
      const mangoMat = ctx.makeMat('#fbbf24', { roughness: 0.36 });
      addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 16, 14), mangoMat, [0, 0.2, 0], [0, 0, 0.38], [0.88, 1.38, 0.82]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.12, 12, 10), mats.red, [0.06, 0.28, 0.06], [0, 0, 0.38], [0.8, 1.1, 0.7]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.015, 0.018, 0.1, 8), mats.wood, [-0.08, 0.44, 0], [0, 0, 0.35]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.08, 10, 8), mats.green, [0.02, 0.44, 0], [0, 0, -0.45], [1.45, 0.22, 0.65]);
      return metrics;
    }

    // Red Apple (Quả Táo Đỏ): classic twin-lobe apple profile + glossy shine + curved woody stem + green leaf!
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 16, 14), mats.red, [-0.04, 0.19, 0], [0, 0, 0.12], [0.95, 1.05, 0.98]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 16, 14), mats.red, [0.04, 0.19, 0], [0, 0, -0.12], [0.95, 1.05, 0.98]);
    addCurvedTube(bodyGroup, [[0, 0.34, 0], [0.02, 0.42, 0], [0.06, 0.46, 0]], 0.016, mats.wood, 8, 6);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.08, 10, 8), mats.green, [-0.08, 0.42, 0], [0, 0, 0.45], [1.45, 0.24, 0.68]);
    return metrics;
  }

  // ==================== 6. PROPS & OBJECTS (8 BESPOKE ITEMS) ====================
  if (shape.startsWith('prop_')) {
    shadowMesh.scale.setScalar(0.55);
    const metrics: CategoryBuildMetrics = { interactHeight: 0.45, handHoldScale: 0.64 };

    if (shape === 'prop_cup') {
      // Porcelain saucer + sculpted ceramic teacup with gold rim + steaming amber tea + C-handle!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.21, 0.14, 0.032, 20), mats.white, [0, 0.016, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.105, 0.22, 18), mats.primary, [0, 0.14, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.14, 0.012, 8, 20), mats.yellow, [0, 0.25, 0], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.125, 0.125, 0.02, 16), mats.wood, [0, 0.225, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.072, 0.019, 8, 16, Math.PI), mats.primary, [0.135, 0.14, 0], [0, 0, -Math.PI / 2]);
      parts.groundedIdle = true;
      // Continuous curling rising steam puffs from hot tea
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        const puffMat = ctx.makeMat('#f8fafc', {
          roughness: 0.92,
          transparent: true,
          opacity: 0.44,
        });
        const puff = addMesh(
          bodyGroup,
          new THREE.SphereGeometry(0.026 + (s % 2) * 0.008, 8, 6),
          puffMat,
          [Math.cos(a) * 0.032, 0.27, Math.sin(a) * 0.032]
        );
        puff.castShadow = false;
        puff.userData = {
          baseX: Math.cos(a) * 0.032,
          baseY: 0.27,
          baseZ: Math.sin(a) * 0.032,
          riseH: 0.28,
          driftR: 0.036,
          phase: s / 4,
          baseScale: 0.9,
          baseOpacity: 0.44,
        };
        parts.smokePlumes.push(puff);
      }
      return metrics;
    }

    if (shape === 'prop_bowl') {
      // Traditional blue-and-white Vietnamese ceramic rice bowl + mound of fluffy white rice + PAIR OF CHOPSTICKS!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.1, 0.095, 0.04, 16), mats.white, [0, 0.02, 0]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), mats.white, [0, 0.21, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.195, 0.014, 8, 22), mats.blue, [0, 0.2, 0], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.cream, [0, 0.19, 0], [0, 0, 0], [1, 0.65, 1]);
      // Pair of tapered bamboo chopsticks resting cleanly across rim!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.008, 0.014, 0.48, 8), mats.wood, [0.02, 0.24, 0.06], [0, 0.08, Math.PI / 2 - 0.06]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.008, 0.014, 0.48, 8), mats.wood, [0.02, 0.24, 0.11], [0, -0.05, Math.PI / 2 - 0.06]);
      return metrics;
    }

    if (shape === 'prop_backpack') {
      // Rounded travel backpack: main compartment, zippered front pocket, brass zipper pulls, side water bottle pocket, top haul loop & twin padded shoulder straps!
      addMesh(bodyGroup, new THREE.CapsuleGeometry(0.2, 0.26, 10, 16), mats.primary, [0, 0.29, 0], [0, 0, 0], [1.15, 1, 0.68]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.22, 0.09), mats.secondary, [0, 0.19, 0.16]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.022, 0.02), mats.yellow, [0, 0.27, 0.21]);
      // Side water bottle in mesh pocket!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12), mats.blue, [0.25, 0.2, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), mats.white, [0.25, 0.32, 0]);
      // Top carry loop + twin shoulder straps on back
      addMesh(bodyGroup, new THREE.TorusGeometry(0.075, 0.018, 8, 14, Math.PI), mats.dark, [0, 0.56, 0]);
      for (const side of [-1, 1]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 0.4, 0.04), mats.dark, [side * 0.12, 0.28, -0.15]);
      }
      return metrics;
    }

    if (shape === 'prop_umbrella') {
      // Articulated 8-panel alternating-color umbrella with hinged ribs, sliding runner collar, ferrule & J-hook handle!
      // Bottom of J-hook rests cleanly near y = 0.01; crown hub sits at y = 0.84.
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.017, 0.017, 0.78, 10), mats.chrome, [0, 0.47, 0]);
      // Pointed top ferrule tip + crown hub cap
      addMesh(bodyGroup, new THREE.ConeGeometry(0.024, 0.13, 8), mats.chrome, [0, 0.91, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.035, 10), mats.dark, [0, 0.84, 0]);
      // Curved J-hook wooden handle at bottom
      addMesh(bodyGroup, new THREE.TorusGeometry(0.062, 0.02, 8, 14, Math.PI), mats.wood, [0.062, 0.085, 0], [0, 0, Math.PI]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8), mats.wood, [0, 0.12, 0]);

      // Sliding runner collar along shaft (slides up when open, down when folded)
      const slider = new THREE.Group();
      slider.position.set(0, 0.68, 0);
      bodyGroup.add(slider);
      addMesh(slider, new THREE.CylinderGeometry(0.034, 0.034, 0.055, 10), mats.dark, [0, 0, 0]);
      parts.umbrellaSlider = slider;

      // Double-sided gore materials so inside & outside of canopy render crisply from every camera angle
      const gorePrimary = ctx.makeMat(ctx.primaryHex, { roughness: 0.48, side: THREE.DoubleSide });
      const goreAlt = ctx.makeMat('#f8fafc', { roughness: 0.48, side: THREE.DoubleSide });

      // Build 8 individually hinged rib + arched fabric gore wedges pivoted at crown y = 0.84
      parts.umbrellaPanels = parts.umbrellaPanels ?? [];
      for (let i = 0; i < 8; i++) {
        const yaw = (i * Math.PI * 2) / 8;
        const ribYaw = new THREE.Group();
        ribYaw.position.set(0, 0.84, 0);
        ribYaw.rotation.y = yaw;
        bodyGroup.add(ribYaw);

        const panelPivot = new THREE.Group();
        // Default open angle (-1.14 rad rotates -Y ribs outward along +Z into full dome!)
        panelPivot.rotation.x = -1.14;
        ribYaw.add(panelPivot);

        // Curved fabric gore triangle-strip (apex at crown, arched mid-bow, scalloped outer rim)
        const goreGeo = new THREE.BufferGeometry();
        const verts = new Float32Array([
          // Upper triangle (crown apex -> mid left & mid right, bowed outward in +Z)
          0, 0, 0.008,
          -0.115, -0.26, 0.055,
          0.115, -0.26, 0.055,
          // Lower quad left triangle
          -0.115, -0.26, 0.055,
          -0.215, -0.51, 0.015,
          0.115, -0.26, 0.055,
          // Lower quad right triangle
          0.115, -0.26, 0.055,
          -0.215, -0.51, 0.015,
          0.215, -0.51, 0.015,
        ]);
        goreGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        goreGeo.computeVertexNormals();
        addMesh(panelPivot, goreGeo, i % 2 === 0 ? gorePrimary : goreAlt);

        // Slender chrome rib spine + decorative outer tip bead
        addMesh(panelPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.52, 6), mats.chrome, [0, -0.26, 0.01]);
        addMesh(panelPivot, new THREE.SphereGeometry(0.014, 6, 6), mats.chrome, [0, -0.52, 0.015]);

        parts.umbrellaPanels.push(panelPivot);
      }
      return { interactHeight: 0.55, handHoldScale: 0.52 };
    }

    if (shape === 'prop_ball') {
      // Classic Telstar Black-Pentagon & White-Hexagon SOCCER BALL with 12 true 3D raised black pentagon panels!
      const ballTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
        c.fillStyle = '#f8fafc';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#cbd5e1';
        c.lineWidth = 2;
        for (let x = 0; x < w; x += 32) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, h);
          c.stroke();
        }
        for (let y = 0; y < h; y += 32) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
      });
      const ballMat = ctx.makeMat('#ffffff', { map: ballTex, roughness: 0.42 });
      const ball = new THREE.Group();
      ball.position.y = 0.22;
      bodyGroup.add(ball);
      addMesh(ball, new THREE.SphereGeometry(0.22, 22, 18), ballMat);

      // 12 classic icosahedral black pentagon patches hugging the sphere surface!
      const phi = (1 + Math.sqrt(5)) / 2;
      const dirs: [number, number, number][] = [
        [0, 1, phi], [0, -1, phi], [0, 1, -phi], [0, -1, -phi],
        [1, phi, 0], [-1, phi, 0], [1, -phi, 0], [-1, -phi, 0],
        [phi, 0, 1], [-phi, 0, 1], [phi, 0, -1], [-phi, 0, -1],
      ];
      const upVec = new THREE.Vector3(0, 1, 0);
      for (const [dx, dy, dz] of dirs) {
        const normal = new THREE.Vector3(dx, dy, dz).normalize();
        const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.014, 5), mats.dark);
        patch.position.copy(normal).multiplyScalar(0.216);
        patch.quaternion.setFromUnitVectors(upVec, normal);
        patch.castShadow = true;
        patch.receiveShadow = true;
        ball.add(patch);
      }

      parts.rotors.push(ball);
      return metrics;
    }

    if (shape === 'prop_clock') {
      // Classic Wall Clock with wood/brass bezel + PROCEDURAL 1–12 NUMBERED CLOCK DIAL + hour, minute & red second hands!
      const dialTex = ctx.makeCanvasTexture(256, 256, (c, w, h) => {
        c.fillStyle = '#fffbeb';
        c.fillRect(0, 0, w, h);
        const cx = w / 2;
        const cy = h / 2;
        for (let i = 0; i < 60; i++) {
          const a = (i * Math.PI * 2) / 60;
          const major = i % 5 === 0;
          c.strokeStyle = '#1e293b';
          c.lineWidth = major ? 5 : 2;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * (major ? 96 : 106), cy + Math.sin(a) * (major ? 96 : 106));
          c.lineTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116);
          c.stroke();
        }
        c.fillStyle = '#0f172a';
        c.font = 'bold 26px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (let hNum = 1; hNum <= 12; hNum++) {
          const a = (hNum * Math.PI) / 6 - Math.PI / 2;
          c.fillText(String(hNum), cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
        }
      });
      const dialMat = ctx.makeMat('#ffffff', { map: dialTex, roughness: 0.35 });

      addMesh(bodyGroup, new THREE.CylinderGeometry(0.27, 0.27, 0.075, 24), mats.wood, [0, 0.32, 0], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.26, 0.02, 8, 24), mats.yellow, [0, 0.32, 0.03]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.23, 0.23, 0.082, 24), dialMat, [0, 0.32, 0.002], [Math.PI / 2, Math.PI, 0]);
      // Hour hand (fixed at 10 o'clock) + rotating minute/second assembly!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.022, 0.11, 0.015), mats.dark, [-0.035, 0.35, 0.052], [0, 0, 0.72]);
      const hand = new THREE.Group();
      hand.position.set(0, 0.32, 0.06);
      bodyGroup.add(hand);
      addMesh(hand, new THREE.BoxGeometry(0.016, 0.17, 0.014), mats.dark, [0, 0.065, 0]);
      addMesh(hand, new THREE.BoxGeometry(0.008, 0.19, 0.016), mats.red, [0, 0.075, 0.006]);
      addMesh(hand, new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), mats.yellow, [0, 0, 0.006], [Math.PI / 2, 0, 0]);
      parts.rotors.push(hand);
      return metrics;
    }

    if (shape === 'prop_gift') {
      // Festive Gift Box: wrapped box + crossed satin ribbons + hinged lid + lush 4-loop sculpted bow!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.38, 0.32, 0.38), mats.primary, [0, 0.16, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.4, 0.33, 0.085), mats.yellow, [0, 0.16, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.085, 0.33, 0.4), mats.yellow, [0, 0.16, 0]);
      const lid = new THREE.Group();
      lid.position.set(0, 0.33, -0.19);
      bodyGroup.add(lid);
      addMesh(lid, new THREE.BoxGeometry(0.42, 0.08, 0.42), mats.primary, [0, 0.02, 0.19]);
      addMesh(lid, new THREE.BoxGeometry(0.43, 0.085, 0.085), mats.yellow, [0, 0.02, 0.19]);
      addMesh(lid, new THREE.BoxGeometry(0.085, 0.085, 0.43), mats.yellow, [0, 0.02, 0.19]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        addMesh(lid, new THREE.TorusGeometry(0.075, 0.026, 8, 14), mats.yellow, [Math.cos(a) * 0.06, 0.095, 0.19 + Math.sin(a) * 0.06], [0.4, a, 0]);
      }
      addMesh(lid, new THREE.SphereGeometry(0.042, 10, 8), mats.yellow, [0, 0.09, 0.19]);
      parts.doors.push(lid);
      return metrics;
    }

    if (shape === 'prop_flip_counter') {
      // Split-Flap Counter Board: sturdy twin A-frame metal legs + charcoal cabinet + dynamic Canvas2D counter face + hinged flip flap!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.05, 0.34), mats.dark, [0, 0.025, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.72, 10), mats.metal, [-0.34, 0.38, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.72, 10), mats.metal, [0.34, 0.38, 0]);
      // Cabinet housing
      addMesh(bodyGroup, new THREE.BoxGeometry(1.04, 0.78, 0.14), mats.dark, [0, 1.06, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.08, 0.04, 0.17), mats.metal, [0, 1.46, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.08, 0.04, 0.17), mats.metal, [0, 0.66, 0]);
      // Front dynamic counter face (updated by DiegeticSurface3D.ts)
      const faceMat = ctx.makeMat('#ffffff', { roughness: 0.32, metalness: 0.08 });
      const face = addMesh(bodyGroup, new THREE.PlaneGeometry(0.96, 0.70), faceMat, [0, 1.06, 0.074]);
      face.name = 'part_counter_face';
      // Mechanical hinged split-flap bar across the numeric center seam
      const flapHinge = new THREE.Group();
      flapHinge.name = 'part_flap_hinge';
      flapHinge.position.set(0, 0.96, 0.082);
      bodyGroup.add(flapHinge);
      addMesh(flapHinge, new THREE.BoxGeometry(0.84, 0.028, 0.014), mats.dark, [0, -0.014, 0]);
      return metrics;
    }

    if (shape === 'prop_phone_display') {
      // Sleek 3D Smartphone: rounded metallic chassis + rear dual-camera island + glowing front screen (`part_phone_screen`)
      const chassisMat = ctx.makeMat('#1e293b', { roughness: 0.25, metalness: 0.72 });
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.46, 0.026), chassisMat, [0, 0.23, 0]);
      // Camera island on back
      addMesh(bodyGroup, new THREE.BoxGeometry(0.085, 0.095, 0.012), mats.dark, [-0.055, 0.38, -0.016]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.014, 12), mats.metal, [-0.055, 0.405, -0.02], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.014, 12), mats.metal, [-0.055, 0.358, -0.02], [Math.PI / 2, 0, 0]);
      // Side buttons
      addMesh(bodyGroup, new THREE.BoxGeometry(0.01, 0.06, 0.012), mats.metal, [0.123, 0.29, 0]);
      // Dynamic glowing front screen
      const screenMat = ctx.makeMat('#ffffff', {
        roughness: 0.16,
        metalness: 0.05,
        emissive: '#312e81',
        emissiveIntensity: 0.22,
      });
      const screen = addMesh(bodyGroup, new THREE.PlaneGeometry(0.214, 0.426), screenMat, [0, 0.23, 0.0145]);
      screen.name = 'part_phone_screen';
      return metrics;
    }

    if (shape === 'prop_traffic_light') {
      // Street Traffic Light: concrete base + tall steel pole + hooded 3-lens signal head (red/yellow/green)
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.26, 0.12, 12), mats.dark, [0, 0.06, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.072, 2.35, 12), mats.metal, [0, 1.24, 0]);
      // Signal box housing
      addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.86, 0.24), mats.dark, [0, 2.34, 0.06]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.35, 0.89, 0.04), mats.yellow, [0, 2.34, -0.05]);

      const bulbSpecs: Array<{ name: string; color: string; y: number; emissiveIntensity: number }> = [
        { name: 'part_light_red', color: '#ef4444', y: 2.60, emissiveIntensity: 0.08 },
        { name: 'part_light_yellow', color: '#facc15', y: 2.34, emissiveIntensity: 0.08 },
        { name: 'part_light_green', color: '#22c55e', y: 2.08, emissiveIntensity: 1.45 },
      ];
      for (const spec of bulbSpecs) {
        const bulbMat = ctx.makeMat(spec.color, {
          emissive: spec.color,
          emissiveIntensity: spec.emissiveIntensity,
          roughness: 0.22,
        });
        const bulb = addMesh(bodyGroup, new THREE.SphereGeometry(0.086, 16, 12), bulbMat, [0, spec.y, 0.165]);
        bulb.name = spec.name;
        // Weather visor hood above each lens
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.102, 0.102, 0.12, 12, 1, true, -Math.PI * 0.5, Math.PI), mats.dark, [0, spec.y + 0.015, 0.21], [Math.PI / 2, 0, 0]);
      }
      return metrics;
    }

    if (shape === 'prop_window_blinds') {
      // Interactive Venetian Window Blinds: perimeter window frame + pale sky glass backing + top headrail + 9 rotatable slats + pull cord tassel!
      const frameMat = mats.wood;
      // Outer window casing (grounded via sill base)
      addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.07, 0.12), frameMat, [0, 0.035, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.07, 0.12), frameMat, [0, 1.24, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 1.24, 0.11), frameMat, [-0.56, 0.64, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 1.24, 0.11), frameMat, [0.56, 0.64, 0]);
      // Translucent glass pane behind blinds
      const glassMat = ctx.makeMat('#bae6fd', {
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.34,
      });
      glassMat.depthWrite = false;
      addMesh(bodyGroup, new THREE.PlaneGeometry(1.06, 1.14), glassMat, [0, 0.64, -0.02]);
      // Top steel headrail
      addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.055, 0.06), mats.metal, [0, 1.18, 0.03]);
      // 9 rotatable horizontal Venetian slats
      const slatMat = ctx.makeMat('#f1f5f9', { roughness: 0.42 });
      for (let i = 0; i < 9; i++) {
        const slatY = 0.16 + i * 0.11;
        const slat = addMesh(bodyGroup, new THREE.BoxGeometry(1.02, 0.012, 0.072), slatMat, [0, slatY, 0.035]);
        slat.name = `part_blind_slat_${i}`;
        slat.userData.basePosY = slatY;
      }
      // Side pull cord & weighted wooden tassel
      const cordGroup = new THREE.Group();
      cordGroup.name = 'part_blind_cord';
      cordGroup.position.set(0.46, 0.72, 0.075);
      cordGroup.userData.basePosY = 0.72;
      bodyGroup.add(cordGroup);
      addMesh(cordGroup, new THREE.CylinderGeometry(0.008, 0.008, 0.86, 8), mats.white, [0, 0.02, 0]);
      addMesh(cordGroup, new THREE.ConeGeometry(0.026, 0.065, 10), mats.wood, [0, -0.43, 0]);
      return metrics;
    }

    if (shape === 'prop_diegetic_sign') {
      // Custom Diegetic Street / Warning / Label Sign: grounded steel base + tall post + double-bolted sign plate (`part_sign_face`)
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.20, 0.24, 0.08, 12), mats.dark, [0, 0.04, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.048, 1.68, 10), mats.metal, [0, 0.88, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.76, 0.045), mats.metal, [0, 1.62, 0.04]);
      const signFaceMat = ctx.makeMat('#ffffff', { roughness: 0.34, metalness: 0.06 });
      const signFace = addMesh(bodyGroup, new THREE.PlaneGeometry(0.72, 0.72), signFaceMat, [0, 1.62, 0.066]);
      signFace.name = 'part_sign_face';
      return metrics;
    }

    if (shape === 'prop_marquee_arrow') {
      // Flashing Broadway/Roadside Neon Marquee Arrow Sign: heavy pedestal + support post + red arrow signboard + 14 chasing light bulbs (`part_bulb_0..13`) + dynamic text face (`part_marquee_face`)!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.26, 0.32, 0.10, 14), mats.dark, [0, 0.05, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.05, 0.06, 1.72, 12), mats.metal, [0, 0.90, 0]);
      // Red steel marquee body + directional triangular arrow tip on right side!
      addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.56, 0.12), mats.red, [-0.08, 1.76, 0.04]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.42, 0.44, 3), mats.red, [0.68, 1.76, 0.04], [0, 0, -Math.PI / 2], [1, 1, 0.26]);
      const faceMat = ctx.makeMat('#ffffff', { roughness: 0.25, emissive: '#ef4444', emissiveIntensity: 0.18 });
      const face = addMesh(bodyGroup, new THREE.PlaneGeometry(1.06, 0.44), faceMat, [-0.08, 1.76, 0.105]);
      face.name = 'part_marquee_face';
      // 14 glowing marquee bulbs lining top and bottom border
      for (let i = 0; i < 14; i++) {
        const isTop = i < 7;
        const col = i % 7;
        const bx = -0.58 + col * 0.185;
        const by = isTop ? 2.02 : 1.50;
        const bMat = ctx.makeMat('#fef08a', { emissive: '#facc15', emissiveIntensity: i % 2 === 0 ? 1.8 : 0.15, roughness: 0.18 });
        const bulb = addMesh(bodyGroup, new THREE.SphereGeometry(0.036, 10, 8), bMat, [bx, by, 0.115]);
        bulb.name = `part_bulb_${i}`;
        parts.lights.push(bulb);
      }
      return metrics;
    }

    if (shape === 'prop_speed_radar') {
      // Roadside Digital Speed Radar Sign: weighted steel base + pole + solar panel cap + LED speed display (`part_radar_face`)!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.10, 0.46), mats.dark, [0, 0.05, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.046, 0.054, 1.48, 12), mats.metal, [0, 0.78, 0]);
      // Cabinet housing + top mini solar panel
      addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.96, 0.14), mats.dark, [0, 1.54, 0.04]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.66, 0.03, 0.28), mats.blue, [0, 2.08, 0.02], [0.28, 0, 0]);
      const radarMat = ctx.makeMat('#ffffff', { roughness: 0.28, emissive: '#facc15', emissiveIntensity: 0.16 });
      const radarFace = addMesh(bodyGroup, new THREE.PlaneGeometry(0.68, 0.88), radarMat, [0, 1.54, 0.115]);
      radarFace.name = 'part_radar_face';
      return metrics;
    }

    if (shape === 'prop_ladder') {
      // Tall 7-rung freestanding/leaning extension ladder with rubber safety feet and semantic climb anchors!
      const railH = 2.15;
      for (const side of [-1, 1]) {
        // Side rail tilted slightly backward for realistic leaning silhouette
        addMesh(bodyGroup, new THREE.BoxGeometry(0.048, railH, 0.075), mats.chrome, [side * 0.22, railH * 0.5, 0], [-0.14, 0, 0]);
        // Non-slip rubber base foot flush on y = 0
        addMesh(bodyGroup, new THREE.BoxGeometry(0.068, 0.05, 0.10), mats.dark, [side * 0.22, 0.025, 0.15]);
      }
      for (let r = 0; r < 7; r++) {
        const ry = 0.26 + r * 0.28;
        const rz = 0.11 - r * 0.038;
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), mats.metal, [0, ry, rz], [0, 0, Math.PI / 2]);
      }
      bodyGroup.userData.anchors = {
        gripL: [-0.22, 1.24, 0.04],
        gripR: [0.22, 1.24, 0.04],
        footL: [-0.14, 0.54, 0.08],
        footR: [0.14, 0.54, 0.08],
        climbTopY: 2.05,
        climbStepY: 0.28,
        climbWidthX: 0.44,
        climbFrontZ: 0.06,
      };
      return { interactHeight: 1.1, handHoldScale: 0.22 };
    }

    if (shape === 'prop_lawn_chair') {
      // Classic Folding Camp / Lawn Lounge Chair: aluminum X-frame, striped canvas seat & reclined backrest, twin armrests + cup holder + reclined seat anchor!
      parts.groundedIdle = true;
      for (const side of [-1, 1]) {
        // Crossed folding aluminum X-legs grounded at y = 0
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8), mats.chrome, [side * 0.26, 0.22, 0], [0.58, 0, 0]);
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8), mats.chrome, [side * 0.26, 0.22, 0], [-0.58, 0, 0]);
        // Vertical armrest posts + canvas armrest strap
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8), mats.chrome, [side * 0.27, 0.50, 0.20]);
        addMesh(bodyGroup, new THREE.BoxGeometry(0.075, 0.025, 0.46), mats.primary, [side * 0.28, 0.62, 0.0]);
      }
      // Mesh cup holder on right armrest!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.04, 0.085, 10, 1, true), mats.dark, [0.28, 0.58, 0.26]);
      // Seat canvas + reclined backrest canvas + white racing stripe accent
      addMesh(bodyGroup, new THREE.BoxGeometry(0.52, 0.045, 0.46), mats.primary, [0, 0.40, 0.02]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.52, 0.048, 0.12), mats.white, [0, 0.405, 0.02]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.52, 0.58, 0.045), mats.primary, [0, 0.66, -0.25], [-0.32, 0, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.58, 0.048), mats.white, [0, 0.66, -0.245], [-0.32, 0, 0]);
      bodyGroup.userData.anchors = {
        seat: [0, 0.42, 0.02],
        gripL: [-0.28, 0.63, 0.08],
        gripR: [0.28, 0.63, 0.08],
        seatLeanRad: -0.34,
      };
      return { seatHeight: 0.42, interactHeight: 0.56, handHoldScale: 0.22 };
    }

    // Ornate Antique Golden Key (Chìa Khóa Vàng Cổ): clover-leaf filigree bow + turned collar + notched ward teeth!
    const goldMat = ctx.makeMat('#f59e0b', { roughness: 0.24, metalness: 0.85 });
    for (const [kx, ky] of [[0, 0.5], [-0.07, 0.42], [0.07, 0.42]] as const) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.068, 0.022, 8, 16), goldMat, [kx, ky, 0]);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.032, 0.05, 12), goldMat, [0, 0.34, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.026, 0.026, 0.32, 12), goldMat, [0, 0.17, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.11, 0.042, 0.028), goldMat, [0.06, 0.12, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.075, 0.036, 0.028), goldMat, [0.045, 0.075, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.11, 0.042, 0.028), goldMat, [0.06, 0.03, 0]);
    return metrics;
  }

  // ==================== 7. FURNITURE (8 BESPOKE ITEMS) ====================
  if (shape.startsWith('furn_')) {
    shadowMesh.scale.setScalar(1.38);
    parts.groundedIdle = true;

    const woodTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = ctx.primaryHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(42, 22, 8, 0.28)';
      c.lineWidth = 3;
      for (let y = 8; y < h; y += 14) {
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(w * 0.33, y + 4, w * 0.66, y - 4, w, y);
        c.stroke();
      }
    });
    const woodGrainMat = ctx.makeMat('#ffffff', { map: woodTex, roughness: 0.72 });

    if (shape === 'furn_table') {
      // Crafted wooden dining table: plank tabletop w/ grain, recessed apron rails, 4 tapered legs & crossbar stretcher!
      addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.075, 0.72), woodGrainMat, [0, 0.68, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.04, 0.08, 0.58), mats.secondary, [0, 0.61, 0]);
      for (const [lx, lz] of [[-0.48, -0.26], [0.48, -0.26], [-0.48, 0.26], [0.48, 0.26]] as const) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.044, 0.032, 0.64, 10), mats.secondary, [lx, 0.32, lz]);
      }
      addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 0.035, 0.04), mats.secondary, [0, 0.16, 0]);
      return { interactHeight: 0.74, handHoldScale: 0.2 };
    }

    if (shape === 'furn_chair') {
      // Classic wooden spindle-back chair: contoured seat, 4 legs w/ side stretchers, twin side posts, 3 vertical slats & curved crest rail!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.5, 0.065, 0.5), woodGrainMat, [0, 0.44, 0]);
      for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.025, 0.43, 10), mats.secondary, [lx, 0.215, lz]);
      }
      // Side stretchers
      addMesh(bodyGroup, new THREE.BoxGeometry(0.028, 0.032, 0.38), mats.secondary, [-0.2, 0.14, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.028, 0.032, 0.38), mats.secondary, [0.2, 0.14, 0]);
      // Slatted backrest (posts + 3 vertical spindles + curved top crest rail!)
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10), mats.secondary, [-0.2, 0.7, -0.21], [-0.08, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10), mats.secondary, [0.2, 0.7, -0.21], [-0.08, 0, 0]);
      for (const sx of [-0.1, 0, 0.1]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.036, 0.42, 0.022), woodGrainMat, [sx, 0.68, -0.215], [-0.08, 0, 0]);
      }
      addMesh(bodyGroup, new THREE.BoxGeometry(0.48, 0.085, 0.05), woodGrainMat, [0, 0.93, -0.235]);
      return { seatHeight: 0.47, interactHeight: 0.58, handHoldScale: 0.22 };
    }

    if (shape === 'furn_sofa') {
      // Plush 3-seater living-room sofa: wooden bun feet, 3 separate plump seat cushions, 3 tufted back cushions, rolled armrests & 2 contrast throw pillows!
      shadowMesh.scale.set(2.1, 1.25, 1);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.5, 0.18, 0.72), mats.secondary, [0, 0.16, 0]);
      for (const [fx, fz] of [[-0.68, 0.28], [0.68, 0.28], [-0.68, -0.28], [0.68, -0.28]] as const) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.032, 0.1, 10), mats.wood, [fx, 0.05, fz]);
      }
      // 3 plump separate seat cushions + 3 plush backrest cushions
      for (const cx of [-0.46, 0, 0.46]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.44, 0.17, 0.62), mats.primary, [cx, 0.33, 0.04]);
        addMesh(bodyGroup, new THREE.BoxGeometry(0.44, 0.38, 0.2), mats.primary, [cx, 0.6, -0.24], [-0.12, 0, 0]);
      }
      // Rolled armrests on both sides
      for (const side of [-1, 1]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.36, 0.72), mats.secondary, [side * 0.76, 0.38, 0]);
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.1, 0.1, 0.74, 12), mats.primary, [side * 0.76, 0.56, 0], [Math.PI / 2, 0, 0]);
      }
      // 2 tilted colorful decorative throw pillows!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.26, 0.26, 0.11), mats.yellow, [-0.52, 0.52, -0.05], [-0.15, 0.35, 0.12]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.24, 0.11), mats.accent, [0.54, 0.51, -0.06], [-0.15, -0.32, -0.1]);
      return { seatHeight: 0.42, interactHeight: 0.58, handHoldScale: 0.18 };
    }

    if (shape === 'furn_bed') {
      // Cozy Bed: slatted wooden headboard & footboard, quilted white mattress, folded contrast duvet blanket, 2 plump pillows!
      shadowMesh.scale.set(2.15, 1.65, 1);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.24, 0.2, 1.78), mats.wood, [0, 0.2, 0]);
      for (const [lx, lz] of [[-0.58, 0.85], [0.58, 0.85], [-0.58, -0.85], [0.58, -0.85]] as const) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.05, 0.045, 0.55, 10), mats.wood, [lx, 0.27, lz]);
      }
      // Headboard w/ vertical slats & top cap rail
      addMesh(bodyGroup, new THREE.BoxGeometry(1.28, 0.09, 0.1), mats.wood, [0, 0.86, -0.86]);
      for (let i = -3; i <= 3; i++) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.11, 0.54, 0.05), mats.secondary, [i * 0.17, 0.56, -0.86]);
      }
      // White mattress + folded cozy duvet blanket + turned-back sheet + 2 soft pillows
      addMesh(bodyGroup, new THREE.BoxGeometry(1.14, 0.2, 1.66), mats.white, [0, 0.38, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.18, 0.22, 1.12), mats.primary, [0, 0.4, 0.28]);
      addMesh(bodyGroup, new THREE.BoxGeometry(1.19, 0.06, 0.2), mats.cream, [0, 0.51, -0.22]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 14, 10), mats.white, [-0.28, 0.53, -0.6], [0, 0, 0], [1.05, 0.45, 0.72]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 14, 10), mats.white, [0.28, 0.53, -0.6], [0, 0, 0], [1.05, 0.45, 0.72]);
      return { seatHeight: 0.48, interactHeight: 0.58, handHoldScale: 0.16 };
    }

    if (shape === 'furn_cabinet') {
      // Classic Double-Door Wooden Wardrobe: crown cornice, inset beveled door panels, brass knobs, bottom storage drawers!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 1.44, 0.5), woodGrainMat, [0, 0.72, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.98, 0.08, 0.56), mats.secondary, [0, 1.45, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.08, 0.54), mats.secondary, [0, 0.04, 0]);
      // Hinged left door w/ raised panel & brass knob
      const door = new THREE.Group();
      door.position.set(-0.44, 0.88, 0.25);
      bodyGroup.add(door);
      addMesh(door, new THREE.BoxGeometry(0.42, 0.96, 0.04), mats.secondary, [0.21, 0, 0.02]);
      addMesh(door, new THREE.BoxGeometry(0.32, 0.82, 0.05), woodGrainMat, [0.21, 0, 0.025]);
      addMesh(door, new THREE.SphereGeometry(0.032, 10, 8), mats.yellow, [0.36, 0, 0.065]);
      parts.doors.push(door);
      // Right door + bottom drawer w/ twin brass pulls
      addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.96, 0.04), mats.secondary, [0.22, 0.88, 0.27]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.82, 0.05), woodGrainMat, [0.22, 0.88, 0.275]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.032, 10, 8), mats.yellow, [0.07, 0.88, 0.315]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.84, 0.26, 0.05), mats.secondary, [0, 0.22, 0.27]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.026, 8, 8), mats.yellow, [-0.18, 0.22, 0.31]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.026, 8, 8), mats.yellow, [0.18, 0.22, 0.31]);
      return { interactHeight: 0.86, handHoldScale: 0.18 };
    }

    if (shape === 'furn_lamp') {
      // Cozy Bedside Table Lamp: turned ceramic vase base, brass neck & pull-chain, pleated glowing warm fabric lampshade!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.15, 0.19, 0.05, 18), mats.yellow, [0, 0.025, 0]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.16, 16, 12), mats.primary, [0, 0.22, 0], [0, 0, 0], [1, 1.25, 1]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.045, 0.24, 12), mats.yellow, [0, 0.46, 0]);
      // Warm glowing bulb + open conical pleated fabric lampshade + brass pull-chain!
      const bulb = addMesh(bodyGroup, new THREE.SphereGeometry(0.07, 12, 10), mats.emissiveWarm, [0, 0.58, 0]);
      const shade = addMesh(bodyGroup, new THREE.CylinderGeometry(0.16, 0.28, 0.32, 20, 1, true), mats.emissiveWarm, [0, 0.66, 0]);
      shade.material = ctx.makeMat('#fef3c7', {
        emissive: '#f59e0b',
        emissiveIntensity: 0.55,
        side: THREE.DoubleSide,
      });
      parts.lights.push(bulb, shade);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), mats.yellow, [0.11, 0.44, 0.04]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.018, 8, 8), mats.yellow, [0.11, 0.35, 0.04]);
      return { interactHeight: 0.55, handHoldScale: 0.42 };
    }

    if (shape === 'furn_fan') {
      // Standing Electric Fan: weighted base with 4 speed push-buttons, chrome telescoping pole, motor drum, wire safety cage rings & 3 sculpted spinning blades!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.25, 0.07, 18), mats.white, [0, 0.035, 0]);
      const btnColors = [mats.red, mats.blue, mats.blue, mats.blue];
      for (let i = 0; i < 4; i++) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.035, 0.025, 0.045), btnColors[i]!, [-0.075 + i * 0.05, 0.078, 0.14]);
      }
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.038, 0.78, 12), mats.chrome, [0, 0.45, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.09, 0.07, 0.2, 14), mats.white, [0, 0.9, -0.06], [Math.PI / 2, 0, 0]);
      // Protective wire safety cage (outer hoop + inner ring + 4 wire struts)
      addMesh(bodyGroup, new THREE.TorusGeometry(0.3, 0.018, 8, 24), mats.chrome, [0, 0.9, 0.07]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.17, 0.01, 6, 20), mats.chrome, [0, 0.9, 0.095]);
      for (let i = 0; i < 4; i++) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.007, 0.007, 0.58, 6), mats.chrome, [0, 0.9, 0.09], [0, 0, (i * Math.PI) / 4]);
      }
      // 3 sculpted curved fan blades rotating cleanly inside cage!
      const blades = new THREE.Group();
      blades.position.set(0, 0.9, 0.06);
      bodyGroup.add(blades);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        addMesh(blades, new THREE.SphereGeometry(0.14, 10, 8), mats.primary, [Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0], [0.22, 0, -a], [0.75, 1.0, 0.15]);
      }
      addMesh(blades, new THREE.CylinderGeometry(0.055, 0.06, 0.05, 12), mats.accent, [0, 0, 0.015], [Math.PI / 2, 0, 0]);
      parts.rotors.push(blades);
      return { interactHeight: 0.85, handHoldScale: 0.22 };
    }

    // Multi-tier Bookshelf (Kệ Sách Nhiều Tầng): framed wood bookcase filled with varied-height colorful upright & leaning books + mini globe!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 1.44, 0.04), mats.secondary, [0, 0.72, -0.15]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 1.44, 0.34), woodGrainMat, [side * 0.44, 0.72, 0]);
    }
    const bookColors = [mats.red, mats.blue, mats.yellow, mats.green, mats.accent, mats.primary];
    for (let r = 0; r < 4; r++) {
      const sy = 0.08 + r * 0.42;
      addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 0.05, 0.35), woodGrainMat, [0, sy, 0]);
      if (r < 3) {
        for (let b = 0; b < 7; b++) {
          const bh = 0.22 + ((r * 7 + b) % 3) * 0.045;
          const lean = b === 6 ? -0.22 : 0;
          addMesh(
            bodyGroup,
            new THREE.BoxGeometry(0.085, bh, 0.22),
            bookColors[(r * 3 + b) % bookColors.length]!,
            [-0.31 + b * 0.1, sy + 0.025 + bh / 2, 0.02],
            [0, 0, lean]
          );
        }
      }
    }
    // Decorative mini potted succulent on top shelf!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.06, 0.1, 12), mats.red, [0.26, 1.41, 0]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.09, 0), mats.green, [0.26, 1.5, 0]);
    return { interactHeight: 0.86, handHoldScale: 0.18 };
  }

  // ==================== 8. ENVIRONMENT LANDMARKS (8 BESPOKE ITEMS) ====================
  if (shape === 'env_cloud') {
    shadowMesh.visible = false;
    const cld = new THREE.Group();
    cld.position.y = 1.85;
    bodyGroup.add(cld);
    const puffs: [number, number, number, number][] = [
      [0, 0.12, 0, 0.34],
      [-0.34, 0.0, 0.06, 0.26],
      [0.34, 0.0, -0.04, 0.27],
      [-0.54, -0.08, 0.02, 0.18],
      [0.54, -0.08, 0.04, 0.18],
      [0.14, 0.2, 0.12, 0.24],
      [-0.16, 0.16, -0.1, 0.22],
    ];
    for (const [x, y, z, r] of puffs) {
      addMesh(cld, new THREE.SphereGeometry(r, 14, 12), mats.white, [x, y, z], [0, 0, 0], [1.1, 0.88, 0.95]);
    }
    parts.swayParts.push(cld);
    return { interactHeight: 1.85, handHoldScale: 0.22 };
  }

  if (shape === 'env_sun') {
    shadowMesh.visible = false;
    const orb = new THREE.Group();
    orb.position.y = 1.9;
    bodyGroup.add(orb);
    const core = addMesh(orb, new THREE.SphereGeometry(0.32, 18, 16), mats.emissiveWarm);
    parts.lights.push(core);
    const rays = new THREE.Group();
    orb.add(rays);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const len = i % 2 === 0 ? 0.24 : 0.14;
      const dist = 0.34 + len * 0.5;
      addMesh(rays, new THREE.ConeGeometry(0.06, len, 6), mats.yellow, [Math.cos(a) * dist, Math.sin(a) * dist, 0], [0, 0, a - Math.PI / 2]);
    }
    parts.rotors.push(rays);
    return { interactHeight: 1.9, handHoldScale: 0.25 };
  }

  if (shape === 'env_fire') {
    parts.groundedIdle = true;
    // Stone ring campfire + stacked crossed firewood logs + glowing ember coals + layered flickering flames + rising sparks + billowing campfire smoke!
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.11, 0), mats.metal, [Math.cos(a) * 0.38, 0.07, Math.sin(a) * 0.38], [0, a, 0], [1.2, 0.72, 1]);
    }
    // Glowing red ember bed
    const emberBed = addMesh(bodyGroup, new THREE.CylinderGeometry(0.28, 0.32, 0.05, 14), mats.emissiveRed, [0, 0.03, 0]);
    parts.lights.push(emberBed);
    // 4 stacked crossed logs
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.052, 0.058, 0.62, 10), mats.wood, [0, 0.09, 0], [0, a, Math.PI / 2 - 0.12]);
    }
    // 5-layer sculpted flickering flames
    const flameSpecs: Array<[number, number, number, number, number, THREE.Material]> = [
      [0, 0.34, 0, 0.21, 0.56, mats.emissiveRed],
      [0.07, 0.29, 0.05, 0.15, 0.44, mats.emissive],
      [-0.06, 0.26, -0.04, 0.14, 0.4, mats.emissive],
      [0.02, 0.24, -0.05, 0.1, 0.32, mats.emissiveWarm],
      [-0.04, 0.23, 0.05, 0.095, 0.3, mats.emissiveWarm],
    ];
    flameSpecs.forEach(([fx, fy, fz, r, h, m], idx) => {
      const fl = addMesh(bodyGroup, new THREE.ConeGeometry(r, h, 9), m, [fx, fy, fz]);
      fl.castShadow = false;
      fl.userData = { baseX: fx, baseY: fy, baseZ: fz, phase: idx * 1.45, flickerSpeed: 10 + (idx % 3) * 1.6 };
      parts.fireFlames.push(fl);
      parts.lights.push(fl);
    });
    // 4 rising glowing embers / sparks
    for (let e = 0; e < 4; e++) {
      const ember = addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 6, 5), mats.emissiveWarm, [0, 0.34, 0]);
      ember.castShadow = false;
      ember.userData = { baseX: 0, baseY: 0.34, baseZ: 0, phase: e / 4, isEmber: true, riseH: 0.85, driftR: 0.16 };
      parts.fireFlames.push(ember);
    }
    // 5 rising curling campfire smoke puffs
    for (let s = 0; s < 5; s++) {
      const smokeMat = ctx.makeMat('#cbd5e1', { roughness: 0.95, transparent: true, opacity: 0.42 });
      const puff = addMesh(bodyGroup, new THREE.SphereGeometry(0.08 + (s % 2) * 0.024, 8, 6), smokeMat, [0, 0.62, 0]);
      puff.castShadow = false;
      puff.userData = { baseX: 0, baseY: 0.62, baseZ: 0, riseH: 0.92, driftR: 0.14, phase: s / 5, baseScale: 1.0, baseOpacity: 0.42 };
      parts.smokePlumes.push(puff);
    }
    return { interactHeight: 0.48, handHoldScale: 0.25 };
  }

  if (shape === 'env_water') {
    // Sparkling stream pond: sandy pebble rim, crystal blue translucent water, expanding concentric ripples, flowing shimmer droplets, and gently floating lily pad & pink lotus!
    shadowMesh.visible = false;
    parts.groundedIdle = true;
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.92, 0.98, 0.05, 22), mats.glass, [0, 0.028, 0], [0, 0, 0], [1.35, 1, 0.78]);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.09, 0), mats.metal, [Math.cos(a) * 1.15, 0.05, Math.sin(a) * 0.72], [0, a, 0], [1.2, 0.6, 1]);
    }
    // 3 staggered expanding water ripple rings
    for (let r = 0; r < 3; r++) {
      const rMat = ctx.makeMat('#f0f9ff', { roughness: 0.2, transparent: true, opacity: 0.68 });
      const ring = addMesh(
        bodyGroup,
        new THREE.TorusGeometry(0.46, 0.014, 6, 24),
        rMat,
        [-0.12 + r * 0.14, 0.058, (r - 1) * 0.08],
        [Math.PI / 2, 0, 0]
      );
      ring.castShadow = false;
      ring.userData = {
        kind: 'ripple',
        baseX: -0.12 + r * 0.14,
        baseY: 0.058,
        baseZ: (r - 1) * 0.08,
        phase: r / 3,
        baseScale: 1,
        baseOpacity: 0.68,
      };
      parts.waterStreams.push(ring);
    }
    // 4 flowing surface shimmer waves gliding across stream
    for (let w = 0; w < 4; w++) {
      const wMat = ctx.makeMat('#e0f2fe', { roughness: 0.18, transparent: true, opacity: 0.7 });
      const wave = addMesh(
        bodyGroup,
        new THREE.BoxGeometry(0.22, 0.012, 0.04),
        wMat,
        [-0.65, 0.06, -0.3 + w * 0.2]
      );
      wave.castShadow = false;
      wave.userData = {
        kind: 'stream_x',
        baseX: -0.68,
        baseY: 0.06,
        baseZ: -0.28 + w * 0.19,
        flowDist: 1.32,
        phase: w / 4,
        baseOpacity: 0.7,
      };
      parts.waterStreams.push(wave);
    }
    // Gently bobbing floating green lily pad + pink lotus flower!
    const lotusGroup = new THREE.Group();
    lotusGroup.position.set(0.42, 0.065, 0.14);
    addMesh(lotusGroup, new THREE.CylinderGeometry(0.17, 0.17, 0.016, 16, 1, false, 0.2, Math.PI * 1.82), mats.green, [0, 0, 0]);
    addMesh(lotusGroup, new THREE.SphereGeometry(0.055, 10, 8), mats.pink, [0, 0.035, 0], [0, 0, 0], [1, 0.75, 1]);
    lotusGroup.userData = { kind: 'float', baseX: 0.42, baseY: 0.065, baseZ: 0.14, phase: 0.35 };
    bodyGroup.add(lotusGroup);
    parts.waterStreams.push(lotusGroup);
    return { interactHeight: 0.15, handHoldScale: 0.18 };
  }

  if (shape === 'env_mountain') {
    // 3-peak jagged alpine range w/ crisp white snow caps & miniature evergreen pines along foothills!
    shadowMesh.scale.set(2.4, 1.6, 1);
    const peaks: [number, number, number, number, number][] = [
      [-0.24, 0, 0, 0.76, 1.32],
      [0.44, 0, 0.12, 0.62, 0.98],
      [-0.62, 0, 0.24, 0.48, 0.72],
    ];
    for (const [px, _py, pz, r, h] of peaks) {
      addMesh(bodyGroup, new THREE.ConeGeometry(r, h, 6), mats.primary, [px, h / 2, pz]);
      addMesh(bodyGroup, new THREE.ConeGeometry(r * 0.36, h * 0.36, 6), mats.white, [px, h * 0.83, pz]);
    }
    for (const [tx, tz] of [[-0.08, 0.56], [0.22, 0.58], [0.68, 0.44], [-0.74, 0.52]] as const) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.09, 0.24, 6), mats.green, [tx, 0.14, tz]);
    }
    return { interactHeight: 0.85, handHoldScale: 0.16 };
  }

  if (shape === 'env_fence') {
    // Classic pointed-top picket wooden garden fence w/ post caps, crossrails & green grass tufts at base!
    for (const fx of [-0.54, -0.27, 0, 0.27, 0.54]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.11, 0.66, 0.06), mats.wood, [fx, 0.33, 0]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.078, 0.14, 4), mats.wood, [fx, 0.73, 0], [0, Math.PI / 4, 0], [1, 1, 0.55]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(1.32, 0.075, 0.05), mats.secondary, [0, 0.22, 0.045]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.32, 0.075, 0.05), mats.secondary, [0, 0.52, 0.045]);
    for (const gx of [-0.42, 0.15, 0.48]) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.06, 0.14, 5), mats.green, [gx, 0.07, 0.09]);
    }
    return { interactHeight: 0.55, handHoldScale: 0.22 };
  }

  if (shape === 'env_streetlamp') {
    // Ornate Vintage Cast-Iron Streetlamp: fluted pedestal, tapered post, curved scroll bracket, hexagonal glass lantern cage & warm glowing filament!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.22, 0.22, 12), mats.dark, [0, 0.11, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.068, 1.56, 12), mats.dark, [0, 0.96, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.08, 0.022, 8, 14), mats.dark, [0, 1.48, 0], [Math.PI / 2, 0, 0]);
    // Curved scroll arm holding hanging lantern!
    addCurvedTube(bodyGroup, [[0, 1.66, 0], [0.16, 1.84, 0], [0.36, 1.82, 0], [0.42, 1.72, 0]], 0.024, mats.dark, 12, 8);
    // Hexagonal lantern hood + glowing glass chamber + finial!
    addMesh(bodyGroup, new THREE.ConeGeometry(0.17, 0.14, 6), mats.dark, [0.42, 1.68, 0]);
    const lantern = addMesh(bodyGroup, new THREE.CylinderGeometry(0.12, 0.09, 0.24, 6), mats.emissiveWarm, [0.42, 1.5, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.09, 0.08, 6), mats.dark, [0.42, 1.35, 0], [Math.PI, 0, 0]);
    parts.lights.push(lantern);
    return { interactHeight: 0.9, handHoldScale: 0.18 };
  }

  // Mossy River Rock Cluster (Cụm Đá Cuội Rêu Phong): faceted layered boulders + bright moss caps + grass tuft + tiny mushroom!
  addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.36, 1), mats.primary, [-0.04, 0.22, 0], [0.15, 0.35, 0], [1.25, 0.78, 1.05]);
  addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.24, 1), mats.secondary, [0.34, 0.15, 0.14], [0, 0.8, 0.15], [1.15, 0.72, 0.95]);
  addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.18, 0), mats.metal, [-0.34, 0.11, 0.2], [0.2, 0.4, 0]);
  // Lush moss cap + tiny red toadstool mushroom!
  addMesh(bodyGroup, new THREE.SphereGeometry(0.22, 12, 8), mats.green, [-0.05, 0.43, 0], [0, 0, 0], [1.22, 0.26, 0.92]);
  addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.025, 0.09, 8), mats.cream, [0.18, 0.29, 0.16]);
  addMesh(bodyGroup, new THREE.SphereGeometry(0.06, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.red, [0.18, 0.33, 0.16]);
  return { interactHeight: 0.38, handHoldScale: 0.32 };
}
