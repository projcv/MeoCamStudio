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
import type { ActorPose } from './actions/types';
import { FaceRig3D, selectMouthShape } from './face/FaceRig3D';
import { evaluateActingModifiers } from './rig/acting';
import { updateOutlineUniforms } from './style/outline';
import { createStyleToonMesh, type StyleToonBundle } from './style/ToonMaterialFactory';
import { createBlobShadowMesh, getCachedOutfitTexture } from './toonMaterials';
import { getInteractivePropMeta } from '../packs/storytelling/propCatalog';

export type HandPoseId = 'open' | 'relaxed' | 'grip_small' | 'grip_handle' | 'point';

export interface Actor3DConfig {
  characterId: string;
  outfitId: string;
  variant: BodyVariant;
  isHost?: boolean;
  qualityTier?: QualityTier;
  spec?: CharacterSpec;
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

  public readonly characterId: string;
  public readonly variant: BodyVariant;
  public readonly isHost: boolean;
  public readonly spec: CharacterSpec;

  private readonly toonBundles: StyleToonBundle[] = [];
  private readonly blobShadow: THREE.Mesh;
  private readonly faceRig: FaceRig3D;
  private readonly scarfTailGroup: THREE.Group | null = null;
  private readonly earGroups: THREE.Group[] = [];
  private readonly leftThumbMesh: THREE.Mesh;
  private readonly leftFingersMesh: THREE.Mesh;
  private readonly rightThumbMesh: THREE.Mesh;
  private readonly rightFingersMesh: THREE.Mesh;
  private currentHoldingPropId: string | null = null;
  private currentPropObject: THREE.Object3D | null = null;
  private qualityTier: QualityTier;

  constructor(config: Actor3DConfig) {
    this.spec = config.spec ?? getCharacterSpecById(config.characterId);
    this.characterId = config.characterId;
    this.variant = this.spec.body.type;
    this.isHost = config.isHost ?? this.spec.archetype === 'cat_host';
    this.qualityTier = config.qualityTier ?? 'mid';
    this.root.name = `actor_${config.characterId}`;

    const pal = this.spec.palette;
    const bodySpec = TOKENS.body[this.variant];
    const legLen = TOKENS.limb.legLength * this.spec.body.scale[1];
    const armLen = TOKENS.limb.armLength * this.spec.body.scale[1];

    // 1. Directional contact blob shadow at y = 0.008 (pivoted at ground)
    this.blobShadow = createBlobShadowMesh(TOKENS.ground.blobShadowRadius * this.spec.body.scale[0]);
    this.blobShadow.visible = this.qualityTier !== 'high';
    this.root.add(this.blobShadow);

    // 2. Squash & stretch root pivoted strictly at ground (y = 0)
    this.squashRoot.scale.setScalar(this.spec.height_ch);
    this.root.add(this.squashRoot);

    this.pelvisGroup.position.set(0, legLen + TOKENS.limb.footHeight, 0);
    this.squashRoot.add(this.pelvisGroup);
    this.pelvisGroup.add(this.torsoGroup);

    // 3. Stylized LatheGeometry torso with cached 512² outfit texture + palette tint
    const halfW = bodySpec.width * 0.5 * this.spec.body.scale[0];
    const h = bodySpec.height * this.spec.body.scale[1];
    const belly = bodySpec.bellyFactor;
    const lathePoints = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(halfW * 0.86, 0.03),
      new THREE.Vector2(halfW * 0.98 * belly, h * 0.28),
      new THREE.Vector2(halfW * 0.9 * belly, h * 0.58),
      new THREE.Vector2(halfW * 0.72, h * 0.86),
      new THREE.Vector2(halfW * 0.42, h * 0.98),
      new THREE.Vector2(0.01, h),
    ];
    const torsoGeo = new THREE.LatheGeometry(lathePoints, 24);
    const outfitTex = getCachedOutfitTexture(
      `${this.spec.id}_${pal.primary}`,
      this.spec.outfit.top,
      this.variant
    );
    const torsoBundle = createStyleToonMesh(torsoGeo, {
      color: pal.primary,
      map: this.isHost ? outfitTex : null,
      layer: 'char',
      qualityTier: this.qualityTier,
      name: 'torso',
    });
    this.toonBundles.push(torsoBundle);
    this.torsoGroup.add(torsoBundle.group);

    // Waist sash / belt band
    const sashGeo = new THREE.CylinderGeometry(
      halfW * 0.93 * belly,
      halfW * 0.96 * belly,
      h * 0.14,
      20
    );
    const sashBundle = createStyleToonMesh(sashGeo, {
      color: pal.accent,
      layer: 'char',
      outline: false,
      qualityTier: this.qualityTier,
      name: 'waist_sash',
    });
    sashBundle.group.position.y = h * 0.36;
    this.toonBundles.push(sashBundle);
    this.torsoGroup.add(sashBundle.group);

    // Neck accessory (scarf or gold collar)
    if (this.spec.outfit.neck === 'scarf_orange' || this.spec.outfit.neck === 'scarf_check') {
      const scarfColor = this.spec.outfit.neck === 'scarf_orange' ? pal.primary : pal.accent;
      const scarfGeo = new THREE.TorusGeometry(halfW * 0.54, 0.088, 10, 24);
      scarfGeo.rotateX(Math.PI / 2);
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
      tailPivot.position.set(0.18, h * 0.9, halfW * 0.58);
      const scarfTailGeo = new THREE.BoxGeometry(0.17, 0.36, 0.065);
      scarfTailGeo.translate(0, -0.17, 0);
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
      const collar = createStyleToonMesh(new THREE.TorusGeometry(halfW * 0.48, 0.05, 8, 20), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      collar.group.rotation.x = Math.PI / 2;
      collar.group.position.set(0, h * 0.95, 0);
      this.toonBundles.push(collar);
      this.torsoGroup.add(collar.group);
    }

    // Back / waist accessories for unmistakable silhouette diversity (Gate G14)
    if (this.spec.accessories.includes('satchel_back')) {
      const bag = createStyleToonMesh(new THREE.BoxGeometry(0.42, 0.36, 0.18), {
        color: '#8a5229',
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'satchel_back',
      });
      bag.group.position.set(0, h * 0.52, -halfW * 0.92);
      this.toonBundles.push(bag);
      this.torsoGroup.add(bag.group);
    }
    if (this.spec.accessories.includes('scroll_tube')) {
      const tube = createStyleToonMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.65, 12), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      tube.group.position.set(-0.22, h * 0.62, -halfW * 0.85);
      tube.group.rotation.z = 0.45;
      this.toonBundles.push(tube);
      this.torsoGroup.add(tube.group);
    }
    if (this.spec.accessories.includes('fan_waist')) {
      const fan = createStyleToonMesh(new THREE.ConeGeometry(0.24, 0.28, 8, 1, false, 0, Math.PI), {
        color: pal.accent,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      fan.group.position.set(-halfW * 0.92, h * 0.34, 0.12);
      fan.group.rotation.z = -0.7;
      this.toonBundles.push(fan);
      this.torsoGroup.add(fan.group);
    }

    // 4. Stylized Head Proportion (Section 5.5) + 3D FaceRig3D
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
    this.toonBundles.push(headBundle);
    this.headGroup.add(headBundle.group);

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

    // Headgear & Hair Library (10 silhouettes!)
    this.buildHeadgear(headR, shapeScale);

    // 5. Volumetric Tapered Arms + Articulated Mitten Hands (5 poses)
    const armRadiusTop = headR * 2 * 0.056;
    const armRadiusMid = headR * 2 * 0.048;
    const armRadiusWrist = headR * 2 * 0.042;
    const upperArmGeo = new THREE.CylinderGeometry(armRadiusTop, armRadiusMid, armLen * 0.5, 12);
    upperArmGeo.translate(0, -armLen * 0.25, 0);
    const lowerArmGeo = new THREE.CylinderGeometry(armRadiusMid, armRadiusWrist, armLen * 0.5, 12);
    lowerArmGeo.translate(0, -armLen * 0.25, 0);
    const jointGeo = new THREE.SphereGeometry(armRadiusMid * 1.04, 10, 8);

    const shoulderY = h * TOKENS.limb.shoulderYRatio;
    const shoulderX = Math.max(halfW * 0.9, TOKENS.limb.shoulderSpacing);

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

    // Left arm
    this.leftShoulderGroup.position.set(-shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.leftShoulderGroup);
    const lUpper = createStyleToonMesh(upperArmGeo, {
      color: pal.primary,
      layer: 'char',
      qualityTier: this.qualityTier,
    });
    this.toonBundles.push(lUpper);
    this.leftShoulderGroup.add(lUpper.group);

    this.leftElbowGroup.position.set(0, -armLen * 0.5, 0);
    this.leftShoulderGroup.add(this.leftElbowGroup);
    const lElbowJoint = createStyleToonMesh(jointGeo, {
      color: pal.primary,
      layer: 'char',
      outline: false,
      qualityTier: this.qualityTier,
    });
    this.leftElbowGroup.add(lElbowJoint.group);
    const lLower = createStyleToonMesh(lowerArmGeo, {
      color: pal.secondary,
      layer: 'char',
      qualityTier: this.qualityTier,
    });
    this.toonBundles.push(lLower);
    this.leftElbowGroup.add(lLower.group);
    this.leftHandGroup.position.set(0, -armLen * 0.5, 0);
    this.leftHandGroup.name = 'hand_l_mount';
    this.leftElbowGroup.add(this.leftHandGroup);
    const lMitten = buildMittenHand(-1);
    this.leftHandGroup.add(lMitten.group);
    this.leftThumbMesh = lMitten.thumb;
    this.leftFingersMesh = lMitten.fingers;

    // Right arm + handGroup prop mount
    this.rightShoulderGroup.position.set(shoulderX, shoulderY, 0);
    this.torsoGroup.add(this.rightShoulderGroup);
    const rUpper = createStyleToonMesh(upperArmGeo, {
      color: pal.primary,
      layer: 'char',
      qualityTier: this.qualityTier,
    });
    this.toonBundles.push(rUpper);
    this.rightShoulderGroup.add(rUpper.group);

    this.rightElbowGroup.position.set(0, -armLen * 0.5, 0);
    this.rightShoulderGroup.add(this.rightElbowGroup);
    const rElbowJoint = createStyleToonMesh(jointGeo, {
      color: pal.primary,
      layer: 'char',
      outline: false,
      qualityTier: this.qualityTier,
    });
    this.rightElbowGroup.add(rElbowJoint.group);
    const rLower = createStyleToonMesh(lowerArmGeo, {
      color: pal.secondary,
      layer: 'char',
      qualityTier: this.qualityTier,
    });
    this.toonBundles.push(rLower);
    this.rightElbowGroup.add(rLower.group);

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
      hipGroup.position.set(side * Math.max(TOKENS.limb.hipSpacing, halfW * 0.44), 0, 0);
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

      kneeGroup.add(shoeGroup);
    };

    buildLeg(-1, this.leftHipGroup, this.leftKneeGroup);
    buildLeg(1, this.rightHipGroup, this.rightKneeGroup);
  }

  private buildHeadgear(headR: number, shapeScale: readonly [number, number, number]): void {
    const hatId = this.spec.hair_or_hat.id;
    const colorKey = this.spec.hair_or_hat.color;
    const hatColor = this.spec.palette[colorKey];

    if (hatId === 'beanie_orange') {
      const capGeo = new THREE.SphereGeometry(headR * 1.04, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.47);
      capGeo.scale(shapeScale[0], shapeScale[1], shapeScale[2]);
      const cap = createStyleToonMesh(capGeo, {
        color: hatColor,
        layer: 'char',
        qualityTier: this.qualityTier,
        name: 'host_beanie',
      });
      cap.group.position.set(0, 0.04, -0.02);
      cap.group.rotation.x = -0.14;
      this.toonBundles.push(cap);
      this.headGroup.add(cap.group);

      const earGeo = new THREE.ConeGeometry(0.14, 0.27, 12);
      earGeo.translate(0, 0.12, 0);
      for (const side of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(side * 0.32, headR * 0.72, -0.02);
        earPivot.rotation.z = -side * 0.34;
        const ear = createStyleToonMesh(earGeo, {
          color: hatColor,
          layer: 'char',
          qualityTier: this.qualityTier,
        });
        earPivot.add(ear.group);
        this.toonBundles.push(ear);
        this.headGroup.add(earPivot);
        this.earGroups.push(earPivot);
      }
    } else if (hatId === 'khan_dong') {
      const bandGeo = new THREE.TorusGeometry(headR * 0.94, 0.088, 10, 24);
      bandGeo.rotateX(Math.PI / 2);
      bandGeo.scale(shapeScale[0], 1, shapeScale[2]);
      const band = createStyleToonMesh(bandGeo, {
        color: hatColor,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      band.group.position.set(0, headR * 0.42, -0.01);
      this.toonBundles.push(band);
      this.headGroup.add(band.group);
    } else if (hatId === 'conical_hat') {
      const cone = createStyleToonMesh(new THREE.ConeGeometry(headR * 1.65, headR * 0.95, 22), {
        color: hatColor,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      cone.group.position.set(0, headR * 0.92, -0.04);
      cone.group.rotation.x = -0.1;
      this.toonBundles.push(cone);
      this.headGroup.add(cone.group);
    } else if (hatId === 'scholar_cap' || hatId === 'merchant_hat') {
      const brim = createStyleToonMesh(new THREE.CylinderGeometry(headR * 1.25, headR * 1.25, 0.05, 20), {
        color: hatColor,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      brim.group.position.set(0, headR * 0.65, -0.02);
      this.toonBundles.push(brim);
      this.headGroup.add(brim.group);

      const crown = createStyleToonMesh(
        new THREE.CylinderGeometry(
          hatId === 'merchant_hat' ? headR * 0.85 : headR * 0.72,
          headR * 0.88,
          headR * 0.56,
          18
        ),
        {
          color: hatColor,
          layer: 'char',
          qualityTier: this.qualityTier,
        }
      );
      crown.group.position.set(0, headR * 0.94, -0.02);
      this.toonBundles.push(crown);
      this.headGroup.add(crown.group);
    } else if (hatId === 'bun_elder') {
      const hairCap = createStyleToonMesh(
        new THREE.SphereGeometry(headR * 1.03, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
        { color: hatColor, layer: 'char', qualityTier: this.qualityTier }
      );
      hairCap.group.position.y = 0.04;
      this.toonBundles.push(hairCap);
      this.headGroup.add(hairCap.group);

      const bun = createStyleToonMesh(new THREE.SphereGeometry(headR * 0.36, 14, 12), {
        color: hatColor,
        layer: 'char',
        qualityTier: this.qualityTier,
      });
      bun.group.position.set(0, headR * 0.5, -headR * 0.96);
      this.toonBundles.push(bun);
      this.headGroup.add(bun.group);
    } else if (hatId === 'bowl_cut' || hatId === 'side_part') {
      const hair = createStyleToonMesh(
        new THREE.SphereGeometry(headR * 1.05, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        { color: hatColor, layer: 'char', qualityTier: this.qualityTier }
      );
      hair.group.scale.set(shapeScale[0], shapeScale[1], shapeScale[2]);
      hair.group.position.set(0, 0.05, -0.03);
      hair.group.rotation.x = -0.15;
      this.toonBundles.push(hair);
      this.headGroup.add(hair.group);
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.blobShadow.visible = tier !== 'high';
    for (const bundle of this.toonBundles) {
      bundle.setQualityTier(tier);
    }
  }

  /**
   * Aligns & stretches directional contact blob shadow to match scene key light direction (Section 7.5).
   */
  public setDirectionalShadow(keyDir: readonly [number, number, number]): void {
    const yaw = Math.atan2(keyDir[0], keyDir[2]);
    this.blobShadow.rotation.y = yaw;
    this.blobShadow.scale.set(1.0, 1.0, 1.38);
    this.blobShadow.position.set(-keyDir[0] * 0.22, TOKENS.ground.blobShadowYOffset, -keyDir[2] * 0.22);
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
          obj.position.set(meta.handOffset[0], meta.handOffset[1], meta.handOffset[2]);
        } else {
          // Fallback: hold prop visibly forward & clear of chest/chin
          obj.position.set(0.05, -0.02, 0.12);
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

  public getHeadTopWorldPos(target: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.headGroup.getWorldPosition(target);
    // Scale the head-top offset by root world scale so V3 real-meter scenes don't float FX up to the ceiling
    target.y += 0.56 * this.spec.height_ch * this.root.scale.y;
    return target;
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
      };
    }
  ): THREE.Vector3 {
    const bodySpec = TOKENS.body[this.variant];
    const expr = actingOpts?.expressionOverride ?? FACE_TOKENS.moodToExpression[actingOpts?.mood ?? 'neutral'];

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
    const walkWeight = THREE.MathUtils.clamp(inter?.walkWeight ?? 0, 0, 1);
    const walkPhase = inter?.walkPhaseRad ?? 0;

    // Seated pelvis alignment: if a real chair seat height is provided, rest pelvis cleanly ON TOP
    // of the seat surface (+0.048 native hip thickness) so the actor NEVER sinks through the seat slab!
    const legLen = TOKENS.limb.legLength * this.spec.body.scale[1];
    const defaultSeatedPelvisY = Math.max(
      TOKENS.limb.footHeight + legLen * 0.54,
      pose.pelvisY - legLen * 0.40
    );
    const targetSeatedPelvisY =
      typeof inter?.seatHeightNative === 'number' && Number.isFinite(inter.seatHeightNative)
        ? Math.max(
            TOKENS.limb.footHeight + legLen * 0.52,
            inter.seatHeightNative / Math.max(0.25, this.spec.height_ch) + 0.048
          )
        : defaultSeatedPelvisY;
    const walkBounce = walkWeight * (Math.abs(Math.cos(walkPhase)) * 0.032 - 0.01);
    let effectivePelvisY =
      THREE.MathUtils.lerp(pose.pelvisY, targetSeatedPelvisY, sitBlend) + walkBounce * (1 - sitBlend);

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
    const seatedBackZ = (pose.pelvisOffsetZ ?? 0) - sitBlend * 0.065;
    const effectivePelvisPitchX = (pose.pelvisPitchX ?? 0) + (inter?.pelvisPitchX ?? 0) - lieBlend * Math.PI * 0.48;

    this.squashRoot.scale.set(
      this.spec.height_ch * squashScale.x,
      this.spec.height_ch * squashScale.y,
      this.spec.height_ch * squashScale.z
    );

    const postureLock = Math.max(sitBlend, kneelBlend, lieBlend, rideBlend);
    this.pelvisGroup.position.set(
      holdOffsetX * (1 - postureLock * 0.75),
      effectivePelvisY,
      seatedBackZ
    );
    this.pelvisGroup.rotation.set(effectivePelvisPitchX, 0, 0);

    const torsoLeanExtra = (inter?.torsoLeanX ?? 0) + crouchBlend * 0.30 + kneelBlend * 0.10;
    const torsoYawExtra = inter?.torsoYawY ?? 0;
    this.torsoGroup.rotation.set(
      pose.bodyTiltX + bodySpec.lean + pitchExtra * 0.45 + torsoLeanExtra + walkWeight * 0.06,
      pose.bodyYaw + torsoYawExtra + walkWeight * Math.sin(walkPhase) * 0.07,
      pose.bodyTiltZ
    );

    const headNodExtra = (inter?.headNodX ?? 0) - crouchBlend * 0.18 + lieBlend * 0.10;
    const headTurnExtra = inter?.headTurnY ?? 0;
    const headTiltExtra = inter?.headTiltZ ?? 0;
    this.headGroup.rotation.set(
      pose.headNodX + pitchExtra * 0.35 + headNodExtra,
      pose.headTurnY + headDriftY * (1 - Math.min(1, Math.abs(headTurnExtra) * 2)) + headTurnExtra,
      pose.headTiltZ + headTiltExtra
    );

    if (actingOpts?.leftArmOverride) {
      const l = actingOpts.leftArmOverride;
      this.leftShoulderGroup.rotation.set(l.shoulderX, l.shoulderY ?? 0, l.shoulderZ);
      this.leftElbowGroup.rotation.set(-l.elbowBend, 0, 0);
      this.leftHandGroup.rotation.set(l.wristX ?? 0, l.wristY ?? 0, l.wristZ ?? 0);
      this.setLeftHandPose(l.handPose ?? 'relaxed');
    } else {
      this.leftHandGroup.rotation.set(0, 0, 0);
      this.setLeftHandPose(pose.leftHandPose ?? 'relaxed');
      const walkArmL = walkWeight * -Math.sin(walkPhase) * 0.46;
      this.leftShoulderGroup.rotation.set(
        THREE.MathUtils.lerp(pose.leftShoulderRotX, walkArmL, walkWeight),
        0,
        pose.leftShoulderRotZ + shoulderDrop
      );
      this.leftElbowGroup.rotation.set(
        -THREE.MathUtils.lerp(pose.leftElbowBend, 0.32, walkWeight),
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
        this.setHandPose(pose.rightHandPose ?? 'relaxed');
      }
      const holdAdjustX = this.currentHoldingPropId ? -0.22 : 0;
      const holdAdjustZ = this.currentHoldingPropId ? -0.18 : 0;
      const walkArmR = this.currentHoldingPropId ? -0.78 : Math.sin(walkPhase) * 0.46;
      this.rightShoulderGroup.rotation.set(
        THREE.MathUtils.lerp(pose.rightShoulderRotX + holdAdjustX, walkArmR, walkWeight),
        0,
        pose.rightShoulderRotZ + holdAdjustZ - shoulderDrop
      );
      this.rightElbowGroup.rotation.set(
        -THREE.MathUtils.lerp(pose.rightElbowBend, this.currentHoldingPropId ? 0.92 : 0.32, walkWeight),
        0,
        0
      );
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

    let hipL = THREE.MathUtils.lerp(pose.leftHipRotX, stride * 0.46, walkWeight);
    let hipR = THREE.MathUtils.lerp(pose.rightHipRotX, -stride * 0.46, walkWeight);
    let kneeL = THREE.MathUtils.lerp(pose.leftKneeBend, 0.08 + liftL * 0.42, walkWeight);
    let kneeR = THREE.MathUtils.lerp(pose.rightKneeBend, 0.08 + liftR * 0.42, walkWeight);
    let hipSpreadL = pose.leftHipRotZ ?? 0;
    let hipSpreadR = pose.rightHipRotZ ?? 0;

    // Seated angles: thighs rest flat horizontally (-1.48 rad), knees bend vertically (+1.48 rad)
    hipL = THREE.MathUtils.lerp(hipL, -1.48, sitBlend);
    kneeL = THREE.MathUtils.lerp(kneeL, 1.48, sitBlend);
    hipR = THREE.MathUtils.lerp(hipR, -1.48, sitBlend);
    kneeR = THREE.MathUtils.lerp(kneeR, 1.48, sitBlend);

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

    return squashScale;
  }
}
