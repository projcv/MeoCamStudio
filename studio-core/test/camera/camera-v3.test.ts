/**
 * K1–K10 CAMERA V3 GATE TESTS (K-G1 .. K-G12)
 */

import { describe, it, expect } from 'vitest';
import { CANONICAL_SCENE_IDS } from '../../src/scene/scene.tokens';
import { buildSceneV3 } from '../../src/scene/build/buildSceneV3';
import { solveShot } from '../../src/camera/solveShot';
import {
  ALL_CAMERA_PRESET_IDS,
  UI_SLOT_PRESET_IDS,
  buildPresetShotSpec,
} from '../../src/camera/presets';
import { validateShotSequence } from '../../src/camera/validate/sequence';
import {
  DEV_CAMERA_LOGIC_DEMO,
  compileShotSequence,
  renderSequenceSampleHashes,
} from '../../src/engine/ShotRunner';

describe('Camera v3 (K1–K10) Gates K-G1..K-G12', () => {
  it('K8 / K-G1..K-G5 / K-G10: all 4 UI slots x 6 scenes solve cleanly for BOTH 16:9 and 9:16', () => {
    for (const sceneId of CANONICAL_SCENE_IDS) {
      const built = buildSceneV3(sceneId);
      for (const aspect of ['16:9', '9:16'] as const) {
        for (const presetId of UI_SLOT_PRESET_IDS) {
          const solved = solveShot(buildPresetShotSpec({ presetId, sceneId, aspect }), {
            builtScene: built,
          });
          expect(solved.pass, `${sceneId}/${presetId}/${aspect}: ${solved.errors.join(' | ')}`).toBe(true);
          expect(solved.collision.minClearanceM).toBeGreaterThanOrEqual(0.35 - 1e-3);
          expect(solved.framing.minFaceVisiblePct).toBeGreaterThanOrEqual(95);
        }
      }
      built.dispose();
    }
  });

  it('K8 / K-G10: all 16 cinematic presets solve independently for 16:9 and 9:16 (distinct 9:16 framing, zero crop)', () => {
    const built = buildSceneV3('old_study');
    for (const presetId of ALL_CAMERA_PRESET_IDS) {
      const s169 = solveShot(buildPresetShotSpec({ presetId, sceneId: 'old_study', aspect: '16:9' }), {
        builtScene: built,
      });
      const s916 = solveShot(buildPresetShotSpec({ presetId, sceneId: 'old_study', aspect: '9:16' }), {
        builtScene: built,
      });
      expect(s169.pass, `16:9 ${presetId}: ${s169.errors.join(' | ')}`).toBe(true);
      expect(s916.pass, `9:16 ${presetId}: ${s916.errors.join(' | ')}`).toBe(true);
    }
    // 9:16 portrait pulls back farther for two-shot / wide subjects rather than cropping edges!
    const two169 = solveShot(
      buildPresetShotSpec({ presetId: 'profile_two_shot', sceneId: 'old_study', aspect: '16:9' }),
      { builtScene: built }
    );
    const two916 = solveShot(
      buildPresetShotSpec({ presetId: 'profile_two_shot', sceneId: 'old_study', aspect: '9:16' }),
      { builtScene: built }
    );
    expect(two916.C.distanceTo(two916.focusPointWorld)).toBeGreaterThan(
      two169.C.distanceTo(two169.focusPointWorld)
    );
    // Strict lookup throws on unknown preset (Law 5)
    expect(() => buildPresetShotSpec({ presetId: 'nonexistent_preset', sceneId: 'old_study' })).toThrow();
    built.dispose();
  });

  it('K5 / K-G4: collision solver resolves tight wall placements via FOV pull-in, azimuth sweep, or cutaway', () => {
    const built = buildSceneV3('corridor_night');
    const solved = solveShot(
      {
        shot_id: 'tight_corridor_side',
        scene: 'corridor_night',
        subjects: [{ id: 'lead', mark: 'center' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'WS',
        angle: { azimuth: 85, elevation: 4, dutch: 0 }, // tries to place camera outside narrow 1.6m corridor wall!
        constraints: { allowCutaway: true, stayInCamVolume: true, respectRule180: false, respectRule30: false },
      },
      { builtScene: built }
    );
    expect(solved.collision.pass, solved.collision.error).toBe(true);
    expect(solved.collision.minClearanceM).toBeGreaterThanOrEqual(0.35 - 1e-3);
    expect(solved.collision.fallbackApplied).not.toBe('none');
    built.dispose();
  });

  it('K7 / K-G6 & K-G7: sequence validator catches intentional 180° axis crossing and 30° jump cut', () => {
    const built = buildSceneV3('village_yard_dusk');
    const shotA = solveShot(
      {
        shot_id: 'bad_axis_1',
        scene: 'village_yard_dusk',
        subjects: [
          { id: 'A', mark: 'center', facing: 'to_partner' },
          { id: 'B', mark: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'subject', primary: 'A' },
        scale: 'MS',
        angle: { azimuth: -30, elevation: 2, dutch: 0 },
        axis: { pair: ['A', 'B'], side: 1 },
      },
      { builtScene: built }
    );
    // Crosses to side -1!
    const shotB = solveShot(
      {
        shot_id: 'bad_axis_2',
        scene: 'village_yard_dusk',
        subjects: [
          { id: 'A', mark: 'center', facing: 'to_partner' },
          { id: 'B', mark: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'subject', primary: 'B' },
        scale: 'MS',
        angle: { azimuth: -30, elevation: 2, dutch: 0 },
        axis: { pair: ['A', 'B'], side: -1 },
      },
      { builtScene: built }
    );
    const badAxisReport = validateShotSequence([shotA, shotB]);
    expect(badAxisReport.kG6AxisPass).toBe(false);

    // Jump cut: same subject, same scale, angle change < 30°
    const jump1 = solveShot(
      {
        shot_id: 'jump_1',
        scene: 'village_yard_dusk',
        subjects: [{ id: 'A', mark: 'center' }],
        focus: { type: 'subject', primary: 'A' },
        scale: 'MS',
        angle: { azimuth: 20, elevation: 2, dutch: 0 },
      },
      { builtScene: built }
    );
    const jump2 = solveShot(
      {
        shot_id: 'jump_2',
        scene: 'village_yard_dusk',
        subjects: [{ id: 'A', mark: 'center' }],
        focus: { type: 'subject', primary: 'A' },
        scale: 'MS',
        angle: { azimuth: 32, elevation: 2, dutch: 0 },
      },
      { builtScene: built }
    );
    const badJumpReport = validateShotSequence([jump1, jump2]);
    expect(badJumpReport.kG7Rule30Pass).toBe(false);
    built.dispose();
  });

  it('K9 / K-G6..K-G12: Dev-CameraLogicDemo (12 shots) passes all gates in 16:9 & 9:16 with bit-identical render hash across 2 runs', () => {
    const seq169 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '16:9');
    const seq916 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '9:16');

    expect(seq169.segments.length).toBeGreaterThanOrEqual(12);
    expect(
      seq169.allShotsPass,
      seq169.segments.filter((s) => !s.solved.pass).map((s) => `${s.solved.spec.shot_id}: ${s.solved.errors.join('; ')}`).join('\n')
    ).toBe(true);
    expect(
      seq169.sequenceValidation.pass,
      JSON.stringify(seq169.sequenceValidation.violations)
    ).toBe(true);
    expect(
      seq916.allShotsPass,
      seq916.segments.filter((s) => !s.solved.pass).map((s) => `${s.solved.spec.shot_id}: ${s.solved.errors.join('; ')}`).join('\n')
    ).toBe(true);
    expect(
      seq916.sequenceValidation.pass,
      JSON.stringify(seq916.sequenceValidation.violations)
    ).toBe(true);

    // K-G12 Determinism: 2 independent runs yield identical sequenceHash AND identical rendered frame hashes
    const seq169b = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '16:9');
    expect(seq169b.sequenceHash).toBe(seq169.sequenceHash);

    const r1 = renderSequenceSampleHashes(seq169, 120, 68);
    const r2 = renderSequenceSampleHashes(seq169b, 120, 68);
    expect(r1.combinedHash).toBe(r2.combinedHash);
    expect(r1.frameHashes).toEqual(r2.frameHashes);
  });
});
