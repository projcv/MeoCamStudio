import * as THREE from 'three';
import { SCALE } from '../../tokens/scale';

export interface TwoBoneIKResult {
  shoulderPitchX: number;
  shoulderRollZ: number;
  elbowBend: number;
  reachable: boolean;
  distanceToTarget: number;
  maxReach: number;
  wristPos: THREE.Vector3;
}

/**
 * Analytic 2-Bone Arm IK Solver (Section 6.2):
 * Solves shoulder pitch/roll and elbow flexion to reach `targetLocal` (relative to shoulder origin)
 * with a pole constraint keeping elbows bending naturally forward (never hyper-extended backwards).
 */
export function solveTwoBoneArmIK(
  targetLocal: THREE.Vector3,
  upperLen: number,
  lowerLen: number
): TwoBoneIKResult {
  const totalLen = upperLen + lowerLen;
  const maxReach = totalLen * SCALE.maxArmReachRatio;
  const rawDist = targetLocal.length();
  const reachable = rawDist <= maxReach && rawDist >= Math.abs(upperLen - lowerLen) + 0.02;

  const clampedDist = THREE.MathUtils.clamp(
    rawDist,
    Math.abs(upperLen - lowerLen) + 0.04,
    totalLen * 0.995
  );

  // Law of cosines for elbow interior angle
  const cosElbow = THREE.MathUtils.clamp(
    (upperLen * upperLen + lowerLen * lowerLen - clampedDist * clampedDist) /
      (2 * upperLen * lowerLen),
    -1,
    1
  );
  const interiorAngle = Math.acos(cosElbow);
  const elbowBend = Math.max(0.05, Math.PI - interiorAngle);

  // Law of cosines for upper-arm elevation offset relative to target ray
  const cosAlpha = THREE.MathUtils.clamp(
    (upperLen * upperLen + clampedDist * clampedDist - lowerLen * lowerLen) /
      (2 * upperLen * clampedDist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  // Base angle from resting downward arm (0, -1, 0) to target in Y-Z sagittal plane
  const targetDir = targetLocal.clone().normalize();
  const basePitch = Math.atan2(targetDir.z, -targetDir.y);
  const shoulderPitchX = -(basePitch - alpha);
  const shoulderRollZ = THREE.MathUtils.clamp(Math.atan2(targetDir.x, -targetDir.y) * 0.65, -0.95, 0.95);

  const wristPos = targetDir.multiplyScalar(clampedDist);
  return {
    shoulderPitchX,
    shoulderRollZ,
    elbowBend,
    reachable,
    distanceToTarget: rawDist,
    maxReach,
    wristPos,
  };
}
