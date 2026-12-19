/**
 * B2 + B3 + B4 — ARCHITECTURAL KIT: TRUE RECESSED DOOR FRAME & PORTAL ROOM
 * Panel door (cửa panô gỗ) swung open at `doorOpenDeg` + enclosed dimly-lit portal room
 * behind every interior door so no opening ever reveals void (B-G7).
 */
import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import { SCENE_TOKENS } from '../../../studio-core/src/tokens/scene.tokens';

export function createTrueDoorFrame(params: {
  id: string;
  widthM: number;
  heightM: number;
  wallThicknessM: number;
  woodHex: string;
  accentHex: string;
  doorOpenDeg: number;
  isArchway: boolean;
}): THREE.Group {
  const { id, widthM, heightM, wallThicknessM, woodHex, accentHex, doorOpenDeg, isArchway } = params;
  const g = new THREE.Group();
  g.name = `door_frame_${id}`;
  const frameDepth = Math.max(0.18, wallThicknessM + 0.04);
  const jambT = 0.075;
  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });
  const panelMat = createStyleToonMaterial({ color: '#69442a', layer: 'back' });
  const brassMat = createStyleToonMaterial({ color: accentHex, layer: 'back' });

  // Left & right jambs
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, heightM, frameDepth), woodMat);
    jamb.position.set(side * (widthM * 0.5 - jambT * 0.35), heightM * 0.5, 0);
    jamb.name = `${id}_jamb_${side < 0 ? 'l' : 'r'}`;
    g.add(jamb);
  }

  // Top lintel
  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.14, 0.095, frameDepth + 0.03),
    woodMat
  );
  lintel.position.set(0, heightM + 0.03, 0);
  lintel.name = `${id}_lintel`;
  g.add(lintel);

  // Wooden threshold strip
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(widthM, 0.025, frameDepth), woodMat);
  thresh.position.set(0, 0.0125, 0);
  thresh.name = `${id}_threshold`;
  g.add(thresh);

  // Panel door leaf (swung outward into portal room / exterior so it never clips stageMarks)
  if (!isArchway) {
    const leafW = widthM - jambT * 1.4;
    const leafH = heightM - 0.04;
    const pivot = new THREE.Group();
    pivot.position.set(-leafW * 0.5, 0.02, -frameDepth * 0.25);
    pivot.rotation.y = (doorOpenDeg * Math.PI) / 180;
    pivot.name = `${id}_leaf_pivot`;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.042), woodMat);
    leaf.position.set(leafW * 0.5, leafH * 0.5, 0);
    leaf.name = `${id}_leaf`;
    pivot.add(leaf);

    // Raised wooden panels (panô)
    for (const py of [leafH * 0.28, leafH * 0.70]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.68, leafH * 0.32, 0.056), panelMat);
      panel.position.set(leafW * 0.5, py, 0);
      panel.name = `${id}_panel_${Math.round(py * 10)}`;
      pivot.add(panel);
    }

    // Brass handle
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), brassMat);
    handle.position.set(leafW * 0.86, 0.96, 0.04);
    handle.name = `${id}_handle`;
    pivot.add(handle);

    g.add(pivot);
  }

  return g;
}

/**
 * B3 — Enclosed Portal Room (>= 2.2 × 2.6 × 3.2 m) placed behind interior doors so
 * openings NEVER expose clear-color void (B-G7) and add genuine spatial depth!
 */
export function createPortalRoom(params: {
  id: string;
  wallHex: string;
  floorHex: string;
  woodHex: string;
  glowHex: string;
}): THREE.Group {
  const { id, wallHex, floorHex, woodHex, glowHex } = params;
  const g = new THREE.Group();
  g.name = `portal_room_${id}`;
  const { w, h, d } = SCENE_TOKENS.arch.portalRoomMinDims;

  const wallMat = createStyleToonMaterial({ color: wallHex, layer: 'back' });
  wallMat.color.multiplyScalar(0.76);
  wallMat.side = THREE.FrontSide;
  const floorMat = createStyleToonMaterial({ color: floorHex, layer: 'back' });
  floorMat.color.multiplyScalar(0.72);
  floorMat.side = THREE.FrontSide;
  const woodMat = createStyleToonMaterial({ color: woodHex, layer: 'back' });
  woodMat.side = THREE.FrontSide;
  const glowMat = createStyleToonMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.55,
    layer: 'back',
  });

  // Floor extending into -Z (behind wall)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(0, 0.005, -d * 0.5);
  floor.name = `portal_floor_${id}`;
  floor.userData.nonColliding = true;
  g.add(floor);

  // Ceiling
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), woodMat);
  ceil.rotation.x = Math.PI * 0.5;
  ceil.position.set(0, h, -d * 0.5);
  ceil.name = `portal_ceil_${id}`;
  ceil.userData.nonColliding = true;
  g.add(ceil);

  // Back wall
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
  back.position.set(0, h * 0.5, -d);
  back.name = `portal_back_${id}`;
  back.userData.nonColliding = true;
  g.add(back);

  // Side walls
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat);
    sw.rotation.y = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    sw.position.set(side * w * 0.5, h * 0.5, -d * 0.5);
    sw.name = `portal_side_${id}_${side < 0 ? 'l' : 'r'}`;
    sw.userData.nonColliding = true;
    g.add(sw);
  }

  // Dim warm hanging lantern inside portal room for depth cue
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.22, 8), glowMat);
  lantern.position.set(0, h - 0.55, -d * 0.6);
  lantern.name = `portal_lantern_${id}`;
  lantern.userData.nonColliding = true;
  g.add(lantern);

  // Small distant hallway bench silhouette inside portal room
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.34), woodMat);
  bench.position.set(0, 0.22, -d + 0.38);
  bench.name = `portal_bench_${id}`;
  bench.userData.nonColliding = true;
  g.add(bench);

  return g;
}
