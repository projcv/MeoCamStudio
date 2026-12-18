/**
 * K6 — 15 CINEMATIC CAMERA MOVES & DERIVATIVE SMOOTHNESS VALIDATOR (Gate K-G8)
 * Supports all 15 moves:
 *   static, pan, tilt, dolly_in, dolly_out, truck, pedestal, push_in, pull_out,
 *   reveal_pullback, orbit, follow, crane, whip_pan, rack_to_subject
 * Enforces:
 *   - 6-frame start/end settle (except whip_pan)
 *   - Zero overshoot
 *   - Roll = 0 unless dutch <= 8°
 *   - Motivation required for non-static moves
 *   - Velocity & jerk limits (1st / 2nd / 3rd derivatives)
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from './camera.tokens';
import type { ShotMoveType, ShotSpec } from './ShotSpec';
import { evalMoveProgress } from './ease';
import { basis, posFromOrbit, orbitFromPos, seedFromString } from './coords';

export interface CameraKeyframe {
  readonly frame: number;
  readonly C: readonly [number, number, number];
  readonly T: readonly [number, number, number];
  readonly fov: number;
  readonly roll: number; // degrees
}

export interface MoveValidationResult {
  readonly pass: boolean;
  readonly moveType: ShotMoveType;
  readonly maxLinearSpeedMPerS: number;
  readonly maxAngularSpeedDegPerS: number;
  readonly maxPosJerkMPerS3: number;
  readonly maxAngJerkDegPerS3: number;
  readonly hasOvershoot: boolean;
  readonly rollValid: boolean;
  readonly motivationValid: boolean;
  readonly errors: readonly string[];
}

export interface GenerateMoveTrackInput {
  readonly spec: ShotSpec;
  readonly baseC: THREE.Vector3;
  readonly baseT: THREE.Vector3;
  readonly baseFov: number;
  readonly secondaryTarget?: THREE.Vector3; // for rack_to_subject
  readonly subjectFollowOffset?: (u: number) => THREE.Vector3;
}

/**
 * Generates deterministic per-frame camera keyframes for any of the 15 move types.
 */
export function generateCameraMoveTrack(input: GenerateMoveTrackInput): readonly CameraKeyframe[] {
  const { spec, baseC, baseT, baseFov } = input;
  const durationF = Math.max(1, spec.duration_f);
  const move = spec.move;
  const roll = Math.max(
    -CAMERA_TOKENS.maxDutchRollDeg,
    Math.min(CAMERA_TOKENS.maxDutchRollDeg, spec.angle.dutch ?? 0)
  );
  const isWhip = move.type === 'whip_pan';
  const settle = isWhip ? 0 : move.settleFrames ?? CAMERA_TOKENS.moves.settleFramesStart;

  const { forward: fwd, right, up } = basis(baseC, baseT);
  const dist0 = Math.max(0.2, baseC.distanceTo(baseT));
  const orb0 = orbitFromPos(baseC, baseT);

  const frames: CameraKeyframe[] = [];

  for (let f = 0; f < durationF; f++) {
    const u =
      move.type === 'static'
        ? 0
        : evalMoveProgress(f, durationF, settle, settle, move.ease);

    const C = baseC.clone();
    const T = baseT.clone();
    let fov = baseFov;

    switch (move.type) {
      case 'static':
        break;

      case 'pan': {
        // Horizontal camera head rotation around C (amount in degrees)
        const angleRad = (((move.amount || 12) * u) * Math.PI) / 180;
        const offset = baseT.clone().sub(baseC);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
        T.copy(baseC).add(offset);
        break;
      }

      case 'tilt': {
        // Vertical camera head rotation around camera right axis (amount in degrees)
        const angleRad = (((move.amount || 8) * u) * Math.PI) / 180;
        const offset = baseT.clone().sub(baseC);
        offset.applyAxisAngle(right, angleRad);
        T.copy(baseC).add(offset);
        break;
      }

      case 'dolly_in': {
        const amt = Math.min(dist0 * 0.45, Math.abs(move.amount || 0.45));
        C.addScaledVector(fwd, amt * u);
        break;
      }

      case 'dolly_out': {
        const amt = Math.abs(move.amount || 0.50);
        C.addScaledVector(fwd, -amt * u);
        break;
      }

      case 'truck': {
        const amt = move.amount || 0.55;
        C.addScaledVector(right, amt * u);
        T.addScaledVector(right, amt * u);
        break;
      }

      case 'pedestal': {
        const amt = move.amount || 0.35;
        C.y += amt * u;
        T.y += amt * u;
        break;
      }

      case 'push_in': {
        // Subtle emotional push-in: dolly + mild fov tightening
        const amt = Math.min(dist0 * 0.25, Math.abs(move.amount || 0.32));
        C.addScaledVector(fwd, amt * u);
        fov = Math.max(20, baseFov - 1.8 * u);
        break;
      }

      case 'pull_out': {
        const amt = Math.abs(move.amount || 0.45);
        C.addScaledVector(fwd, -amt * u);
        fov = Math.min(55, baseFov + 1.5 * u);
        break;
      }

      case 'reveal_pullback': {
        // Starts tighter on subject, pulls back & slightly lifts to reveal room/environment
        const amt = Math.abs(move.amount || 1.15);
        C.addScaledVector(fwd, -amt * u);
        C.y += 0.14 * u;
        fov = Math.min(52, baseFov + 3.0 * u);
        break;
      }

      case 'orbit': {
        const deg = Math.max(
          -CAMERA_TOKENS.moves.maxOrbitDegPerShot,
          Math.min(CAMERA_TOKENS.moves.maxOrbitDegPerShot, move.amount || 24)
        );
        const pos = posFromOrbit(baseT, orb0.d, orb0.azimuthDeg + deg * u, orb0.elevationDeg);
        C.copy(pos);
        break;
      }

      case 'follow': {
        // Damped tracking behind subject motion (default lateral/forward drift if no path provided)
        const disp = input.subjectFollowOffset
          ? input.subjectFollowOffset(u)
          : right.clone().multiplyScalar((move.amount || 0.6) * u);
        C.add(disp);
        T.add(disp);
        break;
      }

      case 'crane': {
        // Arc upward & back while tilting slightly down to keep subject framed
        const lift = move.amount || 0.85;
        C.addScaledVector(up, lift * u);
        C.addScaledVector(fwd, -Math.abs(lift) * 0.45 * u);
        T.y += lift * 0.18 * u;
        break;
      }

      case 'whip_pan': {
        // Fast intentional transitional whip pan (6..10 frames, <= 90°)
        const deg = Math.max(
          -CAMERA_TOKENS.moves.whipPanMaxDeg,
          Math.min(CAMERA_TOKENS.moves.whipPanMaxDeg, move.amount || 65)
        );
        const angleRad = ((deg * u) * Math.PI) / 180;
        const offset = baseT.clone().sub(baseC);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
        T.copy(baseC).add(offset);
        break;
      }

      case 'rack_to_subject': {
        // Smooth target shift from primary to secondary subject + subtle fov breath
        const targetB =
          input.secondaryTarget ?? baseT.clone().addScaledVector(right, move.amount || 0.75);
        T.lerpVectors(baseT, targetB, u);
        fov = baseFov + Math.sin(u * Math.PI) * 0.6;
        break;
      }
    }

    frames.push({
      frame: f,
      C: [Number(C.x.toFixed(5)), Number(C.y.toFixed(5)), Number(C.z.toFixed(5))],
      T: [Number(T.x.toFixed(5)), Number(T.y.toFixed(5)), Number(T.z.toFixed(5))],
      fov: Number(fov.toFixed(4)),
      roll: Number(roll.toFixed(4)),
    });
  }

  return frames;
}

/**
 * Validates a generated camera keyframe track against Gate K-G8:
 * - Roll <= maxDutchRollDeg (or 0 unless dutch)
 * - Non-static moves must have motivation !== 'none'
 * - Speed limits (pan/tilt <= 20°/s except whip_pan; dolly/truck <= 1.2 m/s; orbit <= 25°/s)
 * - Smoothness (1st, 2nd, 3rd derivatives bounded, zero overshoot)
 */
export function validateCameraMoveTrack(
  spec: ShotSpec,
  keyframes: readonly CameraKeyframe[],
  fps = CAMERA_TOKENS.fps
): MoveValidationResult {
  const errors: string[] = [];
  const moveType = spec.move.type;
  const dt = 1 / fps;

  // Motivation check (K6: every non-static move needs motivation)
  const motivationValid = moveType === 'static' || spec.move.motivation !== 'none';
  if (!motivationValid) {
    errors.push(`Move "${moveType}" requires motivation !== "none"`);
  }

  // Roll check
  const rollValid = keyframes.every((k) => Math.abs(k.roll) <= CAMERA_TOKENS.maxDutchRollDeg + 1e-4);
  if (!rollValid) {
    errors.push(`Roll exceeds maxDutchRollDeg (${CAMERA_TOKENS.maxDutchRollDeg}°)`);
  }

  // Whip pan frame range check
  if (moveType === 'whip_pan') {
    const [minF, maxF] = CAMERA_TOKENS.moves.whipPanFramesRange;
    if (keyframes.length < minF || keyframes.length > maxF) {
      errors.push(`whip_pan duration ${keyframes.length}f outside [${minF}, ${maxF}]f`);
    }
  }

  const posVel: THREE.Vector3[] = [];
  const angVelDeg: number[] = [];
  let maxLinearSpeedMPerS = 0;
  let maxAngularSpeedDegPerS = 0;

  // Check monotonic progress (no overshoot relative to start->end chord)
  let hasOvershoot = false;
  const startC = new THREE.Vector3(...keyframes[0]!.C);
  const endC = new THREE.Vector3(...keyframes[keyframes.length - 1]!.C);
  const chordC = endC.clone().sub(startC);
  const chordCLen = chordC.length();
  const startFwd = new THREE.Vector3(...keyframes[0]!.T).sub(startC).normalize();
  const endFwd = new THREE.Vector3(...keyframes[keyframes.length - 1]!.T).sub(endC).normalize();
  const totalYawSpan = (Math.acos(Math.max(-1, Math.min(1, startFwd.dot(endFwd)))) * 180) / Math.PI;

  for (let i = 1; i < keyframes.length; i++) {
    const p0 = new THREE.Vector3(...keyframes[i - 1]!.C);
    const p1 = new THREE.Vector3(...keyframes[i]!.C);
    const v = p1.clone().sub(p0).divideScalar(dt);
    posVel.push(v);
    const speed = v.length();
    if (speed > maxLinearSpeedMPerS) maxLinearSpeedMPerS = speed;

    const d0 = new THREE.Vector3(...keyframes[i - 1]!.T).sub(p0).normalize();
    const d1 = new THREE.Vector3(...keyframes[i]!.T).sub(p1).normalize();
    const angDeg = (Math.acos(Math.max(-1, Math.min(1, d0.dot(d1)))) * 180) / Math.PI;
    const wDegPerS = angDeg / dt;
    angVelDeg.push(wDegPerS);
    if (wDegPerS > maxAngularSpeedDegPerS) maxAngularSpeedDegPerS = wDegPerS;

    // Overshoot check along linear chord for linear moves (skip orbit/crane arcs)
    if (
      chordCLen > 0.05 &&
      moveType !== 'orbit' &&
      moveType !== 'crane' &&
      moveType !== 'follow'
    ) {
      const proj = p1.clone().sub(startC).dot(chordC) / (chordCLen * chordCLen);
      if (proj < -0.02 || proj > 1.02) {
        hasOvershoot = true;
      }
    }
    if (
      totalYawSpan > 1.0 &&
      (moveType === 'pan' || moveType === 'tilt' || moveType === 'whip_pan')
    ) {
      const aFromStart = (Math.acos(Math.max(-1, Math.min(1, startFwd.dot(d1)))) * 180) / Math.PI;
      if (aFromStart > totalYawSpan + 0.25) {
        hasOvershoot = true;
      }
    }
  }

  if (hasOvershoot) {
    errors.push(`Move "${moveType}" exhibits overshoot`);
  }

  // 2nd & 3rd derivatives (acceleration & jerk)
  let maxPosJerkMPerS3 = 0;
  let maxAngJerkDegPerS3 = 0;
  const posAcc: THREE.Vector3[] = [];
  const angAcc: number[] = [];

  for (let i = 1; i < posVel.length; i++) {
    posAcc.push(posVel[i]!.clone().sub(posVel[i - 1]!).divideScalar(dt));
    angAcc.push((angVelDeg[i]! - angVelDeg[i - 1]!) / dt);
  }
  for (let i = 1; i < posAcc.length; i++) {
    const jP = posAcc[i]!.clone().sub(posAcc[i - 1]!).length() / dt;
    if (jP > maxPosJerkMPerS3) maxPosJerkMPerS3 = jP;
    const jA = Math.abs(angAcc[i]! - angAcc[i - 1]!) / dt;
    if (jA > maxAngJerkDegPerS3) maxAngJerkDegPerS3 = jA;
  }

  // Speed checks per K6 spec
  if (moveType === 'pan' || moveType === 'tilt') {
    if (maxAngularSpeedDegPerS > CAMERA_TOKENS.moves.maxPanTiltDegPerSec + 0.5) {
      errors.push(
        `${moveType} angular speed ${maxAngularSpeedDegPerS.toFixed(1)}°/s > ${CAMERA_TOKENS.moves.maxPanTiltDegPerSec}°/s`
      );
    }
  } else if (moveType === 'orbit') {
    if (maxAngularSpeedDegPerS > CAMERA_TOKENS.moves.maxOrbitDegPerSec + 0.5) {
      errors.push(
        `orbit angular speed ${maxAngularSpeedDegPerS.toFixed(1)}°/s > ${CAMERA_TOKENS.moves.maxOrbitDegPerSec}°/s`
      );
    }
  } else if (
    moveType === 'dolly_in' ||
    moveType === 'dolly_out' ||
    moveType === 'truck' ||
    moveType === 'pedestal' ||
    moveType === 'push_in' ||
    moveType === 'pull_out'
  ) {
    if (maxLinearSpeedMPerS > CAMERA_TOKENS.moves.maxDollyTruckMPerSec + 0.05) {
      errors.push(
        `${moveType} linear speed ${maxLinearSpeedMPerS.toFixed(2)}m/s > ${CAMERA_TOKENS.moves.maxDollyTruckMPerSec}m/s`
      );
    }
  }

  if (moveType !== 'whip_pan') {
    if (maxPosJerkMPerS3 > CAMERA_TOKENS.moves.maxPosJerkMPerS3) {
      errors.push(
        `Linear jerk ${maxPosJerkMPerS3.toFixed(2)} m/s³ > ${CAMERA_TOKENS.moves.maxPosJerkMPerS3}`
      );
    }
    if (maxAngJerkDegPerS3 > CAMERA_TOKENS.moves.maxAngJerkDegPerS3) {
      errors.push(
        `Angular jerk ${maxAngJerkDegPerS3.toFixed(1)} °/s³ > ${CAMERA_TOKENS.moves.maxAngJerkDegPerS3}`
      );
    }
  }

  return {
    pass: errors.length === 0,
    moveType,
    maxLinearSpeedMPerS: Number(maxLinearSpeedMPerS.toFixed(3)),
    maxAngularSpeedDegPerS: Number(maxAngularSpeedDegPerS.toFixed(2)),
    maxPosJerkMPerS3: Number(maxPosJerkMPerS3.toFixed(2)),
    maxAngJerkDegPerS3: Number(maxAngJerkDegPerS3.toFixed(2)),
    hasOvershoot,
    rollValid,
    motivationValid,
    errors,
  };
}

/**
 * Computes a deterministic hash string over all keyframes (for determinism testing K-G12).
 */
export function hashCameraKeyframes(keyframes: readonly CameraKeyframe[]): string {
  const packed = keyframes
    .map(
      (k) =>
        `${k.frame}:${k.C[0].toFixed(4)},${k.C[1].toFixed(4)},${k.C[2].toFixed(4)}|${k.T[0].toFixed(4)},${k.T[1].toFixed(4)},${k.T[2].toFixed(4)}|${k.fov.toFixed(3)}|${k.roll.toFixed(3)}`
    )
    .join(';');
  return `kf_${seedFromString(packed).toString(16).padStart(8, '0')}`;
}
