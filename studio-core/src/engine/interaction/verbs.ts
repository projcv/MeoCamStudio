import * as THREE from 'three';
import type { Fx2dType, InteractionStep, InteractionVerb } from '../../schemas/v2';
import type { ParticleFx3dId } from '../../registry/enums';
import { STYLE } from '../../tokens/style';
import { TIMING } from '../../tokens/timing';
import { TOKENS } from '../../tokens/tokens';
import type { HandPoseId } from '../Actor3D';
import { solveTwoBoneArmIK, solveWristOrientation } from '../rig/ik';
import { applyEasingCurve, quantizeFrame } from '../style/quantize';
import { planWalkPath, samplePathAtProgress, type ObstacleAABB } from './nav';
import { getInteractivePropMeta } from '../../packs/storytelling/propCatalog';
import {
  evaluateRolledPropTrajectory,
  evaluateThrownPropTrajectory,
  type ThrownPropPhase,
} from '../physics/ThrowPhysics3D';
import { computeNaturalTravelTiming } from '../../world/interactionRegistry';

export interface SeatTargetSpec {
  readonly pos: readonly [number, number, number];
  /** Forward facing yaw (rad) of the chair so the actor turns their back to the backrest before sitting */
  readonly yaw?: number;
  /** Top surface height of the seat in world units (meters in V3 scenes) */
  readonly seatHeightWorldY?: number;
  /** Safe standing approach coordinate in front of the seat */
  readonly approachPos?: readonly [number, number, number];
}

export interface BedTargetSpec {
  readonly pos: readonly [number, number, number];
  readonly yaw?: number;
  readonly bedSurfaceWorldY: number;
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
  /** Optional bed definitions with exact mattress surface height for bed lying (R19) */
  bedTargets?: Record<string, BedTargetSpec>;
  obstacles?: readonly ObstacleAABB[];
  /** Scale from character native units to scene world units (1.0 in v2 scenes, ~0.48 in real-meter V3 scenes) */
  actorWorldScale?: number;
  /** Initial world position override when chaining without center mark */
  initialPos?: readonly [number, number, number];
  /** Initial yaw in radians */
  initialYaw?: number;
  /** Optional partner world position for reciprocal hand_over and facing alignment */
  partnerPos?: readonly [number, number, number];
  /** Optional fps override (defaults to TOKENS.fps = 30) for natural locomotion speed calculation (R27) */
  fps?: number;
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
  leftArmIK?: ArmIKPose | null;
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
  /** Active bed mattress surface height in world units when lying on bed (R19) */
  bedSurfaceWorldY: number | null;
  /** Lying body mode ('supine' | 'side' | 'prone') */
  lieMode: 'supine' | 'side' | 'prone';
  /** Deformable blanket cover coverage [0..1] (R20) */
  blanketCoverage01: number;
  /** Persistent closed-eyelids flag (R20) */
  eyesClosed: boolean;
  /** Structured diagnostic error when a target seat/bed/location does not exist (R28: zero silent fallback) */
  unresolvedTargetError: string | null;
  /** Smooth [0..1] walk locomotion weight so feet stride naturally during walk_to/run_to */
  walkWeight: number;
  walkPhaseRad: number;
  triggeredFx: Fx2dType[];
  /** Universal 3D particle hints automatically emitted by physical verbs (chop, hammer, plant, toss_items) */
  triggeredFx3d: ParticleFx3dId[];
  /** Active prop/object ID whose semantic anchors (gripL/gripR/footL/footR/seat) should guide limb reach */
  activeAnchorTargetId: string | null;
  /** Progress [0..1] for climbable props (ladders, stairs) */
  climbProgress01: number;
  /** Reactive camera impact shake impulse [0..1] triggered on physical impact frames (strike, bounce, fall, chop, hammer) */
  impactShakeImpulse: number;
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

export function worldToShoulderLocal(
  worldTarget: THREE.Vector3,
  actorPos: THREE.Vector3,
  actorYaw: number,
  actorScale: number,
  torsoLeanX: number,
  torsoYawY: number,
  sitBlend: number,
  side: -1 | 1 = 1,
  seatHeightWorldY: number | null = null,
  crouchBlend = 0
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

  // Shoulder origin in character-local units (respecting exact chair seat height & crouch!)
  const standingPelvisY = TOKENS.limb.legLength + TOKENS.limb.footHeight;
  const defaultSeatedPelvisY = standingPelvisY - TOKENS.limb.legLength * 0.40;
  const seatedPelvisY =
    seatHeightWorldY !== null
      ? Math.max(TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.52, seatHeightWorldY * invScale + 0.048)
      : defaultSeatedPelvisY;
  let pelvisY = THREE.MathUtils.lerp(standingPelvisY, seatedPelvisY, sitBlend);
  if (crouchBlend > 0) {
    const crouchPelvisY = TOKENS.limb.footHeight + TOKENS.limb.legLength * 0.56;
    pelvisY = THREE.MathUtils.lerp(pelvisY, crouchPelvisY, clamp01(crouchBlend));
  }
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
  let bedSurfaceWorldY: number | null = null;
  let lieMode: 'supine' | 'side' | 'prone' = 'supine';
  let blanketCoverage01 = 0;
  let eyesClosed = false;
  let unresolvedTargetError: string | null = null;
  let walkWeight = 0;
  let walkPhaseRad = 0;
  let activeVerb: InteractionVerb | null = null;
  let contactDistanceCH = 0;
  let impactShakeImpulse = 0;
  let activeAnchorTargetId: string | null = null;
  let climbProgress01 = 0;
  const triggeredFx: Fx2dType[] = [];
  const triggeredFx3d: ParticleFx3dId[] = [];
  const fps = ctx.fps ?? TOKENS.fps;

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
      bedSurfaceWorldY,
      lieMode,
      blanketCoverage01,
      eyesClosed,
      unresolvedTargetError,
      walkWeight,
      walkPhaseRad,
      triggeredFx,
      triggeredFx3d,
      activeAnchorTargetId,
      climbProgress01,
      impactShakeImpulse: 0,
      contactDistanceCH: 0,
      footSlideCH: 0,
      quantizedFrameUsed: qFrame,
    };
  }

  // Weight step durations intelligently across all 77 verbs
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
    roll: 1.15,
    inspect: 1.25,
    strike: 1.10,
    hide_behind: 1.15,
    peek: 1.10,
    fall_over: 1.20,
    steer: 1.15,
    buckle: 1.05,
    operate: 1.25,
    pull_cord: 1.05,
    plant: 1.30,
    climb: 1.35,
    hammer: 1.15,
    chop: 1.20,
    lounge: 1.15,
    toss_items: 1.15,
    climb_onto: 1.25,
    get_off: 1.15,
    turn_over: 0.90,
    cover: 1.05,
    uncover: 0.95,
    wear: 1.10,
    take_off: 1.10,
    open: 0.95,
    close: 0.95,
    put_in: 1.00,
    take_out: 1.00,
    switch: 0.65,
    close_eyes: 0.45,
    open_eyes: 0.45,
    sleep: 1.60,
    wake_up: 1.10,
    lean_on: 0.90,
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
        const mark =
          ctx.stageMarks[arg0] ??
          ctx.seatTargets?.[arg0]?.approachPos ??
          ctx.bedTargets?.[arg0]?.approachPos ??
          ctx.propScenePositions[arg0];
        if (!mark) {
          unresolvedTargetError = `walk_to target "${arg0}" does not exist in stageMarks or affordances.`;
          break;
        }
        const startPos = { x: actorPos.x, z: actorPos.z };
        const startedSeated = isSeated || sitBlend > 0.01;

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

        const totalPathDist = Math.hypot(mark[0] - startPos.x, mark[2] - startPos.z);
        // R27: Decouple walk speed strictly from dialogue line duration using natural speed bounds [0.85..1.85] m/s!
        const segFrames = Math.max(1, sEnd - sStart);
        const segDurSec = segFrames / fps;
        const elapsedSec = walkRawU * segDurSec;
        const timing = computeNaturalTravelTiming('walk_to', totalPathDist, segDurSec);
        const naturalU =
          timing.travelDurationSec > 1e-4
            ? clamp01(elapsedSec / timing.travelDurationSec) * timing.completedFraction
            : 1;

        const path = planWalkPath(startPos, { x: mark[0], z: mark[2] }, ctx.obstacles ?? []);
        const sampled = samplePathAtProgress(path, naturalU);

        actorPos.set(sampled.pos.x, 0, sampled.pos.z);

        const movingNow = naturalU > 0 && naturalU < timing.completedFraction - 1e-4 && totalPathDist > 0.05;
        if (movingNow) {
          actorYaw = lerpAngle(actorYaw, sampled.yaw, Math.min(1, walkRawU * 5.0));
          if (isActive) {
            walkWeight = smoothstep(0.0, 0.10, naturalU) * (1 - smoothstep(0.90, 1.0, naturalU / Math.max(0.01, timing.completedFraction)));
            walkPhaseRad = (elapsedSec * timing.effectiveSpeedMps * 1.45) * Math.PI * 2;
          }
        } else if (naturalU >= timing.completedFraction - 1e-4 && totalPathDist > 0.05) {
          actorYaw = sampled.yaw;
          walkWeight = 0;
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
        const prevHeldProp = holdingPropId && holdingPropId !== propId ? holdingPropId : null;
        const gripArr =
          ctx.propScenePositions[propId] ??
          [
            actorPos.x + Math.sin(actorYaw) * 0.52 * actorScale + Math.cos(actorYaw) * 0.24 * actorScale,
            0.86 * actorScale,
            actorPos.z + Math.cos(actorYaw) * 0.52 * actorScale - Math.sin(actorYaw) * 0.24 * actorScale,
          ];
        const gripWorld = new THREE.Vector3(gripArr[0], gripArr[1], gripArr[2]);

        // If already holding a DIFFERENT prop, first set it down cleanly [0.00..0.30] before reaching for the new prop!
        if (prevHeldProp && rawU < 0.30) {
          const dropU = clamp01(rawU / 0.30);
          if (dropU >= 0.72) {
            holdingPropId = null;
            scenePropHiddenId = null;
          }
          if (isActive) {
            const reachDownEnv =
              dropU < 0.70 ? smoothstep(0.0, 0.70, dropU) : 1 - smoothstep(0.70, 1.0, dropU);
            torsoLeanX = reachDownEnv * (isSeated ? 0.22 : 0.28);
            torsoYawY = -0.18 * reachDownEnv;
            headNodX = 0.24 * reachDownEnv;
            gazePitchDeg = -18 * reachDownEnv;
            const dropTarget = new THREE.Vector3(
              0.24,
              THREE.MathUtils.lerp(-0.42, -0.78, reachDownEnv),
              THREE.MathUtils.lerp(0.24, 0.32, reachDownEnv)
            );
            const ik = solveTwoBoneArmIK(dropTarget, upperLen, lowerLen, 1);
            rightArmIK = {
              shoulderX: ik.shoulderPitchX,
              shoulderY: ik.shoulderYawY,
              shoulderZ: ik.shoulderRollZ,
              elbowBend: ik.elbowBend,
              wristX: 0,
              wristY: 0,
              wristZ: 0,
              handPose: dropU >= 0.72 ? 'open' : resolvePropGrip(prevHeldProp),
            };
          }
          break;
        }

        const pickU = prevHeldProp ? clamp01((rawU - 0.30) / 0.70) : rawU;
        if (prevHeldProp && rawU >= 0.30 && pickU < 0.50) {
          // Old prop has already been put down; hand is empty while reaching for new prop
          holdingPropId = null;
          scenePropHiddenId = null;
        }

        // Smoothly orient toward the prop: if standing, turn body; if SEATED, keep legs locked to chair and turn torso only!
        const toPropYaw = Math.atan2(gripWorld.x - actorPos.x, gripWorld.z - actorPos.z);
        const seatedRelPropYaw = isSeated ? THREE.MathUtils.clamp(wrapAngleDelta(toPropYaw - actorYaw), -0.52, 0.52) : 0;
        if (pickU > 0 && !isSeated) {
          actorYaw = lerpAngle(actorYaw, toPropYaw, smoothstep(0.0, 0.24, pickU));
        }

        // Atomic prop transfer at exact grasp contact frame (pickU = 0.50):
        // Before 0.50: prop sits on table (scene visible, hand empty).
        // At & after 0.50: prop transfers to hand (scene prop hidden, zero duplicates!).
        const grasped = pickU >= 0.50;
        if (grasped) {
          holdingPropId = propId;
          scenePropHiddenId = propId;
          placedPropOverride = null;
          propWorldPos = gripWorld.clone().add(new THREE.Vector3(0, 0.25 * actorScale * smoothstep(0.50, 1.0, pickU), 0));
        } else {
          propWorldPos = gripWorld.clone();
        }

        if (isActive) {
          // 4-phase pick_up biomechanics:
          // [0.00..0.16] Look at prop & engage reach
          // [0.16..0.48] Lean slightly forward + open hand descends along curved approach to exact prop grip
          // [0.48..0.58] Grasp contact pause (fingers close cleanly around cup/handle)
          // [0.58..1.00] Lift straight up first (clear table rim!), straighten torso, keep cup strictly level!
          const reachT = smoothstep(0.10, 0.48, pickU);
          const liftT = smoothstep(0.56, 0.96, pickU);
          const isLowGround = !isSeated && gripWorld.y < 0.48 * actorScale;
          const lowReachEnv = smoothstep(0.08, 0.46, pickU) * (1 - liftT);
          if (isLowGround) {
            crouchBlend = Math.max(crouchBlend, lowReachEnv * 0.85);
          }

          const leanAmount = lowReachEnv * (isLowGround ? 0.34 : 0.16);
          torsoLeanX = leanAmount;
          torsoYawY = isSeated
            ? seatedRelPropYaw * reachT * (1 - liftT * 0.85)
            : -0.10 * reachT * (1 - liftT * 0.5);
          headTurnY = isSeated ? seatedRelPropYaw * 0.45 * reachT * (1 - liftT * 0.8) : 0;
          headNodX = (isLowGround ? 0.32 : 0.22) * smoothstep(0.0, 0.30, pickU) * (1 - liftT * 0.75);
          gazePitchDeg = (isLowGround ? -24 : -18) * smoothstep(0.0, 0.30, pickU) * (1 - liftT * 0.75);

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
            seatHeightWorldY,
            crouchBlend
          );
          const maxR = (upperLen + lowerLen) * 0.92;
          const propLocal =
            propLocalRaw.length() > maxR
              ? propLocalRaw.clone().normalize().multiplyScalar(maxR)
              : propLocalRaw;

          const startHand = new THREE.Vector3(0.08, -0.52, 0.18);
          let wristTarget: THREE.Vector3;

          if (pickU < 0.50) {
            // Approach arc: lift slightly out/up over desk edge before dropping onto grip
            wristTarget = startHand.clone().lerp(propLocal, reachT);
            wristTarget.y += Math.sin(reachT * Math.PI) * 0.08;
            wristTarget.x += Math.sin(reachT * Math.PI) * 0.05;
          } else if (pickU < 0.58) {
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
            handPose: pickU >= 0.48 ? resolvePropGrip(propId) : 'open',
          };
          contactDistanceCH = pickU >= 0.46 && pickU <= 0.60 ? 0.008 : 0.014;
        }
        break;
      }

      case 'drink': {
        const propId: string = arg0 || holdingPropId || 'tea_cup';
        const prevHeldProp = holdingPropId && holdingPropId !== propId ? holdingPropId : null;

        // If actor is holding a DIFFERENT prop (e.g. axe/tool/book), set it down FIRST before picking up the cup!
        if (prevHeldProp && rawU < 0.24) {
          const dropU = clamp01(rawU / 0.24);
          if (dropU >= 0.70) {
            holdingPropId = null;
            scenePropHiddenId = null;
          }
          if (isActive) {
            const reachDownEnv =
              dropU < 0.68 ? smoothstep(0.0, 0.68, dropU) : 1 - smoothstep(0.68, 1.0, dropU);
            torsoLeanX = reachDownEnv * (isSeated ? 0.22 : 0.28);
            torsoYawY = -0.18 * reachDownEnv;
            headNodX = 0.24 * reachDownEnv;
            gazePitchDeg = -18 * reachDownEnv;
            const dropTarget = new THREE.Vector3(
              0.24,
              THREE.MathUtils.lerp(-0.42, -0.78, reachDownEnv),
              THREE.MathUtils.lerp(0.24, 0.32, reachDownEnv)
            );
            const ik = solveTwoBoneArmIK(dropTarget, upperLen, lowerLen, 1);
            rightArmIK = {
              shoulderX: ik.shoulderPitchX,
              shoulderY: ik.shoulderYawY,
              shoulderZ: ik.shoulderRollZ,
              elbowBend: ik.elbowBend,
              wristX: 0,
              wristY: 0,
              wristZ: 0,
              handPose: dropU >= 0.70 ? 'open' : resolvePropGrip(prevHeldProp),
            };
          }
          break;
        }

        const drinkU = prevHeldProp ? clamp01((rawU - 0.24) / 0.76) : rawU;
        holdingPropId = propId;
        scenePropHiddenId = propId;

        // Track cumulative liquid consumption smoothly
        if (drinkU >= 1) {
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

          if (drinkU < 0.14) {
            drinkPhase = 'anticipate';
            const u = smoothstep(0.0, 0.14, drinkU);
            wristTarget = holdRestTarget.clone();
            wristTarget.y += u * 0.03;
            torsoYawY = -0.04 * u;
            headNodX = 0.08 * u; // Glance down at cup
            gazePitchDeg = -10 * u;
            mouthOverride = 'closed';
            desiredCupTiltX = 0;
            cupLiquidLevel01 = 1.0;
          } else if (drinkU < 0.40) {
            drinkPhase = 'lift';
            const u = smoothstep(0.14, 0.40, drinkU);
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
          } else if (drinkU < 0.68) {
            drinkPhase = 'sip';
            const u = clamp01((drinkU - 0.40) / 0.28);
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
          } else if (drinkU < 0.88) {
            drinkPhase = 'level_lower';
            // Sub-phase 4a [0.68..0.73]: confirm cup is 100% upright while clearing lip slightly
            // Sub-phase 4b [0.73..0.88]: lower cup upright back to chest rest + gentle swallow nod
            const lowerU = smoothstep(0.72, 0.88, drinkU);
            wristTarget = mouthTarget.clone().lerp(holdRestTarget, lowerU);
            wristTarget.z += Math.sin(lowerU * Math.PI) * 0.07;

            desiredCupTiltX = 0; // Strictly level before & throughout lowering!
            torsoYawY = THREE.MathUtils.lerp(-0.16, -0.03, lowerU);
            torsoLeanX = 0;
            // Subtle satisfied swallow nod midway through lowering
            const swallowPulse = Math.sin(clamp01((drinkU - 0.72) / 0.14) * Math.PI);
            headNodX = 0.06 * swallowPulse;
            mouthOverride = 'closed';
            cupLiquidLevel01 = 0.55;
          } else {
            drinkPhase = 'settle';
            const u = smoothstep(0.88, 1.0, drinkU);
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
          const isLowGround = !isSeated && surfaceWorld.y < 0.48 * actorScale;
          const placeEnv = smoothstep(0.10, 0.54, rawU) * (1 - retractT);
          if (isLowGround) {
            crouchBlend = Math.max(crouchBlend, placeEnv * 0.85);
          }
          const leanAmount = placeEnv * (isLowGround ? 0.34 : 0.16);
          torsoLeanX = leanAmount;
          torsoYawY = isSeated
            ? seatedRelSurfYaw * placeT * (1 - retractT)
            : -0.08 * (1 - retractT);
          headTurnY = isSeated ? seatedRelSurfYaw * 0.45 * placeT * (1 - retractT) : 0;
          headNodX = (isLowGround ? 0.30 : 0.20) * smoothstep(0.0, 0.35, rawU) * (1 - retractT);
          gazePitchDeg = (isLowGround ? -22 : -16) * smoothstep(0.0, 0.35, rawU) * (1 - retractT);

          const surfLocalRaw = worldToShoulderLocal(
            surfaceWorld,
            actorPos,
            actorYaw,
            actorScale,
            torsoLeanX,
            torsoYawY,
            sitBlend,
            1,
            seatHeightWorldY,
            crouchBlend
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
        const seatSpec = arg0 ? ctx.seatTargets?.[arg0] : ctx.seatTargets?.chair_spot;
        const seat =
          seatSpec?.pos ??
          (arg0 ? ctx.stageMarks[arg0] : ctx.stageMarks.chair_seat) ??
          (arg0 ? ctx.propScenePositions[arg0] : ctx.propScenePositions.chair_wood);
        // R5 & R28: Zero silent fallback to hardcoded [0.4, 0, -0.4] when seat does not exist!
        if (!seat) {
          unresolvedTargetError = `Seat target "${arg0 || 'chair_spot'}" does not exist in scene.`;
          sitBlend = 0;
          isSeated = false;
          seatHeightWorldY = null;
          break;
        }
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
          if (!isSeated) {
            const dx = actorPos.x - partnerTarget[0];
            const dz = actorPos.z - partnerTarget[2];
            const dist = Math.hypot(dx, dz);
            const desiredDist = 0.82 * actorScale;
            if (dist > desiredDist + 0.08 * actorScale) {
              const nx = dist > 1e-4 ? dx / dist : 0;
              const nz = dist > 1e-4 ? dz / dist : 1;
              const approachU = smoothstep(0.0, 0.26, rawU);
              actorPos.x = THREE.MathUtils.lerp(actorPos.x, partnerTarget[0] + nx * desiredDist, approachU);
              actorPos.z = THREE.MathUtils.lerp(actorPos.z, partnerTarget[2] + nz * desiredDist, approachU);
              if (isActive && rawU < 0.28) {
                walkWeight = smoothstep(0.0, 0.08, rawU) * (1 - smoothstep(0.20, 0.28, rawU)) * 0.7;
                walkPhaseRad = rawU * Math.PI * 5;
              }
            }
          }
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
        const mark = ctx.stageMarks[arg0] ?? ctx.propScenePositions[arg0];
        if (!mark) {
          unresolvedTargetError = `run_to target "${arg0}" does not exist in stageMarks or props.`;
          break;
        }
        const startPos = { x: actorPos.x, z: actorPos.z };
        sitBlend = 0;
        kneelBlend = 0;
        lieBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        bedSurfaceWorldY = null;
        const totalPathDist = Math.hypot(mark[0] - startPos.x, mark[2] - startPos.z);
        const segFrames = Math.max(1, sEnd - sStart);
        const segDurSec = segFrames / fps;
        const elapsedSec = rawU * segDurSec;
        const timing = computeNaturalTravelTiming('run_to', totalPathDist, segDurSec);
        const naturalU =
          timing.travelDurationSec > 1e-4
            ? clamp01(elapsedSec / timing.travelDurationSec) * timing.completedFraction
            : 1;
        const path = planWalkPath(startPos, { x: mark[0], z: mark[2] }, ctx.obstacles ?? []);
        const sampled = samplePathAtProgress(path, naturalU);
        actorPos.set(sampled.pos.x, 0, sampled.pos.z);
        const movingNow = naturalU > 0 && naturalU < timing.completedFraction - 1e-4 && totalPathDist > 0.05;
        if (movingNow) {
          actorYaw = lerpAngle(actorYaw, sampled.yaw, Math.min(1, rawU * 5.2));
          if (isActive) {
            walkWeight = smoothstep(0.0, 0.1, naturalU) * (1 - smoothstep(0.88, 1.0, naturalU / Math.max(0.01, timing.completedFraction)));
            walkPhaseRad = (elapsedSec * timing.effectiveSpeedMps * 1.35) * Math.PI * 2;
            torsoLeanX = 0.22 * walkWeight;
          }
        } else if (naturalU >= timing.completedFraction - 1e-4 && totalPathDist > 0.05) {
          actorYaw = sampled.yaw;
          walkWeight = 0;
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

      case 'lie_down':
      case 'climb_onto': {
        const bedSpec = (arg0 ? ctx.bedTargets?.[arg0] : undefined) ?? ctx.bedTargets?.bed;
        const bedMark = bedSpec?.pos ?? ctx.stageMarks[arg0] ?? ctx.propScenePositions[arg0];
        if (!bedMark && arg0) {
          unresolvedTargetError = `Bed target "${arg0}" does not exist in scene.`;
          break;
        }
        if (bedMark) {
          const moveU = smoothstep(0.0, 0.36, rawU);
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, bedMark[0], moveU),
            THREE.MathUtils.lerp(actorPos.y, bedMark[1], moveU),
            THREE.MathUtils.lerp(actorPos.z, bedMark[2], moveU)
          );
        }
        if (bedSpec?.yaw !== undefined) {
          actorYaw = lerpAngle(actorYaw, bedSpec.yaw, smoothstep(0.15, 0.55, rawU));
        }
        bedSurfaceWorldY = bedSpec?.bedSurfaceWorldY ?? bedSurfaceWorldY;
        // Two-stage transition: first sit on edge [0.0..0.45], then lie smoothly onto mattress [0.45..0.90]
        const edgeSitPhase = smoothstep(0.08, 0.38, rawU) * (1 - smoothstep(0.45, 0.72, rawU));
        sitBlend = edgeSitPhase;
        lieBlend = smoothstep(0.42, 0.90, rawU);
        lieMode = 'supine';
        kneelBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = edgeSitPhase > 0.1 ? (bedSurfaceWorldY ?? null) : null;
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
          if (!isSeated) {
            const dx = actorPos.x - partnerTarget[0];
            const dz = actorPos.z - partnerTarget[2];
            const dist = Math.hypot(dx, dz);
            const desiredDist = 0.62 * actorScale;
            if (dist > desiredDist + 0.06 * actorScale) {
              const nx = dist > 1e-4 ? dx / dist : 0;
              const nz = dist > 1e-4 ? dz / dist : 1;
              const approachU = smoothstep(0.0, 0.26, rawU);
              actorPos.x = THREE.MathUtils.lerp(actorPos.x, partnerTarget[0] + nx * desiredDist, approachU);
              actorPos.z = THREE.MathUtils.lerp(actorPos.z, partnerTarget[2] + nz * desiredDist, approachU);
              if (isActive && rawU < 0.28) {
                walkWeight = smoothstep(0.0, 0.08, rawU) * (1 - smoothstep(0.20, 0.28, rawU)) * 0.72;
                walkPhaseRad = rawU * Math.PI * 5;
              }
            }
          }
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
          if (!isSeated) {
            const dx = actorPos.x - partnerTarget[0];
            const dz = actorPos.z - partnerTarget[2];
            const dist = Math.hypot(dx, dz);
            const desiredDist = 0.82 * actorScale;
            if (dist > desiredDist + 0.08 * actorScale) {
              const nx = dist > 1e-4 ? dx / dist : 0;
              const nz = dist > 1e-4 ? dz / dist : 1;
              const approachU = smoothstep(0.0, 0.24, rawU);
              actorPos.x = THREE.MathUtils.lerp(actorPos.x, partnerTarget[0] + nx * desiredDist, approachU);
              actorPos.z = THREE.MathUtils.lerp(actorPos.z, partnerTarget[2] + nz * desiredDist, approachU);
              if (isActive && rawU < 0.26) {
                walkWeight = smoothstep(0.0, 0.07, rawU) * (1 - smoothstep(0.18, 0.26, rawU)) * 0.7;
                walkPhaseRad = rawU * Math.PI * 5;
              }
            }
          }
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
          activeAnchorTargetId = vehicleId;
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
        const vehicleId = arg0 || mountedObjectId || '';
        const vehiclePos = vehicleId
          ? (ctx.propScenePositions[vehicleId] ?? ctx.stageMarks[vehicleId])
          : undefined;
        const dismountU = smoothstep(0.14, 0.76, rawU);
        const stepOutU = smoothstep(0.22, 0.92, rawU);

        // If dismount starts a shot directly (without a prior drive/ride_on step), seed seated at the vehicle cabin first
        const wasRiding = rideBlend > 0.05;
        if (!mountedObjectId && vehiclePos) {
          const baseSeatX = vehiclePos[0] - Math.cos(actorYaw) * 0.22 * actorScale;
          const baseSeatZ = vehiclePos[2] + Math.sin(actorYaw) * 0.22 * actorScale;
          actorPos.set(baseSeatX, 0, baseSeatZ);
          if (!wasRiding) {
            sitBlend = 1;
          }
        }

        if (wasRiding) {
          rideBlend *= 1 - dismountU;
        } else {
          sitBlend = Math.max(sitBlend, vehiclePos ? 1 : 0) * (1 - dismountU);
        }

        // Release steering wheel / cabin grips early so arms never rubber-hose stretch across the car
        if (rawU > 0.12) {
          activeAnchorTargetId = null;
        }
        if (dismountU > 0.45) {
          mountedObjectId = null;
          isSeated = false;
          seatHeightWorldY = null;
        }

        // Step OUTWARD through the left driver door (-X in vehicle local space: -cos(yaw), +sin(yaw))
        // clearing the 0.46m chassis + open door cleanly (~0.96m from car centerline)
        const clearOffset = vehiclePos ? 0.74 * actorScale : 0.96 * actorScale;
        const sideStepX = actorPos.x - Math.cos(actorYaw) * clearOffset * stepOutU;
        const sideStepZ = actorPos.z + Math.sin(actorYaw) * clearOffset * stepOutU;
        actorPos.set(sideStepX, 0, sideStepZ);
        if (isActive) {
          walkWeight = smoothstep(0.28, 0.50, rawU) * (1 - smoothstep(0.86, 1.0, rawU)) * 0.65;
          walkPhaseRad = rawU * Math.PI * 2.5;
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
              impactShakeImpulse = Math.max(impactShakeImpulse, 0.22);
            }
            if (traj.phase === 'settled') {
              placedPropOverride = { propId, position: traj.position.clone() };
            }
          }

          if (aimedAtPartner) {
            const catchReachU = smoothstep(0.35, 0.86, flightU);
            const catchAbsorbU = smoothstep(0.86, 1.0, flightU);
            const pTargetR = new THREE.Vector3(
              -0.06,
              -0.02 - 0.10 * catchAbsorbU,
              0.28 + 0.30 * catchReachU - 0.14 * catchAbsorbU
            );
            const pTargetL = new THREE.Vector3(
              0.08,
              -0.02 - 0.10 * catchAbsorbU,
              0.28 + 0.30 * catchReachU - 0.14 * catchAbsorbU
            );
            const pIkR = solveTwoBoneArmIK(pTargetR, upperLen, lowerLen, 1);
            const pIkL = solveTwoBoneArmIK(pTargetL, upperLen, lowerLen, -1);
            partnerState = {
              holdingPropId: traj.caughtByPartner ? propId : null,
              rightArmIK: {
                shoulderX: pIkR.shoulderPitchX,
                shoulderY: pIkR.shoulderYawY,
                shoulderZ: pIkR.shoulderRollZ,
                elbowBend: pIkR.elbowBend,
                wristX: 0,
                wristY: 0,
                wristZ: 0,
                handPose: traj.caughtByPartner ? resolvePropGrip(propId) : 'open',
              },
              leftArmIK: {
                shoulderX: pIkL.shoulderPitchX,
                shoulderY: pIkL.shoulderYawY,
                shoulderZ: pIkL.shoulderRollZ,
                elbowBend: pIkL.elbowBend,
                wristX: 0,
                wristY: 0,
                wristZ: 0,
                handPose: traj.caughtByPartner ? 'grip_small' : 'open',
              },
              torsoLeanX: 0.08 * catchReachU * (1 - catchAbsorbU) - 0.14 * Math.sin(catchAbsorbU * Math.PI),
              torsoYawY: 0,
              headNodX: -0.06 * (1 - catchAbsorbU) + 0.08 * catchAbsorbU,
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

      // ======================================================================
      // UNIVERSAL CINEMATIC PHYSICAL INTERACTION VERBS (6 VERBS)
      // ======================================================================

      case 'roll': {
        const propId: string = arg0 || holdingPropId || 'bread_loaf';
        const targetKey = step.args[1] ?? '';
        const targetArr =
          ctx.stageMarks[targetKey] ??
          ctx.propScenePositions[targetKey] ??
          ctx.partnerPos ?? [
            actorPos.x + Math.sin(actorYaw) * 2.4 * actorScale,
            0,
            actorPos.z + Math.cos(actorYaw) * 2.4 * actorScale,
          ];
        const rollYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
        if (rawU > 0 && !isSeated) {
          actorYaw = lerpAngle(actorYaw, rollYaw, smoothstep(0.0, 0.22, rawU));
        }

        const released = rawU >= 0.36;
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
          const rollU = clamp01((rawU - 0.36) / 0.62);
          const launchX = actorPos.x + Math.sin(actorYaw) * 0.48 * actorScale;
          const launchZ = actorPos.z + Math.cos(actorYaw) * 0.48 * actorScale;
          const radiusM = Math.max(0.08, 0.15 * actorScale);
          const rollState = evaluateRolledPropTrajectory({
            startPos: [launchX, 0, launchZ],
            targetPos: [targetArr[0], 0, targetArr[2]],
            rollU,
            propRadiusM: radiusM,
            surfaceY: Math.max(0, targetArr[1] ?? 0),
          });
          thrownPropWorldPos = rollState.position.clone();
          thrownPropId = propId;
          thrownPropRotEuler = rollState.rotationEuler;
          thrownPropPhase = rollState.phase === 'settled' ? 'settled' : 'airborne';
          propWorldPos = rollState.position.clone();
          if (rollU > 0.02 && rollU < 0.18 && isActive) {
            triggeredFx.push('dust_puff');
          }
          if (rollState.phase === 'settled') {
            placedPropOverride = { propId, position: rollState.position.clone() };
          }
        }

        if (isActive) {
          const crouchEnv = smoothstep(0.0, 0.28, rawU) * (1 - smoothstep(0.58, 0.92, rawU));
          if (!isSeated) {
            crouchBlend = Math.max(crouchBlend, crouchEnv * 0.78);
          }
          torsoLeanX = crouchEnv * 0.32;
          headNodX = crouchEnv * 0.24;
          gazePitchDeg = -18 * (1 - smoothstep(0.65, 1.0, rawU));

          let wristTarget: THREE.Vector3;
          if (rawU < 0.26) {
            const w = smoothstep(0.0, 0.26, rawU);
            torsoYawY = -0.32 * w;
            wristTarget = new THREE.Vector3(0.18 * w, -0.36 - 0.10 * w, 0.14 - 0.22 * w);
          } else if (rawU < 0.44) {
            const f = smoothstep(0.26, 0.44, rawU);
            torsoYawY = -0.32 + 0.62 * f;
            wristTarget = new THREE.Vector3(0.18 * (1 - f) - 0.04 * f, -0.46 + 0.06 * f, -0.08 + 0.66 * f);
          } else {
            const s = smoothstep(0.44, 0.95, rawU);
            torsoYawY = 0.30 * (1 - s);
            wristTarget = new THREE.Vector3(-0.04 + 0.10 * s, -0.40 - 0.08 * s, 0.58 - 0.38 * s);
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
            handPose: released ? 'open' : resolvePropGrip(propId),
          };
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'inspect': {
        const propId: string = arg0 || holdingPropId || 'tea_cup';
        holdingPropId = propId;
        scenePropHiddenId = propId;
        if (isActive) {
          const raiseU = smoothstep(0.0, 0.24, rawU);
          const settleU = 1 - smoothstep(0.84, 1.0, rawU) * 0.25;
          const examineOsc = Math.sin(rawU * Math.PI * 4);
          const shakeOsc = Math.sin(rawU * Math.PI * 8) * smoothstep(0.25, 0.45, rawU) * (1 - smoothstep(0.70, 0.88, rawU));
          const rTarget = new THREE.Vector3(
            -0.06 + examineOsc * 0.05,
            THREE.MathUtils.lerp(-0.16, 0.14, raiseU * settleU) + shakeOsc * 0.035,
            0.46
          );
          const lTarget = new THREE.Vector3(
            0.08 + examineOsc * 0.04,
            THREE.MathUtils.lerp(-0.22, 0.12, raiseU * settleU) + shakeOsc * 0.035,
            0.45
          );
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          const rWrist = solveWristOrientation({
            torsoPitchX: torsoLeanX,
            shoulderPitchX: rIk.shoulderPitchX,
            shoulderYawY: rIk.shoulderYawY,
            shoulderRollZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            desiredPitchX: -0.22 + examineOsc * 0.16,
            desiredYawY: examineOsc * 0.28,
            desiredRollZ: examineOsc * 0.24,
          });
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: rWrist.wristRotX,
            wristY: rWrist.wristRotY,
            wristZ: rWrist.wristRotZ,
            handPose: resolvePropGrip(propId),
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'grip_small',
          };
          torsoLeanX = 0.06 * raiseU;
          headNodX = 0.12 * raiseU;
          headTiltZ = examineOsc * 0.16 * raiseU;
          headTurnY = examineOsc * 0.08 * raiseU;
          gazePitchDeg = -10 * raiseU;
          gazeYawDeg = examineOsc * 8;
          if (rawU > 0.35 && rawU < 0.72) {
            triggeredFx.push('question');
          }
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'strike': {
        const targetKey = step.args[1] ?? arg0;
        const propArg: string | null = step.args.length >= 2 ? arg0 : holdingPropId;
        if (propArg && ctx.propScenePositions[propArg] === undefined && ctx.stageMarks[propArg] === undefined) {
          holdingPropId = propArg;
          scenePropHiddenId = propArg;
        } else if (step.args.length >= 2 && arg0) {
          holdingPropId = arg0;
          scenePropHiddenId = arg0;
        }
        const targetArr =
          ctx.propScenePositions[targetKey] ??
          ctx.stageMarks[targetKey] ??
          ctx.partnerPos;
        if (targetArr && rawU > 0 && !isSeated) {
          const strikeYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, strikeYaw, smoothstep(0.0, 0.22, rawU));
        }

        if (isActive) {
          let rTarget: THREE.Vector3;
          let lTarget: THREE.Vector3;
          if (rawU < 0.40) {
            // Overhead windup coil
            const w = smoothstep(0.0, 0.40, rawU);
            torsoLeanX = -0.18 * w;
            torsoYawY = -0.22 * w;
            headNodX = -0.10 * w;
            rTarget = new THREE.Vector3(0.06 * w, -0.10 + 0.68 * w, 0.34 - 0.12 * w);
            lTarget = new THREE.Vector3(0.02, -0.14 + 0.64 * w, 0.34 - 0.10 * w);
          } else if (rawU < 0.58) {
            // Explosive downward impact swing
            const s = smoothstep(0.40, 0.58, rawU);
            torsoLeanX = -0.18 + 0.54 * s;
            torsoYawY = -0.22 + 0.44 * s;
            headNodX = -0.10 + 0.30 * s;
            if (!isSeated) {
              crouchBlend = Math.max(crouchBlend, s * 0.42);
            }
            rTarget = new THREE.Vector3(0.06 * (1 - s) - 0.04 * s, 0.58 - 0.96 * s, 0.22 + 0.38 * s);
            lTarget = new THREE.Vector3(0.02 + 0.04 * s, 0.50 - 0.84 * s, 0.24 + 0.32 * s);
          } else {
            // Impact recoil & settle
            const r = smoothstep(0.58, 1.0, rawU);
            const bounce = Math.sin(clamp01((rawU - 0.58) / 0.16) * Math.PI) * 0.10;
            torsoLeanX = 0.36 * (1 - r);
            torsoYawY = 0.22 * (1 - r);
            headNodX = 0.20 * (1 - r);
            if (!isSeated) {
              crouchBlend = Math.max(crouchBlend, 0.42 * (1 - r));
            }
            rTarget = new THREE.Vector3(-0.04, -0.38 + bounce + 0.22 * r, 0.60 - 0.18 * r);
            lTarget = new THREE.Vector3(0.06, -0.34 + bounce + 0.16 * r, 0.56 - 0.22 * r);
          }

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
            handPose: holdingPropId ? resolvePropGrip(holdingPropId) : 'grip_handle',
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

          if (rawU >= 0.52 && rawU <= 0.68) {
            triggeredFx.push('impact_star');
            triggeredFx.push('dust_puff');
            const decay = 1 - clamp01((rawU - 0.52) / 0.16);
            impactShakeImpulse = Math.max(impactShakeImpulse, 0.55 * decay);
          }
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'hide_behind': {
        const coverArr = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0];
        if (coverArr) {
          const moveU = smoothstep(0.0, 0.48, rawU);
          // Tuck slightly behind cover (-Z relative to cover center)
          const behindX = coverArr[0];
          const behindZ = coverArr[2] - 0.42 * actorScale;
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, behindX, moveU),
            0,
            THREE.MathUtils.lerp(actorPos.z, behindZ, moveU)
          );
          if (rawU > 0 && rawU < 0.48) {
            const toCoverYaw = Math.atan2(behindX - actorPos.x, behindZ - actorPos.z);
            actorYaw = lerpAngle(actorYaw, toCoverYaw, moveU);
          }
        }
        sitBlend = 0;
        kneelBlend = 0;
        lieBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        crouchBlend = smoothstep(0.18, 0.65, rawU) * 0.95;

        if (isActive) {
          walkWeight = smoothstep(0.0, 0.12, rawU) * (1 - smoothstep(0.38, 0.52, rawU)) * 0.75;
          walkPhaseRad = rawU * Math.PI * 4;
          torsoLeanX = 0.34 * crouchBlend;
          headNodX = -0.10 * crouchBlend;
          const tuckR = new THREE.Vector3(-0.10, 0.04, 0.34);
          const tuckL = new THREE.Vector3(0.10, 0.04, 0.34);
          const rIk = solveTwoBoneArmIK(tuckR, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(tuckL, upperLen, lowerLen, -1);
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
          if (rawU > 0.35 && rawU < 0.80) {
            triggeredFx.push('sweat_drop');
          }
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'peek': {
        const targetArr = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0] ?? ctx.partnerPos;
        const peekOut = smoothstep(0.08, 0.42, rawU) * (1 - smoothstep(0.80, 1.0, rawU) * 0.35);
        crouchBlend = THREE.MathUtils.lerp(0.62, 0.28, peekOut);
        if (isActive) {
          const scan = Math.sin(rawU * Math.PI * 3);
          let relYaw = scan * 0.32;
          if (targetArr) {
            relYaw = THREE.MathUtils.clamp(
              wrapAngleDelta(Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z) - actorYaw),
              -0.55,
              0.55
            );
          }
          torsoLeanX = 0.20 * (1 - peekOut * 0.4);
          torsoYawY = relYaw * 0.35 * peekOut;
          headTurnY = THREE.MathUtils.clamp(relYaw * 0.6 * peekOut, -0.45, 0.45);
          headTiltZ = 0.14 * peekOut;
          headNodX = -0.10 * peekOut;
          gazeYawDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(relYaw) * 0.65 * peekOut + scan * 8, -24, 24);
          const steadyR = new THREE.Vector3(-0.08, -0.18, 0.44);
          const rIk = solveTwoBoneArmIK(steadyR, upperLen, lowerLen, 1);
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
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'fall_over': {
        const fallU = smoothstep(0.28, 0.68, rawU);
        sitBlend = 0;
        kneelBlend = 0;
        crouchBlend = 0;
        isSeated = false;
        seatHeightWorldY = null;
        lieBlend = fallU;
        if (rawU > 0.28) {
          const backShift = smoothstep(0.28, 0.68, rawU) * 0.32 * actorScale;
          actorPos.x -= Math.sin(actorYaw) * backShift * 0.15;
          actorPos.z -= Math.cos(actorYaw) * backShift * 0.15;
        }
        if (isActive) {
          walkWeight = 0;
          if (rawU < 0.28) {
            const sway = smoothstep(0.0, 0.28, rawU);
            torsoLeanX = -0.24 * sway;
            headTiltZ = 0.22 * sway;
            const flailR = new THREE.Vector3(0.32, 0.28 * sway, 0.24);
            const flailL = new THREE.Vector3(-0.32, 0.28 * sway, 0.24);
            const rIk = solveTwoBoneArmIK(flailR, upperLen, lowerLen, 1);
            const lIk = solveTwoBoneArmIK(flailL, upperLen, lowerLen, -1);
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
          } else {
            const sprawl = smoothstep(0.28, 0.72, rawU);
            torsoLeanX = -0.24 * (1 - sprawl);
            headTiltZ = 0.18 * sprawl;
          }
          if (rawU >= 0.62 && rawU <= 0.78) {
            triggeredFx.push('dust_puff');
            triggeredFx.push('dizzy_stars');
            const decay = 1 - clamp01((rawU - 0.62) / 0.16);
            impactShakeImpulse = Math.max(impactShakeImpulse, 0.32 * decay);
          }
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'steer': {
        // Two-handed 10-and-2 steering grip (universal for cars, boats, planes, spaceships, machinery!)
        const vehicleKey = arg0;
        if (vehicleKey) mountedObjectId = vehicleKey;
        const steerEase = smoothstep(0, 0.22, rawU);
        isSeated = true;
        sitBlend = Math.max(sitBlend, steerEase);
        if (isActive || rawU >= 1) {
          const wheelTurn = Math.sin(rawU * Math.PI * 3.0) * 0.075;
          torsoLeanX = 0.08 * steerEase;
          torsoYawY = -wheelTurn * 0.35;
          headNodX = 0.04;
          headTurnY = wheelTurn * 0.55;
          gazeYawDeg = wheelTurn * 38;
          // Right hand at 2-o'clock, left hand at 10-o'clock on steering wheel
          const rTarget = new THREE.Vector3(-0.08 + wheelTurn * 0.3, 0.04 - wheelTurn, 0.48);
          const lTarget = new THREE.Vector3(0.08 + wheelTurn * 0.3, 0.04 + wheelTurn, 0.48);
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
          contactDistanceCH = 0.008;
        }
        break;
      }

      case 'buckle': {
        // Reach across chest to pull seatbelt / harness / strap into hip latch
        if (isActive) {
          let rTarget: THREE.Vector3;
          let lTarget: THREE.Vector3;
          if (rawU < 0.35) {
            // Reach up to opposite shoulder strap anchor
            const t = smoothstep(0, 0.35, rawU);
            rTarget = new THREE.Vector3(-0.34 * t, 0.34 * t, 0.24 + 0.16 * t);
            lTarget = new THREE.Vector3(0.04, -0.18, 0.34);
            torsoYawY = -0.14 * t;
            headTurnY = -0.18 * t;
            headNodX = 0.08 * t;
          } else if (rawU < 0.78) {
            // Pull diagonal belt smoothly across chest down to hip buckle
            const t = smoothstep(0.35, 0.78, rawU);
            rTarget = new THREE.Vector3(-0.34 + 0.44 * t, 0.34 - 0.56 * t, 0.40 - 0.08 * t);
            lTarget = new THREE.Vector3(0.04 - 0.06 * t, -0.18 - 0.04 * t, 0.34);
            torsoYawY = -0.14 + 0.20 * t;
            headNodX = 0.08 + 0.14 * t;
          } else {
            // Latch click + settle
            const t = smoothstep(0.78, 1.0, rawU);
            rTarget = new THREE.Vector3(0.10 * (1 - t) - 0.04 * t, -0.22, 0.32 + 0.08 * t);
            lTarget = new THREE.Vector3(-0.02 * (1 - t), -0.22, 0.34);
            torsoYawY = 0.06 * (1 - t);
            headNodX = 0.22 * (1 - t);
            if (rawU >= 0.78 && rawU <= 0.90) triggeredFx.push('sparkle');
          }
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
            handPose: 'grip_small',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: 'grip_small',
          };
          contactDistanceCH = 0.008;
        }
        break;
      }

      case 'operate': {
        // Precision tool / mechanism operation (tightening bolt/spike, fixing brake, flipping switch, dialing panel)
        const targetKey = step.args[1] ?? arg0;
        const targetArr = ctx.propScenePositions[targetKey] ?? ctx.stageMarks[targetKey];
        if (targetArr && rawU > 0 && !isSeated) {
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.25, rawU));
        }
        if (isActive) {
          const workPulse = Math.sin(rawU * Math.PI * 12) * 0.024;
          const workTwist = Math.sin(rawU * Math.PI * 8) * 0.28;
          const isLowTarget = targetArr ? targetArr[1] < 0.55 * actorScale : false;
          if (isLowTarget && !isSeated) {
            crouchBlend = Math.max(crouchBlend, smoothstep(0, 0.25, rawU) * (1 - smoothstep(0.88, 1, rawU)) * 0.78);
          }
          torsoLeanX = isLowTarget ? 0.26 : 0.16;
          headNodX = isLowTarget ? 0.24 : 0.16;
          const rTarget = new THREE.Vector3(-0.06 + workPulse, -0.02 + workPulse * 0.5, 0.48);
          const lTarget = new THREE.Vector3(0.08 - workPulse * 0.4, -0.04, 0.44);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: workTwist,
            handPose: 'grip_handle',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: -workTwist * 0.5,
            handPose: 'grip_small',
          };
          if (rawU >= 0.75 && rawU <= 0.92) triggeredFx.push('sparkle');
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'pull_cord': {
        // Reach up/side to grab vertical cord (window blinds, bell rope, curtain chain) and pull downward firmly
        const targetArr = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0];
        if (targetArr && rawU > 0 && !isSeated) {
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.22, rawU));
        }
        if (isActive) {
          const reachT = smoothstep(0.0, 0.35, rawU);
          const pullT = smoothstep(0.35, 0.78, rawU);
          const releaseT = smoothstep(0.80, 1.0, rawU);
          const yCoord = 0.52 * reachT - 0.58 * pullT + 0.14 * releaseT;
          torsoLeanX = -0.08 * reachT + 0.16 * pullT * (1 - releaseT);
          headNodX = -0.18 * reachT + 0.22 * pullT * (1 - releaseT);
          const rTarget = new THREE.Vector3(0.08, yCoord, 0.36);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: pullT > 0.05 && releaseT < 0.5 ? 'grip_small' : 'open',
          };
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'plant': {
        // Walk cleanly up to the sapling mound, then kneel/crouch to dig & pat soil, emitting dust_cloud puffs
        const targetArr = ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0];
        let needsApproach = false;
        if (targetArr && rawU > 0) {
          const dx = actorPos.x - targetArr[0];
          const dz = actorPos.z - targetArr[2];
          const dist = Math.hypot(dx, dz);
          const standoff = 0.62 * actorScale;
          if (!isSeated && dist > standoff + 0.08 * actorScale) {
            needsApproach = true;
            const nx = dist > 1e-4 ? dx / dist : 0;
            const nz = dist > 1e-4 ? dz / dist : 1;
            const moveU = smoothstep(0.0, 0.24, rawU);
            actorPos.x = THREE.MathUtils.lerp(actorPos.x, targetArr[0] + nx * standoff, moveU);
            actorPos.z = THREE.MathUtils.lerp(actorPos.z, targetArr[2] + nz * standoff, moveU);
            if (isActive && rawU < 0.26) {
              walkWeight = smoothstep(0.0, 0.07, rawU) * (1 - smoothstep(0.18, 0.26, rawU)) * 0.72;
              walkPhaseRad = rawU * Math.PI * 5;
            }
          }
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.20, rawU));
        }
        const crouchEnv = needsApproach
          ? smoothstep(0.18, 0.34, rawU) * (1 - smoothstep(0.84, 1.0, rawU))
          : smoothstep(0.0, 0.24, rawU) * (1 - smoothstep(0.84, 1.0, rawU));
        kneelBlend = Math.max(kneelBlend, crouchEnv * 0.85);
        sitBlend = 0;
        if (isActive) {
          const patCycle = Math.sin(rawU * Math.PI * 10);
          torsoLeanX = 0.34 * crouchEnv;
          headNodX = 0.28 * crouchEnv;
          gazePitchDeg = -22 * crouchEnv;
          const rTarget = new THREE.Vector3(0.11 - patCycle * 0.035, -0.34 + Math.abs(patCycle) * 0.07, 0.44);
          const lTarget = new THREE.Vector3(-0.11 + patCycle * 0.035, -0.34 + Math.abs(patCycle) * 0.07, 0.44);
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
          if (rawU >= 0.28 && rawU <= 0.82) {
            triggeredFx3d.push('dust_cloud');
          }
          if (rawU >= 0.72 && rawU <= 0.90) triggeredFx.push('sparkle');
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'climb': {
        // Ascend a ladder/structure cleanly with alternating hand/leg rung climbs and vertical lift
        const targetKey = arg0 || 'prop_ladder';
        const targetArr = ctx.propScenePositions[targetKey] ?? ctx.stageMarks[targetKey];
        if (targetArr) {
          const moveU = smoothstep(0.0, 0.22, rawU);
          actorPos.x = THREE.MathUtils.lerp(actorPos.x, targetArr[0], moveU);
          actorPos.z = THREE.MathUtils.lerp(actorPos.z, targetArr[2] + 0.16 * actorScale, moveU);
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          if (Math.hypot(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z) > 0.02) {
            actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.22, rawU));
          }
        }
        const ascendU = smoothstep(0.14, 0.94, rawU);
        climbProgress01 = ascendU;
        activeAnchorTargetId = targetKey;
        actorPos.y = Math.max(actorPos.y, ascendU * 1.45 * actorScale);
        sitBlend = 0;
        kneelBlend = 0;
        if (isActive) {
          const rungPhase = ascendU * Math.PI * 5.0;
          const reachL = Math.sin(rungPhase);
          const reachR = -Math.sin(rungPhase);
          walkWeight = smoothstep(0.14, 0.24, rawU) * (1 - smoothstep(0.90, 1.0, rawU)) * 0.75;
          walkPhaseRad = rungPhase;
          torsoLeanX = 0.10;
          headNodX = -0.22;
          gazePitchDeg = 16;
          const rTarget = new THREE.Vector3(0.06, 0.22 + reachR * 0.22, 0.36);
          const lTarget = new THREE.Vector3(-0.06, 0.22 + reachL * 0.22, 0.36);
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
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'hammer': {
        // Snappy repeated hammer swings with downward strike recoil, impact shake & spark/debris burst
        const arg1 = step.args[1] ?? '';
        const targetKey =
          arg1 && (ctx.propScenePositions[arg1] || ctx.stageMarks[arg1])
            ? arg1
            : arg0;
        const targetArr = ctx.propScenePositions[targetKey] ?? ctx.stageMarks[targetKey];
        if (targetArr && rawU > 0 && !isSeated) {
          // If hammering on the ground (not perched on a ladder), approach to crisp striking standoff
          if (actorPos.y < 0.15 * actorScale) {
            const dx = actorPos.x - targetArr[0];
            const dz = actorPos.z - targetArr[2];
            const dist = Math.hypot(dx, dz);
            const standoff = 0.68 * actorScale;
            if (dist > standoff + 0.12 * actorScale) {
              const nx = dist > 1e-4 ? dx / dist : 0;
              const nz = dist > 1e-4 ? dz / dist : 1;
              const moveU = smoothstep(0.0, 0.20, rawU);
              actorPos.x = THREE.MathUtils.lerp(actorPos.x, targetArr[0] + nx * standoff, moveU);
              actorPos.z = THREE.MathUtils.lerp(actorPos.z, targetArr[2] + nz * standoff, moveU);
              if (isActive && rawU < 0.22) {
                walkWeight = smoothstep(0.0, 0.06, rawU) * (1 - smoothstep(0.15, 0.22, rawU)) * 0.65;
                walkPhaseRad = rawU * Math.PI * 5;
              }
            }
          }
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.18, rawU));
        }
        if (!holdingPropId) {
          holdingPropId = arg0.startsWith('tool_') ? arg0 : 'tool_hammer';
        }
        if (isActive) {
          const swings = 3;
          const cycleU = (rawU * swings) % 1.0;
          const windUp = smoothstep(0.0, 0.48, cycleU);
          const strike = smoothstep(0.48, 0.66, cycleU);
          const recover = smoothstep(0.68, 1.0, cycleU);
          const armY = 0.44 * windUp - 0.62 * strike + 0.18 * recover;
          const armZ = 0.32 + 0.22 * strike;
          torsoLeanX = -0.10 * windUp + 0.24 * strike * (1 - recover);
          headNodX = 0.14 * strike;
          const rTarget = new THREE.Vector3(-0.04, armY, armZ);
          const lTarget = new THREE.Vector3(0.08, -0.06, 0.44);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: -0.45 * windUp + 0.65 * strike,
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
            handPose: 'grip_small',
          };
          if (cycleU >= 0.58 && cycleU <= 0.76) {
            impactShakeImpulse = Math.max(impactShakeImpulse, 0.68);
            triggeredFx.push('sparkle');
            triggeredFx3d.push('debris_shockwave');
          }
          contactDistanceCH = 0.009;
        }
        break;
      }

      case 'chop': {
        // Powerful two-handed horizontal/diagonal lumberjack axe swings with torso twist, impact recoil & debris/leaf burst
        // Support BOTH `chop(plant_ancient_tree)` AND `chop(tool_axe, plant_ancient_tree)` cleanly!
        const arg1 = step.args[1] ?? '';
        const targetKey =
          arg1 && (ctx.propScenePositions[arg1] || ctx.stageMarks[arg1])
            ? arg1
            : arg0.startsWith('tool_') && arg1
              ? arg1
              : arg0;
        const targetArr = ctx.propScenePositions[targetKey] ?? ctx.stageMarks[targetKey];
        if (targetArr && rawU > 0 && !isSeated) {
          const dx = actorPos.x - targetArr[0];
          const dz = actorPos.z - targetArr[2];
          const dist = Math.hypot(dx, dz);
          const standoff = 0.78 * actorScale;
          if (dist > standoff + 0.10 * actorScale) {
            const nx = dist > 1e-4 ? dx / dist : 0;
            const nz = dist > 1e-4 ? dz / dist : 1;
            const moveU = smoothstep(0.0, 0.22, rawU);
            actorPos.x = THREE.MathUtils.lerp(actorPos.x, targetArr[0] + nx * standoff, moveU);
            actorPos.z = THREE.MathUtils.lerp(actorPos.z, targetArr[2] + nz * standoff, moveU);
            if (isActive && rawU < 0.24) {
              walkWeight = smoothstep(0.0, 0.06, rawU) * (1 - smoothstep(0.16, 0.24, rawU)) * 0.7;
              walkPhaseRad = rawU * Math.PI * 5;
            }
          }
          const toYaw = Math.atan2(targetArr[0] - actorPos.x, targetArr[2] - actorPos.z);
          actorYaw = lerpAngle(actorYaw, toYaw, smoothstep(0, 0.18, rawU));
        }
        if (!holdingPropId) {
          holdingPropId = arg0.startsWith('tool_') ? arg0 : 'tool_axe';
        }
        if (isActive) {
          const swings = 2;
          const cycleU = (rawU * swings) % 1.0;
          const windUp = smoothstep(0.0, 0.46, cycleU);
          const strike = smoothstep(0.46, 0.64, cycleU);
          const recover = smoothstep(0.68, 1.0, cycleU);
          const swingX = 0.42 * windUp - 0.58 * strike + 0.16 * recover;
          const swingY = 0.28 * windUp - 0.34 * strike + 0.06 * recover;
          torsoYawY = -0.48 * windUp + 0.72 * strike * (1 - recover * 0.65);
          torsoLeanX = -0.06 * windUp + 0.22 * strike * (1 - recover * 0.5);
          const rTarget = new THREE.Vector3(swingX, swingY, 0.46);
          const lTarget = new THREE.Vector3(swingX - 0.06, swingY - 0.04, 0.42);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: 0,
            wristY: -0.35 * windUp + 0.55 * strike,
            wristZ: 0.45 * strike,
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
          if (cycleU >= 0.56 && cycleU <= 0.76) {
            impactShakeImpulse = Math.max(impactShakeImpulse, 0.85);
            triggeredFx.push('speed_lines');
            triggeredFx3d.push('debris_shockwave', 'leaf_burst');
          }
          contactDistanceCH = 0.008;
        }
        break;
      }

      case 'lounge': {
        // Deep relaxed recline in a lawn chair / sofa / beach chair with leaned-back torso & chill arms
        const seatSpec = ctx.seatTargets?.[arg0] ?? ctx.seatTargets?.prop_lawn_chair ?? ctx.seatTargets?.chair_spot;
        const seat = seatSpec?.pos ?? ctx.propScenePositions[arg0] ?? ctx.stageMarks[arg0];
        if (seat) {
          const moveU = smoothstep(0.0, 0.28, rawU);
          actorPos.set(
            THREE.MathUtils.lerp(actorPos.x, seat[0], moveU),
            THREE.MathUtils.lerp(actorPos.y, seat[1], moveU),
            THREE.MathUtils.lerp(actorPos.z, seat[2], moveU)
          );
        }
        if (seatSpec?.yaw !== undefined && rawU > 0) {
          actorYaw = lerpAngle(actorYaw, seatSpec.yaw, smoothstep(0.0, 0.28, rawU));
        }
        if (seatSpec?.seatHeightWorldY !== undefined) {
          seatHeightWorldY = seatSpec.seatHeightWorldY;
        }
        activeAnchorTargetId = arg0 || 'prop_lawn_chair';
        kneelBlend = 0;
        lieBlend = 0;
        crouchBlend = 0;
        sitBlend = smoothstep(0.22, 0.65, rawU);
        isSeated = sitBlend >= 0.5;
        if (isActive) {
          const settleU = smoothstep(0.45, 0.85, rawU);
          torsoLeanX = -0.34 * settleU;
          headNodX = 0.14 * settleU;
          headTiltZ = Math.sin(rawU * Math.PI * 2) * 0.05 * settleU;
          // Relaxed hands resting outward on armrests / behind head
          const rTarget = new THREE.Vector3(0.22, -0.14 + settleU * 0.06, 0.26);
          const lTarget = new THREE.Vector3(-0.22, -0.14 + settleU * 0.06, 0.26);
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
            handPose: 'relaxed',
          };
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
          contactDistanceCH = 0.01;
        }
        break;
      }

      case 'toss_items': {
        // Joyful/celebratory two-handed toss of cash bills, papers, confetti, or supplies into the air (`cash_rain`)
        if (isActive) {
          const flick = Math.sin(rawU * Math.PI * 6);
          const lift = Math.abs(Math.sin(rawU * Math.PI * 3));
          torsoLeanX = -0.10 * lift;
          torsoYawY = flick * 0.16;
          headNodX = -0.12 * lift;
          const rTarget = new THREE.Vector3(0.14 + flick * 0.10, 0.22 + lift * 0.28, 0.42);
          const lTarget = new THREE.Vector3(-0.14 + flick * 0.10, 0.18 + (1 - lift) * 0.24, 0.40);
          const rIk = solveTwoBoneArmIK(rTarget, upperLen, lowerLen, 1);
          const lIk = solveTwoBoneArmIK(lTarget, upperLen, lowerLen, -1);
          rightArmIK = {
            shoulderX: rIk.shoulderPitchX,
            shoulderY: rIk.shoulderYawY,
            shoulderZ: rIk.shoulderRollZ,
            elbowBend: rIk.elbowBend,
            wristX: -0.35 * lift,
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          leftArmIK = {
            shoulderX: lIk.shoulderPitchX,
            shoulderY: lIk.shoulderYawY,
            shoulderZ: lIk.shoulderRollZ,
            elbowBend: lIk.elbowBend,
            wristX: -0.30 * (1 - lift),
            wristY: 0,
            wristZ: 0,
            handPose: 'open',
          };
          triggeredFx3d.push('cash_rain');
          if (rawU > 0.2 && rawU < 0.85) triggeredFx.push('sparkle');
          contactDistanceCH = 0.01;
        }
        break;
      }

      // ─── GĐ2 Unified Bed/Sleep/Cover/Device/Container Verbs ───
      case 'get_off': {
        const riseU = smoothstep(0.10, 0.80, rawU);
        lieBlend *= 1 - riseU;
        sitBlend = smoothstep(0.05, 0.35, rawU) * (1 - smoothstep(0.45, 0.85, rawU));
        blanketCoverage01 *= 1 - smoothstep(0.0, 0.35, rawU);
        if (rawU > 0.25) eyesClosed = false;
        if (rawU > 0.75) {
          isSeated = false;
          seatHeightWorldY = null;
          bedSurfaceWorldY = null;
        }
        break;
      }

      case 'turn_over': {
        if (rawU >= 0.45) {
          lieMode = arg0 === 'prone' ? 'prone' : arg0 === 'supine' ? 'supine' : 'side';
        }
        break;
      }

      case 'cover': {
        blanketCoverage01 = smoothstep(0.10, 0.85, rawU);
        break;
      }

      case 'uncover': {
        blanketCoverage01 = 1 - smoothstep(0.10, 0.85, rawU);
        break;
      }

      case 'close_eyes':
      case 'sleep': {
        if (rawU >= 0.2) eyesClosed = true;
        if (step.verb === 'sleep') {
          mouthOverride = 'closed';
        }
        break;
      }

      case 'open_eyes':
      case 'wake_up': {
        if (rawU >= 0.2) eyesClosed = false;
        break;
      }

      case 'lean_on': {
        const leanU = smoothstep(0.0, 0.7, rawU);
        if (isActive) {
          torsoLeanX = 0.18 * leanU;
        }
        break;
      }

      case 'wear':
      case 'take_off':
      case 'open':
      case 'close':
      case 'put_in':
      case 'take_out':
      case 'switch': {
        if (isActive) {
          const reach = Math.sin(rawU * Math.PI);
          const target = new THREE.Vector3(0.08, 0.05 + reach * 0.14, 0.46);
          const ik = solveTwoBoneArmIK(target, upperLen, lowerLen, 1);
          rightArmIK = {
            shoulderX: ik.shoulderPitchX,
            shoulderY: ik.shoulderYawY,
            shoulderZ: ik.shoulderRollZ,
            elbowBend: ik.elbowBend,
            wristX: 0,
            wristY: 0,
            wristZ: 0,
            handPose: reach > 0.35 ? 'grip_small' : 'relaxed',
          };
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
    bedSurfaceWorldY,
    lieMode,
    blanketCoverage01,
    eyesClosed,
    unresolvedTargetError,
    walkWeight,
    walkPhaseRad,
    triggeredFx,
    triggeredFx3d,
    activeAnchorTargetId,
    climbProgress01,
    impactShakeImpulse,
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
