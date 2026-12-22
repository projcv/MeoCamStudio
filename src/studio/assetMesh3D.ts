import * as THREE from 'three';
import { configureStandardTexture } from '../../studio-core/src/engine/textureFiltering';
import { getSharedBlobShadowTexture } from '../../studio-core/src/engine/toonMaterials';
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
import { buildExplainerPackAsset3D } from './mesh3d/explainerPacks3D';
import { buildLifestylePackAsset3D } from './mesh3d/lifestylePacks3D';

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

  // Soft radial contact grounding shadow decal at y = 0.005 with polygonOffset (zero Z-fighting)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSharedBlobShadowTexture(),
    color: '#ffffff',
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mats.all.push(shadowMat);
  const shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.005;
  shadowMesh.renderOrder = 2;
  shadowMesh.name = 'contact_shadow';
  shadowMesh.userData = { isContactShadow: true, nonColliding: true, ignoreCameraOcclusion: true };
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
    ears: [],
    legs: [],
    wings: [],
    wheels: [],
    rotors: [],
    swayParts: [],
    doors: [],
    umbrellaPanels: [],
    emissiveMaterials: [mats.emissive, mats.emissiveRed, mats.emissiveBlue, mats.emissiveWarm],
    lights: [],
    smokePlumes: [],
    fireFlames: [],
    waterStreams: [],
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
        configureStandardTexture(tex, {
          isColorMap: true,
          repeat: false,
          pixelArt: style === 'pixel_art',
        });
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
    const themedMetrics =
      buildExplainerPackAsset3D(shape, buildCtx) ??
      buildLifestylePackAsset3D(shape, buildCtx) ??
      buildThemedPackAsset3D(shape, buildCtx);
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

  // Forward semantic interaction anchors & hollow cabin metadata from bodyGroup onto root
  if (bodyGroup.userData.anchors) {
    root.userData.anchors = bodyGroup.userData.anchors;
  }
  if (bodyGroup.userData.hasHollowCabin) {
    root.userData.hasHollowCabin = true;
    root.userData.driverSeatLocal = bodyGroup.userData.driverSeatLocal;
    root.userData.steeringLocal = bodyGroup.userData.steeringLocal;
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

  // Reset bodyGroup & bodyPivot cleanly on every frame (100% deterministic & idempotent)
  parts.bodyGroup.rotation.set(0, 0, 0);
  parts.bodyGroup.scale.set(1, 1, 1);

  const barkPulse = state === 'bark' ? Math.max(0, Math.sin(t * 11)) : 0;
  const pantOsc = state === 'pant' ? 0.5 + 0.5 * Math.sin(t * 16) : 0;

  const isGroundedStatic =
    Boolean(parts.groundedIdle) ||
    parts.wheels.length > 0 ||
    parts.doors.length > 0 ||
    parts.smokePlumes.length > 0 ||
    parts.fireFlames.length > 0 ||
    parts.waterStreams.length > 0;

  // Body vertical bounce / hop / breathing (grounded furniture, tables, vehicles, and elemental structures stay planted!)
  if (state === 'jump') {
    parts.bodyGroup.position.y = Math.abs(Math.sin(t * 5.5)) * 0.42;
  } else if (state === 'bark') {
    parts.bodyGroup.position.y = barkPulse * 0.085;
  } else if (state === 'sleep' || state === 'deactivate') {
    parts.bodyGroup.position.y = 0;
  } else if (state === 'roll_over') {
    // Gentle lateral roll sway on floor
    parts.bodyGroup.position.y = 0.02 + Math.abs(Math.sin(t * 3.0)) * 0.03;
  } else if (isMoving) {
    parts.bodyGroup.position.y =
      parts.wheels.length > 0
        ? Math.abs(Math.sin(phase * 1.5)) * 0.012
        : Math.abs(Math.sin(phase)) * 0.055;
  } else if (isGroundedStatic) {
    parts.bodyGroup.position.y = 0;
  } else {
    parts.bodyGroup.position.y = Math.sin(t * 2.5) * 0.014;
  }

  // Whole body spin if rotate state and no dedicated rotor/wheels
  if (state === 'rotate' && parts.rotors.length === 0 && parts.wheels.length === 0) {
    parts.bodyGroup.rotation.y = t * 3.2;
  }

  // Belly-centered animal bodyPivot (roll_over, sit, sleep, bark recoil)
  if (parts.bodyPivot) {
    const baseY = typeof parts.bodyPivot.userData.baseY === 'number' ? parts.bodyPivot.userData.baseY : 0.30;
    parts.bodyPivot.position.set(0, baseY, 0);
    parts.bodyPivot.rotation.set(0, 0, 0);
    parts.bodyPivot.scale.set(1, 1, 1);

    if (state === 'roll_over') {
      // Smooth full 360° playful ground roll + gentle side-to-side tummy wiggle
      const rollAngle = Math.sin(t * 2.4) * Math.PI * 1.15;
      parts.bodyPivot.rotation.z = rollAngle;
      parts.bodyPivot.position.x = Math.sin(t * 2.4) * 0.16;
      parts.bodyPivot.position.y = baseY - 0.05;
    } else if (state === 'sit') {
      // Hindquarters dip down cleanly, chest lifted proudly
      parts.bodyPivot.rotation.x = -0.36;
      parts.bodyPivot.position.y = baseY - 0.075;
    } else if (state === 'sleep') {
      // Curled down low on the floor with slow calm breathing
      const breath = 1 + Math.sin(t * 1.8) * 0.035;
      parts.bodyPivot.position.y = baseY - 0.125;
      parts.bodyPivot.rotation.z = 0.22;
      parts.bodyPivot.scale.set(breath, 1 / Math.sqrt(breath), breath);
    } else if (state === 'bark') {
      parts.bodyPivot.rotation.x = -barkPulse * 0.16;
    } else if (state === 'idle' || state === 'pant') {
      // Subtle living secondary breathing cycle so idle pets/animals never look frozen
      const breath = 1 + Math.sin(t * 2.6) * 0.024;
      parts.bodyPivot.scale.set(breath, 1 + Math.sin(t * 2.6) * 0.014, breath);
      parts.bodyPivot.position.y = baseY + Math.sin(t * 2.6) * 0.006;
    }
  } else if (state === 'roll_over') {
    // Fallback for quadrupeds without a dedicated bodyPivot
    parts.bodyGroup.rotation.z = Math.sin(t * 2.4) * 0.65;
  } else if (state === 'sit') {
    parts.bodyGroup.rotation.x = -0.24;
  } else if (state === 'sleep') {
    parts.bodyGroup.position.y = -0.06;
    parts.bodyGroup.rotation.z = 0.18;
  }

  // Quadruped / bird leg stride, sitting fold, rolling air-paddle, or tucked sleep
  parts.legs.forEach((leg, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1;
    const isFront = idx < 2;
    leg.rotation.z = 0;
    if (state === 'roll_over') {
      // Energetic happy paw-paddling in the air while rolling!
      leg.rotation.x = Math.sin(t * 14 + idx * 1.4) * 0.65;
      leg.rotation.z = dir * (0.25 + Math.sin(t * 10 + idx) * 0.2);
    } else if (state === 'sit') {
      leg.rotation.x = isFront ? 0.36 : -0.92;
    } else if (state === 'sleep') {
      leg.rotation.x = isFront ? 1.15 : -1.05;
    } else if (state === 'bark') {
      leg.rotation.x = isFront ? -barkPulse * 0.32 : 0.12;
    } else if (isMoving) {
      leg.rotation.x = Math.sin(phase) * 0.52 * dir;
    } else if (state === 'interact') {
      leg.rotation.x = Math.sin(t * 7) * 0.2 * dir;
    } else {
      leg.rotation.x = 0;
    }
  });

  // Tail wag
  if (parts.tail) {
    if (state === 'sleep') {
      parts.tail.rotation.y = Math.sin(t * 1.2) * 0.05;
    } else if (state === 'pant' || state === 'roll_over' || state === 'bark') {
      parts.tail.rotation.y = Math.sin(t * 18) * 0.72;
    } else if (state === 'sit' || state === 'eat') {
      parts.tail.rotation.y = Math.sin(t * 9) * 0.42;
    } else {
      parts.tail.rotation.y =
        Math.sin(t * (state === 'interact' || state === 'run' ? 14 : 5.5)) *
        (state === 'interact' ? 0.6 : 0.26);
    }
  }

  // Head nod / bark toss / pant bob / eat dip / sleep rest
  if (parts.head) {
    parts.head.rotation.y = 0;
    if (state === 'bark') {
      parts.head.rotation.x = -0.14 - barkPulse * 0.34;
      parts.head.rotation.z = Math.sin(t * 5.5) * 0.08;
    } else if (state === 'pant') {
      parts.head.rotation.x = 0.08 + pantOsc * 0.10;
      parts.head.rotation.z = Math.sin(t * 3.8) * 0.14;
    } else if (state === 'eat') {
      parts.head.rotation.x = 0.52 + Math.sin(t * 10) * 0.16;
      parts.head.rotation.z = Math.sin(t * 5) * 0.08;
    } else if (state === 'sit') {
      parts.head.rotation.x = 0.26 + Math.sin(t * 2.4) * 0.06;
      parts.head.rotation.z = Math.sin(t * 1.8) * 0.16;
    } else if (state === 'sleep') {
      parts.head.rotation.x = 0.42;
      parts.head.rotation.z = 0.26;
    } else if (state === 'roll_over') {
      parts.head.rotation.x = -0.12;
      parts.head.rotation.z = Math.sin(t * 4.8) * 0.18;
    } else {
      parts.head.rotation.x =
        state === 'interact' ? Math.sin(t * 6) * 0.2 : Math.sin(t * 2.2) * 0.045;
      parts.head.rotation.z = state === 'interact' ? Math.sin(t * 3.5) * 0.14 : 0;
    }
  }

  // Articulated lower jaw (opens on bark, pant, eat, roll_over)
  if (parts.jaw) {
    if (state === 'bark') {
      parts.jaw.rotation.x = 0.12 + barkPulse * 0.62;
    } else if (state === 'pant') {
      parts.jaw.rotation.x = 0.34 + pantOsc * 0.18;
    } else if (state === 'eat') {
      parts.jaw.rotation.x = 0.08 + Math.max(0, Math.sin(t * 11)) * 0.42;
    } else if (state === 'roll_over') {
      parts.jaw.rotation.x = 0.24;
    } else {
      parts.jaw.rotation.x = 0.04;
    }
  }

  // Articulated protruding pink tongue (pants rapidly on 'pant', peeks out on 'roll_over'/'bark')
  if (parts.tongue) {
    if (state === 'pant') {
      parts.tongue.visible = true;
      parts.tongue.scale.set(1.1, 1.35 + pantOsc * 0.35, 1.1);
      parts.tongue.rotation.x = 0.25 + pantOsc * 0.32;
    } else if (state === 'roll_over' || state === 'interact') {
      parts.tongue.visible = true;
      parts.tongue.scale.set(1.0, 1.15, 1.0);
      parts.tongue.rotation.x = 0.15 + Math.sin(t * 9) * 0.16;
    } else if (state === 'bark') {
      parts.tongue.visible = true;
      parts.tongue.scale.set(0.9, 0.95, 0.9);
      parts.tongue.rotation.x = barkPulse * 0.22;
    } else if (state === 'sleep' || state === 'eat') {
      parts.tongue.visible = false;
    } else {
      parts.tongue.visible = true;
      parts.tongue.scale.set(0.85, 0.78, 0.85);
      parts.tongue.rotation.x = 0.05;
    }
  }

  // Articulated ears (perk on bark/sit, bounce on pant/run, droop on sleep)
  if (parts.ears && parts.ears.length > 0) {
    for (const ear of parts.ears) {
      const side = typeof ear.userData.side === 'number' ? ear.userData.side : 1;
      const baseRx = typeof ear.userData.baseRotX === 'number' ? ear.userData.baseRotX : 0;
      const baseRz = typeof ear.userData.baseRotZ === 'number' ? ear.userData.baseRotZ : 0;
      if (state === 'sleep') {
        ear.rotation.set(baseRx - 0.32, 0, baseRz - side * 0.42);
      } else if (state === 'bark') {
        ear.rotation.set(baseRx + barkPulse * 0.22, 0, baseRz + side * barkPulse * 0.18);
      } else if (state === 'pant' || isMoving) {
        const bounce = Math.sin(t * 14) * 0.14;
        ear.rotation.set(baseRx + bounce, 0, baseRz - side * bounce * 0.8);
      } else if (state === 'sit') {
        ear.rotation.set(baseRx + 0.1, 0, baseRz + side * 0.12);
      } else {
        ear.rotation.set(baseRx + Math.sin(t * 2.5) * 0.04, 0, baseRz);
      }
    }
  }

  // Cartoon acoustic bark/roar rings
  if (parts.barkWave) {
    if (state === 'bark' && barkPulse > 0.15) {
      parts.barkWave.visible = true;
      const s = 0.65 + barkPulse * 0.85;
      parts.barkWave.scale.set(s, s, s);
    } else {
      parts.barkWave.visible = false;
      parts.barkWave.scale.set(1, 1, 1);
    }
  }

  // Articulated 8-rib umbrella canopy (open / close / smooth interact cycle)
  if (parts.umbrellaPanels && parts.umbrellaPanels.length > 0) {
    let openFactor = 1; // 1 = wide open dome, 0 = tightly folded along shaft
    if (state === 'close' || state === 'deactivate') {
      openFactor = 0;
    } else if (state === 'open' || state === 'activate') {
      openFactor = 1;
    } else if (state === 'interact') {
      // Smooth continuous bloom open <-> fold closed cycle
      openFactor = 0.5 + 0.5 * Math.sin(t * 2.4);
    } else {
      // idle / move: open with subtle wind shimmer
      openFactor = 0.96 + Math.sin(t * 2.8) * 0.03;
    }
    const targetRibRotX = -0.09 - openFactor * 1.09; // -0.09 folded tight -> -1.18 bloomed wide
    for (const panel of parts.umbrellaPanels) {
      panel.rotation.x = targetRibRotX;
    }
    if (parts.umbrellaSlider) {
      parts.umbrellaSlider.position.y = 0.30 + openFactor * 0.38;
    }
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

  // Rotors: axis-aware spinning (horizontal Y for DJ vinyl platters, crane jib, bee swarms, halos; Z for fans, drums, wind turbines)
  parts.rotors.forEach((r) => {
    const active = state !== 'deactivate';
    const axis = r.userData?.spinAxis === 'x' || r.userData?.spinAxis === 'y' ? r.userData.spinAxis : 'z';
    const speedFactor = typeof r.userData?.spinSpeed === 'number' ? r.userData.spinSpeed : 1;
    const mode = typeof r.userData?.spinMode === 'string' ? r.userData.spinMode : 'continuous';

    let angle = 0;
    if (active) {
      if (mode === 'oscillate') {
        const amp = typeof r.userData?.oscAmp === 'number' ? r.userData.oscAmp : 0.85;
        const oscRate = state === 'activate' || state === 'rotate' || state === 'interact' ? 1.45 : 0.62;
        angle = Math.sin(t * oscRate * Math.max(0.25, Math.abs(speedFactor) * 4)) * amp;
      } else if (mode === 'scratch' && state === 'interact') {
        // Authentic DJ vinyl cue-and-scratch motion (forward play + crisp back-and-forth rub on Y axis)
        angle = t * 2.4 * speedFactor + Math.sin(t * 13.5) * 0.65 + Math.sin(t * 27) * 0.18;
      } else {
        const baseRate = state === 'activate' || state === 'rotate' ? 10.5 : state === 'interact' ? 7.2 : 4.2;
        angle = t * baseRate * speedFactor;
      }
    }

    r.rotation.set(
      axis === 'x' ? angle : 0,
      axis === 'y' ? angle : 0,
      axis === 'z' ? angle : 0
    );
  });

  // Natural layered swaying for foliage, pendulums, clouds, and beat-reactive DJ EQ bars
  parts.swayParts.forEach((s, idx) => {
    const swayKind = typeof s.userData?.swayKind === 'string' ? s.userData.swayKind : 'default';
    if (swayKind === 'eq_bar') {
      const baseY = typeof s.userData?.baseY === 'number' ? s.userData.baseY : 0.34;
      const baseH = typeof s.userData?.baseHeight === 'number' ? s.userData.baseHeight : 0.24;
      const ph = typeof s.userData?.phase === 'number' ? s.userData.phase : idx * 1.1;
      const active = state !== 'deactivate';
      const energy =
        !active
          ? 0.14
          : state === 'activate' || state === 'interact'
            ? 0.32 + Math.abs(Math.sin(t * 7.5 + ph)) * 0.65 + Math.abs(Math.sin(t * 14.2 + ph * 1.7)) * 0.32
            : 0.28 + Math.abs(Math.sin(t * 3.8 + ph)) * 0.42;
      s.scale.set(1, energy, 1);
      s.position.y = baseY + (baseH * energy) * 0.5;
      s.rotation.set(0, 0, 0);
    } else if (swayKind === 'tree') {
      const windAmp = state === 'interact' || state === 'smoke_rise' ? 0.085 : 0.042;
      const windRate = state === 'interact' ? 3.4 : 1.75;
      s.rotation.z = Math.sin(t * windRate + idx * 0.7) * windAmp + Math.sin(t * windRate * 2.13 + idx) * (windAmp * 0.35);
      s.rotation.x = Math.cos(t * windRate * 0.85 + idx * 0.5) * (windAmp * 0.55);
    } else if (swayKind === 'pendulum') {
      const amp = state === 'interact' ? 0.18 : 0.075;
      const rate = state === 'interact' ? 4.2 : 2.2;
      s.rotation.z = Math.sin(t * rate) * amp;
      s.rotation.x = Math.sin(t * rate * 0.5 + 0.8) * (amp * 0.3);
    } else {
      const rate = state === 'interact' ? 4.6 : 1.95;
      const amp = state === 'interact' ? 0.085 : 0.05;
      s.rotation.z = Math.sin(t * rate + idx * 0.5) * amp + Math.sin(t * rate * 1.73) * (amp * 0.3);
    }
  });

  // Rising smoke, hot steam, volcanic ash & cauldron vapor (smoke_rise / activate / fire_burn / idle)
  parts.smokePlumes.forEach((puff, idx) => {
    if (state === 'deactivate') {
      puff.visible = false;
      return;
    }
    puff.visible = true;
    const baseX = typeof puff.userData?.baseX === 'number' ? puff.userData.baseX : 0;
    const baseY = typeof puff.userData?.baseY === 'number' ? puff.userData.baseY : 0.3;
    const baseZ = typeof puff.userData?.baseZ === 'number' ? puff.userData.baseZ : 0;
    const riseH = typeof puff.userData?.riseH === 'number' ? puff.userData.riseH : 0.5;
    const driftR = typeof puff.userData?.driftR === 'number' ? puff.userData.driftR : 0.07;
    const driftZ = typeof puff.userData?.driftZ === 'number' ? puff.userData.driftZ : 0;
    const ph = typeof puff.userData?.phase === 'number' ? puff.userData.phase : idx * 0.2;
    const baseScale = typeof puff.userData?.baseScale === 'number' ? puff.userData.baseScale : 1;
    const baseOpacity = typeof puff.userData?.baseOpacity === 'number' ? puff.userData.baseOpacity : 0.45;

    const boost = state === 'smoke_rise' ? 1.55 : state === 'fire_burn' || state === 'activate' || isMoving ? 1.25 : 0.72;
    const u = ((t * 0.58 * boost + ph) % 1 + 1) % 1;
    const angle = u * Math.PI * 2.4 + idx * 1.3;
    const spread = (0.35 + u * 0.95) * (state === 'smoke_rise' ? 1.25 : 1);

    puff.position.set(
      baseX + Math.cos(angle) * driftR * spread,
      baseY + u * riseH * (state === 'smoke_rise' ? 1.28 : 1),
      baseZ + Math.sin(angle) * driftR * spread + u * driftZ
    );
    // Smooth grow-in -> billow -> dissipate envelope (sin curve fades cleanly to near-zero at peak)
    const env = Math.sin(u * Math.PI);
    const s = baseScale * (0.42 + u * 0.92) * (0.25 + 0.75 * env) * (state === 'smoke_rise' ? 1.18 : 1);
    puff.scale.set(s, s * (0.95 + u * 0.25), s);
    puff.rotation.set(u * 1.1, u * 1.8 + idx, u * 0.6);

    const mat = (puff as THREE.Mesh).material;
    if (mat && !Array.isArray(mat) && 'opacity' in mat && mat.transparent) {
      (mat as THREE.MeshStandardMaterial).opacity = Math.max(0.02, baseOpacity * env * (state === 'smoke_rise' ? 1.2 : 0.92));
    }
  });

  // Flickering fire flames & rising glowing sparks/embers (fire_burn / activate / smoke_rise / idle)
  parts.fireFlames.forEach((flame, idx) => {
    if (state === 'deactivate') {
      flame.visible = false;
      return;
    }
    flame.visible = true;
    const baseX = typeof flame.userData?.baseX === 'number' ? flame.userData.baseX : 0;
    const baseY = typeof flame.userData?.baseY === 'number' ? flame.userData.baseY : 0.2;
    const baseZ = typeof flame.userData?.baseZ === 'number' ? flame.userData.baseZ : 0;
    const ph = typeof flame.userData?.phase === 'number' ? flame.userData.phase : idx * 1.3;

    if (flame.userData?.isEmber) {
      const riseH = typeof flame.userData?.riseH === 'number' ? flame.userData.riseH : 0.7;
      const driftR = typeof flame.userData?.driftR === 'number' ? flame.userData.driftR : 0.12;
      const rate = state === 'fire_burn' || state === 'activate' ? 1.15 : 0.68;
      const u = ((t * rate + ph) % 1 + 1) % 1;
      const swirl = u * Math.PI * 3.2 + idx * 1.9;
      flame.position.set(
        baseX + Math.cos(swirl) * driftR * (0.4 + u * 0.85),
        baseY + u * riseH * (state === 'fire_burn' ? 1.25 : 1),
        baseZ + Math.sin(swirl) * driftR * (0.4 + u * 0.85)
      );
      const sparkScale = Math.max(0.15, (1 - u) * (state === 'fire_burn' ? 1.35 : 0.95));
      flame.scale.set(sparkScale, sparkScale * 1.3, sparkScale);
    } else {
      const fSpeed = typeof flame.userData?.flickerSpeed === 'number' ? flame.userData.flickerSpeed : 10;
      const inverted = Boolean(flame.userData?.inverted);
      const intensity = state === 'fire_burn' ? 1.35 : state === 'activate' ? 1.2 : 0.85;
      const rate = state === 'fire_burn' || state === 'activate' ? fSpeed * 1.25 : fSpeed * 0.78;
      const wave1 = Math.sin(t * rate + ph);
      const wave2 = Math.sin(t * rate * 1.67 + ph * 2.3);
      const wave3 = Math.cos(t * rate * 0.53 + ph);

      const stretchY = Math.max(0.55, intensity * (0.94 + wave1 * 0.16 + wave2 * 0.1));
      const squeezeXZ = 1 / Math.sqrt(stretchY);
      flame.scale.set(squeezeXZ, stretchY, squeezeXZ);
      flame.position.set(
        baseX + wave3 * 0.012,
        baseY + (inverted ? -(stretchY - 1) * 0.05 : (stretchY - 1) * 0.065),
        baseZ + wave2 * 0.01
      );
      flame.rotation.set(
        (inverted ? Math.PI : 0) + wave2 * 0.11,
        t * 1.8 + ph,
        wave1 * 0.15
      );
    }
  });

  // Flowing water (gravity waterfalls, parabolic pump jets, splash foam, expanding ripples, stream shimmer, floating lotus)
  parts.waterStreams.forEach((el, idx) => {
    const kind = typeof el.userData?.kind === 'string' ? el.userData.kind : 'cascade';
    const baseX = typeof el.userData?.baseX === 'number' ? el.userData.baseX : 0;
    const baseY = typeof el.userData?.baseY === 'number' ? el.userData.baseY : 0.1;
    const baseZ = typeof el.userData?.baseZ === 'number' ? el.userData.baseZ : 0;
    const ph = typeof el.userData?.phase === 'number' ? el.userData.phase : idx * 0.25;
    const baseScale = typeof el.userData?.baseScale === 'number' ? el.userData.baseScale : 1;
    const baseOpacity = typeof el.userData?.baseOpacity === 'number' ? el.userData.baseOpacity : 0.7;

    if (state === 'deactivate') {
      if (kind !== 'float') {
        el.visible = false;
      } else {
        el.position.set(baseX, baseY, baseZ);
        el.rotation.set(0, 0, 0);
      }
      return;
    }
    el.visible = true;
    const flowBoost = state === 'water_flow' ? 1.55 : state === 'activate' ? 1.25 : 0.85;

    if (kind === 'cascade') {
      const dropH = typeof el.userData?.dropH === 'number' ? el.userData.dropH : 0.8;
      const u = ((t * 1.35 * flowBoost + ph) % 1 + 1) % 1;
      // Gravity-accelerated descent (y = baseY - dropH * u^2) + vertical elongation as velocity grows
      el.position.set(
        baseX + Math.sin(u * Math.PI * 2 + idx) * 0.015,
        baseY - dropH * (u * u),
        baseZ + u * 0.055
      );
      const env = Math.sin(u * Math.PI);
      const sy = baseScale * (0.7 + u * 0.95) * (0.45 + 0.55 * env);
      const sxz = baseScale * (0.95 - u * 0.22);
      el.scale.set(sxz, sy, sxz);
    } else if (kind === 'arc') {
      const arcR = typeof el.userData?.arcR === 'number' ? el.userData.arcR : 0.22;
      const u = ((t * 1.45 * flowBoost + ph) % 1 + 1) % 1;
      const theta = Math.PI * (1 - u);
      el.position.set(
        baseX + Math.cos(theta) * arcR,
        baseY + Math.sin(theta) * arcR,
        baseZ
      );
      const s = baseScale * (0.75 + Math.sin(u * Math.PI) * 0.45);
      el.scale.set(s * 1.15, s * 0.88, s);
    } else if (kind === 'splash') {
      const u = ((t * 1.9 * flowBoost + ph) % 1 + 1) % 1;
      const hop = Math.sin(u * Math.PI);
      el.position.set(
        baseX + Math.cos(idx * 2.1) * 0.03 * hop,
        baseY + hop * (state === 'water_flow' ? 0.11 : 0.065),
        baseZ + Math.sin(idx * 2.1) * 0.03 * hop
      );
      const s = baseScale * (0.78 + hop * 0.42);
      el.scale.set(s, s * (0.85 + hop * 0.3), s);
    } else if (kind === 'ripple') {
      const u = ((t * 0.65 * flowBoost + ph) % 1 + 1) % 1;
      const rad = baseScale * (0.32 + u * 1.05);
      el.position.set(baseX, baseY, baseZ);
      el.scale.set(rad, rad, 1);
      const mat = (el as THREE.Mesh).material;
      if (mat && !Array.isArray(mat) && 'opacity' in mat && mat.transparent) {
        (mat as THREE.MeshStandardMaterial).opacity = Math.max(0.03, baseOpacity * (1 - u) * Math.min(1, u * 4));
      }
    } else if (kind === 'stream_x') {
      const flowDist = typeof el.userData?.flowDist === 'number' ? el.userData.flowDist : 1.2;
      const u = ((t * 0.72 * flowBoost + ph) % 1 + 1) % 1;
      const env = Math.sin(u * Math.PI);
      el.position.set(
        baseX + u * flowDist,
        baseY + Math.sin(t * 4.5 + idx) * 0.004,
        baseZ + Math.sin(u * Math.PI * 2 + idx) * 0.035
      );
      el.scale.set(0.65 + env * 0.65, 1, 0.8 + env * 0.3);
      const mat = (el as THREE.Mesh).material;
      if (mat && !Array.isArray(mat) && 'opacity' in mat && mat.transparent) {
        (mat as THREE.MeshStandardMaterial).opacity = Math.max(0.03, baseOpacity * env);
      }
    } else if (kind === 'float') {
      const waveRate = state === 'water_flow' ? 3.8 : 2.1;
      const amp = state === 'water_flow' ? 0.022 : 0.011;
      el.position.set(
        baseX + Math.sin(t * waveRate * 0.6 + ph) * 0.02,
        baseY + Math.sin(t * waveRate + ph) * amp,
        baseZ + Math.cos(t * waveRate * 0.5 + ph) * 0.015
      );
      el.rotation.set(
        Math.sin(t * waveRate * 0.85 + ph) * 0.06,
        Math.sin(t * waveRate * 0.35 + ph) * 0.12,
        Math.cos(t * waveRate * 0.75 + ph) * 0.06
      );
    }
  });

  // Hinged doors / gift lids / laptop lids (explicit open & close support!)
  parts.doors.forEach((d) => {
    if (state === 'close' || state === 'deactivate') {
      d.rotation.y = 0;
    } else if (state === 'open' || state === 'activate') {
      d.rotation.y = -1.08;
    } else if (state === 'interact') {
      d.rotation.y = -0.54 - 0.54 * Math.sin(t * 2.4);
    } else {
      d.rotation.y = 0;
    }
  });

  // Emissive lights / screens / fire flicker
  const isLit = state !== 'deactivate' && state !== 'close';
  for (const em of parts.emissiveMaterials) {
    em.emissiveIntensity = isLit
      ? state === 'fire_burn'
        ? 1.15 + Math.sin(t * 17) * 0.28 + Math.sin(t * 29) * 0.14
        : state === 'activate' || state === 'bark'
          ? 1.0 + Math.sin(t * 14) * 0.32
          : 0.62
      : 0.02;
  }
  parts.lights.forEach((l) => {
    if (parts.fireFlames.includes(l)) return; // Fire flame tongues manage their own volume-conserving scale!
    if (state === 'activate' || state === 'fire_burn') {
      const pulse = 1 + Math.sin(t * 14) * 0.07;
      l.scale.set(pulse, pulse, pulse);
    } else {
      l.scale.set(1, 1, 1);
    }
  });
}
