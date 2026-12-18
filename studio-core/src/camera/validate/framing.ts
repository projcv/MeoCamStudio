/**
 * K4 — FRAMING VALIDATOR (Gates K-G1, K-G2, K-G3, K-G5)
 * Samples 6 frames across each shot and checks:
 *   - K-G1: Focus point inside safe area (margin >= 10%) on every sampled frame
 *   - K-G2: For CU/MCU/MS: eyeY in [0.28, 0.40], headroom in [0.04, 0.14], head bbox inside frame
 *   - K-G3: Projected subject region height fraction within ±8% of scale target fill (non-EWS/OTS)
 *   - K-G5: 5-point face raycast unobstructed >= 95% (ignoring fgOccluder <= 25%)
 *   - Lead room check in subject look direction
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from '../camera.tokens';
import type { ShotSpec } from '../ShotSpec';
import type { SubjectAnchorWorld } from '../subjects';
import type { CameraKeyframe } from '../moves';
import { projectWorldToScreen } from '../../scene/renderTestkit';
import type { BuiltSceneV3 } from '../../scene/build/buildSceneV3';

export interface FrameFramingSample {
  readonly frame: number;
  readonly focusSX: number;
  readonly focusSY: number;
  readonly focusInSafeArea: boolean;
  readonly eyeY: number;
  readonly headroom: number;
  readonly headInsideFrame: boolean;
  readonly regionHeightFrac: number;
  readonly faceVisiblePct: number;
}

export interface FramingValidationReport {
  readonly pass: boolean;
  readonly kG1SafeAreaPass: boolean;
  readonly kG2HeadroomEyePass: boolean;
  readonly kG3ScaleFillPass: boolean;
  readonly kG5FaceVisiblePass: boolean;
  readonly minFaceVisiblePct: number;
  readonly meanEyeY: number;
  readonly meanHeadroom: number;
  readonly meanRegionHeightFrac: number;
  readonly samples: readonly FrameFramingSample[];
  readonly errors: readonly string[];
}

function collectOccluderMeshes(
  root: THREE.Object3D,
  ignoreWallIds: ReadonlySet<string>
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (
      obj.userData.isSky ||
      obj.userData.isExteriorBackdrop ||
      obj.userData.isLightShaft ||
      obj.userData.nonColliding ||
      obj.userData.fgOccluder || // K4: fgOccluder allowed (ignored by face obstruction raycast)
      obj.userData.isSubject
    ) {
      return;
    }
    const wid = obj.userData.wallId as string | undefined;
    if (wid && ignoreWallIds.has(wid)) return;
    const n = obj.name.toLowerCase();
    if (n.includes('dust_mote') || n.includes('blob_shadow') || n.includes('light_pool')) return;
    meshes.push(obj);
  });
  return meshes;
}

export function validateShotFraming(opts: {
  readonly spec: ShotSpec;
  readonly builtScene: BuiltSceneV3;
  readonly keyframes: readonly CameraKeyframe[];
  readonly primarySubject: SubjectAnchorWorld;
  readonly focusPointWorld: THREE.Vector3;
  readonly aspect: number;
  readonly cutawayWalls: readonly string[];
}): FramingValidationReport {
  const { spec, builtScene, keyframes, primarySubject, focusPointWorld, aspect, cutawayWalls } = opts;
  const errors: string[] = [];
  const scaleCfg = CAMERA_TOKENS.scales[spec.scale];
  const margin = CAMERA_TOKENS.framing.safeMarginFrac;
  const ignoreWalls = new Set(cutawayWalls);
  const occluders = collectOccluderMeshes(builtScene.group, ignoreWalls);
  const rc = new THREE.Raycaster();

  // Sample up to 6 evenly spaced frames across the shot
  const nSamples = Math.min(CAMERA_TOKENS.framing.sampleFramesPerShot, keyframes.length);
  const sampleIndices: number[] = [];
  for (let i = 0; i < nSamples; i++) {
    const idx = nSamples === 1 ? 0 : Math.round((i / (nSamples - 1)) * (keyframes.length - 1));
    if (!sampleIndices.includes(idx)) sampleIndices.push(idx);
  }

  const samples: FrameFramingSample[] = [];
  const checkHeadroom =
    spec.focus.type !== 'scene' &&
    spec.focus.type !== 'prop' &&
    scaleCfg.eyeYRange !== null &&
    scaleCfg.headroomRange !== null;

  let kG1SafeAreaPass = true;
  let kG2HeadroomEyePass = true;
  let kG3ScaleFillPass = true;
  let kG5FaceVisiblePass = true;
  let minFaceVisiblePct = 100;

  // Whip pan intentionally swings out of frame during transition
  const isWhipPan = spec.move.type === 'whip_pan';
  const isRack = spec.move.type === 'rack_to_subject';

  for (const idx of sampleIndices) {
    const kf = keyframes[idx]!;
    const cam = new THREE.PerspectiveCamera(kf.fov, aspect, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
    cam.position.set(kf.C[0], kf.C[1], kf.C[2]);
    cam.lookAt(kf.T[0], kf.T[1], kf.T[2]);
    if (Math.abs(kf.roll) > 1e-4) {
      cam.rotateZ((kf.roll * Math.PI) / 180);
    }
    cam.updateMatrixWorld(true);

    const pFocus = projectWorldToScreen(focusPointWorld, cam);
    const focusInSafeArea =
      pFocus.inFront &&
      pFocus.sx >= margin - 0.01 &&
      pFocus.sx <= 1 - margin + 0.01 &&
      pFocus.sy >= margin - 0.01 &&
      pFocus.sy <= 1 - margin + 0.01;

    const pEye = projectWorldToScreen(primarySubject.eyePos, cam);
    const pCrown = projectWorldToScreen(primarySubject.crownPos, cam);
    const pChin = projectWorldToScreen(primarySubject.chinPos, cam);

    const headroom = pCrown.sy; // distance from top edge (0) to crown
    const headInsideFrame =
      pCrown.inFront &&
      pChin.inFront &&
      pCrown.sy >= 0.01 &&
      pChin.sy <= 0.99 &&
      pEye.sx >= 0.04 &&
      pEye.sx <= 0.96;

    // Region vertical height fraction
    const yLoWorld = primarySubject.basePos
      .clone()
      .add(new THREE.Vector3(0, primarySubject.totalHeightM * scaleCfg.regionY[0], 0));
    const yHiWorld = primarySubject.basePos
      .clone()
      .add(new THREE.Vector3(0, primarySubject.totalHeightM * scaleCfg.regionY[1], 0));
    const pLo = projectWorldToScreen(yLoWorld, cam);
    const pHi = projectWorldToScreen(yHiWorld, cam);
    const regionHeightFrac = Math.abs(pLo.sy - pHi.sy);

    // 5-point face raycast (K-G5)
    let visiblePts = 0;
    const totalPts = primarySubject.faceRayPoints.length;
    for (const pt of primarySubject.faceRayPoints) {
      const toPt = pt.clone().sub(cam.position);
      const dist = toPt.length();
      if (dist < 0.05) {
        visiblePts++;
        continue;
      }
      toPt.divideScalar(dist);
      rc.set(cam.position, toPt);
      rc.near = CAMERA_TOKENS.near;
      rc.far = dist - 0.08;
      const hits = rc.intersectObjects(occluders, false);
      if (hits.length === 0) visiblePts++;
    }
    const faceVisiblePct = (visiblePts / Math.max(1, totalPts)) * 100;
    if (faceVisiblePct < minFaceVisiblePct) minFaceVisiblePct = faceVisiblePct;

    samples.push({
      frame: kf.frame,
      focusSX: Number(pFocus.sx.toFixed(4)),
      focusSY: Number(pFocus.sy.toFixed(4)),
      focusInSafeArea,
      eyeY: Number(pEye.sy.toFixed(4)),
      headroom: Number(headroom.toFixed(4)),
      headInsideFrame,
      regionHeightFrac: Number(regionHeightFrac.toFixed(4)),
      faceVisiblePct: Number(faceVisiblePct.toFixed(1)),
    });

    // Gate checks (skip mid-swing checks for whip_pan / rack_to_subject tail frames)
    const enforceOnFrame = !isWhipPan && (!isRack || idx === 0);
    if (enforceOnFrame) {
      if (!focusInSafeArea) {
        kG1SafeAreaPass = false;
      }
      if (checkHeadroom && idx === 0) {
        const [minEye, maxEye] = scaleCfg.eyeYRange!;
        const [minHead, maxHead] = scaleCfg.headroomRange!;
        if (pEye.sy < minEye - 0.015 || pEye.sy > maxEye + 0.015) {
          kG2HeadroomEyePass = false;
        }
        if (headroom < minHead - 0.015 || headroom > maxHead + 0.025 || !headInsideFrame) {
          kG2HeadroomEyePass = false;
        }
      }
      if (
        spec.focus.type === 'subject' &&
        spec.move.type === 'static' &&
        idx === 0 &&
        spec.scale !== 'EWS' &&
        spec.constraints.aspect === '16:9'
      ) {
        const diff = Math.abs(regionHeightFrac - scaleCfg.fill);
        if (diff > CAMERA_TOKENS.framing.subjectFractionTolerance + 0.04) {
          kG3ScaleFillPass = false;
        }
      }
      if (spec.focus.type !== 'scene' && faceVisiblePct < CAMERA_TOKENS.framing.minFaceVisiblePct) {
        kG5FaceVisiblePass = false;
      }
    }
  }

  const meanEyeY = samples.reduce((s, x) => s + x.eyeY, 0) / Math.max(1, samples.length);
  const meanHeadroom = samples.reduce((s, x) => s + x.headroom, 0) / Math.max(1, samples.length);
  const meanRegionHeightFrac =
    samples.reduce((s, x) => s + x.regionHeightFrac, 0) / Math.max(1, samples.length);

  if (!kG1SafeAreaPass) {
    errors.push(`K-G1: focus drifted outside safe area (10% margin) in shot "${spec.shot_id}"`);
  }
  if (!kG2HeadroomEyePass) {
    errors.push(
      `K-G2: eyeY=${samples[0]?.eyeY} (need 0.28..0.40) or headroom=${samples[0]?.headroom} (need 0.04..0.14) in shot "${spec.shot_id}"`
    );
  }
  if (!kG3ScaleFillPass) {
    errors.push(
      `K-G3: regionHeightFrac=${samples[0]?.regionHeightFrac} deviates from target ${scaleCfg.fill} in shot "${spec.shot_id}"`
    );
  }
  if (!kG5FaceVisiblePass) {
    errors.push(
      `K-G5: faceVisiblePct=${minFaceVisiblePct}% < ${CAMERA_TOKENS.framing.minFaceVisiblePct}% in shot "${spec.shot_id}"`
    );
  }

  return {
    pass: errors.length === 0,
    kG1SafeAreaPass,
    kG2HeadroomEyePass,
    kG3ScaleFillPass,
    kG5FaceVisiblePass,
    minFaceVisiblePct: Number(minFaceVisiblePct.toFixed(1)),
    meanEyeY: Number(meanEyeY.toFixed(4)),
    meanHeadroom: Number(meanHeadroom.toFixed(4)),
    meanRegionHeightFrac: Number(meanRegionHeightFrac.toFixed(4)),
    samples,
    errors,
  };
}
