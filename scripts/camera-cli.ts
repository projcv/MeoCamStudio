/**
 * K3–K10 CAMERA V3 CLI (`solve`, `validate`, `collision`, `moves-test`, `sequence`, `presets`)
 * Supports all Section 7 commands:
 *   npm run camera:solve -- <shot.json | --scene old_study --scale MCU --aspect 16:9>
 *   npm run camera:validate -- <scene|all>
 *   npm run camera:collision -- <scene|all>
 *   npm run camera:moves-test
 *   npm run camera:sequence -- <dev-camera-logic-demo|episode>
 *   npm run camera:presets
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { CANONICAL_SCENE_IDS } from '../studio-core/src/tokens/scene.tokens';
import { CAMERA_TOKENS, type ShotScale } from '../studio-core/src/tokens/camera.tokens';
import {
  composeContactSheet,
  encodeRgbaToPng,
  rasterizeScene,
} from '../studio-core/src/world/rasterizer';
import { buildSceneV3 } from '../studio-core/src/scene/buildScene';
import { getSceneSpecV3 } from '../studio-core/src/scene/specs';
import { solveShot, type AspectPreset } from '../studio-core/src/camera/solveShot';
import { CAMERA_PRESETS, buildShotSpecFromPreset } from '../studio-core/src/camera/presets';
import { runAllMovesAudit } from '../studio-core/src/camera/qa/cameraGates';
import { createScaledActorMannequin } from '../studio-core/src/camera/subjects';
import {
  DEV_CAMERA_LOGIC_DEMO_SPECS,
  solveSequenceSchedule,
} from '../studio-core/src/engine/ShotRunner';
import { applySolvedShotAtFrame } from '../studio-core/src/camera/applySolvedShot';

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function cmdSolve(args: string[]): void {
  const first = args[0];
  let shotSpec;
  const aspect = (parseArg(args, '--aspect') ?? '16:9') as AspectPreset;

  if (first && !first.startsWith('--') && fs.existsSync(first)) {
    shotSpec = JSON.parse(fs.readFileSync(first, 'utf8'));
  } else {
    const sceneId = parseArg(args, '--scene') ?? 'old_study';
    const scale = (parseArg(args, '--scale') ?? 'MCU') as ShotScale;
    shotSpec = buildShotSpecFromPreset({
      presetId: 'slot_desk_medium',
      sceneId,
      scaleOverride: scale,
    });
  }

  const built = buildSceneV3(shotSpec.scene, { seed: 245, timeOfDay: shotSpec.time ?? 'day', enableShadows: false });
  const sol1 = solveShot(shotSpec, { aspect, sceneSpec: built.spec, sceneRoot: built.root });
  const sol2 = solveShot(shotSpec, { aspect, sceneSpec: built.spec, sceneRoot: built.root });
  built.dispose();

  console.log(
    JSON.stringify(
      {
        shotId: sol1.shotId,
        sceneId: sol1.sceneId,
        aspect: sol1.aspectLabel,
        C: sol1.C,
        T: sol1.T,
        fov: sol1.fov,
        cutawayWalls: sol1.cutawayWalls,
        collisionStep: sol1.collision.stepTaken,
        minClearanceM: sol1.collision.minClearanceM,
        framingPassed: sol1.framing.passed,
        eyeScreenY: sol1.framing.eyeScreenY,
        headroomFrac: sol1.framing.headroomFrac,
        subjectFillFrac: sol1.framing.subjectFillFrac,
        targetFillFrac: sol1.framing.targetFillFrac,
        faceVisibilityPct: sol1.framing.faceVisibilityPct,
        leadRoomDelta: sol1.framing.leadRoomDeltaFrac,
        keyframeHash: sol1.keyframeHash,
        deterministic: sol1.keyframeHash === sol2.keyframeHash,
        issues: sol1.framing.issues,
      },
      null,
      2
    )
  );
  if (!sol1.framing.passed || !sol1.collision.passed || sol1.keyframeHash !== sol2.keyframeHash) {
    process.exit(1);
  }
}

function cmdValidate(args: string[]): void {
  const target = args[0] ?? 'all';
  const sceneIds = target === 'all' ? [...CANONICAL_SCENE_IDS] : [getSceneSpecV3(target).id];
  let fails = 0;

  for (const sid of sceneIds) {
    const built = buildSceneV3(sid, { seed: 245, timeOfDay: 'day', enableShadows: false });
    for (const preset of CAMERA_PRESETS) {
      const sp = buildShotSpecFromPreset({ presetId: preset.id, sceneId: sid });
      for (const aspect of ['16:9', '9:16'] as const) {
        const sol = solveShot(sp, { aspect, sceneSpec: built.spec, sceneRoot: built.root });
        const ok = sol.framing.passed && sol.collision.passed;
        if (!ok) {
          fails++;
          console.error(
            `[camera:validate] FAIL ${sid}/${preset.id}(${aspect}): ${sol.framing.issues.join('; ')} ${sol.collision.suggestion ?? ''}`
          );
        }
      }
    }
    built.dispose();
    console.log(`[camera:validate] ${sid}: checked ${CAMERA_PRESETS.length * 2} shots.`);
  }
  if (fails > 0) {
    console.error(`[camera:validate] Total failures: ${fails}`);
    process.exit(1);
  }
  console.log(`[camera:validate] ALL ${sceneIds.length * CAMERA_PRESETS.length * 2} shots PASSED.`);
}

function cmdCollision(args: string[]): void {
  const target = args[0] ?? 'all';
  const sceneIds = target === 'all' ? [...CANONICAL_SCENE_IDS] : [getSceneSpecV3(target).id];
  let unresolved = 0;

  for (const sid of sceneIds) {
    const built = buildSceneV3(sid, { seed: 245, timeOfDay: 'day', enableShadows: false });
    const stepCounts: Record<string, number> = {};
    let tested = 0;

    for (const mark of built.spec.stageMarks) {
      for (const scale of ['WS', 'MS', 'MCU', 'CU'] as const) {
        for (const az of [-60, -25, 25, 60]) {
          tested++;
          const sp = buildShotSpecFromPreset({
            presetId: 'slot_desk_medium',
            sceneId: sid,
            activeMarkId: mark.id,
            scaleOverride: scale,
            azimuthRelOverride: az,
          });
          const sol = solveShot(sp, { aspect: '16:9', sceneSpec: built.spec, sceneRoot: built.root });
          stepCounts[sol.collision.stepTaken] = (stepCounts[sol.collision.stepTaken] ?? 0) + 1;
          if (!sol.collision.passed || sol.collision.minClearanceM < CAMERA_TOKENS.collision.cameraRadiusM - 0.002) {
            unresolved++;
            console.error(
              `[camera:collision] UNRESOLVED ${sid}/${mark.id}/${scale}/az=${az}: clr=${sol.collision.minClearanceM}m ${sol.collision.suggestion ?? ''}`
            );
          }
        }
      }
    }
    built.dispose();
    console.log(
      `[camera:collision] ${sid}: tested=${tested}, unresolved=${unresolved}, steps=${JSON.stringify(stepCounts)}`
    );
  }
  if (unresolved > 0) process.exit(1);
}

function cmdMovesTest(): void {
  const audit = runAllMovesAudit();
  for (const r of audit.results) {
    console.log(
      `[camera:moves-test] ${r.moveType.padEnd(16)} ${r.passed ? 'PASS' : 'FAIL'} | v=${r.maxLinearVelMps}m/s a=${r.maxLinearAccelMps2}m/s² j=${r.maxLinearJerkMps3}m/s³ | ω=${r.maxAngularVelDps}°/s α=${r.maxAngularAccelDps2}°/s² jω=${r.maxAngularJerkDps3}°/s³${r.issues.length ? ' -> ' + r.issues.join('; ') : ''}`
    );
  }
  if (!audit.passed) process.exit(1);
}

function cmdSequence(): void {
  const bundleA = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed: 245 });
  const bundleB = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed: 245 });
  const det = bundleA.sequenceHash === bundleB.sequenceHash;

  console.log(
    `[camera:sequence] Dev-CameraLogicDemo: ${bundleA.schedule.length} shots, ${bundleA.totalFrames} frames, hash=${bundleA.sequenceHash} (${det ? 'DETERMINISTIC' : 'DRIFT'}), violations=${bundleA.audit.violations.length}`
  );
  for (const p of bundleA.audit.pairs) {
    console.log(
      `  ${p.prevShotId} -> ${p.nextShotId} | sameScene=${p.sameScene} | Δangle=${p.angleChangeDeg}° | Δscale=${p.scaleStepDiff} | axis=${p.axisSidePrev}->${p.axisSideNext} | out=${p.transitionOut} | ${p.violations.length === 0 ? 'OK' : p.violations.map((v) => v.message).join('; ')}`
    );
  }

  // Render deterministic contact sheet of all 12 shots to product/camera/dev_camera_logic_demo.png
  fs.mkdirSync(path.resolve('product/camera'), { recursive: true });
  const tw = 240;
  const th = 135;
  const tiles: { rgba: Uint8Array; width: number; height: number }[] = [];
  const cam = new THREE.PerspectiveCamera(40, tw / th, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
  const frameHashes: string[] = [];

  for (const item of bundleA.schedule) {
    const built = buildSceneV3(item.spec.scene, {
      seed: 245,
      timeOfDay: item.spec.time,
      enableShadows: false,
    });
    for (const s of item.spec.subjects) {
      const m = createScaledActorMannequin(built.spec, s);
      built.root.add(m.group);
    }
    const midFrame = Math.floor(item.spec.duration_f * 0.5);
    applySolvedShotAtFrame({
      camera: cam,
      solved: item.solved,
      localFrame: midFrame,
      setCutawayWalls: (w) => built.setCutawayWalls(w),
    });
    const ls = built.getLightingState();
    const rast = rasterizeScene(built.root, cam, {
      width: tw,
      height: th,
      clearColorHex: ls.clearColorHex,
      keyDir: ls.keyDir,
      fogColorHex: ls.fogColorHex,
      fogNear: ls.fogNear,
      fogFar: ls.fogFar,
    });
    frameHashes.push(rast.metrics.frameHash);
    tiles.push({ rgba: rast.rgba, width: tw, height: th });
    built.dispose();
  }

  const sheet = composeContactSheet(tiles, 4);
  fs.writeFileSync(
    path.resolve('product/camera/dev_camera_logic_demo.png'),
    encodeRgbaToPng(sheet.rgba, sheet.width, sheet.height)
  );
  console.log(
    `[camera:sequence] Exported product/camera/dev_camera_logic_demo.png (frameHashes=${frameHashes.slice(0, 4).join(',')}...)`
  );

  if (!bundleA.audit.passed || !det) {
    for (const v of bundleA.audit.violations) {
      console.error(`  VIOLATION [${v.rule}] ${v.pair}: ${v.message}`);
    }
    process.exit(1);
  }
}

function cmdPresets(): void {
  fs.mkdirSync(path.resolve('product/camera'), { recursive: true });
  let total = 0;
  let passed = 0;

  for (const sid of CANONICAL_SCENE_IDS) {
    const built = buildSceneV3(sid, { seed: 245, timeOfDay: 'day', enableShadows: false });
    const tiles16: { rgba: Uint8Array; width: number; height: number }[] = [];
    const cam16 = new THREE.PerspectiveCamera(40, 16 / 9, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
    const ls = built.getLightingState();

    for (const preset of CAMERA_PRESETS) {
      const sp = buildShotSpecFromPreset({ presetId: preset.id, sceneId: sid });
      for (const aspect of ['16:9', '9:16'] as const) {
        total++;
        const sol = solveShot(sp, { aspect, sceneSpec: built.spec, sceneRoot: built.root });
        const ok = sol.framing.passed && sol.collision.passed;
        if (ok) {
          passed++;
        } else {
          console.error(
            `[camera:presets] FAIL ${sid}/${preset.id}(${aspect}): ${sol.framing.issues.join('; ')} ${sol.collision.suggestion ?? ''}`
          );
        }

        if (aspect === '16:9' && preset.isUiSlot) {
          const tmpActors: THREE.Group[] = [];
          for (const s of sp.subjects) {
            const m = createScaledActorMannequin(built.spec, s);
            built.root.add(m.group);
            tmpActors.push(m.group);
          }
          applySolvedShotAtFrame({
            camera: cam16,
            solved: sol,
            localFrame: 0,
            setCutawayWalls: (w) => built.setCutawayWalls(w),
          });
          const rast = rasterizeScene(built.root, cam16, {
            width: 240,
            height: 135,
            clearColorHex: ls.clearColorHex,
            keyDir: ls.keyDir,
            fogColorHex: ls.fogColorHex,
            fogNear: ls.fogNear,
            fogFar: ls.fogFar,
          });
          tiles16.push({ rgba: rast.rgba, width: 240, height: 135 });
          for (const a of tmpActors) built.root.remove(a);
          built.setCutawayWalls([]);
        }
      }
    }

    if (tiles16.length > 0) {
      const sheet = composeContactSheet(tiles16, 4);
      fs.writeFileSync(
        path.resolve('product/camera', `slots_${sid}_16x9.png`),
        encodeRgbaToPng(sheet.rgba, sheet.width, sheet.height)
      );
    }
    built.dispose();
  }

  console.log(
    `[camera:presets] Evaluated ${total} preset cells (6 scenes × ${CAMERA_PRESETS.length} presets × 2 aspects): ${passed}/${total} PASSED.`
  );
  if (passed < total) process.exit(1);
}

const [, , subcmd, ...rest] = process.argv;
switch (subcmd) {
  case 'solve':
    cmdSolve(rest);
    break;
  case 'validate':
    cmdValidate(rest);
    break;
  case 'collision':
    cmdCollision(rest);
    break;
  case 'moves-test':
    cmdMovesTest();
    break;
  case 'sequence':
    cmdSequence();
    break;
  case 'presets':
    cmdPresets();
    break;
  default:
    console.error(
      `Unknown subcommand "${subcmd ?? ''}". Expected: solve | validate | collision | moves-test | sequence | presets`
    );
    process.exit(1);
}
