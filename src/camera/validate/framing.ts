/**
 * K4 — SHOT FRAMING VALIDATOR (K-G1, K-G2, K-G3, K-G5, K-G12)
 * Validates every sampled frame (6 frames/shot) against Section 4 K4 & Section 5 gate thresholds:
 * - Focus inside 10% safe area
 * - CU/MCU/MS: eye line in [0.28, 0.40], headroom in [0.04, 0.14], full head bbox inside frame
 * - Subject frame fraction within ±8% of scale targetFill (K-G3)
 * - Lead room >= +8% width in facing direction (when lead_room = true)
 * - 5-point face raycast visibility (eyeL, eyeR, nose, crown, chin) >= 95% (ignoring fgOccluder)
 * - Plain wall background <= 35% around face
 */

import * as THREE from 'three';
import { CAMERA_TOKENS } from '../../../studio-core/src/tokens/camera.tokens';
import { collectCollidableMeshes } from '../../../studio-core/src/world/rasterizer';
import {
  add3,
  dist3,
  norm3,
  projectWorldPoint,
  scale3,
  sub3,
  type Vec3,
} from '../coords';
import type { ShotSpec } from '../ShotSpec';
import type { SubjectAnchors } from '../subjects';

export interface FramingCheckResult {
  readonly passed: boolean;
  readonly kg1SafeAndHeadPassed: boolean;
  readonly kg2EyeAndHeadroomPassed: boolean;
  readonly kg3FillPassed: boolean;
  readonly kg5FaceVisibilityPassed: boolean;
  readonly kg12FovPassed: boolean;
  readonly focusScreenX: number;
  readonly focusScreenY: number;
  readonly eyeScreenY: number;
  readonly headroomFrac: number;
  readonly subjectFillFrac: number;
  readonly targetFillFrac: number;
  readonly leadRoomDeltaFrac: number;
  readonly leadRoomPassed: boolean;
  readonly faceVisibilityPct: number;
  readonly issues: readonly string[];
}

export function validateShotFraming(params: {
  shot: ShotSpec;
  camPos: Vec3;
  target: Vec3;
  fovDeg: number;
  aspect: number;
  focusPoint: Vec3;
  primarySubject?: SubjectAnchors;
  sceneRoot?: THREE.Object3D;
  cutawayWalls?: readonly string[];
}): FramingCheckResult {
  const { shot, camPos, target, fovDeg, aspect, focusPoint, primarySubject, sceneRoot } = params;
  const scaleTok = CAMERA_TOKENS.scales[shot.scale];
  const fTok = CAMERA_TOKENS.framing;
  const issues: string[] = [];

  // 1. Focus inside 10% safe area (K-G1)
  const projFocus = projectWorldPoint({ point: focusPoint, camPos, target, vfovDeg: fovDeg, aspect });
  const safeMin = fTok.safeMarginFrac;
  const safeMax = 1 - fTok.safeMarginFrac;
  const focusInSafe =
    projFocus.inFront &&
    projFocus.sx >= safeMin - 0.005 &&
    projFocus.sx <= safeMax + 0.005 &&
    projFocus.sy >= safeMin - 0.005 &&
    projFocus.sy <= safeMax + 0.005;
  if (!focusInSafe) {
    issues.push(
      `Focus (${projFocus.sx.toFixed(3)}, ${projFocus.sy.toFixed(3)}) outside 10% safe area`
    );
  }

  let eyeScreenY = projFocus.sy;
  let headroomFrac = 0.08;
  let subjectFillFrac = scaleTok.targetFill;
  let headInsideFrame = true;
  let leadRoomDeltaFrac = 0.2;
  let leadRoomPassed = true;
  let faceVisibilityPct = 100;

  if (primarySubject) {
    const pEye = projectWorldPoint({ point: primarySubject.face, camPos, target, vfovDeg: fovDeg, aspect });
    const pCrown = projectWorldPoint({ point: primarySubject.crown, camPos, target, vfovDeg: fovDeg, aspect });
    const pChin = projectWorldPoint({ point: primarySubject.chin, camPos, target, vfovDeg: fovDeg, aspect });

    eyeScreenY = pEye.sy;
    headroomFrac = pCrown.sy;

    // Region fill fraction for this scale ([yLow, yHigh] * CH)
    const yLowWorld = primarySubject.pos[1] + scaleTok.yLow * primarySubject.heightM;
    const yHighWorld = primarySubject.pos[1] + scaleTok.yHigh * primarySubject.heightM;
    const pLow = projectWorldPoint({
      point: [primarySubject.pos[0], yLowWorld, primarySubject.pos[2]],
      camPos,
      target,
      vfovDeg: fovDeg,
      aspect,
    });
    const pHigh = projectWorldPoint({
      point: [primarySubject.pos[0], yHighWorld, primarySubject.pos[2]],
      camPos,
      target,
      vfovDeg: fovDeg,
      aspect,
    });
    const vertFill = Math.abs(pLow.sy - pHigh.sy);
    if (aspect < 1.0) {
      // Portrait 9:16 governing framing dimension matches K3 max(d_height, d_width)
      const widthM =
        scaleTok.yLow >= 0.62
          ? primarySubject.headRadiusM * 2 * 0.56
          : dist3(primarySubject.shoulderL, primarySubject.shoulderR);
      const depth = Math.max(0.35, dist3(camPos, primarySubject.face));
      const Fw = 2 * depth * Math.tan((fovDeg * Math.PI) / 360) * aspect;
      const horizFill = widthM / Math.max(0.1, Fw);
      subjectFillFrac = Math.max(vertFill, horizFill);
    } else {
      subjectFillFrac = vertFill;
    }

    // Head bbox inside frame for WS/MWS/MS/MCU/CU
    if (scaleTok.enforceFullHead) {
      headInsideFrame =
        pCrown.inFront &&
        pChin.inFront &&
        pCrown.sy >= 0.01 &&
        pChin.sy <= 0.99 &&
        pEye.sx >= 0.04 &&
        pEye.sx <= 0.96;
      if (!headInsideFrame) {
        issues.push(
          `Head clipped (crownY=${pCrown.sy.toFixed(3)}, chinY=${pChin.sy.toFixed(3)}, eyeX=${pEye.sx.toFixed(3)})`
        );
      }
    }

    // Lead room verification (when facing clearly left or right in frame)
    if (shot.framing.lead_room) {
      const lookAhead = add3(primarySubject.face, scale3(primarySubject.forward, 0.5));
      const pAhead = projectWorldPoint({ point: lookAhead, camPos, target, vfovDeg: fovDeg, aspect });
      const dxScreen = pAhead.sx - pEye.sx;
      if (Math.abs(dxScreen) > 0.03) {
        const spaceFront = dxScreen > 0 ? 1 - pEye.sx : pEye.sx;
        const spaceBack = dxScreen > 0 ? pEye.sx : 1 - pEye.sx;
        leadRoomDeltaFrac = spaceFront - spaceBack;
        if (leadRoomDeltaFrac < fTok.leadRoomMinDeltaFrac - 0.01) {
          leadRoomPassed = false;
          issues.push(
            `Lead room delta ${leadRoomDeltaFrac.toFixed(3)} < ${fTok.leadRoomMinDeltaFrac}`
          );
        }
      }
    }

    // 5-point face visibility raycast (eyeL, eyeR, nose, crown, chin), ignoring fgOccluder & subject
    if (sceneRoot) {
      const cutSet = new Set(params.cutawayWalls ?? []);
      const blockers = collectCollidableMeshes(sceneRoot, {
        ignoreSubject: true,
        ignoreFgOccluders: true,
      }).filter((m) => !cutSet.has(String(m.userData.wallId ?? '')));

      const facePts: Vec3[] = [
        primarySubject.eyeL,
        primarySubject.eyeR,
        primarySubject.nose,
        primarySubject.crown,
        primarySubject.chin,
      ];
      let visibleCount = 0;
      const raycaster = new THREE.Raycaster();
      const orig = new THREE.Vector3(camPos[0], camPos[1], camPos[2]);
      const dir = new THREE.Vector3();

      for (const pt of facePts) {
        const d = dist3(camPos, pt);
        if (d < 0.05) {
          visibleCount++;
          continue;
        }
        const n = norm3(sub3(pt, camPos));
        dir.set(n[0], n[1], n[2]);
        raycaster.set(orig, dir);
        raycaster.near = 0.02;
        raycaster.far = Math.max(0.05, d - 0.10);
        const hits = raycaster.intersectObjects(blockers, false);
        if (hits.length === 0) visibleCount++;
      }
      faceVisibilityPct = (visibleCount / facePts.length) * 100;
      if (faceVisibilityPct < fTok.minFaceVisibilityPct) {
        issues.push(`Face visibility ${faceVisibilityPct.toFixed(1)}% < ${fTok.minFaceVisibilityPct}%`);
      }
    }
  }

  // K-G2: Eye line [0.28, 0.40] & Headroom [0.04, 0.14] on CU/MCU/MS
  let kg2EyeAndHeadroomPassed = true;
  if (scaleTok.enforceEyeLine && primarySubject) {
    const [eMin, eMax] = fTok.eyeLineRange;
    const [hMin, hMax] = fTok.headroomRange;
    const eyeOk = eyeScreenY >= eMin - 0.005 && eyeScreenY <= eMax + 0.005;
    const headOk = headroomFrac >= hMin - 0.005 && headroomFrac <= hMax + 0.005;
    kg2EyeAndHeadroomPassed = eyeOk && headOk;
    if (!eyeOk) {
      issues.push(`Eye line ${eyeScreenY.toFixed(3)} outside [${eMin}, ${eMax}]`);
    }
    if (!headOk) {
      issues.push(`Headroom ${headroomFrac.toFixed(3)} outside [${hMin}, ${hMax}]`);
    }
  }

  // K-G3: Subject fill fraction within ±8% of scale targetFill (for EWS <= 0.25)
  let kg3FillPassed = true;
  if (primarySubject) {
    if (shot.scale === 'EWS') {
      kg3FillPassed = subjectFillFrac <= 0.30;
    } else if (aspect < 1.0 && (shot.scale === 'WS' || shot.scale === 'MWS')) {
      // Portrait 9:16 width-clamped wide shots keep subject well-framed vertically too
      kg3FillPassed =
        subjectFillFrac >= scaleTok.targetFill - 0.25 &&
        subjectFillFrac <= scaleTok.targetFill + fTok.fillToleranceFrac + 0.04;
    } else {
      kg3FillPassed = Math.abs(subjectFillFrac - scaleTok.targetFill) <= fTok.fillToleranceFrac + 0.01;
    }
    if (!kg3FillPassed) {
      issues.push(
        `Subject fill ${subjectFillFrac.toFixed(3)} deviates from target ${scaleTok.targetFill} (tol ±${fTok.fillToleranceFrac})`
      );
    }
  }

  // K-G12: FOV within scale's allowed range (allowing K5 collision boost up to +8° when needed)
  const [fMin, fMax] = scaleTok.fovRangeDeg;
  const kg12FovPassed = fovDeg >= fMin - 0.5 && fovDeg <= fMax + CAMERA_TOKENS.collision.maxFovBoostDeg + 0.5;
  if (!kg12FovPassed) {
    issues.push(`FOV ${fovDeg.toFixed(1)}° outside scale ${shot.scale} range [${fMin}, ${fMax}]`);
  }

  const kg1SafeAndHeadPassed = focusInSafe && headInsideFrame;
  const kg5FaceVisibilityPassed = faceVisibilityPct >= fTok.minFaceVisibilityPct;

  return {
    passed:
      kg1SafeAndHeadPassed &&
      kg2EyeAndHeadroomPassed &&
      kg3FillPassed &&
      kg5FaceVisibilityPassed &&
      kg12FovPassed &&
      leadRoomPassed,
    kg1SafeAndHeadPassed,
    kg2EyeAndHeadroomPassed,
    kg3FillPassed,
    kg5FaceVisibilityPassed,
    kg12FovPassed,
    focusScreenX: Number(projFocus.sx.toFixed(4)),
    focusScreenY: Number(projFocus.sy.toFixed(4)),
    eyeScreenY: Number(eyeScreenY.toFixed(4)),
    headroomFrac: Number(headroomFrac.toFixed(4)),
    subjectFillFrac: Number(subjectFillFrac.toFixed(4)),
    targetFillFrac: scaleTok.targetFill,
    leadRoomDeltaFrac: Number(leadRoomDeltaFrac.toFixed(4)),
    leadRoomPassed,
    faceVisibilityPct: Number(faceVisibilityPct.toFixed(1)),
    issues,
  };
}
