/**
 * 2.5D Puppet Three.js Actor (P4-2, §5.3 & §5.3a)
 * - Two billboarded planes in real metres (1.982 x 2.973 world units):
 *     1) bodyMesh (legs, torso, outfit, head, face, headwear, back/body arms)
 *     2) frontHandMesh (+0.03 m toward camera so 3D props sit cleanly between torso and hand)
 * - Y-axis billboard facing camera horizontally (always stays vertical).
 * - View selection ('front' | 'three_quarter' | 'side' | 'back') with 8 deg hysteresis.
 * - Grounded blob shadow ellipse underneath at y = 0.004.
 * - Lighting tint color matching scene lighting state.
 * - Redraw cache (skips Canvas2D redraw & texture upload when pose/face/view unchanged).
 * - Optional shared texture pool for crowd extras (P7-2) and seat-plane clipping (P7-4).
 * MUST NOT import React or use non-deterministic APIs.
 */

import * as THREE from 'three';
import { PUPPET_TOKENS } from './tokens';
import type {
  Anchors,
  FaceState,
  Pose2D,
  PuppetCanvasContext,
  PuppetSpec,
  View,
} from './types';
import { computeAnchors, createRestPose, DEFAULT_FACE_STATE, draw } from './draw';
import type { SecondaryMotionState } from './anim/secondary';

export interface ViewSelectionResult {
  readonly view: View;
  readonly flipX: boolean;
}

/** Normalizes angle in degrees to [-180, 180]. */
export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a < -180) a += 360;
  return a;
}

/**
 * Selects puppet view ('front' | 'three_quarter' | 'side' | 'back') and horizontal mirror flag
 * from relative angle between actor forward (+Z rotated by actorYaw) and vector to camera.
 * Uses §5.3 8-degree hysteresis band when `prevView` is supplied.
 */
export function selectPuppetView(
  relAngleDeg: number,
  prevView?: View | null
): ViewSelectionResult {
  const norm = normalizeAngleDeg(relAngleDeg);
  const absA = Math.abs(norm);
  const h = prevView ? PUPPET_TOKENS.viewHysteresisDeg : 0;

  let view: View;
  if (prevView === 'front') {
    view = absA <= 28 + h ? 'front' : absA <= 72 ? 'three_quarter' : absA <= 135 ? 'side' : 'back';
  } else if (prevView === 'three_quarter') {
    view = absA < 28 - h ? 'front' : absA <= 72 + h ? 'three_quarter' : absA <= 135 ? 'side' : 'back';
  } else if (prevView === 'side') {
    view = absA < 28 ? 'front' : absA < 72 - h ? 'three_quarter' : absA <= 135 + h ? 'side' : 'back';
  } else if (prevView === 'back') {
    view = absA < 135 - h ? (absA < 28 ? 'front' : absA < 72 ? 'three_quarter' : 'side') : 'back';
  } else {
    // Stateless deterministic selection (used by seek() for exact direct-seek === sequential parity)
    if (absA <= 28) view = 'front';
    else if (absA <= 72) view = 'three_quarter';
    else if (absA <= 135) view = 'side';
    else view = 'back';
  }

  // Our 2D 3/4 and side drawings face right (+x). When the camera is on the actor's right side
  // (norm < 0), flip horizontally so the character faces left on screen in 3D space.
  const flipX = (view === 'three_quarter' || view === 'side') && norm < 0;
  return { view, flipX };
}

/** Computes a compact deterministic cache key for skipping redundant 2D redraws. */
export function buildPuppetRedrawKey(
  specId: string,
  view: View,
  pose: Pose2D,
  face: FaceState,
  secondary?: SecondaryMotionState,
  clipY?: number | null
): string {
  const q = (n: number) => Math.round(n * 200);
  const j = pose.joints;
  const secKey = secondary
    ? `${Math.round(secondary.scarfSwayPx)}_${Math.round(secondary.headwearBobPx)}`
    : '0';
  return [
    specId,
    view,
    face.expression,
    face.viseme,
    Math.round(face.blink * 12),
    Math.round(face.lookX * 10),
    Math.round(face.lookY * 10),
    pose.frontHand ?? 'N',
    pose.handShapeL,
    pose.handShapeR,
    q(j.hip.x), q(j.hip.y),
    q(j.head.x), q(j.head.y),
    q(j.handL.x), q(j.handL.y),
    q(j.handR.x), q(j.handR.y),
    q(j.footL.x), q(j.footL.y),
    q(j.footR.x), q(j.footR.y),
    Math.round(pose.bend.armR * 50),
    Math.round(pose.bend.legR * 50),
    Math.round(pose.headTilt * 50),
    secKey,
    clipY !== null && clipY !== undefined ? q(clipY) : 'NC',
  ].join('|');
}

function createCanvas2D(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function createBlobShadowTexture(): THREE.CanvasTexture | null {
  const c = createCanvas2D(128, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Shared crowd texture pool (P7-2) so 20 crowd extras reuse textures & draw calls stay low. */
export interface SharedPuppetTexturePool {
  getOrRender(
    key: string,
    spec: PuppetSpec,
    pose: Pose2D,
    face: FaceState,
    view: View,
    secondary?: SecondaryMotionState
  ): THREE.CanvasTexture | null;
  dispose(): void;
}

export function createSharedPuppetTexturePool(): SharedPuppetTexturePool {
  const map = new Map<string, THREE.CanvasTexture>();
  return {
    getOrRender(key, spec, pose, face, view, secondary) {
      const existing = map.get(key);
      if (existing) return existing;
      const canvas = createCanvas2D(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
      if (!canvas) return null;
      const ctx = canvas.getContext('2d') as unknown as PuppetCanvasContext | null;
      if (!ctx) return null;
      draw(ctx, spec, pose, face, view, 'body', secondary);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      map.set(key, tex);
      return tex;
    },
    dispose() {
      for (const tex of map.values()) tex.dispose();
      map.clear();
    },
  };
}

export interface PuppetActorOptions {
  /** Optional shared texture pool for crowd extras (reduces memory & texture uploads). */
  readonly sharedPool?: SharedPuppetTexturePool;
  /** Optional custom canvas factory (e.g. @napi-rs/canvas in unit tests). */
  readonly canvasFactory?: (w: number, h: number) => {
    width: number;
    height: number;
    getContext(type: '2d'): PuppetCanvasContext | null;
  };
}

export class PuppetActor {
  readonly spec: PuppetSpec;
  readonly root: THREE.Group;
  readonly billboard: THREE.Group;
  readonly bodyMesh: THREE.Mesh;
  readonly frontHandMesh: THREE.Mesh;
  readonly shadowMesh: THREE.Mesh;
  /** Mount point for held 3D props sitting cleanly between body plane (z=0) and frontHand plane (z=+0.03). */
  readonly heldPropMount: THREE.Group;

  private readonly bodyCanvas: HTMLCanvasElement | null;
  private readonly bodyCtx: PuppetCanvasContext | null;
  private readonly bodyTexture: THREE.CanvasTexture | null;
  private readonly frontCanvas: HTMLCanvasElement | null;
  private readonly frontCtx: PuppetCanvasContext | null;
  private readonly frontTexture: THREE.CanvasTexture | null;
  private readonly bodyMat: THREE.MeshBasicMaterial;
  private readonly frontMat: THREE.MeshBasicMaterial;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly sharedPool?: SharedPuppetTexturePool;

  private actorYawRad = 0;
  private currentView: View = 'front';
  private currentFlipX = false;
  private currentPose: Pose2D;
  private currentFace: FaceState = DEFAULT_FACE_STATE;
  private lastRedrawKey = '';
  private redrawCount = 0;
  private clipPlane: THREE.Plane | null = null;

  constructor(spec: PuppetSpec, options?: PuppetActorOptions) {
    this.spec = spec;
    this.sharedPool = options?.sharedPool;
    this.currentPose = createRestPose(spec, 'front');

    this.root = new THREE.Group();
    this.root.name = `puppet_actor_${spec.id}`;
    this.billboard = new THREE.Group();
    this.billboard.name = `puppet_billboard_${spec.id}`;
    this.root.add(this.billboard);

    // Plane geometry positioned so footLineY (1480/1536) aligns strictly with y = 0 on the floor!
    const planeW = PUPPET_TOKENS.planeWidthWorld;
    const planeH = PUPPET_TOKENS.planeHeightWorld;
    const footFracFromBottom = (PUPPET_TOKENS.canvasHeight - PUPPET_TOKENS.footLineY) / PUPPET_TOKENS.canvasHeight;
    const planeCenterY = planeH * (0.5 - footFracFromBottom);

    const geom = new THREE.PlaneGeometry(planeW, planeH);
    geom.translate(0, planeCenterY, 0);

    if (!this.sharedPool) {
      const factory = options?.canvasFactory ?? ((w, h) => createCanvas2D(w, h) as unknown as {
        width: number;
        height: number;
        getContext(type: '2d'): PuppetCanvasContext | null;
      } | null);
      const bCan = factory(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
      const fCan = factory(PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);
      this.bodyCanvas = (bCan as unknown as HTMLCanvasElement) ?? null;
      this.bodyCtx = bCan ? bCan.getContext('2d') : null;
      this.frontCanvas = (fCan as unknown as HTMLCanvasElement) ?? null;
      this.frontCtx = fCan ? fCan.getContext('2d') : null;

      this.bodyTexture = this.bodyCanvas ? new THREE.CanvasTexture(this.bodyCanvas) : null;
      if (this.bodyTexture) {
        this.bodyTexture.colorSpace = THREE.SRGBColorSpace;
        this.bodyTexture.minFilter = THREE.LinearFilter;
        this.bodyTexture.magFilter = THREE.LinearFilter;
      }
      this.frontTexture = this.frontCanvas ? new THREE.CanvasTexture(this.frontCanvas) : null;
      if (this.frontTexture) {
        this.frontTexture.colorSpace = THREE.SRGBColorSpace;
        this.frontTexture.minFilter = THREE.LinearFilter;
        this.frontTexture.magFilter = THREE.LinearFilter;
      }
    } else {
      this.bodyCanvas = null;
      this.bodyCtx = null;
      this.bodyTexture = null;
      this.frontCanvas = null;
      this.frontCtx = null;
      this.frontTexture = null;
    }

    this.bodyMat = new THREE.MeshBasicMaterial({
      map: this.bodyTexture,
      transparent: true,
      alphaTest: 0.04,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    this.frontMat = new THREE.MeshBasicMaterial({
      map: this.frontTexture,
      transparent: true,
      alphaTest: 0.04,
      side: THREE.DoubleSide,
      depthWrite: true,
    });

    this.bodyMesh = new THREE.Mesh(geom, this.bodyMat);
    this.bodyMesh.name = `puppet_body_${spec.id}`;
    this.bodyMesh.userData.isSubject = true;
    this.bodyMesh.userData.subjectId = spec.id;
    this.bodyMesh.renderOrder = 1;

    this.frontHandMesh = new THREE.Mesh(geom, this.frontMat);
    this.frontHandMesh.name = `puppet_frontHand_${spec.id}`;
    this.frontHandMesh.position.z = 0.03; // +3cm toward camera so 3D prop sits between body & hand
    this.frontHandMesh.visible = false;
    this.frontHandMesh.renderOrder = 3;

    this.heldPropMount = new THREE.Group();
    this.heldPropMount.name = `puppet_propMount_${spec.id}`;
    this.heldPropMount.position.z = 0.015; // strictly between body (0) and frontHand (+0.03)

    this.billboard.add(this.bodyMesh);
    this.billboard.add(this.heldPropMount);
    this.billboard.add(this.frontHandMesh);

    // Grounded blob shadow ellipse underneath at y = 0.004
    const shadowTex = createBlobShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      color: shadowTex ? 0xffffff : 0x0f172a,
      transparent: true,
      opacity: shadowTex ? 0.85 : 0.25,
      depthWrite: false,
    });
    const shadowGeom = new THREE.CircleGeometry(0.38 * spec.heightScale, 24);
    shadowGeom.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeom, this.shadowMat);
    this.shadowMesh.position.y = 0.004;
    this.shadowMesh.name = `puppet_shadow_${spec.id}`;
    this.root.add(this.shadowMesh);
  }

  getRedrawCount(): number {
    return this.redrawCount;
  }

  getView(): View {
    return this.currentView;
  }

  setWorldTransform(pos: THREE.Vector3 | readonly [number, number, number], yawRad: number): void {
    if (Array.isArray(pos)) {
      this.root.position.set(pos[0], pos[1], pos[2]);
    } else {
      this.root.position.copy(pos as THREE.Vector3);
    }
    this.actorYawRad = yawRad;
  }

  /** Tints puppet planes to match live scene lighting state (day/dusk/night/warm/cold). */
  setLightingTint(colorHexOrThree: number | string | THREE.Color, intensity = 1.0): void {
    const c = new THREE.Color(colorHexOrThree);
    const clamped = Math.max(0.55, Math.min(1.15, intensity));
    c.multiplyScalar(clamped);
    this.bodyMat.color.copy(c);
    this.frontMat.color.copy(c);
  }

  /** Enables or clears horizontal seat-plane clipping for ride_on / drive verbs (P7-4). */
  setSeatPlaneClipY(clipWorldY: number | null): void {
    if (clipWorldY === null) {
      this.clipPlane = null;
      this.bodyMat.clippingPlanes = [];
      this.frontMat.clippingPlanes = [];
      return;
    }
    if (!this.clipPlane) {
      this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -clipWorldY);
    } else {
      this.clipPlane.set(new THREE.Vector3(0, 1, 0), -clipWorldY);
    }
    this.bodyMat.clippingPlanes = [this.clipPlane];
    this.frontMat.clippingPlanes = [this.clipPlane];
  }

  /**
   * Updates Y-billboard facing, selects view, redraws Canvas2D textures only if cache key changed,
   * and updates rootLift & heldPropMount placement.
   */
  update(params: {
    cameraPos: THREE.Vector3;
    pose: Pose2D;
    face: FaceState;
    secondary?: SecondaryMotionState;
    useHysteresis?: boolean;
    seatPlaneClipY?: number | null;
  }): void {
    const { cameraPos, pose, face, secondary, useHysteresis = false, seatPlaneClipY = null } = params;

    // 1. Y-axis billboard facing camera horizontally
    const dx = cameraPos.x - this.root.position.x;
    const dz = cameraPos.z - this.root.position.z;
    const camAzimuthRad = Math.atan2(dx, dz);
    this.billboard.rotation.set(0, camAzimuthRad, 0);

    // 2. Select 2D view from relative angle between actor forward & vector to camera
    const relDeg = THREE.MathUtils.radToDeg(camAzimuthRad - this.actorYawRad);
    const sel = selectPuppetView(relDeg, useHysteresis ? this.currentView : null);
    this.currentView = sel.view;
    this.currentFlipX = sel.flipX;
    this.bodyMesh.scale.x = sel.flipX ? -1 : 1;
    this.frontHandMesh.scale.x = sel.flipX ? -1 : 1;

    // 3. Apply rootLift to planes (jumps move plane, not drawing!) & shrink shadow when airborne
    const liftWorld = pose.rootLift * PUPPET_TOKENS.metersToWorld;
    this.billboard.position.y = liftWorld;
    const shadowScale = Math.max(0.55, 1 - pose.rootLift * 0.65);
    this.shadowMesh.scale.set(shadowScale, 1, shadowScale);

    // 4. Seat-plane clip for mounted verbs
    this.setSeatPlaneClipY(seatPlaneClipY);

    // 5. Update held prop mount anchor in billboard local space (metres * metersToWorld)
    const handLocal = pose.frontHand === 'L' ? pose.joints.handL : pose.joints.handR;
    const flipSign = sel.flipX ? -1 : 1;
    this.heldPropMount.position.set(
      handLocal.x * PUPPET_TOKENS.metersToWorld * flipSign,
      handLocal.y * PUPPET_TOKENS.metersToWorld,
      0.015
    );

    this.currentPose = pose;
    this.currentFace = face;

    // 6. Redraw Canvas2D layers ONLY when cache key changes
    const redrawKey = buildPuppetRedrawKey(
      this.spec.id,
      sel.view,
      pose,
      face,
      secondary,
      seatPlaneClipY
    );
    if (redrawKey === this.lastRedrawKey) {
      return;
    }
    this.lastRedrawKey = redrawKey;
    this.redrawCount++;

    if (this.sharedPool) {
      const tex = this.sharedPool.getOrRender(redrawKey, this.spec, pose, face, sel.view, secondary);
      if (tex && this.bodyMat.map !== tex) {
        this.bodyMat.map = tex;
        this.bodyMat.needsUpdate = true;
      }
      this.frontHandMesh.visible = false;
      return;
    }

    if (this.bodyCtx && this.bodyTexture) {
      draw(this.bodyCtx, this.spec, pose, face, sel.view, 'body', secondary);
      this.bodyTexture.needsUpdate = true;
    }

    const hasFrontHand = pose.frontHand !== null;
    this.frontHandMesh.visible = hasFrontHand;
    if (hasFrontHand && this.frontCtx && this.frontTexture) {
      draw(this.frontCtx, this.spec, pose, face, sel.view, 'frontHand', secondary);
      this.frontTexture.needsUpdate = true;
    }
  }

  /** Returns live semantic 3D world-space Anchors in real metres (for camera & QA gates). */
  getWorldAnchors(): Anchors {
    const local = computeAnchors(this.spec, this.currentPose);
    const flipSign = this.currentFlipX ? -1 : 1;
    const camYaw = this.billboard.rotation.y;
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    const fwdX = Math.sin(camYaw);
    const fwdZ = Math.cos(camYaw);
    const ox = this.root.position.x;
    const oy = this.root.position.y;
    const oz = this.root.position.z;

    const m2w = PUPPET_TOKENS.metersToWorld;
    const toWorld = (v: { x: number; y: number; z: number }) => {
      const rx = v.x * m2w * flipSign;
      const ry = v.y * m2w;
      const rz = v.z * m2w;
      return {
        x: ox + rightX * rx + fwdX * rz,
        y: oy + ry,
        z: oz + rightZ * rx + fwdZ * rz,
      };
    };

    return {
      headTop: toWorld(local.headTop),
      eye: toWorld(local.eye),
      mouth: toWorld(local.mouth),
      chest: toWorld(local.chest),
      handR: toWorld(local.handR),
      handL: toWorld(local.handL),
      footCenter: toWorld(local.footCenter),
    };
  }

  dispose(): void {
    this.bodyMesh.geometry.dispose();
    this.shadowMesh.geometry.dispose();
    this.bodyTexture?.dispose();
    this.frontTexture?.dispose();
    if (this.shadowMat.map) this.shadowMat.map.dispose();
    this.bodyMat.dispose();
    this.frontMat.dispose();
    this.shadowMat.dispose();
  }
}
