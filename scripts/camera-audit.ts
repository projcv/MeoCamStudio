/**
 * K0 — CAMERA AUDIT SCRIPT (Diagnostic baseline on current hardcoded camera_slots + Actor3D mannequin)
 * Places CH=1.70m Actor3D mannequin at each stage mark, renders 4 legacy slots × 6 scenes,
 * and measures subject_in_frame, eye screen_y, subject_frame_fraction, min_clearance, face_visible_pct.
 */

import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
import { STORYTELLING_SCENES } from '../studio-core/src/content/scenes/presets';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import { buildSceneFromSpec } from '../studio-core/src/engine/scene/SceneBuilder';
import { Actor3DRig } from '../studio-core/src/engine/Actor3D';
import {
  createStandardCamera,
  measureCameraMinClearance,
  projectWorldToScreen,
  renderSceneFrame,
} from '../studio-core/src/scene/renderTestkit';
import { CAMERA_TOKENS } from '../studio-core/src/camera/camera.tokens';
import { SCENE_TOKENS } from '../studio-core/src/scene/scene.tokens';
import { SCALE } from '../studio-core/src/tokens/scale';

export interface CameraAuditRow {
  sceneId: string;
  markId: string;
  slotId: string;
  subjectInFrame: boolean;
  eyeScreenY: number;
  subjectFrameFraction: number;
  minClearanceM: number;
  faceVisiblePct: number;
  l1Fail: boolean;
  l5Fail: boolean;
}

export function runLegacyCameraAudit(options?: { writeOutputs?: boolean }): {
  rows: CameraAuditRow[];
  reproducesL1: boolean;
  reproducesL5: boolean;
} {
  const rows: CameraAuditRow[] = [];
  const mannequinSpec = CHARACTER_PRESETS.find((c) => c.id === 'ong_giao') ?? CHARACTER_PRESETS[0]!;

  for (const spec of STORYTELLING_SCENES) {
    const built = buildSceneFromSpec(spec, spec.lighting.default_time, spec.seed, 'mid');
    const actor = new Actor3DRig({
      characterId: mannequinSpec.id,
      outfitId: mannequinSpec.id,
      variant: mannequinSpec.body.type,
      isHost: false,
      qualityTier: 'mid',
      spec: mannequinSpec,
    });
    actor.root.userData.isSubject = true;

    const root = new THREE.Group();
    root.add(built.group);
    root.add(actor.root);

    const markEntries = Object.entries(built.stageMarksWorld);
    for (const [markId, markPos] of markEntries) {
      actor.root.position.set(markPos[0], 0, markPos[2]);
      actor.root.rotation.set(0, 0, 0);
      actor.root.updateMatrixWorld(true);

      // Mannequin height in legacy world units (~1.70m * 1.2 = 2.04)
      const chWorld = SCALE.chInWorldUnits;
      const footPos = new THREE.Vector3(markPos[0], 0, markPos[2]);
      const eyePos = new THREE.Vector3(markPos[0], chWorld * CAMERA_TOKENS.eyeHeightFrac, markPos[2]);
      const crownPos = new THREE.Vector3(markPos[0], chWorld, markPos[2]);

      for (const slot of spec.camera_slots) {
        const cam = createStandardCamera(16 / 9, slot.fov);
        cam.position.set(slot.position[0], slot.position[1], slot.position[2]);
        cam.lookAt(slot.target[0], slot.target[1], slot.target[2]);
        cam.updateMatrixWorld(true);

        const eyeProj = projectWorldToScreen(eyePos, cam);
        const footProj = projectWorldToScreen(footPos, cam);
        const crownProj = projectWorldToScreen(crownPos, cam);

        const subjectInFrame =
          eyeProj.inFront &&
          eyeProj.sx >= CAMERA_TOKENS.framing.safeMarginFrac &&
          eyeProj.sx <= 1 - CAMERA_TOKENS.framing.safeMarginFrac &&
          eyeProj.sy >= CAMERA_TOKENS.framing.safeMarginFrac &&
          eyeProj.sy <= 1 - CAMERA_TOKENS.framing.safeMarginFrac;

        const subjectFrameFraction =
          eyeProj.inFront && footProj.inFront
            ? Number(Math.max(0, Math.min(2, footProj.sy - crownProj.sy)).toFixed(3))
            : 0;

        // Raycast 5 face points to measure occlusion (face_visible_pct)
        const facePoints = [
          new THREE.Vector3(markPos[0] - 0.08, chWorld * 0.87, markPos[2] + 0.14),
          new THREE.Vector3(markPos[0] + 0.08, chWorld * 0.87, markPos[2] + 0.14),
          new THREE.Vector3(markPos[0], chWorld * 0.85, markPos[2] + 0.16),
          new THREE.Vector3(markPos[0], chWorld * 0.96, markPos[2] + 0.05),
          new THREE.Vector3(markPos[0], chWorld * 0.78, markPos[2] + 0.14),
        ];

        const sceneColliders: THREE.Object3D[] = [];
        built.group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.visible && !o.userData.wall_4th && o.name !== 'wall_front_backface') {
            sceneColliders.push(o);
          }
        });
        const raycaster = new THREE.Raycaster();
        let visiblePts = 0;
        for (const fp of facePoints) {
          const toFace = fp.clone().sub(cam.position);
          const dist = toFace.length();
          raycaster.set(cam.position, toFace.normalize());
          raycaster.far = Math.max(0.05, dist - 0.05);
          const hits = raycaster.intersectObjects(sceneColliders, false);
          if (hits.length === 0) visiblePts++;
        }
        const faceVisiblePct = Number(((visiblePts / facePoints.length) * 100).toFixed(1));
        const minClearanceM = measureCameraMinClearance(built.group, cam.position);

        // Quick render check on center mark wide slot to confirm frame integrity
        if (markId === 'center' && slot === spec.camera_slots[0]) {
          renderSceneFrame(root, { width: 160, height: 90, camera: cam, clearColorHex: '#161b2e' });
        }

        const l1Fail = minClearanceM < SCENE_TOKENS.gates.minClearanceM || faceVisiblePct < CAMERA_TOKENS.framing.minFaceVisiblePct;
        const l5Fail = !subjectInFrame || (slot.shot_size === 'close' && (eyeProj.sy < 0.28 || eyeProj.sy > 0.40));

        rows.push({
          sceneId: spec.id,
          markId,
          slotId: slot.id,
          subjectInFrame,
          eyeScreenY: Number(eyeProj.sy.toFixed(3)),
          subjectFrameFraction,
          minClearanceM,
          faceVisiblePct,
          l1Fail,
          l5Fail,
        });
      }
    }
  }

  const reproducesL1 = rows.some((r) => r.l1Fail);
  const reproducesL5 = rows.some((r) => r.l5Fail);

  if (options?.writeOutputs) {
    mkdirSync('docs/scene-camera', { recursive: true });
    const l5Count = rows.filter((r) => r.l5Fail).length;
    const l1Count = rows.filter((r) => r.l1Fail).length;
    const lines: string[] = [
      '# K0 — Báo cáo Chẩn đoán Máy Quay Hiện Trạng (Camera Audit)',
      '',
      `- Tổng phép đo: **${rows.length} tổ hợp** (6 cảnh × tất cả stage marks × 4 slot camera hiện tại, mannequin \`Actor3D\` CH = 1.70 m).`,
      `- Tái hiện lỗi **L1 (va chạm/che mặt bởi tường hoặc đồ vật):** **${l1Count}/${rows.length}** trường hợp fail (\`reproducesL1=${reproducesL1}\`).`,
      `- Tái hiện lỗi **L5 (camera không bám chủ thể / lệch điểm đứng / cắt mắt):** **${l5Count}/${rows.length}** trường hợp fail (\`reproducesL5=${reproducesL5}\`).`,
      '',
      '## Mẫu chi tiết (cảnh `old_study` qua 5 stage marks × 4 slot)',
      '| Scene | Stage Mark | Slot | In Frame | Eye Y | Subject Frac | Min Clearance | Face Vis% | Lỗi |',
      '|---|---|---|---:|---:|---:|---:|---:|---|',
      ...rows
        .filter((r) => r.sceneId === 'old_study')
        .map((r) => {
          const flags = [r.l1Fail ? 'L1' : '', r.l5Fail ? 'L5' : ''].filter(Boolean).join(',') || 'OK';
          return `| \`${r.sceneId}\` | \`${r.markId}\` | \`${r.slotId}\` | ${r.subjectInFrame ? 'YES' : 'NO'} | ${r.eyeScreenY} | ${r.subjectFrameFraction} | ${r.minClearanceM}m | ${r.faceVisiblePct}% | **${flags}** |`;
        }),
    ];
    writeFileSync('docs/scene-camera/camera-audit.md', lines.join('\n') + '\n', 'utf-8');
  }

  return { rows, reproducesL1, reproducesL5 };
}

const isMain = process.argv[1]?.endsWith('camera-audit.ts');
if (isMain) {
  const res = runLegacyCameraAudit({ writeOutputs: true });
  console.log(
    JSON.stringify(
      {
        totalChecks: res.rows.length,
        l1Fails: res.rows.filter((r) => r.l1Fail).length,
        l5Fails: res.rows.filter((r) => r.l5Fail).length,
        reproducesL1: res.reproducesL1,
        reproducesL5: res.reproducesL5,
      },
      null,
      2
    )
  );
}
