/**
 * GĐ3 — CINEMATIC CAMERA DIRECTOR
 *
 * Pure, deterministic camera planning & visibility-law engine implementing:
 *  - §3.1 Beat-level planning (grouping consecutive same-idea/same-speaker shots into continuous beats)
 *  - §3.2 Face & back visibility laws (<= 60° face angle, actor capsule clearance, 5-ray furniture LOS, 0% actor face occlusion)
 *  - §3.3 OTS eligibility & explicit logged downgrade (default OFF on 9:16 & wide/round body types, strict 16:9 preconditions)
 *  - §3.4 Posture-aware anatomical body anchors (standing, seated, lying/sleeping with 3/4 head-side elevated vantage)
 *  - §3.5 Continuous velocity cruise curve (eliminating R8 stop-start cadence while preserving 100% pure determinism)
 *  - §3.6 Anchor-driven distinct shot framing metrics for all 8 ShotFramings across 9:16 & 16:9
 */

import * as THREE from 'three';
import type { Shot, ShotFraming } from '../schemas/index';
import type { AspectMode, CameraIntent } from '../tokens/tokens';
import type { CameraRoomBounds } from '../engine/CameraRig3D';
import { projectSphereScreenBox2D, boxesOverlap2D } from '../engine/CameraRig3D';

const _cdRaycaster = new THREE.Raycaster();
const _cdOrigin = new THREE.Vector3();
const _cdTarget = new THREE.Vector3();
const _cdDir = new THREE.Vector3();

function checkFurnitureRayBlocked(
  cameraPos: readonly [number, number, number],
  subjectPoint: readonly [number, number, number],
  furnitureMeshes: readonly THREE.Mesh[],
  subjectMarginM = 0.16
): boolean {
  if (furnitureMeshes.length === 0) return false;
  _cdOrigin.set(cameraPos[0], cameraPos[1], cameraPos[2]);
  _cdTarget.set(subjectPoint[0], subjectPoint[1], subjectPoint[2]);
  _cdDir.subVectors(_cdTarget, _cdOrigin);
  const fullDist = _cdDir.length();
  const maxDist = fullDist - subjectMarginM;
  if (maxDist <= 0.08) return false;
  _cdDir.multiplyScalar(1 / fullDist);
  _cdRaycaster.set(_cdOrigin, _cdDir);
  _cdRaycaster.near = 0.005;
  _cdRaycaster.far = maxDist;
  return _cdRaycaster.intersectObjects(furnitureMeshes as THREE.Mesh[], false).length > 0;
}

export type Vec3 = readonly [number, number, number];

export type CameraMotivation =
  | 'establish'
  | 'dialogue'
  | 'action'
  | 'reaction'
  | 'reveal'
  | 'follow'
  | 'emphasis'
  | 'insert';

export type ActorPostureClass = 'standing' | 'seated' | 'lying';

export interface CameraDecisionLogEntry {
  readonly code: string;
  readonly severity: 'info' | 'warn';
  readonly shotId?: string;
  readonly from: string;
  readonly to: string;
  readonly reason: string;
}

export interface CameraActorCapsule {
  readonly id: string;
  readonly feetWorld: Vec3;
  readonly headWorld: Vec3;
  readonly chestWorld: Vec3;
  readonly headRadiusM: number;
  readonly bodyRadiusM: number;
  readonly yawRad: number;
  readonly posture: ActorPostureClass;
  readonly bodyType?: string | null;
  readonly isMoving?: boolean;
  readonly isPartner?: boolean;
}

export interface ActorBodyAnchors {
  readonly posture: ActorPostureClass;
  readonly lieMode: 'supine' | 'prone' | 'side';
  readonly feetWorld: Vec3;
  readonly hipWorld: Vec3;
  readonly chestWorld: Vec3;
  readonly chinWorld: Vec3;
  readonly eyeWorld: Vec3;
  readonly headCenterWorld: Vec3;
  readonly headTopWorld: Vec3;
  /** Unit vector pointing in the direction the actor's face is looking */
  readonly faceForwardDir: Vec3;
  /** Unit vector pointing along the actor's body axis from feet toward head (XZ for lying, +Y for standing/seated) */
  readonly bodyUpAxis: Vec3;
  /** Vertical extent of the actor in current posture (meters) */
  readonly verticalHeightM: number;
  /** Overall body length along principal axis (meters, e.g. full lying length ~1.45m) */
  readonly bodyLengthM: number;
  readonly headRadiusM: number;
  readonly bodyRadiusM: number;
}

export interface CompiledCameraBeat {
  readonly beatId: string;
  readonly env: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly shotIds: readonly string[];
  readonly shotIndices: readonly number[];
  readonly speaker: string;
  readonly motivation: CameraMotivation;
  readonly intent: CameraIntent;
  readonly framing?: ShotFraming;
  /** True when >= 2 shots share this beat so camera motion runs continuously across internal boundaries */
  readonly continuousMotion: boolean;
  readonly anchorShotIndex: number;
}

export interface OtsEligibilityInput {
  readonly shotId?: string;
  readonly aspect: AspectMode;
  readonly primaryAnchors: ActorBodyAnchors;
  readonly partnerCapsule: CameraActorCapsule | null;
  readonly primaryIsMoving?: boolean;
  readonly roomBounds?: CameraRoomBounds | null;
  /** Allow explicit opt-in override on 9:16 ONLY if all geometric thresholds also pass (default: false) */
  readonly allowPortraitOtsOverride?: boolean;
}

export interface OtsEligibilityResult {
  readonly allowed: boolean;
  readonly downgradeLog: CameraDecisionLogEntry | null;
  readonly fallbackIntent: CameraIntent;
  readonly fallbackFraming: ShotFraming;
}

const WIDE_OR_ROUND_BODY_RE =
  /chubby|heavy|wide|stocky|round|potbelly|muscular|broad|plump|stout|bulky|fat|belly|obese|barrel/i;

export function isWideOrRoundBodyType(bodyType?: string | null): boolean {
  if (!bodyType) return false;
  return WIDE_OR_ROUND_BODY_RE.test(bodyType);
}

/**
 * Maps a Shot to its dramatic camera motivation per §3.1.
 */
export function inferCameraMotivation(shot: Shot, isSceneStart: boolean): CameraMotivation {
  if (shot.camera_intent === 'establishing_wide' || isSceneStart) return 'establish';
  if (shot.camera_intent === 'insert' || shot.camera_params?.cam_mode === 'macro') return 'insert';
  if (shot.camera_intent === 'reveal_pullback') return 'reveal';
  if (shot.camera_intent === 'reaction') {
    return shot.mood === 'surprised' || shot.mood === 'intense' || shot.mood === 'dramatic'
      ? 'emphasis'
      : 'reaction';
  }
  const hasMoveAct = Boolean(
    shot.action === 'walk' ||
      shot.action === 'run' ||
      shot.act?.some((s) => s.verb === 'walk_to' || s.verb === 'run_to' || s.verb === 'drive')
  );
  if (hasMoveAct || Boolean(shot.camera_params?.track || shot.camera_params?.mount)) {
    return 'follow';
  }
  if ((shot.act?.length ?? 0) > 0) return 'action';
  if (shot.partner) return 'dialogue';
  if (shot.camera_intent === 'low_angle' || shot.camera_intent === 'orbit') return 'emphasis';
  return 'dialogue';
}

function getFramingContrastTier(shot: Shot): 'tight' | 'mid' | 'wide' {
  const f =
    shot.camera_params?.framing ??
    (shot.camera_params?.close_up ? 'close_up' : shot.camera_params?.two_shot ? 'two_shot' : undefined);
  if (f === 'extreme_close_up' || f === 'close_up') return 'tight';
  if (f === 'wide_shot' || f === 'group_shot' || f === 'full_body') return 'wide';
  if (shot.camera_intent === 'establishing_wide' || shot.camera_intent === 'reveal_pullback') return 'wide';
  if (shot.camera_intent === 'reaction' || shot.camera_intent === 'insert') return 'tight';
  return 'mid';
}

/**
 * §3.1 Beat-level compiler:
 * Groups consecutive same-scene, same-speaker, compatible shots into continuous Camera Beats
 * so consecutive lines of the same idea NEVER reset camera pose or drop velocity to 0 at line boundaries.
 */
export function compileCameraBeats(
  shots: readonly { index: number; shot: Shot; startFrame: number; endFrame: number }[],
  fps: number
): {
  readonly beats: readonly CompiledCameraBeat[];
  readonly beatByShotIndex: ReadonlyMap<number, CompiledCameraBeat>;
} {
  const beats: CompiledCameraBeat[] = [];
  const beatByShotIndex = new Map<number, CompiledCameraBeat>();
  if (shots.length === 0) return { beats, beatByShotIndex };

  const maxBeatFrames = Math.round(14 * Math.max(1, fps));
  let curGroup: { index: number; shot: Shot; startFrame: number; endFrame: number }[] = [];

  const canMergeIntoBeat = (
    first: { index: number; shot: Shot; startFrame: number; endFrame: number },
    prev: { index: number; shot: Shot; startFrame: number; endFrame: number },
    next: { index: number; shot: Shot; startFrame: number; endFrame: number }
  ): boolean => {
    if (next.shot.env !== prev.shot.env) return false;
    if (next.shot.speaker !== prev.shot.speaker) return false;
    if (next.endFrame - first.startFrame > maxBeatFrames) return false;

    const prevMode = prev.shot.camera_params?.cam_mode ?? 'standard';
    const nextMode = next.shot.camera_params?.cam_mode ?? 'standard';
    if (prevMode !== nextMode) return false;

    // Explicit dramatic/angle changes start a fresh beat (clean cut)
    if (next.shot.camera_params?.cam_target !== prev.shot.camera_params?.cam_target) return false;
    if (next.shot.camera_params?.mount !== prev.shot.camera_params?.mount) return false;
    if ((next.shot.camera_params?.beats?.length ?? 0) > 0 || (prev.shot.camera_params?.beats?.length ?? 0) > 0) {
      return false;
    }
    if (next.shot.transition && next.shot.transition !== 'cut') return false;

    // Strong framing or angle contrast deserves a fresh beat (clean cut)
    const prevTier = getFramingContrastTier(prev.shot);
    const nextTier = getFramingContrastTier(next.shot);
    if ((prevTier === 'tight' && nextTier === 'wide') || (prevTier === 'wide' && nextTier === 'tight')) {
      return false;
    }
    if (
      (prev.shot.camera_intent === 'high_angle' && next.shot.camera_intent === 'low_angle') ||
      (prev.shot.camera_intent === 'low_angle' && next.shot.camera_intent === 'high_angle')
    ) {
      return false;
    }
    if (
      next.shot.camera_intent === 'orbit' ||
      prev.shot.camera_intent === 'orbit' ||
      next.shot.camera_intent === 'reveal_pullback' ||
      prev.shot.camera_intent === 'reveal_pullback' ||
      next.shot.camera_intent === 'insert' ||
      prev.shot.camera_intent === 'insert'
    ) {
      return false;
    }
    if (
      next.shot.camera_params?.dolly ||
      next.shot.camera_params?.pan ||
      next.shot.camera_params?.tilt
    ) {
      return false;
    }
    // If partner presence changed dramatically (solo -> pair or pair -> solo), cut to new setup
    if (Boolean(next.shot.partner) !== Boolean(prev.shot.partner)) return false;

    // Locomotion or major posture transitions change staging position/height -> fresh camera beat
    const hasStagingShift = (s: Shot): boolean =>
      s.action === 'walk' ||
      s.action === 'run' ||
      s.action === 'sit' ||
      s.action === 'lie_down' ||
      Boolean(
        s.act?.some(
          (st) =>
            st.verb === 'walk_to' ||
            st.verb === 'run_to' ||
            st.verb === 'drive' ||
            st.verb === 'dismount' ||
            st.verb === 'sit' ||
            st.verb === 'stand_up' ||
            st.verb === 'lie_down' ||
            st.verb === 'lie_on' ||
            st.verb === 'sleep'
        )
      );
    if (hasStagingShift(prev.shot) || hasStagingShift(next.shot)) return false;

    return true;
  };

  const flushBeat = () => {
    if (curGroup.length === 0) return;
    const first = curGroup[0]!;
    const last = curGroup[curGroup.length - 1]!;
    const prevBeat = beats.length > 0 ? beats[beats.length - 1]! : null;
    const isSceneStart = !prevBeat || prevBeat.env !== first.shot.env;
    const beat: CompiledCameraBeat = {
      beatId: `B${String(beats.length + 1).padStart(3, '0')}`,
      env: first.shot.env,
      startFrame: first.startFrame,
      endFrame: last.endFrame,
      shotIds: curGroup.map((e) => e.shot.shot_id),
      shotIndices: curGroup.map((e) => e.index),
      speaker: first.shot.speaker,
      motivation: inferCameraMotivation(first.shot, isSceneStart),
      intent: first.shot.camera_intent,
      framing:
        first.shot.camera_params?.framing ??
        (first.shot.camera_params?.close_up
          ? 'close_up'
          : first.shot.camera_params?.two_shot
            ? 'two_shot'
            : undefined),
      continuousMotion: curGroup.length >= 2,
      anchorShotIndex: first.index,
    };
    beats.push(beat);
    for (const e of curGroup) {
      beatByShotIndex.set(e.index, beat);
    }
    curGroup = [];
  };

  for (let i = 0; i < shots.length; i++) {
    const entry = shots[i]!;
    if (curGroup.length === 0) {
      curGroup.push(entry);
    } else if (canMergeIntoBeat(curGroup[0]!, curGroup[curGroup.length - 1]!, entry)) {
      curGroup.push(entry);
    } else {
      flushBeat();
      curGroup.push(entry);
    }
  }
  flushBeat();

  return { beats, beatByShotIndex };
}

/**
 * §3.5 Continuous Cruise Velocity Curve:
 * Unlike per-shot `easeInOutSine` / `easeInOutCubic` (which drops velocity to 0 at every cut boundary,
 * causing R8 stop-start cadence), `cruiseProgress` maintains >= 78% of mid-shot velocity at entry and
 * exit boundaries while staying C∞ smooth and 100% pure deterministic f(u).
 */
export function cruiseProgress(u: number, linearPure = false): number {
  const clamped = THREE.MathUtils.clamp(u, 0, 1);
  if (linearPure) return clamped;
  const sine = (1 - Math.cos(Math.PI * clamped)) * 0.5;
  return 0.84 * clamped + 0.16 * sine;
}

/**
 * §3.4 Posture-Aware Anatomical Body Anchor Solver:
 * Computes true world coordinates of feet, hips, chest, chin, eyes, headCenter, headTop,
 * and faceForwardDir for standing, seated, and lying (supine/prone/side) postures using
 * real character height and head radius (NEVER fixed standing height!).
 */
export function computeActorBodyAnchors(params: {
  readonly feetWorld: Vec3;
  readonly yawRad: number;
  readonly standingHeightM: number;
  readonly headRadiusM: number;
  readonly sitBlend?: number;
  readonly lieBlend?: number;
  readonly lieMode?: 'supine' | 'prone' | 'side';
  readonly seatSurfaceY?: number | null;
  readonly bedSurfaceY?: number | null;
  readonly measuredHeadCenterWorld?: Vec3 | null;
  readonly measuredHeadTopWorldY?: number | null;
}): ActorBodyAnchors {
  const [fx, fy, fz] = params.feetWorld;
  const H = Math.max(0.85, params.standingHeightM);
  const headR = Math.max(0.14, params.headRadiusM);
  const bodyR = Math.max(0.22, headR * 0.92);
  const sitBlend = THREE.MathUtils.clamp(params.sitBlend ?? 0, 0, 1);
  const lieBlend = THREE.MathUtils.clamp(params.lieBlend ?? 0, 0, 1);
  const lieMode = params.lieMode ?? 'supine';
  const posture: ActorPostureClass =
    lieBlend >= 0.45 ? 'lying' : sitBlend >= 0.45 ? 'seated' : 'standing';

  const sinY = Math.sin(params.yawRad);
  const cosY = Math.cos(params.yawRad);

  if (posture === 'lying') {
    // In Actor3DRig, supine rotates pelvisGroup around local +X by -Math.PI*0.48 and centers the body
    // over the mattress center (+0.62 native Z offset), placing the head ~0.35*H from bed center
    // toward the headboard and feet ~0.38*H toward the footboard.
    const headDirSign = lieMode === 'prone' ? 1 : -1;
    const mattressY =
      typeof params.bedSurfaceY === 'number' && Number.isFinite(params.bedSurfaceY)
        ? params.bedSurfaceY
        : fy + 0.48;
    const centerToHead = Math.max(0.45, H * 0.35);
    const centerToFeet = Math.max(0.45, H * 0.38);

    const headCenterX = params.measuredHeadCenterWorld
      ? params.measuredHeadCenterWorld[0]
      : fx + sinY * headDirSign * centerToHead;
    const headCenterY = params.measuredHeadCenterWorld
      ? params.measuredHeadCenterWorld[1]
      : mattressY + headR * 0.45;
    const headCenterZ = params.measuredHeadCenterWorld
      ? params.measuredHeadCenterWorld[2]
      : fz + cosY * headDirSign * centerToHead;

    const headTopY =
      params.measuredHeadTopWorldY !== undefined && params.measuredHeadTopWorldY !== null
        ? Math.max(headCenterY + headR * 0.7, params.measuredHeadTopWorldY)
        : headCenterY + headR * 1.02;

    const feetPos: Vec3 = [
      fx - sinY * headDirSign * centerToFeet,
      mattressY + 0.08,
      fz - cosY * headDirSign * centerToFeet,
    ];
    const hipPos: Vec3 = [fx, mattressY + 0.12, fz];
    const chestPos: Vec3 = [
      (fx + headCenterX) * 0.5,
      mattressY + 0.16,
      (fz + headCenterZ) * 0.5,
    ];
    const chinPos: Vec3 = [
      headCenterX - sinY * headDirSign * headR * 0.85,
      headCenterY,
      headCenterZ - cosY * headDirSign * headR * 0.85,
    ];
    const eyePos: Vec3 = [headCenterX, headCenterY + headR * 0.35, headCenterZ];

    // Supine face looks predominantly upward + slightly toward feet-horizon; side looks laterally
    const faceForwardDir: Vec3 =
      lieMode === 'side'
        ? [cosY * 0.85, 0.52, -sinY * 0.85]
        : lieMode === 'prone'
          ? [sinY * 0.72, 0.69, cosY * 0.72]
          : [0, 0.94, 0.34]; // normalized-ish upward+horizon for supine face visibility

    const fLen = Math.hypot(faceForwardDir[0], faceForwardDir[1], faceForwardDir[2]) || 1;
    return {
      posture: 'lying',
      lieMode,
      feetWorld: feetPos,
      hipWorld: hipPos,
      chestWorld: chestPos,
      chinWorld: chinPos,
      eyeWorld: eyePos,
      headCenterWorld: [headCenterX, headCenterY, headCenterZ],
      headTopWorld: [headCenterX, headTopY, headCenterZ],
      faceForwardDir: [
        faceForwardDir[0] / fLen,
        faceForwardDir[1] / fLen,
        faceForwardDir[2] / fLen,
      ],
      bodyUpAxis: [sinY * headDirSign, 0, cosY * headDirSign],
      verticalHeightM: Math.max(0.42, headTopY - mattressY),
      bodyLengthM: Math.max(1.15, H * 0.96),
      headRadiusM: headR,
      bodyRadiusM: bodyR,
    };
  }

  // Standing or Seated
  // Standing height breakdown for chibi/capsule-noodle Actor3DRig:
  //   pelvis ~ 0.30*H..0.38*H, chest ~ 0.54*H, chin ~ H - 2.05*headR, eyes ~ H - 1.05*headR, headTop = H
  const seatDrop =
    posture === 'seated'
      ? typeof params.seatSurfaceY === 'number' && Number.isFinite(params.seatSurfaceY)
        ? Math.max(0.12, Math.min(H * 0.34, H * 0.36 - (params.seatSurfaceY - fy) * 0.45))
        : H * 0.23
      : 0;
  const effectiveH = Math.max(0.72, H - seatDrop);

  const headTopY =
    params.measuredHeadTopWorldY !== undefined && params.measuredHeadTopWorldY !== null
      ? Math.max(fy + 0.65, params.measuredHeadTopWorldY)
      : fy + effectiveH;

  const headCenterX = params.measuredHeadCenterWorld ? params.measuredHeadCenterWorld[0] : fx;
  const headCenterY = params.measuredHeadCenterWorld
    ? params.measuredHeadCenterWorld[1]
    : headTopY - headR * 1.0;
  const headCenterZ = params.measuredHeadCenterWorld ? params.measuredHeadCenterWorld[2] : fz;

  const hipY =
    posture === 'seated' && typeof params.seatSurfaceY === 'number' && Number.isFinite(params.seatSurfaceY)
      ? params.seatSurfaceY + 0.04
      : fy + effectiveH * 0.36;
  const chestY = fy + effectiveH * 0.56;
  const chinY = Math.max(chestY + 0.04, headCenterY - headR * 0.88);
  const eyeY = headCenterY + headR * 0.08;

  return {
    posture,
    lieMode,
    feetWorld: [fx, fy, fz],
    hipWorld: [fx, hipY, fz],
    chestWorld: [fx, chestY, fz],
    chinWorld: [headCenterX, chinY, headCenterZ],
    eyeWorld: [headCenterX, eyeY, headCenterZ],
    headCenterWorld: [headCenterX, headCenterY, headCenterZ],
    headTopWorld: [headCenterX, headTopY, headCenterZ],
    faceForwardDir: [sinY, 0, cosY],
    bodyUpAxis: [0, 1, 0],
    verticalHeightM: Math.max(0.72, headTopY - fy),
    bodyLengthM: Math.max(0.72, headTopY - fy),
    headRadiusM: headR,
    bodyRadiusM: bodyR,
  };
}

/**
 * §3.3 OTS Eligibility Gate:
 * Evaluates ALL strict preconditions BEFORE allowing an Over-the-Shoulder shot.
 * Default OFF on 9:16 and wide/round body types; downgrades cleanly with explicit logged reason.
 */
export function evaluateOtsEligibility(input: OtsEligibilityInput): OtsEligibilityResult {
  const deny = (code: string, reason: string): OtsEligibilityResult => ({
    allowed: false,
    downgradeLog: {
      code,
      severity: 'info',
      shotId: input.shotId,
      from: 'ots',
      to: 'readable_action',
      reason,
    },
    fallbackIntent: 'readable_action',
    fallbackFraming: 'medium_close_up',
  });

  if (input.aspect === '9x16' && !input.allowPortraitOtsOverride) {
    return deny(
      'OTS_DOWNGRADED_PORTRAIT_9X16',
      'OTS is disabled by default on 9:16 vertical aspect (§3.3); downgraded to clean single shot.'
    );
  }

  const fg = input.partnerCapsule;
  if (!fg) {
    return deny('OTS_DOWNGRADED_NO_PARTNER', 'No partner actor available for OTS framing; downgraded to single shot.');
  }

  if (isWideOrRoundBodyType(fg.bodyType)) {
    return deny(
      'OTS_DOWNGRADED_BODY_TYPE',
      `Foreground actor body type "${fg.bodyType}" is wide/round (§3.3); downgraded to clean single shot.`
    );
  }

  if (input.primaryAnchors.posture === 'lying' || fg.posture === 'lying') {
    return deny(
      'OTS_DOWNGRADED_POSTURE_MISMATCH',
      `OTS forbidden when an actor is lying (primary=${input.primaryAnchors.posture}, fg=${fg.posture}); downgraded to single shot.`
    );
  }

  if (input.primaryAnchors.posture !== fg.posture) {
    return deny(
      'OTS_DOWNGRADED_POSTURE_MISMATCH',
      `OTS requires same posture (primary=${input.primaryAnchors.posture}, fg=${fg.posture}); downgraded to single shot.`
    );
  }

  if (input.primaryIsMoving || fg.isMoving) {
    return deny(
      'OTS_DOWNGRADED_ACTOR_MOVING',
      'OTS requires both actors stationary throughout the shot (§3.3); downgraded to single shot.'
    );
  }

  const spkPos = input.primaryAnchors.feetWorld;
  const dx = spkPos[0] - fg.feetWorld[0];
  const dz = spkPos[2] - fg.feetWorld[2];
  const pairDist = Math.hypot(dx, dz);
  if (pairDist < 0.85 || pairDist > 3.8) {
    return deny(
      'OTS_DOWNGRADED_DISTANCE',
      `Actor separation ${pairDist.toFixed(2)}m outside OTS range [0.85m, 3.8m]; downgraded to single shot.`
    );
  }

  // Both actors must be facing each other (within ~65°, dot >= 0.42)
  const dirFgToSpkX = dx / pairDist;
  const dirFgToSpkZ = dz / pairDist;
  const fgDot = Math.sin(fg.yawRad) * dirFgToSpkX + Math.cos(fg.yawRad) * dirFgToSpkZ;
  const spkDot =
    input.primaryAnchors.faceForwardDir[0] * -dirFgToSpkX +
    input.primaryAnchors.faceForwardDir[2] * -dirFgToSpkZ;
  if (fgDot < 0.35 || spkDot < 0.35) {
    return deny(
      'OTS_DOWNGRADED_NOT_FACING',
      `Actors are not mutually facing (fgDot=${fgDot.toFixed(2)}, spkDot=${spkDot.toFixed(2)}); downgraded to single shot.`
    );
  }

  // Verify room behind foreground actor (>= 1.05m clearance inside roomBounds)
  if (input.roomBounds) {
    const backX = fg.feetWorld[0] - dirFgToSpkX * 1.15;
    const backZ = fg.feetWorld[2] - dirFgToSpkZ * 1.15;
    const b = input.roomBounds;
    if (backX < b.minX + 0.05 || backX > b.maxX - 0.05 || backZ < b.minZ + 0.05 || backZ > b.maxZ - 0.05) {
      return deny(
        'OTS_DOWNGRADED_NO_ROOM_BEHIND_FG',
        'Insufficient room clearance behind foreground actor for OTS camera placement (§3.3); downgraded to single shot.'
      );
    }
  }

  return {
    allowed: true,
    downgradeLog: null,
    fallbackIntent: 'ots',
    fallbackFraming: 'medium_close_up',
  };
}

/**
 * Computes minimum 3D distance from a point P to line segment AB.
 */
function pointToSegmentDist3D(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): { dist: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    return { dist: Math.hypot(px - ax, py - ay, pz - az), t: 0 };
  }
  const t = THREE.MathUtils.clamp(
    ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq,
    0,
    1
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, py - cy, pz - cz), t };
}

/**
 * Estimates screen-space coverage (area % and horizontal edge intrusion) of a foreground actor
 * using a 3-sphere torso/head silhouette matching the ID-mask metrics.
 */
export function estimateActorScreenCoverage(params: {
  readonly camPos: Vec3;
  readonly target: Vec3;
  readonly fovDeg: number;
  readonly aspectRatio: number;
  readonly actor: CameraActorCapsule;
}): {
  readonly areaPct: number;
  readonly edgeIntrusionFrac: number;
  readonly inFront: boolean;
  readonly headBox: ReturnType<typeof projectSphereScreenBox2D>;
  readonly bodyBox: { minX: number; maxX: number; minY: number; maxY: number; inFront: boolean };
} {
  const { camPos, target, fovDeg, aspectRatio, actor } = params;
  const headBox = projectSphereScreenBox2D(
    camPos,
    target,
    fovDeg,
    aspectRatio,
    actor.headWorld,
    actor.headRadiusM * 1.08
  );
  const chestBox = projectSphereScreenBox2D(
    camPos,
    target,
    fovDeg,
    aspectRatio,
    actor.chestWorld,
    actor.bodyRadiusM * 1.15
  );
  const lowerWorld: Vec3 = [
    actor.feetWorld[0],
    (actor.feetWorld[1] + actor.chestWorld[1]) * 0.5,
    actor.feetWorld[2],
  ];
  const lowerBox = projectSphereScreenBox2D(
    camPos,
    target,
    fovDeg,
    aspectRatio,
    lowerWorld,
    actor.bodyRadiusM * 0.95
  );

  let minX = 1;
  let maxX = -1;
  let minY = 1;
  let maxY = -1;
  let anyInFront = false;
  for (const b of [headBox, chestBox, lowerBox]) {
    if (!b.inFront) continue;
    anyInFront = true;
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (!anyInFront) {
    return {
      areaPct: 0,
      edgeIntrusionFrac: 0,
      inFront: false,
      headBox,
      bodyBox: { minX: 99, maxX: 99, minY: 99, maxY: 99, inFront: false },
    };
  }
  const cMinX = THREE.MathUtils.clamp(minX, -1, 1);
  const cMaxX = THREE.MathUtils.clamp(maxX, -1, 1);
  const cMinY = THREE.MathUtils.clamp(minY, -1, 1);
  const cMaxY = THREE.MathUtils.clamp(maxY, -1, 1);
  const wFrac = Math.max(0, (cMaxX - cMinX) * 0.5);
  const hFrac = Math.max(0, (cMaxY - cMinY) * 0.5);
  const areaPct = wFrac * hFrac * 100;
  const centerX01 = ((cMinX + cMaxX) * 0.5 + 1) * 0.5;
  const minX01 = (cMinX + 1) * 0.5;
  const maxX01 = (cMaxX + 1) * 0.5;
  const edgeIntrusionFrac = centerX01 < 0.5 ? maxX01 : 1 - minX01;

  return {
    areaPct,
    edgeIntrusionFrac,
    inFront: true,
    headBox,
    bodyBox: { minX, maxX, minY, maxY, inFront: true },
  };
}

export interface CandidateVisibilityScore {
  readonly valid: boolean;
  readonly penalty: number;
  readonly faceAngleDeg: number;
  readonly blockedByFurnitureRays: number;
  readonly blockedByActorCount: number;
  readonly tooCloseToActor: boolean;
  readonly otsFgAreaPct: number;
  readonly otsFgEdgeIntrusionFrac: number;
  readonly otsHeadOverlap: boolean;
}

/**
 * §3.2 Multi-Ray + Capsule + 2D Projection Visibility Evaluator:
 * Scores a candidate camera pose for:
 *  - Face angle <= 60° (unless allowBackView)
 *  - Minimum camera clearance from EVERY actor capsule
 *  - Zero non-subject actor occlusion of primary actor's face (both 3D ray-capsule & 2D screen-space overlap)
 *  - 5-ray face bundle LOS against static scene furniture (catches canopy bed posts, desks, bookshelves, columns)
 *  - OTS foreground coverage bounds when `isOts` is true
 */
export function evaluateCandidateVisibility(params: {
  readonly camPos: Vec3;
  readonly target: Vec3;
  readonly fovDeg: number;
  readonly aspectRatio: number;
  readonly primaryAnchors: ActorBodyAnchors;
  readonly otherActors: readonly CameraActorCapsule[];
  readonly furnitureMeshes: readonly THREE.Mesh[];
  readonly allowBackView?: boolean;
  readonly isOts?: boolean;
  readonly otsPartnerId?: string | null;
  readonly minActorClearanceM?: number;
}): CandidateVisibilityScore {
  const {
    camPos,
    target,
    fovDeg,
    aspectRatio,
    primaryAnchors,
    otherActors,
    furnitureMeshes,
  } = params;
  const minClearance = params.minActorClearanceM ?? 0.62;
  const headC = primaryAnchors.headCenterWorld;
  const headR = primaryAnchors.headRadiusM;

  // 1) Face visibility angle (§3.2: angle <= 60° unless explicit back view)
  const toCamX = camPos[0] - headC[0];
  const toCamY = camPos[1] - headC[1];
  const toCamZ = camPos[2] - headC[2];
  const toCamDist = Math.max(0.05, Math.hypot(toCamX, toCamY, toCamZ));
  const dirX = toCamX / toCamDist;
  const dirY = toCamY / toCamDist;
  const dirZ = toCamZ / toCamDist;

  let faceAngleDeg: number;
  if (primaryAnchors.posture === 'lying') {
    const dot3 = THREE.MathUtils.clamp(
      dirX * primaryAnchors.faceForwardDir[0] +
        dirY * primaryAnchors.faceForwardDir[1] +
        dirZ * primaryAnchors.faceForwardDir[2],
      -1,
      1
    );
    faceAngleDeg = THREE.MathUtils.radToDeg(Math.acos(dot3));
  } else {
    const horizLen = Math.max(0.05, Math.hypot(toCamX, toCamZ));
    const dotXZ = THREE.MathUtils.clamp(
      (toCamX / horizLen) * primaryAnchors.faceForwardDir[0] +
        (toCamZ / horizLen) * primaryAnchors.faceForwardDir[2],
      -1,
      1
    );
    faceAngleDeg = THREE.MathUtils.radToDeg(Math.acos(dotXZ));
  }

  let penalty = 0;
  let tooCloseToActor = false;

  // Penalize camera too close to primary actor
  if (toCamDist < minClearance) {
    tooCloseToActor = true;
    penalty += 1500;
  }

  // §3.2 face angle law
  if (!params.allowBackView) {
    const maxFaceDeg = primaryAnchors.posture === 'lying' ? 68 : 60;
    if (faceAngleDeg > maxFaceDeg) {
      penalty += 800 + (faceAngleDeg - maxFaceDeg) * 18;
    } else {
      // Gentle preference for natural 15°–38° 3/4 view over dead-flat or extreme profile
      penalty += Math.abs(faceAngleDeg - 24) * 0.35;
    }
  }

  // 2) 9-ray face bundle against static furniture meshes (catches thin canopy posts, struts & headboards!)
  let blockedByFurnitureRays = 0;
  if (furnitureMeshes.length > 0) {
    // Build orthonormal camera-plane basis for face sample offsets
    const horizLen = Math.max(0.05, Math.hypot(toCamX, toCamZ));
    const rightX = -toCamZ / horizLen;
    const rightZ = toCamX / horizLen;
    const sampleR = headR * 0.78;
    const faceSamples: Vec3[] = [
      headC,
      [headC[0] + rightX * sampleR * 0.48, headC[1], headC[2] + rightZ * sampleR * 0.48],
      [headC[0] - rightX * sampleR * 0.48, headC[1], headC[2] - rightZ * sampleR * 0.48],
      [headC[0] + rightX * sampleR, headC[1], headC[2] + rightZ * sampleR],
      [headC[0] - rightX * sampleR, headC[1], headC[2] - rightZ * sampleR],
      [headC[0], headC[1] + sampleR * 0.72, headC[2]],
      [headC[0], headC[1] - sampleR * 0.62, headC[2]],
      [headC[0] + rightX * sampleR * 0.65, headC[1] + sampleR * 0.45, headC[2] + rightZ * sampleR * 0.65],
      [headC[0] - rightX * sampleR * 0.65, headC[1] + sampleR * 0.45, headC[2] - rightZ * sampleR * 0.65],
    ];
    for (let i = 0; i < faceSamples.length; i++) {
      if (checkFurnitureRayBlocked(camPos, faceSamples[i]!, furnitureMeshes, 0.16)) {
        blockedByFurnitureRays++;
      }
    }
    if (blockedByFurnitureRays > 0) {
      penalty += blockedByFurnitureRays * 420;
    }
  }

  // 3) Check ALL other actors (capsule clearance, 3D ray-capsule face occlusion, 2D projected face overlap)
  let blockedByActorCount = 0;
  let otsFgAreaPct = 0;
  let otsFgEdgeIntrusionFrac = 0;
  let otsHeadOverlap = false;

  const spkFaceBox = projectSphereScreenBox2D(
    camPos,
    target,
    fovDeg,
    aspectRatio,
    headC,
    headR * 1.02
  );

  for (let i = 0; i < otherActors.length; i++) {
    const other = otherActors[i]!;
    const dCamToOtherHead = Math.hypot(
      camPos[0] - other.headWorld[0],
      camPos[1] - other.headWorld[1],
      camPos[2] - other.headWorld[2]
    );
    const dCamToOtherChest = Math.hypot(
      camPos[0] - other.chestWorld[0],
      camPos[1] - other.chestWorld[1],
      camPos[2] - other.chestWorld[2]
    );
    const minDistOther = Math.min(dCamToOtherHead, dCamToOtherChest);
    if (minDistOther < Math.max(0.58, other.bodyRadiusM + 0.32)) {
      tooCloseToActor = true;
      penalty += 1400;
    }

    const otherCloserThanPrimary = dCamToOtherHead < toCamDist - 0.08 || dCamToOtherChest < toCamDist - 0.08;
    const isOtsFg = Boolean(params.isOts && params.otsPartnerId && other.id === params.otsPartnerId);

    // 3D segment (camPos -> primaryHead) vs other actor's head & chest spheres
    const headSeg = pointToSegmentDist3D(
      other.headWorld[0],
      other.headWorld[1],
      other.headWorld[2],
      camPos[0],
      camPos[1],
      camPos[2],
      headC[0],
      headC[1],
      headC[2]
    );
    const chestSeg = pointToSegmentDist3D(
      other.chestWorld[0],
      other.chestWorld[1],
      other.chestWorld[2],
      camPos[0],
      camPos[1],
      camPos[2],
      headC[0],
      headC[1],
      headC[2]
    );
    const rayHitsOtherHead =
      headSeg.t > 0.02 && headSeg.t < 0.98 && headSeg.dist < other.headRadiusM + headR * 0.72;
    const rayHitsOtherBody =
      chestSeg.t > 0.02 && chestSeg.t < 0.98 && chestSeg.dist < other.bodyRadiusM + headR * 0.62;

    if (rayHitsOtherHead || rayHitsOtherBody) {
      blockedByActorCount++;
      penalty += 1200;
    }

    // 2D screen-space overlap check whenever other actor is in front of primary speaker
    if (otherCloserThanPrimary) {
      const cov = estimateActorScreenCoverage({
        camPos,
        target,
        fovDeg,
        aspectRatio,
        actor: other,
      });
      const overlapsFace =
        cov.inFront &&
        spkFaceBox.inFront &&
        cov.bodyBox.maxX + 0.03 > spkFaceBox.minX &&
        cov.bodyBox.minX - 0.03 < spkFaceBox.maxX &&
        cov.bodyBox.maxY + 0.03 > spkFaceBox.minY &&
        cov.bodyBox.minY - 0.03 < spkFaceBox.maxY;

      if (overlapsFace) {
        blockedByActorCount++;
        penalty += 1100;
        if (isOtsFg) otsHeadOverlap = true;
      }

      if (isOtsFg) {
        otsFgAreaPct = Math.max(otsFgAreaPct, cov.areaPct);
        otsFgEdgeIntrusionFrac = Math.max(otsFgEdgeIntrusionFrac, cov.edgeIntrusionFrac);
        const maxArea = aspectRatio < 1 ? 14 : 18.5;
        if (cov.areaPct > maxArea) {
          penalty += 900 + (cov.areaPct - maxArea) * 40;
        }
        if (cov.edgeIntrusionFrac > 0.24) {
          penalty += 700 + (cov.edgeIntrusionFrac - 0.24) * 1200;
        }
      } else if (cov.inFront && cov.areaPct > 12) {
        // Non-OTS shot: another actor closer to camera than primary speaker should NEVER dominate the foreground!
        penalty += 450 + cov.areaPct * 18;
      }
    }
  }

  const valid =
    !tooCloseToActor &&
    blockedByFurnitureRays === 0 &&
    blockedByActorCount === 0 &&
    (params.allowBackView || faceAngleDeg <= (primaryAnchors.posture === 'lying' ? 68 : 60)) &&
    (!params.isOts || (!otsHeadOverlap && otsFgAreaPct <= (aspectRatio < 1 ? 15 : 20) && otsFgEdgeIntrusionFrac <= 0.25));

  return {
    valid,
    penalty,
    faceAngleDeg: Number(faceAngleDeg.toFixed(1)),
    blockedByFurnitureRays,
    blockedByActorCount,
    tooCloseToActor,
    otsFgAreaPct: Number(otsFgAreaPct.toFixed(2)),
    otsFgEdgeIntrusionFrac: Number(otsFgEdgeIntrusionFrac.toFixed(3)),
    otsHeadOverlap,
  };
}

/**
 * §3.6 Anchor-Driven Framing Vertical Span & Target Solver:
 * Computes exact `(visibleHeightM, targetY, fovDeg, minDistM, enforceHeadroom)` for each of the
 * 8 canonical `ShotFraming` presets from REAL anatomical anchors (`eyes, chin, chest, hips, feet, headTop`),
 * solved independently for 9:16 portrait vs 16:9 landscape and across standing / seated / lying postures.
 */
export interface AnchorFramingSpec {
  readonly visibleHeightM: number;
  readonly targetY: number;
  readonly fovDeg: number;
  readonly maxFovDeg: number;
  readonly minDistM: number;
  /** Desired top-of-head fraction from top edge (null for ECU where crown crops above top edge intentionally) */
  readonly desiredHeadTopFrac: number | null;
}

export function solveAnchorFramingSpec(params: {
  readonly framing: ShotFraming;
  readonly aspect: AspectMode;
  readonly anchors: ActorBodyAnchors;
  readonly actorCount: number;
}): AnchorFramingSpec {
  const { framing, aspect, anchors, actorCount } = params;
  const isPortrait = aspect === '9x16';
  const H = anchors.verticalHeightM;
  const headR = anchors.headRadiusM;
  const headH = headR * 2.05; // chin to crown
  const feetY = anchors.feetWorld[1];
  const hipY = anchors.hipWorld[1];
  const chestY = anchors.chestWorld[1];
  const chinY = anchors.chinWorld[1];
  const eyeY = anchors.eyeWorld[1];
  const headTopY = anchors.headTopWorld[1];

  // For lying actors, frame using horizontal body length / upper-body span instead of collapsed vertical thickness!
  const isLying = anchors.posture === 'lying';
  const effSpanBase = isLying ? Math.max(0.85, anchors.bodyLengthM * 0.72) : H;

  switch (framing) {
    case 'extreme_close_up': {
      // Eyes to mouth: face spans >= 80% of safe frame height (compact vertical window ~1.35 * headR)
      const faceWindow = Math.max(0.28, headR * (isPortrait ? 1.45 : 1.30));
      return {
        visibleHeightM: faceWindow,
        targetY: (eyeY + chinY) * 0.5 + headR * 0.14,
        fovDeg: isPortrait ? 26 : 24,
        maxFovDeg: 32,
        minDistM: Math.max(0.78, headR * 2.8),
        desiredHeadTopFrac: null, // Crown intentionally above frame edge in ECU!
      };
    }
    case 'close_up': {
      // Head + top of shoulders: head occupies 45–65% of frame height (target ~54%)
      const visibleH = Math.max(0.55, headH / (isPortrait ? 0.52 : 0.56));
      return {
        visibleHeightM: visibleH,
        targetY: chinY + headR * 0.65,
        fovDeg: isPortrait ? 32 : 30,
        maxFovDeg: 38,
        minDistM: Math.max(0.95, headR * 3.4),
        desiredHeadTopFrac: isPortrait ? 0.14 : 0.10,
      };
    }
    case 'medium_close_up': {
      // Chest up: bottom cut cleanly at chest
      const spanChestToCrown = isLying ? effSpanBase * 0.72 : Math.max(headH * 1.35, headTopY - chestY);
      const visibleH = spanChestToCrown / (isPortrait ? 0.76 : 0.80);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.headCenterWorld[1] : (chestY + headTopY) * 0.5 + headR * 0.15,
        fovDeg: isPortrait ? 36 : 34,
        maxFovDeg: 44,
        minDistM: Math.max(1.15, headR * 4.0),
        desiredHeadTopFrac: isPortrait ? 0.16 : 0.12,
      };
    }
    case 'medium_shot': {
      // Hips up, hands comfortably inside frame
      const spanHipToCrown = isLying ? effSpanBase * 0.92 : Math.max(headH * 1.75, headTopY - hipY);
      const visibleH = spanHipToCrown / (isPortrait ? 0.78 : 0.82);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.chestWorld[1] : (hipY + headTopY) * 0.5 + headR * 0.08,
        fovDeg: isPortrait ? 40 : 38,
        maxFovDeg: 48,
        minDistM: Math.max(1.35, headR * 4.6),
        desiredHeadTopFrac: isPortrait ? 0.18 : 0.13,
      };
    }
    case 'full_body': {
      // Crown to feet: person occupies 70–85% of frame height (target ~78%)
      const visibleH = effSpanBase / (isPortrait ? 0.78 : 0.78);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.chestWorld[1] : (feetY + headTopY) * 0.5,
        fovDeg: isPortrait ? 44 : 42,
        maxFovDeg: 54,
        minDistM: Math.max(1.65, headR * 5.2),
        desiredHeadTopFrac: isPortrait ? 0.11 : 0.11,
      };
    }
    case 'two_shot': {
      // Both actors clearly visible, no cropped heads (~62–72% vertical span)
      const visibleH = effSpanBase / (isPortrait ? 0.64 : 0.68);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.chestWorld[1] : feetY + H * 0.54,
        fovDeg: isPortrait ? 48 : 44,
        maxFovDeg: 58,
        minDistM: Math.max(1.85, headR * 5.5),
        desiredHeadTopFrac: isPortrait ? 0.18 : 0.13,
      };
    }
    case 'group_shot': {
      // All actors in group visible with non-overlapping faces (~50–60% vertical span)
      const groupScale = actorCount >= 4 ? 0.50 : 0.56;
      const visibleH = effSpanBase / (isPortrait ? groupScale : groupScale + 0.04);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.chestWorld[1] : feetY + H * 0.50,
        fovDeg: isPortrait ? 52 : 48,
        maxFovDeg: 62,
        minDistM: Math.max(2.1, headR * 6.0),
        desiredHeadTopFrac: isPortrait ? 0.20 : 0.14,
      };
    }
    case 'wide_shot': {
      // Person + environment: person occupies <= 45% of frame height (target ~36%)
      const visibleH = effSpanBase / (isPortrait ? 0.30 : 0.34);
      return {
        visibleHeightM: visibleH,
        targetY: isLying ? anchors.chestWorld[1] : feetY + H * 0.48,
        fovDeg: isPortrait ? 58 : 54,
        maxFovDeg: 68,
        minDistM: Math.max(2.5, headR * 6.5),
        desiredHeadTopFrac: isPortrait ? 0.24 : 0.18,
      };
    }
  }
}

export { boxesOverlap2D };
