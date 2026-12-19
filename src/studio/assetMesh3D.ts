import * as THREE from 'three';
import type {
  AssetAnimationState,
  GraphicStyle,
  StudioAsset,
} from './assetLibrary';
import { svgToDataUrl } from './assetRenderer';
import {
  addMesh,
  createMaterialSet,
  type Asset3DRigParts,
  type BuildContext3D,
  type CategoryBuildMetrics,
} from './mesh3d/common';
import { buildAnimal3D } from './mesh3d/animals3D';
import { buildVehicle3D } from './mesh3d/vehicles3D';
import { buildToolOrEquipment3D } from './mesh3d/toolsEquip3D';
import { buildPlantPropFurnEnv3D } from './mesh3d/plantsPropsFurnEnv3D';
import { buildThemedPackAsset3D } from './mesh3d/themedPacks3D';

export type { Asset3DRigParts };

export interface BuiltAsset3D {
  root: THREE.Group;
  parts: Asset3DRigParts;
  /** Suggested vertical seat height in local unscaled meters (for chairs, sofas, beds) */
  seatHeight: number;
  /** Suggested interaction target height in local unscaled meters */
  interactHeight: number;
  /** Hand grip local offset & rotation when held in Actor3DRig rightHandGroup */
  handHoldScale: number;
  handHoldOffset: THREE.Vector3;
  handHoldEuler: THREE.Euler;
  /** Selection ground ring (hidden during exports) */
  selectionRing: THREE.Mesh;
  dispose: () => void;
}

function buildTexturedStandee3D(
  asset: StudioAsset,
  ctx: BuildContext3D,
  variantId?: string
): void {
  const { mats, bodyGroup, textures } = ctx;
  const variant = variantId
    ? asset.variants.find((v) => v.id === variantId)
    : asset.variants[0];
  const src =
    asset.sourceKind === 'svg' && (variant?.svgCode || asset.svgCode)
      ? svgToDataUrl(variant?.svgCode || asset.svgCode || '')
      : asset.sourceDataUrl || (asset.svgCode ? svgToDataUrl(asset.svgCode) : '');

  const ratio = Math.max(0.45, Math.min(2.2, asset.defaultWidth / Math.max(1, asset.defaultHeight)));
  const h = 0.92;
  const w = h * ratio;

  // Grounded circular pedestal so imported PNG/SVG/AI art stands cleanly in 3D space
  addMesh(
    bodyGroup,
    new THREE.CylinderGeometry(w * 0.34, w * 0.38, 0.05, 18),
    mats.secondary,
    [0, 0.025, 0]
  );

  const cardMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.62,
    metalness: 0.04,
    transparent: true,
    alphaTest: 0.18,
    side: THREE.DoubleSide,
  });
  mats.all.push(cardMat);

  if (src && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      if (asset.style === 'pixel_art') {
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
      }
      tex.needsUpdate = true;
      textures.push(tex);
      cardMat.map = tex;
      cardMat.needsUpdate = true;
    };
    img.src = src;
  }

  addMesh(bodyGroup, new THREE.PlaneGeometry(w, h), cardMat, [0, h * 0.5 + 0.04, 0]);
}

/**
 * Builds a high-detail, bespoke, multi-part 3D model for any StudioAsset
 * across all 8 categories (82 unique silhouettes + imported PNG/SVG/AI standees),
 * grounded with pivot at bottom-center (y = 0).
 */
export function buildAssetMesh3D(
  asset: StudioAsset,
  options?: {
    styleOverride?: GraphicStyle;
    variantId?: string;
    instanceId?: string;
  }
): BuiltAsset3D {
  const style = options?.styleOverride ?? asset.style;
  const variant = options?.variantId
    ? asset.variants.find((v) => v.id === options.variantId)
    : asset.variants[0];

  const primaryHex = variant?.primaryColor ?? asset.primaryColor;
  const secondaryHex = variant?.secondaryColor ?? asset.secondaryColor;
  const accentHex = variant?.accentColor ?? asset.accentColor;

  const mats = createMaterialSet(primaryHex, secondaryHex, accentHex, style);
  const textures: THREE.Texture[] = [];

  const root = new THREE.Group();
  root.name = `shared_asset_3d_${asset.assetId}`;
  if (options?.instanceId) {
    root.userData.placedInstanceId = options.instanceId;
  }
  root.userData.assetId = asset.assetId;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft contact grounding shadow disc at y = 0.009
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#09090d',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  mats.all.push(shadowMat);
  const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.009;
  root.add(shadowMesh);

  // Selection ring on ground (only visible when selected in Stage editor, hidden in exports/thumbs)
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ffd84a',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mats.all.push(ringMat);
  const selectionRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 28), ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.018;
  selectionRing.visible = false;
  root.add(selectionRing);

  const parts: Asset3DRigParts = {
    bodyGroup,
    legs: [],
    wings: [],
    wheels: [],
    rotors: [],
    swayParts: [],
    doors: [],
    emissiveMaterials: [mats.emissive, mats.emissiveRed, mats.emissiveBlue, mats.emissiveWarm],
    lights: [],
  };

  const buildCtx: BuildContext3D = {
    mats,
    parts,
    bodyGroup,
    shadowMesh,
    textures,
    primaryHex,
    secondaryHex,
    accentHex,
    style,
    makeMat: (color, opts) => {
      const matParams: THREE.MeshStandardMaterialParameters = {
        color,
        roughness: opts?.roughness ?? mats.baseRough,
        metalness: opts?.metalness ?? 0.06,
        flatShading: mats.flatShading,
        map: opts?.map ?? null,
        transparent: opts?.transparent ?? false,
        opacity: opts?.opacity ?? 1,
        side: opts?.side ?? THREE.FrontSide,
      };
      if (opts?.emissive !== undefined) {
        matParams.emissive = new THREE.Color(opts.emissive);
        matParams.emissiveIntensity = opts.emissiveIntensity ?? 0.4;
      }
      const m = new THREE.MeshStandardMaterial(matParams);
      mats.all.push(m);
      if (opts?.emissive !== undefined) {
        parts.emissiveMaterials.push(m);
      }
      return m;
    },
    makeCanvasTexture: (width, height, draw) => {
      if (typeof document === 'undefined') return null;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const c = canvas.getContext('2d');
        if (!c) return null;
        draw(c, width, height);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        if (style === 'pixel_art') {
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.NearestFilter;
        }
        tex.needsUpdate = true;
        textures.push(tex);
        return tex;
      } catch {
        return null;
      }
    },
  };

  let metrics: CategoryBuildMetrics = {};
  const shape = asset.shapeKind;

  if (
    asset.sourceKind === 'image' ||
    asset.sourceKind === 'svg' ||
    asset.sourceKind === 'spritesheet'
  ) {
    buildTexturedStandee3D(asset, buildCtx, options?.variantId);
    metrics = { interactHeight: 0.55, handHoldScale: 0.38 };
  } else {
    const themedMetrics = buildThemedPackAsset3D(shape, buildCtx);
    if (themedMetrics) {
      metrics = themedMetrics;
    } else if (shape.startsWith('animal_')) {
      metrics = buildAnimal3D(shape, buildCtx);
    } else if (shape.startsWith('vehicle_')) {
      metrics = buildVehicle3D(shape, buildCtx);
    } else if (shape.startsWith('tool_') || shape.startsWith('equip_')) {
      metrics = buildToolOrEquipment3D(shape, buildCtx);
    } else {
      metrics = buildPlantPropFurnEnv3D(shape, buildCtx);
    }
  }

  // Tag every child mesh with instanceId for O(1) raycasting selection
  if (options?.instanceId) {
    root.traverse((obj) => {
      obj.userData.placedInstanceId = options.instanceId;
    });
  }

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    for (const m of mats.all) m.dispose();
    for (const tex of textures) tex.dispose();
  };

  return {
    root,
    parts,
    seatHeight: metrics.seatHeight ?? 0.44,
    interactHeight: metrics.interactHeight ?? 0.65,
    handHoldScale: metrics.handHoldScale ?? 0.42,
    handHoldOffset: new THREE.Vector3(...(metrics.handHoldOffset ?? [0, -0.02, 0.08])),
    handHoldEuler: new THREE.Euler(...(metrics.handHoldEuler ?? [0.15, 0, 0])),
    selectionRing,
    dispose,
  };
}

/**
 * Deterministic zero-GC per-frame 3D animation for any built Shared Asset 3D rig.
 */
export function animateAssetMesh3D(
  built: BuiltAsset3D,
  state: AssetAnimationState,
  frame: number,
  fps: number,
  speed = 1
): void {
  const t = (frame / Math.max(1, fps)) * speed;
  const { parts } = built;

  const isMoving = state === 'move' || state === 'walk' || state === 'run';
  const speedMul = state === 'run' ? 2.1 : isMoving ? 1.4 : 1;
  const phase = t * 5.2 * speedMul;

  // Body vertical bounce / hop / breathing
  if (state === 'jump') {
    parts.bodyGroup.position.y = Math.abs(Math.sin(t * 5.5)) * 0.42;
  } else if (isMoving) {
    parts.bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.055;
  } else {
    parts.bodyGroup.position.y = Math.sin(t * 2.5) * 0.014;
  }

  // Whole body spin if rotate state and no dedicated rotor/wheels
  if (state === 'rotate' && parts.rotors.length === 0 && parts.wheels.length === 0) {
    parts.bodyGroup.rotation.y = t * 3.2;
  } else {
    parts.bodyGroup.rotation.y = 0;
  }

  // Quadruped / bird leg stride
  parts.legs.forEach((leg, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1;
    leg.rotation.x = isMoving
      ? Math.sin(phase) * 0.52 * dir
      : state === 'interact'
        ? Math.sin(t * 7) * 0.2 * dir
        : 0;
  });

  // Tail wag
  if (parts.tail) {
    parts.tail.rotation.y =
      Math.sin(t * (state === 'interact' || state === 'run' ? 14 : 5.5)) *
      (state === 'interact' ? 0.6 : 0.26);
  }

  // Head nod / curiosity tilt
  if (parts.head) {
    parts.head.rotation.x =
      state === 'interact' ? Math.sin(t * 6) * 0.2 : Math.sin(t * 2.2) * 0.045;
    parts.head.rotation.z = state === 'interact' ? Math.sin(t * 3.5) * 0.14 : 0;
  }

  // Wings / fins flap
  parts.wings.forEach((wing, idx) => {
    const side = idx % 2 === 0 ? -1 : 1;
    const flapSpeed = isMoving || state === 'interact' ? 18 : 10;
    wing.rotation.z = side * (0.2 + Math.sin(t * flapSpeed) * 0.52);
  });

  // Wheels spin
  parts.wheels.forEach((w) => {
    w.rotation.x = isMoving || state === 'rotate' ? t * 9.5 : 0;
  });

  // Rotors (fan blades, washing drum, sun rays, clock hands, drill bit, ball)
  parts.rotors.forEach((r) => {
    const active = state !== 'deactivate';
    r.rotation.z = active ? t * (state === 'activate' || state === 'rotate' ? 12 : 4.5) : 0;
  });

  // Swaying foliage / clouds / ripples / steam
  parts.swayParts.forEach((s) => {
    s.rotation.z = Math.sin(t * (state === 'interact' ? 5.2 : 2.1)) * 0.07;
  });

  // Hinged doors / gift lids / laptop lids
  parts.doors.forEach((d) => {
    d.rotation.y = state === 'interact' || state === 'activate' ? -0.95 : 0;
  });

  // Emissive lights / screens / fire flicker
  const isLit = state !== 'deactivate';
  for (const em of parts.emissiveMaterials) {
    em.emissiveIntensity = isLit
      ? state === 'activate'
        ? 1.0 + Math.sin(t * 14) * 0.32
        : 0.62
      : 0.02;
  }
  parts.lights.forEach((l) => {
    if (state === 'activate') {
      const pulse = 1 + Math.sin(t * 14) * 0.07;
      l.scale.set(pulse, pulse, pulse);
    } else {
      l.scale.set(1, 1, 1);
    }
  });
}
