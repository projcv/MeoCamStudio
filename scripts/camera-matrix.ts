/**
 * GĐ0 — FULL CAMERA MATRIX BENCHMARK & CONTACT SHEET GENERATOR (R22–R24)
 *
 * Evaluates all 37 canonical scenes × intents × framings × cam_modes × moves ×
 * 2 aspects (9:16, 16:9) × 1–4 actors × 3 postures (standing, seated, lying).
 * Uses the real `CinematicCameraController` / `solveCameraRig` path + real `Actor3DRig`
 * + real software rasterizer ID-mask pass for contact sheets and occlusion verification.
 *
 * Outputs:
 * - product/baseline/g0/camera-matrix.json
 * - product/baseline/g0/camera-matrix.md
 * - product/baseline/g0/camera-matrix-framings-9x16.png
 * - product/baseline/g0/camera-matrix-framings-16x9.png
 * - product/baseline/g0/camera-matrix-intents-9x16.png
 * - product/baseline/g0/camera-matrix-ots-9x16.png
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../studio-core/src/scene/specs';
import { buildSceneV3 } from '../studio-core/src/scene/buildScene';
import { clampToCamVolume } from '../studio-core/src/scene/camVolume';
import { Actor3DRig } from '../studio-core/src/engine/Actor3D';
import { evaluateActionPose } from '../studio-core/src/engine/actions';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
} from '../studio-core/src/engine/CinematicCameraController';
import { projectSphereScreenBox2D } from '../studio-core/src/engine/CameraRig3D';
import { composeContactSheet, encodeRgbaToPng, rasterizeScene } from '../studio-core/src/world/rasterizer';
import {
  analyzeIdMaskOcclusion,
  tagActorMeshesForIdMask,
  tagSceneMeshesForIdMask,
} from '../studio-core/src/qa/baselineMetrics';
import type { AspectMode, CameraIntent } from '../studio-core/src/tokens/tokens';
import type { Shot } from '../studio-core/src/schemas';
import {
  computeActorBodyAnchors,
  type CameraActorCapsule,
} from '../studio-core/src/camera/cameraDirector';

type CameraParams = NonNullable<Shot['camera_params']>;

export const MATRIX_FRAMINGS = [
  'extreme_close_up',
  'close_up',
  'medium_close_up',
  'medium_shot',
  'full_body',
  'two_shot',
  'group_shot',
  'wide_shot',
] as const;

export const MATRIX_INTENTS: readonly CameraIntent[] = [
  'establishing_wide',
  'readable_action',
  'reaction',
  'insert',
  'reveal_pullback',
  'orbit',
  'ots',
  'low_angle',
  'high_angle',
];

export const MATRIX_CAM_MODES = ['standard', 'interior', 'pov', 'macro'] as const;

export const MATRIX_MOVES = [
  { id: 'static', params: {} as Partial<CameraParams> },
  { id: 'dolly_in', params: { dolly: 'in' } as Partial<CameraParams> },
  { id: 'dolly_out', params: { dolly: 'out' } as Partial<CameraParams> },
  { id: 'pan_right', params: { pan: 'right' } as Partial<CameraParams> },
  { id: 'tilt_up', params: { tilt: 'up' } as Partial<CameraParams> },
  { id: 'orbit', params: { orbit: 'slow' } as Partial<CameraParams> },
  { id: 'crane_up', params: { dolly: 'crane_up' } as Partial<CameraParams> },
] as const;

export const MATRIX_POSTURES = [
  { id: 'standing', heightScale: 1.0, feetOffsetY: 0, sitBlend: 0, lieBlend: 0 },
  { id: 'seated', heightScale: 0.77, feetOffsetY: 0, sitBlend: 1, lieBlend: 0 },
  { id: 'lying', heightScale: 0.28, feetOffsetY: 0, sitBlend: 0, lieBlend: 1 },
] as const;

export interface FramingMatrixRow {
  readonly framing: string;
  readonly aspect: AspectMode;
  readonly posture: string;
  readonly actorCount: number;
  readonly scenesEvaluated: number;
  readonly meanSubjectHeightFrac: number;
  readonly minSubjectHeightFrac: number;
  readonly maxSubjectHeightFrac: number;
  readonly wallClampPct: number;
}

export interface IntentMatrixRow {
  readonly intent: CameraIntent;
  readonly aspect: AspectMode;
  readonly scenesEvaluated: number;
  readonly meanSubjectHeightFrac: number;
  readonly meanDisp4sM: number;
  readonly wallClampPct: number;
}

export interface OtsSceneRow {
  readonly sceneId: string;
  readonly aspect: AspectMode;
  readonly downgradedToSingle: boolean;
  readonly fgCloserThanSpeaker: boolean;
  readonly fgBboxAreaPct: number;
  readonly fgBboxExceeds25Pct: boolean;
  readonly fgEdgeIntrusionFrac: number;
  readonly headOverlap: boolean;
  readonly rasterFgAreaPct?: number;
  readonly rasterFaceOccPct?: number;
}

export interface ModeMoveMatrixRow {
  readonly kind: 'cam_mode' | 'move';
  readonly name: string;
  readonly aspect: AspectMode;
  readonly scenesEvaluated: number;
  readonly meanSubjectHeightFrac: number;
  readonly meanDisp4sM: number;
}

export interface CameraMatrixReport {
  readonly totalScenes: number;
  readonly generatedAt: string;
  readonly framingSummary: readonly FramingMatrixRow[];
  readonly intentSummary: readonly IntentMatrixRow[];
  readonly otsSummary: {
    readonly scenesTotal: number;
    readonly portrait9x16DowngradedCount: number;
    readonly portrait9x16FgCloserAndOver25Count: number;
    readonly portrait9x16MeanFgBboxPct: number;
    readonly landscape16x9DowngradedCount: number;
    readonly landscape16x9FgCloserAndOver25Count: number;
    readonly landscape16x9MeanFgBboxPct: number;
    readonly rows: readonly OtsSceneRow[];
  };
  readonly modeMoveSummary: readonly ModeMoveMatrixRow[];
  readonly contactSheets: readonly string[];
}

function projectVerticalSpanFrac(
  cam: THREE.PerspectiveCamera,
  baseWorld: readonly [number, number, number],
  heightM: number
): number {
  const feet = new THREE.Vector3(baseWorld[0], baseWorld[1], baseWorld[2]);
  const head = new THREE.Vector3(baseWorld[0], baseWorld[1] + heightM, baseWorld[2]);
  const feetView = feet.clone().applyMatrix4(cam.matrixWorldInverse);
  const headView = head.clone().applyMatrix4(cam.matrixWorldInverse);
  if (-feetView.z <= 0.05 && -headView.z <= 0.05) return 0;
  feet.project(cam);
  head.project(cam);
  const syFeet = (1 - feet.y) * 0.5;
  const syHead = (1 - head.y) * 0.5;
  return Math.abs(syFeet - syHead);
}

function projectActorBodyBboxCoverage(
  camPos: readonly [number, number, number],
  target: readonly [number, number, number],
  fovDeg: number,
  aspect: number,
  actorWorld: readonly [number, number, number],
  charHeightM: number
): { areaPct: number; edgeIntrusionFrac: number; inFront: boolean } {
  // Approximate full torso+head+shoulders silhouette via 3 spheres (head, chest/shoulders, waist)
  const spheres: { c: readonly [number, number, number]; r: number }[] = [
    { c: [actorWorld[0], actorWorld[1] + charHeightM * 0.80, actorWorld[2]], r: 0.24 },
    { c: [actorWorld[0], actorWorld[1] + charHeightM * 0.56, actorWorld[2]], r: 0.34 },
    { c: [actorWorld[0], actorWorld[1] + charHeightM * 0.30, actorWorld[2]], r: 0.28 },
  ];
  let minX = 1;
  let maxX = -1;
  let minY = 1;
  let maxY = -1;
  let anyInFront = false;
  for (const s of spheres) {
    const b = projectSphereScreenBox2D(camPos, target, fovDeg, aspect, s.c, s.r);
    if (!b.inFront) continue;
    anyInFront = true;
    minX = Math.min(minX, b.minX);
    maxX = Math.max(maxX, b.maxX);
    minY = Math.min(minY, b.minY);
    maxY = Math.max(maxY, b.maxY);
  }
  if (!anyInFront) return { areaPct: 0, edgeIntrusionFrac: 0, inFront: false };
  const cMinX = Math.max(-1, Math.min(1, minX));
  const cMaxX = Math.max(-1, Math.min(1, maxX));
  const cMinY = Math.max(-1, Math.min(1, minY));
  const cMaxY = Math.max(-1, Math.min(1, maxY));
  const wFrac = Math.max(0, (cMaxX - cMinX) * 0.5);
  const hFrac = Math.max(0, (cMaxY - cMinY) * 0.5);
  const areaPct = Number((wFrac * hFrac * 100).toFixed(2));
  const centerX01 = ((cMinX + cMaxX) * 0.5 + 1) * 0.5;
  const minX01 = (cMinX + 1) * 0.5;
  const maxX01 = (cMaxX + 1) * 0.5;
  const edgeIntrusionFrac = Number((centerX01 < 0.5 ? maxX01 : 1 - minX01).toFixed(3));
  return { areaPct, edgeIntrusionFrac, inFront: true };
}

export function runCameraMatrix(options?: {
  writeArtifacts?: boolean;
  outputDir?: string;
}): CameraMatrixReport {
  const writeArtifacts = options?.writeArtifacts ?? true;
  const outDir = options?.outputDir ?? path.resolve('product/baseline/g0');
  const fps = 30;
  const totalFrames4s = 120; // 4 seconds @ 30fps

  const sceneEntries = ALL_SCENE_SPECS_V3.map((spec) => {
    const marks: Record<string, readonly [number, number, number]> = {};
    for (const m of spec.stageMarks) marks[m.id] = [m.pos[0], m.posY ?? 0, m.pos[1]];
    const center = marks.center ?? Object.values(marks)[0] ?? ([0, 0, 0] as const);
    const partner = marks.partner ?? ([center[0] + 1.25, 0, center[2] + 0.15] as const);
    const hw = spec.dimsReal.w * 0.5 - 0.35;
    const hd = spec.dimsReal.d * 0.5 - 0.35;
    const roomBounds = {
      minX: -hw,
      maxX: hw,
      minY: 0.42,
      maxY: Math.max(2.6, spec.dimsReal.h - 0.25),
      minZ: -hd,
      maxZ: hd,
    };
    return { spec, center, partner, roomBounds };
  });

  const controller = new CinematicCameraController({ pureDeterministic: true });
  const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.08, 120);

  // Measure real Actor3DRig dimensions matching StudioViewport3D.tsx (no hardcoded human 1.72m!)
  const refActor = new Actor3DRig({
    characterId: 'host_meocam',
    outfitId: 'default',
    variant: 'standard',
    qualityTier: 'low',
  });
  const realStandingHeightM = refActor.getStandingHeadTopHeightMeters();
  const realHeadTopY = Math.max(1.55, realStandingHeightM);
  const realHeadRadiusM = refActor.getHeadRadiusMeters();

  // 1) Framing × Aspect × Posture × ActorCount matrix across ALL 37 scenes
  const framingSummary: FramingMatrixRow[] = [];
  for (const aspect of ['9x16', '16x9'] as const) {
    cam.aspect = aspect === '9x16' ? 9 / 16 : 16 / 9;
    for (const posture of MATRIX_POSTURES) {
      const postureHeightM = realStandingHeightM * posture.heightScale;
      for (const framing of MATRIX_FRAMINGS) {
        const actorCount =
          framing === 'two_shot' ? 2 : framing === 'group_shot' ? 4 : 1;
        let sumH = 0;
        let minH = Infinity;
        let maxH = 0;
        let clampCount = 0;
        for (const se of sceneEntries) {
          controller.reset();
          const yaw = actorCount >= 2 ? 0.32 : 0;
          const primaryAnchors = computeActorBodyAnchors({
            feetWorld: [se.center[0], se.center[1], se.center[2]],
            yawRad: yaw,
            standingHeightM: realStandingHeightM,
            headRadiusM: realHeadRadiusM,
            sitBlend: posture.sitBlend,
            lieBlend: posture.lieBlend,
          });
          const otherActors: CameraActorCapsule[] = [];
          if (actorCount >= 2) {
            const pAnch = computeActorBodyAnchors({
              feetWorld: [se.partner[0], se.partner[1], se.partner[2]],
              yawRad: Math.atan2(se.center[0] - se.partner[0], se.center[2] - se.partner[2]),
              standingHeightM: realStandingHeightM,
              headRadiusM: realHeadRadiusM,
              sitBlend: posture.sitBlend,
              lieBlend: posture.lieBlend,
            });
            otherActors.push({
              id: 'ong_giao',
              feetWorld: pAnch.feetWorld,
              headWorld: pAnch.headCenterWorld,
              chestWorld: pAnch.chestWorld,
              headRadiusM: pAnch.headRadiusM,
              bodyRadiusM: pAnch.bodyRadiusM,
              yawRad: Math.atan2(se.center[0] - se.partner[0], se.center[2] - se.partner[2]),
              posture: pAnch.posture,
              isPartner: true,
            });
          }
          const evalRes = controller.evaluateAndApply(cam, {
            shotId: `m_${se.spec.id}_${framing}`,
            env: se.spec.id,
            aspect,
            intent: 'readable_action',
            speaker: 'host_meocam',
            partner: actorCount >= 2 ? 'ong_giao' : null,
            shotLocalFrame: 60,
            shotTotalFrames: totalFrames4s,
            globalFrame: 60,
            fps,
            subjectFeetWorld: [se.center[0], se.center[1], se.center[2]],
            headTopWorldY: primaryAnchors.headTopWorld[1],
            headRadiusM: realHeadRadiusM,
            subjectYawRad: yaw,
            secondarySubjectWorld: actorCount >= 2 ? [se.partner[0], se.partner[1], se.partner[2]] : null,
            primaryAnchors,
            otherActors,
            actorCount,
            roomBounds: se.roomBounds,
            clampCamVolume: se.spec.camVolume.length > 0 ? (pos) => clampToCamVolume(se.spec, pos) : null,
            cameraParams: { framing } as CameraParams,
            furnitureMeshes: [],
            wallMeshes: [],
          });
          const hFrac =
            posture.id === 'lying'
              ? projectVerticalSpanFrac(cam, primaryAnchors.feetWorld, primaryAnchors.verticalHeightM)
              : projectVerticalSpanFrac(cam, se.center, postureHeightM);
          sumH += hFrac;
          if (hFrac < minH) minH = hFrac;
          if (hFrac > maxH) maxH = hFrac;
          const hitRoomBound =
            evalRes.blockingWalls.length > 0 ||
            Math.abs(evalRes.position[0] - se.roomBounds.minX) < 0.05 ||
            Math.abs(evalRes.position[0] - se.roomBounds.maxX) < 0.05 ||
            Math.abs(evalRes.position[2] - se.roomBounds.minZ) < 0.05 ||
            Math.abs(evalRes.position[2] - se.roomBounds.maxZ) < 0.05;
          if (hitRoomBound) clampCount++;
        }
        const n = sceneEntries.length;
        framingSummary.push({
          framing,
          aspect,
          posture: posture.id,
          actorCount,
          scenesEvaluated: n,
          meanSubjectHeightFrac: Number((sumH / n).toFixed(3)),
          minSubjectHeightFrac: Number(minH.toFixed(3)),
          maxSubjectHeightFrac: Number(maxH.toFixed(3)),
          wallClampPct: Number(((clampCount / n) * 100).toFixed(1)),
        });
      }
    }
  }

  // 2) Intent × Aspect matrix across ALL 37 scenes (R23: framing height & 4s displacement) + OTS analysis (R24)
  const intentSummary: IntentMatrixRow[] = [];
  const otsRows: OtsSceneRow[] = [];

  for (const aspect of ['9x16', '16x9'] as const) {
    const aspectRatio = aspect === '9x16' ? 9 / 16 : 16 / 9;
    cam.aspect = aspectRatio;

    for (const intent of MATRIX_INTENTS) {
      let sumH = 0;
      let sumDisp = 0;
      let clampCount = 0;

      for (const se of sceneEntries) {
        const usePartner = intent === 'ots' || intent === 'establishing_wide';
        const spkYaw = usePartner
          ? Math.atan2(se.partner[0] - se.center[0], se.partner[2] - se.center[2])
          : 0;
        const primaryAnchors = computeActorBodyAnchors({
          feetWorld: [se.center[0], se.center[1], se.center[2]],
          yawRad: spkYaw,
          standingHeightM: realStandingHeightM,
          headRadiusM: realHeadRadiusM,
        });
        const otherActors: CameraActorCapsule[] = [];
        if (usePartner) {
          const pYaw = Math.atan2(se.center[0] - se.partner[0], se.center[2] - se.partner[2]);
          const pAnch = computeActorBodyAnchors({
            feetWorld: [se.partner[0], se.partner[1], se.partner[2]],
            yawRad: pYaw,
            standingHeightM: realStandingHeightM,
            headRadiusM: realHeadRadiusM,
          });
          otherActors.push({
            id: 'ong_giao',
            feetWorld: pAnch.feetWorld,
            headWorld: pAnch.headCenterWorld,
            chestWorld: pAnch.chestWorld,
            headRadiusM: pAnch.headRadiusM,
            bodyRadiusM: pAnch.bodyRadiusM,
            yawRad: pYaw,
            posture: pAnch.posture,
            bodyType: 'standard',
            isPartner: true,
          });
        }
        const baseInput = {
          shotId: `i_${se.spec.id}_${intent}`,
          env: se.spec.id,
          aspect,
          intent,
          speaker: 'host_meocam',
          partner: usePartner ? 'ong_giao' : null,
          shotTotalFrames: totalFrames4s,
          fps,
          subjectFeetWorld: [se.center[0], se.center[1], se.center[2]] as [number, number, number],
          headTopWorldY: primaryAnchors.headTopWorld[1],
          headRadiusM: realHeadRadiusM,
          subjectYawRad: spkYaw,
          secondarySubjectWorld: usePartner
            ? ([se.partner[0], se.partner[1], se.partner[2]] as [number, number, number])
            : null,
          primaryAnchors,
          otherActors,
          actorCount: usePartner ? 2 : 1,
          roomBounds: se.roomBounds,
          clampCamVolume: se.spec.camVolume.length > 0 ? (pos: readonly [number, number, number]) => clampToCamVolume(se.spec, pos) : null,
          cameraParams: null,
          furnitureMeshes: [],
          wallMeshes: [],
        };

        controller.reset();
        controller.evaluateAndApply(cam, { ...baseInput, shotLocalFrame: 0, globalFrame: 0 });
        const startPos = cam.position.clone();
        // Run sequential steps to end of 4s shot
        let midEval = controller.evaluateAndApply(cam, {
          ...baseInput,
          shotLocalFrame: 60,
          globalFrame: 60,
        });
        const hFrac = projectVerticalSpanFrac(cam, se.center, realStandingHeightM);
        const midPos: [number, number, number] = [cam.position.x, cam.position.y, cam.position.z];
        const midTarget = midEval.target;
        const midFov = cam.fov;

        controller.evaluateAndApply(cam, {
          ...baseInput,
          shotLocalFrame: totalFrames4s - 1,
          globalFrame: totalFrames4s - 1,
        });
        const disp = startPos.distanceTo(cam.position);
        sumH += hFrac;
        sumDisp += disp;
        const hitRoomBound =
          midEval.blockingWalls.length > 0 ||
          Math.abs(midEval.position[0] - se.roomBounds.minX) < 0.05 ||
          Math.abs(midEval.position[0] - se.roomBounds.maxX) < 0.05 ||
          Math.abs(midEval.position[2] - se.roomBounds.minZ) < 0.05 ||
          Math.abs(midEval.position[2] - se.roomBounds.maxZ) < 0.05;
        if (hitRoomBound) clampCount++;

        if (intent === 'ots') {
          const dSpeaker = Math.hypot(
            midPos[0] - se.center[0],
            midPos[1] - (se.center[1] + realStandingHeightM * 0.65),
            midPos[2] - se.center[2]
          );
          const dPartner = Math.hypot(
            midPos[0] - se.partner[0],
            midPos[1] - (se.partner[1] + realStandingHeightM * 0.65),
            midPos[2] - se.partner[2]
          );
          const fgCloser = dPartner < dSpeaker;
          const cov = projectActorBodyBboxCoverage(
            midPos,
            midTarget,
            midFov,
            aspectRatio,
            se.partner,
            realStandingHeightM
          );
          const spkHead = projectSphereScreenBox2D(
            midPos,
            midTarget,
            midFov,
            aspectRatio,
            [se.center[0], se.center[1] + realStandingHeightM - realHeadRadiusM, se.center[2]],
            realHeadRadiusM
          );
          const fgHead = projectSphereScreenBox2D(
            midPos,
            midTarget,
            midFov,
            aspectRatio,
            [se.partner[0], se.partner[1] + realStandingHeightM - realHeadRadiusM, se.partner[2]],
            realHeadRadiusM
          );
          const overlap =
            spkHead.inFront &&
            fgHead.inFront &&
            fgHead.maxX > spkHead.minX &&
            fgHead.minX < spkHead.maxX &&
            fgHead.maxY > spkHead.minY &&
            fgHead.minY < spkHead.maxY;

          otsRows.push({
            sceneId: se.spec.id,
            aspect,
            downgradedToSingle: midEval.downgradedFromIntent === 'ots',
            fgCloserThanSpeaker: fgCloser,
            fgBboxAreaPct: cov.areaPct,
            fgBboxExceeds25Pct: fgCloser && cov.areaPct > 25,
            fgEdgeIntrusionFrac: cov.edgeIntrusionFrac,
            headOverlap: overlap,
          });
        }
      }

      const n = sceneEntries.length;
      intentSummary.push({
        intent,
        aspect,
        scenesEvaluated: n,
        meanSubjectHeightFrac: Number((sumH / n).toFixed(3)),
        meanDisp4sM: Number((sumDisp / n).toFixed(3)),
        wallClampPct: Number(((clampCount / n) * 100).toFixed(1)),
      });
    }
  }

  // 3) cam_mode & move matrix across 10 representative diverse scenes × 2 aspects
  const sampleScenes = sceneEntries.filter((_, i) => i % 4 === 0);
  const modeMoveSummary: ModeMoveMatrixRow[] = [];
  for (const aspect of ['9x16', '16x9'] as const) {
    cam.aspect = aspect === '9x16' ? 9 / 16 : 16 / 9;

    for (const mode of MATRIX_CAM_MODES) {
      let sumH = 0;
      let sumDisp = 0;
      for (const se of sampleScenes) {
        controller.reset();
        const camParams = { cam_mode: mode } as CameraParams;
        const baseInput = {
          shotId: `cm_${se.spec.id}_${mode}`,
          env: se.spec.id,
          aspect,
          intent: (mode === 'macro' ? 'insert' : 'readable_action') as CameraIntent,
          speaker: 'host_meocam',
          partner: null,
          shotTotalFrames: totalFrames4s,
          fps,
          subjectFeetWorld: [se.center[0], se.center[1], se.center[2]] as [number, number, number],
          headTopWorldY: se.center[1] + realHeadTopY,
          headRadiusM: realHeadRadiusM,
          subjectYawRad: 0,
          secondarySubjectWorld: null,
          actorCount: 1,
          roomBounds: se.roomBounds,
          clampCamVolume: se.spec.camVolume.length > 0 ? (pos: readonly [number, number, number]) => clampToCamVolume(se.spec, pos) : null,
          cameraParams: camParams,
          furnitureMeshes: [],
          wallMeshes: [],
        };
        controller.evaluateAndApply(cam, { ...baseInput, shotLocalFrame: 0, globalFrame: 0 });
        const p0 = cam.position.clone();
        controller.evaluateAndApply(cam, { ...baseInput, shotLocalFrame: 60, globalFrame: 60 });
        sumH += projectVerticalSpanFrac(cam, se.center, realStandingHeightM);
        controller.evaluateAndApply(cam, {
          ...baseInput,
          shotLocalFrame: totalFrames4s - 1,
          globalFrame: totalFrames4s - 1,
        });
        sumDisp += p0.distanceTo(cam.position);
      }
      modeMoveSummary.push({
        kind: 'cam_mode',
        name: mode,
        aspect,
        scenesEvaluated: sampleScenes.length,
        meanSubjectHeightFrac: Number((sumH / sampleScenes.length).toFixed(3)),
        meanDisp4sM: Number((sumDisp / sampleScenes.length).toFixed(3)),
      });
    }

    for (const mv of MATRIX_MOVES) {
      let sumH = 0;
      let sumDisp = 0;
      for (const se of sampleScenes) {
        controller.reset();
        const baseInput = {
          shotId: `mv_${se.spec.id}_${mv.id}`,
          env: se.spec.id,
          aspect,
          intent: (mv.id === 'orbit' ? 'orbit' : 'readable_action') as CameraIntent,
          speaker: 'host_meocam',
          partner: null,
          shotTotalFrames: totalFrames4s,
          fps,
          subjectFeetWorld: [se.center[0], se.center[1], se.center[2]] as [number, number, number],
          headTopWorldY: se.center[1] + realHeadTopY,
          headRadiusM: realHeadRadiusM,
          subjectYawRad: 0,
          secondarySubjectWorld: null,
          actorCount: 1,
          roomBounds: se.roomBounds,
          clampCamVolume: se.spec.camVolume.length > 0 ? (pos: readonly [number, number, number]) => clampToCamVolume(se.spec, pos) : null,
          cameraParams: mv.params as CameraParams,
          furnitureMeshes: [],
          wallMeshes: [],
        };
        controller.evaluateAndApply(cam, { ...baseInput, shotLocalFrame: 0, globalFrame: 0 });
        const p0 = cam.position.clone();
        controller.evaluateAndApply(cam, { ...baseInput, shotLocalFrame: 60, globalFrame: 60 });
        sumH += projectVerticalSpanFrac(cam, se.center, realStandingHeightM);
        controller.evaluateAndApply(cam, {
          ...baseInput,
          shotLocalFrame: totalFrames4s - 1,
          globalFrame: totalFrames4s - 1,
        });
        sumDisp += p0.distanceTo(cam.position);
      }
      modeMoveSummary.push({
        kind: 'move',
        name: mv.id,
        aspect,
        scenesEvaluated: sampleScenes.length,
        meanSubjectHeightFrac: Number((sumH / sampleScenes.length).toFixed(3)),
        meanDisp4sM: Number((sumDisp / sampleScenes.length).toFixed(3)),
      });
    }
  }

  // 4) Render Visual Contact Sheets on real V3 scenes + real Actor3DRig!
  const contactSheets: string[] = [];
  if (writeArtifacts) {
    fs.mkdirSync(outDir, { recursive: true });
    const heroSceneSpec = getSceneSpecV3('old_study');
    const builtHero = buildSceneV3(heroSceneSpec, { seed: 245, timeOfDay: 'day', enableShadows: false });
    tagSceneMeshesForIdMask(builtHero.root);
    const heroObs = collectSceneCameraObstacles(builtHero.root);
    const heroCenter =
      heroSceneSpec.stageMarks.find((m) => m.id === 'center')?.pos ?? ([0, 0] as const);
    const heroPartner =
      heroSceneSpec.stageMarks.find((m) => m.id === 'partner')?.pos ?? ([heroCenter[0] + 1.25, heroCenter[1] + 0.15] as const);
    const heroBounds = {
      minX: -heroSceneSpec.dimsReal.w * 0.5 + 0.35,
      maxX: heroSceneSpec.dimsReal.w * 0.5 - 0.35,
      minY: 0.42,
      maxY: Math.max(2.6, heroSceneSpec.dimsReal.h - 0.25),
      minZ: -heroSceneSpec.dimsReal.d * 0.5 + 0.35,
      maxZ: heroSceneSpec.dimsReal.d * 0.5 - 0.35,
    };

    const actor1 = new Actor3DRig({ characterId: 'host_meocam', outfitId: 'default', variant: 'standard', qualityTier: 'low' });
    const actor2 = new Actor3DRig({ characterId: 'ong_giao', outfitId: 'default', variant: 'standard', qualityTier: 'low' });
    tagActorMeshesForIdMask(actor1.root, 'host_meocam');
    tagActorMeshesForIdMask(actor2.root, 'ong_giao');

    const poseIdle = evaluateActionPose('idle', 15, { fps: 30, mood: 'neutral', characterId: 'host_meocam', isTalking: true, hasProp: false });
    actor1.applyPose(poseIdle, { frame: 15, fps: 30, mood: 'neutral' });
    actor2.applyPose(poseIdle, { frame: 15, fps: 30, mood: 'neutral' });
    actor1.root.position.set(heroCenter[0], 0, heroCenter[1]);
    actor1.root.rotation.set(0, 0, 0);
    actor2.root.position.set(heroPartner[0], 0, heroPartner[1]);
    actor2.root.rotation.set(0, Math.atan2(heroCenter[0] - heroPartner[0], heroCenter[1] - heroPartner[1]), 0);

    const sheetGroup = new THREE.Group();
    sheetGroup.add(builtHero.root);
    sheetGroup.add(actor1.root);
    sheetGroup.add(actor2.root);

    // 4a) Framings contact sheets (9x16 & 16x9)
    for (const aspect of ['9x16', '16x9'] as const) {
      const tw = aspect === '9x16' ? 144 : 240;
      const th = aspect === '9x16' ? 256 : 135;
      cam.aspect = tw / th;
      const tiles: { rgba: Uint8Array; width: number; height: number }[] = [];
      for (const framing of MATRIX_FRAMINGS) {
        const show2 = framing === 'two_shot' || framing === 'group_shot';
        actor2.root.visible = show2;
        controller.reset();
        const ev = controller.evaluateAndApply(cam, {
          shotId: `sheet_f_${framing}`,
          env: heroSceneSpec.id,
          aspect,
          intent: 'readable_action',
          speaker: 'host_meocam',
          partner: show2 ? 'ong_giao' : null,
          shotLocalFrame: 30,
          shotTotalFrames: 120,
          globalFrame: 30,
          fps: 30,
          subjectFeetWorld: [heroCenter[0], 0, heroCenter[1]],
          headTopWorldY: realHeadTopY,
          headRadiusM: actor1.getHeadRadiusMeters(),
          subjectYawRad: 0,
          secondarySubjectWorld: show2 ? [heroPartner[0], 0, heroPartner[1]] : null,
          actorCount: show2 ? 2 : 1,
          roomBounds: heroBounds,
          clampCamVolume: (pos) => clampToCamVolume(heroSceneSpec, pos),
          cameraParams: { framing } as CameraParams,
          furnitureMeshes: heroObs.furnitureMeshes,
          wallMeshes: heroObs.wallMeshes,
        });
        builtHero.setCutawayWalls(ev.blockingWalls as Parameters<typeof builtHero.setCutawayWalls>[0]);
        const r = rasterizeScene(sheetGroup, cam, { width: tw, height: th, clearColorHex: '#181512' });
        tiles.push({ rgba: r.rgba, width: tw, height: th });
      }
      const composed = composeContactSheet(tiles, 4);
      const outPath = path.join(outDir, `camera-matrix-framings-${aspect}.png`);
      fs.writeFileSync(outPath, encodeRgbaToPng(composed.rgba, composed.width, composed.height));
      contactSheets.push(path.relative(process.cwd(), outPath));
    }

    // 4b) Intents contact sheet (9x16)
    {
      const tw = 144;
      const th = 256;
      cam.aspect = tw / th;
      const tiles: { rgba: Uint8Array; width: number; height: number }[] = [];
      for (const intent of MATRIX_INTENTS) {
        const show2 = intent === 'ots' || intent === 'establishing_wide';
        actor2.root.visible = show2;
        actor1.root.rotation.set(
          0,
          show2 ? Math.atan2(heroPartner[0] - heroCenter[0], heroPartner[1] - heroCenter[1]) : 0,
          0
        );
        controller.reset();
        const ev = controller.evaluateAndApply(cam, {
          shotId: `sheet_i_${intent}`,
          env: heroSceneSpec.id,
          aspect: '9x16',
          intent,
          speaker: 'host_meocam',
          partner: show2 ? 'ong_giao' : null,
          shotLocalFrame: 30,
          shotTotalFrames: 120,
          globalFrame: 30,
          fps: 30,
          subjectFeetWorld: [heroCenter[0], 0, heroCenter[1]],
          headTopWorldY: realHeadTopY,
          headRadiusM: actor1.getHeadRadiusMeters(),
          subjectYawRad: actor1.root.rotation.y,
          secondarySubjectWorld: show2 ? [heroPartner[0], 0, heroPartner[1]] : null,
          actorCount: show2 ? 2 : 1,
          roomBounds: heroBounds,
          clampCamVolume: (pos) => clampToCamVolume(heroSceneSpec, pos),
          cameraParams: null,
          furnitureMeshes: heroObs.furnitureMeshes,
          wallMeshes: heroObs.wallMeshes,
        });
        builtHero.setCutawayWalls(ev.blockingWalls as Parameters<typeof builtHero.setCutawayWalls>[0]);
        const r = rasterizeScene(sheetGroup, cam, { width: tw, height: th, clearColorHex: '#181512' });
        tiles.push({ rgba: r.rgba, width: tw, height: th });
      }
      const composed = composeContactSheet(tiles, 3);
      const outPath = path.join(outDir, 'camera-matrix-intents-9x16.png');
      fs.writeFileSync(outPath, encodeRgbaToPng(composed.rgba, composed.width, composed.height));
      contactSheets.push(path.relative(process.cwd(), outPath));
    }

    sheetGroup.remove(builtHero.root);
    builtHero.dispose();

    // 4c) Worst-4 OTS 9:16 RGB + ID-mask contact sheet (visual proof of R18/R24!)
    const worstOts = [...otsRows]
      .filter((r) => r.aspect === '9x16' && r.fgCloserThanSpeaker)
      .sort((a, b) => b.fgBboxAreaPct - a.fgBboxAreaPct)
      .slice(0, 4);
    const otsTiles: { rgba: Uint8Array; width: number; height: number }[] = [];
    const tw = 144;
    const th = 256;
    cam.aspect = tw / th;

    for (const row of worstOts) {
      const sp = getSceneSpecV3(row.sceneId);
      const built = buildSceneV3(sp, { seed: 245, timeOfDay: 'day', enableShadows: false });
      tagSceneMeshesForIdMask(built.root);
      const obs = collectSceneCameraObstacles(built.root);
      const cMark = sp.stageMarks.find((m) => m.id === 'center')?.pos ?? ([0, 0] as const);
      const pMark =
        sp.stageMarks.find((m) => m.id === 'partner')?.pos ??
        ([cMark[0] + 1.25, cMark[1] + 0.15] as const);
      actor1.root.visible = true;
      actor2.root.visible = true;
      actor1.root.position.set(cMark[0], 0, cMark[1]);
      actor1.root.rotation.set(0, Math.atan2(pMark[0] - cMark[0], pMark[1] - cMark[1]), 0);
      actor2.root.position.set(pMark[0], 0, pMark[1]);
      actor2.root.rotation.set(0, Math.atan2(cMark[0] - pMark[0], cMark[1] - pMark[1]), 0);
      actor1.root.updateMatrixWorld(true);
      actor2.root.updateMatrixWorld(true);

      const bounds = {
        minX: -sp.dimsReal.w * 0.5 + 0.35,
        maxX: sp.dimsReal.w * 0.5 - 0.35,
        minY: 0.42,
        maxY: Math.max(2.6, sp.dimsReal.h - 0.25),
        minZ: -sp.dimsReal.d * 0.5 + 0.35,
        maxZ: sp.dimsReal.d * 0.5 - 0.35,
      };
      controller.reset();
      const ev = controller.evaluateAndApply(cam, {
        shotId: `ots_sheet_${row.sceneId}`,
        env: sp.id,
        aspect: '9x16',
        intent: 'ots',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        shotLocalFrame: 30,
        shotTotalFrames: 120,
        globalFrame: 30,
        fps: 30,
        subjectFeetWorld: [cMark[0], 0, cMark[1]],
        headTopWorldY: realHeadTopY,
        headRadiusM: actor1.getHeadRadiusMeters(),
        subjectYawRad: actor1.root.rotation.y,
        secondarySubjectWorld: [pMark[0], 0, pMark[1]],
        actorCount: 2,
        roomBounds: bounds,
        clampCamVolume: sp.camVolume.length > 0 ? (pos) => clampToCamVolume(sp, pos) : null,
        cameraParams: null,
        furnitureMeshes: obs.furnitureMeshes,
        wallMeshes: obs.wallMeshes,
      });
      built.setCutawayWalls(ev.blockingWalls as Parameters<typeof built.setCutawayWalls>[0]);

      const grp = new THREE.Group();
      grp.add(built.root);
      grp.add(actor1.root);
      grp.add(actor2.root);
      const idMask = analyzeIdMaskOcclusion({
        sceneRoot: grp,
        primaryActorRoot: actor1.root,
        primaryActorId: 'host_meocam',
        camera: cam,
        width: tw,
        height: th,
      });
      (row as { rasterFgAreaPct?: number }).rasterFgAreaPct = idMask.foregroundMaxAreaPct;
      (row as { rasterFaceOccPct?: number }).rasterFaceOccPct = idMask.faceOcclusionPct;
      otsTiles.push({ rgba: idMask.fullRaster.rgba, width: tw, height: th });
      otsTiles.push({ rgba: idMask.idMaskRgba, width: tw, height: th });
      grp.remove(built.root);
      built.dispose();
    }
    if (otsTiles.length > 0) {
      const composed = composeContactSheet(otsTiles, 4);
      const outPath = path.join(outDir, 'camera-matrix-ots-9x16.png');
      fs.writeFileSync(outPath, encodeRgbaToPng(composed.rgba, composed.width, composed.height));
      contactSheets.push(path.relative(process.cwd(), outPath));
    }
  }

  const ots9x16 = otsRows.filter((r) => r.aspect === '9x16');
  const ots16x9 = otsRows.filter((r) => r.aspect === '16x9');
  const p9Count = ots9x16.filter((r) => r.fgBboxExceeds25Pct).length;
  const p16Count = ots16x9.filter((r) => r.fgBboxExceeds25Pct).length;
  const p9Down = ots9x16.filter((r) => r.downgradedToSingle).length;
  const p16Down = ots16x9.filter((r) => r.downgradedToSingle).length;

  const report: CameraMatrixReport = {
    totalScenes: sceneEntries.length,
    generatedAt: new Date().toISOString(),
    framingSummary,
    intentSummary,
    otsSummary: {
      scenesTotal: sceneEntries.length,
      portrait9x16DowngradedCount: p9Down,
      portrait9x16FgCloserAndOver25Count: p9Count,
      portrait9x16MeanFgBboxPct: Number(
        (ots9x16.reduce((s, r) => s + r.fgBboxAreaPct, 0) / Math.max(1, ots9x16.length)).toFixed(2)
      ),
      landscape16x9DowngradedCount: p16Down,
      landscape16x9FgCloserAndOver25Count: p16Count,
      landscape16x9MeanFgBboxPct: Number(
        (ots16x9.reduce((s, r) => s + r.fgBboxAreaPct, 0) / Math.max(1, ots16x9.length)).toFixed(2)
      ),
      rows: otsRows,
    },
    modeMoveSummary,
    contactSheets,
  };

  if (writeArtifacts) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'camera-matrix.json'),
      JSON.stringify(report, null, 2),
      'utf8'
    );

    const md: string[] = [
      '# GĐ0 — Camera Matrix Baseline Report (37 Scenes)',
      '',
      `Total canonical scenes evaluated: **${report.totalScenes}**`,
      '',
      '## 1. Framing Height Ratio (Standing, 9:16 vs 16:9 — R22)',
      '',
      '| Framing | Aspect | Actors | Mean Subject H/Frame | Min | Max | Wall Clamp % |',
      '|---|---|---:|---:|---:|---:|---:|',
    ];
    for (const r of framingSummary.filter((x) => x.posture === 'standing')) {
      md.push(
        `| ${r.framing} | ${r.aspect} | ${r.actorCount} | ${r.meanSubjectHeightFrac} | ${r.minSubjectHeightFrac} | ${r.maxSubjectHeightFrac} | ${r.wallClampPct}% |`
      );
    }

    md.push(
      '',
      '## 2. Intent Height Ratio & 4s Displacement (R23)',
      '',
      '| Intent | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) | Wall Clamp % |',
      '|---|---|---:|---:|---:|'
    );
    for (const r of intentSummary) {
      md.push(
        `| ${r.intent} | ${r.aspect} | ${r.meanSubjectHeightFrac} | ${r.meanDisp4sM} | ${r.wallClampPct}% |`
      );
    }

    md.push(
      '',
      '## 3. OTS Two-Actor Foreground Coverage (R18 / R24)',
      '',
      `- **9:16**: **${p9Count}/${sceneEntries.length}** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **${report.otsSummary.portrait9x16MeanFgBboxPct}%**).`,
      `- **16:9**: **${p16Count}/${sceneEntries.length}** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **${report.otsSummary.landscape16x9MeanFgBboxPct}%**).`,
      '',
      '## 4. Camera Modes & Moves (10-Scene Sample)',
      '',
      '| Kind | Name | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) |',
      '|---|---|---|---:|---:|'
    );
    for (const r of modeMoveSummary) {
      md.push(`| ${r.kind} | ${r.name} | ${r.aspect} | ${r.meanSubjectHeightFrac} | ${r.meanDisp4sM} |`);
    }

    md.push('', '## 5. Contact Sheets', '');
    for (const s of contactSheets) md.push(`- \`${s}\``);

    fs.writeFileSync(path.join(outDir, 'camera-matrix.md'), md.join('\n') + '\n', 'utf8');
  }

  return report;
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('camera-matrix');

if (isMain) {
  const outIdx = process.argv.indexOf('--out-dir');
  const customOutDir = outIdx >= 0 && process.argv[outIdx + 1] ? path.resolve(process.argv[outIdx + 1]!) : undefined;
  const rep = runCameraMatrix({ writeArtifacts: true, outputDir: customOutDir });
  const standing9x16 = rep.framingSummary.filter((r) => r.aspect === '9x16' && r.posture === 'standing');
  console.log('[camera:matrix] 9:16 Standing Framing Ratios (R22):');
  for (const r of standing9x16) {
    console.log(`  ${r.framing.padEnd(18)} meanH=${r.meanSubjectHeightFrac} (min=${r.minSubjectHeightFrac}, max=${r.maxSubjectHeightFrac})`);
  }
  console.log('[camera:matrix] 9:16 Intent Ratios & 4s Disp (R23):');
  for (const r of rep.intentSummary.filter((x) => x.aspect === '9x16')) {
    console.log(`  ${r.intent.padEnd(18)} meanH=${r.meanSubjectHeightFrac}, disp4s=${r.meanDisp4sM}m`);
  }
  console.log(
    `[camera:matrix] OTS 9:16 (R24): downgraded=${rep.otsSummary.portrait9x16DowngradedCount}/${rep.totalScenes}, >25% fg=${rep.otsSummary.portrait9x16FgCloserAndOver25Count}/${rep.totalScenes} (mean=${rep.otsSummary.portrait9x16MeanFgBboxPct}%)`
  );
  console.log(
    `[camera:matrix] OTS 16:9 (R24): downgraded=${rep.otsSummary.landscape16x9DowngradedCount}/${rep.totalScenes}, >25% fg=${rep.otsSummary.landscape16x9FgCloserAndOver25Count}/${rep.totalScenes} (mean=${rep.otsSummary.landscape16x9MeanFgBboxPct}%)`
  );
  console.log(`[camera:matrix] Contact sheets: ${rep.contactSheets.join(', ')}`);
}
