/**
 * SCENE CLI (Section 7)
 * Supports:
 * - npm run scene:validate          -> Validates all 6 SceneSpecV3 specs + B-G1..B-G9 gate audit + scene-report.md
 * - npm run scene:still <scene> [--cam <slot>] [--time day|dusk|night] [--all]
 * - npm run scene:dress <scene> [--seeds 200]
 * - npm run scene:marks
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { TimeOfDay } from '../studio-core/src/tokens/style';
import {
  CANONICAL_SCENE_IDS,
  SCENE_TOKENS,
  resolveCanonicalSceneId,
  type CanonicalSceneId,
} from '../studio-core/src/scene/scene.tokens';
import { getSceneSpecV3, validateAllSceneSpecs } from '../studio-core/src/scene/specs';
import { buildSceneV3, auditAllSceneMaterialTextures } from '../studio-core/src/scene/build/buildSceneV3';
import { dressSceneV3 } from '../studio-core/src/scene/dress/dress';
import { evaluateStudioOrbitPose } from '../studio-core/src/scene/camVolume';
import { auditAllStageMarks } from '../studio-core/src/scene/marks';
import {
  renderSceneFrame,
  evaluateSceneFrameMetrics,
  writeRgbPngFile,
  composeContactSheet,
} from '../studio-core/src/scene/renderTestkit';
import { posFromOrbit } from '../studio-core/src/world/coords';
import type { SceneSpecV3 } from '../studio-core/src/scene/SceneSpec';

const TIMES: readonly TimeOfDay[] = ['day', 'dusk', 'night'];

export interface SceneEvalRow {
  readonly sceneId: CanonicalSceneId;
  readonly time: TimeOfDay;
  readonly voidPct: number;
  readonly windowDoorVoidPct: number;
  readonly maxPlanePct: number;
  readonly maxPlaneName: string;
  readonly minClearanceM: number;
  readonly depthLayers: number;
  readonly blackOrBlownPct: number;
  readonly archDetailCount: number;
  readonly dressingViolations: number;
  readonly pass: boolean;
  readonly fails: readonly string[];
}

/**
 * Computes a clean hero camera pose inside camVolume for a SceneSpecV3.
 */
export function getDefaultSceneCamera(
  spec: SceneSpecV3,
  camSlot: string = 'establishing_wide'
): { pos: THREE.Vector3; target: THREE.Vector3; fov: number; cutaway: readonly string[] } {
  const lead = spec.stageMarks[0];
  const second = spec.stageMarks[1] ?? lead;
  const vol = spec.camVolume[0];
  const cx = (vol.minX + vol.maxX) * 0.5;
  const maxZ = vol.maxZ;
  const minX = vol.minX;
  const maxX = vol.maxX;

  if (camSlot === 'hero_close') {
    const target = new THREE.Vector3(lead.pos[0], 1.48, lead.pos[1]);
    const pos = posFromOrbit(target, 1.35, lead.yaw - 18, 4);
    pos.x = Math.max(vol.minX, Math.min(vol.maxX, pos.x));
    pos.y = Math.max(vol.minY, Math.min(vol.maxY, pos.y));
    pos.z = Math.max(vol.minZ, Math.min(vol.maxZ, pos.z));
    return { pos, target, fov: 36, cutaway: [] };
  }

  if (camSlot === 'window_ots') {
    const target = new THREE.Vector3(second.pos[0], 1.25, second.pos[1]);
    const pos = new THREE.Vector3(
      Math.max(minX, Math.min(maxX, lead.pos[0] + 0.55)),
      Math.min(vol.maxY, 1.45),
      Math.max(vol.minZ, Math.min(maxZ, lead.pos[1] + 0.85))
    );
    return { pos, target, fov: 40, cutaway: [] };
  }

  if (camSlot === 'desk_medium') {
    const target = new THREE.Vector3(lead.pos[0], 1.15, lead.pos[1]);
    const pos = new THREE.Vector3(
      Math.max(minX, Math.min(maxX, cx + (spec.dimsReal.w > 4 ? 0.5 : 0.15))),
      Math.min(vol.maxY, 1.38),
      Math.max(vol.minZ, Math.min(maxZ, lead.pos[1] + Math.min(2.1, spec.dimsReal.d * 0.42)))
    );
    return { pos, target, fov: 42, cutaway: [] };
  }

  // Default: establishing_wide inside camVolume showing depth, openings, and props
  if (spec.id === 'corridor_night') {
    return {
      pos: new THREE.Vector3(0.05, 1.42, Math.min(maxZ, 3.6)),
      target: new THREE.Vector3(-0.08, 1.32, -2.5),
      fov: 46,
      cutaway: [],
    };
  }
  if (spec.id === 'alley_fog') {
    return {
      pos: new THREE.Vector3(0.18, 1.45, Math.min(maxZ, 5.4)),
      target: new THREE.Vector3(-0.15, 1.42, -3.5),
      fov: 46,
      cutaway: [],
    };
  }
  if (spec.id === 'village_yard_dusk') {
    return {
      pos: new THREE.Vector3(1.8, 1.65, 5.2),
      target: new THREE.Vector3(-0.4, 1.45, -2.2),
      fov: 48,
      cutaway: [],
    };
  }
  if (spec.id === 'market_dawn') {
    return {
      pos: new THREE.Vector3(0.45, 1.55, 5.1),
      target: new THREE.Vector3(-0.2, 1.4, -2.8),
      fov: 48,
      cutaway: [],
    };
  }
  if (spec.id === 'old_bedroom') {
    return {
      pos: new THREE.Vector3(Math.max(minX, -1.05), 1.42, Math.min(maxZ, 1.12)),
      target: new THREE.Vector3(0.65, 1.24, -0.35),
      fov: 50,
      cutaway: ['wall_south'],
    };
  }
  // old_study
  return {
    pos: new THREE.Vector3(Math.min(maxX, 1.25), 1.45, Math.min(maxZ, 1.35)),
    target: new THREE.Vector3(-0.45, 1.18, -0.75),
    fov: 48,
    cutaway: ['wall_south'],
  };
}

export function evaluateSceneTime(
  sceneId: CanonicalSceneId,
  time: TimeOfDay,
  opts?: { width?: number; height?: number; camSlot?: string; writePng?: string }
): SceneEvalRow {
  const built = buildSceneV3(sceneId, time);
  const spec = built.spec;
  const camSetup = getDefaultSceneCamera(spec, opts?.camSlot ?? 'establishing_wide');
  const cutawaySet = new Set(camSetup.cutaway);
  built.setHiddenWalls(cutawaySet);

  const w = opts?.width ?? 320;
  const h = opts?.height ?? 180;
  const camera = new THREE.PerspectiveCamera(camSetup.fov, w / h, 0.05, 300);
  camera.position.copy(camSetup.pos);
  camera.lookAt(camSetup.target);
  camera.updateMatrixWorld(true);

  const fog = built.lighting.currentFogConfig();
  const clearHex = built.lighting.currentClearHex();
  const keyDir = built.lighting.currentKeyDir();
  const frame = renderSceneFrame(built.group, {
    width: w,
    height: h,
    camera,
    clearColorHex: clearHex,
    keyLightDir: keyDir,
    fogColorHex: fog.colorHex,
    fogNear: fog.near,
    fogFar: fog.far,
    ambientStrength: time === 'night' ? 0.42 : time === 'dusk' ? 0.50 : 0.56,
  });

  const m = evaluateSceneFrameMetrics(built.group, frame, camera, {
    ignoreCutawayWallIds: cutawaySet,
  });

  if (opts?.writePng) {
    writeRgbPngFile(opts.writePng, frame.width, frame.height, frame.rgb);
  }

  const fails: string[] = [];
  if (m.voidPct > SCENE_TOKENS.gates.maxVoidPct) {
    fails.push(`B-G1 void=${m.voidPct.toFixed(2)}% > ${SCENE_TOKENS.gates.maxVoidPct}%`);
  }
  if (m.maxPlanePct > SCENE_TOKENS.gates.maxSinglePlanePct) {
    fails.push(`B-G2 maxPlane=${m.maxPlanePct.toFixed(1)}% (${m.maxPlaneName}) > ${SCENE_TOKENS.gates.maxSinglePlanePct}%`);
  }
  if (m.minClearanceM < SCENE_TOKENS.gates.minClearanceM) {
    fails.push(`B-G3 clearance=${m.minClearanceM.toFixed(2)}m < ${SCENE_TOKENS.gates.minClearanceM}m`);
  }
  if (m.depthLayers < SCENE_TOKENS.gates.minDepthLayers) {
    fails.push(`B-G4 depthLayers=${m.depthLayers} < ${SCENE_TOKENS.gates.minDepthLayers}`);
  }
  if (m.windowDoorVoidPct > SCENE_TOKENS.gates.maxWindowDoorVoidPct) {
    fails.push(`B-G7 openingVoid=${m.windowDoorVoidPct.toFixed(2)}% > 0%`);
  }
  if (built.archDetailCount < SCENE_TOKENS.gates.minArchDetailsPerScene) {
    fails.push(`B4 archDetails=${built.archDetailCount} < ${SCENE_TOKENS.gates.minArchDetailsPerScene}`);
  }
  if (m.blackOrBlownPct > SCENE_TOKENS.gates.maxBlackOrBlownPct) {
    fails.push(`B6 blackOrBlown=${m.blackOrBlownPct.toFixed(2)}% > ${SCENE_TOKENS.gates.maxBlackOrBlownPct}%`);
  }
  if (built.dressing.violations.length > 0) {
    fails.push(`B-G8 violations=${built.dressing.violations.length}`);
  }

  const archDetailCount = built.archDetailCount;
  const dressingViolations = built.dressing.violations.length;
  built.dispose();

  return {
    sceneId,
    time,
    voidPct: m.voidPct,
    windowDoorVoidPct: m.windowDoorVoidPct,
    maxPlanePct: m.maxPlanePct,
    maxPlaneName: m.maxPlaneName,
    minClearanceM: m.minClearanceM,
    depthLayers: m.depthLayers,
    blackOrBlownPct: m.blackOrBlownPct,
    archDetailCount,
    dressingViolations,
    pass: fails.length === 0,
    fails,
  };
}

function cmdValidate(): void {
  const specCheck = validateAllSceneSpecs();
  const texAudit = auditAllSceneMaterialTextures();
  const markAudit = auditAllStageMarks();

  const rows: SceneEvalRow[] = [];
  const outDir = path.resolve(process.cwd(), 'product/scene');
  fs.mkdirSync(outDir, { recursive: true });

  for (const sceneId of CANONICAL_SCENE_IDS) {
    for (const time of TIMES) {
      const pngPath = path.join(outDir, `${sceneId}_${time}.png`);
      const row = evaluateSceneTime(sceneId, time, {
        width: 320,
        height: 180,
        camSlot: 'establishing_wide',
        writePng: pngPath,
      });
      rows.push(row);
    }
  }

  // Verify FreeLook & Dollhouse orbit modes across all 6 scenes
  let orbitFails = 0;
  for (const sceneId of CANONICAL_SCENE_IDS) {
    const built = buildSceneV3(sceneId, 'dusk');
    const pivot = new THREE.Vector3(
      built.spec.stageMarks[0].pos[0],
      1.1,
      built.spec.stageMarks[0].pos[1]
    );
    const clearHex = built.lighting.currentClearHex();
    const fog = built.lighting.currentFogConfig();

    // FreeLook sweep -70..+70 step 35
    for (let yaw = -70; yaw <= 70; yaw += 35) {
      const pose = evaluateStudioOrbitPose(
        {
          mode: 'FreeLook',
          spec: built.spec,
          pivotWorld: pivot,
          yawDeg: yaw,
          pitchDeg: 8,
          distanceM: 2.4,
        },
        built.shell.wallHandles
      );
      built.setHiddenWalls(pose.hiddenWallIds);
      const cam = new THREE.PerspectiveCamera(pose.fov, 16 / 9, 0.05, 300);
      cam.position.copy(pose.position);
      cam.lookAt(pose.target);
      cam.updateMatrixWorld(true);
      const frame = renderSceneFrame(built.group, {
        width: 160,
        height: 90,
        camera: cam,
        clearColorHex: clearHex,
        fogColorHex: fog.colorHex,
        fogNear: fog.near,
        fogFar: fog.far,
        keyLightDir: built.lighting.currentKeyDir(),
      });
      const metrics = evaluateSceneFrameMetrics(built.group, frame, cam, {
        ignoreCutawayWallIds: pose.hiddenWallIds,
      });
      if (metrics.voidPct > SCENE_TOKENS.gates.maxVoidPct) orbitFails++;
    }

    // Dollhouse sweep 0..330 step 60
    for (let yaw = 0; yaw < 360; yaw += 60) {
      const pose = evaluateStudioOrbitPose(
        {
          mode: 'Dollhouse',
          spec: built.spec,
          pivotWorld: pivot,
          yawDeg: yaw,
          pitchDeg: 24,
          distanceM: 5.5,
        },
        built.shell.wallHandles
      );
      built.setHiddenWalls(pose.hiddenWallIds);
      const cam = new THREE.PerspectiveCamera(pose.fov, 16 / 9, 0.05, 300);
      cam.position.copy(pose.position);
      cam.lookAt(pose.target);
      cam.updateMatrixWorld(true);
      const frame = renderSceneFrame(built.group, {
        width: 160,
        height: 90,
        camera: cam,
        clearColorHex: clearHex,
        fogColorHex: fog.colorHex,
        fogNear: fog.near,
        fogFar: fog.far,
        keyLightDir: built.lighting.currentKeyDir(),
      });
      const metrics = evaluateSceneFrameMetrics(built.group, frame, cam, {
        ignoreCutawayWallIds: pose.hiddenWallIds,
      });
      if (metrics.voidPct > SCENE_TOKENS.gates.maxVoidPct) orbitFails++;
    }
    built.dispose();
  }

  // Write docs/scene-camera/scene-report.md
  const reportDir = path.resolve(process.cwd(), 'docs/scene-camera');
  fs.mkdirSync(reportDir, { recursive: true });
  const md: string[] = [];
  md.push('# BAO CAO BOI CANH V3 — 6 CANH × 3 THOI DIEM (B-G1..B-G9)');
  md.push('');
  md.push(`- **Schema & Dims (±10%, B-G5):** ${specCheck.pass ? 'PASS' : 'FAIL'}`);
  md.push(`- **Textures & Laplacian Variance (B-G6):** ${texAudit.pass ? 'PASS' : 'FAIL'} (7 materials, cycle <= 1.0m)`);
  md.push(`- **Stage Marks Audit:** ${markAudit.pass ? 'PASS' : 'FAIL'} (${markAudit.totalMarks} marks / ${markAudit.scenesChecked} scenes)`);
  md.push(`- **StudioOrbit FreeLook & Dollhouse Void Fails:** ${orbitFails}`);
  md.push('');
  md.push('## Bang do 6 canh × 3 thoi diem');
  md.push('');
  md.push('| Scene | Time | void% (<=0.5) | openVoid% (=0) | maxPlane% (<=30) | clearance (m >=0.35) | depthLayers (>=3) | black/blown% (<=2) | archDetails (>=5) | Status |');
  md.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---|');
  for (const r of rows) {
    md.push(
      `| \`${r.sceneId}\` | ${r.time} | ${r.voidPct.toFixed(2)}% | ${r.windowDoorVoidPct.toFixed(2)}% | ${r.maxPlanePct.toFixed(1)}% | ${r.minClearanceM.toFixed(2)} | ${r.depthLayers} | ${r.blackOrBlownPct.toFixed(2)}% | ${r.archDetailCount} | ${r.pass ? 'PASS' : `FAIL (${r.fails.join('; ')})`} |`
    );
  }
  md.push('');
  md.push('## Bang texture & Laplacian variance (B-G6)');
  md.push('');
  md.push('| Material | Cycle (m) | Laplacian Var | Status |');
  md.push('|---|---:|---:|---|');
  for (const t of texAudit.entries) {
    md.push(`| \`${t.kind}\` | ${t.cycleMeters.toFixed(2)} | ${t.laplacianVariance.toFixed(1)} | ${t.pass ? 'PASS' : 'FAIL'} |`);
  }
  md.push('');

  const reportPath = path.join(reportDir, 'scene-report.md');
  fs.writeFileSync(reportPath, md.join('\n'), 'utf8');

  const allPass =
    specCheck.pass &&
    texAudit.pass &&
    markAudit.pass &&
    orbitFails === 0 &&
    rows.every((r) => r.pass);

  console.log(
    `[scene:validate] specs=${specCheck.pass} tex=${texAudit.pass} marks=${markAudit.pass} orbitFails=${orbitFails} renders=${rows.filter((r) => r.pass).length}/${rows.length}`
  );
  for (const r of rows) {
    if (!r.pass) {
      console.error(`  FAIL ${r.sceneId}/${r.time}: ${r.fails.join(' | ')}`);
    }
  }
  console.log(`[scene:validate] Report written to ${reportPath}`);
  if (!allPass) {
    process.exitCode = 1;
  }
}

function cmdStill(args: string[]): void {
  const rawScene = args[0] ?? 'old_study';
  let camSlot = 'establishing_wide';
  let timeArg: TimeOfDay | undefined;
  let allTimes = false;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--cam' && args[i + 1]) camSlot = args[++i];
    else if (args[i] === '--time' && args[i + 1]) timeArg = args[++i] as TimeOfDay;
    else if (args[i] === '--all') allTimes = true;
  }

  const sceneId = resolveCanonicalSceneId(rawScene);
  const spec = getSceneSpecV3(sceneId);
  const times = allTimes ? TIMES : [timeArg ?? spec.defaultTime];
  const outDir = path.resolve(process.cwd(), 'product/scene');
  fs.mkdirSync(outDir, { recursive: true });

  for (const t of times) {
    const outPath = path.join(outDir, `${sceneId}_${t}_${camSlot}.png`);
    const res = evaluateSceneTime(sceneId, t, {
      width: 640,
      height: 360,
      camSlot,
      writePng: outPath,
    });
    console.log(
      `[scene:still] ${sceneId} (${t}, ${camSlot}) -> ${outPath} | void=${res.voidPct.toFixed(2)}% maxPlane=${res.maxPlanePct.toFixed(1)}% clear=${res.minClearanceM.toFixed(2)}m layers=${res.depthLayers} pass=${res.pass}`
    );
    if (!res.pass) {
      console.error(`  FAIL: ${res.fails.join(' | ')}`);
      process.exitCode = 1;
    }
  }
}

function cmdDress(args: string[]): void {
  const rawScene = args[0] ?? 'old_study';
  let seeds = 200;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--seeds' && args[i + 1]) seeds = Math.max(1, parseInt(args[++i], 10));
  }

  const sceneIds: readonly CanonicalSceneId[] =
    rawScene === 'all' ? CANONICAL_SCENE_IDS : [resolveCanonicalSceneId(rawScene)];

  let totalFails = 0;
  for (const sceneId of sceneIds) {
    const spec = getSceneSpecV3(sceneId);
    const hashes = new Set<string>();
    let violationSeeds = 0;
    let mustHaveMissing = 0;

    for (let s = 1; s <= seeds; s++) {
      const res = dressSceneV3(spec, s);
      hashes.add(res.layoutHash);
      if (res.violations.length > 0) violationSeeds++;
      const mustHaveCount = res.placements.filter((p) => p.mustHave).length;
      if (mustHaveCount < SCENE_TOKENS.dressing.minMustHaveCount) mustHaveMissing++;
    }

    // Determinism check: re-run seed 1
    const r1a = dressSceneV3(spec, 1);
    const r1b = dressSceneV3(spec, 1);
    const deterministic = r1a.layoutHash === r1b.layoutHash;

    const pass =
      violationSeeds === 0 &&
      mustHaveMissing === 0 &&
      deterministic &&
      hashes.size >= Math.min(10, seeds);
    if (!pass) totalFails++;
    console.log(
      `[scene:dress] ${sceneId} (${seeds} seeds): uniqueLayouts=${hashes.size}, violationSeeds=${violationSeeds}, mustHaveMissing=${mustHaveMissing}, deterministic=${deterministic} -> ${pass ? 'PASS' : 'FAIL'}`
    );
  }
  if (totalFails > 0) process.exitCode = 1;
}

function cmdMarks(): void {
  const report = auditAllStageMarks();
  console.log(
    `[scene:marks] Checked ${report.totalMarks} marks across ${report.scenesChecked} scenes -> ${report.pass ? 'PASS' : 'FAIL'}`
  );
  for (const issue of report.issues) {
    console.error(`  FAIL ${issue.sceneId}/${issue.markId}: ${issue.reason}`);
  }
  if (!report.pass) process.exitCode = 1;
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).includes('scene-cli');

if (isCli) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'validate') cmdValidate();
  else if (cmd === 'still') cmdStill(rest);
  else if (cmd === 'dress') cmdDress(rest);
  else if (cmd === 'marks') cmdMarks();
  else {
    console.error(`Unknown scene-cli command "${cmd}". Expected: validate | still | dress | marks`);
    process.exitCode = 1;
  }
}

export { composeContactSheet };
