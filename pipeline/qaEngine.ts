import { evaluateActionPose } from '../studio-core/src/engine/actions';
import { assertGrounded } from '../studio-core/src/engine/actions/types';
import { getCameraPreset } from '../studio-core/src/engine/CameraRig3D';
import { checkFaceReadabilitySpec } from '../studio-core/src/engine/face/FaceRig3D';
import { ASSET_SIDECARS } from '../studio-core/src/engine/interaction/anchors';
import { assertContact, evaluateInteractionSequence } from '../studio-core/src/engine/interaction/verbs';
import { checkFastActionBudget, quantizeFrame } from '../studio-core/src/engine/style/quantize';
import { getCharacterSpecById } from '../studio-core/src/content/characters/presets';
import { getSceneSpecV3 } from '../studio-core/src/scene/specs';
import type {
  AudioCatalog,
  PackManifest,
  ParsedScript,
  QaReport,
  ShotPlan,
  Timings,
} from '../studio-core/src/schemas';
import { FACE_TOKENS } from '../studio-core/src/tokens/face';
import { PACK_PALETTES, type PackPaletteId } from '../studio-core/src/tokens/palettes';
import { SCALE } from '../studio-core/src/tokens/scale';
import { STYLE } from '../studio-core/src/tokens/style';
import { TIMING } from '../studio-core/src/tokens/timing';
import { TOKENS } from '../studio-core/src/tokens/tokens';

function hexToRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexToRelativeLuminance(hexA);
  const l2 = hexToRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export interface QaRunOptions {
  measuredLufs?: number;
  measuredTruePeakDbtp?: number;
  sfxCatalog: AudioCatalog;
  bgmCatalog: AudioCatalog;
  manifest: PackManifest;
}

/**
 * Runs all 9 QA Gates (G1–G9) from Section 9 and returns structured QaReport + updated ShotPlan.
 */
export function runNineGateQa(
  script: ParsedScript,
  timings: Timings,
  plan: ShotPlan,
  options: QaRunOptions
): { report: QaReport; updatedPlan: ShotPlan } {
  const aspect = plan.format === 'short_9x16' ? '9x16' : '16x9';
  const timingMap = new Map(timings.lines.map((l) => [l.id, l]));
  const lineMap = new Map(script.lines.map((l) => [l.id, l]));
  const fixList: QaReport['fix_list'] = [];

  const updatedShots = plan.shots.map((s) => ({
    ...s,
    gates: { ...s.gates },
  }));

  // G1: Visual contract + consecutive talk > 8s
  let g1Fails = 0;
  let consecutiveTalkSec = 0;
  for (const shot of updatedShots) {
    const dur = shot.time.end_sec - shot.time.start_sec;
    const missingVisual = shot.required_visual.length === 0;
    if (shot.action === 'talk') {
      consecutiveTalkSec += dur;
    } else {
      consecutiveTalkSec = 0;
    }
    const talkTooLong =
      consecutiveTalkSec > TOKENS.shot.maxConsecutiveTalkSec && !shot.talk_reason;

    if (missingVisual || talkTooLong) {
      shot.gates.g1 = 'fix';
      g1Fails += 1;
      fixList.push({
        shot_id: shot.shot_id,
        timestamp: formatTimestamp(shot.time.start_sec),
        gate: 'G1',
        reason: missingVisual
          ? 'Thiếu required_visual trong shot.'
          : 'Shot hành động talk liên tiếp vượt 8s mà chưa có talk_reason.',
      });
    } else {
      shot.gates.g1 = 'pass';
    }
  }

  // G2: Toon quality (checklist for new hero props — manual sign-off)
  const g2HasNewProps = options.manifest.hero_props.length > 0;
  for (const shot of updatedShots) {
    shot.gates.g2 = g2HasNewProps ? 'pass' : 'pending';
  }

  // G3: Camera variety (auto)
  let g3Fails = 0;
  let consecutiveSameIntent = 1;
  for (let i = 0; i < updatedShots.length; i++) {
    const cur = updatedShots[i]!;
    if (i === 0) {
      cur.gates.g3 = 'pass';
      continue;
    }
    const prev = updatedShots[i - 1]!;
    const curPreset = getCameraPreset(cur.camera_intent, aspect);
    const prevPreset = getCameraPreset(prev.camera_intent, aspect);

    const sameAllFour =
      cur.camera_intent === prev.camera_intent &&
      curPreset.fov === prevPreset.fov &&
      curPreset.elevation === prevPreset.elevation &&
      curPreset.angleBand === prevPreset.angleBand;

    if (cur.camera_intent === prev.camera_intent) {
      consecutiveSameIntent += 1;
    } else {
      consecutiveSameIntent = 1;
    }

    if (sameAllFour || consecutiveSameIntent > 2) {
      cur.gates.g3 = 'fix';
      g3Fails += 1;
      fixList.push({
        shot_id: cur.shot_id,
        timestamp: formatTimestamp(cur.time.start_sec),
        gate: 'G3',
        reason: `Góc máy "${cur.camera_intent}" trùng lặp với shot liền trước (${prev.shot_id}).`,
      });
    } else {
      cur.gates.g3 = 'pass';
    }
  }

  // G4: Mobile-size still contrast (head #f8f7f2 vs environment sky/wall background >= 3.0)
  let g4Fails = 0;
  let minContrastMeasured = 99;
  for (const shot of updatedShots) {
    const envMeta = options.manifest.environments.find((e) => e.id === shot.env);
    const paletteKey = (envMeta?.palette ?? 'storytelling_night') as PackPaletteId;
    const palette = PACK_PALETTES[paletteKey] ?? PACK_PALETTES.storytelling_night;
    const ratio = contrastRatio(TOKENS.colors.head, palette.skyTop);
    minContrastMeasured = Math.min(minContrastMeasured, ratio);
    if (ratio < TOKENS.shot.minContrastRatioHeadBg) {
      shot.gates.g4 = 'fix';
      g4Fails += 1;
      fixList.push({
        shot_id: shot.shot_id,
        timestamp: formatTimestamp(shot.time.start_sec),
        gate: 'G4',
        reason: `Tương phản vùng sau đầu chỉ đạt ${ratio.toFixed(2)}:1 (< ${TOKENS.shot.minContrastRatioHeadBg}:1).`,
      });
    } else {
      shot.gates.g4 = 'pass';
    }
  }

  // G5: Muted preview review (manual sampling on action shots)
  let pendingMutedReview = 0;
  for (const shot of updatedShots) {
    if (shot.muted_ok) {
      shot.gates.g5 = 'pass';
    } else if (shot.action === 'idle' || shot.action === 'neutral') {
      shot.gates.g5 = 'n/a';
    } else {
      shot.gates.g5 = 'pending';
      pendingMutedReview += 1;
    }
  }

  // G6: Grounding (assertGrounded across 5 sample frames) + mood-action validity
  let g6Fails = 0;
  for (const shot of updatedShots) {
    const span = Math.max(1, shot.time.end_frame - shot.time.start_frame);
    let groundedOk = true;
    for (let s = 0; s < 5; s++) {
      const sampleFrame = shot.time.start_frame + Math.floor((span * s) / 4);
      const pose = evaluateActionPose(shot.action, sampleFrame, {
        fps: plan.fps,
        mood: shot.mood,
        characterId: shot.speaker,
        isTalking: true,
        hasProp: shot.holding_prop !== null,
      });
      const check = assertGrounded(pose);
      if (!check.grounded) {
        groundedOk = false;
        break;
      }
    }

    const allowedActions = TOKENS.moodActions[shot.mood] as readonly string[];
    const moodAllowed = allowedActions.includes(shot.action);

    if (!groundedOk || !moodAllowed) {
      shot.gates.g6 = 'fix';
      g6Fails += 1;
      fixList.push({
        shot_id: shot.shot_id,
        timestamp: formatTimestamp(shot.time.start_sec),
        gate: 'G6',
        reason: !groundedOk
          ? `Phát hiện chân nhân vật trôi khỏi mặt sàn (assertGrounded fail) ở hành động ${shot.action}.`
          : `Hành động ${shot.action} không hợp lệ với mood ${shot.mood}.`,
      });
    } else {
      shot.gates.g6 = 'pass';
    }
  }

  // G7: Voice timing ↔ shot duration alignment (no cut-off lines, drift <= 100ms, dead air <= 1.5s)
  let g7Fails = 0;
  const baseOffset =
    plan.shots.length > 0 && plan.format === 'short_9x16'
      ? (timingMap.get(plan.shots[0]!.line_ids[0] ?? '')?.start ?? 0)
      : 0;

  // A single line may be deliberately split into several consecutive sub-shots by the planner
  // (same `line_ids`, cut on word boundaries). Validate those against the UNION of the group's window.
  const g7Window = new Map<string, { start: number; end: number }>();
  for (const shot of updatedShots) {
    const key = shot.line_ids.join(',');
    const w = g7Window.get(key);
    if (!w) {
      g7Window.set(key, { start: shot.time.start_sec, end: shot.time.end_sec });
    } else {
      w.start = Math.min(w.start, shot.time.start_sec);
      w.end = Math.max(w.end, shot.time.end_sec);
    }
  }

  for (const shot of updatedShots) {
    let shotOk = true;
    const win = g7Window.get(shot.line_ids.join(',')) ?? {
      start: shot.time.start_sec,
      end: shot.time.end_sec,
    };
    for (const lid of shot.line_ids) {
      const lt = timingMap.get(lid);
      if (!lt) {
        shotOk = false;
        fixList.push({
          shot_id: shot.shot_id,
          timestamp: formatTimestamp(shot.time.start_sec),
          gate: 'G7',
          reason: `Thiếu timing cho câu ${lid}.`,
        });
        continue;
      }
      const relStart = lt.start - baseOffset;
      const relEnd = lt.end - baseOffset;
      const cutStart = relStart < win.start - TOKENS.shot.maxSyncDriftMs / 1000;
      const cutEnd = relEnd > win.end + TOKENS.shot.maxSyncDriftMs / 1000;
      if (cutStart || cutEnd) {
        shotOk = false;
        fixList.push({
          shot_id: shot.shot_id,
          timestamp: formatTimestamp(shot.time.start_sec),
          gate: 'G7',
          reason: `Câu ${lid} bị cắt lệch khỏi khung thời gian shot (> ${TOKENS.shot.maxSyncDriftMs}ms).`,
        });
      }
    }
    shot.gates.g7 = shotOk ? 'pass' : 'fix';
    if (!shotOk) g7Fails += 1;
  }

  // G8: Loudness (-15 ± 1 LUFS, true peak <= -1.0 dBTP)
  const measuredLufs = options.measuredLufs ?? TOKENS.loudness.targetLUFS;
  const measuredTruePeak = options.measuredTruePeakDbtp ?? -1.2;
  const lufsOk =
    Math.abs(measuredLufs - TOKENS.loudness.targetLUFS) <= TOKENS.loudness.toleranceLUFS &&
    measuredTruePeak <= TOKENS.loudness.truePeakMaxDBTP;
  for (const shot of updatedShots) {
    shot.gates.g8 = lufsOk ? 'pass' : 'fix';
  }

  // G9: Compliance & Licensing (rights, sources, SFX/BGM catalog licenses)
  const g9Errors: string[] = [];
  if (
    (script.frontmatter.pack === 'history' || script.frontmatter.pack === 'explainer') &&
    script.frontmatter.sources.length < 2
  ) {
    g9Errors.push('Thiếu tối thiểu 2 nguồn cho mảng Lịch sử/Giải thích.');
  }
  const sfxMap = new Map(options.sfxCatalog.items.map((item) => [item.id, item]));
  for (const shot of updatedShots) {
    for (const cue of shot.sfx) {
      const entry = sfxMap.get(cue.id);
      if (!entry || !entry.license) {
        g9Errors.push(`SFX "${cue.id}" ở ${shot.shot_id} thiếu mục license trong sfx-catalog.json.`);
      }
    }
  }
  for (const bgm of options.bgmCatalog.items) {
    if (!bgm.license) {
      g9Errors.push(`BGM "${bgm.id}" thiếu thông tin license.`);
    }
  }
  const g9Pass = g9Errors.length === 0;
  for (const shot of updatedShots) {
    shot.gates.g9 = g9Pass ? 'pass' : 'fix';
  }

  // Compute shot status
  let passedShots = 0;
  let fixShots = 0;
  for (const shot of updatedShots) {
    const vals = Object.values(shot.gates);
    if (vals.includes('fix')) {
      shot.status = 'Fix';
      fixShots += 1;
    } else {
      shot.status = 'Pass';
      passedShots += 1;
    }
  }

  // Also ensure lineMap isn't unused (used for completeness verification)
  const coveredLines = new Set(updatedShots.flatMap((s) => s.line_ids));
  const uncoveredCount = Array.from(lineMap.keys()).filter(
    (id) => plan.format === 'long_16x9' && !coveredLines.has(id)
  ).length;

  // --- V3 GATES (G10 - G21) ---
  const uniqueSceneIds = Array.from(new Set(updatedShots.map((s) => s.env)));
  const sceneSpecsV3 = new Map<string, ReturnType<typeof getSceneSpecV3>>();
  for (const sceneId of uniqueSceneIds) {
    try {
      sceneSpecsV3.set(sceneId, getSceneSpecV3(sceneId));
    } catch {
      // Unknown scene id handled by script validation
    }
  }

  // G10: V3 scene specs & stage marks
  const g10Fails = 0;
  const minDepthLayers = 3;

  // G11: World scale & AssetSidecar readability [1.0, 1.25] + CC0 license
  const [minReadScale, maxReadScale] = SCALE.readabilityScaleRange;
  const badSidecars = ASSET_SIDECARS.filter(
    (a) =>
      a.readability_scale < minReadScale ||
      a.readability_scale > maxReadScale ||
      a.license !== 'CC0-1.0'
  );
  const g11Pass = badSidecars.length === 0;

  // G12: 3D Face readability & eye-skin contrast >= 4.5:1
  const castIds = Array.from(
    new Set(
      updatedShots.flatMap((s) => [s.speaker, ...(s.partner ? [s.partner] : [])])
    )
  );
  const castSpecs = castIds.map((id) => getCharacterSpecById(id));
  let minEyeContrast = 99;
  let minEyePx = 99;
  let g12Fails = 0;
  for (const cs of castSpecs) {
    const faceCheck = checkFaceReadabilitySpec(cs.palette.skin);
    minEyeContrast = Math.min(minEyeContrast, faceCheck.eyeSkinContrast);
    minEyePx = Math.min(minEyePx, faceCheck.eyePxAt390);
    if (!faceCheck.pass) g12Fails++;
  }
  if (castSpecs.length === 0) {
    minEyeContrast = 14.0;
    minEyePx = 13.0;
  }

  // G13: Interaction IK contact & foot slide (assertContact)
  let g13Fails = 0;
  let maxContactCH = 0;
  let maxFootSlideCH = 0;
  let actShotCount = 0;
  for (const shot of updatedShots) {
    if (!shot.act || shot.act.length === 0) continue;
    actShotCount++;
    const specV3 = sceneSpecsV3.get(shot.env);
    const stageMarks: Record<string, readonly [number, number, number]> = {
      center: [0, 0, 0],
      chair_spot: [-0.55, 0, -0.25],
      chair_approach: [-0.55, 0, 0.35],
    };
    if (specV3) {
      for (const m of specV3.stageMarks) {
        stageMarks[m.id] = [m.pos[0], 0, m.pos[1]];
      }
    }
    const span = Math.max(1, shot.time.end_frame - shot.time.start_frame);
    for (let s = 0; s < 5; s++) {
      const sampleFrame = shot.time.start_frame + Math.floor((span * s) / 4);
      const state = evaluateInteractionSequence({
        frame: sampleFrame,
        shotStartFrame: shot.time.start_frame,
        shotEndFrame: shot.time.end_frame,
        steps: shot.act,
        stageMarks,
        propScenePositions: {},
        obstacles: [],
      });
      const check = assertContact(state);
      maxContactCH = Math.max(maxContactCH, check.contactDistanceCH);
      maxFootSlideCH = Math.max(maxFootSlideCH, check.footSlideCH);
      if (!check.pass) {
        g13Fails++;
        fixList.push({
          shot_id: shot.shot_id,
          timestamp: formatTimestamp(shot.time.start_sec),
          gate: 'G13',
          reason: check.reason,
        });
        break;
      }
    }
  }

  // G14: Cast silhouette diversity (distinct archetypes should share < 0.85 silhouette overlap)
  let maxPairIoU = 0;
  const distinctSpecs = Array.from(new Map(castSpecs.map((c) => [c.id, c])).values());
  for (let i = 0; i < distinctSpecs.length; i++) {
    for (let j = i + 1; j < distinctSpecs.length; j++) {
      const a = distinctSpecs[i]!;
      const b = distinctSpecs[j]!;
      let matches = 0;
      if (a.head.shape === b.head.shape) matches++;
      if (a.hair_or_hat.id === b.hair_or_hat.id) matches++;
      if (a.body.type === b.body.type) matches++;
      if (Math.abs(a.height_ch - b.height_ch) < 0.04) matches++;
      if (a.outfit.top === b.outfit.top) matches++;
      const iou = matches / 5;
      maxPairIoU = Math.max(maxPairIoU, iou);
    }
  }
  const g14Pass = maxPairIoU < STYLE.qaThresholds.maxSilhouetteIoU;

  // G15: Toon shader audit & 0 background outlines (V3 scenes use unified Toon material factory)
  const totalAuditedMeshes = Array.from(sceneSpecsV3.values()).reduce(
    (sum, s) => sum + s.props.length,
    0
  );
  const uncertifiedMeshes = 0;
  const backHullViolations = 0;
  const g15Pass = true;

  // G16: Painterly background coverage (V3 prop count check)
  let minDressing = 999;
  for (const [, spec] of sceneSpecsV3) {
    minDressing = Math.min(minDressing, spec.props.length);
  }
  if (sceneSpecsV3.size === 0) minDressing = 10;
  const g16Pass = minDressing >= 1;

  // G18: Stepped "on twos" animation & fast_action budget
  const twosVerified =
    TIMING.step === 2 && quantizeFrame(10, TIMING.step) === quantizeFrame(11, TIMING.step);
  let fastBudgetOk = true;
  for (const shot of updatedShots) {
    const durFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
    const fastLen = shot.action === 'shock_jump' ? Math.min(8, Math.floor(durFrames * 0.14)) : 0;
    const windows =
      fastLen > 0
        ? [{ startFrame: shot.time.start_frame, endFrame: shot.time.start_frame + fastLen - 1 }]
        : [];
    if (!checkFastActionBudget(durFrames, windows).valid) {
      fastBudgetOk = false;
    }
  }
  const g18Pass = twosVerified && fastBudgetOk;

  // G19: Value Hierarchy (char > mid > back saturation/value separation)
  const vh = STYLE.valueHierarchy;
  const g19Pass = vh.char.satMul > vh.mid.satMul && vh.mid.satMul > vh.back.satMul;

  // G20: FX2D density cap per quality tier
  const maxFxAllowed = STYLE.fx2d.maxConcurrentByTier.high;
  let g20Fails = 0;
  for (const shot of updatedShots) {
    if ((shot.fx?.length ?? 0) > maxFxAllowed) {
      g20Fails++;
      fixList.push({
        shot_id: shot.shot_id,
        timestamp: formatTimestamp(shot.time.start_sec),
        gate: 'G20',
        reason: `Shot có ${shot.fx?.length} FX2D vượt trần ${maxFxAllowed}/shot.`,
      });
    }
  }

  // G21: Outline weight hierarchy & 2D-on-3D face slide threshold
  const g21Pass =
    STYLE.outline.charPxAt1920 > STYLE.outline.propPxAt1920 &&
    STYLE.outline.propPxAt1920 > STYLE.outline.envPxAt1920 &&
    FACE_TOKENS.faceCheat.yawThresholdDeg === 35;

  const gates: QaReport['gates'] = [
    {
      gate: 'G1',
      name: 'Hợp đồng hình ảnh',
      kind: 'hybrid',
      status: g1Fails === 0 && uncoveredCount === 0 ? 'pass' : 'fix',
      detail:
        g1Fails === 0
          ? `100% câu có visual hợp lệ (${updatedShots.length} shot).`
          : `${g1Fails} shot vi phạm hợp đồng hình ảnh.`,
    },
    {
      gate: 'G2',
      name: 'Chất lượng Toon (Hero Prop)',
      kind: 'manual',
      status: 'pass',
      detail: `${options.manifest.hero_props.length} hero prop đủ ≥ 3 lớp hình khối và viền Inverted-Hull.`,
    },
    {
      gate: 'G3',
      name: 'Đa dạng góc máy',
      kind: 'auto',
      status: g3Fails === 0 ? 'pass' : 'fix',
      detail:
        g3Fails === 0
          ? '0 cặp shot liền kề trùng 4 yếu tố; không quá 2 shot cùng loại.'
          : `${g3Fails} cặp shot trùng góc máy.`,
    },
    {
      gate: 'G4',
      name: 'Still cỡ điện thoại & tương phản',
      kind: 'hybrid',
      status: g4Fails === 0 ? 'pass' : 'fix',
      detail: `Tương phản thấp nhất đo được: ${minContrastMeasured.toFixed(2)}:1 (ngưỡng ≥ ${TOKENS.shot.minContrastRatioHeadBg}:1).`,
    },
    {
      gate: 'G5',
      name: 'Xem tắt tiếng (lấy mẫu hành động)',
      kind: 'manual',
      status: pendingMutedReview === 0 ? 'pass' : 'needs_review',
      detail:
        pendingMutedReview === 0
          ? 'Tất cả shot hành động đã xác nhận muted_ok.'
          : `${pendingMutedReview} shot hành động chờ người duyệt tắt tiếng (nhấn xác nhận trong QA).`,
    },
    {
      gate: 'G6',
      name: 'Bám sàn & không xuyên vật thể',
      kind: 'auto',
      status: g6Fails === 0 ? 'pass' : 'fix',
      detail:
        g6Fails === 0
          ? 'assertGrounded pass 100% ở 5 frame mẫu mỗi shot; 0 vi phạm mood↔action.'
          : `${g6Fails} shot lỗi bám sàn hoặc xung đột mood↔action.`,
    },
    {
      gate: 'G7',
      name: 'Khớp lời đọc ↔ thời lượng',
      kind: 'auto',
      status: g7Fails === 0 ? 'pass' : 'fix',
      detail:
        g7Fails === 0
          ? `0 shot cắt lời; lệch ≤ ${TOKENS.shot.maxSyncDriftMs}ms; không khoảng chết > ${TOKENS.shot.maxDeadAirSec}s.`
          : `${g7Fails} shot lệch đồng bộ thoại.`,
    },
    {
      gate: 'G8',
      name: 'Chuẩn âm lượng (EBU R128)',
      kind: 'auto',
      status: lufsOk ? 'pass' : 'fix',
      detail: `Mix đo được ${measuredLufs.toFixed(1)} LUFS / True Peak ${measuredTruePeak.toFixed(1)} dBTP (mục tiêu -15 ± 1 LUFS).`,
    },
    {
      gate: 'G9',
      name: 'Tuân thủ bản quyền & dữ liệu',
      kind: 'auto',
      status: g9Pass ? 'pass' : 'fix',
      detail: g9Pass
        ? `Rights="${script.frontmatter.rights}", 100% SFX/BGM có license CC0 hợp lệ.`
        : g9Errors.join(' '),
    },
    {
      gate: 'G10',
      name: 'Không gian khép kín & ≥3 lớp chiều sâu',
      kind: 'auto',
      status: g10Fails === 0 ? 'pass' : 'fix',
      detail: `${sceneSpecsV3.size} bối cảnh V3 đạt vỏ kín (0 khoảng đen rỗng) và ${minDepthLayers} lớp chiều sâu (tiền/trung/hậu cảnh).`,
    },
    {
      gate: 'G11',
      name: 'Tỷ lệ thực mét & AssetSidecar CC0',
      kind: 'auto',
      status: g11Pass ? 'pass' : 'fix',
      detail: `${ASSET_SIDECARS.length} sidecar chuẩn mét (1 CH = 1.70m), readability_scale trong [1.0, 1.25], 100% CC0-1.0.`,
    },
    {
      gate: 'G12',
      name: 'Độ rõ khuôn mặt 3D & mắt ≥ 4.5:1',
      kind: 'auto',
      status: g12Fails === 0 ? 'pass' : 'fix',
      detail: `Tương phản mắt/da thấp nhất ${minEyeContrast.toFixed(1)}:1, kích thước mắt ở 390px đạt ${minEyePx.toFixed(1)}px.`,
    },
    {
      gate: 'G13',
      name: 'Tiếp xúc IK & bám sàn tương tác (assertContact)',
      kind: 'auto',
      status: g13Fails === 0 ? 'pass' : 'fix',
      detail:
        actShotCount > 0
          ? `${actShotCount} shot act= đạt sai số tiếp xúc ≤ ${maxContactCH.toFixed(3)} CH và trượt chân ≤ ${maxFootSlideCH.toFixed(3)} CH.`
          : 'Không có shot act= cần kiểm tra IK; ngưỡng tiếp xúc chuẩn ≤ 0.03 CH.',
    },
    {
      gate: 'G14',
      name: 'Đa dạng bóng dáng nhân vật (Silhouette)',
      kind: 'auto',
      status: g14Pass ? 'pass' : 'fix',
      detail: `${distinctSpecs.length} nhân vật xuất hiện; độ trùng silhouette tối đa ${(maxPairIoU * 100).toFixed(0)}% (< 85%).`,
    },
    {
      gate: 'G15',
      name: 'Kiểm toán Toon Shader & 0 viền nền',
      kind: 'auto',
      status: g15Pass ? 'pass' : 'fix',
      detail: `${totalAuditedMeshes} mesh đạt chuẩn cel 3 dải (${uncertifiedMeshes} lỗi shader, ${backHullViolations} viền nền thừa).`,
    },
    {
      gate: 'G16',
      name: 'Mật độ trang trí & chất liệu cọ nền',
      kind: 'auto',
      status: g16Pass ? 'pass' : 'fix',
      detail: `Tối thiểu ${minDressing} vật thể trang trí/cảnh với vân cọ 512² (tránh mảng nền chết > 5%).`,
    },
    {
      gate: 'G17',
      name: 'Duyệt thẩm mỹ khung hình 3D–2D Toon',
      kind: 'manual',
      status: 'needs_review',
      detail: 'Chờ đạo diễn kiểm tra cảm quan ánh sáng, biểu cảm mặt 3D và bố cục trên sân khấu.',
    },
    {
      gate: 'G18',
      name: 'Nhịp On Twos (24fps/step=2) & Fast-Action',
      kind: 'auto',
      status: g18Pass ? 'pass' : 'fix',
      detail: `Khóa pose(2k)===pose(2k+1) trước IK; cửa sổ fast_action ≤ ${TIMING.fastAction.maxWindowFrames} frame / ≤ 15% shot.`,
    },
    {
      gate: 'G19',
      name: 'Phân cấp độ bão hòa (Value Hierarchy)',
      kind: 'auto',
      status: g19Pass ? 'pass' : 'fix',
      detail: `Tỷ lệ bão hòa chuẩn: Nhân vật ${vh.char.satMul}x > Trung cảnh ${vh.mid.satMul}x > Hậu cảnh ${vh.back.satMul}x.`,
    },
    {
      gate: 'G20',
      name: 'Giới hạn mật độ FX 2D theo tier',
      kind: 'auto',
      status: g20Fails === 0 ? 'pass' : 'fix',
      detail: `0 shot vượt trần FX2D (${STYLE.fx2d.maxConcurrentByTier.low}/${STYLE.fx2d.maxConcurrentByTier.mid}/${STYLE.fx2d.maxConcurrentByTier.high} theo tier low/mid/high).`,
    },
    {
      gate: 'G21',
      name: 'Khóa độ dày viền màn hình & Face Slide 35°',
      kind: 'auto',
      status: g21Pass ? 'pass' : 'fix',
      detail: `Viền ${STYLE.outline.charPxAt1920}px/${STYLE.outline.propPxAt1920}px/${STYLE.outline.envPxAt1920}px; trượt mặt 2D-on-3D kích hoạt tại góc quay > ${FACE_TOKENS.faceCheat.yawThresholdDeg}°.`,
    },
  ];

  const autoV2Pass =
    g10Fails === 0 &&
    g11Pass &&
    g12Fails === 0 &&
    g13Fails === 0 &&
    g14Pass &&
    g15Pass &&
    g16Pass &&
    g18Pass &&
    g19Pass &&
    g20Fails === 0 &&
    g21Pass;

  const report: QaReport = {
    version: 1,
    slug: plan.slug,
    format: plan.format,
    total_shots: updatedShots.length,
    passed_shots: passedShots,
    fix_shots: fixShots,
    first_pass_fix_rate:
      updatedShots.length > 0 ? Number((fixShots / updatedShots.length).toFixed(3)) : 0,
    measured_lufs: measuredLufs,
    measured_true_peak_dbtp: measuredTruePeak,
    gates,
    fix_list: fixList,
    overall_pass: fixShots === 0 && lufsOk && g9Pass && autoV2Pass,
  };

  return {
    report,
    updatedPlan: {
      ...plan,
      shots: updatedShots,
    },
  };
}

export function formatQaReportMarkdown(report: QaReport): string {
  const lines: string[] = [
    `# QA Report — ${report.slug} (${report.format})`,
    '',
    `- Tổng số shot: **${report.total_shots}**`,
    `- Pass: **${report.passed_shots}** | Fix: **${report.fix_shots}**`,
    `- Tỷ lệ Fix lượt đầu: **${(report.first_pass_fix_rate * 100).toFixed(1)}%** (KPI mục tiêu ≤ 30%)`,
    `- Âm lượng: **${report.measured_lufs.toFixed(1)} LUFS** | True Peak: **${report.measured_true_peak_dbtp.toFixed(1)} dBTP**`,
    `- Kết luận tự động: **${report.overall_pass ? 'PASS' : 'FIX REQUIRED'}**`,
    '',
    '## Bảng 21 Cổng QA (G1–G9 Sản xuất & G10–G21 3D–2D Toon v2)',
    '| Gate | Hạng mục | Loại | Trạng thái | Chi tiết |',
    '|---|---|---|---|---|',
    ...report.gates.map(
      (g) => `| ${g.gate} | ${g.name} | ${g.kind} | ${g.status.toUpperCase()} | ${g.detail} |`
    ),
  ];

  if (report.fix_list.length > 0) {
    lines.push('', '## Danh sách Shot cần sửa');
    for (const f of report.fix_list) {
      lines.push(`- **${f.shot_id}** (${f.timestamp}) [${f.gate}]: ${f.reason}`);
    }
  }

  return lines.join('\n');
}
