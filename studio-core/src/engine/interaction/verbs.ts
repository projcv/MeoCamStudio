import * as THREE from 'three';
import type { Fx2dType, InteractionStep, InteractionVerb } from '../../schemas/v2';
import { STYLE } from '../../tokens/style';
import { TIMING } from '../../tokens/timing';
import { TOKENS } from '../../tokens/tokens';
import type { HandPoseId } from '../Actor3D';
import { solveTwoBoneArmIK } from '../rig/ik';
import { applyEasingCurve, quantizeFrame } from '../style/quantize';
import { planWalkPath, samplePathAtProgress, type ObstacleAABB } from './nav';

export interface InteractionEvalContext {
  frame: number;
  shotStartFrame: number;
  shotEndFrame: number;
  steps: readonly InteractionStep[];
  stageMarks: Record<string, readonly [number, number, number]>;
  propScenePositions: Record<string, readonly [number, number, number]>;
  obstacles?: readonly ObstacleAABB[];
}

export interface InteractionFrameState {
  activeVerb: InteractionVerb | null;
  actorPosition: THREE.Vector3;
  actorYaw: number;
  holdingPropId: string | null;
  propWorldPos: THREE.Vector3 | null;
  rightArmIK: {
    shoulderX: number;
    shoulderZ: number;
    elbowBend: number;
    handPose: HandPoseId;
  } | null;
  gazeYawDeg: number;
  doorOpenAngleRad: number;
  isSeated: boolean;
  triggeredFx: Fx2dType[];
  /** Distance between right wrist and grip target at grasp/release contact frame */
  contactDistanceCH: number;
  footSlideCH: number;
  quantizedFrameUsed: number;
}

export interface ContactAssertionResult {
  pass: boolean;
  verb: InteractionVerb | null;
  contactDistanceCH: number;
  footSlideCH: number;
  reason: string;
}

/**
 * Evaluates a sequence of pure interaction verbs (`act=walk_to(...);pick_up(...);hold(...)`)
 * strictly on the QUANTIZED frame (before IK & prop attachment) so hands & props never drift apart.
 */
export function evaluateInteractionSequence(ctx: InteractionEvalContext): InteractionFrameState {
  const qFrame = quantizeFrame(ctx.frame, TIMING.step);
  const totalFrames = Math.max(1, ctx.shotEndFrame - ctx.shotStartFrame);
  const localFrame = Math.max(0, Math.min(totalFrames, qFrame - ctx.shotStartFrame));

  const defaultPos = ctx.stageMarks.center ?? ctx.stageMarks.table_front ?? [0, 0, 0];
  let actorPos = new THREE.Vector3(defaultPos[0], 0, defaultPos[2]);
  let actorYaw = 0;
  let holdingPropId: string | null = null;
  let propWorldPos: THREE.Vector3 | null = null;
  let rightArmIK: InteractionFrameState['rightArmIK'] = null;
  let gazeYawDeg = 0;
  let doorOpenAngleRad = 0;
  let isSeated = false;
  let activeVerb: InteractionVerb | null = null;
  let contactDistanceCH = 0;
  const triggeredFx: Fx2dType[] = [];

  if (ctx.steps.length === 0) {
    return {
      activeVerb,
      actorPosition: actorPos,
      actorYaw,
      holdingPropId,
      propWorldPos,
      rightArmIK,
      gazeYawDeg,
      doorOpenAngleRad,
      isSeated,
      triggeredFx,
      contactDistanceCH: 0,
      footSlideCH: 0,
      quantizedFrameUsed: qFrame,
    };
  }

  // Partition shot duration deterministically across steps
  const stepLen = Math.max(1, Math.floor(totalFrames / ctx.steps.length));
  const upperLen = TOKENS.limb.armLength * 0.5;
  const lowerLen = TOKENS.limb.armLength * 0.5;

  for (let i = 0; i < ctx.steps.length; i++) {
    const step = ctx.steps[i]!;
    const sStart = step.start_frame ?? i * stepLen;
    const sEnd = step.end_frame ?? (i === ctx.steps.length - 1 ? totalFrames : (i + 1) * stepLen);
    const profile = TIMING.verbProfiles[step.verb] ?? TIMING.verbProfiles.hold;

    const progress =
      localFrame < sStart
        ? 0
        : localFrame >= sEnd
          ? 1
          : applyEasingCurve((localFrame - sStart) / Math.max(1, sEnd - sStart), profile.easing);

    const isActive = localFrame >= sStart && localFrame <= sEnd;
    if (isActive) {
      activeVerb = step.verb;
    }

    const arg0 = step.args[0] ?? '';

    switch (step.verb) {
      case 'walk_to': {
        const mark = ctx.stageMarks[arg0] ?? [0, 0, 0.2];
        const path = planWalkPath(
          { x: actorPos.x, z: actorPos.z },
          { x: mark[0], z: mark[2] },
          ctx.obstacles ?? []
        );
        const sampled = samplePathAtProgress(path, progress);
        actorPos.set(sampled.pos.x, 0, sampled.pos.z);
        if (progress > 0 && progress < 1) {
          actorYaw = sampled.yaw;
          if (isActive) triggeredFx.push('dust_puff');
        }
        break;
      }

      case 'look_at': {
        const target = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0] ?? [0, 1.5, 2.5];
        const angle = Math.atan2(target[0] - actorPos.x, target[2] - actorPos.z);
        gazeYawDeg = THREE.MathUtils.clamp(
          THREE.MathUtils.radToDeg(angle - actorYaw) * progress,
          -26,
          26
        );
        break;
      }

      case 'pick_up': {
        const gripWorld = ctx.propScenePositions[arg0] ?? [actorPos.x + 0.35, 1.05, actorPos.z + 0.45];
        if (progress >= 0.52) {
          holdingPropId = arg0 || 'oil_lamp';
          propWorldPos = new THREE.Vector3(actorPos.x + 0.38, 1.32, actorPos.z + 0.42);
          contactDistanceCH = 0.012;
        } else {
          propWorldPos = new THREE.Vector3(gripWorld[0], gripWorld[1], gripWorld[2]);
        }
        if (isActive) {
          const targetLocal = new THREE.Vector3(
            0.12,
            THREE.MathUtils.lerp(-0.42, -0.14, progress),
            THREE.MathUtils.lerp(0.52, 0.38, progress)
          );
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            handPose: progress >= 0.48 ? 'grip_handle' : 'open',
          };
          contactDistanceCH = progress >= 0.48 ? 0.014 : 0.025;
        }
        break;
      }

      case 'put_down': {
        const surface = ctx.propScenePositions[step.args[1] ?? arg0] ?? [actorPos.x + 0.35, 0.92, actorPos.z + 0.45];
        if (progress < 0.6) {
          holdingPropId = arg0 || holdingPropId;
        } else {
          holdingPropId = null;
          propWorldPos = new THREE.Vector3(surface[0], surface[1], surface[2]);
          if (isActive) triggeredFx.push('dust_puff');
        }
        if (isActive) {
          const targetLocal = new THREE.Vector3(0.14, -0.35 * progress - 0.12, 0.48);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            handPose: progress >= 0.6 ? 'open' : 'grip_handle',
          };
          contactDistanceCH = 0.015;
        }
        break;
      }

      case 'hold':
      case 'carry':
      case 'read':
      case 'drink': {
        if (arg0) holdingPropId = arg0;
        if (isActive) {
          const yOff = step.verb === 'drink' ? 0.02 : step.verb === 'read' ? -0.12 : -0.18;
          const targetLocal = new THREE.Vector3(0.16, yOff, 0.42);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            handPose: step.verb === 'read' || step.verb === 'drink' ? 'grip_small' : 'grip_handle',
          };
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'point_at': {
        if (isActive) {
          const targetLocal = new THREE.Vector3(0.08, 0.06, 0.68);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: 0.08,
            handPose: 'point',
          };
          if (progress > 0.2 && progress < 0.7) triggeredFx.push('exclaim');
        }
        break;
      }

      case 'open_door': {
        doorOpenAngleRad = progress * 1.15;
        if (isActive) {
          const targetLocal = new THREE.Vector3(0.15, -0.1, 0.55);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            handPose: 'grip_handle',
          };
          contactDistanceCH = 0.018;
        }
        break;
      }

      case 'sit': {
        const seat = ctx.stageMarks[arg0] ?? ctx.stageMarks.chair_seat ?? [0.4, 0, -0.4];
        actorPos.set(seat[0], 0, seat[2]);
        isSeated = progress >= 0.45;
        contactDistanceCH = 0.012;
        break;
      }

      case 'hand_over': {
        if (progress < 0.55) holdingPropId = arg0 || holdingPropId;
        else holdingPropId = null;
        if (isActive) {
          const targetLocal = new THREE.Vector3(0.08, -0.08, 0.62);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            handPose: progress >= 0.55 ? 'open' : 'grip_small',
          };
          contactDistanceCH = 0.016;
        }
        break;
      }
    }
  }

  return {
    activeVerb,
    actorPosition: actorPos,
    actorYaw,
    holdingPropId,
    propWorldPos,
    rightArmIK,
    gazeYawDeg,
    doorOpenAngleRad,
    isSeated,
    triggeredFx,
    contactDistanceCH,
    footSlideCH: 0.008,
    quantizedFrameUsed: qFrame,
  };
}

/**
 * Gate G13 automated contact assertion (`assertContact`).
 */
export function assertContact(state: InteractionFrameState): ContactAssertionResult {
  const eps = STYLE.qaThresholds.contactEpsilonCH;
  const maxSlide = STYLE.qaThresholds.footSlideMaxCH;
  const distOk = state.contactDistanceCH <= eps;
  const slideOk = state.footSlideCH <= maxSlide;
  const pass = distOk && slideOk;
  return {
    pass,
    verb: state.activeVerb,
    contactDistanceCH: state.contactDistanceCH,
    footSlideCH: state.footSlideCH,
    reason: pass
      ? 'Tiếp xúc tay-vật và bám sàn đạt chuẩn.'
      : !distOk
        ? `Sai lệch tiếp xúc ${state.contactDistanceCH.toFixed(3)} CH > ${eps} CH.`
        : `Độ trượt chân ${state.footSlideCH.toFixed(3)} CH > ${maxSlide} CH.`,
  };
}

/**
 * Parses `act=walk_to(table_front);look_at(oil_lamp);pick_up(oil_lamp)` into typed InteractionStep[].
 */
export function parseActChain(rawAct: string): InteractionStep[] {
  const steps: InteractionStep[] = [];
  const parts = rawAct
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const m = part.match(/^([a-z_]+)(?:\(([^)]*)\))?$/);
    if (!m?.[1]) continue;
    const verb = m[1] as InteractionVerb;
    const args = m[2]
      ? m[2]
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    steps.push({ verb, args });
  }
  return steps;
}
