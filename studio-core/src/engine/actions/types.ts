import { TOKENS, type ActionType, type MoodType } from '../../tokens/tokens';
import { seededRandom } from '../random';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ActorPose {
  action: ActionType;
  /** Vertical root offset; grounded feet must keep minFootY ≈ 0 */
  pelvisY: number;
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
  leftKneeBend: number;
  rightHipRotX: number;
  rightKneeBend: number;
  /** Computed lowest foot contact point in world Y */
  leftFootY: number;
  rightFootY: number;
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
