import * as THREE from 'three';
import {
  FACE_TOKENS,
  type BrowStyleId,
  type ExpressionId,
  type ExpressionPreset,
  type EyeStyleId,
  type MouthShapeId,
  type NoseStyleId,
} from '../../tokens/face';
import { STYLE } from '../../tokens/style';
import { TOKENS } from '../../tokens/tokens';

export interface FaceRigConfig {
  headRadius: number;
  headScale: readonly [number, number, number];
  eyeStyle: EyeStyleId;
  browStyle: BrowStyleId;
  noseStyle: NoseStyleId;
  cheeks?: boolean;
  whiskers?: boolean;
  wrinkles?: boolean;
  skinHex: string;
}

export interface FaceUpdateParams {
  expression: ExpressionId;
  blinking: boolean;
  mouthShape: MouthShapeId;
  frame?: number;
  loudSpeech?: boolean;
  gazeYawDeg?: number;
  gazePitchDeg?: number;
  /** Head yaw relative to camera in degrees — drives 2D-on-3D face slide cheat */
  headYawRelativeToCameraDeg?: number;
}

function unlitFaceMat(color: string, opacity = 1): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
  });
  mat.userData.toonCertified = true;
  return mat;
}

function createSpiralEyeGroup(radius: number, inkHex: string): THREE.Group {
  const group = new THREE.Group();
  const points: THREE.Vector3[] = [];
  const turns = 2.6;
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const angle = u * Math.PI * 2 * turns;
    const r = radius * (0.14 + 0.82 * u);
    points.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0.015));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 36, Math.max(0.008, radius * 0.11), 6, false),
    unlitFaceMat(inkHex)
  );
  group.add(tube);
  group.visible = false;
  return group;
}

function createHeartEyeGroup(radius: number): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const s = radius * 0.9;
  shape.moveTo(0, -s * 0.85);
  shape.bezierCurveTo(-s * 1.15, -s * 0.15, -s * 1.1, s * 0.95, 0, s * 0.35);
  shape.bezierCurveTo(s * 1.1, s * 0.95, s * 1.15, -s * 0.15, 0, -s * 0.85);
  const heartMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), unlitFaceMat('#fb7185'));
  heartMesh.position.z = 0.014;
  group.add(heartMesh);
  const shine = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.22, 10),
    unlitFaceMat('#ffffff')
  );
  shine.position.set(-radius * 0.32, radius * 0.22, 0.018);
  group.add(shine);
  group.visible = false;
  return group;
}

function createTearStreamGroup(sclW: number, sclH: number): {
  group: THREE.Group;
  drops: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const streamMat = unlitFaceMat('#7dd3fc', 0.88);
  const rimMat = unlitFaceMat('#0284c7', 0.72);
  const shineMat = unlitFaceMat('#ffffff', 0.92);

  // Shimmering tear pool at lower eye corner
  const pool = new THREE.Mesh(new THREE.CircleGeometry(sclW * 0.42, 12), streamMat);
  pool.scale.set(1.3, 0.42, 1);
  pool.position.set(0, -sclH * 0.48, 0.015);
  group.add(pool);

  // 3 animated falling teardrops down the cheek
  const drops: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(sclW * 0.2, 8, 8), streamMat);
    drop.scale.set(0.75, 1.38, 0.4);
    drop.position.set((i - 1) * sclW * 0.16, -sclH * (0.65 + i * 0.38), 0.018);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(sclW * 0.08, 6), shineMat);
    hl.position.set(-sclW * 0.04, sclW * 0.05, 0.008);
    drop.add(hl);
    const outline = new THREE.Mesh(new THREE.CircleGeometry(sclW * 0.23, 8), rimMat);
    outline.scale.set(0.78, 1.42, 1);
    outline.position.z = -0.004;
    drop.add(outline);
    group.add(drop);
    drops.push(drop);
  }

  group.visible = false;
  return { group, drops };
}

/**
 * 3D-on-2D Spherical Face System (Section 5.2 + Phase 2 Animated Expressions):
 * - Physical face feature meshes hugging the head ellipsoid (readable at 390px, >= 4.5:1 eye contrast)
 * - 2 catchlights per pupil, dark upper lid, 21 expressions, 9 mouth shapes incl. open_big
 * - Animated 3D crying tear streams, spinning dizzy spiral eyes, pulsing love heart eyes, dynamic cheek blush
 * - 2D Face Slide Cheat at yaw > 35° (slides up to 12°, far eye shrinks 15%, hides >= 70°)
 * - Stepped 2-frame blink via Y squash (1 -> 0.1)
 */
export class FaceRig3D {
  public readonly pivot = new THREE.Group();
  private readonly leftEyeGroup = new THREE.Group();
  private readonly rightEyeGroup = new THREE.Group();
  private readonly leftPupilGroup = new THREE.Group();
  private readonly rightPupilGroup = new THREE.Group();
  private readonly leftSpiralGroup: THREE.Group;
  private readonly rightSpiralGroup: THREE.Group;
  private readonly leftHeartGroup: THREE.Group;
  private readonly rightHeartGroup: THREE.Group;
  private readonly leftTearGroup: THREE.Group;
  private readonly rightTearGroup: THREE.Group;
  private readonly tearDrops: THREE.Mesh[] = [];
  private readonly blushMeshes: THREE.Mesh[] = [];
  private readonly blushMat: THREE.MeshBasicMaterial;
  private readonly hasPermanentCheeks: boolean;
  private readonly leftBrow = new THREE.Mesh();
  private readonly rightBrow = new THREE.Mesh();
  private readonly noseGroup = new THREE.Group();
  private readonly mouthGroup = new THREE.Group();
  private readonly mouthOpenFill: THREE.Mesh;
  private readonly mouthTongue: THREE.Mesh;
  private readonly mouthClosedLine: THREE.Mesh;
  private readonly mouthSmileArc: THREE.Mesh;
  private readonly mouthFrownArc: THREE.Mesh;

  private readonly headRadius: number;
  private readonly headScale: readonly [number, number, number];
  private readonly eyeBaseX: number;
  private readonly eyeBaseY: number;
  private readonly eyeBaseZ: number;
  private readonly browBaseY: number;
  private readonly sclHRef: number;

  constructor(config: FaceRigConfig) {
    this.headRadius = config.headRadius;
    this.headScale = config.headScale;
    this.hasPermanentCheeks = Boolean(config.cheeks);
    this.pivot.name = 'face_rig_3d';

    const H = this.headRadius * 2;
    const headW = H * config.headScale[0];
    const zFront = this.headRadius * config.headScale[2] + FACE_TOKENS.surfaceOffset;

    this.eyeBaseX = headW * FACE_TOKENS.eyeSpacingRatioOfHeadWidth * 0.5;
    this.eyeBaseY = H * FACE_TOKENS.eyeCenterOffsetY;
    this.eyeBaseZ = zFront * 0.96;
    this.browBaseY = this.eyeBaseY + H * FACE_TOKENS.scleraHeightH * 0.72;

    const inkHex = STYLE.outline.heroColor;

    const sclW =
      H *
      FACE_TOKENS.scleraWidthH *
      (config.eyeStyle === 'oval_big' ? 1.15 : config.eyeStyle === 'dot' ? 0.65 : 1.0);
    const sclH =
      H *
      FACE_TOKENS.scleraHeightH *
      (config.eyeStyle === 'oval_big'
        ? 1.12
        : config.eyeStyle === 'sleepy'
          ? 0.90
          : config.eyeStyle === 'dot'
            ? 0.68
            : 1.0);
    this.sclHRef = sclH;

    // 1. Build Left & Right Eyes (sclera + 1px dark rim + offset pupil + 2 catchlights + upper lid)
    const buildEye = (side: -1 | 1, eyeGroup: THREE.Group, pupilGroup: THREE.Group) => {
      // 1px dark toon rim behind sclera
      const rimGeo = new THREE.CircleGeometry(1, 20);
      const rim = new THREE.Mesh(rimGeo, unlitFaceMat(inkHex));
      rim.scale.set(sclW * 0.56, sclH * 0.56, 1);
      rim.position.z = -0.004;
      eyeGroup.add(rim);

      // Crisp white sclera
      const scleraGeo = new THREE.CircleGeometry(1, 20);
      const sclera = new THREE.Mesh(
        scleraGeo,
        unlitFaceMat(config.eyeStyle === 'dot' ? inkHex : '#ffffff')
      );
      sclera.scale.set(sclW * 0.5, sclH * 0.5, 1);
      eyeGroup.add(sclera);

      // Flat toon pupil + 2 catchlights (big + small)
      const pupilR = Math.min(sclW, sclH) * 0.5 * FACE_TOKENS.pupilRatioOfSclera * 1.15;
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(pupilR, 18), unlitFaceMat(inkHex));
      pupil.position.z = 0.006;
      pupilGroup.add(pupil);

      const catchBig = new THREE.Mesh(
        new THREE.CircleGeometry(pupilR * 0.38, 12),
        unlitFaceMat('#ffffff')
      );
      catchBig.position.set(-pupilR * 0.32, pupilR * 0.34, 0.012);
      pupilGroup.add(catchBig);

      const catchSmall = new THREE.Mesh(
        new THREE.CircleGeometry(pupilR * 0.18, 10),
        unlitFaceMat('#ffffff')
      );
      catchSmall.position.set(pupilR * 0.28, -pupilR * 0.24, 0.012);
      pupilGroup.add(catchSmall);

      eyeGroup.add(pupilGroup);

      // Special animated overlays: dizzy spiral, love heart, crying tears
      const spiral = createSpiralEyeGroup(Math.min(sclW, sclH) * 0.44, inkHex);
      const heart = createHeartEyeGroup(Math.min(sclW, sclH) * 0.48);
      const tears = createTearStreamGroup(sclW, sclH);
      eyeGroup.add(spiral, heart, tears.group);

      // Curved upper lash rim hugging the top sclera curve (keeps eyes bright & open, never chopped flat)
      const upperLashGeo = new THREE.RingGeometry(0.92, 1.09, 20, 1, Math.PI * 0.12, Math.PI * 0.76);
      const upperLash = new THREE.Mesh(upperLashGeo, unlitFaceMat(inkHex));
      upperLash.scale.set(sclW * 0.5, sclH * 0.5, 1);
      upperLash.position.z = 0.013;
      eyeGroup.add(upperLash);

      if (config.eyeStyle === 'sleepy') {
        const softLid = new THREE.Mesh(
          new THREE.BoxGeometry(sclW * 0.96, sclH * 0.07, 0.008),
          unlitFaceMat(inkHex)
        );
        softLid.position.set(0, sclH * 0.46, 0.014);
        eyeGroup.add(softLid);
      }

      // Optional round scholar glasses frame
      if (config.eyeStyle === 'glasses_round') {
        const frame = new THREE.Mesh(
          new THREE.RingGeometry(sclW * 0.62, sclW * 0.76, 24),
          unlitFaceMat('#2a221c')
        );
        frame.position.z = 0.022;
        eyeGroup.add(frame);
      }

      eyeGroup.position.set(side * this.eyeBaseX, this.eyeBaseY, this.eyeBaseZ);
      eyeGroup.rotation.y = side * 0.22;
      this.pivot.add(eyeGroup);

      return { spiral, heart, tears };
    };

    const leftBuilt = buildEye(-1, this.leftEyeGroup, this.leftPupilGroup);
    const rightBuilt = buildEye(1, this.rightEyeGroup, this.rightPupilGroup);
    this.leftSpiralGroup = leftBuilt.spiral;
    this.rightSpiralGroup = rightBuilt.spiral;
    this.leftHeartGroup = leftBuilt.heart;
    this.rightHeartGroup = rightBuilt.heart;
    this.leftTearGroup = leftBuilt.tears.group;
    this.rightTearGroup = rightBuilt.tears.group;
    this.tearDrops.push(...leftBuilt.tears.drops, ...rightBuilt.tears.drops);

    // Glasses bridge bar
    if (config.eyeStyle === 'glasses_round') {
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(this.eyeBaseX * 0.72, 0.018, 0.012),
        unlitFaceMat('#2a221c')
      );
      bridge.position.set(0, this.eyeBaseY, this.eyeBaseZ + 0.026);
      this.pivot.add(bridge);
    }

    // 2. Eyebrows (capsule meshes)
    const browThickness =
      config.browStyle === 'bushy' ? 0.032 : config.browStyle === 'thick' ? 0.024 : 0.016;
    const browLen = H * 0.18;
    const browGeo = new THREE.CapsuleGeometry(browThickness, browLen, 4, 8);
    browGeo.rotateZ(Math.PI / 2);
    const browMat = unlitFaceMat(config.browStyle === 'bushy' ? '#524b44' : inkHex);

    this.leftBrow.geometry = browGeo;
    this.leftBrow.material = browMat;
    this.leftBrow.position.set(-this.eyeBaseX, this.browBaseY, this.eyeBaseZ + 0.014);
    this.leftBrow.rotation.y = -0.2;
    this.leftBrow.visible = config.browStyle !== 'none';
    this.pivot.add(this.leftBrow);

    this.rightBrow.geometry = browGeo;
    this.rightBrow.material = browMat;
    this.rightBrow.position.set(this.eyeBaseX, this.browBaseY, this.eyeBaseZ + 0.014);
    this.rightBrow.rotation.y = 0.2;
    this.rightBrow.visible = config.browStyle !== 'none';
    this.pivot.add(this.rightBrow);

    // 3. Nose (protrudes slightly for silhouette read at 3/4 & profile yaw)
    this.noseGroup.position.set(0, H * FACE_TOKENS.noseOffsetY, zFront + 0.015);
    if (config.noseStyle === 'cat_tri') {
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.058, 3), unlitFaceMat('#f0826c'));
      tri.rotation.z = Math.PI;
      tri.scale.set(1, 1, 0.45);
      this.noseGroup.add(tri);
      const triOutline = new THREE.Mesh(
        new THREE.ConeGeometry(0.064, 0.07, 3),
        unlitFaceMat(inkHex)
      );
      triOutline.rotation.z = Math.PI;
      triOutline.scale.set(1, 1, 0.35);
      triOutline.position.z = -0.008;
      this.noseGroup.add(triOutline);
    } else if (config.noseStyle === 'round_dot') {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), unlitFaceMat('#d69c82'));
      this.noseGroup.add(dot);
    } else if (config.noseStyle === 'human_bump') {
      const bump = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.055, 6, 8), unlitFaceMat('#d8b49c'));
      bump.rotation.x = 0.35;
      this.noseGroup.add(bump);
    }
    this.pivot.add(this.noseGroup);

    // 4. Mouth group (9 shapes: closed, A, EI, OU, MBP, smile, frown, laugh_open, open_big)
    const mouthW = H * FACE_TOKENS.mouthWidthH;
    this.mouthGroup.position.set(0, H * FACE_TOKENS.mouthOffsetY, zFront + 0.008);
    this.pivot.add(this.mouthGroup);

    // Closed line
    this.mouthClosedLine = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.013, mouthW, 4, 8),
      unlitFaceMat(inkHex)
    );
    this.mouthClosedLine.rotation.z = Math.PI / 2;
    this.mouthGroup.add(this.mouthClosedLine);

    // Smile arc
    this.mouthSmileArc = new THREE.Mesh(
      new THREE.TorusGeometry(mouthW * 0.62, 0.015, 8, 18, Math.PI),
      unlitFaceMat(inkHex)
    );
    this.mouthSmileArc.rotation.z = Math.PI;
    this.mouthSmileArc.position.y = 0.032;
    this.mouthGroup.add(this.mouthSmileArc);

    // Frown arc
    this.mouthFrownArc = new THREE.Mesh(
      new THREE.TorusGeometry(mouthW * 0.56, 0.015, 8, 18, Math.PI),
      unlitFaceMat(inkHex)
    );
    this.mouthFrownArc.position.y = -0.04;
    this.mouthGroup.add(this.mouthFrownArc);

    // Open mouth cavity + tongue (for A, EI, OU, laugh_open, open_big)
    this.mouthOpenFill = new THREE.Mesh(
      new THREE.CircleGeometry(mouthW * 0.55, 18),
      unlitFaceMat('#381318')
    );
    const openRim = new THREE.Mesh(
      new THREE.RingGeometry(mouthW * 0.52, mouthW * 0.64, 18),
      unlitFaceMat(inkHex)
    );
    openRim.position.z = 0.003;
    this.mouthOpenFill.add(openRim);

    this.mouthTongue = new THREE.Mesh(
      new THREE.CircleGeometry(mouthW * 0.34, 14, 0, Math.PI),
      unlitFaceMat('#e26d6d')
    );
    this.mouthTongue.position.set(0, -mouthW * 0.28, 0.004);
    this.mouthOpenFill.add(this.mouthTongue);
    this.mouthGroup.add(this.mouthOpenFill);

    // 5. Dynamic blush cheeks (always mounted, opacity driven by config.cheeks + expression.blushBoost)
    const cheekGeo = new THREE.CircleGeometry(0.062, 14);
    this.blushMat = unlitFaceMat('#f47272', config.cheeks ? 0.42 : 0.0);
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(cheekGeo, this.blushMat);
      c.scale.set(1.25, 0.72, 1);
      c.position.set(side * (this.eyeBaseX + 0.09), this.eyeBaseY - 0.14, this.eyeBaseZ - 0.04);
      c.rotation.y = side * 0.42;
      c.visible = this.hasPermanentCheeks;
      this.pivot.add(c);
      this.blushMeshes.push(c);
    }

    if (config.whiskers) {
      const wMat = unlitFaceMat(inkHex);
      for (const side of [-1, 1]) {
        for (const dy of [-0.025, 0.025]) {
          const w = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.008), wMat);
          w.position.set(side * (this.eyeBaseX + 0.14), this.eyeBaseY - 0.14 + dy, this.eyeBaseZ - 0.08);
          w.rotation.y = side * 0.58;
          w.rotation.z = side * dy * 4.5;
          this.pivot.add(w);
        }
      }
    }

    if (config.wrinkles) {
      const wrMat = unlitFaceMat('#8c7a6b', 0.6);
      for (const dy of [0.06, 0.10]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.01, 0.006), wrMat);
        line.position.set(0, this.browBaseY + dy, this.eyeBaseZ - 0.02);
        this.pivot.add(line);
      }
    }

    this.update({
      expression: 'neutral',
      blinking: false,
      mouthShape: 'closed',
    });
  }

  public update(params: FaceUpdateParams): void {
    const preset: ExpressionPreset = FACE_TOKENS.expressions[params.expression];
    const H = this.headRadius * 2;
    const frame = params.frame ?? 0;

    // 1. 2D-on-3D Face Slide Cheat when head yaw > 35°
    const yawDeg = params.headYawRelativeToCameraDeg ?? 0;
    const absYaw = Math.abs(yawDeg);
    const { yawThresholdDeg, maxSlideDeg, farEyeShrinkRatio, farEyeHideYawDeg } =
      FACE_TOKENS.faceCheat;

    if (absYaw > yawThresholdDeg) {
      const t = Math.min(1, (absYaw - yawThresholdDeg) / (farEyeHideYawDeg - yawThresholdDeg));
      const slideDeg = Math.sign(yawDeg) * t * maxSlideDeg;
      this.pivot.rotation.y = THREE.MathUtils.degToRad(slideDeg);
    } else {
      this.pivot.rotation.y = 0;
    }

    // Far eye shrinks 15% and hides at yaw >= 70°
    const leftIsFar = yawDeg > yawThresholdDeg;
    const rightIsFar = yawDeg < -yawThresholdDeg;
    const leftScaleX = leftIsFar ? 1 - farEyeShrinkRatio : 1;
    const rightScaleX = rightIsFar ? 1 - farEyeShrinkRatio : 1;
    this.leftEyeGroup.visible = !(leftIsFar && absYaw >= farEyeHideYawDeg);
    this.rightEyeGroup.visible = !(rightIsFar && absYaw >= farEyeHideYawDeg);

    // 2. Stepped 2-frame blink squash (1 -> 0.1) — disabled during wide, spiral_dizzy, heart_love
    const isSpiral = preset.eyeMode === 'spiral_dizzy';
    const isHeart = preset.eyeMode === 'heart_love';
    const isCry = preset.eyeMode === 'cry_stream' || Boolean(preset.tearFlow);
    const allowBlink = params.blinking && preset.eyeMode !== 'wide' && !isSpiral && !isHeart;
    const eyeScaleY = allowBlink ? 0.1 : preset.eyeScaleY;

    this.leftEyeGroup.scale.set(leftScaleX, eyeScaleY, 1);
    this.rightEyeGroup.scale.set(rightScaleX, eyeScaleY, 1);

    // Keep pupils round when eyeScaleY narrows slightly for non-blink expressions
    const pupilCompY = allowBlink ? 1 : Math.min(1.22, 1 / Math.sqrt(Math.max(0.55, eyeScaleY)));
    this.leftPupilGroup.scale.set(1, pupilCompY, 1);
    this.rightPupilGroup.scale.set(1, pupilCompY, 1);

    // Toggle special eye modes (normal pupils vs dizzy spirals vs heart eyes)
    this.leftPupilGroup.visible = !isSpiral && !isHeart;
    this.rightPupilGroup.visible = !isSpiral && !isHeart;
    this.leftSpiralGroup.visible = isSpiral;
    this.rightSpiralGroup.visible = isSpiral;
    this.leftHeartGroup.visible = isHeart;
    this.rightHeartGroup.visible = isHeart;

    if (isSpiral) {
      const spin = frame * 0.28;
      this.leftSpiralGroup.rotation.z = spin;
      this.rightSpiralGroup.rotation.z = -spin;
    }
    if (isHeart) {
      const pulse = 0.94 + Math.abs(Math.sin(frame * 0.18)) * 0.22;
      this.leftHeartGroup.scale.setScalar(pulse);
      this.rightHeartGroup.scale.setScalar(pulse);
    }

    // Animated streaming 3D tears during crying
    this.leftTearGroup.visible = isCry;
    this.rightTearGroup.visible = isCry;
    if (isCry) {
      for (let i = 0; i < this.tearDrops.length; i++) {
        const drop = this.tearDrops[i]!;
        const localIdx = i % 3;
        const fallU = ((frame * 0.08 + localIdx * 0.33) % 1.0 + 1.0) % 1.0;
        drop.position.y = -this.sclHRef * (0.58 + fallU * 1.45);
        const s = 0.72 + Math.sin(fallU * Math.PI) * 0.45;
        drop.scale.set(0.75 * s, 1.38 * s, 0.4);
      }
    }

    // Dynamic cheek blush boost
    const blushLevel = Math.max(this.hasPermanentCheeks ? 0.42 : 0, (preset.blushBoost ?? 0) * 0.65);
    this.blushMat.opacity = blushLevel;
    for (const c of this.blushMeshes) {
      c.visible = blushLevel > 0.05;
    }

    // 3. Gaze offset (clamped inside sclera)
    const gazeX = THREE.MathUtils.clamp((params.gazeYawDeg ?? 0) / 26, -1, 1) * 0.032;
    const gazeY = THREE.MathUtils.clamp((params.gazePitchDeg ?? 0) / 16, -1, 1) * 0.025;
    this.leftPupilGroup.position.set(gazeX, gazeY, 0);
    this.rightPupilGroup.position.set(gazeX, gazeY, 0);

    // 4. Brows (including asymmetric tilt for suspicious / confused / thinking / dizzy!)
    const browRad = THREE.MathUtils.degToRad(preset.browTiltDeg);
    const asymDeg = preset.browAsymmetryDeg ?? 0;
    const asymRad = THREE.MathUtils.degToRad(asymDeg);
    const browY = this.browBaseY + preset.browLiftH * H;
    this.leftBrow.position.y = browY - (asymDeg ? 0.008 * H : 0);
    this.rightBrow.position.y = browY + (asymDeg ? 0.012 * H : 0);
    this.leftBrow.rotation.z = -browRad + asymRad * 0.45;
    this.rightBrow.rotation.z = browRad + asymRad * 0.65;

    // 4b. Eye slant modulation
    const slantZ =
      preset.eyeMode === 'angry_slant'
        ? 0.14
        : preset.eyeMode === 'happy_arc'
          ? -0.08
          : isCry
            ? -0.14
            : 0;
    this.leftEyeGroup.rotation.z = -slantZ;
    this.rightEyeGroup.rotation.z = slantZ;

    // 5. Mouth viseme / expression switch + loud speech cheat (1.2x)
    const shape = params.mouthShape;
    const boost = params.loudSpeech ? FACE_TOKENS.faceCheat.loudSpeechMouthBoost : 1.0;

    this.mouthClosedLine.visible = shape === 'closed' || shape === 'MBP';
    this.mouthSmileArc.visible = shape === 'smile';
    this.mouthFrownArc.visible = shape === 'frown';
    const isOpen =
      shape === 'A' ||
      shape === 'EI' ||
      shape === 'OU' ||
      shape === 'laugh_open' ||
      shape === 'open_big';
    this.mouthOpenFill.visible = isOpen;

    if (isOpen) {
      if (shape === 'A') this.mouthOpenFill.scale.set(0.95 * boost, 1.05 * boost, 1);
      else if (shape === 'EI') this.mouthOpenFill.scale.set(1.22 * boost, 0.62 * boost, 1);
      else if (shape === 'OU') this.mouthOpenFill.scale.set(0.68 * boost, 0.92 * boost, 1);
      else if (shape === 'laugh_open') this.mouthOpenFill.scale.set(1.25 * boost, 1.08 * boost, 1);
      else this.mouthOpenFill.scale.set(1.32 * boost, 1.38 * boost, 1); // open_big
      this.mouthTongue.visible = shape === 'A' || shape === 'laugh_open' || shape === 'open_big';
    }
  }
}

/**
 * Maps speech mouthOpen amplitude [0..1] + frame index deterministically to an atlas MouthShapeId.
 */
export function selectMouthShape(
  mouthOpen: number,
  frame: number,
  expression: ExpressionId
): MouthShapeId {
  if (mouthOpen <= 0.12) {
    return FACE_TOKENS.expressions[expression].mouthDefault;
  }
  if (mouthOpen > 0.85) {
    return expression === 'scared' ||
      expression === 'surprised' ||
      expression === 'shocked' ||
      expression === 'crying'
      ? 'open_big'
      : 'A';
  }
  const visemes: readonly MouthShapeId[] = ['A', 'EI', 'OU', 'MBP', 'A', 'EI'];
  return visemes[Math.floor(frame / 2) % visemes.length] ?? 'A';
}

/**
 * Helper for Gate G12: verifies face config satisfies minimum eye contrast and presence.
 */
export function checkFaceReadabilitySpec(skinHex: string): {
  eyeSkinContrast: number;
  eyePxAt390: number;
  pass: boolean;
} {
  const hexLum = (hex: string) => {
    const c = hex.replace('#', '');
    const r = parseInt(c.slice(0, 2), 16) / 255;
    const g = parseInt(c.slice(2, 4), 16) / 255;
    const b = parseInt(c.slice(4, 6), 16) / 255;
    const l = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b);
  };
  const lSkin = hexLum(skinHex);
  const lInk = hexLum(STYLE.outline.heroColor);
  const eyeSkinContrast = (Math.max(lSkin, lInk) + 0.05) / (Math.min(lSkin, lInk) + 0.05);
  const eyePxAt390 = 390 * STYLE.minCharHeightFrac.medium * 0.38 * FACE_TOKENS.scleraHeightH;
  return {
    eyeSkinContrast: Number(eyeSkinContrast.toFixed(2)),
    eyePxAt390: Number(eyePxAt390.toFixed(2)),
    pass:
      eyeSkinContrast >= STYLE.qaThresholds.minEyeSkinContrast &&
      eyePxAt390 >= STYLE.qaThresholds.minEyeSizePxAt390,
  };
}

export const DEFAULT_FACE_HEAD_RADIUS = TOKENS.head.radius;
