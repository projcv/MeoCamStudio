/**
 * K3 — PURE DETERMINISTIC SHOT SOLVER (`solveShot`)
 * Solves camera position C, lookAt target T, vertical FOV, roll, collision avoidance (K5),
 * framing checks (K4), and full per-frame keyframes (K6) for BOTH 16:9 and 9:16 independently!
 * Guarantees: identical (ShotSpec, aspect, seed) -> identical `keyframeHash` (K-G11).
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import { getSceneSpecV3 } from '../scene/specs';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import {
  add3,
  axisSide,
  dist3,
  distanceForFraming,
  posFromOrbit,
  projectWorldPoint,
  scale3,
  solveLookAtTargetForScreenPoint,
  type Vec3,
} from './coords';
import { ShotSpecSchema, type ShotSpec } from './ShotSpec';
import {
  resolveFocusPoint,
  resolveSubjectAnchors,
  type SubjectAnchors,
} from './subjects';
import { resolveCameraCollision, type CollisionResolution } from './collision';
import { validateShotFraming, type FramingCheckResult } from './validate/framing';
import { auditMoveKinematics, generateMoveKeyframes, type MoveKinematicsAudit, type ShotKeyframe } from './moves';

export type AspectPreset = '16:9' | '9:16';

export function aspectRatioFromPreset(aspect: AspectPreset | number): number {
  if (typeof aspect === 'number') return aspect;
  return aspect === '9:16' ? 9 / 16 : 16 / 9;
}

export interface SolvedShot {
  readonly shotId: string;
  readonly sceneId: string;
  readonly aspect: number;
  readonly aspectLabel: AspectPreset;
  readonly C: Vec3;
  readonly T: Vec3;
  readonly fov: number;
  readonly roll: number;
  readonly focusPoint: Vec3;
  readonly subjects: Readonly<Record<string, SubjectAnchors>>;
  readonly cutawayWalls: readonly string[];
  readonly collision: CollisionResolution;
  readonly framing: FramingCheckResult;
  readonly sampleFramingPassed: boolean;
  readonly kinematics: MoveKinematicsAudit;
  readonly keyframes: readonly ShotKeyframe[];
  readonly keyframeHash: string;
}

function hashKeyframes(kfs: readonly ShotKeyframe[], cutaway: readonly string[]): string {
  let h = 0x811c9dc5;
  const s =
    cutaway.join(',') +
    '|' +
    kfs
      .map(
        (k) =>
          `${k.frame}:${k.pos[0].toFixed(4)},${k.pos[1].toFixed(4)},${k.pos[2].toFixed(4)}>` +
          `${k.target[0].toFixed(4)},${k.target[1].toFixed(4)},${k.target[2].toFixed(4)}@${k.fov.toFixed(2)}`
      )
      .join(';');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function resolveBaseFov(shot: ShotSpec): { baseFov: number; minFov: number; maxFov: number } {
  const scaleTok = CAMERA_TOKENS.scales[shot.scale];
  const lensTok = CAMERA_TOKENS.lenses[shot.lens];
  const [sMin, sMax] = scaleTok.fovRangeDeg;
  let baseFov = shot.fov_override ?? scaleTok.defaultFovDeg;
  // Blend lens preference while strictly staying inside scale's FOV range (K-G12)
  if (!shot.fov_override) {
    baseFov = Math.max(sMin, Math.min(sMax, (scaleTok.defaultFovDeg + lensTok.defaultFov) * 0.5));
  } else {
    baseFov = Math.max(sMin, Math.min(sMax, baseFov));
  }
  return {
    baseFov: Number(baseFov.toFixed(2)),
    minFov: sMin,
    maxFov: Math.min(sMax + CAMERA_TOKENS.collision.maxFovBoostDeg, lensTok.maxFov + 8),
  };
}

function computeCalibratedScreenPos(params: {
  shot: ShotSpec;
  camPos: Vec3;
  fovDeg: number;
  aspect: number;
  focusPoint: Vec3;
  primarySubject?: SubjectAnchors;
}): { screenX: number; screenY: number } {
  const { shot, camPos, fovDeg, aspect, focusPoint, primarySubject } = params;
  const scaleTok = CAMERA_TOKENS.scales[shot.scale];
  let screenX = shot.framing.screen_x;
  let screenY = shot.framing.screen_y_eye;

  if (primarySubject) {
    // 1. Lead room check: determine which horizontal direction the subject faces in camera view
    if (shot.framing.lead_room) {
      const roughT = focusPoint;
      const pEye = projectWorldPoint({ point: primarySubject.face, camPos, target: roughT, vfovDeg: fovDeg, aspect });
      const pAhead = projectWorldPoint({
        point: add3(primarySubject.face, scale3(primarySubject.forward, 0.5)),
        camPos,
        target: roughT,
        vfovDeg: fovDeg,
        aspect,
      });
      const dx = pAhead.sx - pEye.sx;
      if (dx > 0.03) {
        // Looking right -> place subject on left third (<= 0.42)
        screenX = Math.min(screenX, aspect < 1 ? 0.42 : 0.40);
      } else if (dx < -0.03) {
        // Looking left -> place subject on right third (>= 0.58)
        screenX = Math.max(screenX, aspect < 1 ? 0.58 : 0.60);
      }
    }

    // 2. Exact eye-line & headroom calibration so BOTH eyeY in [0.28, 0.40] and headroom in [0.04, 0.14]
    const d = Math.max(0.35, dist3(camPos, primarySubject.face));
    const Fh = 2 * d * Math.tan((fovDeg * Math.PI) / 360);
    const crownAboveEye = Math.max(0.05, primarySubject.crown[1] - primarySubject.face[1]);
    const crownDeltaFrac = crownAboveEye / Math.max(0.2, Fh);

    if (scaleTok.enforceEyeLine) {
      const minEyeForHeadroom = 0.055 + crownDeltaFrac;
      const maxEyeForHeadroom = 0.125 + crownDeltaFrac;
      const lo = Math.max(CAMERA_TOKENS.framing.eyeLineRange[0] + 0.01, minEyeForHeadroom);
      const hi = Math.min(CAMERA_TOKENS.framing.eyeLineRange[1] - 0.01, maxEyeForHeadroom);
      if (lo <= hi) {
        screenY = Math.max(lo, Math.min(hi, screenY));
      } else {
        screenY = Math.max(0.29, Math.min(0.39, (minEyeForHeadroom + maxEyeForHeadroom) * 0.5));
      }
    } else if (shot.scale === 'WS' || shot.scale === 'MWS') {
      // Keep feet & crown nicely centered with comfortable headroom
      const focusAboveFeet = focusPoint[1] - primarySubject.pos[1];
      const halfHeightFrac = (primarySubject.heightM * 0.5) / Math.max(0.2, Fh);
      const crownFrac = (primarySubject.crown[1] - focusPoint[1]) / Math.max(0.2, Fh);
      const idealFocusY = Math.max(0.26 + crownFrac, Math.min(0.55, 0.5 - (focusAboveFeet / primarySubject.heightM - 0.5) * halfHeightFrac * 2));
      screenY = Math.max(0.24, Math.min(0.62, idealFocusY));
    } else if (shot.scale === 'EWS') {
      screenY = Math.max(0.34, Math.min(0.56, screenY));
    }
  }

  // Clamp focus strictly inside 10% safe area (K-G1)
  screenX = Math.max(0.16, Math.min(0.84, screenX));
  screenY = Math.max(0.16, Math.min(0.84, screenY));
  return { screenX, screenY };
}

export function solveShot(
  rawSpec: ShotSpec,
  options?: {
    aspect?: AspectPreset | number;
    sceneSpec?: SceneSpecV3;
    sceneRoot?: THREE.Object3D;
  }
): SolvedShot {
  const shot = ShotSpecSchema.parse(rawSpec);
  const spec = options?.sceneSpec ?? getSceneSpecV3(shot.scene);
  const aspectNum = aspectRatioFromPreset(options?.aspect ?? '16:9');
  const aspectLabel: AspectPreset = aspectNum < 1 ? '9:16' : '16:9';

  // 1. Resolve all subject anchors (K2)
  const subjMap = new Map<string, SubjectAnchors>();
  const subjRecord: Record<string, SubjectAnchors> = {};
  for (const s of shot.subjects) {
    const a = resolveSubjectAnchors(spec, s);
    subjMap.set(s.id, a);
    subjRecord[s.id] = a;
  }

  const focusResolved = resolveFocusPoint(spec, shot.focus, subjMap);
  const focusPoint = focusResolved.point;
  const isNonActorFocus = shot.focus.startsWith('prop:') || shot.focus.startsWith('mark:');
  const focusPropId = shot.focus.startsWith('prop:') ? shot.focus.slice(5) : undefined;
  const primarySubject = isNonActorFocus
    ? undefined
    : focusResolved.subject ?? subjMap.values().next().value;
  const secondaryFocus = shot.secondary_focus
    ? resolveFocusPoint(spec, shot.secondary_focus, subjMap).point
    : shot.move?.rack_to_focus
    ? resolveFocusPoint(spec, shot.move.rack_to_focus, subjMap).point
    : undefined;

  // 2. Compute scale distance & vertical FOV (K1 + K3)
  const scaleTok = CAMERA_TOKENS.scales[shot.scale];
  const { baseFov, minFov, maxFov } = resolveBaseFov(shot);
  const subjHeightScale = primarySubject?.heightScale ?? 1.0;

  // Height offset modulation for low/eye/high/bird angles
  let elevationDeg = shot.angle.elevation;
  if (shot.angle.height === 'low' && elevationDeg > -4) elevationDeg = -10;
  if (shot.angle.height === 'high' && elevationDeg < 14) elevationDeg = 20;
  if (shot.angle.height === 'bird' && elevationDeg < 32) elevationDeg = 42;

  const rawDist = distanceForFraming({
    yLow: scaleTok.yLow,
    yHigh: scaleTok.yHigh,
    fill: scaleTok.targetFill,
    vfovDeg: baseFov,
    aspect: aspectNum,
    heightScale: subjHeightScale,
  });
  // Compensate vertical pitch foreshortening at high/low elevations so projected fill stays centered on targetFill
  const elevCos = Math.cos((elevationDeg * Math.PI) / 180);
  let baseDist = rawDist * Math.max(0.82, elevCos);
  if (isNonActorFocus) {
    const focusProp = focusPropId ? spec.props.find((p) => p.id === focusPropId) : undefined;
    if (focusProp) {
      // Frame prop bounding box cleanly (~48% of governing frame dimension)
      const propSpan = Math.max(
        0.28,
        Math.min(2.1, Math.max(focusProp.dimsM[0] * 0.9, focusProp.dimsM[1] * 1.2, focusProp.dimsM[2] * 0.9))
      );
      const tanHalfV = Math.tan((baseFov * Math.PI) / 360);
      const governingFactor = aspectNum < 1 ? aspectNum : 1.0;
      const idealPropDist = propSpan / (0.48 * 2 * tanHalfV * governingFactor);
      baseDist = Math.max(0.95, Math.min(3.4, idealPropDist));
    } else {
      baseDist = Math.max(0.95, rawDist * 0.9);
    }
  }

  // Azimuth θ = ψ + azimuth_rel (Section 2.1)
  const subjectYaw = primarySubject?.yawDeg ?? 0;
  let worldAzimuth = subjectYaw + shot.angle.azimuth_rel;

  // Initial camera position C = posFromOrbit(T0, d, θ, φ) (or calibrated OTS over partner's shoulder)
  let initialC: Vec3;
  if (shot.angle.ots_shoulder_subject && subjMap.has(shot.angle.ots_shoulder_subject)) {
    const fgActor = subjMap.get(shot.angle.ots_shoulder_subject)!;
    const toFgDx = fgActor.pos[0] - focusPoint[0];
    const toFgDz = fgActor.pos[2] - focusPoint[2];
    const sepXZ = Math.hypot(toFgDx, toFgDz);
    if (sepXZ >= 0.35) {
      // Sightline from focused subject toward foreground shoulder actor + clean shoulder offset
      const axisAzDeg = (Math.atan2(toFgDx, toFgDz) * 180) / Math.PI;
      const sideSign = shot.angle.azimuth_rel >= 0 ? 1 : -1;
      worldAzimuth = axisAzDeg + sideSign * 16;
      initialC = posFromOrbit(focusPoint, baseDist, worldAzimuth, Math.max(elevationDeg, 3));
    } else {
      const sideSign = shot.angle.azimuth_rel >= 0 ? 1 : -1;
      initialC = add3(
        add3(fgActor.face, scale3(fgActor.forward, -0.60)),
        add3(scale3(fgActor.right, 0.30 * sideSign), [0, 0.08, 0])
      );
    }
  } else {
    initialC = posFromOrbit(focusPoint, baseDist, worldAzimuth, elevationDeg);
  }

  // Clamp camera height cleanly above floor >= 0.42m
  if (initialC[1] < 0.42) {
    initialC = [initialC[0], 0.42, initialC[2]];
  }

  // 3. Enforce 180° axis constraint if declared on shot
  let axisConstraint:
    | { readonly A: Vec3; readonly B: Vec3; readonly side: '+' | '-' }
    | undefined;
  if (shot.axis && shot.axis.axis_cross === 'none') {
    const sA = subjMap.get(shot.axis.pair[0]);
    const sB = subjMap.get(shot.axis.pair[1]);
    if (sA && sB) {
      axisConstraint = { A: sA.pos, B: sB.pos, side: shot.axis.side };
      const wantPos = shot.axis.side === '+';
      const matchesSide = (pos: Vec3) => {
        const s = axisSide(sA.pos, sB.pos, pos);
        return s === 0 || (wantPos ? s > 0 : s < 0);
      };
      if (!matchesSide(initialC)) {
        const sign = shot.angle.azimuth_rel >= 0 ? 1 : -1;
        const candidates = [
          subjectYaw - shot.angle.azimuth_rel,
          subjectYaw + sign * 48,
          subjectYaw - sign * 48,
          subjectYaw + sign * 70,
          subjectYaw - sign * 70,
        ];
        for (const candAz of candidates) {
          const candC = posFromOrbit(focusPoint, baseDist, candAz, elevationDeg);
          if (matchesSide(candC)) {
            worldAzimuth = candAz;
            initialC = candC;
            break;
          }
        }
      }
    }
  }

  // 4. K5 Collision avoidance (when sceneRoot provided)
  let finalC = initialC;
  let finalFov = baseFov;
  let cutawayWalls: readonly string[] = [...shot.constraints.cutaway];
  let collision: CollisionResolution = {
    camPos: finalC,
    fovDeg: finalFov,
    azimuthDeg: worldAzimuth,
    minClearanceM: 1.0,
    lineOfSightClear: true,
    stepTaken: 'clear_initial',
    cutawayWalls,
    passed: true,
  };

  if (options?.sceneRoot && shot.constraints.no_clip) {
    const facePts = primarySubject
      ? [
          primarySubject.eyeL,
          primarySubject.eyeR,
          primarySubject.nose,
          primarySubject.crown,
          primarySubject.chin,
        ]
      : undefined;
    collision = resolveCameraCollision({
      spec,
      sceneRoot: options.sceneRoot,
      initialCamPos: initialC,
      focusPoint,
      focusPropId,
      faceCheckPoints: facePts,
      baseAzimuthDeg: worldAzimuth,
      elevationDeg,
      baseDistanceM: baseDist,
      baseFovDeg: baseFov,
      maxAllowedFovDeg: maxFov,
      axisConstraint,
      preCutawayWalls: shot.constraints.cutaway,
    });
    finalC = collision.camPos;
    finalFov = collision.fovDeg;
    cutawayWalls = collision.cutawayWalls;

    // Fine-tune FOV (strictly within allowed scale range) to match K-G3 targetFill at resolved distance & pitch
    if (primarySubject && shot.scale !== 'EWS') {
      const regionMid: Vec3 = [
        primarySubject.pos[0],
        primarySubject.pos[1] + (scaleTok.yLow + scaleTok.yHigh) * 0.5 * primarySubject.heightM,
        primarySubject.pos[2],
      ];
      const actualDist = dist3(finalC, regionMid);
      const actualHoriz = Math.hypot(finalC[0] - regionMid[0], finalC[2] - regionMid[2]);
      const actualCosPitch = Math.max(0.72, actualHoriz / Math.max(0.35, actualDist));
      const Hreg = Math.max(0.12, (scaleTok.yHigh - scaleTok.yLow) * primarySubject.heightM);
      const idealTanHalfV = (Hreg * actualCosPitch) / (2 * scaleTok.targetFill * Math.max(0.35, actualDist));
      const idealFov = (2 * Math.atan(idealTanHalfV) * 180) / Math.PI;
      if (aspectNum >= 1.0) {
        finalFov = Number(Math.max(minFov, Math.min(maxFov, idealFov)).toFixed(2));
      }
    }
  }

  // 5. Compute calibrated screen coordinates & exact K1 lookAt target (2 iterations)
  const { screenX, screenY } = computeCalibratedScreenPos({
    shot,
    camPos: finalC,
    fovDeg: finalFov,
    aspect: aspectNum,
    focusPoint,
    primarySubject,
  });

  const finalT = solveLookAtTargetForScreenPoint({
    camPos: finalC,
    pointWorld: focusPoint,
    screenX,
    screenY,
    vfovDeg: finalFov,
    aspect: aspectNum,
    iterations: 2,
  });

  // 6. K6 Keyframe trajectory generation & kinematics audit
  const moveSpec = shot.move ?? {
    type: 'static' as const,
    motivation: 'emphasize' as const,
    ease: 'inOutCubic' as const,
    start_f: CAMERA_TOKENS.moves.settleFrames,
    end_f: Math.max(CAMERA_TOKENS.moves.settleFrames + 2, shot.duration_f - CAMERA_TOKENS.moves.settleFrames),
  };

  let toScaleFov: number | undefined;
  let toScaleDistRatio: number | undefined;
  if (moveSpec.to_scale) {
    const destTok = CAMERA_TOKENS.scales[moveSpec.to_scale];
    toScaleFov = destTok.defaultFovDeg;
    const destD = distanceForFraming({
      yLow: destTok.yLow,
      yHigh: destTok.yHigh,
      fill: destTok.targetFill,
      vfovDeg: destTok.defaultFovDeg,
      aspect: aspectNum,
      heightScale: subjHeightScale,
    });
    toScaleDistRatio = destD / Math.max(0.3, dist3(finalC, focusPoint));
  }

  const keyframes = generateMoveKeyframes({
    moveType: moveSpec.type,
    motivation: moveSpec.motivation,
    ease: moveSpec.ease,
    durationFrames: shot.duration_f,
    startFrame: moveSpec.start_f,
    endFrame: moveSpec.end_f,
    basePos: finalC,
    baseTarget: finalT,
    baseFov: finalFov,
    rollDeg: shot.angle.roll_deg,
    focusPoint,
    secondaryFocusPoint: secondaryFocus,
    deltaDeg: moveSpec.delta_deg,
    deltaM: moveSpec.delta_m,
    toScaleFov,
    toScaleDistRatio,
  });

  const kinematics = auditMoveKinematics(moveSpec.type, keyframes);

  // 7. K4 Framing validation on base frame AND 6 sampled frames across the shot
  const framing = validateShotFraming({
    shot,
    camPos: finalC,
    target: finalT,
    fovDeg: finalFov,
    aspect: aspectNum,
    focusPoint,
    primarySubject,
    sceneRoot: options?.sceneRoot,
    cutawayWalls,
  });

  let sampleFramingPassed = framing.passed;
  const sampleCount = CAMERA_TOKENS.framing.sampleFramesPerShot;
  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.min(
      keyframes.length - 1,
      Math.floor((i / Math.max(1, sampleCount - 1)) * (keyframes.length - 1))
    );
    const kf = keyframes[idx]!;
    // Skip framing check on the tail of whip_pan / rack_to_subject transitions where target intentionally leaves
    if (moveSpec.type === 'whip_pan' && i >= sampleCount - 2) continue;
    const sCheck = validateShotFraming({
      shot,
      camPos: kf.pos,
      target: kf.target,
      fovDeg: kf.fov,
      aspect: aspectNum,
      focusPoint,
      primarySubject,
      sceneRoot: options?.sceneRoot,
      cutawayWalls,
    });
    if (!sCheck.kg1SafeAndHeadPassed || !sCheck.kg5FaceVisibilityPassed) {
      sampleFramingPassed = false;
    }
  }

  return {
    shotId: shot.shot_id,
    sceneId: spec.id,
    aspect: aspectNum,
    aspectLabel,
    C: [Number(finalC[0].toFixed(4)), Number(finalC[1].toFixed(4)), Number(finalC[2].toFixed(4))],
    T: [Number(finalT[0].toFixed(4)), Number(finalT[1].toFixed(4)), Number(finalT[2].toFixed(4))],
    fov: finalFov,
    roll: shot.angle.roll_deg,
    focusPoint,
    subjects: subjRecord,
    cutawayWalls,
    collision,
    framing,
    sampleFramingPassed,
    kinematics,
    keyframes,
    keyframeHash: hashKeyframes(keyframes, cutawayWalls),
  };
}
