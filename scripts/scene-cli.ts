/**
 * B1–B8 SCENE V3 CLI (`validate`, `still`, `dress`, `marks`)
 * Supports all Section 7 commands:
 *   npm run scene:validate
 *   npm run scene:still -- <scene|all> [--cam <slot>] [--time day|dusk|night] [--width 480] [--height 270]
 *   npm run scene:dress -- <scene|all> [--seeds 200]
 *   npm run scene:marks
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { CANONICAL_SCENE_IDS } from '../studio-core/src/tokens/scene.tokens';
import { CAMERA_TOKENS } from '../studio-core/src/tokens/camera.tokens';
import { encodeRgbaToPng, rasterizeScene } from '../studio-core/src/world/rasterizer';
import { validateSceneSpecV3, type TimeOfDayV3 } from '../studio-core/src/scene/SceneSpec';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../studio-core/src/scene/specs';
import { buildSceneV3 } from '../studio-core/src/scene/buildScene';
import { computeDressingLayout } from '../studio-core/src/scene/dress/dress';
import { auditSceneStageMarks } from '../studio-core/src/scene/marks';
import { buildSceneEvaluationCameras } from '../studio-core/src/scene/qa/sceneGates';

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function cmdValidate(): void {
  let allOk = true;
  for (const spec of ALL_SCENE_SPECS_V3) {
    const res = validateSceneSpecV3(spec);
    console.log(
      `[scene:validate] ${res.sceneId}: ${res.valid ? 'PASS' : 'FAIL'} dimErr%=${JSON.stringify(res.dimErrorsPct)}`
    );
    if (!res.valid) {
      allOk = false;
      for (const e of res.errors) console.error(`  - ${e}`);
    }
  }
  if (!allOk) process.exit(1);
}

function cmdMarks(): void {
  let allOk = true;
  let total = 0;
  for (const spec of ALL_SCENE_SPECS_V3) {
    const checks = auditSceneStageMarks(spec);
    for (const c of checks) {
      total++;
      console.log(
        `[scene:marks] ${c.sceneId}.${c.markId} pos=[${c.pos[0]},${c.pos[1]}] yaw=${c.yaw}° propClr=${c.minPropClearanceM}m wallClr=${c.minWallClearanceM}m -> ${c.passed ? 'PASS' : 'FAIL ' + c.issues.join('; ')}`
      );
      if (!c.passed) allOk = false;
    }
  }
  console.log(`[scene:marks] Checked ${total} stage marks across ${ALL_SCENE_SPECS_V3.length} scenes.`);
  if (!allOk) process.exit(1);
}

function cmdDress(args: string[]): void {
  const target = args[0] ?? 'all';
  const seeds = Number(parseArg(args, '--seeds') ?? '200');
  const specs = target === 'all' ? ALL_SCENE_SPECS_V3 : [getSceneSpecV3(target)];
  let totalViolations = 0;

  for (const spec of specs) {
    let violations = 0;
    let worstWalk = 99;
    let worstMark = 99;
    for (let s = 1; s <= seeds; s++) {
      const r = computeDressingLayout(spec, 245 + s);
      worstWalk = Math.min(worstWalk, r.audit.minWalkwayWidthM);
      worstMark = Math.min(worstMark, r.audit.minStageMarkClearM);
      if (!r.audit.passed) {
        violations += r.audit.violations.length;
        if (violations <= 3) {
          console.error(`  [${spec.id} seed=${245 + s}] ${r.audit.violations.join('; ')}`);
        }
      }
    }
    const h1 = computeDressingLayout(spec, 245).layoutHash;
    const h2 = computeDressingLayout(spec, 245).layoutHash;
    const detOk = h1 === h2;
    totalViolations += violations + (detOk ? 0 : 1);
    console.log(
      `[scene:dress] ${spec.id} (${seeds} seeds): violations=${violations}, worstWalk=${worstWalk.toFixed(2)}m, worstMark=${worstMark.toFixed(2)}m, hash=${h1} (${detOk ? 'DETERMINISTIC' : 'DRIFT'})`
    );
  }
  if (totalViolations > 0) process.exit(1);
}

function cmdStill(args: string[]): void {
  const target = args[0] ?? 'all';
  const timeArg = parseArg(args, '--time') as TimeOfDayV3 | undefined;
  const width = Number(parseArg(args, '--width') ?? '480');
  const height = Number(parseArg(args, '--height') ?? '270');

  const sceneIds = target === 'all' ? [...CANONICAL_SCENE_IDS] : [getSceneSpecV3(target).id];
  const times: readonly TimeOfDayV3[] = timeArg ? [timeArg] : ['day', 'dusk', 'night'];
  fs.mkdirSync(path.resolve('product/scene'), { recursive: true });

  const cam = new THREE.PerspectiveCamera(45, width / height, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
  let exported = 0;

  for (const sid of sceneIds) {
    const built = buildSceneV3(sid, { seed: 245, timeOfDay: times[0], enableShadows: false });
    const evalCams = buildSceneEvaluationCameras(built.spec);
    const heroCam = evalCams[0]!;

    for (const time of times) {
      const lightState = built.setTimeOfDay(time);
      cam.fov = heroCam.fov;
      cam.aspect = width / height;
      cam.position.set(heroCam.pos[0], heroCam.pos[1], heroCam.pos[2]);
      cam.lookAt(heroCam.target[0], heroCam.target[1], heroCam.target[2]);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);

      const res = rasterizeScene(built.root, cam, {
        width,
        height,
        clearColorHex: lightState.clearColorHex,
        keyDir: lightState.keyDir,
        fogColorHex: lightState.fogColorHex,
        fogNear: lightState.fogNear,
        fogFar: lightState.fogFar,
        openingApertures: built.openingApertures,
      });

      const outPath = path.resolve('product/scene', `${sid}_${time}.png`);
      fs.writeFileSync(outPath, encodeRgbaToPng(res.rgba, width, height));
      exported++;
      console.log(
        `[scene:still] ${sid}_${time}.png -> void=${res.metrics.voidPct}%, openVoid=${res.metrics.windowDoorVoidPct}%, maxPlane=${res.metrics.maxPlanePct}%, depthLayers=${res.metrics.depthLayers}, hash=${res.metrics.frameHash}`
      );
    }
    built.dispose();
  }
  console.log(`[scene:still] Exported ${exported} PNG files to product/scene/.`);
}

const [, , subcmd, ...rest] = process.argv;
switch (subcmd) {
  case 'validate':
    cmdValidate();
    break;
  case 'marks':
    cmdMarks();
    break;
  case 'dress':
    cmdDress(rest);
    break;
  case 'still':
    cmdStill(rest);
    break;
  default:
    console.error(`Unknown subcommand "${subcmd ?? ''}". Expected: validate | marks | dress | still`);
    process.exit(1);
}
