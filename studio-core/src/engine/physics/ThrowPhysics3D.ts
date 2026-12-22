import * as THREE from 'three';

export type ThrownPropPhase = 'airborne' | 'bouncing' | 'caught' | 'settled';

export interface ThrowTrajectoryInput {
  readonly startPos: readonly [number, number, number];
  readonly targetPos: readonly [number, number, number];
  /** Normalized progress [0..1] after release from throwing hand */
  readonly flightU: number;
  readonly actorScale: number;
  /** True when aimed at partner's catching hands instead of bouncing onto floor/table */
  readonly catchByPartner?: boolean;
  /** Surface elevation (floor or tabletop Y) where the object bounces and settles */
  readonly surfaceY?: number;
  /** Bounce restitution coefficient [0..0.75] */
  readonly restitution?: number;
  /** Direction yaw in radians for natural forward tumble */
  readonly throwYawRad?: number;
}

export interface ThrowTrajectoryState {
  readonly position: THREE.Vector3;
  readonly rotationEuler: readonly [number, number, number];
  readonly phase: ThrownPropPhase;
  readonly bounceCount: number;
  readonly justBounced: boolean;
  readonly caughtByPartner: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Deterministic 3D ballistic + surface-bounce trajectory evaluator.
 * Frame-scrubbable and 100% pure (zero accumulated float drift on timeline seek):
 * - Partner-catch mode: clean gravity arc straight into partner's catching hands at u >= 0.86.
 * - Surface-bounce mode: gravity arc hits surface at u = 0.62, rebounds with damped restitution
 *   bounce 1 [0.62..0.84], micro-hop bounce 2 [0.84..0.95], and settles flush on surfaceY at u >= 0.95.
 */
export function evaluateThrownPropTrajectory(input: ThrowTrajectoryInput): ThrowTrajectoryState {
  const u = clamp01(input.flightU);
  const scale = Math.max(0.25, input.actorScale);
  const sx = input.startPos[0];
  const sy = input.startPos[1];
  const sz = input.startPos[2];
  const tx = input.targetPos[0];
  const ty = input.targetPos[1];
  const tz = input.targetPos[2];
  const yaw = input.throwYawRad ?? Math.atan2(tx - sx, tz - sz);

  // Mode A: Partner catch interception (clean arc into catching hands, no ground bounce)
  if (input.catchByPartner) {
    const catchTime = 0.86;
    if (u >= catchTime) {
      return {
        position: new THREE.Vector3(tx, ty, tz),
        rotationEuler: [0, yaw, 0],
        phase: 'caught',
        bounceCount: 0,
        justBounced: false,
        caughtByPartner: true,
      };
    }
    const t = clamp01(u / catchTime);
    const distXZ = Math.hypot(tx - sx, tz - sz);
    const arcPeak = Math.max(0.45 * scale, Math.min(1.65 * scale, distXZ * 0.34));
    const px = THREE.MathUtils.lerp(sx, tx, t);
    const pz = THREE.MathUtils.lerp(sz, tz, t);
    // True parabolic gravity curve: 4 * t * (1 - t) peaks at t = 0.5
    const py = THREE.MathUtils.lerp(sy, ty, t) + 4 * t * (1 - t) * arcPeak;
    const spinX = t * Math.PI * 2.4;
    const spinZ = Math.sin(t * Math.PI) * 0.35;
    return {
      position: new THREE.Vector3(px, Math.max(0.05 * scale, py), pz),
      rotationEuler: [spinX, yaw, spinZ],
      phase: 'airborne',
      bounceCount: 0,
      justBounced: false,
      caughtByPartner: false,
    };
  }

  // Mode B: Ballistic throw with deterministic floor/table surface collision & damped bounces
  const surfaceY = input.surfaceY ?? Math.max(0.04 * scale, ty);
  const restitution = Math.max(0.1, Math.min(0.75, input.restitution ?? 0.42));
  const distXZ = Math.hypot(tx - sx, tz - sz);
  const arcPeak = Math.max(0.50 * scale, Math.min(1.55 * scale, distXZ * 0.32));

  // Impact & bounce phase boundaries
  const uImpact1 = 0.62;
  const uImpact2 = 0.84;
  const uSettle = 0.95;

  // Horizontal skid distances across primary flight + 2 damped bounces
  const xImpact1 = THREE.MathUtils.lerp(sx, tx, 0.78);
  const zImpact1 = THREE.MathUtils.lerp(sz, tz, 0.78);
  const xImpact2 = THREE.MathUtils.lerp(sx, tx, 0.93);
  const zImpact2 = THREE.MathUtils.lerp(sz, tz, 0.93);

  if (u < uImpact1) {
    const t = clamp01(u / uImpact1);
    const px = THREE.MathUtils.lerp(sx, xImpact1, t);
    const pz = THREE.MathUtils.lerp(sz, zImpact1, t);
    const py = THREE.MathUtils.lerp(sy, surfaceY, t) + 4 * t * (1 - t) * arcPeak;
    return {
      position: new THREE.Vector3(px, Math.max(surfaceY, py), pz),
      rotationEuler: [t * Math.PI * 3.0, yaw, Math.sin(t * Math.PI) * 0.4],
      phase: 'airborne',
      bounceCount: 0,
      justBounced: false,
      caughtByPartner: false,
    };
  }

  if (u < uImpact2) {
    const t = clamp01((u - uImpact1) / (uImpact2 - uImpact1));
    const bounceH1 = Math.max(0.14 * scale, arcPeak * restitution);
    const px = THREE.MathUtils.lerp(xImpact1, xImpact2, t);
    const pz = THREE.MathUtils.lerp(zImpact1, zImpact2, t);
    const py = surfaceY + 4 * t * (1 - t) * bounceH1;
    return {
      position: new THREE.Vector3(px, Math.max(surfaceY, py), pz),
      rotationEuler: [Math.PI * 3.0 + t * Math.PI * 1.4, yaw, (1 - t) * 0.25],
      phase: 'bouncing',
      bounceCount: 1,
      justBounced: t < 0.18,
      caughtByPartner: false,
    };
  }

  if (u < uSettle) {
    const t = clamp01((u - uImpact2) / (uSettle - uImpact2));
    const bounceH2 = Math.max(0.05 * scale, arcPeak * restitution * restitution);
    const px = THREE.MathUtils.lerp(xImpact2, tx, t);
    const pz = THREE.MathUtils.lerp(zImpact2, tz, t);
    const py = surfaceY + 4 * t * (1 - t) * bounceH2;
    return {
      position: new THREE.Vector3(px, Math.max(surfaceY, py), pz),
      rotationEuler: [(1 - t) * 0.35, yaw, 0],
      phase: 'bouncing',
      bounceCount: 2,
      justBounced: t < 0.22,
      caughtByPartner: false,
    };
  }

  return {
    position: new THREE.Vector3(tx, surfaceY, tz),
    rotationEuler: [0, yaw, 0],
    phase: 'settled',
    bounceCount: 2,
    justBounced: false,
    caughtByPartner: false,
  };
}

export interface RollTrajectoryInput {
  readonly startPos: readonly [number, number, number];
  readonly targetPos: readonly [number, number, number];
  /** Normalized progress [0..1] after release from pushing/rolling hand */
  readonly rollU: number;
  /** Physical radius of the rolled prop in meters (default 0.16) */
  readonly propRadiusM?: number;
  /** Floor or surface elevation Y (default 0) */
  readonly surfaceY?: number;
}

export interface RollTrajectoryState {
  readonly position: THREE.Vector3;
  readonly rotationEuler: readonly [number, number, number];
  readonly phase: 'rolling' | 'settled';
  readonly speedNorm: number;
  readonly travelDistM: number;
}

/**
 * Deterministic ground-rolling trajectory evaluator with realistic friction deceleration
 * and exact rolling contact spin (`theta = distance / radius`), 100% scrub-safe.
 */
export function evaluateRolledPropTrajectory(input: RollTrajectoryInput): RollTrajectoryState {
  const u = clamp01(input.rollU);
  const radius = Math.max(0.06, input.propRadiusM ?? 0.16);
  const surfaceY = input.surfaceY ?? Math.max(0, Math.min(input.startPos[1], input.targetPos[1]));
  const sx = input.startPos[0];
  const sz = input.startPos[2];
  const tx = input.targetPos[0];
  const tz = input.targetPos[2];
  const dx = tx - sx;
  const dz = tz - sz;
  const totalDist = Math.hypot(dx, dz);
  const yaw = totalDist > 0.001 ? Math.atan2(dx, dz) : 0;

  // Smooth friction deceleration curve: 1 - (1 - u)^2.4 (starts brisk, glides to natural stop)
  const travelFrac = 1 - Math.pow(1 - u, 2.4);
  const speedNorm = Math.pow(1 - u, 1.4);
  const travelDistM = totalDist * travelFrac;

  const px = sx + dx * travelFrac;
  const pz = sz + dz * travelFrac;
  // Subtle micro-hop on early ground contact that damps out quickly as prop rolls
  const microHop = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) * 0.035 * (1 - u) : 0;
  const py = surfaceY + radius + microHop;

  // True no-slip rolling angle theta = arcLength / radius around local X axis
  const rollSpinX = travelDistM / radius;
  const wobbleZ = Math.sin(rollSpinX * 0.7) * 0.06 * speedNorm;

  return {
    position: new THREE.Vector3(px, py, pz),
    rotationEuler: [rollSpinX, yaw, wobbleZ],
    phase: u >= 0.96 ? 'settled' : 'rolling',
    speedNorm,
    travelDistM,
  };
}

