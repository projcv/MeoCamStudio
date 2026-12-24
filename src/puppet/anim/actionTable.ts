/**
 * Exhaustive 54-Action Registry Table (P3-3)
 * Covers EVERY ActionId in studio-core/src/registry/enums.ts (`ACTION_IDS`).
 * Every action is explicitly marked as 'implemented', 'alias', or 'unsupported'
 * (zero silent fallbacks).
 * MUST NOT import React or use non-deterministic APIs.
 */

import { ACTION_IDS } from '../../../studio-core/src/registry/enums';
import type { Pose2D, PuppetSpec, View } from '../types';
import { CORE_ACTION_FNS, type ActionEvalOptions, type ActionPoseFn } from './actions';

export type ActionId = (typeof ACTION_IDS)[number];

export type ActionEntry =
  | { readonly status: 'implemented'; readonly fn: ActionPoseFn }
  | { readonly status: 'alias'; readonly target: keyof typeof CORE_ACTION_FNS }
  | { readonly status: 'unsupported'; readonly reason: string };

/**
 * Exhaustive table of all 54 canonical ACTION_IDS.
 */
export const ACTION_TABLE: Readonly<Record<ActionId, ActionEntry>> = {
  idle: { status: 'implemented', fn: CORE_ACTION_FNS.idle },
  talk: { status: 'implemented', fn: CORE_ACTION_FNS.talk },
  walk: { status: 'implemented', fn: CORE_ACTION_FNS.walk },
  push_cart: { status: 'alias', target: 'push' },
  eat: { status: 'implemented', fn: CORE_ACTION_FNS.eat },
  shock_jump: { status: 'implemented', fn: CORE_ACTION_FNS.shock_jump },
  wave: { status: 'implemented', fn: CORE_ACTION_FNS.wave },
  laugh_bounce: { status: 'implemented', fn: CORE_ACTION_FNS.laugh_bounce },
  point: { status: 'implemented', fn: CORE_ACTION_FNS.point },
  cry: { status: 'implemented', fn: CORE_ACTION_FNS.cry },
  dizzy: { status: 'implemented', fn: CORE_ACTION_FNS.dizzy },
  neutral: { status: 'alias', target: 'idle' },
  hold: { status: 'implemented', fn: CORE_ACTION_FNS.hold },
  carry: { status: 'implemented', fn: CORE_ACTION_FNS.carry },
  run: { status: 'implemented', fn: CORE_ACTION_FNS.run },
  jump: { status: 'implemented', fn: CORE_ACTION_FNS.jump },
  crouch: { status: 'implemented', fn: CORE_ACTION_FNS.crouch },
  crawl: { status: 'implemented', fn: CORE_ACTION_FNS.crawl },
  walk_back: { status: 'implemented', fn: CORE_ACTION_FNS.walk_back },
  kneel: { status: 'implemented', fn: CORE_ACTION_FNS.kneel },
  lie_down: { status: 'implemented', fn: CORE_ACTION_FNS.lie_down },
  bow: { status: 'implemented', fn: CORE_ACTION_FNS.bow },
  stand: { status: 'alias', target: 'idle' },
  sit: { status: 'implemented', fn: CORE_ACTION_FNS.sit },
  stand_up: { status: 'implemented', fn: CORE_ACTION_FNS.stand_up },
  nod: { status: 'implemented', fn: CORE_ACTION_FNS.nod },
  clap: { status: 'implemented', fn: CORE_ACTION_FNS.clap },
  hug: { status: 'alias', target: 'carry' },
  laugh: { status: 'alias', target: 'laugh_bounce' },
  dance: { status: 'implemented', fn: CORE_ACTION_FNS.dance },
  celebrate: { status: 'implemented', fn: CORE_ACTION_FNS.celebrate },
  shrug: { status: 'implemented', fn: CORE_ACTION_FNS.shrug },
  push: { status: 'implemented', fn: CORE_ACTION_FNS.push },
  pull: { status: 'implemented', fn: CORE_ACTION_FNS.pull },
  throw: { status: 'implemented', fn: CORE_ACTION_FNS.throw },
  catch: { status: 'implemented', fn: CORE_ACTION_FNS.catch },
  sweep: { status: 'alias', target: 'work_tool' },
  dig: { status: 'alias', target: 'work_tool' },
  cut: { status: 'alias', target: 'work_tool' },
  write: { status: 'alias', target: 'work_tool' },
  photograph: { status: 'alias', target: 'hold' },
  play: { status: 'alias', target: 'dance' },
  shake_hand: { status: 'implemented', fn: CORE_ACTION_FNS.shake_hand },
  high_five: { status: 'implemented', fn: CORE_ACTION_FNS.high_five },
  salute: { status: 'implemented', fn: CORE_ACTION_FNS.salute },
  arms_crossed: { status: 'implemented', fn: CORE_ACTION_FNS.arms_crossed },
  thinking_chin: { status: 'implemented', fn: CORE_ACTION_FNS.thinking_chin },
  pray_namaste: { status: 'implemented', fn: CORE_ACTION_FNS.pray_namaste },
  flex_muscles: { status: 'implemented', fn: CORE_ACTION_FNS.flex_muscles },
  boxing_punch: { status: 'implemented', fn: CORE_ACTION_FNS.boxing_punch },
  martial_stance: { status: 'implemented', fn: CORE_ACTION_FNS.martial_stance },
  kick_strike: { status: 'implemented', fn: CORE_ACTION_FNS.kick_strike },
  check_phone: { status: 'implemented', fn: CORE_ACTION_FNS.check_phone },
  stretch_yawn: { status: 'implemented', fn: CORE_ACTION_FNS.stretch_yawn },
};

/** Crowd-specific action aliases mapped cleanly onto core actions. */
export const CROWD_ACTION_ALIASES: Readonly<Record<string, ActionId>> = {
  chat: 'talk',
  cheer: 'celebrate',
  raise_hand: 'wave',
  look_at: 'idle',
  react: 'shock_jump',
  panic: 'shock_jump',
  flee: 'run',
  gather: 'walk',
  march: 'walk',
  clean_up: 'sweep',
};

export const ALL_ACTION_IDS: readonly ActionId[] = ACTION_IDS;

export const UNSUPPORTED_ACTIONS: readonly ActionId[] = ACTION_IDS.filter(
  (id) => ACTION_TABLE[id].status === 'unsupported'
);

/** Resolves an action or crowd action id to its pure pose evaluator; throws on unknown or unsupported. */
export function resolveActionFn(actionId: string, line?: number): ActionPoseFn {
  const trimmed = actionId.trim();
  const canonical = (CROWD_ACTION_ALIASES[trimmed] ?? trimmed) as ActionId;
  const entry = ACTION_TABLE[canonical];
  if (!entry) {
    throw new Error(
      `Unknown puppet action "${actionId}"${line !== undefined ? ` (line ${line})` : ''}`
    );
  }
  if (entry.status === 'unsupported') {
    throw new Error(
      `Unsupported puppet action "${actionId}": ${entry.reason}${line !== undefined ? ` (line ${line})` : ''}`
    );
  }
  return entry.status === 'implemented' ? entry.fn : CORE_ACTION_FNS[entry.target];
}

/** Evaluates a Pose2D for any supported ActionId at time t (seconds). */
export function evaluateActionPose(
  actionId: string,
  spec: PuppetSpec,
  view: View,
  t: number,
  opts?: ActionEvalOptions & { line?: number }
): Pose2D {
  const fn = resolveActionFn(actionId, opts?.line);
  return fn(spec, view, t, opts);
}
