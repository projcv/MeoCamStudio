/**
 * GĐ2 — DECLARATIVE INTERACTION REGISTRY & EXTENSIBLE PLUGIN HOOK (Section 2.4 + 2.11)
 *
 * Single source of truth for ALL 77 canonical interaction verbs in `ACT_VERBS`
 * (plus runtime-registered plugin verbs via `registerInteraction`).
 *
 * Key invariants enforced:
 *  - Natural physics-based walk/run speeds strictly decoupled from dialogue line duration (R27).
 *  - Explicit target-requirement metadata so missing targets fail loudly (R28).
 *  - Explicit preconditions, postconditions, and occupied body channels.
 */

import type { ACT_VERBS } from '../registry/enums';
import type { BodyChannel, PostureState } from './postureStateMachine';

export type CanonicalActVerb = (typeof ACT_VERBS)[number];

export type InteractionCategory =
  | 'locomotion'
  | 'posture'
  | 'prop_acquire'
  | 'prop_consume'
  | 'prop_place'
  | 'social'
  | 'device'
  | 'sleep_cover'
  | 'gesture';

export type TargetRequirement =
  | 'none'
  | 'optional'
  | 'seat'
  | 'bed'
  | 'surface'
  | 'prop'
  | 'actor'
  | 'location';

export interface InteractionDefinition {
  readonly verb: string;
  readonly category: InteractionCategory;
  readonly requiresTarget: TargetRequirement;
  readonly channels: readonly BodyChannel[];
  /** Natural timing bounds in seconds (independent of dialogue line duration!) */
  readonly durationSec: {
    readonly min: number;
    readonly default: number;
    readonly max: number;
  };
  /** Natural locomotion speed bounds in meters/second (walk/run/locomotion verbs) */
  readonly speedMps?: {
    readonly min: number;
    readonly natural: number;
    readonly max: number;
  };
  /** Optional posture required before executing (compiler auto-inserts transition!) */
  readonly requiredPrePosture?: PostureState;
  /** Resulting posture after verb completes */
  readonly resultingPosture?: PostureState;
  /** Whether verb releases an occupied seat/bed slot */
  readonly releasesSlot?: boolean;
  /** Optional eyelid state after verb completes */
  readonly setsEyesClosed?: boolean;
  /** Optional blanket coverage target [0..1] */
  readonly setsBlanketCoverage?: number;
  readonly description?: string;
}

const FULL_BODY: readonly BodyChannel[] = ['legs', 'torso', 'leftArm', 'rightArm'];
const LOWER_BODY: readonly BodyChannel[] = ['legs', 'torso'];
const UPPER_BOTH: readonly BodyChannel[] = ['torso', 'leftArm', 'rightArm'];
const RIGHT_HAND: readonly BodyChannel[] = ['rightArm'];
const HEAD_FACE: readonly BodyChannel[] = ['head', 'face'];

function makeDef(
  verb: CanonicalActVerb,
  category: InteractionCategory,
  requiresTarget: TargetRequirement,
  channels: readonly BodyChannel[],
  durationSec: { min: number; default: number; max: number },
  extra: Partial<Omit<InteractionDefinition, 'verb' | 'category' | 'requiresTarget' | 'channels' | 'durationSec'>> = {}
): InteractionDefinition {
  return {
    verb,
    category,
    requiresTarget,
    channels,
    durationSec,
    ...extra,
  };
}

/**
 * Built-in declarative registry covering ALL 77 canonical verbs in `ACT_VERBS`.
 */
const BUILTIN_INTERACTIONS: readonly InteractionDefinition[] = [
  // ─── Locomotion (R27: natural physics speed bounds, decoupled from line duration!) ───
  makeDef('walk_to', 'locomotion', 'location', LOWER_BODY, { min: 0.4, default: 1.6, max: 12.0 }, {
    speedMps: { min: 0.85, natural: 1.25, max: 1.85 },
    requiredPrePosture: 'standing',
    resultingPosture: 'standing',
    releasesSlot: true,
  }),
  makeDef('run_to', 'locomotion', 'location', FULL_BODY, { min: 0.3, default: 1.1, max: 10.0 }, {
    speedMps: { min: 2.0, natural: 2.8, max: 4.2 },
    requiredPrePosture: 'standing',
    resultingPosture: 'standing',
    releasesSlot: true,
  }),
  makeDef('turn_to', 'locomotion', 'optional', LOWER_BODY, { min: 0.25, default: 0.45, max: 1.0 }),
  makeDef('jump', 'locomotion', 'none', FULL_BODY, { min: 0.45, default: 0.8, max: 1.4 }, {
    requiredPrePosture: 'standing',
    resultingPosture: 'standing',
  }),
  makeDef('climb', 'locomotion', 'optional', FULL_BODY, { min: 0.8, default: 1.4, max: 3.0 }),
  makeDef('hide_behind', 'locomotion', 'optional', FULL_BODY, { min: 0.6, default: 1.1, max: 2.0 }, {
    resultingPosture: 'crouching',
  }),
  makeDef('peek', 'gesture', 'optional', HEAD_FACE, { min: 0.5, default: 0.9, max: 1.8 }),

  // ─── Posture & Furniture (Seats, Beds, Climbing, Turning, Riding) ───
  makeDef('sit', 'posture', 'seat', LOWER_BODY, { min: 0.55, default: 0.85, max: 1.6 }, {
    resultingPosture: 'seated_chair',
  }),
  makeDef('stand_up', 'posture', 'none', LOWER_BODY, { min: 0.55, default: 0.85, max: 1.6 }, {
    resultingPosture: 'standing',
    releasesSlot: true,
  }),
  makeDef('stand', 'posture', 'none', LOWER_BODY, { min: 0.45, default: 0.75, max: 1.4 }, {
    resultingPosture: 'standing',
    releasesSlot: true,
  }),
  makeDef('lie_down', 'posture', 'bed', FULL_BODY, { min: 1.2, default: 1.65, max: 2.6 }, {
    resultingPosture: 'lying_supine',
  }),
  makeDef('climb_onto', 'posture', 'bed', FULL_BODY, { min: 0.8, default: 1.2, max: 2.0 }, {
    resultingPosture: 'lying_supine',
  }),
  makeDef('get_off', 'posture', 'none', FULL_BODY, { min: 0.85, default: 1.3, max: 2.2 }, {
    resultingPosture: 'standing',
    releasesSlot: true,
    setsEyesClosed: false,
    setsBlanketCoverage: 0,
  }),
  makeDef('turn_over', 'posture', 'none', FULL_BODY, { min: 0.55, default: 0.85, max: 1.4 }, {
    resultingPosture: 'lying_side',
  }),
  makeDef('lounge', 'posture', 'seat', LOWER_BODY, { min: 0.65, default: 1.0, max: 1.8 }, {
    resultingPosture: 'seated_chair',
  }),
  makeDef('kneel', 'posture', 'none', LOWER_BODY, { min: 0.5, default: 0.75, max: 1.4 }, {
    resultingPosture: 'kneeling',
  }),
  makeDef('crouch', 'posture', 'none', LOWER_BODY, { min: 0.45, default: 0.65, max: 1.2 }, {
    resultingPosture: 'crouching',
  }),
  makeDef('lean_on', 'posture', 'optional', UPPER_BOTH, { min: 0.45, default: 0.7, max: 1.5 }, {
    resultingPosture: 'leaning',
  }),
  makeDef('bow', 'posture', 'optional', LOWER_BODY, { min: 0.7, default: 1.1, max: 2.0 }),
  makeDef('fall_over', 'posture', 'none', FULL_BODY, { min: 0.7, default: 1.2, max: 2.0 }, {
    resultingPosture: 'lying_supine',
  }),
  makeDef('ride_on', 'device', 'optional', FULL_BODY, { min: 0.8, default: 1.3, max: 2.4 }, {
    resultingPosture: 'riding',
  }),
  makeDef('drive', 'device', 'optional', FULL_BODY, { min: 1.0, default: 2.0, max: 8.0 }, {
    resultingPosture: 'riding',
  }),
  makeDef('dismount', 'posture', 'none', FULL_BODY, { min: 0.7, default: 1.05, max: 1.8 }, {
    resultingPosture: 'standing',
    releasesSlot: true,
  }),

  // ─── Sleep, Blanket & Eyelids (R20) ───
  makeDef('cover', 'sleep_cover', 'optional', UPPER_BOTH, { min: 0.7, default: 1.1, max: 1.8 }, {
    setsBlanketCoverage: 1,
  }),
  makeDef('uncover', 'sleep_cover', 'optional', UPPER_BOTH, { min: 0.6, default: 0.95, max: 1.6 }, {
    setsBlanketCoverage: 0,
  }),
  makeDef('close_eyes', 'sleep_cover', 'none', ['eyelids', 'face'], { min: 0.2, default: 0.35, max: 0.8 }, {
    setsEyesClosed: true,
  }),
  makeDef('open_eyes', 'sleep_cover', 'none', ['eyelids', 'face'], { min: 0.2, default: 0.35, max: 0.8 }, {
    setsEyesClosed: false,
  }),
  makeDef('sleep', 'sleep_cover', 'optional', ['eyelids', 'face', 'torso'], { min: 1.0, default: 2.0, max: 12.0 }, {
    setsEyesClosed: true,
  }),
  makeDef('wake_up', 'sleep_cover', 'none', ['eyelids', 'head', 'torso'], { min: 0.7, default: 1.1, max: 2.0 }, {
    setsEyesClosed: false,
  }),

  // ─── Prop Acquire / Hold / Place / Container / Wear ───
  makeDef('pick_up', 'prop_acquire', 'prop', RIGHT_HAND, { min: 0.5, default: 0.85, max: 1.6 }),
  makeDef('hold', 'prop_acquire', 'prop', RIGHT_HAND, { min: 0.3, default: 0.8, max: 6.0 }),
  makeDef('carry', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.5, default: 1.0, max: 6.0 }),
  makeDef('put_down', 'prop_place', 'optional', RIGHT_HAND, { min: 0.5, default: 0.85, max: 1.6 }),
  makeDef('throw', 'prop_place', 'optional', UPPER_BOTH, { min: 0.5, default: 0.85, max: 1.4 }),
  makeDef('toss_items', 'prop_place', 'optional', UPPER_BOTH, { min: 0.6, default: 1.1, max: 2.2 }),
  makeDef('roll', 'prop_place', 'optional', UPPER_BOTH, { min: 0.6, default: 1.1, max: 2.0 }),
  makeDef('catch', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.4, default: 0.75, max: 1.3 }),
  makeDef('receive', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.5, default: 0.95, max: 1.8 }),
  makeDef('inspect', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.8, default: 1.5, max: 3.0 }),
  makeDef('put_in', 'prop_place', 'optional', UPPER_BOTH, { min: 0.6, default: 1.0, max: 1.8 }),
  makeDef('take_out', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.6, default: 1.0, max: 1.8 }),
  makeDef('wear', 'prop_acquire', 'optional', UPPER_BOTH, { min: 0.7, default: 1.15, max: 2.0 }),
  makeDef('take_off', 'prop_place', 'optional', UPPER_BOTH, { min: 0.7, default: 1.15, max: 2.0 }),

  // ─── Consumables, Tools & Everyday Objects ───
  makeDef('drink', 'prop_consume', 'optional', RIGHT_HAND, { min: 0.8, default: 1.4, max: 2.6 }),
  makeDef('eat', 'prop_consume', 'optional', RIGHT_HAND, { min: 0.8, default: 1.4, max: 2.6 }),
  makeDef('read', 'prop_consume', 'optional', UPPER_BOTH, { min: 0.9, default: 1.8, max: 4.0 }),
  makeDef('write', 'prop_consume', 'optional', UPPER_BOTH, { min: 0.9, default: 1.8, max: 4.0 }),
  makeDef('play', 'device', 'optional', UPPER_BOTH, { min: 0.8, default: 1.5, max: 4.0 }),
  makeDef('sweep', 'prop_consume', 'optional', UPPER_BOTH, { min: 1.0, default: 1.8, max: 4.0 }),
  makeDef('dig', 'prop_consume', 'optional', FULL_BODY, { min: 0.9, default: 1.5, max: 3.0 }),
  makeDef('cut', 'prop_consume', 'optional', UPPER_BOTH, { min: 0.7, default: 1.2, max: 2.4 }),
  makeDef('photograph', 'device', 'optional', UPPER_BOTH, { min: 0.6, default: 1.0, max: 1.8 }),
  makeDef('plant', 'prop_consume', 'optional', FULL_BODY, { min: 0.9, default: 1.5, max: 3.0 }),
  makeDef('hammer', 'prop_consume', 'optional', RIGHT_HAND, { min: 0.6, default: 1.15, max: 2.4 }),
  makeDef('chop', 'prop_consume', 'optional', UPPER_BOTH, { min: 0.6, default: 1.2, max: 2.4 }),
  makeDef('strike', 'gesture', 'optional', UPPER_BOTH, { min: 0.45, default: 0.95, max: 1.8 }),

  // ─── Doors / Mechanical / Switches / Vehicles ───
  makeDef('open_door', 'device', 'optional', RIGHT_HAND, { min: 0.6, default: 1.0, max: 1.8 }),
  makeDef('open', 'device', 'optional', RIGHT_HAND, { min: 0.55, default: 0.95, max: 1.8 }),
  makeDef('close', 'device', 'optional', RIGHT_HAND, { min: 0.55, default: 0.95, max: 1.8 }),
  makeDef('switch', 'device', 'optional', RIGHT_HAND, { min: 0.35, default: 0.6, max: 1.2 }),
  makeDef('steer', 'device', 'optional', UPPER_BOTH, { min: 0.7, default: 1.2, max: 3.0 }),
  makeDef('buckle', 'device', 'optional', UPPER_BOTH, { min: 0.55, default: 0.95, max: 1.8 }),
  makeDef('operate', 'device', 'optional', UPPER_BOTH, { min: 0.7, default: 1.25, max: 3.0 }),
  makeDef('pull_cord', 'device', 'optional', RIGHT_HAND, { min: 0.5, default: 0.95, max: 1.8 }),

  // ─── Social & Interpersonal ───
  makeDef('hand_over', 'social', 'optional', UPPER_BOTH, { min: 0.8, default: 1.3, max: 2.2 }),
  makeDef('shake_hand', 'social', 'optional', RIGHT_HAND, { min: 0.8, default: 1.3, max: 2.2 }),
  makeDef('hug', 'social', 'optional', UPPER_BOTH, { min: 1.0, default: 1.6, max: 2.8 }),
  makeDef('high_five', 'social', 'optional', RIGHT_HAND, { min: 0.5, default: 0.9, max: 1.5 }),
  makeDef('pet', 'social', 'optional', RIGHT_HAND, { min: 0.8, default: 1.4, max: 2.6 }),
  makeDef('feed', 'social', 'optional', RIGHT_HAND, { min: 0.8, default: 1.4, max: 2.6 }),
  makeDef('push', 'social', 'optional', UPPER_BOTH, { min: 0.5, default: 0.85, max: 1.5 }),
  makeDef('pull', 'social', 'optional', UPPER_BOTH, { min: 0.6, default: 1.0, max: 1.8 }),

  // ─── Gestures & Expressions ───
  makeDef('wave', 'gesture', 'optional', RIGHT_HAND, { min: 0.6, default: 1.1, max: 2.2 }),
  makeDef('point_at', 'gesture', 'optional', RIGHT_HAND, { min: 0.5, default: 1.0, max: 2.0 }),
  makeDef('look_at', 'gesture', 'optional', HEAD_FACE, { min: 0.3, default: 0.7, max: 2.0 }),
  makeDef('nod', 'gesture', 'none', HEAD_FACE, { min: 0.4, default: 0.8, max: 1.5 }),
  makeDef('clap', 'gesture', 'none', UPPER_BOTH, { min: 0.6, default: 1.2, max: 2.4 }),
];

const VERB_ALIASES: Readonly<Record<string, string>> = {
  sit_on: 'sit',
  wave_at: 'wave',
  shake_hands: 'shake_hand',
  receive_from: 'receive',
  pet_animal: 'pet',
};

const registry = new Map<string, InteractionDefinition>(
  BUILTIN_INTERACTIONS.map((d) => [d.verb, d])
);

/**
 * Runtime plugin hook (Section 2.11): register a new declarative interaction verb
 * without modifying engine source files.
 */
export function registerInteraction(def: InteractionDefinition): void {
  registry.set(def.verb, def);
}

export function normalizeVerbName(verb: string): string {
  const trimmed = verb.trim();
  return VERB_ALIASES[trimmed] ?? trimmed;
}

export function getInteractionDefinition(verb: string): InteractionDefinition | null {
  const canonical = normalizeVerbName(verb);
  return registry.get(canonical) ?? registry.get(verb) ?? null;
}

export function listRegisteredInteractions(): readonly InteractionDefinition[] {
  return [...registry.values()];
}

/**
 * Computes natural travel duration in seconds for locomotion verbs (`walk_to`, `run_to`, etc.)
 * strictly decoupled from dialogue line duration (R27).
 * Guarantees velocity stays within `[minSpeed, maxSpeed]` (e.g., `[0.85, 1.85] m/s` for walking).
 */
export function computeNaturalTravelTiming(
  verb: string,
  distanceM: number,
  availableShotSec?: number
): {
  readonly travelDurationSec: number;
  readonly effectiveSpeedMps: number;
  readonly completedFraction: number;
} {
  const def = getInteractionDefinition(verb);
  const bounds = def?.speedMps ?? { min: 0.85, natural: 1.25, max: 1.85 };
  if (distanceM <= 0.02) {
    return { travelDurationSec: 0, effectiveSpeedMps: 0, completedFraction: 1 };
  }

  const naturalTime = distanceM / bounds.natural;
  if (availableShotSec === undefined || availableShotSec <= 0) {
    return {
      travelDurationSec: Number(naturalTime.toFixed(3)),
      effectiveSpeedMps: bounds.natural,
      completedFraction: 1,
    };
  }

  const desiredSpeed = distanceM / availableShotSec;

  // Within natural physical range [min, max] -> match exact budget smoothly
  if (desiredSpeed >= bounds.min && desiredSpeed <= bounds.max) {
    return {
      travelDurationSec: Number(availableShotSec.toFixed(3)),
      effectiveSpeedMps: Number(desiredSpeed.toFixed(3)),
      completedFraction: 1,
    };
  }

  // Long shot (desiredSpeed < min) -> walk at natural lower bound and arrive early, NEVER slow-mo crawl!
  if (desiredSpeed < bounds.min) {
    const dur = distanceM / bounds.min;
    return {
      travelDurationSec: Number(dur.toFixed(3)),
      effectiveSpeedMps: bounds.min,
      completedFraction: 1,
    };
  }

  // Short shot (desiredSpeed > max) -> brisk walk capped at `bounds.max`, NEVER sprint at >4 m/s!
  const coveredDist = bounds.max * availableShotSec;
  return {
    travelDurationSec: Number(availableShotSec.toFixed(3)),
    effectiveSpeedMps: bounds.max,
    completedFraction: Math.min(1, Number((coveredDist / distanceM).toFixed(4))),
  };
}
