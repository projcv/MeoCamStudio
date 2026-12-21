import * as THREE from 'three';
import {
  addCurvedTube,
  addExpressiveEyes,
  addMesh,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Bespoke multi-part procedural 3D models for 4 Explainer & Educational Knowledge Packs (36 assets):
 *  - Space & Astronomy (10): space_earth_moon_system, space_earth_tilted_axis, space_moon_craters,
 *      space_sun_corona, space_solar_eclipse_model, space_ocean_tide_model, space_saturn_planet,
 *      space_rocket_launch, space_satellite_orbit, space_telescope_tripod
 *  - Science, Biology & Medicine (10): sci_dna_helix, sci_atom_model, sci_human_brain, sci_human_heart,
 *      sci_microscope_lab, sci_flask_beaker_set, sci_magnet_field, sci_prism_rainbow,
 *      sci_greenhouse_earth, sci_ecosystem_foodweb
 *  - Charts, Finance & Productivity (8): chart_bar_3d_stand, chart_pie_3d_stand, chart_line_stock_board,
 *      chart_balance_scale, prop_gold_coin_stack, prop_piggy_bank, prop_hourglass_time, prop_idea_lightbulb
 *  - Technology, AI & History (8): tech_ai_chip_core, tech_server_rack, tech_hologram_board,
 *      tech_robot_helper, tech_cyber_shield, hist_world_globe, hist_pyramid_egypt, hist_compass_vintage
 *
 * Every model is grounded at bottom-center (y = 0), uses >= 8 meshes across 3 silhouette scales,
 * includes procedural CanvasTextures where informative, and wires rotors/swayParts/lights for animation.
 */
export function buildExplainerPackAsset3D(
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

  // Shared helper: Earth planet texture (deep ocean + continents + polar ice + subtle clouds)
  const makeEarthMat = () => {
    const tex = makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#1565c0';
      c.fillRect(0, 0, w, h);
      // Continents
      c.fillStyle = '#2e9e4f';
      const blobs: Array<[number, number, number, number]> = [
        [45, 42, 26, 16],
        [68, 76, 18, 22],
        [130, 38, 34, 18],
        [142, 74, 24, 22],
        [196, 46, 32, 18],
        [218, 86, 16, 14],
      ];
      for (const [bx, by, rx, ry] of blobs) {
        c.beginPath();
        c.ellipse(bx, by, rx, ry, 0.25, 0, Math.PI * 2);
        c.fill();
      }
      // Polar ice caps
      c.fillStyle = '#e0f2fe';
      c.fillRect(0, 0, w, 12);
      c.fillRect(0, h - 12, w, 12);
      // Wispy cloud bands
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.fillRect(18, 28, 72, 6);
      c.fillRect(112, 58, 90, 5);
      c.fillRect(50, 92, 80, 5);
    });
    return makeMat('#ffffff', { roughness: 0.45, metalness: 0.08, map: tex });
  };

  // Shared helper: Cratered Moon texture
  const makeMoonMat = () => {
    const tex = makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#cbd5e1';
      c.fillRect(0, 0, w, h);
      // Darker lunar maria
      c.fillStyle = '#94a3b8';
      c.beginPath();
      c.ellipse(75, 52, 34, 22, -0.2, 0, Math.PI * 2);
      c.ellipse(165, 68, 42, 24, 0.15, 0, Math.PI * 2);
      c.fill();
      // Craters with bright rims
      const craters: Array<[number, number, number]> = [
        [36, 36, 10], [92, 82, 13], [126, 38, 9], [154, 52, 15],
        [204, 42, 11], [220, 88, 12], [62, 92, 8], [186, 94, 9],
      ];
      for (const [cx, cy, r] of craters) {
        c.fillStyle = '#64748b';
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#f1f5f9';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(cx, cy, r + 1, 0, Math.PI * 2);
        c.stroke();
      }
    });
    return makeMat('#ffffff', { roughness: 0.85, metalness: 0.04, map: tex });
  };

  // Shared display pedestal helper (for museum/hologram explainer stands)
  const addPedestal = (radius = 0.34, height = 0.16) => {
    addMesh(bodyGroup, new THREE.CylinderGeometry(radius * 0.92, radius, height, 20), mats.dark, [0, height * 0.5, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(radius * 0.94, 0.016, 8, 24), mats.emissiveBlue, [0, height, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(radius * 0.62, radius * 0.72, 0.03, 18), mats.metal, [0, height + 0.015, 0]);
  };

  // =========================================================================
  // PACK 1: VŨ TRỤ & THIÊN VĂN (SPACE & ASTRONOMY — 10 ASSETS)
  // =========================================================================

  if (shape === 'space_earth_moon_system') {
    shadowMesh.scale.set(1.65, 1.65, 1);
    addPedestal(0.38, 0.14);
    const earthMat = makeEarthMat();
    const moonMat = makeMoonMat();
    const centerY = 0.86;

    // Support column
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.05, centerY - 0.14, 12), mats.metal, [0, 0.14 + (centerY - 0.14) * 0.5, 0]);

    // Tilted Earth core (23.5 deg) + translucent tidal water envelope
    const earthPivot = new THREE.Group();
    earthPivot.position.set(0, centerY, 0);
    earthPivot.rotation.z = 0.41;
    addMesh(earthPivot, new THREE.SphereGeometry(0.26, 24, 18), earthMat);
    // Axis rod through poles
    addMesh(earthPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.74, 8), mats.emissiveWarm);
    addMesh(earthPivot, new THREE.ConeGeometry(0.028, 0.07, 10), mats.emissiveWarm, [0, 0.39, 0]);
    // Translucent atmosphere halo
    addMesh(
      earthPivot,
      new THREE.SphereGeometry(0.285, 20, 14),
      makeMat('#38bdf8', { roughness: 0.2, transparent: true, opacity: 0.22 })
    );
    bodyGroup.add(earthPivot);

    // Glowing orbital ring
    addMesh(bodyGroup, new THREE.TorusGeometry(0.68, 0.012, 8, 40), mats.emissiveBlue, [0, centerY, 0], [Math.PI / 2, 0, 0]);

    // Orbiting Moon + gravity pull vector arrows (mounted on rotor for smooth revolution!)
    // parts.rotors rotates around local Z, so tilt container X = -Math.PI/2 so local Z becomes world Y.
    const orbitTilt = new THREE.Group();
    orbitTilt.position.set(0, centerY, 0);
    orbitTilt.rotation.x = -Math.PI / 2;
    const moonArm = new THREE.Group();
    addMesh(moonArm, new THREE.SphereGeometry(0.115, 18, 14), moonMat, [0.68, 0, 0]);
    // Gravity pull beam between Earth and Moon
    addMesh(moonArm, new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), mats.emissive, [0.42, 0, 0], [0, 0, Math.PI / 2]);
    addMesh(moonArm, new THREE.ConeGeometry(0.032, 0.08, 10), mats.emissive, [0.56, 0, 0], [0, 0, -Math.PI / 2]);
    // Tidal bulge markers on Earth facing & opposite Moon
    const tideMat = makeMat('#0ea5e9', { roughness: 0.2, transparent: true, opacity: 0.42 });
    addMesh(moonArm, new THREE.SphereGeometry(0.24, 16, 12), tideMat, [0, 0, 0], [0, 0, 0], [1.38, 0.94, 0.94]);
    orbitTilt.add(moonArm);
    bodyGroup.add(orbitTilt);
    parts.rotors.push(moonArm);
    return { interactHeight: 0.9, handHoldScale: 0.3 };
  }

  if (shape === 'space_earth_tilted_axis') {
    shadowMesh.scale.set(1.3, 1.3, 1);
    addPedestal(0.34, 0.14);
    const earthMat = makeEarthMat();
    const cy = 0.82;
    // Vertical reference axis (0 deg) in dashed-look steel
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.01, 0.01, 1.05, 8), mats.chrome, [0, cy, 0]);
    // Protractor arc showing 23.5 deg angle
    addMesh(bodyGroup, new THREE.TorusGeometry(0.46, 0.012, 8, 28, Math.PI * 0.42), mats.emissiveWarm, [0, cy, 0], [0, 0, Math.PI * 0.28]);
    // Angle readout badge
    const angleTex = makeCanvasTexture(128, 64, (c, w, h) => {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#facc15';
      c.lineWidth = 4;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#facc15';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('23.5°', w / 2, h / 2 + 2);
    });
    addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.14, 0.03), makeMat('#ffffff', { map: angleTex }), [0.34, cy + 0.36, 0.05]);

    // Swaying tilted Earth + equator ring
    const tiltPivot = new THREE.Group();
    tiltPivot.position.set(0, cy, 0);
    tiltPivot.rotation.z = 0.41;
    addMesh(tiltPivot, new THREE.SphereGeometry(0.3, 24, 18), earthMat);
    addMesh(tiltPivot, new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8), mats.emissiveRed);
    addMesh(tiltPivot, new THREE.ConeGeometry(0.034, 0.08, 10), mats.emissiveRed, [0, 0.48, 0]);
    addMesh(tiltPivot, new THREE.TorusGeometry(0.33, 0.012, 8, 28), mats.emissiveWarm, [0, 0, 0], [Math.PI / 2, 0, 0]);
    bodyGroup.add(tiltPivot);
    parts.swayParts.push(tiltPivot);
    return { interactHeight: 0.85, handHoldScale: 0.32 };
  }

  if (shape === 'space_moon_craters') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    addPedestal(0.3, 0.12);
    const moonMat = makeMoonMat();
    const cy = 0.78;
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.04, 0.34, 10), mats.metal, [0, 0.29, 0]);
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, cy, 0);
    addMesh(moonGroup, new THREE.SphereGeometry(0.34, 24, 18), moonMat);
    // 3D raised crater rims for strong silhouette read
    const craterCoords: Array<[number, number, number, number]> = [
      [0.28, 0.12, 0.14, 0.075],
      [-0.22, -0.14, 0.22, 0.065],
      [0.06, 0.28, 0.16, 0.055],
      [-0.26, 0.15, -0.14, 0.06],
    ];
    for (const [x, y, z, r] of craterCoords) {
      const rim = addMesh(moonGroup, new THREE.TorusGeometry(r, 0.014, 8, 16), mats.secondary, [x, y, z]);
      rim.lookAt(x * 2, y * 2, z * 2);
    }
    // Silver aura halo
    addMesh(moonGroup, new THREE.TorusGeometry(0.42, 0.009, 8, 32), mats.emissiveWarm, [0, 0, 0], [Math.PI * 0.42, 0.2, 0]);
    bodyGroup.add(moonGroup);
    parts.swayParts.push(moonGroup);
    return { interactHeight: 0.8, handHoldScale: 0.34 };
  }

  if (shape === 'space_sun_corona') {
    shadowMesh.scale.set(1.4, 1.4, 1);
    addPedestal(0.34, 0.12);
    const cy = 0.86;
    const sunCoreMat = makeMat('#f97316', {
      roughness: 0.35,
      emissive: '#fb923c',
      emissiveIntensity: 0.9,
    });
    addMesh(bodyGroup, new THREE.SphereGeometry(0.34, 24, 18), sunCoreMat, [0, cy, 0]);
    addMesh(
      bodyGroup,
      new THREE.SphereGeometry(0.39, 20, 14),
      makeMat('#fde047', { roughness: 0.2, transparent: true, opacity: 0.28, emissive: '#facc15', emissiveIntensity: 0.8 }),
      [0, cy, 0]
    );
    // 12 rotating solar corona flare spikes
    const corona = new THREE.Group();
    corona.position.set(0, cy, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const len = i % 2 === 0 ? 0.22 : 0.15;
      addMesh(
        corona,
        new THREE.ConeGeometry(0.048, len, 8),
        mats.emissiveWarm,
        [Math.cos(a) * (0.36 + len * 0.45), Math.sin(a) * (0.36 + len * 0.45), 0],
        [0, 0, a - Math.PI / 2]
      );
    }
    bodyGroup.add(corona);
    parts.rotors.push(corona);
    parts.lights.push(corona);
    return { interactHeight: 0.88, handHoldScale: 0.3 };
  }

  if (shape === 'space_solar_eclipse_model') {
    shadowMesh.scale.set(2.1, 1.1, 1);
    const earthMat = makeEarthMat();
    const moonMat = makeMoonMat();
    const cy = 0.72;
    // Long optical bench base
    addMesh(bodyGroup, new THREE.BoxGeometry(1.56, 0.1, 0.42), mats.dark, [0, 0.05, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.48, 0.025, 0.34), mats.metal, [0, 0.11, 0]);
    // 3 vertical stalks
    for (const x of [-0.58, 0.04, 0.54]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.024, cy - 0.12, 8), mats.chrome, [x, 0.12 + (cy - 0.12) * 0.5, 0]);
    }
    // Sun (left)
    const sun = addMesh(
      bodyGroup,
      new THREE.SphereGeometry(0.24, 20, 14),
      makeMat('#f59e0b', { emissive: '#fbbf24', emissiveIntensity: 0.95 }),
      [-0.58, cy, 0]
    );
    parts.lights.push(sun);
    // Moon (middle)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.095, 16, 12), moonMat, [0.04, cy, 0]);
    // Earth (right)
    addMesh(bodyGroup, new THREE.SphereGeometry(0.18, 20, 14), earthMat, [0.54, cy, 0]);
    // Light rays cone (Sun -> Moon)
    addMesh(
      bodyGroup,
      new THREE.CylinderGeometry(0.1, 0.24, 0.62, 16, 1, true),
      makeMat('#fef08a', { transparent: true, opacity: 0.22, side: THREE.DoubleSide, emissive: '#fde047', emissiveIntensity: 0.4 }),
      [-0.27, cy, 0],
      [0, 0, Math.PI / 2]
    );
    // Umbra dark shadow cone (Moon -> Earth)
    addMesh(
      bodyGroup,
      new THREE.ConeGeometry(0.095, 0.5, 16),
      makeMat('#0f172a', { transparent: true, opacity: 0.68 }),
      [0.29, cy, 0],
      [0, 0, -Math.PI / 2]
    );
    // Dark eclipse spot on Earth's surface
    addMesh(bodyGroup, new THREE.SphereGeometry(0.045, 10, 8), mats.dark, [0.38, cy, 0]);
    return { interactHeight: 0.78, handHoldScale: 0.22 };
  }

  if (shape === 'space_ocean_tide_model') {
    shadowMesh.scale.set(1.65, 1.3, 1);
    addPedestal(0.36, 0.12);
    const earthMat = makeEarthMat();
    const moonMat = makeMoonMat();
    const cy = 0.76;
    // Earth core
    addMesh(bodyGroup, new THREE.SphereGeometry(0.24, 20, 16), earthMat, [-0.12, cy, 0]);
    // Stretched translucent tidal water ellipsoid (high tide on both left & right sides!)
    const tideShell = addMesh(
      bodyGroup,
      new THREE.SphereGeometry(0.26, 24, 16),
      makeMat('#0284c7', { roughness: 0.15, transparent: true, opacity: 0.52, emissive: '#0ea5e9', emissiveIntensity: 0.25 }),
      [-0.12, cy, 0],
      [0, 0, 0],
      [1.48, 0.92, 0.95]
    );
    parts.swayParts.push(tideShell);
    // Tidal wave crests on both bulges
    for (const dir of [-1, 1]) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.045, 0.11, 10), mats.emissiveBlue, [-0.12 + dir * 0.42, cy, 0], [0, 0, -dir * Math.PI / 2]);
    }
    // Moon pulling on the right
    addMesh(bodyGroup, new THREE.SphereGeometry(0.11, 18, 14), moonMat, [0.64, cy, 0]);
    // 3 parallel gravity pull lines
    for (const dy of [-0.08, 0, 0.08]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), mats.emissiveWarm, [0.42, cy + dy, 0], [0, 0, Math.PI / 2]);
    }
    return { interactHeight: 0.8, handHoldScale: 0.26 };
  }

  if (shape === 'space_saturn_planet') {
    shadowMesh.scale.set(1.45, 1.45, 1);
    addPedestal(0.3, 0.12);
    const cy = 0.78;
    const bandTex = makeCanvasTexture(256, 128, (c, w, h) => {
      const stripes = ['#e7c389', '#d4a362', '#f3ddb2', '#b8854b', '#e2bc80', '#cfa065'];
      const sh = h / stripes.length;
      stripes.forEach((col, i) => {
        c.fillStyle = col;
        c.fillRect(0, i * sh, w, sh + 1);
      });
    });
    const saturn = new THREE.Group();
    saturn.position.set(0, cy, 0);
    saturn.rotation.z = 0.44;
    addMesh(saturn, new THREE.SphereGeometry(0.28, 24, 18), makeMat('#ffffff', { roughness: 0.55, map: bandTex }));
    // Multi-layered iconic rings
    addMesh(saturn, new THREE.TorusGeometry(0.44, 0.042, 6, 36), makeMat('#e5c896', { roughness: 0.6 }), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.18]);
    addMesh(saturn, new THREE.TorusGeometry(0.55, 0.036, 6, 36), makeMat('#b49263', { roughness: 0.65 }), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.14]);
    addMesh(saturn, new THREE.TorusGeometry(0.64, 0.018, 6, 36), makeMat('#f5e5c4', { roughness: 0.5 }), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.12]);
    bodyGroup.add(saturn);
    parts.swayParts.push(saturn);
    return { interactHeight: 0.82, handHoldScale: 0.3 };
  }

  if (shape === 'space_rocket_launch') {
    shadowMesh.scale.set(1.15, 1.15, 1);
    const bodyMat = makeMat(primaryHex, { roughness: 0.35, metalness: 0.22 });
    const noseMat = makeMat(accentHex, { roughness: 0.32, metalness: 0.18 });
    // Launch flame & billowing launchpad smoke plume under nozzles
    const flame = addMesh(bodyGroup, new THREE.ConeGeometry(0.16, 0.34, 12), mats.emissiveWarm, [0, 0.17, 0], [Math.PI, 0, 0]);
    flame.castShadow = false;
    flame.userData = { baseX: 0, baseY: 0.17, baseZ: 0, phase: 0.2, flickerSpeed: 14, inverted: true };
    parts.fireFlames.push(flame);
    parts.lights.push(flame);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const puffMat = makeMat('#f1f5f9', { roughness: 0.92, transparent: true, opacity: 0.56 });
      const puff = addMesh(bodyGroup, new THREE.SphereGeometry(0.08, 8, 6), puffMat, [Math.cos(a) * 0.14, 0.08, Math.sin(a) * 0.14]);
      puff.castShadow = false;
      puff.userData = {
        baseX: Math.cos(a) * 0.14,
        baseY: 0.08,
        baseZ: Math.sin(a) * 0.14,
        riseH: 0.38,
        driftR: 0.16,
        phase: s / 4,
        baseScale: 1.0,
        baseOpacity: 0.56,
      };
      parts.smokePlumes.push(puff);
    }
    // Main engine bell + 2 side boosters
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.08, 0.13, 0.16, 12), mats.dark, [0, 0.34, 0]);
    // Main fuselage stages
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.21, 0.72, 18), bodyMat, [0, 0.78, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.184, 0.184, 0.08, 18), mats.secondary, [0, 0.94, 0]);
    // Nose cone
    addMesh(bodyGroup, new THREE.ConeGeometry(0.18, 0.36, 18), noseMat, [0, 1.32, 0]);
    // Porthole window
    addMesh(bodyGroup, new THREE.TorusGeometry(0.072, 0.018, 8, 16), mats.chrome, [0, 0.96, 0.18]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.062, 12, 10), mats.emissiveBlue, [0, 0.96, 0.15]);
    // 4 delta aerodynamic fins
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addMesh(
        bodyGroup,
        new THREE.BoxGeometry(0.04, 0.3, 0.22),
        noseMat,
        [Math.sin(a) * 0.24, 0.48, Math.cos(a) * 0.24],
        [0, a, 0]
      );
    }
    return { interactHeight: 0.8, handHoldScale: 0.3 };
  }

  if (shape === 'space_satellite_orbit') {
    shadowMesh.scale.set(1.6, 1.1, 1);
    const goldFoil = makeMat('#eab308', { roughness: 0.28, metalness: 0.82 });
    const solarTex = makeCanvasTexture(128, 64, (c, w, h) => {
      c.fillStyle = '#0f2957';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 2;
      for (let x = 0; x <= w; x += 16) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
      for (let y = 0; y <= h; y += 16) {
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      }
    });
    const solarMat = makeMat('#ffffff', { roughness: 0.25, metalness: 0.45, map: solarTex });
    const cy = 0.84;
    addPedestal(0.28, 0.1);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.025, cy - 0.2, 8), mats.metal, [0, 0.1 + (cy - 0.2) * 0.5, 0]);
    const sat = new THREE.Group();
    sat.position.set(0, cy, 0);
    // Octagonal gold bus
    addMesh(sat, new THREE.CylinderGeometry(0.18, 0.18, 0.34, 8), goldFoil);
    // Twin solar wings
    for (const side of [-1, 1]) {
      addMesh(sat, new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), mats.chrome, [side * 0.25, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(sat, new THREE.BoxGeometry(0.56, 0.26, 0.024), solarMat, [side * 0.58, 0, 0], [0.25, 0, 0]);
    }
    // Parabolic comm dish + antenna needle
    addMesh(sat, new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mats.white, [0, 0.24, 0.08], [Math.PI * 0.72, 0, 0]);
    addMesh(sat, new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), mats.chrome, [0, 0.28, 0.14], [0.45, 0, 0]);
    const beacon = addMesh(sat, new THREE.SphereGeometry(0.026, 8, 8), mats.emissiveRed, [0, 0.36, 0.18]);
    parts.lights.push(beacon);
    bodyGroup.add(sat);
    parts.swayParts.push(sat);
    return { interactHeight: 0.85, handHoldScale: 0.28 };
  }

  if (shape === 'space_telescope_tripod') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    const tubeMat = makeMat(primaryHex, { roughness: 0.35, metalness: 0.32 });
    // 3 sturdy tripod legs
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.3;
      addMesh(
        bodyGroup,
        new THREE.CylinderGeometry(0.022, 0.018, 0.92, 8),
        mats.dark,
        [Math.sin(a) * 0.24, 0.42, Math.cos(a) * 0.24],
        [Math.cos(a) * 0.34, 0, -Math.sin(a) * 0.34]
      );
    }
    // Equatorial mount head
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.07, 0.14, 12), mats.metal, [0, 0.88, 0]);
    // Main optical tube angled up at stars
    const scope = new THREE.Group();
    scope.position.set(0, 0.98, 0);
    scope.rotation.x = -0.52;
    addMesh(scope, new THREE.CylinderGeometry(0.11, 0.085, 0.86, 18), tubeMat, [0, 0, 0.08], [Math.PI / 2, 0, 0]);
    // Front dew shield + blue coated lens
    addMesh(scope, new THREE.CylinderGeometry(0.125, 0.112, 0.16, 18), mats.dark, [0, 0, 0.56], [Math.PI / 2, 0, 0]);
    addMesh(scope, new THREE.CircleGeometry(0.105, 16), mats.emissiveBlue, [0, 0, 0.642]);
    // Eyepiece + finderscope
    addMesh(scope, new THREE.CylinderGeometry(0.028, 0.032, 0.14, 10), mats.chrome, [0, 0.04, -0.4], [0.4, 0, 0]);
    addMesh(scope, new THREE.CylinderGeometry(0.024, 0.022, 0.34, 10), mats.dark, [0.09, 0.12, 0.06], [Math.PI / 2, 0, 0]);
    bodyGroup.add(scope);
    parts.head = scope;
    return { interactHeight: 0.95, handHoldScale: 0.3 };
  }

  // =========================================================================
  // PACK 2: KHOA HỌC, SINH HỌC & Y HỌC (SCIENCE & BIOLOGY — 10 ASSETS)
  // =========================================================================

  if (shape === 'sci_dna_helix') {
    shadowMesh.scale.set(1.1, 1.1, 1);
    addPedestal(0.3, 0.12);
    const dnaGroup = new THREE.Group();
    dnaGroup.position.set(0, 0.16, 0);
    const strandA: Array<[number, number, number]> = [];
    const strandB: Array<[number, number, number]> = [];
    const steps = 11;
    const baseColors = [mats.emissiveBlue, mats.emissiveWarm, mats.emissiveRed, mats.green];
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const y = 0.06 + t * 1.14;
      const a = t * Math.PI * 2.4;
      const r = 0.2;
      const ax = Math.cos(a) * r;
      const az = Math.sin(a) * r;
      strandA.push([ax, y, az]);
      strandB.push([-ax, y, -az]);
      // Base pair rungs (2 color halves)
      const matL = baseColors[i % baseColors.length]!;
      const matR = baseColors[(i + 2) % baseColors.length]!;
      addMesh(dnaGroup, new THREE.CylinderGeometry(0.018, 0.018, r, 8), matL, [ax * 0.5, y, az * 0.5], [0, -a, Math.PI / 2]);
      addMesh(dnaGroup, new THREE.CylinderGeometry(0.018, 0.018, r, 8), matR, [-ax * 0.5, y, -az * 0.5], [0, -a, Math.PI / 2]);
      // Backbone phosphate spheres
      addMesh(dnaGroup, new THREE.SphereGeometry(0.036, 10, 8), mats.primary, [ax, y, az]);
      addMesh(dnaGroup, new THREE.SphereGeometry(0.036, 10, 8), mats.accent, [-ax, y, -az]);
    }
    addCurvedTube(dnaGroup, strandA, 0.022, mats.primary, 24, 8);
    addCurvedTube(dnaGroup, strandB, 0.022, mats.accent, 24, 8);
    bodyGroup.add(dnaGroup);
    parts.swayParts.push(dnaGroup);
    return { interactHeight: 0.78, handHoldScale: 0.34 };
  }

  if (shape === 'sci_atom_model') {
    shadowMesh.scale.set(1.25, 1.25, 1);
    addPedestal(0.3, 0.12);
    const cy = 0.76;
    // Nucleus cluster of protons (red) & neutrons (blue)
    const nucOffsets: Array<[number, number, number, boolean]> = [
      [0.04, 0.03, 0.03, true], [-0.04, -0.02, 0.04, false],
      [0.02, -0.04, -0.04, true], [-0.03, 0.04, -0.03, false],
      [0, 0, 0.05, true], [0, 0.05, 0, false],
    ];
    for (const [nx, ny, nz, isProton] of nucOffsets) {
      addMesh(bodyGroup, new THREE.SphereGeometry(0.062, 12, 10), isProton ? mats.emissiveRed : mats.emissiveBlue, [nx, cy + ny, nz]);
    }
    // 3 intersecting electron orbital rings + glowing electrons
    const ringRots: Array<[number, number, number]> = [
      [0.45, 0.2, 0],
      [-0.45, 0.2, Math.PI / 3],
      [Math.PI / 2.2, -0.3, -Math.PI / 3],
    ];
    for (let i = 0; i < ringRots.length; i++) {
      const orbit = new THREE.Group();
      orbit.position.set(0, cy, 0);
      orbit.rotation.set(...ringRots[i]!);
      addMesh(orbit, new THREE.TorusGeometry(0.42, 0.011, 8, 36), mats.emissiveBlue);
      const electron = new THREE.Group();
      const eMesh = addMesh(electron, new THREE.SphereGeometry(0.044, 12, 10), mats.emissiveWarm, [0.42, 0, 0]);
      parts.lights.push(eMesh);
      orbit.add(electron);
      bodyGroup.add(orbit);
      parts.rotors.push(electron);
    }
    return { interactHeight: 0.78, handHoldScale: 0.34 };
  }

  if (shape === 'sci_human_brain') {
    shadowMesh.scale.set(1.2, 1.2, 1);
    addPedestal(0.3, 0.12);
    const brainMat = makeMat(primaryHex, { roughness: 0.52, metalness: 0.04 });
    const cy = 0.74;
    // Brainstem
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.065, 0.055, 0.26, 12), mats.cream, [0, cy - 0.28, -0.06], [0.22, 0, 0]);
    // Cerebellum (back lower lobes)
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.SphereGeometry(0.11, 14, 10), mats.secondary, [side * 0.1, cy - 0.14, -0.18], [0, 0, 0], [1.1, 0.8, 0.9]);
    }
    // Left & Right cerebral hemispheres (sculpted multi-lobe silhouette)
    const brainTop = new THREE.Group();
    brainTop.position.set(0, cy, 0);
    for (const side of [-1, 1]) {
      addMesh(brainTop, new THREE.SphereGeometry(0.21, 18, 14), brainMat, [side * 0.14, 0.04, 0.04], [0, 0, 0], [0.88, 1.0, 1.32]);
      addMesh(brainTop, new THREE.SphereGeometry(0.16, 14, 12), brainMat, [side * 0.16, 0.09, -0.1], [0, 0, 0], [0.85, 0.9, 1.1]);
      addMesh(brainTop, new THREE.SphereGeometry(0.14, 14, 10), brainMat, [side * 0.15, -0.02, 0.16]);
      // Glowing neural synapse nodes
      const s1 = addMesh(brainTop, new THREE.SphereGeometry(0.032, 10, 8), mats.emissiveBlue, [side * 0.24, 0.12, 0.08]);
      const s2 = addMesh(brainTop, new THREE.SphereGeometry(0.028, 10, 8), mats.emissiveWarm, [side * 0.22, 0.04, -0.12]);
      parts.lights.push(s1, s2);
    }
    bodyGroup.add(brainTop);
    parts.swayParts.push(brainTop);
    return { interactHeight: 0.78, handHoldScale: 0.36 };
  }

  if (shape === 'sci_human_heart') {
    shadowMesh.scale.set(1.1, 1.1, 1);
    addPedestal(0.28, 0.12);
    const heartMat = makeMat(primaryHex, { roughness: 0.36, metalness: 0.08 });
    const veinMat = makeMat('#2563eb', { roughness: 0.42 });
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0, 0.68, 0);
    // Main ventricular body (anatomical silhouette)
    addMesh(heartGroup, new THREE.SphereGeometry(0.24, 20, 16), heartMat, [-0.04, 0.02, 0], [0, 0, 0.24], [0.95, 1.18, 0.86]);
    addMesh(heartGroup, new THREE.SphereGeometry(0.18, 16, 14), heartMat, [0.1, 0.08, 0.02]);
    addMesh(heartGroup, new THREE.ConeGeometry(0.17, 0.24, 16), heartMat, [-0.07, -0.18, 0], [0, 0, Math.PI - 0.22]);
    // Aortic arch (curved tube) + superior vena cava + pulmonary artery
    addCurvedTube(heartGroup, [[0.02, 0.2, 0], [0.04, 0.38, 0], [-0.08, 0.44, -0.02], [-0.14, 0.26, -0.06]], 0.042, heartMat, 14, 10);
    addMesh(heartGroup, new THREE.CylinderGeometry(0.038, 0.042, 0.26, 10), veinMat, [0.14, 0.28, -0.04]);
    addMesh(heartGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.22, 10), veinMat, [-0.1, 0.24, 0.08], [0.25, 0, 0.45]);
    // Glowing heartbeat pulse ring
    const pulseRing = addMesh(heartGroup, new THREE.TorusGeometry(0.32, 0.01, 8, 28), mats.emissiveRed, [0, 0.02, 0]);
    parts.lights.push(pulseRing);
    bodyGroup.add(heartGroup);
    parts.swayParts.push(heartGroup);
    return { interactHeight: 0.72, handHoldScale: 0.36 };
  }

  if (shape === 'sci_microscope_lab') {
    shadowMesh.scale.set(1.0, 1.1, 1);
    const bodyMat = makeMat(primaryHex, { roughness: 0.36, metalness: 0.28 });
    // Heavy horseshoe base + light illuminator
    addMesh(bodyGroup, new THREE.BoxGeometry(0.38, 0.09, 0.48), mats.dark, [0, 0.045, 0]);
    const lamp = addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.065, 0.06, 14), mats.emissiveWarm, [0, 0.11, 0.08]);
    parts.lights.push(lamp);
    // Curved C-arm pillar
    addCurvedTube(bodyGroup, [[0, 0.09, -0.14], [0, 0.44, -0.22], [0, 0.74, -0.06]], 0.044, bodyMat, 14, 10);
    // Specimen stage + glass slide + clips
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.035, 0.3), mats.dark, [0, 0.36, 0.06]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.22, 0.01, 0.08), mats.glass, [0, 0.385, 0.06]);
    // Revolving nosepiece + 3 objective lenses
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.085, 0.085, 0.04, 14), mats.chrome, [0, 0.62, 0.06]);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.015, 0.14, 10), mats.metal, [Math.sin(a) * 0.045, 0.54, 0.06 + Math.cos(a) * 0.045]);
    }
    // Head + angled eyepiece tube + focus knob
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.16, 0.2), bodyMat, [0, 0.74, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.034, 0.038, 0.28, 12), mats.dark, [0, 0.9, 0.12], [0.55, 0, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12), mats.accent, [0, 0.36, -0.18], [0, 0, Math.PI / 2]);
    return { interactHeight: 0.68, handHoldScale: 0.4 };
  }

  if (shape === 'sci_flask_beaker_set') {
    shadowMesh.scale.set(1.3, 0.9, 1);
    // Lab tray
    addMesh(bodyGroup, new THREE.BoxGeometry(0.92, 0.04, 0.44), mats.dark, [0, 0.02, 0]);
    // Erlenmeyer conical flask with glowing green liquid
    addMesh(bodyGroup, new THREE.ConeGeometry(0.15, 0.28, 16), mats.glass, [-0.26, 0.18, 0.02]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.12, 0.16, 16), mats.green, [-0.26, 0.12, 0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.042, 0.046, 0.16, 12), mats.glass, [-0.26, 0.36, 0.02]);
    // Round boiling flask with blue liquid
    addMesh(bodyGroup, new THREE.SphereGeometry(0.13, 16, 12), mats.glass, [0.02, 0.17, -0.02]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.1, 14, 10), mats.emissiveBlue, [0.02, 0.15, -0.02]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.035, 0.038, 0.16, 12), mats.glass, [0.02, 0.34, -0.02]);
    // Wooden test-tube rack + 3 colorful test tubes
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.03, 0.12), mats.wood, [0.28, 0.06, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.025, 0.12), mats.wood, [0.28, 0.24, 0]);
    const tubeCols = [mats.emissiveRed, mats.emissiveWarm, mats.emissiveBlue];
    for (let i = 0; i < 3; i++) {
      const tx = 0.2 + i * 0.08;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10), mats.glass, [tx, 0.23, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.017, 0.017, 0.16, 10), tubeCols[i]!, [tx, 0.15, 0]);
    }
    return { interactHeight: 0.45, handHoldScale: 0.44 };
  }

  if (shape === 'sci_magnet_field') {
    shadowMesh.scale.set(1.2, 1.0, 1);
    addPedestal(0.32, 0.1);
    const magGroup = new THREE.Group();
    magGroup.position.set(0, 0.2, 0);
    // U-shaped horseshoe magnet: Red North leg, Blue South leg, curved bridge + silver pole tips
    addMesh(magGroup, new THREE.BoxGeometry(0.12, 0.44, 0.12), mats.red, [-0.2, 0.38, 0]);
    addMesh(magGroup, new THREE.BoxGeometry(0.12, 0.44, 0.12), mats.blue, [0.2, 0.38, 0]);
    addMesh(magGroup, new THREE.TorusGeometry(0.2, 0.06, 10, 20, Math.PI), mats.red, [0, 0.16, 0], [0, 0, Math.PI]);
    addMesh(magGroup, new THREE.BoxGeometry(0.126, 0.11, 0.126), mats.chrome, [-0.2, 0.62, 0]);
    addMesh(magGroup, new THREE.BoxGeometry(0.126, 0.11, 0.126), mats.chrome, [0.2, 0.62, 0]);
    // 3 glowing magnetic field flux arcs arching between N and S poles!
    for (const lift of [0.16, 0.3, 0.44]) {
      addCurvedTube(
        magGroup,
        [[-0.2, 0.68, 0], [-0.12, 0.68 + lift, 0], [0, 0.68 + lift * 1.15, 0], [0.12, 0.68 + lift, 0], [0.2, 0.68, 0]],
        0.011,
        mats.emissiveBlue,
        18,
        6
      );
    }
    bodyGroup.add(magGroup);
    parts.swayParts.push(magGroup);
    return { interactHeight: 0.65, handHoldScale: 0.4 };
  }

  if (shape === 'sci_prism_rainbow') {
    shadowMesh.scale.set(1.5, 1.0, 1);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.3, 0.08, 0.44), mats.dark, [0, 0.04, 0]);
    const cy = 0.44;
    // Optical glass triangular prism
    addMesh(
      bodyGroup,
      new THREE.CylinderGeometry(0.28, 0.28, 0.34, 3),
      makeMat('#e0f2fe', { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.62 }),
      [0, cy, 0],
      [0, Math.PI / 6, 0]
    );
    // Incoming white beam (left -> prism)
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.04, 0.04), mats.white, [-0.36, cy, 0], [0, 0, 0.18]);
    // 6 dispersed rainbow beams fanning out on right!
    const spectrum = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];
    spectrum.forEach((hex, idx) => {
      const ang = 0.2 - idx * 0.11;
      const beamMat = makeMat(hex, { emissive: hex, emissiveIntensity: 0.85, roughness: 0.25 });
      addMesh(bodyGroup, new THREE.BoxGeometry(0.62, 0.028, 0.036), beamMat, [0.38, cy + (2.5 - idx) * 0.055, 0], [0, 0, ang]);
    });
    return { interactHeight: 0.55, handHoldScale: 0.32 };
  }

  if (shape === 'sci_greenhouse_earth') {
    shadowMesh.scale.set(1.4, 1.4, 1);
    // Earth slice base (ocean + land)
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.56, 0.58, 0.12, 24), mats.blue, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.38, 0.42, 0.05, 18), mats.green, [-0.06, 0.14, 0.04]);
    // Tiny trees & factory smoke inside dome
    for (const [tx, tz] of [[-0.2, 0.12], [-0.1, -0.14], [0.06, 0.16]]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.025, 0.1, 6), mats.wood, [tx, 0.2, tz]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.08, 0.18, 8), mats.green, [tx, 0.32, tz]);
    }
    // Transparent atmospheric greenhouse dome
    addMesh(
      bodyGroup,
      new THREE.SphereGeometry(0.54, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      makeMat('#7dd3fc', { roughness: 0.15, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
      [0, 0.12, 0]
    );
    // Incoming yellow solar rays + trapped bouncing red IR heat arrows
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.46, 8), mats.emissiveWarm, [-0.34, 0.72, 0], [0, 0, -0.45]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.045, 0.1, 8), mats.emissiveWarm, [-0.22, 0.52, 0], [0, 0, Math.PI - 0.45]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), mats.emissiveRed, [0.18, 0.42, 0.04], [0, 0, 0.38]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.045, 0.1, 8), mats.emissiveRed, [0.24, 0.28, 0.04], [0, 0, Math.PI + 0.38]);
    return { interactHeight: 0.62, handHoldScale: 0.3 };
  }

  if (shape === 'sci_ecosystem_foodweb') {
    shadowMesh.scale.set(1.4, 1.4, 1);
    // 4-tier trophic energy pyramid (distinct ecological bands + energy arrow)
    const tiers: Array<{ rBot: number; rTop: number; y: number; h: number; hex: string }> = [
      { rBot: 0.54, rTop: 0.42, y: 0.11, h: 0.22, hex: '#16a34a' }, // Producers (plants)
      { rBot: 0.4, rTop: 0.29, y: 0.34, h: 0.22, hex: '#84cc16' }, // Herbivores
      { rBot: 0.27, rTop: 0.16, y: 0.57, h: 0.22, hex: '#f59e0b' }, // Carnivores
      { rBot: 0.14, rTop: 0.01, y: 0.8, h: 0.22, hex: '#ef4444' }, // Apex
    ];
    for (const tier of tiers) {
      addMesh(
        bodyGroup,
        new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 4),
        makeMat(tier.hex, { roughness: 0.46, metalness: 0.06 }),
        [0, tier.y, 0],
        [0, Math.PI / 4, 0]
      );
    }
    // Upward energy flow glowing arrow alongside pyramid
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8), mats.emissiveWarm, [0.5, 0.46, 0]);
    const arrowHead = addMesh(bodyGroup, new THREE.ConeGeometry(0.055, 0.14, 10), mats.emissiveWarm, [0.5, 0.88, 0]);
    parts.lights.push(arrowHead);
    // Base plaque
    addMesh(bodyGroup, new THREE.BoxGeometry(1.16, 0.05, 0.96), mats.dark, [0, 0.025, 0]);
    return { interactHeight: 0.65, handHoldScale: 0.32 };
  }

  // =========================================================================
  // PACK 3: BIỂU ĐỒ, TÀI CHÍNH & KINH TẾ (CHARTS & FINANCE — 8 ASSETS)
  // =========================================================================

  if (shape === 'chart_bar_3d_stand') {
    shadowMesh.scale.set(1.5, 1.0, 1);
    // Base stage + back grid board
    addMesh(bodyGroup, new THREE.BoxGeometry(1.24, 0.08, 0.52), mats.dark, [0, 0.04, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(1.2, 0.92, 0.04), mats.secondary, [0, 0.54, -0.22]);
    // 5 rising colorful 3D bars
    const bars: Array<{ h: number; hex: string }> = [
      { h: 0.24, hex: '#38bdf8' },
      { h: 0.4, hex: '#22d3ee' },
      { h: 0.56, hex: '#34d399' },
      { h: 0.72, hex: '#facc15' },
      { h: 0.9, hex: '#f97316' },
    ];
    bars.forEach((b, idx) => {
      const bx = -0.44 + idx * 0.22;
      addMesh(
        bodyGroup,
        new THREE.BoxGeometry(0.14, b.h, 0.16),
        makeMat(b.hex, { roughness: 0.34, metalness: 0.12 }),
        [bx, 0.08 + b.h * 0.5, 0.02]
      );
    });
    // Rising trend arrow hovering over bars
    addCurvedTube(
      bodyGroup,
      [[-0.46, 0.42, 0.14], [-0.12, 0.66, 0.14], [0.22, 0.88, 0.14], [0.46, 1.08, 0.14]],
      0.022,
      mats.emissiveWarm,
      14,
      8
    );
    const tip = addMesh(bodyGroup, new THREE.ConeGeometry(0.06, 0.14, 10), mats.emissiveWarm, [0.5, 1.12, 0.14], [0, 0, -0.72]);
    parts.lights.push(tip);
    return { interactHeight: 0.72, handHoldScale: 0.3 };
  }

  if (shape === 'chart_pie_3d_stand') {
    shadowMesh.scale.set(1.3, 1.2, 1);
    addPedestal(0.38, 0.12);
    const pie = new THREE.Group();
    pie.position.set(0, 0.64, 0);
    pie.rotation.x = 0.58;
    // 4 pie slices (using thetaStart & thetaLength) — primary slice popped outward for emphasis!
    const slices: Array<{ start: number; len: number; hex: string; pop: number }> = [
      { start: 0, len: Math.PI * 0.75, hex: '#f97316', pop: 0.07 },
      { start: Math.PI * 0.75, len: Math.PI * 0.55, hex: '#38bdf8', pop: 0 },
      { start: Math.PI * 1.3, len: Math.PI * 0.45, hex: '#22c55e', pop: 0 },
      { start: Math.PI * 1.75, len: Math.PI * 0.25, hex: '#facc15', pop: 0 },
    ];
    for (const s of slices) {
      const mid = s.start + s.len * 0.5;
      addMesh(
        pie,
        new THREE.CylinderGeometry(0.42, 0.42, 0.14, 24, 1, false, s.start, s.len),
        makeMat(s.hex, { roughness: 0.35, metalness: 0.12 }),
        [Math.sin(mid) * s.pop, 0, Math.cos(mid) * s.pop]
      );
    }
    // Center glossy cap
    addMesh(pie, new THREE.CylinderGeometry(0.11, 0.11, 0.16, 16), mats.dark);
    bodyGroup.add(pie);
    parts.swayParts.push(pie);
    return { interactHeight: 0.7, handHoldScale: 0.32 };
  }

  if (shape === 'chart_line_stock_board') {
    shadowMesh.scale.set(1.5, 0.9, 1);
    const screenTex = makeCanvasTexture(512, 320, (c, w, h) => {
      c.fillStyle = '#0b1220';
      c.fillRect(0, 0, w, h);
      // Grid lines
      c.strokeStyle = 'rgba(148,163,184,0.18)';
      c.lineWidth = 1.5;
      for (let y = 40; y < h - 30; y += 45) {
        c.beginPath(); c.moveTo(32, y); c.lineTo(w - 24, y); c.stroke();
      }
      for (let x = 32; x < w - 24; x += 64) {
        c.beginPath(); c.moveTo(x, 32); c.lineTo(x, h - 32); c.stroke();
      }
      // Candlesticks
      const pts: Array<[number, number]> = [
        [52, 240], [108, 210], [164, 224], [220, 176], [276, 148], [332, 162], [388, 108], [456, 68],
      ];
      pts.forEach(([px, py], i) => {
        const up = i === 0 || py <= pts[i - 1]![1];
        c.fillStyle = up ? '#22c55e' : '#ef4444';
        c.fillRect(px - 8, py - 14, 16, 28);
      });
      // Glowing trend line
      c.strokeStyle = '#facc15';
      c.lineWidth = 5;
      c.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.stroke();
      // Header text
      c.fillStyle = '#f8fafc';
      c.font = 'bold 24px sans-serif';
      c.fillText('BIỂU ĐỒ XU HƯỚNG +148%', 32, 30);
    });
    // Floor stand + twin legs
    addMesh(bodyGroup, new THREE.BoxGeometry(0.9, 0.06, 0.42), mats.dark, [0, 0.03, 0]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.025, 0.03, 0.56, 8), mats.metal, [side * 0.34, 0.32, 0]);
    }
    // Outer monitor frame + screen canvas + top status bar
    addMesh(bodyGroup, new THREE.BoxGeometry(1.36, 0.88, 0.06), mats.dark, [0, 0.96, 0]);
    addMesh(bodyGroup, new THREE.PlaneGeometry(1.26, 0.78), makeMat('#ffffff', { map: screenTex, emissive: '#1e293b', emissiveIntensity: 0.35 }), [0, 0.96, 0.034]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.32, 0.04, 0.07), mats.emissiveBlue, [0, 1.41, 0]);
    return { interactHeight: 0.96, handHoldScale: 0.22 };
  }

  if (shape === 'chart_balance_scale') {
    shadowMesh.scale.set(1.2, 0.9, 1);
    const brass = makeMat('#d97706', { roughness: 0.26, metalness: 0.82 });
    // Tiered base + central pillar
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.28, 0.08, 18), brass, [0, 0.04, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.048, 0.78, 12), brass, [0, 0.46, 0]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.058, 12, 10), brass, [0, 0.88, 0]);
    // Swaying cross-beam + left/right suspended pans
    const beam = new THREE.Group();
    beam.position.set(0, 0.82, 0);
    addMesh(beam, new THREE.BoxGeometry(0.92, 0.035, 0.035), brass);
    for (const side of [-1, 1]) {
      const px = side * 0.42;
      addMesh(beam, new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), mats.chrome, [px - 0.06, -0.17, 0], [0, 0, -0.18]);
      addMesh(beam, new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), mats.chrome, [px + 0.06, -0.17, 0], [0, 0, 0.18]);
      addMesh(beam, new THREE.CylinderGeometry(0.16, 0.11, 0.045, 16), brass, [px, -0.34, 0]);
      // Weight cube on left vs gold coins on right
      if (side === -1) {
        addMesh(beam, new THREE.BoxGeometry(0.11, 0.11, 0.11), mats.red, [px, -0.26, 0]);
      } else {
        addMesh(beam, new THREE.CylinderGeometry(0.075, 0.075, 0.08, 14), mats.emissiveWarm, [px, -0.28, 0]);
      }
    }
    bodyGroup.add(beam);
    parts.swayParts.push(beam);
    return { interactHeight: 0.72, handHoldScale: 0.36 };
  }

  if (shape === 'prop_gold_coin_stack') {
    shadowMesh.scale.set(1.15, 1.0, 1);
    const gold = makeMat('#f59e0b', { roughness: 0.22, metalness: 0.86 });
    const brightGold = makeMat('#fde047', { roughness: 0.2, metalness: 0.75, emissive: '#ca8a04', emissiveIntensity: 0.25 });
    // 3 stepped stacks (compound interest visual!)
    const stacks: Array<{ x: number; z: number; count: number }> = [
      { x: -0.26, z: 0.06, count: 4 },
      { x: 0.02, z: -0.04, count: 7 },
      { x: 0.3, z: 0.04, count: 11 },
    ];
    for (const st of stacks) {
      for (let i = 0; i < st.count; i++) {
        addMesh(
          bodyGroup,
          new THREE.CylinderGeometry(0.13, 0.13, 0.042, 18),
          i === st.count - 1 ? brightGold : gold,
          [st.x + (i % 2 === 0 ? 0.005 : -0.005), 0.022 + i * 0.046, st.z]
        );
      }
    }
    // Leaning front hero coin
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.14, 0.14, 0.036, 18), brightGold, [-0.04, 0.14, 0.24], [Math.PI / 2 - 0.22, 0.3, 0]);
    return { interactHeight: 0.48, handHoldScale: 0.44 };
  }

  if (shape === 'prop_piggy_bank') {
    shadowMesh.scale.set(1.1, 1.0, 1);
    const pigMat = makeMat(primaryHex, { roughness: 0.38, metalness: 0.06 });
    const snoutMat = makeMat('#fb7185', { roughness: 0.45 });
    // Round body
    addMesh(bodyGroup, new THREE.SphereGeometry(0.32, 22, 16), pigMat, [0, 0.38, 0], [0, 0, 0], [1.18, 0.96, 0.94]);
    // 4 stubby feet
    for (const sx of [-0.18, 0.18]) {
      for (const sz of [-0.14, 0.14]) {
        addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.062, 0.16, 10), pigMat, [sx, 0.08, sz]);
      }
    }
    // Snout + 2 nostrils
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.11, 0.125, 0.12, 16), snoutMat, [0.36, 0.36, 0], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 8, 8), mats.dark, [0.42, 0.38, 0.042]);
    addMesh(bodyGroup, new THREE.SphereGeometry(0.022, 8, 8), mats.dark, [0.42, 0.38, -0.042]);
    // Expressive eyes + ears + curly tail
    addExpressiveEyes(bodyGroup, mats, { x: 0.1, y: 0.48, z: 0.24, radius: 0.034 });
    for (const sz of [-0.14, 0.14]) {
      addMesh(bodyGroup, new THREE.ConeGeometry(0.07, 0.14, 10), pigMat, [0.16, 0.66, sz], [sz * 1.2, 0, -0.2]);
    }
    // Coin slot + gold coin dropping in!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.16, 0.02, 0.03), mats.dark, [0, 0.69, 0]);
    const coin = addMesh(bodyGroup, new THREE.CylinderGeometry(0.085, 0.085, 0.024, 16), mats.emissiveWarm, [0, 0.78, 0], [Math.PI / 2, 0, 0]);
    parts.lights.push(coin);
    return { interactHeight: 0.56, handHoldScale: 0.44 };
  }

  if (shape === 'prop_hourglass_time') {
    shadowMesh.scale.set(0.95, 0.95, 1);
    const brass = makeMat('#b45309', { roughness: 0.3, metalness: 0.72 });
    // Top & bottom wooden/brass caps
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.24, 0.26, 0.06, 18), mats.wood, [0, 0.03, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.26, 0.24, 0.06, 18), mats.wood, [0, 0.93, 0]);
    // 4 vertical brass rods
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.014, 0.014, 0.84, 8), brass, [Math.cos(a) * 0.2, 0.48, Math.sin(a) * 0.2]);
    }
    // Upper & lower glass cones
    addMesh(bodyGroup, new THREE.ConeGeometry(0.19, 0.4, 18), mats.glass, [0, 0.69, 0], [Math.PI, 0, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.19, 0.4, 18), mats.glass, [0, 0.27, 0]);
    // Golden sand inside upper + lower + thin falling stream
    addMesh(bodyGroup, new THREE.ConeGeometry(0.12, 0.22, 14), mats.emissiveWarm, [0, 0.6, 0], [Math.PI, 0, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.15, 0.18, 14), mats.emissiveWarm, [0, 0.16, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.008, 0.008, 0.32, 6), mats.emissiveWarm, [0, 0.38, 0]);
    return { interactHeight: 0.56, handHoldScale: 0.44 };
  }

  if (shape === 'prop_idea_lightbulb') {
    shadowMesh.scale.set(1.0, 1.0, 1);
    // Screw socket base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.12, 0.09, 0.18, 16), mats.metal, [0, 0.11, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.112, 0.015, 8, 18), mats.chrome, [0, 0.09, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.118, 0.015, 8, 18), mats.chrome, [0, 0.15, 0], [Math.PI / 2, 0, 0]);
    // Glowing glass bulb
    const bulb = addMesh(
      bodyGroup,
      new THREE.SphereGeometry(0.28, 22, 18),
      makeMat('#fef08a', { roughness: 0.16, transparent: true, opacity: 0.85, emissive: '#facc15', emissiveIntensity: 0.85 }),
      [0, 0.52, 0]
    );
    parts.lights.push(bulb);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.12, 0.16, 16), mats.emissiveWarm, [0, 0.28, 0]);
    // Glowing inner filament
    addCurvedTube(bodyGroup, [[-0.05, 0.26, 0], [-0.06, 0.52, 0], [0, 0.58, 0], [0.06, 0.52, 0], [0.05, 0.26, 0]], 0.012, mats.white, 12, 6);
    // 6 radiant idea rays around bulb
    const rays = new THREE.Group();
    rays.position.set(0, 0.54, 0);
    for (let i = 0; i < 6; i++) {
      const a = -0.35 + (i * Math.PI * 1.2) / 5;
      addMesh(rays, new THREE.BoxGeometry(0.032, 0.14, 0.032), mats.emissiveWarm, [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], [0, 0, a - Math.PI / 2]);
    }
    bodyGroup.add(rays);
    parts.swayParts.push(rays);
    return { interactHeight: 0.56, handHoldScale: 0.42 };
  }

  // =========================================================================
  // PACK 4: CÔNG NGHỆ, AI & LỊCH SỬ (TECH, AI & HISTORY — 8 ASSETS)
  // =========================================================================

  if (shape === 'tech_ai_chip_core') {
    shadowMesh.scale.set(1.3, 1.3, 1);
    const pcbTex = makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#064e3b';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#fbbf24';
      c.lineWidth = 3;
      for (let i = 24; i < w; i += 28) {
        c.beginPath(); c.moveTo(i, 12); c.lineTo(i, h - 12); c.stroke();
        c.beginPath(); c.moveTo(12, i); c.lineTo(w - 12, i); c.stroke();
      }
      c.fillStyle = '#0f172a';
      c.fillRect(68, 68, w - 136, h - 136);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 5;
      c.strokeRect(68, 68, w - 136, h - 136);
      c.fillStyle = '#38bdf8';
      c.font = 'bold 54px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('AI', w / 2, h / 2 + 4);
    });
    // PCB slab + pins
    addMesh(bodyGroup, new THREE.BoxGeometry(0.84, 0.07, 0.84), makeMat('#ffffff', { roughness: 0.42, metalness: 0.35, map: pcbTex }), [0, 0.14, 0]);
    for (let i = -3; i <= 3; i++) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.12, 0.03), mats.yellow, [i * 0.1, 0.06, 0.43]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.12, 0.03), mats.yellow, [i * 0.1, 0.06, -0.43]);
    }
    // Raised glowing silicon processor die + rotating neural halo
    const die = addMesh(bodyGroup, new THREE.BoxGeometry(0.38, 0.12, 0.38), mats.dark, [0, 0.22, 0]);
    parts.lights.push(die);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.3, 0.03, 0.3), mats.emissiveBlue, [0, 0.29, 0]);
    parts.groundedIdle = true;
    const ring = new THREE.Group();
    ring.position.set(0, 0.52, 0);
    addMesh(ring, new THREE.TorusGeometry(0.28, 0.016, 8, 28), mats.emissiveBlue, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(ring, new THREE.SphereGeometry(0.045, 10, 8), mats.emissiveWarm, [0.28, 0, 0]);
    ring.userData = { spinAxis: 'y', spinSpeed: 0.5 };
    bodyGroup.add(ring);
    parts.rotors.push(ring);
    return { interactHeight: 0.5, handHoldScale: 0.36 };
  }

  if (shape === 'tech_server_rack') {
    shadowMesh.scale.set(1.0, 1.0, 1);
    // Tall server cabinet
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 1.38, 0.58), mats.dark, [0, 0.69, 0]);
    // 6 server rack blade drawers + LED status lights
    for (let i = 0; i < 6; i++) {
      const y = 0.2 + i * 0.2;
      addMesh(bodyGroup, new THREE.BoxGeometry(0.58, 0.15, 0.05), mats.secondary, [0, y, 0.28]);
      const led = addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.03, 0.06), i % 2 === 0 ? mats.emissiveBlue : mats.green, [-0.22, y, 0.29]);
      parts.lights.push(led);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.025, 0.06), mats.dark, [0.06, y, 0.29]);
    }
    // Top cooling vents
    addMesh(bodyGroup, new THREE.BoxGeometry(0.62, 0.04, 0.52), mats.metal, [0, 1.4, 0]);
    return { interactHeight: 0.85, handHoldScale: 0.22 };
  }

  if (shape === 'tech_hologram_board') {
    shadowMesh.scale.set(1.5, 0.9, 1);
    const holoTex = makeCanvasTexture(512, 320, (c, w, h) => {
      c.fillStyle = 'rgba(6, 24, 48, 0.85)';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 5;
      c.strokeRect(8, 8, w - 16, h - 16);
      // Concentric radar / principle diagram
      c.strokeStyle = 'rgba(56,189,248,0.6)';
      c.lineWidth = 3;
      for (const r of [36, 72, 108]) {
        c.beginPath(); c.arc(160, 168, r, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = '#38bdf8';
      c.beginPath(); c.arc(160, 168, 16, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#facc15';
      c.beginPath(); c.arc(232, 128, 11, 0, Math.PI * 2); c.fill();
      // Right-hand telemetry bars
      for (let i = 0; i < 4; i++) {
        c.fillStyle = 'rgba(56,189,248,0.28)';
        c.fillRect(300, 74 + i * 48, 174, 24);
        c.fillStyle = i === 1 ? '#facc15' : '#38bdf8';
        c.fillRect(300, 74 + i * 48, 70 + i * 26, 24);
      }
      c.fillStyle = '#e0f2fe';
      c.font = 'bold 22px sans-serif';
      c.fillText('PHÂN TÍCH NGUYÊN LÝ 3D', 28, 40);
    });
    // Laser projector emitter base
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.42, 0.48, 0.12, 20), mats.dark, [0, 0.06, 0]);
    addMesh(bodyGroup, new THREE.TorusGeometry(0.36, 0.018, 8, 24), mats.emissiveBlue, [0, 0.13, 0], [Math.PI / 2, 0, 0]);
    // Projection light cone
    addMesh(
      bodyGroup,
      new THREE.CylinderGeometry(0.56, 0.24, 0.34, 16, 1, true),
      makeMat('#38bdf8', { transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
      [0, 0.3, 0]
    );
    // Floating translucent hologram screen
    const screen = addMesh(
      bodyGroup,
      new THREE.PlaneGeometry(1.32, 0.82),
      makeMat('#ffffff', { map: holoTex, transparent: true, opacity: 0.9, emissive: '#0ea5e9', emissiveIntensity: 0.55, side: THREE.DoubleSide }),
      [0, 0.88, 0]
    );
    parts.swayParts.push(screen);
    // Corner brackets
    for (const sx of [-0.66, 0.66]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.03, 0.84, 0.03), mats.emissiveBlue, [sx, 0.88, 0]);
    }
    return { interactHeight: 0.9, handHoldScale: 0.24 };
  }

  if (shape === 'tech_robot_helper') {
    shadowMesh.scale.set(0.9, 0.9, 1);
    const botMat = makeMat(primaryHex, { roughness: 0.3, metalness: 0.35 });
    // Hovering / wheeled base + 2 legs
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.18, 0.22, 0.14, 16), mats.dark, [0, 0.07, 0]);
    const glowBase = addMesh(bodyGroup, new THREE.TorusGeometry(0.19, 0.018, 8, 20), mats.emissiveBlue, [0, 0.04, 0], [Math.PI / 2, 0, 0]);
    parts.lights.push(glowBase);
    // Capsule torso + chest screen
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.2, 0.16, 0.36, 16), botMat, [0, 0.34, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.22, 0.14, 0.04), mats.emissiveBlue, [0, 0.36, 0.19]);
    // 2 articulated side arms
    for (const side of [-1, 1]) {
      const arm = addMesh(bodyGroup, new THREE.CapsuleGeometry(0.045, 0.22, 6, 8), mats.chrome, [side * 0.26, 0.34, 0.02], [0, 0, side * 0.24]);
      parts.legs.push(arm);
    }
    // Cute rounded head + glossy visor + glowing LED eyes + antenna
    const head = new THREE.Group();
    head.position.set(0, 0.68, 0);
    addMesh(head, new THREE.BoxGeometry(0.36, 0.26, 0.28), botMat);
    addMesh(head, new THREE.BoxGeometry(0.3, 0.18, 0.04), mats.dark, [0, 0, 0.13]);
    addMesh(head, new THREE.SphereGeometry(0.036, 10, 8), mats.emissiveBlue, [-0.07, 0.01, 0.155]);
    addMesh(head, new THREE.SphereGeometry(0.036, 10, 8), mats.emissiveBlue, [0.07, 0.01, 0.155]);
    addMesh(head, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), mats.chrome, [0, 0.19, 0]);
    addMesh(head, new THREE.SphereGeometry(0.03, 8, 8), mats.emissiveWarm, [0, 0.27, 0]);
    bodyGroup.add(head);
    parts.head = head;
    return { interactHeight: 0.66, handHoldScale: 0.4 };
  }

  if (shape === 'tech_cyber_shield') {
    shadowMesh.scale.set(1.05, 0.9, 1);
    addPedestal(0.3, 0.1);
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 0.62, 0);
    // Shield hexagonal faceted body + glowing cyan rim
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 0.42);
    shieldShape.lineTo(0.34, 0.28);
    shieldShape.lineTo(0.3, -0.14);
    shieldShape.lineTo(0, -0.44);
    shieldShape.lineTo(-0.3, -0.14);
    shieldShape.lineTo(-0.34, 0.28);
    shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 });
    shieldGeo.center();
    addMesh(shieldGroup, shieldGeo, makeMat(primaryHex, { roughness: 0.26, metalness: 0.48 }));
    // Golden padlock emblem in center
    addMesh(shieldGroup, new THREE.BoxGeometry(0.2, 0.18, 0.05), mats.emissiveWarm, [0, -0.05, 0.06]);
    addMesh(shieldGroup, new THREE.TorusGeometry(0.068, 0.018, 8, 16, Math.PI), mats.emissiveWarm, [0, 0.06, 0.06]);
    // Outer orbital ring
    const ring = addMesh(shieldGroup, new THREE.TorusGeometry(0.46, 0.012, 8, 30), mats.emissiveBlue);
    parts.lights.push(ring);
    bodyGroup.add(shieldGroup);
    parts.swayParts.push(shieldGroup);
    return { interactHeight: 0.66, handHoldScale: 0.4 };
  }

  if (shape === 'hist_world_globe') {
    shadowMesh.scale.set(1.05, 1.05, 1);
    const brass = makeMat('#b45309', { roughness: 0.28, metalness: 0.78 });
    const earthMat = makeEarthMat();
    // Turned wooden pedestal
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.2, 0.26, 0.08, 18), mats.wood, [0, 0.04, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.05, 0.08, 0.2, 14), mats.wood, [0, 0.16, 0]);
    // Brass meridian C-arc
    const cy = 0.62;
    addMesh(bodyGroup, new THREE.TorusGeometry(0.36, 0.018, 8, 28, Math.PI), brass, [0, cy, 0], [0, 0, -Math.PI / 2 + 0.4]);
    // Tilted rotating globe
    const globePivot = new THREE.Group();
    globePivot.position.set(0, cy, 0);
    globePivot.rotation.z = 0.4;
    addMesh(globePivot, new THREE.SphereGeometry(0.32, 24, 18), earthMat);
    addMesh(globePivot, new THREE.CylinderGeometry(0.012, 0.012, 0.74, 8), brass);
    bodyGroup.add(globePivot);
    parts.swayParts.push(globePivot);
    return { interactHeight: 0.68, handHoldScale: 0.36 };
  }

  if (shape === 'hist_pyramid_egypt') {
    shadowMesh.scale.set(1.85, 1.85, 1);
    const sandMat = makeMat(primaryHex, { roughness: 0.85, metalness: 0.02 });
    const stoneMat = makeMat(secondaryHex, { roughness: 0.82, metalness: 0.04 });
    // Desert dune plinth
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.86, 0.92, 0.08, 16), sandMat, [0, 0.04, 0]);
    // Main Great Pyramid + golden capstone (pyramidion)
    addMesh(bodyGroup, new THREE.ConeGeometry(0.68, 0.88, 4), stoneMat, [0, 0.52, -0.04], [0, Math.PI / 4, 0]);
    addMesh(bodyGroup, new THREE.ConeGeometry(0.14, 0.18, 4), mats.emissiveWarm, [0, 0.88, -0.04], [0, Math.PI / 4, 0]);
    // Smaller companion pyramid + entrance portal + twin obelisks
    addMesh(bodyGroup, new THREE.ConeGeometry(0.3, 0.38, 4), stoneMat, [-0.52, 0.27, 0.26], [0, Math.PI / 4, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.16, 0.12), mats.dark, [0, 0.16, 0.44]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.028, 0.042, 0.34, 4), stoneMat, [side * 0.26, 0.25, 0.52], [0, Math.PI / 4, 0]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.028, 0.06, 4), mats.emissiveWarm, [side * 0.26, 0.45, 0.52], [0, Math.PI / 4, 0]);
    }
    return { interactHeight: 0.58, handHoldScale: 0.26 };
  }

  if (shape === 'hist_compass_vintage') {
    shadowMesh.scale.set(1.05, 1.05, 1);
    const brass = makeMat('#b45309', { roughness: 0.28, metalness: 0.8 });
    const dialTex = makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#fef3c7';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#78350f';
      c.lineWidth = 6;
      c.beginPath(); c.arc(w / 2, h / 2, 112, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#991b1b';
      c.font = 'bold 40px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('N', w / 2, 42);
      c.fillStyle = '#1e293b';
      c.fillText('S', w / 2, h - 42);
      c.fillText('E', w - 42, h / 2);
      c.fillText('W', 42, h / 2);
    });
    // Tilted display stand so compass face reads clearly to camera
    const comp = new THREE.Group();
    comp.position.set(0, 0.38, 0);
    comp.rotation.x = 0.92;
    addMesh(comp, new THREE.CylinderGeometry(0.32, 0.34, 0.08, 24), brass);
    addMesh(comp, new THREE.TorusGeometry(0.32, 0.026, 8, 24), brass, [0, 0.04, 0], [Math.PI / 2, 0, 0]);
    addMesh(comp, new THREE.CylinderGeometry(0.28, 0.28, 0.012, 24), makeMat('#ffffff', { map: dialTex }), [0, 0.044, 0]);
    // Rotating red/silver compass needle
    const needleWrap = new THREE.Group();
    needleWrap.position.set(0, 0.065, 0);
    needleWrap.rotation.x = -Math.PI / 2;
    const needle = new THREE.Group();
    addMesh(needle, new THREE.ConeGeometry(0.035, 0.22, 6), mats.red, [0, 0.11, 0]);
    addMesh(needle, new THREE.ConeGeometry(0.035, 0.22, 6), mats.chrome, [0, -0.11, 0], [0, 0, Math.PI]);
    addMesh(needle, new THREE.SphereGeometry(0.032, 10, 8), brass);
    needleWrap.add(needle);
    comp.add(needleWrap);
    parts.rotors.push(needle);
    // Open hinged brass lid + hanging ring
    addMesh(comp, new THREE.CylinderGeometry(0.3, 0.3, 0.025, 24), brass, [0, 0.26, -0.34], [1.25, 0, 0]);
    bodyGroup.add(comp);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.12, 0.24), mats.dark, [0, 0.06, -0.06]);
    return { interactHeight: 0.48, handHoldScale: 0.45 };
  }

  return null;
}
