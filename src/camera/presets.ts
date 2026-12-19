/**
 * K8 — CAMERA PRESET LIBRARY & 4 REDEFINED STUDIO UI SLOTS (16 PRESETS TOTAL)
 * Every preset is defined purely via ShotSpec (ZERO hardcoded camera positions) and
 * solved independently for BOTH 16:9 and 9:16 (never cropped).
 * Includes true OTS mutual-facing + shoulder targeting, profile two-shot framing,
 * scene-aware window/doorway alignment, and focal prop insert framing.
 * Strict lookup throws on unknown preset ID (Rule 5).
 */

import type { ShotScale, LensKind } from '../../studio-core/src/tokens/camera.tokens';
import { normalizeDeg180 } from '../../studio-core/src/world/coords';
import type { SceneSpecV3, TimeOfDayV3, WallSide } from '../scene/SceneSpec';
import { getSceneSpecV3 } from '../scene/specs';
import type { ShotSpec } from './ShotSpec';
import { solveShot, type AspectPreset, type SolvedShot } from './solveShot';
import type * as THREE from 'three';

export interface CameraPresetDefinition {
  readonly id: string;
  readonly labelVi: string;
  readonly isUiSlot: boolean;
  readonly uiSlotIndex?: 0 | 1 | 2 | 3;
  readonly scale: ShotScale;
  readonly lens: LensKind;
  readonly fovOverride?: number;
  readonly azimuthRelDeg: number;
  readonly elevationDeg: number;
  readonly height: 'low' | 'eye' | 'high' | 'bird';
  readonly screenX: number;
  readonly screenYEye: number;
  readonly leadRoom: boolean;
  readonly preferredMarkHint: 'center' | 'desk_or_primary' | 'window_or_side' | 'partner' | 'door_or_entry';
  readonly isOts?: boolean;
  readonly otsFocusRole?: 'primary' | 'partner';
  readonly isPropInsert?: boolean;
  readonly isTwoShot?: boolean;
  readonly alignToOpening?: 'window' | 'door';
  readonly moveType?: ShotSpec['move'] extends infer M ? (M extends { type: infer T } ? T : never) : never;
}

/** 4 Redefined Studio UI Slots + 12 Additional Cinematic Presets = 16 Presets (Section 4 K8) */
export const CAMERA_PRESETS: readonly CameraPresetDefinition[] = [
  // ---- 4 REDEFINED UI SLOTS ----
  {
    id: 'slot_wide_overview',
    labelVi: 'Toàn cảnh bối cảnh',
    isUiSlot: true,
    uiSlotIndex: 0,
    scale: 'WS',
    lens: 'wide',
    fovOverride: 44,
    azimuthRelDeg: 24,
    elevationDeg: 5,
    height: 'eye',
    screenX: 0.46,
    screenYEye: 0.36,
    leadRoom: false,
    preferredMarkHint: 'center',
  },
  {
    id: 'slot_desk_medium',
    labelVi: 'Trung cảnh bàn viết',
    isUiSlot: true,
    uiSlotIndex: 1,
    scale: 'MS',
    lens: 'normal',
    fovOverride: 35,
    azimuthRelDeg: 24,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.40,
    screenYEye: 0.33,
    leadRoom: true,
    preferredMarkHint: 'desk_or_primary',
  },
  {
    id: 'slot_ots_window',
    labelVi: 'Qua vai cửa sổ',
    isUiSlot: true,
    uiSlotIndex: 2,
    scale: 'MCU',
    lens: 'normal',
    fovOverride: 32,
    azimuthRelDeg: 24,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.38,
    screenYEye: 0.34,
    leadRoom: true,
    preferredMarkHint: 'window_or_side',
    isOts: true,
    otsFocusRole: 'primary',
  },
  {
    id: 'slot_expression_cu',
    labelVi: 'Cận cảnh biểu cảm',
    isUiSlot: true,
    uiSlotIndex: 3,
    scale: 'CU',
    lens: 'portrait',
    fovOverride: 29,
    azimuthRelDeg: 18,
    elevationDeg: 2,
    height: 'eye',
    screenX: 0.42,
    screenYEye: 0.36,
    leadRoom: true,
    preferredMarkHint: 'center',
  },

  // ---- 12 ADDITIONAL CINEMATIC PRESETS (K8) ----
  {
    id: 'low_hero',
    labelVi: 'Góc thấp anh hùng',
    isUiSlot: false,
    scale: 'MWS',
    lens: 'wide',
    fovOverride: 38,
    azimuthRelDeg: 22,
    elevationDeg: -8,
    height: 'low',
    screenX: 0.44,
    screenYEye: 0.34,
    leadRoom: true,
    preferredMarkHint: 'center',
  },
  {
    id: 'high_overview',
    labelVi: 'Góc cao bao quát',
    isUiSlot: false,
    scale: 'WS',
    lens: 'wide',
    fovOverride: 44,
    azimuthRelDeg: -26,
    elevationDeg: 18,
    height: 'high',
    screenX: 0.50,
    screenYEye: 0.38,
    leadRoom: false,
    preferredMarkHint: 'center',
  },
  {
    id: 'profile_two_shot',
    labelVi: 'Hai nhân vật hồ sơ',
    isUiSlot: false,
    scale: 'MS',
    lens: 'normal',
    fovOverride: 37,
    azimuthRelDeg: 76,
    elevationDeg: 2,
    height: 'eye',
    screenX: 0.38,
    screenYEye: 0.33,
    leadRoom: true,
    preferredMarkHint: 'center',
    isTwoShot: true,
  },
  {
    id: 'ots_A',
    labelVi: 'Qua vai nhân vật A',
    isUiSlot: false,
    scale: 'MCU',
    lens: 'normal',
    fovOverride: 31,
    azimuthRelDeg: 24,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.39,
    screenYEye: 0.34,
    leadRoom: true,
    preferredMarkHint: 'center',
    isOts: true,
    otsFocusRole: 'primary',
  },
  {
    id: 'ots_B',
    labelVi: 'Qua vai nhân vật B',
    isUiSlot: false,
    scale: 'MCU',
    lens: 'normal',
    fovOverride: 31,
    azimuthRelDeg: -24,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.61,
    screenYEye: 0.34,
    leadRoom: true,
    preferredMarkHint: 'center',
    isOts: true,
    otsFocusRole: 'partner',
  },
  {
    id: 'insert_prop',
    labelVi: 'Cận đạo cụ đặc tả',
    isUiSlot: false,
    scale: 'CU',
    lens: 'portrait',
    fovOverride: 28,
    azimuthRelDeg: 22,
    elevationDeg: 14,
    height: 'eye',
    screenX: 0.50,
    screenYEye: 0.48,
    leadRoom: false,
    preferredMarkHint: 'desk_or_primary',
    isPropInsert: true,
  },
  {
    id: 'pov',
    labelVi: 'Góc nhìn thứ nhất (POV)',
    isUiSlot: false,
    scale: 'MS',
    lens: 'normal',
    fovOverride: 36,
    azimuthRelDeg: 4,
    elevationDeg: 2,
    height: 'eye',
    screenX: 0.50,
    screenYEye: 0.33,
    leadRoom: false,
    preferredMarkHint: 'partner',
  },
  {
    id: 'doorway_push_through',
    labelVi: 'Tiến qua khung cửa',
    isUiSlot: false,
    scale: 'MWS',
    lens: 'wide',
    fovOverride: 39,
    azimuthRelDeg: -18,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.52,
    screenYEye: 0.35,
    leadRoom: true,
    preferredMarkHint: 'door_or_entry',
    alignToOpening: 'door',
    moveType: 'push_in',
  },
  {
    id: 'window_look_out',
    labelVi: 'Nhìn hướng cửa sổ',
    isUiSlot: false,
    scale: 'MCU',
    lens: 'normal',
    fovOverride: 32,
    azimuthRelDeg: -26,
    elevationDeg: 3,
    height: 'eye',
    screenX: 0.58,
    screenYEye: 0.34,
    leadRoom: true,
    preferredMarkHint: 'window_or_side',
    alignToOpening: 'window',
  },
  {
    id: 'establishing_exterior',
    labelVi: 'Thiết lập toàn cảnh (EWS)',
    isUiSlot: false,
    scale: 'EWS',
    lens: 'wide',
    fovOverride: 48,
    azimuthRelDeg: 30,
    elevationDeg: 9,
    height: 'eye',
    screenX: 0.48,
    screenYEye: 0.42,
    leadRoom: false,
    preferredMarkHint: 'center',
  },
  {
    id: 'crowd_wide',
    labelVi: 'Toàn cảnh sinh hoạt',
    isUiSlot: false,
    scale: 'WS',
    lens: 'wide',
    fovOverride: 44,
    azimuthRelDeg: -22,
    elevationDeg: 6,
    height: 'eye',
    screenX: 0.52,
    screenYEye: 0.37,
    leadRoom: false,
    preferredMarkHint: 'center',
  },
  {
    id: 'reaction_cu',
    labelVi: 'Cận cảnh phản ứng',
    isUiSlot: false,
    scale: 'CU',
    lens: 'portrait',
    fovOverride: 28,
    azimuthRelDeg: -16,
    elevationDeg: 2,
    height: 'eye',
    screenX: 0.58,
    screenYEye: 0.37,
    leadRoom: true,
    preferredMarkHint: 'partner',
  },
];

export const UI_SLOT_PRESETS: readonly CameraPresetDefinition[] = CAMERA_PRESETS.filter(
  (p) => p.isUiSlot
);

/** Strict preset lookup — throws on unknown ID (Rule 5: no silent fallback) */
export function getCameraPresetById(presetId: string): CameraPresetDefinition {
  const found = CAMERA_PRESETS.find((p) => p.id === presetId);
  if (!found) {
    throw new Error(
      `[CameraPreset] Unknown preset id "${presetId}". Available: ${CAMERA_PRESETS.map((p) => p.id).join(', ')}`
    );
  }
  return found;
}

function resolveHintedMarkId(
  spec: SceneSpecV3,
  hint: CameraPresetDefinition['preferredMarkHint'],
  overrideMark?: string
): string {
  if (overrideMark) {
    const exists = spec.stageMarks.some((m) => m.id === overrideMark);
    if (!exists) {
      throw new Error(`[CameraPreset] Unknown override mark "${overrideMark}" in scene "${spec.id}"`);
    }
    return overrideMark;
  }
  const byId = (candidates: readonly string[]) =>
    candidates.find((c) => spec.stageMarks.some((m) => m.id === c));

  switch (hint) {
    case 'desk_or_primary':
      return (
        byId(['desk_front', 'stall_front', 'porch_front', 'bed_side', 'door_front', 'lantern_post']) ??
        spec.stageMarks[0]!.id
      );
    case 'window_or_side':
      return (
        byId(['window_side', 'well_side', 'lantern_post', 'door_front', 'stall_front']) ??
        spec.stageMarks[0]!.id
      );
    case 'partner':
      return byId(['partner']) ?? spec.stageMarks[Math.min(1, spec.stageMarks.length - 1)]!.id;
    case 'door_or_entry':
      return (
        byId(['door_way', 'near_entry', 'gate_way', 'gate_entry', 'entry_south']) ??
        spec.stageMarks[0]!.id
      );
    default:
      return byId(['center']) ?? spec.stageMarks[0]!.id;
  }
}

function yawFromDeltaXZ(dx: number, dz: number, fallbackDeg = 0): number {
  if (Math.hypot(dx, dz) < 0.05) return fallbackDeg;
  return Number(normalizeDeg180((Math.atan2(dx, dz) * 180) / Math.PI).toFixed(2));
}

function openingWorldPos(spec: SceneSpecV3, wall: WallSide, offsetM: number): readonly [number, number] {
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  switch (wall) {
    case 'north':
      return [offsetM, -hd];
    case 'south':
      return [offsetM, hd];
    case 'east':
      return [hw, offsetM];
    case 'west':
      return [-hw, offsetM];
  }
}

function pickBestHeroProp(spec: SceneSpecV3) {
  // Prefer recognizable storytelling tabletop props first, then central must-have focal furniture
  const tabletop = spec.props.find((p) => p.category === 'tabletop' && p.mustHave);
  if (tabletop) return tabletop;
  const anyTabletop = spec.props.find((p) => p.category === 'tabletop');
  if (anyTabletop) return anyTabletop;
  const focalMustHave = spec.props.find(
    (p) => p.mustHave && p.category !== 'wallHang' && p.category !== 'hanging'
  );
  if (focalMustHave) return focalMustHave;
  return spec.props.find((p) => p.mustHave) ?? spec.props[0]!;
}

/** Builds a concrete ShotSpec from a CameraPresetDefinition for any scene & optional active stageMark */
export function buildShotSpecFromPreset(params: {
  presetId: string;
  sceneId: string;
  time?: TimeOfDayV3;
  activeMarkId?: string;
  scaleOverride?: ShotScale;
  lensOverride?: LensKind;
  azimuthRelOverride?: number;
  elevationOverride?: number;
}): ShotSpec {
  const preset = getCameraPresetById(params.presetId);
  const spec = getSceneSpecV3(params.sceneId);
  const primaryMarkId = resolveHintedMarkId(spec, preset.preferredMarkHint, params.activeMarkId);
  const partnerMarkId =
    spec.stageMarks.find((m) => m.id === 'partner' && m.id !== primaryMarkId)?.id ??
    spec.stageMarks.find((m) => m.id === 'center' && m.id !== primaryMarkId)?.id ??
    spec.stageMarks.find((m) => m.id !== primaryMarkId)?.id ??
    primaryMarkId;

  const primaryMark = spec.stageMarks.find((m) => m.id === primaryMarkId)!;
  const partnerMark = spec.stageMarks.find((m) => m.id === partnerMarkId)!;

  let yawA: number | undefined = primaryMark.yaw;
  let yawB: number | undefined = partnerMark.yaw;
  let azimuthRel = params.azimuthRelOverride ?? preset.azimuthRelDeg;
  const elevation = params.elevationOverride ?? preset.elevationDeg;
  let otsShoulderSubject: string | undefined;
  let focus = 'actorA.face';
  let secondaryFocus: string | undefined;

  // Mutual facing for OTS & Two-Shot presets so actors genuinely converse along a clean 180° axis
  if (preset.isOts || preset.isTwoShot) {
    const dx = partnerMark.pos[0] - primaryMark.pos[0];
    const dz = partnerMark.pos[1] - primaryMark.pos[1];
    if (Math.hypot(dx, dz) >= 0.25) {
      yawA = yawFromDeltaXZ(dx, dz, primaryMark.yaw);
      yawB = normalizeDeg180(yawA + 180);
    }
  }

  // Opening-aligned presets: genuinely look toward the real window or push through the real doorway
  if (preset.alignToOpening === 'window') {
    const win = spec.shell.openings.find((o) => o.kind === 'window');
    if (win) {
      const [wx, wz] = openingWorldPos(spec, win.wall, win.offsetM);
      const yawToWin = yawFromDeltaXZ(wx - primaryMark.pos[0], wz - primaryMark.pos[1], primaryMark.yaw);
      // Turn actor 3/4 toward the window so their face catches window light while camera views from interior side
      yawA = normalizeDeg180(yawToWin - 34);
      if (params.azimuthRelOverride === undefined) {
        azimuthRel = -28;
      }
    }
  } else if (preset.alignToOpening === 'door') {
    const door = spec.shell.openings.find((o) => o.kind === 'door' || o.kind === 'archway');
    if (door) {
      const [dxPos, dzPos] = openingWorldPos(spec, door.wall, door.offsetM);
      const yawToDoor = yawFromDeltaXZ(
        dxPos - primaryMark.pos[0],
        dzPos - primaryMark.pos[1],
        primaryMark.yaw
      );
      yawA = yawToDoor;
      if (params.azimuthRelOverride === undefined) {
        azimuthRel = -16;
      }
    }
  }

  const subjects: ShotSpec['subjects'] = [
    { id: 'actorA', mark: primaryMarkId, yaw: yawA, heightScale: 1.0, characterId: 'host_meocam' },
  ];

  if (preset.isOts || preset.isTwoShot) {
    subjects.push({
      id: 'actorB',
      mark: partnerMarkId,
      yaw: yawB,
      heightScale: 1.0,
      characterId: 'lao_hac',
    });
  }

  if (preset.isOts) {
    if (preset.otsFocusRole === 'partner') {
      focus = 'actorB.face';
      otsShoulderSubject = 'actorA';
    } else {
      focus = 'actorA.face';
      otsShoulderSubject = 'actorB';
    }
  } else if (preset.isTwoShot) {
    focus = 'actorA.face';
    secondaryFocus = 'actorB.face';
  } else if (preset.isPropInsert) {
    const heroProp = pickBestHeroProp(spec);
    focus = `prop:${heroProp.id}`;
    // Aim from the open center of the scene toward the hero prop so camera never sits behind a wall
    if (params.azimuthRelOverride === undefined) {
      const openDx = -heroProp.posM[0];
      const openDz = (spec.kind === 'interior' ? 0.45 : 1.4) - heroProp.posM[2];
      azimuthRel = yawFromDeltaXZ(openDx, openDz, 20);
    }
  }

  return {
    shot_id: `PRESET_${spec.id}_${preset.id}`,
    scene: spec.id,
    time: params.time ?? 'day',
    duration_f: 60,
    subjects,
    focus,
    secondary_focus: secondaryFocus,
    scale: params.scaleOverride ?? preset.scale,
    lens: params.lensOverride ?? preset.lens,
    fov_override: params.scaleOverride ? undefined : preset.fovOverride,
    angle: {
      azimuth_rel: azimuthRel,
      elevation,
      height: preset.height,
      roll_deg: 0,
      ots_shoulder_subject: otsShoulderSubject,
    },
    framing: {
      screen_x: preset.screenX,
      screen_y_eye: preset.screenYEye,
      lead_room: preset.leadRoom,
    },
    move: preset.moveType
      ? {
          type: preset.moveType,
          motivation: 'reveal',
          ease: 'inOutCubic',
          start_f: 6,
          end_f: 54,
        }
      : undefined,
    in: { type: 'cut', motivation: preset.isPropInsert ? 'insert' : 'line_start' },
    out: { type: 'cut', frames: 0 },
    constraints: { no_clip: true, visible: [focus], cutaway: [] },
  };
}

/** Convenience dual-aspect preset solver (16:9 and 9:16 solved independently, never cropped) */
export function solvePresetForAspect(params: {
  presetId: string;
  sceneId: string;
  aspect: AspectPreset;
  time?: TimeOfDayV3;
  activeMarkId?: string;
  sceneRoot?: THREE.Object3D;
}): SolvedShot {
  const shotSpec = buildShotSpecFromPreset({
    presetId: params.presetId,
    sceneId: params.sceneId,
    time: params.time,
    activeMarkId: params.activeMarkId,
  });
  return solveShot(shotSpec, {
    aspect: params.aspect,
    sceneRoot: params.sceneRoot,
  });
}
