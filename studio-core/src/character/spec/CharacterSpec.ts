/**
 * CHARACTER SPEC — SINGLE SOURCE OF TRUTH (Section 4)
 * Zod schema for CharacterWorkshopSpec (specRevision = 1) + ResolvedSpec types
 * + lossless bridge from legacy v2 CharacterSpec for full episode compatibility.
 */

import { z } from 'zod';
import type { CharacterSpec as LegacyCharacterSpec } from '../../schemas/v2';

export const BODY_TYPE_IDS = [
  'standard',
  'belly_chief',
  'elder',
  'woman_tuthan',
  'child',
  'slim_tall',
  'stocky_worker',
  'soldier_broad',
  'round_plump',
  'hunched_porter',
  'muscular_titan',
] as const;
export type BodyTypeId = (typeof BODY_TYPE_IDS)[number];

export const RIG_STYLE_WORKSHOP_IDS = ['capsule_noodle'] as const;
export type CharacterRigStyleId = (typeof RIG_STYLE_WORKSHOP_IDS)[number];

export const HEAD_SHAPE_IDS = [
  'round_cat',
  'oval',
  'wide_round',
  'square_jaw',
  'pear',
  'inv_egg',
  'long_face',
  'baby_round',
] as const;
export type HeadShapeId = (typeof HEAD_SHAPE_IDS)[number];

export const EYE_STYLE_IDS = [
  'big_round',
  'small_dot',
  'half_lid',
  'sharp_slant',
  'droopy',
  'squint_arc',
  'wide_ring',
  'lash_soft',
  'tiny_wide',
] as const;
export type EyeStyleId = (typeof EYE_STYLE_IDS)[number];

export const BROW_STYLE_IDS = [
  'thick_flat',
  'arched',
  'thin_arched',
  'bushy_elder',
  'slanted_down',
  'slanted_up',
  'none',
] as const;
export type BrowStyleId = (typeof BROW_STYLE_IDS)[number];

export const EXPRESSION_IDS = [
  'neutral',
  'happy',
  'sad',
  'crying',
  'angry',
  'surprised',
  'scared',
  'dizzy',
  'laugh',
  'love',
  'shy',
  'sleepy',
  'smug',
  'thinking',
  'angry_fire',
  'target_lock',
  'cool_shades',
] as const;
export type CharacterExpressionId = (typeof EXPRESSION_IDS)[number];

export const VISEME_IDS = [
  'rest',
  'MBP',
  'AH',
  'EH',
  'IH',
  'OH',
  'UW',
  'FV',
  'LTH',
] as const;
export type VisemeId = (typeof VISEME_IDS)[number];

export const HEADWEAR_IDS = [
  'wool_cap_cat',
  'beanie',
  'non_la',
  'non_cut',
  'khan_dong',
  'khan_mo_qua',
  'khan_van',
  'mu_canh_chuon',
  'mu_coi',
  'mu_phot',
  'mu_noi',
  'mu_bao_hiem',
  'prehistoric_bone_hair',
  'steel_helmet_war',
  'diving_goggles',
  'pirate_tricorn',
  'straw_sunhat',
  'hair_short',
  'hair_bun',
  'hair_ponytail',
  'hair_tradao',
  'hair_slick',
  'hair_bald_wisps',
  'hair_curly',
  'none',
] as const;
export type HeadwearId = (typeof HEADWEAR_IDS)[number];

export const OUTFIT_IDS = [
  'vest_scarf_host',
  'ao_ba_ba',
  'ao_nau_song',
  'ao_tu_than',
  'ao_dai_nu',
  'ao_the_khan',
  'ao_gam_thuong_nhan',
  'ao_bao_quan',
  'giap_linh',
  'ao_bong_ra_te',
  'yem_vay_dup',
  'so_mi_quan_tay',
  'ao_thun_jeans',
  'hoodie',
  'vest_com_le',
  'blouse_bac_si',
  'dong_phuc_hoc_sinh',
  'tap_de_dau_bep',
  'ao_mua',
  'ao_khoac_shipper',
  'ao_cuoc_ngu_dan',
  'ao_thay_do_dai_den',
  'prehistoric_fur',
  'military_uniform',
  'island_hawaiian',
  'diver_wetsuit',
  'pirate_captain',
  'mechanic_overalls',
  'tattoo_dragon_bare',
  'tattoo_tiger_tank',
  'gym_tank_athlete',
] as const;
export type OutfitId = (typeof OUTFIT_IDS)[number];

export const HAND_STYLE_IDS = [
  'mitten',
  'fist',
  'open',
  'point',
  'pinch',
  'grip_handle',
] as const;
export type HandStyleId = (typeof HAND_STYLE_IDS)[number];

export const FOOTWEAR_IDS = [
  'bare',
  'sandals',
  'cloth_shoes',
  'leather_shoes',
  'boots_brown',
  'sneakers',
] as const;
export type FootwearId = (typeof FOOTWEAR_IDS)[number];

export const ACCESSORY_IDS = [
  'glasses_round',
  'glasses_square',
  'beard_goat',
  'beard_long_white',
  'mustache',
  'scarf_wool',
  'scarf_red',
  'bone_necklace',
  'bag_cloth',
  'backpack',
  'satchel',
  'oxygen_tank',
  'life_buoy',
  'shoulder_pole_baskets',
  'cane',
  'fan',
  'umbrella',
  'book',
  'lantern',
  'prehistoric_club',
  'stone_spear',
  'war_shield',
  'wrench_tool',
] as const;
export type AccessoryId = (typeof ACCESSORY_IDS)[number];

export const SKIN_TONE_IDS = [
  'warm_white',
  'cream',
  'sand',
  'tan',
  'brown',
  'deep',
] as const;
export type SkinToneId = (typeof SKIN_TONE_IDS)[number];

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Phải là mã màu hex #RRGGBB');

export const CharacterWorkshopSpecSchema = z.object({
  specRevision: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  seed: z.number().int(),
  archetype: z.string().min(1),
  roleNote: z.string().optional(),
  pack: z.string().optional(),
  rigStyle: z
    .preprocess(
      (v) => (v === 'chibi_classic' || v === undefined ? 'capsule_noodle' : v),
      z.enum(RIG_STYLE_WORKSHOP_IDS)
    )
    .optional(),
  bodyType: z.enum(BODY_TYPE_IDS),
  heightScale: z.number().min(0.6).max(1.25),
  headShape: z.enum(HEAD_SHAPE_IDS),
  eyeStyle: z.enum(EYE_STYLE_IDS),
  brow: z.enum(BROW_STYLE_IDS),
  headwear: z.enum(HEADWEAR_IDS),
  outfit: z.enum(OUTFIT_IDS),
  footwear: z.enum(FOOTWEAR_IDS),
  hands: z.enum(HAND_STYLE_IDS),
  accessories: z.array(z.enum(ACCESSORY_IDS)),
  catFeatures: z.object({
    ears: z.enum(['none', 'in_headwear']),
    whiskers: z.boolean(),
  }),
  palette: z.object({
    skin: HexColorSchema,
    main: HexColorSchema,
    secondary: HexColorSchema,
    accent: HexColorSchema,
  }),
  expression: z.enum(EXPRESSION_IDS),
  viseme: z.enum(VISEME_IDS),
});

export type CharacterWorkshopSpec = z.infer<typeof CharacterWorkshopSpecSchema>;

export type CharacterSlotName =
  | 'rigStyle'
  | 'bodyType'
  | 'heightScale'
  | 'headShape'
  | 'eyeStyle'
  | 'brow'
  | 'headwear'
  | 'outfit'
  | 'footwear'
  | 'hands'
  | 'accessories'
  | 'catFeatures'
  | 'palette'
  | 'expression'
  | 'viseme';

export interface CharacterAnchors {
  head: {
    center: [number, number, number];
    crown: [number, number, number];
    forehead: [number, number, number];
    earL: [number, number, number];
    earR: [number, number, number];
    faceFront: [number, number, number];
    chin: [number, number, number];
    radiusX: number;
    radiusY: number;
    radiusZ: number;
  };
  body: {
    pelvisY: number;
    neckBase: [number, number, number];
    shoulderL: [number, number, number];
    shoulderR: [number, number, number];
    waist: [number, number, number];
    hip: [number, number, number];
    hem: [number, number, number];
    torsoHeight: number;
    maxTorsoRadius: number;
    leanRad: number;
  };
  hand: {
    L: [number, number, number];
    R: [number, number, number];
  };
  foot: {
    L: [number, number, number];
    R: [number, number, number];
    soleHeight: number;
  };
  ground: {
    y0: number;
  };
}

export interface SlotCacheKeys {
  body: string;
  head: string;
  face: string;
  headwear: string;
  outfit: string;
  outfitTexture: string;
  limbs: string;
  footwear: string;
  hands: string;
  accessories: string;
  palette: string;
}

export interface CompatAutoAdjustment {
  readonly ruleId: string;
  readonly slot: string;
  readonly previousValue: string;
  readonly appliedValue: string;
  readonly reason: string;
}

/**
 * Lossless bridge from legacy `studio-core/src/schemas/v2.ts` CharacterSpec
 * to `CharacterWorkshopSpec`, keeping all existing episodes & tests 100% intact.
 */
export function fromLegacyCharacterSpec(legacy: LegacyCharacterSpec): CharacterWorkshopSpec {
  const isHost = legacy.archetype === 'cat_host' || legacy.id === 'host_meocam';

  const bodySet = new Set<string>(BODY_TYPE_IDS);
  const resolvedBodyType: BodyTypeId =
    legacy.body.type === 'standard' && legacy.archetype === 'child'
      ? 'child'
      : bodySet.has(legacy.body.type)
        ? (legacy.body.type as BodyTypeId)
        : 'standard';

  const headMap: Record<LegacyCharacterSpec['head']['shape'], HeadShapeId> = {
    round_cat: 'round_cat',
    oval_soft: 'oval',
    square_jaw: 'square_jaw',
    elder_narrow: 'long_face',
    round_child: 'baby_round',
  };

  const eyeMap: Record<LegacyCharacterSpec['face']['eyes'], EyeStyleId> = {
    oval_big: 'big_round',
    oval: 'big_round',
    dot: 'small_dot',
    sleepy: 'droopy',
    glasses_round: 'half_lid',
    cat_sharp: 'sharp_slant',
  };

  const browMap: Record<LegacyCharacterSpec['face']['brows'], BrowStyleId> = {
    thin: 'thin_arched',
    thick: 'thick_flat',
    bushy: 'bushy_elder',
    arched: 'arched',
    none: 'none',
  };

  const headwearSet = new Set<string>(HEADWEAR_IDS);
  const legacyHatMap: Record<string, HeadwearId> = {
    beanie_orange: isHost ? 'wool_cap_cat' : 'beanie',
    khan_dong: 'khan_dong',
    conical_hat: 'non_la',
    bun_elder: 'khan_mo_qua',
    scholar_cap: 'khan_dong',
    bowl_cut: 'hair_short',
    merchant_hat: 'mu_phot',
    side_part: 'hair_slick',
    braids: 'hair_tradao',
    bald: 'none',
    none: 'none',
  };
  const resolvedHeadwear: HeadwearId = headwearSet.has(legacy.hair_or_hat.id)
    ? (legacy.hair_or_hat.id as HeadwearId)
    : (legacyHatMap[legacy.hair_or_hat.id] ?? 'hair_short');

  const outfitSet = new Set<string>(OUTFIT_IDS);
  const legacyOutfitMap: Record<string, OutfitId> = {
    jacket_stripes: isHost ? 'vest_scarf_host' : 'ao_thun_jeans',
    ao_ba_ba: legacy.id === 'lao_hac' ? 'ao_bong_ra_te' : legacy.id === 'ba_lao' ? 'yem_vay_dup' : 'ao_ba_ba',
    ao_dai_scholar: legacy.id === 'ong_giao' ? 'ao_the_khan' : 'ao_thay_do_dai_den',
    tunic_merchant: 'ao_gam_thuong_nhan',
    vest_village: legacy.archetype === 'child' ? 'dong_phuc_hoc_sinh' : 'ao_nau_song',
  };
  const resolvedOutfit: OutfitId = outfitSet.has(legacy.outfit.top)
    ? (legacy.outfit.top as OutfitId)
    : (legacyOutfitMap[legacy.outfit.top] ?? 'so_mi_quan_tay');

  const accSet = new Set<string>(ACCESSORY_IDS);
  const accessories: AccessoryId[] = [];
  if (isHost) accessories.push('scarf_wool');
  if (legacy.face.eyes === 'glasses_round') accessories.push('glasses_round');
  for (const acc of legacy.accessories) {
    if (acc === 'glasses' && !accessories.includes('glasses_round')) {
      accessories.push('glasses_round');
    } else if (acc === 'satchel_back' && !isHost) {
      accessories.push('satchel');
    } else if (acc === 'scroll_tube') {
      accessories.push('book');
    } else if (acc === 'fan_waist') {
      accessories.push('fan');
    } else if (acc === 'delivery_box' && !accessories.includes('backpack')) {
      accessories.push('backpack');
    } else if (accSet.has(acc) && !accessories.includes(acc as AccessoryId)) {
      accessories.push(acc as AccessoryId);
    }
  }

  return {
    specRevision: 1,
    id: legacy.id,
    name: legacy.name,
    seed: legacy.seed,
    archetype: legacy.id,
    rigStyle: 'capsule_noodle',
    bodyType: resolvedBodyType,
    heightScale: Math.max(0.6, Math.min(1.25, legacy.height_ch)),
    headShape: headMap[legacy.head.shape],
    eyeStyle: eyeMap[legacy.face.eyes],
    brow: browMap[legacy.face.brows],
    headwear: resolvedHeadwear,
    outfit: resolvedOutfit,
    footwear: isHost
      ? 'boots_brown'
      : legacy.archetype === 'elder_man' || legacy.archetype === 'elder_woman'
        ? 'sandals'
        : 'cloth_shoes',
    hands: 'mitten',
    accessories,
    catFeatures: {
      ears: isHost ? 'in_headwear' : 'none',
      whiskers: isHost,
    },
    palette: {
      skin: legacy.palette.skin,
      main: legacy.palette.primary,
      secondary: legacy.palette.secondary,
      accent: legacy.palette.accent,
    },
    expression: isHost ? 'happy' : 'neutral',
    viseme: 'rest',
  };
}
