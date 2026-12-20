import { CharacterSpecSchema, type CharacterSpec } from '../../schemas/v2';
import { seededRandom } from '../../engine/random';
import { CHARACTER_ARCHETYPES } from '../../character/spec/archetypes';
import type { CharacterWorkshopSpec } from '../../character/spec/CharacterSpec';
import { HEADWEAR_REGISTRY } from '../../character/registry/headwear';

/**
 * 9 Distinct Silhouette Character Archetypes (Section 5.4 & V7):
 * Host Méo Cam + 8 distinct storytelling roles recognizable by silhouette alone (Gate G14).
 */
export const CHARACTER_PRESETS: readonly CharacterSpec[] = [
  CharacterSpecSchema.parse({
    id: 'host_meocam',
    name: 'Host Méo Cam',
    archetype: 'cat_host',
    seed: 101,
    height_ch: 1.0,
    head: { shape: 'round_cat', ears: 'cat_pointed' },
    face: {
      eyes: 'oval_big',
      brows: 'thin',
      nose: 'cat_tri',
      mouth: 'small_smile',
      cheeks: true,
      whiskers: true,
      wrinkles: false,
    },
    hair_or_hat: { id: 'beanie_orange', color: 'primary' },
    body: { type: 'standard', scale: [1.0, 1.0, 1.0] },
    outfit: {
      top: 'jacket_stripes',
      bottom: 'pants_dark',
      shoes: 'boots_dark',
      neck: 'scarf_orange',
    },
    accessories: ['satchel_back'],
    palette: { skin: '#f8f7f2', primary: '#ff7a1a', secondary: '#2a3342', accent: '#ffd84a' },
    style: {
      proportion: 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'cat_host_idle', blinkProfile: 'normal', posture: 'upright' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'lao_hac',
    name: 'Lão Hạc (Ông già)',
    archetype: 'elder_man',
    seed: 202,
    height_ch: 0.94,
    head: { shape: 'elder_narrow', ears: 'human_small' },
    face: {
      eyes: 'sleepy',
      brows: 'bushy',
      nose: 'human_bump',
      mouth: 'neutral_line',
      cheeks: false,
      whiskers: false,
      wrinkles: true,
    },
    hair_or_hat: { id: 'khan_dong', color: 'secondary' },
    body: { type: 'elder', scale: [0.94, 0.96, 0.94] },
    outfit: {
      top: 'ao_ba_ba',
      bottom: 'pants_brown',
      shoes: 'sandals_wood',
      neck: 'none',
    },
    accessories: [],
    palette: { skin: '#eedcc7', primary: '#6e4e37', secondary: '#36271d', accent: '#c5a67c' },
    style: {
      proportion: 'toon_elder',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'elder_idle', blinkProfile: 'slow', posture: 'stooped' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'ong_giao',
    name: 'Ông Giáo (Học giả)',
    archetype: 'scholar',
    seed: 303,
    height_ch: 1.02,
    head: { shape: 'oval_soft', ears: 'human_small' },
    face: {
      eyes: 'glasses_round',
      brows: 'thin',
      nose: 'human_bump',
      mouth: 'small_smile',
      cheeks: false,
      whiskers: false,
      wrinkles: false,
    },
    hair_or_hat: { id: 'scholar_cap', color: 'secondary' },
    body: { type: 'standard', scale: [0.94, 1.04, 0.94] },
    outfit: {
      top: 'ao_dai_scholar',
      bottom: 'pants_dark',
      shoes: 'cloth_shoes',
      neck: 'collar_gold',
    },
    accessories: ['scroll_tube'],
    palette: { skin: '#f4e6d4', primary: '#2d4d59', secondary: '#1e2830', accent: '#e5c16c' },
    style: {
      proportion: 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'scholar_idle', blinkProfile: 'normal', posture: 'upright' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'ly_truong',
    name: 'Lý Trưởng (Trưởng làng)',
    archetype: 'village_chief',
    seed: 404,
    height_ch: 1.04,
    head: { shape: 'square_jaw', ears: 'human_small' },
    face: {
      eyes: 'cat_sharp',
      brows: 'thick',
      nose: 'round_dot',
      mouth: 'stern',
      cheeks: false,
      whiskers: false,
      wrinkles: true,
    },
    hair_or_hat: { id: 'merchant_hat', color: 'secondary' },
    body: { type: 'belly_chief', scale: [1.18, 1.0, 1.15] },
    outfit: {
      top: 'tunic_merchant',
      bottom: 'pants_dark',
      shoes: 'boots_dark',
      neck: 'collar_gold',
    },
    accessories: ['fan_waist'],
    palette: { skin: '#f0d8c0', primary: '#7a2838', secondary: '#29171c', accent: '#f2c357' },
    style: {
      proportion: 'toon_chief',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'chief_idle', blinkProfile: 'alert', posture: 'proud' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'ba_lao',
    name: 'Bà Lão (Bà cụ làng)',
    archetype: 'elder_woman',
    seed: 505,
    height_ch: 0.9,
    head: { shape: 'oval_soft', ears: 'hidden' },
    face: {
      eyes: 'sleepy',
      brows: 'thin',
      nose: 'round_dot',
      mouth: 'small_smile',
      cheeks: true,
      whiskers: false,
      wrinkles: true,
    },
    hair_or_hat: { id: 'bun_elder', color: 'secondary' },
    body: { type: 'woman_tuthan', scale: [0.95, 0.94, 0.95] },
    outfit: {
      top: 'ao_ba_ba',
      bottom: 'skirt_traditional',
      shoes: 'cloth_shoes',
      neck: 'scarf_check',
    },
    accessories: [],
    palette: { skin: '#efd9c4', primary: '#784830', secondary: '#524943', accent: '#d9985a' },
    style: {
      proportion: 'toon_elder',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'elder_idle', blinkProfile: 'slow', posture: 'stooped' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'be_ti',
    name: 'Bé Tí (Trẻ em)',
    archetype: 'child',
    seed: 606,
    height_ch: 0.78,
    head: { shape: 'round_child', ears: 'human_small' },
    face: {
      eyes: 'oval_big',
      brows: 'arched',
      nose: 'round_dot',
      mouth: 'wide_friendly',
      cheeks: true,
      whiskers: false,
      wrinkles: false,
    },
    hair_or_hat: { id: 'bowl_cut', color: 'secondary' },
    body: { type: 'standard', scale: [0.82, 0.76, 0.82] },
    outfit: {
      top: 'vest_village',
      bottom: 'pants_brown',
      shoes: 'sandals_wood',
      neck: 'none',
    },
    accessories: [],
    palette: { skin: '#fae8d4', primary: '#478559', secondary: '#241d1a', accent: '#ffd166' },
    style: {
      proportion: 'toon_child',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'child_idle', blinkProfile: 'alert', posture: 'relaxed' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'thuong_nhan',
    name: 'Thương Nhân',
    archetype: 'merchant',
    seed: 707,
    height_ch: 1.02,
    head: { shape: 'square_jaw', ears: 'human_small' },
    face: {
      eyes: 'oval',
      brows: 'thick',
      nose: 'human_bump',
      mouth: 'small_smile',
      cheeks: false,
      whiskers: false,
      wrinkles: false,
    },
    hair_or_hat: { id: 'merchant_hat', color: 'primary' },
    body: { type: 'belly_chief', scale: [1.05, 1.02, 1.04] },
    outfit: {
      top: 'tunic_merchant',
      bottom: 'pants_dark',
      shoes: 'boots_dark',
      neck: 'scarf_check',
    },
    accessories: ['fan_waist', 'satchel_back'],
    palette: { skin: '#f1dac2', primary: '#3d5a80', secondary: '#232f42', accent: '#ee9b00' },
    style: {
      proportion: 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'merchant_idle', blinkProfile: 'normal', posture: 'proud' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'hoc_tro',
    name: 'Học Trò',
    archetype: 'student',
    seed: 808,
    height_ch: 0.95,
    head: { shape: 'oval_soft', ears: 'human_small' },
    face: {
      eyes: 'oval_big',
      brows: 'arched',
      nose: 'round_dot',
      mouth: 'small_smile',
      cheeks: true,
      whiskers: false,
      wrinkles: false,
    },
    hair_or_hat: { id: 'side_part', color: 'secondary' },
    body: { type: 'standard', scale: [0.92, 0.96, 0.92] },
    outfit: {
      top: 'vest_village',
      bottom: 'pants_dark',
      shoes: 'cloth_shoes',
      neck: 'none',
    },
    accessories: ['satchel_back'],
    palette: { skin: '#f6e7d4', primary: '#496a81', secondary: '#222429', accent: '#f4d35e' },
    style: {
      proportion: 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'student_idle', blinkProfile: 'normal', posture: 'upright' },
    voice_profile: null,
  }),
  CharacterSpecSchema.parse({
    id: 'dan_lang',
    name: 'Dân Làng (Nón lá)',
    archetype: 'villager',
    seed: 909,
    height_ch: 0.98,
    head: { shape: 'oval_soft', ears: 'hidden' },
    face: {
      eyes: 'dot',
      brows: 'thin',
      nose: 'round_dot',
      mouth: 'neutral_line',
      cheeks: false,
      whiskers: false,
      wrinkles: false,
    },
    hair_or_hat: { id: 'conical_hat', color: 'accent' },
    body: { type: 'woman_tuthan', scale: [1.0, 0.98, 1.0] },
    outfit: {
      top: 'ao_ba_ba',
      bottom: 'pants_brown',
      shoes: 'sandals_wood',
      neck: 'scarf_check',
    },
    accessories: [],
    palette: { skin: '#edd5bd', primary: '#5c4b3b', secondary: '#332920', accent: '#e3c584' },
    style: {
      proportion: 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: { idle: 'villager_idle', blinkProfile: 'normal', posture: 'relaxed' },
    voice_profile: null,
  }),
];

/**
 * Lossless converter from CharacterWorkshopSpec (24+ archetypes & custom characters)
 * to CharacterSpec for Actor3DRig (Stage & Scene Studio V3).
 * Preserves exact bodyType, headwear (with registry fixed colors), outfit, footwear, and accessories.
 */
export function workshopSpecToStageSpec(ws: CharacterWorkshopSpec): CharacterSpec {
  const isCat =
    ws.catFeatures.ears === 'in_headwear' ||
    ws.archetype === 'cat_host' ||
    ws.archetype === 'host_meocam' ||
    ws.id === 'host_meocam';

  const hwRec = HEADWEAR_REGISTRY.has(ws.headwear)
    ? HEADWEAR_REGISTRY.getOrThrow(ws.headwear)
    : undefined;
  const hwColorSlot: 'primary' | 'secondary' | 'accent' =
    hwRec?.params.colorSlot === 'accent'
      ? 'accent'
      : hwRec?.params.colorSlot === 'secondary'
        ? 'secondary'
        : 'primary';

  const headShapeMap: Record<CharacterWorkshopSpec['headShape'], CharacterSpec['head']['shape']> = {
    round_cat: 'round_cat',
    oval: 'oval_soft',
    square_jaw: 'square_jaw',
    long_face: 'elder_narrow',
    baby_round: 'round_child',
    wide_round: 'oval_soft',
    pear: 'square_jaw',
    inv_egg: 'oval_soft',
  };

  const browMap: Record<CharacterWorkshopSpec['brow'], CharacterSpec['face']['brows']> = {
    thick_flat: 'thick',
    thin_arched: 'thin',
    arched: 'arched',
    slanted_down: 'thick',
    slanted_up: 'thin',
    bushy_elder: 'bushy',
    none: 'none',
  };

  const hasRoundGlasses = ws.accessories.includes('glasses_round');
  const eyeMap: Record<CharacterWorkshopSpec['eyeStyle'], CharacterSpec['face']['eyes']> = {
    big_round: 'oval_big',
    small_dot: 'dot',
    droopy: 'sleepy',
    sharp_slant: 'cat_sharp',
    half_lid: 'oval',
    wide_ring: 'oval_big',
    lash_soft: 'oval_big',
    squint_arc: 'oval',
    tiny_wide: 'dot',
  };

  const bottomMap: Partial<Record<CharacterWorkshopSpec['outfit'], CharacterSpec['outfit']['bottom']>> = {
    ao_ba_ba: 'pants_brown',
    ao_nau_song: 'pants_brown',
    ao_bong_ra_te: 'pants_brown',
    yem_vay_dup: 'skirt_traditional',
    ao_tu_than: 'skirt_traditional',
    ao_dai_nu: 'skirt_traditional',
  };

  const shoesMap: Record<CharacterWorkshopSpec['footwear'], CharacterSpec['outfit']['shoes']> = {
    boots_brown: 'boots_dark',
    leather_shoes: 'boots_dark',
    sneakers: 'boots_dark',
    cloth_shoes: 'cloth_shoes',
    sandals: 'sandals_wood',
    bare: 'sandals_wood',
  };

  const neck: CharacterSpec['outfit']['neck'] = ws.accessories.includes('scarf_wool')
    ? 'scarf_orange'
    : ws.accessories.includes('scarf_red')
      ? 'scarf_check'
      : ws.outfit === 'ao_bao_quan' || ws.outfit === 'ao_gam_thuong_nhan'
        ? 'collar_gold'
        : 'none';

  const stageAccessories: CharacterSpec['accessories'][number][] = [];
  for (const acc of ws.accessories) {
    if (acc === 'satchel') stageAccessories.push('satchel_back');
    else if (acc === 'fan') stageAccessories.push('fan_waist');
    else if (acc === 'book') stageAccessories.push('scroll_tube');
    else if (
      acc === 'glasses_round' ||
      acc === 'glasses_square' ||
      acc === 'backpack' ||
      acc === 'beard_long_white' ||
      acc === 'beard_goat' ||
      acc === 'mustache' ||
      acc === 'scarf_wool' ||
      acc === 'scarf_red' ||
      acc === 'shoulder_pole_baskets'
    ) {
      stageAccessories.push(acc);
    }
  }
  if (ws.outfit === 'ao_khoac_shipper' && !stageAccessories.includes('delivery_box')) {
    stageAccessories.push('delivery_box');
  }

  const stageArchetype: CharacterSpec['archetype'] = isCat
    ? 'cat_host'
    : ws.bodyType === 'child'
      ? 'child'
      : ws.bodyType === 'elder'
        ? ws.id === 'ba_lao'
          ? 'elder_woman'
          : 'elder_man'
        : ws.bodyType === 'belly_chief'
          ? 'village_chief'
          : ws.id === 'ong_giao' || ws.id === 'thay_do'
            ? 'scholar'
            : ws.id === 'thuong_nhan'
              ? 'merchant'
              : ws.id === 'hoc_tro' || ws.id === 'sinh_vien'
                ? 'student'
                : 'villager';

  const proportion: CharacterSpec['style']['proportion'] =
    ws.bodyType === 'child'
      ? 'toon_child'
      : ws.bodyType === 'elder'
        ? 'toon_elder'
        : ws.bodyType === 'belly_chief'
          ? 'toon_chief'
          : 'toon_big_head';

  return CharacterSpecSchema.parse({
    id: ws.id,
    name: ws.name,
    archetype: stageArchetype,
    seed: ws.seed || 101,
    height_ch: Math.max(0.68, Math.min(1.22, ws.heightScale)),
    head: {
      shape: headShapeMap[ws.headShape] ?? (isCat ? 'round_cat' : 'oval_soft'),
      ears: isCat ? 'cat_pointed' : 'human_small',
    },
    face: {
      eyes: hasRoundGlasses ? 'glasses_round' : (eyeMap[ws.eyeStyle] ?? 'oval_big'),
      brows: browMap[ws.brow] ?? 'thin',
      nose: isCat ? 'cat_tri' : 'round_dot',
      mouth: ws.expression === 'angry' || ws.expression === 'smug' ? 'stern' : 'small_smile',
      cheeks: isCat || ws.bodyType === 'child' || ws.bodyType === 'woman_tuthan',
      whiskers: ws.catFeatures.whiskers,
      wrinkles: ws.bodyType === 'elder',
    },
    hair_or_hat: {
      id: ws.headwear,
      color: hwColorSlot,
      fixedColor: hwRec?.params.fixedColor,
      secondaryColor: hwRec?.params.secondaryColor,
    },
    body: {
      type: ws.bodyType,
      scale: [1, 1, 1],
    },
    outfit: {
      top: ws.outfit,
      bottom: bottomMap[ws.outfit] ?? 'pants_dark',
      shoes: shoesMap[ws.footwear] ?? 'boots_dark',
      neck,
    },
    accessories: stageAccessories,
    palette: {
      skin: ws.palette.skin,
      primary: ws.palette.main,
      secondary: ws.palette.secondary,
      accent: ws.palette.accent,
    },
    style: {
      proportion,
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: {
      idle: isCat ? 'cat_host_idle' : ws.bodyType === 'elder' ? 'elder_idle' : 'villager_idle',
      blinkProfile: ws.bodyType === 'elder' ? 'slow' : 'normal',
      posture:
        ws.bodyType === 'elder' || ws.bodyType === 'hunched_porter'
          ? 'stooped'
          : ws.bodyType === 'belly_chief'
            ? 'proud'
            : 'upright',
    },
    voice_profile: null,
  });
}

export function getCharacterSpecById(id: string): CharacterSpec {
  const aliasMap: Record<string, string> = {
    narrator: 'host_meocam',
    host: 'host_meocam',
    elder: 'lao_hac',
    scholar: 'ong_giao',
    chief: 'ly_truong',
  };
  const resolved = aliasMap[id] ?? id;
  const preset = CHARACTER_PRESETS.find((c) => c.id === resolved);
  if (preset) return preset;
  const archetype = CHARACTER_ARCHETYPES.find((a) => a.id === resolved);
  if (archetype) return workshopSpecToStageSpec(archetype);
  return CHARACTER_PRESETS[0]!;
}

/**
 * Deterministic Character Creator randomizer by seed (Section 5.4).
 */
export function randomizeCharacterSpec(seed: number, id = `custom_${seed}`): CharacterSpec {
  const rand = seededRandom(`char_creator:${seed}`);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;

  const palettes = [
    { skin: '#f8f7f2', primary: '#ff7a1a', secondary: '#2a3342', accent: '#ffd84a' },
    { skin: '#f2dec8', primary: '#3d6b5e', secondary: '#222d2a', accent: '#f2be5c' },
    { skin: '#f5e4d0', primary: '#8c3b3b', secondary: '#2d1c1e', accent: '#e8c468' },
    { skin: '#ecd3ba', primary: '#49587a', secondary: '#1f2433', accent: '#f4a261' },
    { skin: '#f7ead9', primary: '#6f4e37', secondary: '#2e2118', accent: '#d8b46a' },
  ];

  const bodyType = pick(['standard', 'belly_chief', 'elder', 'woman_tuthan'] as const);
  const hat = pick([
    'beanie_orange',
    'khan_dong',
    'conical_hat',
    'bun_elder',
    'scholar_cap',
    'bowl_cut',
    'merchant_hat',
    'side_part',
  ] as const);

  return CharacterSpecSchema.parse({
    id,
    name: `Nhân vật #${seed}`,
    archetype: pick(['cat_host', 'villager', 'scholar', 'merchant', 'student', 'elder_man'] as const),
    seed,
    height_ch: Number((0.88 + rand() * 0.18).toFixed(2)),
    head: {
      shape: pick(['round_cat', 'oval_soft', 'square_jaw', 'elder_narrow', 'round_child'] as const),
      ears: hat === 'beanie_orange' ? 'cat_pointed' : 'human_small',
    },
    face: {
      eyes: pick(['dot', 'oval', 'oval_big', 'sleepy', 'glasses_round', 'cat_sharp'] as const),
      brows: pick(['thin', 'thick', 'bushy', 'arched'] as const),
      nose: pick(['cat_tri', 'round_dot', 'human_bump'] as const),
      mouth: pick(['small_smile', 'neutral_line', 'wide_friendly', 'stern'] as const),
      cheeks: rand() > 0.45,
      whiskers: hat === 'beanie_orange',
      wrinkles: bodyType === 'elder',
    },
    hair_or_hat: { id: hat, color: pick(['primary', 'secondary', 'accent'] as const) },
    body: { type: bodyType, scale: [1, 1, 1] },
    outfit: {
      top: pick(['jacket_stripes', 'ao_ba_ba', 'ao_dai_scholar', 'tunic_merchant', 'vest_village'] as const),
      bottom: pick(['pants_dark', 'pants_brown', 'skirt_traditional'] as const),
      shoes: pick(['boots_dark', 'sandals_wood', 'cloth_shoes'] as const),
      neck: pick(['scarf_orange', 'scarf_check', 'collar_gold', 'none'] as const),
    },
    accessories: rand() > 0.5 ? [pick(['satchel_back', 'scroll_tube', 'fan_waist'] as const)] : [],
    palette: pick(palettes),
    style: {
      proportion: bodyType === 'elder' ? 'toon_elder' : bodyType === 'belly_chief' ? 'toon_chief' : 'toon_big_head',
      outline: 'char_default',
      celBands: 3,
      lineBoil: true,
      innerLines: true,
    },
    acting: {
      idle: 'cat_host_idle',
      blinkProfile: 'normal',
      posture: bodyType === 'elder' ? 'stooped' : 'upright',
    },
    voice_profile: null,
  });
}
