import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import { rasterizeScene } from '../../studio-core/src/world/rasterizer';
import { getCameraPresetById, CAMERA_PRESETS } from '../../studio-core/src/camera/presets';
import { evaluateCameraGates } from '../../studio-core/src/camera/qa/cameraGates';
import { buildSceneV3 } from '../../studio-core/src/scene/buildScene';
import { createScaledActorMannequin } from '../../studio-core/src/camera/subjects';
import { applySolvedShotAtFrame } from '../../studio-core/src/camera/applySolvedShot';
import {
  DEV_CAMERA_LOGIC_DEMO_SPECS,
  evaluateShotRunnerAtFrame,
  solveSequenceSchedule,
} from '../../studio-core/src/engine/ShotRunner';

describe('K10 — Camera V3 Full Gate Suite (K-G1…K-G12)', () => {
  it('enforces strict preset ID lookup (Rule 5) and exposes >= 16 presets (4 UI slots + 12 cinematic)', () => {
    expect(CAMERA_PRESETS.length).toBeGreaterThanOrEqual(16);
    expect(CAMERA_PRESETS.filter((p) => p.isUiSlot).length).toBe(4);
    expect(() => getCameraPresetById('invalid_preset_id')).toThrow();
  });

  it('renders Dev-CameraLogicDemo deterministically with identical keyframe & pixel frame hashes across 2 runs', () => {
    const seq1 = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed: 245 });
    const seq2 = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed: 245 });
    expect(seq1.sequenceHash).toBe(seq2.sequenceHash);
    expect(seq1.schedule.length).toBeGreaterThanOrEqual(12);
    expect(seq1.audit.violations).toHaveLength(0);

    // Pixel-level frame hash determinism on sample shot frame
    const renderSampleHash = () => {
      const state = evaluateShotRunnerAtFrame(seq1.schedule, 150);
      const built = buildSceneV3(state.activeShot.spec.scene, {
        seed: 245,
        timeOfDay: state.activeShot.spec.time,
        enableShadows: false,
      });
      for (const s of state.activeShot.spec.subjects) {
        built.root.add(createScaledActorMannequin(built.spec, s).group);
      }
      const cam = new THREE.PerspectiveCamera(40, 16 / 9, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
      applySolvedShotAtFrame({
        camera: cam,
        solved: state.activeShot.solved,
        localFrame: state.activeLocalFrame,
        setCutawayWalls: (w) => built.setCutawayWalls(w),
      });
      const ls = built.getLightingState();
      const r = rasterizeScene(built.root, cam, {
        width: 160,
        height: 90,
        clearColorHex: ls.clearColorHex,
        keyDir: ls.keyDir,
      });
      built.dispose();
      return r.metrics.frameHash;
    };

    expect(renderSampleHash()).toBe(renderSampleHash());
  });

  it('passes all 12 Camera QA Gates (K-G1…K-G12) across all canonical scenes × 16 presets × 2 aspects and writes camera-report.md', () => {
    const report = evaluateCameraGates({ seed: 245 });
    const failed = report.gates.filter((g) => !g.passed);

    // Always write camera-report.md so measured matrix is inspectable
    const md: string[] = [
      '# K10 — Camera V3 Automated QA Report (K-G1…K-G12)',
      '',
      '## Gate Summary',
      '',
      '| Gate | Check | Value | Threshold | Status | Detail |',
      '|---|---|---|---|---|---|',
    ];
    for (const g of report.gates) {
      md.push(
        `| ${g.id} | ${g.title} | ${g.value} | ${g.threshold} | ${g.passed ? 'PASS' : 'FAIL'} | ${g.detail} |`
      );
    }
    md.push(
      '',
      `## Preset × Scene × Aspect Matrix (${report.matrix.length} cells)`,
      '',
      '| Scene | Preset | Aspect | FOV | Clearance | Collision Step | K-G1..5 & K-G12 |',
      '|---|---|---|---:|---:|---|---|'
    );
    for (const c of report.matrix) {
      md.push(
        `| ${c.sceneId} | ${c.presetId} | ${c.aspect} | ${c.fov}° | ${c.minClearanceM.toFixed(2)}m | ${c.collisionStep} | ${c.passed ? 'PASS' : 'FAIL: ' + c.issues.join('; ')} |`
      );
    }
    if (process.env.WRITE_AUDIT_DOCS === '1') {
      fs.mkdirSync(path.resolve('docs/scene-camera'), { recursive: true });
      fs.writeFileSync(path.resolve('docs/scene-camera/camera-report.md'), md.join('\n') + '\n', 'utf8');
    }

    expect(
      failed,
      `Failed Camera Gates: ${failed.map((f) => `${f.id}(${f.value}: ${f.detail})`).join(' | ')}`
    ).toHaveLength(0);
  }, 60_000);
});
