/**
 * B0 — LEGACY SCENE AUDIT SCRIPT (REPRODUCING L1, L2, L3, L6)
 * Audits legacy `buildSceneFromSpec` across 6 scenes × 3 times × 4 camera slots + orbit 0..360° (step 10°).
 * Outputs: `docs/scene-camera/scene-audit.md` + contact sheets `product/scene/audit/<scene>.png`.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { STORYTELLING_SCENES } from '../studio-core/src/content/scenes/presets';
import { buildSceneFromSpec } from '../studio-core/src/engine/scene/SceneBuilder';
import { SCENE_TOKENS } from '../studio-core/src/tokens/scene.tokens';
import {
  composeContactSheet,
  encodeRgbaToPng,
  measureMinClearance,
  rasterizeScene,
} from '../studio-core/src/world/rasterizer';

export interface LegacySceneAuditRow {
  readonly sceneId: string;
  readonly time: 'day' | 'dusk' | 'night';
  readonly slotId: string;
  readonly voidPct: number;
  readonly maxPlanePct: number;
  readonly minClearanceM: number;
  readonly depthLayers: number;
  readonly hasL1WallBlock: boolean;
  readonly hasL2VoidLeak: boolean;
  readonly hasL3FlatClosedBox: boolean;
}

export interface LegacySceneAuditSummary {
  readonly rows: readonly LegacySceneAuditRow[];
  readonly l1Count: number;
  readonly l2Count: number;
  readonly l3Count: number;
  readonly orbitVoidHits: number;
}

export function runLegacySceneAudit(options?: {
  writeArtifacts?: boolean;
  tileWidth?: number;
  tileHeight?: number;
}): LegacySceneAuditSummary {
  const writeArtifacts = options?.writeArtifacts ?? true;
  const tw = options?.tileWidth ?? 240;
  const th = options?.tileHeight ?? 135;

  const rows: LegacySceneAuditRow[] = [];
  let l1Count = 0;
  let l2Count = 0;
  let l3Count = 0;
  let orbitVoidHits = 0;

  if (writeArtifacts) {
    fs.mkdirSync(path.resolve('docs/scene-camera'), { recursive: true });
    fs.mkdirSync(path.resolve('product/scene/audit'), { recursive: true });
  }

  for (const spec of STORYTELLING_SCENES) {
    const tiles: { rgba: Uint8Array; width: number; height: number }[] = [];

    for (const time of ['day', 'dusk', 'night'] as const) {
      const built = buildSceneFromSpec(spec, time, spec.seed, 'mid');
      const clearHex = built.palette.fogColor;
      const cam = new THREE.PerspectiveCamera(40, tw / th, 0.05, 300);

      for (const slot of spec.camera_slots) {
        cam.fov = slot.fov;
        cam.position.set(slot.position[0], slot.position[1], slot.position[2]);
        cam.lookAt(slot.target[0], slot.target[1], slot.target[2]);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);

        const r = rasterizeScene(built.group, cam, {
          width: tw,
          height: th,
          clearColorHex: clearHex,
          fogColorHex: clearHex,
          fogNear: 12,
          fogFar: 90,
        });
        const clr = measureMinClearance(built.group, slot.position);

        const hasL1 =
          r.metrics.maxPlanePct > SCENE_TOKENS.gates.maxFlatPlanePct ||
          clr.minClearanceM < SCENE_TOKENS.gates.minClearanceM;
        const hasL2 = r.metrics.voidPct > SCENE_TOKENS.gates.maxVoidPct;
        const hasL3 = r.metrics.depthLayers < SCENE_TOKENS.gates.minDepthLayers;

        if (hasL1) l1Count++;
        if (hasL2) l2Count++;
        if (hasL3) l3Count++;

        rows.push({
          sceneId: spec.id,
          time,
          slotId: slot.id,
          voidPct: r.metrics.voidPct,
          maxPlanePct: r.metrics.maxPlanePct,
          minClearanceM: clr.minClearanceM,
          depthLayers: r.metrics.depthLayers,
          hasL1WallBlock: hasL1,
          hasL2VoidLeak: hasL2,
          hasL3FlatClosedBox: hasL3,
        });

        if (time === 'day' || time === spec.lighting.default_time) {
          if (tiles.length < 8) {
            tiles.push({ rgba: r.rgba, width: tw, height: th });
          }
        }
      }

      // Orbit sweep 0..360° step 10° (once per scene at default time)
      if (time === spec.lighting.default_time) {
        for (let deg = 0; deg < 360; deg += 10) {
          const rad = (deg * Math.PI) / 180;
          const dist = 5.4;
          cam.fov = 42;
          cam.position.set(Math.sin(rad) * dist, 2.2, Math.cos(rad) * dist);
          cam.lookAt(0, 1.2, 0);
          cam.updateProjectionMatrix();
          cam.updateMatrixWorld(true);

          const or = rasterizeScene(built.group, cam, {
            width: 120,
            height: 68,
            clearColorHex: clearHex,
          });
          if (or.metrics.voidPct > SCENE_TOKENS.gates.maxVoidPct) {
            orbitVoidHits++;
          }
        }
      }
    }

    if (writeArtifacts && tiles.length > 0) {
      const sheet = composeContactSheet(tiles, 4);
      const png = encodeRgbaToPng(sheet.rgba, sheet.width, sheet.height);
      fs.writeFileSync(path.resolve('product/scene/audit', `${spec.id}.png`), png);
    }
  }

  if (writeArtifacts) {
    const md: string[] = [
      '# B0 — Legacy Scene Audit Report (Red Baseline)',
      '',
      `Total views audited: **${rows.length}** (6 scenes × 3 times × 4 legacy slots) + 360° orbit sweeps (step 10°).`,
      `- **L1 (Wall blocking / clearance < 0.35m or flat plane > 30%)**: ${l1Count} views`,
      `- **L2 (Void / clear-color leak > 0.5%)**: ${l2Count} views (+ ${orbitVoidHits} orbit angles)`,
      `- **L3 (Flat closed box / depth layers < 3)**: ${l3Count} views`,
      '',
      '| Scene | Time | Slot | void% | maxPlane% | minClearance(m) | depthLayers | Defect Flags |',
      '|---|---|---|---:|---:|---:|---:|---|',
    ];
    for (const r of rows) {
      const flags = [
        r.hasL1WallBlock ? 'L1' : '',
        r.hasL2VoidLeak ? 'L2' : '',
        r.hasL3FlatClosedBox ? 'L3' : '',
      ]
        .filter(Boolean)
        .join(', ');
      md.push(
        `| ${r.sceneId} | ${r.time} | ${r.slotId} | ${r.voidPct}% | ${r.maxPlanePct}% | ${r.minClearanceM.toFixed(2)} | ${r.depthLayers} | ${flags || 'OK'} |`
      );
    }
    fs.writeFileSync(path.resolve('docs/scene-camera/scene-audit.md'), md.join('\n') + '\n', 'utf8');
  }

  return { rows, l1Count, l2Count, l3Count, orbitVoidHits };
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('scene-audit');

if (isMain) {
  const res = runLegacySceneAudit({ writeArtifacts: true });
  console.log(
    `[scene:audit] Audited ${res.rows.length} legacy views -> L1=${res.l1Count}, L2=${res.l2Count} (orbitVoid=${res.orbitVoidHits}), L3=${res.l3Count}`
  );
}
