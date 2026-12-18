import * as THREE from 'three';
import { createToonMesh } from '../../engine/toonMaterials';
import type { QualityTier } from '../../tokens/tokens';

/**
 * Composite 3-8 part procedural Hero Props for the Storytelling Pack.
 * Every prop is grounded or aligned to its hand grip pivot.
 */
export function createStorytellingProp(
  propId: string,
  tier: QualityTier = 'mid'
): THREE.Group | null {
  switch (propId) {
    case 'oil_lamp':
      return createOilLampProp(tier);
    case 'letter':
      return createLetterProp(tier);
    case 'bamboo_pipe':
      return createBambooPipeProp(tier);
    case 'tea_cup':
      return createTeaCupProp(tier);
    case 'wooden_door':
      return createWoodenDoorProp(tier);
    default:
      return null;
  }
}

function createOilLampProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_oil_lamp';

  // Brass base reservoir (LatheGeometry)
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

  // Inner glowing flame core
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.036, 0.1, 10),
    new THREE.MeshBasicMaterial({ color: '#ffd84a' })
  );
  flame.position.set(0, 0.21, 0);
  group.add(flame);

  // Glass chimney cylinder (transparent, depthWrite: false)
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

  // Brass rim ring & side handle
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

  // Subtle warm point light (no shadows — preserves shadow caster budget!)
  const glow = new THREE.PointLight('#ffba52', 1.8, 5.5, 1.8);
  glow.position.set(0, 0.24, 0);
  glow.castShadow = false;
  group.add(glow);

  group.position.set(0, -0.08, 0.06);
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

  // Fold flap accent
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

  // Crimson wax seal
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

  // Bamboo node rings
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

  // Side bowl (nõ điếu)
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

function createTeaCupProp(tier: QualityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prop_tea_cup';

  const saucer = createToonMesh(new THREE.CylinderGeometry(0.11, 0.08, 0.02, 16), {
    color: '#d8e3da',
    qualityTier: tier,
    name: 'tea_saucer',
  });
  group.add(saucer.group);

  const cupPts = [
    new THREE.Vector2(0.01, 0.02),
    new THREE.Vector2(0.052, 0.02),
    new THREE.Vector2(0.072, 0.095),
    new THREE.Vector2(0.064, 0.105),
  ];
  const cup = createToonMesh(new THREE.LatheGeometry(cupPts, 16), {
    color: '#88b39c',
    qualityTier: tier,
    name: 'tea_cup',
  });
  group.add(cup.group);

  const liquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.06, 14),
    new THREE.MeshBasicMaterial({ color: '#9c7830' })
  );
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.y = 0.092;
  group.add(liquid);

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
