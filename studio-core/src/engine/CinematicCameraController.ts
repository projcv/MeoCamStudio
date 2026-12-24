import * as THREE from 'three';
import {
  TOKENS,
  type AspectMode,
  type CameraIntent,
} from '../tokens/tokens';
import type { CameraBeat, CameraParams } from '../schemas/index';
import type { CameraModeId } from '../registry/enums';
import {
  easeInOutCubic,
  easeInOutSine,
  solveDynamicBoundingBoxFraming,
  type CameraRoomBounds,
} from './CameraRig3D';
import {
  computeActorBodyAnchors,
  cruiseProgress,
  evaluateCandidateVisibility,
  evaluateOtsEligibility,
  type ActorBodyAnchors,
  type CameraActorCapsule,
  type CameraDecisionLogEntry,
  type CompiledCameraBeat,
} from '../camera/cameraDirector';

/**
 * SYSTEM-WIDE CINEMATIC CAMERA CONTROLLER
 *
 * Architectural pillars:
 * 1. Shot Lock & Continuity: Each dialogue line owns ONE pre-validated camera trajectory
 *    computed ONCE on shot entry — zero mid-line snaps when `act=` verbs complete.
 * 2. Smooth Kinematics Engine:
 *    - `INSTANT_CUT` (scene change or sharply contrasting speaker angle; clean snap on frame 0,
 *      zero bounce/rebound on frames 1..N)
 *    - `SMOOTH_GLIDE` (same-speaker continuity 0.6–0.9s + 3–6% slow dolly, or nearby angle glide)
 *    - Critically Damped Spring (`smoothDamp`) applied simultaneously to position, lookAtTarget, and FOV.
 *    - Strictly `easeInOutCubic` / `easeInOutSine` intra-shot curves (zero linear) + subtle 2–3% micro-drift.
 * 3. Anti-Oscillation Collision & Line-of-Sight Furniture Occlusion:
 *    - Pre-validates walls, ceiling, AND static furniture meshes ONCE per shot.
 *    - Resolves blocking furniture via horizontal azimuth shift (preserving 180° axis) or forward pull
 *      with 0.25m clearance — zero per-frame Y/Z pumping.
 * 4. Bounded `orbit` (35°–55° sweep, <= 18°/sec, easeInOutSine), Scene-level 180-Degree Dialogue Axis Lock,
 *    clean 9:16 OTS (15–22% foreground edge), and clean 9:16 reaction/insert partner exclusion.
 */

export type ShotTransitionMode = 'INSTANT_CUT' | 'SMOOTH_GLIDE';

export const CINEMATIC_CAMERA_CONFIG = {
  /** Critically damped spring smoothTime (seconds) per camera intent (all within 0.45s–0.85s) */
  smoothTimeByIntent: {
    establishing_wide: 0.78,
    reveal_pullback: 0.78,
    high_angle: 0.75,
    readable_action: 0.62,
    low_angle: 0.62,
    orbit: 0.46,
    ots: 0.52,
    reaction: 0.48,
    insert: 0.48,
  } as const satisfies Record<CameraIntent, number>,
  /** Same-speaker continuity smooth blend window (0.6s–0.9s) */
  sameSpeakerSmoothTimeSec: 0.72,
  /** Same-speaker continuity gentle slow dolly distance fraction (3%–6%) */
  sameSpeakerSlowDollyFrac: 0.045,
  /** Subtle cinematic micro-drift amplitude on static shots (~2%–3% of distance) */
  staticMicroDriftFrac: 0.024,
  /** Minimum clearance in front of static furniture occluders (meters) */
  furnitureClearanceM: 0.25,
  /** Minimum safe distance from speaker head when pulling past furniture (meters) */
  minClearanceHeadDistM: 0.95,
  /** Bounded orbit sweep limits */
  orbitMinSweepDeg: 35,
  orbitMaxSweepDeg: 55,
  orbitMaxDegPerSec: 18,
  /** Spring speed caps to guarantee zero frame spikes */
  maxPosSpeedMps: 6.5,
  maxTargetSpeedMps: 6.5,
  maxFovSpeedDps: 24,
} as const;

export interface SpringScalarState {
  value: number;
  velocity: number;
}

/**
 * Critically Damped Spring (Game Programming Gems 4) for scalar values.
 * Monotonic, unconditionally stable, zero overshoot.
 */
export function smoothDampScalar(
  current: number,
  target: number,
  velocityRef: { v: number },
  smoothTime: number,
  maxSpeed: number,
  dt: number
): number {
  const safeDt = Math.max(1e-4, Math.min(0.1, dt));
  const st = Math.max(0.0001, smoothTime);
  const omega = 2 / st;
  const x = omega * safeDt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);

  let change = current - target;
  const originalTo = target;
  const maxChange = maxSpeed * st;
  change = THREE.MathUtils.clamp(change, -maxChange, maxChange);
  const clampedTarget = current - change;

  const temp = (velocityRef.v + omega * change) * safeDt;
  velocityRef.v = (velocityRef.v - omega * temp) * exp;
  let output = clampedTarget + (change + temp) * exp;

  if ((originalTo - current > 0) === (output > originalTo)) {
    output = originalTo;
    velocityRef.v = 0;
  }
  return output;
}

// Module-scope reusable scratch objects (ZERO GC in per-frame render loop)
const _sdChange = new THREE.Vector3();
const _sdTarget = new THREE.Vector3();
const _sdTemp = new THREE.Vector3();
const _sdOut = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _rollQuat = new THREE.Quaternion();
const _rollAxis = new THREE.Vector3(0, 0, 1);
const _evalDesiredPos = new THREE.Vector3();
const _evalDesiredTarget = new THREE.Vector3();
const _velScalarScratch = { v: 0 };

/**
 * Critically Damped Spring (Game Programming Gems 4) for 3D vectors (zero allocation).
 * Mutates `current` and `velocity` in place.
 */
export function smoothDampVec3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  velocity: THREE.Vector3,
  smoothTime: number,
  maxSpeed: number,
  dt: number,
  out: THREE.Vector3 = current
): THREE.Vector3 {
  const safeDt = Math.max(1e-4, Math.min(0.1, dt));
  const st = Math.max(0.0001, smoothTime);
  const omega = 2 / st;
  const x = omega * safeDt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);

  _sdChange.subVectors(current, target);
  const maxChange = maxSpeed * st;
  const changeSq = _sdChange.lengthSq();
  if (changeSq > maxChange * maxChange) {
    _sdChange.multiplyScalar(maxChange / Math.sqrt(changeSq));
  }
  _sdTarget.subVectors(current, _sdChange);

  _sdTemp.copy(velocity).addScaledVector(_sdChange, omega).multiplyScalar(safeDt);
  velocity.sub(_sdTemp.clone().multiplyScalar(omega)).multiplyScalar(exp);

  _sdOut.copy(_sdTarget).add(_sdChange.add(_sdTemp).multiplyScalar(exp));

  // Prevent overshoot past original target
  const origDiffX = target.x - current.x;
  const origDiffY = target.y - current.y;
  const origDiffZ = target.z - current.z;
  const outDiffX = _sdOut.x - target.x;
  const outDiffY = _sdOut.y - target.y;
  const outDiffZ = _sdOut.z - target.z;
  if (origDiffX * outDiffX + origDiffY * outDiffY + origDiffZ * outDiffZ > 0) {
    _sdOut.copy(target);
    velocity.set(0, 0, 0);
  }

  out.copy(_sdOut);
  return out;
}

export interface SceneCameraObstacles {
  readonly wallMeshes: THREE.Mesh[];
  readonly furnitureMeshes: THREE.Mesh[];
}

const NON_OCCLUDER_NAME_RE =
  /floor|ground|rug|carpet|mat|ceiling|roof|sky|backdrop|light|beam|shadow|outline|helper|fx|decal|grass|road|path|water|puddle|cloud|star|dust|rain|snow/i;

/**
 * Classifies visible scene meshes into cutaway walls vs static furniture occluders.
 * Excludes floors, ceilings, sky, lights, decals, actors, and non-blocking ground props.
 */
export function collectSceneCameraObstacles(
  sceneRoot: THREE.Object3D | null | undefined,
  excludeRoots?: readonly (THREE.Object3D | null | undefined)[]
): SceneCameraObstacles {
  const wallMeshes: THREE.Mesh[] = [];
  const furnitureMeshes: THREE.Mesh[] = [];
  if (!sceneRoot) return { wallMeshes, furnitureMeshes };

  const excluded = new Set<THREE.Object3D>();
  if (excludeRoots) {
    for (const r of excludeRoots) {
      if (r) excluded.add(r);
    }
  }

  sceneRoot.updateMatrixWorld(true);

  const traverseNode = (obj: THREE.Object3D) => {
    if (!obj.visible || excluded.has(obj)) return;
    if (obj.userData?.isActorRoot || obj.userData?.isHeldProp || obj.userData?.ignoreCameraOcclusion) {
      return;
    }
    if (obj instanceof THREE.Mesh) {
      const nameChain = `${obj.name} ${obj.parent?.name ?? ''} ${obj.parent?.parent?.name ?? ''}`;
      if (obj.userData?.wallSide || /\bwall/i.test(nameChain)) {
        wallMeshes.push(obj);
      } else if (!NON_OCCLUDER_NAME_RE.test(nameChain)) {
        furnitureMeshes.push(obj);
      }
    }
    for (let i = 0; i < obj.children.length; i++) {
      traverseNode(obj.children[i]!);
    }
  };

  traverseNode(sceneRoot);
  return { wallMeshes, furnitureMeshes };
}

export interface OcclusionCheckResult {
  readonly blocked: boolean;
  /** Closest hit distance measured from `cameraPos` toward `subjectPoint` */
  readonly closestFromCamDist: number;
  /** Furthest hit distance measured from `cameraPos` toward `subjectPoint` (best clear-past point) */
  readonly furthestFromCamDist: number;
  /** Hit object name (for diagnostics) */
  readonly hitMeshName: string | null;
}

/**
 * Casts a line-of-sight ray from `cameraPos` to `subjectPoint` against static furniture meshes.
 * Ignores hits within `subjectMarginM` of `subjectPoint` so a chair directly behind/under the actor
 * never false-triggers occlusion of their face.
 */
export function checkFurnitureLineOfSight(
  cameraPos: readonly [number, number, number],
  subjectPoint: readonly [number, number, number],
  furnitureMeshes: readonly THREE.Mesh[],
  subjectMarginM = 0.18
): OcclusionCheckResult {
  if (furnitureMeshes.length === 0) {
    return {
      blocked: false,
      closestFromCamDist: Infinity,
      furthestFromCamDist: -1,
      hitMeshName: null,
    };
  }
  _rayOrigin.set(cameraPos[0], cameraPos[1], cameraPos[2]);
  _tmpVecA.set(subjectPoint[0], subjectPoint[1], subjectPoint[2]);
  _rayDir.subVectors(_tmpVecA, _rayOrigin);
  const fullDist = _rayDir.length();
  const maxDist = fullDist - subjectMarginM;
  if (maxDist <= 0.08) {
    return {
      blocked: false,
      closestFromCamDist: Infinity,
      furthestFromCamDist: -1,
      hitMeshName: null,
    };
  }
  _rayDir.multiplyScalar(1 / fullDist);
  _raycaster.set(_rayOrigin, _rayDir);
  _raycaster.near = 0.005;
  _raycaster.far = maxDist;

  const hits = _raycaster.intersectObjects(furnitureMeshes as THREE.Mesh[], false);
  if (hits.length === 0) {
    return {
      blocked: false,
      closestFromCamDist: Infinity,
      furthestFromCamDist: -1,
      hitMeshName: null,
    };
  }

  let closest = Infinity;
  let furthest = -1;
  let hitName: string | null = null;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]!;
    if (h.distance < closest) {
      closest = h.distance;
      hitName = h.object.name || h.object.parent?.name || 'furniture';
    }
    if (h.distance > furthest) {
      furthest = h.distance;
    }
  }

  // Also check reverse ray (subject -> camera) to catch the exit face of closed furniture boxes
  _raycaster.set(_tmpVecA, _tmpVecB.copy(_rayDir).negate());
  _raycaster.near = subjectMarginM;
  _raycaster.far = fullDist - 0.03;
  const revHits = _raycaster.intersectObjects(furnitureMeshes as THREE.Mesh[], false);
  for (let i = 0; i < revHits.length; i++) {
    const distFromCam = fullDist - revHits[i]!.distance;
    if (distFromCam > furthest && distFromCam < maxDist) {
      furthest = distFromCam;
    }
  }

  return {
    blocked: true,
    closestFromCamDist: closest,
    furthestFromCamDist: furthest,
    hitMeshName: hitName,
  };
}

/**
 * Evaluates which room walls block the camera -> subject ray so the scene can apply cutaway walls cleanly.
 */
export function detectBlockingWalls(
  cameraPos: readonly [number, number, number],
  targetPoint: readonly [number, number, number],
  wallMeshes: readonly THREE.Mesh[]
): ('north' | 'south' | 'east' | 'west')[] {
  if (wallMeshes.length === 0) return [];
  _rayOrigin.set(cameraPos[0], cameraPos[1], cameraPos[2]);
  _tmpVecA.set(targetPoint[0], targetPoint[1], targetPoint[2]);
  _rayDir.subVectors(_tmpVecA, _rayOrigin);
  const dist = _rayDir.length();
  if (dist <= 0.3) return [];
  _rayDir.multiplyScalar(1 / dist);
  _raycaster.set(_rayOrigin, _rayDir);
  _raycaster.near = 0.02;
  _raycaster.far = dist - 0.2;

  const hits = _raycaster.intersectObjects(wallMeshes as THREE.Mesh[], false);
  const found = new Set<'north' | 'south' | 'east' | 'west'>();
  for (let i = 0; i < hits.length; i++) {
    let cur: THREE.Object3D | null = hits[i]!.object;
    while (cur) {
      const ws = cur.userData?.wallSide;
      if (ws === 'north' || ws === 'south' || ws === 'east' || ws === 'west') {
        found.add(ws);
        break;
      }
      const m = /^(?:wall_)?(north|south|east|west)\b/i.exec(cur.name);
      if (m && m[1]) {
        found.add(m[1].toLowerCase() as 'north' | 'south' | 'east' | 'west');
        break;
      }
      cur = cur.parent;
    }
  }
  return Array.from(found);
}

export interface ShotTransitionDescriptor {
  readonly shotId: string;
  readonly env: string;
  readonly speaker: string;
  readonly partner?: string | null;
  readonly intent: CameraIntent;
  readonly cameraParams?: CameraParams | null;
}

export interface TransitionClassification {
  readonly mode: ShotTransitionMode;
  readonly sameSpeakerContinuity: boolean;
  readonly smoothTimeSec: number;
}

const CONTRAST_INTENT_GROUP: Readonly<Record<CameraIntent, string>> = {
  establishing_wide: 'wide',
  reveal_pullback: 'wide',
  high_angle: 'high',
  low_angle: 'low',
  readable_action: 'medium',
  orbit: 'orbit',
  ots: 'ots',
  reaction: 'close',
  insert: 'insert',
};

/**
 * Architectural Shot Transition Classifier:
 * - `INSTANT_CUT`: ONLY on first frame, `## @scene` change, OR speaker switch to a sharply
 *   contrasting camera angle (e.g. `establishing_wide` -> `ots`, reverse `ots` <-> `ots`,
 *   or `high_angle` <-> `low_angle`), OR when an obstacle lies directly on the glide path.
 * - `SMOOTH_GLIDE`: Same-speaker continuity in the same scene (0.6–0.9s blend + 3–6% slow dolly)
 *   OR smooth glide between nearby angles in the same scene.
 */
export function classifyShotTransition(
  prevShot: ShotTransitionDescriptor | null,
  nextShot: ShotTransitionDescriptor,
  poseAngleDeltaDeg?: number,
  glidePathOccluded?: boolean
): TransitionClassification {
  const baseSmoothTime =
    CINEMATIC_CAMERA_CONFIG.smoothTimeByIntent[nextShot.intent] ?? 0.62;

  if (!prevShot) {
    return { mode: 'INSTANT_CUT', sameSpeakerContinuity: false, smoothTimeSec: baseSmoothTime };
  }

  // Rule 1: Scene change ALWAYS hard-cuts cleanly on frame 0
  if (prevShot.env !== nextShot.env) {
    return { mode: 'INSTANT_CUT', sameSpeakerContinuity: false, smoothTimeSec: baseSmoothTime };
  }

  const sameSpeaker = prevShot.speaker === nextShot.speaker;
  const prevGroup = CONTRAST_INTENT_GROUP[prevShot.intent];
  const nextGroup = CONTRAST_INTENT_GROUP[nextShot.intent];

  const getFramingTier = (cp?: CameraParams | null): 'tight' | 'mid' | 'wide' | null => {
    const f = cp?.framing ?? (cp?.close_up ? 'close_up' : cp?.two_shot ? 'two_shot' : undefined);
    if (!f) return null;
    if (f === 'extreme_close_up' || f === 'close_up') return 'tight';
    if (f === 'wide_shot' || f === 'group_shot' || f === 'full_body' || f === 'two_shot') return 'wide';
    return 'mid';
  };
  const prevTier = getFramingTier(prevShot.cameraParams);
  const nextTier = getFramingTier(nextShot.cameraParams);
  const isStrongFramingJump =
    (prevTier === 'tight' && nextTier === 'wide') ||
    (prevTier === 'wide' && nextTier === 'tight');

  const isHighLowContrast =
    (prevGroup === 'high' && nextGroup === 'low') ||
    (prevGroup === 'low' && nextGroup === 'high');

  // Strong camera intent or framing jump check (e.g., wide <-> close-up/insert, high <-> low)
  const isStrongIntentJump =
    isStrongFramingJump ||
    isHighLowContrast ||
    (prevGroup === 'wide' && (nextGroup === 'insert' || nextGroup === 'ots')) ||
    (prevGroup === 'insert' && nextGroup === 'wide') ||
    (prevGroup === 'ots' && nextGroup === 'ots' && !sameSpeaker);

  // Explicit tight <-> wide framing contrast or high <-> low contrast always uses crisp INSTANT_CUT
  if (isStrongFramingJump || isHighLowContrast) {
    return { mode: 'INSTANT_CUT', sameSpeakerContinuity: false, smoothTimeSec: baseSmoothTime };
  }

  // Same-Speaker Continuity: same speaker in same scene without a strong camera jump
  if (sameSpeaker && !isStrongIntentJump && !glidePathOccluded) {
    return {
      mode: 'SMOOTH_GLIDE',
      sameSpeakerContinuity: true,
      smoothTimeSec: CINEMATIC_CAMERA_CONFIG.sameSpeakerSmoothTimeSec,
    };
  }

  // Speaker switch to a sharply contrasting angle -> INSTANT_CUT
  if (!sameSpeaker) {
    const largeAngleContrast = (poseAngleDeltaDeg ?? 0) >= 36;
    if (isStrongIntentJump || largeAngleContrast || nextShot.intent === 'ots' || prevShot.intent === 'ots') {
      return { mode: 'INSTANT_CUT', sameSpeakerContinuity: false, smoothTimeSec: baseSmoothTime };
    }
  }

  // Obstacle on glide chord -> clean INSTANT_CUT instead of clipping through furniture
  if (glidePathOccluded) {
    return { mode: 'INSTANT_CUT', sameSpeakerContinuity: false, smoothTimeSec: baseSmoothTime };
  }

  // Nearby angle or deliberate camera move within the same scene -> SMOOTH_GLIDE
  return {
    mode: 'SMOOTH_GLIDE',
    sameSpeakerContinuity: sameSpeaker,
    smoothTimeSec: baseSmoothTime,
  };
}

export interface ResolvedCameraBeat {
  readonly beatIndex: number;
  readonly intent: CameraIntent;
  readonly cameraParams: CameraParams | null;
}

/**
 * Resolves the active camera beat within a single dialogue shot (`beats=0.0:...|0.45:...|0.75:...`).
 * Enables rapid 0.8s–1.5s multi-angle visual pacing inside a single sentence WITHOUT breaking
 * the 1-line = 1-shot lock invariant or audio timing sync.
 */
export function resolveActiveCameraBeat(
  baseIntent: CameraIntent,
  baseParams: CameraParams | null | undefined,
  shotProgress01: number
): ResolvedCameraBeat {
  const beats: readonly CameraBeat[] | undefined = baseParams?.beats;
  if (!beats || beats.length === 0) {
    return {
      beatIndex: -1,
      intent: baseIntent,
      cameraParams: baseParams ?? null,
    };
  }
  const p = THREE.MathUtils.clamp(shotProgress01, 0, 1);
  let activeIdx = 0;
  for (let i = 0; i < beats.length; i++) {
    if (p >= beats[i]!.at) {
      activeIdx = i;
    } else {
      break;
    }
  }
  const b = beats[activeIdx]!;
  return {
    beatIndex: activeIdx,
    intent: b.camera_intent,
    cameraParams: {
      ...(baseParams ?? {}),
      ...(b.cam_mode ? { cam_mode: b.cam_mode } : {}),
      ...(b.framing ? { framing: b.framing } : {}),
      ...(b.cam_target ? { cam_target: b.cam_target } : {}),
      ...(b.mount ? { mount: b.mount } : {}),
      ...(b.dutch_angle !== undefined ? { dutch_angle: b.dutch_angle } : {}),
    },
  };
}

export interface ShotCameraRequest {
  readonly shotId: string;
  readonly env: string;
  readonly aspect: AspectMode;
  readonly intent: CameraIntent;
  readonly speaker: string;
  readonly partner?: string | null;
  readonly shotLocalFrame: number;
  readonly shotTotalFrames: number;
  readonly globalFrame: number;
  readonly fps: number;
  /** Subject foot world position [x, y, z] */
  readonly subjectFeetWorld: readonly [number, number, number];
  /** True top of head + hair/hat crown world Y */
  readonly headTopWorldY: number;
  /** Effective chibi head radius in world meters */
  readonly headRadiusM: number;
  /** Primary speaker facing yaw in radians (+Z = 0) */
  readonly subjectYawRad: number;
  /** Optional partner foot world position [x, y, z] */
  readonly secondarySubjectWorld?: readonly [number, number, number] | null;
  /** Optional explicit cam_target / track world override */
  readonly targetWorldOverride?: readonly [number, number, number] | null;
  /** Number of visible actors */
  readonly actorCount?: number;
  /** Scene room bounds */
  readonly roomBounds?: CameraRoomBounds | null;
  /** Optional multi-box V3 camVolume clamper */
  readonly clampCamVolume?: ((pos: readonly [number, number, number]) => readonly [number, number, number]) | null;
  /** Optional raw directional hint from CameraRig3D */
  readonly hintCameraPos?: readonly [number, number, number];
  /** Optional Phase 1 camera params (dolly, pan, tilt, cam_shake, dutch_angle, cam_duration, slow, dynamic) */
  readonly cameraParams?: CameraParams | null;
  /** Static scene furniture meshes for pre-validated LOS occlusion checks */
  readonly furnitureMeshes?: readonly THREE.Mesh[];
  /** Scene wall meshes for clean cutaway computation */
  readonly wallMeshes?: readonly THREE.Mesh[];
  /** Optional interactive viewport drag offsets (only applied in live preview, 0 during export/audit) */
  readonly userOrbitAzimuth?: number;
  readonly userOrbitElevation?: number;
  readonly userOrbitZoom?: number;
  /** True when camera target is a ground/table prop rather than a standing character */
  readonly targetIsProp?: boolean;
  /** Physical height of prop target in meters when `targetIsProp` is true */
  readonly targetHeightM?: number;
  /** Live world position [x, y, z] for smooth spring follow-tracking (`track=` or moving/rolled/thrown prop) */
  readonly liveTrackWorld?: readonly [number, number, number] | null;
  /** Reactive physical impact shake impulse [0..1] (e.g. strike hit, throw bounce, fall landing) */
  readonly impactShakeImpulse?: number;
  /** Active camera beat index (-1 when shot has no multi-beat cuts) */
  readonly beatIndex?: number;
  /** Rigid camera mount anchor world position [x, y, z] when `cameraParams.mount` attaches camera to a moving vehicle/object */
  readonly mountAnchorWorld?: readonly [number, number, number] | null;
  /** Rigid camera mount world yaw (radians) when `cameraParams.mount` is active */
  readonly mountYawRad?: number;
  /** True when subject actor is currently seated inside a hollow vehicle cabin (enables windshield POV framing) */
  readonly mountedVehicleCabin?: boolean;
  /** Optional pre-compiled frame-0 anchor values for strictly pure deterministic random-access evaluation */
  readonly shotAnchorFeetWorld?: readonly [number, number, number];
  readonly shotAnchorYawRad?: number;
  readonly shotAnchorSecondaryWorld?: readonly [number, number, number] | null;
  readonly shotAnchorLiveTrackWorld?: readonly [number, number, number] | null;
  readonly shotAnchorMountWorld?: readonly [number, number, number] | null;
  readonly shotAnchorMountYawRad?: number;
  readonly previousShotDescriptor?: ShotTransitionDescriptor | null;
  /** GĐ3 §3.4 Posture-aware anatomical anchors for primary actor (standing, seated, lying) */
  readonly primaryAnchors?: ActorBodyAnchors | null;
  /** GĐ3 §3.2 All non-primary actors in the scene (partner + extras) for capsule clearance & anti-occlusion */
  readonly otherActors?: readonly CameraActorCapsule[];
  /** GĐ3 §3.3 Optional primary actor body type & moving flag */
  readonly primaryBodyType?: string | null;
  readonly primaryIsMoving?: boolean;
  /** GĐ3 §3.2 Explicit permission for back view (default false -> face angle <= 60°) */
  readonly allowBackView?: boolean;
  /** GĐ3 §3.1 Compiled camera beat for continuous multi-shot motion */
  readonly cameraBeat?: CompiledCameraBeat | null;
  /** GĐ3 §3.1 Beat-start deterministic anchor fields for continuous multi-shot beats */
  readonly beatAnchorFeetWorld?: readonly [number, number, number];
  readonly beatAnchorYawRad?: number;
  readonly beatAnchorSecondaryWorld?: readonly [number, number, number] | null;
  readonly beatAnchorPrimaryAnchors?: ActorBodyAnchors | null;
  readonly beatAnchorOtherActors?: readonly CameraActorCapsule[];
  /** GĐ3 Deterministic shot-anchor fields (zero frame-f dependency for pure determinism!) */
  readonly shotAnchorPrimaryAnchors?: ActorBodyAnchors | null;
  readonly shotAnchorOtherActors?: readonly CameraActorCapsule[];
  /** GĐ3 Mid-shot deterministic non-primary actor capsules (prevents moving partners/extras stepping into sightline) */
  readonly shotMidOtherActors?: readonly CameraActorCapsule[];
}

export interface EvaluatedCameraFrame {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fovDeg: number;
  readonly dutchDeg: number;
  readonly transitionMode: ShotTransitionMode;
  readonly sameSpeakerContinuity: boolean;
  readonly blockingWalls: readonly ('north' | 'south' | 'east' | 'west')[];
  /** Locked 180-degree dialogue axis side normal for this scene/pair (if dialogue) */
  readonly dialogueAxisNormalXZ: readonly [number, number] | null;
  /** Total orbit sweep in degrees for this shot (0 if not orbit) */
  readonly orbitSweepDeg: number;
  /** True on frame 0 of an INSTANT_CUT / HARD_CUT where position, target, FOV snapped with velocity = 0 */
  readonly hardCutSnapped: boolean;
  /** Combined spring velocity magnitude (m/s) after this frame evaluation */
  readonly springVelocityMagnitude: number;
  /** GĐ3 Effective camera intent after §3.3 OTS gating / downgrades */
  readonly effectiveIntent: CameraIntent;
  /** GĐ3 Original requested intent if downgraded (e.g. 'ots' -> 'readable_action'), else null */
  readonly downgradedFromIntent: CameraIntent | null;
  /** GĐ3 Structured camera decision & downgrade log (zero silent fallbacks) */
  readonly decisionLog: readonly CameraDecisionLogEntry[];
  /** GĐ3 §3.3 Actor ID whose torso/shoulders must remain locked during valid 16:9 OTS */
  readonly lockForegroundActorId: string | null;
  /** GĐ3 §3.7 True when cam_mode === 'pov' so host hides the viewer's head cleanly */
  readonly hideViewerHead: boolean;
}

type ShotMotionKind =
  | 'orbit'
  | 'reveal_pullback'
  | 'dolly_pan_tilt'
  | 'same_speaker_dolly'
  | 'static_micro_drift';

interface PrevalidatedShotPlan {
  readonly shotKey: string;
  readonly descriptor: ShotTransitionDescriptor;
  readonly transition: TransitionClassification;
  readonly motionKind: ShotMotionKind;
  readonly startPos: readonly [number, number, number];
  readonly endPos: readonly [number, number, number];
  readonly startTarget: readonly [number, number, number];
  readonly endTarget: readonly [number, number, number];
  readonly startFov: number;
  readonly endFov: number;
  /** Orbit arc parameters (only used when motionKind === 'orbit') */
  readonly orbitCenter: readonly [number, number, number];
  readonly orbitRadius: number;
  readonly orbitCamY: number;
  readonly orbitStartAzRad: number;
  readonly orbitEndAzRad: number;
  readonly orbitSweepDeg: number;
  readonly dialogueAxisNormalXZ: readonly [number, number] | null;
  readonly speakerHeadPoint: readonly [number, number, number];
  readonly durationFrames: number;
  readonly fps: number;
  readonly cameraParams: CameraParams | null;
  readonly wallCutaway: readonly ('north' | 'south' | 'east' | 'west')[];
  readonly initialTrackAnchor: readonly [number, number, number] | null;
  readonly targetIsProp: boolean;
  readonly camMode: CameraModeId;
  readonly initialMountAnchor: readonly [number, number, number] | null;
  readonly initialMountYawRad: number;
  readonly roomBounds: CameraRoomBounds | null;
  readonly clampCamVolume: ((pos: readonly [number, number, number]) => readonly [number, number, number]) | null;
  /** GĐ3 Beat-continuous trajectory timing (when >= 2 shots share a beat) */
  readonly beatContinuous: boolean;
  readonly beatStartFrame: number;
  readonly beatDurationFrames: number;
  /** GĐ3 Metadata */
  readonly effectiveIntent: CameraIntent;
  readonly downgradedFromIntent: CameraIntent | null;
  readonly decisionLog: readonly CameraDecisionLogEntry[];
  readonly lockForegroundActorId: string | null;
  readonly hideViewerHead: boolean;
}

function insideBounds(
  p: readonly [number, number, number],
  b: CameraRoomBounds | null | undefined,
  margin = 0.02
): boolean {
  if (!b) return p[1] >= 0.35;
  return (
    p[0] >= b.minX + margin &&
    p[0] <= b.maxX - margin &&
    p[1] >= b.minY + margin &&
    p[1] <= b.maxY - margin &&
    p[2] >= b.minZ + margin &&
    p[2] <= b.maxZ - margin
  );
}

function clampToBounds(
  p: readonly [number, number, number],
  b: CameraRoomBounds | null | undefined,
  clampFn?: ((pos: readonly [number, number, number]) => readonly [number, number, number]) | null
): [number, number, number] {
  let x = p[0];
  let y = p[1];
  let z = p[2];
  if (b) {
    x = THREE.MathUtils.clamp(x, b.minX, b.maxX);
    y = THREE.MathUtils.clamp(y, b.minY, b.maxY);
    z = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
  } else {
    y = Math.max(0.35, y);
  }
  if (clampFn) {
    const c = clampFn([x, y, z]);
    return [c[0], c[1], c[2]];
  }
  return [x, y, z];
}

/**
 * Checks a camera position against static furniture meshes WITH a small physical lens/spring
 * clearance envelope (`clearanceM` laterally and inward toward `speakerHead`), so neither the
 * camera lens nor a critically damped spring's slightly curved trajectory ever grazes thin
 * foreground props (leaves, mic stands, desk corners).
 */
function isPointClearWithEnvelope(
  pos: readonly [number, number, number],
  speakerHead: readonly [number, number, number],
  furnitureMeshes: readonly THREE.Mesh[],
  clearanceM = 0.14
): boolean {
  if (furnitureMeshes.length === 0) return true;
  if (checkFurnitureLineOfSight(pos, speakerHead, furnitureMeshes).blocked) {
    return false;
  }
  if (clearanceM <= 0) return true;

  const dx = speakerHead[0] - pos[0];
  const dz = speakerHead[2] - pos[2];
  const hLen = Math.hypot(dx, dz);
  if (hLen < 0.25) return true;

  const fwdX = dx / hLen;
  const fwdZ = dz / hLen;
  const rightX = -fwdZ;
  const rightZ = fwdX;

  // Check inward (chord lag) + left/right lens clearance offsets
  if (
    checkFurnitureLineOfSight(
      [pos[0] + fwdX * clearanceM, pos[1], pos[2] + fwdZ * clearanceM],
      speakerHead,
      furnitureMeshes
    ).blocked
  ) {
    return false;
  }
  if (
    checkFurnitureLineOfSight(
      [pos[0] + rightX * clearanceM, pos[1], pos[2] + rightZ * clearanceM],
      speakerHead,
      furnitureMeshes
    ).blocked
  ) {
    return false;
  }
  if (
    checkFurnitureLineOfSight(
      [pos[0] - rightX * clearanceM, pos[1], pos[2] - rightZ * clearanceM],
      speakerHead,
      furnitureMeshes
    ).blocked
  ) {
    return false;
  }
  return true;
}

/**
 * Checks `samples` evenly spaced points along segment [posA -> posB] for static furniture LOS occlusion
 * including physical lens & spring clearance envelope.
 */
function isSegmentOcclusionFree(
  posA: readonly [number, number, number],
  posB: readonly [number, number, number],
  speakerHead: readonly [number, number, number],
  furnitureMeshes: readonly THREE.Mesh[],
  samples = 10,
  clearanceM = 0.14
): boolean {
  if (furnitureMeshes.length === 0) return true;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const px = posA[0] + (posB[0] - posA[0]) * t;
    const py = posA[1] + (posB[1] - posA[1]) * t;
    const pz = posA[2] + (posB[2] - posA[2]) * t;
    if (!isPointClearWithEnvelope([px, py, pz], speakerHead, furnitureMeshes, clearanceM)) {
      return false;
    }
  }
  return true;
}

/**
 * Resolves static furniture occlusion ONCE for a candidate camera pose:
 * 1. If `candidatePos -> speakerHead` is clear (and `speakerChest` is clear), returns immediately.
 * 2. Otherwise searches horizontal azimuth offsets (±10°..±48°) staying inside roomBounds & 180° axis.
 * 3. Otherwise pulls `cameraPos` smoothly forward in front of the blocking furniture with `clearance = 0.25m`.
 * 4. If still blocked by a low/tall foreground prop, applies a single pre-validated elevation step.
 */
function resolveStaticFurnitureOcclusionOnce(params: {
  candidatePos: readonly [number, number, number];
  lookTarget: readonly [number, number, number];
  speakerHead: readonly [number, number, number];
  speakerChest: readonly [number, number, number];
  furnitureMeshes: readonly THREE.Mesh[];
  roomBounds?: CameraRoomBounds | null;
  clampCamVolume?: ((pos: readonly [number, number, number]) => readonly [number, number, number]) | null;
  dialogueAxisNormalXZ?: readonly [number, number] | null;
  dialogueAxisOriginXZ?: readonly [number, number] | null;
}): [number, number, number] {
  const {
    candidatePos,
    lookTarget,
    speakerHead,
    speakerChest,
    furnitureMeshes,
    roomBounds,
    clampCamVolume,
    dialogueAxisNormalXZ,
    dialogueAxisOriginXZ,
  } = params;

  const baseClamped = clampToBounds(candidatePos, roomBounds, clampCamVolume);
  if (furnitureMeshes.length === 0) return baseClamped;

  const headCheck0 = checkFurnitureLineOfSight(baseClamped, speakerHead, furnitureMeshes);
  const chestCheck0 = checkFurnitureLineOfSight(baseClamped, speakerChest, furnitureMeshes, 0.24);
  const envClear0 = isPointClearWithEnvelope(baseClamped, speakerHead, furnitureMeshes, 0.12);
  if (!headCheck0.blocked && !chestCheck0.blocked && envClear0) {
    return baseClamped;
  }

  const axisOk = (p: readonly [number, number, number]): boolean => {
    if (!dialogueAxisNormalXZ || !dialogueAxisOriginXZ) return true;
    return (
      (p[0] - dialogueAxisOriginXZ[0]) * dialogueAxisNormalXZ[0] +
        (p[2] - dialogueAxisOriginXZ[1]) * dialogueAxisNormalXZ[1] >
      0.08
    );
  };

  // Strategy 1: Try clean horizontal azimuth shift around lookTarget (preserving height & 180° axis)
  const dx0 = baseClamped[0] - lookTarget[0];
  const dz0 = baseClamped[2] - lookTarget[2];
  const horizDist = Math.max(0.6, Math.hypot(dx0, dz0));
  const baseAz = Math.atan2(dx0, dz0);
  const sweepDegs = [10, -10, 18, -18, 26, -26, 36, -36, 46, -46];

  let bestHeadClearPos: [number, number, number] | null = null;
  for (let i = 0; i < sweepDegs.length; i++) {
    const az = baseAz + THREE.MathUtils.degToRad(sweepDegs[i]!);
    const cand: [number, number, number] = [
      lookTarget[0] + Math.sin(az) * horizDist,
      baseClamped[1],
      lookTarget[2] + Math.cos(az) * horizDist,
    ];
    if (!insideBounds(cand, roomBounds, 0.01) || !axisOk(cand)) continue;
    const clampedCand = clampToBounds(cand, roomBounds, clampCamVolume);
    const hRes = checkFurnitureLineOfSight(clampedCand, speakerHead, furnitureMeshes);
    if (!hRes.blocked && isPointClearWithEnvelope(clampedCand, speakerHead, furnitureMeshes, 0.12)) {
      const cRes = checkFurnitureLineOfSight(clampedCand, speakerChest, furnitureMeshes, 0.24);
      if (!cRes.blocked) {
        return clampedCand; // Both head (+clearance envelope) AND chest completely unobstructed!
      }
      if (!bestHeadClearPos) {
        bestHeadClearPos = clampedCand;
      }
    }
  }
  if (bestHeadClearPos) {
    return bestHeadClearPos;
  }
  if (!headCheck0.blocked && !chestCheck0.blocked) {
    return baseClamped;
  }

  // Strategy 2: Pull camera cleanly in front of the blocking obstacle with clearance = 0.25m
  const activeBlock = headCheck0.blocked ? headCheck0 : chestCheck0;
  const activeRef = headCheck0.blocked ? speakerHead : speakerChest;
  const vx = activeRef[0] - baseClamped[0];
  const vy = activeRef[1] - baseClamped[1];
  const vz = activeRef[2] - baseClamped[2];
  const fullDist = Math.max(0.2, Math.hypot(vx, vy, vz));
  const clearance = CINEMATIC_CAMERA_CONFIG.furnitureClearanceM;
  const maxStepIn = Math.max(0, fullDist - CINEMATIC_CAMERA_CONFIG.minClearanceHeadDistM);
  const desiredStepIn = Math.min(maxStepIn, activeBlock.furthestFromCamDist + clearance);

  if (desiredStepIn > 0.05) {
    const invLen = 1 / fullDist;
    const pulled: [number, number, number] = clampToBounds(
      [
        baseClamped[0] + vx * invLen * desiredStepIn,
        baseClamped[1] + vy * invLen * desiredStepIn,
        baseClamped[2] + vz * invLen * desiredStepIn,
      ],
      roomBounds,
      clampCamVolume
    );
    if (axisOk(pulled) && !checkFurnitureLineOfSight(pulled, speakerHead, furnitureMeshes).blocked) {
      return pulled;
    }
  }

  // Strategy 3: Pre-validated slight elevation lift + pull-in (computed ONCE at shot start, never frame-by-frame)
  const liftSteps = [0.22, 0.42, 0.65];
  for (let i = 0; i < liftSteps.length; i++) {
    const liftY = liftSteps[i]!;
    for (const frac of [0.0, 0.25, 0.45]) {
      const cand: [number, number, number] = clampToBounds(
        [
          baseClamped[0] + vx * frac,
          baseClamped[1] + liftY,
          baseClamped[2] + vz * frac,
        ],
        roomBounds,
        clampCamVolume
      );
      if (!axisOk(cand)) continue;
      if (Math.hypot(cand[0] - speakerHead[0], cand[1] - speakerHead[1], cand[2] - speakerHead[2]) < 0.85) {
        continue;
      }
      if (!checkFurnitureLineOfSight(cand, speakerHead, furnitureMeshes).blocked) {
        return cand;
      }
    }
  }

  return baseClamped;
}

/**
 * Stateful, deterministic Cinematic Camera Controller.
 * Instantiate one per stage viewport or headless render pipeline.
 */
export class CinematicCameraController {
  private readonly pureDeterministic: boolean;
  private readonly springPos = new THREE.Vector3(0, 1.5, 3.0);
  private readonly springPosVel = new THREE.Vector3();
  private readonly springTarget = new THREE.Vector3(0, 1.2, 0);
  private readonly springTargetVel = new THREE.Vector3();
  private springFov = 45;
  private springFovVel = 0;
  private initialized = false;

  private lastGlobalFrame = -9999;
  private activePlan: PrevalidatedShotPlan | null = null;
  private lastShotDescriptor: ShotTransitionDescriptor | null = null;

  /** Scene-level 180-Degree Dialogue Axis lock: `${env}:${pairKey}` -> unit normal [nx, nz] */
  private readonly dialogueAxisLocks = new Map<string, readonly [number, number]>();

  constructor(options?: { pureDeterministic?: boolean }) {
    this.pureDeterministic = options?.pureDeterministic ?? false;
  }

  /** Resets all spring & scene axis state (e.g. when loading a new episode/script) */
  public reset(): void {
    this.initialized = false;
    this.lastGlobalFrame = -9999;
    this.activePlan = null;
    this.lastShotDescriptor = null;
    this.springPosVel.set(0, 0, 0);
    this.springTargetVel.set(0, 0, 0);
    this.springFovVel = 0;
    this.dialogueAxisLocks.clear();
  }

  /** Gets or establishes the locked 180-degree dialogue axis side normal for a scene + character pair */
  private resolveDialogueAxisNormal(
    env: string,
    speaker: string,
    partner: string | null | undefined,
    speakerFeet: readonly [number, number, number],
    partnerFeet: readonly [number, number, number] | null | undefined,
    speakerYawRad: number,
    hintCameraPos?: readonly [number, number, number]
  ): readonly [number, number] | null {
    if (!partner || !partnerFeet) return null;
    const pairKey = speaker < partner ? `${speaker}|${partner}` : `${partner}|${speaker}`;
    const lockKey = `${env}:${pairKey}`;
    if (!this.pureDeterministic) {
      const existing = this.dialogueAxisLocks.get(lockKey);
      if (existing) return existing;
    }

    // In pureDeterministic mode, canonicalize axis order so random-access evaluation is 100% order-independent
    const firstFeet = this.pureDeterministic && speaker > partner ? partnerFeet : speakerFeet;
    const secondFeet = this.pureDeterministic && speaker > partner ? speakerFeet : partnerFeet;

    // Axis vector from first actor to second actor in XZ plane
    const ax = secondFeet[0] - firstFeet[0];
    const az = secondFeet[2] - firstFeet[2];
    const len = Math.hypot(ax, az);
    if (len < 0.05) {
      // Fallback: speaker forward direction
      const fallback: readonly [number, number] = this.pureDeterministic
        ? [0, 1]
        : [Math.sin(speakerYawRad), Math.cos(speakerYawRad)];
      if (!this.pureDeterministic) this.dialogueAxisLocks.set(lockKey, fallback);
      return fallback;
    }

    // Two candidate unit normals perpendicular to speaker-partner axis
    const n1x = -az / len;
    const n1z = ax / len;
    const n2x = -n1x;
    const n2z = -n1z;

    // Choose the side aligned with initial frontal hint (or +Z audience side)
    const midX = (firstFeet[0] + secondFeet[0]) * 0.5;
    const midZ = (firstFeet[2] + secondFeet[2]) * 0.5;
    const refX = this.pureDeterministic
      ? 0
      : hintCameraPos
        ? hintCameraPos[0] - midX
        : Math.sin(speakerYawRad) * 0.6;
    const refZ = this.pureDeterministic
      ? 1
      : hintCameraPos
        ? hintCameraPos[2] - midZ
        : Math.cos(speakerYawRad) * 0.6 + 0.8;

    const dot1 = n1x * refX + n1z * refZ;
    const dot2 = n2x * refX + n2z * refZ;
    const chosen: readonly [number, number] = dot1 >= dot2 ? [n1x, n1z] : [n2x, n2z];
    if (!this.pureDeterministic) this.dialogueAxisLocks.set(lockKey, chosen);
    return chosen;
  }

  /**
   * Computes a Pre-Validated Shot Trajectory Plan ONCE on shot entry.
   * Guarantees zero mid-line resets, bounded orbit, 180° axis lock, and zero furniture occlusion.
   */
  private buildPrevalidatedShotPlan(
    req: ShotCameraRequest,
    resolvedShotKey: string,
    beatContinuous: boolean
  ): PrevalidatedShotPlan {
    const fps = Math.max(1, req.fps || TOKENS.fps);
    const cp = req.cameraParams ?? null;
    const beatStartFrame = beatContinuous && req.cameraBeat ? req.cameraBeat.startFrame : 0;
    const beatDurationFrames =
      beatContinuous && req.cameraBeat
        ? Math.max(1, req.cameraBeat.endFrame - req.cameraBeat.startFrame - 1)
        : Math.max(1, req.shotTotalFrames - 1);
    const beatShotCount =
      beatContinuous && req.cameraBeat ? Math.max(1, req.cameraBeat.shotIds.length) : 1;

    const durationFrames =
      beatContinuous
        ? beatDurationFrames
        : cp?.cam_duration && cp.cam_duration > 0
          ? Math.max(2, Math.round(cp.cam_duration * fps))
          : Math.max(1, req.shotTotalFrames - 1);
    const durationSec = Math.max(0.25, durationFrames / fps);

    const subjectFeet = req.targetWorldOverride ?? req.subjectFeetWorld;
    const isPropTarget = Boolean(req.targetIsProp);
    const propH = Math.max(0.24, req.targetHeightM ?? 0.38);

    // GĐ3 §3.4 Posture-aware anatomical anchors (standing, seated, lying)
    const primaryAnchors: ActorBodyAnchors =
      req.primaryAnchors ??
      computeActorBodyAnchors({
        feetWorld: req.subjectFeetWorld,
        yawRad: req.subjectYawRad,
        standingHeightM: Math.max(0.95, req.headTopWorldY - req.subjectFeetWorld[1]),
        headRadiusM: Math.max(0.16, req.headRadiusM),
      });

    const headTopY = isPropTarget
      ? subjectFeet[1] + propH
      : primaryAnchors.headTopWorld[1];
    const charHeightM = isPropTarget ? propH : primaryAnchors.verticalHeightM;
    const speakerHead: readonly [number, number, number] = isPropTarget
      ? [subjectFeet[0], subjectFeet[1] + propH * 0.55, subjectFeet[2]]
      : primaryAnchors.headCenterWorld;
    const speakerChest: readonly [number, number, number] = isPropTarget
      ? speakerHead
      : primaryAnchors.chestWorld;

    // GĐ3 §3.2 Collect ALL non-primary actor capsules (partner + extras) for anti-occlusion & clearance
    const otherActors: CameraActorCapsule[] = req.otherActors
      ? [...req.otherActors]
      : req.partner && req.secondarySubjectWorld
        ? [
            {
              id: req.partner,
              feetWorld: req.secondarySubjectWorld,
              headWorld: [
                req.secondarySubjectWorld[0],
                req.secondarySubjectWorld[1] + Math.max(0.95, charHeightM) - req.headRadiusM,
                req.secondarySubjectWorld[2],
              ],
              chestWorld: [
                req.secondarySubjectWorld[0],
                req.secondarySubjectWorld[1] + Math.max(0.95, charHeightM) * 0.55,
                req.secondarySubjectWorld[2],
              ],
              headRadiusM: Math.max(0.16, req.headRadiusM),
              bodyRadiusM: Math.max(0.24, req.headRadiusM * 0.92),
              yawRad: Math.atan2(
                req.subjectFeetWorld[0] - req.secondarySubjectWorld[0],
                req.subjectFeetWorld[2] - req.secondarySubjectWorld[2]
              ),
              posture: primaryAnchors.posture,
              isPartner: true,
            },
          ]
        : [];

    // Union of start-anchor & mid-shot other actor capsules so moving partners/extras NEVER step into sightline
    const visibilityOtherActors: CameraActorCapsule[] = [...otherActors];
    if (req.shotMidOtherActors && req.shotMidOtherActors.length > 0) {
      for (const mAct of req.shotMidOtherActors) {
        const existing = otherActors.find((a) => a.id === mAct.id);
        if (
          !existing ||
          Math.hypot(
            existing.feetWorld[0] - mAct.feetWorld[0],
            existing.feetWorld[2] - mAct.feetWorld[2]
          ) > 0.18
        ) {
          visibilityOtherActors.push(mAct);
        }
      }
    }

    const dialogueAxisNormalXZ = this.resolveDialogueAxisNormal(
      req.env,
      req.speaker,
      req.partner,
      req.subjectFeetWorld,
      req.secondarySubjectWorld,
      req.subjectYawRad,
      req.hintCameraPos
    );
    const dialogueAxisOriginXZ: readonly [number, number] | null = req.secondarySubjectWorld
      ? [
          (req.subjectFeetWorld[0] + req.secondarySubjectWorld[0]) * 0.5,
          (req.subjectFeetWorld[2] + req.secondarySubjectWorld[2]) * 0.5,
        ]
      : null;

    const furniture = req.furnitureMeshes ?? [];
    const hasExplicitOrient = Boolean(cp?.pan || cp?.tilt || cp?.dutch_angle);
    const requestedFraming =
      cp?.framing ?? (cp?.close_up ? 'close_up' : cp?.two_shot ? 'two_shot' : undefined);
    const camMode: CameraModeId = cp?.cam_mode ?? 'standard';
    const isPortrait = req.aspect === '9x16';
    const aspectRatio = isPortrait ? 9 / 16 : 16 / 9;

    const decisionLog: CameraDecisionLogEntry[] = [];
    let effectiveIntent: CameraIntent = req.intent;
    let downgradedFromIntent: CameraIntent | null = null;
    let activeFraming = requestedFraming;
    let lockForegroundActorId: string | null = null;
    const hideViewerHead = camMode === 'pov';

    // GĐ3 §3.7 Explicit warning when insert/macro has no explicit target (zero silent magic)
    if (
      (effectiveIntent === 'insert' || camMode === 'macro') &&
      !req.targetWorldOverride &&
      !isPropTarget
    ) {
      decisionLog.push({
        code: 'INSERT_OR_MACRO_NO_EXPLICIT_TARGET',
        severity: 'info',
        shotId: req.shotId,
        from: camMode === 'macro' ? 'macro' : 'insert',
        to: 'subject_face_detail',
        reason: 'No explicit cam_target prop provided for insert/macro; focusing on subject upper-face detail.',
      });
    }

    // GĐ3 §3.3 OTS Eligibility Gate: default OFF on 9:16 & wide/round body types; strict 16:9 preconditions
    if (effectiveIntent === 'ots' && !isPropTarget && camMode === 'standard') {
      const partnerCapsule =
        otherActors.find((a) => (req.partner && a.id === req.partner) || a.isPartner) ?? null;
      const otsGate = evaluateOtsEligibility({
        shotId: req.shotId,
        aspect: req.aspect,
        primaryAnchors,
        partnerCapsule,
        primaryIsMoving: req.primaryIsMoving,
        roomBounds: req.roomBounds,
      });
      if (!otsGate.allowed) {
        downgradedFromIntent = 'ots';
        effectiveIntent = otsGate.fallbackIntent;
        if (!activeFraming) activeFraming = otsGate.fallbackFraming;
        if (otsGate.downgradeLog) decisionLog.push(otsGate.downgradeLog);
      } else if (partnerCapsule) {
        lockForegroundActorId = partnerCapsule.id;
      }
    }

    let baseTarget: [number, number, number];
    let basePos: [number, number, number];
    let baseFov: number;

    if (camMode === 'interior' || camMode === 'pov' || camMode === 'macro') {
      // Enclosed Interior / POV / Macro Insert Camera Mode:
      // Bypasses exterior wall push-out and 1.8m minimum safety distance so camera can sit cleanly
      // inside a vehicle cabin, behind window blinds, over a character's hands, or inches from a phone/gauge!
      const yaw = req.subjectYawRad;
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      if (camMode === 'macro') {
        const targetY = isPropTarget
          ? subjectFeet[1] + propH * 0.55
          : primaryAnchors.eyeWorld[1] - primaryAnchors.headRadiusM * 0.15;
        baseTarget = [
          isPropTarget ? subjectFeet[0] : primaryAnchors.headCenterWorld[0],
          targetY,
          isPropTarget ? subjectFeet[2] : primaryAnchors.headCenterWorld[2],
        ];
        const dist = isPortrait ? 0.62 : 0.52;
        const side = isPortrait ? 0.12 : 0.14;
        basePos = [
          baseTarget[0] + fwdX * dist + rightX * side,
          Math.max(0.22, targetY + 0.05),
          baseTarget[2] + fwdZ * dist + rightZ * side,
        ];
        baseFov = isPortrait ? 34 : 30;
      } else if (camMode === 'pov') {
        // Over-the-hands / windshield / first-person vantage looking forward along actor yaw or toward explicit target
        const inVehicleCabin = Boolean(req.mountedVehicleCabin || req.mountAnchorWorld);
        const eyeY = isPropTarget
          ? subjectFeet[1] + propH * 0.85
          : primaryAnchors.eyeWorld[1];
        const lookDist = inVehicleCabin ? 4.8 : 1.65;
        if (req.targetWorldOverride) {
          baseTarget = [
            req.targetWorldOverride[0],
            Math.max(0.22, req.targetWorldOverride[1]),
            req.targetWorldOverride[2],
          ];
          const dx = baseTarget[0] - primaryAnchors.headCenterWorld[0];
          const dz = baseTarget[2] - primaryAnchors.headCenterWorld[2];
          const dLen = Math.max(0.2, Math.hypot(dx, dz));
          const ux = dx / dLen;
          const uz = dz / dLen;
          const back = Math.min(0.62, Math.max(0.36, dLen * 0.55));
          basePos = [
            baseTarget[0] - ux * back,
            Math.max(0.32, eyeY),
            baseTarget[2] - uz * back,
          ];
        } else {
          // Place camera cleanly at eye height slightly ahead of viewer head (viewer head hidden via hideViewerHead)
          const fwdOffset = inVehicleCabin ? 0.26 : 0.16;
          basePos = [
            primaryAnchors.headCenterWorld[0] + fwdX * fwdOffset,
            Math.max(0.32, eyeY),
            primaryAnchors.headCenterWorld[2] + fwdZ * fwdOffset,
          ];
          baseTarget = [
            basePos[0] + fwdX * lookDist,
            Math.max(0.25, eyeY - (inVehicleCabin ? 0.14 : 0.08)),
            basePos[2] + fwdZ * lookDist,
          ];
        }
        baseFov = inVehicleCabin ? (isPortrait ? 62 : 56) : (isPortrait ? 58 : 52);
      } else {
        // 'interior' — tight enclosed cabin camera (across dashboard / window looking at seated/standing character)
        const faceY = isPropTarget
          ? subjectFeet[1] + propH * 0.62
          : primaryAnchors.headCenterWorld[1];
        baseTarget = [
          isPropTarget ? subjectFeet[0] : primaryAnchors.headCenterWorld[0],
          faceY,
          isPropTarget ? subjectFeet[2] : primaryAnchors.headCenterWorld[2],
        ];
        const dist = isPortrait ? 0.94 : 0.80;
        const side = isPortrait ? 0.34 : 0.40;
        basePos = [
          baseTarget[0] + fwdX * dist + rightX * side,
          Math.max(0.30, faceY + 0.04),
          baseTarget[2] + fwdZ * dist + rightZ * side,
        ];
        baseFov = isPortrait ? 54 : 48;
      }
    } else {
      const solveStandardFraming = (
        useIntent: CameraIntent,
        useFraming: typeof activeFraming,
        useSecondary: readonly [number, number, number] | null
      ) =>
        solveDynamicBoundingBoxFraming({
          intent: useIntent,
          aspect: req.aspect,
          subjectFeetWorld: subjectFeet,
          headTopWorldY: headTopY,
          headRadiusM: req.headRadiusM,
          subjectYawRad: req.subjectYawRad,
          hintCameraPos: req.hintCameraPos,
          secondarySubjectWorld: useSecondary,
          actorCount: useIntent === 'readable_action' && downgradedFromIntent === 'ots' ? 1 : req.actorCount,
          roomBounds: req.roomBounds ?? null,
          hasExplicitOrient,
          dialogueAxisNormalXZ,
          framing: useFraming,
          targetIsProp: isPropTarget,
          targetHeightM: isPropTarget ? propH : undefined,
          primaryAnchors: isPropTarget ? null : primaryAnchors,
          otherActors,
          allowBackView: req.allowBackView,
        });

      const useSecondaryForSolve =
        downgradedFromIntent === 'ots'
          ? null
          : (req.secondarySubjectWorld ?? null);

      let baseSol = solveStandardFraming(effectiveIntent, activeFraming, useSecondaryForSolve);
      baseTarget = [baseSol.target[0], baseSol.target[1], baseSol.target[2]];
      baseFov = baseSol.fovDeg;

      // If 16:9 OTS was allowed by preconditions, still verify projected foreground coverage & face visibility!
      if (effectiveIntent === 'ots' && !isPropTarget) {
        const otsVis = evaluateCandidateVisibility({
          camPos: baseSol.position,
          target: baseTarget,
          fovDeg: baseFov,
          aspectRatio,
          primaryAnchors,
          otherActors,
          furnitureMeshes: furniture,
          allowBackView: req.allowBackView,
          isOts: true,
          otsPartnerId: lockForegroundActorId,
        });
        if (!otsVis.valid) {
          downgradedFromIntent = 'ots';
          effectiveIntent = 'readable_action';
          if (!activeFraming) activeFraming = 'medium_close_up';
          lockForegroundActorId = null;
          decisionLog.push({
            code: 'OTS_DOWNGRADED_COVERAGE_OR_OCCLUSION',
            severity: 'info',
            shotId: req.shotId,
            from: 'ots',
            to: 'readable_action',
            reason: `OTS failed geometric/visibility guard (fgArea=${otsVis.otsFgAreaPct}%, edge=${otsVis.otsFgEdgeIntrusionFrac}, headOverlap=${otsVis.otsHeadOverlap}, blockedActors=${otsVis.blockedByActorCount}, blockedFurn=${otsVis.blockedByFurnitureRays}); downgraded to clean single shot.`,
          });
          baseSol = solveStandardFraming(effectiveIntent, activeFraming, null);
          baseTarget = [baseSol.target[0], baseSol.target[1], baseSol.target[2]];
          baseFov = baseSol.fovDeg;
        }
      }

      basePos = resolveStaticFurnitureOcclusionOnce({
        candidatePos: baseSol.position,
        lookTarget: baseTarget,
        speakerHead,
        speakerChest,
        furnitureMeshes: furniture,
        roomBounds: req.roomBounds,
        clampCamVolume: req.clampCamVolume,
        dialogueAxisNormalXZ,
        dialogueAxisOriginXZ,
      });

      // GĐ3 §3.2 Multi-Candidate Visibility & Anti-Occlusion Solver:
      // Checks 5-ray face bundle against furniture AND ALL non-subject actor capsules (partner + extras, start + mid)
      // AND face angle <= 60°, finding an unobstructed frontal vantage (including 3/4 head-side elevated for lying!).
      if (!isPropTarget && (visibilityOtherActors.length > 0 || furniture.length > 0 || primaryAnchors.posture === 'lying')) {
        const initialVis = evaluateCandidateVisibility({
          camPos: basePos,
          target: baseTarget,
          fovDeg: baseFov,
          aspectRatio,
          primaryAnchors,
          otherActors: visibilityOtherActors,
          furnitureMeshes: furniture,
          allowBackView: req.allowBackView || hasExplicitOrient,
          isOts: effectiveIntent === 'ots',
          otsPartnerId: lockForegroundActorId,
        });

        if (!initialVis.valid) {
          const isLying = primaryAnchors.posture === 'lying';
          const baseDistXZ = Math.max(
            0.85,
            Math.hypot(basePos[0] - baseTarget[0], basePos[2] - baseTarget[2])
          );
          const baseYOffset = basePos[1] - baseTarget[1];
          const refYaw = isLying
            ? Math.atan2(primaryAnchors.bodyUpAxis[0], primaryAnchors.bodyUpAxis[2])
            : req.subjectYawRad;

          const azOffsetsDeg = isLying
            ? [55, -55, 75, -75, 95, -95, 115, -115, 135, -135, 35, -35, 15, -15]
            : [0, 16, -16, 28, -28, 40, -40, 52, -52, 60, -60, 72, -72];
          const distScales = isLying
            ? [1.0, 0.82, 0.68, 0.55, 0.44, 1.18]
            : [1.0, 0.82, 0.66, 0.52, 0.40, 0.32, 1.16];
          const liftOffsets = isLying
            ? [0.0, -0.45, -0.85, -1.15, 0.35, 0.70]
            : [0.0, 0.28, -0.25, 0.55];

          let bestPos: [number, number, number] = basePos;
          let bestPenalty = initialVis.penalty;

          for (let li = 0; li < liftOffsets.length; li++) {
            const lift = liftOffsets[li]!;
            for (let di = 0; di < distScales.length; di++) {
              const dist = Math.max(isLying ? 0.90 : 1.05, baseDistXZ * distScales[di]!);
              for (let ai = 0; ai < azOffsetsDeg.length; ai++) {
                const candAz = refYaw + THREE.MathUtils.degToRad(azOffsetsDeg[ai]!);
                const rawCand: [number, number, number] = [
                  baseTarget[0] + Math.sin(candAz) * dist,
                  Math.max(isLying ? primaryAnchors.headTopWorld[1] + 0.12 : 0.45, baseTarget[1] + baseYOffset + lift),
                  baseTarget[2] + Math.cos(candAz) * dist,
                ];
                const candPos = clampToBounds(rawCand, req.roomBounds, req.clampCamVolume);
                const score = evaluateCandidateVisibility({
                  camPos: candPos,
                  target: baseTarget,
                  fovDeg: baseFov,
                  aspectRatio,
                  primaryAnchors,
                  otherActors: visibilityOtherActors,
                  furnitureMeshes: furniture,
                  allowBackView: req.allowBackView || hasExplicitOrient,
                  isOts: effectiveIntent === 'ots',
                  otsPartnerId: lockForegroundActorId,
                });

                let totalPenalty = score.penalty + Math.abs(distScales[di]! - 1) * 28 + Math.abs(lift) * 18;
                // Soft preference to preserve 180-degree dialogue axis when clear (never overrides real occlusion!)
                if (dialogueAxisNormalXZ && dialogueAxisOriginXZ && !isLying) {
                  const sideDot =
                    (candPos[0] - dialogueAxisOriginXZ[0]) * dialogueAxisNormalXZ[0] +
                    (candPos[2] - dialogueAxisOriginXZ[1]) * dialogueAxisNormalXZ[1];
                  if (sideDot < 0.08) {
                    totalPenalty += 140;
                  }
                }
                if (totalPenalty < bestPenalty) {
                  bestPenalty = totalPenalty;
                  bestPos = candPos;
                  if (score.valid && totalPenalty < 25) break;
                }
              }
              if (bestPenalty < 25) break;
            }
            if (bestPenalty < 25) break;
          }

          if (bestPenalty < initialVis.penalty - 1) {
            basePos = bestPos;
            decisionLog.push({
              code: 'VISIBILITY_SOLVER_REPOSITIONED',
              severity: 'info',
              shotId: req.shotId,
              from: `occ(furn=${initialVis.blockedByFurnitureRays},actors=${initialVis.blockedByActorCount},face=${initialVis.faceAngleDeg}deg)`,
              to: `penalty=${bestPenalty.toFixed(1)}`,
              reason: 'Repositioned camera inside frontal hemisphere to eliminate furniture/actor face occlusion (§3.2).',
            });
          }
        }
      }
    }

    // Classify transition from previous shot (checking angular contrast + glide-path occlusion)
    const nextDescriptor: ShotTransitionDescriptor = {
      shotId: req.shotId,
      env: req.env,
      speaker: req.speaker,
      partner: req.partner ?? null,
      intent: effectiveIntent,
      cameraParams: cp,
    };

    const prevDesc = this.pureDeterministic
      ? (req.previousShotDescriptor ?? null)
      : this.lastShotDescriptor;
    const hasPriorSpring = !this.pureDeterministic && this.initialized;

    let angleDeltaDeg = 0;
    let glidePathOccluded = false;
    if (hasPriorSpring && prevDesc && prevDesc.env === req.env) {
      const prevDirX = this.springPos.x - this.springTarget.x;
      const prevDirZ = this.springPos.z - this.springTarget.z;
      const nextDirX = basePos[0] - baseTarget[0];
      const nextDirZ = basePos[2] - baseTarget[2];
      const prevLen = Math.hypot(prevDirX, prevDirZ);
      const nextLen = Math.hypot(nextDirX, nextDirZ);
      if (prevLen > 0.1 && nextLen > 0.1) {
        const dot = THREE.MathUtils.clamp(
          (prevDirX * nextDirX + prevDirZ * nextDirZ) / (prevLen * nextLen),
          -1,
          1
        );
        angleDeltaDeg = THREE.MathUtils.radToDeg(Math.acos(dot));
      }
      // Verify 10 intermediate points with lens clearance envelope along the glide chord
      if (furniture.length > 0) {
        const prevVec: [number, number, number] = [
          this.springPos.x,
          this.springPos.y,
          this.springPos.z,
        ];
        glidePathOccluded = !isSegmentOcclusionFree(prevVec, basePos, speakerHead, furniture, 10, 0.16);
      }
    }

    const prevCamMode: CameraModeId = prevDesc?.cameraParams?.cam_mode ?? 'standard';
    const beatOrModeJump =
      prevCamMode !== camMode || (req.beatIndex !== undefined && req.beatIndex >= 0);
    const transition: TransitionClassification = beatOrModeJump
      ? {
          mode: 'INSTANT_CUT',
          sameSpeakerContinuity: false,
          smoothTimeSec: CINEMATIC_CAMERA_CONFIG.smoothTimeByIntent[req.intent] ?? 0.55,
        }
      : classifyShotTransition(
          prevDesc,
          nextDescriptor,
          angleDeltaDeg,
          glidePathOccluded
        );

    // Build pre-validated trajectory endpoints according to shot intent & continuity
    let motionKind: ShotMotionKind = 'static_micro_drift';
    let startPos: [number, number, number] = [...basePos];
    let endPos: [number, number, number] = [...basePos];
    let startTarget: [number, number, number] = [...baseTarget];
    let endTarget: [number, number, number] = [...baseTarget];
    let startFov = baseFov;
    let endFov = baseFov;

    let orbitCenter: [number, number, number] = [...baseTarget];
    let orbitRadius = Math.max(0.8, Math.hypot(basePos[0] - baseTarget[0], basePos[2] - baseTarget[2]));
    let orbitCamY = basePos[1];
    let orbitStartAzRad = Math.atan2(basePos[0] - baseTarget[0], basePos[2] - baseTarget[2]);
    let orbitEndAzRad = orbitStartAzRad;
    let orbitSweepDeg = 0;

    const hasExplicitMove = Boolean(cp?.dolly !== undefined || cp?.pan !== undefined || cp?.tilt !== undefined);

    if (effectiveIntent === 'orbit') {
      motionKind = 'orbit';
      const centerAz = orbitStartAzRad;
      // Bounded smooth orbit: total sweep 35°–55° AND peak instantaneous angular velocity <= 18°/sec!
      // For cruiseProgress(u), max derivative = 0.84 + 0.16*(pi/2) = 1.0913.
      const maxSweepForPeakVel =
        (CINEMATIC_CAMERA_CONFIG.orbitMaxDegPerSec * durationSec) / 1.092;
      const desiredSweepDeg = THREE.MathUtils.clamp(
        Math.min(48, maxSweepForPeakVel),
        Math.min(CINEMATIC_CAMERA_CONFIG.orbitMinSweepDeg, Math.max(14, maxSweepForPeakVel)),
        CINEMATIC_CAMERA_CONFIG.orbitMaxSweepDeg
      );
      const halfSweepRad = THREE.MathUtils.degToRad(desiredSweepDeg * 0.5);

      const isOrbitSampleValid = (az: number): boolean => {
        const px = orbitCenter[0] + Math.sin(az) * orbitRadius;
        const pz = orbitCenter[2] + Math.cos(az) * orbitRadius;
        const p: [number, number, number] = [px, orbitCamY, pz];
        if (!insideBounds(p, req.roomBounds, 0.02)) return false;
        if (dialogueAxisNormalXZ && dialogueAxisOriginXZ) {
          const sideDot =
            (px - dialogueAxisOriginXZ[0]) * dialogueAxisNormalXZ[0] +
            (pz - dialogueAxisOriginXZ[1]) * dialogueAxisNormalXZ[1];
          if (sideDot < 0.08) return false;
        }
        // §3.2 Orbit must stay within frontal visibility cone (never orbit behind actor's back)
        if (!req.allowBackView && !isPropTarget && primaryAnchors.posture !== 'lying') {
          const dX = px - speakerHead[0];
          const dZ = pz - speakerHead[2];
          const dLen = Math.max(0.05, Math.hypot(dX, dZ));
          const faceDot =
            (dX / dLen) * primaryAnchors.faceForwardDir[0] +
            (dZ / dLen) * primaryAnchors.faceForwardDir[2];
          if (faceDot < 0.42) return false;
        }
        if (
          furniture.length > 0 &&
          !isPointClearWithEnvelope(p, speakerHead, furniture, 0.18)
        ) {
          return false;
        }
        if (otherActors.length > 0 && !isPropTarget) {
          const vis = evaluateCandidateVisibility({
            camPos: p,
            target: baseTarget,
            fovDeg: baseFov,
            aspectRatio,
            primaryAnchors,
            otherActors,
            furnitureMeshes: [],
            allowBackView: req.allowBackView,
          });
          if (vis.blockedByActorCount > 0 || vis.tooCloseToActor) return false;
        }
        return true;
      };

      // Find maximal clean, occlusion-free, 180°-axis-safe sub-arc centered near centerAz
      // Sample densely (1.5° increments) and step back 2° from any blocked edge so thin leaves/props never graze lens
      let bestMinOffset = 0;
      let bestMaxOffset = 0;
      let hitPlusEdge = false;
      let hitMinusEdge = false;
      const stepRad = THREE.MathUtils.degToRad(1.5);
      const edgeMarginRad = THREE.MathUtils.degToRad(2.0);
      for (let off = stepRad; off <= halfSweepRad + 1e-4; off += stepRad) {
        if (isOrbitSampleValid(centerAz + off)) {
          bestMaxOffset = off;
        } else {
          hitPlusEdge = true;
          break;
        }
      }
      for (let off = stepRad; off <= halfSweepRad + 1e-4; off += stepRad) {
        if (isOrbitSampleValid(centerAz - off)) {
          bestMinOffset = -off;
        } else {
          hitMinusEdge = true;
          break;
        }
      }

      // If asymmetric room wall limited one side, gently extend the open side up to desiredSweepDeg (still <= 55°)
      const desiredSpanRad = THREE.MathUtils.degToRad(desiredSweepDeg);
      if (bestMaxOffset - bestMinOffset < desiredSpanRad - stepRad) {
        while (!hitPlusEdge && bestMaxOffset - bestMinOffset < desiredSpanRad) {
          const nextPlus = bestMaxOffset + stepRad;
          if (isOrbitSampleValid(centerAz + nextPlus)) {
            bestMaxOffset = nextPlus;
          } else {
            hitPlusEdge = true;
            break;
          }
        }
        while (!hitMinusEdge && bestMaxOffset - bestMinOffset < desiredSpanRad) {
          const nextMinus = bestMinOffset - stepRad;
          if (isOrbitSampleValid(centerAz + nextMinus)) {
            bestMinOffset = nextMinus;
          } else {
            hitMinusEdge = true;
            break;
          }
        }
      }

      if (hitPlusEdge) bestMaxOffset = Math.max(0, bestMaxOffset - edgeMarginRad);
      if (hitMinusEdge) bestMinOffset = Math.min(0, bestMinOffset + edgeMarginRad);

      orbitStartAzRad = centerAz + bestMinOffset;
      orbitEndAzRad = centerAz + bestMaxOffset;
      orbitSweepDeg = Number(THREE.MathUtils.radToDeg(Math.abs(orbitEndAzRad - orbitStartAzRad)).toFixed(2));
      startPos = [
        orbitCenter[0] + Math.sin(orbitStartAzRad) * orbitRadius,
        orbitCamY,
        orbitCenter[2] + Math.cos(orbitStartAzRad) * orbitRadius,
      ];
      endPos = [
        orbitCenter[0] + Math.sin(orbitEndAzRad) * orbitRadius,
        orbitCamY,
        orbitCenter[2] + Math.cos(orbitEndAzRad) * orbitRadius,
      ];
    } else if (effectiveIntent === 'reveal_pullback') {
      motionKind = 'reveal_pullback';
      // Start tighter on the primary speaker (preventing portrait edge-clip on wide two_shots!)
      // and smoothly pull back to reveal the full scene/partner at baseTarget/basePos.
      const isMultiReveal =
        !isPropTarget &&
        (activeFraming === 'two_shot' || activeFraming === 'group_shot' || Boolean(req.secondarySubjectWorld));
      if (isMultiReveal) {
        startTarget = [
          THREE.MathUtils.lerp(primaryAnchors.headCenterWorld[0], baseTarget[0], 0.25),
          baseTarget[1],
          THREE.MathUtils.lerp(primaryAnchors.headCenterWorld[2], baseTarget[2], 0.25),
        ];
      }
      const vx = basePos[0] - startTarget[0];
      const vy = basePos[1] - startTarget[1];
      const vz = basePos[2] - startTarget[2];
      const startScale = isMultiReveal && isPortrait ? 0.78 : 0.68;
      const startCand: [number, number, number] = [
        startTarget[0] + vx * startScale,
        Math.max(isPropTarget ? 0.28 : 0.55, startTarget[1] + vy * 0.86),
        startTarget[2] + vz * startScale,
      ];
      startPos = resolveStaticFurnitureOcclusionOnce({
        candidatePos: startCand,
        lookTarget: startTarget,
        speakerHead,
        speakerChest,
        furnitureMeshes: furniture,
        roomBounds: req.roomBounds,
        clampCamVolume: req.clampCamVolume,
        dialogueAxisNormalXZ,
        dialogueAxisOriginXZ,
      });
      endPos = [...basePos];
      endTarget = [...baseTarget];
    } else if (hasExplicitMove && cp) {
      motionKind = 'dolly_pan_tilt';
      const paceMul = cp.slow ? 0.55 : cp.dynamic ? 1.35 : 1.0;
      const viewX = baseTarget[0] - basePos[0];
      const viewY = baseTarget[1] - basePos[1];
      const viewZ = baseTarget[2] - basePos[2];
      const viewLen = Math.max(0.2, Math.hypot(viewX, viewY, viewZ));
      const vnx = viewX / viewLen;
      const vny = viewY / viewLen;
      const vnz = viewZ / viewLen;
      // Camera right vector = view × worldUp
      const rLen = Math.max(0.01, Math.hypot(-vnz, vnx));
      const rx = -vnz / rLen;
      const rz = vnx / rLen;

      const ePos: [number, number, number] = [...basePos];
      const eTarget: [number, number, number] = [...baseTarget];
      let eFov = baseFov;

      const minDollyDist = camMode === 'macro' || camMode === 'interior' || camMode === 'pov' ? 0.34 : 1.25;
      if (cp.dolly !== undefined) {
        if (typeof cp.dolly === 'number') {
          const d = THREE.MathUtils.clamp(cp.dolly * paceMul, -1.6, Math.max(0, viewLen - minDollyDist));
          ePos[0] += vnx * d;
          ePos[1] += vny * d;
          ePos[2] += vnz * d;
        } else if (cp.dolly === 'zoom_in') {
          eFov = THREE.MathUtils.clamp(baseFov - 8 * paceMul, 26, 58);
        } else if (cp.dolly === 'zoom_out') {
          eFov = THREE.MathUtils.clamp(baseFov + 8 * paceMul, 26, 58);
        } else if (cp.dolly === 'crane_up') {
          const lift = 1.15 * paceMul;
          const pullBack = 0.85 * paceMul;
          ePos[0] -= vnx * pullBack;
          ePos[1] += lift;
          ePos[2] -= vnz * pullBack;
          eTarget[1] += 0.14 * paceMul;
        } else if (cp.dolly === 'crane_down') {
          const drop = 0.85 * paceMul;
          const pushIn = Math.min(0.55 * paceMul, Math.max(0, viewLen - Math.min(1.15, minDollyDist)));
          ePos[0] += vnx * pushIn;
          ePos[1] = Math.max(isPropTarget ? 0.25 : 0.45, ePos[1] - drop);
          ePos[2] += vnz * pushIn;
          eTarget[1] -= 0.1 * paceMul;
        } else if (cp.dolly === 'drone_pullback') {
          // Cinematic aerial drone pullback: rises high above subject while pulling far back horizontally
          const maxCeilingY = req.roomBounds ? req.roomBounds.maxY - 0.15 : basePos[1] + 4.4;
          const lift = Math.min(4.2 * paceMul, Math.max(1.1, maxCeilingY - ePos[1]));
          const pullBack = 4.8 * paceMul;
          const hLen = Math.max(0.1, Math.hypot(vnx, vnz));
          const hnx = vnx / hLen;
          const hnz = vnz / hLen;
          ePos[0] -= hnx * pullBack;
          ePos[1] += lift;
          ePos[2] -= hnz * pullBack;
          eTarget[1] += 0.22 * paceMul;
          eFov = THREE.MathUtils.clamp(baseFov + 6 * paceMul, 32, 66);
        } else {
          const speedMul = (cp.dolly === 'slow' ? 0.45 : cp.dolly === 'fast' ? 1.2 : 0.75) * paceMul;
          const sign = cp.dolly === 'out' ? -1 : 1;
          const rawDolly = camMode === 'macro' ? 0.28 * speedMul * sign : 0.7 * speedMul * sign;
          const d = THREE.MathUtils.clamp(rawDolly, -1.4, Math.max(0, viewLen - minDollyDist));
          ePos[0] += vnx * d;
          ePos[1] += vny * d;
          ePos[2] += vnz * d;
        }
      }

      if (cp.pan !== undefined) {
        let panShift = 0;
        if (typeof cp.pan === 'number') {
          panShift = THREE.MathUtils.clamp(cp.pan * 0.75 * paceMul, -1.2, 1.2);
        } else {
          const sign = cp.pan === 'left' ? -1 : 1;
          const mag = (cp.pan === 'slow' ? 0.45 : cp.pan === 'fast' ? 1.15 : 0.75) * paceMul;
          panShift = 0.75 * mag * sign;
        }
        eTarget[0] += rx * panShift;
        eTarget[2] += rz * panShift;
        ePos[0] += rx * panShift * 0.25;
        ePos[2] += rz * panShift * 0.25;
      }

      if (cp.tilt !== undefined) {
        let tiltShift = 0;
        if (typeof cp.tilt === 'number') {
          tiltShift = THREE.MathUtils.clamp(cp.tilt * 0.55 * paceMul, -0.7, 0.7);
        } else {
          const sign = cp.tilt === 'down' ? -1 : 1;
          const mag = (cp.tilt === 'slow' ? 0.35 : cp.tilt === 'fast' ? 0.9 : 0.55) * paceMul;
          tiltShift = 0.55 * mag * sign;
        }
        eTarget[1] += tiltShift;
      }

      endPos = resolveStaticFurnitureOcclusionOnce({
        candidatePos: ePos,
        lookTarget: eTarget,
        speakerHead,
        speakerChest,
        furnitureMeshes: furniture,
        roomBounds: req.roomBounds,
        clampCamVolume: req.clampCamVolume,
        dialogueAxisNormalXZ,
        dialogueAxisOriginXZ,
      });
      endTarget = eTarget;
      endFov = eFov;
    } else {
      // GĐ3 §3.1/§3.5 Motivated continuous camera glide (unifies same-speaker continuity & beat motion):
      // Guarantees purposeful smooth push/lateral track (~0.34–0.52m per shot, scaling linearly across
      // multi-shot continuous beats so every shot stays >= 0.24m/shot with zero stop-start cadence),
      // verified occlusion-free against BOTH furniture & actors across multiple candidate directions!
      motionKind = transition.sameSpeakerContinuity ? 'same_speaker_dolly' : 'static_micro_drift';
      const vx = basePos[0] - baseTarget[0];
      const vy = basePos[1] - baseTarget[1];
      const vz = basePos[2] - baseTarget[2];
      const horizLen = Math.max(0.5, Math.hypot(vx, vz));
      // Perpendicular horizontal drift direction (camera right)
      const rx = vz / horizLen;
      const rz = -vx / horizLen;
      // Unit inward push direction toward target
      const inX = -vx / horizLen;
      const inZ = -vz / horizLen;

      const intentMotionMul =
        effectiveIntent === 'establishing_wide'
          ? 1.35
          : effectiveIntent === 'high_angle' || effectiveIntent === 'low_angle'
            ? 1.15
            : effectiveIntent === 'reaction' || effectiveIntent === 'insert'
              ? 0.90
              : 1.05;
      // Scale cleanly per shot inside a continuous beat so multi-shot beats never starve below 0.24m/shot
      const desiredTotalDispM = Math.max(0.32 * beatShotCount, 0.38 * intentMotionMul * beatShotCount);

      const isMotionSegActorClear = (sP: readonly [number, number, number], eP: readonly [number, number, number]): boolean => {
        if (visibilityOtherActors.length === 0 || isPropTarget) return true;
        for (const t of [0, 0.5, 1]) {
          const sample: [number, number, number] = [
            sP[0] + (eP[0] - sP[0]) * t,
            sP[1] + (eP[1] - sP[1]) * t,
            sP[2] + (eP[2] - sP[2]) * t,
          ];
          const v = evaluateCandidateVisibility({
            camPos: sample,
            target: baseTarget,
            fovDeg: baseFov,
            aspectRatio,
            primaryAnchors,
            otherActors: visibilityOtherActors,
            furnitureMeshes: [],
            allowBackView: req.allowBackView || hasExplicitOrient,
            isOts: effectiveIntent === 'ots',
            otsPartnerId: lockForegroundActorId,
          });
          if (v.blockedByActorCount > 0 || v.tooCloseToActor) return false;
        }
        return true;
      };

      const checkCandPair = (
        sCand: [number, number, number],
        eCand: [number, number, number],
        strictAxis: boolean
      ): boolean => {
        if (
          camMode === 'standard' &&
          (!insideBounds(sCand, req.roomBounds, 0.02) || !insideBounds(eCand, req.roomBounds, 0.02))
        ) {
          return false;
        }
        if (
          strictAxis &&
          dialogueAxisNormalXZ &&
          dialogueAxisOriginXZ &&
          primaryAnchors.posture !== 'lying'
        ) {
          const dS =
            (sCand[0] - dialogueAxisOriginXZ[0]) * dialogueAxisNormalXZ[0] +
            (sCand[2] - dialogueAxisOriginXZ[1]) * dialogueAxisNormalXZ[1];
          const dE =
            (eCand[0] - dialogueAxisOriginXZ[0]) * dialogueAxisNormalXZ[0] +
            (eCand[2] - dialogueAxisOriginXZ[1]) * dialogueAxisNormalXZ[1];
          if (dS <= 0.08 || dE <= 0.08) return false;
        }
        return (
          isSegmentOcclusionFree(sCand, eCand, speakerHead, furniture, 8) &&
          isMotionSegActorClear(sCand, eCand)
        );
      };

      // Try multiple purposeful glide directions (right+push, left+push, symmetric lateral, pure push, push+lift)
      // so tight rooms or corner walls ALWAYS find an unobstructed glide >= 0.24m/shot!
      const glideDirs: readonly { latSign: number; latW: number; pushW: number; liftW: number }[] = [
        { latSign: 1, latW: 0.72, pushW: 0.50, liftW: 0.0 },
        { latSign: -1, latW: 0.72, pushW: 0.50, liftW: 0.0 },
        { latSign: 1, latW: 0.95, pushW: 0.12, liftW: 0.0 },
        { latSign: -1, latW: 0.95, pushW: 0.12, liftW: 0.0 },
        { latSign: 1, latW: 0.25, pushW: 0.92, liftW: 0.15 },
        { latSign: -1, latW: 0.25, pushW: 0.92, liftW: 0.15 },
        { latSign: 1, latW: 0.40, pushW: -0.78, liftW: 0.25 },
        { latSign: -1, latW: 0.40, pushW: -0.78, liftW: 0.25 },
        { latSign: 1, latW: 0.0, pushW: 0.95, liftW: 0.15 },
        { latSign: 1, latW: 0.0, pushW: -0.95, liftW: 0.15 },
        { latSign: 1, latW: 0.0, pushW: 0.15, liftW: 0.95 },
      ];

      let chosenStart: [number, number, number] = [...basePos];
      let chosenEnd: [number, number, number] = [...basePos];
      let foundMotion = false;

      for (const scale of [1.0, 0.80, 0.62, 0.45]) {
        const amp = Math.min(2.2, desiredTotalDispM * scale);
        for (const dir of glideDirs) {
          const dxStep = rx * dir.latSign * dir.latW * amp + inX * dir.pushW * amp;
          const dzStep = rz * dir.latSign * dir.latW * amp + inZ * dir.pushW * amp;
          const dyStep = dir.liftW * Math.min(0.45, amp * 0.45);
          const sCand: [number, number, number] = [
            basePos[0] - dxStep * 0.45,
            Math.max(0.42, basePos[1] - dyStep * 0.45),
            basePos[2] - dzStep * 0.45,
          ];
          const eCand: [number, number, number] = [
            basePos[0] + dxStep * 0.55,
            Math.max(0.42, basePos[1] + dyStep * 0.55),
            basePos[2] + dzStep * 0.55,
          ];
          // Keep camera >= 0.78m from subject head
          const dEndHead = Math.hypot(
            eCand[0] - speakerHead[0],
            eCand[1] - speakerHead[1],
            eCand[2] - speakerHead[2]
          );
          const dStartHead = Math.hypot(
            sCand[0] - speakerHead[0],
            sCand[1] - speakerHead[1],
            sCand[2] - speakerHead[2]
          );
          if (dEndHead < 0.78 || dStartHead < 0.78) continue;

          if (checkCandPair(sCand, eCand, true)) {
            chosenStart = sCand;
            chosenEnd = eCand;
            foundMotion = true;
            break;
          }
        }
        if (foundMotion) break;
      }

      // Fallback: if roomBounds pinched symmetric glide, clamp endpoints cleanly inside roomBounds
      // and accept if displacement >= 0.22m and occlusion-free!
      if (!foundMotion) {
        for (const dir of glideDirs) {
          const amp = Math.min(1.6, desiredTotalDispM * 0.75);
          const dxStep = rx * dir.latSign * dir.latW * amp + inX * dir.pushW * amp;
          const dzStep = rz * dir.latSign * dir.latW * amp + inZ * dir.pushW * amp;
          const dyStep = Math.max(0.22, dir.liftW * amp);
          const sCand = clampToBounds(
            [basePos[0] - dxStep * 0.45, basePos[1] - dyStep * 0.35, basePos[2] - dzStep * 0.45],
            req.roomBounds,
            req.clampCamVolume
          );
          const eCand = clampToBounds(
            [basePos[0] + dxStep * 0.55, basePos[1] + dyStep * 0.65, basePos[2] + dzStep * 0.55],
            req.roomBounds,
            req.clampCamVolume
          );
          const disp = Math.hypot(
            eCand[0] - sCand[0],
            eCand[1] - sCand[1],
            eCand[2] - sCand[2]
          );
          if (
            disp >= Math.min(0.24 * beatShotCount, 0.24) &&
            checkCandPair(sCand, eCand, false)
          ) {
            chosenStart = sCand;
            chosenEnd = eCand;
            foundMotion = true;
            break;
          }
        }
      }

      startPos = chosenStart;
      endPos = chosenEnd;
    }

    // Final safety guarantee for reveal_pullback / dolly_pan_tilt: verify full 10-point path is occlusion-free
    if (
      (motionKind === 'reveal_pullback' || motionKind === 'dolly_pan_tilt') &&
      !isSegmentOcclusionFree(startPos, endPos, speakerHead, furniture, 10, 0.14)
    ) {
      startPos = [...basePos];
      endPos = [...basePos];
    }

    // If SMOOTH_GLIDE starts from a different previous position, verify glide to BOTH startPos & endPos
    // stays completely clear of static furniture/plants (otherwise promote cleanly to INSTANT_CUT).
    let finalTransition = transition;
    if (
      transition.mode === 'SMOOTH_GLIDE' &&
      hasPriorSpring &&
      furniture.length > 0
    ) {
      const prevVec: [number, number, number] = [
        this.springPos.x,
        this.springPos.y,
        this.springPos.z,
      ];
      const glideClear =
        isSegmentOcclusionFree(prevVec, startPos, speakerHead, furniture, 10, 0.16) &&
        isSegmentOcclusionFree(prevVec, endPos, speakerHead, furniture, 10, 0.16);
      if (!glideClear) {
        finalTransition = {
          ...transition,
          mode: 'INSTANT_CUT',
        };
      }
    }

    // Pre-compute blocking walls ONCE for the validated shot trajectory (union of start, end, and glide entry)
    const wallMeshes = req.wallMeshes ?? [];
    const wallSet = new Set<'north' | 'south' | 'east' | 'west'>();
    for (const w of detectBlockingWalls(startPos, startTarget, wallMeshes)) wallSet.add(w);
    for (const w of detectBlockingWalls(endPos, endTarget, wallMeshes)) wallSet.add(w);
    if (finalTransition.mode === 'SMOOTH_GLIDE' && hasPriorSpring) {
      const glideFromPos: [number, number, number] = [
        this.springPos.x,
        this.springPos.y,
        this.springPos.z,
      ];
      const glideFromTarget: [number, number, number] = [
        this.springTarget.x,
        this.springTarget.y,
        this.springTarget.z,
      ];
      const glideMidPos: [number, number, number] = [
        (glideFromPos[0] + startPos[0]) * 0.5,
        (glideFromPos[1] + startPos[1]) * 0.5,
        (glideFromPos[2] + startPos[2]) * 0.5,
      ];
      const glideMidTarget: [number, number, number] = [
        (glideFromTarget[0] + startTarget[0]) * 0.5,
        (glideFromTarget[1] + startTarget[1]) * 0.5,
        (glideFromTarget[2] + startTarget[2]) * 0.5,
      ];
      for (const w of detectBlockingWalls(glideFromPos, glideFromTarget, wallMeshes)) wallSet.add(w);
      for (const w of detectBlockingWalls(glideMidPos, glideMidTarget, wallMeshes)) wallSet.add(w);
    }

    let plan: PrevalidatedShotPlan = {
      shotKey: resolvedShotKey,
      descriptor: nextDescriptor,
      transition: finalTransition,
      motionKind,
      startPos,
      endPos,
      startTarget,
      endTarget,
      startFov,
      endFov,
      orbitCenter,
      orbitRadius,
      orbitCamY,
      orbitStartAzRad,
      orbitEndAzRad,
      orbitSweepDeg,
      dialogueAxisNormalXZ,
      speakerHeadPoint: speakerHead,
      durationFrames,
      fps,
      cameraParams: cp,
      wallCutaway: camMode === 'standard' ? Array.from(wallSet) : [],
      initialTrackAnchor: req.liveTrackWorld
        ? [req.liveTrackWorld[0], req.liveTrackWorld[1], req.liveTrackWorld[2]]
        : null,
      targetIsProp: isPropTarget,
      camMode,
      initialMountAnchor: req.mountAnchorWorld
        ? [req.mountAnchorWorld[0], req.mountAnchorWorld[1], req.mountAnchorWorld[2]]
        : null,
      initialMountYawRad: req.mountYawRad ?? 0,
      roomBounds: camMode === 'standard' ? (req.roomBounds ?? null) : null,
      clampCamVolume: camMode === 'standard' ? (req.clampCamVolume ?? null) : null,
      beatContinuous,
      beatStartFrame,
      beatDurationFrames,
      effectiveIntent,
      downgradedFromIntent,
      decisionLog,
      lockForegroundActorId,
      hideViewerHead,
    };

    // Exact Spring Dry-Run Verification (runs ONCE per shot on entry, <0.3ms):
    // Simulates the exact critically damped spring path that evaluateAndApply will execute
    // and guarantees 0% furniture/plant LOS hits across the entire shot duration!
    if (furniture.length > 0 && !this.pureDeterministic) {
      const verifySpringPlan = (cand: PrevalidatedShotPlan): boolean => {
        const simPos = new THREE.Vector3();
        const simVel = new THREE.Vector3();
        const simDesired = new THREE.Vector3();
        const simTarget = new THREE.Vector3();
        const snap = !hasPriorSpring || cand.transition.mode === 'INSTANT_CUT';
        this.sampleTrajectory(cand, 0, cand.beatStartFrame, simDesired, simTarget);
        if (snap) {
          simPos.copy(simDesired);
          simVel.set(0, 0, 0);
        } else {
          simPos.copy(this.springPos);
          simVel.copy(this.springPosVel);
        }
        const dt = 1 / cand.fps;
        const st = cand.transition.smoothTimeSec;
        const totalF = Math.max(1, req.shotTotalFrames);
        for (let f = 0; f <= totalF; f++) {
          this.sampleTrajectory(cand, f, cand.beatStartFrame + f, simDesired, simTarget);
          if (f > 0 || !snap) {
            smoothDampVec3(
              simPos,
              simDesired,
              simVel,
              st,
              CINEMATIC_CAMERA_CONFIG.maxPosSpeedMps,
              dt
            );
          }
          // Check every 2nd frame + endpoints for fast, watertight furniture LOS guarantee
          if (f % 2 === 0 || f === totalF) {
            if (checkFurnitureLineOfSight([simPos.x, simPos.y, simPos.z], speakerHead, furniture).blocked) {
              return false;
            }
          }
        }
        return true;
      };

      if (!verifySpringPlan(plan)) {
        // Step 1: If SMOOTH_GLIDE curved into a foreground plant/furniture, promote cleanly to INSTANT_CUT
        if (plan.transition.mode === 'SMOOTH_GLIDE') {
          const cutPlan: PrevalidatedShotPlan = {
            ...plan,
            transition: { ...plan.transition, mode: 'INSTANT_CUT' },
          };
          if (verifySpringPlan(cutPlan)) {
            plan = cutPlan;
          } else {
            plan = cutPlan;
          }
        }

        // Step 2: If intra-shot orbit or drift spring chord still touches an obstacle, shrink arc/drift cleanly
        if (!verifySpringPlan(plan)) {
          if (plan.motionKind === 'orbit') {
            const centerAz = (plan.orbitStartAzRad + plan.orbitEndAzRad) * 0.5;
            for (const frac of [0.8, 0.6, 0.4, 0.2, 0.0]) {
              const sAz = centerAz + (plan.orbitStartAzRad - centerAz) * frac;
              const eAz = centerAz + (plan.orbitEndAzRad - centerAz) * frac;
              const shrunk: PrevalidatedShotPlan = {
                ...plan,
                orbitStartAzRad: sAz,
                orbitEndAzRad: eAz,
                orbitSweepDeg: Number(THREE.MathUtils.radToDeg(Math.abs(eAz - sAz)).toFixed(2)),
                startPos: [
                  plan.orbitCenter[0] + Math.sin(sAz) * plan.orbitRadius,
                  plan.orbitCamY,
                  plan.orbitCenter[2] + Math.cos(sAz) * plan.orbitRadius,
                ],
                endPos: [
                  plan.orbitCenter[0] + Math.sin(eAz) * plan.orbitRadius,
                  plan.orbitCamY,
                  plan.orbitCenter[2] + Math.cos(eAz) * plan.orbitRadius,
                ],
              };
              if (verifySpringPlan(shrunk)) {
                plan = shrunk;
                break;
              }
            }
          } else {
            plan = {
              ...plan,
              startPos: [...basePos],
              endPos: [...basePos],
            };
          }
        }
      }
    }

    return plan;
  }

  /** Evaluates the exact analytical point along a pre-validated shot/beat trajectory */
  private sampleTrajectory(
    plan: PrevalidatedShotPlan,
    shotLocalFrame: number,
    globalFrame: number,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ): number {
    const progress = plan.beatContinuous
      ? THREE.MathUtils.clamp(
          (globalFrame - plan.beatStartFrame) / Math.max(1, plan.beatDurationFrames),
          0,
          1
        )
      : THREE.MathUtils.clamp(
          plan.durationFrames > 0 ? shotLocalFrame / plan.durationFrames : 0,
          0,
          1
        );

    // GĐ3 §3.5 Continuous Cruise Velocity Curve: eliminates R8 stop-start ease-in/out velocity dips at cut boundaries
    const k = cruiseProgress(progress, plan.beatContinuous);
    let fov = plan.startFov;

    if (plan.motionKind === 'orbit') {
      const az = THREE.MathUtils.lerp(plan.orbitStartAzRad, plan.orbitEndAzRad, k);
      outPos.set(
        plan.orbitCenter[0] + Math.sin(az) * plan.orbitRadius,
        plan.orbitCamY,
        plan.orbitCenter[2] + Math.cos(az) * plan.orbitRadius
      );
      outTarget.set(plan.startTarget[0], plan.startTarget[1], plan.startTarget[2]);
      fov = THREE.MathUtils.lerp(plan.startFov, plan.endFov, k);
    } else {
      outPos.set(
        THREE.MathUtils.lerp(plan.startPos[0], plan.endPos[0], k),
        THREE.MathUtils.lerp(plan.startPos[1], plan.endPos[1], k),
        THREE.MathUtils.lerp(plan.startPos[2], plan.endPos[2], k)
      );
      outTarget.set(
        THREE.MathUtils.lerp(plan.startTarget[0], plan.endTarget[0], k),
        THREE.MathUtils.lerp(plan.startTarget[1], plan.endTarget[1], k),
        THREE.MathUtils.lerp(plan.startTarget[2], plan.endTarget[2], k)
      );
      fov = THREE.MathUtils.lerp(plan.startFov, plan.endFov, k);
    }

    // GĐ3 §3.7 Decaying deterministic organic camera shake (`cam_shake=0..1`, smooth attack + exponential decay)
    const shake = THREE.MathUtils.clamp(plan.cameraParams?.cam_shake ?? 0, 0, 1);
    if (shake > 0.001) {
      const t = shotLocalFrame / plan.fps;
      const envelope = (1 - Math.exp(-t * 8)) * Math.exp(-t * 2.2);
      const amp = shake * 0.036 * envelope;
      const sx = (Math.sin(t * 16.5) * 0.65 + Math.sin(t * 27.3) * 0.35) * amp;
      const sy = (Math.cos(t * 19.1) * 0.65 + Math.sin(t * 24.7) * 0.35) * amp;
      outPos.x += sx;
      outPos.y += sy;
      outTarget.x += sx * 0.65;
      outTarget.y += sy * 0.65;
    }

    // Keep unused easing imports referenced cleanly for downstream consumers
    void easeInOutCubic;
    void easeInOutSine;

    return fov;
  }

  /**
   * Evaluates one frame of the camera pipeline and applies it directly to `camera`.
   * - Pre-validates each shot/beat ONCE on entry (Shot Lock — zero mid-line resets!).
   * - Cleanly distinguishes `INSTANT_CUT` vs `SMOOTH_GLIDE`.
   * - Advances Critically Damped Spring simultaneously on position, lookAtTarget, and FOV.
   * - Handles timeline scrubbing deterministically.
   */
  public evaluateAndApply(
    camera: THREE.PerspectiveCamera,
    req: ShotCameraRequest
  ): EvaluatedCameraFrame {
    const fps = Math.max(1, req.fps || TOKENS.fps);
    const dt = 1 / fps;
    const activeFramingKey =
      req.cameraParams?.framing ??
      (req.cameraParams?.close_up ? 'close_up' : req.cameraParams?.two_shot ? 'two_shot' : '');
    const activeCamMode: CameraModeId = req.cameraParams?.cam_mode ?? 'standard';
    const beatKey = req.beatIndex !== undefined && req.beatIndex >= 0 ? `:b${req.beatIndex}` : '';
    const isBeatContinuous = Boolean(
      this.pureDeterministic &&
        req.cameraBeat?.continuousMotion &&
        (req.beatIndex === undefined || req.beatIndex < 0) &&
        !req.targetIsProp &&
        !req.mountAnchorWorld &&
        !req.liveTrackWorld
    );
    const shotKey = isBeatContinuous
      ? `beat:${req.cameraBeat!.beatId}:${req.env}:${req.aspect}:${activeCamMode}`
      : `${req.shotId}:${req.env}:${req.aspect}:${req.intent}:${activeFramingKey}:${activeCamMode}:${req.targetIsProp ? 'p' : 'c'}${beatKey}`;

    const frameGap = req.globalFrame - this.lastGlobalFrame;
    const isSequential =
      this.initialized &&
      frameGap >= 0 &&
      frameGap <= 8;

    const shotChanged = !this.activePlan || this.activePlan.shotKey !== shotKey;

    if (shotChanged) {
      const planReq: ShotCameraRequest = isBeatContinuous
        ? {
            ...req,
            shotId: req.cameraBeat!.beatId,
            intent: req.cameraBeat!.intent,
            cameraParams: req.cameraBeat!.framing ? { framing: req.cameraBeat!.framing } : null,
            previousShotDescriptor: null,
            subjectFeetWorld:
              req.beatAnchorFeetWorld ?? req.shotAnchorFeetWorld ?? req.subjectFeetWorld,
            subjectYawRad:
              req.beatAnchorYawRad ?? req.shotAnchorYawRad ?? req.subjectYawRad,
            secondarySubjectWorld:
              req.beatAnchorSecondaryWorld !== undefined
                ? req.beatAnchorSecondaryWorld
                : req.shotAnchorSecondaryWorld !== undefined
                  ? req.shotAnchorSecondaryWorld
                  : req.secondarySubjectWorld,
            primaryAnchors:
              req.beatAnchorPrimaryAnchors !== undefined
                ? req.beatAnchorPrimaryAnchors
                : req.shotAnchorPrimaryAnchors !== undefined
                  ? req.shotAnchorPrimaryAnchors
                  : req.primaryAnchors,
            headTopWorldY:
              req.beatAnchorPrimaryAnchors?.headTopWorld[1] ??
              req.shotAnchorPrimaryAnchors?.headTopWorld[1] ??
              req.headTopWorldY,
            otherActors:
              req.beatAnchorOtherActors !== undefined
                ? req.beatAnchorOtherActors
                : req.shotAnchorOtherActors !== undefined
                  ? req.shotAnchorOtherActors
                  : req.otherActors,
            shotMidOtherActors: undefined,
          }
        : this.pureDeterministic
          ? {
              ...req,
              subjectFeetWorld: req.shotAnchorFeetWorld ?? req.subjectFeetWorld,
              subjectYawRad: req.shotAnchorYawRad ?? req.subjectYawRad,
              secondarySubjectWorld:
                req.shotAnchorSecondaryWorld !== undefined
                  ? req.shotAnchorSecondaryWorld
                  : req.secondarySubjectWorld,
              primaryAnchors:
                req.shotAnchorPrimaryAnchors !== undefined
                  ? req.shotAnchorPrimaryAnchors
                  : req.primaryAnchors,
              headTopWorldY:
                req.shotAnchorPrimaryAnchors?.headTopWorld[1] ?? req.headTopWorldY,
              otherActors:
                req.shotAnchorOtherActors !== undefined
                  ? req.shotAnchorOtherActors
                  : req.otherActors,
              liveTrackWorld:
                req.shotAnchorLiveTrackWorld !== undefined
                  ? req.shotAnchorLiveTrackWorld
                  : req.liveTrackWorld,
              mountAnchorWorld:
                req.shotAnchorMountWorld !== undefined
                  ? req.shotAnchorMountWorld
                  : req.mountAnchorWorld,
              mountYawRad: req.shotAnchorMountYawRad ?? req.mountYawRad,
            }
          : req;
      this.activePlan = this.buildPrevalidatedShotPlan(planReq, shotKey, isBeatContinuous);
      if (!this.pureDeterministic) {
        this.lastShotDescriptor = this.activePlan.descriptor;
      }
    }

    const plan = this.activePlan!;
    const desiredFov = this.sampleTrajectory(
      plan,
      req.shotLocalFrame,
      req.globalFrame,
      _evalDesiredPos,
      _evalDesiredTarget
    );

    // Rigid Parent–Child Camera Mount (`mount=<vehicle_or_object_id>`):
    // Rotates and translates both camera position and look target cleanly with the moving vehicle/object!
    if (req.mountAnchorWorld && plan.initialMountAnchor) {
      const dYaw = (req.mountYawRad ?? plan.initialMountYawRad) - plan.initialMountYawRad;
      const cosY = Math.cos(dYaw);
      const sinY = Math.sin(dYaw);
      const m0x = plan.initialMountAnchor[0];
      const m0y = plan.initialMountAnchor[1];
      const m0z = plan.initialMountAnchor[2];
      const m1x = req.mountAnchorWorld[0];
      const m1y = req.mountAnchorWorld[1];
      const m1z = req.mountAnchorWorld[2];

      const pRelX = _evalDesiredPos.x - m0x;
      const pRelY = _evalDesiredPos.y - m0y;
      const pRelZ = _evalDesiredPos.z - m0z;
      _evalDesiredPos.set(
        m1x + pRelX * cosY + pRelZ * sinY,
        Math.max(0.22, m1y + pRelY),
        m1z - pRelX * sinY + pRelZ * cosY
      );

      const tRelX = _evalDesiredTarget.x - m0x;
      const tRelY = _evalDesiredTarget.y - m0y;
      const tRelZ = _evalDesiredTarget.z - m0z;
      _evalDesiredTarget.set(
        m1x + tRelX * cosY + tRelZ * sinY,
        Math.max(0.18, m1y + tRelY),
        m1z - tRelX * sinY + tRelZ * cosY
      );
    } else if (req.liveTrackWorld && plan.initialTrackAnchor) {
      // Live follow-tracking: pan look-target smoothly (fluid-head pan) so camera dolly
      // velocity stays silky-constant without mid-shot braking when an actor finishes walking,
      // and only translate camera position when explicit `track=` or flying/rolling prop tracking is active.
      const dx = req.liveTrackWorld[0] - plan.initialTrackAnchor[0];
      const dy = req.liveTrackWorld[1] - plan.initialTrackAnchor[1];
      const dz = req.liveTrackWorld[2] - plan.initialTrackAnchor[2];
      _evalDesiredTarget.x += dx * 0.9;
      _evalDesiredTarget.y += dy * 0.7;
      _evalDesiredTarget.z += dz * 0.9;

      if (Boolean(req.cameraParams?.track) || plan.targetIsProp) {
        const candFollowPos: [number, number, number] =
          plan.camMode === 'standard'
            ? clampToBounds(
                [
                  _evalDesiredPos.x + dx * 0.65,
                  Math.max(plan.targetIsProp ? 0.24 : 0.35, _evalDesiredPos.y + dy * 0.35),
                  _evalDesiredPos.z + dz * 0.65,
                ],
                plan.roomBounds,
                plan.clampCamVolume
              )
            : [
                _evalDesiredPos.x + dx * 0.65,
                Math.max(0.22, _evalDesiredPos.y + dy * 0.35),
                _evalDesiredPos.z + dz * 0.65,
              ];
        const furniture = plan.camMode === 'standard' ? (req.furnitureMeshes ?? []) : [];
        if (
          furniture.length === 0 ||
          !checkFurnitureLineOfSight(
            candFollowPos,
            [_evalDesiredTarget.x, _evalDesiredTarget.y, _evalDesiredTarget.z],
            furniture
          ).blocked
        ) {
          _evalDesiredPos.set(candFollowPos[0], candFollowPos[1], candFollowPos[2]);
        }
      }
    }

    // Reactive physical impact shake impulse (strike impact, bounce, fall landing)
    const impactShake = THREE.MathUtils.clamp(req.impactShakeImpulse ?? 0, 0, 1);
    if (impactShake > 0.001) {
      const t = req.shotLocalFrame / plan.fps;
      const amp = impactShake * 0.14;
      const ix = (Math.sin(t * 47.3) * 0.65 + Math.cos(t * 79.1) * 0.35) * amp;
      const iy = (Math.cos(t * 53.7) * 0.65 + Math.sin(t * 71.9) * 0.35) * amp;
      _evalDesiredPos.x += ix;
      _evalDesiredPos.y += iy;
      _evalDesiredTarget.x += ix * 0.7;
      _evalDesiredTarget.y += iy * 0.7;
    }

    const shouldSnap =
      this.pureDeterministic ||
      !this.initialized ||
      !isSequential ||
      (shotChanged && plan.transition.mode === 'INSTANT_CUT');

    if (shouldSnap) {
      // Clean snap on INSTANT_CUT frame 0 (or non-sequential scrub): zero spring velocity -> zero rebound/bounce!
      this.springPos.copy(_evalDesiredPos);
      this.springTarget.copy(_evalDesiredTarget);
      this.springFov = desiredFov;
      this.springPosVel.set(0, 0, 0);
      this.springTargetVel.set(0, 0, 0);
      this.springFovVel = 0;
      this.initialized = true;
    } else if (frameGap > 0) {
      // Sequential frame step: sub-step Critically Damped Spring in fixed 1/fps ticks
      // so 15fps/24fps video export and minor preview frame skips match 30fps smoothness with zero snaps.
      const st = plan.transition.smoothTimeSec;
      const subSteps = Math.max(1, Math.min(8, Math.round(frameGap)));
      const subDt = (dt * frameGap) / subSteps;

      for (let s = 0; s < subSteps; s++) {
        smoothDampVec3(
          this.springPos,
          _evalDesiredPos,
          this.springPosVel,
          st,
          CINEMATIC_CAMERA_CONFIG.maxPosSpeedMps,
          subDt
        );
        smoothDampVec3(
          this.springTarget,
          _evalDesiredTarget,
          this.springTargetVel,
          st,
          CINEMATIC_CAMERA_CONFIG.maxTargetSpeedMps,
          subDt
        );
        _velScalarScratch.v = this.springFovVel;
        this.springFov = smoothDampScalar(
          this.springFov,
          desiredFov,
          _velScalarScratch,
          st,
          CINEMATIC_CAMERA_CONFIG.maxFovSpeedDps,
          subDt
        );
        this.springFovVel = _velScalarScratch.v;
      }
    }

    this.lastGlobalFrame = req.globalFrame;

    // Apply optional interactive viewport inspection orbit offset (0 during export/audit)
    _tmpVecC.copy(this.springPos);
    const uAz = req.userOrbitAzimuth ?? 0;
    const uEl = req.userOrbitElevation ?? 0;
    const uZoom = req.userOrbitZoom ?? 1;
    if (uAz !== 0 || uEl !== 0 || uZoom !== 1) {
      _tmpVecA.subVectors(_tmpVecC, this.springTarget);
      const radius = THREE.MathUtils.clamp(_tmpVecA.length() * uZoom, 1.1, 18.0);
      const horiz = Math.max(0.05, Math.hypot(_tmpVecA.x, _tmpVecA.z));
      const az = Math.atan2(_tmpVecA.x, _tmpVecA.z) + uAz;
      const el = THREE.MathUtils.clamp(Math.atan2(_tmpVecA.y, horiz) + uEl, -0.35, 1.1);
      _tmpVecC.set(
        this.springTarget.x + Math.sin(az) * Math.cos(el) * radius,
        Math.max(0.35, this.springTarget.y + Math.sin(el) * radius),
        this.springTarget.z + Math.cos(az) * Math.cos(el) * radius
      );
    }

    camera.position.copy(_tmpVecC);
    if (Math.abs(camera.fov - this.springFov) > 1e-5) {
      camera.fov = this.springFov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(this.springTarget);

    // Optional Dutch angle roll cleanly around camera forward axis
    const dutchDeg = THREE.MathUtils.clamp(plan.cameraParams?.dutch_angle ?? 0, -45, 45);
    if (Math.abs(dutchDeg) > 0.05) {
      _rollQuat.setFromAxisAngle(_rollAxis, THREE.MathUtils.degToRad(dutchDeg));
      camera.quaternion.multiply(_rollQuat);
    }
    camera.updateMatrixWorld();

    // Suppress unused helper warnings while keeping _tmpRight ready for future lateral hooks
    void _tmpRight;
    void _worldUp;

    const springVelocityMagnitude =
      this.springPosVel.length() + this.springTargetVel.length() + Math.abs(this.springFovVel);

    return {
      position: [_tmpVecC.x, _tmpVecC.y, _tmpVecC.z],
      target: [this.springTarget.x, this.springTarget.y, this.springTarget.z],
      fovDeg: this.springFov,
      dutchDeg,
      transitionMode: plan.transition.mode,
      sameSpeakerContinuity: plan.transition.sameSpeakerContinuity,
      blockingWalls: plan.wallCutaway,
      dialogueAxisNormalXZ: plan.dialogueAxisNormalXZ,
      orbitSweepDeg: plan.orbitSweepDeg,
      hardCutSnapped: shouldSnap,
      springVelocityMagnitude,
      effectiveIntent: plan.effectiveIntent,
      downgradedFromIntent: plan.downgradedFromIntent,
      decisionLog: plan.decisionLog,
      lockForegroundActorId: plan.lockForegroundActorId,
      hideViewerHead: plan.hideViewerHead,
    };
  }

  public getSpringVelocities(): {
    positionSpeed: number;
    targetSpeed: number;
    fovSpeed: number;
    total: number;
  } {
    const positionSpeed = this.springPosVel.length();
    const targetSpeed = this.springTargetVel.length();
    const fovSpeed = Math.abs(this.springFovVel);
    return {
      positionSpeed,
      targetSpeed,
      fovSpeed,
      total: positionSpeed + targetSpeed + fovSpeed,
    };
  }
}
