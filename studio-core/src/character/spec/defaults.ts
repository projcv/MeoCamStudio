/**
 * CANONICAL DEFAULT CHARACTER SPEC (Section 4)
 * Used as the baseline for Option Effect Contract tests and new custom characters.
 */

import type { CharacterWorkshopSpec } from './CharacterSpec';

export const DEFAULT_CHARACTER_SPEC: CharacterWorkshopSpec = {
  specRevision: 1,
  id: 'default_standard',
  name: 'Nhân vật Chuẩn',
  seed: 20260101,
  archetype: 'dan_lang',
  roleNote: 'Cấu hình nền tiêu chuẩn cho kiểm định Option Effect',
  pack: 'storytelling',
  bodyType: 'standard',
  heightScale: 1.0,
  headShape: 'oval',
  eyeStyle: 'big_round',
  brow: 'thick_flat',
  headwear: 'hair_short',
  outfit: 'ao_ba_ba',
  footwear: 'cloth_shoes',
  hands: 'mitten',
  accessories: [],
  catFeatures: {
    ears: 'none',
    whiskers: false,
  },
  palette: {
    skin: '#f8f7f2',
    main: '#4a5568',
    secondary: '#2d3748',
    accent: '#d97706',
  },
  expression: 'neutral',
  viseme: 'rest',
};

export const HOST_DEFAULT_SPEC: CharacterWorkshopSpec = {
  specRevision: 1,
  id: 'host_meocam',
  name: 'Host Méo Cam',
  seed: 20260101,
  archetype: 'host_meocam',
  roleNote: 'Host kể chuyện chính của kênh Méo Cam',
  pack: 'storytelling',
  bodyType: 'standard',
  heightScale: 1.0,
  headShape: 'round_cat',
  eyeStyle: 'big_round',
  brow: 'thick_flat',
  headwear: 'wool_cap_cat',
  outfit: 'vest_scarf_host',
  footwear: 'boots_brown',
  hands: 'mitten',
  accessories: ['scarf_wool'],
  catFeatures: {
    ears: 'in_headwear',
    whiskers: true,
  },
  palette: {
    skin: '#f8f7f2',
    main: '#2d3748',
    secondary: '#1e293b',
    accent: '#f97316',
  },
  expression: 'happy',
  viseme: 'rest',
};
