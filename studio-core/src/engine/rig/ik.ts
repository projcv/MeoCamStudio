import * as THREE from 'three';
import { SCALE } from '../../tokens/scale';

export interface TwoBoneIKResult {
  shoulderPitchX: number;
  shoulderYawY: number;
  shoulderRollZ: number;
  elbowBend: number;
  reachable: boolean;
  distanceToTarget: number;
  maxReach: number;
  wristPos: THREE.Vector3;
  elbowPos: THREE.Vector3;
}

export interface WristOrientationResult {
  wristRotX: number;
  wristRotY: number;
  wristRotZ: number;
}

// Reusable scratch math objects (Zero-GC per frame)
const _dir = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _bendNormal = new THREE.Vector3();
const _upperDir = new THREE.Vector3();
const _forearmDir = new THREE.Vector3();
const _elbowWorld = new THREE.Vector3();
const _wristWorld = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _qShoulder = new THREE.Quaternion();
const _qElbow = new THREE.Quaternion();
const _qForearm = new THREE.Quaternion();
const _qForearmInv = new THREE.Quaternion();
const _qDesired = new THREE.Quaternion();
const _qWrist = new THREE.Quaternion();
const _eWrist = new THREE.Euler(0, 0, 0, 'XYZ');

/**
 * Exact 3D Analytic 2-Bone Arm IK Solver (XYZ Euler shoulder + local-X elbow flexion):
 * - Rest pose: upper arm points along (0, -upperLen, 0), forearm along (0, -lowerLen, 0).
 * - Elbow bends anatomically forward via `elbowGroup.rotation.x = -elbowBend` (elbowBend >= 0),
 *   moving the forearm toward local +Z in the shoulder frame.
 * - Constructs an exact 3D orthonormal shoulder basis so forward kinematics
 *   `shoulder(XYZ) -> elbow(-elbowBend around X) -> wrist(0, -lowerLen, 0)` lands
 *   precisely on `targetLocal` (error < 0.002 units when reachable) with natural elbow pole!
 */
export function solveTwoBoneArmIK(
  targetLocal: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  side: -1 | 1 = 1,
  poleHint?: THREE.Vector3
): TwoBoneIKResult {
  const totalLen = upperLen + lowerLen;
  const maxReach = totalLen * SCALE.maxArmReachRatio;
  const minDist = Math.abs(upperLen - lowerLen) + 0.035;
  const rawDist = targetLocal.length();
  const reachable = rawDist <= maxReach && rawDist >= minDist;

  if (rawDist < 1e-5) {
    return {
      shoulderPitchX: 0,
      shoulderYawY: 0,
      shoulderRollZ: 0,
      elbowBend: 0.2,
      reachable: false,
      distanceToTarget: 0,
      maxReach,
      wristPos: new THREE.Vector3(0, -totalLen, 0),
      elbowPos: new THREE.Vector3(0, -upperLen, 0),
    };
  }

  const clampedDist = THREE.MathUtils.clamp(rawDist, minDist, totalLen * 0.996);
  _dir.copy(targetLocal).divideScalar(rawDist);

  // Law of cosines for interior elbow angle and shoulder offset angle alpha
  const cosElbow = THREE.MathUtils.clamp(
    (upperLen * upperLen + lowerLen * lowerLen - clampedDist * clampedDist) /
      (2 * upperLen * lowerLen),
    -1,
    1
  );
  const interiorAngle = Math.acos(cosElbow);
  const elbowBend = THREE.MathUtils.clamp(Math.PI - interiorAngle, 0.04, 2.55);

  const cosAlpha = THREE.MathUtils.clamp(
    (upperLen * upperLen + clampedDist * clampedDist - lowerLen * lowerLen) /
      (2 * upperLen * clampedDist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  // Anatomical elbow pole: points slightly outward (side * X), downward (-Y), and slightly back (-Z)
  // so the elbow always stays clear of the ribcage and bends naturally forward toward the mouth/table.
  if (poleHint) {
    _pole.copy(poleHint);
  } else {
    _pole.set(side * 0.58, -0.58, -0.56);
  }

  // Project pole perpendicular to target ray `_dir` to define the arm bending plane
  const dotPole = _pole.dot(_dir);
  _pole.addScaledVector(_dir, -dotPole);
  if (_pole.lengthSq() < 1e-5) {
    _pole.set(side, -0.25, -0.35);
    _pole.addScaledVector(_dir, -_pole.dot(_dir));
  }
  _pole.normalize();

  // Elbow position lies along `_dir * cos(alpha) + _pole * sin(alpha)` at length `upperLen`
  _upperDir
    .copy(_dir)
    .multiplyScalar(Math.cos(alpha))
    .addScaledVector(_pole, Math.sin(alpha))
    .normalize();

  _elbowWorld.copy(_upperDir).multiplyScalar(upperLen);
  _wristWorld.copy(_dir).multiplyScalar(clampedDist);
  _forearmDir.copy(_wristWorld).sub(_elbowWorld).normalize();

  // Build exact orthonormal shoulder frame matching rest pose:
  // - Local -Y axis points along upper arm (`_upperDir`), so local +Y = -_upperDir.
  // - With `elbowGroup.rotation.x = -elbowBend` (elbowBend > 0), a point (0, -lowerLen, 0) rotates to
  //   `(0, -lowerLen*cos(elbowBend), +lowerLen*sin(elbowBend))`.
  //   Therefore local +Z MUST point in the forearm-bending direction perpendicular to upper arm!
  _yAxis.copy(_upperDir).negate().normalize();

  // Component of `_forearmDir` perpendicular to `_upperDir` gives exact local +Z
  _zAxis.copy(_forearmDir).addScaledVector(_upperDir, -_forearmDir.dot(_upperDir));
  if (_zAxis.lengthSq() < 1e-6) {
    // Nearly straight arm: pick plane perpendicular to pole
    _zAxis.copy(_pole).negate();
    _zAxis.addScaledVector(_upperDir, -_zAxis.dot(_upperDir));
  }
  _zAxis.normalize();

  // Right-handed basis: X = Y × Z
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  // Re-orthogonalize Z = X × Y
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _rotMat.makeBasis(_xAxis, _yAxis, _zAxis);
  _euler.setFromRotationMatrix(_rotMat, 'XYZ');

  return {
    shoulderPitchX: _euler.x,
    shoulderYawY: _euler.y,
    shoulderRollZ: _euler.z,
    elbowBend,
    reachable,
    distanceToTarget: rawDist,
    maxReach,
    wristPos: _wristWorld.clone(),
    elbowPos: _elbowWorld.clone(),
  };
}

/**
 * Forward Kinematics check helper for testing & exact wrist/prop alignment.
 * Computes exact wrist position in shoulder-local space given shoulder XYZ Euler and elbowBend.
 */
export function computeArmForwardKinematics(
  shoulderPitchX: number,
  shoulderYawY: number,
  shoulderRollZ: number,
  elbowBend: number,
  upperLen: number,
  lowerLen: number
): { elbowPos: THREE.Vector3; wristPos: THREE.Vector3 } {
  _euler.set(shoulderPitchX, shoulderYawY, shoulderRollZ, 'XYZ');
  _qShoulder.setFromEuler(_euler);
  _qElbow.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -elbowBend);

  const elbowPos = new THREE.Vector3(0, -upperLen, 0).applyQuaternion(_qShoulder);
  const forearmOffset = new THREE.Vector3(0, -lowerLen, 0)
    .applyQuaternion(_qElbow)
    .applyQuaternion(_qShoulder);
  const wristPos = elbowPos.clone().add(forearmOffset);
  return { elbowPos, wristPos };
}

/**
 * Exact Wrist Orientation Solver:
 * Computes local wrist XYZ Euler `(wristRotX, wristRotY, wristRotZ)` so a held object
 * (such as a teacup, oil lamp, or letter) maintains an exact desired orientation in torso/world space
 * regardless of how the shoulder and elbow bend across the chest!
 *
 * - `desiredPitchX = 0, desiredRollZ = 0` keeps a teacup strictly UPRIGHT / LEVEL (zero spill!).
 * - `desiredPitchX = -0.62` tilts the cup rim smoothly toward the mouth during drinking!
 */
export function solveWristOrientation(params: {
  torsoPitchX?: number;
  shoulderPitchX: number;
  shoulderYawY: number;
  shoulderRollZ: number;
  elbowBend: number;
  desiredPitchX: number;
  desiredYawY?: number;
  desiredRollZ?: number;
}): WristOrientationResult {
  const torsoPitch = params.torsoPitchX ?? 0;

  // Parent chain orientation: torso(X) * shoulder(XYZ) * elbow(-elbowBend around X)
  _euler.set(torsoPitch, 0, 0, 'XYZ');
  _qForearm.setFromEuler(_euler);

  _euler.set(params.shoulderPitchX, params.shoulderYawY, params.shoulderRollZ, 'XYZ');
  _qShoulder.setFromEuler(_euler);
  _qForearm.multiply(_qShoulder);

  _euler.set(-params.elbowBend, 0, 0, 'XYZ');
  _qElbow.setFromEuler(_euler);
  _qForearm.multiply(_qElbow);

  // Desired prop orientation in character root space (Y-up!)
  _euler.set(
    params.desiredPitchX,
    params.desiredYawY ?? 0,
    params.desiredRollZ ?? 0,
    'XYZ'
  );
  _qDesired.setFromEuler(_euler);

  // qWrist = inv(qForearm) * qDesired
  _qForearmInv.copy(_qForearm).invert();
  _qWrist.copy(_qForearmInv).multiply(_qDesired);
  _eWrist.setFromQuaternion(_qWrist, 'XYZ');

  return {
    wristRotX: _eWrist.x,
    wristRotY: _eWrist.y,
    wristRotZ: _eWrist.z,
  };
}
