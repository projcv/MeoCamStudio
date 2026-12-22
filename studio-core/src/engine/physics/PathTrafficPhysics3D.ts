/**
 * UNIVERSAL PATH FOLLOWER, MULTI-OBJECT TRAFFIC FLOW & COLLISION PHYSICS ENGINE
 *
 * Deterministic, frame-addressable (100% scrub-safe) kinematic & collision evaluator
 * for ANY moving 3D vehicle, drone, boat, cart, or background traffic stream.
 *
 * Features:
 * - Multi-waypoint Catmull-Rom / polyline path evaluation with exact arc-length sampling
 * - Automatic heading tangent yaw aligned to path travel direction
 * - Exact no-slip wheel rotation (`wheelSpinRad = distanceTraveled / wheelRadius`)
 * - Realistic braking deceleration, nose-dive suspension pitch, and tire-skid smoke triggers
 * - Crash/impact reaction (`crash_at`): chassis bounce, spin-out yaw, impact camera shake, and scatter impulse
 * - Multi-object proximity collision detection for dynamic scatter & impact reactions
 */

export interface PathMotionParams {
  /** Ordered XZ waypoints [[x0, z0], [x1, z1], ...] (minimum 2 points) */
  readonly waypoints: readonly (readonly [number, number])[];
  /** Normalized timeline progress u in [0, 1] */
  readonly progress01: number;
  /** Optional normalized progress when hard braking begins (0..1) */
  readonly brakeAt?: number;
  /** Optional normalized progress when a crash/collision occurs (0..1) */
  readonly crashAt?: number;
  /** Wheel radius in world meters for no-slip rolling angle (default 0.22m) */
  readonly wheelRadiusM?: number;
  /** Ground elevation Y (default 0) */
  readonly groundY?: number;
}

export interface PathMotionSample {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Forward heading yaw in radians (+Z = 0, +X = +π/2) */
  readonly yawRad: number;
  /** Chassis pitch in radians (+ = nose-dive during hard brake, - = squat/impact lift) */
  readonly pitchRad: number;
  /** Chassis roll in radians (cornering lean or crash tilt) */
  readonly rollRad: number;
  /** Cumulative distance traveled along path in meters */
  readonly distanceM: number;
  /** Exact no-slip wheel rotation angle in radians */
  readonly wheelSpinRad: number;
  /** Normalized speed factor [0..1] (0 when stopped/crashed) */
  readonly speedFactor01: number;
  /** Tire skid smoke intensity [0..1] during hard braking */
  readonly brakeSmoke01: number;
  /** True during crash impact window */
  readonly isCrashing: boolean;
  /** Reactive camera shake impulse [0..1] on impact */
  readonly impactShakeImpulse: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a smooth Catmull-Rom point on 2D XZ waypoints at parameter `t` in [0, 1].
 */
function samplePolylineSmoothXZ(
  pts: readonly (readonly [number, number])[],
  t: number
): [number, number] {
  const n = pts.length;
  if (n === 0) return [0, 0];
  if (n === 1) return [pts[0]![0], pts[0]![1]];
  if (n === 2) {
    const u = clamp01(t);
    return [
      pts[0]![0] + (pts[1]![0] - pts[0]![0]) * u,
      pts[0]![1] + (pts[1]![1] - pts[0]![1]) * u,
    ];
  }

  // Arc-length parameterized piecewise Catmull-Rom spline
  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < n - 1; i++) {
    const len = Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![1] - pts[i]![1]);
    segLens.push(Math.max(1e-4, len));
    totalLen += Math.max(1e-4, len);
  }

  const targetDist = clamp01(t) * totalLen;
  let accum = 0;
  let segIdx = n - 2;
  let localU = 1;
  for (let i = 0; i < segLens.length; i++) {
    const sl = segLens[i]!;
    if (accum + sl >= targetDist || i === segLens.length - 1) {
      segIdx = i;
      localU = clamp01((targetDist - accum) / sl);
      break;
    }
    accum += sl;
  }

  const p0 = pts[Math.max(0, segIdx - 1)]!;
  const p1 = pts[segIdx]!;
  const p2 = pts[Math.min(n - 1, segIdx + 1)]!;
  const p3 = pts[Math.min(n - 1, segIdx + 2)]!;

  const u = localU;
  const u2 = u * u;
  const u3 = u2 * u;

  const cr = (v0: number, v1: number, v2: number, v3: number) =>
    0.5 *
    (2 * v1 +
      (-v0 + v2) * u +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * u3);

  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}

/**
 * Computes deterministic path position, heading yaw, suspension pitch/roll, wheel spin,
 * braking smoke, and crash recoil for any moving vehicle or object.
 */
export function evaluatePathMotion(params: PathMotionParams): PathMotionSample {
  const { waypoints, brakeAt, crashAt } = params;
  const wheelR = Math.max(0.06, params.wheelRadiusM ?? 0.22);
  const groundY = params.groundY ?? 0;
  const rawU = clamp01(params.progress01);

  if (waypoints.length === 0) {
    return {
      x: 0,
      y: groundY,
      z: 0,
      yawRad: 0,
      pitchRad: 0,
      rollRad: 0,
      distanceM: 0,
      wheelSpinRad: 0,
      speedFactor01: 0,
      brakeSmoke01: 0,
      isCrashing: false,
      impactShakeImpulse: 0,
    };
  }
  if (waypoints.length === 1) {
    return {
      x: waypoints[0]![0],
      y: groundY,
      z: waypoints[0]![1],
      yawRad: 0,
      pitchRad: 0,
      rollRad: 0,
      distanceM: 0,
      wheelSpinRad: 0,
      speedFactor01: 0,
      brakeSmoke01: 0,
      isCrashing: false,
      impactShakeImpulse: 0,
    };
  }

  // Approximate total path length
  let totalPathLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalPathLen += Math.hypot(
      waypoints[i + 1]![0] - waypoints[i]![0],
      waypoints[i + 1]![1] - waypoints[i]![1]
    );
  }
  totalPathLen = Math.max(0.05, totalPathLen);

  // Remap timeline progress for braking deceleration and crash stop
  let travelU = rawU;
  let speedFactor01 = 1.0;
  let brakeSmoke01 = 0;
  let pitchRad = 0;
  let rollRad = 0;
  let isCrashing = false;
  let impactShakeImpulse = 0;
  let crashYawOffset = 0;
  let crashBounceY = 0;
  let crashRecoilBack = 0;

  // Hard braking profile
  if (brakeAt !== undefined && rawU >= brakeAt) {
    const stopWindow = Math.min(0.28, Math.max(0.10, (crashAt ?? 1.0) - brakeAt));
    const bU = clamp01((rawU - brakeAt) / stopWindow);
    // Smooth quadratic deceleration curve: stops cleanly at brakeAt + stopWindow * 0.5
    const decelDist = stopWindow * 0.5 * (1 - (1 - bU) * (1 - bU));
    travelU = Math.min(1, brakeAt + decelDist);
    speedFactor01 = Math.max(0, 1 - bU);
    // Nose-dive forward during braking, then rebound settle
    const diveEnv = Math.sin(bU * Math.PI);
    pitchRad += diveEnv * 0.13;
    brakeSmoke01 = bU < 0.85 ? Math.sin(clamp01(bU / 0.85) * Math.PI) * 0.92 : 0;
  }

  // Crash / impact profile (takes precedence at crashAt)
  if (crashAt !== undefined && rawU >= crashAt) {
    const cElapsed = clamp01((rawU - crashAt) / Math.max(0.12, 1 - crashAt));
    const impactWindow = clamp01((rawU - crashAt) / 0.18);
    // Freeze forward progress right at crash point with slight elastic rebound backward
    travelU = Math.min(travelU, crashAt);
    speedFactor01 = 0;
    isCrashing = impactWindow < 1.0;
    // Camera shake decays sharply after impact
    impactShakeImpulse = impactWindow < 1.0 ? (1 - impactWindow) * 0.72 : 0;
    // Chassis pops up slightly, pitches nose-down then settles, and spins slightly sideways
    crashBounceY = Math.sin(clamp01(cElapsed / 0.35) * Math.PI) * 0.14 * (1 - cElapsed * 0.6);
    crashYawOffset = smoothstep(0, 0.45, cElapsed) * 0.36;
    crashRecoilBack = smoothstep(0, 0.25, cElapsed) * 0.14;
    pitchRad = -Math.sin(clamp01(cElapsed / 0.32) * Math.PI) * 0.16;
    rollRad = Math.sin(clamp01(cElapsed / 0.55) * Math.PI) * 0.14;
    brakeSmoke01 = Math.max(brakeSmoke01, (1 - cElapsed * 0.75) * 0.85);
  }

  const [px, pz] = samplePolylineSmoothXZ(waypoints, travelU);
  const eps = 0.015;
  const [nx, nz] = samplePolylineSmoothXZ(waypoints, Math.min(1, travelU + eps));
  const [bx, bz] = samplePolylineSmoothXZ(waypoints, Math.max(0, travelU - eps));
  const dx = nx - bx;
  const dz = nz - bz;
  const baseYaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0;

  // Compute subtle lateral cornering roll on curved paths
  if (waypoints.length >= 3 && !isCrashing) {
    const [pPrevX, pPrevZ] = samplePolylineSmoothXZ(waypoints, Math.max(0, travelU - 0.06));
    const [pNextX, pNextZ] = samplePolylineSmoothXZ(waypoints, Math.min(1, travelU + 0.06));
    const y1 = Math.atan2(px - pPrevX, pz - pPrevZ);
    const y2 = Math.atan2(pNextX - px, pNextZ - pz);
    let dy = y2 - y1;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    rollRad += Math.max(-0.08, Math.min(0.08, -dy * 0.16 * speedFactor01));
  }

  const finalX = px - Math.sin(baseYaw) * crashRecoilBack;
  const finalZ = pz - Math.cos(baseYaw) * crashRecoilBack;
  const distanceM = totalPathLen * travelU;

  return {
    x: finalX,
    y: groundY + Math.max(0, crashBounceY),
    z: finalZ,
    yawRad: baseYaw + crashYawOffset,
    pitchRad,
    rollRad,
    distanceM,
    wheelSpinRad: distanceM / wheelR,
    speedFactor01,
    brakeSmoke01,
    isCrashing,
    impactShakeImpulse,
  };
}

export interface DynamicColliderBody {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusM: number;
  readonly isMoving: boolean;
  /** Forward heading yaw if moving */
  readonly yawRad: number;
}

export interface CollisionImpulseResult {
  readonly id: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  readonly spinRad: number;
  readonly collided: boolean;
}

/**
 * Evaluates deterministic multi-object collision reactions (e.g., car striking traffic cones,
 * crates, barriers, or another vehicle) so struck props fly/tumble with realistic impulse!
 */
export function evaluateObjectCollisions(
  bodies: readonly DynamicColliderBody[],
  progress01: number
): {
  readonly impulses: Readonly<Record<string, CollisionImpulseResult>>;
  readonly maxImpactShake: number;
  readonly collidedIds: readonly string[];
} {
  const impulses: Record<string, CollisionImpulseResult> = {};
  const collidedIds: string[] = [];
  let maxImpactShake = 0;

  for (let i = 0; i < bodies.length; i++) {
    const mover = bodies[i]!;
    if (!mover.isMoving) continue;
    for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue;
      const other = bodies[j]!;
      const dx = other.x - mover.x;
      const dz = other.z - mover.z;
      const dist = Math.hypot(dx, dz);
      const minSep = mover.radiusM + other.radiusM;
      if (dist < minSep) {
        const overlap01 = clamp01((minSep - dist) / Math.max(0.15, minSep));
        const pushDirX = dist > 1e-3 ? dx / dist : Math.sin(mover.yawRad);
        const pushDirZ = dist > 1e-3 ? dz / dist : Math.cos(mover.yawRad);
        const scatter = other.isMoving ? 0.28 : 0.78;
        const arcY = Math.sin(overlap01 * Math.PI) * (other.isMoving ? 0.08 : 0.42);
        impulses[other.id] = {
          id: other.id,
          offsetX: pushDirX * overlap01 * scatter,
          offsetY: arcY,
          offsetZ: pushDirZ * overlap01 * scatter,
          spinRad: (j % 2 === 0 ? 1 : -1) * overlap01 * (other.isMoving ? 0.25 : 2.8) + progress01 * 0.2,
          collided: true,
        };
        collidedIds.push(other.id);
        maxImpactShake = Math.max(maxImpactShake, other.isMoving ? 0.55 * overlap01 : 0.32 * overlap01);
      }
    }
  }

  return { impulses, maxImpactShake, collidedIds };
}
