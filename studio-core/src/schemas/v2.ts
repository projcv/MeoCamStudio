import { z } from 'zod';
import { ACT_VERBS, FX_IDS } from '../registry/enums';

export const Vec3TupleSchema = z.tuple([z.number(), z.number(), z.number()]);

export const CharacterSpecSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  archetype: z.enum([
    'cat_host',
    'child',
    'elder_man',
    'elder_woman',
    'village_chief',
    'merchant',
    'student',
    'scholar',
    'villager',
  ]),
  seed: z.number().int(),
  height_ch: z.number().min(0.6).max(1.25).default(1.0),
  head: z.object({
    shape: z.enum(['round_cat', 'oval_soft', 'square_jaw', 'elder_narrow', 'round_child']),
    ears: z.enum(['cat_pointed', 'human_small', 'hidden']),
  }),
  face: z.object({
    eyes: z.enum(['dot', 'oval', 'oval_big', 'sleepy', 'glasses_round', 'cat_sharp']),
    brows: z.enum(['thin', 'thick', 'bushy', 'arched', 'none']),
    nose: z.enum(['cat_tri', 'round_dot', 'human_bump', 'none']),
    mouth: z.enum(['small_smile', 'neutral_line', 'wide_friendly', 'stern']),
    cheeks: z.boolean().default(false),
    whiskers: z.boolean().default(false),
    wrinkles: z.boolean().default(false),
  }),
  hair_or_hat: z.object({
    id: z.enum([
      // Legacy 10 IDs (preserved verbatim)
      'beanie_orange',
      'khan_dong',
      'conical_hat',
      'bun_elder',
      'scholar_cap',
      'bowl_cut',
      'merchant_hat',
      'side_part',
      'braids',
      'none',
      // Canonical 24+ Workshop Headwear & Hair IDs + explicit bald
      'wool_cap_cat',
      'beanie',
      'non_la',
      'non_cut',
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
      'bald',
    ]),
    color: z.enum(['primary', 'secondary', 'accent']),
    fixedColor: z.string().optional(),
    secondaryColor: z.string().optional(),
  }),
  body: z.object({
    type: z.enum([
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
    ]),
    scale: Vec3TupleSchema.default([1, 1, 1]),
  }),
  outfit: z.object({
    top: z.enum([
      // Legacy 5 IDs (preserved verbatim)
      'jacket_stripes',
      'ao_ba_ba',
      'ao_dai_scholar',
      'tunic_merchant',
      'vest_village',
      // Canonical 31 Workshop Outfit IDs
      'vest_scarf_host',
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
    ]),
    bottom: z.enum(['pants_dark', 'pants_brown', 'skirt_traditional']),
    shoes: z.enum(['boots_dark', 'sandals_wood', 'cloth_shoes']),
    neck: z.enum(['scarf_orange', 'scarf_check', 'collar_gold', 'none']),
  }),
  accessories: z
    .array(
      z.enum([
        'satchel_back',
        'glasses',
        'glasses_round',
        'glasses_square',
        'fan_waist',
        'scroll_tube',
        'backpack',
        'delivery_box',
        'beard_long_white',
        'beard_goat',
        'mustache',
        'scarf_wool',
        'scarf_red',
        'shoulder_pole_baskets',
        'none',
      ])
    )
    .default([]),
  palette: z.object({
    skin: z.string(),
    primary: z.string(),
    secondary: z.string(),
    accent: z.string(),
  }),
  style: z.object({
    proportion: z.enum(['toon_big_head', 'toon_child', 'toon_elder', 'toon_chief']).default('toon_big_head'),
    outline: z.enum(['char_default', 'hero_ink']).default('char_default'),
    celBands: z.number().int().min(2).max(4).default(3),
    lineBoil: z.boolean().default(true),
    innerLines: z.boolean().default(true),
  }),
  acting: z.object({
    idle: z.string().default('cat_host_idle'),
    blinkProfile: z.enum(['normal', 'slow', 'alert']).default('normal'),
    posture: z.enum(['upright', 'stooped', 'proud', 'relaxed']).default('upright'),
  }),
  voice_profile: z.string().nullable().default(null),
});

export const AssetAnchorSchema = z.object({
  pos: Vec3TupleSchema,
  rot: Vec3TupleSchema.default([0, 0, 0]),
  hand_pose: z.enum(['open', 'relaxed', 'grip_small', 'grip_handle', 'point']).optional(),
});

export const AssetSidecarSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  category: z.enum(['prop', 'furniture', 'decor', 'architecture', 'nature']),
  real_size_m: Vec3TupleSchema,
  readability_scale: z.number().min(1.0).max(1.25).default(1.0),
  tags: z.array(z.string()).default([]),
  anchors: z.record(z.string(), AssetAnchorSchema),
  interact: z.array(z.string()).default([]),
  budget: z.object({
    tris: z.number().int().positive(),
  }),
  license: z.literal('CC0-1.0'),
  source_url: z.string().min(1),
});

export const SceneOpeningSchema = z.object({
  kind: z.enum(['window', 'door']),
  wall: z.enum(['left', 'right', 'back']),
  pos_m: z.number(),
  size_m: z.tuple([z.number().positive(), z.number().positive()]),
  sill_m: z.number().min(0).default(0),
});

export const SceneCameraSlotSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  position: Vec3TupleSchema,
  target: Vec3TupleSchema,
  fov: z.number().min(22).max(65),
  shot_size: z.enum(['wide', 'medium', 'close']).default('medium'),
});

export const SceneSpecSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['interior_room', 'exterior_street', 'exterior_open']),
  pack: z.string().min(1),
  seed: z.number().int().default(101),
  shell: z.object({
    size_m: Vec3TupleSchema,
    floor_material: z.enum([
      'wood_planks_dark',
      'wood_planks_warm',
      'brick_courtyard',
      'dirt_road',
      'grass_meadow',
    ]),
    wall_material: z.enum(['wallpaper_stripe_faded', 'plaster_warm', 'wood_panel']),
    wainscot: z.boolean().default(true),
    baseboard: z.boolean().default(true),
    crown: z.boolean().default(true),
    rug: z
      .object({
        pos_m: z.tuple([z.number(), z.number()]),
        size_m: z.tuple([z.number().positive(), z.number().positive()]),
      })
      .optional(),
    openings: z.array(SceneOpeningSchema).default([]),
  }),
  zones: z.object({
    focal_pos_m: Vec3TupleSchema,
    stage_marks: z.record(z.string(), Vec3TupleSchema),
  }),
  dressing: z.object({
    must_have: z.array(z.string()).min(1),
    semantic: z.array(z.string()).default([]),
    decor_count: z.tuple([z.number().int().min(0), z.number().int().min(1)]),
    decor_pool: z.array(z.string()).default([]),
    foreground_occluders: z.array(z.string()).default([]),
  }),
  lighting: z.object({
    default_time: z.enum(['day', 'dusk', 'night']),
    key_dir: Vec3TupleSchema,
    has_practical_lamp: z.boolean().default(true),
    window_light_pool: z.boolean().default(true),
  }),
  atmosphere: z.object({
    dust_motes: z.number().int().min(0).max(120).default(36),
    vignette: z.number().min(0).max(0.6).default(0.24),
  }),
  camera_slots: z.array(SceneCameraSlotSchema).min(3),
});

export const InteractionVerbSchema = z.enum(ACT_VERBS);

export const InteractionStepSchema = z.object({
  verb: InteractionVerbSchema,
  args: z.array(z.string()).default([]),
  start_frame: z.number().int().min(0).optional(),
  end_frame: z.number().int().positive().optional(),
});

export const Fx2dTypeSchema = z.enum(FX_IDS);

export type CharacterSpec = z.infer<typeof CharacterSpecSchema>;
export type AssetSidecar = z.infer<typeof AssetSidecarSchema>;
export type SceneSpec = z.infer<typeof SceneSpecSchema>;
export type InteractionVerb = z.infer<typeof InteractionVerbSchema>;
export type InteractionStep = z.infer<typeof InteractionStepSchema>;
export type Fx2dType = z.infer<typeof Fx2dTypeSchema>;
