import * as THREE from 'three';
import type { GraphicStyle } from '../assetLibrary';

export interface Asset3DRigParts {
  bodyGroup: THREE.Group;
  bodyPivot?: THREE.Object3D;
  head?: THREE.Object3D;
  jaw?: THREE.Object3D;
  tongue?: THREE.Object3D;
  ears?: THREE.Object3D[];
  barkWave?: THREE.Object3D;
  tail?: THREE.Object3D;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  wheels: THREE.Object3D[];
  rotors: THREE.Object3D[];
  swayParts: THREE.Object3D[];
  doors: THREE.Object3D[];
  umbrellaPanels?: THREE.Object3D[];
  umbrellaSlider?: THREE.Object3D;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  lights: THREE.Object3D[];
  /** Rising smoke / steam / vapor puffs (animated deterministically upward with curl & expansion) */
  smokePlumes: THREE.Object3D[];
  /** Flickering fire tongues & rising glowing embers/sparks */
  fireFlames: THREE.Object3D[];
  /** Flowing water elements (cascade streaks, arc jets, splash droplets, expanding ripples, floating items) */
  waterStreams: THREE.Object3D[];
  /** Keep grounded floor-standing objects firmly planted at y = 0 in idle/active states (no floating bob) */
  groundedIdle?: boolean;
}

export interface MaterialSet {
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  pink: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
  blue: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  emissive: THREE.MeshStandardMaterial;
  emissiveRed: THREE.MeshStandardMaterial;
  emissiveBlue: THREE.MeshStandardMaterial;
  emissiveWarm: THREE.MeshStandardMaterial;
  flatShading: boolean;
  baseRough: number;
  all: THREE.Material[];
}

export interface BuildContext3D {
  mats: MaterialSet;
  parts: Asset3DRigParts;
  bodyGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  textures: THREE.Texture[];
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  style: GraphicStyle;
  makeMat: (
    color: string | number,
    opts?: {
      roughness?: number;
      metalness?: number;
      map?: THREE.Texture | null;
      emissive?: string | number;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      side?: THREE.Side;
    }
  ) => THREE.MeshStandardMaterial;
  makeCanvasTexture: (
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ) => THREE.CanvasTexture | null;
}

export interface CategoryBuildMetrics {
  seatHeight?: number;
  interactHeight?: number;
  handHoldScale?: number;
  handHoldOffset?: [number, number, number];
  handHoldEuler?: [number, number, number];
}

export function createMaterialSet(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  style: GraphicStyle
): MaterialSet {
  const flatShading = style === 'pixel_art';
  const baseRough =
    style === 'hand_drawn'
      ? 0.86
      : style === 'flat_design'
        ? 0.74
        : style === 'vector_2d'
          ? 0.42
          : 0.56;

  const all: THREE.Material[] = [];
  const make = (
    color: string | number,
    roughness = baseRough,
    metalness = 0.05,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {}
  ) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      flatShading,
      ...extra,
    });
    all.push(m);
    return m;
  };

  const primary = make(primaryHex, baseRough, 0.06);
  const secondary = make(secondaryHex, Math.min(0.92, baseRough + 0.08), 0.06);
  const accent = make(accentHex, Math.max(0.28, baseRough - 0.12), 0.14);
  const dark = make('#1b202b', 0.64, 0.12);
  const metal = make('#94a3b8', 0.32, 0.72);
  const chrome = make('#e2e8f0', 0.18, 0.88);
  const glass = make('#7dd3fc', 0.12, 0.15, { transparent: true, opacity: 0.72 });
  const white = make('#f8fafc', 0.48, 0.02);
  const cream = make('#fef3c7', 0.62, 0.02);
  const pink = make('#f472b6', 0.54, 0.02);
  const red = make('#dc2626', 0.42, 0.08);
  const yellow = make('#facc15', 0.44, 0.08);
  const blue = make('#2563eb', 0.44, 0.08);
  const green = make('#16a34a', 0.62, 0.04);
  const wood = make('#8b5a2b', 0.76, 0.04);
  const emissive = make(accentHex, 0.3, 0.08, {
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.85,
  });
  const emissiveRed = make('#ef4444', 0.25, 0.1, {
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 0.95,
  });
  const emissiveBlue = make('#38bdf8', 0.25, 0.1, {
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 0.95,
  });
  const emissiveWarm = make('#fef08a', 0.25, 0.05, {
    emissive: new THREE.Color('#fde047'),
    emissiveIntensity: 0.95,
  });

  return {
    primary,
    secondary,
    accent,
    dark,
    metal,
    chrome,
    glass,
    white,
    cream,
    pink,
    red,
    yellow,
    blue,
    green,
    wood,
    emissive,
    emissiveRed,
    emissiveBlue,
    emissiveWarm,
    flatShading,
    baseRough,
    all,
  };
}

export function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Adds expressive glossy 3D eyes with white sclera, colored iris/dark pupil, and crisp catchlight dot.
 */
export function addExpressiveEyes(
  parent: THREE.Object3D,
  mats: MaterialSet,
  opts: {
    x: number;
    y: number;
    z: number;
    radius?: number;
    irisMat?: THREE.Material;
    brow?: boolean;
    angryBrow?: boolean;
  }
): void {
  const r = opts.radius ?? 0.036;
  for (const side of [-1, 1]) {
    // White sclera
    addMesh(parent, new THREE.SphereGeometry(r, 12, 10), mats.white, [
      side * opts.x,
      opts.y,
      opts.z,
    ]);
    // Iris / pupil
    addMesh(
      parent,
      new THREE.SphereGeometry(r * 0.66, 10, 8),
      opts.irisMat ?? mats.dark,
      [side * opts.x * 1.03, opts.y, opts.z + r * 0.56]
    );
    if (opts.irisMat) {
      addMesh(parent, new THREE.SphereGeometry(r * 0.38, 8, 8), mats.dark, [
        side * opts.x * 1.04,
        opts.y,
        opts.z + r * 0.88,
      ]);
    }
    // Crisp specular catchlight dot
    addMesh(parent, new THREE.SphereGeometry(r * 0.24, 6, 6), mats.white, [
      side * opts.x + r * 0.22,
      opts.y + r * 0.28,
      opts.z + r * 0.96,
    ]);
    if (opts.brow || opts.angryBrow) {
      addMesh(
        parent,
        new THREE.BoxGeometry(r * 2.1, r * 0.42, r * 0.42),
        mats.dark,
        [side * opts.x, opts.y + r * 1.28, opts.z + r * 0.28],
        [0, 0, opts.angryBrow ? -side * 0.32 : side * 0.1]
      );
    }
  }
}

/**
 * Adds fine 3D whiskers protruding from both cheeks of felines, mice, rabbits, tigers.
 */
export function addWhiskers(
  parent: THREE.Object3D,
  mats: MaterialSet,
  opts: { x: number; y: number; z: number; length?: number; colorMat?: THREE.Material }
): void {
  const len = opts.length ?? 0.13;
  const mat = opts.colorMat ?? mats.white;
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      addMesh(
        parent,
        new THREE.CylinderGeometry(0.004, 0.0025, len, 5),
        mat,
        [side * (opts.x + len * 0.42), opts.y + i * 0.018, opts.z],
        [0, -side * 0.18, Math.PI / 2 + side * i * 0.16]
      );
    }
  }
}

/**
 * Detailed 3D automotive wheel with tread bevel, alloy rim, 5 lug bolts, and hubcap.
 */
export function buildDetailedWheel3D(
  mats: MaterialSet,
  radius: number,
  width: number,
  opts?: { rimMat?: THREE.Material; hubMat?: THREE.Material; lugged?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  // Main rubber tire
  addMesh(
    g,
    new THREE.CylinderGeometry(radius, radius, width, 20),
    mats.dark,
    [0, 0, 0],
    [0, 0, Math.PI / 2]
  );
  // Rounded sidewall torus for realistic profile
  addMesh(
    g,
    new THREE.TorusGeometry(radius * 0.86, Math.min(radius * 0.16, width * 0.34), 8, 20),
    mats.dark,
    [0, 0, 0],
    [0, Math.PI / 2, 0]
  );
  // Alloy rim drum
  const rimM = opts?.rimMat ?? mats.chrome;
  addMesh(
    g,
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 1.04, 16),
    rimM,
    [0, 0, 0],
    [0, 0, Math.PI / 2]
  );
  // Center hubcap
  const hubM = opts?.hubMat ?? mats.accent;
  addMesh(
    g,
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.24, width * 1.14, 12),
    hubM,
    [0, 0, 0],
    [0, 0, Math.PI / 2]
  );
  // 5 rim spokes / bolts so wheel rotation is super legible
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    addMesh(
      g,
      new THREE.BoxGeometry(width * 1.1, radius * 0.12, radius * 0.46),
      mats.dark,
      [0, Math.sin(a) * radius * 0.26, Math.cos(a) * radius * 0.26],
      [a, 0, 0]
    );
  }
  // Optional heavy tractor tread lugs
  if (opts?.lugged) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      addMesh(
        g,
        new THREE.BoxGeometry(width * 1.06, radius * 0.14, radius * 0.12),
        mats.dark,
        [0, Math.sin(a) * radius * 0.99, Math.cos(a) * radius * 0.99],
        [-a, 0, 0]
      );
    }
  }
  return g;
}

/**
 * Helper to create a curved tube along 3D control points (horns, tails, trunks, handlebars, pipes).
 */
export function addCurvedTube(
  parent: THREE.Object3D,
  points: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  tubularSegments = 14,
  radialSegments = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return addMesh(parent, geo, mat);
}
