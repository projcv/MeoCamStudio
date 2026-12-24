/**
 * 2D Two-Bone Analytic Inverse Kinematics & Bend Helpers (P3-1, §5.3a)
 * Pure, stateless, NaN-free solver for arms & legs in metres (+y up).
 * - Guarantees constant bone lengths L1 and L2.
 * - Clamps unreachable targets smoothly to [|L1 - L2| + eps, (L1 + L2) * 0.999].
 * - Uses fixed bend direction per limb and view so joints never flip unexpectedly.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { PUPPET_TOKENS } from '../tokens';
import type { LimbBend, Pt, View } from '../types';

export interface TwoBoneIKResult {
  readonly root: Pt;
  readonly mid: Pt;
  readonly end: Pt;
  readonly clamped: boolean;
}

/**
 * Analytic two-bone 2D IK solver in metres (+x right, +y up).
 * @param root  Start joint (shoulder or hip)
 * @param target Desired end joint (hand or foot)
 * @param l1    Upper bone length (> 0)
 * @param l2    Lower bone length (> 0)
 * @param bendDir +1 or -1 selecting which side of the root->target segment the elbow/knee bends toward
 */
export function solveTwoBoneIK2D(
  root: Pt,
  target: Pt,
  l1: number,
  l2: number,
  bendDir: 1 | -1
): TwoBoneIKResult {
  const safeL1 = Math.max(0.01, l1);
  const safeL2 = Math.max(0.01, l2);

  const rawDx = target.x - root.x;
  const rawDy = target.y - root.y;
  const rawDist = Math.hypot(rawDx, rawDy);

  const minReach = Math.abs(safeL1 - safeL2) + 1e-4;
  const maxReach = (safeL1 + safeL2) * 0.999;

  let clamped = false;
  let dist = rawDist;
  let dirX: number;
  let dirY: number;

  if (rawDist < 1e-6) {
    // Target coincides with root: aim straight down cleanly
    dirX = 0;
    dirY = -1;
    dist = minReach;
    clamped = true;
  } else {
    dirX = rawDx / rawDist;
    dirY = rawDy / rawDist;
    if (dist > maxReach) {
      dist = maxReach;
      clamped = true;
    } else if (dist < minReach) {
      dist = minReach;
      clamped = true;
    }
  }

  const end: Pt = {
    x: root.x + dirX * dist,
    y: root.y + dirY * dist,
  };

  // Law of cosines: distance along root->end to elbow/knee projection
  const along = (safeL1 * safeL1 - safeL2 * safeL2 + dist * dist) / (2 * dist);
  const hSq = Math.max(0, safeL1 * safeL1 - along * along);
  const h = Math.sqrt(hSq);

  // Perpendicular unit vector rotated 90 deg CCW: (-dirY, dirX)
  const perpX = -dirY * bendDir;
  const perpY = dirX * bendDir;

  const mid: Pt = {
    x: root.x + dirX * along + perpX * h,
    y: root.y + dirY * along + perpY * h,
  };

  return { root, mid, end, clamped };
}

/**
 * Fixed anatomical bend side per limb and view so elbows & knees never flip across frames.
 * In 2D (+x right, +y up):
 * - For a downward limb (dir = (0, -1)), perp CCW = (+1, 0) = +x (right/forward).
 * - Knees bend forward (+x in right-facing 3/4 & side; outward slightly in front/back).
 * - Elbows bend backward (-x in right-facing 3/4 & side; outward in front/back).
 */
export function getElbowBendDir(side: 'L' | 'R', view: View): 1 | -1 {
  if (view === 'side' || view === 'three_quarter') {
    // Character faces right (+x); elbows bend backward (-x)
    return -1;
  }
  // Front & back: left elbow bends outward (-x -> -1), right elbow outward (+x -> +1)
  return side === 'L' ? -1 : 1;
}

export function getKneeBendDir(side: 'L' | 'R', view: View): 1 | -1 {
  if (view === 'side' || view === 'three_quarter') {
    // Character faces right (+x); knees bend forward (+x)
    return 1;
  }
  // Front & back: slight outward knee alignment
  return side === 'L' ? -1 : 1;
}

export function clampBend(v: number): number {
  if (!Number.isFinite(v)) return 0.15;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Smoothly interpolates bend between two states with Hermite smoothstep so delta stays <= 0.34/frame. */
export function lerpBend(a: LimbBend, b: LimbBend, alpha: number): LimbBend {
  const u = Math.max(0, Math.min(1, alpha));
  const s = u * u * (3 - 2 * u);
  return {
    armL: clampBend(a.armL + (b.armL - a.armL) * s),
    armR: clampBend(a.armR + (b.armR - a.armR) * s),
    legL: clampBend(a.legL + (b.legL - a.legL) * s),
    legR: clampBend(a.legR + (b.legR - a.legR) * s),
  };
}

/** Limits bend delta per step to PUPPET_TOKENS.maxBendDeltaPerPoseFrame (0.34). */
export function clampBendStep(prev: LimbBend, next: LimbBend): LimbBend {
  const maxD = PUPPET_TOKENS.maxBendDeltaPerPoseFrame;
  const step = (p: number, n: number): number => {
    const d = n - p;
    if (d > maxD) return clampBend(p + maxD);
    if (d < -maxD) return clampBend(p - maxD);
    return clampBend(n);
  };
  return {
    armL: step(prev.armL, next.armL),
    armR: step(prev.armR, next.armR),
    legL: step(prev.legL, next.legL),
    legR: step(prev.legR, next.legR),
  };
}
