/**
 * RESOLVE SPEC — CharacterSpec -> ResolvedCharacterSpec (Section 4 & 5)
 * Validates via Zod, resolves EVERY slot via strict `getOrThrow` (zero silent fallbacks),
 * applies Section 7 compat auto-rules, and computes derived proportions & anchors.
 */

import {
  CharacterWorkshopSpecSchema,
  type CharacterAnchors,
  type CharacterWorkshopSpec,
  type CompatAutoAdjustment,
  type SlotCacheKeys,
} from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { ACCESSORIES_REGISTRY, type AccessoryRecord } from '../registry/accessories';
import {
  BODY_TYPES_REGISTRY,
  sampleBodyProfileRadius,
  type BodyTypeRecord,
} from '../registry/bodyTypes';
import { BROWS_REGISTRY, type BrowStyleRecord } from '../registry/brows';
import { applyCompatAutoRules, validateCompatibility } from '../registry/compat';
import { EYE_STYLES_REGISTRY, type EyeStyleRecord } from '../registry/eyeStyles';
import { EXPRESSIONS_REGISTRY, type ExpressionRecord } from '../registry/expressions';
import { FOOTWEAR_REGISTRY, type FootwearRecord } from '../registry/footwear';
import { HANDS_REGISTRY, type HandStyleRecord } from '../registry/hands';
import { HEAD_SHAPES_REGISTRY, type HeadShapeRecord } from '../registry/headShapes';
import { HEADWEAR_REGISTRY, type HeadwearRecord } from '../registry/headwear';
import { OUTFITS_REGISTRY, type OutfitRecord } from '../registry/outfits';
import { VISEMES_REGISTRY, type VisemeRecord } from '../registry/visemes';
import { canonicalizeSpec, computeSlotCacheKeys, computeSpecSignature } from '../builders/signature';

export interface ResolvedCharacterSpec {
  readonly spec: CharacterWorkshopSpec;
  readonly body: BodyTypeRecord;
  readonly head: HeadShapeRecord;
  readonly eye: EyeStyleRecord;
  readonly brow: BrowStyleRecord;
  readonly expression: ExpressionRecord;
  readonly viseme: VisemeRecord;
  readonly headwear: HeadwearRecord;
  readonly outfit: OutfitRecord;
  readonly footwear: FootwearRecord;
  readonly hands: HandStyleRecord;
  readonly accessories: readonly AccessoryRecord[];
  readonly adjustments: readonly CompatAutoAdjustment[];
  readonly derived: {
    readonly torsoH: number;
    readonly legLen: number;
    readonly armLen: number;
    readonly soleHeight: number;
    readonly pelvisY: number;
    readonly headRadiusX: number;
    readonly headRadiusY: number;
    readonly headRadiusZ: number;
    readonly headCenterY: number;
    readonly leanRad: number;
    readonly limbScale: number;
    readonly totalHeightH: number;
  };
  readonly anchors: CharacterAnchors;
  readonly slotCacheKeys: SlotCacheKeys;
  readonly specSignature: string;
}

export interface ResolveSpecOptions {
  /** If true, throws immediately on any compatibility violation instead of auto-adjusting */
  readonly strictCompat?: boolean;
}

export function resolveSpec(
  input: CharacterWorkshopSpec,
  options?: ResolveSpecOptions
): ResolvedCharacterSpec {
  // 1. Validate schema strictly via Zod (throws detailed field errors on invalid input)
  const parsed = CharacterWorkshopSpecSchema.parse(input);

  // 2. Strict registry lookup before compat (throws on any unknown ID — zero silent fallback)
  BODY_TYPES_REGISTRY.getOrThrow(parsed.bodyType);
  HEAD_SHAPES_REGISTRY.getOrThrow(parsed.headShape);
  EYE_STYLES_REGISTRY.getOrThrow(parsed.eyeStyle);
  BROWS_REGISTRY.getOrThrow(parsed.brow);
  EXPRESSIONS_REGISTRY.getOrThrow(parsed.expression);
  VISEMES_REGISTRY.getOrThrow(parsed.viseme);
  HEADWEAR_REGISTRY.getOrThrow(parsed.headwear);
  OUTFITS_REGISTRY.getOrThrow(parsed.outfit);
  FOOTWEAR_REGISTRY.getOrThrow(parsed.footwear);
  HANDS_REGISTRY.getOrThrow(parsed.hands);
  for (const a of parsed.accessories) {
    ACCESSORIES_REGISTRY.getOrThrow(a);
  }

  // 3. Compatibility check / deterministic auto-adjustments
  let finalSpec = parsed;
  let adjustments: CompatAutoAdjustment[] = [];
  if (options?.strictCompat) {
    const violations = validateCompatibility(parsed);
    if (violations.length > 0) {
      throw new Error(
        `[resolveSpec] Compatibility violations: ${violations.map((v) => `${v.ruleId}(${v.reason})`).join('; ')}`
      );
    }
  } else {
    const res = applyCompatAutoRules(parsed);
    finalSpec = res.adjusted;
    adjustments = res.adjustments;
  }

  const canonical = canonicalizeSpec(finalSpec);

  // 4. Re-fetch resolved records via strict getOrThrow
  const body = BODY_TYPES_REGISTRY.getOrThrow(canonical.bodyType);
  const head = HEAD_SHAPES_REGISTRY.getOrThrow(canonical.headShape);
  const eye = EYE_STYLES_REGISTRY.getOrThrow(canonical.eyeStyle);
  const brow = BROWS_REGISTRY.getOrThrow(canonical.brow);
  const expression = EXPRESSIONS_REGISTRY.getOrThrow(canonical.expression);
  const viseme = VISEMES_REGISTRY.getOrThrow(canonical.viseme);
  const headwear = HEADWEAR_REGISTRY.getOrThrow(canonical.headwear);
  const outfit = OUTFITS_REGISTRY.getOrThrow(canonical.outfit);
  const footwear = FOOTWEAR_REGISTRY.getOrThrow(canonical.footwear);
  const hands = HANDS_REGISTRY.getOrThrow(canonical.hands);
  const accessories = canonical.accessories.map((id) => ACCESSORIES_REGISTRY.getOrThrow(id));

  // 5. Compute derived dimensions (Section 5: heightScale scales body/limbs, NOT head except child headScaleMul)
  const hs = canonical.heightScale;
  const torsoH = Number((body.params.torsoH * hs).toFixed(4));
  const legLen = Number((body.params.legLen * hs).toFixed(4));
  const armLen = Number((body.params.armLen * hs).toFixed(4));
  const soleHeight = footwear.params.soleHeight;
  // Exact grounding: feet rest on y = 0, leg runs from soleHeight up to pelvisY
  const pelvisY = Number((soleHeight + legLen).toFixed(4));

  const headMul = body.params.headScaleMul;
  const baseR = CHARACTER_TOKENS.headRadius * headMul;
  const headRadiusX = Number((baseR * head.params.scale[0]).toFixed(4));
  const headRadiusY = Number((baseR * head.params.scale[1]).toFixed(4));
  const headRadiusZ = Number((baseR * head.params.scale[2]).toFixed(4));

  const neckBaseY = Number((pelvisY + torsoH).toFixed(4));
  const headCenterY = Number(
    (neckBaseY + headRadiusY - CHARACTER_TOKENS.headBodyOverlapH * headMul).toFixed(4)
  );
  const leanRad = Number((body.params.lean + expression.params.leanDelta).toFixed(4));

  // Compute max torso radius & key profile radii
  let maxTorsoRadius = 0;
  for (let i = 0; i <= 20; i++) {
    maxTorsoRadius = Math.max(maxTorsoRadius, sampleBodyProfileRadius(body.params.profile, i / 20));
  }
  const shoulderR = sampleBodyProfileRadius(body.params.profile, body.params.shoulderT);
  const waistR = sampleBodyProfileRadius(body.params.profile, 0.45);
  const hipR = sampleBodyProfileRadius(body.params.profile, 0.08);

  const shoulderY = Number((pelvisY + torsoH * body.params.shoulderT).toFixed(4));
  const waistY = Number((pelvisY + torsoH * 0.45).toFixed(4));
  const hipY = Number((pelvisY + torsoH * 0.08).toFixed(4));
  const shoulderX = Number((shoulderR + 0.035).toFixed(4));

  // Apply hip-pivot lean offset to upper anchors (exact forward Z displacement = sin(lean) * dy)
  const leanOffsetZ = (y: number) => Number((Math.sin(leanRad) * Math.max(0, y - pelvisY)).toFixed(4));
  const leanOffsetY = (y: number) =>
    Number((pelvisY + Math.cos(leanRad) * Math.max(0, y - pelvisY)).toFixed(4));

  const headYLean = leanOffsetY(headCenterY);
  const headZLean = leanOffsetZ(headCenterY);

  const anchors: CharacterAnchors = {
    head: {
      center: [0, headYLean, headZLean],
      crown: [0, Number((headYLean + headRadiusY).toFixed(4)), headZLean],
      forehead: [
        0,
        Number((headYLean + headRadiusY * 0.52).toFixed(4)),
        Number((headZLean + headRadiusZ * 0.85 * head.params.crown).toFixed(4)),
      ],
      earL: [
        Number((-headRadiusX * 0.88).toFixed(4)),
        Number((headYLean + headRadiusY * 0.46).toFixed(4)),
        headZLean,
      ],
      earR: [
        Number((headRadiusX * 0.88).toFixed(4)),
        Number((headYLean + headRadiusY * 0.46).toFixed(4)),
        headZLean,
      ],
      faceFront: [
        0,
        Number((headYLean - headRadiusY * 0.05).toFixed(4)),
        Number((headZLean + headRadiusZ).toFixed(4)),
      ],
      chin: [
        0,
        Number((headYLean - headRadiusY * 0.84).toFixed(4)),
        Number((headZLean + headRadiusZ * 0.56 * head.params.jaw).toFixed(4)),
      ],
      radiusX: headRadiusX,
      radiusY: headRadiusY,
      radiusZ: headRadiusZ,
    },
    body: {
      pelvisY,
      neckBase: [0, leanOffsetY(neckBaseY), leanOffsetZ(neckBaseY)],
      shoulderL: [-shoulderX, leanOffsetY(shoulderY), leanOffsetZ(shoulderY)],
      shoulderR: [shoulderX, leanOffsetY(shoulderY), leanOffsetZ(shoulderY)],
      waist: [0, leanOffsetY(waistY), Number((leanOffsetZ(waistY) + waistR * body.params.depthRatio).toFixed(4))],
      hip: [0, leanOffsetY(hipY), Number((leanOffsetZ(hipY) + hipR * body.params.depthRatio).toFixed(4))],
      hem: [0, pelvisY, 0],
      torsoHeight: torsoH,
      maxTorsoRadius: Number(maxTorsoRadius.toFixed(4)),
      leanRad,
    },
    hand: {
      L: [
        Number((-shoulderX - 0.14).toFixed(4)),
        Number((leanOffsetY(shoulderY) - armLen * 0.92).toFixed(4)),
        Number((leanOffsetZ(shoulderY) + 0.06).toFixed(4)),
      ],
      R: [
        Number((shoulderX + 0.14).toFixed(4)),
        Number((leanOffsetY(shoulderY) - armLen * 0.92).toFixed(4)),
        Number((leanOffsetZ(shoulderY) + 0.06).toFixed(4)),
      ],
    },
    foot: {
      L: [-body.params.hipSpacing, 0, 0.05],
      R: [body.params.hipSpacing, 0, 0.05],
      soleHeight,
    },
    ground: {
      y0: 0,
    },
  };

  const slotCacheKeys = computeSlotCacheKeys(canonical);
  const specSignature = computeSpecSignature(canonical, slotCacheKeys);

  return {
    spec: canonical,
    body,
    head,
    eye,
    brow,
    expression,
    viseme,
    headwear,
    outfit,
    footwear,
    hands,
    accessories,
    adjustments,
    derived: {
      torsoH,
      legLen,
      armLen,
      soleHeight,
      pelvisY,
      headRadiusX,
      headRadiusY,
      headRadiusZ,
      headCenterY,
      leanRad,
      limbScale: body.params.limbScale,
      totalHeightH: Number((headYLean + headRadiusY).toFixed(4)),
    },
    anchors,
    slotCacheKeys,
    specSignature,
  };
}
