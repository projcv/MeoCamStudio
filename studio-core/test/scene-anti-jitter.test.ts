/**
 * SCENE ANTI-JITTER REGRESSION SUITE
 * Locks in fixes for all 5 root causes of background/scene jitter:
 *   1. Same-speaker continuity yo-yo pumping between consecutive lines
 *   2. Non-30fps export (15fps/24fps) & minor preview frame-gap spring snaps
 *   3. Subtle FOV zoom stair-stepping (> 0.01 deg threshold)
 *   4. 2-frame random paper grain background crawl/flicker
 *   5. Live-animated head-bounce shifting vertical camera framing between shots
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
  type ShotCameraRequest,
} from '../src/engine/CinematicCameraController';
import { evaluateStylizedPostState } from '../src/engine/style/post';
import { Actor3DRig } from '../src/engine/Actor3D';
import { evaluateActionPose } from '../src/engine/actions';
import { buildSceneV3 } from '../../src/scene/buildScene';

function makeBaseReq(
  overrides: Partial<ShotCameraRequest> & {
    shotId: string;
    shotLocalFrame: number;
    globalFrame: number;
  }
): ShotCameraRequest {
  return {
    env: 'old_study',
    aspect: '9x16',
    intent: 'readable_action',
    speaker: 'host_meocam',
    partner: null,
    shotTotalFrames: 60,
    fps: 30,
    subjectFeetWorld: [0, 0, 0],
    headTopWorldY: 1.9,
    headRadiusM: 0.36,
    subjectYawRad: 0,
    secondarySubjectWorld: null,
    targetWorldOverride: null,
    actorCount: 1,
    roomBounds: { minX: -2.1, maxX: 2.1, minY: 0.45, maxY: 2.8, minZ: -1.8, maxZ: 1.8 },
    clampCamVolume: null,
    furnitureMeshes: [],
    wallMeshes: [],
    ...overrides,
  };
}

describe('Scene Anti-Jitter Regression Suite (5 Root Causes)', () => {
  it('1. Same-speaker 4-line monologue chains smoothly without backward yo-yo pumping or mid-scene snaps', () => {
    const built = buildSceneV3('old_study', { seed: 101, timeOfDay: 'day', enableShadows: false });
    const obstacles = collectSceneCameraObstacles(built.root);
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 120);
    const ctrl = new CinematicCameraController();

    const distances: number[] = [];
    let boundaryBackwardReversals = 0;
    let unintendedSnaps = 0;

    let globalFrame = 0;
    for (let line = 0; line < 4; line++) {
      const distBeforeLine = distances.length > 0 ? distances[distances.length - 1]! : null;
      let maxDistDuringLine = 0;

      for (let f = 0; f < 60; f++) {
        const res = ctrl.evaluateAndApply(
          cam,
          makeBaseReq({
            shotId: `mono_line_${line}`,
            shotLocalFrame: f,
            shotTotalFrames: 60,
            globalFrame,
            furnitureMeshes: obstacles.furnitureMeshes,
            wallMeshes: obstacles.wallMeshes,
          })
        );

        const distXZ = Math.hypot(
          res.position[0] - res.target[0],
          res.position[2] - res.target[2]
        );
        distances.push(distXZ);
        if (distXZ > maxDistDuringLine) maxDistDuringLine = distXZ;

        if (globalFrame > 0 && res.hardCutSnapped) {
          unintendedSnaps++;
        }
        globalFrame++;
      }

      // On lines 1..3 (sameSpeakerContinuity), camera must NEVER pump backward further away
      // than where the previous line ended (allow tiny 2cm spring tolerance).
      if (distBeforeLine !== null && maxDistDuringLine > distBeforeLine + 0.025) {
        boundaryBackwardReversals++;
      }
    }

    built.dispose();
    expect(unintendedSnaps).toBe(0);
    expect(boundaryBackwardReversals).toBe(0);
  });

  it('2. Non-30fps export (15fps/24fps) and 4-frame preview stutters stay sequential with zero spring snap', () => {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
    const ctrl = new CinematicCameraController();

    // Simulate 15fps export (step=2) and a brief 4-frame preview stutter mid-shot
    const sampleFrames = [0, 2, 4, 6, 8, 12, 14, 16, 18, 22, 24, 26];
    let snapsAfterFrame0 = 0;
    let prevPos: THREE.Vector3 | null = null;
    let maxStepJump = 0;

    for (const f of sampleFrames) {
      const res = ctrl.evaluateAndApply(
        cam,
        makeBaseReq({
          shotId: 'export_15fps_shot',
          aspect: '16x9',
          shotLocalFrame: f,
          shotTotalFrames: 60,
          globalFrame: f,
          cameraParams: { dolly: 'in' },
        })
      );
      if (f > 0 && res.hardCutSnapped) snapsAfterFrame0++;
      const cur = new THREE.Vector3(...res.position);
      if (prevPos) {
        maxStepJump = Math.max(maxStepJump, cur.distanceTo(prevPos));
      }
      prevPos = cur;
    }

    expect(snapsAfterFrame0).toBe(0);
    expect(maxStepJump).toBeLessThan(0.35);
  });

  it('3. Subtle FOV dolly/zoom updates smoothly every frame without 0.01-degree stair-step ticks', () => {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
    const ctrl = new CinematicCameraController();

    const fovs: number[] = [];
    // Long gentle zoom (180 frames) where per-frame delta is small (<0.02°/f) to verify continuous updates
    for (let f = 0; f < 180; f++) {
      ctrl.evaluateAndApply(
        cam,
        makeBaseReq({
          shotId: 'subtle_zoom_shot',
          aspect: '16x9',
          shotLocalFrame: f,
          shotTotalFrames: 180,
          globalFrame: f,
          cameraParams: { dolly: 'zoom_in' },
        })
      );
      fovs.push(cam.fov);
    }

    // Count consecutive frames during active mid-ramp (frames 20..160) where camera.fov updated smoothly
    let activeChanges = 0;
    for (let f = 21; f <= 160; f++) {
      if (Math.abs(fovs[f]! - fovs[f - 1]!) > 1e-6) {
        activeChanges++;
      }
    }
    expect(activeChanges).toBeGreaterThanOrEqual(130);
  });

  it('4. Paper grain post overlay stays anchored at (0, 0) across frames 0..120 (zero 2-frame crawl)', () => {
    for (let f = 0; f <= 120; f++) {
      const st = evaluateStylizedPostState(f, 'high', true);
      expect(st.grainOffsetX).toBe(0);
      expect(st.grainOffsetY).toBe(0);
    }
  });

  it('5. Actor3DRig standing head-top height stays invariant across talk/walk/sit/nod/shock_jump poses', () => {
    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'hoodie_orange',
      variant: 'slim_tall',
      qualityTier: 'mid',
    });
    actor.root.scale.setScalar(0.85);
    const baseline = actor.getStandingHeadTopHeightMeters();
    expect(baseline).toBeGreaterThan(1.2);

    const actions = ['talk', 'walk', 'sit', 'nod', 'shock_jump'] as const;
    for (const act of actions) {
      const pose = evaluateActionPose(act, 15, {
        fps: 30,
        mood: 'happy',
        characterId: 'host_meocam',
        isTalking: act === 'talk',
        hasProp: false,
      });
      actor.applyPose(pose, { frame: 15, fps: 30, mood: 'happy' });
      expect(actor.getStandingHeadTopHeightMeters()).toBeCloseTo(baseline, 6);
    }
  });
});
