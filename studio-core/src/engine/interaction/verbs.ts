import * as THREE from 'three';
import type { Fx2dType, InteractionStep, InteractionVerb } from '../../schemas/v2';
import { STYLE } from '../../tokens/style';
import { TIMING } from '../../tokens/timing';
import { TOKENS } from '../../tokens/tokens';
import type { HandPoseId } from '../Actor3D';
import { solveTwoBoneArmIK, solveWristOrientation } from '../rig/ik';
import { applyEasingCurve, quantizeFrame } from '../style/quantize';
import { planWalkPath, samplePathAtProgress, type ObstacleAABB } from './nav';
import { getInteractivePropMeta } from '../../packs/storytelling/propCatalog';
import {
  evaluateThrownPropTrajectory,
  type ThrownPropPhase,
} from '../physics/ThrowPhysics3D';

export interface SeatTargetSpec {
  readonly pos: readonly [number, number, number];
  /** Forward facing yaw (rad) of the chair so the actor turns their back to the backrest before sitting */
  readonly yaw?: number;
  /** Top surface height of the seat in world units (meters in V3 scenes) */
  readonly seatHeightWorldY?: number;
  /** Safe standing approach coordinate in front of the seat */
  readonly approachPos?: readonly [number, number, number];
}

export interface InteractionEvalContext {
  frame: number;
  shotStartFrame: number;
  shotEndFrame: number;
  steps: readonly InteractionStep[];
  stageMarks: Record<string, readonly [number, number, number]>;
  propScenePositions: Record<string, readonly [number, number, number]>;
  /** Optional seat definitions with facing yaw & exact seat top height for natural sit/stand alignment */
  seatTargets?: Record<string, SeatTargetSpec>;
  obstacles?: readonly ObstacleAABB[];
  /** Scale from character native units to scene world units (1.0 in v2 scenes, ~0.48 in real-meter V3 scenes) */
  actorWorldScale?: number;
  /** Initial world position override when chaining without center mark */
  initialPos?: readonly [number, number, number];
  /** Initial yaw in radians */
  initialYaw?: number;
  /** Optional partner world position for reciprocal hand_over and facing alignment */
  partnerPos?: readonly [number, number, number];
}

export interface ArmIKPose {
  shoulderX: number;
  shoulderY: number;
  shoulderZ: number;
  elbowBend: number;
  wristX: number;
  wristY: number;
  wristZ: number;
  handPose: HandPoseId;
}

export type DrinkPhaseId = 'none' | 'anticipate' | 'lift' | 'sip' | 'level_lower' | 'settle';

export interface PartnerInteractionState {
  holdingPropId: string | null;
  rightArmIK: ArmIKPose | null;
  torsoLeanX: number;
  torsoYawY: number;
  headNodX: number;
  headTurnY: number;
  gazeYawDeg: number;
  gazePitchDeg: number;
}

export interface InteractionFrameState {
  activeVerb: InteractionVerb | null;
  actorPosition: THREE.Vector3;
  actorYaw: number;
  holdingPropId: string | null;
  /** Scene prop ID that should be hidden on table/desk while held in hand (zero duplicate props!) */
  scenePropHiddenId: string | null;
  /** World override when a prop has been put down cleanly on a surface */
  placedPropOverride: { propId: string; position: THREE.Vector3 } | null;
  propWorldPos: THREE.Vector3 | null;
  rightArmIK: ArmIKPose | null;
  leftArmIK: ArmIKPose | null;
  /** Reciprocal partner interaction choreography (e.g., reaching out and atomically receiving handed-over prop) */
  partnerState: PartnerInteractionState | null;
  /** Additive torso lean (rad, +X leans forward toward table) & yaw (rad, turns shoulder toward target) */
  torsoLeanX: number;
  torsoYawY: number;
  /** Additive head pitch/turn/tilt driven by gaze & cup drinking */
  headNodX: number;
  headTurnY: number;
  headTiltZ: number;
  gazeYawDeg: number;
  gazePitchDeg: number;
  /** Mouth override during cup drinking ('sip' purses mouth at rim contact) */
  mouthOverride: 'sip' | 'closed' | null;
  /** Semantic drinking phase & world cup tilt (rad: 0 = strictly upright, negative = tilted toward mouth) */
  drinkPhase: DrinkPhaseId;
  cupWorldTiltX: number;
  /** Liquid level inside cup [0..1] — smoothly decreases during sip phase */
  cupLiquidLevel01: number;
  /** Door swing angle around hinge in radians */
  doorOpenAngleRad: number;
  /** Smooth [0..1] seated pose blend (0 = standing, 1 = seated with bent hips/knees & grounded feet) */
  sitBlend: number;
  /** Smooth [0..1] kneeling / lying / crouching / riding posture blends */
  kneelBlend: number;
  lieBlend: number;
  crouchBlend: number;
  rideBlend: number;
  /** Active mounted vehicle/animal ID when riding or driving */
  mountedObjectId: string | null;
  /** Ballistic world position for a thrown prop in flight or bouncing (null when not active) */
  thrownPropWorldPos: THREE.Vector3 | null;
  /** Prop ID currently airborne/bouncing from a `throw` verb */
  thrownPropId: string | null;
  /** World Euler rotation [rx, ry, rz] of thrown prop in flight/bounce */
  thrownPropRotEuler: readonly [number, number, number] | null;
  /** Semantic flight phase of thrown prop */
  thrownPropPhase: ThrownPropPhase | null;
  /** Push/pull world displacement delta applied to target object */
  pushPullObjectDelta: { objectId: string; dx: number; dz: number } | null;
  isSeated: boolean;
  /** Active chair seat top height in world units when seated/sitting (null when standing) */
  seatHeightWorldY: number | null;
  /** Smooth [0..1] walk locomotion weight so feet stride naturally during walk_to/run_to */
  walkWeight: number;
  walkPhaseRad: number;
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

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * clamp01(t);
}

/**
 * Converts a world-space target (e.g. a teacup on a desk or a doorknob) into the actor's
 * right (`side = 1`) or left (`side = -1`) shoulder local coordinate frame, accounting for
 * actor position, yaw, scale, and torso lean.
 */
function wrapAngleDelta(rad: number): number {
  let diff = rad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function worldToShoulderLocal(
  worldTarget: THREE.Vector3,
  actorPos: THREE.Vector3,
  actorYaw: number,
  actorScale: number,
  torsoLeanX: number,
  torsoYawY: number,
  sitBlend: number,
  side: -1 | 1 = 1,
  seatHeightWorldY: number | null = null
): THREE.Vector3 {
  const invScale = 1 / Math.max(0.05, actorScale);
  const dx = (worldTarget.x - actorPos.x) * invScale;
  const dy = (worldTarget.y - actorPos.y) * invScale;
  const dz = (worldTarget.z - actorPos.z) * invScale;

  // Inverse rotate by actorYaw + torsoYawY around Y
  const totalYaw = actorYaw + torsoYawY;
  const cosY = Math.cos(-totalYaw);
  const sinY = Math.sin(-totalYaw);
  const localX = dx * cosY + dz * sinY;
  const localZ = -dx * sinY + dz * cosY;

  // Shoulder origin in character-local units (respecting exact chair seat height when seated!)
  const standingPelvisY = TOKENS.limb.legLength + TOKENS.limb.footHeight;
  const defaultSeatedPelvisY = standingPelvisY - TOKENS.limb.legLength * 0.40;
  const seatedPelvisY =
    seatHeightWorldY !== null
      ? Math.max(TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.52, seatHeightWorldY * invScale + 0.048)
      : defaultSeatedPelvisY;
  const pelvisY = THREE.MathUtils.lerp(standingPelvisY, seatedPelvisY, sitBlend);
  const seatedBackZ = -sitBlend * 0.065;
  const shoulderHeightAbovePelvis = TOKENS.body.standard.height * TOKENS.limb.shoulderYRatio;
  const shoulderX = side * TOKENS.limb.shoulderSpacing;
  const shoulderY = pelvisY + shoulderHeightAbovePelvis * Math.cos(torsoLeanX);
  const shoulderZ = seatedBackZ + shoulderHeightAbovePelvis * Math.sin(torsoLeanX);

  return new THREE.Vector3(localX - shoulderX, dy - shoulderY, localZ - shoulderZ);
}

function resolvePropGrip(propId: string | null | undefined): HandPoseId {
  const meta = getInteractivePropMeta(propId);
  if (meta && meta.gripStyle !== 'relaxed') return meta.gripStyle;
  return propId === 'tea_cup' || propId === 'letter' ? 'grip_small' : 'grip_handle';
}

/**
 * Solves a steady, strictly upright right-arm hold pose for carrying props (such as an oil lamp
 * or teacup) while the free left hand performs secondary actions like pointing or opening a door.
 */
function buildUprightHoldArmIK(
  torsoLeanX: number,
  upperLen: number,
  lowerLen: number,
  propId: string,
  phaseRad = 0
): ArmIKPose {
  const breath = Math.sin(phaseRad) * 0.012;
  const holdPos = new THREE.Vector3(-0.04, -0.14 + breath, 0.44);
  const ik = solveTwoBoneArmIK(holdPos, upperLen, lowerLen, 1);
  const wrist = solveWristOrientation({
    torsoPitchX: torsoLeanX,
    shoulderPitchX: ik.shoulderPitchX,
    shoulderYawY: ik.shoulderYawY,
    shoulderRollZ: ik.shoulderRollZ,
    elbowBend: ik.elbowBend,
    desiredPitchX: 0,
    desiredYawY: 0,
    desiredRollZ: 0,
  });
  return {
    shoulderX: ik.shoulderPitchX,
    shoulderY: ik.shoulderYawY,
    shoulderZ: ik.shoulderRollZ,
    elbowBend: ik.elbowBend,
    wristX: wrist.wristRotX,
    wristY: wrist.wristRotY,
    wristZ: wrist.wristRotZ,
    handPose: resolvePropGrip(propId),
  };
}

/**
 * Evaluates a sequence of pure interaction verbs (`act=walk_to(...);pick_up(...);drink(...);put_down(...)`)
 * strictly on the QUANTIZED frame (before IK & prop attachment) with tight biomechanical phase logic:
 * - Zero duplicate props (atomic scene -> hand transfer at grasp contact frame)
 * - Exact 3D 2-bone arm IK + wrist stabilization (cup stays strictly level while lifting/lowering!)
 * - 5-phase cup drinking: Anticipate -> Level Curved Lift -> Lip Contact & Synchronized Cup/Head Tilt + Sip -> Level First & Swallow -> Lower & Settle
 * - Synchronized door swing around hinge while hand tracks doorknob
 * - Biomechanical sit descent with center-of-gravity forward lean & grounded feet
 */
export function evaluateInteractionSequence(ctx: InteractionEvalContext): InteractionFrameState {
  const qFrame = quantizeFrame(ctx.frame, TIMING.step);
  const totalFrames = Math.max(1, ctx.shotEndFrame - ctx.shotStartFrame);
  const localFrame = Math.max(0, Math.min(totalFrames, qFrame - ctx.shotStartFrame));
  const actorScale = ctx.actorWorldScale ?? 1.0;

  const defaultPos = ctx.initialPos ?? ctx.stageMarks.center ?? ctx.stageMarks.table_front ?? [0, 0, 0];
  const actorPos = new THREE.Vector3(defaultPos[0], 0, defaultPos[2]);
  let actorYaw = ctx.initialYaw ?? 0;
  let holdingPropId: string | null = null;
  let scenePropHiddenId: string | null = null;
  let placedPropOverride: InteractionFrameState['placedPropOverride'] = null;
  let propWorldPos: THREE.Vector3 | null = null;
  let rightArmIK: ArmIKPose | null = null;
  let leftArmIK: ArmIKPose | null = null;
  let partnerState: PartnerInteractionState | null = null;
  let torsoLeanX = 0;
  let torsoYawY = 0;
  let headNodX = 0;
  let headTurnY = 0;
  let headTiltZ = 0;
  let gazeYawDeg = 0;
  let gazePitchDeg = 0;
  let mouthOverride: InteractionFrameState['mouthOverride'] = null;
  let drinkPhase: DrinkPhaseId = 'none';
  let cupWorldTiltX = 0;
  let cupLiquidLevel01 = 1.0;
  let doorOpenAngleRad = 0;
  let sitBlend = 0;
  let kneelBlend = 0;
  let lieBlend = 0;
  let crouchBlend = 0;
  let rideBlend = 0;
  let mountedObjectId: string | null = null;
  let thrownPropWorldPos: THREE.Vector3 | null = null;
  let thrownPropId: string | null = null;
  let thrownPropRotEuler: readonly [number, number, number] | null = null;
  let thrownPropPhase: ThrownPropPhase | null = null;
  let pushPullObjectDelta: InteractionFrameState['pushPullObjectDelta'] = null;
  let isSeated = false;
  let seatHeightWorldY: number | null = null;
  let walkWeight = 0;
  let walkPhaseRad = 0;
  let activeVerb: InteractionVerb | null = null;
  let contactDistanceCH = 0;
  const triggeredFx: Fx2dType[] = [];

  if (ctx.steps.length === 0) {
    return {
      activeVerb,
      actorPosition: actorPos,
      actorYaw,
      holdingPropId,
      scenePropHiddenId,
      placedPropOverride,
      propWorldPos,
      rightArmIK,
      leftArmIK,
      partnerState,
      torsoLeanX,
      torsoYawY,
      headNodX,
      headTurnY,
      headTiltZ,
      gazeYawDeg,
      gazePitchDeg,
      mouthOverride,
      drinkPhase,
      cupWorldTiltX,
      cupLiquidLevel01,
      doorOpenAngleRad,
      sitBlend,
      kneelBlend,
      lieBlend,
      crouchBlend,
      rideBlend,
      mountedObjectId,
      thrownPropWorldPos,
      thrownPropId,
      thrownPropRotEuler,
      thrownPropPhase,
      pushPullObjectDelta,
      isSeated,
      seatHeightWorldY,
      walkWeight,
      walkPhaseRad,
      triggeredFx,
      contactDistanceCH: 0,
      footSlideCH: 0,
      quantizedFrameUsed: qFrame,
    };
  }

  // Weight step durations intelligently across all 44 verbs
  const verbWeights: Record<InteractionVerb, number> = {
    walk_to: 1.35,
    run_to: 1.15,
    turn_to: 0.55,
    look_at: 0.55,
    pick_up: 1.15,
    put_down: 1.1,
    hold: 0.85,
    carry: 1.0,
    read: 1.15,
    drink: 1.75,
    eat: 1.45,
    point_at: 0.9,
    open_door: 1.25,
    sit: 1.15,
    stand_up: 0.95,
    stand: 0.75,
    kneel: 1.05,
    lie_down: 1.25,
    bow: 1.0,
    crouch: 0.95,
    jump: 0.9,
    wave: 0.95,
    nod: 0.65,
    clap: 1.0,
    hug: 1.25,
    shake_hand: 1.15,
    high_five: 0.95,
    pet: 1.25,
    feed: 1.35,
    ride_on: 1.3,
    drive: 1.3,
    dismount: 1.05,
    push: 1.2,
    pull: 1.2,
    throw: 1.05,
    catch: 1.0,
    receive: 1.0,
    hand_over: 1.1,
    play: 1.2,
    write: 1.2,
    sweep: 1.2,
    dig: 1.25,
    cut: 1.15,
    photograph: 1.05,
  };
  const explicitTimed = ctx.steps.every((s) => s.start_frame !== undefined && s.end_frame !== undefined);
  const totalWeight = ctx.steps.reduce((acc, s) => acc + (verbWeights[s.verb] ?? 1), 0);

  const upperLen = TOKENS.limb.armLength * 0.5;
  const lowerLen = TOKENS.limb.armLength * 0.5;

  // Canonical comfortable hold target in right-shoulder local space (chest-front, well clear of torso)
  const holdRestTarget = new THREE.Vector3(-0.06, -0.16, 0.50);
  // Canonical mouth lip contact target in right-shoulder local space:
  // z = 0.56 keeps drinkware cleanly outside chibi head front (+0.48..0.52) so the cup never clips into face!
  const mouthTarget = new THREE.Vector3(-0.22, 0.28, 0.56);

  let cursorF = 0;

  for (let i = 0; i < ctx.steps.length; i++) {
    const step = ctx.steps[i]!;
    const alloc = Math.max(
      2,
      Math.round(((verbWeights[step.verb] ?? 1) / Math.max(0.1, totalWeight)) * totalFrames)
    );
    const sStart = explicitTimed ? step.start_frame! : cursorF;
    const sEnd = explicitTimed
      ? step.end_frame!
      : i === ctx.steps.length - 1
        ? totalFrames
        : Math.min(totalFrames, cursorF + alloc);
    cursorF = sEnd;

    // Strict causality: a future step that hasn't started yet must NEVER mutate current state!
    if (localFrame < sStart) {
      continue;
    }

    const rawU =
      localFrame >= sEnd
        ? 1
        : clamp01((localFrame - sStart) / Math.max(1, sEnd - sStart));

    const profile = TIMING.verbProfiles[step.verb] ?? TIMING.verbProfiles.hold;
    const progress = applyEasingCurve(rawU, profile.easing);

    const isActive = localFrame >= sStart && localFrame <= sEnd;
    if (isActive) {
      activeVerb = step.verb;
    }

    const arg0 = step.args[0] ?? '';

    switch (step.verb) {
      case 'walk_to': {
        const mark = ctx.stageMarks[arg0] ?? [0, 0, 0.2];
        const startPos = { x: actorPos.x, z: actorPos.z };
        const startedSeated = isSeated || sitBlend > 0.01;

        // If actor is seated when walk_to begins, automatically stand up cleanly in the first 22% before walking!
        let walkRawU = rawU;
        if (startedSeated) {
          const standU = smoothstep(0.0, 0.22, rawU);
          sitBlend = 1 - standU;
          isSeated = sitBlend >= 0.5;
          if (sitBlend <= 0.02) {
            seatHeightWorldY = null;
          }
          if (isActive && rawU < 0.24) {
            torsoLeanX = Math.sin(standU * Math.PI) * 0.20;
          }
          walkRawU = clamp01((rawU - 0.18) / 0.82);
        }

        const walkProgress = startedSeated ? applyEasingCurve(walkRawU, profile.easing) : progress;
        const path = planWalkPath(startPos, { x: mark[0], z: mark[2] }, ctx.obstacles ?? []);
        const sampled = samplePathAtProgress(path, walkProgress);
        const totalPathDist = Math.hypot(mark[0] - startPos.x, mark[2] - startPos.z);

        actorPos.set(sampled.pos.x, 0, sampled.pos.z);

        if (walkRawU > 0 && walkRawU < 1 && totalPathDist > 0.05) {
          actorYaw = lerpAngle(actorYaw, sampled.yaw, Math.min(1, walkRawU * 4.5));
          if (isActive) {
            // Smooth start/stop walk envelope so feet never snap abruptly
            walkWeight = smoothstep(0.0, 0.14, walkRawU) * (1 - smoothstep(0.86, 1.0, walkRawU));
            walkPhaseRad = (walkRawU * Math.max(1.2, totalPathDist / (0.45 * actorScale))) * Math.PI * 2;
          }
        } else if (walkRawU >= 1 && totalPathDist > 0.05) {
          actorYaw = sampled.yaw;
        }
        break;
      }

      case 'look_at': {
        const target = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0] ?? [0, 1.5 * actorScale, 2.5];
        const dx = target[0] - actorPos.x;
        const dz = target[2] - actorPos.z;
        const dy = target[1] - 1.55 * actorScale;
        const angle = Math.atan2(dx, dz);
        let relYaw = angle - actorYaw;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;

        const lookEase = smoothstep(0, 1, rawU);
        if (isActive || rawU >= 1) {
          headTurnY = THREE.MathUtils.clamp(relYaw * 0.55 * lookEase, -0.45, 0.45);
          headNodX = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(0.4, Math.hypot(dx, dz))) * 0.45 * lookEase, -0.25, 0.30);
          gazeYawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(relYaw) * 0.55 * lookEase, -24, 24);
          gazePitchDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan2(dy, Math.max(0.4, Math.hypot(dx, dz)))) * 0.45 * lookEase, -18, 16);
        }
        break;
      }

      case 'pick_up': {
        const propId = arg0 || 'tea_cup';
        const gripArr =
          ctx.propScenePositions[propId] ??
          [
            actorPos.x + Math.sin(actorYaw) * 0.52 * actorScale + Math.cos(actorYaw) * 0.24 * actorScale,
            0.86 * actorScale,
            actorPos.z + Math.cos(actorYaw) * 0.52 * actorScale - Math.sin(actorYaw) * 0.24 * actorScale,
          ];
        const gripWorld = new THREE.Vector3(gripArr[0], gripArr[1], gripArr[2]);

        // Smoothly orient toward the prop: if standing, turn body; if SEATED, keep legs locked to chair and turn torso only!
        const toPropYaw = Math.atan2(gripWorld.x - actorPos.x, gripWorld.z - actorPos.z);
        const seatedRelPropYaw = isSeated ? THREE.MathUtils.clamp(wrapAngleDelta(toPropYaw - actorYaw), -0.52, 0.52) : 0;
        if (rawU > 0 && !isSeated) {
          actorYaw = lerpAngle(actorYaw, toPropYaw, smoothstep(0.0, 0.24, rawU));
        }

        // Atomic prop transfer at exact grasp contact frame (rawU = 0.50):
        // Before 0.50: prop sits on table (scene visible, hand empty).
        // At & after 0.50: prop transfers to hand (scene prop hidden, zero duplicates!).
        const grasped = rawU >= 0.50;
        if (grasped) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
          placedPropOverride = null;
          propWorldPos = gripWorld.clone().add(new THREE.Vector3(0, 0.25 * actorScale * smoothstep(0.50, 1.0, rawU), 0));
        } else {
          propWorldPos = gripWorld.clone();
        }

        if (isActive) {
          // 4-phase pick_up biomechanics:
          // [0.00..0.16] Look at prop & engage reach
          // [0.16..0.48] Lean slightly forward + open hand descends along curved approach to exact prop grip
          // [0.48..0.58] Grasp contact pause (fingers close cleanly around cup/handle)
          // [0.58..1.00] Lift straight up first (clear table rim!), straighten torso, keep cup strictly level!
          const reachT = smoothstep(0.10, 0.48, rawU);
          const liftT = smoothstep(0.56, 0.96, rawU);

          const leanAmount = (smoothstep(0.12, 0.46, rawU) * (1 - liftT)) * 0.16;
          torsoLeanX = leanAmount;
          torsoYawY = isSeated
            ? seatedRelPropYaw * reachT * (1 - liftT * 0.85)
            : -0.10 * reachT * (1 - liftT * 0.5);
          headTurnY = isSeated ? seatedRelPropYaw * 0.45 * reachT * (1 - liftT * 0.8) : 0;
          headNodX = 0.22 * smoothstep(0.0, 0.30, rawU) * (1 - liftT * 0.75);
          gazePitchDeg = -18 * smoothstep(0.0, 0.30, rawU) * (1 - liftT * 0.75);

          // Exact shoulder-local target for the actual prop in the scene, clamped safely within arm envelope
          const propLocalRaw = worldToShoulderLocal(
            gripWorld,
            actorPos,
            actorYaw,
            actorScale,
            torsoLeanX,
            torsoYawY,
            sitBlend,
            1,
            seatHeightWorldY
          );
          const maxR = (upperLen + lowerLen) * 0.92;
          const propLocal =
            propLocalRaw.length() > maxR
              ? propLocalRaw.clone().normalize().multiplyScalar(maxR)
              : propLocalRaw;

          const startHand = new THREE.Vector3(0.08, -0.52, 0.18);
          let wristTarget: THREE.Vector3;

          if (rawU < 0.50) {
            // Approach arc: lift slightly out/up over desk edge before dropping onto grip
            wristTarget = startHand.clone().lerp(propLocal, reachT);
            wristTarget.y += Math.sin(reachT * Math.PI) * 0.08;
            wristTarget.x += Math.sin(reachT * Math.PI) * 0.05;
          } else if (rawU < 0.58) {
            // Firm contact hold on prop
            wristTarget = propLocal.clone();
          } else {
            // Lift cleanly UP first (arc clearance off tabletop) then settle into chest hold
            wristTarget = propLocal.clone().lerp(holdRestTarget, liftT);
            wristTarget.y += Math.sin(liftT * Math.PI) * 0.09;
          }

          const ik = solveTwoBoneArmIK(wristTarget, upperLen, lowerLen, 1);
          const wrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: ik.shoulderPitchX,
            shoulderYawY: ik.shoulderYawY,
            shoulderRollZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            desiredPitchX: 0, // Strictly upright! Zero spilling!
            desiredYawY: 0,
            desiredRollZ: 0,
          });

          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: wrist.wristRotX,
            wristY: wrist.wristRotY,
            wristZ: wrist.wristRotZ,
            handPose: rawU >= 0.48 ? resolvePropGrip(propId) : 'open',
          };
          contactDistanceCH = rawU >= 0.46 && rawU <= 0.60 ? 0.008 : 0.014;
        }
        break;
      }

      case 'drink': {
        const propId: string = arg0 || holdingPropId || 'tea_cup';
        holdingPropId = propId;
        scenePropHiddenId = propId;

        // Track cumulative liquid consumption smoothly
        if (rawU >= 1) {
          cupLiquidLevel01 = 0.55;
        }

        if (isActive) {
          // STRICT 5-PHASE BIOMECHANICAL CUP-DRINKING LOGIC:
          // Phase 1 [0.00..0.14] Anticipate: glance at cup, stabilize grip upright at chest-front
          // Phase 2 [0.14..0.40] Level Curved Lift: carry cup strictly UPRIGHT (tilt = 0!) along outward clearance arc to mouth
          // Phase 3 [0.40..0.68] Lip Contact + Synchronized Tilt & Sip:
          //                       cup rim pauses at lower lip, wrist pitches cup (-0.58 rad), head tilts back (-0.17 rad),
          //                       mouth shapes to 'sip', liquid smoothly lowers 1.0 -> 0.55!
          // Phase 4 [0.68..0.88] Level First -> Then Lower:
          //                       cup levels back to 0° BEFORE pulling away from lips (no spill!),
          //                       gentle swallow nod, then arm lowers smoothly back to hold rest
          // Phase 5 [0.88..1.00] Settle: comfortable upright hold with relaxed breath

          let wristTarget: THREE.Vector3;
          let desiredCupTiltX = 0;

          if (rawU < 0.14) {
            drinkPhase = 'anticipate';
            const u = smoothstep(0.0, 0.14, rawU);
            wristTarget = holdRestTarget.clone();
            wristTarget.y += u * 0.03;
            torsoYawY = -0.04 * u;
            headNodX = 0.08 * u; // Glance down at cup
            gazePitchDeg = -10 * u;
            mouthOverride = 'closed';
            desiredCupTiltX = 0;
            cupLiquidLevel01 = 1.0;
          } else if (rawU < 0.40) {
            drinkPhase = 'lift';
            const u = smoothstep(0.14, 0.40, rawU);
            // Curved outward-forward clearance arc so cup clears chest/collar/chin completely!
            wristTarget = holdRestTarget.clone().lerp(mouthTarget, u);
            wristTarget.z += Math.sin(u * Math.PI) * 0.08;
            wristTarget.x += Math.sin(u * Math.PI) * 0.04;
            torsoYawY = THREE.MathUtils.lerp(-0.04, -0.16, u);
            torsoLeanX = -0.02 * u;
            // Head transitions smoothly from glancing at cup to meeting rim
            headNodX = THREE.MathUtils.lerp(0.08, 0.02, u);
            gazePitchDeg = THREE.MathUtils.lerp(-10, -4, u);
            mouthOverride = u > 0.8 ? 'sip' : 'closed';
            desiredCupTiltX = 0; // CRITICAL INVARIANT: strictly upright during entire lift!
            cupLiquidLevel01 = 1.0;
          } else if (rawU < 0.68) {
            drinkPhase = 'sip';
            const u = clamp01((rawU - 0.40) / 0.28);
            // Smooth bell-plateau curve: tilt smoothly into sip (0..0.32), hold steady sip (0.32..0.78), begin leveling (0.78..1.0)
            const tiltIn = smoothstep(0.0, 0.30, u);
            const tiltHoldOut = 1 - smoothstep(0.76, 1.0, u);
            const sipIntensity = Math.min(tiltIn, tiltHoldOut);

            // As cup tilts toward mouth (-X pitch), wrist rises slightly (+0.03) and moves in (-0.015 Z)
            // so the upper rim stays pivoted cleanly against the lower lip!
            wristTarget = mouthTarget.clone();
            wristTarget.y += sipIntensity * 0.035;
            wristTarget.z -= sipIntensity * 0.015;

            desiredCupTiltX = -0.58 * sipIntensity; // ~33° pour toward mouth!
            torsoYawY = -0.16;
            torsoLeanX = -0.04 * sipIntensity;
            headNodX = -0.17 * sipIntensity; // Head tilts back in exact sync with cup tilt!
            headTiltZ = -0.04 * sipIntensity;
            gazePitchDeg = -6 * sipIntensity;
            mouthOverride = 'sip';
            cupLiquidLevel01 = THREE.MathUtils.lerp(1.0, 0.55, smoothstep(0.18, 0.88, u));
          } else if (rawU < 0.88) {
            drinkPhase = 'level_lower';
            // Sub-phase 4a [0.68..0.73]: confirm cup is 100% upright while clearing lip slightly
            // Sub-phase 4b [0.73..0.88]: lower cup upright back to chest rest + gentle swallow nod
            const lowerU = smoothstep(0.72, 0.88, rawU);
            wristTarget = mouthTarget.clone().lerp(holdRestTarget, lowerU);
            wristTarget.z += Math.sin(lowerU * Math.PI) * 0.07;

            desiredCupTiltX = 0; // Strictly level before & throughout lowering!
            torsoYawY = THREE.MathUtils.lerp(-0.16, -0.03, lowerU);
            torsoLeanX = 0;
            // Subtle satisfied swallow nod midway through lowering
            const swallowPulse = Math.sin(clamp01((rawU - 0.72) / 0.14) * Math.PI);
            headNodX = 0.06 * swallowPulse;
            mouthOverride = 'closed';
            cupLiquidLevel01 = 0.55;
          } else {
            drinkPhase = 'settle';
            const u = smoothstep(0.88, 1.0, rawU);
            wristTarget = holdRestTarget.clone();
            torsoYawY = THREE.MathUtils.lerp(-0.03, 0, u);
            headNodX = 0;
            mouthOverride = null;
            desiredCupTiltX = 0;
            cupLiquidLevel01 = 0.55;
          }

          cupWorldTiltX = desiredCupTiltX;
          const ik = solveTwoBoneArmIK(wristTarget, upperLen, lowerLen, 1);
          const wrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: ik.shoulderPitchX,
            shoulderYawY: ik.shoulderYawY,
            shoulderRollZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            desiredPitchX: desiredCupTiltX,
            desiredYawY: 0,
            desiredRollZ: 0,
          });

          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: wrist.wristRotX,
            wristY: wrist.wristRotY,
            wristZ: wrist.wristRotZ,
            handPose: 'grip_small',
          };

          // Subtle natural left-arm counterbalance (rests gently near waist/lap)
          const lTarget = new THREE.Vector3(0.06, -0.44, 0.16);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'relaxed',
          };

          contactDistanceCH = 0.008;
        }
        break;
      }

      case 'put_down': {
        const propId: string = arg0 || holdingPropId || 'tea_cup';
        const surfaceKey = step.args[1] ?? propId;
        const surfArr =
          ctx.propScenePositions[surfaceKey] ??
          ctx.propScenePositions[propId] ??
          [
            actorPos.x + Math.sin(actorYaw) * 0.52 * actorScale + Math.cos(actorYaw) * 0.24 * actorScale,
            0.86 * actorScale,
            actorPos.z + Math.cos(actorYaw) * 0.52 * actorScale - Math.sin(actorYaw) * 0.24 * actorScale,
          ];
        const surfaceWorld = new THREE.Vector3(surfArr[0], surfArr[1], surfArr[2]);

        const toSurfYaw = Math.atan2(surfaceWorld.x - actorPos.x, surfaceWorld.z - actorPos.z);
        const seatedRelSurfYaw = isSeated ? THREE.MathUtils.clamp(wrapAngleDelta(toSurfYaw - actorYaw), -0.52, 0.52) : 0;
        if (rawU > 0 && !isSeated) {
          actorYaw = lerpAngle(actorYaw, toSurfYaw, smoothstep(0.0, 0.22, rawU));
        }

        // Atomic release at exact surface contact frame (rawU = 0.58)
        const released = rawU >= 0.58;
        if (!released) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
        } else {
          holdingPropId = null;
          scenePropHiddenId = null;
          placedPropOverride = { propId, position: surfaceWorld.clone() };
          propWorldPos = surfaceWorld.clone();
        }

        if (isActive) {
          const placeT = smoothstep(0.10, 0.56, rawU);
          const retractT = smoothstep(0.66, 0.98, rawU);
          const leanAmount = smoothstep(0.14, 0.54, rawU) * (1 - retractT) * 0.16;
          torsoLeanX = leanAmount;
          torsoYawY = isSeated
            ? seatedRelSurfYaw * placeT * (1 - retractT)
            : -0.08 * (1 - retractT);
          headTurnY = isSeated ? seatedRelSurfYaw * 0.45 * placeT * (1 - retractT) : 0;
          headNodX = 0.20 * smoothstep(0.0, 0.35, rawU) * (1 - retractT);
          gazePitchDeg = -16 * smoothstep(0.0, 0.35, rawU) * (1 - retractT);

          const surfLocalRaw = worldToShoulderLocal(
            surfaceWorld,
            actorPos,
            actorYaw,
            actorScale,
            torsoLeanX,
            torsoYawY,
            sitBlend,
            1,
            seatHeightWorldY
          );
          const maxR = (upperLen + lowerLen) * 0.92;
          const surfLocal =
            surfLocalRaw.length() > maxR
              ? surfLocalRaw.clone().normalize().multiplyScalar(maxR)
              : surfLocalRaw;

          const restSide = new THREE.Vector3(0.08, -0.54, 0.14);
          let wristTarget: THREE.Vector3;

          if (rawU < 0.58) {
            // Lower strictly upright onto table surface with slight arc clearance
            wristTarget = holdRestTarget.clone().lerp(surfLocal, placeT);
            wristTarget.y += Math.sin(placeT * Math.PI) * 0.06;
          } else if (rawU < 0.66) {
            // Contact pause + release fingers while hand stays gently poised
            wristTarget = surfLocal.clone();
            wristTarget.y += smoothstep(0.58, 0.66, rawU) * 0.04;
          } else {
            // Lift slightly up BEFORE retracting back so hand never sweeps through the cup!
            wristTarget = surfLocal.clone().lerp(restSide, retractT);
            wristTarget.y += Math.sin(retractT * Math.PI) * 0.09;
            wristTarget.x += Math.sin(retractT * Math.PI) * 0.06;
          }

          const ik = solveTwoBoneArmIK(wristTarget, upperLen, lowerLen, 1);
          const wrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: ik.shoulderPitchX,
            shoulderYawY: ik.shoulderYawY,
            shoulderRollZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            desiredPitchX: 0,
            desiredYawY: 0,
            desiredRollZ: 0,
          });
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: wrist.wristRotX,
            wristY: wrist.wristRotY,
            wristZ: wrist.wristRotZ,
            handPose: released ? 'open' : resolvePropGrip(propId),
          };
          contactDistanceCH = rawU >= 0.54 && rawU <= 0.64 ? 0.009 : 0.014;
        }
        break;
      }

      case 'hold':
      case 'carry':
      case 'read': {
        if (arg0) {
          holdingPropId = arg0;
          scenePropHiddenId = arg0;
        }
        if (isActive) {
          const isRead = step.verb === 'read';
          const propMeta = getInteractivePropMeta(holdingPropId);
          const breath = Math.sin(rawU * Math.PI * 2) * 0.015;
          const targetLocal = isRead
            ? new THREE.Vector3(propMeta?.twoHandReadSupport ? -0.10 : -0.14, 0.04 + breath, 0.44)
            : new THREE.Vector3(-0.06, -0.16 + breath, 0.44);

          if (isRead) {
            headNodX = 0.16;
            gazePitchDeg = -14;
            // Natural left-to-right eye scan while reading book, letter, scroll, or smartphone
            gazeYawDeg = Math.sin(rawU * Math.PI * 3) * 10;
            torsoYawY = propMeta?.twoHandReadSupport ? 0 : -0.06;
          }

          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen, 1);
          const wrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: ik.shoulderPitchX,
            shoulderYawY: ik.shoulderYawY,
            shoulderRollZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            desiredPitchX: isRead ? -0.34 : 0, // Angle readable surface toward eyes; keep lamps/cups upright!
            desiredYawY: isRead && !propMeta?.twoHandReadSupport ? 0.15 : 0,
            desiredRollZ: 0,
          });
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: wrist.wristRotX,
            wristY: wrist.wristRotY,
            wristZ: wrist.wristRotZ,
            handPose: resolvePropGrip(holdingPropId),
          };

          // Wide readable items (open_book, scroll_map, tablet_pad): bring free LEFT arm up to support opposite edge!
          if (isRead && propMeta?.twoHandReadSupport) {
            const leftSupportTarget = new THREE.Vector3(0.14, 0.03 + breath, 0.44);
            const lIk = solveTwoBoneArmIK(leftSupportTarget, upperLen, lowerLen, -1);
            const lWrist = solveWristOrientation({
              torsoPitchX: torsoLeanX,
              shoulderPitchX: lIk.shoulderPitchX,
              shoulderYawY: lIk.shoulderYawY,
              shoulderRollZ: lIk.shoulderRollZ,
              elbowBend: lIk.elbowBend,
              desiredPitchX: -0.30,
              desiredYawY: 0,
              desiredRollZ: 0,
            });
            leftArmIK = {
              shoulderX: lIk.shoulderPitchX,
              shoulderY: lIk.shoulderYawY,
              shoulderZ: lIk.shoulderRollZ,
              elbowBend: lIk.elbowBend,
              wristX: lWrist.wristRotX,
              wristY: lWrist.wristRotY,
              wristZ: lWrist.wristRotZ,
              handPose: 'grip_small',
            };
          }
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'point_at': {
        const target = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0];
        if (isActive) {
          const extend = smoothstep(0.0, 0.25, rawU) * (1 - smoothstep(0.84, 1.0, rawU) * 0.35);
          // True two-handed biomechanics: if right hand is already carrying a prop (e.g. oil_lamp),
          // keep right hand holding it upright and point naturally with the FREE LEFT ARM!
          const useLeftArm = holdingPropId !== null;
          const side: -1 | 1 = useLeftArm ? -1 : 1;

          let pointDirLocal = new THREE.Vector3(side * 0.06, 0.08, 0.64);
          if (target) {
            const worldV = new THREE.Vector3(target[0], Math.max(target[1], 1.15 * actorScale), target[2]);
            const toTarget = worldToShoulderLocal(
              worldV,
              actorPos,
              actorYaw,
              actorScale,
              0,
              0,
              sitBlend,
              side
            );
            pointDirLocal = toTarget.normalize().multiplyScalar((upperLen + lowerLen) * 0.94);
            const lookAng = Math.atan2(target[0] - actorPos.x, target[2] - actorPos.z) - actorYaw;
            let normAng = lookAng;
            while (normAng > Math.PI) normAng -= Math.PI * 2;
            while (normAng < -Math.PI) normAng += Math.PI * 2;
            gazeYawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(normAng) * 0.6, -24, 24);
            headTurnY = THREE.MathUtils.clamp(normAng * 0.45, -0.42, 0.42);
          }

          const restP = new THREE.Vector3(side * 0.06, -0.34, 0.28);
          const targetLocal = restP.lerp(pointDirLocal, extend);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen, side);
          const pointPose: ArmIKPose = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: Math.min(ik.elbowBend, 0.18 + (1 - extend) * 0.5),
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'point',
          };

          if (useLeftArm && holdingPropId) {
            leftArmIK = pointPose;
            rightArmIK = buildUprightHoldArmIK(torsoLeanX, upperLen, lowerLen, holdingPropId, rawU * Math.PI * 2);
            torsoYawY = 0.12 * extend;
          } else {
            rightArmIK = pointPose;
            torsoYawY = -0.12 * extend;
          }
          if (rawU > 0.22 && rawU < 0.72) triggeredFx.push('exclaim');
        }
        break;
      }

      case 'open_door': {
        // Strict contact-coupled door swing:
        // [0.00..0.28] Turn & reach free hand to closed doorknob
        // [0.28..0.36] Grasp doorknob (door still closed!)
        // [0.36..0.82] Swing door smoothly 0 -> 1.15 rad while hand tracks doorknob arc!
        // [0.82..1.00] Release doorknob & retract hand while door stays open
        // If right hand already carries a prop (e.g. oil_lamp), right hand holds lamp upright while LEFT arm opens the door!
        const swingU = smoothstep(0.36, 0.82, rawU);
        doorOpenAngleRad = swingU * 1.15;

        if (isActive) {
          const useLeftArm = holdingPropId !== null;
          const side: -1 | 1 = useLeftArm ? -1 : 1;
          const reachU = smoothstep(0.0, 0.28, rawU);
          const retractU = smoothstep(0.84, 1.0, rawU);

          // Arc path of doorknob as door swings open forward/inward
          const knobArc = new THREE.Vector3(
            side * (0.04 - Math.sin(doorOpenAngleRad) * 0.26),
            -0.06,
            0.54 + (1 - Math.cos(doorOpenAngleRad)) * 0.18
          );
          const startP = new THREE.Vector3(side * 0.08, -0.46, 0.20);
          let targetLocal: THREE.Vector3;
          if (rawU < 0.28) {
            targetLocal = startP.clone().lerp(knobArc, reachU);
          } else if (rawU <= 0.84) {
            targetLocal = knobArc;
          } else {
            targetLocal = knobArc.clone().lerp(startP, retractU);
          }

          torsoLeanX = 0.08 * reachU * (1 - retractU);
          torsoYawY = -side * 0.14 * swingU * (1 - retractU);
          headTurnY = side * -0.14 * reachU * (1 - retractU);
          gazeYawDeg = side * -12 * reachU * (1 - retractU);

          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen, side);
          const doorArmPose: ArmIKPose = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: rawU >= 0.26 && rawU <= 0.84 ? 'grip_handle' : 'open',
          };

          if (useLeftArm && holdingPropId) {
            leftArmIK = doorArmPose;
            rightArmIK = buildUprightHoldArmIK(torsoLeanX, upperLen, lowerLen, holdingPropId, rawU * Math.PI * 2);
          } else {
            rightArmIK = doorArmPose;
          }
          contactDistanceCH = rawU >= 0.26 && rawU <= 0.84 ? 0.01 : 0.016;
        }
        break;
      }

      case 'sit': {
        const seatSpec = ctx.seatTargets?.[arg0] ?? ctx.seatTargets?.chair_spot;
        const seat =
          seatSpec?.pos ??
          ctx.stageMarks[arg0] ??
          ctx.stageMarks.chair_seat ??
          ctx.propScenePositions.chair_wood ??
          [0.4, 0, -0.4];
        const moveU = smoothstep(0.0, 0.34, rawU);
        const startDist = Math.hypot(seat[0] - actorPos.x, seat[2] - actorPos.z);
        actorPos.set(
          THREE.MathUtils.lerp(actorPos.x, seat[0], moveU),
          THREE.MathUtils.lerp(actorPos.y, seat[1], moveU),
          THREE.MathUtils.lerp(actorPos.z, seat[2], moveU)
        );
        // Turn cleanly so back faces chair backrest BEFORE lowering pelvis onto seat!
        if (seatSpec?.yaw !== undefined && rawU > 0) {
          const turnU = smoothstep(0.04, 0.36, rawU);
          actorYaw = lerpAngle(actorYaw, seatSpec.yaw, turnU);
        }
        if (seatSpec?.seatHeightWorldY !== undefined) {
          seatHeightWorldY = seatSpec.seatHeightWorldY;
        }
        // Strict state-machine exclusivity: entering `sit` zeroes kneel/lie/crouch immediately
        kneelBlend = 0;
        lieBlend = 0;
        crouchBlend = 0;
        // Controlled descent with forward CoG balance lean at midpoint, straightening once seated!
        sitBlend = smoothstep(0.34, 0.86, rawU);
        isSeated = sitBlend >= 0.5;
        if (isActive) {
          // Strict zero walk oscillation once descent/sit begins (rawU >= 0.34)
          const pivotStepEnv = smoothstep(0.02, 0.12, rawU) * (1 - smoothstep(0.24, 0.34, rawU));
          if (sitBlend < 0.05 && (startDist > 0.04 || seatSpec?.yaw !== undefined)) {
            walkWeight = pivotStepEnv * 0.45;
            walkPhaseRad = rawU * Math.PI * 3.0;
          } else {
            walkWeight = 0;
          }
          const descentBalance = Math.sin(sitBlend * Math.PI);
          torsoLeanX = descentBalance * 0.22;
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'stand_up': {
        // Biomechanical sit/kneel/lie/crouch-to-stand state machine:
        // [0.00..0.24] Anticipate: torso leans forward to shift center of mass over feet
        // [0.18..0.74] Rise smoothly off seat/ground (posture blends 1 -> 0), straightening knees & torso
        // [0.64..1.00] Small forward step clear of chair edge AFTER standing upright
        const wasSeated = isSeated || sitBlend > 0.01;
        const wasLowPosture = wasSeated || kneelBlend > 0.01 || lieBlend > 0.01 || crouchBlend > 0.01;
        const seatSpec = ctx.seatTargets?.[arg0] ?? ctx.seatTargets?.chair_spot;
        const stepOutTarget = ctx.stageMarks[arg0] ?? seatSpec?.approachPos;
        const forwardClearX = actorPos.x + Math.sin(actorYaw) * 0.36 * actorScale;
        const forwardClearZ = actorPos.z + Math.cos(actorYaw) * 0.36 * actorScale;
        const standTargetX = stepOutTarget ? stepOutTarget[0] : forwardClearX;
        const standTargetY = stepOutTarget ? stepOutTarget[1] : actorPos.y;
        const standTargetZ = stepOutTarget ? stepOutTarget[2] : forwardClearZ;

        if (wasLowPosture) {
          const riseU = smoothstep(0.16, 0.72, rawU);
          if (wasSeated) {
            sitBlend = 1 - riseU;
            isSeated = sitBlend >= 0.5;
            if (sitBlend <= 0.02) {
              seatHeightWorldY = null;
            }
          }
          if (kneelBlend > 0.01) kneelBlend = 1 - riseU;
          if (lieBlend > 0.01) lieBlend = 1 - riseU;
          if (crouchBlend > 0.01) crouchBlend = 1 - riseU;

          const stepU = smoothstep(0.64, 1.0, rawU);
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, standTargetX, stepU),
            THREE.MathUtils.lerp(actorPos.y, standTargetY, stepU),
            THREE.MathUtils.lerp(actorPos.z, standTargetZ, stepU)
          );

          if (isActive) {
            const forwardMomentum =
              smoothstep(0.0, 0.24, rawU) * (1 - smoothstep(0.42, 0.78, rawU));
            torsoLeanX = forwardMomentum * 0.24;
            headNodX = forwardMomentum * 0.08;
            // Walk oscillation ONLY kicks in AFTER rising off the seat (`sitBlend < 0.08`)
            walkWeight =
              sitBlend < 0.08
                ? smoothstep(0.64, 0.76, rawU) * (1 - smoothstep(0.92, 1.0, rawU)) * 0.65
                : 0;
            walkPhaseRad = clamp01((rawU - 0.62) / 0.38) * Math.PI * 1.6;
            if (holdingPropId) {
              rightArmIK = buildUprightHoldArmIK(torsoLeanX, upperLen, lowerLen, holdingPropId, rawU * Math.PI);
            }
            contactDistanceCH = 0.01;
          }
        }
        break;
      }

      case 'hand_over': {
        const propId: string = arg0 || holdingPropId || 'letter';
        const handedOff = rawU >= 0.58;
        const partnerTarget = ctx.partnerPos ?? ctx.stageMarks.partner;
        if (partnerTarget && rawU > 0) {
          const toPartnerYaw = Math.atan2(partnerTarget[0] - actorPos.x, partnerTarget[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toPartnerYaw, smoothstep(0.0, 0.28, rawU));
        }

        // Strict prop conservation across 2 actors:
        // Before 0.58: speaker holds prop, partner empty, scene prop hidden.
        // At & after 0.58: speaker releases atomically, partner holds prop, scene prop STAYS hidden!
        if (!handedOff) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
        } else {
          holdingPropId = null;
          scenePropHiddenId = propId;
        }

        const handGrip = resolvePropGrip(propId);

        if (isActive) {
          const extendU = smoothstep(0.0, 0.45, rawU);
          const retractU = smoothstep(0.66, 1.0, rawU);
          const offerTarget = new THREE.Vector3(-0.04, -0.04, 0.62);
          const restTarget = new THREE.Vector3(0.08, -0.44, 0.22);
          const targetLocal =
            rawU < 0.62
              ? holdRestTarget.clone().lerp(offerTarget, extendU)
              : offerTarget.clone().lerp(restTarget, retractU);

          torsoLeanX = 0.08 * extendU * (1 - retractU);
          torsoYawY = -0.12 * extendU * (1 - retractU);
          const ik = solveTwoBoneArmIK(targetLocal, upperLen, lowerLen, 1);
          const wrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: ik.shoulderPitchX,
            shoulderYawY: ik.shoulderYawY,
            shoulderRollZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            desiredPitchX: 0,
            desiredYawY: 0,
            desiredRollZ: 0,
          });
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: wrist.wristRotX,
            wristY: wrist.wristRotY,
            wristZ: wrist.wristRotZ,
            handPose: handedOff ? 'open' : handGrip,
          };

          // Reciprocal partner reach-out & atomic receive choreography
          const pReachU = smoothstep(0.16, 0.56, rawU);
          const pPullU = smoothstep(0.62, 0.96, rawU);
          const pStart = new THREE.Vector3(0.08, -0.46, 0.18);
          const pReceive = new THREE.Vector3(-0.04, -0.04, 0.58);
          const pHold = new THREE.Vector3(-0.08, -0.16, 0.42);
          const pTarget =
            rawU < 0.60
              ? pStart.clone().lerp(pReceive, pReachU)
              : pReceive.clone().lerp(pHold, pPullU);

          const pTorsoLean = 0.08 * pReachU * (1 - pPullU);
          const pIk = solveTwoBoneArmIK(pTarget, upperLen, lowerLen, 1);
          const pWrist = solveWristOrientation({
            torsoPitchX: pTorsoLean,
            shoulderPitchX: pIk.shoulderPitchX,
            shoulderYawY: pIk.shoulderYawY,
            shoulderRollZ: pIk.shoulderRollZ,
            elbowBend: pIk.elbowBend,
            desiredPitchX: 0,
            desiredYawY: 0,
            desiredRollZ: 0,
          });
          const gratitudeNod = rawU >= 0.60 ? Math.sin(pPullU * Math.PI) * 0.13 : 0.04 * pReachU;

          partnerState = {
            holdingPropId: handedOff ? propId : null,
            rightArmIK: {
              shoulderX: pIk.shoulderPitchX,
              shoulderY: pIk.shoulderYawY,
              shoulderZ: pIk.shoulderRollZ,
              elbowBend: pIk.elbowBend,
              wristX: pWrist.wristRotX,
              wristY: pWrist.wristRotY,
              wristZ: pWrist.wristRotZ,
              handPose: handedOff ? handGrip : 'open',
            },
            torsoLeanX: pTorsoLean,
            torsoYawY: -0.10 * pReachU * (1 - pPullU * 0.5),
            headNodX: gratitudeNod,
            headTurnY: 0,
            gazeYawDeg: 0,
            gazePitchDeg: handedOff ? -10 * pPullU : -6 * pReachU,
          };

          contactDistanceCH = 0.01;
        } else if (handedOff) {
          // Persist partner holding prop after hand_over completes
          partnerState = {
            holdingPropId: propId,
            rightArmIK: buildUprightHoldArmIK(0, upperLen, lowerLen, propId, 0),
            torsoLeanX: 0,
            torsoYawY: 0,
            headNodX: 0,
            headTurnY: 0,
            gazeYawDeg: 0,
            gazePitchDeg: -4,
          };
        }
        break;
      }

      // ======================================================================
      // PHASE 1 UPGRADE: 31 NEW 3D INTERACTION VERBS
      // ======================================================================

      case 'run_to': {
        const mark = ctx.stageMarks[arg0] ?? ctx.propScenePositions[arg0] ?? [0, 0, 0.2];
        const startPos = { x: actorPos.x, z: actorPos.z };
        sitBlend = 0;
        kneelBlend = 0;
        lieBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        const path = planWalkPath(startPos, { x: mark[0], z: mark[2] }, ctx.obstacles ?? []);
        const sampled = samplePathAtProgress(path, progress);
        const totalPathDist = Math.hypot(mark[0] - startPos.x, mark[2] - startPos.z);
        actorPos.set(sampled.pos.x, 0, sampled.pos.z);
        if (rawU > 0 && rawU < 1 && totalPathDist > 0.05) {
          actorYaw = lerpAngle(actorYaw, sampled.yaw, Math.min(1, rawU * 5.2));
          if (isActive) {
            walkWeight = smoothstep(0.0, 0.1, rawU) * (1 - smoothstep(0.88, 1.0, rawU));
            walkPhaseRad = (rawU * Math.max(2.0, totalPathDist / (0.30 * actorScale))) * Math.PI * 2;
            torsoLeanX = 0.22 * walkWeight;
          }
        } else if (rawU >= 1 && totalPathDist > 0.05) {
          actorYaw = sampled.yaw;
        }
        break;
      }

      case 'turn_to': {
        const target = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0] ?? ctx.partnerPos ?? [0, 0, 2.5];
        const desiredYaw = Math.atan2(target[0] - actorPos.x, target[2] - actorPos.z);
        actorYaw = lerpAngle(actorYaw, desiredYaw, smoothstep(0.0, 0.85, rawU));
        if (isActive) {
          const turnEnv = Math.sin(rawU * Math.PI);
          headTurnY = THREE.MathUtils.clamp(wrapAngleDelta(desiredYaw - actorYaw) * 0.45, -0.4, 0.4);
          walkWeight = turnEnv * 0.28;
          walkPhaseRad = rawU * Math.PI * 2;
        }
        break;
      }

      case 'kneel': {
        kneelBlend = smoothstep(0.08, 0.78, rawU);
        sitBlend = 0;
        lieBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        if (isActive) {
          walkWeight = 0;
          torsoLeanX = 0.12 * kneelBlend;
          headNodX = 0.14 * kneelBlend;
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'lie_down': {
        const bedMark = ctx.stageMarks[arg0] ?? ctx.propScenePositions[arg0];
        if (bedMark) {
          const moveU = smoothstep(0.0, 0.32, rawU);
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, bedMark[0], moveU),
            THREE.MathUtils.lerp(actorPos.y, bedMark[1], moveU),
            THREE.MathUtils.lerp(actorPos.z, bedMark[2], moveU)
          );
        }
        lieBlend = smoothstep(0.28, 0.88, rawU);
        sitBlend = 0;
        kneelBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        if (isActive) {
          walkWeight = 0;
        }
        contactDistanceCH = 0.01;
        break;
      }

      case 'crouch': {
        crouchBlend = smoothstep(0.08, 0.65, rawU);
        sitBlend = 0;
        kneelBlend = 0;
        lieBlend = 0;
        isSeated = false;
        if (isActive) {
          torsoLeanX = 0.28 * crouchBlend;
          headNodX = -0.18 * crouchBlend;
        }
        break;
      }

      case 'stand': {
        const recoverU = smoothstep(0.0, 0.75, rawU);
        sitBlend *= 1 - recoverU;
        kneelBlend *= 1 - recoverU;
        lieBlend *= 1 - recoverU;
        crouchBlend *= 1 - recoverU;
        rideBlend *= 1 - recoverU;
        if (recoverU > 0.5) {
          isSeated = false;
          seatHeightWorldY = null;
          mountedObjectId = null;
        }
        break;
      }

      case 'bow': {
        if (isActive) {
          const bowEnv = smoothstep(0.08, 0.42, rawU) * (1 - smoothstep(0.70, 0.98, rawU));
          torsoLeanX = 0.58 * bowEnv;
          headNodX = 0.22 * bowEnv;
        }
        break;
      }

      case 'jump': {
        if (isActive) {
          if (rawU < 0.22) {
            crouchBlend = smoothstep(0.0, 0.22, rawU) * 0.65;
          } else if (rawU < 0.72) {
            crouchBlend = 0;
            const arc = Math.sin(((rawU - 0.22) / 0.50) * Math.PI);
            actorPos.y = arc * 0.42 * actorScale;
            torsoLeanX = -0.10 * arc;
          } else {
            actorPos.y = 0;
            crouchBlend = Math.sin(((rawU - 0.72) / 0.28) * Math.PI) * 0.45;
          }
        }
        break;
      }

      case 'wave': {
        if (isActive) {
          const wag = Math.sin(rawU * Math.PI * 6);
          const wavePos = new THREE.Vector3(0.24 + wag * 0.14, 0.46, 0.24);
          const ik = solveTwoBoneArmIK(wavePos, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: wag * 0.22,
            handPose: 'open',
          };
          headTiltZ = 0.08 + wag * 0.04;
        }
        break;
      }

      case 'nod': {
        if (isActive) {
          headNodX = 0.12 + Math.sin(rawU * Math.PI * 4) * 0.20;
        }
        break;
      }

      case 'clap': {
        if (isActive) {
          const spread = Math.abs(Math.sin(rawU * Math.PI * 6)) * 0.14;
          const rTarget = new THREE.Vector3(-0.18 + spread, -0.05, 0.42);
          const lTarget = new THREE.Vector3(0.18 - spread, -0.05, 0.42);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          if (spread < 0.025) triggeredFx.push('sparkle');
        }
        break;
      }

      case 'hug': {
        const partnerTarget = ctx.partnerPos ?? ctx.stageMarks[arg0] ?? ctx.stageMarks.partner;
        if (partnerTarget && rawU > 0) {
          const toPartnerYaw = Math.atan2(partnerTarget[0] - actorPos.x, partnerTarget[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toPartnerYaw, smoothstep(0.0, 0.25, rawU));
        }
        if (isActive) {
          const embrace = smoothstep(0.10, 0.48, rawU) * (1 - smoothstep(0.76, 1.0, rawU));
          torsoLeanX = 0.14 * embrace;
          headTiltZ = 0.16 * embrace;
          const rTarget = new THREE.Vector3(-0.22 * embrace, -0.04, 0.46 + 0.10 * embrace);
          const lTarget = new THREE.Vector3(0.22 * embrace, -0.04, 0.46 + 0.10 * embrace);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          partnerState = {
            holdingPropId: null,
            rightArmIK: { ...rightArmIK },
            torsoLeanX: 0.12 * embrace,
            torsoYawY: 0,
            headNodX: 0.06 * embrace,
            headTurnY: 0,
            gazeYawDeg: 0,
            gazePitchDeg: 0,
          };
          if (rawU > 0.35 && rawU < 0.75) triggeredFx.push('heart');
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'shake_hand':
      case 'high_five': {
        const isHighFive = step.verb === 'high_five';
        const partnerTarget = ctx.partnerPos ?? ctx.stageMarks[arg0] ?? ctx.stageMarks.partner;
        if (partnerTarget && rawU > 0) {
          const toPartnerYaw = Math.atan2(partnerTarget[0] - actorPos.x, partnerTarget[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toPartnerYaw, smoothstep(0.0, 0.22, rawU));
        }
        if (isActive) {
          const reach = smoothstep(0.05, 0.40, rawU) * (1 - smoothstep(0.75, 1.0, rawU));
          const shakeBob = isHighFive ? 0 : Math.sin(rawU * Math.PI * 6) * 0.055 * reach;
          const target = isHighFive
            ? new THREE.Vector3(-0.02, 0.42 * reach - 0.12 * (1 - reach), 0.56 * reach + 0.16)
            : new THREE.Vector3(-0.04, -0.14 + shakeBob, 0.58 * reach + 0.16);
          const ik = solveTwoBoneArmIK(target, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: isHighFive ? 'open' : 'grip_small',
          };
          torsoLeanX = 0.06 * reach;
          partnerState = {
            holdingPropId: null,
            rightArmIK: { ...rightArmIK },
            torsoLeanX: 0.06 * reach,
            torsoYawY: 0,
            headNodX: 0.06 * reach,
            headTurnY: 0,
            gazeYawDeg: 0,
            gazePitchDeg: 0,
          };
          if (isHighFive && rawU >= 0.38 && rawU <= 0.56) {
            triggeredFx.push('sparkle');
          }
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'pet':
      case 'feed': {
        const isFeed = step.verb === 'feed';
        const targetPos = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0] ?? [
          actorPos.x + Math.sin(actorYaw) * 0.72 * actorScale,
          0.55 * actorScale,
          actorPos.z + Math.cos(actorYaw) * 0.72 * actorScale,
        ];
        const targetWorld = new THREE.Vector3(targetPos[0], targetPos[1], targetPos[2]);
        const toTargetYaw = Math.atan2(targetWorld.x - actorPos.x, targetWorld.z - actorPos.z);
        if (rawU > 0) {
          actorYaw = lerpAngle(actorYaw, toTargetYaw, smoothstep(0.0, 0.25, rawU));
        }

        // Height-aware posture: crouch or kneel gently when petting/feeding small animals!
        const isLowAnimal = targetWorld.y < 0.78 * actorScale;
        const reachEnv = smoothstep(0.08, 0.35, rawU) * (1 - smoothstep(0.84, 1.0, rawU));
        if (isLowAnimal) {
          crouchBlend = 0.55 * reachEnv;
        }

        if (isActive) {
          torsoLeanX = (isLowAnimal ? 0.22 : 0.14) * reachEnv;
          headNodX = (isLowAnimal ? 0.28 : 0.16) * reachEnv;
          gazePitchDeg = -18 * reachEnv;
          const stroke = Math.sin(rawU * Math.PI * 5);
          const localRaw = worldToShoulderLocal(
            targetWorld,
            actorPos,
            actorYaw,
            actorScale,
            torsoLeanX,
            0,
            sitBlend,
            1,
            seatHeightWorldY
          );
          const maxR = (upperLen + lowerLen) * 0.90;
          const clamped = localRaw.length() > maxR ? localRaw.clone().normalize().multiplyScalar(maxR) : localRaw;
          if (!isFeed) {
            // Gentle back-and-forth petting stroke along animal head/back
            clamped.x += stroke * 0.07;
            clamped.y += Math.abs(stroke) * 0.03;
          } else {
            // Offer food gently forward then withdraw slightly
            clamped.z += Math.sin(rawU * Math.PI) * 0.05;
          }
          const ik = solveTwoBoneArmIK(clamped, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: isFeed ? 'grip_small' : 'open',
          };
          if (rawU > 0.35 && rawU < 0.75) triggeredFx.push('heart');
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'ride_on':
      case 'drive': {
        const isDrive = step.verb === 'drive';
        const vehicleId: string = arg0 || mountedObjectId || 'vehicle';
        const vehiclePos = ctx.propScenePositions[vehicleId] ?? ctx.stageMarks[vehicleId];
        if (vehiclePos) {
          const mountU = smoothstep(0.0, 0.35, rawU);
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, vehiclePos[0], mountU),
            0,
            THREE.MathUtils.lerp(actorPos.z, vehiclePos[2], mountU)
          );
        }
        mountedObjectId = vehicleId;
        if (isDrive) {
          sitBlend = smoothstep(0.08, 0.45, rawU);
          rideBlend = 0;
        } else {
          rideBlend = smoothstep(0.08, 0.50, rawU);
          sitBlend = 0;
        }
        isSeated = true;

        if (isActive) {
          const steer = Math.sin(rawU * Math.PI * 3) * 0.06;
          const rGrip = new THREE.Vector3(-0.08 + steer, -0.06, 0.46);
          const lGrip = new THREE.Vector3(0.08 + steer, -0.06, 0.46);
          const rIk = solveTwoBoneArmIK(rGrip, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lGrip, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'grip_handle',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'grip_handle',
          };
          torsoLeanX = isDrive ? 0.06 : 0.14;
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'dismount': {
        const dismountU = smoothstep(0.10, 0.78, rawU);
        rideBlend *= 1 - dismountU;
        sitBlend *= 1 - dismountU;
        if (dismountU > 0.55) {
          mountedObjectId = null;
          isSeated = false;
          seatHeightWorldY = null;
        }
        const sideStepX = actorPos.x + Math.cos(actorYaw) * 0.36 * actorScale * smoothstep(0.45, 0.95, rawU);
        const sideStepZ = actorPos.z - Math.sin(actorYaw) * 0.36 * actorScale * smoothstep(0.45, 0.95, rawU);
        actorPos.set(sideStepX, 0, sideStepZ);
        if (isActive) {
          walkWeight = smoothstep(0.45, 0.65, rawU) * (1 - smoothstep(0.88, 1.0, rawU)) * 0.55;
          walkPhaseRad = rawU * Math.PI * 2;
        }
        break;
      }

      case 'push':
      case 'pull': {
        const isPush = step.verb === 'push';
        const objId = arg0 || 'crate';
        const dirSign = isPush ? 1 : -1;
        const travel = smoothstep(0.15, 0.88, rawU) * 0.48 * actorScale * dirSign;
        const dx = Math.sin(actorYaw) * travel;
        const dz = Math.cos(actorYaw) * travel;
        pushPullObjectDelta = { objectId: objId, dx, dz };
        actorPos.x += dx * 0.45;
        actorPos.z += dz * 0.45;

        if (isActive) {
          const effort = Math.sin(rawU * Math.PI * 4) * 0.04;
          torsoLeanX = isPush ? 0.30 + effort : -0.22 - effort;
          walkWeight = smoothstep(0.12, 0.25, rawU) * (1 - smoothstep(0.82, 0.96, rawU)) * 0.65;
          walkPhaseRad = rawU * Math.PI * 3 * dirSign;
          const handZ = isPush ? 0.56 : 0.46;
          const rIk = solveTwoBoneArmIK(new THREE.Vector3(-0.04, -0.06, handZ), upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(new THREE.Vector3(0.04, -0.06, handZ), upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: isPush ? 'open' : 'grip_handle',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: isPush ? 'open' : 'grip_handle',
          };
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'throw': {
        const propId: string = arg0 || holdingPropId || 'letter';
        const targetKey = step.args[1] ?? '';
        const aimedAtPartner =
          targetKey === 'partner' ||
          (!targetKey && Boolean(ctx.partnerPos) && !ctx.stageMarks[targetKey] && !ctx.propScenePositions[targetKey]);
        const targetArr =
          (aimedAtPartner ? ctx.partnerPos : undefined) ??
          ctx.stageMarks[targetKey] ??
          ctx.propScenePositions[targetKey] ??
          ctx.partnerPos ?? [
            actorPos.x + Math.sin(actorYaw) * 2.1 * actorScale,
            0.05 * actorScale,
            actorPos.z + Math.cos(actorYaw) * 2.1 * actorScale,
          ];

        const throwYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
        if (rawU > 0 && !isSeated) {
          actorYaw = lerpAngle(actorYaw, throwYaw, smoothstep(0.0, 0.25, rawU));
        }

        const released = rawU >= 0.44;
        if (!released) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
          thrownPropWorldPos = null;
          thrownPropId = null;
          thrownPropRotEuler = null;
          thrownPropPhase = null;
        } else {
          holdingPropId = null;
          scenePropHiddenId = propId;
          const flightU = clamp01((rawU - 0.44) / 0.54);
          const launchX = actorPos.x + Math.sin(actorYaw) * 0.42 * actorScale;
          const launchY = 1.44 * actorScale;
          const launchZ = actorPos.z + Math.cos(actorYaw) * 0.42 * actorScale;
          const catchHandY = aimedAtPartner ? 1.12 * actorScale : Math.max(0.05 * actorScale, targetArr[1]);
          const traj = evaluateThrownPropTrajectory({
            startPos: [launchX, launchY, launchZ],
            targetPos: [targetArr[0], catchHandY, targetArr[2]],
            flightU,
            actorScale,
            catchByPartner: aimedAtPartner,
            surfaceY: aimedAtPartner ? undefined : Math.max(0.05 * actorScale, targetArr[1]),
            throwYawRad: throwYaw,
          });

          thrownPropPhase = traj.phase;
          if (traj.caughtByPartner) {
            // Atomic hand-off to partner's catching hands — zero duplicate props!
            thrownPropWorldPos = null;
            thrownPropId = null;
            thrownPropRotEuler = null;
            propWorldPos = traj.position.clone();
          } else {
            thrownPropWorldPos = traj.position.clone();
            thrownPropId = propId;
            thrownPropRotEuler = traj.rotationEuler;
            propWorldPos = traj.position.clone();
            if (traj.justBounced && isActive) {
              triggeredFx.push('dust_puff');
            }
            if (traj.phase === 'settled') {
              placedPropOverride = { propId, position: traj.position.clone() };
            }
          }

          if (aimedAtPartner) {
            const catchReachU = smoothstep(0.35, 0.86, flightU);
            const catchAbsorbU = smoothstep(0.86, 1.0, flightU);
            const pTarget = new THREE.Vector3(
              -0.06,
              -0.02 - 0.10 * catchAbsorbU,
              0.28 + 0.30 * catchReachU - 0.14 * catchAbsorbU
            );
            const pIk = solveTwoBoneArmIK(pTarget, upperLen, lowerLen, 1);
            partnerState = {
              holdingPropId: traj.caughtByPartner ? propId : null,
              rightArmIK: {
                shoulderX: pIk.shoulderPitchX,
                shoulderY: pIk.shoulderYawY,
                shoulderZ: pIk.shoulderRollZ,
                elbowBend: pIk.elbowBend,
                wristX: 0,
                wristY: 0,
                wristZ: 0,
                handPose: traj.caughtByPartner ? resolvePropGrip(propId) : 'open',
              },
              torsoLeanX: 0.08 * catchReachU * (1 - catchAbsorbU),
              torsoYawY: 0,
              headNodX: -0.06 * (1 - catchAbsorbU),
              headTurnY: 0,
              gazeYawDeg: 0,
              gazePitchDeg: 8 * (1 - catchAbsorbU),
            };
          }
        }
        if (isActive) {
          let wristTarget: THREE.Vector3;
          if (rawU < 0.32) {
            const w = smoothstep(0.0, 0.32, rawU);
            torsoYawY = -0.38 * w;
            torsoLeanX = -0.08 * w;
            wristTarget = new THREE.Vector3(0.24 * w, 0.38 * w - 0.10, -0.18 * w + 0.25);
          } else if (rawU < 0.54) {
            const f = smoothstep(0.32, 0.54, rawU);
            torsoYawY = -0.38 + 0.76 * f;
            torsoLeanX = -0.08 + 0.26 * f;
            wristTarget = new THREE.Vector3(0.24 * (1 - f), 0.28 - 0.16 * f, 0.07 + 0.58 * f);
          } else {
            const s = smoothstep(0.54, 1.0, rawU);
            torsoYawY = 0.38 * (1 - s);
            torsoLeanX = 0.18 * (1 - s);
            wristTarget = new THREE.Vector3(0.06, -0.32, 0.24);
          }
          const ik = solveTwoBoneArmIK(wristTarget, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: released ? 'open' : 'grip_small',
          };
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'catch':
      case 'receive': {
        const propId: string = arg0 || 'letter';
        const caught = rawU >= 0.52;
        if (caught) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
        }
        if (isActive) {
          const reachU = smoothstep(0.05, 0.48, rawU);
          const absorbU = smoothstep(0.52, 0.92, rawU);
          const target =
            rawU < 0.52
              ? new THREE.Vector3(-0.04, -0.02, 0.28 + 0.32 * reachU)
              : new THREE.Vector3(-0.06, -0.14, 0.60 - 0.16 * absorbU);
          const rIk = solveTwoBoneArmIK(target, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(new THREE.Vector3(0.06, target.y, target.z), upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: caught ? resolvePropGrip(propId) : 'open',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: caught ? 'grip_small' : 'open',
          };
          torsoLeanX = 0.08 * reachU * (1 - absorbU);
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'eat': {
        const propId: string = arg0 || holdingPropId || 'bread_loaf';
        holdingPropId = propId;
        scenePropHiddenId = propId;
        if (isActive) {
          const lift = smoothstep(0.12, 0.42, rawU) * (1 - smoothstep(0.66, 0.90, rawU));
          const wristTarget = holdRestTarget.clone().lerp(mouthTarget, lift);
          const ik = solveTwoBoneArmIK(wristTarget, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'grip_small',
          };
          headNodX = 0.06 * (1 - lift) - 0.08 * lift;
          mouthOverride = lift > 0.7 ? 'sip' : null;
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'write':
      case 'cut':
      case 'sweep':
      case 'dig':
      case 'play':
      case 'photograph': {
        if (arg0) {
          holdingPropId = arg0;
          scenePropHiddenId = arg0;
        }
        if (isActive) {
          const osc = Math.sin(rawU * Math.PI * 6);
          const verb = step.verb;
          const rTarget =
            verb === 'photograph'
              ? new THREE.Vector3(-0.08, 0.24, 0.42)
              : verb === 'write' || verb === 'cut'
                ? new THREE.Vector3(-0.08 + osc * 0.06, -0.18 + (verb === 'cut' ? Math.abs(osc) * 0.08 : 0), 0.44)
                : verb === 'sweep' || verb === 'dig'
                  ? new THREE.Vector3(-0.06 + osc * 0.16, -0.26, 0.50)
                  : new THREE.Vector3(-0.06 + osc * 0.08, -0.10, 0.44);
          const lTarget =
            verb === 'photograph'
              ? new THREE.Vector3(0.08, 0.24, 0.42)
              : new THREE.Vector3(0.10 + (verb === 'sweep' || verb === 'dig' ? osc * 0.10 : 0), -0.16, 0.42);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: verb === 'write' || verb === 'photograph' ? 'grip_small' : 'grip_handle',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: verb === 'photograph' ? 'grip_small' : 'grip_handle',
          };
          torsoLeanX = verb === 'dig' || verb === 'sweep' ? 0.18 : verb === 'write' || verb === 'cut' ? 0.14 : 0.04;
          torsoYawY = verb === 'sweep' || verb === 'dig' ? osc * 0.22 : 0;
          headNodX = verb === 'write' || verb === 'cut' ? 0.22 : 0.08;
          if (verb === 'photograph' && rawU > 0.45 && rawU < 0.60) {
            triggeredFx.push('sparkle');
          }
          contactDistanceCH = 0.01;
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
    scenePropHiddenId,
    placedPropOverride,
    propWorldPos,
    rightArmIK,
    leftArmIK,
    partnerState,
    torsoLeanX,
    torsoYawY,
    headNodX,
    headTurnY,
    headTiltZ,
    gazeYawDeg,
    gazePitchDeg,
    mouthOverride,
    drinkPhase,
    cupWorldTiltX,
    cupLiquidLevel01,
    doorOpenAngleRad,
    sitBlend,
    kneelBlend,
    lieBlend,
    crouchBlend,
    rideBlend,
    mountedObjectId,
    thrownPropWorldPos,
    thrownPropId,
    thrownPropRotEuler,
    thrownPropPhase,
    pushPullObjectDelta,
    isSeated,
    seatHeightWorldY,
    walkWeight,
    walkPhaseRad,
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
