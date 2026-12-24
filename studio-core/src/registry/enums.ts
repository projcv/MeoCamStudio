/**
 * STUDIO 3D — CORE PURE ENUM REGISTRIES (LEAF SSOT, ZERO IMPORTS)
 *
 * Leaf module imported by Zod schemas, design tokens, 3D Engine controllers,
 * Script Parser/Linter, and Skill Documentation Exporter.
 * Never add runtime imports to this file to keep the dependency graph acyclic.
 */

export const CANONICAL_LIGHTING_PRESETS = [
  'daylight',
  'sunset',
  'sunrise',
  'night',
  'moonlight',
  'warm_indoor',
  'cold_indoor',
  'dramatic',
  'cinematic',
  'stage',
  'neon',
  'storm_dark',
] as const;

export type CanonicalLightingPreset = (typeof CANONICAL_LIGHTING_PRESETS)[number];

/**
 * Alias map for `@lighting` presets.
 * `cool_indoor` is supported and mapped canonically to `cold_indoor`.
 */
export const LIGHTING_PRESET_ALIASES = {
  cool_indoor: 'cold_indoor',
} as const satisfies Record<string, CanonicalLightingPreset>;

export type LightingPresetAlias = keyof typeof LIGHTING_PRESET_ALIASES;

/**
 * Full accepted `@lighting` preset token list (10 standard + neon + storm_dark + cool_indoor alias).
 */
export const LIGHTING_PRESETS = [
  'daylight',
  'sunset',
  'sunrise',
  'night',
  'moonlight',
  'warm_indoor',
  'cold_indoor',
  'cool_indoor',
  'dramatic',
  'cinematic',
  'stage',
  'neon',
  'storm_dark',
] as const;

export type LightingPresetId = (typeof LIGHTING_PRESETS)[number];

export function resolveLightingPreset(raw: string): CanonicalLightingPreset | null {
  const normalized = raw.trim().toLowerCase();
  const aliased = (LIGHTING_PRESET_ALIASES as Record<string, CanonicalLightingPreset>)[normalized];
  if (aliased) return aliased;
  if ((CANONICAL_LIGHTING_PRESETS as readonly string[]).includes(normalized)) {
    return normalized as CanonicalLightingPreset;
  }
  return null;
}

export const WEATHER_PRESETS = [
  'clear',
  'cloudy',
  'sunny_rays',
  'drizzle',
  'rain',
  'storm',
  'fog',
  'snow',
  'blizzard',
  'wind',
  'autumn_leaves',
  'cherry_blossom',
  'fireflies',
  'sandstorm',
  'ash_embers',
] as const;

export type WeatherPresetId = (typeof WEATHER_PRESETS)[number];

export const MOOD_IDS = [
  'dramatic',
  'intense',
  'sad',
  'witty',
  'neutral',
  'happy',
  'scared',
  'angry',
  'warm',
  'mysterious',
  'surprised',
] as const;

export const EXPRESSION_IDS = [
  'neutral',
  'happy',
  'laugh',
  'sad',
  'crying',
  'angry',
  'surprised',
  'shocked',
  'scared',
  'thinking',
  'smug',
  'suspicious',
  'embarrassed',
  'confused',
  'suffering',
  'confident',
  'proud',
  'tired',
  'sleepy',
  'dizzy',
  'love',
  // Universal exaggerated explainer expressions (3 expressions -> 24 total)
  'angry_fire',
  'target_lock',
  'cool_shades',
] as const;

export const RIG_STYLE_IDS = ['puppet_2d5', 'capsule_noodle'] as const;
export type RigStyleId = (typeof RIG_STYLE_IDS)[number];

/** Maps legacy `capsule_noodle` to `puppet_2d5` with an explicit warning (P7-5). */
export function resolveRigStyle(raw: string): { style: 'puppet_2d5'; warning?: string } {
  const norm = raw.trim().toLowerCase();
  if (norm === 'capsule_noodle') {
    return {
      style: 'puppet_2d5',
      warning: 'rig_style="capsule_noodle" is deprecated; mapped explicitly to "puppet_2d5".',
    };
  }
  return { style: 'puppet_2d5' };
}

export const PARTICLE_FX_3D_IDS = [
  'dust_cloud',
  'leaf_burst',
  'debris_shockwave',
  'smoke_plume',
  'cash_rain',
  'rain_streaks',
] as const;
export type ParticleFx3dId = (typeof PARTICLE_FX_3D_IDS)[number];

export const CAMERA_INTENT_IDS = [
  'establishing_wide',
  'readable_action',
  'reaction',
  'insert',
  'reveal_pullback',
  'orbit',
  'ots',
  'low_angle',
  'high_angle',
] as const;

export const SHOT_FRAMING_IDS = [
  'extreme_close_up',
  'close_up',
  'medium_close_up',
  'medium_shot',
  'full_body',
  'two_shot',
  'group_shot',
  'wide_shot',
] as const;

export const CAMERA_MODE_IDS = ['standard', 'interior', 'pov', 'macro'] as const;
export type CameraModeId = (typeof CAMERA_MODE_IDS)[number];

export const CROWD_ACTION_IDS = [
  'idle',
  'walk',
  'run',
  'clap',
  'cheer',
  'raise_hand',
  'look_at',
  'react',
  'panic',
  'flee',
  'gather',
  'chat',
  'march',
  'sit',
  'wave',
  'bow',
  'dance',
  'celebrate',
  'clean_up',
] as const;

export const SCENE_TRANSITION_IDS = ['cut', 'fade', 'wipe', 'dissolve'] as const;

export const ACTION_IDS = [
  'idle',
  'talk',
  'walk',
  'push_cart',
  'eat',
  'shock_jump',
  'wave',
  'laugh_bounce',
  'point',
  'cry',
  'dizzy',
  'neutral',
  'hold',
  'carry',
  'run',
  'jump',
  'crouch',
  'crawl',
  'walk_back',
  'kneel',
  'lie_down',
  'bow',
  'stand',
  'sit',
  'stand_up',
  'nod',
  'clap',
  'hug',
  'laugh',
  'dance',
  'celebrate',
  'shrug',
  'push',
  'pull',
  'throw',
  'catch',
  'sweep',
  'dig',
  'cut',
  'write',
  'photograph',
  'play',
  // Phase 2 Interactive, Social, Martial & Muscular Actions (12 actions)
  'shake_hand',
  'high_five',
  'salute',
  'arms_crossed',
  'thinking_chin',
  'pray_namaste',
  'flex_muscles',
  'boxing_punch',
  'martial_stance',
  'kick_strike',
  'check_phone',
  'stretch_yawn',
] as const;

export const ACT_VERBS = [
  'walk_to',
  'look_at',
  'pick_up',
  'put_down',
  'hold',
  'carry',
  'open_door',
  'sit',
  'stand_up',
  'point_at',
  'hand_over',
  'read',
  'drink',
  'run_to',
  'turn_to',
  'kneel',
  'lie_down',
  'bow',
  'stand',
  'crouch',
  'jump',
  'wave',
  'nod',
  'clap',
  'hug',
  'shake_hand',
  'high_five',
  'pet',
  'feed',
  'ride_on',
  'drive',
  'dismount',
  'push',
  'pull',
  'throw',
  'catch',
  'receive',
  'eat',
  'play',
  'write',
  'sweep',
  'dig',
  'cut',
  'photograph',
  // Universal cinematic physical interaction verbs (6 verbs)
  'roll',
  'inspect',
  'strike',
  'hide_behind',
  'peek',
  'fall_over',
  // Universal mechanical, vehicle & sub-part interaction verbs (4 verbs)
  'steer',
  'buckle',
  'operate',
  'pull_cord',
  // Universal anchor-driven prop & physical storytelling verbs (6 verbs -> 60 total)
  'plant',
  'climb',
  'hammer',
  'chop',
  'lounge',
  'toss_items',
] as const;

export const FX_IDS = [
  'dust_puff',
  'smoke_curl',
  'impact_star',
  'speed_lines',
  'sweat_drop',
  'anger_vein',
  'heart',
  'question',
  'exclaim',
  'sparkle',
  'zzz',
  'dizzy_stars',
  'tear_stream',
  'lightbulb',
  'music_note',
  'broken_heart',
  'gloom_cloud',
] as const;

export const DIAGRAM_TYPES = [
  'bar',
  'line',
  'pie',
  'compare',
  'flow',
  'stat',
  'orbit',
  'ledger',
  'gauge',
  'timeline',
] as const;

export type DiagramTypeId = (typeof DIAGRAM_TYPES)[number];

export const DIAGRAM_POSITIONS = ['top_right', 'top_left', 'top'] as const;

export type DiagramPositionId = (typeof DIAGRAM_POSITIONS)[number];

export const DIAGRAM_NUMBER_FORMATS = [
  'auto',
  'exact',
  'compact',
  'vnd',
  'usd',
  'percent',
] as const;

export type DiagramNumberFormatId = (typeof DIAGRAM_NUMBER_FORMATS)[number];

export const ORBIT_DIAGRAM_PRESETS = [
  'earth_moon_tide',
  'axis_tilt',
  'eclipse',
  'greenhouse',
  'supply_demand',
  'tsunami_wave',
  'compound_interest',
  'inflation_erosion',
  'earthquake_fault',
  'volcano_eruption',
  'water_cycle',
  'lightning_storm',
  'blood_circulation',
  'dopamine_loop',
  'aerodynamics_lift',
] as const;

export type OrbitDiagramPresetId = (typeof ORBIT_DIAGRAM_PRESETS)[number];

