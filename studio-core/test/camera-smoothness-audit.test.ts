import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { clampToCamVolume } from '../../src/scene/camVolume';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import {
  CinematicCameraController,
  checkFurnitureLineOfSight,
  collectSceneCameraObstacles,
  CINEMATIC_CAMERA_CONFIG,
} from '../src/engine/CinematicCameraController';
import {
  solveDynamicBoundingBoxFraming,
  type CameraRoomBounds,
} from '../src/engine/CameraRig3D';
import type { AspectMode, CameraIntent } from '../src/tokens/tokens';

function getRoomBoundsFromSpec(spec: {
  camVolume: readonly { min: readonly [number, number, number]; max: readonly [number, number, number] }[];
  dimsReal: { w: number; h: number; d: number };
}): CameraRoomBounds {
  if (spec.camVolume.length > 0) {
    return spec.camVolume.reduce(
      (acc, b) => ({
        minX: Math.min(acc.minX, b.min[0]),
        maxX: Math.max(acc.maxX, b.max[0]),
        minY: Math.min(acc.minY, b.min[1]),
        maxY: Math.max(acc.maxY, b.max[1]),
        minZ: Math.min(acc.minZ, b.min[2]),
        maxZ: Math.max(acc.maxZ, b.max[2]),
      }),
      {
        minX: spec.camVolume[0]!.min[0],
        maxX: spec.camVolume[0]!.max[0],
        minY: spec.camVolume[0]!.min[1],
        maxY: spec.camVolume[0]!.max[1],
        minZ: spec.camVolume[0]!.min[2],
        maxZ: spec.camVolume[0]!.max[2],
      }
    );
  }
  const hw = spec.dimsReal.w * 0.5 - 0.35;
  const hd = spec.dimsReal.d * 0.5 - 0.35;
  return { minX: -hw, maxX: hw, minY: 0.45, maxY: spec.dimsReal.h - 0.3, minZ: -hd, maxZ: hd };
}

function countMaxSignFlipsInWindow(values: readonly number[], windowFrames = 30, eps = 2e-4): number {
  const signs: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const dv = values[i]! - values[i - 1]!;
    signs.push(Math.abs(dv) > eps ? (dv > 0 ? 1 : -1) : 0);
  }
  let maxFlips = 0;
  for (let start = 0; start < signs.length; start++) {
    const end = Math.min(signs.length, start + windowFrames);
    let flips = 0;
    let lastNonZero = 0;
    for (let j = start; j < end; j++) {
      const s = signs[j]!;
      if (s === 0) continue;
      if (lastNonZero !== 0 && s !== lastNonZero) {
        flips++;
      }
      lastNonZero = s;
    }
    if (flips > maxFlips) maxFlips = flips;
  }
  return maxFlips;
}

describe('System-Wide Camera Smoothness & Occlusion Audit (30fps)', () => {
  const baseManifest = PackManifestSchema.parse(storytellingManifestJson);
  const manifest = {
    ...baseManifest,
    environments: [
      ...baseManifest.environments,
      { id: 'podcast_studio', label: 'Podcast Studio', version: 1, palette: 'storytelling_night' },
      { id: 'modern_office', label: 'Modern Office', version: 1, palette: 'storytelling_day' },
    ],
  };

  // Sample multi-shot script exercising:
  // - Tight indoor rooms with static desks/sofas/plants (`podcast_studio`, `modern_office`, `old_study`)
  // - Multi-person dialogue (`establishing_wide`, `ots` A->B, `ots` B->A, `reaction`, `orbit`)
  // - Consecutive same-speaker lines (smooth glide continuity)
  // - Long single dialogue line (> 4.5s) with `act=pick_up;read;put_down` (Shot Lock: zero mid-line snap!)
  const auditScriptMd = `---
slug: camera-smoothness-audit
title: "Camera Smoothness Audit"
pack: storytelling
formats: [short_9x16, long_16x9]
rights: original
sources: ["Internal QA"]
target_duration_sec: 45
---

## @scene podcast_studio time=day
{#L001 mood=neutral speaker=host_meocam partner=ong_giao cam=establishing_wide visual=host action=talk} Chào mừng các bạn quay trở lại phòng thu podcast hôm nay với chủ đề camera điện ảnh.
{#L002 mood=witty speaker=host_meocam partner=ong_giao cam=readable_action visual=host action=talk} Chúng ta cùng xem nhân vật vẫn cùng một người nói nối tiếp mượt mà không bị giật khung hình.
{#L003 mood=witty speaker=ong_giao partner=host_meocam cam=ots visual=host action=talk} Góc quay qua vai phải giữ đúng trục một trăm tám mươi độ để không bị đảo trái phải.
{#L004 mood=happy speaker=host_meocam partner=ong_giao cam=ots visual=host action=talk} Chính xác, và người tiền cảnh chỉ chiếm một phần nhỏ ở rìa khung dọc chín mười sáu.
{#L005 mood=surprised speaker=ong_giao partner=host_meocam cam=reaction visual=host action=shock_jump} Cận cảnh biểu cảm phải đẩy người bên cạnh ra ngoài mép khung hình hoàn toàn.
{#L006 mood=dramatic speaker=host_meocam partner=ong_giao cam=orbit visual=host action=talk} Quay vòng orbit cần di chuyển êm ái với biên độ giới hạn không vượt quá góc cho phép.

## @scene modern_office time=day
{#L007 mood=neutral speaker=host_meocam partner=lao_hac cam=establishing_wide visual=host action=talk} Sang văn phòng hiện đại với bàn làm việc lớn ngay phía trước nhân vật chính.
{#L008 mood=sad speaker=host_meocam cam=insert visual=letter action=talk act=pick_up(letter);read(letter);put_down(letter)} Đây là một câu thoại dài hơn năm giây kèm chuỗi hành động cầm lá thư lên đọc kỹ từng dòng chữ rồi nhẹ nhàng đặt xuống bàn mà camera tuyệt đối không được nhảy góc giữa câu.
{#L009 mood=neutral speaker=host_meocam cam=reveal_pullback visual=host action=talk} Cuối cùng là cú máy lùi nhẹ nhàng êm ái bằng đường cong mượt mà.

## @scene old_study time=dusk
{#L010 mood=dramatic speaker=lao_hac partner=ong_giao cam=orbit visual=oil_lamp action=talk} Trở về thư phòng cũ với góc quay vòng kiểm tra xuyên tường và đồ nội thất.
{#L011 mood=sad speaker=ong_giao partner=lao_hac cam=ots visual=host action=talk} Mọi khung hình đều sạch sẽ, không rung trục dọc và không bị bàn che mặt nhân vật.
`;

  it('1. Shot Lock: planner never splits a single dialogue line or act= chain mid-sentence', () => {
    const parsed = parseAndValidateScript(auditScriptMd, manifest);
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    expect(errors, JSON.stringify(errors)).toHaveLength(0);
    const script = parsed.script!;
    const timings = generateDeterministicTimings(script);
    const plan = buildFullShotPlan(script, timings, manifest);

    // L008 has act=pick_up;read;put_down and long duration (> 5s) -> MUST remain ONE single locked shot!
    const l008Shots = plan.shots.filter((s) => s.line_ids.includes('L008'));
    expect(l008Shots.length).toBe(1);
    expect(l008Shots[0]!.camera_intent).toBe('insert');
    expect(l008Shots[0]!.act?.length).toBe(3);

    // Every single dialogue line ID must belong to exactly ONE shot (zero mid-line splits)
    for (const line of script.lines) {
      const matchingShots = plan.shots.filter((s) => s.line_ids.includes(line.id));
      expect(matchingShots.length, `Line ${line.id} was split across ${matchingShots.length} shots`).toBe(1);
    }
  });

  it.each(['9x16', '16x9'] as readonly AspectMode[])(
    '2–5. 30fps Full Timeline Audit (%s): zero mid-line discontinuity, zero Y/Z oscillation, zero furniture occlusion, bounded orbit & 180-degree axis lock',
    (aspect) => {
      const parsed = parseAndValidateScript(auditScriptMd, manifest);
      expect(parsed.script).toBeTruthy();
      const script = parsed.script!;
      const timings = generateDeterministicTimings(script);
      const plan = buildFullShotPlan(script, timings, manifest);

      const fps = plan.fps; // 30fps
      const camera = new THREE.PerspectiveCamera(45, aspect === '9x16' ? 9 / 16 : 16 / 9, 0.1, 120);
      const controller = new CinematicCameraController();

      // Build REAL V3 scenes & collect REAL static furniture meshes
      const uniqueEnvs = Array.from(new Set(plan.shots.map((s) => s.env)));
      const builtScenes = new Map<string, ReturnType<typeof buildSceneV3>>();
      const obstacleMap = new Map<string, ReturnType<typeof collectSceneCameraObstacles>>();
      for (const env of uniqueEnvs) {
        const built = buildSceneV3(env, { seed: 101, timeOfDay: 'day', enableShadows: false });
        builtScenes.set(env, built);
        obstacleMap.set(env, collectSceneCameraObstacles(built.root));
      }

      const midLineDiscontinuities: string[] = [];
      const oscillationViolations: string[] = [];
      const occlusionViolations: string[] = [];
      const orbitAndAxisViolations: string[] = [];

      let sawSameSpeakerGlide = false;
      let sawInstantCut = false;

      try {
        for (let sIdx = 0; sIdx < plan.shots.length; sIdx++) {
          const shot = plan.shots[sIdx]!;
          const built = builtScenes.get(shot.env)!;
          const obstacles = obstacleMap.get(shot.env)!;
          const roomBounds = getRoomBoundsFromSpec(built.spec);

          const centerMark =
            built.spec.stageMarks.find((m) => m.id === 'center') ?? built.spec.stageMarks[0]!;
          const partnerMark = built.spec.stageMarks.find((m) => m.id === 'partner');

          // Swap mark positions deterministically when partner speaks vs primary speaker so dialogue A <-> B is physically real
          const isSecondSpeaker = shot.speaker === 'ong_giao';
          const markA: [number, number, number] = [
            centerMark.pos[0],
            centerMark.posY ?? 0,
            centerMark.pos[1],
          ];
          const markB: [number, number, number] = partnerMark
            ? [partnerMark.pos[0], partnerMark.posY ?? 0, partnerMark.pos[1]]
            : [markA[0] + 1.25, markA[1], markA[2] + 0.15];

          const speakerFeet = isSecondSpeaker && shot.partner ? markB : markA;
          const partnerFeet = shot.partner ? (isSecondSpeaker ? markA : markB) : null;
          const headRadiusM = 0.24;
          const headTopWorldY = speakerFeet[1] + 1.48;
          const speakerHead: [number, number, number] = [
            speakerFeet[0],
            headTopWorldY - headRadiusM * 0.85,
            speakerFeet[2],
          ];
          const subjectYawRad = partnerFeet
            ? Math.atan2(partnerFeet[0] - speakerFeet[0], partnerFeet[2] - speakerFeet[2])
            : (centerMark.yaw * Math.PI) / 180;

          const startFrame = shot.time.start_frame;
          const endFrame = shot.time.end_frame;
          const totalFrames = Math.max(2, endFrame - startFrame);

          const ySeries: number[] = [];
          const zSeries: number[] = [];
          const orbitAzimuths: number[] = [];

          let prevPos: THREE.Vector3 | null = null;
          let prevQuat: THREE.Quaternion | null = null;

          for (let f = startFrame; f <= endFrame; f++) {
            const shotLocalFrame = f - startFrame;
            // Simulate realistic mid-line actor head bob during `act=` to ensure controller does NOT snap!
            const simBobY =
              (shot.act?.length ?? 0) > 0 && shotLocalFrame > totalFrames * 0.65 ? 0.14 : 0;

            const evalRes = controller.evaluateAndApply(camera, {
              shotId: shot.shot_id,
              env: shot.env,
              aspect,
              intent: shot.camera_intent,
              speaker: shot.speaker,
              partner: shot.partner,
              shotLocalFrame,
              shotTotalFrames: totalFrames,
              globalFrame: f,
              fps,
              subjectFeetWorld: speakerFeet,
              headTopWorldY: headTopWorldY + simBobY,
              headRadiusM,
              subjectYawRad,
              secondarySubjectWorld: partnerFeet,
              actorCount: partnerFeet ? 2 : 1,
              roomBounds,
              clampCamVolume: (pos) => clampToCamVolume(built.spec, pos),
              cameraParams: shot.camera_params ?? null,
              furnitureMeshes: obstacles.furnitureMeshes,
              wallMeshes: obstacles.wallMeshes,
            });

            if (shotLocalFrame === 0) {
              if (evalRes.sameSpeakerContinuity && evalRes.transitionMode === 'SMOOTH_GLIDE') {
                sawSameSpeakerGlide = true;
              }
              if (evalRes.transitionMode === 'INSTANT_CUT') {
                sawInstantCut = true;
              }
            }

            const curPos = camera.position.clone();
            const curQuat = camera.quaternion.clone();
            ySeries.push(curPos.y);
            zSeries.push(curPos.z);

            // RULE 1: Mid-line discontinuity check (every frame inside a dialogue line where shotLocalFrame > 0)
            if (shotLocalFrame > 0 && prevPos && prevQuat) {
              const deltaPos = curPos.distanceTo(prevPos);
              const dotQ = Math.min(1, Math.abs(prevQuat.dot(curQuat)));
              const deltaAngleDeg = THREE.MathUtils.radToDeg(2 * Math.acos(dotQ));
              if (deltaPos > 0.25 || deltaAngleDeg > 4.0) {
                midLineDiscontinuities.push(
                  `${shot.shot_id}(${shot.env}/${shot.camera_intent}) f=${shotLocalFrame}: deltaPos=${deltaPos.toFixed(3)}m, deltaAngle=${deltaAngleDeg.toFixed(2)}°`
                );
              }
            }

            // RULE 3: Raycast cameraPos -> speakerHead against ALL static furniture meshes
            const los = checkFurnitureLineOfSight(
              [curPos.x, curPos.y, curPos.z],
              speakerHead,
              obstacles.furnitureMeshes
            );
            if (los.blocked) {
              occlusionViolations.push(
                `${shot.shot_id}(${shot.env}/${shot.camera_intent}) f=${shotLocalFrame}: blocked by "${los.hitMeshName}" at ${los.closestFromCamDist.toFixed(2)}m`
              );
            }

            // RULE 4a: Orbit angle accumulation
            if (shot.camera_intent === 'orbit') {
              const az = Math.atan2(curPos.x - evalRes.target[0], curPos.z - evalRes.target[2]);
              orbitAzimuths.push(az);
            }

            // RULE 4b: 180-Degree Dialogue Axis Lock check
            if (partnerFeet && evalRes.dialogueAxisNormalXZ) {
              const midX = (speakerFeet[0] + partnerFeet[0]) * 0.5;
              const midZ = (speakerFeet[2] + partnerFeet[2]) * 0.5;
              const sideDot =
                (curPos.x - midX) * evalRes.dialogueAxisNormalXZ[0] +
                (curPos.z - midZ) * evalRes.dialogueAxisNormalXZ[1];
              if (sideDot <= 0) {
                orbitAndAxisViolations.push(
                  `${shot.shot_id}(${shot.env}/${shot.camera_intent}) f=${shotLocalFrame}: crossed 180° dialogue axis (sideDot=${sideDot.toFixed(3)})`
                );
              }
            }

            prevPos = curPos;
            prevQuat = curQuat;
          }

          // RULE 2: Continuous Y/Z oscillation check (> 2 consecutive velocity sign flips within 1s)
          const yFlips = countMaxSignFlipsInWindow(ySeries, fps);
          const zFlips = countMaxSignFlipsInWindow(zSeries, fps);
          if (yFlips > 2 || zFlips > 2) {
            oscillationViolations.push(
              `${shot.shot_id}(${shot.env}/${shot.camera_intent}): yFlips/s=${yFlips}, zFlips/s=${zFlips}`
            );
          }

          // RULE 4a verify total orbit sweep <= 60° & velocity <= 18°/sec
          if (shot.camera_intent === 'orbit' && orbitAzimuths.length >= 2) {
            let totalSweepRad = 0;
            let maxStepDegPerSec = 0;
            for (let i = 1; i < orbitAzimuths.length; i++) {
              let dAz = orbitAzimuths[i]! - orbitAzimuths[i - 1]!;
              while (dAz > Math.PI) dAz -= Math.PI * 2;
              while (dAz < -Math.PI) dAz += Math.PI * 2;
              totalSweepRad += Math.abs(dAz);
              const degPerSec = THREE.MathUtils.radToDeg(Math.abs(dAz)) * fps;
              if (degPerSec > maxStepDegPerSec) maxStepDegPerSec = degPerSec;
            }
            const totalSweepDeg = THREE.MathUtils.radToDeg(totalSweepRad);
            if (totalSweepDeg > 60) {
              orbitAndAxisViolations.push(
                `${shot.shot_id}(${shot.env}): orbit total sweep ${totalSweepDeg.toFixed(1)}° > 60°`
              );
            }
            if (maxStepDegPerSec > CINEMATIC_CAMERA_CONFIG.orbitMaxDegPerSec + 1.0) {
              orbitAndAxisViolations.push(
                `${shot.shot_id}(${shot.env}): orbit angular speed ${maxStepDegPerSec.toFixed(1)}°/s > 18°/s`
              );
            }
          }
        }
      } finally {
        builtScenes.forEach((b) => b.dispose());
      }

      expect(sawSameSpeakerGlide, 'Expected same-speaker consecutive lines to use SMOOTH_GLIDE continuity').toBe(true);
      expect(sawInstantCut, 'Expected scene changes / contrasting speaker angles to use INSTANT_CUT').toBe(true);
      expect(midLineDiscontinuities, midLineDiscontinuities.slice(0, 5).join('\n')).toHaveLength(0);
      expect(oscillationViolations, oscillationViolations.slice(0, 5).join('\n')).toHaveLength(0);
      expect(occlusionViolations, occlusionViolations.slice(0, 5).join('\n')).toHaveLength(0);
      expect(orbitAndAxisViolations, orbitAndAxisViolations.slice(0, 5).join('\n')).toHaveLength(0);
    }
  );

  it('6. Clean 9:16 Framing: reaction excludes nearby partner out of frame & OTS keeps foreground <= 22% edge', () => {
    const speakerFeet: [number, number, number] = [0, 0, 0];
    const partnerFeet: [number, number, number] = [1.05, 0, 0.08];
    const headTopY = 1.48;
    const headRadiusM = 0.24;
    const axisNormal: [number, number] = [0, 1];

    // 9:16 reaction with nearby partner -> partner should be pushed cleanly out of horizontal frame
    const reactionSol = solveDynamicBoundingBoxFraming({
      intent: 'reaction',
      aspect: '9x16',
      subjectFeetWorld: speakerFeet,
      headTopWorldY: headTopY,
      headRadiusM,
      subjectYawRad: 0.15,
      secondarySubjectWorld: partnerFeet,
      dialogueAxisNormalXZ: axisNormal,
    });
    const cam = new THREE.PerspectiveCamera(reactionSol.fovDeg, 9 / 16, 0.1, 100);
    cam.position.set(reactionSol.position[0], reactionSol.position[1], reactionSol.position[2]);
    cam.lookAt(reactionSol.target[0], reactionSol.target[1], reactionSol.target[2]);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const partnerHeadNdc = new THREE.Vector3(partnerFeet[0], 1.15, partnerFeet[2]).project(cam);
    expect(Math.abs(partnerHeadNdc.x)).toBeGreaterThanOrEqual(1.0);

    // 9:16 OTS -> foreground shoulder/head strictly <= 22% edge
    const otsSol = solveDynamicBoundingBoxFraming({
      intent: 'ots',
      aspect: '9x16',
      subjectFeetWorld: speakerFeet,
      headTopWorldY: headTopY,
      headRadiusM,
      subjectYawRad: Math.atan2(partnerFeet[0], partnerFeet[2]),
      secondarySubjectWorld: partnerFeet,
      dialogueAxisNormalXZ: axisNormal,
    });
    expect(otsSol.otsForegroundEdgeFraction).not.toBeNull();
    expect(otsSol.otsForegroundEdgeFraction!).toBeLessThanOrEqual(0.225);
    expect(otsSol.headTopFraction).toBeGreaterThanOrEqual(0.175);
  });

  it('7. Anti-occlusion synthetic desk test: camera smoothly clears blocking desk with >= 0.25m clearance and 0 hits', () => {
    const deskRoot = new THREE.Group();
    const deskMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.35, 0.7),
      new THREE.MeshBasicMaterial()
    );
    deskMesh.name = 'studio_podcast_desk';
    // Place tall desk directly between speaker at (0,0,0) and typical camera at (0, 1.2, 2.8)
    deskMesh.position.set(0, 0.675, 1.45);
    deskRoot.add(deskMesh);
    deskRoot.updateMatrixWorld(true);

    const obstacles = collectSceneCameraObstacles(deskRoot);
    expect(obstacles.furnitureMeshes.length).toBe(1);

    const controller = new CinematicCameraController();
    const camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
    const speakerFeet: [number, number, number] = [0, 0, 0];
    const headTopY = 1.42;
    const speakerHead: [number, number, number] = [0, headTopY - 0.24 * 0.85, 0];

    const intents: readonly CameraIntent[] = ['establishing_wide', 'readable_action', 'reaction'];
    let globalFrame = 0;
    for (const intent of intents) {
      for (let local = 0; local < 30; local++) {
        controller.evaluateAndApply(camera, {
          shotId: `S_${intent}`,
          env: 'synthetic_desk_room',
          aspect: '9x16',
          intent,
          speaker: 'host_meocam',
          shotLocalFrame: local,
          shotTotalFrames: 30,
          globalFrame: globalFrame++,
          fps: 30,
          subjectFeetWorld: speakerFeet,
          headTopWorldY: headTopY,
          headRadiusM: 0.24,
          subjectYawRad: 0,
          roomBounds: { minX: -2.2, maxX: 2.2, minY: 0.45, maxY: 2.8, minZ: -2.2, maxZ: 2.6 },
          furnitureMeshes: obstacles.furnitureMeshes,
        });
        const los = checkFurnitureLineOfSight(
          [camera.position.x, camera.position.y, camera.position.z],
          speakerHead,
          obstacles.furnitureMeshes
        );
        expect(los.blocked, `${intent} frame ${local} blocked by ${los.hitMeshName}`).toBe(false);
      }
    }
  });
});
