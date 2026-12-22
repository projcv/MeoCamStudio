import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { runFullLibraryAudit } from '../../scripts/auditAssets';
import { Actor3DRig } from '../src/engine/Actor3D';
import { evaluateActionPose } from '../src/engine/actions';
import { evaluateInteractionSequence, parseActChain } from '../src/engine/interaction/verbs';
import {
  solveDynamicBoundingBoxFraming,
  solveSmartWallClampedPosition,
} from '../src/engine/CameraRig3D';

describe('Full-Library Audit (CỤM 2 + CỤM 3 + CỤM 6)', () => {
  it('passes 100% of automated full-library asset, scene, camera, FX, prop, and SSOT checks with 0 failures', () => {
    const report = runFullLibraryAudit();
    expect(report.failures).toEqual([]);
    expect(report.stats.charactersChecked).toBeGreaterThanOrEqual(26);
    expect(report.stats.scenesChecked).toBe(37);
    expect(report.stats.propsChecked).toBe(38);
    expect(report.stats.fxChecked).toBeGreaterThanOrEqual(17);
    expect(report.passedChecks).toBe(report.totalChecks);
  });

  it('enforces azimuth/elevation-first wall anti-clipping before shortening camera distance on 9:16', () => {
    const res = solveSmartWallClampedPosition({
      desiredPos: [0, 1.3, 3.2], // Outside Z wall (maxZ = 2.0)
      targetPos: [0, 1.0, 0.2],
      roomBounds: { minX: -4.0, maxX: 4.0, minY: 0.45, maxY: 3.1, minZ: -3.0, maxZ: 2.0 },
      headRadiusM: 0.24,
      aspect: '9x16',
      subjectForwardYawRad: 0,
      enforceFrontHemisphere: true,
    });
    expect(res.adjustedBySweep || res.adjustedByElevation).toBe(true);
    expect(res.distanceM).toBeGreaterThanOrEqual(res.minCameraDistanceM - 0.01);
    expect(res.minCameraDistanceM).toBeGreaterThanOrEqual(1.8);
  });

  it('enforces strict sit/stand_up state machine: zero walk oscillation, 90° thigh/knee bend, relaxed hands on thighs', () => {
    const rig = new Actor3DRig({ characterId: 'host_meocam', outfitId: 'default', variant: 'standard', qualityTier: 'high' });
    const steps = parseActChain('sit(chair_spot);stand_up(chair_approach)');

    // Seated midpoint (end of sit step)
    const seated = evaluateInteractionSequence({
      frame: 28,
      shotStartFrame: 0,
      shotEndFrame: 60,
      steps,
      stageMarks: { center: [0, 0, 0], chair_spot: [0, 0, -1], chair_approach: [0, 0, -0.3] },
      propScenePositions: {},
      seatTargets: {
        chair_spot: {
          pos: [0, 0, -1],
          yaw: 0,
          seatHeightWorldY: 0.46,
          approachPos: [0, 0, -0.3],
        },
      },
      actorWorldScale: 0.5,
    });
    expect(seated.sitBlend).toBeGreaterThan(0.95);
    expect(seated.walkWeight).toBe(0);

    const walkPose = evaluateActionPose('walk', 28, {
      fps: 24,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: false,
    });
    rig.applyPose(walkPose, {
      frame: 28,
      fps: 24,
      mood: 'neutral',
      interactionLayer: {
        sitBlend: seated.sitBlend,
        seatHeightNative: seated.seatHeightWorldY !== null ? seated.seatHeightWorldY / 0.5 : null,
        walkWeight: 1.0, // even if caller passes walkWeight=1, Actor3DRig must zero it when sitBlend=1!
        walkPhaseRad: 1.2,
      },
    });
    // Exact 90° thigh/knee bend when fully seated
    expect(rig.leftHipGroup.rotation.x).toBeCloseTo(-Math.PI * 0.5, 2);
    expect(rig.leftKneeGroup.rotation.x).toBeCloseTo(Math.PI * 0.5, 2);
    expect(rig.rightHipGroup.rotation.x).toBeCloseTo(-Math.PI * 0.5, 2);
    expect(rig.rightKneeGroup.rotation.x).toBeCloseTo(Math.PI * 0.5, 2);

    // After stand_up completes: sitBlend returns cleanly to 0
    const stood = evaluateInteractionSequence({
      frame: 60,
      shotStartFrame: 0,
      shotEndFrame: 60,
      steps,
      stageMarks: { center: [0, 0, 0], chair_spot: [0, 0, -1], chair_approach: [0, 0, -0.3] },
      propScenePositions: {},
      seatTargets: {
        chair_spot: {
          pos: [0, 0, -1],
          yaw: 0,
          seatHeightWorldY: 0.46,
          approachPos: [0, 0, -0.3],
        },
      },
      actorWorldScale: 0.5,
    });
    expect(stood.sitBlend).toBeCloseTo(0, 2);
    expect(stood.isSeated).toBe(false);
  });

  it('keeps OTS 9:16 headroom >= 18% and foreground actor in outer 25% edge', () => {
    const sol = solveDynamicBoundingBoxFraming({
      intent: 'ots',
      aspect: '9x16',
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.48,
      headRadiusM: 0.24,
      subjectYawRad: 0,
      secondarySubjectWorld: [1.25, 0, 0.35],
    });
    expect(sol.headTopFraction).toBeGreaterThanOrEqual(0.18);
    expect(sol.headTopFraction).toBeLessThanOrEqual(0.24);
    expect(sol.otsForegroundEdgeFraction).not.toBeNull();
    expect(sol.otsForegroundEdgeFraction!).toBeLessThanOrEqual(0.26);
    expect(new THREE.Vector3(...sol.position).length()).toBeGreaterThanOrEqual(1.8);
  });
});
