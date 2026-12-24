import { describe, it, expect } from 'vitest';
import type { Shot } from '../../studio-core/src/schemas/index';
import {
  compileCameraBeats,
  computeActorBodyAnchors,
  cruiseProgress,
  evaluateOtsEligibility,
  inferCameraMotivation,
  isWideOrRoundBodyType,
} from '../../studio-core/src/camera/cameraDirector';

function makeShot(overrides: Partial<Shot> & { shot_id: string }): Shot {
  return {
    env: 'cafe_interior',
    time: { start_frame: 0, end_frame: 72, start_sec: 0, end_sec: 3, duration_sec: 3 },
    speaker: 'host_meocam',
    text: 'Xin chào mọi người.',
    mood: 'neutral',
    camera_intent: 'readable_action',
    action: 'idle',
    visual: 'host',
    ...overrides,
  } as Shot;
}

describe('GĐ3 — Cinematic Camera Director contracts', () => {
  it('groups consecutive same-scene, same-speaker compatible shots into one continuous beat (§3.1)', () => {
    const s1 = makeShot({ shot_id: 'S01', env: 'cafe_interior', speaker: 'host_meocam', camera_intent: 'readable_action' });
    const s2 = makeShot({ shot_id: 'S02', env: 'cafe_interior', speaker: 'host_meocam', camera_intent: 'readable_action' });
    const s3 = makeShot({ shot_id: 'S03', env: 'cafe_interior', speaker: 'guest_a', camera_intent: 'reaction' });

    const { beats, beatByShotIndex } = compileCameraBeats(
      [
        { index: 0, shot: s1, startFrame: 0, endFrame: 72 },
        { index: 1, shot: s2, startFrame: 72, endFrame: 144 },
        { index: 2, shot: s3, startFrame: 144, endFrame: 216 },
      ],
      24
    );

    expect(beats).toHaveLength(2);
    expect(beats[0]!.continuousMotion).toBe(true);
    expect(beats[0]!.shotIds).toEqual(['S01', 'S02']);
    expect(beats[1]!.continuousMotion).toBe(false);
    expect(beatByShotIndex.get(0)?.beatId).toBe(beatByShotIndex.get(1)?.beatId);
    expect(beatByShotIndex.get(2)?.beatId).not.toBe(beatByShotIndex.get(0)?.beatId);
  });

  it('starts a new beat on staging shifts (walk/sit/lie_down) or dramatic angle contrast (§3.1)', () => {
    const s1 = makeShot({ shot_id: 'S01', camera_intent: 'establishing_wide' });
    const s2 = makeShot({ shot_id: 'S02', camera_intent: 'reaction' });
    const s3 = makeShot({ shot_id: 'S03', action: 'walk', camera_intent: 'readable_action' });

    const { beats } = compileCameraBeats(
      [
        { index: 0, shot: s1, startFrame: 0, endFrame: 72 },
        { index: 1, shot: s2, startFrame: 72, endFrame: 144 },
        { index: 2, shot: s3, startFrame: 144, endFrame: 216 },
      ],
      24
    );

    expect(beats).toHaveLength(3);
  });

  it('infers dramatic camera motivation accurately (§3.1)', () => {
    expect(inferCameraMotivation(makeShot({ shot_id: 'S1', camera_intent: 'establishing_wide' }), false)).toBe('establish');
    expect(inferCameraMotivation(makeShot({ shot_id: 'S2', camera_intent: 'insert' }), false)).toBe('insert');
    expect(inferCameraMotivation(makeShot({ shot_id: 'S3', camera_intent: 'reveal_pullback' }), false)).toBe('reveal');
    expect(inferCameraMotivation(makeShot({ shot_id: 'S4', camera_intent: 'reaction', mood: 'surprised' }), false)).toBe('emphasis');
    expect(inferCameraMotivation(makeShot({ shot_id: 'S5', camera_intent: 'readable_action', action: 'walk' }), false)).toBe('follow');
    expect(inferCameraMotivation(makeShot({ shot_id: 'S6', camera_intent: 'readable_action' }), true)).toBe('establish');
  });

  it('computes posture-aware anatomical body anchors for standing, seated, and lying (§3.4)', () => {
    const standing = computeActorBodyAnchors({
      feetWorld: [0, 0, 0],
      yawRad: 0,
      standingHeightM: 1.7,
      headRadiusM: 0.25,
    });
    const seated = computeActorBodyAnchors({
      feetWorld: [0, 0, 0],
      yawRad: 0,
      standingHeightM: 1.7,
      headRadiusM: 0.25,
      sitBlend: 1,
      seatSurfaceY: 0.45,
    });
    const lying = computeActorBodyAnchors({
      feetWorld: [0, 0, 0],
      yawRad: 0,
      standingHeightM: 1.7,
      headRadiusM: 0.25,
      lieBlend: 1,
      lieMode: 'supine',
      bedSurfaceY: 0.5,
    });

    expect(standing.posture).toBe('standing');
    expect(seated.posture).toBe('seated');
    expect(lying.posture).toBe('lying');
    expect(seated.headTopWorld[1]).toBeLessThan(standing.headTopWorld[1]);
    expect(lying.verticalHeightM).toBeLessThan(seated.verticalHeightM);
    expect(lying.bodyLengthM).toBeGreaterThan(lying.verticalHeightM);
  });

  it('defaults OTS OFF on 9:16 and logs an explicit downgrade (§3.3)', () => {
    const primary = computeActorBodyAnchors({
      feetWorld: [0, 0, 0],
      yawRad: 0,
      standingHeightM: 1.7,
      headRadiusM: 0.24,
    });
    const res = evaluateOtsEligibility({
      shotId: 'S01',
      aspect: '9x16',
      primaryAnchors: primary,
      partnerCapsule: {
        id: 'guest_a',
        feetWorld: [0, 0, 1.8],
        headWorld: [0, 1.45, 1.8],
        chestWorld: [0, 1.0, 1.8],
        headRadiusM: 0.24,
        bodyRadiusM: 0.22,
        yawRad: Math.PI,
        posture: 'standing',
      },
    });

    expect(res.allowed).toBe(false);
    expect(res.downgradeLog).not.toBeNull();
    expect(res.fallbackIntent).toBe('readable_action');
  });

  it('rejects OTS on wide/round body types (§3.3)', () => {
    expect(isWideOrRoundBodyType('chubby')).toBe(true);
    expect(isWideOrRoundBodyType('potbelly')).toBe(true);
    expect(isWideOrRoundBodyType('slim')).toBe(false);
  });

  it('cruiseProgress maintains non-zero boundary velocity and monotonic range (§3.5)', () => {
    expect(cruiseProgress(0)).toBe(0);
    expect(cruiseProgress(1)).toBe(1);
    const eps = 1e-4;
    const vStart = (cruiseProgress(eps) - cruiseProgress(0)) / eps;
    const vMid = (cruiseProgress(0.5 + eps) - cruiseProgress(0.5 - eps)) / (2 * eps);
    expect(vStart / vMid).toBeGreaterThanOrEqual(0.7);
    expect(cruiseProgress(0.25, true)).toBeCloseTo(0.25, 6);
  });
});
