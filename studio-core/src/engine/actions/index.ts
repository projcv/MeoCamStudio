import { ALL_ACTIONS, TOKENS, type ActionType } from '../../tokens/tokens';
import type { ActionFn, ActionParams, ActorPose } from './types';

function baseGroundedPose(action: ActionType): ActorPose {
  return {
    action,
    pelvisY: TOKENS.limb.legLength + TOKENS.limb.footHeight,
    bodyTiltX: 0,
    bodyTiltZ: 0,
    bodyYaw: 0,
    headNodX: 0,
    headTurnY: 0,
    headTiltZ: 0,
    leftShoulderRotX: 0.06,
    leftShoulderRotZ: 0.14,
    leftElbowBend: 0.16,
    rightShoulderRotX: 0.06,
    rightShoulderRotZ: -0.14,
    rightElbowBend: 0.16,
    leftHipRotX: 0,
    leftKneeBend: 0.04,
    rightHipRotX: 0,
    rightKneeBend: 0.04,
    leftFootY: 0,
    rightFootY: 0,
  };
}

export const idleAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.1);
  const pose = baseGroundedPose('idle');
  pose.pelvisY += breath * 0.014;
  pose.bodyTiltX = breath * 0.015;
  pose.headNodX = Math.sin(t * 1.4) * 0.03;
  pose.headTurnY = Math.sin(t * 0.75) * 0.08;
  pose.leftShoulderRotZ = 0.14 + breath * 0.025;
  pose.rightShoulderRotZ = -0.14 - breath * 0.025;
  return pose;
};

export const talkAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const cadence = Math.sin(t * 4.8);
  const accent = Math.cos(t * 2.6);
  const pose = baseGroundedPose('talk');
  pose.pelvisY += Math.abs(cadence) * 0.018;
  pose.bodyTiltX = 0.04 + cadence * 0.03;
  pose.bodyYaw = accent * 0.08;
  pose.headNodX = cadence * 0.09;
  pose.headTurnY = accent * 0.14;
  pose.leftShoulderRotX = -0.55 + cadence * 0.22;
  pose.leftShoulderRotZ = 0.24;
  pose.leftElbowBend = 0.85 + accent * 0.2;
  pose.rightShoulderRotX = params.hasProp ? -0.78 : -0.48 - cadence * 0.24;
  pose.rightShoulderRotZ = -0.22;
  pose.rightElbowBend = params.hasProp ? 1.05 : 0.75 - accent * 0.18;
  return pose;
};

export const walkAction: ActionFn = (frame, params) => {
  const speed = params.mood === 'sad' ? 3.2 : 5.4;
  const phase = (frame / params.fps) * speed;
  const stride = Math.sin(phase);
  const liftL = Math.max(0, Math.cos(phase));
  const liftR = Math.max(0, -Math.cos(phase));
  const pose = baseGroundedPose('walk');
  pose.pelvisY += Math.abs(Math.cos(phase)) * 0.042 - 0.015;
  pose.bodyTiltX = params.mood === 'sad' ? 0.14 : 0.07;
  pose.bodyYaw = stride * 0.09;
  pose.headNodX = params.mood === 'sad' ? 0.18 : 0.02;
  pose.leftHipRotX = stride * 0.48;
  pose.leftKneeBend = 0.08 + liftL * 0.42;
  pose.rightHipRotX = -stride * 0.48;
  pose.rightKneeBend = 0.08 + liftR * 0.42;
  pose.leftShoulderRotX = -stride * 0.42;
  pose.leftElbowBend = 0.35;
  pose.rightShoulderRotX = params.hasProp ? -0.82 : stride * 0.42;
  pose.rightElbowBend = params.hasProp ? 0.92 : 0.35;
  // Stance foot always stays at y=0, swing foot lifts cleanly
  pose.leftFootY = liftL > 0.15 ? liftL * 0.11 : 0;
  pose.rightFootY = liftR > 0.15 ? liftR * 0.11 : 0;
  if (pose.leftFootY > 0 && pose.rightFootY > 0) {
    pose.rightFootY = 0;
  }
  return pose;
};

export const pushCartAction: ActionFn = (frame, params) => {
  const phase = (frame / params.fps) * 4.2;
  const stride = Math.sin(phase);
  const pose = baseGroundedPose('push_cart');
  pose.bodyTiltX = 0.28 + Math.abs(stride) * 0.04;
  pose.pelvisY -= 0.045;
  pose.leftShoulderRotX = -1.18;
  pose.leftElbowBend = 0.25;
  pose.rightShoulderRotX = -1.18;
  pose.rightElbowBend = 0.25;
  pose.leftHipRotX = stride * 0.42;
  pose.rightHipRotX = -stride * 0.42;
  pose.leftKneeBend = 0.28 + Math.max(0, -stride) * 0.22;
  pose.rightKneeBend = 0.28 + Math.max(0, stride) * 0.22;
  pose.leftFootY = Math.max(0, Math.cos(phase)) > 0.4 ? 0.08 : 0;
  pose.rightFootY = pose.leftFootY > 0 ? 0 : Math.max(0, -Math.cos(phase)) > 0.4 ? 0.08 : 0;
  return pose;
};

export const eatAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const cycle = Math.sin(t * 3.8);
  const pose = baseGroundedPose('eat');
  pose.bodyTiltX = 0.06;
  pose.headNodX = 0.08 + Math.max(0, cycle) * 0.1;
  pose.leftShoulderRotX = -0.82;
  pose.leftElbowBend = 1.15;
  pose.rightShoulderRotX = -0.95 - Math.max(0, cycle) * 0.35;
  pose.rightElbowBend = 1.25 + Math.max(0, cycle) * 0.32;
  return pose;
};

export const shockJumpAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.1));
  const local = frame % cycleFrames;
  const u = local / cycleFrames;
  const pose = baseGroundedPose('shock_jump');

  if (u < 0.18) {
    // Anticipation squash (grounded)
    pose.pelvisY -= 0.09;
    pose.leftKneeBend = 0.45;
    pose.rightKneeBend = 0.45;
    pose.leftShoulderRotZ = 0.35;
    pose.rightShoulderRotZ = -0.35;
  } else if (u < 0.52) {
    // Jump arc
    const arc = Math.sin(((u - 0.18) / 0.34) * Math.PI);
    const lift = arc * 0.38;
    pose.pelvisY += lift;
    pose.leftFootY = lift;
    pose.rightFootY = lift;
    pose.allowAirborne = true;
    pose.bodyTiltX = -0.14 * arc;
    pose.leftShoulderRotX = -2.1 * arc;
    pose.rightShoulderRotX = -2.1 * arc;
    pose.leftShoulderRotZ = 0.65;
    pose.rightShoulderRotZ = -0.65;
    pose.leftKneeBend = 0.55 * arc;
    pose.rightKneeBend = 0.55 * arc;
    pose.headNodX = -0.18 * arc;
  } else {
    // Grounded recovery shake
    const settle = Math.exp(-(u - 0.52) * 8) * Math.sin((u - 0.52) * 32);
    pose.pelvisY += settle * 0.025;
    pose.leftShoulderRotX = -0.65;
    pose.rightShoulderRotX = -0.65;
    pose.leftElbowBend = 0.9;
    pose.rightElbowBend = 0.9;
    pose.headTiltZ = settle * 0.12;
  }
  return pose;
};

export const waveAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const wag = Math.sin(t * 7.5);
  const pose = baseGroundedPose('wave');
  pose.bodyTiltZ = -0.06;
  pose.headTiltZ = 0.09 + wag * 0.04;
  pose.rightShoulderRotX = -2.25;
  pose.rightShoulderRotZ = -0.45 + wag * 0.28;
  pose.rightElbowBend = 0.52 + wag * 0.18;
  pose.leftShoulderRotZ = 0.18;
  return pose;
};

export const laughBounceAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const bounce = Math.abs(Math.sin(t * 6.5));
  const pose = baseGroundedPose('laugh_bounce');
  pose.pelvisY += bounce * 0.06 - 0.03;
  pose.bodyTiltX = -0.08 - bounce * 0.08;
  pose.headNodX = -0.16 - bounce * 0.12;
  pose.leftKneeBend = 0.1 + (1 - bounce) * 0.16;
  pose.rightKneeBend = 0.1 + (1 - bounce) * 0.16;
  pose.leftShoulderRotX = -0.55;
  pose.leftElbowBend = 1.05;
  pose.rightShoulderRotX = -0.55;
  pose.rightElbowBend = 1.05;
  return pose;
};

export const pointAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const pulse = Math.sin(t * 4.0) * 0.06;
  const pose = baseGroundedPose('point');
  pose.bodyYaw = -0.22;
  pose.bodyTiltX = 0.05;
  pose.headTurnY = 0.2;
  pose.rightShoulderRotX = -1.48 + pulse;
  pose.rightShoulderRotZ = -0.12;
  pose.rightElbowBend = 0.08;
  pose.leftShoulderRotX = 0.14;
  pose.leftElbowBend = 0.45;
  return pose;
};

export const cryAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const sob = Math.sin(t * 5.2);
  const pose = baseGroundedPose('cry');
  pose.pelvisY -= 0.03 + Math.abs(sob) * 0.015;
  pose.bodyTiltX = 0.22 + sob * 0.035;
  pose.headNodX = 0.28 + sob * 0.05;
  pose.leftShoulderRotX = -1.25;
  pose.leftShoulderRotZ = -0.16;
  pose.leftElbowBend = 1.55;
  pose.rightShoulderRotX = -1.22;
  pose.rightShoulderRotZ = 0.16;
  pose.rightElbowBend = 1.52;
  pose.leftKneeBend = 0.14;
  pose.rightKneeBend = 0.14;
  return pose;
};

export const neutralAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const sway = Math.sin(t * 1.1) * 0.012;
  const pose = baseGroundedPose('neutral');
  pose.pelvisY += sway;
  pose.headTurnY = Math.sin(t * 0.6) * 0.04;
  return pose;
};

export const holdAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const gentle = Math.sin(t * 2.2) * 0.03;
  const pose = baseGroundedPose('hold');
  pose.bodyTiltX = 0.04;
  pose.headNodX = 0.06;
  pose.rightShoulderRotX = -1.02 + gentle;
  pose.rightShoulderRotZ = -0.08;
  pose.rightElbowBend = 0.92;
  pose.leftShoulderRotX = -0.25;
  pose.leftElbowBend = 0.5;
  return pose;
};

export const carryAction: ActionFn = (frame, params) => {
  const phase = (frame / params.fps) * 4.0;
  const stride = Math.sin(phase);
  const pose = baseGroundedPose('carry');
  pose.bodyTiltX = -0.06;
  pose.pelvisY += Math.abs(Math.cos(phase)) * 0.028 - 0.015;
  pose.leftShoulderRotX = -0.95;
  pose.leftShoulderRotZ = -0.15;
  pose.leftElbowBend = 1.12;
  pose.rightShoulderRotX = -0.95;
  pose.rightShoulderRotZ = 0.15;
  pose.rightElbowBend = 1.12;
  pose.leftHipRotX = stride * 0.34;
  pose.rightHipRotX = -stride * 0.34;
  pose.leftFootY = Math.max(0, Math.cos(phase)) > 0.35 ? 0.07 : 0;
  pose.rightFootY = pose.leftFootY > 0 ? 0 : Math.max(0, -Math.cos(phase)) > 0.35 ? 0.07 : 0;
  return pose;
};

export const ACTION_REGISTRY: Record<ActionType, ActionFn> = {
  idle: idleAction,
  talk: talkAction,
  walk: walkAction,
  push_cart: pushCartAction,
  eat: eatAction,
  shock_jump: shockJumpAction,
  wave: waveAction,
  laugh_bounce: laughBounceAction,
  point: pointAction,
  cry: cryAction,
  neutral: neutralAction,
  hold: holdAction,
  carry: carryAction,
};

export function evaluateActionPose(
  action: ActionType,
  frame: number,
  params: ActionParams
): ActorPose {
  const fn = ACTION_REGISTRY[action] ?? idleAction;
  return fn(frame, params);
}

export function getAllActionNames(): readonly ActionType[] {
  return ALL_ACTIONS;
}
