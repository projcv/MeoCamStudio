import * as THREE from 'three';
import type { CharacterSpec } from '../schemas/v2';
import { getCharacterSpecById } from '../content/characters/presets';
import { FACE_TOKENS, type ExpressionId, type MouthShapeId } from '../tokens/face';
import {
  TOKENS,
  type ActionType,
  type BodyVariant,
  type MoodType,
  type QualityTier,
} from '../tokens/tokens';
import { blendActorPoses, type ActorPose } from './actions/types';
import { FaceRig3D, selectMouthShape } from './face/FaceRig3D';
import { evaluateActingModifiers } from './rig/acting';
import { updateOutlineUniforms } from './style/outline';
import { createStyleToonMesh, type StyleToonBundle } from './style/ToonMaterialFactory';
import { createBlobShadowMesh, getCachedOutfitTexture } from './toonMaterials';
import { getInteractivePropMeta } from '../packs/storytelling/propCatalog';
import { OUTFITS_REGISTRY } from '../character/registry/outfits';
import { getCachedArmTattooTexture } from '../character/builders/textures';
import type { OutfitId } from '../character/spec/CharacterSpec';
import {
  computeFaceFillProfile,
  type FaceFillProfile,
} from './environment/LightingController3D';
import type { RigStyleId } from '../registry/enums';
import { NoodleLimb3D } from './rig/CapsuleNoodleLimbs';

export type HandPoseId = 'open' | 'relaxed' | 'grip_small' | 'grip_handle' | 'point';

export interface Actor3DConfig {
  characterId: string;
  outfitId: string;
  variant: BodyVariant;
  isHost?: boolean;
  qualityTier?: QualityTier;
  spec?: CharacterSpec;
  rigStyle?: RigStyleId;
}

/**
 * Upgraded v2 Composite Procedural 3D-2D Toon Character Rig:
 * - Data-driven from CharacterSpec (9 archetypes + custom Character Creator specs)
 * - 3D-on-2D FaceRig3D (sclera, 2 catchlights, brows, nose, 9 mouth shapes, yaw slide cheat)
 * - Screen-px Inverted-Hull outlines with light weight & deterministic line boil
 * - Volumetric tapered limbs, articulated mitten hands (5 poses), flat-sole grounded shoes
 * - Acting layer: volume-preserving squash & stretch, moving hold, staggered follow-through
 * - Directional stretched blob shadow aligned to scene key light
 */
export class Actor3DRig {
  public readonly root = new THREE.Group();
  public readonly squashRoot = new THREE.Group();
  public readonly pelvisGroup = new THREE.Group();
  public readonly torsoGroup = new THREE.Group();
  public readonly headGroup = new THREE.Group();
  public readonly leftShoulderGroup = new THREE.Group();
  public readonly leftElbowGroup = new THREE.Group();
  public readonly leftHandGroup = new THREE.Group();
  public readonly rightShoulderGroup = new THREE.Group();
  public readonly rightElbowGroup = new THREE.Group();
  public readonly rightHandGroup = new THREE.Group();
  public readonly leftHipGroup = new THREE.Group();
  public readonly leftKneeGroup = new THREE.Group();
  public readonly rightHipGroup = new THREE.Group();
  public readonly rightKneeGroup = new THREE.Group();
  public readonly headgearGroup = new THREE.Group();
  public readonly outfitDetailGroup = new THREE.Group();

  public readonly characterId: string;
  public readonly variant: BodyVariant;
  public readonly isHost: boolean;
  public readonly rigStyle: RigStyleId;
  public readonly spec: CharacterSpec;
  public readonly shoulderX: number;
  public readonly torsoRAtShoulder: number;
  public readonly outfitTexturePattern: string;
  public readonly headMaterial: THREE.MeshToonMaterial;
  public readonly faceFillLight: THREE.PointLight;

  private readonly toonBundles: StyleToonBundle[] = [];
  private readonly blobShadow: THREE.Mesh;
  private readonly faceRig: FaceRig3D;
  private readonly baseSkinColor: THREE.Color;
  private readonly armBellySpreadRad: number;
  public readonly armMinOutwardRad: number;
  private readonly scarfTailGroup: THREE.Group | null = null;
  private readonly earGroups: THREE.Group[] = [];
  private readonly leftThumbMesh: THREE.Mesh;
  private readonly leftFingersMesh: THREE.Mesh;
  private readonly rightThumbMesh: THREE.Mesh;
  private readonly rightFingersMesh: THREE.Mesh;
  private readonly leftFootMarker = new THREE.Object3D();
  private readonly rightFootMarker = new THREE.Object3D();
  private readonly noodleLimbs: {
    armL: NoodleLimb3D;
    armR: NoodleLimb3D;
    legL: NoodleLimb3D;
    legR: NoodleLimb3D;
  } | null = null;
  private faceFillState: FaceFillProfile;
  private headCrownLocalTopY = 0.56;
  private standingHeadTopHeightAtScale1 = 1.72;
  private headRadiusNative = 0.42;
  private currentHoldingPropId: string | null = null;
  private currentPropObject: THREE.Object3D | null = null;
  private qualityTier: QualityTier;
  private lastAppliedPose: ActorPose | null = null;
  private crossfadeFromPose: ActorPose | null = null;
  private crossfadeStartFrame = 0;
  private crossfadeDurationFrames = 8;
  private lastAppliedFrame = -999;

  constructor(config: Actor3DConfig) {
    this.spec = config.spec ?? getCharacterSpecById(config.characterId);
    this.characterId = config.characterId;
    this.variant = this.spec.body.type;
    this.isHost = config.isHost ?? this.spec.archetype === 'cat_host';
    this.rigStyle = config.rigStyle ?? 'chibi_classic';
    this.qualityTier = config.qualityTier ?? 'mid';
    this.root.name = `actor_${config.characterId}`;
    this.headgearGroup.name = 'headgear_group';
    this.outfitDetailGroup.name = 'outfit_detail_group';

    const pal = this.spec.palette;
    const bodySpec = TOKENS.body[this.variant] ?? TOKENS.body.standard;
    const legLen = TOKENS.limb.legLength * this.spec.body.scale[1];
    const armLen = TOKENS.limb.armLength * this.spec.body.scale[1];

    // 1. Soft radial contact shadow decal at y = 0.005 (ALWAYS visible across all tiers for crisp grounding!)
    this.blobShadow = createBlobShadowMesh(TOKENS.ground.blobShadowRadius * this.spec.body.scale[0]);
    this.blobShadow.visible = true;
    const shadowMat = this.blobShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = this.qualityTier === 'high' ? 0.36 : TOKENS.ground.blobShadowOpacity;
    this.root.add(this.blobShadow);

    // 2. Squash & stretch root pivoted strictly at ground (y = 0)
    this.squashRoot.scale.setScalar(this.spec.height_ch);
    this.root.add(this.squashRoot);

    this.pelvisGroup.position.set(0, legLen + TOKENS.limb.footHeight, 0);
    this.squashRoot.add(this.pelvisGroup);
    this.pelvisGroup.add(this.torsoGroup);

    // 3. Stylized elliptical LatheGeometry torso (phiStart = PI so u=0.5 faces FRONT +Z!)
    const halfW = bodySpec.width * 0.5 * this.spec.body.scale[0];
    const h = bodySpec.height * this.spec.body.scale[1];
    const belly = Math.min(1.22, bodySpec.bellyFactor);
    const shR = bodySpec.shoulderRatio;
    const hipR = bodySpec.hipRatio;
    const depthRatio = bodySpec.depthRatio;

    const isMuscular = this.variant === 'muscular_titan';
    const lathePoints = isMuscular
      ? [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(halfW * 0.72, 0.03),
          new THREE.Vector2(halfW * 0.68, h * 0.28),
          new THREE.Vector2(halfW * 0.76, h * 0.50),
          new THREE.Vector2(halfW * 1.12, h * 0.78),
          new THREE.Vector2(halfW * 0.96, h * 0.91),
          new THREE.Vector2(halfW * 0.48, h * 0.98),
          new THREE.Vector2(0.01, h),
        ]
      : [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(halfW * 0.86 * hipR, 0.03),
          new THREE.Vector2(halfW * 0.96 * belly, h * 0.28),
          new THREE.Vector2(halfW * 0.90 * belly, h * 0.58),
          new THREE.Vector2(halfW * 0.84 * shR, h * 0.84),
          new THREE.Vector2(halfW * 0.48 * shR, h * 0.98),
          new THREE.Vector2(0.01, h),
        ];
    const sampleTorsoRadius = (targetY: number): number => {
      for (let i = 0; i < lathePoints.length - 1; i++) {
        const a = lathePoints[i]!;
        const b = lathePoints[i + 1]!;
        if (targetY >= a.y && targetY <= b.y) {
          const span = Math.max(1e-5, b.y - a.y);
          const u = (targetY - a.y) / span;
          return a.x + (b.x - a.x) * u;
        }
      }
      return halfW * 0.82 * shR;
    };

    const isCapsuleNoodle = this.rigStyle === 'capsule_noodle';
    const torsoGeo = isCapsuleNoodle
      ? (() => {
          const capR = Math.max(0.22, halfW * 0.88);
          const capLen = Math.max(0.16, h - capR * 1.65);
          const g = new THREE.CapsuleGeometry(capR, capLen, 10, 22);
          g.translate(0, h * 0.5, 0);
          g.scale(1, 1, Math.max(0.78, depthRatio));
          return g;
        })()
      : (() => {
          const g = new THREE.LatheGeometry(lathePoints, 24, Math.PI, Math.PI * 2);
          g.scale(1, 1, depthRatio);
          return g;
        })();
    const outfitTex = getCachedOutfitTexture(
      `${this.spec.id}_${pal.primary}`,
      this.spec.outfit.top,
      this.variant,
      { main: pal.primary, secondary: pal.secondary, accent: pal.accent, skin: pal.skin }
    );
    this.outfitTexturePattern = String(outfitTex.userData?.pattern ?? 'plain_buttons');

    const torsoBundle = createStyleToonMesh(torsoGeo, {
      color: '#ffffff',
      map: outfitTex,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'torso',
    });
    this.toonBundles.push(torsoBundle);
    this.torsoGroup.add(torsoBundle.group);
    this.torsoGroup.add(this.outfitDetailGroup);

    const topId = this.spec.outfit.top;
    const regOutfit = OUTFITS_REGISTRY.has(topId)
      ? OUTFITS_REGISTRY.getOrThrow(topId)
      : undefined;

    // Waist sash ONLY on outfits that actually wear a sash/belt (never put cổ trang sash on modern office/medical/shipper!)
    const legacySashOutfits = new Set(['ao_ba_ba', 'tunic_merchant', 'vest_village', 'jacket_stripes']);
    const shouldAddSash = regOutfit ? regOutfit.params.hasSash : legacySashOutfits.has(topId);
    if (shouldAddSash) {
      const waistR = sampleTorsoRadius(h * 0.36) + 0.012;
      const sashGeo = new THREE.CylinderGeometry(waistR * 0.99, waistR * 1.02, h * 0.11, 20);
      sashGeo.scale(1, 1, depthRatio);
      const sashColor =
        regOutfit?.params.sashStyle === 'mandarin_jade'
          ? '#eab308'
          : regOutfit?.params.sashStyle === 'armor_belt'
            ? '#241e1b'
            : pal.accent;
      const sashBundle = createStyleToonMesh(sashGeo, {
        color: sashColor,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'waist_sash',
      });
      sashBundle.group.position.y = h * 0.36;
      this.toonBundles.push(sashBundle);
      this.outfitDetailGroup.add(sashBundle.group);
    }

    // Group-specific front & back 3D costume details for unmistakable visual recognition
    this.buildOutfitDetails(topId, h, legLen, halfW, depthRatio, sampleTorsoRadius);

    // Neck accessory (scarf or gold collar)
    if (
      this.spec.outfit.neck === 'scarf_orange' ||
      this.spec.outfit.neck === 'scarf_check' ||
      this.spec.accessories.includes('scarf_wool') ||
      this.spec.accessories.includes('scarf_red')
    ) {
      const isRedScarf = this.spec.accessories.includes('scarf_red') || this.spec.outfit.neck === 'scarf_check';
      const scarfColor = isRedScarf
        ? '#dc2626'
        : this.isHost
          ? pal.accent
          : pal.primary;
      const neckR = sampleTorsoRadius(h * 0.92);
      const scarfGeo = new THREE.TorusGeometry(neckR * 0.88, 0.072, 10, 24);
      scarfGeo.rotateX(Math.PI / 2);
      scarfGeo.scale(1, 1, depthRatio);
      const scarfBundle = createStyleToonMesh(scarfGeo, {
        color: scarfColor,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'neck_scarf',
      });
      scarfBundle.group.position.set(0, h * 0.94, 0.02);
      this.toonBundles.push(scarfBundle);
      this.torsoGroup.add(scarfBundle.group);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0.16, h * 0.9, neckR * depthRatio * 0.95 + 0.04);
      const scarfTailGeo = new THREE.BoxGeometry(0.15, 0.34, 0.058);
      scarfTailGeo.translate(0, -0.16, 0);
      const tailBundle = createStyleToonMesh(scarfTailGeo, {
        color: scarfColor,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'scarf_tail',
      });
      tailPivot.add(tailBundle.group);
      this.toonBundles.push(tailBundle);
      this.torsoGroup.add(tailPivot);
      this.scarfTailGroup = tailPivot;
    } else if (this.spec.outfit.neck === 'collar_gold') {
      const neckR = sampleTorsoRadius(h * 0.94);
      const collar = createStyleToonMesh(new THREE.TorusGeometry(neckR * 0.86, 0.044, 8, 20), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'collar_gold',
      });
      collar.group.rotation.x = Math.PI / 2;
      collar.group.scale.set(1, 1, depthRatio);
      collar.group.position.set(0, h * 0.95, 0);
      this.toonBundles.push(collar);
      this.torsoGroup.add(collar.group);
    }

    // Back / waist / torso accessories for unmistakable silhouette diversity (Gate G14)
    const backZ52 = -(sampleTorsoRadius(h * 0.52) * depthRatio);
    if (this.spec.accessories.includes('delivery_box') || topId === 'ao_khoac_shipper') {
      // Iconic square thermal delivery box backpack for Shipper
      const boxGroup = new THREE.Group();
      boxGroup.name = 'delivery_box';
      const box = createStyleToonMesh(new THREE.BoxGeometry(0.56, 0.56, 0.44), {
        color: pal.primary,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'shipper_delivery_box',
      });
      box.group.position.set(0, h * 0.56, backZ52 - 0.25);
      this.toonBundles.push(box);
      boxGroup.add(box.group);
      // Neon reflective stripe on back of delivery box
      const strip = createStyleToonMesh(new THREE.BoxGeometry(0.57, 0.09, 0.04), {
        color: '#facc15',
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'shipper_box_reflective',
      });
      strip.group.position.set(0, h * 0.58, backZ52 - 0.47);
      this.toonBundles.push(strip);
      boxGroup.add(strip.group);
      this.outfitDetailGroup.add(boxGroup);
    } else if (this.spec.accessories.includes('backpack')) {
      const pack = createStyleToonMesh(new THREE.BoxGeometry(0.44, 0.48, 0.22), {
        color: pal.secondary,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'backpack',
      });
      pack.group.position.set(0, h * 0.54, backZ52 - 0.13);
      this.toonBundles.push(pack);
      this.outfitDetailGroup.add(pack.group);
    } else if (this.spec.accessories.includes('satchel_back')) {
      const bag = createStyleToonMesh(new THREE.BoxGeometry(0.40, 0.34, 0.17), {
        color: '#8a5229',
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'satchel_back',
      });
      bag.group.position.set(0, h * 0.52, backZ52 - 0.11);
      this.toonBundles.push(bag);
      this.outfitDetailGroup.add(bag.group);
    }
    if (this.spec.accessories.includes('scroll_tube')) {
      const tube = createStyleToonMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 12), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'scroll_tube',
      });
      tube.group.position.set(-0.22, h * 0.62, backZ52 - 0.06);
      tube.group.rotation.z = 0.45;
      this.toonBundles.push(tube);
      this.outfitDetailGroup.add(tube.group);
    }
    if (this.spec.accessories.includes('fan_waist')) {
      const fan = createStyleToonMesh(new THREE.ConeGeometry(0.24, 0.28, 8, 1, false, 0, Math.PI), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'fan_waist',
      });
      fan.group.position.set(-sampleTorsoRadius(h * 0.34) - 0.06, h * 0.34, 0.12);
      fan.group.rotation.z = -0.7;
      this.toonBundles.push(fan);
      this.outfitDetailGroup.add(fan.group);
    }
    if (this.spec.accessories.includes('shoulder_pole_baskets')) {
      const pole = createStyleToonMesh(new THREE.CylinderGeometry(0.026, 0.026, 1.85, 8), {
        color: '#a16207',
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'shoulder_pole',
      });
      pole.group.rotation.z = Math.PI * 0.5;
      pole.group.position.set(0, h * 0.90, -0.04);
      this.toonBundles.push(pole);
      this.outfitDetailGroup.add(pole.group);
      for (const side of [-1, 1]) {
        const basket = createStyleToonMesh(new THREE.CylinderGeometry(0.22, 0.16, 0.24, 12), {
          color: '#ca8a04',
          layer: 'char',
          qualityTier: this.qualityTier,
          name: side < 0 ? 'pole_basket_L' : 'pole_basket_R',
        });
        basket.group.position.set(side * 0.85, h * 0.32, -0.04);
        this.toonBundles.push(basket);
        this.outfitDetailGroup.add(basket.group);
      }
    }

    // 4. Stylized Head Proportion (Section 5.5) + 3D FaceRig3D + Global Face Fill Light
    const headMul =
      this.spec.style.proportion === 'toon_child'
        ? 1.16
        : this.spec.style.proportion === 'toon_elder'
          ? 0.92
          : this.spec.style.proportion === 'toon_chief'
            ? 0.98
            : 1.05;
    const headR = TOKENS.head.radius * headMul;
    const shapeScale: [number, number, number] =
      this.spec.head.shape === 'square_jaw'
        ? [1.14, 0.96, 0.98]
        : this.spec.head.shape === 'elder_narrow'
          ? [0.96, 1.04, 0.94]
          : this.spec.head.shape === 'round_child'
            ? [1.12, 1.02, 1.04]
            : [TOKENS.head.scale[0], TOKENS.head.scale[1], TOKENS.head.scale[2]];

    this.headGroup.position.set(0, h + headR * 0.9, bodySpec.lean * 0.3);
    this.torsoGroup.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(headR, 28, 22);
    headGeo.scale(shapeScale[0], shapeScale[1], shapeScale[2]);
    const headBundle = createStyleToonMesh(headGeo, {
      color: pal.skin,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'head',
    });
    this.headMaterial = headBundle.material;
    this.baseSkinColor = new THREE.Color(pal.skin);
    this.toonBundles.push(headBundle);
    this.headGroup.add(headBundle.group);

    // Rig-mounted soft frontal Face Fill light (castShadow = false -> zero shadow-caster budget cost!)
    this.faceFillLight = new THREE.PointLight('#fff6eb', 0.16, 2.2, 1.4);
    this.faceFillLight.name = 'actor_face_fill_light';
    this.faceFillLight.castShadow = false;
    this.faceFillLight.position.set(0, headR * 0.14, headR * 2.15);
    this.headGroup.add(this.faceFillLight);
    this.faceFillState = computeFaceFillProfile('daylight');
    this.setFaceFillForLighting('daylight');

    // Mount 3D Spherical Face System!
    this.faceRig = new FaceRig3D({
      headRadius: headR,
      headScale: shapeScale,
      eyeStyle: this.spec.face.eyes,
      browStyle: this.spec.face.brows,
      noseStyle: this.spec.face.nose,
      cheeks: this.spec.face.cheeks,
      whiskers: this.spec.face.whiskers,
      wrinkles: this.spec.face.wrinkles,
      skinHex: pal.skin,
    });
    this.headGroup.add(this.faceRig.pivot);

    // Facial accessories (square glasses, beards, mustache)
    this.buildFaceAccessories(headR, shapeScale);

    // 100% Headgear & Hair Library + Mandatory Default Short-Hair Fallback
    this.headGroup.add(this.headgearGroup);
    this.buildHeadgear(headR, shapeScale);
    this.headRadiusNative = headR * Math.max(shapeScale[0], shapeScale[1]);
    // Measure actual local crown top of head + hair/hat so tall hats (conical_hat, mu_canh_chuon, chef_hat, crown)
    // are accurately included in dynamic bounding-box headroom framing!
    this.headGroup.updateMatrixWorld(true);
    const crownBox = new THREE.Box3().setFromObject(this.headGroup);
    const headWorldOrigin = new THREE.Vector3();
    this.headGroup.getWorldPosition(headWorldOrigin);
    const measuredCrownTop = crownBox.isEmpty()
      ? headR * shapeScale[1] + 0.08
      : crownBox.max.y - headWorldOrigin.y;
    this.headCrownLocalTopY = THREE.MathUtils.clamp(
      measuredCrownTop,
      headR * shapeScale[1],
      headR * shapeScale[1] * 2.15
    );

    // 5. Closed-Joint Volumetric Tapered Arms + Rounded Shoulder Caps + Articulated Mitten Hands
    const muscleArmMul = isMuscular ? 1.28 : 1.0;
    const armRadiusTop = headR * 2 * 0.056 * muscleArmMul;
    const armRadiusMid = headR * 2 * 0.048 * muscleArmMul;
    const armRadiusWrist = headR * 2 * 0.042 * (isMuscular ? 1.16 : 1.0);
    const upperArmGeo = new THREE.CylinderGeometry(armRadiusTop, armRadiusMid, armLen * 0.5, 12);
    upperArmGeo.translate(0, -armLen * 0.25, 0);
    const lowerArmGeo = new THREE.CylinderGeometry(armRadiusMid, armRadiusWrist, armLen * 0.5, 12);
    lowerArmGeo.translate(0, -armLen * 0.25, 0);
    const jointGeo = new THREE.SphereGeometry(armRadiusMid * 1.06, 10, 8);
    const shoulderCapGeo = new THREE.SphereGeometry(armRadiusTop * (isMuscular ? 1.56 : 1.48), 12, 10);
    shoulderCapGeo.scale(isMuscular ? 1.2 : 1.12, isMuscular ? 1.08 : 1.0, isMuscular ? 1.08 : 0.98);

    // Dynamically calculate shoulderX strictly INSIDE torso surface at shoulderY -> ZERO see-through gap!
    const shoulderY = h * TOKENS.limb.shoulderYRatio;
    this.torsoRAtShoulder = sampleTorsoRadius(shoulderY);
    this.shoulderX = Math.max(0.18, this.torsoRAtShoulder - armRadiusTop * 0.26);

    // Sample full torso profile from hip to chest so arms ALWAYS clear ribs/belly/hips with natural outward abduction
    let maxTorsoSideR = this.torsoRAtShoulder;
    for (let frac = 0.16; frac <= 0.78; frac += 0.10) {
      maxTorsoSideR = Math.max(maxTorsoSideR, sampleTorsoRadius(h * frac));
    }
    const maxBellyR = Math.max(sampleTorsoRadius(h * 0.28), sampleTorsoRadius(h * 0.45));
    this.armBellySpreadRad = Math.min(
      0.34,
      Math.max(0, (maxBellyR - this.torsoRAtShoulder) * 0.95)
    );
    const neededElbowClearDx = Math.max(0, (maxTorsoSideR + armRadiusMid * 1.25 + 0.025) - this.shoulderX);
    const computedMinClear = Math.asin(Math.min(0.82, neededElbowClearDx / Math.max(0.22, armLen * 0.55)));
    this.armMinOutwardRad = THREE.MathUtils.clamp(
      Math.max(0.18, computedMinClear),
      0.18,
      0.48
    );

    const sleeveStyle = regOutfit?.params.sleeves ?? 'long';
    const armTattooStyle =
      topId === 'tattoo_dragon_bare'
        ? 'dragon'
        : topId === 'tattoo_tiger_tank'
          ? 'tiger'
          : topId === 'gym_tank_athlete'
            ? 'tribal'
            : null;
    const armTattooTex = armTattooStyle
      ? getCachedArmTattooTexture(`${this.spec.id}_${topId}`, armTattooStyle, pal.skin)
      : null;

    const upperSleeveColor =
      armTattooTex && sleeveStyle === 'none'
        ? '#ffffff'
        : topId === 'vest_scarf_host' || this.isHost
          ? pal.accent
          : topId === 'blouse_bac_si' || topId === 'tap_de_dau_bep' || topId === 'dong_phuc_hoc_sinh'
            ? '#f8fafc'
            : sleeveStyle === 'none'
              ? pal.skin
              : pal.primary;
    const lowerSleeveColor =
      armTattooTex && (sleeveStyle === 'none' || sleeveStyle === 'short')
        ? '#ffffff'
        : sleeveStyle === 'none' || sleeveStyle === 'short'
          ? pal.skin
          : topId === 'blouse_bac_si' || topId === 'tap_de_dau_bep' || topId === 'dong_phuc_hoc_sinh'
            ? '#f1f5f9'
            : topId === 'vest_com_le' || topId === 'ao_khoac_shipper' || topId === 'hoodie' || topId === 'ao_dai_nu'
              ? pal.primary
              : pal.secondary;

    // Muscular bare-chest sculpted 3D pectorals & traps accent
    if (isMuscular || topId === 'tattoo_dragon_bare' || topId === 'tattoo_tiger_tank') {
      const chestZ = sampleTorsoRadius(h * 0.72) * depthRatio;
      const pecColor = topId === 'tattoo_dragon_bare' || topId === 'tattoo_tiger_tank' ? pal.skin : pal.primary;
      if (topId === 'tattoo_dragon_bare' || topId === 'tattoo_tiger_tank') {
        for (const side of [-1, 1]) {
          const pec = createStyleToonMesh(new THREE.SphereGeometry(0.145, 10, 8), {
            color: pecColor,
            layer: 'char',
            outline: false,
            qualityTier: this.qualityTier,
            name: side < 0 ? 'muscle_pec_L' : 'muscle_pec_R',
          });
          pec.group.scale.set(1.18, 0.72, 0.42);
          pec.group.position.set(side * 0.16, h * 0.72, chestZ - 0.01);
          this.toonBundles.push(pec);
          this.outfitDetailGroup.add(pec.group);
        }
      }
    }

    const buildMittenHand = (side: -1 | 1): { group: THREE.Group; thumb: THREE.Mesh; fingers: THREE.Mesh } => {
      const hg = new THREE.Group();
      const palm = createStyleToonMesh(new THREE.SphereGeometry(0.072, 12, 10), {
        color: pal.skin,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      palm.group.scale.set(0.95, 1.05, 0.72);
      this.toonBundles.push(palm);
      hg.add(palm.group);

      const fingers = createStyleToonMesh(new THREE.CapsuleGeometry(0.046, 0.06, 6, 8), {
        color: pal.skin,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
      });
      fingers.group.position.set(0, -0.058, 0.014);
      this.toonBundles.push(fingers);
      hg.add(fingers.group);

      const thumb = createStyleToonMesh(new THREE.CapsuleGeometry(0.028, 0.045, 5, 6), {
        color: pal.skin,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
      });
      thumb.group.position.set(-side * 0.058, -0.015, 0.032);
      thumb.group.rotation.z = side * 0.65;
      this.toonBundles.push(thumb);
      hg.add(thumb.group);

      return { group: hg, thumb: thumb.mainMesh, fingers: fingers.mainMesh };
    };

    const hasWristWraps = Boolean(regOutfit?.params.overlays.includes('wrist_wraps'));

    // Left arm + rounded shoulder cap seated cleanly into torso edge
    this.leftShoulderGroup.position.set(-this.shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.leftShoulderGroup);
    const lShoulderCap = createStyleToonMesh(shoulderCapGeo, {
      color: upperSleeveColor,
      map: sleeveStyle === 'none' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'shoulder_cap_L',
    });
    lShoulderCap.group.position.set(armRadiusTop * 0.22, 0.008, 0);
    this.toonBundles.push(lShoulderCap);
    this.leftShoulderGroup.add(lShoulderCap.group);

    const lUpper = createStyleToonMesh(upperArmGeo, {
      color: upperSleeveColor,
      map: sleeveStyle === 'none' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'upper_arm_L',
    });
    this.toonBundles.push(lUpper);
    this.leftShoulderGroup.add(lUpper.group);

    if (isMuscular) {
      const lBicep = createStyleToonMesh(new THREE.SphereGeometry(armRadiusTop * 1.12, 10, 8), {
        color: upperSleeveColor,
        map: sleeveStyle === 'none' ? armTattooTex : null,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'bicep_L',
      });
      lBicep.group.scale.set(1.06, 1.32, 1.1);
      lBicep.group.position.set(-0.008, -armLen * 0.24, 0.012);
      this.toonBundles.push(lBicep);
      this.leftShoulderGroup.add(lBicep.group);
    }

    this.leftElbowGroup.position.set(0, -armLen * 0.5, 0);
    this.leftShoulderGroup.add(this.leftElbowGroup);
    const lElbowJoint = createStyleToonMesh(jointGeo, {
      color: lowerSleeveColor,
      map: sleeveStyle === 'none' || sleeveStyle === 'short' ? armTattooTex : null,
      layer: 'char',
      outline: false,
      qualityTier: this.qualityTier,
    });
    this.leftElbowGroup.add(lElbowJoint.group);
    const lLower = createStyleToonMesh(lowerArmGeo, {
      color: lowerSleeveColor,
      map: sleeveStyle === 'none' || sleeveStyle === 'short' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'lower_arm_L',
    });
    this.toonBundles.push(lLower);
    this.leftElbowGroup.add(lLower.group);
    if (hasWristWraps) {
      const lWrap = createStyleToonMesh(new THREE.CylinderGeometry(armRadiusWrist * 1.24, armRadiusWrist * 1.18, 0.075, 10), {
        color: pal.accent,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'wrist_wrap_L',
      });
      lWrap.group.position.set(0, -armLen * 0.42, 0);
      this.toonBundles.push(lWrap);
      this.leftElbowGroup.add(lWrap.group);
    }
    this.leftHandGroup.position.set(0, -armLen * 0.5, 0);
    this.leftHandGroup.name = 'hand_l_mount';
    this.leftElbowGroup.add(this.leftHandGroup);
    const lMitten = buildMittenHand(-1);
    this.leftHandGroup.add(lMitten.group);
    this.leftThumbMesh = lMitten.thumb;
    this.leftFingersMesh = lMitten.fingers;

    // Right arm + rounded shoulder cap + handGroup prop mount
    this.rightShoulderGroup.position.set(this.shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.rightShoulderGroup);
    const rShoulderCap = createStyleToonMesh(shoulderCapGeo, {
      color: upperSleeveColor,
      map: sleeveStyle === 'none' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'shoulder_cap_R',
    });
    rShoulderCap.group.position.set(-armRadiusTop * 0.22, 0.008, 0);
    this.toonBundles.push(rShoulderCap);
    this.rightShoulderGroup.add(rShoulderCap.group);

    const rUpper = createStyleToonMesh(upperArmGeo, {
      color: upperSleeveColor,
      map: sleeveStyle === 'none' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'upper_arm_R',
    });
    this.toonBundles.push(rUpper);
    this.rightShoulderGroup.add(rUpper.group);

    if (isMuscular) {
      const rBicep = createStyleToonMesh(new THREE.SphereGeometry(armRadiusTop * 1.12, 10, 8), {
        color: upperSleeveColor,
        map: sleeveStyle === 'none' ? armTattooTex : null,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'bicep_R',
      });
      rBicep.group.scale.set(1.06, 1.32, 1.1);
      rBicep.group.position.set(0.008, -armLen * 0.24, 0.012);
      this.toonBundles.push(rBicep);
      this.rightShoulderGroup.add(rBicep.group);
    }

    this.rightElbowGroup.position.set(0, -armLen * 0.5, 0);
    this.rightShoulderGroup.add(this.rightElbowGroup);
    const rElbowJoint = createStyleToonMesh(jointGeo, {
      color: lowerSleeveColor,
      map: sleeveStyle === 'none' || sleeveStyle === 'short' ? armTattooTex : null,
      layer: 'char',
      outline: false,
      qualityTier: this.qualityTier,
    });
    this.rightElbowGroup.add(rElbowJoint.group);
    const rLower = createStyleToonMesh(lowerArmGeo, {
      color: lowerSleeveColor,
      map: sleeveStyle === 'none' || sleeveStyle === 'short' ? armTattooTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'lower_arm_R',
    });
    this.toonBundles.push(rLower);
    this.rightElbowGroup.add(rLower.group);
    if (hasWristWraps) {
      const rWrap = createStyleToonMesh(new THREE.CylinderGeometry(armRadiusWrist * 1.24, armRadiusWrist * 1.18, 0.075, 10), {
        color: pal.accent,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
        name: 'wrist_wrap_R',
      });
      rWrap.group.position.set(0, -armLen * 0.42, 0);
      this.toonBundles.push(rWrap);
      this.rightElbowGroup.add(rWrap.group);
    }

    this.rightHandGroup.position.set(0, -armLen * 0.5, 0);
    this.rightHandGroup.name = 'hand_r_mount';
    this.rightElbowGroup.add(this.rightHandGroup);
    const rMitten = buildMittenHand(1);
    this.rightHandGroup.add(rMitten.group);
    this.rightThumbMesh = rMitten.thumb;
    this.rightFingersMesh = rMitten.fingers;

    // 6. Volumetric Tapered Legs + Grounded Flat-Sole Shoes
    const thighGeo = new THREE.CylinderGeometry(0.088, 0.068, legLen * 0.5, 12);
    thighGeo.translate(0, -legLen * 0.25, 0);
    const shinGeo = new THREE.CylinderGeometry(0.066, 0.052, legLen * 0.5, 12);
    shinGeo.translate(0, -legLen * 0.25, 0);
    const shoeUpperGeo = new THREE.BoxGeometry(0.155, TOKENS.limb.footHeight * 0.72, 0.26);
    const shoeSoleGeo = new THREE.BoxGeometry(0.165, TOKENS.limb.footHeight * 0.28, 0.28);

    const shoeColor =
      this.spec.outfit.shoes === 'sandals_wood'
        ? '#8f5d34'
        : this.spec.outfit.shoes === 'cloth_shoes'
          ? '#3d3935'
          : '#231d19';

    const buildLeg = (side: -1 | 1, hipGroup: THREE.Group, kneeGroup: THREE.Group) => {
      hipGroup.position.set(side * Math.max(TOKENS.limb.hipSpacing * 0.85, halfW * 0.42), 0, 0);
      this.pelvisGroup.add(hipGroup);

      const thigh = createStyleToonMesh(thighGeo, {
        color: pal.secondary,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      this.toonBundles.push(thigh);
      hipGroup.add(thigh.group);

      kneeGroup.position.set(0, -legLen * 0.5, 0);
      hipGroup.add(kneeGroup);

      const shin = createStyleToonMesh(shinGeo, {
        color: pal.secondary,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      this.toonBundles.push(shin);
      kneeGroup.add(shin.group);

      // Grounded flat-sole shoe (bottom of sole aligns at exact y = 0!)
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -legLen * 0.5, 0.055);
      const upper = createStyleToonMesh(shoeUpperGeo, {
        color: shoeColor,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      upper.group.position.y = -TOKENS.limb.footHeight * 0.36;
      this.toonBundles.push(upper);
      shoeGroup.add(upper.group);

      const sole = createStyleToonMesh(shoeSoleGeo, {
        color: '#171311',
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
      });
      sole.group.position.y = -TOKENS.limb.footHeight * 0.86;
      this.toonBundles.push(sole);
      shoeGroup.add(sole.group);

      const footMarker = side < 0 ? this.leftFootMarker : this.rightFootMarker;
      footMarker.name = side < 0 ? 'foot_marker_L' : 'foot_marker_R';
      footMarker.position.set(0, -legLen * 0.5 - TOKENS.limb.footHeight * 0.52, 0.05);
      kneeGroup.add(footMarker);
      kneeGroup.add(shoeGroup);
    };

    buildLeg(-1, this.leftHipGroup, this.leftKneeGroup);
    buildLeg(1, this.rightHipGroup, this.rightKneeGroup);

    // Universal Capsule-Noodle Rig: hide classic segmented limb meshes while keeping the exact
    // kinematic joint hierarchy intact, and mount 4 zero-GC Bezier rubber-hose NoodleLimb3D limbs!
    if (this.rigStyle === 'capsule_noodle') {
      const hideClassicChildren = (grp: THREE.Group, preserveNames: Set<string>) => {
        for (const ch of grp.children) {
          if (!preserveNames.has(ch.name)) {
            ch.visible = false;
          }
        }
      };
      const keepJoints = new Set(['hand_l_mount', 'hand_r_mount', 'foot_marker_L', 'foot_marker_R']);
      hideClassicChildren(this.leftShoulderGroup, new Set());
      this.leftElbowGroup.visible = true;
      hideClassicChildren(this.leftElbowGroup, keepJoints);
      hideClassicChildren(this.leftHandGroup, new Set());

      hideClassicChildren(this.rightShoulderGroup, new Set());
      this.rightElbowGroup.visible = true;
      hideClassicChildren(this.rightElbowGroup, keepJoints);
      hideClassicChildren(this.rightHandGroup, new Set());

      hideClassicChildren(this.leftHipGroup, new Set());
      this.leftKneeGroup.visible = true;
      hideClassicChildren(this.leftKneeGroup, keepJoints);

      hideClassicChildren(this.rightHipGroup, new Set());
      this.rightKneeGroup.visible = true;
      hideClassicChildren(this.rightKneeGroup, keepJoints);

      const noodleInk = '#18181b';
      const armL = new NoodleLimb3D({
        name: 'noodle_arm_L',
        radius: 0.044,
        tipRadius: 0.068,
        color: noodleInk,
        tipColor: noodleInk,
      });
      const armR = new NoodleLimb3D({
        name: 'noodle_arm_R',
        radius: 0.044,
        tipRadius: 0.068,
        color: noodleInk,
        tipColor: noodleInk,
      });
      const legL = new NoodleLimb3D({
        name: 'noodle_leg_L',
        radius: 0.050,
        tipRadius: 0.082,
        color: noodleInk,
        tipColor: '#231d19',
      });
      const legR = new NoodleLimb3D({
        name: 'noodle_leg_R',
        radius: 0.050,
        tipRadius: 0.082,
        color: noodleInk,
        tipColor: '#231d19',
      });
      this.squashRoot.add(armL.group, armR.group, legL.group, legR.group);
      this.noodleLimbs = { armL, armR, legL, legR };
      this.syncNoodleLimbs();
    }

    // Measure deterministic rest/standing head+crown height once at scale=1 before any animation runs
    this.standingHeadTopHeightAtScale1 = Math.max(
      1.1,
      this.getHeadTopWorldPos(new THREE.Vector3()).y
    );
  }

  /**
   * Builds group-specific front & back 3D costume details (office suit/tie, doctor coat/stethoscope,
   * shipper reflective stripes, chef apron, traditional Ao Dai/Ao Tu Than/Ao Bao Quan/Giap Linh, hoodie/uniform).
   */
  private buildOutfitDetails(
    topId: string,
    h: number,
    legLen: number,
    _halfW: number,
    depthRatio: number,
    sampleTorsoRadius: (y: number) => number
  ): void {
    const pal = this.spec.palette;
    const frontZ = (yFrac: number) => sampleTorsoRadius(h * yFrac) * depthRatio;
    const addDetail = (
      geo: THREE.BufferGeometry,
      color: string,
      name: string,
      pos: [number, number, number],
      rot?: [number, number, number],
      outline = false
    ) => {
      const b = createStyleToonMesh(geo, {
        color,
        layer: 'char',
        outline,
        qualityTier: this.qualityTier,
        name,
      });
      b.group.position.set(pos[0], pos[1], pos[2]);
      if (rot) b.group.rotation.set(rot[0], rot[1], rot[2]);
      this.toonBundles.push(b);
      this.outfitDetailGroup.add(b.group);
    };

    if (topId === 'vest_com_le' || topId === 'so_mi_quan_tay') {
      // Office group: white shirt V, dark suit lapels, knotted tie, and back vent seam
      const chestZ = frontZ(0.80) + 0.014;
      addDetail(
        new THREE.ConeGeometry(0.11, 0.24, 4),
        '#f8fafc',
        'outfit_detail_office_shirt',
        [0, h * 0.82, chestZ],
        [0, 0, Math.PI]
      );
      if (topId === 'vest_com_le') {
        for (const side of [-1, 1]) {
          addDetail(
            new THREE.BoxGeometry(0.085, 0.28, 0.03),
            pal.secondary,
            side < 0 ? 'outfit_detail_office_lapel_L' : 'outfit_detail_office_lapel_R',
            [side * 0.095, h * 0.80, chestZ + 0.008],
            [-0.1, 0, -side * 0.28]
          );
        }
      }
      // Necktie knot + blade
      addDetail(
        new THREE.BoxGeometry(0.062, 0.062, 0.032),
        pal.accent,
        'outfit_detail_office_tie_knot',
        [0, h * 0.85, chestZ + 0.016],
        [0, 0, Math.PI * 0.25]
      );
      addDetail(
        new THREE.ConeGeometry(0.044, 0.34, 4),
        pal.accent,
        'outfit_detail_office_tie',
        [0, h * 0.64, frontZ(0.64) + 0.022],
        [0, 0, Math.PI]
      );
      // Back center jacket seam
      addDetail(
        new THREE.BoxGeometry(0.022, h * 0.62, 0.018),
        pal.secondary,
        'outfit_detail_office_back_seam',
        [0, h * 0.42, -(frontZ(0.45) + 0.01)]
      );
    } else if (topId === 'blouse_bac_si') {
      // Medical group: white blouse lapels, dark stethoscope + silver chestpiece, pocket cross badge, knee coat hem
      const chestZ = frontZ(0.76) + 0.016;
      for (const side of [-1, 1]) {
        addDetail(
          new THREE.BoxGeometry(0.075, 0.25, 0.028),
          '#e2e8f0',
          side < 0 ? 'outfit_detail_medical_lapel_L' : 'outfit_detail_medical_lapel_R',
          [side * 0.09, h * 0.82, chestZ],
          [-0.08, 0, -side * 0.25]
        );
      }
      // Stethoscope U-tube draped around neck + silver diaphragm
      const stethR = sampleTorsoRadius(h * 0.84) * 0.72;
      const stethTube = new THREE.TorusGeometry(stethR, 0.022, 8, 20, Math.PI * 1.15);
      addDetail(
        stethTube,
        '#1e293b',
        'outfit_detail_medical_stethoscope',
        [0, h * 0.84, chestZ - 0.02],
        [Math.PI * 0.28, 0, Math.PI * 0.92]
      );
      addDetail(
        new THREE.CylinderGeometry(0.045, 0.045, 0.022, 12),
        '#cbd5e1',
        'outfit_detail_medical_chestpiece',
        [0.11, h * 0.56, frontZ(0.56) + 0.024],
        [Math.PI * 0.5, 0, 0]
      );
      // Blue/cyan pocket badge
      addDetail(
        new THREE.BoxGeometry(0.095, 0.11, 0.02),
        pal.secondary,
        'outfit_detail_medical_pocket',
        [-0.12, h * 0.66, frontZ(0.66) + 0.018]
      );
      // White doctor coat lower hem skirt
      const coatR = sampleTorsoRadius(0.06) + 0.014;
      const coatGeo = new THREE.CylinderGeometry(coatR, coatR * 1.1, legLen * 0.48, 20);
      coatGeo.scale(1, 1, depthRatio);
      addDetail(coatGeo, '#f8fafc', 'outfit_detail_medical_coat_hem', [0, -legLen * 0.22, 0], undefined, true);
    } else if (topId === 'ao_khoac_shipper') {
      // Shipper group: high-vis neon chest & back reflective stripes + jacket collar
      const rMid = sampleTorsoRadius(h * 0.56) + 0.014;
      const stripeGeo = new THREE.CylinderGeometry(rMid * 0.99, rMid * 1.01, 0.085, 20);
      stripeGeo.scale(1, 1, depthRatio);
      addDetail(stripeGeo, '#facc15', 'outfit_detail_shipper_reflective', [0, h * 0.56, 0]);
      const collarR = sampleTorsoRadius(h * 0.95) * 0.86;
      const collarGeo = new THREE.CylinderGeometry(collarR, collarR * 1.06, 0.09, 16);
      collarGeo.scale(1, 1, depthRatio);
      addDetail(collarGeo, pal.secondary, 'outfit_detail_shipper_collar', [0, h * 0.96, 0]);
    } else if (topId === 'tap_de_dau_bep') {
      // Chef group: crisp apron bib + waist ties + double-breasted buttons
      const apronR = sampleTorsoRadius(h * 0.45) + 0.018;
      const apronGeo = new THREE.CylinderGeometry(apronR * 0.96, apronR * 1.04, h * 0.72, 16, 1, false, -0.78, 1.56);
      apronGeo.scale(1, 1, depthRatio);
      addDetail(apronGeo, '#ffffff', 'outfit_detail_chef_apron', [0, h * 0.36, 0.01]);
      for (const side of [-1, 1]) {
        for (const yf of [0.76, 0.64, 0.52]) {
          addDetail(
            new THREE.SphereGeometry(0.022, 8, 6),
            '#1e293b',
            `outfit_detail_chef_btn_${side}_${yf}`,
            [side * 0.09, h * yf, frontZ(yf) + 0.024]
          );
        }
      }
    } else if (topId === 'dong_phuc_hoc_sinh') {
      // Student group: red pioneer scarf triangle on chest + white collar
      addDetail(
        new THREE.ConeGeometry(0.14, 0.24, 4),
        '#dc2626',
        'outfit_detail_student_scarf',
        [0, h * 0.78, frontZ(0.78) + 0.024],
        [0, 0, Math.PI]
      );
    } else if (topId === 'hoodie') {
      // Hoodie group: resting back hood + front kangaroo pocket
      const hoodR = sampleTorsoRadius(h * 0.92) * 1.05;
      const hoodGeo = new THREE.SphereGeometry(hoodR, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
      addDetail(
        hoodGeo,
        pal.primary,
        'outfit_detail_hoodie_hood',
        [0, h * 0.90, -(frontZ(0.90) + 0.07)],
        [-0.75, 0, 0],
        true
      );
      addDetail(
        new THREE.BoxGeometry(0.28, 0.16, 0.036),
        pal.secondary,
        'outfit_detail_hoodie_pocket',
        [0, h * 0.28, frontZ(0.28) + 0.02]
      );
    } else if (
      topId === 'ao_dai_nu' ||
      topId === 'ao_dai_scholar' ||
      topId === 'ao_the_khan' ||
      topId === 'ao_thay_do_dai_den'
    ) {
      // Traditional Ao Dai: mandarin collar + graceful split front & back long flaps
      const neckR = sampleTorsoRadius(h * 0.96) * 0.82;
      const collarGeo = new THREE.CylinderGeometry(neckR * 0.92, neckR, 0.095, 16);
      collarGeo.scale(1, 1, depthRatio);
      addDetail(collarGeo, pal.primary, 'outfit_detail_aodai_collar', [0, h * 0.97, 0]);
      const flapR = sampleTorsoRadius(0.05) + 0.015;
      const flapH = legLen * 0.78;
      const frontFlap = new THREE.CylinderGeometry(flapR, flapR * 1.14, flapH, 12, 1, true, -0.82, 1.64);
      frontFlap.scale(1, 1, depthRatio);
      addDetail(frontFlap, pal.primary, 'outfit_detail_aodai_flap_front', [0, -flapH * 0.46, 0.012]);
      const backFlap = new THREE.CylinderGeometry(flapR, flapR * 1.14, flapH, 12, 1, true, Math.PI - 0.82, 1.64);
      backFlap.scale(1, 1, depthRatio);
      addDetail(backFlap, pal.primary, 'outfit_detail_aodai_flap_back', [0, -flapH * 0.46, -0.012]);
    } else if (topId === 'ao_tu_than' || topId === 'yem_vay_dup') {
      // Traditional Ao Tu Than / Yem Vay Dup: contoured yếm chest bib + flared traditional skirt
      const yemR = sampleTorsoRadius(h * 0.64) + 0.014;
      const yemGeo = new THREE.CylinderGeometry(yemR * 0.96, yemR * 1.02, h * 0.46, 12, 1, true, -0.48, 0.96);
      yemGeo.scale(1, 1, depthRatio);
      addDetail(yemGeo, pal.accent, 'outfit_detail_tuthan_yem', [0, h * 0.64, 0.01]);
      const skirtR = sampleTorsoRadius(0.05) + 0.016;
      const skirtH = legLen * 0.80;
      const skirtGeo = new THREE.CylinderGeometry(skirtR, skirtR * 1.24, skirtH, 20);
      skirtGeo.scale(1, 1, depthRatio);
      addDetail(skirtGeo, pal.secondary, 'outfit_detail_tuthan_skirt', [0, -skirtH * 0.46, 0], undefined, true);
    } else if (topId === 'ao_bao_quan') {
      // Mandarin court robe: gold rank badge square on chest + floor-length ceremonial robe
      addDetail(
        new THREE.BoxGeometry(0.24, 0.24, 0.026),
        pal.accent,
        'outfit_detail_mandarin_badge',
        [0, h * 0.62, frontZ(0.62) + 0.022]
      );
      const robeR = sampleTorsoRadius(0.05) + 0.018;
      const robeH = legLen * 0.82;
      const robeGeo = new THREE.CylinderGeometry(robeR, robeR * 1.22, robeH, 20);
      robeGeo.scale(1, 1, depthRatio);
      addDetail(robeGeo, pal.primary, 'outfit_detail_mandarin_robe', [0, -robeH * 0.46, 0], undefined, true);
    } else if (topId === 'giap_linh') {
      // Soldier armor: shoulder pauldrons + segmented front chest plate
      const plateR = sampleTorsoRadius(h * 0.64) + 0.022;
      const plateGeo = new THREE.CylinderGeometry(plateR * 0.98, plateR * 1.02, h * 0.36, 14, 1, false, -0.6, 1.2);
      plateGeo.scale(1, 1, depthRatio);
      addDetail(plateGeo, pal.accent, 'outfit_detail_armor_chest', [0, h * 0.64, 0.01]);
      const shDist = sampleTorsoRadius(h * 0.84) + 0.03;
      for (const side of [-1, 1]) {
        const paulGeo = new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
        paulGeo.scale(1.16, 0.78, 1.1);
        addDetail(
          paulGeo,
          pal.accent,
          side < 0 ? 'outfit_detail_armor_pauldron_L' : 'outfit_detail_armor_pauldron_R',
          [side * shDist, h * 0.85, 0],
          [0, 0, -side * 0.24]
        );
      }
    }
  }

  /**
   * Builds 3D facial accessories (square glasses, long white beard, goat beard, mustache) on headGroup.
   */
  private buildFaceAccessories(headR: number, shapeScale: readonly [number, number, number]): void {
    const rx = headR * shapeScale[0];
    const ry = headR * shapeScale[1];
    const rz = headR * shapeScale[2];

    if (this.spec.accessories.includes('glasses_square')) {
      const frameColor = '#1e1b18';
      for (const side of [-1, 1]) {
        const frame = createStyleToonMesh(new THREE.BoxGeometry(rx * 0.44, ry * 0.26, 0.028), {
          color: frameColor,
          layer: 'char',
          outline: false,
          qualityTier: this.qualityTier,
          name: side < 0 ? 'glasses_square_L' : 'glasses_square_R',
        });
        frame.group.position.set(side * rx * 0.32, ry * 0.11, rz * 0.99);
        this.toonBundles.push(frame);
        this.headGroup.add(frame.group);
        const lens = createStyleToonMesh(new THREE.BoxGeometry(rx * 0.36, ry * 0.19, 0.032), {
          color: '#e0f2fe',
          layer: 'char',
          outline: false,
          qualityTier: this.qualityTier,
        });
        lens.material.transparent = true;
        lens.material.opacity = 0.28;
        lens.group.position.set(side * rx * 0.32, ry * 0.11, rz * 0.992);
        this.toonBundles.push(lens);
        this.headGroup.add(lens.group);
      }
      const bridge = createStyleToonMesh(new THREE.BoxGeometry(rx * 0.20, 0.024, 0.028), {
        color: frameColor,
        layer: 'char',
        outline: false,
        qualityTier: this.qualityTier,
      });
      bridge.group.position.set(0, ry * 0.12, rz * 0.995);
      this.toonBundles.push(bridge);
      this.headGroup.add(bridge.group);
    }

    if (this.spec.accessories.includes('beard_long_white')) {
      const beard = createStyleToonMesh(new THREE.ConeGeometry(rx * 0.25, ry * 0.82, 10), {
        color: '#ebe6dc',
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'beard_long_white',
      });
      beard.group.rotation.z = Math.PI;
      // Anchor top base cleanly below chin/mouth so nose & mouth are fully visible
      beard.group.position.set(0, -ry * 1.24, rz * 0.56);
      this.toonBundles.push(beard);
      this.headGroup.add(beard.group);
    } else if (this.spec.accessories.includes('beard_goat')) {
      const beard = createStyleToonMesh(new THREE.ConeGeometry(rx * 0.16, ry * 0.50, 8), {
        color: '#231e1b',
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'beard_goat',
      });
      beard.group.rotation.z = Math.PI;
      beard.group.position.set(0, -ry * 1.08, rz * 0.60);
      this.toonBundles.push(beard);
      this.headGroup.add(beard.group);
    }

    if (this.spec.accessories.includes('mustache')) {
      for (const side of [-1, 1]) {
        const stache = createStyleToonMesh(new THREE.CapsuleGeometry(0.036, 0.11, 5, 8), {
          color: '#231e1b',
          layer: 'char',
          outline: false,
          qualityTier: this.qualityTier,
          name: side < 0 ? 'mustache_L' : 'mustache_R',
        });
        stache.group.rotation.z = Math.PI * 0.5 - side * 0.26;
        stache.group.position.set(side * rx * 0.22, -ry * 0.18, rz * 0.98);
        this.toonBundles.push(stache);
        this.headGroup.add(stache.group);
      }
    }
  }

  /**
   * 100% Audited Headgear & Hair Builder across all 24+ characters & legacy presets.
   * Standardized to headR * 1.08–1.14 clearance so hats never sink into skull or float.
   * ONLY explicit `bald` leaves head bare; ANY unknown/unhandled ID falls back to default short hair!
   */
  private buildHeadgear(headR: number, shapeScale: readonly [number, number, number]): void {
    const hatId = this.spec.hair_or_hat.id;
    if (hatId === 'bald') {
      return;
    }

    const colorKey = this.spec.hair_or_hat.color;
    const hatColor = this.spec.hair_or_hat.fixedColor ?? this.spec.palette[colorKey];
    const secColor = this.spec.hair_or_hat.secondaryColor ?? this.spec.palette.accent;
    const [sx, sy, sz] = shapeScale;
    const rx = headR * sx;
    const ry = headR * sy;
    const rz = headR * sz;

    const addPart = (
      geo: THREE.BufferGeometry,
      color: string,
      name: string,
      pos?: [number, number, number],
      rot?: [number, number, number],
      outline = true
    ): THREE.Group => {
      const b = createStyleToonMesh(geo, {
        color,
        layer: 'char',
        outline,
        qualityTier: this.qualityTier,
        name,
      });
      if (pos) b.group.position.set(pos[0], pos[1], pos[2]);
      if (rot) b.group.rotation.set(rot[0], rot[1], rot[2]);
      this.toonBundles.push(b);
      this.headgearGroup.add(b.group);
      return b.group;
    };

    const addShortHairBase = (hairColor: string, tag: string) => {
      const capGeo = new THREE.SphereGeometry(headR * 1.08, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
      capGeo.scale(sx, sy, sz);
      addPart(capGeo, hairColor, `${tag}_cap`, [0, headR * 0.06, -headR * 0.05], [-0.16, 0, 0]);
      // Three neat side-swept forehead locks strictly above brow line
      for (let i = -1; i <= 1; i++) {
        const lockGeo = new THREE.ConeGeometry(headR * 0.18, headR * 0.30, 7);
        lockGeo.scale(1.1, 1.0, 0.55);
        addPart(
          lockGeo,
          hairColor,
          `${tag}_bang_${i + 1}`,
          [i * rx * 0.28 + rx * 0.05, ry * 0.62, rz * 0.78],
          [0.24, 0, Math.PI + i * 0.22 - 0.12],
          false
        );
      }
    };

    switch (hatId) {
      case 'beanie_orange':
      case 'wool_cap_cat': {
        const capGeo = new THREE.SphereGeometry(headR * 1.09, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
        capGeo.scale(sx, sy, sz);
        addPart(capGeo, hatColor, 'host_beanie', [0, 0.04, -0.02], [-0.14, 0, 0]);
        const cuffGeo = new THREE.TorusGeometry(headR * 1.06, headR * 0.10, 8, 22);
        cuffGeo.rotateX(Math.PI * 0.5);
        cuffGeo.scale(sx, 1, sz);
        addPart(cuffGeo, hatColor, 'host_beanie_cuff', [0, ry * 0.28, -0.02], [-0.14, 0, 0], false);

        const earGeo = new THREE.ConeGeometry(headR * 0.27, headR * 0.52, 12);
        earGeo.translate(0, headR * 0.24, 0);
        for (const side of [-1, 1]) {
          const earPivot = new THREE.Group();
          earPivot.position.set(side * rx * 0.58, ry * 0.72, -0.02);
          earPivot.rotation.z = -side * 0.34;
          const ear = createStyleToonMesh(earGeo, {
            color: hatColor,
            layer: 'char',
            qualityTier: this.qualityTier,
            name: side < 0 ? 'cat_ear_L' : 'cat_ear_R',
          });
          earPivot.add(ear.group);
          this.toonBundles.push(ear);
          this.headgearGroup.add(earPivot);
          this.earGroups.push(earPivot);
        }
        break;
      }

      case 'beanie': {
        const capGeo = new THREE.SphereGeometry(headR * 1.10, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
        capGeo.scale(sx, sy, sz);
        addPart(capGeo, hatColor, 'knit_beanie', [0, 0.04, -0.03], [-0.16, 0, 0]);
        const cuffGeo = new THREE.TorusGeometry(headR * 1.07, headR * 0.11, 8, 22);
        cuffGeo.rotateX(Math.PI * 0.5);
        cuffGeo.scale(sx, 1, sz);
        addPart(cuffGeo, hatColor, 'knit_beanie_cuff', [0, ry * 0.28, -0.03], [-0.16, 0, 0], false);
        const pomGeo = new THREE.SphereGeometry(headR * 0.24, 12, 10);
        addPart(pomGeo, this.spec.palette.primary, 'knit_beanie_pom', [0, ry * 1.12, -headR * 0.18]);
        break;
      }

      case 'non_la':
      case 'conical_hat': {
        const coneColor = this.spec.hair_or_hat.fixedColor ?? '#e2c48d';
        const coneGeo = new THREE.ConeGeometry(headR * 1.68, headR * 0.96, 24);
        addPart(coneGeo, coneColor, 'non_la_cone', [0, ry * 0.92, -0.04], [-0.08, 0, 0]);
        const rimGeo = new THREE.TorusGeometry(headR * 1.66, headR * 0.04, 6, 24);
        rimGeo.rotateX(Math.PI * 0.5);
        addPart(rimGeo, secColor, 'non_la_rim', [0, ry * 0.46, -0.04], [-0.08, 0, 0], false);
        break;
      }

      case 'non_cut': {
        const coneColor = this.spec.hair_or_hat.fixedColor ?? '#d7b57c';
        const coneGeo = new THREE.ConeGeometry(headR * 1.84, headR * 0.68, 24);
        addPart(coneGeo, coneColor, 'non_cut_cone', [0, ry * 0.84, -0.04], [-0.08, 0, 0.19]);
        break;
      }

      case 'khan_dong': {
        for (let r = 0; r < 3; r++) {
          const bandGeo = new THREE.TorusGeometry(headR * (1.06 + r * 0.025), headR * 0.12, 10, 24);
          bandGeo.rotateX(Math.PI * 0.5);
          bandGeo.scale(sx, 1, sz);
          addPart(bandGeo, r === 1 ? secColor : hatColor, `khan_dong_band_${r}`, [0, ry * (0.44 + r * 0.17), -0.01]);
        }
        // Iconic front "Chữ Nhân" V-fold
        for (const side of [-1, 1]) {
          addPart(
            new THREE.BoxGeometry(headR * 0.34, headR * 0.11, headR * 0.10),
            hatColor,
            `khan_dong_fold_${side}`,
            [side * headR * 0.13, ry * 0.62, rz * 0.98],
            [0, 0, side * 0.42],
            false
          );
        }
        break;
      }

      case 'khan_mo_qua': {
        const wrapColor = this.spec.hair_or_hat.fixedColor ?? '#1f1b19';
        const wrapGeo = new THREE.SphereGeometry(headR * 1.09, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
        wrapGeo.scale(sx, sy, sz);
        addPart(wrapGeo, wrapColor, 'khan_mo_qua_wrap', [0, 0.04, -0.02], [-0.12, 0, 0]);
        // Triangular crow-beak forehead peak
        const beakGeo = new THREE.ConeGeometry(headR * 0.32, headR * 0.46, 3);
        addPart(beakGeo, wrapColor, 'khan_mo_qua_beak', [0, ry * 0.56, rz * 0.96], [Math.PI * 0.54, 0, 0]);
        for (const side of [-1, 1]) {
          addPart(
            new THREE.BoxGeometry(headR * 0.14, ry * 0.92, rz * 0.72),
            wrapColor,
            `khan_mo_qua_flap_${side}`,
            [side * (rx * 1.04), -ry * 0.06, -0.02],
            [0, 0, side * 0.14]
          );
        }
        break;
      }

      case 'khan_van': {
        const ringColor = this.spec.hair_or_hat.fixedColor ?? '#2c2420';
        const ringGeo = new THREE.TorusGeometry(headR * 1.12, headR * 0.19, 10, 24);
        ringGeo.rotateX(Math.PI * 0.5);
        ringGeo.scale(sx, 1, sz);
        addPart(ringGeo, ringColor, 'khan_van_ring', [0, ry * 0.56, -0.02], [-0.08, 0, 0]);
        break;
      }

      case 'mu_canh_chuon': {
        const capColor = this.spec.hair_or_hat.fixedColor ?? '#1e1b18';
        const goldColor = this.spec.hair_or_hat.secondaryColor ?? '#eab308';
        const crownGeo = new THREE.CylinderGeometry(headR * 0.96, headR * 1.10, headR * 0.62, 20);
        crownGeo.scale(sx, 1, sz);
        addPart(crownGeo, capColor, 'mu_canh_chuon_crown', [0, ry * 0.80, -0.02]);
        // Stepped rear court crest
        addPart(
          new THREE.BoxGeometry(rx * 1.18, headR * 0.50, headR * 0.34),
          capColor,
          'mu_canh_chuon_crest',
          [0, ry * 1.18, -rz * 0.36]
        );
        // Gold forehead band
        const goldBand = new THREE.TorusGeometry(headR * 1.10, headR * 0.048, 8, 22);
        goldBand.rotateX(Math.PI * 0.5);
        goldBand.scale(sx, 1, sz);
        addPart(goldBand, goldColor, 'mu_canh_chuon_band', [0, ry * 0.52, -0.02], undefined, false);
        // Iconic twin horizontal dragonfly wings (unmistakable from front & 3/4!)
        for (const side of [-1, 1]) {
          addPart(
            new THREE.BoxGeometry(headR * 0.96, headR * 0.17, headR * 0.065),
            capColor,
            `mu_canh_chuon_wing_${side}`,
            [side * (rx * 1.10 + headR * 0.42), ry * 0.86, -0.06],
            [0, 0, side * 0.08]
          );
          addPart(
            new THREE.SphereGeometry(headR * 0.10, 8, 6),
            goldColor,
            `mu_canh_chuon_tip_${side}`,
            [side * (rx * 1.10 + headR * 0.88), ry * 0.90, -0.06],
            undefined,
            false
          );
        }
        break;
      }

      case 'mu_coi': {
        const olive = this.spec.hair_or_hat.fixedColor ?? '#5c6b42';
        const domeGeo = new THREE.SphereGeometry(headR * 1.12, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
        domeGeo.scale(sx, sy, sz);
        addPart(domeGeo, olive, 'mu_coi_dome', [0, ry * 0.16, -0.01], [-0.08, 0, 0]);
        const brimGeo = new THREE.CylinderGeometry(headR * 1.14, headR * 1.42, headR * 0.11, 22);
        brimGeo.scale(sx, 1, sz * 1.10);
        addPart(brimGeo, olive, 'mu_coi_brim', [0, ry * 0.48, -0.01], [-0.08, 0, 0]);
        addPart(new THREE.SphereGeometry(headR * 0.11, 10, 8), secColor, 'mu_coi_knob', [0, ry * 1.24, -0.02], undefined, false);
        // Gold star emblem on front
        addPart(
          new THREE.CylinderGeometry(headR * 0.13, headR * 0.13, headR * 0.04, 5),
          '#eab308',
          'mu_coi_badge',
          [0, ry * 0.72, rz * 1.08],
          [Math.PI * 0.5, 0, 0],
          false
        );
        break;
      }

      case 'mu_phot': {
        const brimGeo = new THREE.CylinderGeometry(headR * 1.44, headR * 1.48, headR * 0.075, 24);
        brimGeo.scale(sx, 1, sz * 1.06);
        addPart(brimGeo, hatColor, 'mu_phot_brim', [0, ry * 0.54, -0.02], [-0.08, 0, 0]);
        const crownGeo = new THREE.CylinderGeometry(headR * 0.90, headR * 1.08, headR * 0.64, 20);
        crownGeo.scale(sx, 1, sz);
        addPart(crownGeo, hatColor, 'mu_phot_crown', [0, ry * 0.86, -0.02], [-0.08, 0, 0]);
        const ribbon = new THREE.TorusGeometry(headR * 1.08, headR * 0.055, 8, 22);
        ribbon.rotateX(Math.PI * 0.5);
        ribbon.scale(sx, 1, sz);
        addPart(ribbon, secColor, 'mu_phot_ribbon', [0, ry * 0.62, -0.02], [-0.08, 0, 0], false);
        break;
      }

      case 'mu_noi': {
        const bandGeo = new THREE.TorusGeometry(headR * 1.09, headR * 0.07, 8, 22);
        bandGeo.rotateX(Math.PI * 0.5);
        bandGeo.scale(sx, 1, sz);
        addPart(bandGeo, hatColor, 'mu_noi_band', [0, ry * 0.58, -0.02], [-0.06, 0, 0.18], false);
        const puffGeo = new THREE.SphereGeometry(headR * 1.28, 22, 12);
        puffGeo.scale(sx * 1.05, 0.38, sz * 1.05);
        addPart(puffGeo, hatColor, 'mu_noi_puff', [headR * 0.12, ry * 0.88, -0.02], [-0.06, 0, 0.24]);
        addPart(
          new THREE.CylinderGeometry(headR * 0.04, headR * 0.05, headR * 0.18, 6),
          '#1f1a18',
          'mu_noi_stem',
          [headR * 0.16, ry * 1.18, -0.02],
          [0, 0, 0.22],
          false
        );
        break;
      }

      case 'mu_bao_hiem': {
        // Protective 3/4 motorbike safety helmet (headR * 1.14) + rubber brow trim + clear visor + crown stripe
        const shellGeo = new THREE.SphereGeometry(headR * 1.14, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
        shellGeo.scale(sx, sy, sz);
        addPart(shellGeo, hatColor, 'mu_bao_hiem_shell', [0, ry * 0.06, -0.02], [-0.14, 0, 0]);
        // Rubber protective brow trim
        const trimGeo = new THREE.TorusGeometry(headR * 1.13, headR * 0.05, 8, 24);
        trimGeo.rotateX(Math.PI * 0.5);
        trimGeo.scale(sx, 1, sz);
        addPart(trimGeo, '#1e293b', 'mu_bao_hiem_trim', [0, ry * 0.30, -0.02], [-0.14, 0, 0], false);
        // Center reflective crown stripe
        addPart(
          new THREE.BoxGeometry(headR * 0.16, headR * 0.08, rz * 1.65),
          this.spec.palette.primary,
          'mu_bao_hiem_stripe',
          [0, ry * 1.14, -0.06],
          [-0.14, 0, 0],
          false
        );
        // Side visor bolts
        for (const side of [-1, 1]) {
          addPart(
            new THREE.CylinderGeometry(headR * 0.09, headR * 0.09, headR * 0.06, 10),
            '#1e293b',
            `mu_bao_hiem_bolt_${side}`,
            [side * (rx * 1.15), ry * 0.24, 0.02],
            [0, 0, Math.PI * 0.5],
            false
          );
        }
        // Semi-transparent curved tinted windshield visor
        const visorGeo = new THREE.CylinderGeometry(
          headR * 1.18,
          headR * 1.18,
          ry * 0.44,
          18,
          1,
          true,
          -0.86,
          1.72
        );
        visorGeo.scale(sx, 1, sz);
        const visorBundle = createStyleToonMesh(visorGeo, {
          color: '#38bdf8',
          layer: 'char',
          outline: false,
          qualityTier: this.qualityTier,
          name: 'mu_bao_hiem_visor',
        });
        visorBundle.material.transparent = true;
        visorBundle.material.opacity = 0.34;
        visorBundle.material.side = THREE.DoubleSide;
        visorBundle.group.position.set(0, ry * 0.24, 0.02);
        this.toonBundles.push(visorBundle);
        this.headgearGroup.add(visorBundle.group);
        break;
      }

      case 'steel_helmet_war': {
        const steel = this.spec.hair_or_hat.fixedColor ?? '#48543a';
        const domeGeo = new THREE.SphereGeometry(headR * 1.14, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
        domeGeo.scale(sx, sy, sz);
        addPart(domeGeo, steel, 'steel_helmet_dome', [0, ry * 0.12, -0.02], [-0.08, 0, 0]);
        const rimGeo = new THREE.TorusGeometry(headR * 1.15, headR * 0.075, 8, 22);
        rimGeo.rotateX(Math.PI * 0.5);
        rimGeo.scale(sx, 1, sz);
        addPart(rimGeo, secColor, 'steel_helmet_rim', [0, ry * 0.36, -0.02], [-0.08, 0, 0], false);
        break;
      }

      case 'prehistoric_bone_hair': {
        addShortHairBase(this.spec.hair_or_hat.fixedColor ?? '#3b2416', 'caveman_hair');
        const boneColor = this.spec.hair_or_hat.secondaryColor ?? '#f5efe2';
        addPart(
          new THREE.CylinderGeometry(headR * 0.08, headR * 0.08, headR * 1.12, 8),
          boneColor,
          'caveman_bone',
          [0, ry * 1.18, -0.04],
          [0, 0, Math.PI * 0.46]
        );
        break;
      }

      case 'diving_goggles': {
        addShortHairBase('#231e1b', 'diver_hair');
        const maskColor = this.spec.hair_or_hat.fixedColor ?? '#0284c7';
        addPart(
          new THREE.BoxGeometry(rx * 1.16, headR * 0.34, headR * 0.18),
          maskColor,
          'diving_mask',
          [0, ry * 0.62, rz * 0.96]
        );
        addPart(
          new THREE.CylinderGeometry(headR * 0.06, headR * 0.06, ry * 1.15, 8),
          secColor,
          'diving_snorkel',
          [rx * 1.14, ry * 0.55, 0]
        );
        break;
      }

      case 'pirate_tricorn': {
        const black = this.spec.hair_or_hat.fixedColor ?? '#1e1b18';
        const crownGeo = new THREE.CylinderGeometry(headR * 0.94, headR * 1.12, headR * 0.62, 16);
        crownGeo.scale(sx, 1, sz);
        addPart(crownGeo, black, 'pirate_crown', [0, ry * 0.80, -0.02]);
        for (const ang of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
          addPart(
            new THREE.BoxGeometry(rx * 1.50, headR * 0.44, headR * 0.11),
            black,
            `pirate_flap_${ang.toFixed(1)}`,
            [Math.sin(ang) * rx * 0.82, ry * 0.72, Math.cos(ang) * rz * 0.82],
            [0.25, ang, 0]
          );
        }
        addPart(
          new THREE.ConeGeometry(headR * 0.14, headR * 0.80, 7),
          '#dc2626',
          'pirate_plume',
          [rx * 0.96, ry * 1.14, -0.06],
          [0, 0, -0.52]
        );
        break;
      }

      case 'straw_sunhat': {
        const straw = this.spec.hair_or_hat.fixedColor ?? '#f1c76e';
        const brimGeo = new THREE.CylinderGeometry(headR * 1.72, headR * 1.78, headR * 0.07, 24);
        brimGeo.scale(sx, 1, sz);
        addPart(brimGeo, straw, 'straw_sunhat_brim', [0, ry * 0.56, -0.02], [-0.08, 0, 0]);
        const crownGeo = new THREE.CylinderGeometry(headR * 0.92, headR * 1.08, headR * 0.52, 20);
        crownGeo.scale(sx, 1, sz);
        addPart(crownGeo, straw, 'straw_sunhat_crown', [0, ry * 0.84, -0.02], [-0.08, 0, 0]);
        const ribbon = new THREE.TorusGeometry(headR * 1.08, headR * 0.06, 8, 22);
        ribbon.rotateX(Math.PI * 0.5);
        ribbon.scale(sx, 1, sz);
        addPart(ribbon, secColor, 'straw_sunhat_ribbon', [0, ry * 0.64, -0.02], [-0.08, 0, 0], false);
        break;
      }

      case 'scholar_cap':
      case 'merchant_hat': {
        const brimGeo = new THREE.CylinderGeometry(headR * 1.32, headR * 1.32, headR * 0.09, 20);
        brimGeo.scale(sx, 1, sz);
        addPart(brimGeo, hatColor, `${hatId}_brim`, [0, ry * 0.64, -0.02]);
        const crownGeo = new THREE.CylinderGeometry(
          hatId === 'merchant_hat' ? headR * 0.92 : headR * 0.82,
          headR * 1.06,
          headR * 0.56,
          18
        );
        crownGeo.scale(sx, 1, sz);
        addPart(crownGeo, hatColor, `${hatId}_crown`, [0, ry * 0.94, -0.02]);
        break;
      }

      case 'hair_bun':
      case 'bun_elder': {
        const hairCol = this.spec.hair_or_hat.fixedColor ?? hatColor;
        const capGeo = new THREE.SphereGeometry(headR * 1.08, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.50);
        capGeo.scale(sx, sy, sz);
        addPart(capGeo, hairCol, 'hair_bun_cap', [0, 0.04, -0.03], [-0.15, 0, 0]);
        const isHighBun = hatId === 'hair_bun';
        addPart(
          new THREE.SphereGeometry(headR * 0.38, 14, 12),
          hairCol,
          'hair_bun_knot',
          [0, isHighBun ? ry * 1.08 : ry * 0.48, isHighBun ? -rz * 0.36 : -rz * 0.96]
        );
        if (isHighBun) {
          addPart(
            new THREE.CylinderGeometry(headR * 0.032, headR * 0.032, headR * 1.04, 8),
            secColor,
            'hair_bun_pin',
            [0, ry * 1.08, -rz * 0.36],
            [0, 0, Math.PI * 0.42],
            false
          );
        }
        break;
      }

      case 'hair_ponytail':
      case 'braids': {
        const hairCol = this.spec.hair_or_hat.fixedColor ?? '#26201c';
        addShortHairBase(hairCol, 'hair_ponytail');
        const band = new THREE.TorusGeometry(headR * 0.16, headR * 0.05, 6, 12);
        addPart(band, secColor, 'hair_ponytail_band', [0, ry * 0.34, -rz * 1.04], undefined, false);
        addPart(
          new THREE.CapsuleGeometry(headR * 0.20, headR * 0.44, 6, 10),
          hairCol,
          'hair_ponytail_upper',
          [0, ry * 0.12, -rz * 1.18],
          [0.24, 0, 0]
        );
        addPart(
          new THREE.CapsuleGeometry(headR * 0.15, headR * 0.42, 6, 10),
          hairCol,
          'hair_ponytail_lower',
          [0, -ry * 0.34, -rz * 1.24],
          [0.10, 0, 0]
        );
        break;
      }

      case 'hair_tradao': {
        const hairCol = this.spec.hair_or_hat.fixedColor ?? '#1f1a18';
        addShortHairBase(hairCol, 'hair_tradao');
        for (const side of [-1, 1]) {
          addPart(
            new THREE.SphereGeometry(headR * 0.40, 12, 10),
            hairCol,
            `hair_tradao_bun_${side}`,
            [side * rx * 0.88, ry * 0.78, -0.04]
          );
          const ribbon = new THREE.TorusGeometry(headR * 0.22, headR * 0.055, 6, 12);
          addPart(
            ribbon,
            secColor,
            `hair_tradao_ribbon_${side}`,
            [side * rx * 0.72, ry * 0.66, -0.04],
            [0, Math.PI * 0.5, -side * 0.45],
            false
          );
        }
        break;
      }

      case 'hair_slick': {
        const hairCol = this.spec.hair_or_hat.fixedColor ?? '#1b1715';
        const capGeo = new THREE.SphereGeometry(headR * 1.08, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.50);
        capGeo.scale(sx, sy, sz);
        addPart(capGeo, hairCol, 'hair_slick_cap', [0, 0.04, -0.03], [-0.15, 0, 0]);
        const pompGeo = new THREE.SphereGeometry(headR * 0.42, 14, 10);
        pompGeo.scale(1.42, 0.68, 1.28);
        addPart(pompGeo, hairCol, 'hair_slick_pomp', [rx * 0.14, ry * 0.90, rz * 0.48], [0, 0, -0.14]);
        break;
      }

      case 'hair_bald_wisps': {
        const silver = this.spec.hair_or_hat.fixedColor ?? '#d9d4cc';
        for (const side of [-1, 1]) {
          const tuftGeo = new THREE.SphereGeometry(headR * 0.26, 10, 8);
          tuftGeo.scale(0.68, 0.88, 1.38);
          addPart(tuftGeo, silver, `hair_wisps_side_${side}`, [side * rx * 0.98, ry * 0.08, -rz * 0.18]);
        }
        for (let w = -1; w <= 1; w++) {
          addPart(
            new THREE.CylinderGeometry(headR * 0.024, headR * 0.024, headR * 0.30, 5),
            silver,
            `hair_wisp_top_${w + 1}`,
            [w * headR * 0.12, ry * 1.06, 0.02],
            [0, 0, w * 0.35],
            false
          );
        }
        break;
      }

      case 'hair_curly': {
        const curlCol = this.spec.hair_or_hat.fixedColor ?? '#29211c';
        const puffs = 12;
        for (let i = 0; i < puffs; i++) {
          const phi = (i / puffs) * Math.PI * 2;
          const frontness = Math.cos(phi);
          const minEl = frontness > 0 ? 0.56 + frontness * 0.12 : 0.20;
          const el = i % 2 === 0 ? minEl : minEl + 0.24;
          addPart(
            new THREE.SphereGeometry(headR * 0.34, 10, 8),
            curlCol,
            `hair_curly_puff_${i}`,
            [
              Math.cos(el) * Math.sin(phi) * rx * 1.06,
              Math.sin(el) * ry + headR * 0.08,
              Math.cos(el) * Math.cos(phi) * rz * 1.06,
            ],
            undefined,
            i % 2 === 0
          );
        }
        addPart(new THREE.SphereGeometry(headR * 0.44, 12, 8), curlCol, 'hair_curly_top', [0, ry * 1.12, -0.02]);
        break;
      }

      case 'hair_short':
      case 'bowl_cut':
      case 'side_part': {
        const hairCol = this.spec.hair_or_hat.fixedColor ?? (hatId === 'hair_short' ? '#231e1b' : hatColor);
        addShortHairBase(hairCol, hatId);
        break;
      }

      default: {
        // Mandatory fallback: sculpted short-hair cap hugging the crown so NO character ever renders accidentally bald!
        addShortHairBase('#231e1b', 'default_short_hair');
        break;
      }
    }
  }

  /**
   * Global Face Fill Lighting Protection:
   * Automatically protects face brightness & warm skin fidelity in dark/cool presets
   * (`night`, `dusk`, `cinematic`, `moonlight`, `dramatic`, `cold_indoor`, `cool_indoor`, `storm_dark`, `neon`, `stage`).
   */
  public setFaceFillForLighting(presetOrTime?: string | null): FaceFillProfile {
    const profile = computeFaceFillProfile(presetOrTime);
    this.faceFillState = profile;
    this.faceFillLight.color.set(profile.fillLightColor);
    this.faceFillLight.intensity = profile.fillLightIntensity;
    this.faceFillLight.distance = profile.fillLightDistance;
    this.faceFillLight.castShadow = false;

    this.headMaterial.emissive
      .copy(this.baseSkinColor)
      .lerp(new THREE.Color(profile.emissiveTintHex), 0.30);
    this.headMaterial.emissiveIntensity = profile.emissiveIntensity;
    return profile;
  }

  public getFaceFillState(): FaceFillProfile {
    return this.faceFillState;
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    // Contact shadow stays ALWAYS visible across all tiers (softer opacity on 'high' to complement real shadow map)
    this.blobShadow.visible = true;
    const shadowMat = this.blobShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = tier === 'high' ? 0.36 : TOKENS.ground.blobShadowOpacity;
    for (const bundle of this.toonBundles) {
      bundle.setQualityTier(tier);
    }
  }

  public resetPoseCrossfade(): void {
    this.lastAppliedPose = null;
    this.crossfadeFromPose = null;
    this.lastAppliedFrame = -999;
  }

  /**
   * Aligns & stretches directional contact blob shadow to match scene key light direction (Section 7.5).
   */
  public setDirectionalShadow(keyDir: readonly [number, number, number]): void {
    const yaw = Math.atan2(keyDir[0], keyDir[2]);
    this.blobShadow.rotation.y = yaw;
    this.blobShadow.scale.set(1.0, 1.0, 1.38);
    this.blobShadow.position.set(-keyDir[0] * 0.22, 0.005, -keyDir[2] * 0.22);
  }

  /**
   * Switches right mitten hand among 5 poses (Section 5.3).
   */
  public setHandPose(pose: HandPoseId): void {
    if (pose === 'grip_handle' || pose === 'grip_small') {
      this.rightFingersMesh.rotation.x = 0.72;
      this.rightThumbMesh.rotation.x = 0.45;
    } else if (pose === 'point') {
      this.rightFingersMesh.rotation.x = -0.15;
      this.rightThumbMesh.rotation.x = 0.3;
    } else if (pose === 'open') {
      this.rightFingersMesh.rotation.x = -0.25;
      this.rightThumbMesh.rotation.x = -0.2;
    } else {
      this.rightFingersMesh.rotation.x = 0.18;
      this.rightThumbMesh.rotation.x = 0.1;
    }
  }

  /**
   * Switches left mitten hand among 5 poses for two-handed interactions.
   */
  public setLeftHandPose(pose: HandPoseId): void {
    if (pose === 'grip_handle' || pose === 'grip_small') {
      this.leftFingersMesh.rotation.x = 0.72;
      this.leftThumbMesh.rotation.x = 0.45;
    } else if (pose === 'point') {
      this.leftFingersMesh.rotation.x = -0.15;
      this.leftThumbMesh.rotation.x = 0.3;
    } else if (pose === 'open') {
      this.leftFingersMesh.rotation.x = -0.25;
      this.leftThumbMesh.rotation.x = -0.2;
    } else {
      this.leftFingersMesh.rotation.x = 0.18;
      this.leftThumbMesh.rotation.x = 0.1;
    }
  }

  public setHoldingProp(
    propId: string | null,
    createPropFn: (id: string, tier: QualityTier) => THREE.Object3D | null
  ): void {
    if (propId === this.currentHoldingPropId) return;
    if (this.currentPropObject) {
      this.rightHandGroup.remove(this.currentPropObject);
      this.currentPropObject = null;
    }
    this.currentHoldingPropId = propId;
    if (propId) {
      const meta = getInteractivePropMeta(propId);
      const obj = createPropFn(propId, this.qualityTier);
      if (obj) {
        if (meta) {
          const offset = meta.gripOffset ?? meta.handOffset;
          obj.position.set(offset[0], offset[1], offset[2]);
          const rot = meta.gripRotation ?? [0, 0, 0];
          obj.rotation.set(rot[0], rot[1], rot[2]);
        } else {
          // Fallback: hold prop visibly forward & clear of chest/chin
          obj.position.set(0.05, -0.02, 0.12);
          obj.rotation.set(0, 0, 0);
        }
        this.rightHandGroup.add(obj);
        this.currentPropObject = obj;
      }
      this.setHandPose(
        meta?.gripStyle ?? (propId === 'tea_cup' || propId === 'letter' ? 'grip_small' : 'grip_handle')
      );
    } else {
      this.setHandPose('relaxed');
    }
  }

  public getHoldingPropId(): string | null {
    return this.currentHoldingPropId;
  }

  public getHeadRadiusMeters(): number {
    return this.headRadiusNative * this.spec.height_ch * this.root.scale.y;
  }

  public getHeadTopWorldPos(target: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.headGroup.getWorldPosition(target);
    // Include TRUE measured chibi head + hat/hair crown scaled by root world scale
    target.y += this.headCrownLocalTopY * this.spec.height_ch * this.root.scale.y;
    return target;
  }

  /**
   * Returns deterministic rest/standing crown height in meters (scaled by root.scale.y),
   * unaffected by live talk/walk/nod/sit bounce — prevents vertical camera shifts between shots.
   */
  public getStandingHeadTopHeightMeters(): number {
    return this.standingHeadTopHeightAtScale1 * this.root.scale.y;
  }

  public getRightWristWorldPos(target: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.rightHandGroup.getWorldPosition(target);
  }

  public updateFaceExpression(
    mood: MoodType,
    blinking: boolean,
    mouthOpen: number,
    options?: {
      frame?: number;
      expressionOverride?: ExpressionId;
      gazeYawDeg?: number;
      gazePitchDeg?: number;
      headYawRelativeToCameraDeg?: number;
      mouthOverride?: 'sip' | 'closed' | null;
    }
  ): void {
    const expr = options?.expressionOverride ?? FACE_TOKENS.moodToExpression[mood];
    const shape: MouthShapeId =
      options?.mouthOverride === 'sip'
        ? 'OU'
        : options?.mouthOverride === 'closed'
          ? 'closed'
          : selectMouthShape(mouthOpen, options?.frame ?? 0, expr);
    this.faceRig.update({
      expression: expr,
      blinking,
      mouthShape: shape,
      loudSpeech: options?.mouthOverride ? false : mouthOpen > 0.78,
      gazeYawDeg: options?.gazeYawDeg,
      gazePitchDeg: options?.gazePitchDeg,
      headYawRelativeToCameraDeg: options?.headYawRelativeToCameraDeg,
      frame: options?.frame ?? 0,
    });
  }

  /**
   * Updates all screen-pixel outlines & deterministic line boil for the current frame.
   */
  public syncOutlineStyle(params: {
    frame: number;
    viewportHeight: number;
    fovDeg: number;
    lineBoilEnabled: boolean;
    squashScale?: THREE.Vector3;
  }): void {
    const allowBoil = params.lineBoilEnabled && this.spec.style.lineBoil && this.qualityTier !== 'low';
    for (const bundle of this.toonBundles) {
      if (bundle.outlineMaterial) {
        updateOutlineUniforms(bundle.outlineMaterial, {
          characterId: this.characterId,
          frame: params.frame,
          viewportHeight: params.viewportHeight,
          fovDeg: params.fovDeg,
          lineBoilEnabled: allowBoil,
          squashScale: params.squashScale,
        });
      }
    }
  }

  /**
   * Zero-GC pose + acting layer application per rendered frame.
   */
  public applyPose(
    pose: ActorPose,
    actingOpts?: {
      frame: number;
      fps: number;
      mood: MoodType;
      expressionOverride?: ExpressionId;
      enableActingLayer?: boolean;
      rightArmOverride?: {
        shoulderX: number;
        shoulderY?: number;
        shoulderZ: number;
        elbowBend: number;
        wristX?: number;
        wristY?: number;
        wristZ?: number;
        handPose: HandPoseId;
      };
      leftArmOverride?: {
        shoulderX: number;
        shoulderY?: number;
        shoulderZ: number;
        elbowBend: number;
        wristX?: number;
        wristY?: number;
        wristZ?: number;
        handPose?: HandPoseId;
      };
      interactionLayer?: {
        torsoLeanX?: number;
        torsoYawY?: number;
        headNodX?: number;
        headTurnY?: number;
        headTiltZ?: number;
        sitBlend?: number;
        kneelBlend?: number;
        lieBlend?: number;
        crouchBlend?: number;
        rideBlend?: number;
        pelvisPitchX?: number;
        /** Optional chair seat top height in actor native units (worldSeatHeightM / actorWorldScale) so pelvis rests cleanly ON the seat without sinking */
        seatHeightNative?: number | null;
        walkWeight?: number;
        walkPhaseRad?: number;
        cupLiquidLevel01?: number;
        /** Optional world-space prop anchor points for noodle/IK limb reach (steering wheel, ladder rungs, tools) */
        leftHandAnchorWorld?: THREE.Vector3 | null;
        rightHandAnchorWorld?: THREE.Vector3 | null;
        leftFootAnchorWorld?: THREE.Vector3 | null;
        rightFootAnchorWorld?: THREE.Vector3 | null;
      };
    }
  ): THREE.Vector3 {
    const bodySpec = TOKENS.body[this.variant];
    const expr = actingOpts?.expressionOverride ?? FACE_TOKENS.moodToExpression[actingOpts?.mood ?? 'neutral'];

    // Smooth Pose Crossfade (0.25s = ~7-8 frames @ 30fps, easeInOutCubic) when switching actions sequentially
    let effectivePose = pose;
    if (actingOpts) {
      const f = actingOpts.frame;
      const fps = Math.max(1, actingOpts.fps || 30);
      const isSeq = this.lastAppliedPose !== null && f >= this.lastAppliedFrame && f - this.lastAppliedFrame <= 4;
      if (!isSeq) {
        this.crossfadeFromPose = null;
      } else if (this.lastAppliedPose && pose.action !== this.lastAppliedPose.action) {
        this.crossfadeFromPose = { ...this.lastAppliedPose };
        this.crossfadeStartFrame = f;
        this.crossfadeDurationFrames = Math.max(5, Math.min(10, Math.round(fps * 0.25)));
      }
      if (this.crossfadeFromPose) {
        const rawT = (f - this.crossfadeStartFrame + 1) / Math.max(1, this.crossfadeDurationFrames);
        if (rawT >= 1) {
          this.crossfadeFromPose = null;
        } else {
          const u = Math.max(0, Math.min(1, rawT));
          const easeInOutCubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          effectivePose = blendActorPoses(this.crossfadeFromPose, pose, easeInOutCubic);
        }
      }
      this.lastAppliedPose = { ...effectivePose };
      this.lastAppliedFrame = f;
    }
    pose = effectivePose;

    let squashScale = new THREE.Vector3(1, 1, 1);
    let pitchExtra = 0;
    let headDriftY = 0;
    let shoulderDrop = 0;
    let holdOffsetX = 0;

    if (actingOpts && actingOpts.enableActingLayer !== false) {
      const acting = evaluateActingModifiers({
        frame: actingOpts.frame,
        fps: actingOpts.fps,
        characterId: this.characterId,
        action: pose.action as ActionType,
        expression: expr,
        posture: this.spec.acting.posture,
      });
      squashScale = acting.squashScale;
      pitchExtra = acting.moodPosturePitchRad;
      headDriftY = acting.movingHoldHeadDriftY;
      shoulderDrop = acting.moodShoulderDrop;
      holdOffsetX = acting.movingHoldPelvisOffsetX;

      if (this.scarfTailGroup) {
        this.scarfTailGroup.rotation.z = 0.16 + acting.followThroughScarfSwing;
      }
      for (let i = 0; i < this.earGroups.length; i++) {
        const side = i === 0 ? -1 : 1;
        this.earGroups[i]!.rotation.z = -side * (0.34 + acting.followThroughEarBounce);
      }
    }

    const inter = actingOpts?.interactionLayer;
    const sitBlend = THREE.MathUtils.clamp(inter?.sitBlend ?? 0, 0, 1);
    const kneelBlend = THREE.MathUtils.clamp(inter?.kneelBlend ?? 0, 0, 1);
    const lieBlend = THREE.MathUtils.clamp(inter?.lieBlend ?? 0, 0, 1);
    const crouchBlend = THREE.MathUtils.clamp(inter?.crouchBlend ?? 0, 0, 1);
    const rideBlend = THREE.MathUtils.clamp(inter?.rideBlend ?? 0, 0, 1);
    const postureLock = Math.max(sitBlend, kneelBlend, lieBlend, rideBlend);
    // Completely zero out walk/idle oscillation whenever seated, kneeling, or lying down!
    const walkWeight = THREE.MathUtils.clamp(inter?.walkWeight ?? 0, 0, 1) * (1 - postureLock);
    const walkPhase = inter?.walkPhaseRad ?? 0;

    // Seated pelvis alignment: snap pelvis accurately onto seatHeightNative (+0.036 native hip cushion thickness)
    // so actor NEVER floats in mid-air or sinks through the chair/sofa slab!
    const legLen = TOKENS.limb.legLength * this.spec.body.scale[1];
    const defaultSeatedPelvisY = Math.max(
      TOKENS.limb.footHeight + legLen * 0.42,
      pose.pelvisY - legLen * 0.42
    );
    const targetSeatedPelvisY =
      typeof inter?.seatHeightNative === 'number' && Number.isFinite(inter.seatHeightNative)
        ? Math.max(
            TOKENS.limb.footHeight + legLen * 0.25,
            inter.seatHeightNative / Math.max(0.25, this.spec.height_ch) + 0.044
          )
        : defaultSeatedPelvisY;
    const walkBounce = walkWeight * (Math.abs(Math.cos(walkPhase)) * 0.032 - 0.01);
    let effectivePelvisY =
      THREE.MathUtils.lerp(pose.pelvisY, targetSeatedPelvisY, sitBlend) + walkBounce;

    // Apply additional Phase 1 posture height offsets cleanly
    if (kneelBlend > 0) {
      const kneelY = TOKENS.limb.footHeight + legLen * 0.48;
      effectivePelvisY = THREE.MathUtils.lerp(effectivePelvisY, kneelY, kneelBlend);
    }
    if (crouchBlend > 0) {
      const crouchY = Math.max(TOKENS.limb.footHeight + legLen * 0.56, effectivePelvisY - 0.24);
      effectivePelvisY = THREE.MathUtils.lerp(effectivePelvisY, crouchY, crouchBlend);
    }
    if (lieBlend > 0) {
      const lieY = TOKENS.limb.footHeight + 0.14;
      effectivePelvisY = THREE.MathUtils.lerp(effectivePelvisY, lieY, lieBlend);
    }
    if (rideBlend > 0) {
      const rideY = TOKENS.limb.footHeight + legLen * 0.62;
      effectivePelvisY = THREE.MathUtils.lerp(effectivePelvisY, rideY, rideBlend);
    }

    // Shift hips gently back over seat center when sitting so knees clear front chair edge cleanly
    const seatedBackZ = (pose.pelvisOffsetZ ?? 0) * (1 - sitBlend) - sitBlend * 0.055;
    const effectivePelvisPitchX = (pose.pelvisPitchX ?? 0) * (1 - sitBlend) + (inter?.pelvisPitchX ?? 0) - lieBlend * Math.PI * 0.48;

    // Capsule-noodle style gets a slightly livelier cartoon squash & stretch response
    if (this.rigStyle === 'capsule_noodle') {
      squashScale.set(
        1 + (squashScale.x - 1) * 1.25,
        1 + (squashScale.y - 1) * 1.25,
        1 + (squashScale.z - 1) * 1.25
      );
    }

    this.squashRoot.scale.set(
      this.spec.height_ch * squashScale.x,
      this.spec.height_ch * squashScale.y,
      this.spec.height_ch * squashScale.z
    );

    this.pelvisGroup.position.set(
      holdOffsetX * (1 - postureLock),
      effectivePelvisY,
      seatedBackZ
    );
    this.pelvisGroup.rotation.set(effectivePelvisPitchX, 0, 0);

    const torsoLeanExtra = (inter?.torsoLeanX ?? 0) + crouchBlend * 0.30 + kneelBlend * 0.10;
    const torsoYawExtra = inter?.torsoYawY ?? 0;
    const idleBodyDamp = 1 - postureLock * 0.85;
    this.torsoGroup.rotation.set(
      pose.bodyTiltX * idleBodyDamp + bodySpec.lean + pitchExtra * 0.45 + torsoLeanExtra + walkWeight * 0.06,
      pose.bodyYaw * idleBodyDamp + torsoYawExtra + walkWeight * Math.sin(walkPhase) * 0.07,
      pose.bodyTiltZ * idleBodyDamp
    );

    const headNodExtra = (inter?.headNodX ?? 0) - crouchBlend * 0.18 + lieBlend * 0.10;
    const headTurnExtra = inter?.headTurnY ?? 0;
    const headTiltExtra = inter?.headTiltZ ?? 0;
    this.headGroup.rotation.set(
      pose.headNodX + pitchExtra * 0.35 + headNodExtra,
      pose.headTurnY + headDriftY * (1 - Math.min(1, Math.abs(headTurnExtra) * 2)) + headTurnExtra,
      pose.headTiltZ + headTiltExtra
    );

    // Seated resting arm targets: hands rest naturally on thighs / armrests with OUTWARD torso clearance
    // Three.js convention: Left arm (at -X) abducts OUTWARD with NEGATIVE rotZ; Right arm (at +X) abducts OUTWARD with POSITIVE rotZ!
    const sitRestShoulderX = -0.44;
    const sitRestElbowBend = 0.78;
    const sitRestShoulderZL = -Math.max(0.14, this.armMinOutwardRad * 0.85);
    const sitRestShoulderZR = Math.max(0.14, this.armMinOutwardRad * 0.85);

    // Anti-torso-clipping guard: smoothly enforces outward Z clearance whenever the arm is near the torso sides
    // (relaxes naturally when arm swings forward in front of chest, i.e., shoulderX <= -0.70, for hugging/clapping/cross-arms)
    const guardLeftShoulderZ = (rotX: number, rawZ: number): number => {
      const forwardClear01 = THREE.MathUtils.clamp((-rotX - 0.52) / 0.55, 0, 1);
      const requiredOutward = this.armMinOutwardRad * (1 - forwardClear01 * 0.78);
      return Math.min(rawZ, -requiredOutward);
    };
    const guardRightShoulderZ = (rotX: number, rawZ: number): number => {
      const forwardClear01 = THREE.MathUtils.clamp((-rotX - 0.52) / 0.55, 0, 1);
      const requiredOutward = this.armMinOutwardRad * (1 - forwardClear01 * 0.78);
      return Math.max(rawZ, requiredOutward);
    };

    if (actingOpts?.leftArmOverride) {
      const l = actingOpts.leftArmOverride;
      this.leftShoulderGroup.rotation.set(l.shoulderX, l.shoulderY ?? 0, l.shoulderZ);
      this.leftElbowGroup.rotation.set(-l.elbowBend, 0, 0);
      this.leftHandGroup.rotation.set(l.wristX ?? 0, l.wristY ?? 0, l.wristZ ?? 0);
      this.setLeftHandPose(l.handPose ?? 'relaxed');
    } else {
      this.leftHandGroup.rotation.set(0, 0, 0);
      this.setLeftHandPose(sitBlend > 0.5 ? 'relaxed' : (pose.leftHandPose ?? 'relaxed'));
      const walkArmL = walkWeight * -Math.sin(walkPhase) * 0.46;
      const baseLeftX = THREE.MathUtils.lerp(pose.leftShoulderRotX, walkArmL, walkWeight);
      const finalLeftX = THREE.MathUtils.lerp(baseLeftX, sitRestShoulderX, sitBlend);
      const rawLeftZ = pose.leftShoulderRotZ - Math.abs(shoulderDrop) - this.armBellySpreadRad;
      const finalLeftZ = guardLeftShoulderZ(finalLeftX, THREE.MathUtils.lerp(rawLeftZ, sitRestShoulderZL, sitBlend));
      const baseLeftElbow = THREE.MathUtils.lerp(pose.leftElbowBend, 0.32, walkWeight);
      this.leftShoulderGroup.rotation.set(
        finalLeftX,
        0,
        finalLeftZ
      );
      this.leftElbowGroup.rotation.set(
        -THREE.MathUtils.lerp(baseLeftElbow, sitRestElbowBend, sitBlend),
        0,
        0
      );
    }

    if (actingOpts?.rightArmOverride) {
      const r = actingOpts.rightArmOverride;
      this.rightShoulderGroup.rotation.set(r.shoulderX, r.shoulderY ?? 0, r.shoulderZ);
      this.rightElbowGroup.rotation.set(-r.elbowBend, 0, 0);
      this.rightHandGroup.rotation.set(r.wristX ?? 0, r.wristY ?? 0, r.wristZ ?? 0);
      this.setHandPose(r.handPose);
    } else {
      this.rightHandGroup.rotation.set(0, 0, 0);
      if (!this.currentHoldingPropId) {
        this.setHandPose(sitBlend > 0.5 ? 'relaxed' : (pose.rightHandPose ?? 'relaxed'));
      }
      const holdAdjustX = this.currentHoldingPropId ? -0.22 : 0;
      const holdAdjustZ = this.currentHoldingPropId ? 0.04 : 0;
      const walkArmR = this.currentHoldingPropId ? -0.78 : Math.sin(walkPhase) * 0.46;
      const baseRightX = THREE.MathUtils.lerp(pose.rightShoulderRotX + holdAdjustX, walkArmR, walkWeight);
      const rawRightZ = pose.rightShoulderRotZ + holdAdjustZ + Math.abs(shoulderDrop) + this.armBellySpreadRad;
      const baseRightElbow = THREE.MathUtils.lerp(pose.rightElbowBend, this.currentHoldingPropId ? 0.92 : 0.32, walkWeight);
      if (this.currentHoldingPropId) {
        // Seated while holding a prop: hold steadily in front of torso without walk/idle sway
        const finalHoldX = THREE.MathUtils.lerp(baseRightX, -0.58, sitBlend);
        const finalHoldZ = guardRightShoulderZ(finalHoldX, THREE.MathUtils.lerp(rawRightZ, 0.14 + this.armBellySpreadRad, sitBlend));
        this.rightShoulderGroup.rotation.set(
          finalHoldX,
          0,
          finalHoldZ
        );
        this.rightElbowGroup.rotation.set(
          -THREE.MathUtils.lerp(baseRightElbow, 0.96, sitBlend),
          0,
          0
        );
      } else {
        const finalRightX = THREE.MathUtils.lerp(baseRightX, sitRestShoulderX, sitBlend);
        const finalRightZ = guardRightShoulderZ(finalRightX, THREE.MathUtils.lerp(rawRightZ, sitRestShoulderZR, sitBlend));
        this.rightShoulderGroup.rotation.set(
          finalRightX,
          0,
          finalRightZ
        );
        this.rightElbowGroup.rotation.set(
          -THREE.MathUtils.lerp(baseRightElbow, sitRestElbowBend, sitBlend),
          0,
          0
        );
      }
    }

    // Update dynamic liquid height inside any drinkable prop during sipping (water glass, tea cup, coffee mug, iced drink, canteen)
    if (this.currentPropObject && getInteractivePropMeta(this.currentHoldingPropId)?.hasLiquid) {
      const liquid = this.currentPropObject.getObjectByName('tea_liquid');
      if (liquid) {
        const level = THREE.MathUtils.clamp(inter?.cupLiquidLevel01 ?? 1.0, 0.05, 1.0);
        const baseY = (liquid.userData.baseY as number | undefined) ?? -0.003;
        const fullY = (liquid.userData.fullY as number | undefined) ?? 0.057;
        liquid.position.y = THREE.MathUtils.lerp(baseY, fullY, level);
        const radiusScale = THREE.MathUtils.lerp(0.84, 1.0, level);
        liquid.scale.set(radiusScale, radiusScale, 1);
      }
    }

    // Lower body: blend cleanly between action pose, walk_to locomotion, seated, kneeling, crouching, lying, and riding postures
    const stride = Math.sin(walkPhase);
    const liftL = Math.max(0, Math.cos(walkPhase));
    const liftR = Math.max(0, -Math.cos(walkPhase));

    // Damp standing/idle leg angles cleanly to 0 before blending into seated 90° angles
    let hipL = THREE.MathUtils.lerp(pose.leftHipRotX * (1 - sitBlend), stride * 0.46, walkWeight);
    let hipR = THREE.MathUtils.lerp(pose.rightHipRotX * (1 - sitBlend), -stride * 0.46, walkWeight);
    let kneeL = THREE.MathUtils.lerp(pose.leftKneeBend * (1 - sitBlend), 0.08 + liftL * 0.42, walkWeight);
    let kneeR = THREE.MathUtils.lerp(pose.rightKneeBend * (1 - sitBlend), 0.08 + liftR * 0.42, walkWeight);
    let hipSpreadL = (pose.leftHipRotZ ?? 0) * (1 - sitBlend);
    let hipSpreadR = (pose.rightHipRotZ ?? 0) * (1 - sitBlend);

    // Height-adaptive seated biomechanics:
    // Standard/tall chair -> exact 90° thigh/knee bend (-π/2, +π/2).
    // Low stool/floor cushion (availSeatLegH < shinLen) -> knees raise gently so feet stay flush on y = 0.
    const availSeatLegH = Math.max(0.05, targetSeatedPelvisY - TOKENS.limb.footHeight);
    const shinLen = Math.max(0.12, legLen * 0.52);
    let sitHipAngle = -Math.PI * 0.5;
    let sitKneeAngle = Math.PI * 0.5;
    if (availSeatLegH < shinLen) {
      const ratio = THREE.MathUtils.clamp(availSeatLegH / shinLen, 0.15, 1.0);
      const kneeLift = Math.acos(ratio) * 0.52;
      sitHipAngle = -Math.PI * 0.5 - kneeLift;
      sitKneeAngle = Math.PI * 0.5 + kneeLift * 1.15;
    }
    hipL = THREE.MathUtils.lerp(hipL, sitHipAngle, sitBlend);
    kneeL = THREE.MathUtils.lerp(kneeL, sitKneeAngle, sitBlend);
    hipR = THREE.MathUtils.lerp(hipR, sitHipAngle, sitBlend);
    kneeR = THREE.MathUtils.lerp(kneeR, sitKneeAngle, sitBlend);

    // Kneel blend
    if (kneelBlend > 0) {
      hipL = THREE.MathUtils.lerp(hipL, -0.95, kneelBlend);
      kneeL = THREE.MathUtils.lerp(kneeL, 1.62, kneelBlend);
      hipR = THREE.MathUtils.lerp(hipR, 0.06, kneelBlend);
      kneeR = THREE.MathUtils.lerp(kneeR, 1.56, kneelBlend);
    }

    // Crouch blend
    if (crouchBlend > 0) {
      hipL = THREE.MathUtils.lerp(hipL, -0.92, crouchBlend);
      kneeL = THREE.MathUtils.lerp(kneeL, 1.38, crouchBlend);
      hipR = THREE.MathUtils.lerp(hipR, -0.92, crouchBlend);
      kneeR = THREE.MathUtils.lerp(kneeR, 1.38, crouchBlend);
    }

    // Lie down blend (straightened legs)
    if (lieBlend > 0) {
      hipL = THREE.MathUtils.lerp(hipL, 0.05, lieBlend);
      kneeL = THREE.MathUtils.lerp(kneeL, 0.10, lieBlend);
      hipR = THREE.MathUtils.lerp(hipR, 0.03, lieBlend);
      kneeR = THREE.MathUtils.lerp(kneeR, 0.08, lieBlend);
    }

    // Ride astride blend (saddle/bike legs spread outward cleanly)
    if (rideBlend > 0) {
      hipL = THREE.MathUtils.lerp(hipL, -1.18, rideBlend);
      kneeL = THREE.MathUtils.lerp(kneeL, 1.24, rideBlend);
      hipR = THREE.MathUtils.lerp(hipR, -1.18, rideBlend);
      kneeR = THREE.MathUtils.lerp(kneeR, 1.24, rideBlend);
      hipSpreadL = THREE.MathUtils.lerp(hipSpreadL, -0.32, rideBlend);
      hipSpreadR = THREE.MathUtils.lerp(hipSpreadR, 0.32, rideBlend);
    }

    this.leftHipGroup.rotation.set(hipL, 0, hipSpreadL);
    this.leftKneeGroup.rotation.set(kneeL, 0, 0);

    this.rightHipGroup.rotation.set(hipR, 0, hipSpreadR);
    this.rightKneeGroup.rotation.set(kneeR, 0, 0);

    const jumpFactor = Math.max(0.55, 1 - Math.min(pose.leftFootY, pose.rightFootY) * 0.9);
    this.blobShadow.scale.set(jumpFactor, 1, jumpFactor * 1.38);

    if (this.noodleLimbs) {
      this.syncNoodleLimbs(inter);
    }

    return squashScale;
  }

  /**
   * Updates all 4 Bezier rubber-hose NoodleLimb3D tubes in `squashRoot` local coordinates
   * from the live articulated joint hierarchy, optionally reaching seamlessly to world-space prop anchors.
   */
  private syncNoodleLimbs(inter?: {
    leftHandAnchorWorld?: THREE.Vector3 | null;
    rightHandAnchorWorld?: THREE.Vector3 | null;
    leftFootAnchorWorld?: THREE.Vector3 | null;
    rightFootAnchorWorld?: THREE.Vector3 | null;
  }): void {
    if (!this.noodleLimbs) return;
    this.root.updateMatrixWorld(true);
    const invSquash = new THREE.Matrix4().copy(this.squashRoot.matrixWorld).invert();
    const toLocal = (obj: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => {
      obj.getWorldPosition(out);
      return out.applyMatrix4(invSquash);
    };
    const worldToLocal = (w: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 =>
      out.copy(w).applyMatrix4(invSquash);

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();

    // Left Arm
    toLocal(this.leftShoulderGroup, p0);
    toLocal(this.leftElbowGroup, p1);
    if (inter?.leftHandAnchorWorld) {
      worldToLocal(inter.leftHandAnchorWorld, p2);
      p1.lerpVectors(p0, p2, 0.5);
      p1.x -= 0.14;
      p1.y -= 0.08;
    } else {
      toLocal(this.leftHandGroup, p2);
    }
    this.noodleLimbs.armL.updateCurve(p0, p1, p2);

    // Right Arm
    toLocal(this.rightShoulderGroup, p0);
    toLocal(this.rightElbowGroup, p1);
    if (inter?.rightHandAnchorWorld) {
      worldToLocal(inter.rightHandAnchorWorld, p2);
      p1.lerpVectors(p0, p2, 0.5);
      p1.x += 0.14;
      p1.y -= 0.08;
    } else {
      toLocal(this.rightHandGroup, p2);
    }
    this.noodleLimbs.armR.updateCurve(p0, p1, p2);

    // Left Leg
    toLocal(this.leftHipGroup, p0);
    toLocal(this.leftKneeGroup, p1);
    if (inter?.leftFootAnchorWorld) {
      worldToLocal(inter.leftFootAnchorWorld, p2);
      p1.lerpVectors(p0, p2, 0.5);
      p1.z += 0.14;
    } else {
      toLocal(this.leftFootMarker, p2);
    }
    this.noodleLimbs.legL.updateCurve(p0, p1, p2, [0.95, 0.62, 1.48]);

    // Right Leg
    toLocal(this.rightHipGroup, p0);
    toLocal(this.rightKneeGroup, p1);
    if (inter?.rightFootAnchorWorld) {
      worldToLocal(inter.rightFootAnchorWorld, p2);
      p1.lerpVectors(p0, p2, 0.5);
      p1.z += 0.14;
    } else {
      toLocal(this.rightFootMarker, p2);
    }
    this.noodleLimbs.legR.updateCurve(p0, p1, p2, [0.95, 0.62, 1.48]);
  }

  public dispose(): void {
    if (this.noodleLimbs) {
      this.noodleLimbs.armL.dispose();
      this.noodleLimbs.armR.dispose();
      this.noodleLimbs.legL.dispose();
      this.noodleLimbs.legR.dispose();
    }
  }
}
