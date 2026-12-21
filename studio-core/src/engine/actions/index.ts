import { ALL_ACTIONS, TOKENS, type ActionType } from '../../tokens/tokens';
import {
  blendActorPoses,
  type ActionFn,
  type ActionMetadata,
  type ActionParams,
  type ActorPose,
} from './types';

function smooth01(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-4, b - a)));
  return t * t * (3 - 2 * t);
}

function baseGroundedPose(action: ActionType): ActorPose {
  return {
    action,
    pelvisY: TOKENS.limb.legLength + TOKENS.limb.footHeight,
    pelvisPitchX: 0,
    pelvisOffsetZ: 0,
    bodyTiltX: 0,
    bodyTiltZ: 0,
    bodyYaw: 0,
    headNodX: 0,
    headTurnY: 0,
    headTiltZ: 0,
    leftShoulderRotX: 0.06,
    leftShoulderRotZ: -0.18,
    leftElbowBend: 0.16,
    rightShoulderRotX: 0.06,
    rightShoulderRotZ: 0.18,
    rightElbowBend: 0.16,
    leftHipRotX: 0,
    leftHipRotZ: 0,
    leftKneeBend: 0.04,
    rightHipRotX: 0,
    rightHipRotZ: 0,
    rightKneeBend: 0.04,
    leftFootY: 0,
    rightFootY: 0,
  };
}

// ============================================================================
// LEGACY 13 ACTIONS (100% backward compatible)
// ============================================================================

export const idleAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.1);
  const pose = baseGroundedPose('idle');
  pose.pelvisY += breath * 0.014;
  pose.bodyTiltX = breath * 0.015;
  pose.headNodX = Math.sin(t * 1.4) * 0.03;
  pose.headTurnY = Math.sin(t * 0.75) * 0.08;
  pose.leftShoulderRotZ = -0.18 - breath * 0.025;
  pose.rightShoulderRotZ = 0.18 + breath * 0.025;
  return pose;
};

export const talkAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const cadence = Math.sin(t * 4.2);
  const cadence2 = Math.sin(t * 2.1 + 0.7);
  const accent = Math.cos(t * 2.1);
  const breath = Math.sin(t * 1.8);
  const pose = baseGroundedPose('talk');
  pose.pelvisY += Math.abs(cadence) * 0.012 + breath * 0.008;
  pose.bodyTiltX = 0.032 + cadence * 0.022;
  pose.bodyTiltZ = accent * 0.038;
  pose.bodyYaw = accent * 0.105;
  pose.headNodX = cadence * 0.075 + cadence2 * 0.025;
  pose.headTurnY = accent * 0.145;
  pose.headTiltZ = -accent * 0.055;
  pose.leftShoulderRotX = -0.46 + cadence * 0.22;
  pose.leftShoulderRotZ = -0.26 - accent * 0.06;
  pose.leftElbowBend = 0.86 + accent * 0.22;
  pose.rightShoulderRotX = params.hasProp ? -0.78 : -0.44 - cadence * 0.24;
  pose.rightShoulderRotZ = 0.24 + accent * 0.06;
  pose.rightElbowBend = params.hasProp ? 1.05 : 0.82 - accent * 0.20;
  pose.leftHandPose = cadence > 0.35 ? 'open' : 'relaxed';
  pose.rightHandPose = params.hasProp ? 'grip_handle' : cadence < -0.35 ? 'open' : 'relaxed';
  return pose;
};

export const walkAction: ActionFn = (frame, params) => {
  const speed = params.mood === 'sad' ? 3.3 : params.mood === 'scared' ? 6.2 : 5.1;
  const phase = (frame / params.fps) * speed;
  const stride = Math.sin(phase);
  const contact = Math.cos(phase);
  const liftL = Math.max(0, contact);
  const liftR = Math.max(0, -contact);
  const pose = baseGroundedPose('walk');
  // Smooth double-frequency vertical hip bob (highest at passing, lowest at contact)
  pose.pelvisY += Math.abs(contact) * 0.042 - 0.014;
  pose.bodyTiltX = params.mood === 'sad' ? 0.13 : 0.072;
  pose.bodyTiltZ = stride * 0.042;
  pose.bodyYaw = -stride * 0.125;
  pose.headNodX = params.mood === 'sad' ? 0.16 : 0.02 - Math.abs(contact) * 0.03;
  pose.headTurnY = stride * 0.065;
  pose.headTiltZ = -stride * 0.028;
  pose.leftHipRotX = stride * 0.50;
  pose.leftKneeBend = 0.06 + Math.pow(liftL, 0.85) * 0.52;
  pose.rightHipRotX = -stride * 0.50;
  pose.rightKneeBend = 0.06 + Math.pow(liftR, 0.85) * 0.52;
  pose.leftShoulderRotX = -stride * 0.48;
  pose.leftElbowBend = 0.24 + Math.max(0, -stride) * 0.38;
  pose.rightShoulderRotX = params.hasProp ? -0.82 : stride * 0.48;
  pose.rightElbowBend = params.hasProp ? 0.92 : 0.24 + Math.max(0, stride) * 0.38;
  pose.leftFootY = liftL > 0.12 ? liftL * 0.11 : 0;
  pose.rightFootY = liftR > 0.12 ? liftR * 0.11 : 0;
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
  const cycleFrames = Math.max(36, Math.round(params.fps * 2.4));
  const u = (frame % cycleFrames) / cycleFrames;
  const lift = smooth01(0.12, 0.38, u) * (1 - smooth01(0.66, 0.88, u));
  const sipTilt = smooth01(0.38, 0.48, u) * (1 - smooth01(0.58, 0.68, u));
  const pose = baseGroundedPose('eat');
  pose.bodyTiltX = 0.04 - sipTilt * 0.05;
  pose.bodyYaw = -0.10 * lift;
  pose.headNodX = 0.06 * (1 - lift) - sipTilt * 0.16;
  pose.leftShoulderRotX = -0.68;
  pose.leftShoulderRotZ = 0.16;
  pose.leftElbowBend = 1.05;
  pose.rightShoulderRotX = -0.86 - lift * 0.48;
  pose.rightShoulderRotZ = -0.10 + lift * 0.24;
  pose.rightElbowBend = 1.02 + lift * 0.46;
  return pose;
};

export const shockJumpAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.1));
  const local = frame % cycleFrames;
  const u = local / cycleFrames;
  const pose = baseGroundedPose('shock_jump');

  // Smooth ease-in-out anticipation crouch (0..0.18)
  const crouchIn = smooth01(0.0, 0.12, u) * (1 - smooth01(0.14, 0.21, u));
  // Smooth airborne arc (0.18..0.54)
  const airT = Math.max(0, Math.min(1, (u - 0.18) / 0.36));
  const arc = u >= 0.18 && u <= 0.54 ? Math.sin(airT * Math.PI) : 0;
  // Smooth landing squash/compression + damped recovery (0.54..1.0)
  const landComp = smooth01(0.52, 0.60, u) * (1 - smooth01(0.64, 0.84, u));
  const postT = Math.max(0, u - 0.54);
  const settle = u > 0.54 ? Math.exp(-postT * 7.5) * Math.sin(postT * 24) : 0;

  const lift = arc * 0.38;
  pose.pelvisY += lift - crouchIn * 0.085 - landComp * 0.075 + settle * 0.018;
  pose.leftFootY = lift;
  pose.rightFootY = lift;
  if (arc > 0.02) pose.allowAirborne = true;

  pose.bodyTiltX = crouchIn * 0.09 - arc * 0.14 + landComp * 0.08;
  pose.leftShoulderRotX = -2.05 * arc - smooth01(0.50, 0.64, u) * (1 - smooth01(0.84, 1.0, u)) * 0.65;
  pose.rightShoulderRotX = pose.leftShoulderRotX;
  pose.leftShoulderRotZ = -(0.18 + crouchIn * 0.22 + arc * 0.50 + landComp * 0.18);
  pose.rightShoulderRotZ = -pose.leftShoulderRotZ;
  pose.leftElbowBend = 0.16 + crouchIn * 0.28 + smooth01(0.50, 0.64, u) * (1 - smooth01(0.84, 1.0, u)) * 0.72;
  pose.rightElbowBend = pose.leftElbowBend;
  pose.leftKneeBend = 0.04 + crouchIn * 0.44 + arc * 0.52 + landComp * 0.38;
  pose.rightKneeBend = pose.leftKneeBend;
  pose.headNodX = crouchIn * 0.08 - arc * 0.18 + landComp * 0.06;
  pose.headTiltZ = settle * 0.10;
  return pose;
};

export const waveAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const wag = Math.sin(t * 7.5);
  const pose = baseGroundedPose('wave');
  pose.bodyTiltZ = -0.06;
  pose.headTiltZ = 0.09 + wag * 0.04;
  pose.rightShoulderRotX = -2.25;
  pose.rightShoulderRotZ = 0.45 + wag * 0.28;
  pose.rightElbowBend = 0.52 + wag * 0.18;
  pose.leftShoulderRotZ = -0.22;
  pose.rightHandPose = 'open';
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
  pose.rightHandPose = 'point';
  return pose;
};

export const cryAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const sob = Math.sin(t * 5.8);
  const shiver = Math.sin(t * 14.0) * 0.018;
  const wipe = Math.sin(t * 3.1);
  const pose = baseGroundedPose('cry');
  // Expressive sobbing heave, bowed trembling head, and alternating eye-wiping fists
  pose.pelvisY -= 0.045 + Math.abs(sob) * 0.022;
  pose.bodyTiltX = 0.24 + sob * 0.045;
  pose.bodyTiltZ = wipe * 0.045;
  pose.headNodX = 0.30 + sob * 0.065;
  pose.headTurnY = Math.sin(t * 2.2) * 0.10;
  pose.headTiltZ = -wipe * 0.08 + shiver;
  pose.leftShoulderRotX = -1.32 - Math.max(0, wipe) * 0.20 + sob * 0.08;
  pose.leftShoulderRotZ = -0.22 + shiver;
  pose.leftElbowBend = 1.62 + Math.max(0, wipe) * 0.18;
  pose.rightShoulderRotX = -1.30 - Math.max(0, -wipe) * 0.20 + sob * 0.08;
  pose.rightShoulderRotZ = 0.22 - shiver;
  pose.rightElbowBend = 1.60 + Math.max(0, -wipe) * 0.18;
  pose.leftKneeBend = 0.20 + Math.abs(sob) * 0.06;
  pose.rightKneeBend = 0.20 + Math.abs(sob) * 0.06;
  pose.leftHandPose = 'grip_small';
  pose.rightHandPose = 'grip_small';
  return pose;
};

export const dizzyAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const sway = Math.sin(t * 2.8);
  const stagger = Math.cos(t * 2.8);
  const pose = baseGroundedPose('dizzy');
  // Staggering circular torso sway, orbiting head tilt, one hand on forehead & other out for balance
  pose.pelvisY -= 0.04 + Math.abs(sway) * 0.025;
  pose.bodyTiltX = 0.08 + stagger * 0.12;
  pose.bodyTiltZ = sway * 0.18;
  pose.bodyYaw = sway * 0.22;
  pose.headNodX = 0.10 + stagger * 0.16;
  pose.headTurnY = sway * 0.28;
  pose.headTiltZ = sway * 0.24;
  pose.leftShoulderRotX = -0.35 + stagger * 0.25;
  pose.leftShoulderRotZ = 0.78 + sway * 0.22;
  pose.leftElbowBend = 0.35;
  pose.rightShoulderRotX = -1.55 + stagger * 0.12;
  pose.rightShoulderRotZ = 0.24;
  pose.rightElbowBend = 1.68;
  pose.leftHipRotX = sway * 0.14;
  pose.rightHipRotX = -sway * 0.14;
  pose.leftKneeBend = 0.22 + Math.max(0, sway) * 0.18;
  pose.rightKneeBend = 0.22 + Math.max(0, -sway) * 0.18;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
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
  pose.rightHandPose = 'grip_handle';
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
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

// ============================================================================
// PHASE 1 UPGRADE: 28 NEW FULL-BODY 3D ACTIONS
// ============================================================================

export const runAction: ActionFn = (frame, params) => {
  const speed = params.mood === 'scared' ? 11.2 : 9.4;
  const phase = (frame / params.fps) * speed;
  const stride = Math.sin(phase);
  const contact = Math.cos(phase);
  const liftL = Math.max(0, contact);
  const liftR = Math.max(0, -contact);
  const pose = baseGroundedPose('run');
  pose.pelvisY += Math.abs(contact) * 0.075 - 0.03;
  pose.bodyTiltX = 0.24 + Math.abs(contact) * 0.04;
  pose.bodyTiltZ = stride * 0.055;
  pose.bodyYaw = -stride * 0.20;
  pose.headNodX = -0.08;
  pose.headTurnY = stride * 0.09;
  pose.leftHipRotX = stride * 0.86;
  pose.leftKneeBend = 0.14 + liftL * 0.98;
  pose.rightHipRotX = -stride * 0.86;
  pose.rightKneeBend = 0.14 + liftR * 0.98;
  pose.leftShoulderRotX = -stride * 0.92 - 0.16;
  pose.leftElbowBend = 1.18 + Math.max(0, -stride) * 0.24;
  pose.rightShoulderRotX = params.hasProp ? -0.92 : stride * 0.92 - 0.16;
  pose.rightElbowBend = params.hasProp ? 1.0 : 1.18 + Math.max(0, stride) * 0.24;
  pose.leftFootY = liftL > 0.12 ? liftL * 0.22 : 0;
  pose.rightFootY = liftR > 0.12 ? liftR * 0.22 : 0;
  if (pose.leftFootY > 0 && pose.rightFootY > 0) {
    pose.rightFootY = 0;
  }
  return pose;
};

export const jumpAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.15));
  const u = (frame % cycleFrames) / cycleFrames;
  const pose = baseGroundedPose('jump');

  if (u < 0.22) {
    // Anticipation crouch
    const c = smooth01(0.0, 0.22, u);
    pose.pelvisY -= 0.14 * c;
    pose.bodyTiltX = 0.22 * c;
    pose.leftHipRotX = -0.45 * c;
    pose.rightHipRotX = -0.45 * c;
    pose.leftKneeBend = 0.72 * c;
    pose.rightKneeBend = 0.72 * c;
    pose.leftShoulderRotX = 0.52 * c;
    pose.rightShoulderRotX = 0.52 * c;
  } else if (u < 0.64) {
    // Airborne arc
    const arc = Math.sin(((u - 0.22) / 0.42) * Math.PI);
    const lift = arc * 0.46;
    pose.pelvisY += lift;
    pose.leftFootY = lift;
    pose.rightFootY = lift;
    pose.allowAirborne = true;
    pose.bodyTiltX = -0.10 * arc;
    pose.leftShoulderRotX = -2.25 * arc;
    pose.rightShoulderRotX = -2.25 * arc;
    pose.leftShoulderRotZ = 0.42 * arc;
    pose.rightShoulderRotZ = -0.42 * arc;
    pose.leftHipRotX = -0.35 * arc;
    pose.rightHipRotX = -0.20 * arc;
    pose.leftKneeBend = 0.65 * arc;
    pose.rightKneeBend = 0.45 * arc;
    pose.headNodX = -0.12 * arc;
  } else {
    // Landing compression + settle
    const land = Math.sin(((u - 0.64) / 0.36) * Math.PI);
    pose.pelvisY -= 0.10 * land;
    pose.bodyTiltX = 0.15 * land;
    pose.leftHipRotX = -0.32 * land;
    pose.rightHipRotX = -0.32 * land;
    pose.leftKneeBend = 0.56 * land;
    pose.rightKneeBend = 0.56 * land;
    pose.leftShoulderRotZ = 0.26 * land;
    pose.rightShoulderRotZ = -0.26 * land;
  }
  return pose;
};

export const crouchAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.4);
  const pose = baseGroundedPose('crouch');
  pose.pelvisY -= 0.26 + breath * 0.012;
  pose.bodyTiltX = 0.34 + breath * 0.02;
  pose.headNodX = -0.22;
  pose.headTurnY = Math.sin(t * 1.1) * 0.18;
  pose.leftHipRotX = -0.92;
  pose.rightHipRotX = -0.92;
  pose.leftKneeBend = 1.38;
  pose.rightKneeBend = 1.38;
  pose.leftShoulderRotX = -0.46;
  pose.leftElbowBend = 0.72;
  pose.rightShoulderRotX = -0.46;
  pose.rightElbowBend = 0.72;
  return pose;
};

export const crawlAction: ActionFn = (frame, params) => {
  const phase = (frame / params.fps) * 4.4;
  const swing = Math.sin(phase);
  const pose = baseGroundedPose('crawl');
  pose.pelvisY = TOKENS.limb.footHeight + 0.22 + Math.abs(swing) * 0.02;
  pose.pelvisPitchX = 1.18;
  pose.bodyTiltX = 0.12;
  pose.headNodX = -0.92;
  pose.leftShoulderRotX = -1.28 + swing * 0.42;
  pose.leftElbowBend = 0.42 + Math.max(0, -swing) * 0.25;
  pose.rightShoulderRotX = -1.28 - swing * 0.42;
  pose.rightElbowBend = 0.42 + Math.max(0, swing) * 0.25;
  pose.leftHipRotX = -0.88 - swing * 0.35;
  pose.rightHipRotX = -0.88 + swing * 0.35;
  pose.leftKneeBend = 1.32;
  pose.rightKneeBend = 1.32;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const walkBackAction: ActionFn = (frame, params) => {
  const phase = -(frame / params.fps) * 4.4;
  const stride = Math.sin(phase);
  const contact = Math.cos(phase);
  const liftL = Math.max(0, contact);
  const liftR = Math.max(0, -contact);
  const pose = baseGroundedPose('walk_back');
  pose.pelvisY += Math.abs(contact) * 0.024 - 0.015;
  pose.bodyTiltX = -0.06;
  pose.bodyYaw = stride * 0.08;
  pose.headNodX = 0.06;
  pose.headTurnY = Math.sin((frame / params.fps) * 2.2) * 0.14;
  pose.leftHipRotX = stride * 0.38;
  pose.leftKneeBend = 0.12 + liftL * 0.38;
  pose.rightHipRotX = -stride * 0.38;
  pose.rightKneeBend = 0.12 + liftR * 0.38;
  pose.leftShoulderRotX = -0.58 + stride * 0.18;
  pose.leftElbowBend = 0.72;
  pose.rightShoulderRotX = -0.58 - stride * 0.18;
  pose.rightElbowBend = 0.72;
  pose.leftFootY = liftL > 0.18 ? liftL * 0.08 : 0;
  pose.rightFootY = liftR > 0.18 ? liftR * 0.08 : 0;
  if (pose.leftFootY > 0 && pose.rightFootY > 0) pose.rightFootY = 0;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const kneelAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.0);
  const pose = baseGroundedPose('kneel');
  pose.pelvisY = TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.48 + breath * 0.01;
  pose.bodyTiltX = 0.10 + breath * 0.015;
  pose.headNodX = 0.14;
  pose.leftHipRotX = -0.95;
  pose.leftKneeBend = 1.62;
  pose.rightHipRotX = 0.06;
  pose.rightKneeBend = 1.56;
  pose.leftShoulderRotX = -0.35;
  pose.leftElbowBend = 0.62;
  pose.rightShoulderRotX = -0.35;
  pose.rightElbowBend = 0.62;
  return pose;
};

export const lieDownAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 1.4);
  const pose = baseGroundedPose('lie_down');
  pose.pelvisY = TOKENS.limb.footHeight + 0.14 + breath * 0.008;
  pose.pelvisPitchX = -Math.PI * 0.48;
  pose.bodyTiltX = 0.03 * breath;
  pose.headNodX = 0.12;
  pose.leftShoulderRotZ = 0.24;
  pose.rightShoulderRotZ = -0.24;
  pose.leftElbowBend = 0.22;
  pose.rightElbowBend = 0.22;
  pose.leftHipRotX = 0.06;
  pose.rightHipRotX = 0.04;
  pose.leftKneeBend = 0.12;
  pose.rightKneeBend = 0.08;
  return pose;
};

export const bowAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(36, Math.round(params.fps * 2.2));
  const u = Math.min(1, (frame % cycleFrames) / cycleFrames);
  const bowIn = smooth01(0.08, 0.42, u);
  const bowOut = 1 - smooth01(0.68, 0.96, u);
  const bowWeight = Math.min(bowIn, bowOut);
  const pose = baseGroundedPose('bow');
  pose.pelvisY -= 0.03 * bowWeight;
  pose.bodyTiltX = 0.62 * bowWeight;
  pose.headNodX = 0.22 * bowWeight;
  pose.leftShoulderRotX = -0.24 * bowWeight;
  pose.leftShoulderRotZ = 0.08;
  pose.leftElbowBend = 0.32 * bowWeight;
  pose.rightShoulderRotX = -0.24 * bowWeight;
  pose.rightShoulderRotZ = -0.08;
  pose.rightElbowBend = 0.32 * bowWeight;
  return pose;
};

export const standAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 1.8);
  const pose = baseGroundedPose('stand');
  pose.pelvisY += breath * 0.01;
  pose.bodyTiltX = -0.02 + breath * 0.01;
  pose.headTurnY = Math.sin(t * 0.6) * 0.04;
  pose.leftShoulderRotZ = 0.12;
  pose.rightShoulderRotZ = -0.12;
  return pose;
};

export const sitAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 1.9);
  const pose = baseGroundedPose('sit');
  pose.pelvisY = TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.56 + breath * 0.008;
  pose.pelvisOffsetZ = -0.06;
  pose.bodyTiltX = 0.03 + breath * 0.014;
  pose.headTurnY = Math.sin(t * 0.85) * 0.08;
  pose.leftHipRotX = -1.48;
  pose.rightHipRotX = -1.48;
  pose.leftKneeBend = 1.48;
  pose.rightKneeBend = 1.48;
  pose.leftShoulderRotX = -0.34;
  pose.leftElbowBend = 0.68;
  pose.rightShoulderRotX = -0.34;
  pose.rightElbowBend = 0.68;
  return pose;
};

export const standUpAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.3));
  const u = Math.min(1, frame / cycleFrames);
  const rise = smooth01(0.18, 0.82, u);
  const pose = baseGroundedPose('stand_up');
  const sitY = TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.56;
  const standY = TOKENS.limb.footHeight + TOKENS.limb.legLength;
  pose.pelvisY = sitY + (standY - sitY) * rise;
  pose.bodyTiltX = Math.sin(rise * Math.PI) * 0.24;
  pose.leftHipRotX = -1.48 * (1 - rise);
  pose.rightHipRotX = -1.48 * (1 - rise);
  pose.leftKneeBend = 1.48 * (1 - rise) + 0.04;
  pose.rightKneeBend = 1.48 * (1 - rise) + 0.04;
  pose.leftShoulderRotX = -0.32 * (1 - rise);
  pose.rightShoulderRotX = -0.32 * (1 - rise);
  pose.leftElbowBend = 0.62 * (1 - rise) + 0.16;
  pose.rightElbowBend = 0.62 * (1 - rise) + 0.16;
  return pose;
};

export const nodAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const nodWave = Math.sin(t * 6.2);
  const pose = baseGroundedPose('nod');
  pose.headNodX = 0.14 + nodWave * 0.22;
  pose.bodyTiltX = 0.03 + nodWave * 0.03;
  pose.leftShoulderRotX = -0.18;
  pose.rightShoulderRotX = -0.18;
  pose.leftElbowBend = 0.34;
  pose.rightElbowBend = 0.34;
  return pose;
};

export const clapAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const clapCycle = Math.abs(Math.sin(t * 8.5));
  const apart = clapCycle;
  const pose = baseGroundedPose('clap');
  pose.pelvisY += (1 - apart) * 0.022;
  pose.bodyTiltX = 0.05;
  pose.headNodX = (1 - apart) * 0.06;
  pose.leftShoulderRotX = -1.02;
  pose.leftShoulderRotZ = -0.26 + apart * 0.38;
  pose.leftElbowBend = 1.24 - apart * 0.22;
  pose.rightShoulderRotX = -1.02;
  pose.rightShoulderRotZ = 0.26 - apart * 0.38;
  pose.rightElbowBend = 1.24 - apart * 0.22;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const hugAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const squeeze = 0.5 + 0.5 * Math.sin(t * 2.4);
  const pose = baseGroundedPose('hug');
  pose.bodyTiltX = 0.12 + squeeze * 0.04;
  pose.headTiltZ = 0.16;
  pose.headNodX = 0.08;
  pose.leftShoulderRotX = -1.22;
  pose.leftShoulderRotZ = -0.34 - squeeze * 0.12;
  pose.leftElbowBend = 1.05 + squeeze * 0.22;
  pose.rightShoulderRotX = -1.22;
  pose.rightShoulderRotZ = 0.34 + squeeze * 0.12;
  pose.rightElbowBend = 1.05 + squeeze * 0.22;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const laughAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const chuckle = Math.abs(Math.sin(t * 7.8));
  const pose = baseGroundedPose('laugh');
  pose.pelvisY += chuckle * 0.045 - 0.02;
  pose.bodyTiltX = -0.06 - chuckle * 0.07;
  pose.headNodX = -0.14 - chuckle * 0.11;
  pose.leftShoulderRotX = -0.45 - chuckle * 0.18;
  pose.rightShoulderRotX = -0.45 - chuckle * 0.18;
  pose.leftElbowBend = 0.92;
  pose.rightElbowBend = 0.92;
  return pose;
};

export const danceAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const beat = Math.sin(t * 6.8);
  const halfBeat = Math.sin(t * 3.4);
  const bounce = Math.abs(Math.cos(t * 6.8));
  const pose = baseGroundedPose('dance');
  pose.pelvisY += bounce * 0.055 - 0.025;
  pose.bodyTiltZ = halfBeat * 0.11;
  pose.bodyYaw = beat * 0.22;
  pose.headTiltZ = -halfBeat * 0.12;
  pose.headNodX = bounce * 0.06;
  pose.leftShoulderRotX = -1.35 + beat * 0.65;
  pose.leftShoulderRotZ = 0.48 + halfBeat * 0.24;
  pose.leftElbowBend = 0.68 + Math.max(0, beat) * 0.35;
  pose.rightShoulderRotX = -1.35 - beat * 0.65;
  pose.rightShoulderRotZ = -0.48 + halfBeat * 0.24;
  pose.rightElbowBend = 0.68 + Math.max(0, -beat) * 0.35;
  pose.leftHipRotX = halfBeat * 0.26;
  pose.rightHipRotX = -halfBeat * 0.26;
  pose.leftKneeBend = 0.12 + Math.max(0, halfBeat) * 0.34;
  pose.rightKneeBend = 0.12 + Math.max(0, -halfBeat) * 0.34;
  pose.leftFootY = halfBeat > 0.35 ? (halfBeat - 0.35) * 0.14 : 0;
  pose.rightFootY = halfBeat < -0.35 ? (-halfBeat - 0.35) * 0.14 : 0;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const celebrateAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const hop = Math.abs(Math.sin(t * 6.2));
  const sway = Math.sin(t * 3.1);
  const pose = baseGroundedPose('celebrate');
  pose.pelvisY += hop * 0.14;
  pose.leftFootY = hop > 0.45 ? (hop - 0.45) * 0.22 : 0;
  pose.rightFootY = hop > 0.45 ? (hop - 0.45) * 0.22 : 0;
  if (pose.leftFootY > 0) pose.allowAirborne = true;
  pose.bodyTiltX = -0.08 * hop;
  pose.bodyTiltZ = sway * 0.08;
  pose.headNodX = -0.16;
  pose.leftShoulderRotX = -2.42 + sway * 0.18;
  pose.leftShoulderRotZ = 0.46;
  pose.leftElbowBend = 0.28;
  pose.rightShoulderRotX = -2.42 - sway * 0.18;
  pose.rightShoulderRotZ = -0.46;
  pose.rightElbowBend = 0.28;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const shrugAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.6));
  const u = (frame % cycleFrames) / cycleFrames;
  const shrug = smooth01(0.08, 0.36, u) * (1 - smooth01(0.72, 0.98, u));
  const pose = baseGroundedPose('shrug');
  pose.headTiltZ = 0.22 * shrug;
  pose.bodyTiltZ = -0.05 * shrug;
  pose.leftShoulderRotX = -0.62 * shrug;
  pose.leftShoulderRotZ = 0.56 * shrug + 0.14;
  pose.leftElbowBend = 1.08 * shrug + 0.16;
  pose.rightShoulderRotX = -0.62 * shrug;
  pose.rightShoulderRotZ = -0.56 * shrug - 0.14;
  pose.rightElbowBend = 1.08 * shrug + 0.16;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const pushAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const heave = Math.sin(t * 4.2);
  const pose = baseGroundedPose('push');
  pose.pelvisY -= 0.06;
  pose.bodyTiltX = 0.34 + heave * 0.05;
  pose.leftShoulderRotX = -1.36 - heave * 0.12;
  pose.leftElbowBend = 0.22 - heave * 0.10;
  pose.rightShoulderRotX = -1.36 - heave * 0.12;
  pose.rightElbowBend = 0.22 - heave * 0.10;
  pose.leftHipRotX = -0.34;
  pose.rightHipRotX = 0.30;
  pose.leftKneeBend = 0.42;
  pose.rightKneeBend = 0.18;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const pullAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const tug = Math.sin(t * 4.2);
  const pose = baseGroundedPose('pull');
  pose.pelvisY -= 0.07;
  pose.bodyTiltX = -0.26 - tug * 0.06;
  pose.leftShoulderRotX = -1.10 + tug * 0.18;
  pose.leftElbowBend = 0.74 + tug * 0.32;
  pose.rightShoulderRotX = -1.10 + tug * 0.18;
  pose.rightElbowBend = 0.74 + tug * 0.32;
  pose.leftHipRotX = -0.32;
  pose.rightHipRotX = 0.26;
  pose.leftKneeBend = 0.36;
  pose.rightKneeBend = 0.28;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const throwAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.25));
  const u = (frame % cycleFrames) / cycleFrames;
  const pose = baseGroundedPose('throw');
  if (u < 0.35) {
    // Wind-up anticipation
    const w = smooth01(0.0, 0.35, u);
    pose.bodyYaw = -0.45 * w;
    pose.bodyTiltX = -0.10 * w;
    pose.rightShoulderRotX = -2.45 * w;
    pose.rightShoulderRotZ = -0.36 * w;
    pose.rightElbowBend = 1.15 * w;
    pose.leftShoulderRotX = -0.82 * w;
    pose.rightHandPose = 'grip_small';
  } else if (u < 0.62) {
    // Explosive forward release
    const r = smooth01(0.35, 0.62, u);
    pose.bodyYaw = -0.45 + 0.92 * r;
    pose.bodyTiltX = -0.10 + 0.32 * r;
    pose.rightShoulderRotX = -2.45 + 1.42 * r;
    pose.rightElbowBend = 1.15 * (1 - r) + 0.14;
    pose.leftShoulderRotX = -0.82 + 0.96 * r;
    pose.rightHandPose = r > 0.65 ? 'open' : 'grip_small';
  } else {
    // Follow-through settle
    const s = smooth01(0.62, 1.0, u);
    pose.bodyYaw = 0.47 * (1 - s);
    pose.bodyTiltX = 0.22 * (1 - s);
    pose.rightShoulderRotX = -1.03 * (1 - s);
    pose.rightElbowBend = 0.25;
    pose.rightHandPose = 'open';
  }
  return pose;
};

export const catchAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.2));
  const u = (frame % cycleFrames) / cycleFrames;
  const catchIn = smooth01(0.25, 0.55, u);
  const absorb = Math.sin(smooth01(0.45, 0.85, u) * Math.PI);
  const pose = baseGroundedPose('catch');
  pose.pelvisY -= 0.06 * absorb;
  pose.bodyTiltX = 0.14 - 0.18 * absorb;
  pose.leftKneeBend = 0.18 + 0.28 * absorb;
  pose.rightKneeBend = 0.18 + 0.28 * absorb;
  pose.leftShoulderRotX = -1.25 + 0.35 * absorb;
  pose.leftShoulderRotZ = -0.12 - 0.14 * catchIn;
  pose.leftElbowBend = 0.45 + 0.72 * catchIn;
  pose.rightShoulderRotX = -1.25 + 0.35 * absorb;
  pose.rightShoulderRotZ = 0.12 + 0.14 * catchIn;
  pose.rightElbowBend = 0.45 + 0.72 * catchIn;
  pose.leftHandPose = catchIn > 0.5 ? 'grip_small' : 'open';
  pose.rightHandPose = catchIn > 0.5 ? 'grip_small' : 'open';
  return pose;
};

export const sweepAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const stroke = Math.sin(t * 4.8);
  const pose = baseGroundedPose('sweep');
  pose.bodyTiltX = 0.18;
  pose.bodyYaw = stroke * 0.28;
  pose.headNodX = 0.18;
  pose.leftShoulderRotX = -0.78 + stroke * 0.18;
  pose.leftShoulderRotZ = -0.18 + stroke * 0.14;
  pose.leftElbowBend = 0.65;
  pose.rightShoulderRotX = -0.96 - stroke * 0.24;
  pose.rightShoulderRotZ = 0.10 + stroke * 0.16;
  pose.rightElbowBend = 0.48;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const digAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const cycle = Math.sin(t * 3.8);
  const pushDown = Math.max(0, cycle);
  const liftUp = Math.max(0, -cycle);
  const pose = baseGroundedPose('dig');
  pose.pelvisY -= pushDown * 0.08;
  pose.bodyTiltX = 0.12 + pushDown * 0.24 - liftUp * 0.10;
  pose.bodyYaw = liftUp * 0.26;
  pose.headNodX = 0.20 * pushDown;
  pose.leftShoulderRotX = -0.82 - liftUp * 0.48;
  pose.leftElbowBend = 0.55 + pushDown * 0.28;
  pose.rightShoulderRotX = -1.04 - liftUp * 0.45;
  pose.rightElbowBend = 0.42 + pushDown * 0.25;
  pose.leftKneeBend = 0.12 + pushDown * 0.34;
  pose.rightKneeBend = 0.12 + pushDown * 0.24;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const cutAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const chop = Math.abs(Math.sin(t * 7.5));
  const pose = baseGroundedPose('cut');
  pose.bodyTiltX = 0.14;
  pose.headNodX = 0.22;
  pose.leftShoulderRotX = -0.78;
  pose.leftShoulderRotZ = -0.12;
  pose.leftElbowBend = 1.05;
  pose.rightShoulderRotX = -0.95 - chop * 0.34;
  pose.rightShoulderRotZ = 0.08;
  pose.rightElbowBend = 0.92 + chop * 0.36;
  pose.leftHandPose = 'grip_small';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const writeAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const scribble = Math.sin(t * 9.0);
  const lineSweep = Math.sin(t * 2.2);
  const pose = baseGroundedPose('write');
  pose.bodyTiltX = 0.16;
  pose.headNodX = 0.26;
  pose.headTurnY = lineSweep * 0.08;
  pose.leftShoulderRotX = -0.72;
  pose.leftShoulderRotZ = -0.14;
  pose.leftElbowBend = 1.05;
  pose.rightShoulderRotX = -0.88 + scribble * 0.05;
  pose.rightShoulderRotZ = 0.08 + lineSweep * 0.12;
  pose.rightElbowBend = 1.18 + scribble * 0.06;
  pose.rightHandPose = 'grip_small';
  return pose;
};

export const photographAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const aim = Math.sin(t * 1.8) * 0.08;
  const pose = baseGroundedPose('photograph');
  pose.bodyTiltX = 0.04;
  pose.bodyYaw = aim;
  pose.headNodX = 0.06;
  pose.headTiltZ = -0.08;
  pose.leftShoulderRotX = -1.32;
  pose.leftShoulderRotZ = -0.24;
  pose.leftElbowBend = 1.48;
  pose.rightShoulderRotX = -1.32;
  pose.rightShoulderRotZ = 0.24;
  pose.rightElbowBend = 1.48;
  pose.leftHandPose = 'grip_small';
  pose.rightHandPose = 'grip_small';
  return pose;
};

export const playAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const strum = Math.sin(t * 8.4);
  const groove = Math.sin(t * 2.8);
  const pose = baseGroundedPose('play');
  pose.pelvisY += Math.abs(groove) * 0.025;
  pose.bodyTiltZ = groove * 0.07;
  pose.headNodX = groove * 0.09;
  pose.leftShoulderRotX = -0.92;
  pose.leftShoulderRotZ = 0.16;
  pose.leftElbowBend = 1.08;
  pose.rightShoulderRotX = -0.84 + strum * 0.22;
  pose.rightShoulderRotZ = 0.08;
  pose.rightElbowBend = 1.04 - strum * 0.18;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'open';
  return pose;
};

// ============================================================================
// PHASE 2 INTERACTIVE, SOCIAL, MARTIAL & MUSCULAR ACTIONS (12 NEW ACTIONS)
// ============================================================================

export const shakeHandAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const pump = Math.sin(t * 6.4);
  const pose = baseGroundedPose('shake_hand');
  pose.bodyTiltX = 0.06;
  pose.bodyYaw = -0.14;
  pose.headNodX = 0.05 + pump * 0.04;
  pose.headTurnY = 0.12;
  pose.rightShoulderRotX = -0.96 + pump * 0.16;
  pose.rightShoulderRotZ = 0.16;
  pose.rightElbowBend = 0.58 - pump * 0.14;
  pose.rightHandPose = 'grip_small';
  pose.leftShoulderRotX = 0.08;
  pose.leftShoulderRotZ = -0.22;
  pose.leftElbowBend = 0.24;
  return pose;
};

export const highFiveAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.2));
  const u = (frame % cycleFrames) / cycleFrames;
  const swing = smooth01(0.15, 0.45, u) * (1 - smooth01(0.65, 0.92, u));
  const slap = Math.sin(Math.min(1, Math.max(0, (u - 0.35) / 0.2)) * Math.PI);
  const pose = baseGroundedPose('high_five');
  pose.pelvisY += swing * 0.05;
  pose.bodyTiltX = -0.06 * swing;
  pose.bodyYaw = -0.18 * swing;
  pose.headNodX = -0.10 * swing;
  pose.rightShoulderRotX = -1.95 - swing * 0.55 + slap * 0.24;
  pose.rightShoulderRotZ = 0.36;
  pose.rightElbowBend = 0.38 - slap * 0.22;
  pose.rightHandPose = 'open';
  pose.leftShoulderRotZ = -0.26;
  pose.leftElbowBend = 0.32;
  return pose;
};

export const saluteAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.0);
  const pose = baseGroundedPose('salute');
  pose.bodyTiltX = -0.02 + breath * 0.01;
  pose.headNodX = -0.03;
  pose.rightShoulderRotX = -1.78;
  pose.rightShoulderRotZ = 0.52;
  pose.rightElbowBend = 1.62;
  pose.rightHandPose = 'open';
  pose.leftShoulderRotX = 0.04;
  pose.leftShoulderRotZ = -0.20;
  pose.leftElbowBend = 0.14;
  return pose;
};

export const armsCrossedAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.0);
  const nod = Math.sin(t * 1.2) * 0.04;
  const pose = baseGroundedPose('arms_crossed');
  pose.bodyTiltX = -0.04 + breath * 0.014;
  pose.bodyYaw = 0.10;
  pose.headTurnY = -0.08;
  pose.headNodX = nod;
  pose.leftShoulderRotX = -0.78;
  pose.leftShoulderRotZ = 0.24;
  pose.leftElbowBend = 1.56;
  pose.rightShoulderRotX = -0.82;
  pose.rightShoulderRotZ = -0.24;
  pose.rightElbowBend = 1.56;
  pose.leftHandPose = 'relaxed';
  pose.rightHandPose = 'relaxed';
  return pose;
};

export const thinkingChinAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const ponder = Math.sin(t * 1.6);
  const pose = baseGroundedPose('thinking_chin');
  pose.bodyTiltX = 0.03;
  pose.bodyTiltZ = 0.04;
  pose.headTiltZ = 0.12 + ponder * 0.04;
  pose.headNodX = 0.08 + ponder * 0.03;
  pose.rightShoulderRotX = -1.16;
  pose.rightShoulderRotZ = 0.14;
  pose.rightElbowBend = 1.68;
  pose.rightHandPose = 'grip_small';
  pose.leftShoulderRotX = -0.68;
  pose.leftShoulderRotZ = 0.16;
  pose.leftElbowBend = 1.42;
  return pose;
};

export const prayNamasteAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const bow = Math.sin(t * 2.2) * 0.5 + 0.5;
  const pose = baseGroundedPose('pray_namaste');
  pose.bodyTiltX = 0.10 + bow * 0.12;
  pose.headNodX = 0.14 + bow * 0.14;
  pose.leftShoulderRotX = -0.94;
  pose.leftShoulderRotZ = 0.22;
  pose.leftElbowBend = 1.48;
  pose.rightShoulderRotX = -0.94;
  pose.rightShoulderRotZ = -0.22;
  pose.rightElbowBend = 1.48;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

export const flexMusclesAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const pump = Math.sin(t * 4.5) * 0.5 + 0.5;
  const pose = baseGroundedPose('flex_muscles');
  pose.pelvisY += 0.015 + pump * 0.012;
  pose.bodyTiltX = -0.09 - pump * 0.05;
  pose.bodyYaw = Math.sin(t * 1.8) * 0.16;
  pose.headNodX = -0.05;
  pose.headTurnY = -pose.bodyYaw * 0.5;
  // Classic double-bicep bodybuilder flex: arms wide out to sides, elbows curled tightly!
  pose.leftShoulderRotX = -0.25;
  pose.leftShoulderRotZ = -1.32 - pump * 0.16;
  pose.leftElbowBend = 1.72 + pump * 0.16;
  pose.rightShoulderRotX = -0.25;
  pose.rightShoulderRotZ = 1.32 + pump * 0.16;
  pose.rightElbowBend = 1.72 + pump * 0.16;
  pose.leftHipRotZ = -0.10;
  pose.rightHipRotZ = 0.10;
  pose.leftKneeBend = 0.14;
  pose.rightKneeBend = 0.14;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const boxingPunchAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const cycle = t * 5.2;
  const jabL = Math.max(0, Math.sin(cycle));
  const crossR = Math.max(0, -Math.sin(cycle));
  const bounce = Math.abs(Math.cos(cycle)) * 0.025;
  const pose = baseGroundedPose('boxing_punch');
  pose.pelvisY += bounce - 0.03;
  pose.bodyTiltX = 0.12;
  pose.bodyYaw = (jabL - crossR) * 0.42;
  pose.headNodX = 0.08;
  pose.headTurnY = -pose.bodyYaw * 0.65;
  // Alternating guard & snap punch
  pose.leftShoulderRotX = -1.08 - jabL * 0.58;
  pose.leftShoulderRotZ = -0.28 + jabL * 0.12;
  pose.leftElbowBend = 1.48 - jabL * 1.32;
  pose.rightShoulderRotX = -1.08 - crossR * 0.62;
  pose.rightShoulderRotZ = 0.28 - crossR * 0.12;
  pose.rightElbowBend = 1.48 - crossR * 1.34;
  pose.leftHipRotX = -0.22;
  pose.rightHipRotX = 0.24;
  pose.leftKneeBend = 0.28;
  pose.rightKneeBend = 0.28;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const martialStanceAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const breath = Math.sin(t * 2.8);
  const pose = baseGroundedPose('martial_stance');
  pose.pelvisY -= 0.11 + breath * 0.012;
  pose.bodyTiltX = 0.08;
  pose.bodyYaw = -0.34;
  pose.headTurnY = 0.30;
  // Classic Kung-Fu / Vo Co Truyen crane-tiger guard
  pose.leftShoulderRotX = -1.24 + breath * 0.08;
  pose.leftShoulderRotZ = -0.32;
  pose.leftElbowBend = 0.72;
  pose.rightShoulderRotX = -0.52;
  pose.rightShoulderRotZ = 0.38;
  pose.rightElbowBend = 1.45;
  pose.leftHipRotX = -0.36;
  pose.leftHipRotZ = -0.20;
  pose.rightHipRotX = 0.32;
  pose.rightHipRotZ = 0.20;
  pose.leftKneeBend = 0.52;
  pose.rightKneeBend = 0.48;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const kickStrikeAction: ActionFn = (frame, params) => {
  const cycleFrames = Math.max(24, Math.round(params.fps * 1.1));
  const u = (frame % cycleFrames) / cycleFrames;
  const kick = smooth01(0.18, 0.42, u) * (1 - smooth01(0.56, 0.84, u));
  const pose = baseGroundedPose('kick_strike');
  pose.pelvisY -= 0.04;
  pose.bodyTiltX = -0.18 * kick;
  pose.bodyTiltZ = -0.16 * kick;
  pose.bodyYaw = -0.28 * kick;
  pose.headTurnY = 0.22 * kick;
  pose.leftShoulderRotX = -0.95;
  pose.leftShoulderRotZ = -0.38;
  pose.leftElbowBend = 1.25;
  pose.rightShoulderRotX = -0.85;
  pose.rightShoulderRotZ = 0.42;
  pose.rightElbowBend = 1.15;
  pose.rightHipRotX = -1.32 * kick;
  pose.rightKneeBend = 0.12 + (1 - kick) * 0.25;
  pose.rightFootY = kick * 0.42;
  pose.leftKneeBend = 0.16;
  pose.leftHandPose = 'grip_handle';
  pose.rightHandPose = 'grip_handle';
  return pose;
};

export const checkPhoneAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const scroll = Math.sin(t * 5.0) * 0.05;
  const pose = baseGroundedPose('check_phone');
  pose.bodyTiltX = 0.07;
  pose.headNodX = 0.28;
  pose.leftShoulderRotX = -0.82;
  pose.leftShoulderRotZ = -0.14;
  pose.leftElbowBend = 1.38;
  pose.rightShoulderRotX = -0.86 + scroll;
  pose.rightShoulderRotZ = 0.14;
  pose.rightElbowBend = 1.44 + scroll;
  pose.leftHandPose = 'grip_small';
  pose.rightHandPose = 'point';
  return pose;
};

export const stretchYawnAction: ActionFn = (frame, params) => {
  const t = frame / params.fps;
  const stretch = Math.sin(t * 2.2) * 0.5 + 0.5;
  const pose = baseGroundedPose('stretch_yawn');
  pose.pelvisY += stretch * 0.025;
  pose.bodyTiltX = -0.12 * stretch;
  pose.headNodX = -0.16 * stretch;
  pose.leftShoulderRotX = -2.25 * stretch - 0.18;
  pose.leftShoulderRotZ = -0.45 - stretch * 0.25;
  pose.leftElbowBend = 0.35 + (1 - stretch) * 0.4;
  pose.rightShoulderRotX = -2.25 * stretch - 0.18;
  pose.rightShoulderRotZ = 0.45 + stretch * 0.25;
  pose.rightElbowBend = 0.35 + (1 - stretch) * 0.4;
  pose.leftHandPose = 'open';
  pose.rightHandPose = 'open';
  return pose;
};

// ============================================================================
// REGISTRY & METADATA (54 / 54 FULL COVERAGE)
// ============================================================================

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
  dizzy: dizzyAction,
  neutral: neutralAction,
  hold: holdAction,
  carry: carryAction,
  run: runAction,
  jump: jumpAction,
  crouch: crouchAction,
  crawl: crawlAction,
  walk_back: walkBackAction,
  kneel: kneelAction,
  lie_down: lieDownAction,
  bow: bowAction,
  stand: standAction,
  sit: sitAction,
  stand_up: standUpAction,
  nod: nodAction,
  clap: clapAction,
  hug: hugAction,
  laugh: laughAction,
  dance: danceAction,
  celebrate: celebrateAction,
  shrug: shrugAction,
  push: pushAction,
  pull: pullAction,
  throw: throwAction,
  catch: catchAction,
  sweep: sweepAction,
  dig: digAction,
  cut: cutAction,
  write: writeAction,
  photograph: photographAction,
  play: playAction,
  shake_hand: shakeHandAction,
  high_five: highFiveAction,
  salute: saluteAction,
  arms_crossed: armsCrossedAction,
  thinking_chin: thinkingChinAction,
  pray_namaste: prayNamasteAction,
  flex_muscles: flexMusclesAction,
  boxing_punch: boxingPunchAction,
  martial_stance: martialStanceAction,
  kick_strike: kickStrikeAction,
  check_phone: checkPhoneAction,
  stretch_yawn: stretchYawnAction,
};

export const ACTION_METADATA: Record<ActionType, ActionMetadata> = {
  idle: { id: 'idle', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'posture' },
  talk: { id: 'talk', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'social' },
  walk: { id: 'walk', loopMode: 'continuous', posture: 'moving', hasAnticipation: false, category: 'locomotion' },
  push_cart: { id: 'push_cart', loopMode: 'continuous', posture: 'moving', hasAnticipation: false, category: 'physical' },
  eat: { id: 'eat', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'prop' },
  shock_jump: { id: 'shock_jump', loopMode: 'one_shot', posture: 'standing', hasAnticipation: true, allowAirborne: true, category: 'expressive' },
  wave: { id: 'wave', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'social' },
  laugh_bounce: { id: 'laugh_bounce', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'expressive' },
  point: { id: 'point', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'social' },
  cry: { id: 'cry', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'expressive' },
  dizzy: { id: 'dizzy', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'expressive' },
  neutral: { id: 'neutral', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'posture' },
  hold: { id: 'hold', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  carry: { id: 'carry', loopMode: 'continuous', posture: 'moving', hasAnticipation: false, category: 'prop' },
  run: { id: 'run', loopMode: 'continuous', posture: 'moving', hasAnticipation: true, category: 'locomotion' },
  jump: { id: 'jump', loopMode: 'one_shot', posture: 'standing', hasAnticipation: true, allowAirborne: true, category: 'locomotion' },
  crouch: { id: 'crouch', loopMode: 'continuous', posture: 'crouching', hasAnticipation: true, category: 'locomotion' },
  crawl: { id: 'crawl', loopMode: 'continuous', posture: 'lying', hasAnticipation: false, category: 'locomotion' },
  walk_back: { id: 'walk_back', loopMode: 'continuous', posture: 'moving', hasAnticipation: false, category: 'locomotion' },
  kneel: { id: 'kneel', loopMode: 'continuous', posture: 'kneeling', hasAnticipation: true, category: 'posture' },
  lie_down: { id: 'lie_down', loopMode: 'continuous', posture: 'lying', hasAnticipation: true, category: 'posture' },
  bow: { id: 'bow', loopMode: 'one_shot', posture: 'standing', hasAnticipation: true, category: 'social' },
  stand: { id: 'stand', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'posture' },
  sit: { id: 'sit', loopMode: 'continuous', posture: 'sitting', hasAnticipation: true, category: 'posture' },
  stand_up: { id: 'stand_up', loopMode: 'one_shot', posture: 'standing', hasAnticipation: true, category: 'posture' },
  nod: { id: 'nod', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'social' },
  clap: { id: 'clap', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'social' },
  hug: { id: 'hug', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'social' },
  laugh: { id: 'laugh', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'expressive' },
  dance: { id: 'dance', loopMode: 'continuous', posture: 'moving', hasAnticipation: false, category: 'expressive' },
  celebrate: { id: 'celebrate', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, allowAirborne: true, category: 'expressive' },
  shrug: { id: 'shrug', loopMode: 'one_shot', posture: 'standing', hasAnticipation: true, category: 'expressive' },
  push: { id: 'push', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  pull: { id: 'pull', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  throw: { id: 'throw', loopMode: 'one_shot', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  catch: { id: 'catch', loopMode: 'one_shot', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  sweep: { id: 'sweep', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  dig: { id: 'dig', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'prop' },
  cut: { id: 'cut', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  write: { id: 'write', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  photograph: { id: 'photograph', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  play: { id: 'play', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  shake_hand: { id: 'shake_hand', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'social' },
  high_five: { id: 'high_five', loopMode: 'one_shot', posture: 'interacting', hasAnticipation: true, category: 'social' },
  salute: { id: 'salute', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'social' },
  arms_crossed: { id: 'arms_crossed', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'posture' },
  thinking_chin: { id: 'thinking_chin', loopMode: 'continuous', posture: 'standing', hasAnticipation: false, category: 'expressive' },
  pray_namaste: { id: 'pray_namaste', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'social' },
  flex_muscles: { id: 'flex_muscles', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'expressive' },
  boxing_punch: { id: 'boxing_punch', loopMode: 'continuous', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  martial_stance: { id: 'martial_stance', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'physical' },
  kick_strike: { id: 'kick_strike', loopMode: 'one_shot', posture: 'interacting', hasAnticipation: true, category: 'physical' },
  check_phone: { id: 'check_phone', loopMode: 'continuous', posture: 'interacting', hasAnticipation: false, category: 'prop' },
  stretch_yawn: { id: 'stretch_yawn', loopMode: 'continuous', posture: 'standing', hasAnticipation: true, category: 'expressive' },
};

export function getActionMetadata(action: ActionType): ActionMetadata {
  return ACTION_METADATA[action] ?? ACTION_METADATA.idle;
}

export function evaluateActionPose(
  action: ActionType,
  frame: number,
  params: ActionParams
): ActorPose {
  const fn = ACTION_REGISTRY[action];
  if (!fn) {
    return idleAction(frame, params);
  }
  return fn(frame, params);
}

export function evaluateBlendedActionPose(
  fromAction: ActionType,
  toAction: ActionType,
  alpha: number,
  frame: number,
  params: ActionParams
): ActorPose {
  if (fromAction === toAction || alpha >= 1) {
    return evaluateActionPose(toAction, frame, params);
  }
  if (alpha <= 0) {
    return evaluateActionPose(fromAction, frame, params);
  }
  return blendActorPoses(
    evaluateActionPose(fromAction, frame, params),
    evaluateActionPose(toAction, frame, params),
    alpha
  );
}

export function getAllActionNames(): readonly ActionType[] {
  return ALL_ACTIONS;
}
