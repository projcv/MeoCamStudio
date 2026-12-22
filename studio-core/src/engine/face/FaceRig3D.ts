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

const _rigLookMat = new THREE.Matrix4();
const _rigOrigin = new THREE.Vector3(0, 0, 0);
const _rigUpY = new THREE.Vector3(0, 1, 0);
const _rigUpZ = new THREE.Vector3(0, 0, 1);

function orientLocalToNormal(obj: THREE.Object3D, normal: THREE.Vector3): void {
  const up = Math.abs(normal.y) > 0.98 ? _rigUpZ : _rigUpY;
  _rigLookMat.lookAt(normal, _rigOrigin, up);
  obj.quaternion.setFromRotationMatrix(_rigLookMat);
}

/**
 * Exact surface point & outward normal on ellipsoid (x/rx)^2 + (y/ry)^2 + (z/rz)^2 = 1
 * at given (x, y) on the front (+Z) hemisphere, offset outward by `clearance`.
 */
function projectFrontEllipsoidXY(
  x: number,
  y: number,
  rx: number,
  ry: number,
  rz: number,
  clearance: number
): { position: THREE.Vector3; normal: THREE.Vector3 } {
  const nxTerm = x / Math.max(0.001, rx);
  const nyTerm = y / Math.max(0.001, ry);
  const radSq = nxTerm * nxTerm + nyTerm * nyTerm;
  const clampedSq = Math.min(0.92, radSq);
  const scale = radSq > 0.92 ? Math.sqrt(0.92 / radSq) : 1;
  const cx = x * scale;
  const cy = y * scale;
  const cz = rz * Math.sqrt(Math.max(0.08, 1 - clampedSq));
  const normal = new THREE.Vector3(cx / (rx * rx), cy / (ry * ry), cz / (rz * rz)).normalize();
  const position = new THREE.Vector3(cx, cy, cz).addScaledVector(normal, clearance);
  return { position, normal };
}

function normalizeMouthShape(shape: string | undefined, fallback: MouthShapeId = 'closed'): MouthShapeId {
  switch (shape) {
    case 'closed':
    case 'A':
    case 'EI':
    case 'OU':
    case 'MBP':
    case 'smile':
    case 'frown':
    case 'laugh_open':
    case 'open_big':
      return shape;
    case 'rest':
      return 'closed';
    case 'AH':
      return 'A';
    case 'EH':
    case 'IH':
    case 'FV':
    case 'LTH':
      return 'EI';
    case 'OH':
    case 'UW':
    case 'sip':
      return 'OU';
    default:
      return fallback;
  }
}

function unlitFaceMat(color: string, opacity = 1): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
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
    points.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0.014));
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
  heartMesh.position.z = 0.013;
  group.add(heartMesh);
  const shine = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.22, 10),
    unlitFaceMat('#ffffff')
  );
  shine.position.set(-radius * 0.32, radius * 0.22, 0.017);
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
  pool.position.set(0, -sclH * 0.48, 0.014);
  group.add(pool);

  // 3 animated falling teardrops down the cheek
  const drops: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(sclW * 0.2, 8, 8), streamMat);
    drop.scale.set(0.75, 1.38, 0.4);
    drop.position.set((i - 1) * sclW * 0.16, -sclH * (0.65 + i * 0.38), 0.017);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(sclW * 0.08, 6), shineMat);
    hl.position.set(-sclW * 0.04, sclW * 0.05, 0.008);
    drop.add(hl);
    const outline = new THREE.Mesh(new THREE.CircleGeometry(sclW * 0.23, 8), rimMat);
    outline.scale.set(0.78, 1.42, 1);
    outline.position.z = -0.003;
    drop.add(outline);
    group.add(drop);
    drops.push(drop);
  }

  group.visible = false;
  return { group, drops };
}

function createFireGlowEyeGroup(radius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'eye_fire_glow';
  const outer = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.12, 16),
    unlitFaceMat('#ea580c', 0.94)
  );
  outer.position.z = 0.013;
  const mid = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.78, 14),
    unlitFaceMat('#f97316')
  );
  mid.position.set(0, -radius * 0.04, 0.015);
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.44, 12),
    unlitFaceMat('#fef08a')
  );
  core.position.set(0, -radius * 0.06, 0.017);
  // Stylized flame licks rising along the top edge
  const lickShape = new THREE.Shape();
  lickShape.moveTo(-radius * 0.55, radius * 0.25);
  lickShape.quadraticCurveTo(-radius * 0.28, radius * 1.15, 0, radius * 0.68);
  lickShape.quadraticCurveTo(radius * 0.28, radius * 1.25, radius * 0.55, radius * 0.25);
  lickShape.closePath();
  const licks = new THREE.Mesh(new THREE.ShapeGeometry(lickShape), unlitFaceMat('#fb923c', 0.92));
  licks.position.z = 0.014;
  group.add(outer, licks, mid, core);
  group.visible = false;
  return group;
}

function createTargetReflectEyeGroup(radius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'eye_target_reflect';
  const outerRed = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.62, radius * 0.92, 20),
    unlitFaceMat('#ef4444')
  );
  outerRed.position.z = 0.015;
  const innerWhite = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.34, radius * 0.62, 18),
    unlitFaceMat('#ffffff')
  );
  innerWhite.position.z = 0.016;
  const bullseye = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.34, 14),
    unlitFaceMat('#dc2626')
  );
  bullseye.position.z = 0.017;
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.14, 10),
    unlitFaceMat('#fef08a')
  );
  dot.position.z = 0.018;
  group.add(outerRed, innerWhite, bullseye, dot);
  group.visible = false;
  return group;
}

function createCoolShadesOverlay(eyeBaseX: number, sclW: number, sclH: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'face_cool_shades';
  const lensW = Math.max(sclW * 1.48, eyeBaseX * 0.94);
  const lensH = Math.max(sclH * 1.12, lensW * 0.58);
  const frameMat = unlitFaceMat('#09090b');
  const glintMat = unlitFaceMat('#f8fafc', 0.86);

  for (const side of [-1, 1]) {
    const lensGroup = new THREE.Group();
    lensGroup.position.set(side * eyeBaseX, 0, 0);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(lensW, lensH, 0.022), frameMat);
    lensGroup.add(lens);

    // Crisp diagonal cartoon reflection stripes across dark shades
    const glint1 = new THREE.Mesh(new THREE.BoxGeometry(lensW * 0.16, lensH * 0.96, 0.008), glintMat);
    glint1.position.set(-lensW * 0.16, 0, 0.014);
    glint1.rotation.z = -0.45;
    lensGroup.add(glint1);

    const glint2 = new THREE.Mesh(new THREE.BoxGeometry(lensW * 0.08, lensH * 0.88, 0.008), glintMat);
    glint2.position.set(lensW * 0.05, 0, 0.014);
    glint2.rotation.z = -0.45;
    lensGroup.add(glint2);

    group.add(lensGroup);
  }

  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(eyeBaseX * 1.95, lensH * 0.24, 0.024),
    frameMat
  );
  bridge.position.set(0, lensH * 0.34, 0.002);
  group.add(bridge);

  group.visible = false;
  return group;
}

/**
 * 3D-on-2D Spherical Face System (Section 5.2 + Phase 2 Animated Expressions):
 * - Physical face feature meshes projected strictly onto the true head ellipsoid surface
 *   along outward surface normals (zero skull clipping from any camera angle)
 * - 2 catchlights per pupil, dark upper lid, 21 expressions, 9 refined thin-lip mouth shapes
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
  private readonly leftFireGroup: THREE.Group;
  private readonly rightFireGroup: THREE.Group;
  private readonly leftTargetGroup: THREE.Group;
  private readonly rightTargetGroup: THREE.Group;
  private readonly coolShadesGroup: THREE.Group;
  private readonly coolShadesBaseY: number;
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
  private readonly rx: number;
  private readonly ry: number;
  private readonly rz: number;
  private readonly eyeBaseX: number;
  private readonly eyeBaseY: number;
  private readonly browBaseY: number;
  private readonly sclHRef: number;
  private readonly leftEyeNormal: THREE.Vector3;
  private readonly rightEyeNormal: THREE.Vector3;

  constructor(config: FaceRigConfig) {
    this.headRadius = config.headRadius;
    this.headScale = config.headScale;
    this.rx = this.headRadius * config.headScale[0];
    this.ry = this.headRadius * config.headScale[1];
    this.rz = this.headRadius * config.headScale[2];
    this.hasPermanentCheeks = Boolean(config.cheeks);
    this.pivot.name = 'face_rig_3d';

    const H = this.headRadius * 2;
    const headW = H * config.headScale[0];
    const baseClearance = Math.max(FACE_TOKENS.surfaceOffset, 0.022);

    this.eyeBaseX = headW * FACE_TOKENS.eyeSpacingRatioOfHeadWidth * 0.5;
    this.eyeBaseY = H * FACE_TOKENS.eyeCenterOffsetY;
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

    // 1. Build Left & Right Eyes strictly outside the ellipsoid surface along outward normal
    const buildEye = (side: -1 | 1, eyeGroup: THREE.Group, pupilGroup: THREE.Group) => {
      // 1px dark toon rim at z = 0 (never negative so rim never sinks behind the head surface)
      const rimGeo = new THREE.CircleGeometry(1, 20);
      const rim = new THREE.Mesh(rimGeo, unlitFaceMat(inkHex));
      rim.scale.set(sclW * 0.56, sclH * 0.56, 1);
      rim.position.z = 0;
      eyeGroup.add(rim);

      // Crisp white sclera
      const scleraGeo = new THREE.CircleGeometry(1, 20);
      const sclera = new THREE.Mesh(
        scleraGeo,
        unlitFaceMat(config.eyeStyle === 'dot' ? inkHex : '#ffffff')
      );
      sclera.scale.set(sclW * 0.5, sclH * 0.5, 1);
      sclera.position.z = 0.003;
      eyeGroup.add(sclera);

      // Flat toon pupil + 2 catchlights (big + small)
      const pupilR = Math.min(sclW, sclH) * 0.5 * FACE_TOKENS.pupilRatioOfSclera * 1.15;
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(pupilR, 18), unlitFaceMat(inkHex));
      pupil.position.z = 0.007;
      pupilGroup.add(pupil);

      const catchBig = new THREE.Mesh(
        new THREE.CircleGeometry(pupilR * 0.38, 12),
        unlitFaceMat('#ffffff')
      );
      catchBig.position.set(-pupilR * 0.32, pupilR * 0.34, 0.011);
      pupilGroup.add(catchBig);

      const catchSmall = new THREE.Mesh(
        new THREE.CircleGeometry(pupilR * 0.18, 10),
        unlitFaceMat('#ffffff')
      );
      catchSmall.position.set(pupilR * 0.28, -pupilR * 0.24, 0.011);
      pupilGroup.add(catchSmall);

      eyeGroup.add(pupilGroup);

      // Special animated overlays: dizzy spiral, love heart, fire glow, target reticle, crying tears
      const spiral = createSpiralEyeGroup(Math.min(sclW, sclH) * 0.44, inkHex);
      const heart = createHeartEyeGroup(Math.min(sclW, sclH) * 0.48);
      const fire = createFireGlowEyeGroup(Math.min(sclW, sclH) * 0.48);
      const target = createTargetReflectEyeGroup(Math.min(sclW, sclH) * 0.46);
      const tears = createTearStreamGroup(sclW, sclH);
      eyeGroup.add(spiral, heart, fire, target, tears.group);

      // Curved upper lash rim hugging the top sclera curve
      const upperLashGeo = new THREE.RingGeometry(0.92, 1.09, 20, 1, Math.PI * 0.12, Math.PI * 0.76);
      const upperLash = new THREE.Mesh(upperLashGeo, unlitFaceMat(inkHex));
      upperLash.scale.set(sclW * 0.5, sclH * 0.5, 1);
      upperLash.position.z = 0.012;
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
        frame.position.z = 0.020;
        eyeGroup.add(frame);
      }

      const eyeProj = projectFrontEllipsoidXY(
        side * this.eyeBaseX,
        this.eyeBaseY,
        this.rx,
        this.ry,
        this.rz,
        baseClearance
      );
      eyeGroup.position.copy(eyeProj.position);
      orientLocalToNormal(eyeGroup, eyeProj.normal);
      this.pivot.add(eyeGroup);

      return { spiral, heart, fire, target, tears, normal: eyeProj.normal };
    };

    const leftBuilt = buildEye(-1, this.leftEyeGroup, this.leftPupilGroup);
    const rightBuilt = buildEye(1, this.rightEyeGroup, this.rightPupilGroup);
    this.leftSpiralGroup = leftBuilt.spiral;
    this.rightSpiralGroup = rightBuilt.spiral;
    this.leftHeartGroup = leftBuilt.heart;
    this.rightHeartGroup = rightBuilt.heart;
    this.leftFireGroup = leftBuilt.fire;
    this.rightFireGroup = rightBuilt.fire;
    this.leftTargetGroup = leftBuilt.target;
    this.rightTargetGroup = rightBuilt.target;
    this.leftTearGroup = leftBuilt.tears.group;
    this.rightTearGroup = rightBuilt.tears.group;
    this.leftEyeNormal = leftBuilt.normal;
    this.rightEyeNormal = rightBuilt.normal;
    this.tearDrops.push(...leftBuilt.tears.drops, ...rightBuilt.tears.drops);

    // Cool sunglasses overlay mounted slightly proud of both eyes for `cool_shades`
    this.coolShadesGroup = createCoolShadesOverlay(this.eyeBaseX, sclW, sclH);
    const shadesProj = projectFrontEllipsoidXY(0, this.eyeBaseY, this.rx, this.ry, this.rz, baseClearance + 0.032);
    this.coolShadesBaseY = shadesProj.position.y;
    this.coolShadesGroup.position.copy(shadesProj.position);
    orientLocalToNormal(this.coolShadesGroup, shadesProj.normal);
    this.pivot.add(this.coolShadesGroup);

    // Glasses bridge bar
    if (config.eyeStyle === 'glasses_round') {
      const bridgeProj = projectFrontEllipsoidXY(0, this.eyeBaseY, this.rx, this.ry, this.rz, baseClearance + 0.022);
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(this.eyeBaseX * 0.72, 0.018, 0.012),
        unlitFaceMat('#2a221c')
      );
      bridge.position.copy(bridgeProj.position);
      orientLocalToNormal(bridge, bridgeProj.normal);
      this.pivot.add(bridge);
    }

    // 2. Eyebrows (capsule meshes projected onto upper forehead ellipsoid)
    const browThickness =
      config.browStyle === 'bushy' ? 0.032 : config.browStyle === 'thick' ? 0.024 : 0.016;
    const browLen = H * 0.18;
    const browGeo = new THREE.CapsuleGeometry(browThickness, browLen, 4, 8);
    browGeo.rotateZ(Math.PI / 2);
    const browMat = unlitFaceMat(config.browStyle === 'bushy' ? '#524b44' : inkHex);

    const leftBrowProj = projectFrontEllipsoidXY(-this.eyeBaseX, this.browBaseY, this.rx, this.ry, this.rz, baseClearance + 0.008);
    this.leftBrow.geometry = browGeo;
    this.leftBrow.material = browMat;
    this.leftBrow.position.copy(leftBrowProj.position);
    orientLocalToNormal(this.leftBrow, leftBrowProj.normal);
    this.leftBrow.visible = config.browStyle !== 'none';
    this.pivot.add(this.leftBrow);

    const rightBrowProj = projectFrontEllipsoidXY(this.eyeBaseX, this.browBaseY, this.rx, this.ry, this.rz, baseClearance + 0.008);
    this.rightBrow.geometry = browGeo;
    this.rightBrow.material = browMat;
    this.rightBrow.position.copy(rightBrowProj.position);
    orientLocalToNormal(this.rightBrow, rightBrowProj.normal);
    this.rightBrow.visible = config.browStyle !== 'none';
    this.pivot.add(this.rightBrow);

    // 3. Nose (protrudes slightly for silhouette read at 3/4 & profile yaw)
    const noseProj = projectFrontEllipsoidXY(0, H * FACE_TOKENS.noseOffsetY, this.rx, this.ry, this.rz, baseClearance + 0.012);
    this.noseGroup.position.copy(noseProj.position);
    orientLocalToNormal(this.noseGroup, noseProj.normal);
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
      triOutline.position.z = -0.006;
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

    // 4. Mouth group projected onto lower chin ellipsoid normal (zero clipping + thinner refined lips!)
    const mouthW = H * FACE_TOKENS.mouthWidthH;
    const mouthProj = projectFrontEllipsoidXY(
      0,
      H * FACE_TOKENS.mouthOffsetY,
      this.rx,
      this.ry,
      this.rz,
      baseClearance + 0.010
    );
    this.mouthGroup.name = 'mouth_group';
    this.mouthGroup.position.copy(mouthProj.position);
    orientLocalToNormal(this.mouthGroup, mouthProj.normal);
    this.pivot.add(this.mouthGroup);

    // Closed line (slimmed from radius 0.013 -> 0.0075)
    this.mouthClosedLine = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0075, mouthW, 4, 10),
      unlitFaceMat(inkHex)
    );
    this.mouthClosedLine.name = 'mouth_closed_line';
    this.mouthClosedLine.rotation.z = Math.PI / 2;
    this.mouthGroup.add(this.mouthClosedLine);

    // Smile arc (slimmed from tube 0.015 -> 0.0082)
    this.mouthSmileArc = new THREE.Mesh(
      new THREE.TorusGeometry(mouthW * 0.60, 0.0082, 8, 20, Math.PI),
      unlitFaceMat(inkHex)
    );
    this.mouthSmileArc.name = 'mouth_smile_arc';
    this.mouthSmileArc.rotation.z = Math.PI;
    this.mouthSmileArc.position.y = 0.030;
    this.mouthGroup.add(this.mouthSmileArc);

    // Frown arc (slimmed from tube 0.015 -> 0.0082)
    this.mouthFrownArc = new THREE.Mesh(
      new THREE.TorusGeometry(mouthW * 0.55, 0.0082, 8, 20, Math.PI),
      unlitFaceMat(inkHex)
    );
    this.mouthFrownArc.name = 'mouth_frown_arc';
    this.mouthFrownArc.position.y = -0.036;
    this.mouthGroup.add(this.mouthFrownArc);

    // Open mouth cavity + thin lip rim + tongue (for A, EI, OU, laugh_open, open_big)
    this.mouthOpenFill = new THREE.Mesh(
      new THREE.CircleGeometry(mouthW * 0.54, 22),
      unlitFaceMat('#381318')
    );
    this.mouthOpenFill.name = 'mouth_open_fill';
    const openRim = new THREE.Mesh(
      new THREE.RingGeometry(mouthW * 0.525, mouthW * 0.580, 22),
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

    // 5. Dynamic blush cheeks projected cleanly on ellipsoid
    const cheekGeo = new THREE.CircleGeometry(0.062, 14);
    this.blushMat = unlitFaceMat('#f47272', config.cheeks ? 0.42 : 0.0);
    for (const side of [-1, 1]) {
      const cProj = projectFrontEllipsoidXY(
        side * (this.eyeBaseX + 0.09),
        this.eyeBaseY - 0.14,
        this.rx,
        this.ry,
        this.rz,
        baseClearance - 0.004
      );
      const c = new THREE.Mesh(cheekGeo, this.blushMat);
      c.scale.set(1.25, 0.72, 1);
      c.position.copy(cProj.position);
      orientLocalToNormal(c, cProj.normal);
      c.visible = this.hasPermanentCheeks;
      this.pivot.add(c);
      this.blushMeshes.push(c);
    }

    if (config.whiskers) {
      const wMat = unlitFaceMat(inkHex);
      for (const side of [-1, 1]) {
        for (const dy of [-0.025, 0.025]) {
          const wProj = projectFrontEllipsoidXY(
            side * (this.eyeBaseX + 0.14),
            this.eyeBaseY - 0.14 + dy,
            this.rx,
            this.ry,
            this.rz,
            baseClearance
          );
          const w = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.010, 0.006), wMat);
          w.position.copy(wProj.position);
          orientLocalToNormal(w, wProj.normal);
          w.rotateZ(side * dy * 4.5);
          this.pivot.add(w);
        }
      }
    }

    if (config.wrinkles) {
      const wrMat = unlitFaceMat('#8c7a6b', 0.6);
      for (const dy of [0.06, 0.10]) {
        const wrProj = projectFrontEllipsoidXY(0, this.browBaseY + dy, this.rx, this.ry, this.rz, baseClearance - 0.002);
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.009, 0.005), wrMat);
        line.position.copy(wrProj.position);
        orientLocalToNormal(line, wrProj.normal);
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
    const preset: ExpressionPreset =
      FACE_TOKENS.expressions[params.expression] ?? FACE_TOKENS.expressions.neutral;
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

    // 2. Stepped 2-frame blink squash (1 -> 0.1) — disabled during wide, spiral_dizzy, heart_love, fire_glow, target_reflect, shades_cool
    const isSpiral = preset.eyeMode === 'spiral_dizzy';
    const isHeart = preset.eyeMode === 'heart_love';
    const isFire = preset.eyeMode === 'fire_glow';
    const isTarget = preset.eyeMode === 'target_reflect';
    const isShades = preset.eyeMode === 'shades_cool';
    const isCry = preset.eyeMode === 'cry_stream' || Boolean(preset.tearFlow);
    const allowBlink =
      params.blinking &&
      preset.eyeMode !== 'wide' &&
      !isSpiral &&
      !isHeart &&
      !isFire &&
      !isTarget &&
      !isShades;
    const eyeScaleY = allowBlink ? 0.1 : preset.eyeScaleY;

    this.leftEyeGroup.scale.set(leftScaleX, eyeScaleY, 1);
    this.rightEyeGroup.scale.set(rightScaleX, eyeScaleY, 1);

    // Keep pupils round when eyeScaleY narrows slightly for non-blink expressions
    const pupilCompY = allowBlink ? 1 : Math.min(1.22, 1 / Math.sqrt(Math.max(0.55, eyeScaleY)));
    this.leftPupilGroup.scale.set(1, pupilCompY, 1);
    this.rightPupilGroup.scale.set(1, pupilCompY, 1);

    // Toggle special eye modes (normal pupils vs dizzy spirals vs heart eyes vs fire glow vs target lock vs cool shades)
    const hideStandardPupil = isSpiral || isHeart || isFire || isTarget;
    this.leftPupilGroup.visible = !hideStandardPupil;
    this.rightPupilGroup.visible = !hideStandardPupil;
    this.leftSpiralGroup.visible = isSpiral;
    this.rightSpiralGroup.visible = isSpiral;
    this.leftHeartGroup.visible = isHeart;
    this.rightHeartGroup.visible = isHeart;
    this.leftFireGroup.visible = isFire;
    this.rightFireGroup.visible = isFire;
    this.leftTargetGroup.visible = isTarget;
    this.rightTargetGroup.visible = isTarget;
    this.coolShadesGroup.visible = isShades;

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
    if (isFire) {
      const flicker = 0.94 + Math.abs(Math.sin(frame * 0.42)) * 0.20;
      const sway = Math.sin(frame * 0.35) * 0.08;
      this.leftFireGroup.scale.set(1.0, flicker, 1);
      this.rightFireGroup.scale.set(1.0, flicker, 1);
      this.leftFireGroup.rotation.z = sway;
      this.rightFireGroup.rotation.z = -sway;
    }
    if (isTarget) {
      const lockPulse = 0.96 + Math.sin(frame * 0.25) * 0.10;
      this.leftTargetGroup.scale.setScalar(lockPulse);
      this.rightTargetGroup.scale.setScalar(lockPulse);
    }
    if (isShades) {
      // Subtle confident bounce/settle on the sunglasses
      const settle = Math.sin(frame * 0.12) * 0.005;
      this.coolShadesGroup.position.y = this.coolShadesBaseY + settle;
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

    // 4. Brows projected onto curved forehead ellipsoid (including asymmetric tilt for suspicious / confused / thinking / dizzy!)
    const browRad = THREE.MathUtils.degToRad(preset.browTiltDeg);
    const asymDeg = preset.browAsymmetryDeg ?? 0;
    const asymRad = THREE.MathUtils.degToRad(asymDeg);
    const browY = this.browBaseY + preset.browLiftH * H;
    const baseClearance = Math.max(FACE_TOKENS.surfaceOffset, 0.022);
    const leftBrowY = browY - (asymDeg ? 0.008 * H : 0);
    const rightBrowY = browY + (asymDeg ? 0.012 * H : 0);
    const leftBrowProj = projectFrontEllipsoidXY(-this.eyeBaseX, leftBrowY, this.rx, this.ry, this.rz, baseClearance + 0.008);
    this.leftBrow.position.copy(leftBrowProj.position);
    orientLocalToNormal(this.leftBrow, leftBrowProj.normal);
    this.leftBrow.rotateZ(-browRad + asymRad * 0.45);

    const rightBrowProj = projectFrontEllipsoidXY(this.eyeBaseX, rightBrowY, this.rx, this.ry, this.rz, baseClearance + 0.008);
    this.rightBrow.position.copy(rightBrowProj.position);
    orientLocalToNormal(this.rightBrow, rightBrowProj.normal);
    this.rightBrow.rotateZ(browRad + asymRad * 0.65);

    // 4b. Eye slant modulation applied cleanly in the tangent plane of each eye's surface normal
    const slantZ =
      preset.eyeMode === 'angry_slant' || preset.eyeMode === 'fire_glow'
        ? 0.14
        : preset.eyeMode === 'happy_arc'
          ? -0.08
          : isCry
            ? -0.14
            : 0;
    orientLocalToNormal(this.leftEyeGroup, this.leftEyeNormal);
    this.leftEyeGroup.rotateZ(-slantZ);
    orientLocalToNormal(this.rightEyeGroup, this.rightEyeNormal);
    this.rightEyeGroup.rotateZ(slantZ);

    // 5. Mouth viseme / expression switch + loud speech cheat (1.2x) — guaranteed never missing!
    const shape = normalizeMouthShape(params.mouthShape, preset.mouthDefault);
    const boost = params.loudSpeech ? FACE_TOKENS.faceCheat.loudSpeechMouthBoost : 1.0;

    this.mouthGroup.visible = true;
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

    // Absolute safeguard: never allow all mouth meshes to be hidden simultaneously
    if (
      !this.mouthClosedLine.visible &&
      !this.mouthSmileArc.visible &&
      !this.mouthFrownArc.visible &&
      !this.mouthOpenFill.visible
    ) {
      this.mouthClosedLine.visible = true;
    }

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
    return (FACE_TOKENS.expressions[expression] ?? FACE_TOKENS.expressions.neutral).mouthDefault;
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
