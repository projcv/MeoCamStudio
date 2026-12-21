import * as THREE from 'three';
import {
  addCurvedTube,
  addExpressiveEyes,
  addMesh,
  buildDetailedWheel3D,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Bespoke, high-detail multi-part 3D models for 3 themed expansion packs:
 *  - War & Battlefield (12 assets): war_* / vehicle_battle_tank / vehicle_military_jeep / vehicle_fighter_jet / vehicle_combat_helicopter / ...
 *  - Prehistoric & Dinosaurs (12 assets): animal_dino_* / animal_woolly_mammoth / tool_stone_spear / tool_caveman_club / plant_prehistoric_fern / prop_dino_* / env_volcano_lava
 *  - Ocean & Islands (12 assets): animal_great_shark / animal_sea_turtle / animal_blue_whale / animal_island_crab / vehicle_pirate_galleon / vehicle_patrol_ship / vehicle_yellow_submarine / plant_coconut_palm / prop_treasure_chest / prop_ship_anchor / env_island_lighthouse / env_coral_reef
 *
 * Every model is grounded with pivot at bottom-center (y = 0) and wires rig parts cleanly
 * into ctx.parts so all animations (walk, run, interact, activate, rotate, idle) work out of the box.
 */
export function buildThemedPackAsset3D(
  shape: string,
  ctx: BuildContext3D
): CategoryBuildMetrics | null {
  const { mats, parts, bodyGroup, shadowMesh, primaryHex, secondaryHex, accentHex, makeMat, makeCanvasTexture } =
    ctx;

  // =========================================================================
  // THEME 1: CHIẾN TRANH & CHIẾN TRƯỜNG (WAR & BATTLEFIELD — 12 3D ASSETS)
  // =========================================================================

  if (shape === 'vehicle_battle_tank') {
    shadowMesh.scale.set(2.35, 2.7, 1);
    const armorMat = makeMat(primaryHex, { roughness: 0.68, metalness: 0.28 });
    const darkSteel = makeMat('#2b3329', { roughness: 0.52, metalness: 0.55 });
    const starTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(0,0,0,0.28)';
      c.lineWidth = 4;
      c.strokeRect(6, 6, w - 12, h - 12);
      // 5-pointed star insignia
      c.fillStyle = accentHex;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 34 : 14;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const x = w / 2 + Math.cos(a) * r;
        const y = h / 2 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
    });
    const insigniaMat = makeMat('#ffffff', { roughness: 0.6, metalness: 0.25, map: starTex });

    // Lower armored hull & sloped glacis
    addMesh(bodyGroup, new THREE.BoxGeometry(1.12, 0.36, 1.88), armorMat, [0, 0.42, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.24, 0.42), armorMat, [0, 0.44, 0.96], [0.46, 0, 0]);
    // Side armor skirts with star badge
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.28, 1.98), darkSteel, [side * 0.6, 0.34, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.05, 0.26, 0.58), insigniaMat, [side * 0.7, 0.44, 0.05]);
      // Continuous track belt top/bottom bars
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.06, 1.92), mats.dark, [side * 0.58, 0.05, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.06, 1.92), mats.dark, [side * 0.58, 0.44, 0]);
      // 5 road wheels per side
      for (let i = 0; i < 5; i++) {
        const wz = -0.76 + i * 0.38;
        const w = buildDetailedWheel3D(mats, 0.16, 0.22, { rimMat: darkSteel, hubMat: armorMat });
        w.position.set(side * 0.58, 0.2, wz);
        bodyGroup.add(w);
        parts.wheels.push(w);
      }
    }
    // Rotating turret + mantlet + long rifled cannon barrel + muzzle brake
    const turret = new THREE.Group();
    turret.position.set(0, 0.62, -0.06);
    addMesh(turret, new THREE.CylinderGeometry(0.44, 0.54, 0.34, 8), armorMat, [0, 0.17, 0]);
    addMesh(turret, new THREE.BoxGeometry(0.36, 0.22, 0.24), darkSteel, [0, 0.18, 0.44]);
    addMesh(turret, new THREE.CylinderGeometry(0.052, 0.068, 1.48, 12), darkSteel, [0, 0.19, 1.18], [Math.PI / 2, 0, 0]);
    addMesh(turret, new THREE.CylinderGeometry(0.082, 0.074, 0.18, 10), mats.dark, [0, 0.19, 1.92], [Math.PI / 2, 0, 0]);
    // Commander cupola & hatch + whip antenna
    addMesh(turret, new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12), darkSteel, [-0.14, 0.38, -0.1]);
    addMesh(turret, new THREE.CylinderGeometry(0.008, 0.012, 0.72, 6), mats.metal, [0.28, 0.65, -0.26]);
    bodyGroup.add(turret);
    parts.head = turret;
    // Rear twin reserve fuel drums & headlights
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.12, 0.12, 0.42, 12), darkSteel, [side * 0.32, 0.56, -0.96], [0, 0, Math.PI / 2]);
      const hl = addMesh(bodyGroup, new THREE.SphereGeometry(0.055, 8, 8), mats.emissiveWarm, [side * 0.38, 0.52, 1.02]);
      parts.lights.push(hl);
    }
    return { seatHeight: 0.96, interactHeight: 0.75, handHoldScale: 0.15 };
  }

  if (shape === 'vehicle_military_jeep') {
    shadowMesh.scale.set(1.85, 2.2, 1);
    const oliveMat = makeMat(primaryHex, { roughness: 0.65, metalness: 0.18 });
    const canvasMat = makeMat(secondaryHex, { roughness: 0.88, metalness: 0.02 });
    const grilleTex = makeCanvasTexture(128, 64, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#141812';
      for (let i = 0; i < 7; i++) {
        c.fillRect(18 + i * 14, 10, 7, h - 20);
      }
    });
    const grilleMat = makeMat('#ffffff', { roughness: 0.55, map: grilleTex });

    // Chassis + fenders + hood + slotted front grille
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.32, 1.62), oliveMat, [0, 0.38, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.22, 0.64), oliveMat, [0, 0.62, 0.46]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.74, 0.24, 0.05), grilleMat, [0, 0.52, 0.8]);
    // Open cabin floor, bench seats, steering wheel, rollbar
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.18, 0.36), canvasMat, [0, 0.58, -0.14]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.28, 0.1), canvasMat, [0, 0.74, -0.3]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.11, 0.018, 8, 16), mats.dark, [-0.22, 0.76, 0.14], [0.55, 0, 0]);
    // Framed glass windshield
    addMesh(bodyGroup, new THREE.BoxGeometry(0.84, 0.38, 0.045), oliveMat, [0, 0.88, 0.22], [-0.15, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.72, 0.28, 0.055), mats.glass, [0, 0.88, 0.22], [-0.15, 0, 0]);
    // Rollbar arch
    addCurvedTube(bodyGroup, [[-0.4, 0.56, -0.58], [-0.4, 1.08, -0.58], [0.4, 1.08, -0.58], [0.4, 0.56, -0.58]], 0.028, mats.dark, 14, 8);
    // Rear spare wheel & red fuel jerrycan
    const spare = buildDetailedWheel3D(mats, 0.2, 0.13, { rimMat: oliveMat, lugged: true });
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0.16, 0.58, -0.87);
    bodyGroup.add(spare);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.28, 0.12), mats.red, [-0.24, 0.58, -0.85]);
    // 4 heavy lugged wheels + headlights
    for (const [wx, wz] of [[-0.5, 0.52], [0.5, 0.52], [-0.5, -0.52], [0.5, -0.52]] as const) {
      const w = buildDetailedWheel3D(mats, 0.23, 0.16, { rimMat: oliveMat, hubMat: mats.dark, lugged: true });
      w.position.set(wx, 0.23, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    for (const side of [-1, 1]) {
      const hl = addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), mats.emissiveWarm, [side * 0.34, 0.56, 0.81], [Math.PI / 2, 0, 0]);
      parts.lights.push(hl);
    }
    return { seatHeight: 0.66, interactHeight: 0.72, handHoldScale: 0.16 };
  }

  if (shape === 'vehicle_fighter_jet') {
    shadowMesh.scale.set(2.3, 2.5, 1);
    const jetMat = makeMat(primaryHex, { roughness: 0.36, metalness: 0.62 });
    const trimMat = makeMat(secondaryHex, { roughness: 0.44, metalness: 0.45 });
    const roundelTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#facc15';
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 28 : 11;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const x = w / 2 + Math.cos(a) * r;
        const y = h / 2 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
    });
    const wingBadgeMat = makeMat('#ffffff', { roughness: 0.38, metalness: 0.5, map: roundelTex });

    const jet = new THREE.Group();
    jet.position.set(0, 0.72, 0);
    // Fuselage + sharp nose cone + intake ducts
    addMesh(jet, new THREE.CylinderGeometry(0.18, 0.22, 1.56, 14), jetMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(jet, new THREE.ConeGeometry(0.18, 0.62, 14), trimMat, [0, 0, 1.08], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      addMesh(jet, new THREE.BoxGeometry(0.14, 0.16, 0.56), trimMat, [side * 0.2, -0.04, 0.16]);
    }
    // Tinted bubble cockpit canopy
    addMesh(jet, new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.glass, [0, 0.13, 0.42], [0, 0, 0], [0.85, 0.9, 2.3]);
    // Swept delta wings + roundels + underwing missiles
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.25);
    wingShape.lineTo(1.02, -0.35);
    wingShape.lineTo(1.02, -0.58);
    wingShape.lineTo(0, -0.52);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.04, bevelEnabled: false });
    for (const side of [-1, 1]) {
      const wg = addMesh(jet, wingGeo, jetMat, [side * 0.14, -0.02, 0.04], [Math.PI / 2, 0, 0], [side, 1, 1]);
      parts.wings.push(wg);
      addMesh(jet, new THREE.BoxGeometry(0.26, 0.05, 0.26), wingBadgeMat, [side * 0.64, 0.01, -0.22]);
      // Sidewinder missile pod
      addMesh(jet, new THREE.CylinderGeometry(0.028, 0.028, 0.52, 8), mats.white, [side * 0.62, -0.08, -0.14], [Math.PI / 2, 0, 0]);
      addMesh(jet, new THREE.ConeGeometry(0.028, 0.09, 8), mats.red, [side * 0.62, -0.08, 0.16], [Math.PI / 2, 0, 0]);
    }
    // Twin canted vertical tail fins
    for (const side of [-1, 1]) {
      addMesh(jet, new THREE.BoxGeometry(0.04, 0.44, 0.36), trimMat, [side * 0.18, 0.24, -0.62], [-0.26, 0, -side * 0.22]);
    }
    // Glowing afterburner nozzle
    addMesh(jet, new THREE.CylinderGeometry(0.14, 0.18, 0.18, 12), mats.dark, [0, 0, -0.84], [Math.PI / 2, 0, 0]);
    const burner = addMesh(jet, new THREE.ConeGeometry(0.11, 0.34, 12), mats.emissiveWarm, [0, 0, -1.06], [-Math.PI / 2, 0, 0]);
    parts.lights.push(burner);
    // Retracted/parked landing struts
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.54, 8), mats.metal, [0, 0.27, 0.54]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), mats.dark, [0, 0.08, 0.54], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.54, 8), mats.metal, [side * 0.42, 0.27, -0.26]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), mats.dark, [side * 0.42, 0.09, -0.26], [0, 0, Math.PI / 2]);
    }
    bodyGroup.add(jet);
    return { seatHeight: 0.72, interactHeight: 0.75, handHoldScale: 0.16 };
  }

  if (shape === 'vehicle_combat_helicopter') {
    shadowMesh.scale.set(2.2, 2.5, 1);
    const hullMat = makeMat(primaryHex, { roughness: 0.58, metalness: 0.32 });
    const darkMat = makeMat(secondaryHex, { roughness: 0.52, metalness: 0.48 });

    // Landing skids + cross struts
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.028, 1.52, 8), mats.dark, [side * 0.44, 0.04, 0.06], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), mats.dark, [side * 0.38, 0.2, 0.36], [0, 0, side * 0.28]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), mats.dark, [side * 0.38, 0.2, -0.26], [0, 0, side * 0.28]);
    }
    // Armored fuselage + stepped cockpit nose + chin cannon
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.48, 1.24), hullMat, [0, 0.58, 0.08]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.36, 0.52), mats.glass, [0, 0.62, 0.82], [0.22, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.026, 0.032, 0.42, 8), mats.dark, [0, 0.34, 0.96], [Math.PI / 2, 0, 0]);
    // Stub weapon wings & rocket pods
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.07, 0.28), hullMat, [side * 0.54, 0.54, 0.06], [0, 0, -side * 0.14]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.08, 0.36, 10), darkMat, [side * 0.64, 0.44, 0.08], [Math.PI / 2, 0, 0]);
    }
    // Tail boom + vertical tail fin + spinning tail rotor
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.15, 1.32, 10), hullMat, [0, 0.64, -1.08], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.44, 0.24), darkMat, [0, 0.82, -1.68], [-0.24, 0, 0]);
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.09, 0.84, -1.68);
    addMesh(tailRotor, new THREE.BoxGeometry(0.02, 0.44, 0.05), mats.dark);
    addMesh(tailRotor, new THREE.BoxGeometry(0.02, 0.05, 0.44), mats.dark);
    bodyGroup.add(tailRotor);
    // Main rotor mast + 4-blade overhead rotor (rotates around Y -> wrap so rotor.rotation.z spins horizontally!)
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.08, 0.24, 10), mats.dark, [0, 0.94, 0.06]);
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(0, 1.07, 0.06);
    rotorPivot.rotation.x = Math.PI / 2;
    const mainRotor = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addMesh(mainRotor, new THREE.BoxGeometry(1.12, 0.08, 0.018), mats.dark, [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0], [0, 0, a]);
    }
    addMesh(mainRotor, new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), mats.accent, [0, 0, 0], [Math.PI / 2, 0, 0]);
    rotorPivot.add(mainRotor);
    bodyGroup.add(rotorPivot);
    parts.rotors.push(mainRotor);
    return { seatHeight: 0.58, interactHeight: 0.72, handHoldScale: 0.16 };
  }

  if (shape === 'tool_military_binoculars') {
    shadowMesh.scale.set(0.55, 0.55, 1);
    const bodyM = makeMat(primaryHex, { roughness: 0.68, metalness: 0.18 });
    const lensM = makeMat('#38bdf8', { roughness: 0.12, metalness: 0.65, emissive: '#0284c7', emissiveIntensity: 0.25 });
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.052, 0.072, 0.28, 14), bodyM, [side * 0.09, 0.14, 0.02], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), lensM, [side * 0.09, 0.14, 0.16], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.042, 0.05, 12), mats.dark, [side * 0.09, 0.14, -0.14], [Math.PI / 2, 0, 0]);
    }
    // Central focus bridge + wheel
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.045, 0.14), mats.dark, [0, 0.14, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.032, 0.07, 12), mats.metal, [0, 0.17, -0.02], [Math.PI / 2, 0, 0]);
    return { interactHeight: 0.25, handHoldScale: 0.9, handHoldOffset: [0, 0.02, 0.08], handHoldEuler: [0, 0, 0] };
  }

  if (shape === 'tool_field_shovel') {
    shadowMesh.scale.set(0.55, 0.55, 1);
    const bladeM = makeMat(primaryHex, { roughness: 0.42, metalness: 0.68 });
    // Tapered military entrenching blade + serrated shoulder
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.26, 0.026), bladeM, [0, 0.17, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.14, 0.12, 4), bladeM, [0, 0.04, 0], [Math.PI, Math.PI / 4, 0]);
    // Locking collar + hardwood handle + D-grip
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.034, 0.038, 0.1, 10), mats.dark, [0, 0.34, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.028, 0.56, 10), mats.wood, [0, 0.65, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.075, 0.018, 8, 14), mats.dark, [0, 0.98, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8), mats.wood, [0, 1.04, 0], [0, 0, Math.PI / 2]);
    return { interactHeight: 0.6, handHoldScale: 0.72, handHoldOffset: [0, -0.18, 0.05], handHoldEuler: [0.35, 0, 0] };
  }

  if (shape === 'equip_field_radio') {
    shadowMesh.scale.set(0.85, 0.85, 1);
    const caseM = makeMat(primaryHex, { roughness: 0.62, metalness: 0.35 });
    const panelTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#1f2922';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#86efac';
      c.fillRect(14, 16, 100, 32);
      c.fillStyle = '#064e3b';
      c.font = 'bold 18px monospace';
      c.fillText('74.5 MHz', 22, 38);
      // Speaker grille dots
      c.fillStyle = '#0f172a';
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 6; col++) {
          c.beginPath();
          c.arc(24 + col * 16, 66 + r * 14, 4, 0, Math.PI * 2);
          c.fill();
        }
      }
    });
    const panelM = makeMat('#ffffff', { roughness: 0.45, map: panelTex });

    // Rugged backpack radio body + protective bumper bars
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.58, 0.28), caseM, [0, 0.29, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.38, 0.46, 0.02), panelM, [0, 0.3, 0.145]);
    // Frequency dials + status LED
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10), mats.dark, [-0.14, 0.6, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), mats.dark, [0.02, 0.6, 0.02]);
    const led = addMesh(bodyGroup, new THREE.SphereGeometry(0.028, 8, 8), mats.emissiveRed, [0.16, 0.52, 0.145]);
    parts.lights.push(led);
    // Tall whip antenna (sways)
    const ant = new THREE.Group();
    ant.position.set(0.16, 0.58, -0.04);
    addMesh(ant, new THREE.CylinderGeometry(0.008, 0.016, 0.92, 8), mats.chrome, [0, 0.46, 0]);
    addMesh(ant, new THREE.SphereGeometry(0.022, 8, 8), mats.red, [0, 0.92, 0]);
    bodyGroup.add(ant);
    parts.swayParts.push(ant);
    // Side handset receiver + curly cord
    addMesh(bodyGroup, new THREE.BoxGeometry(0.07, 0.24, 0.07), mats.dark, [0.29, 0.34, 0.02]);
    addCurvedTube(bodyGroup, [[0.24, 0.22, 0.02], [0.34, 0.14, 0.06], [0.26, 0.08, 0.04]], 0.012, mats.dark, 10, 6);
    return { interactHeight: 0.46, handHoldScale: 0.55 };
  }

  if (shape === 'equip_artillery_cannon') {
    shadowMesh.scale.set(1.75, 2.1, 1);
    const steelM = makeMat(primaryHex, { roughness: 0.48, metalness: 0.62 });
    const shieldM = makeMat(secondaryHex, { roughness: 0.56, metalness: 0.45 });
    // Twin artillery wheels
    for (const side of [-1, 1]) {
      const w = buildDetailedWheel3D(mats, 0.36, 0.11, { rimMat: steelM, hubMat: mats.accent, lugged: true });
      w.position.set(side * 0.56, 0.36, 0.12);
      bodyGroup.add(w);
      parts.wheels.push(w);
      // Split trail stabilizer legs
      addMesh(bodyGroup, new THREE.BoxGeometry(0.1, 0.1, 1.32), steelM, [side * 0.26, 0.2, -0.52], [-0.22, side * 0.18, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.22, 0.14, 0.12), mats.dark, [side * 0.4, 0.07, -1.14]);
    }
    // Axle + angled gun shield plate
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 1.18, 10), mats.dark, [0, 0.36, 0.12], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.72, 0.06), shieldM, [0, 0.62, 0.24], [-0.2, 0, 0]);
    // Recoil cradle + long tapered cannon barrel + muzzle brake
    const barrelGrp = new THREE.Group();
    barrelGrp.position.set(0, 0.6, 0.18);
    barrelGrp.rotation.x = -0.18;
    addMesh(barrelGrp, new THREE.CylinderGeometry(0.09, 0.11, 0.68, 12), mats.dark, [0, -0.08, 0.15], [Math.PI / 2, 0, 0]);
    addMesh(barrelGrp, new THREE.CylinderGeometry(0.062, 0.095, 1.64, 14), steelM, [0, 0.06, 0.72], [Math.PI / 2, 0, 0]);
    addMesh(barrelGrp, new THREE.CylinderGeometry(0.09, 0.08, 0.2, 12), mats.dark, [0, 0.06, 1.56], [Math.PI / 2, 0, 0]);
    addMesh(barrelGrp, new THREE.BoxGeometry(0.22, 0.22, 0.28), mats.dark, [0, 0.05, -0.18]);
    bodyGroup.add(barrelGrp);
    parts.head = barrelGrp;
    return { interactHeight: 0.7, handHoldScale: 0.18 };
  }

  if (shape === 'prop_sandbag_bunker') {
    shadowMesh.scale.set(2.1, 1.25, 1);
    const bagM = makeMat(primaryHex, { roughness: 0.92, metalness: 0.02 });
    const bagM2 = makeMat(secondaryHex, { roughness: 0.92, metalness: 0.02 });
    // 3-tier staggered curved sandbag wall (14 plump bags)
    for (let row = 0; row < 3; row++) {
      const count = row === 2 ? 4 : 5;
      for (let i = 0; i < count; i++) {
        const frac = (i - (count - 1) / 2) / 2.2;
        const angle = frac * 0.52;
        const bx = Math.sin(angle) * 1.48;
        const bz = (Math.cos(angle) - 1) * 1.1;
        const by = 0.12 + row * 0.21;
        addMesh(
          bodyGroup,
          new THREE.SphereGeometry(0.22, 10, 8),
          (row + i) % 2 === 0 ? bagM : bagM2,
          [bx, by, bz],
          [0, -angle, 0],
          [1.55, 0.56, 0.84]
        );
      }
    }
    // Timber support stakes behind the sandbags
    for (const sx of [-0.75, 0, 0.75]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.045, 0.76, 8), mats.wood, [sx, 0.38, -0.26]);
    }
    return { seatHeight: 0.65, interactHeight: 0.65, handHoldScale: 0.22 };
  }

  if (shape === 'prop_military_helmet') {
    shadowMesh.scale.set(0.65, 0.65, 1);
    const domeM = makeMat(primaryHex, { roughness: 0.56, metalness: 0.32 });
    const bandM = makeMat(secondaryHex, { roughness: 0.85, metalness: 0.02 });
    // Classic rounded steel combat dome + flared lower rim
    addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), domeM, [0, 0.06, 0], [0, 0, 0], [1.02, 0.92, 1.12]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.245, 0.022, 8, 22), domeM, [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.02, 1.12, 1]);
    // Camouflage helmet strap band & gold star front badge
    addMesh(bodyGroup, new THREE.TorusGeometry(0.236, 0.018, 6, 20), bandM, [0, 0.11, 0], [Math.PI / 2, 0, 0], [1.02, 1.12, 1]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.042, 0.02, 5), mats.accent, [0, 0.16, 0.25], [Math.PI / 2, 0, 0]);
    // Chinstrap loop hanging down
    addCurvedTube(bodyGroup, [[-0.22, 0.05, 0.02], [-0.14, 0.02, 0.12], [0.14, 0.02, 0.12], [0.22, 0.05, 0.02]], 0.012, mats.wood, 10, 6);
    return { interactHeight: 0.24, handHoldScale: 0.82, handHoldOffset: [0, 0.04, 0.05], handHoldEuler: [0, 0, 0] };
  }

  if (shape === 'prop_ammo_crate') {
    shadowMesh.scale.set(1.25, 0.95, 1);
    const stencilTex = makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(0,0,0,0.3)';
      c.lineWidth = 6;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = accentHex;
      c.font = 'bold 34px monospace';
      c.fillText('SUPPLY 01', 26, 74);
    });
    const crateM = makeMat('#ffffff', { roughness: 0.78, map: stencilTex });
    const rimM = makeMat(secondaryHex, { roughness: 0.68, metalness: 0.25 });

    // Wooden body + corner brackets + rope side handles
    addMesh(bodyGroup, new THREE.BoxGeometry(0.84, 0.42, 0.48), crateM, [0, 0.21, 0]);
    for (const sx of [-0.41, 0.41]) {
      for (const sz of [-0.23, 0.23]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.44, 0.06), mats.dark, [sx, 0.22, sz]);
      }
      addMesh(bodyGroup, new THREE.TorusGeometry(0.07, 0.018, 6, 12), mats.cream, [sx * 1.06, 0.24, 0], [0, Math.PI / 2, 0]);
    }
    // Hinged lid (opens on interact/activate!)
    const lid = new THREE.Group();
    lid.position.set(0, 0.42, -0.24);
    addMesh(lid, new THREE.BoxGeometry(0.88, 0.08, 0.52), rimM, [0, 0.04, 0.24]);
    addMesh(lid, new THREE.BoxGeometry(0.14, 0.05, 0.06), mats.metal, [-0.22, 0.02, 0.5]);
    addMesh(lid, new THREE.BoxGeometry(0.14, 0.05, 0.06), mats.metal, [0.22, 0.02, 0.5]);
    bodyGroup.add(lid);
    parts.doors.push(lid);
    return { seatHeight: 0.48, interactHeight: 0.45, handHoldScale: 0.42 };
  }

  if (shape === 'env_watchtower_radar') {
    shadowMesh.scale.set(1.65, 1.65, 1);
    const timberM = makeMat(primaryHex, { roughness: 0.82 });
    const steelM = makeMat(secondaryHex, { roughness: 0.45, metalness: 0.58 });
    // 4 leaning support legs + X cross-braces
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.05, 0.075, 1.56, 8), timberM, [sx * 0.44, 0.78, sz * 0.44], [sz * 0.08, 0, -sx * 0.08]);
      }
    }
    // Cross-bracing beams
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.05, 0.05), timberM, [0, 0.55, 0.44], [0, 0, 0.52]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.05, 0.05), timberM, [0, 0.55, 0.44], [0, 0, -0.52]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.05, 0.05), timberM, [0, 0.55, -0.44], [0, 0, 0.52]);
    // Elevated wooden deck + protective railings
    addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.09, 1.06), timberM, [0, 1.54, 0]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(1.06, 0.06, 0.06), timberM, [0, 1.88, side * 0.49]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.06, 1.06), timberM, [side * 0.49, 1.88, 0]);
    }
    // Rotating parabolic radar dish + searchlight on top
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.05, 0.06, 0.34, 10), steelM, [0, 1.74, 0]);
    const radarMount = new THREE.Group();
    radarMount.position.set(0, 1.98, 0);
    radarMount.rotation.x = Math.PI / 2;
    const dishSpin = new THREE.Group();
    addMesh(dishSpin, new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), mats.chrome, [0, 0, -0.1], [Math.PI / 2, 0, 0]);
    addMesh(dishSpin, new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6), mats.dark, [0, 0.14, 0], [0, 0, 0]);
    const beacon = addMesh(dishSpin, new THREE.SphereGeometry(0.055, 8, 8), mats.emissiveRed, [0, 0.26, 0]);
    parts.lights.push(beacon);
    radarMount.add(dishSpin);
    bodyGroup.add(radarMount);
    parts.rotors.push(dishSpin);
    return { interactHeight: 1.2, handHoldScale: 0.15 };
  }

  // =========================================================================
  // THEME 2: TIỀN SỬ & KHỦNG LONG (PREHISTORIC & DINOSAURS — 12 3D ASSETS)
  // =========================================================================

  if (shape === 'animal_dino_trex') {
    shadowMesh.scale.set(1.75, 2.4, 1);
    const scaleTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = secondaryHex;
      for (let i = 0; i < 6; i++) {
        c.fillRect(0, i * 22, w, 8);
      }
    });
    const skinM = makeMat('#ffffff', { roughness: 0.72, map: scaleTex });
    const bellyM = makeMat(accentHex, { roughness: 0.78 });
    const eyeIris = makeMat('#f59e0b', { roughness: 0.25, emissive: '#b45309', emissiveIntensity: 0.2 });

    // Muscular tilted theropod torso + lighter belly
    addMesh(bodyGroup, new THREE.SphereGeometry(0.42, 16, 12), skinM, [0, 0.96, 0.06], [0.22, 0, 0], [0.85, 0.95, 1.38]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.34, 12, 10), bellyM, [0, 0.84, 0.18], [0.22, 0, 0], [0.76, 0.78, 1.15]);
    // Tiny iconic 2-clawed forelimbs
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CapsuleGeometry(0.045, 0.14, 6, 8), skinM, [side * 0.28, 0.94, 0.44], [0.95, 0, 0]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.018, 0.06, 6), mats.cream, [side * 0.28, 0.86, 0.56], [1.4, 0, 0]);
    }
    // Massive muscular hind legs with 3 clawed toes
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.28, 0.82, -0.02);
      addMesh(leg, new THREE.CapsuleGeometry(0.14, 0.34, 6, 10), skinM, [0, -0.2, 0.04], [-0.15, 0, 0]);
      addMesh(leg, new THREE.CapsuleGeometry(0.085, 0.38, 6, 10), skinM, [0, -0.54, -0.04], [0.14, 0, 0]);
      addMesh(leg, new THREE.BoxGeometry(0.22, 0.09, 0.32), skinM, [0, -0.77, 0.08]);
      for (const tx of [-0.07, 0, 0.07]) {
        addMesh(leg, new THREE.ConeGeometry(0.025, 0.09, 6), mats.cream, [tx, -0.78, 0.26], [Math.PI / 2, 0, 0]);
      }
      bodyGroup.add(leg);
      parts.legs.push(leg);
    }
    // Thick curved counterbalancing tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.92, -0.42);
    addMesh(tail, new THREE.ConeGeometry(0.24, 1.28, 12), skinM, [0, 0.04, -0.58], [-Math.PI / 2 + 0.1, 0, 0]);
    bodyGroup.add(tail);
    parts.tail = tail;
    // Iconic big boxy T-Rex skull + fierce jaw + sharp white teeth + amber eyes
    const head = new THREE.Group();
    head.position.set(0, 1.48, 0.54);
    addMesh(head, new THREE.BoxGeometry(0.36, 0.26, 0.58), skinM, [0, 0.08, 0.2]);
    addMesh(head, new THREE.BoxGeometry(0.3, 0.12, 0.5), skinM, [0, -0.1, 0.18], [0.16, 0, 0]);
    // White jagged teeth row
    for (const side of [-1, 1]) {
      for (let t = 0; t < 4; t++) {
        addMesh(head, new THREE.ConeGeometry(0.022, 0.07, 5), mats.white, [side * 0.13, -0.04, 0.12 + t * 0.11], [Math.PI, 0, 0]);
      }
    }
    addExpressiveEyes(head, mats, { x: 0.16, y: 0.14, z: 0.14, radius: 0.042, irisMat: eyeIris, angryBrow: true });
    bodyGroup.add(head);
    parts.head = head;
    return { seatHeight: 1.2, interactHeight: 1.15, handHoldScale: 0.22 };
  }

  if (shape === 'animal_dino_triceratops') {
    shadowMesh.scale.set(1.85, 2.25, 1);
    const hideM = makeMat(primaryHex, { roughness: 0.76 });
    const frillM = makeMat(secondaryHex, { roughness: 0.68 });
    const hornM = makeMat('#fef3c7', { roughness: 0.42 });

    // Stocky barrel torso
    addMesh(bodyGroup, new THREE.SphereGeometry(0.46, 16, 12), hideM, [0, 0.68, -0.04], [0, 0, 0], [0.96, 0.88, 1.45]);
    // 4 sturdy quadruped pillar legs
    for (const [lx, lz] of [[-0.32, 0.36], [0.32, 0.36], [-0.32, -0.38], [0.32, -0.38]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.52, lz);
      addMesh(leg, new THREE.CylinderGeometry(0.12, 0.14, 0.52, 10), hideM, [0, -0.26, 0]);
      for (const tx of [-0.06, 0, 0.06]) {
        addMesh(leg, new THREE.SphereGeometry(0.036, 6, 6), hornM, [tx, -0.49, 0.1]);
      }
      bodyGroup.add(leg);
      parts.legs.push(leg);
    }
    // Tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.64, -0.62);
    addMesh(tail, new THREE.ConeGeometry(0.18, 0.84, 10), hideM, [0, -0.06, -0.38], [-Math.PI / 2 - 0.15, 0, 0]);
    bodyGroup.add(tail);
    parts.tail = tail;
    // Iconic scalloped bony frill + 3 ivory horns + parrot beak
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.56);
    // Large fan-shaped frill shield
    addMesh(head, new THREE.CylinderGeometry(0.42, 0.36, 0.09, 14), frillM, [0, 0.18, -0.06], [Math.PI / 2 - 0.35, 0, 0]);
    // Decorative scalloped frill edge studs
    for (let i = -3; i <= 3; i++) {
      const a = (i / 3.4) * (Math.PI * 0.65);
      addMesh(head, new THREE.ConeGeometry(0.042, 0.1, 6), hornM, [Math.sin(a) * 0.42, 0.18 + Math.cos(a) * 0.38, -0.14], [-0.35, 0, -a]);
    }
    // Snout & beak
    addMesh(head, new THREE.BoxGeometry(0.32, 0.26, 0.44), hideM, [0, -0.02, 0.22]);
    addMesh(head, new THREE.ConeGeometry(0.14, 0.24, 8), frillM, [0, -0.04, 0.5], [Math.PI / 2 + 0.18, 0, 0]);
    // 2 long curved brow horns + 1 nasal horn
    for (const side of [-1, 1]) {
      addCurvedTube(head, [[side * 0.14, 0.12, 0.14], [side * 0.2, 0.24, 0.46], [side * 0.16, 0.34, 0.74]], 0.036, hornM, 10, 8);
    }
    addMesh(head, new THREE.ConeGeometry(0.042, 0.22, 8), hornM, [0, 0.14, 0.44], [0.35, 0, 0]);
    addExpressiveEyes(head, mats, { x: 0.16, y: 0.04, z: 0.22, radius: 0.038 });
    bodyGroup.add(head);
    parts.head = head;
    return { seatHeight: 1.05, interactHeight: 0.85, handHoldScale: 0.22 };
  }

  if (shape === 'animal_dino_brachiosaurus') {
    shadowMesh.scale.set(1.75, 2.3, 1);
    const spotTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = secondaryHex;
      for (const [x, y, r] of [[24, 30, 14], [78, 22, 12], [54, 72, 16], [102, 92, 14], [26, 104, 11]] as const) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
    });
    const skinM = makeMat('#ffffff', { roughness: 0.74, map: spotTex });
    // Sloped sauropod torso (higher at shoulders!)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.42, 16, 12), skinM, [0, 0.94, 0.02], [-0.24, 0, 0], [0.85, 0.92, 1.48]);
    // Taller forelegs + slightly shorter hindlegs
    const legSpecs: Array<[number, number, number]> = [[-0.28, 0.36, 0.92], [0.28, 0.36, 0.92], [-0.26, -0.4, 0.76], [0.26, -0.4, 0.76]];
    for (const [lx, lz, lh] of legSpecs) {
      const leg = new THREE.Group();
      leg.position.set(lx, lh, lz);
      addMesh(leg, new THREE.CylinderGeometry(0.11, 0.13, lh, 10), skinM, [0, -lh / 2, 0]);
      bodyGroup.add(leg);
      parts.legs.push(leg);
    }
    // Sweeping long tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.78, -0.58);
    addCurvedTube(tail, [[0, 0, 0], [0, -0.1, -0.52], [0, -0.16, -1.08]], 0.1, skinM, 12, 8);
    bodyGroup.add(tail);
    parts.tail = tail;
    // Iconic towering long curved neck + crested head
    const neckHead = new THREE.Group();
    neckHead.position.set(0, 1.12, 0.44);
    addCurvedTube(neckHead, [[0, 0, 0], [0, 0.46, 0.24], [0, 0.94, 0.42], [0, 1.24, 0.56]], 0.12, skinM, 14, 10);
    addMesh(neckHead, new THREE.SphereGeometry(0.14, 12, 10), skinM, [0, 1.28, 0.66], [0, 0, 0], [0.9, 0.85, 1.35]);
    // Signature Brachiosaurus high nasal crest
    addMesh(neckHead, new THREE.SphereGeometry(0.08, 10, 8), mats.accent, [0, 1.39, 0.68]);
    addExpressiveEyes(neckHead, mats, { x: 0.1, y: 1.3, z: 0.72, radius: 0.028 });
    bodyGroup.add(neckHead);
    parts.head = neckHead;
    return { seatHeight: 1.25, interactHeight: 1.4, handHoldScale: 0.18 };
  }

  if (shape === 'animal_dino_stegosaurus') {
    shadowMesh.scale.set(1.85, 2.3, 1);
    const hideM = makeMat(primaryHex, { roughness: 0.74 });
    const plateM = makeMat(accentHex, { roughness: 0.55, metalness: 0.08 });
    const spikeM = makeMat('#fef3c7', { roughness: 0.45 });

    // Arched herbivore torso
    addMesh(bodyGroup, new THREE.SphereGeometry(0.44, 16, 12), hideM, [0, 0.68, 0], [0, 0, 0], [0.88, 0.92, 1.55]);
    // 4 legs (shorter front, taller hind)
    for (const [lx, lz, lh] of [[-0.28, 0.38, 0.48], [0.28, 0.38, 0.48], [-0.3, -0.36, 0.62], [0.3, -0.36, 0.62]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, lh, lz);
      addMesh(leg, new THREE.CylinderGeometry(0.1, 0.12, lh, 10), hideM, [0, -lh / 2, 0]);
      bodyGroup.add(leg);
      parts.legs.push(leg);
    }
    // Iconic staggered double row of 10 diamond dorsal plates!
    for (let i = 0; i < 5; i++) {
      const pz = 0.42 - i * 0.22;
      const archY = 1.06 - Math.abs(i - 2) * 0.06;
      const pSize = 0.24 - Math.abs(i - 2) * 0.032;
      for (const side of [-1, 1]) {
        addMesh(bodyGroup, new THREE.OctahedronGeometry(pSize, 0), plateM, [side * 0.08, archY + pSize * 0.4, pz + side * 0.04], [0, 0, side * 0.12], [0.24, 1.25, 0.92]);
      }
    }
    // Small low head
    const head = new THREE.Group();
    head.position.set(0, 0.56, 0.72);
    addMesh(head, new THREE.BoxGeometry(0.18, 0.16, 0.34), hideM, [0, 0, 0.12]);
    addExpressiveEyes(head, mats, { x: 0.09, y: 0.03, z: 0.16, radius: 0.025 });
    bodyGroup.add(head);
    parts.head = head;
    // Iconic 4-spike thagomizer tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.66, -0.64);
    addMesh(tail, new THREE.ConeGeometry(0.16, 0.92, 10), hideM, [0, -0.05, -0.44], [-Math.PI / 2 - 0.08, 0, 0]);
    for (const side of [-1, 1]) {
      addMesh(tail, new THREE.ConeGeometry(0.036, 0.28, 6), spikeM, [side * 0.12, 0.04, -0.68], [0, 0, -side * 0.95]);
      addMesh(tail, new THREE.ConeGeometry(0.032, 0.24, 6), spikeM, [side * 0.1, 0.02, -0.84], [0, 0, -side * 0.95]);
    }
    bodyGroup.add(tail);
    parts.tail = tail;
    return { seatHeight: 1.0, interactHeight: 0.9, handHoldScale: 0.2 };
  }

  if (shape === 'animal_dino_pterodactyl') {
    shadowMesh.scale.set(1.8, 1.3, 1);
    const bodyM = makeMat(primaryHex, { roughness: 0.65 });
    const wingM = makeMat(secondaryHex, { roughness: 0.72, side: THREE.DoubleSide });
    const beakM = makeMat(accentHex, { roughness: 0.45 });

    const flyer = new THREE.Group();
    flyer.position.set(0, 1.15, 0);
    // Aerodynamic torso + small hind feet
    addMesh(flyer, new THREE.SphereGeometry(0.2, 12, 10), bodyM, [0, 0, 0], [0.25, 0, 0], [0.85, 0.8, 1.65]);
    for (const side of [-1, 1]) {
      addMesh(flyer, new THREE.CylinderGeometry(0.025, 0.02, 0.24, 6), bodyM, [side * 0.1, -0.08, -0.34], [Math.PI / 2 - 0.3, 0, 0]);
    }
    // Iconic swept cranial crest + long pointed beak
    const head = new THREE.Group();
    head.position.set(0, 0.12, 0.28);
    addMesh(head, new THREE.SphereGeometry(0.11, 10, 8), bodyM, [0, 0, 0.04]);
    addMesh(head, new THREE.ConeGeometry(0.085, 0.48, 8), beakM, [0, -0.01, 0.34], [Math.PI / 2, 0, 0]);
    addMesh(head, new THREE.ConeGeometry(0.08, 0.42, 6), bodyM, [0, 0.14, -0.18], [-Math.PI / 2 + 0.35, 0, 0]);
    addExpressiveEyes(head, mats, { x: 0.08, y: 0.04, z: 0.08, radius: 0.026 });
    flyer.add(head);
    parts.head = head;
    // Wide leathery flapping wings with wing-finger struts
    const wingGeoShape = new THREE.Shape();
    wingGeoShape.moveTo(0, 0.16);
    wingGeoShape.lineTo(1.12, 0.02);
    wingGeoShape.lineTo(0.54, -0.36);
    wingGeoShape.lineTo(0, -0.22);
    wingGeoShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingGeoShape, { depth: 0.024, bevelEnabled: false });
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.14, 0.04, 0.06);
      addMesh(wing, wingGeo, wingM, [0, 0, 0], [Math.PI / 2, 0, 0], [side, 1, 1]);
      addMesh(wing, new THREE.CylinderGeometry(0.024, 0.018, 1.12, 6), bodyM, [side * 0.56, 0.02, 0.08], [0, 0, Math.PI / 2]);
      flyer.add(wing);
      parts.wings.push(wing);
    }
    bodyGroup.add(flyer);
    return { interactHeight: 1.15, handHoldScale: 0.24 };
  }

  if (shape === 'animal_woolly_mammoth') {
    shadowMesh.scale.set(1.85, 2.25, 1);
    const furM = makeMat(primaryHex, { roughness: 0.94 });
    const furDark = makeMat(secondaryHex, { roughness: 0.94 });
    const tuskM = makeMat('#fef9e7', { roughness: 0.38 });

    // Shaggy high-shouldered mammoth body + fur skirt tufts
    addMesh(bodyGroup, new THREE.SphereGeometry(0.52, 16, 12), furM, [0, 0.88, 0], [0, 0, 0], [0.95, 1.05, 1.32]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.42, 14, 10), furDark, [0, 1.08, 0.24], [0, 0, 0], [0.9, 0.95, 0.95]);
    // 4 heavy woolly pillar legs
    for (const [lx, lz] of [[-0.32, 0.34], [0.32, 0.34], [-0.32, -0.34], [0.32, -0.34]] as const) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.58, lz);
      addMesh(leg, new THREE.CylinderGeometry(0.14, 0.16, 0.58, 10), furDark, [0, -0.29, 0]);
      bodyGroup.add(leg);
      parts.legs.push(leg);
    }
    // Small tufted tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.82, -0.66);
    addMesh(tail, new THREE.CylinderGeometry(0.03, 0.05, 0.36, 8), furDark, [0, -0.14, -0.06], [0.35, 0, 0]);
    bodyGroup.add(tail);
    parts.tail = tail;
    // High-domed woolly head + furry ears + curved trunk + GIANT sweeping twin ivory tusks!
    const head = new THREE.Group();
    head.position.set(0, 1.16, 0.58);
    addMesh(head, new THREE.SphereGeometry(0.32, 14, 12), furM, [0, 0.08, 0], [0, 0, 0], [0.95, 1.15, 0.95]);
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.SphereGeometry(0.16, 10, 8), furDark, [side * 0.28, 0.06, -0.04], [0, 0, side * 0.2], [0.32, 1.05, 0.8]);
      // Giant curved upward-sweeping tusks
      addCurvedTube(
        head,
        [[side * 0.14, -0.08, 0.2], [side * 0.28, -0.26, 0.52], [side * 0.34, -0.04, 0.86], [side * 0.22, 0.36, 0.94]],
        0.045,
        tuskM,
        16,
        8
      );
    }
    addCurvedTube(head, [[0, -0.04, 0.26], [0, -0.34, 0.38], [0, -0.62, 0.32], [0, -0.58, 0.44]], 0.075, furM, 14, 8);
    addExpressiveEyes(head, mats, { x: 0.18, y: 0.1, z: 0.22, radius: 0.036 });
    bodyGroup.add(head);
    parts.head = head;
    return { seatHeight: 1.38, interactHeight: 1.15, handHoldScale: 0.2 };
  }

  if (shape === 'tool_stone_spear') {
    shadowMesh.scale.set(0.42, 0.42, 1);
    const woodM = makeMat(primaryHex, { roughness: 0.86 });
    const flintM = makeMat(secondaryHex, { roughness: 0.62, metalness: 0.12 });
    const featherM = makeMat(accentHex, { roughness: 0.72 });
    // Long wooden shaft
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.028, 1.38, 8), woodM, [0, 0.69, 0]);
    // Leather sinew lashing collar
    for (let i = 0; i < 4; i++) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.032, 0.01, 6, 12), mats.cream, [0, 1.24 + i * 0.025, 0], [Math.PI / 2, 0, 0]);
    }
    // Chipped triangular flint spearhead
    addMesh(bodyGroup, new THREE.ConeGeometry(0.075, 0.32, 4), flintM, [0, 1.48, 0], [0, Math.PI / 4, 0], [0.55, 1, 1]);
    // Decorative feathers tied under blade
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.SphereGeometry(0.06, 8, 6), featherM, [side * 0.07, 1.16, 0], [0, 0, side * 0.45], [0.35, 1.4, 0.2]);
    }
    return { interactHeight: 0.85, handHoldScale: 0.72, handHoldOffset: [0, -0.35, 0.04], handHoldEuler: [0.25, 0, 0] };
  }

  if (shape === 'tool_caveman_club') {
    shadowMesh.scale.set(0.48, 0.48, 1);
    const woodM = makeMat(primaryHex, { roughness: 0.88 });
    const stoneM = makeMat(secondaryHex, { roughness: 0.72 });
    // Tapered heavy hardwood club body + leather grip wrap
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.11, 0.036, 0.86, 10), woodM, [0, 0.45, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.12, 10, 8), woodM, [0, 0.88, 0], [0, 0, 0], [1, 0.85, 1]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.044, 0.042, 0.24, 10), mats.accent, [0, 0.14, 0]);
    // Embedded jagged flint spikes around heavy top
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      addMesh(bodyGroup, new THREE.ConeGeometry(0.034, 0.11, 5), stoneM, [Math.cos(a) * 0.12, 0.74 + (i % 2) * 0.08, Math.sin(a) * 0.12], [0, -a, -Math.PI / 2]);
    }
    return { interactHeight: 0.55, handHoldScale: 0.78, handHoldOffset: [0, -0.18, 0.04], handHoldEuler: [0.35, 0, 0] };
  }

  if (shape === 'plant_prehistoric_fern') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    const trunkM = makeMat(secondaryHex, { roughness: 0.92 });
    const frondM = makeMat(primaryHex, { roughness: 0.68, side: THREE.DoubleSide });
    // Fibrous cycad/tree-fern trunk with rings
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.22, 0.72, 10), trunkM, [0, 0.36, 0]);
    for (let r = 0; r < 4; r++) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.18 - r * 0.015, 0.03, 6, 12), trunkM, [0, 0.14 + r * 0.16, 0], [Math.PI / 2, 0, 0]);
    }
    // Radial crown of 10 arching prehistoric fern fronds
    const crown = new THREE.Group();
    crown.position.set(0, 0.7, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      const frond = new THREE.Group();
      frond.rotation.y = a;
      addMesh(frond, new THREE.BoxGeometry(0.16, 0.025, 0.76), frondM, [0, 0.16, 0.38], [0.42, 0, 0]);
      addMesh(frond, new THREE.ConeGeometry(0.12, 0.34, 4), frondM, [0, 0.02, 0.84], [Math.PI / 2 + 0.38, 0, 0], [1.2, 1, 0.25]);
      crown.add(frond);
    }
    addMesh(crown, new THREE.SphereGeometry(0.12, 10, 8), mats.accent, [0, 0.08, 0]);
    bodyGroup.add(crown);
    parts.swayParts.push(crown);
    return { interactHeight: 0.75, handHoldScale: 0.32 };
  }

  if (shape === 'prop_dino_egg_nest') {
    shadowMesh.scale.set(1.35, 1.35, 1);
    const mudM = makeMat(secondaryHex, { roughness: 0.94 });
    const eggTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = accentHex;
      for (const [x, y, r] of [[24, 30, 12], [78, 36, 15], [46, 86, 13], [102, 94, 11], [96, 18, 9]] as const) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
    });
    const eggM = makeMat('#ffffff', { roughness: 0.52, map: eggTex });

    // Raised earth & twig crater nest
    addMesh(bodyGroup, new THREE.TorusGeometry(0.46, 0.14, 10, 20), mudM, [0, 0.12, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.42, 0.48, 0.1, 16), mudM, [0, 0.05, 0]);
    // 3 speckled giant dino eggs nestled inside (1 hatching with glowing baby eyes!)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 14, 12), eggM, [-0.18, 0.26, -0.06], [0, 0, 0.18], [0.85, 1.25, 0.85]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.17, 14, 12), eggM, [0.18, 0.25, -0.08], [0, 0, -0.22], [0.85, 1.22, 0.85]);
    // Front cracked egg with glowing amber eyes peeking out
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), eggM, [0, 0.26, 0.16], [0, 0, 0], [0.88, 1.2, 0.88]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.12, 10, 8), mats.green, [0, 0.32, 0.16]);
    const e1 = addMesh(bodyGroup, new THREE.SphereGeometry(0.026, 8, 8), mats.emissiveWarm, [-0.045, 0.35, 0.26]);
    const e2 = addMesh(bodyGroup, new THREE.SphereGeometry(0.026, 8, 8), mats.emissiveWarm, [0.045, 0.35, 0.26]);
    parts.lights.push(e1, e2);
    return { interactHeight: 0.35, handHoldScale: 0.38 };
  }

  if (shape === 'prop_dino_fossil_skull') {
    shadowMesh.scale.set(1.55, 1.4, 1);
    const boneM = makeMat(primaryHex, { roughness: 0.78 });
    const rockM = makeMat(secondaryHex, { roughness: 0.94 });
    // Sedimentary rock slab base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.68, 0.78, 0.16, 10), rockM, [0, 0.08, 0]);
    // Bleached fossil skull + eye sockets + jaw teeth
    addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.3, 0.62), boneM, [0.16, 0.34, 0.12], [-0.14, 0.28, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.075, 8, 8), mats.dark, [0.32, 0.38, 0.16]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.075, 8, 8), mats.dark, [-0.01, 0.38, 0.08]);
    for (let i = 0; i < 4; i++) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.02, 0.08, 5), mats.white, [0.28 - i * 0.02, 0.19, 0.36 - i * 0.09], [Math.PI, 0, 0]);
    }
    // 4 curved giant fossilized ribcage arches protruding behind skull
    for (let r = 0; r < 4; r++) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.24 - r * 0.02, 0.032, 6, 12, Math.PI), boneM, [-0.16 - r * 0.12, 0.16, -0.14 - r * 0.06], [0, 0.5, 0]);
    }
    return { interactHeight: 0.42, handHoldScale: 0.32 };
  }

  if (shape === 'env_volcano_lava') {
    shadowMesh.scale.set(2.3, 2.3, 1);
    const basaltM = makeMat(primaryHex, { roughness: 0.92 });
    const lavaM = makeMat('#f97316', { roughness: 0.3, emissive: '#ea580c', emissiveIntensity: 1.0 });

    // Jagged volcanic mountain cone + rocky buttress ridges
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.36, 1.18, 1.48, 11), basaltM, [0, 0.74, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      addMesh(bodyGroup, new THREE.ConeGeometry(0.36, 0.76, 6), basaltM, [Math.cos(a) * 0.66, 0.38, Math.sin(a) * 0.66]);
    }
    // Glowing magma caldera pool + 3 glowing lava rivers cascading down slopes!
    const caldera = addMesh(bodyGroup, new THREE.CylinderGeometry(0.31, 0.28, 0.08, 12), lavaM, [0, 1.46, 0]);
    parts.lights.push(caldera);
    for (const a of [0.3, 2.3, 4.4]) {
      addCurvedTube(
        bodyGroup,
        [
          [Math.cos(a) * 0.3, 1.45, Math.sin(a) * 0.3],
          [Math.cos(a + 0.1) * 0.64, 0.86, Math.sin(a + 0.1) * 0.64],
          [Math.cos(a - 0.08) * 1.04, 0.12, Math.sin(a - 0.08) * 1.04],
        ],
        0.055,
        lavaM,
        12,
        6
      );
    }
    parts.groundedIdle = true;
    // Glowing eruption magma embers launching upward from caldera
    const emberMat = makeMat('#fde047', { roughness: 0.2, emissive: '#f97316', emissiveIntensity: 1.2 });
    for (let e = 0; e < 4; e++) {
      const ember = addMesh(bodyGroup, new THREE.SphereGeometry(0.04, 6, 5), emberMat, [0, 1.52, 0]);
      ember.castShadow = false;
      ember.userData = { baseX: 0, baseY: 1.52, baseZ: 0, phase: e / 4, isEmber: true, riseH: 0.92, driftR: 0.22 };
      parts.fireFlames.push(ember);
    }
    // 6 billowing rising volcanic ash & smoke puffs
    for (let s = 0; s < 6; s++) {
      const puffMat = makeMat('#64748b', { roughness: 0.95, transparent: true, opacity: 0.72 });
      const puff = addMesh(
        bodyGroup,
        new THREE.DodecahedronGeometry(0.18 + (s % 2) * 0.05, 0),
        puffMat,
        [0, 1.56, 0]
      );
      puff.castShadow = false;
      puff.userData = {
        baseX: 0,
        baseY: 1.56,
        baseZ: 0,
        riseH: 1.15,
        driftR: 0.22,
        phase: s / 6,
        baseScale: 1.0,
        baseOpacity: 0.72,
      };
      parts.smokePlumes.push(puff);
    }
    return { interactHeight: 1.0, handHoldScale: 0.16 };
  }

  // =========================================================================
  // THEME 3: BIỂN ĐẢO & ĐẠI DƯƠNG (OCEAN & ISLANDS — 12 3D ASSETS)
  // =========================================================================

  if (shape === 'animal_great_shark') {
    shadowMesh.scale.set(1.65, 2.35, 1);
    const backM = makeMat(primaryHex, { roughness: 0.36, metalness: 0.12 });
    const bellyM = makeMat(secondaryHex, { roughness: 0.44 });

    const shark = new THREE.Group();
    shark.position.set(0, 0.58, 0);
    // Torpedo body + white belly + pointed snout
    addMesh(shark, new THREE.SphereGeometry(0.32, 16, 12), backM, [0, 0.04, 0], [0, 0, 0], [0.88, 0.85, 2.35]);
    addMesh(shark, new THREE.SphereGeometry(0.29, 14, 10), bellyM, [0, -0.05, 0.04], [0, 0, 0], [0.82, 0.65, 2.1]);
    // Iconic tall swept dorsal fin
    addMesh(shark, new THREE.ConeGeometry(0.16, 0.44, 4), backM, [0, 0.38, 0.06], [-0.36, 0, 0], [0.24, 1, 1.1]);
    // Sweeping pectoral fins (flap gently!)
    for (const side of [-1, 1]) {
      const fin = new THREE.Group();
      fin.position.set(side * 0.24, -0.06, 0.18);
      addMesh(fin, new THREE.BoxGeometry(0.46, 0.035, 0.22), backM, [side * 0.2, 0, -0.06], [0, -side * 0.35, -side * 0.18]);
      shark.add(fin);
      parts.wings.push(fin);
      // 3 dark gill slits
      for (let g = 0; g < 3; g++) {
        addMesh(shark, new THREE.BoxGeometry(0.02, 0.1, 0.018), mats.dark, [side * 0.27, 0.01, 0.34 - g * 0.055]);
      }
    }
    // Fierce jaw with white teeth + expressive eyes
    addMesh(shark, new THREE.BoxGeometry(0.24, 0.08, 0.16), mats.red, [0, -0.1, 0.52]);
    for (const tx of [-0.08, -0.03, 0.03, 0.08]) {
      addMesh(shark, new THREE.ConeGeometry(0.018, 0.05, 4), mats.white, [tx, -0.08, 0.6], [Math.PI, 0, 0]);
    }
    addExpressiveEyes(shark, mats, { x: 0.18, y: 0.08, z: 0.46, radius: 0.034, angryBrow: true });
    // Crescent tail fin
    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.68);
    addMesh(tail, new THREE.ConeGeometry(0.14, 0.46, 4), backM, [0, 0.18, -0.18], [-0.55, 0, 0], [0.22, 1, 1]);
    addMesh(tail, new THREE.ConeGeometry(0.11, 0.34, 4), backM, [0, -0.14, -0.14], [Math.PI + 0.55, 0, 0], [0.22, 1, 1]);
    shark.add(tail);
    parts.tail = tail;
    bodyGroup.add(shark);
    return { interactHeight: 0.62, handHoldScale: 0.24 };
  }

  if (shape === 'animal_sea_turtle') {
    shadowMesh.scale.set(1.5, 1.55, 1);
    const shellTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = primaryHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = secondaryHex;
      c.lineWidth = 5;
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          c.strokeRect(col * 32 + 4, r * 32 + 4, 24, 24);
        }
      }
    });
    const shellM = makeMat('#ffffff', { roughness: 0.58, map: shellTex });
    const skinM = makeMat(accentHex, { roughness: 0.68 });
    const bellyM = makeMat('#fef3c7', { roughness: 0.72 });

    // Domed hexagonal-scute shell + pale plastron
    addMesh(bodyGroup, new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), shellM, [0, 0.14, 0], [0, 0, 0], [0.98, 0.72, 1.18]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.39, 0.36, 0.08, 16), bellyM, [0, 0.11, 0], [0, 0, 0], [0.95, 1, 1.15]);
    // 4 broad swimming flippers (front flippers flap!)
    for (const side of [-1, 1]) {
      const fFlip = new THREE.Group();
      fFlip.position.set(side * 0.34, 0.16, 0.2);
      addMesh(fFlip, new THREE.SphereGeometry(0.22, 10, 8), skinM, [side * 0.2, 0, 0.04], [0, -side * 0.35, 0], [1.35, 0.22, 0.58]);
      bodyGroup.add(fFlip);
      parts.wings.push(fFlip);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.14, 8, 8), skinM, [side * 0.28, 0.13, -0.34], [0, side * 0.45, 0], [1.1, 0.22, 0.55]);
    }
    // Sculpted head + expressive friendly eyes
    const head = new THREE.Group();
    head.position.set(0, 0.22, 0.5);
    addMesh(head, new THREE.SphereGeometry(0.14, 12, 10), skinM, [0, 0, 0.08], [0, 0, 0], [0.95, 0.85, 1.25]);
    addExpressiveEyes(head, mats, { x: 0.09, y: 0.04, z: 0.16, radius: 0.028 });
    bodyGroup.add(head);
    parts.head = head;
    return { seatHeight: 0.42, interactHeight: 0.38, handHoldScale: 0.35 };
  }

  if (shape === 'animal_blue_whale') {
    shadowMesh.scale.set(2.0, 2.8, 1);
    const whaleM = makeMat(primaryHex, { roughness: 0.38, metalness: 0.08 });
    const bellyM = makeMat(secondaryHex, { roughness: 0.52 });
    const spoutM = makeMat('#bae6fd', { roughness: 0.25, transparent: true, opacity: 0.82 });

    const whale = new THREE.Group();
    whale.position.set(0, 0.52, 0);
    // Massive rounded ocean-blue body + pleated pale underside
    addMesh(whale, new THREE.SphereGeometry(0.46, 18, 14), whaleM, [0, 0.06, 0.1], [0, 0, 0], [0.95, 0.85, 2.25]);
    addMesh(whale, new THREE.SphereGeometry(0.42, 14, 10), bellyM, [0, -0.08, 0.16], [0, 0, 0], [0.88, 0.62, 1.95]);
    // Side flippers
    for (const side of [-1, 1]) {
      const fin = new THREE.Group();
      fin.position.set(side * 0.38, -0.06, 0.28);
      addMesh(fin, new THREE.BoxGeometry(0.48, 0.045, 0.22), whaleM, [side * 0.2, 0, -0.06], [0, -side * 0.42, -side * 0.18]);
      whale.add(fin);
      parts.wings.push(fin);
    }
    // Wide horizontal tail fluke
    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.88);
    addMesh(tail, new THREE.ConeGeometry(0.18, 0.52, 10), whaleM, [0, 0, -0.18], [-Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      addMesh(tail, new THREE.BoxGeometry(0.44, 0.045, 0.24), whaleM, [side * 0.22, 0, -0.44], [0, side * 0.32, 0]);
    }
    whale.add(tail);
    parts.tail = tail;
    // Expressive eyes
    addExpressiveEyes(whale, mats, { x: 0.34, y: 0.08, z: 0.64, radius: 0.036 });
    // Iconic twin sparkling water spout jet + animated spray droplets!
    const spout = new THREE.Group();
    spout.position.set(0, 0.44, 0.54);
    for (const side of [-1, 1]) {
      addCurvedTube(spout, [[0, 0, 0], [side * 0.08, 0.26, 0], [side * 0.22, 0.34, 0], [side * 0.3, 0.22, 0]], 0.036, spoutM, 10, 6);
      for (let d = 0; d < 2; d++) {
        const drop = addMesh(spout, new THREE.SphereGeometry(0.042, 7, 6), spoutM, [side * 0.14, 0.22, 0]);
        drop.castShadow = false;
        drop.userData = {
          kind: 'splash',
          baseX: side * (0.14 + d * 0.09),
          baseY: 0.22 + d * 0.08,
          baseZ: 0,
          phase: d * 0.5 + (side > 0 ? 0.25 : 0),
          baseScale: 1,
        };
        parts.waterStreams.push(drop);
      }
    }
    whale.add(spout);
    bodyGroup.add(whale);
    return { seatHeight: 0.9, interactHeight: 0.72, handHoldScale: 0.18 };
  }

  if (shape === 'animal_island_crab') {
    shadowMesh.scale.set(1.15, 0.95, 1);
    const shellM = makeMat(primaryHex, { roughness: 0.42, metalness: 0.1 });
    const clawM = makeMat(accentHex, { roughness: 0.45 });
    // Wide rounded crimson carapace
    addMesh(bodyGroup, new THREE.SphereGeometry(0.28, 16, 12), shellM, [0, 0.22, 0], [0, 0, 0], [1.35, 0.62, 0.96]);
    // Raised twin eyestalks
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.02, 0.14, 8), shellM, [side * 0.12, 0.38, 0.16]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.036, 10, 8), mats.white, [side * 0.12, 0.46, 0.16]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.02, 8, 8), mats.dark, [side * 0.12, 0.46, 0.19]);
      // Big snapping front pincer claws
      const claw = new THREE.Group();
      claw.position.set(side * 0.32, 0.22, 0.18);
      addMesh(claw, new THREE.CylinderGeometry(0.028, 0.032, 0.2, 8), shellM, [side * 0.08, 0.02, 0.1], [Math.PI / 2, 0, -side * 0.4]);
      addMesh(claw, new THREE.SphereGeometry(0.11, 10, 8), clawM, [side * 0.14, 0.06, 0.24], [0, 0, 0], [1.2, 0.85, 1.35]);
      bodyGroup.add(claw);
      parts.wings.push(claw);
      // 3 articulated walking legs per side
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.34, 0.18, 0.04 - i * 0.12);
        addMesh(leg, new THREE.CylinderGeometry(0.02, 0.014, 0.28, 6), shellM, [side * 0.1, -0.08, 0], [0, 0, side * 0.68]);
        bodyGroup.add(leg);
        parts.legs.push(leg);
      }
    }
    return { interactHeight: 0.32, handHoldScale: 0.55 };
  }

  if (shape === 'vehicle_pirate_galleon') {
    shadowMesh.scale.set(2.15, 2.85, 1);
    const hullM = makeMat(primaryHex, { roughness: 0.78 });
    const trimM = makeMat(accentHex, { roughness: 0.42, metalness: 0.38 });
    const sailTex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#fefce8';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d6d3d1';
      c.lineWidth = 3;
      for (let y = 24; y < h; y += 26) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      // Classic anchor emblem on sail
      c.strokeStyle = '#1e293b';
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(w / 2, 26);
      c.lineTo(w / 2, 98);
      c.moveTo(w / 2 - 22, 46);
      c.lineTo(w / 2 + 22, 46);
      c.stroke();
      c.beginPath();
      c.arc(w / 2, 78, 24, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    });
    const sailM = makeMat('#ffffff', { roughness: 0.82, map: sailTex, side: THREE.DoubleSide });

    // Multi-deck wooden galleon hull + raised stern captain's cabin + bowsprit
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.44, 1.84), hullM, [0, 0.24, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.56, 0.62, 4), hullM, [0, 0.26, 1.18], [Math.PI / 2, Math.PI / 4, 0], [1.1, 1, 0.65]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.42, 0.62), hullM, [0, 0.62, -0.62]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.2, 0.06), mats.emissiveWarm, [0, 0.64, -0.94]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.048, 0.78, 8), mats.wood, [0, 0.54, 1.48], [1.18, 0, 0]);
    // Golden side railing stripes + 3 cannon ports per side
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.05, 0.08, 1.88), trimM, [side * 0.49, 0.44, 0]);
      for (const cz of [-0.42, 0.02, 0.46]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.035, 0.04, 0.18, 8), mats.dark, [side * 0.52, 0.3, cz], [0, 0, Math.PI / 2]);
      }
    }
    // 2 Tall masts + billowing sails + crow's nest + red pennant flag
    for (const [mz, mh, sw] of [[0.24, 1.72, 0.94], [-0.46, 1.38, 0.72]] as const) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.036, 0.052, mh, 10), mats.wood, [0, 0.44 + mh / 2, mz]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, sw + 0.18, 8), mats.wood, [0, 0.44 + mh * 0.72, mz + 0.06], [0, 0, Math.PI / 2]);
      const sail = addMesh(bodyGroup, new THREE.BoxGeometry(sw, mh * 0.5, 0.04), sailM, [0, 0.44 + mh * 0.46, mz + 0.1]);
      parts.swayParts.push(sail);
    }
    // Red captain flag at main mast peak
    const flag = addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.16, 0.02), mats.red, [0.18, 2.08, 0.24]);
    parts.swayParts.push(flag);
    return { seatHeight: 0.52, interactHeight: 0.75, handHoldScale: 0.14 };
  }

  if (shape === 'vehicle_patrol_ship') {
    shadowMesh.scale.set(1.9, 2.8, 1);
    const hullM = makeMat(primaryHex, { roughness: 0.38, metalness: 0.28 });
    const deckM = makeMat(secondaryHex, { roughness: 0.52, metalness: 0.22 });
    const stripeM = makeMat(accentHex, { roughness: 0.4 });

    // Sleek patrol hull + pointed bow + red hull racing stripe
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.38, 1.94), hullM, [0, 0.22, -0.08]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.46, 0.72, 4), hullM, [0, 0.24, 1.24], [Math.PI / 2, Math.PI / 4, 0], [1.18, 1, 0.62]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.1, 1.65), stripeM, [side * 0.44, 0.28, 0.12]);
      // Orange lifebuoy rings on cabin flanks
      addMesh(bodyGroup, new THREE.TorusGeometry(0.08, 0.025, 8, 14), stripeM, [side * 0.36, 0.58, -0.32], [0, Math.PI / 2, 0]);
    }
    // Stepped bridge superstructure + panoramic cyan windows
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.42, 0.94), deckM, [0, 0.6, -0.14]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.58, 0.28, 0.56), hullM, [0, 0.92, -0.06]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.54, 0.16, 0.06), mats.glass, [0, 0.94, 0.23]);
    // Bow water cannon / turret
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.1, 0.12, 0.14, 10), mats.dark, [0, 0.48, 0.88]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.036, 0.36, 8), mats.chrome, [0, 0.52, 1.08], [Math.PI / 2 - 0.15, 0, 0]);
    // Spinning navigation radar bar on mast
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.035, 0.045, 0.46, 8), mats.metal, [0, 1.28, -0.1]);
    const rMount = new THREE.Group();
    rMount.position.set(0, 1.5, -0.1);
    rMount.rotation.x = Math.PI / 2;
    const rBar = new THREE.Group();
    addMesh(rBar, new THREE.BoxGeometry(0.56, 0.06, 0.05), mats.accent);
    rMount.add(rBar);
    bodyGroup.add(rMount);
    parts.rotors.push(rBar);
    return { seatHeight: 0.46, interactHeight: 0.72, handHoldScale: 0.15 };
  }

  if (shape === 'vehicle_yellow_submarine') {
    shadowMesh.scale.set(1.65, 2.35, 1);
    const subM = makeMat(primaryHex, { roughness: 0.34, metalness: 0.42 });
    const trimM = makeMat(secondaryHex, { roughness: 0.4, metalness: 0.58 });

    // Rounded pressure hull + hemispherical nose & tail caps
    addMesh(bodyGroup, new THREE.CapsuleGeometry(0.36, 1.18, 12, 18), subM, [0, 0.46, 0], [Math.PI / 2, 0, 0]);
    // Conning tower sail + brass periscope
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.22, 0.42, 14), subM, [0, 0.92, 0.12]);
    addCurvedTube(bodyGroup, [[0, 1.12, 0.12], [0, 1.38, 0.12], [0, 1.42, 0.28]], 0.034, trimM, 10, 8);
    // 3 glowing portholes along each side + front glass dome
    for (const side of [-1, 1]) {
      for (const pz of [-0.34, 0.04, 0.42]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.095, 0.095, 0.06, 14), trimM, [side * 0.34, 0.48, pz], [0, 0, Math.PI / 2]);
        const glass = addMesh(bodyGroup, new THREE.CylinderGeometry(0.068, 0.068, 0.075, 12), mats.emissiveBlue, [side * 0.34, 0.48, pz], [0, 0, Math.PI / 2]);
        parts.lights.push(glass);
      }
      // Side dive planes
      addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.035, 0.22), trimM, [side * 0.48, 0.46, 0.2]);
    }
    // Spinning rear brass propeller!
    const prop = new THREE.Group();
    prop.position.set(0, 0.46, -1.0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addMesh(prop, new THREE.BoxGeometry(0.28, 0.07, 0.025), trimM, [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0], [0.25, 0, a]);
    }
    addMesh(prop, new THREE.SphereGeometry(0.06, 10, 8), mats.dark);
    bodyGroup.add(prop);
    parts.rotors.push(prop);
    return { seatHeight: 0.85, interactHeight: 0.65, handHoldScale: 0.18 };
  }

  if (shape === 'plant_coconut_palm') {
    shadowMesh.scale.set(1.45, 1.45, 1);
    const trunkM = makeMat(secondaryHex, { roughness: 0.88 });
    const leafM = makeMat(primaryHex, { roughness: 0.64, side: THREE.DoubleSide });
    const nutM = makeMat(accentHex, { roughness: 0.68 });
    // Gracefully leaning curved trunk
    addCurvedTube(bodyGroup, [[0, 0, 0], [0.08, 0.56, 0.04], [0.24, 1.16, 0.08], [0.34, 1.66, 0.1]], 0.1, trunkM, 14, 10);
    // Ring segments along trunk
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      addMesh(bodyGroup, new THREE.TorusGeometry(0.11 - f * 0.02, 0.018, 6, 10), mats.wood, [0.34 * f * f, 0.22 + f * 1.28, 0.1 * f], [Math.PI / 2, 0, 0]);
    }
    // Crown with 4 clustered coconuts + 8 sweeping tropical palm fronds!
    const crown = new THREE.Group();
    crown.position.set(0.34, 1.68, 0.1);
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) / 2;
      addMesh(crown, new THREE.SphereGeometry(0.095, 10, 8), nutM, [Math.cos(a) * 0.14, -0.06, Math.sin(a) * 0.14]);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const frond = new THREE.Group();
      frond.rotation.y = a;
      addMesh(frond, new THREE.BoxGeometry(0.22, 0.025, 0.72), leafM, [0, 0.14, 0.34], [0.28, 0, 0]);
      addMesh(frond, new THREE.ConeGeometry(0.14, 0.44, 4), leafM, [0, -0.06, 0.82], [Math.PI / 2 + 0.55, 0, 0], [1.3, 1, 0.22]);
      crown.add(frond);
    }
    bodyGroup.add(crown);
    parts.swayParts.push(crown);
    return { interactHeight: 1.0, handHoldScale: 0.2 };
  }

  if (shape === 'prop_treasure_chest') {
    shadowMesh.scale.set(1.2, 0.92, 1);
    const oakM = makeMat(primaryHex, { roughness: 0.76 });
    const brassM = makeMat(accentHex, { roughness: 0.28, metalness: 0.82 });
    const goldM = makeMat('#facc15', { roughness: 0.2, metalness: 0.88, emissive: '#ca8a04', emissiveIntensity: 0.35 });

    // Lower oak chest box + brass vertical bands + front keyhole plate
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.36, 0.48), oakM, [0, 0.18, 0]);
    for (const bx of [-0.34, 0, 0.34]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.38, 0.51), brassM, [bx, 0.19, 0]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.12, 0.14, 0.04), brassM, [0, 0.34, 0.25]);
    // Overflowing pile of gleaming gold coins & jewels inside!
    addMesh(bodyGroup, new THREE.SphereGeometry(0.28, 12, 8), goldM, [0, 0.32, 0], [0, 0, 0], [1.22, 0.38, 0.78]);
    const ruby = addMesh(bodyGroup, new THREE.OctahedronGeometry(0.065, 0), mats.emissiveRed, [-0.14, 0.41, 0.06]);
    const emerald = addMesh(bodyGroup, new THREE.OctahedronGeometry(0.065, 0), mats.emissiveBlue, [0.14, 0.41, -0.04]);
    parts.lights.push(ruby, emerald);
    // Arched hinged lid (opens via parts.doors!)
    const lid = new THREE.Group();
    lid.position.set(0, 0.36, -0.24);
    addMesh(lid, new THREE.CylinderGeometry(0.24, 0.24, 0.76, 14, 1, false, 0, Math.PI), oakM, [0, 0, 0.24], [0, 0, Math.PI / 2]);
    for (const bx of [-0.34, 0, 0.34]) {
      addMesh(lid, new THREE.TorusGeometry(0.245, 0.024, 6, 14, Math.PI), brassM, [bx, 0, 0.24], [0, Math.PI / 2, 0]);
    }
    bodyGroup.add(lid);
    parts.doors.push(lid);
    return { seatHeight: 0.56, interactHeight: 0.44, handHoldScale: 0.42 };
  }

  if (shape === 'prop_ship_anchor') {
    shadowMesh.scale.set(1.05, 0.85, 1);
    const ironM = makeMat(primaryHex, { roughness: 0.44, metalness: 0.78 });
    const ropeM = makeMat(accentHex, { roughness: 0.92 });
    // Forged iron shank + top stock crossbar + top shackle ring
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.052, 0.065, 0.92, 10), ironM, [0, 0.54, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.54, 10), ironM, [0, 0.84, 0], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.11, 0.026, 8, 16), ironM, [0, 1.06, 0]);
    // Curved lower anchor arms + pointed twin flukes
    addMesh(bodyGroup, new THREE.TorusGeometry(0.32, 0.046, 8, 18, Math.PI), ironM, [0, 0.38, 0], [0, 0, Math.PI]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.1, 0.22, 4), ironM, [side * 0.33, 0.42, 0], [0, 0, -side * 0.25]);
    }
    // Coiled hemp rope around base
    for (let r = 0; r < 3; r++) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.28 + r * 0.055, 0.028, 8, 18), ropeM, [0, 0.03 + r * 0.025, 0], [Math.PI / 2, 0, 0]);
    }
    return { interactHeight: 0.65, handHoldScale: 0.45 };
  }

  if (shape === 'env_island_lighthouse') {
    shadowMesh.scale.set(1.7, 1.7, 1);
    const rockM = makeMat('#64748b', { roughness: 0.92 });
    const stripeTex = makeCanvasTexture(128, 256, (c, w, h) => {
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 === 0 ? primaryHex : '#f8fafc';
        c.fillRect(0, (i * h) / 6, w, h / 6 + 1);
      }
    });
    const towerM = makeMat('#ffffff', { roughness: 0.58, map: stripeTex });
    // Coastal island rock mound
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.68, 1), rockM, [0, 0.16, 0], [0, 0, 0], [1.25, 0.48, 1.15]);
    // Tapered red-and-white striped cylindrical tower
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.24, 0.36, 1.48, 18), towerM, [0, 0.98, 0]);
    // Balcony deck + railing ring
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.34, 0.28, 0.08, 18), mats.dark, [0, 1.74, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.32, 0.018, 6, 20), mats.dark, [0, 1.88, 0], [Math.PI / 2, 0, 0]);
    // Glass lantern room + glowing rotating beacon + conical red roof!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.22, 0.32, 14), mats.glass, [0, 1.94, 0]);
    const beaconMount = new THREE.Group();
    beaconMount.position.set(0, 1.94, 0);
    beaconMount.rotation.x = Math.PI / 2;
    const beaconSpin = new THREE.Group();
    const bulb = addMesh(beaconSpin, new THREE.SphereGeometry(0.11, 10, 8), mats.emissiveWarm);
    const beam = addMesh(beaconSpin, new THREE.ConeGeometry(0.26, 0.92, 12), mats.emissiveWarm, [0, 0.5, 0], [0, 0, 0]);
    (beam.material as THREE.MeshStandardMaterial).transparent = true;
    (beam.material as THREE.MeshStandardMaterial).opacity = 0.42;
    parts.lights.push(bulb);
    beaconMount.add(beaconSpin);
    bodyGroup.add(beaconMount);
    parts.rotors.push(beaconSpin);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.28, 0.32, 14), mats.red, [0, 2.24, 0]);
    return { interactHeight: 1.15, handHoldScale: 0.15 };
  }

  if (shape === 'env_coral_reef') {
    shadowMesh.scale.set(1.75, 1.55, 1);
    const sandM = makeMat('#eab308', { roughness: 0.94 });
    const coralPink = makeMat(primaryHex, { roughness: 0.65 });
    const coralOrange = makeMat(accentHex, { roughness: 0.68 });
    const coralPurple = makeMat(secondaryHex, { roughness: 0.62, side: THREE.DoubleSide });

    // Sandy seabed rock base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.72, 0.84, 0.14, 14), sandM, [0, 0.07, 0]);
    addMesh(bodyGroup, new THREE.DodecahedronGeometry(0.36, 1), mats.secondary, [-0.18, 0.22, -0.1], [0, 0, 0], [1.2, 0.65, 1]);
    // Branching staghorn coral (pink)
    const stag = new THREE.Group();
    stag.position.set(-0.22, 0.24, -0.05);
    addCurvedTube(stag, [[0, 0, 0], [-0.08, 0.28, 0.04], [-0.18, 0.56, 0.08]], 0.046, coralPink, 10, 8);
    addCurvedTube(stag, [[0, 0.12, 0], [0.12, 0.36, -0.04], [0.22, 0.58, -0.06]], 0.042, coralPink, 10, 8);
    addCurvedTube(stag, [[0, 0.18, 0], [0.02, 0.44, 0.14]], 0.036, coralPink, 8, 8);
    bodyGroup.add(stag);
    // Brain coral dome (orange)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 14, 10), coralOrange, [0.26, 0.24, -0.14], [0, 0, 0], [1.1, 0.78, 1.0]);
    // Swaying purple sea fan + green kelp ribbons
    const fan = new THREE.Group();
    fan.position.set(0.32, 0.16, 0.24);
    addMesh(fan, new THREE.CircleGeometry(0.28, 12, 0, Math.PI), coralPurple, [0, 0.12, 0]);
    bodyGroup.add(fan);
    parts.swayParts.push(fan);
    // Giant open clam shell with gleaming pearl!
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), mats.cream, [-0.04, 0.18, 0.32], [0, 0, 0], [1.2, 0.55, 0.95]);
    const pearl = addMesh(bodyGroup, new THREE.SphereGeometry(0.062, 12, 10), mats.emissiveWarm, [-0.04, 0.22, 0.32]);
    parts.lights.push(pearl);
    return { interactHeight: 0.48, handHoldScale: 0.28 };
  }

  return null;
}
