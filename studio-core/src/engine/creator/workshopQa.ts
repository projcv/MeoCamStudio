import * as THREE from 'three';
import { CHARACTER_PRESETS } from '../../content/characters/presets';
import { getSceneSpecById } from '../../content/scenes/presets';
import type { CharacterSpec } from '../../schemas/v2';
import { metersToWorld } from '../../tokens/scale';
import {
  ALL_WORKSHOP_PRESETS,
  WORKSHOP,
  type WorkshopMode,
  type WorkshopPresetId,
} from '../../tokens/workshop';
import { Actor3DRig } from '../Actor3D';
import { evaluateActionPose } from '../actions';
import { buildSceneFromSpec } from '../scene/SceneBuilder';
import {
  OcclusionFadeController,
  measureContextOcclusionRatio,
} from './occlusionFade';
import {
  applyWorkshopCamera,
  computeWorkshopCameraPose,
  projectBoxMetrics,
  type WorkshopCameraInput,
} from './workshopCamera';

export const WORKSHOP_QA_YAWS = [0, -45, 45, -90, 90, 180] as const;

export interface GateG22SampleResult {
  characterId: string;
  presetId: WorkshopPresetId;
  yawDeg: number;
  withinMargin: boolean;
  minMarginFrac: number;
  heightFrac: number;
  occludedRatio: number;
  pass: boolean;
  reasons: string[];
}

export interface GateG22Summary {
  mode: WorkshopMode;
  pass: boolean;
  totalChecks: number;
  passedChecks: number;
  maxOccludedRatio: number;
  failures: GateG22SampleResult[];
}

export interface GateG22ContextOptions {
  actorPosition?: readonly [number, number, number];
  contextBounds?: WorkshopCameraInput['contextBounds'];
  measureOcclusion?: (
    camera: THREE.PerspectiveCamera,
    fullBbox: THREE.Box3,
    targetBbox: THREE.Box3
  ) => number;
}

/**
 * Evaluates Gate G22 (Character Workshop Framing & Occlusion) across 6 presets × 6 turnaround yaws.
 */
export function evaluateGateG22ForCharacter(
  spec: CharacterSpec,
  mode: WorkshopMode,
  contextOptions?: GateG22ContextOptions
): GateG22SampleResult[] {
  const rig = new Actor3DRig({
    characterId: spec.id,
    outfitId: spec.id,
    variant: spec.body.type,
    isHost: spec.archetype === 'cat_host',
    qualityTier: 'mid',
    spec,
  });

  const actorPos = contextOptions?.actorPosition ?? [0, 0, 0];
  rig.root.position.set(actorPos[0], actorPos[1], actorPos[2]);

  const poseEval = evaluateActionPose('idle', 0, {
    fps: 24,
    mood: 'neutral',
    characterId: rig.characterId,
    isTalking: false,
    hasProp: false,
  });
  rig.applyPose(poseEval, { frame: 0, fps: 24, mood: 'neutral' });

  const camera = new THREE.PerspectiveCamera(WORKSHOP.camera.fovDeg, 16 / 9, 0.1, 100);
  const results: GateG22SampleResult[] = [];
  const maxOcclusion = mode === 'studio' ? 0 : 0.05;

  for (const preset of ALL_WORKSHOP_PRESETS) {
    for (const yawDeg of WORKSHOP_QA_YAWS) {
      rig.root.rotation.set(0, THREE.MathUtils.degToRad(yawDeg), 0);
      rig.root.updateMatrixWorld(true);

      const camPose = computeWorkshopCameraPose({
        actorRoot: rig.root,
        boundsRoot: rig.squashRoot,
        presetId: preset.id,
        aspect: 16 / 9,
        contextBounds: mode === 'context' ? contextOptions?.contextBounds : undefined,
      });
      applyWorkshopCamera(camera, camPose);

      const metrics = projectBoxMetrics(camPose.targetBbox, camera, WORKSHOP.fit.margin);
      const reasons: string[] = [];

      if (!metrics.withinMargin) {
        reasons.push(
          `margin=${(metrics.minMarginFrac * 100).toFixed(1)}% < ${(WORKSHOP.fit.margin * 100).toFixed(0)}%`
        );
      }

      if (preset.id === 'full') {
        const [minFill, maxFill] = WORKSHOP.fit.fullBodyFrac;
        if (metrics.heightFrac < minFill || metrics.heightFrac > maxFill) {
          reasons.push(
            `fullHeight=${(metrics.heightFrac * 100).toFixed(1)}% not in [${minFill * 100}%, ${maxFill * 100}%]`
          );
        }
      } else if (preset.id === 'face') {
        if (metrics.heightFrac < WORKSHOP.fit.faceHeadFrac) {
          reasons.push(
            `faceHeight=${(metrics.heightFrac * 100).toFixed(1)}% < ${WORKSHOP.fit.faceHeadFrac * 100}%`
          );
        }
      }

      const occludedRatio =
        mode === 'context' && contextOptions?.measureOcclusion
          ? contextOptions.measureOcclusion(camera, camPose.fullBbox, camPose.targetBbox)
          : 0;

      if (occludedRatio > maxOcclusion + 1e-6) {
        reasons.push(
          `occluded=${(occludedRatio * 100).toFixed(1)}% > ${(maxOcclusion * 100).toFixed(0)}%`
        );
      }

      results.push({
        characterId: spec.id,
        presetId: preset.id,
        yawDeg,
        withinMargin: metrics.withinMargin,
        minMarginFrac: Number(metrics.minMarginFrac.toFixed(4)),
        heightFrac: Number(metrics.heightFrac.toFixed(4)),
        occludedRatio: Number(occludedRatio.toFixed(4)),
        pass: reasons.length === 0,
        reasons,
      });
    }
  }

  return results;
}

/**
 * Runs Gate G22 across all 9 canonical CHARACTER_PRESETS.
 */
export function runWorkshopGateG22(
  mode: WorkshopMode = 'studio',
  contextOptions?: GateG22ContextOptions,
  presets: readonly CharacterSpec[] = CHARACTER_PRESETS
): GateG22Summary {
  const all: GateG22SampleResult[] = [];
  for (const spec of presets) {
    all.push(...evaluateGateG22ForCharacter(spec, mode, contextOptions));
  }
  const failures = all.filter((r) => !r.pass);
  const maxOccludedRatio = all.reduce((acc, r) => Math.max(acc, r.occludedRatio), 0);
  return {
    mode,
    pass: failures.length === 0,
    totalChecks: all.length,
    passedChecks: all.length - failures.length,
    maxOccludedRatio: Number(maxOccludedRatio.toFixed(4)),
    failures,
  };
}

/**
 * Runs Gate G22 in context mode inside `sceneId` (default `old_study`) with wall_4th hiding,
 * 9-point OcclusionFadeController, and room collision clamping, then restores all meshes.
 */
export function runWorkshopGateG22Context(
  sceneId: string = 'old_study',
  presets: readonly CharacterSpec[] = CHARACTER_PRESETS
): GateG22Summary & { fadedCountAfterReset: number } {
  const spec = getSceneSpecById(sceneId);
  const built = buildSceneFromSpec(spec, 'dusk', spec.seed, 'mid');
  const controller = new OcclusionFadeController();

  const [wM, hM, dM] = spec.shell.size_m;
  const halfW = metersToWorld(wM) * 0.5;
  const hW = metersToWorld(hM);
  const halfD = metersToWorld(dM) * 0.5;
  const centerMark = built.stageMarksWorld.center ?? [0, 0, 0.25];

  const summary = runWorkshopGateG22(
    'context',
    {
      actorPosition: centerMark,
      contextBounds: {
        minX: -halfW,
        maxX: halfW,
        minY: 0,
        maxY: hW,
        minZ: -halfD,
        maxZ: halfD,
        obstacles: built.navObstacles,
      },
      measureOcclusion: (camera, fullBbox, targetBbox) =>
        measureContextOcclusionRatio(camera, fullBbox, targetBbox, built.group, controller),
    },
    presets
  );

  controller.resetAll();
  return {
    ...summary,
    fadedCountAfterReset: controller.getFadedMeshCount(),
  };
}
