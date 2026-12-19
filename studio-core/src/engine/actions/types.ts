import { TOKENS, type ActionType, type MoodType } from '../../tokens/tokens';
import { seededRandom } from '../random';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type PoseHandId = 'open' | 'relaxed' | 'grip_small' | 'grip_handle' | 'point';

export type ActionLoopMode = 'continuous' | 'one_shot';

export type CharacterPosture =
  | 'standing'
  | 'sitting'
  | 'lying'
  | 'kneeling'
  | 'crouching'
  | 'moving'
  | 'riding'
  | 'interacting';

export interface ActionMetadata {
  readonly id: ActionType;
  readonly loopMode: ActionLoopMode;
  readonly posture: CharacterPosture;
  readonly hasAnticipation: boolean;
  readonly allowAirborne?: boolean;
  readonly category: 'locomotion' | 'posture' | 'social' | 'expressive' | 'physical' | 'prop';
}

export interface ActorPose {
  action: ActionType;
  /** Vertical root offset; grounded feet must keep minFootY ≈ 0 */
  pelvisY: number;
  /** Optional pelvis pitch (rad) for full-body prone/supine postures (lie_down, crawl) */
  pelvisPitchX?: number;
  /** Optional forward/back pelvis offset in native units */
  pelvisOffsetZ?: number;
  bodyTiltX: number;
  bodyTiltZ: number;
  bodyYaw: number;
  headNodX: number;
  headTurnY: number;
  headTiltZ: number;
  leftShoulderRotX: number;
  leftShoulderRotZ: number;
  leftElbowBend: number;
  rightShoulderRotX: number;
  rightShoulderRotZ: number;
  rightElbowBend: number;
  leftHipRotX: number;
  leftHipRotZ?: number;
  leftKneeBend: number;
  rightHipRotX: number;
  rightHipRotZ?: number;
  rightKneeBend: number;
  /** Computed lowest foot contact point in world Y */
  leftFootY: number;
  rightFootY: number;
  /** Optional hand pose overrides driven by action (e.g. clap open, point, grip) */
  leftHandPose?: PoseHandId;
  rightHandPose?: PoseHandId;
  /** True only during intentional jump apex */
  allowAirborne?: boolean;
}

export interface ActionParams {
  fps: number;
  mood: MoodType;
  characterId: string;
  isTalking: boolean;
  hasProp: boolean;
}

export type ActionFn = (frame: number, params: ActionParams) => ActorPose;

export interface GroundedCheckResult {
  grounded: boolean;
  minFootY: number;
  tolerance: number;
  action: ActionType;
}

/**
 * Smoothly blends two ActorPose keyframes with alpha in [0..1] (zero joint snapping).
 */
export function blendActorPoses(from: ActorPose, to: ActorPose, alpha: number): ActorPose {
  const t = Math.max(0, Math.min(1, alpha));
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    action: t >= 0.5 ? to.action : from.action,
    pelvisY: lerp(from.pelvisY, to.pelvisY),
    pelvisPitchX: lerp(from.pelvisPitchX ?? 0, to.pelvisPitchX ?? 0),
    pelvisOffsetZ: lerp(from.pelvisOffsetZ ?? 0, to.pelvisOffsetZ ?? 0),
    bodyTiltX: lerp(from.bodyTiltX, to.bodyTiltX),
    bodyTiltZ: lerp(from.bodyTiltZ, to.bodyTiltZ),
    bodyYaw: lerp(from.bodyYaw, to.bodyYaw),
    headNodX: lerp(from.headNodX, to.headNodX),
    headTurnY: lerp(from.headTurnY, to.headTurnY),
    headTiltZ: lerp(from.headTiltZ, to.headTiltZ),
    leftShoulderRotX: lerp(from.leftShoulderRotX, to.leftShoulderRotX),
    leftShoulderRotZ: lerp(from.leftShoulderRotZ, to.leftShoulderRotZ),
    leftElbowBend: lerp(from.leftElbowBend, to.leftElbowBend),
    rightShoulderRotX: lerp(from.rightShoulderRotX, to.rightShoulderRotX),
    rightShoulderRotZ: lerp(from.rightShoulderRotZ, to.rightShoulderRotZ),
    rightElbowBend: lerp(from.rightElbowBend, to.rightElbowBend),
    leftHipRotX: lerp(from.leftHipRotX, to.leftHipRotX),
    leftHipRotZ: lerp(from.leftHipRotZ ?? 0, to.leftHipRotZ ?? 0),
    leftKneeBend: lerp(from.leftKneeBend, to.leftKneeBend),
    rightHipRotX: lerp(from.rightHipRotX, to.rightHipRotX),
    rightHipRotZ: lerp(from.rightHipRotZ ?? 0, to.rightHipRotZ ?? 0),
    rightKneeBend: lerp(from.rightKneeBend, to.rightKneeBend),
    leftFootY: lerp(from.leftFootY, to.leftFootY),
    rightFootY: lerp(from.rightFootY, to.rightFootY),
    leftHandPose: t >= 0.5 ? to.leftHandPose : from.leftHandPose,
    rightHandPose: t >= 0.5 ? to.rightHandPose : from.rightHandPose,
    allowAirborne: Boolean((t >= 0.5 ? to.allowAirborne : from.allowAirborne) || (from.allowAirborne && to.allowAirborne)),
  };
}

/**
 * Verifies feet stay flush on the ground plane (y = 0 ± ground.tolerance).
 */
export function assertGrounded(pose: ActorPose): GroundedCheckResult {
  const minFootY = Math.min(pose.leftFootY, pose.rightFootY);
  const tolerance = TOKENS.ground.tolerance;
  const grounded = pose.allowAirborne ? minFootY >= -tolerance : Math.abs(minFootY - TOKENS.ground.levelY) <= tolerance;
  return {
    grounded,
    minFootY,
    tolerance,
    action: pose.action,
  };
}

/**
 * Deterministic blink evaluation seeded by characterId.
 */
export function isActorBlinking(characterId: string, frame: number): boolean {
  const rand = seededRandom(`blink:${characterId}`);
  const interval = Math.floor(
    TOKENS.head.blinkMinIntervalFrames +
      rand() * (TOKENS.head.blinkMaxIntervalFrames - TOKENS.head.blinkMinIntervalFrames)
  );
  const phase = Math.floor(rand() * interval);
  const local = (frame + phase) % interval;
  return local < TOKENS.head.blinkDurationFrames;
}

/**
 * Deterministic mouth openness (0..1) at 5 beats/sec while speaking, 0 when silent.
 */
export function computeMouthOpen(frame: number, fps: number, isTalking: boolean): number {
  if (!isTalking) {
    return 0;
  }
  const t = frame / Math.max(1, fps);
  const wave = Math.sin(t * Math.PI * 2 * TOKENS.head.mouthBeatsPerSecond);
  return wave > -0.15 ? 0.35 + 0.65 * Math.max(0, wave) : 0.08;
}
