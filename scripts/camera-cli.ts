/**
 * CAMERA CLI (Section 7)
 * Supports:
 *   - npm run camera:solve <shot.json>       -> Solve ShotSpec JSON & print { C, T, fov, cutaway, keyframeHash }
 *   - npm run camera:validate [scene|all]    -> Validate framing & collision across all 6 scenes x 4 UI slots x (16:9 + 9:16) + camera-report.md
 *   - npm run camera:collision [scene|all]   -> Stress test collision & cutaway fallback across all 6 scenes x marks x angles
 *   - npm run camera:sequence [demo]         -> Compile & validate Dev-CameraLogicDemo 12-shot dialogue + determinism check
 *   - npm run camera:presets                 -> Validate all 16 presets x 6 scenes x (16:9 + 9:16)
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_SCENE_IDS,
  resolveCanonicalSceneId,
  type CanonicalSceneId,
} from '../studio-core/src/scene/scene.tokens';
import { buildSceneV3 } from '../studio-core/src/scene/build/buildSceneV3';
import { solveShot } from '../studio-core/src/camera/solveShot';
import {
  ALL_CAMERA_PRESET_IDS,
  UI_SLOT_PRESET_IDS,
  buildPresetShotSpec,
} from '../studio-core/src/camera/presets';
import {
  DEV_CAMERA_LOGIC_DEMO,
  compileShotSequence,
  renderSequenceSampleHashes,
} from '../studio-core/src/engine/ShotRunner';
import type { ShotSpecInput } from '../studio-core/src/camera/ShotSpec';

function cmdSolve(args: string[]): void {
  const filePath = args[0];
  let shotInput: ShotSpecInput;
  if (filePath && fs.existsSync(filePath)) {
    shotInput = JSON.parse(fs.readFileSync(filePath, 'utf8')) as ShotSpecInput;
  } else {
    // Default sample shot if no file passed
    shotInput = buildPresetShotSpec({
      presetId: 'desk_medium',
      sceneId: 'old_study',
      aspect: '16:9',
      time: 'dusk',
    });
  }

  const solved = solveShot(shotInput);
  console.log(
    JSON.stringify(
      {
        shot_id: solved.spec.shot_id,
        scene: solved.spec.scene,
        aspect: solved.spec.constraints.aspect,
        C: [Number(solved.C.x.toFixed(3)), Number(solved.C.y.toFixed(3)), Number(solved.C.z.toFixed(3))],
        T: [Number(solved.T.x.toFixed(3)), Number(solved.T.y.toFixed(3)), Number(solved.T.z.toFixed(3))],
        fov: solved.fov,
        cutaway: solved.cutaway,
        fallback: solved.collision.fallbackApplied,
        minClearanceM: solved.collision.minClearanceM,
        faceVisiblePct: solved.framing.minFaceVisiblePct,
        keyframeHash: solved.keyframeHash,
        pass: solved.pass,
        errors: solved.errors,
      },
      null,
      2
    )
  );
  if (!solved.pass) process.exitCode = 1;
}

function cmdValidate(args: string[]): void {
  const target = args[0] ?? 'all';
  const scenes: readonly CanonicalSceneId[] =
    target === 'all' ? CANONICAL_SCENE_IDS : [resolveCanonicalSceneId(target)];

  const rows: {
    sceneId: CanonicalSceneId;
    presetId: string;
    aspect: '16:9' | '9:16';
    clearanceM: number;
    facePct: number;
    eyeY: number;
    headroom: number;
    fallback: string;
    pass: boolean;
    errors: readonly string[];
  }[] = [];

  for (const sceneId of scenes) {
    const built = buildSceneV3(sceneId);
    for (const aspect of ['16:9', '9:16'] as const) {
      for (const presetId of UI_SLOT_PRESET_IDS) {
        const spec = buildPresetShotSpec({ presetId, sceneId, aspect });
        const solved = solveShot(spec, { builtScene: built });
        rows.push({
          sceneId,
          presetId,
          aspect,
          clearanceM: solved.collision.minClearanceM,
          facePct: solved.framing.minFaceVisiblePct,
          eyeY: solved.framing.meanEyeY,
          headroom: solved.framing.meanHeadroom,
          fallback: solved.collision.fallbackApplied,
          pass: solved.pass,
          errors: solved.errors,
        });
      }
    }
    built.dispose();
  }

  const passed = rows.filter((r) => r.pass).length;
  console.log(`[camera:validate] ${passed}/${rows.length} UI slot shots passed (16:9 + 9:16)`);
  for (const r of rows) {
    if (!r.pass) {
      console.error(`  FAIL ${r.sceneId}/${r.presetId} (${r.aspect}): ${r.errors.join(' | ')}`);
    }
  }

  // Write camera-report.md when running on all scenes
  if (target === 'all') {
    const seq169 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '16:9');
    const seq916 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '9:16');
    const run1 = renderSequenceSampleHashes(seq169, 120, 68);
    const run2 = renderSequenceSampleHashes(seq169, 120, 68);
    const deterministic = run1.combinedHash === run2.combinedHash;

    const reportDir = path.resolve(process.cwd(), 'docs/scene-camera');
    fs.mkdirSync(reportDir, { recursive: true });
    const md: string[] = [];
    md.push('# BAO CAO MAY QUAY V3 — SHOT SOLVER, PRESETS & SEQUENCE (K-G1..K-G12)');
    md.push('');
    md.push(`- **4 UI Slots × 6 scenes × (16:9 + 9:16):** ${passed}/${rows.length} PASS`);
    md.push(`- **Dev-CameraLogicDemo (12 shots, 16:9):** shots=${seq169.allShotsPass ? 'PASS' : 'FAIL'}, sequence=${seq169.sequenceValidation.pass ? 'PASS' : 'FAIL'}, hash=\`${seq169.sequenceHash}\``);
    md.push(`- **Dev-CameraLogicDemo (12 shots, 9:16):** shots=${seq916.allShotsPass ? 'PASS' : 'FAIL'}, sequence=${seq916.sequenceValidation.pass ? 'PASS' : 'FAIL'}, hash=\`${seq916.sequenceHash}\``);
    md.push(`- **Determinism (K-G12, 2 runs pixel hash):** ${deterministic ? 'PASS' : 'FAIL'} (\`${run1.combinedHash}\` === \`${run2.combinedHash}\`)`);
    md.push('');
    md.push('## Bang do 6 canh × 4 UI slots × (16:9 & 9:16)');
    md.push('');
    md.push('| Scene | Slot | Aspect | Clearance (m) | Face Vis% | EyeY | Headroom | Fallback | Status |');
    md.push('|---|---|---|---:|---:|---:|---:|---|---|');
    for (const r of rows) {
      md.push(
        `| \`${r.sceneId}\` | \`${r.presetId}\` | ${r.aspect} | ${r.clearanceM.toFixed(2)} | ${r.facePct.toFixed(0)}% | ${r.eyeY.toFixed(2)} | ${r.headroom.toFixed(2)} | ${r.fallback} | ${r.pass ? 'PASS' : 'FAIL'} |`
      );
    }
    md.push('');
    fs.writeFileSync(path.join(reportDir, 'camera-report.md'), md.join('\n'), 'utf8');
    console.log(`[camera:validate] Report written to ${path.join(reportDir, 'camera-report.md')}`);
  }

  if (passed < rows.length) process.exitCode = 1;
}

function cmdCollision(args: string[]): void {
  const target = args[0] ?? 'all';
  const scenes: readonly CanonicalSceneId[] =
    target === 'all' ? CANONICAL_SCENE_IDS : [resolveCanonicalSceneId(target)];

  let total = 0;
  let passed = 0;
  const fallbackStats: Record<string, number> = {};

  for (const sceneId of scenes) {
    const built = buildSceneV3(sceneId);
    for (const mark of built.spec.stageMarks) {
      for (const az of [-60, -25, 0, 25, 60]) {
        for (const scale of ['WS', 'MS', 'CU'] as const) {
          total++;
          const solved = solveShot(
            {
              shot_id: `col_${sceneId}_${mark.id}_${az}_${scale}`,
              scene: sceneId,
              subjects: [{ id: 'lead', mark: mark.id }],
              focus: { type: 'subject', primary: 'lead' },
              scale,
              angle: { azimuth: az, elevation: 4, dutch: 0 },
              constraints: { allowCutaway: true, stayInCamVolume: true, respectRule180: false, respectRule30: false },
            },
            { builtScene: built }
          );
          fallbackStats[solved.collision.fallbackApplied] =
            (fallbackStats[solved.collision.fallbackApplied] ?? 0) + 1;
          if (solved.collision.pass && solved.collision.minClearanceM >= 0.35 - 1e-3) {
            passed++;
          } else {
            console.error(
              `  FAIL ${sceneId}/${mark.id}/az=${az}/${scale}: ${solved.collision.error}`
            );
          }
        }
      }
    }
    built.dispose();
  }

  console.log(
    `[camera:collision] ${passed}/${total} collision-free (>=0.35m clearance) | fallbacks=${JSON.stringify(fallbackStats)}`
  );
  if (passed < total) process.exitCode = 1;
}

function cmdSequence(): void {
  const seq169 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '16:9');
  const seq916 = compileShotSequence('Dev-CameraLogicDemo', DEV_CAMERA_LOGIC_DEMO, '9:16');
  const run1 = renderSequenceSampleHashes(seq169, 120, 68);
  const run2 = renderSequenceSampleHashes(seq169, 120, 68);
  const deterministic = run1.combinedHash === run2.combinedHash;

  console.log(
    `[camera:sequence] Dev-CameraLogicDemo (${seq169.segments.length} shots, ${seq169.totalFrames} frames):`
  );
  console.log(
    `  16:9 -> shotsPass=${seq169.allShotsPass} seqPass=${seq169.sequenceValidation.pass} hash=${seq169.sequenceHash}`
  );
  console.log(
    `  9:16 -> shotsPass=${seq916.allShotsPass} seqPass=${seq916.sequenceValidation.pass} hash=${seq916.sequenceHash}`
  );
  console.log(`  determinism (K-G12) -> ${deterministic} (${run1.combinedHash})`);

  for (const seg of seq169.segments) {
    if (!seg.solved.pass) {
      console.error(`  SHOT FAIL 16:9 ${seg.solved.spec.shot_id}: ${seg.solved.errors.join(' | ')}`);
    }
  }
  for (const seg of seq916.segments) {
    if (!seg.solved.pass) {
      console.error(`  SHOT FAIL 9:16 ${seg.solved.spec.shot_id}: ${seg.solved.errors.join(' | ')}`);
    }
  }
  for (const v of seq169.sequenceValidation.violations) {
    console.error(`  SEQ VIOLATION 16:9 [${v.gate}] ${v.shotId}: ${v.message}`);
  }
  for (const v of seq916.sequenceValidation.violations) {
    console.error(`  SEQ VIOLATION 9:16 [${v.gate}] ${v.shotId}: ${v.message}`);
  }

  if (
    !seq169.allShotsPass ||
    !seq169.sequenceValidation.pass ||
    !seq916.allShotsPass ||
    !seq916.sequenceValidation.pass ||
    !deterministic
  ) {
    process.exitCode = 1;
  }
}

function cmdPresets(): void {
  let total = 0;
  let passed = 0;

  for (const sceneId of CANONICAL_SCENE_IDS) {
    const built = buildSceneV3(sceneId);
    for (const aspect of ['16:9', '9:16'] as const) {
      for (const presetId of ALL_CAMERA_PRESET_IDS) {
        total++;
        const spec = buildPresetShotSpec({ presetId, sceneId, aspect });
        const solved = solveShot(spec, { builtScene: built });
        if (solved.pass) {
          passed++;
        } else {
          console.error(
            `  FAIL preset ${sceneId}/${presetId} (${aspect}): ${solved.errors.join(' | ')}`
          );
        }
      }
    }
    built.dispose();
  }

  console.log(
    `[camera:presets] ${passed}/${total} preset solves passed (${ALL_CAMERA_PRESET_IDS.length} presets x ${CANONICAL_SCENE_IDS.length} scenes x 2 aspects)`
  );
  if (passed < total) process.exitCode = 1;
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).includes('camera-cli');

if (isCli) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'solve') cmdSolve(rest);
  else if (cmd === 'validate') cmdValidate(rest);
  else if (cmd === 'collision') cmdCollision(rest);
  else if (cmd === 'sequence') cmdSequence();
  else if (cmd === 'presets') cmdPresets();
  else {
    console.error(`Unknown camera-cli command "${cmd}". Expected: solve | validate | collision | sequence | presets`);
    process.exitCode = 1;
  }
}
