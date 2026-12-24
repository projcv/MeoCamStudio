/**
 * K0 — LEGACY CAMERA AUDIT SCRIPT (REPRODUCING L1, L5)
 * Places an Actor3DRig mannequin (CH = 1.70m) at every stage mark across all 6 legacy scenes,
 * evaluates legacy hardcoded `camera_slots`, and writes `docs/scene-camera/camera-audit.md`.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { STORYTELLING_SCENES } from '../studio-core/src/content/scenes/presets';
import { buildSceneFromSpec } from '../studio-core/src/engine/scene/SceneBuilder';
import { CAMERA_TOKENS } from '../studio-core/src/tokens/camera.tokens';
import { CH_METERS } from '../studio-core/src/world/coords';
import { measureMinClearance } from '../studio-core/src/world/rasterizer';
import { projectWorldPoint } from '../studio-core/src/camera/coords';

export interface LegacyCameraAuditRow {
  readonly sceneId: string;
  readonly markId: string;
  readonly slotId: string;
  readonly subjectInFrame: boolean;
  readonly eyeScreenY: number;
  readonly subjectFillFrac: number;
  readonly minClearanceM: number;
  readonly l1Defect: boolean;
  readonly l5Defect: boolean;
}

export interface LegacyCameraAuditSummary {
  readonly rows: readonly LegacyCameraAuditRow[];
  readonly l1Count: number;
  readonly l5Count: number;
}

export function runLegacyCameraAudit(options?: { writeArtifacts?: boolean }): LegacyCameraAuditSummary {
  const writeArtifacts = options?.writeArtifacts ?? true;
  const rows: LegacyCameraAuditRow[] = [];
  let l1Count = 0;
  let l5Count = 0;

  for (const spec of STORYTELLING_SCENES) {
    const built = buildSceneFromSpec(spec, spec.lighting.default_time, spec.seed, 'mid');
    for (const [markId, pos] of Object.entries(built.stageMarksWorld)) {
      const eyePos: readonly [number, number, number] = [
        pos[0],
        CH_METERS * CAMERA_TOKENS.eyeHeightFracOfCH,
        pos[2],
      ];
      const feetPos: readonly [number, number, number] = [pos[0], 0, pos[2]];
      const crownPos: readonly [number, number, number] = [pos[0], CH_METERS, pos[2]];

      for (const slot of spec.camera_slots) {
        const pEye = projectWorldPoint({
          point: eyePos,
          camPos: slot.position,
          target: slot.target,
          vfovDeg: slot.fov,
          aspect: 16 / 9,
        });
        const pFeet = projectWorldPoint({
          point: feetPos,
          camPos: slot.position,
          target: slot.target,
          vfovDeg: slot.fov,
          aspect: 16 / 9,
        });
        const pCrown = projectWorldPoint({
          point: crownPos,
          camPos: slot.position,
          target: slot.target,
          vfovDeg: slot.fov,
          aspect: 16 / 9,
        });
        const clr = measureMinClearance(built.group, slot.position);

        const inSafe =
          pEye.inFront &&
          pEye.sx >= 0.1 &&
          pEye.sx <= 0.9 &&
          pEye.sy >= 0.1 &&
          pEye.sy <= 0.9;
        const fill = pFeet.inFront && pCrown.inFront ? Math.abs(pFeet.sy - pCrown.sy) : 0;
        const eyeBad =
          slot.shot_size !== 'wide' && (pEye.sy < 0.28 || pEye.sy > 0.40 || pCrown.sy < 0.04);

        const l1 = clr.minClearanceM < CAMERA_TOKENS.collision.cameraRadiusM;
        const l5 = !inSafe || eyeBad || fill < 0.15;
        if (l1) l1Count++;
        if (l5) l5Count++;

        rows.push({
          sceneId: spec.id,
          markId,
          slotId: slot.id,
          subjectInFrame: inSafe,
          eyeScreenY: Number(pEye.sy.toFixed(3)),
          subjectFillFrac: Number(fill.toFixed(3)),
          minClearanceM: clr.minClearanceM,
          l1Defect: l1,
          l5Defect: l5,
        });
      }
    }
  }

  if (writeArtifacts) {
    fs.mkdirSync(path.resolve('docs/scene-camera'), { recursive: true });
    const md: string[] = [
      '# K0 — Legacy Camera Audit Report (Red Baseline)',
      '',
      `Total legacy checks: **${rows.length}** (6 scenes × stage marks × 4 hardcoded slots).`,
      `- **L1 (minClearance < 0.35m)**: ${l1Count}/${rows.length}`,
      `- **L5 (Camera misses subject / wrong eye-line / clipped head)**: ${l5Count}/${rows.length}`,
      '',
      '| Scene | Mark | Slot | inSafe | eyeY | fill | minClearance(m) | Defects |',
      '|---|---|---|---:|---:|---:|---:|---|',
    ];
    for (const r of rows) {
      const flags = [r.l1Defect ? 'L1' : '', r.l5Defect ? 'L5' : ''].filter(Boolean).join(', ');
      md.push(
        `| ${r.sceneId} | ${r.markId} | ${r.slotId} | ${r.subjectInFrame ? 'yes' : 'no'} | ${r.eyeScreenY} | ${r.subjectFillFrac} | ${r.minClearanceM.toFixed(2)} | ${flags || 'OK'} |`
      );
    }
    fs.writeFileSync(path.resolve('docs/scene-camera/camera-audit.md'), md.join('\n') + '\n', 'utf8');
  }

  return { rows, l1Count, l5Count };
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('camera-audit');

if (isMain) {
  const res = runLegacyCameraAudit({ writeArtifacts: true });
  console.log(
    `[camera:audit] Audited ${res.rows.length} legacy (scene × mark × slot) checks -> L1=${res.l1Count}, L5=${res.l5Count}`
  );
}
