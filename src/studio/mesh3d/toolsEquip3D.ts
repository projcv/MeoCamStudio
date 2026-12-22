import * as THREE from 'three';
import {
  addCurvedTube,
  addMesh,
  buildDetailedWheel3D,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './common';

/**
 * Builds 9 bespoke 3D Tools & 8 bespoke 3D Equipment / Electronics items
 * with procedural screen/ruler/dial textures, handles, vents, buttons, & animated parts.
 */
export function buildToolOrEquipment3D(shape: string, ctx: BuildContext3D): CategoryBuildMetrics {
  const { mats, parts, bodyGroup, shadowMesh } = ctx;

  // ==================== 3. TOOLS (9 BESPOKE ITEMS) ====================
  if (shape.startsWith('tool_')) {
    shadowMesh.scale.setScalar(0.55);
    const baseMetrics: CategoryBuildMetrics = {
      interactHeight: 0.5,
      handHoldScale: 0.72,
      handHoldOffset: [0, 0.02, 0.06],
      handHoldEuler: [0.25, 0, -0.12],
    };

    if (shape === 'tool_hammer') {
      // Contoured wooden handle + rubber grip sleeve + steel neck + striking face + curved split claw!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.032, 0.042, 0.56, 12), mats.wood, [0, 0.28, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.048, 0.22, 12), mats.dark, [0, 0.13, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.1, 0.11, 0.18), mats.metal, [0, 0.56, 0.02]);
      // Round polished steel striking face on front
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.056, 0.048, 0.12, 14), mats.chrome, [0, 0.56, 0.14], [Math.PI / 2, 0, 0]);
      // Curved twin nail-pulling claw prongs on back!
      for (const side of [-1, 1]) {
        addCurvedTube(
          bodyGroup,
          [
            [side * 0.024, 0.58, -0.06],
            [side * 0.026, 0.55, -0.16],
            [side * 0.022, 0.46, -0.22],
          ],
          0.018,
          mats.metal,
          10,
          6
        );
      }
      return baseMetrics;
    }

    if (shape === 'tool_axe') {
      // Sculpted hickory axe handle + dark rubber grip sleeve + forged iron poll + beveled silver chopping blade!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.026, 0.036, 0.72, 12), mats.wood, [0, 0.36, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.038, 0.042, 0.18, 12), mats.dark, [0, 0.11, 0]);
      // Forged iron eye & poll
      addMesh(bodyGroup, new THREE.BoxGeometry(0.065, 0.13, 0.14), mats.dark, [0, 0.66, 0.02]);
      // Flared chopping axe head + shiny beveled silver cutting edge!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.042, 0.16, 0.16), mats.metal, [0, 0.66, 0.14]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.095, 0.095, 0.024, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9), mats.chrome, [0, 0.66, 0.21], [0, 0, Math.PI / 2]);
      bodyGroup.userData.anchors = {
        gripL: [0, 0.16, 0],
        gripR: [0, 0.34, 0],
      };
      return baseMetrics;
    }

    if (shape === 'tool_wrench') {
      // Recessed chrome wrench shank + open U-jaw head on top + box-end ring on bottom!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.08, 0.46, 0.03), mats.chrome, [0, 0.34, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.34, 0.038), mats.metal, [0, 0.34, 0]);
      // Open-end crescent U-jaw
      addMesh(bodyGroup, new THREE.TorusGeometry(0.11, 0.038, 10, 18, Math.PI * 1.4), mats.chrome, [0, 0.62, 0], [0, 0, Math.PI * 0.3]);
      // Closed 12-point box-end ring at bottom
      addMesh(bodyGroup, new THREE.TorusGeometry(0.078, 0.028, 10, 16), mats.chrome, [0, 0.08, 0]);
      return baseMetrics;
    }

    if (shape === 'tool_shovel') {
      // Scooped pointed steel spade blade + foot-step flange + wood shaft + D-grip handle!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.032, 0.68, 10), mats.wood, [0, 0.56, 0]);
      // D-handle grip at top
      addMesh(bodyGroup, new THREE.TorusGeometry(0.09, 0.022, 8, 14, Math.PI), mats.dark, [0, 0.9, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.18, 8), mats.red, [0, 0.98, 0], [0, 0, Math.PI / 2]);
      // Steel ferrule + foot step + scooped pointed spade
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.04, 0.055, 0.14, 10), mats.metal, [0, 0.28, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.28, 0.032, 0.065), mats.metal, [0, 0.26, 0.01]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.26, 0.22, 0.028), mats.chrome, [0, 0.16, 0.02]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.165, 0.14, 4), mats.chrome, [0, 0.03, 0.02], [Math.PI, Math.PI / 4, 0], [1.1, 1, 0.18]);
      return baseMetrics;
    }

    if (shape === 'tool_watering_can') {
      // Classic garden watering can w/ banded drum, top arched carry handle, rear pour handle, long spout & perforated rose sprinkler head!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.19, 0.21, 0.36, 18), mats.primary, [0, 0.18, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.205, 0.015, 8, 20), mats.secondary, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.13, 0.13, 0.03, 14), mats.dark, [0, 0.355, -0.02]);
      // Long angled watering spout + flared brass rose sprinkler head with holes!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.058, 0.42, 12), mats.primary, [0, 0.26, 0.28], [0.85, 0, 0]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.095, 0.1, 14), mats.yellow, [0, 0.4, 0.44], [-2.25, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.088, 0.088, 0.015, 14), mats.dark, [0, 0.43, 0.47], [0.88, 0, 0]);
      // Arched top carry handle + rear D-handle
      addMesh(bodyGroup, new THREE.TorusGeometry(0.18, 0.02, 8, 16, Math.PI), mats.secondary, [0, 0.34, 0], [0, Math.PI / 2, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.13, 0.022, 8, 14, Math.PI), mats.secondary, [0, 0.2, -0.2], [0, Math.PI / 2, -Math.PI / 2]);
      return baseMetrics;
    }

    if (shape === 'tool_knife') {
      // Wooden cutting board with thumb hole + beveled stainless Chef Knife w/ riveted handle!
      addMesh(bodyGroup, new THREE.BoxGeometry(0.54, 0.045, 0.36), mats.wood, [0, 0.025, 0]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.12, 0.042, 0.1), mats.wood, [-0.31, 0.025, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.026, 0.026, 0.055, 10), mats.dark, [-0.32, 0.025, 0]);
      // Chef knife resting cleanly on board (bolster, 3 brass rivets, wide tapered steel blade)
      const knife = new THREE.Group();
      knife.position.set(0.02, 0.085, 0);
      knife.rotation.set(0, 0.15, 0);
      bodyGroup.add(knife);
      addMesh(knife, new THREE.BoxGeometry(0.18, 0.04, 0.046), mats.dark, [-0.18, 0, 0]);
      for (const rx of [-0.23, -0.18, -0.13]) {
        addMesh(knife, new THREE.CylinderGeometry(0.008, 0.008, 0.052, 8), mats.yellow, [rx, 0, 0], [Math.PI / 2, 0, 0]);
      }
      addMesh(knife, new THREE.BoxGeometry(0.03, 0.055, 0.05), mats.chrome, [-0.08, 0, 0]);
      addMesh(knife, new THREE.BoxGeometry(0.32, 0.014, 0.11), mats.chrome, [0.09, 0, -0.01]);
      addMesh(knife, new THREE.ConeGeometry(0.075, 0.11, 4), mats.chrome, [0.28, 0, -0.01], [0, Math.PI / 4, -Math.PI / 2], [0.2, 1, 1.05]);
      return baseMetrics;
    }

    if (shape === 'tool_broom') {
      // Wooden pole w/ hang loop + red stitched binding collar + fanned multi-bundle straw bristles!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.024, 0.026, 0.88, 10), mats.wood, [0, 0.64, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.032, 0.008, 6, 12), mats.red, [0, 1.09, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.1, 0.1, 12), mats.red, [0, 0.28, 0]);
      // Multi-bundle golden straw fan!
      for (let i = -3; i <= 3; i++) {
        addMesh(bodyGroup, new THREE.ConeGeometry(0.052, 0.3, 8), mats.yellow, [i * 0.036, 0.14, 0], [0, 0, -i * 0.1], [0.9, 1, 0.55]);
      }
      addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.024, 0.075), mats.red, [0, 0.18, 0]);
      return baseMetrics;
    }

    if (shape === 'tool_pen') {
      // Classic luxury fountain pen: tapered lacquered barrel, gold cap bands, pocket clip, engraved split gold nib!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.038, 0.032, 0.44, 14), mats.primary, [0, 0.38, 0]);
      addMesh(bodyGroup, new THREE.SphereGeometry(0.038, 12, 10), mats.primary, [0, 0.6, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.038, 0.008, 8, 16), mats.yellow, [0, 0.48, 0], [Math.PI / 2, 0, 0]);
      addMesh(bodyGroup, new THREE.TorusGeometry(0.035, 0.008, 8, 16), mats.yellow, [0, 0.19, 0], [Math.PI / 2, 0, 0]);
      // Gold pocket clip
      addMesh(bodyGroup, new THREE.BoxGeometry(0.016, 0.22, 0.022), mats.yellow, [0, 0.46, 0.044]);
      // Tapered grip section + sculpted golden fountain nib!
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.02, 0.1, 12), mats.dark, [0, 0.13, 0]);
      addMesh(bodyGroup, new THREE.ConeGeometry(0.026, 0.11, 6), mats.yellow, [0, 0.045, 0], [Math.PI, 0, 0], [1, 1, 0.45]);
      return baseMetrics;
    }

    if (shape === 'tool_ruler') {
      // Beveled wooden/yellow school ruler with PROCEDURAL CM & MM TICKS + 3D metal edge + raised ticks + drafting triangle!
      const rulerTex = ctx.makeCanvasTexture(128, 512, (c, w, h) => {
        c.fillStyle = ctx.primaryHex;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#1e293b';
        for (let i = 0; i <= 30; i++) {
          const y = 20 + (i / 30) * (h - 40);
          const isMajor = i % 5 === 0;
          const tickW = isMajor ? 48 : 26;
          c.fillRect(0, y - 1.5, tickW, isMajor ? 4 : 2.5);
          if (isMajor) {
            c.font = 'bold 24px monospace';
            c.fillText(String(i / 5), 56, y + 8);
          }
        }
      });
      const rulerMat = ctx.makeMat('#ffffff', { map: rulerTex, roughness: 0.65 });
      // Main wooden/plastic body
      addMesh(bodyGroup, new THREE.BoxGeometry(0.15, 0.72, 0.026), rulerMat, [0, 0.36, 0]);
      // Chrome metallic brass/steel straightedge bevel strip along left measuring edge
      addMesh(bodyGroup, new THREE.BoxGeometry(0.018, 0.72, 0.03), mats.chrome, [-0.072, 0.36, 0.004]);
      // Hanging eyelet ring at top
      addMesh(bodyGroup, new THREE.TorusGeometry(0.018, 0.005, 8, 16), mats.chrome, [0.02, 0.66, 0.014]);
      // Raised 3D centimeter ticks along the beveled front edge so it reads unmistakably even at distance
      for (let i = 0; i < 6; i++) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.048, 0.009, 0.008), mats.dark, [-0.036, 0.08 + i * 0.1, 0.016]);
      }
      // Companion translucent cyan 45-degree drafting triangle set-square tucked alongside
      const triShape = new THREE.Shape();
      triShape.moveTo(0, 0);
      triShape.lineTo(0.32, 0);
      triShape.lineTo(0, 0.36);
      triShape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(0.06, 0.06);
      hole.lineTo(0.2, 0.06);
      hole.lineTo(0.06, 0.22);
      hole.closePath();
      triShape.holes.push(hole);
      const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.014, bevelEnabled: false });
      const triMat = ctx.makeMat('#38bdf8', { roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.62 });
      addMesh(bodyGroup, triGeo, triMat, [0.09, 0.02, -0.02], [0, -0.18, 0]);
      return baseMetrics;
    }

    // Wheelbarrow (Xe Rùa): angled trapezoidal steel tray + front tire + twin support legs + rubber-gripped handles!
    const w = buildDetailedWheel3D(mats, 0.17, 0.1, { rimMat: mats.chrome, hubMat: mats.red });
    w.position.set(0, 0.17, 0.52);
    bodyGroup.add(w);
    parts.wheels.push(w);
    // Angled flared cargo basin
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.38, 0.24, 0.28, 4), mats.primary, [0, 0.44, 0.06], [0, Math.PI / 4, 0], [1.05, 1, 1.32]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.04, 0.56), mats.dark, [0, 0.52, 0.06]);
    // Twin tubular handles w/ red grips + rear support legs
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.022, 0.022, 1.15, 8), mats.dark, [side * 0.22, 0.3, -0.02], [Math.PI / 2 - 0.14, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), mats.red, [side * 0.22, 0.38, -0.58], [Math.PI / 2 - 0.14, 0, 0]);
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), mats.dark, [side * 0.2, 0.17, -0.22], [0.18, 0, 0]);
    }
    return { interactHeight: 0.5, handHoldScale: 0.24 };
  }

  // ==================== 4. EQUIPMENT & APPLIANCES (8 BESPOKE ITEMS) ====================
  if (shape === 'equip_tv') {
    // Ultra-slim Smart TV with PROCEDURAL COLORFUL TV BROADCAST SCENE, status LED, V-legs & remote!
    const tvTex = ctx.makeCanvasTexture(256, 160, (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.55, '#38bdf8');
      grad.addColorStop(0.56, '#22c55e');
      grad.addColorStop(1, '#15803d');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
      // Sun + mountain + news bar
      c.fillStyle = '#fde047';
      c.beginPath();
      c.arc(w * 0.78, h * 0.26, 20, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#1e3a8a';
      c.beginPath();
      c.moveTo(20, h * 0.68);
      c.lineTo(82, h * 0.28);
      c.lineTo(148, h * 0.68);
      c.fill();
      c.fillStyle = 'rgba(15,23,42,0.82)';
      c.fillRect(0, h - 28, w, 28);
      c.fillStyle = '#ef4444';
      c.fillRect(10, h - 22, 44, 16);
      c.fillStyle = '#ffffff';
      c.font = 'bold 11px sans-serif';
      c.fillText('LIVE', 18, h - 10);
      c.fillText('STUDIO 3D NEWS', 64, h - 10);
    });
    const scrMat = ctx.makeMat('#ffffff', { map: tvTex, emissive: '#38bdf8', emissiveIntensity: 0.28 });

    addMesh(bodyGroup, new THREE.BoxGeometry(1.04, 0.64, 0.06), mats.dark, [0, 0.54, 0]);
    const scr = addMesh(bodyGroup, new THREE.BoxGeometry(0.96, 0.54, 0.02), scrMat, [0, 0.55, 0.028]);
    parts.lights.push(scr);
    // Power LED dot + sleek angled metallic V-legs
    addMesh(bodyGroup, new THREE.SphereGeometry(0.015, 8, 8), mats.emissiveRed, [0.42, 0.24, 0.032]);
    for (const side of [-1, 1]) {
      addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.24, 0.05), mats.chrome, [side * 0.32, 0.12, 0], [0, 0, side * 0.22]);
      addMesh(bodyGroup, new THREE.BoxGeometry(0.06, 0.03, 0.28), mats.chrome, [side * 0.34, 0.015, 0.02]);
    }
    return { interactHeight: 0.65, handHoldScale: 0.2 };
  }

  if (shape === 'equip_fridge') {
    // Double-door modern refrigerator: freezer + main door + chrome bar handles + water dispenser + cute colorful magnets!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 1.32, 0.6), mats.white, [0, 0.66, 0]);
    // Recessed horizontal door seam
    addMesh(bodyGroup, new THREE.BoxGeometry(0.69, 0.024, 0.62), mats.dark, [0, 0.9, 0]);
    // Upper freezer door + handle
    addMesh(bodyGroup, new THREE.BoxGeometry(0.64, 0.38, 0.05), mats.white, [0, 1.11, 0.31]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), mats.chrome, [0.24, 1.11, 0.37]);
    // Hinged lower main door + chrome handle + recessed water/ice dispenser + fridge magnets!
    const doorG = new THREE.Group();
    doorG.position.set(-0.32, 0.45, 0.3);
    bodyGroup.add(doorG);
    addMesh(doorG, new THREE.BoxGeometry(0.64, 0.84, 0.05), mats.white, [0.32, 0, 0.015]);
    addMesh(doorG, new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), mats.chrome, [0.56, 0.12, 0.075]);
    // Water dispenser recess + ice paddle
    addMesh(doorG, new THREE.BoxGeometry(0.18, 0.24, 0.03), mats.dark, [0.22, 0.18, 0.038]);
    addMesh(doorG, new THREE.BoxGeometry(0.14, 0.05, 0.035), mats.emissiveBlue, [0.22, 0.27, 0.042]);
    // Cute colorful magnets & memo note on door!
    addMesh(doorG, new THREE.BoxGeometry(0.14, 0.16, 0.015), mats.yellow, [0.42, -0.14, 0.046], [0, 0, 0.08]);
    addMesh(doorG, new THREE.SphereGeometry(0.022, 8, 8), mats.red, [0.42, -0.07, 0.055]);
    addMesh(doorG, new THREE.SphereGeometry(0.022, 8, 8), mats.blue, [0.16, -0.22, 0.05]);
    parts.groundedIdle = true;
    parts.doors.push(doorG);
    return { interactHeight: 0.88, handHoldScale: 0.18 };
  }

  if (shape === 'equip_washer') {
    parts.groundedIdle = true;
    // Front-loading washing machine: detergent drawer, rotary program dial, LED display, glass porthole w/ spinning clothes drum!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.82, 0.62), mats.white, [0, 0.41, 0]);
    // Control panel strip at top
    addMesh(bodyGroup, new THREE.BoxGeometry(0.685, 0.16, 0.04), mats.dark, [0, 0.72, 0.305]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.18, 0.11, 0.05), mats.white, [-0.21, 0.72, 0.312]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), mats.chrome, [0, 0.72, 0.33], [Math.PI / 2, 0, 0]);
    const led = addMesh(bodyGroup, new THREE.BoxGeometry(0.16, 0.07, 0.045), mats.emissiveBlue, [0.2, 0.72, 0.315]);
    parts.lights.push(led);
    // Chrome porthole bezel + rotating glass drum with colorful laundry & lifters!
    addMesh(bodyGroup, new THREE.TorusGeometry(0.22, 0.042, 10, 24), mats.chrome, [0, 0.38, 0.315]);
    const drum = new THREE.Group();
    drum.position.set(0, 0.38, 0.305);
    bodyGroup.add(drum);
    addMesh(drum, new THREE.CylinderGeometry(0.19, 0.19, 0.04, 18), mats.glass, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(drum, new THREE.SphereGeometry(0.075, 10, 8), mats.blue, [-0.06, -0.04, -0.02]);
    addMesh(drum, new THREE.SphereGeometry(0.068, 10, 8), mats.red, [0.06, 0.03, -0.02]);
    addMesh(drum, new THREE.SphereGeometry(0.06, 10, 8), mats.yellow, [0, -0.07, -0.015]);
    parts.rotors.push(drum);
    return { interactHeight: 0.65, handHoldScale: 0.2 };
  }

  if (shape === 'equip_laptop') {
    // Sleek aluminum laptop w/ sculpted dark keyboard grid, trackpad & glowing UI screen!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.032, 0.38), mats.chrome, [0, 0.018, 0]);
    // Dark keyboard deck + rows of tiny keys + trackpad
    addMesh(bodyGroup, new THREE.BoxGeometry(0.46, 0.012, 0.18), mats.dark, [0, 0.036, -0.03]);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 10; c++) {
        addMesh(bodyGroup, new THREE.BoxGeometry(0.036, 0.014, 0.032), mats.metal, [-0.2 + c * 0.044, 0.04, -0.095 + r * 0.042]);
      }
    }
    addMesh(bodyGroup, new THREE.BoxGeometry(0.16, 0.01, 0.095), mats.metal, [0, 0.035, 0.125]);

    const uiTex = ctx.makeCanvasTexture(256, 160, (c, w, h) => {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1e293b';
      c.fillRect(0, 0, 62, h);
      c.fillStyle = '#38bdf8';
      c.fillRect(76, 20, 110, 12);
      c.fillStyle = '#a855f7';
      c.fillRect(76, 44, 150, 10);
      c.fillStyle = '#22c55e';
      c.fillRect(76, 66, 95, 10);
      c.fillStyle = '#f59e0b';
      c.fillRect(76, 92, 160, 44);
    });
    const uiMat = ctx.makeMat('#ffffff', { map: uiTex, emissive: '#38bdf8', emissiveIntensity: 0.25 });

    const lid = new THREE.Group();
    lid.position.set(0, 0.035, -0.185);
    lid.rotation.x = -0.22;
    bodyGroup.add(lid);
    addMesh(lid, new THREE.BoxGeometry(0.56, 0.36, 0.022), mats.chrome, [0, 0.18, 0]);
    addMesh(lid, new THREE.BoxGeometry(0.53, 0.33, 0.024), mats.dark, [0, 0.18, 0.002]);
    const scr = addMesh(lid, new THREE.BoxGeometry(0.49, 0.29, 0.012), uiMat, [0, 0.18, 0.014]);
    parts.lights.push(scr);
    parts.doors.push(lid);
    return { interactHeight: 0.45, handHoldScale: 0.44 };
  }

  if (shape === 'equip_phone') {
    // Modern smartphone w/ rounded frame, PROCEDURAL COLORFUL APP-ICON SCREEN, speaker notch, & rear triple-camera bump!
    const phoneTex = ctx.makeCanvasTexture(128, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#312e81');
      g.addColorStop(1, '#0284c7');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const colors = ['#ef4444', '#22c55e', '#f59e0b', '#38bdf8', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#f97316'];
      for (let r = 0; r < 3; r++) {
        for (let col = 0; col < 3; col++) {
          c.fillStyle = colors[(r * 3 + col) % colors.length]!;
          c.fillRect(16 + col * 34, 46 + r * 38, 24, 24);
        }
      }
      // Bottom dock
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.fillRect(10, h - 42, w - 20, 32);
    });
    const scrMat = ctx.makeMat('#ffffff', { map: phoneTex, emissive: '#38bdf8', emissiveIntensity: 0.25 });

    addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.46, 0.036), mats.dark, [0, 0.24, 0]);
    const scr = addMesh(bodyGroup, new THREE.BoxGeometry(0.21, 0.42, 0.012), scrMat, [0, 0.24, 0.016]);
    parts.lights.push(scr);
    // Dynamic island notch + rear triple camera module!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.075, 0.02, 0.016), mats.dark, [0, 0.42, 0.02]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.095, 0.095, 0.016), mats.metal, [-0.045, 0.38, -0.022]);
    for (const [cx, cy] of [[-0.068, 0.405], [-0.025, 0.405], [-0.045, 0.355]] as const) {
      addMesh(bodyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), mats.dark, [cx, cy, -0.028], [Math.PI / 2, 0, 0]);
    }
    return { interactHeight: 0.42, handHoldScale: 0.62 };
  }

  if (shape === 'equip_drill') {
    // Cordless Power Drill: pistol motor housing, cooling vents, red trigger, slide-in battery pack, keyed chuck, & rotating spiral bit!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.085, 0.085, 0.32, 14), mats.primary, [0, 0.32, 0], [Math.PI / 2, 0, 0]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.08, 0.24, 0.1), mats.dark, [0, 0.17, -0.04], [0.22, 0, 0]);
    // Red trigger button + chunky bottom battery pack
    addMesh(bodyGroup, new THREE.BoxGeometry(0.04, 0.06, 0.05), mats.red, [0, 0.23, 0.04]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.09, 0.2), mats.dark, [0, 0.05, -0.04]);
    addMesh(bodyGroup, new THREE.BoxGeometry(0.145, 0.03, 0.205), mats.yellow, [0, 0.07, -0.04]);
    // Keyed metallic chuck + spinning spiral drill bit!
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.07, 0.1, 12), mats.dark, [0, 0.32, 0.2], [Math.PI / 2, 0, 0]);
    const bit = new THREE.Group();
    bit.position.set(0, 0.32, 0.25);
    bodyGroup.add(bit);
    addMesh(bit, new THREE.CylinderGeometry(0.018, 0.022, 0.26, 8), mats.chrome, [0, 0, 0.13], [Math.PI / 2, 0, 0]);
    addMesh(bit, new THREE.TorusGeometry(0.024, 0.008, 6, 12), mats.dark, [0, 0, 0.08]);
    addMesh(bit, new THREE.TorusGeometry(0.022, 0.008, 6, 12), mats.dark, [0, 0, 0.17]);
    parts.rotors.push(bit);
    return { interactHeight: 0.45, handHoldScale: 0.62 };
  }

  if (shape === 'equip_pump') {
    parts.groundedIdle = true;
    // Agricultural Water Pump: finned blue/green motor drum, cast volute head, flanged intake/outtake pipes, pressure gauge & live animated water arc!
    addMesh(bodyGroup, new THREE.BoxGeometry(0.56, 0.05, 0.34), mats.dark, [0, 0.025, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.16, 0.16, 0.36, 16), mats.primary, [-0.08, 0.23, 0], [0, 0, Math.PI / 2]);
    // Cooling fins around motor
    for (let i = -3; i <= 3; i++) {
      addMesh(bodyGroup, new THREE.TorusGeometry(0.165, 0.012, 6, 16), mats.secondary, [-0.08 + i * 0.045, 0.23, 0], [0, Math.PI / 2, 0]);
    }
    // Volute pump chamber + vertical flanged discharge pipe + water stream arc
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.19, 0.19, 0.12, 16), mats.metal, [0.16, 0.24, 0], [0, 0, Math.PI / 2]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.28, 12), mats.metal, [0.16, 0.44, 0]);
    addMesh(bodyGroup, new THREE.CylinderGeometry(0.085, 0.085, 0.025, 12), mats.dark, [0.16, 0.56, 0]);
    const jet = addMesh(bodyGroup, new THREE.TorusGeometry(0.22, 0.036, 10, 18, Math.PI), mats.emissiveBlue, [0.38, 0.56, 0]);
    parts.lights.push(jet);
    // 5 animated water stream droplets shooting along the parabolic discharge arc
    for (let d = 0; d < 5; d++) {
      const drop = addMesh(bodyGroup, new THREE.SphereGeometry(0.044, 8, 6), mats.glass, [0.38, 0.78, 0]);
      drop.castShadow = false;
      drop.userData = {
        kind: 'arc',
        baseX: 0.38,
        baseY: 0.56,
        baseZ: 0,
        arcR: 0.22,
        phase: d / 5,
        baseScale: 1,
      };
      parts.waterStreams.push(drop);
    }
    // Splash foam where stream hits ground at x = 0.60
    const splashMat = ctx.makeMat('#e0f2fe', { roughness: 0.3, transparent: true, opacity: 0.72 });
    const splash = addMesh(bodyGroup, new THREE.SphereGeometry(0.075, 8, 6), splashMat, [0.6, 0.06, 0]);
    splash.castShadow = false;
    splash.userData = { kind: 'splash', baseX: 0.6, baseY: 0.06, baseZ: 0, phase: 0.25, baseScale: 0.9 };
    parts.waterStreams.push(splash);
    return { interactHeight: 0.55, handHoldScale: 0.25 };
  }

  // Office Printer (Máy In Văn Phòng): paper feed tray w/ paper stack, LCD panel, buttons, output slot w/ printed document!
  addMesh(bodyGroup, new THREE.BoxGeometry(0.66, 0.26, 0.48), mats.white, [0, 0.14, 0]);
  addMesh(bodyGroup, new THREE.BoxGeometry(0.68, 0.06, 0.5), mats.dark, [0, 0.26, 0]);
  // Angled rear paper feeder + stack of white sheets
  addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.24, 0.04), mats.dark, [0, 0.34, -0.18], [-0.28, 0, 0]);
  addMesh(bodyGroup, new THREE.BoxGeometry(0.36, 0.22, 0.03), mats.white, [0, 0.35, -0.155], [-0.28, 0, 0]);
  // Front LCD display + status LEDs
  const lcd = addMesh(bodyGroup, new THREE.BoxGeometry(0.14, 0.06, 0.02), mats.emissiveBlue, [0.2, 0.22, 0.245], [-0.35, 0, 0]);
  parts.lights.push(lcd);
  addMesh(bodyGroup, new THREE.SphereGeometry(0.015, 8, 8), mats.green, [0.06, 0.21, 0.248]);
  // Output slot + printed document with visible text lines!
  addMesh(bodyGroup, new THREE.BoxGeometry(0.42, 0.05, 0.04), mats.dark, [-0.04, 0.1, 0.235]);
  const paper = new THREE.Group();
  paper.position.set(-0.04, 0.095, 0.24);
  bodyGroup.add(paper);
  addMesh(paper, new THREE.BoxGeometry(0.34, 0.012, 0.24), mats.white, [0, 0, 0.1]);
  for (let l = 0; l < 4; l++) {
    addMesh(paper, new THREE.BoxGeometry(0.24, 0.015, 0.018), mats.dark, [0, 0.002, 0.04 + l * 0.045]);
  }
  parts.swayParts.push(paper);
  return { interactHeight: 0.45, handHoldScale: 0.24 };
}
