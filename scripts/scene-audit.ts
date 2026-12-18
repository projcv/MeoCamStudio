/**
 * B0 — SCENE AUDIT SCRIPT (Diagnostic baseline on current legacy SceneBuilder + presets)
 * Audits 6 scenes × 3 times × 4 camera slots + orbit sweep 0–360° step 10°.
 * Renders stills (640×360 for slots, 160×90 tiles for contact sheet) & writes:
 *   - docs/scene-camera/scene-audit.md
 *   - product/scene/audit/<scene>_contact.png
 */

import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
import { STORYTELLING_SCENES } from '../studio-core/src/content/scenes/presets';
import { buildSceneFromSpec } from '../studio-core/src/engine/scene/SceneBuilder';
import type { TimeOfDay } from '../studio-core/src/tokens/style';
import { SCENE_TOKENS } from '../studio-core/src/scene/scene.tokens';
import {
  composeContactSheet,
  createStandardCamera,
  evaluateSceneFrameMetrics,
  renderSceneFrame,
  writeRgbPngFile,
} from '../studio-core/src/scene/renderTestkit';
import { posFromOrbit } from '../studio-core/src/world/coords';

export interface SceneAuditRow {
  sceneId: string;
  time: TimeOfDay;
  slotId: string;
  voidPct: number;
  maxPlanePct: number;
  maxPlaneName: string;
  minClearanceM: number;
  depthLayers: number;
  windowDoorVoidPct: number;
  l1Fail: boolean;
  l2Fail: boolean;
  l3Fail: boolean;
}

export interface OrbitAuditSummary {
  sceneId: string;
  maxVoidPct: number;
  maxPlanePct: number;
  minClearanceM: number;
  anglesWithVoid: number;
}

export function runLegacySceneAudit(options?: { writeOutputs?: boolean; fullRes?: boolean }): {
  rows: SceneAuditRow[];
  orbitSummaries: OrbitAuditSummary[];
  reproducesL1: boolean;
  reproducesL2: boolean;
  reproducesL3: boolean;
} {
  const times: readonly TimeOfDay[] = ['day', 'dusk', 'night'];
  const rows: SceneAuditRow[] = [];
  const orbitSummaries: OrbitAuditSummary[] = [];
  const slotW = options?.fullRes ? 640 : 240;
  const slotH = options?.fullRes ? 360 : 135;

  // Legacy Studio clear color was bluish/dark bgDark (e.g., #161b2e / #171c2e)
  const LEGACY_CLEAR_HEX = '#161b2e';

  for (const spec of STORYTELLING_SCENES) {
    const contactTiles: { width: number; height: number; rgb: Uint8Array }[] = [];

    for (const time of times) {
      const built = buildSceneFromSpec(spec, time, spec.seed, 'mid');

      for (const slot of spec.camera_slots) {
        const cam = createStandardCamera(16 / 9, slot.fov);
        cam.position.set(slot.position[0], slot.position[1], slot.position[2]);
        cam.lookAt(slot.target[0], slot.target[1], slot.target[2]);
        cam.updateMatrixWorld(true);

        const frame = renderSceneFrame(built.group, {
          width: slotW,
          height: slotH,
          camera: cam,
          clearColorHex: LEGACY_CLEAR_HEX,
          fogColorHex: built.palette.fogColor,
          fogNear: 12,
          fogFar: 60,
          keyLightDir: spec.lighting.key_dir,
          keyLightColorHex: built.palette.keyColor,
        });

        const m = evaluateSceneFrameMetrics(built.group, frame, cam);
        const l1Fail = m.maxPlanePct > SCENE_TOKENS.gates.maxSinglePlanePct || m.minClearanceM < SCENE_TOKENS.gates.minClearanceM;
        const l2Fail = m.voidPct > SCENE_TOKENS.gates.maxVoidPct;
        const l3Fail = m.windowDoorVoidPct > 0 || (spec.type === 'interior_room' && m.depthLayers < SCENE_TOKENS.gates.minDepthLayers);

        rows.push({
          sceneId: spec.id,
          time,
          slotId: slot.id,
          voidPct: m.voidPct,
          maxPlanePct: m.maxPlanePct,
          maxPlaneName: m.maxPlaneName,
          minClearanceM: m.minClearanceM,
          depthLayers: m.depthLayers,
          windowDoorVoidPct: m.windowDoorVoidPct,
          l1Fail,
          l2Fail,
          l3Fail,
        });

        if (time === spec.lighting.default_time && options?.writeOutputs) {
          // Downsample or render 160x90 tile for contact sheet
          const tileFrame = renderSceneFrame(built.group, {
            width: 160,
            height: 90,
            camera: cam,
            clearColorHex: LEGACY_CLEAR_HEX,
            keyLightDir: spec.lighting.key_dir,
          });
          contactTiles.push({ width: tileFrame.width, height: tileFrame.height, rgb: tileFrame.rgb });
        }
      }

      // Orbit sweep 0–360° step 10° on default time (reproduces L1 wall occlusion, L2 void leak, L6 box-from-outside)
      if (time === spec.lighting.default_time) {
        let maxVoidPct = 0;
        let maxPlanePct = 0;
        let minClearanceM = 99;
        let anglesWithVoid = 0;
        const baseSlot = spec.camera_slots[0]!;
        const target = new THREE.Vector3(baseSlot.target[0], baseSlot.target[1], baseSlot.target[2]);
        const radius = Math.hypot(baseSlot.position[0] - target.x, baseSlot.position[2] - target.z);
        const elev = Math.asin(Math.max(-0.9, Math.min(0.9, (baseSlot.position[1] - target.y) / Math.max(0.5, radius)))) * (180 / Math.PI);

        for (let az = 0; az < 360; az += 10) {
          const cam = createStandardCamera(16 / 9, baseSlot.fov);
          const pos = posFromOrbit(target, radius, az, elev);
          cam.position.copy(pos);
          cam.lookAt(target);
          cam.updateMatrixWorld(true);

          const frame = renderSceneFrame(built.group, {
            width: 128,
            height: 72,
            camera: cam,
            clearColorHex: LEGACY_CLEAR_HEX,
            keyLightDir: spec.lighting.key_dir,
          });
          const m = evaluateSceneFrameMetrics(built.group, frame, cam);
          maxVoidPct = Math.max(maxVoidPct, m.voidPct);
          maxPlanePct = Math.max(maxPlanePct, m.maxPlanePct);
          minClearanceM = Math.min(minClearanceM, m.minClearanceM);
          if (m.voidPct > SCENE_TOKENS.gates.maxVoidPct) anglesWithVoid++;
        }

        orbitSummaries.push({
          sceneId: spec.id,
          maxVoidPct: Number(maxVoidPct.toFixed(2)),
          maxPlanePct: Number(maxPlanePct.toFixed(2)),
          minClearanceM: Number(minClearanceM.toFixed(3)),
          anglesWithVoid,
        });
      }
    }

    if (options?.writeOutputs && contactTiles.length > 0) {
      const sheet = composeContactSheet(contactTiles, 2, 6);
      writeRgbPngFile(`product/scene/audit/${spec.id}_contact.png`, sheet.width, sheet.height, sheet.rgb);
    }
  }

  const reproducesL1 =
    rows.some((r) => r.l1Fail) || orbitSummaries.some((o) => o.maxPlanePct > 30 || o.minClearanceM < 0.35);
  const reproducesL2 =
    rows.some((r) => r.l2Fail) || orbitSummaries.some((o) => o.maxVoidPct > 0.5);
  const reproducesL3 = rows.some((r) => r.l3Fail);

  if (options?.writeOutputs) {
    mkdirSync('docs/scene-camera', { recursive: true });
    const lines: string[] = [
      '# B0 — Báo cáo Chẩn đoán Bối Cảnh Hiện Trạng (Baseline Audit)',
      '',
      `- Phạm vi đo: **${STORYTELLING_SCENES.length} cảnh × 3 thời điểm × 4 slot camera = ${rows.length} khung hình** + quét orbit **0–360° bước 10° (36 góc/cảnh)**.`,
      `- Độ phân giải đo slot: **${slotW}×${slotH}px** (contact sheet: \`product/scene/audit/<scene>_contact.png\`).`,
      `- Tái hiện lỗi: **L1 (tường phẳng chiếm khung / sát tường) = ${reproducesL1 ? 'CONFIRMED' : 'NO'}**, **L2 (void lộ màu clear) = ${reproducesL2 ? 'CONFIRMED' : 'NO'}**, **L3 (vỏ hộp kín không có lỗ mở thật/thế giới ngoài) = ${reproducesL3 ? 'CONFIRMED' : 'NO'}**.`,
      '',
      '## 1. Bảng đo Orbit 0–360° (bước 10° — tái hiện lỗi xoay hộp L1/L2/L6)',
      '| Scene | Max void_pct | Max plane_pct | Min clearance (m) | Số góc lộ void (>0.5%) |',
      '|---|---:|---:|---:|---:|',
      ...orbitSummaries.map(
        (o) => `| \`${o.sceneId}\` | ${o.maxVoidPct}% | ${o.maxPlanePct}% | ${o.minClearanceM} m | ${o.anglesWithVoid}/36 |`
      ),
      '',
      '## 2. Chi tiết từng cảnh × thời điểm × slot camera (mẫu default time)',
      '| Scene | Time | Slot | void_pct | max_plane_pct (mesh) | min_clearance | depth_layers | win/door_void_pct | Lỗi |',
      '|---|---|---|---:|---:|---:|---:|---:|---|',
      ...rows
        .filter((r) => {
          const spec = STORYTELLING_SCENES.find((s) => s.id === r.sceneId)!;
          return r.time === spec.lighting.default_time;
        })
        .map((r) => {
          const flags = [r.l1Fail ? 'L1' : '', r.l2Fail ? 'L2' : '', r.l3Fail ? 'L3' : ''].filter(Boolean).join(',') || 'OK';
          return `| \`${r.sceneId}\` | ${r.time} | \`${r.slotId}\` | ${r.voidPct}% | ${r.maxPlanePct}% (\`${r.maxPlaneName}\`) | ${r.minClearanceM}m | ${r.depthLayers} | ${r.windowDoorVoidPct}% | **${flags}** |`;
        }),
    ];
    writeFileSync('docs/scene-camera/scene-audit.md', lines.join('\n') + '\n', 'utf-8');
  }

  return { rows, orbitSummaries, reproducesL1, reproducesL2, reproducesL3 };
}

// CLI execution
const isMain = process.argv[1]?.endsWith('scene-audit.ts');
if (isMain) {
  const res = runLegacySceneAudit({ writeOutputs: true, fullRes: true });
  console.log(
    JSON.stringify(
      {
        totalFrames: res.rows.length,
        reproducesL1: res.reproducesL1,
        reproducesL2: res.reproducesL2,
        reproducesL3: res.reproducesL3,
        orbitSummaries: res.orbitSummaries,
      },
      null,
      2
    )
  );
}
