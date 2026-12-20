import * as THREE from 'three';
import {
  addCurvedTube,
  addExpressiveEyes,
  addMesh,
  addWhiskers,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Builds 16 COMPLETELY BESPOKE 3D animal species with iconic silhouettes,
 * species-accurate proportions, procedural fur/scale textures, expressive faces,
 * and articulated animated rigs.
 */
export function buildAnimal3D(shape: string, ctx: BuildContext3D): CategoryBuildMetrics {
  const { mats, parts, bodyGroup, shadowMesh } = ctx;

  // ---------------------------------------------------------------------------
  // 1. CORGI DOG: Long low sausage body, short white-socked paws, fluffy cream
  //    chest ruff, huge pointed fox ears w/ pink inside, red collar + gold tag!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_dog') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(1.1, 1.35, 1);

    // Belly-centered roll/sit/sleep pivot at y = 0.30 so roll_over spins cleanly on the ground!
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.30, 0);
    pivot.userData.baseY = 0.30;
    g.add(pivot);
    parts.bodyPivot = pivot;

    // 4 short stubby corgi legs with white socks & paw pads (world y = 0.30 - 0.12 = 0.18 -> paw bottom at y = 0)
    const legPos: [number, number][] = [
      [-0.13, 0.24],
      [0.13, 0.24],
      [-0.13, -0.22],
      [0.13, -0.22],
    ];
    for (const [lx, lz] of legPos) {
      const leg = new THREE.Group();
      leg.position.set(lx, -0.12, lz);
      pivot.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.052, 0.044, 0.11, 10), mats.primary, [0, -0.05, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.044, 0.046, 0.07, 10), mats.white, [0, -0.13, 0]);
      addMesh(leg, new THREE.SphereGeometry(0.052, 10, 8), mats.white, [0, -0.16, 0.025], [0, 0, 0], [1, 0.55, 1.25]);
      parts.legs.push(leg);
    }

    // Long corgi loaf torso + cream underside + fluffy white chest bib
    addMesh(pivot, new THREE.CapsuleGeometry(0.185, 0.42, 10, 16), mats.primary, [0, 0.01, 0.01], [Math.PI / 2, 0, 0], [1.05, 1, 0.96]);
    addMesh(pivot, new THREE.SphereGeometry(0.165, 12, 10), mats.white, [0, -0.07, 0.02], [0, 0, 0], [0.92, 0.58, 1.65]);
    addMesh(pivot, new THREE.SphereGeometry(0.17, 12, 10), mats.white, [0, 0.03, 0.27], [0, 0, 0], [0.95, 0.92, 0.78]);

    // Red collar + dangling golden ID tag
    addMesh(pivot, new THREE.TorusGeometry(0.155, 0.026, 8, 18), mats.red, [0, 0.09, 0.27], [1.15, 0, 0]);
    addMesh(pivot, new THREE.CylinderGeometry(0.036, 0.036, 0.012, 12), mats.yellow, [0, -0.02, 0.41], [Math.PI / 2, 0, 0]);

    // Head with white muzzle blaze, articulated jaw & panting pink tongue, articulated ears & bark wave rings
    const head = new THREE.Group();
    head.position.set(0, 0.19, 0.34);
    pivot.add(head);
    addMesh(head, new THREE.SphereGeometry(0.185, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.08, 0.96, 1.02]);
    // White facial blaze stripe between eyes
    addMesh(head, new THREE.BoxGeometry(0.055, 0.16, 0.05), mats.white, [0, 0.05, 0.165], [-0.25, 0, 0]);
    // Upper white snout & cheeks
    addMesh(head, new THREE.SphereGeometry(0.095, 12, 10), mats.white, [0, -0.035, 0.15], [0, 0, 0], [1.22, 0.62, 1.1]);
    // Glossy dark nose
    addMesh(head, new THREE.SphereGeometry(0.038, 10, 8), mats.dark, [0, -0.008, 0.248], [0, 0, 0], [1.2, 0.85, 0.9]);

    // Hinged lower jaw (opens during bark, pant, eat) + articulated oscillating pink tongue!
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.072, 0.115);
    head.add(jaw);
    addMesh(jaw, new THREE.SphereGeometry(0.068, 10, 8), mats.white, [0, -0.015, 0.055], [0, 0, 0], [1.15, 0.52, 1.05]);
    addMesh(jaw, new THREE.SphereGeometry(0.048, 8, 6), mats.dark, [0, 0.004, 0.045], [0, 0, 0], [1.0, 0.35, 0.95]);
    parts.jaw = jaw;

    const tongue = new THREE.Group();
    tongue.position.set(0, 0.005, 0.088);
    jaw.add(tongue);
    addMesh(tongue, new THREE.SphereGeometry(0.034, 10, 8), mats.pink, [0, -0.025, 0.028], [0.55, 0, 0], [0.95, 1.45, 0.42]);
    parts.tongue = tongue;

    // Subtle golden cartoon acoustic rings in front of snout (visible only during 'bark')
    const barkWave = new THREE.Group();
    barkWave.position.set(0, -0.03, 0.34);
    barkWave.visible = false;
    head.add(barkWave);
    addMesh(barkWave, new THREE.TorusGeometry(0.075, 0.011, 8, 18), mats.emissiveWarm, [0, 0, 0]);
    addMesh(barkWave, new THREE.TorusGeometry(0.135, 0.009, 8, 22), mats.emissiveWarm, [0, 0, 0.08]);
    parts.barkWave = barkWave;

    // Articulated signature big corgi pointed ears with pink inner triangles
    parts.ears = parts.ears ?? [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.115, 0.135, -0.01);
      ear.rotation.set(0.06, 0, -side * 0.28);
      ear.userData = { side, baseRotX: 0.06, baseRotZ: -side * 0.28 };
      head.add(ear);
      addMesh(ear, new THREE.ConeGeometry(0.088, 0.22, 8), mats.primary, [0, 0.075, 0], [0, 0, 0], [0.85, 1, 0.55]);
      addMesh(ear, new THREE.ConeGeometry(0.055, 0.15, 8), mats.pink, [0, 0.065, 0.034], [0, 0, 0], [0.8, 1, 0.35]);
      parts.ears.push(ear);
    }
    addExpressiveEyes(head, mats, { x: 0.082, y: 0.035, z: 0.155, radius: 0.036, brow: true });
    parts.head = head;

    // Fluffy white-tipped Corgi nub tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.06, -0.36);
    pivot.add(tail);
    addMesh(tail, new THREE.SphereGeometry(0.085, 10, 8), mats.white, [0, 0.04, -0.04], [0, 0, 0], [0.88, 1.15, 0.9]);
    parts.tail = tail;

    return { seatHeight: 0.45, interactHeight: 0.52, handHoldScale: 0.46 };
  }

  // ---------------------------------------------------------------------------
  // 2. TABBY CAT: Sleek arched feline body, tabby stripes texture, white paws,
  //    bright green eyes w/ vertical slit pupils, pink nose, whiskers, jingle bell,
  //    long graceful S-curved striped tail!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_cat') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(0.92, 1.15, 1);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.34, 0);
    pivot.userData.baseY = 0.34;
    g.add(pivot);
    parts.bodyPivot = pivot;

    const tabbyTex = ctx.makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = ctx.primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = ctx.secondaryHex;
      for (let i = 0; i < 7; i++) {
        const y = i * 38 + 8;
        c.beginPath();
        c.ellipse(w * 0.5, y, w * 0.46, 10, 0, 0, Math.PI * 2);
        c.fill();
      }
      // Calico cream belly patch
      c.fillStyle = '#fef3c7';
      c.fillRect(0, h * 0.72, w, h * 0.28);
    });
    const tabbyMat = ctx.makeMat('#ffffff', { map: tabbyTex, roughness: 0.62 });
    const greenEyeMat = ctx.makeMat('#22c55e', { roughness: 0.2 });
    // Dedicated polygon-offset overlay materials to guarantee ZERO Z-fighting on stripes, cheeks & inner ears
    const stripeAccentMat = mats.secondary.clone();
    stripeAccentMat.polygonOffset = true;
    stripeAccentMat.polygonOffsetFactor = -1;
    stripeAccentMat.polygonOffsetUnits = -1;
    const earInnerPinkMat = mats.pink.clone();
    earInnerPinkMat.polygonOffset = true;
    earInnerPinkMat.polygonOffsetFactor = -1;
    earInnerPinkMat.polygonOffsetUnits = -1;

    // 4 slender feline legs with white mittens
    for (const [lx, lz] of [[-0.1, 0.19], [0.1, 0.19], [-0.1, -0.19], [0.1, -0.19]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, -0.10, lz);
      pivot.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.038, 0.032, 0.19, 10), mats.primary, [0, -0.09, 0]);
      addMesh(leg, new THREE.SphereGeometry(0.04, 10, 8), mats.white, [0, -0.22, 0.02], [0, 0, 0], [0.95, 0.62, 1.25]);
      parts.legs.push(leg);
    }

    // Lithe striped feline torso + white chest tuft (cleanly clear of torso front capsule)
    addMesh(pivot, new THREE.CapsuleGeometry(0.145, 0.34, 10, 16), tabbyMat, [0, 0.02, 0], [Math.PI / 2, 0, 0], [0.92, 1, 1.04]);
    addMesh(pivot, new THREE.SphereGeometry(0.112, 10, 8), mats.white, [0, 0.0, 0.225], [0, 0, 0], [0.85, 0.88, 0.68]);

    // Teal collar + brass jingle bell
    addMesh(pivot, new THREE.TorusGeometry(0.118, 0.02, 8, 16), mats.accent, [0, 0.09, 0.205], [1.1, 0, 0]);
    addMesh(pivot, new THREE.SphereGeometry(0.032, 10, 8), mats.yellow, [0, 0.01, 0.322]);

    // Round feline head with forehead M-stripes, pink triangle nose, whiskers, articulated ears & jaw
    const head = new THREE.Group();
    head.position.set(0, 0.20, 0.28);
    pivot.add(head);
    addMesh(head, new THREE.SphereGeometry(0.16, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.08, 0.94, 0.96]);
    // White cheeks cleanly proud of head sphere (zero coplanar overlap)
    addMesh(head, new THREE.SphereGeometry(0.064, 10, 8), mats.white, [-0.054, -0.05, 0.132]);
    addMesh(head, new THREE.SphereGeometry(0.064, 10, 8), mats.white, [0.054, -0.05, 0.132]);
    // Forehead tabby stripes cleanly offset outside head shell + polygonOffset
    for (const sx of [-0.044, 0, 0.044]) {
      const isCenter = sx === 0;
      addMesh(
        head,
        new THREE.CapsuleGeometry(0.009, 0.048, 4, 6),
        stripeAccentMat,
        [sx, isCenter ? 0.106 : 0.10, isCenter ? 0.118 : 0.112],
        [-0.62, 0, sx * 1.4]
      );
    }
    // Cute triangular pink nose
    addMesh(head, new THREE.ConeGeometry(0.026, 0.028, 3), mats.pink, [0, -0.025, 0.172], [Math.PI, 0, 0]);

    // Articulated feline jaw + tiny pink tongue + meow rings
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.072, 0.105);
    head.add(jaw);
    addMesh(jaw, new THREE.SphereGeometry(0.048, 8, 6), mats.white, [0, -0.01, 0.032], [0, 0, 0], [1.0, 0.45, 0.9]);
    parts.jaw = jaw;

    const tongue = new THREE.Group();
    tongue.position.set(0, 0.0, 0.055);
    jaw.add(tongue);
    addMesh(tongue, new THREE.SphereGeometry(0.022, 8, 6), mats.pink, [0, -0.014, 0.018], [0.4, 0, 0], [0.9, 1.2, 0.4]);
    parts.tongue = tongue;

    const barkWave = new THREE.Group();
    barkWave.position.set(0, -0.03, 0.25);
    barkWave.visible = false;
    head.add(barkWave);
    addMesh(barkWave, new THREE.TorusGeometry(0.06, 0.009, 8, 16), mats.emissiveWarm, [0, 0, 0]);
    addMesh(barkWave, new THREE.TorusGeometry(0.11, 0.008, 8, 18), mats.emissiveWarm, [0, 0, 0.06]);
    parts.barkWave = barkWave;

    // Articulated sharp triangular cat ears with cleanly separated pink interior (zero Z-fighting)
    parts.ears = parts.ears ?? [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.095, 0.115, 0);
      ear.rotation.set(0, 0, -side * 0.22);
      ear.userData = { side, baseRotX: 0, baseRotZ: -side * 0.22 };
      head.add(ear);
      addMesh(ear, new THREE.ConeGeometry(0.068, 0.15, 6), mats.primary, [0, 0.055, 0], [0, 0, 0], [0.9, 1, 0.65]);
      addMesh(ear, new THREE.ConeGeometry(0.038, 0.092, 6), earInnerPinkMat, [0, 0.044, 0.032], [0, 0, 0], [0.82, 1, 0.36]);
      parts.ears.push(ear);
    }
    addExpressiveEyes(head, mats, { x: 0.07, y: 0.022, z: 0.136, radius: 0.036, irisMat: greenEyeMat });
    addWhiskers(head, mats, { x: 0.08, y: -0.045, z: 0.134, length: 0.15, colorMat: mats.white });
    parts.head = head;

    // Graceful S-curved tall cat tail with white tip
    const tail = new THREE.Group();
    tail.position.set(0, 0.06, -0.28);
    pivot.add(tail);
    addCurvedTube(
      tail,
      [
        [0, 0, 0],
        [0, 0.12, -0.1],
        [0, 0.28, -0.15],
        [0, 0.36, -0.08],
      ],
      0.028,
      mats.primary,
      14,
      8
    );
    addMesh(tail, new THREE.SphereGeometry(0.034, 8, 8), mats.white, [0, 0.365, -0.075]);
    parts.tail = tail;

    return { seatHeight: 0.44, interactHeight: 0.56, handHoldScale: 0.48 };
  }

  // ---------------------------------------------------------------------------
  // 3. WHITE RABBIT: Plump pear-shaped sitting bunny, HUGE upright long ears
  //    with soft pink inner lining, big thumper hind feet, fluffy cotton pom-pom
  //    tail, rosy cheeks, buck teeth & pink twitching nose!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_rabbit') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(0.88, 1.0, 1);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.26, 0);
    pivot.userData.baseY = 0.26;
    g.add(pivot);
    parts.bodyPivot = pivot;

    // Big hind thumper feet + cute small front paws
    for (const side of [-1, 1]) {
      const hind = new THREE.Group();
      hind.position.set(side * 0.12, -0.12, -0.06);
      pivot.add(hind);
      addMesh(hind, new THREE.SphereGeometry(0.11, 12, 10), mats.primary, [0, 0.02, -0.02], [0, 0, 0], [0.75, 0.95, 1.1]);
      addMesh(hind, new THREE.CapsuleGeometry(0.042, 0.12, 6, 8), mats.primary, [0, -0.1, 0.08], [Math.PI / 2, 0, 0]);
      parts.legs.push(hind);

      const front = new THREE.Group();
      front.position.set(side * 0.085, -0.08, 0.18);
      pivot.add(front);
      addMesh(front, new THREE.CapsuleGeometry(0.034, 0.11, 6, 8), mats.primary, [0, -0.08, 0.02], [0.15, 0, 0]);
      parts.legs.push(front);
    }

    // Plump pear-shaped bunny torso + fluffy white chest
    addMesh(pivot, new THREE.SphereGeometry(0.22, 16, 14), mats.primary, [0, 0.01, 0], [0, 0, 0], [0.95, 1.05, 1.18]);
    addMesh(pivot, new THREE.SphereGeometry(0.14, 12, 10), mats.white, [0, -0.01, 0.14], [0, 0, 0], [0.9, 0.92, 0.72]);

    // Round bunny head with iconic VERY LONG articulated upright ears!
    const head = new THREE.Group();
    head.position.set(0, 0.23, 0.19);
    pivot.add(head);
    addMesh(head, new THREE.SphereGeometry(0.155, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.05, 0.96, 1.04]);
    // Puffy rosy cheeks
    addMesh(head, new THREE.SphereGeometry(0.055, 10, 8), mats.pink, [-0.1, -0.035, 0.11], [0, 0, 0], [1, 0.75, 0.6]);
    addMesh(head, new THREE.SphereGeometry(0.055, 10, 8), mats.pink, [0.1, -0.035, 0.11], [0, 0, 0], [1, 0.75, 0.6]);
    // Pink Y-nose & cute white buck teeth
    addMesh(head, new THREE.SphereGeometry(0.03, 10, 8), mats.pink, [0, -0.02, 0.165], [0, 0, 0], [1.2, 0.85, 0.85]);
    addMesh(head, new THREE.BoxGeometry(0.044, 0.04, 0.018), mats.white, [0, -0.068, 0.155]);

    // SIGNATURE VERY LONG ARTICULATED RABBIT EARS
    parts.ears = parts.ears ?? [];
    for (const side of [-1, 1]) {
      const baseRx = side === 1 ? 0.12 : -0.08;
      const baseRz = -side * (side === 1 ? 0.24 : 0.12);
      const ear = new THREE.Group();
      ear.position.set(side * 0.068, 0.13, -0.02);
      ear.rotation.set(baseRx, 0, baseRz);
      ear.userData = { side, baseRotX: baseRx, baseRotZ: baseRz };
      head.add(ear);
      addMesh(ear, new THREE.CapsuleGeometry(0.048, 0.28, 8, 12), mats.primary, [0, 0.16, 0], [0, 0, 0], [1, 1, 0.52]);
      addMesh(ear, new THREE.CapsuleGeometry(0.028, 0.22, 6, 10), mats.pink, [0, 0.15, 0.022], [0, 0, 0], [1, 1, 0.35]);
      parts.ears.push(ear);
    }
    addExpressiveEyes(head, mats, { x: 0.072, y: 0.028, z: 0.132, radius: 0.036 });
    addWhiskers(head, mats, { x: 0.07, y: -0.03, z: 0.13, length: 0.12, colorMat: mats.dark });
    parts.head = head;

    // Fluffy round cotton pom-pom tail
    const tail = new THREE.Group();
    tail.position.set(0, -0.04, -0.25);
    pivot.add(tail);
    addMesh(tail, new THREE.DodecahedronGeometry(0.088, 1), mats.white, [0, 0, -0.03]);
    parts.tail = tail;

    return { seatHeight: 0.38, interactHeight: 0.52, handHoldScale: 0.52 };
  }

  // ---------------------------------------------------------------------------
  // 4. HAMSTER: Chubby round potato ball silhouette, huge puffed white cheeks
  //    stuffed with sunflower seed, tiny round ears, tiny pink paws, tiny nub tail!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_mouse') {
    const g = new THREE.Group();
    g.scale.setScalar(0.86);
    bodyGroup.add(g);
    shadowMesh.scale.set(0.75, 0.8, 1);

    // 4 tiny pink hamster paws tucked closely under plump round body
    for (const [lx, lz] of [[-0.1, 0.14], [0.1, 0.14], [-0.11, -0.11], [0.11, -0.11]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.08, lz);
      g.add(leg);
      addMesh(leg, new THREE.SphereGeometry(0.042, 10, 8), mats.pink, [0, -0.05, 0.02], [0, 0, 0], [0.9, 0.6, 1.3]);
      parts.legs.push(leg);
    }

    // Ultra-chubby spherical golden hamster body + cream belly + dorsal stripe
    addMesh(g, new THREE.SphereGeometry(0.24, 18, 14), mats.primary, [0, 0.24, 0], [0, 0, 0], [1.05, 0.94, 1.15]);
    addMesh(g, new THREE.SphereGeometry(0.19, 14, 12), mats.white, [0, 0.17, 0.06], [0, 0, 0], [0.95, 0.72, 1.0]);
    addMesh(g, new THREE.BoxGeometry(0.055, 0.04, 0.32), mats.secondary, [0, 0.45, -0.02]);

    // Merged chubby hamster face with GIANT puffed cheek pouches!
    const head = new THREE.Group();
    head.position.set(0, 0.34, 0.2);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.155, 16, 12), mats.primary, [0, 0, 0], [0, 0, 0], [1.08, 0.95, 0.95]);
    // Signature huge puffed white hamster cheeks
    addMesh(head, new THREE.SphereGeometry(0.105, 12, 10), mats.white, [-0.105, -0.045, 0.075], [0, 0, 0], [1.15, 0.92, 0.95]);
    addMesh(head, new THREE.SphereGeometry(0.105, 12, 10), mats.white, [0.105, -0.045, 0.075], [0, 0, 0], [1.15, 0.92, 0.95]);
    // Cute sunflower seed held near mouth!
    addMesh(head, new THREE.ConeGeometry(0.032, 0.075, 6), mats.dark, [0, -0.1, 0.17], [0.4, 0, 0.2]);
    // Tiny pink button nose
    addMesh(head, new THREE.SphereGeometry(0.026, 8, 8), mats.pink, [0, -0.015, 0.158]);
    // Small round circular mouse/hamster ears (NOT tall pointed cones!)
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.CylinderGeometry(0.062, 0.062, 0.026, 14), mats.primary, [side * 0.125, 0.135, -0.02], [Math.PI / 2, 0, -side * 0.28]);
      addMesh(head, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), mats.pink, [side * 0.125, 0.135, -0.015], [Math.PI / 2, 0, -side * 0.28]);
    }
    addExpressiveEyes(head, mats, { x: 0.07, y: 0.035, z: 0.125, radius: 0.035 });
    addWhiskers(head, mats, { x: 0.1, y: -0.035, z: 0.11, length: 0.12, colorMat: mats.dark });
    parts.head = head;

    const tail = new THREE.Group();
    tail.position.set(0, 0.22, -0.26);
    g.add(tail);
    addMesh(tail, new THREE.SphereGeometry(0.045, 8, 8), mats.pink, [0, 0, -0.02]);
    parts.tail = tail;

    return { seatHeight: 0.35, interactHeight: 0.42, handHoldScale: 0.62 };
  }

  // ---------------------------------------------------------------------------
  // 5. VIETNAMESE WATER BUFFALO (TRÂU ĐỒNG): Heavy slate-charcoal muscular body,
  //    pronounced shoulder hump, MASSIVE sweeping curved crescent horns (iconic!),
  //    broad blocky muzzle + brass nose ring & tether rope, cloven hooves, tufted tail!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_buffalo') {
    const g = new THREE.Group();
    g.scale.setScalar(1.22);
    bodyGroup.add(g);
    shadowMesh.scale.set(1.35, 1.65, 1);

    // 4 heavy sturdy legs with cloven dark hooves
    for (const [lx, lz] of [[-0.17, 0.26], [0.17, 0.26], [-0.16, -0.26], [0.16, -0.26]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.34, lz);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.072, 0.056, 0.3, 10), mats.primary, [0, -0.14, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.058, 0.068, 0.065, 10), mats.dark, [0, -0.31, 0.01]);
      parts.legs.push(leg);
    }

    // Massive muscular barrel torso + distinct water-buffalo shoulder hump!
    addMesh(g, new THREE.CapsuleGeometry(0.25, 0.48, 10, 16), mats.primary, [0, 0.56, 0], [Math.PI / 2, 0, 0], [1.08, 1, 1.04]);
    addMesh(g, new THREE.SphereGeometry(0.22, 14, 12), mats.primary, [0, 0.67, 0.2], [0, 0, 0], [1.02, 0.92, 0.98]);
    // Lighter gray throat chevron (characteristic of Vietnamese swamp buffalo!)
    addMesh(g, new THREE.TorusGeometry(0.18, 0.032, 8, 16, Math.PI), mats.secondary, [0, 0.54, 0.33], [1.4, 0, Math.PI]);

    // Broad blocky buffalo head + HUGE sweeping curved crescent horns!
    const head = new THREE.Group();
    head.position.set(0, 0.64, 0.48);
    g.add(head);
    addMesh(head, new THREE.BoxGeometry(0.26, 0.24, 0.32), mats.primary, [0, 0, 0.04], [0.18, 0, 0]);
    // Wide wet dark muzzle with twin nostrils + golden nose ring (khuyên mũi trâu!)
    addMesh(head, new THREE.BoxGeometry(0.24, 0.14, 0.14), mats.dark, [0, -0.07, 0.22], [0.1, 0, 0]);
    addMesh(head, new THREE.SphereGeometry(0.025, 8, 8), mats.secondary, [-0.06, -0.06, 0.295]);
    addMesh(head, new THREE.SphereGeometry(0.025, 8, 8), mats.secondary, [0.06, -0.06, 0.295]);
    addMesh(head, new THREE.TorusGeometry(0.045, 0.011, 8, 14), mats.yellow, [0, -0.135, 0.27], [0.25, 0, 0]);

    // MASSIVE ICONIC SWEEPING CRESCENT WATER BUFFALO HORNS (sweeping wide & back-up!)
    const hornMat = ctx.makeMat('#2d2926', { roughness: 0.45, metalness: 0.12 });
    for (const side of [-1, 1]) {
      addCurvedTube(
        head,
        [
          [side * 0.1, 0.11, -0.02],
          [side * 0.28, 0.13, -0.08],
          [side * 0.42, 0.22, -0.14],
          [side * 0.34, 0.36, -0.1],
        ],
        0.042,
        hornMat,
        16,
        10
      );
      // Horizontal protruding buffalo ears under the horns
      addMesh(head, new THREE.ConeGeometry(0.055, 0.14, 8), mats.primary, [side * 0.19, 0.02, -0.04], [0, 0, -side * 1.4], [0.7, 1, 0.45]);
    }
    addExpressiveEyes(head, mats, { x: 0.115, y: 0.04, z: 0.15, radius: 0.032, brow: true });
    parts.head = head;

    // Long swishing buffalo tail with dark hair tuft
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.44);
    g.add(tail);
    addCurvedTube(
      tail,
      [
        [0, 0, 0],
        [0, -0.14, -0.09],
        [0, -0.32, -0.11],
      ],
      0.024,
      mats.primary,
      10,
      8
    );
    addMesh(tail, new THREE.ConeGeometry(0.052, 0.12, 8), mats.dark, [0, -0.37, -0.11], [Math.PI, 0, 0]);
    parts.tail = tail;

    return { seatHeight: 0.96, interactHeight: 0.85, handHoldScale: 0.22 };
  }

  // ---------------------------------------------------------------------------
  // 6. DAIRY COW (BÒ SỮA): Crisp white body with procedural organic black Holstein
  //    cow patches, wide SOFT PINK muzzle with nostrils, short pale curved horns,
  //    PINK UDDER underneath, and GOLDEN BRASS COWBELL on red leather collar!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_cow') {
    const g = new THREE.Group();
    g.scale.setScalar(1.18);
    bodyGroup.add(g);
    shadowMesh.scale.set(1.3, 1.55, 1);

    const cowTex = ctx.makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#f8fafc';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#18181b';
      const blobs: [number, number, number, number, number][] = [
        [52, 65, 42, 32, 0.3],
        [178, 95, 48, 36, -0.25],
        [105, 185, 52, 38, 0.15],
        [220, 200, 38, 28, -0.4],
        [32, 210, 32, 26, 0.5],
      ];
      for (const [bx, by, rx, ry, rot] of blobs) {
        c.beginPath();
        c.ellipse(bx, by, rx, ry, rot, 0, Math.PI * 2);
        c.fill();
      }
    });
    const cowMat = ctx.makeMat('#ffffff', { map: cowTex, roughness: 0.62 });

    // 4 white legs with dark hooves & black knee patches
    for (const [lx, lz] of [[-0.16, 0.24], [0.16, 0.24], [-0.16, -0.24], [0.16, -0.24]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.34, lz);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.06, 0.048, 0.28, 10), mats.white, [0, -0.14, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.052, 0.06, 0.065, 10), mats.dark, [0, -0.31, 0.01]);
      parts.legs.push(leg);
    }

    // Boxy-rounded Holstein dairy torso with textured spots + 3D raised spots
    addMesh(g, new THREE.CapsuleGeometry(0.24, 0.48, 10, 16), cowMat, [0, 0.55, 0], [Math.PI / 2, 0, 0], [1.04, 1, 1.02]);
    addMesh(g, new THREE.SphereGeometry(0.125, 10, 8), mats.dark, [-0.18, 0.62, 0.08], [0, 0, 0], [0.5, 0.85, 1.15]);
    addMesh(g, new THREE.SphereGeometry(0.115, 10, 8), mats.dark, [0.18, 0.58, -0.14], [0, 0, 0], [0.5, 0.9, 1.0]);

    // SIGNATURE PINK DAIRY UDDER underneath!
    addMesh(g, new THREE.SphereGeometry(0.11, 12, 10), mats.pink, [0, 0.33, -0.14], [0, 0, 0], [1.1, 0.72, 1.0]);
    for (const [ux, uz] of [[-0.04, -0.18], [0.04, -0.18], [-0.04, -0.1], [0.04, -0.1]] as const) {
      addMesh(g, new THREE.CylinderGeometry(0.015, 0.012, 0.06, 6), mats.pink, [ux, 0.26, uz]);
    }

    // Red leather strap + GOLDEN BRASS COWBELL!
    addMesh(g, new THREE.TorusGeometry(0.17, 0.025, 8, 18), mats.red, [0, 0.58, 0.34], [1.1, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.036, 0.056, 0.09, 12), mats.yellow, [0, 0.41, 0.45]);
    addMesh(g, new THREE.SphereGeometry(0.018, 8, 8), mats.dark, [0, 0.355, 0.45]);

    // Friendly cow head with big soft PINK square muzzle, short cream horns, black eye patch!
    const head = new THREE.Group();
    head.position.set(0, 0.67, 0.46);
    g.add(head);
    addMesh(head, new THREE.BoxGeometry(0.24, 0.24, 0.28), mats.white, [0, 0, 0.02], [0.12, 0, 0]);
    // Cute black eye patch on left side
    addMesh(head, new THREE.SphereGeometry(0.085, 10, 8), mats.dark, [-0.08, 0.04, 0.1], [0, 0, 0], [0.8, 0.9, 0.7]);
    // BIG WIDE SOFT PINK MUZZLE with twin nostrils
    addMesh(head, new THREE.BoxGeometry(0.25, 0.14, 0.14), mats.pink, [0, -0.075, 0.19]);
    addMesh(head, new THREE.SphereGeometry(0.024, 8, 8), mats.dark, [-0.065, -0.06, 0.265]);
    addMesh(head, new THREE.SphereGeometry(0.024, 8, 8), mats.dark, [0.065, -0.06, 0.265]);
    // Short upward curved ivory horns + side-flapping ears
    for (const side of [-1, 1]) {
      addCurvedTube(
        head,
        [
          [side * 0.09, 0.12, -0.02],
          [side * 0.15, 0.18, -0.01],
          [side * 0.13, 0.24, 0.02],
        ],
        0.024,
        mats.cream,
        10,
        8
      );
      addMesh(head, new THREE.SphereGeometry(0.072, 10, 8), side === -1 ? mats.dark : mats.white, [side * 0.17, 0.05, -0.02], [0, 0, -side * 0.35], [1.4, 0.55, 0.75]);
    }
    addExpressiveEyes(head, mats, { x: 0.095, y: 0.04, z: 0.145, radius: 0.036 });
    parts.head = head;

    // Swishing white tail with black brush tip
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.42);
    g.add(tail);
    addCurvedTube(tail, [[0, 0, 0], [0, -0.14, -0.08], [0, -0.32, -0.08]], 0.02, mats.white, 10, 8);
    addMesh(tail, new THREE.ConeGeometry(0.048, 0.11, 8), mats.dark, [0, -0.36, -0.08], [Math.PI, 0, 0]);
    parts.tail = tail;

    return { seatHeight: 0.92, interactHeight: 0.85, handHoldScale: 0.22 };
  }

  // ---------------------------------------------------------------------------
  // 7. PINK PIG (LỢN HỒNG): Plump round rosy barrel body, ICONIC FLAT CYLINDRICAL
  //    PINK SNOUT DISC with 2 dark oval nostrils, forward-floppy triangular ears,
  //    stubby hooves, and UNMISTAKABLE CURLY CORKSCREW PIG TAIL!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_pig') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(1.1, 1.2, 1);

    // 4 short stubby pink pig legs with dark cloven trotters
    for (const [lx, lz] of [[-0.14, 0.18], [0.14, 0.18], [-0.14, -0.18], [0.14, -0.18]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.19, lz);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.058, 0.044, 0.15, 10), mats.primary, [0, -0.075, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.046, 0.052, 0.05, 10), mats.dark, [0, -0.165, 0]);
      parts.legs.push(leg);
    }

    // Chubby round barrel pig torso
    addMesh(g, new THREE.SphereGeometry(0.27, 18, 14), mats.primary, [0, 0.36, 0], [0, 0, 0], [1.02, 0.92, 1.32]);

    // Round pig head with ICONIC FLAT SNOUT DISC + 2 dark nostrils + floppy ears
    const head = new THREE.Group();
    head.position.set(0, 0.44, 0.34);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.2, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.05, 0.96, 0.95]);
    // ICONIC FLAT CYLINDER PIG SNOUT DISC!
    addMesh(head, new THREE.CylinderGeometry(0.095, 0.105, 0.095, 18), mats.secondary, [0, -0.035, 0.19], [Math.PI / 2, 0, 0], [1.18, 1, 0.88]);
    addMesh(head, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), mats.dark, [-0.04, -0.035, 0.24], [Math.PI / 2, 0, 0], [0.8, 1, 1.3]);
    addMesh(head, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), mats.dark, [0.04, -0.035, 0.24], [Math.PI / 2, 0, 0], [0.8, 1, 1.3]);
    // Forward-floppy triangular pig ears
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.ConeGeometry(0.085, 0.15, 6), mats.primary, [side * 0.135, 0.155, 0.05], [0.75, 0, -side * 0.35], [1, 1, 0.45]);
      addMesh(head, new THREE.ConeGeometry(0.055, 0.1, 6), mats.secondary, [side * 0.135, 0.145, 0.07], [0.75, 0, -side * 0.35], [0.9, 1, 0.35]);
    }
    addExpressiveEyes(head, mats, { x: 0.085, y: 0.05, z: 0.155, radius: 0.034 });
    parts.head = head;

    // ICONIC CURLY CORKSCREW PIG TAIL!
    const tail = new THREE.Group();
    tail.position.set(0, 0.4, -0.35);
    g.add(tail);
    addCurvedTube(
      tail,
      [
        [0, 0, 0],
        [0.05, 0.04, -0.06],
        [0, 0.09, -0.11],
        [-0.05, 0.05, -0.08],
        [0.02, 0.01, -0.14],
        [0.05, 0.07, -0.17],
      ],
      0.018,
      mats.secondary,
      18,
      8
    );
    parts.tail = tail;

    return { seatHeight: 0.56, interactHeight: 0.48, handHoldScale: 0.42 };
  }

  // ---------------------------------------------------------------------------
  // 8. BROWN HORSE (NGỰA NÂU): Tall athletic long-legged steed, graceful arched
  //    neck with LAYERED FLOWING DARK MANE, elongated sculpted horse head with
  //    white forehead blaze, leather saddle blanket, and long flowing layered tail!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_horse') {
    const g = new THREE.Group();
    g.scale.setScalar(1.16);
    bodyGroup.add(g);
    shadowMesh.scale.set(1.15, 1.65, 1);

    // 4 tall athletic horse legs with white fetlock socks & dark hooves
    for (const [lx, lz] of [[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.3], [0.14, -0.3]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.56, lz);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.058, 0.042, 0.28, 10), mats.primary, [0, -0.14, 0]);
      addMesh(leg, new THREE.SphereGeometry(0.045, 8, 8), mats.primary, [0, -0.28, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.04, 0.036, 0.22, 10), mats.primary, [0, -0.4, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.04, 0.042, 0.06, 10), mats.white, [0, -0.48, 0]);
      addMesh(leg, new THREE.CylinderGeometry(0.044, 0.052, 0.06, 10), mats.dark, [0, -0.53, 0.01]);
      parts.legs.push(leg);
    }

    // Sleek athletic horse torso + colorful woven saddle blanket & leather saddle!
    addMesh(g, new THREE.CapsuleGeometry(0.21, 0.54, 10, 16), mats.primary, [0, 0.72, 0], [Math.PI / 2, 0, 0], [0.95, 1, 1.02]);
    addMesh(g, new THREE.BoxGeometry(0.42, 0.14, 0.36), mats.red, [0, 0.86, 0.0]);
    addMesh(g, new THREE.BoxGeometry(0.36, 0.08, 0.26), mats.secondary, [0, 0.94, -0.02]);
    // Saddle girth strap
    addMesh(g, new THREE.TorusGeometry(0.21, 0.018, 6, 18), mats.dark, [0, 0.72, 0.02]);

    // Tall graceful arched horse neck + LAYERED DARK FLOWING MANE!
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.16, 0.44, 12), mats.primary, [0, 0.95, 0.34], [0.46, 0, 0]);
    for (let i = 0; i < 6; i++) {
      addMesh(
        g,
        new THREE.BoxGeometry(0.055, 0.11, 0.09),
        mats.dark,
        [0, 0.84 + i * 0.068, 0.22 + i * 0.032],
        [0.45, 0, 0]
      );
    }

    // Elongated sculpted equine head with white blaze stripe, nostrils, alert ears, bridle!
    const head = new THREE.Group();
    head.position.set(0, 1.15, 0.47);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.135, 14, 12), mats.primary, [0, 0.02, 0]);
    // Long tapering horse muzzle
    addMesh(head, new THREE.CylinderGeometry(0.068, 0.105, 0.26, 12), mats.primary, [0, -0.07, 0.17], [1.18, 0, 0]);
    addMesh(head, new THREE.SphereGeometry(0.072, 10, 8), mats.secondary, [0, -0.11, 0.28], [0, 0, 0], [1.05, 0.85, 0.95]);
    // White forehead blaze stripe
    addMesh(head, new THREE.BoxGeometry(0.038, 0.2, 0.028), mats.white, [0, 0.01, 0.13], [-0.45, 0, 0]);
    // Leather bridle straps
    addMesh(head, new THREE.TorusGeometry(0.075, 0.012, 6, 14), mats.dark, [0, -0.08, 0.22], [1.15, 0, 0]);
    // Alert upright horse ears + forelock hair tuft
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.ConeGeometry(0.038, 0.13, 8), mats.primary, [side * 0.075, 0.16, -0.02], [0.15, 0, -side * 0.18]);
    }
    addMesh(head, new THREE.ConeGeometry(0.05, 0.12, 6), mats.dark, [0, 0.13, 0.07], [0.55, 0, 0]);
    addExpressiveEyes(head, mats, { x: 0.098, y: 0.04, z: 0.08, radius: 0.03 });
    parts.head = head;

    // Long lush flowing horse tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.78, -0.44);
    g.add(tail);
    addCurvedTube(
      tail,
      [
        [0, 0, 0],
        [0, -0.12, -0.14],
        [0, -0.34, -0.18],
        [0, -0.52, -0.14],
      ],
      0.052,
      mats.dark,
      14,
      8
    );
    parts.tail = tail;

    return { seatHeight: 1.05, interactHeight: 1.12, handHoldScale: 0.2 };
  }

  // ---------------------------------------------------------------------------
  // 9. BENGAL TIGER (HỔ VẰN): Muscular prowling feline with PROCEDURAL JAGGED
  //    TIGER STRIPE TEXTURE (no ugly floating black rings!), white belly & chest,
  //    broad fierce face with WHITE FURRY CHEEK RUFFS, forehead "王" stripe mark,
  //    fierce angled amber eyes, whiskers, pink nose, fangs, ringed tail!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_tiger') {
    const g = new THREE.Group();
    g.scale.setScalar(1.16);
    bodyGroup.add(g);
    shadowMesh.scale.set(1.25, 1.55, 1);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.48, 0);
    pivot.userData.baseY = 0.48;
    g.add(pivot);
    parts.bodyPivot = pivot;

    const tigerTex = ctx.makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = ctx.primaryHex;
      c.fillRect(0, 0, w, h);
      // White belly band
      c.fillStyle = '#fffbeb';
      c.fillRect(0, h * 0.76, w, h * 0.24);
      // Organic tapered black tiger stripes!
      c.fillStyle = '#141418';
      for (let i = 0; i < 8; i++) {
        const x = i * 32 + 12;
        c.beginPath();
        c.moveTo(x - 7, 0);
        c.lineTo(x + 7, 0);
        c.lineTo(x + 2, h * 0.68);
        c.lineTo(x - 4, h * 0.56);
        c.closePath();
        c.fill();
      }
    });
    const tigerMat = ctx.makeMat('#ffffff', { map: tigerTex, roughness: 0.58 });
    const amberEyeMat = ctx.makeMat('#f59e0b', { roughness: 0.18 });

    // 4 muscular tiger legs with thick white-padded clawed paws
    for (const [lx, lz] of [[-0.15, 0.26], [0.15, 0.26], [-0.15, -0.25], [0.15, -0.25]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, -0.14, lz);
      pivot.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.072, 0.056, 0.29, 12), tigerMat, [0, -0.14, 0]);
      addMesh(leg, new THREE.SphereGeometry(0.068, 10, 8), mats.white, [0, -0.3, 0.03], [0, 0, 0], [1.05, 0.65, 1.3]);
      parts.legs.push(leg);
    }

    // Muscular prowling feline torso + crisp cream chest & belly
    addMesh(pivot, new THREE.CapsuleGeometry(0.21, 0.5, 12, 18), tigerMat, [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.02, 1, 0.96]);
    addMesh(pivot, new THREE.SphereGeometry(0.185, 12, 10), mats.white, [0, -0.04, 0.04], [0, 0, 0], [0.88, 0.56, 1.5]);
    addMesh(pivot, new THREE.SphereGeometry(0.175, 12, 10), mats.white, [0, 0.03, 0.32], [0, 0, 0], [0.95, 0.92, 0.72]);

    // Broad regal Tiger head with WHITE FURRY CHEEK RUFFS, forehead stripes, articulated jaw & roar wave!
    const head = new THREE.Group();
    head.position.set(0, 0.20, 0.44);
    pivot.add(head);
    addMesh(head, new THREE.SphereGeometry(0.2, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.14, 0.98, 1.0]);
    parts.ears = parts.ears ?? [];
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.ConeGeometry(0.095, 0.16, 8), mats.white, [side * 0.19, -0.055, 0.04], [0, 0, -side * 1.18], [0.9, 1, 0.72]);
      addMesh(head, new THREE.BoxGeometry(0.085, 0.02, 0.025), mats.dark, [side * 0.165, -0.01, 0.1], [0, side * 0.5, -side * 0.2]);
      const ear = new THREE.Group();
      ear.position.set(side * 0.14, 0.165, -0.02);
      ear.rotation.set(0, 0, -side * 0.3);
      ear.userData = { side, baseRotX: 0, baseRotZ: -side * 0.3 };
      head.add(ear);
      addMesh(ear, new THREE.CylinderGeometry(0.068, 0.068, 0.04, 12), mats.primary, [0, 0, 0], [Math.PI / 2, 0, 0]);
      addMesh(ear, new THREE.CylinderGeometry(0.038, 0.038, 0.044, 10), mats.dark, [0, 0, 0.002], [Math.PI / 2, 0, 0]);
      parts.ears.push(ear);
    }
    // Iconic forehead "王" (King) black tiger stripe pattern!
    addMesh(head, new THREE.BoxGeometry(0.024, 0.12, 0.024), mats.dark, [0, 0.11, 0.16], [-0.45, 0, 0]);
    for (const sy of [0.08, 0.125, 0.165]) {
      addMesh(head, new THREE.BoxGeometry(0.11, 0.018, 0.024), mats.dark, [0, sy, 0.155 - (sy - 0.08) * 0.45], [-0.4, 0, 0]);
    }
    // White muzzle pads + pink triangular nose + twin sharp white tiger fangs!
    addMesh(head, new THREE.SphereGeometry(0.075, 10, 8), mats.white, [-0.058, -0.06, 0.165]);
    addMesh(head, new THREE.SphereGeometry(0.075, 10, 8), mats.white, [0.058, -0.06, 0.165]);
    addMesh(head, new THREE.ConeGeometry(0.042, 0.042, 3), mats.pink, [0, -0.025, 0.222], [Math.PI, 0, 0]);
    addMesh(head, new THREE.ConeGeometry(0.015, 0.048, 6), mats.white, [-0.042, -0.105, 0.205], [Math.PI, 0, 0]);
    addMesh(head, new THREE.ConeGeometry(0.015, 0.048, 6), mats.white, [0.042, -0.105, 0.205], [Math.PI, 0, 0]);

    // Hinged lower tiger jaw + tongue + dramatic roar wave rings
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.095, 0.11);
    head.add(jaw);
    addMesh(jaw, new THREE.SphereGeometry(0.068, 10, 8), mats.white, [0, -0.01, 0.04], [0, 0, 0], [1.1, 0.55, 0.95]);
    addMesh(jaw, new THREE.SphereGeometry(0.05, 8, 6), mats.dark, [0, 0.01, 0.035], [0, 0, 0], [1.0, 0.35, 0.9]);
    parts.jaw = jaw;

    const tongue = new THREE.Group();
    tongue.position.set(0, 0.008, 0.06);
    jaw.add(tongue);
    addMesh(tongue, new THREE.SphereGeometry(0.032, 8, 6), mats.pink, [0, -0.015, 0.02], [0.4, 0, 0], [1.0, 1.2, 0.4]);
    parts.tongue = tongue;

    const barkWave = new THREE.Group();
    barkWave.position.set(0, -0.05, 0.34);
    barkWave.visible = false;
    head.add(barkWave);
    addMesh(barkWave, new THREE.TorusGeometry(0.11, 0.014, 8, 20), mats.emissiveRed, [0, 0, 0]);
    addMesh(barkWave, new THREE.TorusGeometry(0.19, 0.012, 8, 24), mats.emissiveWarm, [0, 0, 0.09]);
    parts.barkWave = barkWave;

    addExpressiveEyes(head, mats, {
      x: 0.088,
      y: 0.035,
      z: 0.165,
      radius: 0.038,
      irisMat: amberEyeMat,
      angryBrow: true,
    });
    addWhiskers(head, mats, { x: 0.11, y: -0.055, z: 0.16, length: 0.16, colorMat: mats.white });
    parts.head = head;

    // Long curved black-ringed tiger tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.08, -0.44);
    pivot.add(tail);
    addCurvedTube(
      tail,
      [
        [0, 0, 0],
        [0, -0.04, -0.18],
        [0, 0.05, -0.34],
        [0, 0.18, -0.42],
      ],
      0.034,
      tigerMat,
      14,
      8
    );
    addMesh(tail, new THREE.SphereGeometry(0.04, 8, 8), mats.dark, [0, 0.185, -0.425]);
    parts.tail = tail;

    return { seatHeight: 0.88, interactHeight: 0.8, handHoldScale: 0.24 };
  }

  // ---------------------------------------------------------------------------
  // 10. BABY ELEPHANT (VOI CON): Massive rotund pillar-legged silhouette,
  //     HUGE wide fan ears w/ soft pink inner flaps, LONG CURVED TRUNK curling up,
  //     CURVED IVORY TUSKS, white toenails, expressive friendly eyes!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_elephant') {
    const g = new THREE.Group();
    g.scale.setScalar(1.2);
    bodyGroup.add(g);
    shadowMesh.scale.set(1.5, 1.65, 1);

    // 4 thick pillar elephant legs with 3 rounded white toenails on each foot!
    for (const [lx, lz] of [[-0.2, 0.22], [0.2, 0.22], [-0.2, -0.22], [0.2, -0.22]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.34, lz);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.11, 0.12, 0.34, 14), mats.primary, [0, -0.17, 0]);
      for (const nx of [-0.045, 0, 0.045]) {
        addMesh(leg, new THREE.SphereGeometry(0.028, 8, 6), mats.cream, [nx, -0.32, 0.105], [0, 0, 0], [0.9, 0.7, 0.7]);
      }
      parts.legs.push(leg);
    }

    // Massive rotund elephant body + decorative red/gold cloth blanket on back!
    addMesh(g, new THREE.SphereGeometry(0.36, 18, 14), mats.primary, [0, 0.56, 0], [0, 0, 0], [1.02, 0.96, 1.24]);
    addMesh(g, new THREE.BoxGeometry(0.58, 0.12, 0.44), mats.red, [0, 0.85, -0.02]);
    addMesh(g, new THREE.BoxGeometry(0.61, 0.035, 0.47), mats.yellow, [0, 0.79, -0.02]);

    // Large friendly elephant head with GIANT FAN EARS, CURVED TRUNK, IVORY TUSKS!
    const head = new THREE.Group();
    head.position.set(0, 0.7, 0.4);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.26, 16, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.02, 1.05, 0.96]);

    // Iconic HUGE curved elephant trunk curling playfully upward at the tip!
    addCurvedTube(
      head,
      [
        [0, -0.04, 0.2],
        [0, -0.18, 0.32],
        [0, -0.32, 0.35],
        [0, -0.28, 0.46],
        [0, -0.16, 0.49],
      ],
      0.062,
      mats.primary,
      18,
      10
    );
    // Curved ivory tusks!
    for (const side of [-1, 1]) {
      addCurvedTube(
        head,
        [
          [side * 0.1, -0.1, 0.17],
          [side * 0.15, -0.14, 0.28],
          [side * 0.16, -0.07, 0.36],
        ],
        0.026,
        mats.cream,
        12,
        8
      );
      // GIANT wide fan-shaped elephant ears with pink inner lining!
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.23, 0.04, -0.04);
      earPivot.rotation.set(0, -side * 0.38, 0);
      head.add(earPivot);
      addMesh(earPivot, new THREE.CylinderGeometry(0.24, 0.22, 0.04, 16), mats.primary, [side * 0.14, 0, 0], [Math.PI / 2, 0, 0], [1.1, 1, 1.18]);
      addMesh(earPivot, new THREE.CylinderGeometry(0.18, 0.16, 0.045, 14), mats.pink, [side * 0.13, -0.01, 0.01], [Math.PI / 2, 0, 0], [1.0, 1, 1.1]);
    }
    addExpressiveEyes(head, mats, { x: 0.125, y: 0.055, z: 0.21, radius: 0.038, brow: true });
    parts.head = head;

    // Skinny elephant tail with black tuft
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.44);
    g.add(tail);
    addCurvedTube(tail, [[0, 0, 0], [0, -0.16, -0.08], [0, -0.32, -0.06]], 0.02, mats.primary, 10, 8);
    addMesh(tail, new THREE.ConeGeometry(0.045, 0.1, 8), mats.dark, [0, -0.36, -0.06], [Math.PI, 0, 0]);
    parts.tail = tail;

    return { seatHeight: 1.08, interactHeight: 0.92, handHoldScale: 0.18 };
  }

  // ---------------------------------------------------------------------------
  // 11. ROOSTER (GÀ TRỐNG): Proud puffed golden chest, TALL MULTI-LOBED RED COMB,
  //     red wattle under sharp beak, feathered wings, and HUGE DRAMATIC ARCHING
  //     IRIDESCENT MULTI-FEATHER SICKLE TAIL PLUME!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_chicken') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(0.85, 0.95, 1);

    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.085, 0.22, 0.02);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.02, 0.018, 0.2, 8), mats.yellow, [0, -0.1, 0]);
      // 3 distinct rooster toes + spur
      for (const a of [-0.45, 0, 0.45]) {
        addMesh(leg, new THREE.BoxGeometry(0.022, 0.018, 0.1), mats.yellow, [Math.sin(a) * 0.03, -0.2, Math.cos(a) * 0.045], [0, a, 0]);
      }
      parts.legs.push(leg);
    }

    // Proud plump rooster body + golden neck hackle ruff
    addMesh(g, new THREE.SphereGeometry(0.22, 16, 12), mats.primary, [0, 0.36, 0], [0, 0, 0], [0.88, 0.92, 1.24]);
    addMesh(g, new THREE.ConeGeometry(0.16, 0.24, 12), mats.secondary, [0, 0.48, 0.14], [0.35, 0, 0]);

    // Head with ICONIC MULTI-LOBED RED COMB + RED WATTLE + SHARP YELLOW BEAK!
    const head = new THREE.Group();
    head.position.set(0, 0.62, 0.2);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.125, 14, 12), mats.primary);
    // 4-lobed bright red rooster comb (mào gà trống!)
    const combLobes: [number, number, number][] = [
      [0, 0.145, 0.06],
      [0, 0.175, 0.01],
      [0, 0.165, -0.045],
      [0, 0.135, -0.095],
    ];
    for (const [cx, cy, cz] of combLobes) {
      addMesh(head, new THREE.SphereGeometry(0.048, 10, 8), mats.red, [cx, cy, cz], [0, 0, 0], [0.55, 1.2, 0.9]);
    }
    // Red wattle hanging below beak!
    addMesh(head, new THREE.SphereGeometry(0.036, 8, 8), mats.red, [0, -0.075, 0.105], [0, 0, 0], [0.85, 1.25, 0.7]);
    // Sharp curved golden beak
    addMesh(head, new THREE.ConeGeometry(0.044, 0.12, 8), mats.yellow, [0, -0.01, 0.155], [Math.PI / 2 + 0.15, 0, 0]);
    addExpressiveEyes(head, mats, { x: 0.078, y: 0.035, z: 0.088, radius: 0.028 });
    parts.head = head;

    // Layered folded feathered wings
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.18, 0.39, 0);
      g.add(wing);
      addMesh(wing, new THREE.SphereGeometry(0.14, 12, 10), mats.secondary, [side * 0.02, -0.02, -0.02], [0.1, 0, 0], [0.35, 0.85, 1.3]);
      addMesh(wing, new THREE.SphereGeometry(0.1, 10, 8), mats.accent, [side * 0.035, -0.04, -0.07], [0.1, 0, 0], [0.3, 0.7, 1.1]);
      parts.wings.push(wing);
    }

    // DRAMATIC ARCHING IRIDESCENT SICKLE TAIL PLUME (unmistakable rooster silhouette!)
    const tail = new THREE.Group();
    tail.position.set(0, 0.44, -0.22);
    g.add(tail);
    const plumeColors = [mats.green, mats.blue, mats.accent, mats.red, mats.green];
    for (let i = 0; i < 5; i++) {
      const spread = (i - 2) * 0.055;
      addCurvedTube(
        tail,
        [
          [spread * 0.4, 0, 0],
          [spread * 0.8, 0.22 + (2 - Math.abs(i - 2)) * 0.04, -0.1],
          [spread, 0.34 + (2 - Math.abs(i - 2)) * 0.05, -0.26],
          [spread * 1.1, 0.18, -0.38],
        ],
        0.028,
        plumeColors[i]!,
        14,
        8
      );
    }
    parts.tail = tail;

    return { seatHeight: 0.44, interactHeight: 0.56, handHoldScale: 0.5 };
  }

  // ---------------------------------------------------------------------------
  // 12. POND DUCK (VỊT ĐỒNG): Boat-shaped floating body, glossy emerald head
  //     with white neck ring, WIDE FLAT BRIGHT-ORANGE DUCK BILL, webbed feet!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_duck') {
    const g = new THREE.Group();
    bodyGroup.add(g);
    shadowMesh.scale.set(0.85, 1.05, 1);

    // Webbed bright orange duck feet
    const orangeMat = ctx.makeMat('#f97316', { roughness: 0.45 });
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.09, 0.15, 0);
      g.add(leg);
      addMesh(leg, new THREE.CylinderGeometry(0.02, 0.02, 0.13, 8), orangeMat, [0, -0.065, 0]);
      addMesh(leg, new THREE.ConeGeometry(0.075, 0.12, 4), orangeMat, [0, -0.135, 0.04], [-Math.PI / 2, 0, 0], [1.1, 1, 0.22]);
      parts.legs.push(leg);
    }

    // Boat-shaped plump duck body + upturned duck tail
    addMesh(g, new THREE.SphereGeometry(0.22, 16, 12), mats.primary, [0, 0.29, 0], [0, 0, 0], [0.92, 0.82, 1.38]);
    addMesh(g, new THREE.ConeGeometry(0.11, 0.2, 8), mats.primary, [0, 0.37, -0.28], [-1.05, 0, 0]);
    // White neck ring + curved neck
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.105, 0.2, 12), mats.primary, [0, 0.45, 0.18], [0.22, 0, 0]);
    addMesh(g, new THREE.TorusGeometry(0.086, 0.018, 8, 16), mats.white, [0, 0.49, 0.2], [Math.PI / 2, 0, 0]);

    // Duck head with WIDE FLAT ORANGE DUCK BILL!
    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.22);
    g.add(head);
    addMesh(head, new THREE.SphereGeometry(0.135, 14, 12), mats.accent);
    // SIGNATURE WIDE FLAT SPATULATE ORANGE DUCK BILL!
    addMesh(head, new THREE.SphereGeometry(0.095, 12, 8), orangeMat, [0, -0.025, 0.165], [0.06, 0, 0], [1.18, 0.36, 1.48]);
    addMesh(head, new THREE.SphereGeometry(0.078, 10, 8), orangeMat, [0, -0.055, 0.145], [0.1, 0, 0], [1.05, 0.26, 1.25]);
    addExpressiveEyes(head, mats, { x: 0.082, y: 0.032, z: 0.092, radius: 0.028 });
    parts.head = head;

    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.19, 0.32, 0);
      g.add(wing);
      addMesh(wing, new THREE.SphereGeometry(0.14, 12, 10), mats.secondary, [side * 0.02, -0.01, -0.02], [0, 0, 0], [0.32, 0.72, 1.38]);
      parts.wings.push(wing);
    }

    return { seatHeight: 0.4, interactHeight: 0.5, handHoldScale: 0.5 };
  }

  // ---------------------------------------------------------------------------
  // 13. KOI FISH (CÁ KOI): Sculpted tapering koi silhouette with PROCEDURAL
  //     CALICO RED-WHITE-BLACK KOI TEXTURE, flowing dorsal fin, fan pectoral fins,
  //     forked flowing tail fin, and koi barbel whiskers!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_fish') {
    shadowMesh.scale.set(0.55, 0.34, 1);
    const fish = new THREE.Group();
    fish.position.y = 0.4;
    bodyGroup.add(fish);

    const koiTex = ctx.makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#fffbeb';
      c.fillRect(0, 0, w, h);
      c.fillStyle = ctx.primaryHex;
      c.beginPath();
      c.ellipse(w * 0.32, h * 0.35, 58, 36, 0.2, 0, Math.PI * 2);
      c.ellipse(w * 0.74, h * 0.45, 54, 42, -0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#18181b';
      c.beginPath();
      c.ellipse(w * 0.54, h * 0.3, 24, 18, 0.1, 0, Math.PI * 2);
      c.ellipse(w * 0.2, h * 0.52, 18, 14, 0, 0, Math.PI * 2);
      c.fill();
    });
    const koiMat = ctx.makeMat('#ffffff', { map: koiTex, roughness: 0.28, metalness: 0.08 });

    // Streamlined koi body
    addMesh(fish, new THREE.SphereGeometry(0.22, 18, 14), koiMat, [0, 0, 0.04], [0, 0, 0], [0.68, 0.85, 1.75]);
    // Flowing translucent-look dorsal crest fin
    addMesh(fish, new THREE.BoxGeometry(0.025, 0.16, 0.34), mats.white, [0, 0.21, -0.04], [-0.15, 0, 0]);
    // Twin wide fan pectoral fins!
    for (const side of [-1, 1]) {
      const fin = new THREE.Group();
      fin.position.set(side * 0.13, -0.05, 0.12);
      fish.add(fin);
      addMesh(fin, new THREE.ConeGeometry(0.14, 0.22, 6), mats.white, [side * 0.1, -0.02, -0.04], [0.2, -side * 0.4, -side * 1.35], [1, 1, 0.22]);
      parts.wings.push(fin);
    }
    // Forked V-shaped flowing tail fin!
    const tail = new THREE.Group();
    tail.position.set(0, 0, -0.34);
    fish.add(tail);
    addMesh(tail, new THREE.ConeGeometry(0.13, 0.28, 6), mats.primary, [0, 0.09, -0.14], [Math.PI / 2 - 0.35, 0, 0], [0.2, 1, 1]);
    addMesh(tail, new THREE.ConeGeometry(0.13, 0.28, 6), mats.white, [0, -0.09, -0.14], [Math.PI / 2 + 0.35, 0, 0], [0.2, 1, 1]);
    parts.tail = tail;

    // Iconic Koi barbel whiskers at mouth + glossy eyes!
    addExpressiveEyes(fish, mats, { x: 0.105, y: 0.05, z: 0.28, radius: 0.036 });
    for (const side of [-1, 1]) {
      addCurvedTube(fish, [[side * 0.06, -0.04, 0.36], [side * 0.13, -0.09, 0.4]], 0.008, mats.primary, 6, 6);
    }
    return { interactHeight: 0.42, handHoldScale: 0.55 };
  }

  // ---------------------------------------------------------------------------
  // 14. SPARROW BIRD (CHIM SẺ): Speckled warm-brown plumage, cream belly, dark
  //     cheek patch, perched tiny claws, fanned tail feathers, layered swept wings!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_bird') {
    shadowMesh.scale.setScalar(0.55);
    const flier = new THREE.Group();
    flier.position.y = 0.62;
    bodyGroup.add(flier);

    addMesh(flier, new THREE.SphereGeometry(0.18, 16, 12), mats.primary, [0, 0, 0], [0, 0, 0], [0.86, 0.88, 1.3]);
    addMesh(flier, new THREE.SphereGeometry(0.15, 12, 10), mats.cream, [0, -0.055, 0.04], [0, 0, 0], [0.85, 0.72, 1.1]);
    // Fanned feathered tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.21);
    flier.add(tail);
    for (const a of [-0.24, 0, 0.24]) {
      addMesh(tail, new THREE.BoxGeometry(0.065, 0.018, 0.24), mats.secondary, [Math.sin(a) * 0.06, 0.02, -0.1], [0.18, a, 0]);
    }
    parts.tail = tail;

    const head = new THREE.Group();
    head.position.set(0, 0.14, 0.2);
    flier.add(head);
    addMesh(head, new THREE.SphereGeometry(0.12, 14, 12), mats.primary);
    addMesh(head, new THREE.SphereGeometry(0.09, 10, 8), mats.cream, [0, -0.04, 0.04], [0, 0, 0], [1.1, 0.7, 0.9]);
    addMesh(head, new THREE.ConeGeometry(0.04, 0.12, 8), mats.yellow, [0, -0.015, 0.145], [Math.PI / 2, 0, 0]);
    addExpressiveEyes(head, mats, { x: 0.075, y: 0.032, z: 0.085, radius: 0.028 });
    parts.head = head;

    // Swept multi-layer wings
    for (const side of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(side * 0.13, 0.04, 0.02);
      flier.add(w);
      addMesh(w, new THREE.BoxGeometry(0.28, 0.026, 0.17), mats.secondary, [side * 0.13, 0, -0.02], [0, -side * 0.18, 0]);
      addMesh(w, new THREE.BoxGeometry(0.2, 0.022, 0.12), mats.dark, [side * 0.24, 0, -0.07], [0, -side * 0.34, 0]);
      parts.wings.push(w);
    }
    return { interactHeight: 0.72, handHoldScale: 0.55 };
  }

  // ---------------------------------------------------------------------------
  // 15. HONEY BEE (ONG MẬT): Crisp yellow-black striped fuzzy abdomen, sharp
  //     stinger, distinct thorax & smiling head w/ curled antennae, 4 translucent wings!
  // ---------------------------------------------------------------------------
  if (shape === 'animal_bee') {
    shadowMesh.scale.setScalar(0.5);
    const flier = new THREE.Group();
    flier.position.y = 0.65;
    bodyGroup.add(flier);

    const beeTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#facc15';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#18181b';
      for (const y of [22, 62, 100]) {
        c.fillRect(0, y, w, 18);
      }
    });
    const beeMat = ctx.makeMat('#ffffff', { map: beeTex, roughness: 0.55 });

    // Striped plump abdomen + sharp stinger!
    addMesh(flier, new THREE.SphereGeometry(0.18, 16, 14), beeMat, [0, 0, -0.06], [Math.PI / 2, 0, 0], [0.92, 1.35, 0.92]);
    addMesh(flier, new THREE.ConeGeometry(0.032, 0.11, 8), mats.dark, [0, -0.01, -0.32], [-Math.PI / 2, 0, 0]);
    // Cute yellow head + glossy big eyes + curled antennae
    const head = new THREE.Group();
    head.position.set(0, 0.04, 0.2);
    flier.add(head);
    addMesh(head, new THREE.SphereGeometry(0.12, 14, 12), mats.yellow);
    addExpressiveEyes(head, mats, { x: 0.055, y: 0.025, z: 0.095, radius: 0.032 });
    for (const side of [-1, 1]) {
      addCurvedTube(head, [[side * 0.04, 0.1, 0.03], [side * 0.08, 0.19, 0.09], [side * 0.11, 0.21, 0.15]], 0.01, mats.dark, 8, 6);
      addMesh(head, new THREE.SphereGeometry(0.02, 8, 8), mats.dark, [side * 0.11, 0.21, 0.155]);
    }
    parts.head = head;

    // 4 shimmering translucent veined bee wings
    for (const side of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(side * 0.07, 0.14, 0.02);
      flier.add(w);
      addMesh(w, new THREE.SphereGeometry(0.16, 12, 8), mats.glass, [side * 0.14, 0.05, 0.02], [0, 0, side * 0.3], [1.35, 0.14, 0.75]);
      addMesh(w, new THREE.SphereGeometry(0.11, 10, 8), mats.glass, [side * 0.1, 0.03, -0.09], [0, 0, side * 0.22], [1.2, 0.14, 0.65]);
      parts.wings.push(w);
    }
    return { interactHeight: 0.72, handHoldScale: 0.55 };
  }

  // ---------------------------------------------------------------------------
  // 16. MONARCH / SWALLOWTAIL BUTTERFLY (BƯỚM VÀNG): Sculpted symmetrical 4-wing
  //     patterned butterfly with dark borders, bright eye-spots, & curled antennae!
  // ---------------------------------------------------------------------------
  shadowMesh.scale.setScalar(0.5);
  const flier = new THREE.Group();
  flier.position.y = 0.66;
  bodyGroup.add(flier);

  addMesh(flier, new THREE.CapsuleGeometry(0.038, 0.28, 8, 10), mats.dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
  addMesh(flier, new THREE.SphereGeometry(0.055, 10, 8), mats.dark, [0, 0.02, 0.17]);
  for (const side of [-1, 1]) {
    addCurvedTube(flier, [[side * 0.02, 0.05, 0.19], [side * 0.08, 0.14, 0.27], [side * 0.11, 0.15, 0.31]], 0.008, mats.dark, 8, 6);
    addMesh(flier, new THREE.SphereGeometry(0.016, 6, 6), mats.yellow, [side * 0.11, 0.15, 0.315]);

    const wPivot = new THREE.Group();
    wPivot.position.set(side * 0.035, 0.02, 0);
    flier.add(wPivot);
    // Upper forewing with dark border & bright decorative eye-spot!
    addMesh(wPivot, new THREE.CylinderGeometry(0.24, 0.24, 0.018, 16), mats.dark, [side * 0.22, 0, 0.09], [0, 0, 0], [1.15, 1, 0.88]);
    addMesh(wPivot, new THREE.CylinderGeometry(0.2, 0.2, 0.022, 14), mats.primary, [side * 0.21, 0.001, 0.09], [0, 0, 0], [1.12, 1, 0.85]);
    addMesh(wPivot, new THREE.CylinderGeometry(0.055, 0.055, 0.026, 12), mats.white, [side * 0.3, 0.002, 0.14]);
    // Lower hindwing with swallowtail accent spot
    addMesh(wPivot, new THREE.CylinderGeometry(0.17, 0.17, 0.018, 14), mats.dark, [side * 0.16, 0, -0.14], [0, 0, 0], [0.95, 1, 1.15]);
    addMesh(wPivot, new THREE.CylinderGeometry(0.135, 0.135, 0.022, 12), mats.secondary, [side * 0.15, 0.001, -0.14], [0, 0, 0], [0.92, 1, 1.1]);
    addMesh(wPivot, new THREE.CylinderGeometry(0.04, 0.04, 0.026, 10), mats.accent, [side * 0.18, 0.002, -0.19]);
    parts.wings.push(wPivot);
  }
  return { interactHeight: 0.72, handHoldScale: 0.55 };
}
