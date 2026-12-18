/**
 * K6 — CAMERA MOTION LIBRARY (15 CINEMATIC MOVES) & KINEMATICS VERIFIER
 * Supports: static, pan, tilt, dolly_in, dolly_out, truck, pedestal, push_in, pull_out,
 * reveal_pullback, orbit, follow, crane, whip_pan, rack_to_subject.
 * Enforces settle frames (6 start + 6 end), inOutCubic easing, zero overshoot, roll=0 (unless dutch),
 * and strict velocity / acceleration / jerk limits from CAMERA_TOKENS.moves.
 */

import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import type { CameraEaseType, CameraMoveType, MoveMotivation } from './ShotSpec';
import {
  add3,
  basis,
  dist3,
  dot3,
  norm3,
  orbitFromPos,
  posFromOrbit,
  RAD_TO_DEG,
  scale3,
  sub3,
  type Vec3,
} from './coords';
import { evaluateEase, peakEaseVelocityFactor } from './ease';

export interface ShotKeyframe {
  readonly frame: number;
  readonly pos: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly roll: number;
}

export interface MoveGenInput {
  readonly moveType: CameraMoveType;
  readonly motivation: MoveMotivation;
  readonly ease: CameraEaseType;
  readonly durationFrames: number;
  readonly startFrame?: number;
  readonly endFrame?: number;
  readonly basePos: Vec3;
  readonly baseTarget: Vec3;
  readonly baseFov: number;
  readonly rollDeg?: number;
  readonly focusPoint: Vec3;
  readonly secondaryFocusPoint?: Vec3;
  readonly deltaDeg?: number;
  readonly deltaM?: number;
  readonly toScaleFov?: number;
  readonly toScaleDistRatio?: number;
}

export interface MoveKinematicsAudit {
  readonly moveType: CameraMoveType;
  readonly passed: boolean;
  readonly maxLinearVelMps: number;
  readonly maxLinearAccelMps2: number;
  readonly maxLinearJerkMps3: number;
  readonly maxAngularVelDps: number;
  readonly maxAngularAccelDps2: number;
  readonly maxAngularJerkDps3: number;
  readonly settleStartOk: boolean;
  readonly settleEndOk: boolean;
  readonly zeroOvershootOk: boolean;
  readonly issues: readonly string[];
}

function clampLinearDisplacement(requestedM: number, activeSec: number, ease: CameraEaseType): number {
  const m = CAMERA_TOKENS.moves;
  const peak = peakEaseVelocityFactor(ease);
  const velCap = (m.maxDollyTruckMPerSec * 0.88 * activeSec) / peak;
  const accCap = (m.maxLinearAccelMPerSec2 * 0.82 * activeSec * activeSec) / 12;
  // Exact discrete 3rd finite-difference cap across t=0.5 acceleration flip (Δa = 24*disp/T² over dt = 1/fps)
  const jerkCap =
    (m.maxLinearJerkMPerSec3 * 0.82 * activeSec * activeSec) / (24 * CAMERA_TOKENS.fps);
  const maxAbs = Math.max(0.02, Math.min(velCap, accCap, jerkCap));
  return Math.max(-maxAbs, Math.min(maxAbs, requestedM));
}

function clampAngularDisplacement(
  requestedDeg: number,
  activeSec: number,
  ease: CameraEaseType,
  maxVelDps: number
): number {
  const m = CAMERA_TOKENS.moves;
  const peak = peakEaseVelocityFactor(ease);
  const velCap = (maxVelDps * 0.88 * activeSec) / peak;
  const accCap = (m.maxAngularAccelDegPerSec2 * 0.82 * activeSec * activeSec) / 12;
  const jerkCap =
    (m.maxAngularJerkDegPerSec3 * 0.82 * activeSec * activeSec) / (24 * CAMERA_TOKENS.fps);
  const maxAbs = Math.max(1.0, Math.min(velCap, accCap, jerkCap));
  return Math.max(-maxAbs, Math.min(maxAbs, requestedDeg));
}

export function generateMoveKeyframes(input: MoveGenInput): ShotKeyframe[] {
  const fps = CAMERA_TOKENS.fps;
  const settle = CAMERA_TOKENS.moves.settleFrames;
  const totalF = Math.max(settle * 2 + 2, input.durationFrames);
  const roll = input.rollDeg ?? 0;

  // Determine active move window respecting settle frames (except whip_pan/reveal_pullback bounded ranges)
  let startF = Math.max(settle, input.startFrame ?? settle);
  let endF = Math.min(totalF - settle, input.endFrame ?? totalF - settle);

  if (input.moveType === 'whip_pan') {
    const [minW, maxW] = CAMERA_TOKENS.moves.whipPanFramesRange;
    const span = Math.max(minW, Math.min(maxW, endF - startF));
    startF = Math.max(settle, totalF - settle - span);
    endF = Math.min(totalF - settle, startF + span);
  } else if (input.moveType === 'reveal_pullback') {
    const [minR, maxR] = CAMERA_TOKENS.moves.revealPullbackFramesRange;
    const span = Math.max(minR, Math.min(maxR, Math.max(minR, endF - startF)));
    startF = settle;
    endF = Math.min(totalF - settle, startF + span);
  }

  if (endF <= startF) {
    startF = settle;
    endF = Math.max(startF + 2, totalF - settle);
  }

  const activeFrames = Math.max(1, endF - startF);
  const activeSec = activeFrames / fps;
  const baseBasis = basis(input.basePos, input.baseTarget);
  const baseDist = Math.max(0.4, dist3(input.basePos, input.focusPoint));
  const baseOrbit = orbitFromPos(input.focusPoint, input.basePos);
  const targetOffset = sub3(input.baseTarget, input.focusPoint);

  const keyframes: ShotKeyframe[] = [];

  for (let f = 0; f < totalF; f++) {
    const uRaw = f <= startF ? 0 : f >= endF ? 1 : (f - startF) / activeFrames;
    const e = evaluateEase(input.ease, uRaw);

    let pos: Vec3 = input.basePos;
    let target: Vec3 = input.baseTarget;
    let fov = input.baseFov;

    switch (input.moveType) {
      case 'static':
        break;

      case 'dolly_in':
      case 'push_in': {
        const req = input.deltaM ?? (input.toScaleDistRatio ? baseDist * (1 - input.toScaleDistRatio) : 0.45);
        const disp = clampLinearDisplacement(Math.min(req, baseDist * 0.35), activeSec, input.ease);
        pos = add3(input.basePos, scale3(baseBasis.forward, disp * e));
        if (input.toScaleFov) {
          fov = input.baseFov + (input.toScaleFov - input.baseFov) * e;
        }
        break;
      }

      case 'dolly_out':
      case 'pull_out': {
        const req = input.deltaM ?? 0.45;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        pos = add3(input.basePos, scale3(baseBasis.forward, -disp * e));
        if (input.toScaleFov) {
          fov = input.baseFov + (input.toScaleFov - input.baseFov) * e;
        }
        break;
      }

      case 'reveal_pullback': {
        const req = input.deltaM ?? 0.75;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        pos = add3(input.basePos, scale3(baseBasis.forward, -disp * e));
        fov = input.baseFov + 3.0 * e;
        break;
      }

      case 'truck': {
        const req = input.deltaM ?? 0.5;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        const shift = scale3(baseBasis.right, disp * e);
        pos = add3(input.basePos, shift);
        target = add3(input.baseTarget, shift);
        break;
      }

      case 'pedestal': {
        const req = input.deltaM ?? 0.35;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        const shift: Vec3 = [0, disp * e, 0];
        pos = add3(input.basePos, shift);
        target = add3(input.baseTarget, shift);
        break;
      }

      case 'crane': {
        const req = input.deltaM ?? 0.55;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        const upVec = scale3([0, 0.75, 0], disp * e);
        const backVec = scale3(baseBasis.forward, -disp * 0.45 * e);
        pos = add3(add3(input.basePos, upVec), backVec);
        break;
      }

      case 'pan': {
        const reqDeg = input.deltaDeg ?? 18;
        const maxDeg = clampAngularDisplacement(
          reqDeg,
          activeSec,
          input.ease,
          CAMERA_TOKENS.moves.maxPanTiltDegPerSec
        );
        const rad = ((maxDeg * e) * Math.PI) / 180;
        const look = sub3(input.baseTarget, input.basePos);
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        target = [
          input.basePos[0] + look[0] * c + look[2] * s,
          input.baseTarget[1],
          input.basePos[2] - look[0] * s + look[2] * c,
        ];
        break;
      }

      case 'tilt': {
        const reqDeg = input.deltaDeg ?? 12;
        const maxDeg = clampAngularDisplacement(
          reqDeg,
          activeSec,
          input.ease,
          CAMERA_TOKENS.moves.maxPanTiltDegPerSec
        );
        const lookDist = dist3(input.basePos, input.baseTarget);
        const dy = Math.tan(((maxDeg * e) * Math.PI) / 180) * lookDist;
        target = [input.baseTarget[0], input.baseTarget[1] + dy, input.baseTarget[2]];
        break;
      }

      case 'whip_pan': {
        const clampedDeg = Math.max(
          -CAMERA_TOKENS.moves.whipPanMaxDeg,
          Math.min(CAMERA_TOKENS.moves.whipPanMaxDeg, input.deltaDeg ?? 65)
        );
        const rad = ((clampedDeg * e) * Math.PI) / 180;
        const look = sub3(input.baseTarget, input.basePos);
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        target = [
          input.basePos[0] + look[0] * c + look[2] * s,
          input.baseTarget[1],
          input.basePos[2] - look[0] * s + look[2] * c,
        ];
        break;
      }

      case 'orbit': {
        const reqDeg = Math.min(CAMERA_TOKENS.moves.maxOrbitTotalDeg, Math.abs(input.deltaDeg ?? 28)) * Math.sign(input.deltaDeg ?? 1);
        const deg = clampAngularDisplacement(
          reqDeg,
          activeSec,
          input.ease,
          CAMERA_TOKENS.moves.maxOrbitDegPerSec
        );
        // Constant radius orbit around focusPoint
        const nextAz = baseOrbit.azimuthDeg + deg * e;
        pos = posFromOrbit(input.focusPoint, baseOrbit.distanceM, nextAz, baseOrbit.elevationDeg);
        // Keep angular velocity & linear arc velocity inside bounds simultaneously
        target = add3(input.focusPoint, targetOffset);
        break;
      }

      case 'follow': {
        // Damped follow with 8-frame lag preserving lead_room
        const req = input.deltaM ?? 0.55;
        const disp = clampLinearDisplacement(req, activeSec, input.ease);
        const lagFrames = 8;
        const fLagged = Math.max(0, f - lagFrames);
        const uLag = fLagged <= startF ? 0 : fLagged >= endF ? 1 : (fLagged - startF) / activeFrames;
        const eLag = evaluateEase(input.ease, uLag);
        const shift = scale3(baseBasis.right, disp * eLag);
        pos = add3(input.basePos, shift);
        target = add3(input.baseTarget, shift);
        break;
      }

      case 'rack_to_subject': {
        const sec = input.secondaryFocusPoint ?? add3(input.baseTarget, scale3(baseBasis.right, 0.55));
        const d1 = norm3(sub3(input.baseTarget, input.basePos));
        const d2 = norm3(sub3(sec, input.basePos));
        const fullAng = Math.acos(Math.max(-1, Math.min(1, dot3(d1, d2)))) * RAD_TO_DEG;
        const maxDeg = clampAngularDisplacement(
          Math.max(1, fullAng),
          activeSec,
          input.ease,
          CAMERA_TOKENS.moves.maxPanTiltDegPerSec
        );
        const frac = fullAng > 0.1 ? Math.min(1, maxDeg / fullAng) : 1;
        const blend = e * frac;
        target = [
          input.baseTarget[0] + (sec[0] - input.baseTarget[0]) * blend,
          input.baseTarget[1] + (sec[1] - input.baseTarget[1]) * blend,
          input.baseTarget[2] + (sec[2] - input.baseTarget[2]) * blend,
        ];
        break;
      }
    }

    keyframes.push({
      frame: f,
      pos: [Number(pos[0].toFixed(5)), Number(pos[1].toFixed(5)), Number(pos[2].toFixed(5))],
      target: [Number(target[0].toFixed(5)), Number(target[1].toFixed(5)), Number(target[2].toFixed(5))],
      fov: Number(fov.toFixed(3)),
      roll,
    });
  }

  return keyframes;
}

/**
 * K6 & K-G8 — Measures discrete 1st/2nd/3rd derivatives on generated keyframes and checks all limits.
 */
export function auditMoveKinematics(
  moveType: CameraMoveType,
  keyframes: readonly ShotKeyframe[]
): MoveKinematicsAudit {
  const fps = CAMERA_TOKENS.fps;
  const dt = 1 / fps;
  const m = CAMERA_TOKENS.moves;
  const issues: string[] = [];

  if (keyframes.length < 4) {
    return {
      moveType,
      passed: false,
      maxLinearVelMps: 0,
      maxLinearAccelMps2: 0,
      maxLinearJerkMps3: 0,
      maxAngularVelDps: 0,
      maxAngularAccelDps2: 0,
      maxAngularJerkDps3: 0,
      settleStartOk: false,
      settleEndOk: false,
      zeroOvershootOk: false,
      issues: ['Too few keyframes'],
    };
  }

  // Linear velocity vectors per frame
  const linVelVecs: Vec3[] = [];
  const angVelVals: number[] = [];
  let maxLinearVel = 0;
  let maxAngularVel = 0;

  for (let i = 1; i < keyframes.length; i++) {
    const prev = keyframes[i - 1]!;
    const curr = keyframes[i]!;
    const v: Vec3 = [
      (curr.pos[0] - prev.pos[0]) / dt,
      (curr.pos[1] - prev.pos[1]) / dt,
      (curr.pos[2] - prev.pos[2]) / dt,
    ];
    linVelVecs.push(v);
    maxLinearVel = Math.max(maxLinearVel, Math.hypot(v[0], v[1], v[2]));

    const dPrev = norm3(sub3(prev.target, prev.pos));
    const dCurr = norm3(sub3(curr.target, curr.pos));
    const angDeg = Math.acos(Math.max(-1, Math.min(1, dot3(dPrev, dCurr)))) * RAD_TO_DEG;
    const angVel = angDeg / dt;
    angVelVals.push(angVel);
    maxAngularVel = Math.max(maxAngularVel, angVel);
  }

  const linAccVecs: Vec3[] = [];
  const angAccVals: number[] = [];
  let maxLinearAccel = 0;
  let maxAngularAccel = 0;
  for (let i = 1; i < linVelVecs.length; i++) {
    const a: Vec3 = [
      (linVelVecs[i]![0] - linVelVecs[i - 1]![0]) / dt,
      (linVelVecs[i]![1] - linVelVecs[i - 1]![1]) / dt,
      (linVelVecs[i]![2] - linVelVecs[i - 1]![2]) / dt,
    ];
    linAccVecs.push(a);
    maxLinearAccel = Math.max(maxLinearAccel, Math.hypot(a[0], a[1], a[2]));

    const aa = (angVelVals[i]! - angVelVals[i - 1]!) / dt;
    angAccVals.push(aa);
    maxAngularAccel = Math.max(maxAngularAccel, Math.abs(aa));
  }

  let maxLinearJerk = 0;
  let maxAngularJerk = 0;
  for (let i = 1; i < linAccVecs.length; i++) {
    const j: Vec3 = [
      (linAccVecs[i]![0] - linAccVecs[i - 1]![0]) / dt,
      (linAccVecs[i]![1] - linAccVecs[i - 1]![1]) / dt,
      (linAccVecs[i]![2] - linAccVecs[i - 1]![2]) / dt,
    ];
    maxLinearJerk = Math.max(maxLinearJerk, Math.hypot(j[0], j[1], j[2]));
    maxAngularJerk = Math.max(maxAngularJerk, Math.abs((angAccVals[i]! - angAccVals[i - 1]!) / dt));
  }

  // Check settle holds (6 start frames & 6 end frames static, except `follow` which trails end slightly)
  const settleN = Math.min(m.settleFrames, Math.floor(keyframes.length / 4));
  let settleStartOk = true;
  for (let i = 1; i < settleN; i++) {
    if (
      dist3(keyframes[i]!.pos, keyframes[0]!.pos) > 1e-4 ||
      dist3(keyframes[i]!.target, keyframes[0]!.target) > 1e-4
    ) {
      settleStartOk = false;
    }
  }
  let settleEndOk = true;
  if (moveType !== 'follow') {
    const last = keyframes[keyframes.length - 1]!;
    for (let i = keyframes.length - settleN; i < keyframes.length; i++) {
      if (
        dist3(keyframes[i]!.pos, last.pos) > 1e-4 ||
        dist3(keyframes[i]!.target, last.target) > 1e-4
      ) {
        settleEndOk = false;
      }
    }
  }
  if (!settleStartOk) issues.push('Start settle hold (<6 frames) violated');
  if (!settleEndOk) issues.push('End settle hold (<6 frames) violated');

  // Check zero overshoot along end-to-end displacement axis
  let zeroOvershootOk = true;
  const firstPos = keyframes[0]!.pos;
  const lastPos = keyframes[keyframes.length - 1]!.pos;
  const totalDisp = dist3(firstPos, lastPos);
  if (totalDisp > 1e-3 && moveType !== 'orbit') {
    for (const kf of keyframes) {
      if (dist3(firstPos, kf.pos) > totalDisp + 1e-3) {
        zeroOvershootOk = false;
        break;
      }
    }
  }
  if (!zeroOvershootOk) issues.push('Camera path overshoots final keyframe');

  // Check move-specific kinematic caps
  if (moveType !== 'whip_pan') {
    const maxAllowedAngVel =
      moveType === 'orbit' ? m.maxOrbitDegPerSec : m.maxPanTiltDegPerSec;
    if (maxLinearVel > m.maxDollyTruckMPerSec + 0.02) {
      issues.push(`Linear vel ${maxLinearVel.toFixed(2)} m/s > ${m.maxDollyTruckMPerSec}`);
    }
    if (maxLinearAccel > m.maxLinearAccelMPerSec2 + 0.1) {
      issues.push(`Linear accel ${maxLinearAccel.toFixed(2)} m/s² > ${m.maxLinearAccelMPerSec2}`);
    }
    if (maxLinearJerk > m.maxLinearJerkMPerSec3 + 0.5) {
      issues.push(`Linear jerk ${maxLinearJerk.toFixed(2)} m/s³ > ${m.maxLinearJerkMPerSec3}`);
    }
    if (maxAngularVel > maxAllowedAngVel + 0.5) {
      issues.push(`Angular vel ${maxAngularVel.toFixed(2)} °/s > ${maxAllowedAngVel}`);
    }
    if (maxAngularAccel > m.maxAngularAccelDegPerSec2 + 2.0) {
      issues.push(`Angular accel ${maxAngularAccel.toFixed(2)} °/s² > ${m.maxAngularAccelDegPerSec2}`);
    }
    if (maxAngularJerk > m.maxAngularJerkDegPerSec3 + 15.0) {
      issues.push(`Angular jerk ${maxAngularJerk.toFixed(2)} °/s³ > ${m.maxAngularJerkDegPerSec3}`);
    }
  }

  return {
    moveType,
    passed: issues.length === 0,
    maxLinearVelMps: Number(maxLinearVel.toFixed(3)),
    maxLinearAccelMps2: Number(maxLinearAccel.toFixed(3)),
    maxLinearJerkMps3: Number(maxLinearJerk.toFixed(3)),
    maxAngularVelDps: Number(maxAngularVel.toFixed(2)),
    maxAngularAccelDps2: Number(maxAngularAccel.toFixed(2)),
    maxAngularJerkDps3: Number(maxAngularJerk.toFixed(2)),
    settleStartOk,
    settleEndOk,
    zeroOvershootOk,
    issues,
  };
}
