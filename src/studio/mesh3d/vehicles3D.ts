import * as THREE from 'three';
import {
  addCurvedTube,
  addMesh,
  buildDetailedWheel3D,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Helper: adds front headlights (warm glow + chrome bezel), front grille slats,
 * front/rear chrome bumpers, and red rear taillights to 4-wheel vehicles.
 */
function addAutomotiveTrim(
  parent: THREE.Object3D,
  ctx: BuildContext3D,
  opts: {
    width: number;
    frontZ: number;
    rearZ: number;
    bumperY: number;
    lightY: number;
    grilleY?: number;
    grilleW?: number;
    grilleH?: number;
  }
) {
  const { mats, parts } = ctx;
  // Front & rear bumpers
  addMesh(parent, new THREE.BoxGeometry(opts.width + 0.08, 0.08, 0.1), mats.chrome, [0, opts.bumperY, opts.frontZ + 0.03]);
  addMesh(parent, new THREE.BoxGeometry(opts.width + 0.08, 0.08, 0.1), mats.chrome, [0, opts.bumperY, opts.rearZ - 0.03]);
  // License plates
  addMesh(parent, new THREE.BoxGeometry(0.24, 0.07, 0.02), mats.white, [0, opts.bumperY + 0.01, opts.frontZ + 0.082]);
  addMesh(parent, new THREE.BoxGeometry(0.24, 0.07, 0.02), mats.white, [0, opts.bumperY + 0.01, opts.rearZ - 0.082]);

  // Radiator grille with chrome slats
  const gY = opts.grilleY ?? opts.lightY;
  const gW = opts.grilleW ?? opts.width * 0.42;
  const gH = opts.grilleH ?? 0.14;
  addMesh(parent, new THREE.BoxGeometry(gW, gH, 0.03), mats.dark, [0, gY, opts.frontZ + 0.015]);
  for (let i = -1; i <= 1; i++) {
    addMesh(parent, new THREE.BoxGeometry(gW * 0.9, 0.014, 0.035), mats.chrome, [0, gY + i * (gH * 0.28), opts.frontZ + 0.02]);
  }

  // Headlights with chrome bezels + glowing warm lenses
  const lx = opts.width * 0.36;
  for (const side of [-1, 1]) {
    addMesh(parent, new THREE.CylinderGeometry(0.068, 0.068, 0.03, 12), mats.chrome, [side * lx, opts.lightY, opts.frontZ + 0.01], [Math.PI / 2, 0, 0]);
    const hl = addMesh(parent, new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), mats.emissiveWarm, [side * lx, opts.lightY, opts.frontZ + 0.018], [Math.PI / 2, 0, 0]);
    parts.lights.push(hl);
    // Rear red brake taillights
    addMesh(parent, new THREE.BoxGeometry(0.14, 0.08, 0.03), mats.emissiveRed, [side * lx, opts.lightY, opts.rearZ - 0.012]);
  }
}

/**
 * Helper: adds twin side-view mirrors on stalks to cab doors.
 */
function addSideMirrors(
  parent: THREE.Object3D,
  ctx: BuildContext3D,
  halfWidth: number,
  y: number,
  z: number
) {
  const { mats } = ctx;
  for (const side of [-1, 1]) {
    addMesh(parent, new THREE.BoxGeometry(0.08, 0.02, 0.02), mats.dark, [side * (halfWidth + 0.04), y, z]);
    addMesh(parent, new THREE.BoxGeometry(0.045, 0.11, 0.075), mats.dark, [side * (halfWidth + 0.085), y + 0.02, z]);
  }
}

/**
 * Builds 13 COMPLETELY BESPOKE 3D vehicles with real automotive details,
 * procedural markings/shutters/checkerboards, windshields, pillars, mirrors,
 * ladders, crosses, beacons, and rotating wheels.
 */
export function buildVehicle3D(shape: string, ctx: BuildContext3D): CategoryBuildMetrics {
  const { mats, parts, bodyGroup, shadowMesh } = ctx;
  shadowMesh.scale.set(1.85, 1.35, 1);

  // ---------------------------------------------------------------------------
  // 1. FIRE TRUCK (XE CỨU HỎA THANG CAO):
  //    Red cab + metallic roll-up side shutter panels + white reflective stripe +
  //    REAL 8-RUNG 3D EXTENSION LADDER on turntable + coiled hose reel +
  //    twin red/blue emergency lightbar + framed windshield + chrome grille & bumper!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_firetruck') {
    for (const [wx, wz] of [[-0.48, 0.62], [0.48, 0.62], [-0.48, -0.52], [0.48, -0.52]] as const) {
      const w = buildDetailedWheel3D(mats, 0.24, 0.16, { rimMat: mats.chrome, hubMat: mats.red });
      w.position.set(wx, 0.24, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }

    // Metallic dark undercarriage chassis
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.12, 1.88), mats.dark, [0, 0.26, 0.06]);

    // Procedural metallic roll-up equipment shutter texture for side panels!
    const shutterTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#cbd5e1';
      c.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 6; y += 10) {
        c.fillStyle = '#94a3b8';
        c.fillRect(6, y, w - 12, 4);
      }
      c.strokeStyle = '#475569';
      c.lineWidth = 6;
      c.strokeRect(3, 3, w - 6, h - 6);
    });
    const shutterMat = ctx.makeMat('#ffffff', { map: shutterTex, roughness: 0.35, metalness: 0.65 });

    // Rear fire-apparatus body (bright fire red) + reflective white/yellow hazard stripe
    addMesh(bodyGroup, new THREE.BoxGeometry(0.98, 0.78, 1.18), mats.red, [0, 0.7, -0.34]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.01, 0.075, 1.2), mats.white, [0, 0.44, -0.34]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.01, 0.04, 1.2), mats.yellow, [0, 0.38, -0.34]);
    // Recessed metallic roll-up equipment shutters on BOTH sides!
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.42, 0.44), shutterMat, [side * 0.495, 0.76, -0.04]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.42, 0.44), shutterMat, [side * 0.495, 0.76, -0.62]);
    }
    // Coiled fire hose reel + nozzle mounted on rear!
    addMesh(bodyGroup, new THREE.TorusGeometry(0.15, 0.04, 8, 16), mats.yellow, [0, 0.68, -0.94]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), mats.chrome, [0, 0.68, -0.94], [Math.PI / 2, 0, 0]);
    // Wheel-arch fender flares
    for (const side of [-1, 1]) {
      for (const wz of [0.62, -0.52]) {
        addMesh(bodyGroup, new THREE.TorusGeometry(0.27, 0.04, 8, 14, Math.PI), mats.dark, [side * 0.49, 0.25, wz], [0, Math.PI / 2, 0]);
      }
    }

    // Forward Fire Engine Cab with recessed panoramic windshield, side door windows & mirrors
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.76, 0.72), mats.red, [0, 0.69, 0.63]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.99, 0.075, 0.73), mats.white, [0, 0.44, 0.63]);
    // Recessed front windshield + black frame + twin wipers
    addMesh(bodyGroup, new THREE.BoxGeometry(0.84, 0.32, 0.04), mats.dark, [0, 0.84, 0.985]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.26, 0.05), mats.glass, [0, 0.84, 0.99]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.28, 0.06), mats.dark, [0, 0.84, 0.995]);
    // Cab side door windows + chrome door handles
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.26, 0.42), mats.glass, [side * 0.48, 0.84, 0.68]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.03, 0.1), mats.chrome, [side * 0.49, 0.59, 0.52]);
    }
    addSideMirrors(bodyGroup, ctx, 0.48, 0.82, 0.94);

    // TWIN RED/BLUE ROOF EMERGENCY LIGHTBAR!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.05, 0.14), mats.chrome, [0, 1.09, 0.72]);
    const lbL = addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.09, 0.13), mats.emissiveRed, [-0.2, 1.15, 0.72]);
    const lbR = addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.09, 0.13), mats.emissiveBlue, [0.2, 1.15, 0.72]);
    parts.lights.push(lbL, lbR);

    // REAL 3D MULTI-RUNG EXTENSION LADDER on rotating turntable!
    const ladder = new THREE.Group();
    ladder.position.set(0, 1.14, -0.58);
    ladder.rotation.x = -0.14;
    bodyGroup.add(ladder);
    addMesh(ladder, new THREE.CylinderGeometry(0.18, 0.22, 0.09, 14), mats.metal, [0, -0.02, 0]);
    // Two parallel steel ladder side rails
    addMesh(ladder, new THREE.BoxGeometry(0.05, 0.09, 1.48), mats.chrome, [-0.17, 0.08, 0.56]);
    addMesh(ladder, new THREE.BoxGeometry(0.05, 0.09, 1.48), mats.chrome, [0.17, 0.08, 0.56]);
    // 8 distinct cylindrical cross-rungs!
    for (let r = 0; r < 8; r++) {
      addMesh(ladder, new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), mats.metal, [0, 0.08, -0.08 + r * 0.18], [0, 0, Math.PI / 2]);
    }

    addAutomotiveTrim(bodyGroup, ctx, {
      width: 0.96,
      frontZ: 0.99,
      rearZ: -0.93,
      bumperY: 0.31,
      lightY: 0.48,
      grilleY: 0.5,
      grilleW: 0.44,
      grilleH: 0.18,
    });

    return { seatHeight: 0.76, interactHeight: 0.85, handHoldScale: 0.16 };
  }

  // ---------------------------------------------------------------------------
  // 2. AMBULANCE (XE CỨU THƯƠNG):
  //    Crisp white medical van, sloped front hood & windshield, wraparound bright
  //    red medical stripe, crisp 3D RED CROSS emblems on BOTH sides & front,
  //    rear double doors with windows, blue/red roof siren bar!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_ambulance') {
    for (const [wx, wz] of [[-0.46, 0.56], [0.46, 0.56], [-0.46, -0.5], [0.46, -0.5]] as const) {
      const w = buildDetailedWheel3D(mats, 0.22, 0.14, { rimMat: mats.chrome, hubMat: mats.red });
      w.position.set(wx, 0.22, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.1, 1.72), mats.dark, [0, 0.24, 0.02]);

    // White patient box + angled forward van cab nose
    addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 0.8, 1.24), mats.white, [0, 0.68, -0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.44, 0.56), mats.white, [0, 0.5, 0.64]);
    // Sloped windshield cabin
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.36, 0.46), mats.white, [0, 0.86, 0.56], [0.18, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.26, 0.05), mats.glass, [0, 0.84, 0.78], [-0.28, 0, 0]);
    // Red wraparound emergency stripe
    addMesh(bodyGroup, new THREE.BoxGeometry(0.97, 0.09, 1.26), mats.red, [0, 0.44, -0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.91, 0.09, 0.56), mats.red, [0, 0.44, 0.64]);

    // Iconic 3D RED CROSS medical emblems on BOTH sides + cab roof!
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.09, 0.3), mats.red, [side * 0.475, 0.74, -0.24]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.3, 0.09), mats.red, [side * 0.475, 0.74, -0.24]);
      // Side cab door glass + small patient window
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.24, 0.34), mats.glass, [side * 0.445, 0.84, 0.56]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.2, 0.28), mats.glass, [side * 0.475, 0.84, 0.16]);
    }
    // Rear double doors seam + twin glass windows
    addMesh(bodyGroup, new THREE.BoxGeometry(0.025, 0.72, 0.03), mats.dark, [0, 0.68, -0.845]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.26, 0.03), mats.glass, [-0.22, 0.82, -0.845]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.26, 0.03), mats.glass, [0.22, 0.82, -0.845]);

    addSideMirrors(bodyGroup, ctx, 0.44, 0.8, 0.72);
    // Blue/Red flashing roof lightbar
    const s1 = addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.09, 0.12), mats.emissiveBlue, [-0.18, 1.12, 0.48]);
    const s2 = addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.09, 0.12), mats.emissiveRed, [0.18, 1.12, 0.48]);
    parts.lights.push(s1, s2);

    addAutomotiveTrim(bodyGroup, ctx, {
      width: 0.88,
      frontZ: 0.92,
      rearZ: -0.84,
      bumperY: 0.28,
      lightY: 0.46,
    });
    return { seatHeight: 0.72, interactHeight: 0.82, handHoldScale: 0.17 };
  }

  // ---------------------------------------------------------------------------
  // 3. SEDAN CAR & 4. CITY TAXI (HOLLOW INTERIOR CABIN + STATEFUL SUB-PARTS):
  //    Sculpted 3-box sedan with REAL recessed hollow cabin, thin A/B/C pillars,
  //    transparent tinted glass, front bucket seats, dashboard + gauge cluster,
  //    steering wheel (`part_steering_wheel`), optional steering spike mount
  //    (`part_steering_spike`), seatbelt (`part_seatbelt`), airbag (`part_airbag`),
  //    and named wheels (`part_wheel_fl/fr/rl/rr`) revealing vented brake discs &
  //    red calipers (`part_brake_disc`, `part_brake_caliper`) during `wheel_swap`!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_car' || shape === 'vehicle_taxi') {
    const isTaxi = shape === 'vehicle_taxi';
    const wheelDefs: readonly [string, number, number][] = [
      ['part_wheel_fl', -0.45, 0.5],
      ['part_wheel_fr', 0.45, 0.5],
      ['part_wheel_rl', -0.45, -0.5],
      ['part_wheel_rr', 0.45, -0.5],
    ];
    const caliperMat = ctx.makeMat('#ef4444', { roughness: 0.32, metalness: 0.45 });
    for (const [wName, wx, wz] of wheelDefs) {
      // Vented metal brake rotor + red brake caliper right inside each wheel hub!
      const brakeGroup = new THREE.Group();
      brakeGroup.name = wName === 'part_wheel_fl' ? 'part_brake_assembly' : `${wName}_brake`;
      brakeGroup.position.set(wx * 0.86, 0.21, wz);
      const disc = addMesh(
        brakeGroup,
        new THREE.CylinderGeometry(0.135, 0.135, 0.025, 16),
        mats.chrome,
        [0, 0, 0],
        [0, 0, Math.PI / 2]
      );
      disc.name = 'part_brake_disc';
      const caliper = addMesh(
        brakeGroup,
        new THREE.BoxGeometry(0.045, 0.095, 0.075),
        caliperMat,
        [Math.sign(wx) * 0.01, 0.03, 0.085]
      );
      caliper.name = 'part_brake_caliper';
      bodyGroup.add(brakeGroup);

      const w = buildDetailedWheel3D(mats, 0.21, 0.14);
      w.name = wName;
      w.position.set(wx, 0.21, wz);
      w.userData.basePosX = wx;
      bodyGroup.add(w);
      parts.wheels.push(w);
    }

    // Lower chassis floor pan
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.09, 1.62), mats.dark, [0, 0.20, 0]);
    // Front engine bay + sloped hood grouped as `part_hood` for crash_damage deformation
    const hoodGroup = new THREE.Group();
    hoodGroup.name = 'part_hood';
    hoodGroup.position.set(0, 0.39, 0.34);
    bodyGroup.add(hoodGroup);
    addMesh(hoodGroup, new THREE.BoxGeometry(0.92, 0.30, 0.48), mats.primary, [0, 0, 0.24]);
    addMesh(hoodGroup, new THREE.BoxGeometry(0.88, 0.08, 0.48), mats.primary, [0, 0.17, 0.22], [0.08, 0, 0]);
    // Rear trunk block
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.30, 0.44), mats.primary, [0, 0.39, -0.60]);
    // Hollow cabin side doors (left driver door hinged at front as `part_driver_door`!)
    const driverDoorPivot = new THREE.Group();
    driverDoorPivot.name = 'part_driver_door';
    driverDoorPivot.position.set(-0.422, 0.395, 0.35);
    bodyGroup.add(driverDoorPivot);
    addMesh(driverDoorPivot, new THREE.BoxGeometry(0.075, 0.31, 0.78), mats.primary, [0, 0, -0.37]);
    addMesh(driverDoorPivot, new THREE.BoxGeometry(0.03, 0.028, 0.09), mats.chrome, [-0.048, 0.085, -0.30]);
    addMesh(driverDoorPivot, new THREE.BoxGeometry(0.03, 0.028, 0.09), mats.chrome, [-0.048, 0.085, -0.59]);
    // Right passenger side door
    addMesh(bodyGroup, new THREE.BoxGeometry(0.075, 0.31, 0.78), mats.primary, [0.422, 0.395, -0.02]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.028, 0.09), mats.chrome, [0.47, 0.48, 0.05]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.028, 0.09), mats.chrome, [0.47, 0.48, -0.24]);

    // Hollow Cabin Interior: seats, dark interior floor, sculpted dashboard + glowing gauge cluster!
    const cabinFloorMat = ctx.makeMat('#1e293b', { roughness: 0.88 });
    const seatMat = ctx.makeMat('#334155', { roughness: 0.78 });
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.04, 0.76), cabinFloorMat, [0, 0.26, -0.02]);
    // Driver & Passenger front bucket seats (driver on left -X = -0.19)
    for (const [sName, sx] of [['part_seat_driver', -0.19], ['part_seat_passenger', 0.19]] as const) {
      const seatGrp = new THREE.Group();
      seatGrp.name = sName;
      seatGrp.position.set(sx, 0.28, -0.16);
      addMesh(seatGrp, new THREE.BoxGeometry(0.28, 0.07, 0.28), seatMat, [0, 0.04, 0.06]);
      addMesh(seatGrp, new THREE.BoxGeometry(0.26, 0.34, 0.07), seatMat, [0, 0.22, -0.08], [-0.14, 0, 0]);
      addMesh(seatGrp, new THREE.BoxGeometry(0.16, 0.10, 0.06), seatMat, [0, 0.42, -0.11]);
      bodyGroup.add(seatGrp);
    }
    // Dashboard + glowing digital instrument cluster
    addMesh(bodyGroup, new THREE.BoxGeometry(0.76, 0.16, 0.22), cabinFloorMat, [0, 0.50, 0.28]);
    const gaugeTex = ctx.makeCanvasTexture(128, 48, (c, w, h) => {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(36, 26, 15, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();
      c.strokeStyle = '#22c55e';
      c.beginPath();
      c.arc(92, 26, 15, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();
      c.fillStyle = '#f8fafc';
      c.font = 'bold 12px sans-serif';
      c.textAlign = 'center';
      c.fillText('42', 36, 30);
      c.fillText('MPH', 92, 30);
    });
    const gaugeMat = ctx.makeMat('#ffffff', {
      map: gaugeTex,
      emissive: '#38bdf8',
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.09, 0.02), gaugeMat, [-0.16, 0.56, 0.175]);

    // Steering Column & Wheel (`part_steering_wheel`) + Stateful Spike (`part_steering_spike`) + Airbag (`part_airbag`)
    const steeringGroup = new THREE.Group();
    steeringGroup.name = 'part_steering_wheel';
    steeringGroup.position.set(-0.19, 0.56, 0.14);
    steeringGroup.rotation.x = -0.35;
    addMesh(steeringGroup, new THREE.CylinderGeometry(0.024, 0.028, 0.16, 10), mats.dark, [0, 0, 0.06], [Math.PI / 2, 0, 0]);
    addMesh(steeringGroup, new THREE.TorusGeometry(0.115, 0.018, 10, 20), mats.dark, [0, 0, -0.02]);
    addMesh(steeringGroup, new THREE.CylinderGeometry(0.036, 0.036, 0.025, 12), mats.dark, [0, 0, -0.02], [Math.PI / 2, 0, 0]);
    // 3 spokes
    addMesh(steeringGroup, new THREE.BoxGeometry(0.21, 0.018, 0.014), mats.metal, [0, 0, -0.02]);
    addMesh(steeringGroup, new THREE.BoxGeometry(0.018, 0.11, 0.014), mats.metal, [0, -0.055, -0.02]);

    // Stateful Steel Spike bolted to steering wheel center (hidden until state=spike_install / spike_on)
    const spikeGrp = new THREE.Group();
    spikeGrp.name = 'part_steering_spike';
    spikeGrp.position.set(0, 0, -0.035);
    spikeGrp.visible = false;
    addMesh(spikeGrp, new THREE.CylinderGeometry(0.026, 0.026, 0.024, 6), mats.chrome, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(spikeGrp, new THREE.ConeGeometry(0.022, 0.19, 12), mats.chrome, [0, 0, -0.095], [-Math.PI / 2, 0, 0]);
    steeringGroup.add(spikeGrp);

    // Stateful Airbag pillow (hidden until state=airbag_inflate)
    const airbagMesh = addMesh(
      steeringGroup,
      new THREE.SphereGeometry(0.16, 14, 12),
      mats.white,
      [0, 0, -0.10]
    );
    airbagMesh.name = 'part_airbag';
    airbagMesh.scale.set(0.01, 0.01, 0.01);
    airbagMesh.visible = false;
    bodyGroup.add(steeringGroup);

    // Stateful Diagonal Seatbelt strap across driver seat (hidden until state=seatbelt_latch / buckled)
    const beltMat = ctx.makeMat('#111827', { roughness: 0.72 });
    const seatbeltGrp = new THREE.Group();
    seatbeltGrp.name = 'part_seatbelt';
    seatbeltGrp.position.set(-0.19, 0.48, -0.10);
    seatbeltGrp.visible = false;
    addMesh(seatbeltGrp, new THREE.BoxGeometry(0.032, 0.34, 0.012), beltMat, [0, 0, 0], [0, 0, -0.62]);
    addMesh(seatbeltGrp, new THREE.BoxGeometry(0.045, 0.055, 0.022), mats.red, [0.11, -0.11, 0.01]);
    bodyGroup.add(seatbeltGrp);

    // Roof + thin A/B/C structural pillars framing transparent tinted glass (so characters inside are 100% visible!)
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.045, 0.78), mats.primary, [0, 0.87, -0.05]);
    const clearGlassMat = ctx.makeMat('#bae6fd', {
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
    });
    clearGlassMat.depthWrite = false;
    // Front & rear angled transparent glass + animated twin windshield wipers + spiderweb crack overlay
    const wsFront = addMesh(bodyGroup, new THREE.PlaneGeometry(0.72, 0.30), clearGlassMat, [0, 0.71, 0.36], [-0.46, 0, 0]);
    wsFront.renderOrder = 3;
    const crackGrp = new THREE.Group();
    crackGrp.name = 'part_crack_glass';
    crackGrp.position.set(0, 0.71, 0.375);
    crackGrp.rotation.x = -0.46;
    crackGrp.visible = false;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.2;
      addMesh(crackGrp, new THREE.BoxGeometry(0.24, 0.008, 0.004), mats.white, [-0.10, 0.02, 0], [0, 0, a]);
    }
    bodyGroup.add(crackGrp);
    for (const [wName, wx] of [['part_wiper_l', -0.20], ['part_wiper_r', 0.14]] as const) {
      const wPivot = new THREE.Group();
      wPivot.name = wName;
      wPivot.position.set(wx, 0.59, 0.43);
      wPivot.rotation.x = -0.46;
      addMesh(wPivot, new THREE.BoxGeometry(0.016, 0.22, 0.014), mats.dark, [0, 0.10, 0.008]);
      bodyGroup.add(wPivot);
    }
    const wsRear = addMesh(bodyGroup, new THREE.PlaneGeometry(0.72, 0.29), clearGlassMat, [0, 0.71, -0.47], [0.42, 0, 0]);
    wsRear.renderOrder = 3;
    for (const side of [-1, 1]) {
      // A-pillar (front sloped), B-pillar (center), C-pillar (rear sloped)
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.34, 0.045), mats.primary, [side * 0.39, 0.71, 0.35], [-0.38, 0, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.042, 0.31, 0.05), mats.dark, [side * 0.395, 0.71, -0.05]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.33, 0.05), mats.primary, [side * 0.39, 0.71, -0.44], [0.36, 0, 0]);
      // Side transparent window panes
      const sideGlass = addMesh(bodyGroup, new THREE.PlaneGeometry(0.68, 0.25), clearGlassMat, [side * 0.392, 0.72, -0.05], [0, Math.PI / 2, 0]);
      sideGlass.renderOrder = 3;
    }
    addSideMirrors(bodyGroup, ctx, 0.45, 0.62, 0.3);

    if (isTaxi) {
      // Iconic black-and-white checkered taxi side stripes!
      const checkTex = ctx.makeCanvasTexture(256, 32, (c, w, h) => {
        const sq = 16;
        for (let x = 0; x < w; x += sq) {
          for (let y = 0; y < h; y += sq) {
            c.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#111827' : '#ffffff';
            c.fillRect(x, y, sq, sq);
          }
        }
      });
      const checkMat = ctx.makeMat('#ffffff', { map: checkTex, roughness: 0.4 });
      for (const side of [-1, 1]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.025, 0.09, 1.44), checkMat, [side * 0.465, 0.4, 0]);
      }
      // Illuminated "TAXI" roof sign!
      const taxiTex = ctx.makeCanvasTexture(128, 64, (c, w, h) => {
        c.fillStyle = '#fef08a';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#18181b';
        c.lineWidth = 6;
        c.strokeRect(3, 3, w - 6, h - 6);
        c.fillStyle = '#18181b';
        c.font = 'bold 34px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('TAXI', w / 2, h / 2 + 2);
      });
      const signMat = ctx.makeMat('#ffffff', {
        map: taxiTex,
        emissive: '#fde047',
        emissiveIntensity: 0.55,
      });
      const sign = addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.11, 0.14), signMat, [0, 0.94, -0.02]);
      parts.lights.push(sign);
    }

    addAutomotiveTrim(bodyGroup, ctx, {
      width: 0.9,
      frontZ: 0.82,
      rearZ: -0.82,
      bumperY: 0.27,
      lightY: 0.43,
    });
    // Mark vehicle as having a real hollow driver cabin seat & semantic limb anchors!
    bodyGroup.userData.hasHollowCabin = true;
    bodyGroup.userData.driverSeatLocal = [-0.19, 0.30, -0.14];
    bodyGroup.userData.steeringLocal = [-0.19, 0.56, 0.12];
    bodyGroup.userData.anchors = {
      gripL: [-0.29, 0.57, 0.11],
      gripR: [-0.09, 0.57, 0.11],
      seat: [-0.19, 0.30, -0.14],
      footL: [-0.25, 0.29, 0.17],
      footR: [-0.13, 0.29, 0.17],
    };
    return { seatHeight: 0.34, interactHeight: 0.65, handHoldScale: 0.18 };
  }

  // ---------------------------------------------------------------------------
  // 4B. TOW TRUCK (XE CỨU HỘ KÉO XE):
  //     Heavy duty roadside wrecker with hollow front cab, amber roof beacon,
  //     customizable diegetic side/roof sign (`part_sign_face`), flatbed winch,
  //     angled steel tow boom + hanging hook, wipers, crash parts & anchors!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_tow_truck') {
    for (const [wx, wz] of [[-0.48, 0.62], [0.48, 0.62], [-0.48, -0.58], [0.48, -0.58]] as const) {
      const w = buildDetailedWheel3D(mats, 0.24, 0.16, { rimMat: mats.chrome, hubMat: mats.dark });
      w.position.set(wx, 0.24, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 0.12, 1.98), mats.dark, [0, 0.26, 0.02]);
    // Front hood (`part_hood`) + cab walls + hollow interior + steering wheel
    const hoodGrp = new THREE.Group();
    hoodGrp.name = 'part_hood';
    hoodGrp.position.set(0, 0.44, 0.66);
    bodyGroup.add(hoodGrp);
    addMesh(hoodGrp, new THREE.BoxGeometry(0.92, 0.32, 0.46), mats.primary, [0, 0, 0.14]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.34, 0.72), mats.primary, [0, 0.45, 0.24]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.06, 0.70), mats.primary, [0, 0.98, 0.22]);
    // Pillars + transparent windshield + wipers
    const clearGlass = ctx.makeMat('#bae6fd', { roughness: 0.15, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    clearGlass.depthWrite = false;
    addMesh(bodyGroup, new THREE.PlaneGeometry(0.76, 0.34), clearGlass, [0, 0.80, 0.59], [-0.18, 0, 0]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.38, 0.05), mats.primary, [side * 0.42, 0.80, 0.56]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.38, 0.05), mats.primary, [side * 0.42, 0.80, -0.08]);
    }
    // Steering wheel + amber beacon + customizable roof sign (`part_sign_face`)
    const sw = new THREE.Group();
    sw.name = 'part_steering_wheel';
    sw.position.set(-0.20, 0.62, 0.42);
    sw.rotation.x = -0.3;
    addMesh(sw, new THREE.TorusGeometry(0.11, 0.018, 8, 16), mats.dark, [0, 0, 0]);
    bodyGroup.add(sw);
    const beacon = addMesh(bodyGroup, new THREE.CylinderGeometry(0.07, 0.08, 0.10, 12), mats.emissiveWarm, [0, 1.06, 0.36]);
    parts.lights.push(beacon);
    const signMat = ctx.makeMat('#ffffff', { roughness: 0.35 });
    const roofSign = addMesh(bodyGroup, new THREE.PlaneGeometry(0.68, 0.24), signMat, [0, 1.14, 0.12]);
    roofSign.name = 'part_sign_face';

    // Rear wrecker bed + yellow hazard stripes + angled steel tow boom + chain & hook!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.24, 1.06), mats.secondary, [0, 0.44, -0.46]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.98, 0.06, 1.08), mats.yellow, [0, 0.52, -0.46]);
    // A-frame tow boom & winch drum
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12), mats.metal, [0, 0.64, -0.22], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.07, 0.96), mats.chrome, [side * 0.16, 0.84, -0.62], [0.46, 0, 0]);
    }
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), mats.metal, [0, 0.82, -1.04]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.07, 0.018, 8, 12, Math.PI * 1.4), mats.red, [0, 0.58, -1.04], [0, 0, Math.PI * 0.8]);

    addSideMirrors(bodyGroup, ctx, 0.46, 0.78, 0.54);
    addAutomotiveTrim(bodyGroup, ctx, { width: 0.92, frontZ: 1.03, rearZ: -0.99, bumperY: 0.30, lightY: 0.48 });
    bodyGroup.userData.hasHollowCabin = true;
    bodyGroup.userData.driverSeatLocal = [-0.20, 0.40, 0.16];
    bodyGroup.userData.steeringLocal = [-0.20, 0.62, 0.40];
    bodyGroup.userData.anchors = {
      gripL: [-0.30, 0.62, 0.40],
      gripR: [-0.10, 0.62, 0.40],
      seat: [-0.20, 0.40, 0.16],
    };
    return { seatHeight: 0.46, interactHeight: 0.78, handHoldScale: 0.16 };
  }

  // ---------------------------------------------------------------------------
  // 4C. POLICE PATROL SUV (XE CẢNH SÁT SUV):
  //     Black-and-white interceptor SUV with hollow cabin, front push bullbar,
  //     flashing red/blue lightbar (`part_siren_red`, `part_siren_blue`),
  //     animated wipers, crash hood/glass, swinging door & anchors!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_police_suv') {
    for (const [wx, wz] of [[-0.47, 0.54], [0.47, 0.54], [-0.47, -0.54], [0.47, -0.54]] as const) {
      const w = buildDetailedWheel3D(mats, 0.24, 0.15, { rimMat: mats.dark, hubMat: mats.chrome });
      w.position.set(wx, 0.24, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.90, 0.10, 1.72), mats.dark, [0, 0.22, 0]);
    // Front black hood (`part_hood`) + front heavy push-bar bullbar
    const hoodGrp = new THREE.Group();
    hoodGrp.name = 'part_hood';
    hoodGrp.position.set(0, 0.44, 0.40);
    bodyGroup.add(hoodGrp);
    addMesh(hoodGrp, new THREE.BoxGeometry(0.94, 0.34, 0.48), mats.dark, [0, 0, 0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.62, 0.24, 0.06), mats.dark, [0, 0.40, 0.90]);
    // White side police doors (driver door hinged as `part_driver_door`) + gold star badge
    const doorPivot = new THREE.Group();
    doorPivot.name = 'part_driver_door';
    doorPivot.position.set(-0.44, 0.44, 0.34);
    bodyGroup.add(doorPivot);
    addMesh(doorPivot, new THREE.BoxGeometry(0.075, 0.34, 0.78), mats.white, [0, 0, -0.38]);
    addMesh(doorPivot, new THREE.CylinderGeometry(0.065, 0.065, 0.02, 6), mats.yellow, [-0.045, 0.02, -0.34], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.075, 0.34, 0.78), mats.white, [0.44, 0.44, -0.04]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.065, 0.065, 0.02, 6), mats.yellow, [0.485, 0.46, 0.0], [0, 0, Math.PI / 2]);
    // Rear SUV cargo fenders (black) + tall roof
    addMesh(bodyGroup, new THREE.BoxGeometry(0.94, 0.34, 0.46), mats.dark, [0, 0.44, -0.62]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.055, 1.18), mats.white, [0, 0.96, -0.22]);
    // Hollow interior seats + steering wheel
    const seatMat = ctx.makeMat('#1e293b', { roughness: 0.8 });
    addMesh(bodyGroup, new THREE.BoxGeometry(0.78, 0.04, 0.86), seatMat, [0, 0.28, -0.06]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.32, 0.07), seatMat, [-0.20, 0.48, -0.22]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.32, 0.07), seatMat, [0.20, 0.48, -0.22]);
    const sw = new THREE.Group();
    sw.name = 'part_steering_wheel';
    sw.position.set(-0.20, 0.62, 0.18);
    sw.rotation.x = -0.32;
    addMesh(sw, new THREE.TorusGeometry(0.11, 0.018, 8, 16), mats.dark, [0, 0, 0]);
    bodyGroup.add(sw);
    // Transparent SUV glass + pillars + wipers + crack overlay
    const clearGlass = ctx.makeMat('#bae6fd', { roughness: 0.14, transparent: true, opacity: 0.26, side: THREE.DoubleSide });
    clearGlass.depthWrite = false;
    addMesh(bodyGroup, new THREE.PlaneGeometry(0.76, 0.34), clearGlass, [0, 0.78, 0.38], [-0.36, 0, 0]);
    const crackGrp = new THREE.Group();
    crackGrp.name = 'part_crack_glass';
    crackGrp.position.set(0, 0.78, 0.395);
    crackGrp.rotation.x = -0.36;
    crackGrp.visible = false;
    for (let i = 0; i < 5; i++) {
      addMesh(crackGrp, new THREE.BoxGeometry(0.24, 0.008, 0.004), mats.white, [-0.08, 0.02, 0], [0, 0, i * 0.62]);
    }
    bodyGroup.add(crackGrp);
    for (const [wName, wx] of [['part_wiper_l', -0.20], ['part_wiper_r', 0.14]] as const) {
      const wp = new THREE.Group();
      wp.name = wName;
      wp.position.set(wx, 0.64, 0.45);
      wp.rotation.x = -0.36;
      addMesh(wp, new THREE.BoxGeometry(0.016, 0.22, 0.014), mats.dark, [0, 0.10, 0.008]);
      bodyGroup.add(wp);
    }
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.36, 0.05), mats.dark, [side * 0.42, 0.78, 0.35], [-0.32, 0, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.34, 0.05), mats.dark, [side * 0.42, 0.78, -0.05]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.34, 0.06), mats.dark, [side * 0.42, 0.78, -0.78]);
    }
    // Flashing Red & Blue Police Lightbar (`part_siren_red`, `part_siren_blue`)
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.04, 0.14), mats.chrome, [0, 1.00, 0.02]);
    const redMat = ctx.makeMat('#ef4444', { emissive: '#ef4444', emissiveIntensity: 1.5, roughness: 0.2 });
    const blueMat = ctx.makeMat('#3b82f6', { emissive: '#3b82f6', emissiveIntensity: 0.2, roughness: 0.2 });
    const sirenR = addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.095, 0.13), redMat, [-0.19, 1.05, 0.02]);
    sirenR.name = 'part_siren_red';
    const sirenB = addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.095, 0.13), blueMat, [0.19, 1.05, 0.02]);
    sirenB.name = 'part_siren_blue';
    parts.lights.push(sirenR, sirenB);

    addSideMirrors(bodyGroup, ctx, 0.46, 0.66, 0.34);
    addAutomotiveTrim(bodyGroup, ctx, { width: 0.94, frontZ: 0.86, rearZ: -0.86, bumperY: 0.30, lightY: 0.48 });
    bodyGroup.userData.hasHollowCabin = true;
    bodyGroup.userData.driverSeatLocal = [-0.20, 0.34, -0.14];
    bodyGroup.userData.steeringLocal = [-0.20, 0.62, 0.16];
    bodyGroup.userData.anchors = {
      gripL: [-0.30, 0.62, 0.15],
      gripR: [-0.10, 0.62, 0.15],
      seat: [-0.20, 0.34, -0.14],
    };
    return { seatHeight: 0.38, interactHeight: 0.72, handHoldScale: 0.17 };
  }

  // ---------------------------------------------------------------------------
  // 5. CARGO TRUCK (XE TẢI CHỞ HÀNG):
  //    Distinct cab-over front + tall corrugated metal cargo container with vertical
  //    ribs, roof wind deflector, side fuel tank, rear roll door, mirrors & trim!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_truck') {
    for (const [wx, wz] of [[-0.48, 0.6], [0.48, 0.6], [-0.48, -0.52], [0.48, -0.52]] as const) {
      const w = buildDetailedWheel3D(mats, 0.24, 0.16);
      w.position.set(wx, 0.24, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.12, 1.84), mats.dark, [0, 0.26, 0.04]);
    // Side cylindrical diesel fuel tank
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.1, 0.1, 0.36, 12), mats.metal, [0.42, 0.3, 0.06], [Math.PI / 2, 0, 0]);

    // Corrugated cargo box with ribs!
    addMesh(bodyGroup, new THREE.BoxGeometry(1.02, 0.88, 1.24), mats.white, [0, 0.78, -0.34]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.05, 0.09, 1.26), mats.secondary, [0, 0.5, -0.34]);
    for (let i = -4; i <= 4; i++) {
      for (const side of [-1, 1]) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.025, 0.8, 0.03), mats.metal, [side * 0.515, 0.78, -0.34 + i * 0.13]);
      }
    }

    // Cab-over front + wind deflector + windshield + side windows + mirrors
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.72, 0.64), mats.primary, [0, 0.68, 0.62]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.42, 0.22, 4), mats.primary, [0, 1.1, 0.52], [0, Math.PI / 4, 0], [1.4, 1, 0.8]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.8, 0.28, 0.05), mats.glass, [0, 0.82, 0.945]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.26, 0.38), mats.glass, [side * 0.46, 0.82, 0.66]);
    }
    addSideMirrors(bodyGroup, ctx, 0.46, 0.8, 0.9);
    addAutomotiveTrim(bodyGroup, ctx, {
      width: 0.92,
      frontZ: 0.94,
      rearZ: -0.96,
      bumperY: 0.3,
      lightY: 0.46,
    });
    return { seatHeight: 0.74, interactHeight: 0.84, handHoldScale: 0.16 };
  }

  // ---------------------------------------------------------------------------
  // 6. CITY BUS (XE BUÝT CÔNG CỘNG):
  //    Long transit bus with 5 framed side passenger windows, double folding door,
  //    glowing LED destination board above windshield, roof AC pods & transit stripe!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_bus') {
    for (const [wx, wz] of [[-0.48, 0.64], [0.48, 0.64], [-0.48, -0.62], [0.48, -0.62]] as const) {
      const w = buildDetailedWheel3D(mats, 0.23, 0.14);
      w.position.set(wx, 0.23, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }

    // Long bus chassis & body + contrast transit stripe
    addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.88, 2.02), mats.primary, [0, 0.68, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.98, 0.12, 2.04), mats.secondary, [0, 0.42, 0]);
    // Panoramic front windshield + glowing amber LED route display board!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.36, 0.04), mats.glass, [0, 0.78, 1.015]);
    const destBoard = addMesh(bodyGroup, new THREE.BoxGeometry(0.62, 0.1, 0.05), mats.emissiveWarm, [0, 1.01, 1.015]);
    parts.lights.push(destBoard);

    // 5 distinct framed side passenger windows on BOTH sides + folding entry door!
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const wz = 0.72 - i * 0.36;
        addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.3, 0.29), mats.glass, [side * 0.48, 0.82, wz]);
      }
    }
    // Roof AC pods
    addMesh(bodyGroup, new THREE.BoxGeometry(0.58, 0.1, 0.42), mats.white, [0, 1.16, 0.24]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.58, 0.1, 0.42), mats.white, [0, 1.16, -0.38]);
    addSideMirrors(bodyGroup, ctx, 0.48, 0.82, 0.98);
    addAutomotiveTrim(bodyGroup, ctx, {
      width: 0.96,
      frontZ: 1.01,
      rearZ: -1.01,
      bumperY: 0.28,
      lightY: 0.44,
    });
    return { seatHeight: 0.74, interactHeight: 0.86, handHoldScale: 0.15 };
  }

  // ---------------------------------------------------------------------------
  // 7. FARM TRACTOR (MÁY CÀY NÔNG NGHIỆP):
  //    GIANT lugged rear tractor wheels + smaller front wheels, open roll-cage cab
  //    with steering wheel & orange beacon, ribbed engine hood, vertical exhaust stack!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_tractor') {
    // GIANT lugged rear wheels + smaller front wheels
    for (const side of [-1, 1]) {
      const rearW = buildDetailedWheel3D(mats, 0.38, 0.22, { rimMat: mats.yellow, hubMat: mats.red, lugged: true });
      rearW.position.set(side * 0.46, 0.38, -0.34);
      bodyGroup.add(rearW);
      parts.wheels.push(rearW);

      const frontW = buildDetailedWheel3D(mats, 0.21, 0.14, { rimMat: mats.yellow, hubMat: mats.red, lugged: true });
      frontW.position.set(side * 0.38, 0.21, 0.48);
      bodyGroup.add(frontW);
      parts.wheels.push(frontW);

      // Curved mudguard fenders over rear tires
      addMesh(bodyGroup, new THREE.TorusGeometry(0.43, 0.05, 8, 16, Math.PI * 0.7), mats.primary, [side * 0.44, 0.4, -0.34], [0, Math.PI / 2, 0.4]);
    }

    // Engine block + sloped ribbed tractor hood + radiator grille
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.28, 0.96), mats.dark, [0, 0.34, 0.12]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.5, 0.38, 0.72), mats.primary, [0, 0.62, 0.34]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.26, 0.04), mats.dark, [0, 0.62, 0.705]);
    for (let i = -2; i <= 2; i++) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.018, 0.045), mats.chrome, [0, 0.62 + i * 0.05, 0.71]);
    }

    // Tall vertical exhaust smokestack with bent tip!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.048, 0.56, 10), mats.dark, [0.22, 0.98, 0.44]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.042, 0.16, 10), mats.dark, [0.22, 1.0, 0.44]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.036, 0.036, 0.14, 8), mats.dark, [0.24, 1.28, 0.4], [-0.55, 0, -0.25]);

    // Framed glass/roll-cage driver cab + roof + orange flashing beacon + seat
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.08, 0.66), mats.primary, [0, 1.24, -0.28]);
    for (const [px, pz] of [[-0.29, -0.56], [0.29, -0.56], [-0.29, -0.02], [0.29, -0.02]] as const) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.045, 0.56, 0.045), mats.dark, [px, 0.94, pz]);
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.44, 0.03), mats.glass, [0, 0.95, -0.01]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.24, 0.24), mats.dark, [0, 0.74, -0.34]);
    const beacon = addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), mats.emissiveWarm, [0, 1.33, -0.28]);
    parts.lights.push(beacon);

    // Side headlights on front hood brackets
    for (const side of [-1, 1]) {
      const hl = addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), mats.emissiveWarm, [side * 0.32, 0.56, 0.66], [Math.PI / 2, 0, 0]);
      parts.lights.push(hl);
    }

    return { seatHeight: 0.82, interactHeight: 0.88, handHoldScale: 0.18 };
  }

  // ---------------------------------------------------------------------------
  // 8. STEAM TRAIN LOCOMOTIVE (ĐẦU MÁY TÀU HỎA):
  //    Iconic front angled cowcatcher, cylindrical boiler w/ brass bands,
  //    steam dome, flared smokestack, big glowing headlamp, driver cab w/ windows,
  //    6 red spoked iron wheels connected by metallic driving rods!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_train') {
    for (const side of [-1, 1]) {
      for (const wz of [-0.62, -0.04, 0.54]) {
        const w = buildDetailedWheel3D(mats, 0.23, 0.1, { rimMat: mats.red, hubMat: mats.yellow });
        w.position.set(side * 0.44, 0.23, wz);
        bodyGroup.add(w);
        parts.wheels.push(w);
      }
      // Connecting metallic driving rod linking all 3 wheels!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.06, 1.24), mats.chrome, [side * 0.5, 0.23, -0.04]);
    }
    // Heavy steel locomotive chassis
    addMesh(bodyGroup, new THREE.BoxGeometry(0.86, 0.14, 1.88), mats.dark, [0, 0.3, -0.02]);

    // Iconic front triangular COWCATCHER (cản tàu hỏa)!
    addMesh(bodyGroup, new THREE.ConeGeometry(0.46, 0.38, 3), mats.red, [0, 0.22, 1.06], [Math.PI / 2, Math.PI, 0], [1.05, 1, 0.55]);

    // Cylindrical steam boiler with golden brass bands + steam dome + flared smokestack!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.35, 0.35, 1.18, 20), mats.dark, [0, 0.68, 0.28], [Math.PI / 2, 0, 0]);
    for (const bz of [-0.08, 0.28, 0.64]) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.355, 0.022, 8, 22), mats.yellow, [0, 0.68, bz]);
    }
    // Steam dome & brass bell
    addMesh(bodyGroup, new THREE.SphereGeometry(0.14, 14, 10), mats.yellow, [0, 1.03, 0.12]);
    // Iconic flared smokestack chimney + continuous rising locomotive steam puffs
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.085, 0.38, 14), mats.dark, [0, 1.16, 0.64]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.135, 0.025, 8, 16), mats.yellow, [0, 1.34, 0.64], [Math.PI / 2, 0, 0]);
    for (let s = 0; s < 5; s++) {
      const smokeMat = ctx.makeMat('#e2e8f0', { roughness: 0.92, transparent: true, opacity: 0.6 });
      const puff = addMesh(bodyGroup, new THREE.SphereGeometry(0.085 + (s % 2) * 0.025, 8, 6), smokeMat, [0, 1.42, 0.64]);
      puff.castShadow = false;
      puff.userData = {
        baseX: 0,
        baseY: 1.42,
        baseZ: 0.64,
        riseH: 0.75,
        driftR: 0.12,
        driftZ: -0.35,
        phase: s / 5,
        baseScale: 1.0,
        baseOpacity: 0.6,
      };
      parts.smokePlumes.push(puff);
    }
    // Big glowing front locomotive headlamp
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14), mats.yellow, [0, 0.72, 0.89], [Math.PI / 2, 0, 0]);
    const hl = addMesh(bodyGroup, new THREE.CylinderGeometry(0.095, 0.095, 0.1, 14), mats.emissiveWarm, [0, 0.72, 0.9], [Math.PI / 2, 0, 0]);
    parts.lights.push(hl);

    // Classic Engineer Cab with overhanging curved roof & framed windows
    addMesh(bodyGroup, new THREE.BoxGeometry(0.88, 0.84, 0.68), mats.primary, [0, 0.78, -0.6]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.98, 0.09, 0.82), mats.red, [0, 1.24, -0.6]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.32, 0.42), mats.glass, [side * 0.445, 0.94, -0.6]);
    }

    return { seatHeight: 0.76, interactHeight: 0.92, handHoldScale: 0.16 };
  }

  // ---------------------------------------------------------------------------
  // 9. MOTORBIKE (XE MÁY):
  //    Sculpted front fairing & mudguard, telescopic forks, handlebars w/ mirrors,
  //    curved fuel tank, visible engine block & chrome muffler exhaust, stepped seat!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_motorbike') {
    for (const wz of [0.5, -0.48]) {
      const w = buildDetailedWheel3D(mats, 0.24, 0.12, { rimMat: mats.chrome, hubMat: mats.dark });
      w.position.set(0, 0.24, wz);
      bodyGroup.add(w);
      parts.wheels.push(w);
    }
    // Engine block + twin chrome exhaust pipe
    addMesh(bodyGroup, new THREE.BoxGeometry(0.22, 0.24, 0.34), mats.metal, [0, 0.34, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.052, 0.62, 10), mats.chrome, [0.16, 0.28, -0.26], [Math.PI / 2 - 0.12, 0, 0]);
    // Sculpted fairing + teardrop fuel tank + rear tail fender
    addMesh(bodyGroup, new THREE.BoxGeometry(0.26, 0.28, 0.46), mats.primary, [0, 0.52, 0.22], [-0.25, 0, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 14, 10), mats.primary, [0, 0.62, 0.14], [0, 0, 0], [0.85, 0.78, 1.35]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.14, 0.56), mats.primary, [0, 0.56, -0.34], [0.14, 0, 0]);
    // Stepped black leather seat
    addMesh(bodyGroup, new THREE.BoxGeometry(0.25, 0.1, 0.52), mats.dark, [0, 0.66, -0.24]);
    // Twin telescopic front forks + front mudguard + windshield
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 0.6, 8), mats.chrome, [side * 0.09, 0.54, 0.42], [-0.34, 0, 0]);
    }
    addMesh(bodyGroup, new THREE.TorusGeometry(0.27, 0.035, 8, 14, Math.PI * 0.6), mats.primary, [0, 0.24, 0.5], [0, Math.PI / 2, 0.6]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.22, 0.03), mats.glass, [0, 0.88, 0.38], [-0.45, 0, 0]);
    // Handlebars + rubber grips + twin round mirrors + glowing headlight & taillight
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.58, 8), mats.chrome, [0, 0.8, 0.3], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.028, 0.12, 8), mats.dark, [side * 0.26, 0.8, 0.3], [0, 0, Math.PI / 2]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), mats.dark, [side * 0.2, 0.88, 0.3]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.042, 8, 8), mats.chrome, [side * 0.22, 0.95, 0.3], [0, 0, 0], [1.2, 0.9, 0.4]);
    }
    const hl = addMesh(bodyGroup, new THREE.SphereGeometry(0.08, 12, 10), mats.emissiveWarm, [0, 0.72, 0.48]);
    const tl = addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.06, 0.04), mats.emissiveRed, [0, 0.6, -0.63]);
    parts.lights.push(hl, tl);
    return { seatHeight: 0.68, interactHeight: 0.74, handHoldScale: 0.24 };
  }

  // ---------------------------------------------------------------------------
  // 10. CLASSIC BICYCLE (XE ĐẠP CỔ ĐIỂN):
  //     TRUE tubular diamond steel frame, thin spoked wheels, front wicker basket,
  //     swept handlebars w/ leather grips, leather saddle, chainring & pedals!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_bicycle') {
    for (const wz of [0.46, -0.46]) {
      const w = new THREE.Group();
      w.position.set(0, 0.27, wz);
      bodyGroup.add(w);
      // Thin bicycle tire torus + chrome rim + 8 wire spokes!
      addMesh(w, new THREE.TorusGeometry(0.25, 0.024, 8, 22), mats.dark, [0, 0, 0], [0, Math.PI / 2, 0]);
      addMesh(w, new THREE.TorusGeometry(0.225, 0.012, 6, 20), mats.chrome, [0, 0, 0], [0, Math.PI / 2, 0]);
      for (let i = 0; i < 4; i++) {
        addMesh(w, new THREE.CylinderGeometry(0.005, 0.005, 0.44, 5), mats.chrome, [0, 0, 0], [(i * Math.PI) / 4, 0, 0]);
      }
      parts.wheels.push(w);
    }

    // Classic diamond bicycle tubes!
    addCurvedTube(bodyGroup, [[0, 0.27, -0.46], [0, 0.3, -0.02], [0, 0.64, -0.14], [0, 0.27, -0.46]], 0.02, mats.primary, 12, 8);
    addCurvedTube(bodyGroup, [[0, 0.3, -0.02], [0, 0.64, 0.32], [0, 0.64, -0.14]], 0.02, mats.primary, 10, 8);
    // Front fork + swept cruiser handlebars + leather grips + front wicker basket!
    addCurvedTube(bodyGroup, [[0, 0.27, 0.46], [0, 0.78, 0.28]], 0.02, mats.chrome, 8, 8);
    addCurvedTube(bodyGroup, [[-0.24, 0.78, 0.2], [-0.14, 0.8, 0.28], [0.14, 0.8, 0.28], [0.24, 0.78, 0.2]], 0.016, mats.chrome, 12, 8);
    // Wicker front basket!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.26, 0.2, 0.2), mats.wood, [0, 0.66, 0.46]);
    // Leather saddle + chainring sprocket + pedals
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.06, 0.24), mats.wood, [0, 0.72, -0.16]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), mats.chrome, [0.04, 0.3, -0.02], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.025, 0.06), mats.dark, [0, 0.3, -0.02]);

    return { seatHeight: 0.74, interactHeight: 0.74, handHoldScale: 0.24 };
  }

  // ---------------------------------------------------------------------------
  // 11. WOODEN RIVER BOAT (THUYỀN GỖ SÔNG NƯỚC):
  //     Curved planked hull w/ wood-grain texture, pointed bow & stern, wooden
  //     bench seats, pair of wooden oars, mast + billowed white sail + red pennant!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_boat') {
    const hull = new THREE.Group();
    hull.position.y = 0.16;
    bodyGroup.add(hull);

    const plankTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = ctx.primaryHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3f2210';
      c.lineWidth = 4;
      for (let y = 16; y < h; y += 22) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
    });
    const plankMat = ctx.makeMat('#ffffff', { map: plankTex, roughness: 0.78 });

    // Sculpted tapered wooden hull (bow + midship + stern) + dark gunwale rim
    addMesh(hull, new THREE.BoxGeometry(0.76, 0.28, 1.24), plankMat, [0, 0, 0]);
    addMesh(hull, new THREE.ConeGeometry(0.46, 0.58, 4), plankMat, [0, 0.02, 0.9], [Math.PI / 2, Math.PI / 4, 0], [0.95, 1, 0.52]);
    addMesh(hull, new THREE.ConeGeometry(0.42, 0.42, 4), plankMat, [0, 0.02, -0.82], [-Math.PI / 2, Math.PI / 4, 0], [0.95, 1, 0.52]);
    // Hollow recessed deck + 3 wooden cross-bench seats
    addMesh(hull, new THREE.BoxGeometry(0.64, 0.05, 1.18), mats.secondary, [0, 0.06, 0]);
    for (const bz of [-0.36, 0, 0.36]) {
      addMesh(hull, new THREE.BoxGeometry(0.7, 0.045, 0.16), mats.wood, [0, 0.14, bz]);
    }
    // Pair of resting wooden oars!
    for (const side of [-1, 1]) {
      addMesh(hull, new THREE.CylinderGeometry(0.018, 0.018, 0.92, 8), mats.cream, [side * 0.42, 0.18, -0.05], [Math.PI / 2 + 0.1, side * 0.22, 0]);
      addMesh(hull, new THREE.BoxGeometry(0.09, 0.02, 0.24), mats.cream, [side * 0.52, 0.12, -0.52], [0.1, side * 0.22, 0]);
    }
    // Wooden mast + billowed cream canvas sail + waving red pennant flag!
    addMesh(hull, new THREE.CylinderGeometry(0.032, 0.04, 1.28, 10), mats.wood, [0, 0.72, 0.12]);
    addMesh(hull, new THREE.CylinderGeometry(0.022, 0.022, 0.82, 8), mats.wood, [0, 0.36, -0.22], [Math.PI / 2, 0, 0]);
    addMesh(hull, new THREE.SphereGeometry(0.56, 12, 10, 0, Math.PI * 0.55, 0.3, Math.PI * 0.55), mats.cream, [-0.14, 0.78, -0.16], [0, Math.PI * 0.2, 0], [0.42, 1.15, 0.95]);
    addMesh(hull, new THREE.ConeGeometry(0.06, 0.26, 4), mats.red, [0, 1.32, -0.02], [-Math.PI / 2, 0, 0]);

    return { seatHeight: 0.34, interactHeight: 0.56, handHoldScale: 0.22 };
  }

  // ---------------------------------------------------------------------------
  // 12. PASSENGER AIRPLANE (MÁY BAY CHỞ KHÁCH):
  //     Sleek tapered fuselage + cockpit windows + procedural cabin porthole stripe,
  //     swept-back wings w/ twin under-wing turbofan jet engines, vertical tail fin!
  // ---------------------------------------------------------------------------
  if (shape === 'vehicle_plane') {
    shadowMesh.scale.setScalar(1.4);
    const plane = new THREE.Group();
    plane.position.y = 0.84;
    bodyGroup.add(plane);

    const fuseTex = ctx.makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#f8fafc';
      c.fillRect(0, 0, w, h);
      // Airline stripe
      c.fillStyle = ctx.secondaryHex;
      c.fillRect(0, h * 0.58, w, 12);
      // Cabin porthole windows!
      c.fillStyle = '#1e3a8a';
      for (let x = 28; x < w - 24; x += 22) {
        c.beginPath();
        c.ellipse(x, h * 0.44, 6, 8, 0, 0, Math.PI * 2);
        c.fill();
      }
    });
    const fuseMat = ctx.makeMat('#ffffff', { map: fuseTex, roughness: 0.32, metalness: 0.18 });

    // Tapered fuselage + cockpit nose cone + dark cockpit windshield
    addMesh(plane, new THREE.CylinderGeometry(0.2, 0.2, 1.24, 18), fuseMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(plane, new THREE.SphereGeometry(0.2, 16, 12), mats.white, [0, 0, 0.62], [0, 0, 0], [1, 0.95, 1.55]);
    addMesh(plane, new THREE.ConeGeometry(0.2, 0.42, 16), mats.white, [0, 0.02, -0.82], [-Math.PI / 2, 0, 0]);
    addMesh(plane, new THREE.SphereGeometry(0.16, 12, 8), mats.dark, [0, 0.08, 0.68], [0, 0, 0], [1.05, 0.55, 1.25]);

    // Swept-back main wings with winglets + TWIN TURBOFAN JET ENGINES!
    for (const side of [-1, 1]) {
      addMesh(plane, new THREE.BoxGeometry(0.92, 0.04, 0.34), mats.white, [side * 0.52, -0.04, 0.04], [0, -side * 0.32, 0]);
      // Wingtip upturned winglet + navigation light
      addMesh(plane, new THREE.BoxGeometry(0.03, 0.14, 0.14), mats.secondary, [side * 0.95, 0.02, -0.1], [0, 0, -side * 0.25]);
      const nav = addMesh(plane, new THREE.SphereGeometry(0.032, 8, 8), side === -1 ? mats.emissiveRed : mats.emissiveBlue, [side * 0.96, -0.02, -0.08]);
      parts.lights.push(nav);
      // Under-wing jet engine nacelle + dark turbine intake
      addMesh(plane, new THREE.CylinderGeometry(0.095, 0.08, 0.32, 14), mats.metal, [side * 0.44, -0.14, 0.14], [Math.PI / 2, 0, 0]);
      addMesh(plane, new THREE.CylinderGeometry(0.072, 0.072, 0.04, 12), mats.dark, [side * 0.44, -0.14, 0.3], [Math.PI / 2, 0, 0]);
    }
    // Swept tail stabilizer & vertical tail fin
    addMesh(plane, new THREE.BoxGeometry(0.68, 0.035, 0.2), mats.white, [0, 0.04, -0.82]);
    addMesh(plane, new THREE.BoxGeometry(0.045, 0.42, 0.3), mats.secondary, [0, 0.24, -0.82], [-0.32, 0, 0]);

    return { interactHeight: 0.84, handHoldScale: 0.22 };
  }

  // ---------------------------------------------------------------------------
  // 13. SCI-FI HOVERCRAFT (TÀU BAY SCI-FI):
  //     Sleek futuristic speeder fuselage, iridescent bubble cockpit canopy,
  //     twin side thruster nacelles with glowing cyan plasma rings & rear jets!
  // ---------------------------------------------------------------------------
  const hover = new THREE.Group();
  hover.position.y = 0.58;
  bodyGroup.add(hover);

  addMesh(hover, new THREE.SphereGeometry(0.46, 18, 14), mats.primary, [0, 0, 0], [0, 0, 0], [1.18, 0.38, 1.95]);
  addMesh(hover, new THREE.TorusGeometry(0.54, 0.032, 8, 28), mats.emissiveBlue, [0, 0, 0], [Math.PI / 2, 0, 0], [1.02, 1.68, 1]);
  // Translucent cockpit canopy + glowing inner console
  addMesh(hover, new THREE.SphereGeometry(0.32, 16, 12), mats.glass, [0, 0.16, 0.14], [0, 0, 0], [0.95, 0.68, 1.35]);
  addMesh(hover, new THREE.BoxGeometry(0.24, 0.06, 0.12), mats.emissiveBlue, [0, 0.16, 0.36]);
  // Twin side plasma thruster pods + antigravity bottom ring
  for (const side of [-1, 1]) {
    addMesh(hover, new THREE.BoxGeometry(0.32, 0.05, 0.26), mats.metal, [side * 0.56, -0.02, -0.22]);
    addMesh(hover, new THREE.CylinderGeometry(0.11, 0.13, 0.58, 14), mats.chrome, [side * 0.72, 0, -0.24], [Math.PI / 2, 0, 0]);
    const jet = addMesh(hover, new THREE.CylinderGeometry(0.095, 0.05, 0.14, 12), mats.emissiveBlue, [side * 0.72, 0, -0.58], [Math.PI / 2, 0, 0]);
    parts.lights.push(jet);
  }
  const antiGrav = addMesh(hover, new THREE.TorusGeometry(0.38, 0.045, 8, 24), mats.emissiveBlue, [0, -0.18, 0], [Math.PI / 2, 0, 0]);
  parts.lights.push(antiGrav);

  return { seatHeight: 0.64, interactHeight: 0.7, handHoldScale: 0.22 };
}
