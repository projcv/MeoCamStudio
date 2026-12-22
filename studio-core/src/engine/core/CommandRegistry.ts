import { ALL_ACTIONS, ALL_MOODS, type ActionType, type MoodType } from '../../tokens/tokens';
import { ALL_EXPRESSIONS, type ExpressionId } from '../../tokens/face';
import { InteractionVerbSchema, type InteractionVerb } from '../../schemas/v2';
import type { z } from 'zod';
import {
  CrowdActionSchema,
  LightingPresetSchema,
  ScriptObjectInteractionSchema,
  ShotFramingSchema,
  WeatherTypeSchema,
  type CrowdAction,
  type LightingPreset,
  type ShotFraming,
  type WeatherType,
} from '../../schemas/index';

type ScriptObjectInteraction = z.infer<typeof ScriptObjectInteractionSchema>;

export type SupportStatus = 'SUPPORTED' | 'PARTIALLY_SUPPORTED' | 'PROPOSED' | 'UNSUPPORTED';

export interface CapabilityEntry<T extends string = string> {
  readonly id: T;
  readonly status: SupportStatus;
  readonly notes?: string;
}

export const ALL_INTERACTION_VERBS: readonly InteractionVerb[] = InteractionVerbSchema.options;
export const ALL_OBJECT_INTERACTIONS: readonly ScriptObjectInteraction[] = ScriptObjectInteractionSchema.options;
export const ALL_WEATHER_TYPES: readonly WeatherType[] = WeatherTypeSchema.options;
export const ALL_LIGHTING_PRESETS: readonly LightingPreset[] = LightingPresetSchema.options;
export const ALL_SHOT_FRAMINGS: readonly ShotFraming[] = ShotFramingSchema.options;
export const ALL_CROWD_ACTIONS: readonly CrowdAction[] = CrowdActionSchema.options;

export const PROPOSED_PHASE2_SCENES = [] as const;

export interface ThemePackSpec {
  readonly id: string;
  readonly labelVi: string;
  readonly scenes: readonly string[];
  readonly moodHints: readonly MoodType[];
}

export const THEME_PACKS: readonly ThemePackSpec[] = [
  {
    id: 'daily_home',
    labelVi: 'Đời sống & Gia đình',
    scenes: ['kitchen_home', 'living_room_modern', 'bedroom_old', 'cafe_corner', 'tra_da_via_he', 'quan_pho_dem', 'tiem_tap_hoa_vn'],
    moodHints: ['warm', 'happy', 'neutral'],
  },
  {
    id: 'urban_transport',
    labelVi: 'Phố thị & Giao thông',
    scenes: ['city_street_day', 'endless_highway', 'night_street_neon', 'rooftop_skyline', 'train_station', 'alley_fog', 'market_edge'],
    moodHints: ['neutral', 'intense', 'mysterious', 'dramatic'],
  },
  {
    id: 'work_study_care',
    labelVi: 'Công sở, Thể thao & Khoa học',
    scenes: ['modern_office', 'podcast_studio', 'classroom_vn', 'workshop_garage', 'hospital_clinic', 'gym_boxing_ring', 'cyber_lab_sci_fi'],
    moodHints: ['neutral', 'warm', 'dramatic', 'witty'],
  },
  {
    id: 'nature_adventure',
    labelVi: 'Thiên nhiên & Phiêu lưu',
    scenes: ['park_garden', 'forest_clearing', 'mountain_pass', 'riverside_dock'],
    moodHints: ['warm', 'happy', 'mysterious', 'intense'],
  },
  {
    id: 'heritage_rural',
    labelVi: 'Làng quê, Võ đường & Cổ điển',
    scenes: ['village_yard', 'rice_field_farm', 'ben_do_que', 'old_study', 'temple_courtyard', 'martial_arts_dojo', 'ancient_palace', 'corridor_night'],
    moodHints: ['warm', 'sad', 'mysterious', 'neutral'],
  },
  {
    id: 'war_historical',
    labelVi: 'Chiến tranh & Lịch sử',
    scenes: ['war_battlefield'],
    moodHints: ['dramatic', 'scared', 'sad'],
  },
  {
    id: 'prehistoric_ocean',
    labelVi: 'Tiền sử & Đại dương',
    scenes: ['prehistoric_valley', 'tropical_island', 'underwater_reef'],
    moodHints: ['dramatic', 'intense', 'mysterious', 'happy'],
  },
] as const;

export const CAMERA_PARAM_KEYS = [
  'cam_target',
  'cam_duration',
  'cam_shake',
  'dolly',
  'pan',
  'tilt',
  'track',
  'dutch_angle',
  'close_up',
  'two_shot',
  'framing',
  'slow',
  'dynamic',
] as const;

export const WEATHER_PARAM_KEYS = [
  'intensity',
  'wind',
  'wind_dir',
  'fog',
  'cloud',
  'rain_density',
  'fog_density',
  'snow_intensity',
  'duration',
  'hold',
] as const;
export const LIGHTING_PARAM_KEYS = [
  'preset',
  'intensity',
  'temp',
  'color',
  'direction',
  'fill',
  'rim',
  'enabled',
  'duration',
] as const;
export const CROWD_PARAM_KEYS = [
  'extras_action',
  'extras_act',
  'extras_target',
  'extras_delay',
  'extras_stagger',
  'extras_intensity',
  'extras_formation',
] as const;

/**
 * Verbs that physically require a prop to already be held (or pass an explicit prop arg)
 * or require a target object/actor.
 */
export const VERB_REQUIREMENTS: Partial<
  Record<
    InteractionVerb,
    {
      requiresProp?: boolean;
      requiresTarget?: boolean;
      targetHint?: 'prop' | 'mark' | 'actor' | 'animal' | 'vehicle' | 'door' | 'seat' | 'any';
    }
  >
> = {
  walk_to: { requiresTarget: true, targetHint: 'mark' },
  run_to: { requiresTarget: true, targetHint: 'mark' },
  turn_to: { requiresTarget: false, targetHint: 'any' },
  pick_up: { requiresTarget: true, targetHint: 'prop' },
  put_down: { requiresProp: true, targetHint: 'prop' },
  drink: { requiresProp: false, targetHint: 'prop' },
  eat: { requiresProp: false, targetHint: 'prop' },
  hand_over: { requiresProp: false, targetHint: 'prop' },
  throw: { requiresProp: false, targetHint: 'prop' },
  open_door: { requiresTarget: false, targetHint: 'door' },
  pet: { requiresTarget: false, targetHint: 'animal' },
  feed: { requiresTarget: false, targetHint: 'animal' },
  ride_on: { requiresTarget: false, targetHint: 'vehicle' },
  drive: { requiresTarget: false, targetHint: 'vehicle' },
  push: { requiresTarget: false, targetHint: 'any' },
  pull: { requiresTarget: false, targetHint: 'any' },
};

/**
 * Mood -> incompatible actions (used for soft MOOD_ACTION_MISMATCH warnings unless explicit expression= override is given).
 */
export const MOOD_ACTION_CONFLICTS: Partial<Record<MoodType, readonly ActionType[]>> = {
  sad: ['laugh', 'laugh_bounce', 'dance', 'celebrate'],
  angry: ['laugh', 'laugh_bounce', 'hug', 'dance', 'celebrate'],
  scared: ['laugh', 'laugh_bounce', 'dance', 'celebrate'],
  happy: ['cry'],
  witty: ['cry'],
  warm: ['cry'],
  mysterious: ['laugh', 'laugh_bounce', 'dance', 'celebrate'],
};

/**
 * Central engine capability registry for parser validation, runtime guards, and docs generation.
 */
export const COMMAND_REGISTRY = {
  version: '3.1.0-phase2',
  actions: Object.fromEntries(
    ALL_ACTIONS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<ActionType, CapabilityEntry<ActionType>>,
  verbs: Object.fromEntries(
    ALL_INTERACTION_VERBS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
        notes:
          id === 'throw' || id === 'catch'
            ? 'ThrowPhysics3D deterministic ballistic parabola, damped floor/table bounce, tumble spin, and atomic partner catch'
            : undefined,
      },
    ])
  ) as Record<InteractionVerb, CapabilityEntry<InteractionVerb>>,
  objectInteractions: Object.fromEntries(
    ALL_OBJECT_INTERACTIONS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<ScriptObjectInteraction, CapabilityEntry<ScriptObjectInteraction>>,
  moods: Object.fromEntries(
    ALL_MOODS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<MoodType, CapabilityEntry<MoodType>>,
  expressions: Object.fromEntries(
    ALL_EXPRESSIONS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<ExpressionId, CapabilityEntry<ExpressionId>>,
  weatherTypes: Object.fromEntries(
    ALL_WEATHER_TYPES.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<WeatherType, CapabilityEntry<WeatherType>>,
  lightingPresets: Object.fromEntries(
    ALL_LIGHTING_PRESETS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<LightingPreset, CapabilityEntry<LightingPreset>>,
  crowdActions: Object.fromEntries(
    ALL_CROWD_ACTIONS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<CrowdAction, CapabilityEntry<CrowdAction>>,
  shotFramings: Object.fromEntries(
    ALL_SHOT_FRAMINGS.map((id) => [
      id,
      {
        id,
        status: 'SUPPORTED' as SupportStatus,
      },
    ])
  ) as Record<ShotFraming, CapabilityEntry<ShotFraming>>,
  proposedScenes: {} as Record<string, CapabilityEntry>,
  themePacks: THEME_PACKS,
} as const;

export function isSupportedAction(value: string): value is ActionType {
  return value in COMMAND_REGISTRY.actions;
}

export function isSupportedVerb(value: string): value is InteractionVerb {
  return value in COMMAND_REGISTRY.verbs;
}

export function isSupportedObjectInteraction(value: string): value is ScriptObjectInteraction {
  return value in COMMAND_REGISTRY.objectInteractions;
}

export function isSupportedMood(value: string): value is MoodType {
  return value in COMMAND_REGISTRY.moods;
}

export function isSupportedExpression(value: string): value is ExpressionId {
  return value in COMMAND_REGISTRY.expressions;
}

export function isSupportedWeatherType(value: string): value is WeatherType {
  return value in COMMAND_REGISTRY.weatherTypes;
}

export function isSupportedLightingPreset(value: string): value is LightingPreset {
  return value in COMMAND_REGISTRY.lightingPresets;
}

export function isSupportedCrowdAction(value: string): value is CrowdAction {
  return value in COMMAND_REGISTRY.crowdActions;
}

export function isSupportedShotFraming(value: string): value is ShotFraming {
  return value in COMMAND_REGISTRY.shotFramings;
}
