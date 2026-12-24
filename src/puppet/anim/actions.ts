/**
 * Pure Closed-Form 2D Puppet Actions (P3-2)
 * Every action is a pure function of (spec, view, t, opts?) returning Pose2D with
 * exact constant bone lengths solved via 2D two-bone IK, grounded feet (<= 1 cm slide
 * during stance phase), and smooth bend transitions (<= 0.34 per pose frame).
 * MUST NOT import React or use non-deterministic APIs.
 */

import { ACTION_BEND_DEFAULTS, getScaledBodyMetrics } from '../tokens';
import type { LimbBend, Pose2D, Pt, PuppetSpec, View } from '../types';
import { createRestPose } from '../draw';
import { getElbowBendDir, getKneeBendDir, solveTwoBoneIK2D } from './ik2d';

export interface ActionEvalOptions {
  /** Optional smooth transition duration in seconds (default 0.25s) */
  readonly blendInSec?: number;
  /** Optional hand shape override (e.g. from prop grip) */
  readonly handShapeR?: string;
  readonly handShapeL?: string;
  /** Optional frontHand plane assignment ('L' | 'R' | null) */
  readonly frontHand?: 'L' | 'R' | null;
}

export type ActionPoseFn = (
  spec: PuppetSpec,
  view: View,
  t: number,
  opts?: ActionEvalOptions
) => Pose2D;

interface RigBuilderInput {
  spec: PuppetSpec;
  view: View;
  hipOffset?: Pt;
  torsoTiltRad?: number;
  headTiltRad?: number;
  squash?: number;
  rootLift?: number;
  footLTarget?: Pt;
  footRTarget?: Pt;
  handLTarget?: Pt;
  handRTarget?: Pt;
  bend: LimbBend;
  handShapeL?: string;
  handShapeR?: string;
  frontHand?: 'L' | 'R' | null;
}

/**
 * Constructs a bone-length-exact Pose2D from high-level body offset + IK hand/foot targets.
 */
function buildIKPose(input: RigBuilderInput): Pose2D {
  const { spec, view } = input;
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const rest = createRestPose(spec, view);

  const hipOffset = input.hipOffset ?? { x: 0, y: 0 };
  const hip: Pt = {
    x: rest.joints.hip.x + hipOffset.x,
    y: Math.max(0.12, rest.joints.hip.y + hipOffset.y),
  };

  const leanBase =
    m.torsoLeanRad * (view === 'side' ? 1 : view === 'three_quarter' ? 0.6 : 0);
  const tilt = leanBase + (input.torsoTiltRad ?? 0);
  const sinT = Math.sin(tilt);
  const cosT = Math.cos(tilt);

  const squash = Math.max(0.75, Math.min(1.22, input.squash ?? 1));
  const torsoH = m.torsoHeightM * squash;

  const chest: Pt = {
    x: hip.x + sinT * torsoH * 0.62,
    y: hip.y + cosT * torsoH * 0.62,
  };
  const neck: Pt = {
    x: hip.x + sinT * torsoH,
    y: hip.y + cosT * torsoH,
  };
  const head: Pt = {
    x: neck.x + sinT * m.headRadiusYM * 0.92,
    y: neck.y + cosT * m.headRadiusYM * 0.92,
  };

  const isSide = view === 'side';
  const is3Q = view === 'three_quarter';
  const hipDx = isSide ? m.hipSpacingM * 0.28 : is3Q ? m.hipSpacingM * 0.78 : m.hipSpacingM;
  const shoulderHalfW =
    m.torsoWidthM * 0.5 * (isSide ? 0.32 : is3Q ? 0.84 : 1.0) - m.shoulderInsetM * 0.5;

  const shoulderAnchorX = hip.x + sinT * (torsoH * 0.86);
  const shoulderAnchorY = hip.y + cosT * (torsoH * 0.86);

  const shoulderL: Pt = { x: shoulderAnchorX - shoulderHalfW, y: shoulderAnchorY };
  const shoulderR: Pt = { x: shoulderAnchorX + shoulderHalfW, y: shoulderAnchorY };
  const hipL: Pt = { x: hip.x - hipDx, y: hip.y };
  const hipR: Pt = { x: hip.x + hipDx, y: hip.y };

  const thighLen = m.legLengthM * 0.52;
  const shinLen = m.legLengthM * 0.50;

  const legL = solveTwoBoneIK2D(
    hipL,
    input.footLTarget ?? rest.joints.footL,
    thighLen,
    shinLen,
    getKneeBendDir('L', view)
  );
  const legR = solveTwoBoneIK2D(
    hipR,
    input.footRTarget ?? rest.joints.footR,
    thighLen,
    shinLen,
    getKneeBendDir('R', view)
  );

  const armL = solveTwoBoneIK2D(
    shoulderL,
    input.handLTarget ?? {
      x: shoulderL.x + (rest.joints.handL.x - rest.joints.shoulderL.x),
      y: shoulderL.y + (rest.joints.handL.y - rest.joints.shoulderL.y),
    },
    m.upperArmM,
    m.lowerArmM,
    getElbowBendDir('L', view)
  );
  const armR = solveTwoBoneIK2D(
    shoulderR,
    input.handRTarget ?? {
      x: shoulderR.x + (rest.joints.handR.x - rest.joints.shoulderR.x),
      y: shoulderR.y + (rest.joints.handR.y - rest.joints.shoulderR.y),
    },
    m.upperArmM,
    m.lowerArmM,
    getElbowBendDir('R', view)
  );

  return {
    joints: {
      hip,
      chest,
      neck,
      head,
      shoulderL,
      elbowL: armL.mid,
      handL: armL.end,
      shoulderR,
      elbowR: armR.mid,
      handR: armR.end,
      hipL,
      kneeL: legL.mid,
      footL: legL.end,
      hipR,
      kneeR: legR.mid,
      footR: legR.end,
    },
    bend: input.bend,
    headTilt: input.headTiltRad ?? 0,
    squash,
    handShapeL: input.handShapeL ?? spec.hands ?? 'mitten',
    handShapeR: input.handShapeR ?? spec.hands ?? 'mitten',
    frontHand: input.frontHand ?? null,
    rootLift: Math.max(0, input.rootLift ?? 0),
  };
}

function bendOf(actionKey: string): LimbBend {
  const b = ACTION_BEND_DEFAULTS[actionKey] ?? ACTION_BEND_DEFAULTS.idle;
  return { armL: b.arms, armR: b.arms, legL: b.legs, legR: b.legs };
}

/** Smooth grounded walk/run stride cycle with ZERO stance foot slide (stance foot stays locked at y=0). */
function evalLocomotionCycle(
  spec: PuppetSpec,
  view: View,
  t: number,
  speedHz: number,
  strideLenM: number,
  liftHeightM: number,
  armSwingM: number,
  leanRad: number,
  reverse: boolean,
  bend: LimbBend,
  opts?: ActionEvalOptions
): Pose2D {
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const dir = reverse ? -1 : 1;
  const viewStrideScale = view === 'front' || view === 'back' ? 0.35 : 1.0;
  const stride = strideLenM * spec.heightScale * viewStrideScale;
  const phase = ((t * speedHz) % 1 + 1) % 1; // [0, 1)

  const footCycle = (p: number, baseX: number): Pt => {
    // 0.0..0.5: stance (foot firmly planted at y = 0, linear glide matching ground speed)
    // 0.5..1.0: swing (foot arcs smoothly forward through air)
    if (p < 0.5) {
      const u = p / 0.5; // 0..1
      return {
        x: baseX + dir * stride * (0.5 - u),
        y: 0,
      };
    }
    const u = (p - 0.5) / 0.5; // 0..1
    const smoothU = u * u * (3 - 2 * u);
    return {
      x: baseX + dir * stride * (-0.5 + smoothU),
      y: Math.sin(u * Math.PI) * liftHeightM * spec.heightScale,
    };
  };

  const rest = createRestPose(spec, view);
  const footL = footCycle(phase, rest.joints.footL.x);
  const footR = footCycle((phase + 0.5) % 1, rest.joints.footR.x);

  const bobY = Math.abs(Math.sin(phase * Math.PI * 2)) * 0.032 * spec.heightScale - 0.018 * spec.heightScale;
  const swingAngle = Math.sin(phase * Math.PI * 2);
  const armDx = swingAngle * armSwingM * spec.heightScale * (view === 'front' || view === 'back' ? 0.45 : 1.0);
  const armDy = Math.abs(swingAngle) * 0.055 * spec.heightScale;

  const hipY = rest.joints.hip.y + bobY;
  const shoulderY = hipY + m.torsoHeightM * 0.86;
  const armReachY = shoulderY - (m.upperArmM + m.lowerArmM) * 0.82;

  return buildIKPose({
    spec,
    view,
    hipOffset: { x: 0, y: bobY },
    torsoTiltRad: dir * leanRad * (view === 'front' || view === 'back' ? 0.15 : 1.0),
    headTiltRad: Math.sin(phase * Math.PI * 2) * 0.03,
    footLTarget: footL,
    footRTarget: footR,
    handLTarget: { x: rest.joints.shoulderL.x - armDx, y: armReachY + armDy },
    handRTarget: { x: rest.joints.shoulderR.x + armDx, y: armReachY + armDy },
    bend,
    handShapeL: opts?.handShapeL,
    handShapeR: opts?.handShapeR,
    frontHand: opts?.frontHand,
  });
}

export const CORE_ACTION_FNS: Record<string, ActionPoseFn> = {
  idle(spec, view, t, opts) {
    const breath = Math.sin(t * 2.4) * 0.009 * spec.heightScale;
    const sway = Math.sin(t * 1.1) * 0.012 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: sway * 0.4, y: breath },
      torsoTiltRad: Math.sin(t * 1.1) * 0.018,
      headTiltRad: Math.sin(t * 0.9 + 0.4) * 0.025,
      squash: 1 + Math.sin(t * 2.4) * 0.012,
      bend: bendOf('idle'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  talk(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const beat = Math.sin(t * 5.2);
    const beat2 = Math.cos(t * 3.4);
    const dir = view === 'front' ? 1 : 1;
    const sR = rest.joints.shoulderR;
    const sL = rest.joints.shoulderL;

    return buildIKPose({
      spec,
      view,
      hipOffset: { x: beat2 * 0.012, y: Math.abs(beat) * 0.012 },
      torsoTiltRad: beat2 * 0.035,
      headTiltRad: Math.sin(t * 4.1) * 0.065,
      handRTarget: {
        x: sR.x + dir * (0.19 + beat * 0.06) * spec.heightScale,
        y: sR.y - m.upperArmM * 0.28 + beat * 0.075 * spec.heightScale,
      },
      handLTarget: {
        x: sL.x - 0.12 * spec.heightScale + beat2 * 0.04 * spec.heightScale,
        y: sL.y - m.upperArmM * 0.8 + beat2 * 0.045 * spec.heightScale,
      },
      bend: bendOf('talk'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  walk(spec, view, t, opts) {
    return evalLocomotionCycle(
      spec,
      view,
      t,
      1.35,
      0.28,
      0.085,
      0.19,
      0.07,
      false,
      bendOf('walk'),
      opts
    );
  },

  run(spec, view, t, opts) {
    return evalLocomotionCycle(
      spec,
      view,
      t,
      2.35,
      0.38,
      0.14,
      0.27,
      0.16,
      false,
      bendOf('run'),
      opts
    );
  },

  walk_back(spec, view, t, opts) {
    return evalLocomotionCycle(
      spec,
      view,
      t,
      1.15,
      0.22,
      0.065,
      0.14,
      0.04,
      true,
      bendOf('walk_back'),
      opts
    );
  },

  point(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const pulse = Math.sin(t * 4.5) * 0.025 * spec.heightScale;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.06,
      headTiltRad: -0.04,
      handRTarget: {
        x: sR.x + (m.upperArmM + m.lowerArmM) * 0.88 + pulse,
        y: sR.y + 0.04 * spec.heightScale + pulse * 0.35,
      },
      bend: bendOf('point'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'point',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  wave(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    const waveOsc = Math.sin(t * 8.5);
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.05 + waveOsc * 0.03,
      headTiltRad: waveOsc * 0.06,
      handRTarget: {
        x: sR.x + (0.22 + waveOsc * 0.11) * spec.heightScale,
        y: sR.y + (m.upperArmM + m.lowerArmM) * 0.72,
      },
      bend: bendOf('wave'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  hold(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    const breath = Math.sin(t * 2.2) * 0.01 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: breath * 0.6 },
      handRTarget: {
        x: sR.x + (view === 'front' ? 0.15 : 0.25) * spec.heightScale,
        y: sR.y - m.upperArmM * 0.38 + breath,
      },
      bend: bendOf('hold'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'grip_handle',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  carry(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    const bob = Math.sin(t * 3.0) * 0.015 * spec.heightScale;
    const forward = view === 'front' ? 0 : 0.22 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: bob },
      torsoTiltRad: -0.04,
      handLTarget: { x: sL.x + forward + 0.08 * spec.heightScale, y: sL.y - m.upperArmM * 0.55 + bob },
      handRTarget: { x: sR.x + forward - 0.04 * spec.heightScale, y: sR.y - m.upperArmM * 0.55 + bob },
      bend: bendOf('hold'),
      handShapeL: opts?.handShapeL ?? 'grip_handle',
      handShapeR: opts?.handShapeR ?? 'grip_handle',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  sit(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const dropY = -m.legLengthM * 0.36;
    const forwardFoot = (view === 'side' || view === 'three_quarter' ? 0.22 : 0.06) * spec.heightScale;
    const breath = Math.sin(t * 2.0) * 0.008 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: view === 'side' ? -0.06 * spec.heightScale : 0, y: dropY + breath },
      torsoTiltRad: 0.03,
      footLTarget: { x: rest.joints.footL.x + forwardFoot, y: 0 },
      footRTarget: { x: rest.joints.footR.x + forwardFoot + (view === 'side' ? 0.04 : 0), y: 0 },
      handLTarget: { x: rest.joints.shoulderL.x + (view === 'side' ? 0.14 : -0.02) * spec.heightScale, y: rest.joints.hip.y + dropY + 0.12 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + (view === 'side' ? 0.18 : 0.02) * spec.heightScale, y: rest.joints.hip.y + dropY + 0.12 * spec.heightScale },
      bend: bendOf('sit'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  stand_up(spec, view, t, opts) {
    const u = Math.min(1, Math.max(0, t / 0.65));
    const s = u * u * (3 - 2 * u);
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const dropY = -m.legLengthM * 0.36 * (1 - s);
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: dropY },
      torsoTiltRad: Math.sin(s * Math.PI) * 0.14,
      bend: {
        armL: 0.4 * (1 - s) + 0.15 * s,
        armR: 0.4 * (1 - s) + 0.15 * s,
        legL: 0.85 * (1 - s) + 0.15 * s,
        legR: 0.85 * (1 - s) + 0.15 * s,
      },
      footLTarget: rest.joints.footL,
      footRTarget: rest.joints.footR,
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  crouch(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const dropY = -m.legLengthM * 0.34;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: dropY + Math.sin(t * 2.5) * 0.008 },
      torsoTiltRad: 0.22,
      headTiltRad: -0.1,
      bend: bendOf('crouch'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  kneel(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const dropY = -m.legLengthM * 0.42;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: dropY + Math.sin(t * 1.8) * 0.006 },
      torsoTiltRad: 0.1,
      footLTarget: { x: rest.joints.footL.x - 0.12 * spec.heightScale, y: 0 },
      footRTarget: { x: rest.joints.footR.x + 0.12 * spec.heightScale, y: 0 },
      bend: bendOf('kneel'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  lie_down(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -m.legLengthM * 0.46 + Math.sin(t * 1.5) * 0.005 },
      torsoTiltRad: 0.42,
      headTiltRad: 0.2,
      bend: bendOf('crouch'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  crawl(spec, view, t, opts) {
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const rest = createRestPose(spec, view);
    const p = Math.sin(t * 5.0);
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -m.legLengthM * 0.4 },
      torsoTiltRad: 0.36,
      handLTarget: { x: rest.joints.shoulderL.x + (0.14 + p * 0.08) * spec.heightScale, y: 0.18 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + (0.14 - p * 0.08) * spec.heightScale, y: 0.18 * spec.heightScale },
      bend: bendOf('crouch'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  jump(spec, view, t, opts) {
    const cycle = ((t * 1.15) % 1 + 1) % 1;
    const air = cycle > 0.2 && cycle < 0.85 ? Math.sin(((cycle - 0.2) / 0.65) * Math.PI) : 0;
    const anticipate = cycle <= 0.2 ? Math.sin((cycle / 0.2) * Math.PI) : 0;
    const rest = createRestPose(spec, view);
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -anticipate * 0.1 * spec.heightScale },
      squash: 1 - anticipate * 0.1 + air * 0.07,
      rootLift: air * 0.34 * spec.heightScale,
      handLTarget: {
        x: rest.joints.shoulderL.x - 0.18 * spec.heightScale,
        y: rest.joints.shoulderL.y + (-0.2 + air * 0.52) * spec.heightScale,
      },
      handRTarget: {
        x: rest.joints.shoulderR.x + 0.18 * spec.heightScale,
        y: rest.joints.shoulderR.y + (-0.2 + air * 0.52) * spec.heightScale,
      },
      footLTarget: { x: rest.joints.footL.x, y: air * m.legLengthM * 0.14 },
      footRTarget: { x: rest.joints.footR.x, y: air * m.legLengthM * 0.14 },
      bend: bendOf('jump'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  shock_jump(spec, view, t, opts) {
    const cycle = ((t * 1.4) % 1 + 1) % 1;
    const air = cycle < 0.62 ? Math.sin((cycle / 0.62) * Math.PI) : 0;
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.09 * air,
      headTiltRad: Math.sin(t * 24) * 0.05 * air,
      squash: 1 + air * 0.09 - (1 - air) * 0.04,
      rootLift: air * 0.32 * spec.heightScale,
      handLTarget: { x: sL.x - 0.24 * spec.heightScale, y: sL.y + (0.28 + air * 0.14) * spec.heightScale },
      handRTarget: { x: sR.x + 0.24 * spec.heightScale, y: sR.y + (0.28 + air * 0.14) * spec.heightScale },
      bend: bendOf('shock_jump'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  laugh_bounce(spec, view, t, opts) {
    const bounce = Math.abs(Math.sin(t * 6.5));
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -0.025 * (1 - bounce) * spec.heightScale },
      torsoTiltRad: -0.06 - bounce * 0.05,
      headTiltRad: -0.09 * bounce,
      squash: 0.96 + bounce * 0.08,
      rootLift: bounce * 0.08 * spec.heightScale,
      handLTarget: { x: sL.x + 0.06 * spec.heightScale, y: rest.joints.hip.y + 0.22 * spec.heightScale },
      handRTarget: { x: sR.x - 0.06 * spec.heightScale, y: rest.joints.hip.y + 0.22 * spec.heightScale },
      bend: bendOf('laugh_bounce'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  cry(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sob = Math.sin(t * 7.5);
    const head = rest.joints.head;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -0.02 * spec.heightScale + sob * 0.01 * spec.heightScale },
      torsoTiltRad: 0.12,
      headTiltRad: 0.08 + sob * 0.05,
      handLTarget: { x: head.x - 0.1 * spec.heightScale, y: head.y - 0.06 * spec.heightScale + sob * 0.018 },
      handRTarget: { x: head.x + 0.1 * spec.heightScale, y: head.y - 0.06 * spec.heightScale - sob * 0.018 },
      bend: bendOf('cry'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  dizzy(spec, view, t, opts) {
    const wobble = Math.sin(t * 3.8);
    const rest = createRestPose(spec, view);
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: wobble * 0.05 * spec.heightScale, y: 0 },
      torsoTiltRad: wobble * 0.18,
      headTiltRad: Math.cos(t * 3.8) * 0.22,
      handLTarget: { x: rest.joints.shoulderL.x - 0.22 * spec.heightScale, y: rest.joints.shoulderL.y + wobble * 0.12 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + 0.22 * spec.heightScale, y: rest.joints.shoulderR.y - wobble * 0.12 * spec.heightScale },
      bend: bendOf('dizzy'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  bow(spec, view, t, opts) {
    const depth = 0.5 + 0.5 * Math.sin(Math.min(Math.PI, t * 2.2));
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.34 * depth,
      headTiltRad: 0.18 * depth,
      bend: bendOf('bow'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  nod(spec, view, t, opts) {
    const nodWave = Math.sin(t * 7.0);
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: nodWave * 0.03,
      headTiltRad: 0.08 + nodWave * 0.14,
      bend: bendOf('nod'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR,
      frontHand: opts?.frontHand,
    });
  },

  clap(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const clapOpen = Math.abs(Math.sin(t * 8.0));
    const chestY = rest.joints.chest.y;
    const cx = rest.joints.chest.x + (view === 'side' ? 0.2 : 0) * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      handLTarget: { x: cx - (0.02 + clapOpen * 0.14) * spec.heightScale, y: chestY + 0.05 * spec.heightScale },
      handRTarget: { x: cx + (0.02 + clapOpen * 0.14) * spec.heightScale, y: chestY + 0.05 * spec.heightScale },
      bend: bendOf('clap'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  celebrate(spec, view, t, opts) {
    const hop = Math.abs(Math.sin(t * 5.2));
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      rootLift: hop * 0.14 * spec.heightScale,
      headTiltRad: Math.sin(t * 5.2) * 0.08,
      handLTarget: { x: sL.x - 0.2 * spec.heightScale, y: sL.y + (0.36 + hop * 0.06) * spec.heightScale },
      handRTarget: { x: sR.x + 0.2 * spec.heightScale, y: sR.y + (0.36 + hop * 0.06) * spec.heightScale },
      bend: bendOf('celebrate'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  dance(spec, view, t, opts) {
    const groove = Math.sin(t * 5.8);
    const groove2 = Math.cos(t * 2.9);
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: groove2 * 0.05 * spec.heightScale, y: Math.abs(groove) * 0.03 * spec.heightScale },
      torsoTiltRad: groove2 * 0.1,
      headTiltRad: -groove2 * 0.09,
      handLTarget: { x: sL.x - 0.22 * spec.heightScale, y: sL.y + groove * 0.28 * spec.heightScale },
      handRTarget: { x: sR.x + 0.22 * spec.heightScale, y: sR.y - groove * 0.28 * spec.heightScale },
      bend: bendOf('celebrate'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  shrug(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    const pulse = Math.sin(t * 2.6) * 0.02 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      headTiltRad: 0.1,
      handLTarget: { x: sL.x - 0.22 * spec.heightScale, y: sL.y - 0.06 * spec.heightScale + pulse },
      handRTarget: { x: sR.x + 0.22 * spec.heightScale, y: sR.y - 0.06 * spec.heightScale + pulse },
      bend: bendOf('shrug'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  thinking_chin(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const head = rest.joints.head;
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    return buildIKPose({
      spec,
      view,
      headTiltRad: -0.07 + Math.sin(t * 1.4) * 0.02,
      handRTarget: { x: head.x + 0.04 * spec.heightScale, y: head.y - m.headRadiusYM * 0.85 },
      handLTarget: { x: rest.joints.chest.x - 0.02, y: rest.joints.chest.y - 0.06 },
      bend: bendOf('thinking_chin'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'pinch',
      frontHand: opts?.frontHand,
    });
  },

  arms_crossed(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const chest = rest.joints.chest;
    const breath = Math.sin(t * 2.0) * 0.008 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: breath },
      handLTarget: { x: chest.x + 0.11 * spec.heightScale, y: chest.y - 0.02 * spec.heightScale },
      handRTarget: { x: chest.x - 0.11 * spec.heightScale, y: chest.y - 0.04 * spec.heightScale },
      bend: bendOf('arms_crossed'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  check_phone(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.08,
      headTiltRad: 0.16,
      handRTarget: {
        x: sR.x + (view === 'front' ? 0.08 : 0.24) * spec.heightScale,
        y: sR.y - 0.08 * spec.heightScale + Math.sin(t * 3.0) * 0.01,
      },
      bend: bendOf('check_phone'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'grip_handle',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  stretch_yawn(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const s = 0.5 + 0.5 * Math.sin(t * 2.2);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.1 * s,
      headTiltRad: -0.14 * s,
      squash: 1 + 0.06 * s,
      handLTarget: { x: sL.x - 0.2 * spec.heightScale, y: sL.y + 0.36 * s * spec.heightScale },
      handRTarget: { x: sR.x + 0.2 * spec.heightScale, y: sR.y + 0.36 * s * spec.heightScale },
      bend: bendOf('stretch_yawn'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  throw(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    const u = Math.min(1, Math.max(0, (t % 1.0) / 0.6));
    const swing = Math.sin((u - 0.35) * Math.PI);
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: swing * 0.16,
      handRTarget: {
        x: sR.x + swing * 0.38 * spec.heightScale,
        y: sR.y + (0.28 - u * 0.32) * spec.heightScale,
      },
      bend: bendOf('throw'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  catch(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    const absorb = Math.sin(t * 4.0) * 0.04 * spec.heightScale;
    const fx = view === 'front' ? 0 : 0.24 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.05,
      handLTarget: { x: sL.x + fx + 0.06 * spec.heightScale, y: sL.y - 0.06 * spec.heightScale + absorb },
      handRTarget: { x: sR.x + fx + 0.12 * spec.heightScale, y: sR.y - 0.04 * spec.heightScale + absorb },
      bend: bendOf('hold'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  push(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const thrust = Math.sin(t * 4.5) * 0.05 * spec.heightScale;
    const fx = (view === 'front' ? 0.12 : 0.36) * spec.heightScale + thrust;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.2,
      handLTarget: { x: rest.joints.shoulderL.x + fx, y: rest.joints.shoulderL.y - 0.04 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + fx, y: rest.joints.shoulderR.y - 0.04 * spec.heightScale },
      bend: bendOf('point'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  pull(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const tug = Math.sin(t * 4.5) * 0.06 * spec.heightScale;
    const fx = (view === 'front' ? 0.06 : 0.24) * spec.heightScale - tug;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.18,
      handLTarget: { x: rest.joints.shoulderL.x + fx, y: rest.joints.shoulderL.y - 0.1 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + fx, y: rest.joints.shoulderR.y - 0.1 * spec.heightScale },
      bend: bendOf('hold'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  eat(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const head = rest.joints.head;
    const chew = Math.sin(t * 5.2);
    return buildIKPose({
      spec,
      view,
      headTiltRad: chew * 0.05,
      handRTarget: {
        x: head.x + (0.08 + chew * 0.04) * spec.heightScale,
        y: head.y - (0.14 + (1 - chew) * 0.06) * spec.heightScale,
      },
      bend: bendOf('thinking_chin'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'pinch',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  high_five(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    const slap = Math.sin(t * 6.0) * 0.04 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      handRTarget: { x: sR.x + 0.28 * spec.heightScale + slap, y: sR.y + 0.3 * spec.heightScale },
      bend: bendOf('high_five'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  shake_hand(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sR = rest.joints.shoulderR;
    const pump = Math.sin(t * 7.5) * 0.05 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.06,
      handRTarget: { x: sR.x + 0.32 * spec.heightScale, y: sR.y - 0.16 * spec.heightScale + pump },
      bend: bendOf('point'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  salute(spec, view, _t, opts) {
    const rest = createRestPose(spec, view);
    const head = rest.joints.head;
    return buildIKPose({
      spec,
      view,
      handRTarget: { x: head.x + 0.14 * spec.heightScale, y: head.y + 0.14 * spec.heightScale },
      bend: bendOf('thinking_chin'),
      handShapeL: opts?.handShapeL,
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  pray_namaste(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const chest = rest.joints.chest;
    const bowAmt = 0.08 + Math.sin(t * 2.0) * 0.02;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: bowAmt,
      headTiltRad: bowAmt,
      handLTarget: { x: chest.x + 0.01, y: chest.y + 0.04 * spec.heightScale },
      handRTarget: { x: chest.x + 0.03, y: chest.y + 0.04 * spec.heightScale },
      bend: bendOf('arms_crossed'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'open',
      frontHand: opts?.frontHand,
    });
  },

  flex_muscles(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    const pump = Math.sin(t * 4.5) * 0.025 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      squash: 1.03,
      handLTarget: { x: sL.x - 0.16 * spec.heightScale, y: sL.y + (0.16 + pump) * spec.heightScale },
      handRTarget: { x: sR.x + 0.16 * spec.heightScale, y: sR.y + (0.16 + pump) * spec.heightScale },
      bend: bendOf('thinking_chin'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  boxing_punch(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    const jab = Math.max(0, Math.sin(t * 7.5));
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.12 * jab,
      handLTarget: { x: sL.x + 0.12 * spec.heightScale, y: sL.y + 0.02 * spec.heightScale },
      handRTarget: { x: sR.x + (0.14 + jab * 0.34) * spec.heightScale, y: sR.y + 0.02 * spec.heightScale },
      bend: bendOf('point'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand ?? 'R',
    });
  },

  martial_stance(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const sway = Math.sin(t * 3.0) * 0.015 * spec.heightScale;
    return buildIKPose({
      spec,
      view,
      hipOffset: { x: 0, y: -m.legLengthM * 0.14 + sway },
      footLTarget: { x: rest.joints.footL.x - 0.12 * spec.heightScale, y: 0 },
      footRTarget: { x: rest.joints.footR.x + 0.14 * spec.heightScale, y: 0 },
      handLTarget: { x: rest.joints.shoulderL.x + 0.14 * spec.heightScale, y: rest.joints.shoulderL.y + 0.06 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + 0.24 * spec.heightScale, y: rest.joints.shoulderR.y - 0.04 * spec.heightScale },
      bend: bendOf('sit'),
      handShapeL: opts?.handShapeL ?? 'open',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  kick_strike(spec, view, t, opts) {
    const rest = createRestPose(spec, view);
    const kick = Math.max(0, Math.sin(t * 5.2));
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: -0.18 * kick,
      footRTarget: {
        x: rest.joints.footR.x + 0.36 * kick * spec.heightScale,
        y: 0.36 * kick * spec.heightScale,
      },
      handLTarget: { x: rest.joints.shoulderL.x - 0.16 * spec.heightScale, y: rest.joints.shoulderL.y + 0.04 * spec.heightScale },
      handRTarget: { x: rest.joints.shoulderR.x + 0.18 * spec.heightScale, y: rest.joints.shoulderR.y + 0.08 * spec.heightScale },
      bend: bendOf('point'),
      handShapeL: opts?.handShapeL ?? 'fist',
      handShapeR: opts?.handShapeR ?? 'fist',
      frontHand: opts?.frontHand,
    });
  },

  work_tool(spec, view, t, opts) {
    // Shared rhythmic tool swing for sweep / dig / cut / write / photograph / play
    const rest = createRestPose(spec, view);
    const swing = Math.sin(t * 5.4);
    const sL = rest.joints.shoulderL;
    const sR = rest.joints.shoulderR;
    return buildIKPose({
      spec,
      view,
      torsoTiltRad: 0.14 + swing * 0.06,
      handLTarget: { x: sL.x + (0.14 + swing * 0.08) * spec.heightScale, y: sL.y - 0.18 * spec.heightScale },
      handRTarget: { x: sR.x + (0.24 + swing * 0.12) * spec.heightScale, y: sR.y - (0.16 - swing * 0.09) * spec.heightScale },
      bend: bendOf('hold'),
      handShapeL: opts?.handShapeL ?? 'grip_handle',
      handShapeR: opts?.handShapeR ?? 'grip_handle',
      frontHand: opts?.frontHand ?? 'R',
    });
  },
};
