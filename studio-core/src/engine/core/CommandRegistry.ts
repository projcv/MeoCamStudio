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

export const PROPOSED_PHASE2_SCENES = [
  'kitchen_home',
  'living_room',
  'hospital_room',
  'school_yard',
  'park_bench',
  'forest_path',
  'beach_sunset',
  'rooftop_night',
  'market_morning',
  'bus_stop',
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
] as const;

export const WEATHER_PARAM_KEYS = ['intensity', 'wind', 'fog', 'cloud'] as const;
export const LIGHTING_PARAM_KEYS = ['temp', 'intensity', 'duration', 'preset'] as const;
export const CROWD_PARAM_KEYS = [
  'extras_act',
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
  version: '3.0.0-phase1',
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
        status: id === 'throw' || id === 'catch' ? ('PARTIALLY_SUPPORTED' as SupportStatus) : ('SUPPORTED' as SupportStatus),
        notes:
          id === 'throw' || id === 'catch'
            ? 'Deterministic 3D ballistic parabola & hand transfer (no rigid-body collision mesh)'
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
  proposedScenes: Object.fromEntries(
    PROPOSED_PHASE2_SCENES.map((id) => [
      id,
      {
        id,
        status: 'PROPOSED' as SupportStatus,
        notes: 'Phase 2 roadmap — not yet built in 3D scene registry',
      },
    ])
  ) as Record<(typeof PROPOSED_PHASE2_SCENES)[number], CapabilityEntry>,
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
