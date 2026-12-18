/**
 * K10 — AUTOMATED CAMERA QA GATES (K-G1…K-G12)
 * Evaluates all 12 Camera V3 gates across 6 scenes × 16 presets × 2 aspects (16:9 & 9:16),
 * all 15 K6 camera moves, and the 12-shot K9 `Dev-CameraLogicDemo` dialogue sequence!
 */

import { CANONICAL_SCENE_IDS } from '../../../studio-core/src/tokens/scene.tokens';
import { CAMERA_TOKENS } from '../../../studio-core/src/tokens/camera.tokens';
import { buildSceneV3 } from '../../scene/buildScene';
import { CAMERA_PRESETS, buildShotSpecFromPreset } from '../presets';
import { solveShot, type AspectPreset } from '../solveShot';
import { auditMoveKinematics, generateMoveKeyframes } from '../moves';
import type { CameraMoveType } from '../ShotSpec';
import { DEV_CAMERA_LOGIC_DEMO_SPECS, solveSequenceSchedule } from '../../engine/ShotRunner';

export interface CameraGateItem {
  readonly id:
    | 'K-G1'
    | 'K-G2'
    | 'K-G3'
    | 'K-G4'
    | 'K-G5'
    | 'K-G6'
    | 'K-G7'
    | 'K-G8'
    | 'K-G9'
    | 'K-G10'
    | 'K-G11'
    | 'K-G12';
  readonly title: string;
  readonly passed: boolean;
  readonly value: string;
  readonly threshold: string;
  readonly detail: string;
}

export interface PresetMatrixCell {
  readonly sceneId: string;
  readonly presetId: string;
  readonly aspect: AspectPreset;
  readonly passed: boolean;
  readonly kg1: boolean;
  readonly kg2: boolean;
  readonly kg3: boolean;
  readonly kg4: boolean;
  readonly kg5: boolean;
  readonly kg12: boolean;
  readonly fov: number;
  readonly minClearanceM: number;
  readonly collisionStep: string;
  readonly issues: readonly string[];
}

export interface CameraSuiteReport {
  readonly passed: boolean;
  readonly gates: readonly CameraGateItem[];
  readonly matrix: readonly PresetMatrixCell[];
  readonly movesTested: number;
  readonly movesPassed: number;
  readonly sequenceShots: number;
  readonly sequenceHashA: string;
  readonly sequenceHashB: string;
}

export const ALL_CAMERA_MOVES: readonly CameraMoveType[] = [
  'static',
  'pan',
  'tilt',
  'dolly_in',
  'dolly_out',
  'truck',
  'pedestal',
  'push_in',
  'pull_out',
  'reveal_pullback',
  'orbit',
  'follow',
  'crane',
  'whip_pan',
  'rack_to_subject',
];

export function runAllMovesAudit(): {
  passed: boolean;
  results: ReturnType<typeof auditMoveKinematics>[];
} {
  const results = ALL_CAMERA_MOVES.map((moveType) => {
    const kfs = generateMoveKeyframes({
      moveType,
      motivation: moveType === 'whip_pan' ? 'transition' : moveType === 'reveal_pullback' ? 'reveal' : 'emphasize',
      ease: 'inOutCubic',
      durationFrames: 72,
      basePos: [0, 1.5, 2.6],
      baseTarget: [0, 1.4, 0],
      baseFov: 35,
      focusPoint: [0, 1.45, 0],
      secondaryFocusPoint: [0.8, 1.45, 0],
    });
    return auditMoveKinematics(moveType, kfs);
  });
  return {
    passed: results.every((r) => r.passed),
    results,
  };
}

export function evaluateCameraGates(options?: {
  sceneIds?: readonly string[];
  presetIds?: readonly string[];
  seed?: number;
}): CameraSuiteReport {
  const sceneIds = options?.sceneIds ?? CANONICAL_SCENE_IDS;
  const presets = options?.presetIds
    ? CAMERA_PRESETS.filter((p) => options.presetIds!.includes(p.id))
    : CAMERA_PRESETS;
  const seed = options?.seed ?? 245;

  const matrix: PresetMatrixCell[] = [];
  let kg1Fails = 0;
  let kg2Fails = 0;
  let kg3Fails = 0;
  let kg4Fails = 0;
  let kg5Fails = 0;
  let kg12Fails = 0;
  let determinismFails = 0;

  for (const sceneId of sceneIds) {
    const built = buildSceneV3(sceneId, { seed, timeOfDay: 'day', enableShadows: false });
    try {
      for (const preset of presets) {
        const shotSpec = buildShotSpecFromPreset({
          presetId: preset.id,
          sceneId: built.spec.id,
        });
        for (const aspect of ['16:9', '9:16'] as const) {
          const solA = solveShot(shotSpec, {
            aspect,
            sceneSpec: built.spec,
            sceneRoot: built.root,
          });
          // Quick determinism sample on UI slots
          if (preset.isUiSlot && aspect === '16:9') {
            const solB = solveShot(shotSpec, {
              aspect,
              sceneSpec: built.spec,
              sceneRoot: built.root,
            });
            if (solA.keyframeHash !== solB.keyframeHash) determinismFails++;
          }

          const kg1 = solA.framing.kg1SafeAndHeadPassed;
          const kg2 = solA.framing.kg2EyeAndHeadroomPassed;
          const kg3 = solA.framing.kg3FillPassed;
          const kg4 =
            solA.collision.passed &&
            solA.collision.minClearanceM >= CAMERA_TOKENS.collision.cameraRadiusM - 0.002;
          const kg5 = solA.framing.kg5FaceVisibilityPassed;
          const kg12 = solA.framing.kg12FovPassed;

          if (!kg1) kg1Fails++;
          if (!kg2) kg2Fails++;
          if (!kg3) kg3Fails++;
          if (!kg4) kg4Fails++;
          if (!kg5) kg5Fails++;
          if (!kg12) kg12Fails++;

          matrix.push({
            sceneId: built.spec.id,
            presetId: preset.id,
            aspect,
            passed: kg1 && kg2 && kg3 && kg4 && kg5 && kg12,
            kg1,
            kg2,
            kg3,
            kg4,
            kg5,
            kg12,
            fov: solA.fov,
            minClearanceM: solA.collision.minClearanceM,
            collisionStep: solA.collision.stepTaken,
            issues: [
              ...solA.framing.issues,
              ...(kg4 ? [] : [solA.collision.suggestion ?? 'K-G4 collision unresolved']),
            ],
          });
        }
      }
    } finally {
      built.dispose();
    }
  }

  // K6 moves kinematics audit
  const movesAudit = runAllMovesAudit();
  const movesPassed = movesAudit.results.filter((r) => r.passed).length;

  // K7 & K9 sequence audit + determinism hash check
  const seqA = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed });
  const seqB = solveSequenceSchedule(DEV_CAMERA_LOGIC_DEMO_SPECS, { aspect: '16:9', seed });
  const seqDeterministic = seqA.sequenceHash === seqB.sequenceHash;
  if (!seqDeterministic) determinismFails++;

  const totalCells = matrix.length;
  const dualAspectPassed = matrix.filter((m) => m.passed).length;
  const firstFailDetail = (pred: (c: PresetMatrixCell) => boolean) => {
    const f = matrix.find((c) => !pred(c));
    return f ? `${f.sceneId}/${f.presetId}(${f.aspect}): ${f.issues[0] ?? 'failed'}` : `All ${totalCells} cells passed`;
  };

  const gates: CameraGateItem[] = [
    {
      id: 'K-G1',
      title: 'Focus trong vùng an toàn 10% & đầu trọn khung',
      passed: kg1Fails === 0,
      value: `${totalCells - kg1Fails}/${totalCells}`,
      threshold: '100%',
      detail: firstFailDetail((c) => c.kg1),
    },
    {
      id: 'K-G2',
      title: 'Đường mắt 0.28–0.40 & headroom 4–14%',
      passed: kg2Fails === 0,
      value: `${totalCells - kg2Fails}/${totalCells}`,
      threshold: '100%',
      detail: firstFailDetail((c) => c.kg2),
    },
    {
      id: 'K-G3',
      title: 'Tỷ lệ chủ thể chiếm khung (±8%)',
      passed: kg3Fails === 0,
      value: `${totalCells - kg3Fails}/${totalCells}`,
      threshold: '±8%',
      detail: firstFailDetail((c) => c.kg3),
    },
    {
      id: 'K-G4',
      title: 'Va chạm camera >= 0.35m, không cắt near',
      passed: kg4Fails === 0,
      value: `${kg4Fails} lỗi / ${totalCells}`,
      threshold: '0 lỗi',
      detail: firstFailDetail((c) => c.kg4),
    },
    {
      id: 'K-G5',
      title: 'Mặt chủ thể thấy >= 95% (trừ fgOccluder)',
      passed: kg5Fails === 0,
      value: `${totalCells - kg5Fails}/${totalCells}`,
      threshold: '100%',
      detail: firstFailDetail((c) => c.kg5),
    },
    {
      id: 'K-G6',
      title: 'Luật trục 180°',
      passed: seqA.audit.kg6Passed,
      value: seqA.audit.kg6Passed ? '0 vi phạm' : 'Có vi phạm',
      threshold: '0 vi phạm',
      detail: `Dev-CameraLogicDemo (${seqA.audit.shotCount} shots)`,
    },
    {
      id: 'K-G7',
      title: 'Luật 30° / đổi cỡ cảnh',
      passed: seqA.audit.kg7Passed,
      value: seqA.audit.kg7Passed ? '0 vi phạm' : 'Có vi phạm',
      threshold: '0 vi phạm',
      detail: `${seqA.audit.pairs.length} shot pairs audited`,
    },
    {
      id: 'K-G8',
      title: 'Giới hạn tốc độ / jerk / easing / settle',
      passed: movesAudit.passed,
      value: `${movesPassed}/${ALL_CAMERA_MOVES.length} moves`,
      threshold: '0 vi phạm',
      detail: movesAudit.passed
        ? 'All 15 moves pass velocity/accel/jerk/settle'
        : movesAudit.results
            .filter((r) => !r.passed)
            .map((r) => `${r.moveType}: ${r.issues[0]}`)
            .join('; '),
    },
    {
      id: 'K-G9',
      title: 'Chuyển cảnh hợp lệ & shot thiết lập đầu cảnh',
      passed: seqA.audit.kg9Passed && seqA.audit.passed,
      value: `${seqA.audit.violations.length} vi phạm`,
      threshold: '0 vi phạm',
      detail:
        seqA.audit.violations.length === 0
          ? 'cut, dissolve(8f), fade(16f), reveal_pullback(24f), whip_pan(8f)'
          : seqA.audit.violations[0]!.message,
    },
    {
      id: 'K-G10',
      title: 'Cả 16:9 và 9:16 pass K-G1…K-G5',
      passed: dualAspectPassed === totalCells,
      value: `${dualAspectPassed}/${totalCells}`,
      threshold: '100%',
      detail: `${sceneIds.length} scenes × ${presets.length} presets × 2 aspects`,
    },
    {
      id: 'K-G11',
      title: 'Tất định (băm keyframe + chuỗi shot)',
      passed: determinismFails === 0,
      value: seqA.sequenceHash,
      threshold: '100% khớp',
      detail: `Run1=${seqA.sequenceHash}, Run2=${seqB.sequenceHash}`,
    },
    {
      id: 'K-G12',
      title: 'FOV trong khoảng cho phép của scale',
      passed: kg12Fails === 0,
      value: `${totalCells - kg12Fails}/${totalCells}`,
      threshold: '100%',
      detail: firstFailDetail((c) => c.kg12),
    },
  ];

  return {
    passed: gates.every((x) => x.passed),
    gates,
    matrix,
    movesTested: ALL_CAMERA_MOVES.length,
    movesPassed,
    sequenceShots: seqA.audit.shotCount,
    sequenceHashA: seqA.sequenceHash,
    sequenceHashB: seqB.sequenceHash,
  };
}
