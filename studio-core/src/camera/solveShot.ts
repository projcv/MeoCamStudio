/**
 * K3 — DETERMINISTIC SHOT SOLVER (`solveShot`)
 * Pure functional solver: (ShotSpec, SceneSpecV3/BuiltSceneV3) -> SolvedShot
 * Pipeline:
 *   1. Validate ShotSpec via Zod (strict scene/mark lookup, zero fallback)
 *   2. Resolve subjects & metric anchors (K2)
 *   3. Compute region height/width, scale distance (handling 16:9 & 9:16 width!), ideal azimuth/elevation
 *   4. Run K5 collision & cutaway fallback solver (0.35m clearance + clear LOS + 180°/30° constraints)
 *   5. Solve exact look-at target T via K1 iterative `solveTargetForScreenPoint` with lead room & eye/headroom calibration
 *   6. Generate K6 camera move keyframes & validate smoothness (K-G8)
 *   7. Run K4 framing validator (K-G1, K-G2, K-G3, K-G5)
 */

import * as THREE from 'three';
import { ShotSpecSchema, type ShotSpec, type ShotSpecInput } from './ShotSpec';
import { CAMERA_TOKENS } from './camera.tokens';
import {
  distanceForScale,
  posFromOrbit,
  resolveFovForScaleAndLens,
  solveTargetForScreenPoint,
  basis,
  axisSide,
} from './coords';
import { resolveShotSubjects, type SubjectAnchorWorld } from './subjects';
import { resolveCameraCollision, type CollisionResolveResult } from './collision';
import {
  generateCameraMoveTrack,
  validateCameraMoveTrack,
  hashCameraKeyframes,
  type CameraKeyframe,
  type MoveValidationResult,
} from './moves';
import { validateShotFraming, type FramingValidationReport } from './validate/framing';
import { buildSceneV3, type BuiltSceneV3 } from '../scene/build/buildSceneV3';

export interface SolveShotOptions {
  readonly builtScene?: BuiltSceneV3;
  readonly seed?: number;
  readonly prevShotAzimuthDeg?: number;
}

export interface SolvedShot {
  readonly spec: ShotSpec;
  readonly aspect: number;
  readonly C: THREE.Vector3;
  readonly T: THREE.Vector3;
  readonly fov: number;
  readonly roll: number;
  readonly cutaway: readonly string[];
  readonly azimuthWorldDeg: number;
  readonly keyframes: readonly CameraKeyframe[];
  readonly keyframeHash: string;
  readonly primarySubject: SubjectAnchorWorld;
  readonly focusPointWorld: THREE.Vector3;
  readonly subjects: ReadonlyMap<string, SubjectAnchorWorld>;
  readonly collision: CollisionResolveResult;
  readonly framing: FramingValidationReport;
  readonly moveValidation: MoveValidationResult;
  readonly pass: boolean;
  readonly errors: readonly string[];
}

/**
 * Solves a declarative ShotSpec deterministically into exact camera poses, cutaway list,
 * per-frame keyframe track, and K-G1..K-G8 validation reports.
 */
export function solveShot(shotInput: ShotSpecInput, options?: SolveShotOptions): SolvedShot {
  const spec = ShotSpecSchema.parse(shotInput);
  const ownedScene = !options?.builtScene;
  const builtScene = options?.builtScene ?? buildSceneV3(spec.scene, spec.time, options?.seed);

  try {
    const aspect = CAMERA_TOKENS.aspects[spec.constraints.aspect];
    const subjects = resolveShotSubjects(builtScene.spec, spec.subjects, options?.seed);
    const primary = subjects.get(spec.focus.primary);
    if (!primary) {
      throw new Error(
        `[solveShot] Primary focus "${spec.focus.primary}" not found in subjects of shot "${spec.shot_id}".`
      );
    }
    const secondary = spec.focus.secondary ? subjects.get(spec.focus.secondary) : undefined;

    const scaleCfg = CAMERA_TOKENS.scales[spec.scale];
    const baseFov = resolveFovForScaleAndLens(
      spec.scale,
      spec.lens,
      spec.constraints.explicitFov
    );

    // Determine target focus point & framing region height/width
    let regionHeightM = primary.totalHeightM * (scaleCfg.regionY[1] - scaleCfg.regionY[0]);
    let regionWidthM = primary.widthM * 1.15;
    let focusPointWorld = primary.eyePos.clone();

    if (spec.focus.type === 'two_shot' && secondary) {
      const midBase = primary.basePos.clone().add(secondary.basePos).multiplyScalar(0.5);
      const spanXZ = primary.basePos.distanceTo(secondary.basePos);
      regionWidthM = Math.max(1.3, spanXZ + primary.widthM * 1.25);
      regionHeightM = Math.max(regionHeightM, primary.totalHeightM * 0.75);
      focusPointWorld = midBase.add(new THREE.Vector3(0, primary.eyePos.y * 0.88, 0));
    } else if (spec.focus.type === 'ots' && secondary) {
      // OTS: focus on primary (listener/speaker), positioned behind secondary's shoulder
      focusPointWorld = primary.eyePos.clone();
      regionWidthM = Math.max(primary.widthM * 1.35, 0.72);
    } else if (spec.focus.type === 'prop') {
      regionHeightM = Math.max(0.28, primary.totalHeightM);
      regionWidthM = Math.max(0.28, primary.widthM);
      focusPointWorld = primary.eyePos.clone();
    } else if (spec.focus.type === 'scene') {
      // Scene establishing: frame room architecture + primary stage mark
      regionHeightM = Math.min(2.6, Math.max(1.9, builtScene.spec.dimsReal.h * 0.72));
      regionWidthM = Math.min(4.2, builtScene.spec.dimsReal.w * 0.75);
      focusPointWorld = primary.basePos
        .clone()
        .add(new THREE.Vector3(0, 1.25, 0));
    } else {
      // Single character subject framing
      if (scaleCfg.eyeYRange) {
        focusPointWorld = primary.eyePos.clone();
      } else {
        const midFrac = (scaleCfg.regionY[0] + scaleCfg.regionY[1]) * 0.5;
        focusPointWorld = primary.basePos
          .clone()
          .add(new THREE.Vector3(0, primary.totalHeightM * midFrac, 0));
      }
    }

    // Exact camera distance accounting for BOTH vertical fill & horizontal width (critical for 9:16!)
    let idealDistM = distanceForScale({
      regionHeightM,
      regionWidthM,
      fill: scaleCfg.fill,
      widthFill: spec.focus.type === 'two_shot' ? 0.78 : 0.72,
      vfovDeg: baseFov,
      aspect,
    });

    // For head/portrait scales (MS/MCU/CU), ensure frameH is tall enough so crown-to-eye fits within (maxEyeY - minHeadroom)
    if (
      (spec.focus.type === 'subject' || spec.focus.type === 'ots') &&
      scaleCfg.eyeYRange &&
      scaleCfg.headroomRange
    ) {
      const crownAboveEyeM = Math.max(0.15, primary.crownPos.y - primary.eyePos.y);
      const maxAllowableCrownFrac = (scaleCfg.eyeYRange[1] - 0.02) - (scaleCfg.headroomRange[0] + 0.02);
      const minFrameH = crownAboveEyeM / Math.max(0.15, maxAllowableCrownFrac);
      const minDistForHeadroom =
        minFrameH / (2 * Math.tan(((baseFov * 0.5) * Math.PI) / 180));
      idealDistM = Math.max(idealDistM, minDistForHeadroom);
    }

    // Keep establishing scene shots reasonably scoped inside real room size
    if (spec.focus.type === 'scene') {
      const roomSpan = Math.min(builtScene.spec.dimsReal.d, builtScene.spec.dimsReal.w);
      idealDistM = Math.min(idealDistM, Math.max(2.2, roomSpan * 0.88));
    }

    // Ideal camera azimuth relative to primary subject facing
    let idealAzimuthWorldDeg = primary.facingYawDeg + spec.angle.azimuth;
    if (spec.focus.type === 'ots' && secondary) {
      // Place camera slightly behind & to the side of secondary looking toward primary
      const secToPrim = primary.basePos.clone().sub(secondary.basePos);
      const lineYawDeg = (Math.atan2(-secToPrim.x, -secToPrim.z) * 180) / Math.PI;
      const sideSign = spec.axis?.side ?? 1;
      idealAzimuthWorldDeg = lineYawDeg + sideSign * 20;
      const sep = Math.max(0.8, secToPrim.length());
      idealDistM = Math.max(idealDistM, sep + 0.55);
    }

    // Axis 180° constraint (K5/K7)
    let axisConstraint:
      | { pointA: THREE.Vector3; pointB: THREE.Vector3; side: 1 | -1 }
      | undefined;
    if (spec.constraints.respectRule180 && spec.axis?.pair) {
      const subA = subjects.get(spec.axis.pair[0]);
      const subB = subjects.get(spec.axis.pair[1]);
      if (subA && subB) {
        axisConstraint = {
          pointA: subA.basePos,
          pointB: subB.basePos,
          side: spec.axis.side,
        };
        // If ideal azimuth violates requested axis side, mirror azimuth across facing axis
        const testC = posFromOrbit(
          focusPointWorld,
          idealDistM,
          idealAzimuthWorldDeg,
          spec.angle.elevation
        );
        if (axisSide(subA.basePos, subB.basePos, testC) === -spec.axis.side) {
          idealAzimuthWorldDeg = primary.facingYawDeg - spec.angle.azimuth;
        }
      }
    }

    // K5 Collision & Cutaway resolution
    const collision = resolveCameraCollision({
      builtScene,
      spec: builtScene.spec,
      pivot: focusPointWorld,
      idealDistM,
      idealAzimuthWorldDeg,
      idealElevationDeg: spec.angle.elevation,
      baseFovDeg: baseFov,
      scale: spec.scale,
      minClearanceM: spec.constraints.minClearance,
      stayInCamVolume: spec.constraints.stayInCamVolume,
      allowCutaway: spec.constraints.allowCutaway,
      axisConstraint,
      prevShotAzimuthDeg: options?.prevShotAzimuthDeg,
      respectRule30: spec.constraints.respectRule30,
    });

    const C = collision.C.clone();
    const fov = collision.fovDeg;

    // Determine screenX (incorporating lead room in look direction!) and screenY (calibrating eyeY & headroom)
    let screenX = spec.framing.screenX;
    if (spec.framing.leadRoom !== 'none' && spec.focus.type === 'subject') {
      const { right } = basis(C, focusPointWorld);
      const lookDotRight = primary.forwardDir.dot(right);
      if (spec.framing.leadRoom === 'right' || (spec.framing.leadRoom === 'auto' && lookDotRight > 0.15)) {
        // Looking right -> place subject slightly left of center so >= 8% lead room is on right
        screenX = Math.min(screenX, 0.5 - CAMERA_TOKENS.framing.leadRoomMinOffset);
      } else if (spec.framing.leadRoom === 'left' || (spec.framing.leadRoom === 'auto' && lookDotRight < -0.15)) {
        // Looking left -> place subject slightly right of center so >= 8% lead room is on left
        screenX = Math.max(screenX, 0.5 + CAMERA_TOKENS.framing.leadRoomMinOffset);
      }
    }
    screenX = Math.max(0.24, Math.min(0.76, screenX));

    let screenY = spec.framing.screenY;
    if (
      (spec.focus.type === 'subject' || spec.focus.type === 'ots') &&
      scaleCfg.eyeYRange &&
      scaleCfg.headroomRange
    ) {
      // Calibrate screenY so BOTH eyeY in [0.28, 0.40] AND crown headroom in [0.04, 0.14]!
      const dist = Math.max(0.25, C.distanceTo(focusPointWorld));
      const frameH = 2 * dist * Math.tan(((fov * 0.5) * Math.PI) / 180);
      const crownAboveEyeFrac = (primary.crownPos.y - primary.eyePos.y) / Math.max(0.1, frameH);
      const minHead = scaleCfg.headroomRange[0] + 0.015;
      const maxHead = scaleCfg.headroomRange[1] - 0.015;
      const minEye = scaleCfg.eyeYRange[0] + 0.01;
      const maxEye = scaleCfg.eyeYRange[1] - 0.01;
      // Valid eyeY interval satisfying both eyeY and headroom:
      const loEye = Math.max(minEye, minHead + crownAboveEyeFrac);
      const hiEye = Math.min(maxEye, maxHead + crownAboveEyeFrac);
      if (loEye <= hiEye) {
        const desiredEye = Math.max(minHead, Math.min(maxHead, spec.framing.headroom)) + crownAboveEyeFrac;
        screenY = Math.max(loEye, Math.min(hiEye, desiredEye));
      } else {
        // Fallback midpoint keeping crown safely inside top margin
        screenY = Math.max(minEye, Math.min(maxEye, (loEye + hiEye) * 0.5));
      }
    } else if (spec.focus.type === 'scene' || spec.focus.type === 'two_shot' || spec.scale === 'WS' || spec.scale === 'EWS') {
      screenY = Math.max(0.38, Math.min(0.56, spec.framing.screenY));
    }

    // K1 exact iterative target solver so focusPointWorld lands on (screenX, screenY)
    const T = solveTargetForScreenPoint(C, focusPointWorld, fov, aspect, screenX, screenY);

    // K6 generate move track & validate smoothness
    const rackTargetSub = spec.move.targetSubjectId
      ? subjects.get(spec.move.targetSubjectId)
      : secondary;
    const keyframes = generateCameraMoveTrack({
      spec,
      baseC: C,
      baseT: T,
      baseFov: fov,
      secondaryTarget: rackTargetSub?.eyePos,
    });
    const moveValidation = validateCameraMoveTrack(spec, keyframes);
    const keyframeHash = hashCameraKeyframes(keyframes);

    // K4 validate framing across 6 sampled frames
    const framing = validateShotFraming({
      spec,
      builtScene,
      keyframes,
      primarySubject: primary,
      focusPointWorld,
      aspect,
      cutawayWalls: collision.cutawayWalls,
    });

    const errors: string[] = [
      ...(collision.error ? [collision.error] : []),
      ...framing.errors,
      ...moveValidation.errors,
    ];

    return {
      spec,
      aspect,
      C,
      T,
      fov,
      roll: spec.angle.dutch,
      cutaway: collision.cutawayWalls,
      azimuthWorldDeg: collision.azimuthWorldDeg,
      keyframes,
      keyframeHash,
      primarySubject: primary,
      focusPointWorld,
      subjects,
      collision,
      framing,
      moveValidation,
      pass: errors.length === 0,
      errors,
    };
  } finally {
    if (ownedScene) {
      builtScene.dispose();
    }
  }
}
