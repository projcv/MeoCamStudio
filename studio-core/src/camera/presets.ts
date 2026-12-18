/**
 * K8 — SHOTSPEC CAMERA PRESET LIBRARY (4 UI Slots + 12 Cinematic Presets = 16 Presets)
 * - Every preset is a pure declarative ShotSpec factory parameterized by (sceneId, aspect, time, activeMarkId).
 * - Independent solving for BOTH 16:9 AND 9:16 (zero center-crop!).
 * - Zero silent fallback on unknown preset IDs (Law 5).
 */

import type { ShotSpecInput } from './ShotSpec';
import type { TimeOfDay } from '../tokens/style';
import { getSceneSpecV3 } from '../scene/specs';

export const UI_SLOT_PRESET_IDS = [
  'establishing_wide',
  'desk_medium',
  'window_ots',
  'hero_close',
] as const;

export const EXTRA_CINEMATIC_PRESET_IDS = [
  'low_hero',
  'high_overview',
  'profile_two_shot',
  'ots_A',
  'ots_B',
  'insert_prop',
  'pov',
  'doorway_push_through',
  'window_look_out',
  'establishing_exterior',
  'crowd_wide',
  'reaction_cu',
] as const;

export const ALL_CAMERA_PRESET_IDS = [
  ...UI_SLOT_PRESET_IDS,
  ...EXTRA_CINEMATIC_PRESET_IDS,
] as const;

export type CameraPresetId = (typeof ALL_CAMERA_PRESET_IDS)[number];
export type UiCameraSlotId = (typeof UI_SLOT_PRESET_IDS)[number];

export interface CameraPresetMeta {
  readonly id: CameraPresetId;
  readonly label: string;
  readonly isUiSlot: boolean;
  readonly description: string;
}

export const CAMERA_PRESET_CATALOG: readonly CameraPresetMeta[] = [
  // 4 core UI slots
  { id: 'establishing_wide', label: 'Toàn cảnh (WS)', isUiSlot: true, description: 'Khung cảnh mở đầu thấy đầy đủ kiến trúc & bố cục phòng' },
  { id: 'desk_medium', label: 'Trung cảnh (MS)', isUiSlot: true, description: 'Trung cảnh nhân vật chính ở điểm đứng/ngồi trung tâm' },
  { id: 'window_ots', label: 'Qua vai (OTS)', isUiSlot: true, description: 'Góc qua vai hướng về đối thoại hoặc khung cửa' },
  { id: 'hero_close', label: 'Cận cảnh (CU)', isUiSlot: true, description: 'Cận mặt nhân vật chính theo tỉ lệ headroom & mắt chuẩn' },
  // 12 cinematic presets
  { id: 'low_hero', label: 'Góc thấp anh hùng', isUiSlot: false, description: 'Góc máy thấp -14° tôn uy thế nhân vật' },
  { id: 'high_overview', label: 'Góc cao bao quát', isUiSlot: false, description: 'Góc cao +24° nhìn rõ vị trí nhân vật & đạo cụ' },
  { id: 'profile_two_shot', label: 'Song nhân (2-Shot)', isUiSlot: false, description: 'Hai nhân vật đối thoại cân đối trên trục 180°' },
  { id: 'ots_A', label: 'Qua vai A → B', isUiSlot: false, description: 'Đặt máy phía sau vai A nhìn sang B (cùng trục 180°)' },
  { id: 'ots_B', label: 'Qua vai B → A', isUiSlot: false, description: 'Đặt máy phía sau vai B nhìn sang A (cùng trục 180°)' },
  { id: 'insert_prop', label: 'Cận đạo cụ (Insert)', isUiSlot: false, description: 'Cận cảnh đạo cụ chủ chốt (đèn dầu, bàn, giếng, sạp...)' },
  { id: 'pov', label: 'Góc nhìn chủ quan (POV)', isUiSlot: false, description: 'Tầm mắt nhân vật nhìn sang đối phương' },
  { id: 'doorway_push_through', label: 'Đẩy máy qua khung cửa', isUiSlot: false, description: 'Dolly-in nhẹ tiến vào nhân vật chính' },
  { id: 'window_look_out', label: 'Nhìn qua cửa sổ', isUiSlot: false, description: 'Nhân vật nhìn ra khung cửa sổ & cảnh ngoại thất' },
  { id: 'establishing_exterior', label: 'Toàn cảnh rộng (EWS)', isUiSlot: false, description: 'Toàn cảnh rộng thấy sâu nhiều lớp không gian' },
  { id: 'crowd_wide', label: 'Toàn cảnh đông người', isUiSlot: false, description: 'Toàn cảnh rộng giữ rõ hai nhân vật cùng bối cảnh' },
  { id: 'reaction_cu', label: 'Cận biểu cảm (MCU/CU)', isUiSlot: false, description: 'Cận phản ứng nhân vật đối thoại với lead room ngược chiều' },
];

const PRESET_ID_SET = new Set<string>(ALL_CAMERA_PRESET_IDS);

export function buildPresetShotSpec(opts: {
  readonly presetId: CameraPresetId | string;
  readonly sceneId: string;
  readonly aspect?: '16:9' | '9:16';
  readonly time?: TimeOfDay;
  readonly activeMarkId?: string;
}): ShotSpecInput {
  if (!PRESET_ID_SET.has(opts.presetId)) {
    throw new Error(
      `[CameraPresets] Unknown preset "${opts.presetId}". Valid presets: ${ALL_CAMERA_PRESET_IDS.join(', ')}`
    );
  }

  const presetId = opts.presetId as CameraPresetId;
  const spec = getSceneSpecV3(opts.sceneId);
  const aspect = opts.aspect ?? '16:9';
  const time = opts.time ?? spec.defaultTime;

  const leadMark =
    opts.activeMarkId && spec.stageMarks.some((m) => m.id === opts.activeMarkId)
      ? opts.activeMarkId
      : spec.stageMarks[0]!.id;
  const partnerMark =
    spec.stageMarks.find((m) => m.id !== leadMark)?.id ?? leadMark;
  const heroProp =
    spec.props.find((p) => p.mustHave && !p.fgOccluder && p.category !== 'hanging') ??
    spec.props[0]!;

  const baseConstraints = {
    stayInCamVolume: true,
    allowCutaway: true,
    respectRule180: true,
    respectRule30: false,
    aspect,
  };

  switch (presetId) {
    case 'establishing_wide':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'scene', primary: 'lead' },
        scale: 'WS',
        lens: 'wide',
        angle: { azimuth: 28, elevation: 8, dutch: 0 },
        framing: { screenX: 0.46, screenY: 0.48, leadRoom: 'none', headroom: 0.10 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'desk_medium':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'MS',
        lens: 'normal',
        angle: { azimuth: 24, elevation: 4, dutch: 0 },
        framing: { screenX: 0.45, screenY: 0.34, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'window_ots':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'ots', primary: 'partner', secondary: 'lead' },
        scale: 'MCU',
        lens: 'portrait',
        angle: { azimuth: 28, elevation: 3, dutch: 0 },
        framing: { screenX: 0.56, screenY: 0.34, leadRoom: 'left', headroom: 0.08 },
        axis: { pair: ['lead', 'partner'], side: 1 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'hero_close':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'CU',
        lens: 'portrait',
        angle: { azimuth: 18, elevation: 1, dutch: 0 },
        framing: { screenX: 0.46, screenY: 0.33, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'low_hero':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'MWS',
        lens: 'wide',
        angle: { azimuth: -22, elevation: -12, dutch: 0 },
        framing: { screenX: 0.48, screenY: 0.42, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'high_overview':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'scene', primary: 'lead' },
        scale: 'WS',
        lens: 'wide',
        angle: { azimuth: 38, elevation: 24, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.50, leadRoom: 'none', headroom: 0.12 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'profile_two_shot':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'two_shot', primary: 'lead', secondary: 'partner' },
        scale: 'MWS',
        lens: 'normal',
        angle: { azimuth: 55, elevation: 4, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.44, leadRoom: 'none', headroom: 0.10 },
        axis: { pair: ['lead', 'partner'], side: 1 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'ots_A':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'ots', primary: 'partner', secondary: 'lead' },
        scale: 'MCU',
        lens: 'portrait',
        angle: { azimuth: 25, elevation: 2, dutch: 0 },
        framing: { screenX: 0.56, screenY: 0.34, leadRoom: 'left', headroom: 0.08 },
        axis: { pair: ['lead', 'partner'], side: 1 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'ots_B':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'ots', primary: 'lead', secondary: 'partner' },
        scale: 'MCU',
        lens: 'portrait',
        angle: { azimuth: -25, elevation: 2, dutch: 0 },
        framing: { screenX: 0.44, screenY: 0.34, leadRoom: 'right', headroom: 0.08 },
        axis: { pair: ['lead', 'partner'], side: 1 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'insert_prop':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 60,
        subjects: [{ id: `prop:${heroProp.id}`, role: 'lead' }],
        focus: { type: 'prop', primary: `prop:${heroProp.id}` },
        scale: 'MCU',
        lens: 'portrait',
        angle: { azimuth: 28, elevation: 18, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.50, leadRoom: 'none', headroom: 0.10 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'pov':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 60,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'subject', primary: 'partner' },
        scale: 'MCU',
        lens: 'normal',
        angle: { azimuth: 6, elevation: 0, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.35, leadRoom: 'none', headroom: 0.08 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'doorway_push_through':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'MWS',
        lens: 'normal',
        angle: { azimuth: 16, elevation: 4, dutch: 0 },
        framing: { screenX: 0.48, screenY: 0.42, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'dolly_in', amount: 0.38, ease: 'inOutCubic', motivation: 'reveal', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'window_look_out':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead', facing: 'to_window' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'MS',
        lens: 'normal',
        angle: { azimuth: 38, elevation: 2, dutch: 0 },
        framing: { screenX: 0.44, screenY: 0.34, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'establishing_exterior':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [{ id: 'lead', mark: leadMark, role: 'lead' }],
        focus: { type: 'scene', primary: 'lead' },
        scale: 'EWS',
        lens: 'wide',
        angle: { azimuth: 32, elevation: 12, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.48, leadRoom: 'none', headroom: 0.12 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'crowd_wide':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 72,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'two_shot', primary: 'lead', secondary: 'partner' },
        scale: 'WS',
        lens: 'wide',
        angle: { azimuth: 34, elevation: 8, dutch: 0 },
        framing: { screenX: 0.50, screenY: 0.46, leadRoom: 'none', headroom: 0.10 },
        move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
        constraints: baseConstraints,
      };

    case 'reaction_cu':
      return {
        shot_id: `${spec.id}_${presetId}_${aspect}`,
        scene: spec.id,
        time,
        duration_f: 60,
        subjects: [
          { id: 'lead', mark: leadMark, role: 'lead', facing: 'to_partner' },
          { id: 'partner', mark: partnerMark, role: 'partner', facing: 'to_partner' },
        ],
        focus: { type: 'subject', primary: 'partner' },
        scale: 'CU',
        lens: 'portrait',
        angle: { azimuth: -20, elevation: 1, dutch: 0 },
        framing: { screenX: 0.55, screenY: 0.33, leadRoom: 'auto', headroom: 0.08 },
        move: { type: 'push_in', amount: 0.16, ease: 'inOutCubic', motivation: 'reaction', settleFrames: 6 },
        constraints: baseConstraints,
      };
  }
}
