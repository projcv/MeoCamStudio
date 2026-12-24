/**
 * 2.5D Puppet Stage Interaction Verbs Bridge (P3-4)
 * Preserves exact pick-up, put-down, hand-over, walk-to, sit, ride, throw, and prop-anchor
 * timings from studio-core/src/engine/interaction/verbs.ts across all 60 ACT_VERBS,
 * and maps InteractionFrameState cleanly onto 2D Puppet Pose2D + frontHand layer + prop anchor.
 * MUST NOT import React or use non-deterministic APIs.
 */

import * as THREE from 'three';
import { ACT_VERBS } from '../../studio-core/src/registry/enums';
import type { InteractionVerb } from '../../studio-core/src/schemas/v2';
import {
  evaluateInteractionSequence,
  parseActChain,
  type InteractionEvalContext,
  type InteractionFrameState,
} from '../../studio-core/src/engine/interaction/verbs';
import type { Pose2D, PuppetSpec, View } from '../puppet/types';
import { evaluateActionPose, type ActionId } from '../puppet/anim/actionTable';
import { getScaledBodyMetrics } from '../puppet/tokens';
import { getElbowBendDir, solveTwoBoneIK2D } from '../puppet/anim/ik2d';

export type StageVerbId = (typeof ACT_VERBS)[number];
export const ALL_STAGE_VERBS: readonly StageVerbId[] = ACT_VERBS;

/** Maps every single one of the 60 ACT_VERBS to a primary puppet action fallback. */
export const VERB_TO_ACTION: Readonly<Record<StageVerbId, ActionId>> = {
  walk_to: 'walk',
  look_at: 'idle',
  pick_up: 'hold',
  put_down: 'hold',
  hold: 'hold',
  carry: 'carry',
  open_door: 'push',
  sit: 'sit',
  stand_up: 'stand_up',
  point_at: 'point',
  hand_over: 'hold',
  read: 'hold',
  drink: 'eat',
  run_to: 'run',
  turn_to: 'idle',
  kneel: 'kneel',
  lie_down: 'lie_down',
  bow: 'bow',
  stand: 'stand',
  crouch: 'crouch',
  jump: 'jump',
  wave: 'wave',
  nod: 'nod',
  clap: 'clap',
  hug: 'hug',
  shake_hand: 'shake_hand',
  high_five: 'high_five',
  pet: 'wave',
  feed: 'hold',
  ride_on: 'sit',
  drive: 'sit',
  dismount: 'stand_up',
  push: 'push',
  pull: 'pull',
  throw: 'throw',
  catch: 'catch',
  receive: 'catch',
  eat: 'eat',
  play: 'play',
  write: 'write',
  sweep: 'sweep',
  dig: 'dig',
  cut: 'cut',
  photograph: 'photograph',
  roll: 'throw',
  inspect: 'thinking_chin',
  strike: 'boxing_punch',
  hide_behind: 'crouch',
  peek: 'crouch',
  fall_over: 'lie_down',
  steer: 'hold',
  buckle: 'hold',
  operate: 'push',
  pull_cord: 'pull',
  plant: 'dig',
  climb: 'jump',
  hammer: 'cut',
  chop: 'cut',
  lounge: 'sit',
  toss_items: 'throw',
};

export interface StageVerbEvaluation {
  readonly interaction: InteractionFrameState;
  readonly resolvedAction: ActionId;
  readonly pose: Pose2D;
  /** Whether the actor's lower body should be clipped cleanly at the vehicle/mount seat plane (P7-4) */
  readonly seatPlaneClipY: number | null;
  /** Semantic prop hand attachment point in puppet local metres (when holding a prop) */
  readonly heldPropLocalAnchor: { readonly x: number; readonly y: number; readonly z: number } | null;
}

/**
 * Evaluates a shot's @act verb chain at exact frame/time and produces BOTH:
 * 1. Exact world choreography (actorPosition, actorYaw, holdingPropId, scenePropHiddenId,
 *    placedPropOverride, partnerState, thrownPropWorldPos, doorOpenAngleRad)
 * 2. Matched 2D Puppet Pose2D with 2-bone arm IK reaching toward prop targets and
 *    frontHand = 'R' active whenever holding/reaching for a 3D prop.
 */
export function evaluateStageVerbs(
  ctx: InteractionEvalContext,
  spec: PuppetSpec,
  view: View,
  tSec: number,
  baseAction: string = 'idle'
): StageVerbEvaluation {
  const interaction = evaluateInteractionSequence(ctx);
  const verb = interaction.activeVerb as StageVerbId | null;

  // Choose expressive puppet action from live interaction state
  let resolvedAction: ActionId = (baseAction in VERB_TO_ACTION ? VERB_TO_ACTION[baseAction as StageVerbId] : baseAction) as ActionId;
  if (interaction.walkWeight > 0.25) {
    resolvedAction = verb === 'run_to' ? 'run' : 'walk';
  } else if (interaction.sitBlend > 0.35 || interaction.rideBlend > 0.35) {
    resolvedAction = 'sit';
  } else if (interaction.kneelBlend > 0.35) {
    resolvedAction = 'kneel';
  } else if (interaction.lieBlend > 0.35) {
    resolvedAction = 'lie_down';
  } else if (interaction.crouchBlend > 0.35) {
    resolvedAction = 'crouch';
  } else if (verb && verb in VERB_TO_ACTION) {
    resolvedAction = VERB_TO_ACTION[verb];
  }

  const holdingProp = Boolean(interaction.holdingPropId);
  const handShapeR =
    interaction.rightArmIK?.handPose === 'point'
      ? 'point'
      : interaction.rightArmIK?.handPose === 'open'
        ? 'open'
        : holdingProp
          ? 'grip_handle'
          : undefined;
  const handShapeL =
    interaction.leftArmIK?.handPose === 'open'
      ? 'open'
      : interaction.leftArmIK?.handPose === 'grip_handle'
        ? 'grip_handle'
        : undefined;

  let pose = evaluateActionPose(resolvedAction, spec, view, tSec, {
    handShapeR,
    handShapeL,
    frontHand: holdingProp || verb === 'pick_up' || verb === 'put_down' || verb === 'hand_over' ? 'R' : null,
  });

  // Project live 3D prop target onto 2D puppet arm IK when reaching/picking up/putting down/drinking
  if (interaction.propWorldPos && (verb === 'pick_up' || verb === 'put_down' || verb === 'hand_over' || verb === 'drink' || holdingProp)) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const invWorldScale = 1 / Math.max(0.2, ctx.actorWorldScale ?? 1.2);
    const localDy = (interaction.propWorldPos.y - interaction.actorPosition.y) * invWorldScale;
    const dxWorld = interaction.propWorldPos.x - interaction.actorPosition.x;
    const dzWorld = interaction.propWorldPos.z - interaction.actorPosition.z;
    const horizDist = Math.hypot(dxWorld, dzWorld) * invWorldScale;

    const targetX =
      pose.joints.shoulderR.x +
      Math.max(0.08, Math.min(m.upperArmM + m.lowerArmM, horizDist * (view === 'front' ? 0.55 : 0.92)));
    const targetY = Math.max(0.25, Math.min(pose.joints.head.y + 0.1, localDy));

    const solvedR = solveTwoBoneIK2D(
      pose.joints.shoulderR,
      { x: targetX, y: targetY },
      m.upperArmM,
      m.lowerArmM,
      getElbowBendDir('R', view)
    );

    pose = {
      ...pose,
      joints: {
        ...pose.joints,
        elbowR: solvedR.mid,
        handR: solvedR.end,
      },
      frontHand: 'R',
      headTilt: pose.headTilt + THREE.MathUtils.clamp(interaction.headTiltZ, -0.3, 0.3),
    };
  }

  // Seat-plane clipping height for mounted ride_on / drive verbs (§8 P7-4)
  const isMounted = (verb === 'ride_on' || verb === 'drive' || interaction.rideBlend > 0.35) && interaction.mountedObjectId !== null;
  const seatPlaneClipY = isMounted
    ? (interaction.seatHeightWorldY ?? interaction.actorPosition.y + 0.55)
    : null;

  const heldPropLocalAnchor = holdingProp
    ? { x: pose.joints.handR.x, y: pose.joints.handR.y + pose.rootLift, z: 0.015 }
    : null;

  return {
    interaction,
    resolvedAction,
    pose,
    seatPlaneClipY,
    heldPropLocalAnchor,
  };
}

export { parseActChain, evaluateInteractionSequence };
export type { InteractionEvalContext, InteractionFrameState, InteractionVerb };
