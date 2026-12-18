/**
 * K9 — DETERMINISTIC SHOT RUNNER & `Dev-CameraLogicDemo` (12-SHOT 2-CHARACTER DIALOGUE)
 * Runs a full sequence of ShotSpecs with start_frame scheduling, transition overlays
 * (cut, dissolve 8f, fade 16f, reveal_pullback 24f, whip_pan 8f), and per-shot cutaway walls.
 */

import React from 'react';
import type { ShotSpec } from '../camera/ShotSpec';
import { solveShot, type AspectPreset, type SolvedShot } from '../camera/solveShot';
import { validateShotSequence, type SequenceAuditReport } from '../camera/validate/sequence';
import { buildSceneV3 } from '../scene/buildScene';
import { sampleKeyframeAtFrame } from './CameraRig3D';
import type { ShotKeyframe } from '../camera/moves';

export interface ScheduledShot {
  readonly spec: ShotSpec;
  readonly solved: SolvedShot;
  readonly startFrame: number;
  readonly endFrame: number;
}

export interface ShotRunnerState {
  readonly globalFrame: number;
  readonly activeShot: ScheduledShot;
  readonly activeLocalFrame: number;
  readonly activeKeyframe: ShotKeyframe;
  readonly transition: {
    readonly type: ShotSpec['out']['type'];
    readonly progress01: number;
    readonly outgoingShot?: ScheduledShot;
    readonly outgoingKeyframe?: ShotKeyframe;
  } | null;
}

/**
 * K9 Acceptance Composition: `Dev-CameraLogicDemo`
 * 12-shot 2-character dialogue across `old_study` (day -> dusk) and `village_yard` (dusk),
 * covering ALL 5 transition types (`cut`, `dissolve`, `fade`, `reveal_pullback`, `whip_pan`),
 * strictly obeying K-G6 (180° axis), K-G7 (30° rule), eyeline match, establishing shots, and K-G9!
 */
export const DEV_CAMERA_LOGIC_DEMO_SPECS: readonly ShotSpec[] = [
  // Shot 1: Establishing WS of old_study (day) introducing Ong Giao (desk_front) & Lao Hac (partner)
  {
    shot_id: 'D01_EST_STUDY',
    scene: 'old_study',
    time: 'day',
    duration_f: 64,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'WS',
    lens: 'wide',
    angle: { azimuth_rel: -30, elevation: 5, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.42, screen_y_eye: 0.36, lead_room: false },
    move: { type: 'static', motivation: 'reveal', ease: 'inOutCubic', start_f: 6, end_f: 58 },
    in: { type: 'cut', motivation: 'reveal' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 2: Ong Giao MS (looking right across frame) -> cut on line_start
  {
    shot_id: 'D02_ONGGIAO_MS',
    scene: 'old_study',
    time: 'day',
    duration_f: 60,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'MS',
    lens: 'normal',
    angle: { azimuth_rel: -28, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.38, screen_y_eye: 0.33, lead_room: true },
    move: { type: 'push_in', to_scale: 'MCU', motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 54 },
    in: { type: 'cut', motivation: 'line_start' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 3: Lao Hac MCU (looking left across frame -> opposing eyeline match!)
  {
    shot_id: 'D03_LAOHAC_MCU',
    scene: 'old_study',
    time: 'day',
    duration_f: 56,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'laoHac.face',
    scale: 'MCU',
    lens: 'normal',
    angle: { azimuth_rel: 28, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.62, screen_y_eye: 0.34, lead_room: true },
    move: { type: 'static', motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 50 },
    in: { type: 'cut', motivation: 'reaction' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['laoHac.face'], cutaway: [] },
  },
  // Shot 4: Insert CU on oil lamp prop on desk (breaks scale cadence cleanly)
  {
    shot_id: 'D04_LAMP_INSERT',
    scene: 'old_study',
    time: 'day',
    duration_f: 48,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'prop:oil_lamp_desk',
    scale: 'CU',
    lens: 'portrait',
    angle: { azimuth_rel: -20, elevation: 14, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.50, screen_y_eye: 0.48, lead_room: false },
    move: { type: 'dolly_in', delta_m: 0.18, motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 42 },
    in: { type: 'cut', motivation: 'insert' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'neutral' },
    constraints: { no_clip: true, visible: ['prop:oil_lamp_desk'], cutaway: [] },
  },
  // Shot 5: Ong Giao CU reaction (looking right)
  {
    shot_id: 'D05_ONGGIAO_CU',
    scene: 'old_study',
    time: 'day',
    duration_f: 54,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'CU',
    lens: 'portrait',
    angle: { azimuth_rel: -22, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.40, screen_y_eye: 0.36, lead_room: true },
    move: { type: 'static', motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 48 },
    in: { type: 'cut', motivation: 'reaction' },
    out: { type: 'dissolve', frames: 8 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 6: Time-of-day shift day -> dusk via 8f dissolve, reveal_pullback MWS on Lao Hac (looking left)
  {
    shot_id: 'D06_DUSK_REVEAL',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 64,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'laoHac.face',
    scale: 'MWS',
    lens: 'normal',
    angle: { azimuth_rel: 26, elevation: 3, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.60, screen_y_eye: 0.34, lead_room: true },
    move: { type: 'reveal_pullback', delta_m: 0.45, motivation: 'reveal', ease: 'inOutCubic', start_f: 6, end_f: 30 },
    in: { type: 'dissolve', motivation: 'reveal' },
    out: { type: 'reveal_pullback', frames: 24 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['laoHac.face'], cutaway: [] },
  },
  // Shot 7: Ong Giao MCU (dusk) ending with energetic 8f whip_pan out to village_yard
  {
    shot_id: 'D07_ONGGIAO_WHIP',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 52,
    subjects: [
      { id: 'ongGiao', mark: 'desk_front', yaw: 65, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -115, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'MCU',
    lens: 'normal',
    angle: { azimuth_rel: -26, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.40, screen_y_eye: 0.34, lead_room: true },
    move: { type: 'whip_pan', delta_deg: 65, motivation: 'transition', ease: 'inOutCubic', start_f: 38, end_f: 46 },
    in: { type: 'cut', motivation: 'action' },
    out: { type: 'whip_pan', frames: 8 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 8: New scene (village_yard, dusk) Establishing WS immediately (K-G9)
  {
    shot_id: 'D08_YARD_EST_WS',
    scene: 'village_yard',
    time: 'dusk',
    duration_f: 64,
    subjects: [
      { id: 'ongGiao', mark: 'center', yaw: 72, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -108, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'WS',
    lens: 'wide',
    angle: { azimuth_rel: -32, elevation: 6, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.44, screen_y_eye: 0.37, lead_room: false },
    move: { type: 'truck', delta_m: 0.4, motivation: 'reveal', ease: 'inOutCubic', start_f: 6, end_f: 58 },
    in: { type: 'whip_pan', motivation: 'reveal' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 9: Lao Hac MS in village_yard (looking left)
  {
    shot_id: 'D09_YARD_LAOHAC_MS',
    scene: 'village_yard',
    time: 'dusk',
    duration_f: 56,
    subjects: [
      { id: 'ongGiao', mark: 'center', yaw: 72, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -108, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'laoHac.face',
    scale: 'MS',
    lens: 'normal',
    angle: { azimuth_rel: 42, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.60, screen_y_eye: 0.33, lead_room: true },
    move: { type: 'orbit', delta_deg: 16, motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 50 },
    in: { type: 'cut', motivation: 'line_start' },
    out: { type: 'cut', frames: 0 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['laoHac.face'], cutaway: [] },
  },
  // Shot 10: Ong Giao MCU in village_yard (looking right)
  {
    shot_id: 'D10_YARD_ONGGIAO_MCU',
    scene: 'village_yard',
    time: 'dusk',
    duration_f: 56,
    subjects: [
      { id: 'ongGiao', mark: 'center', yaw: 72, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -108, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'MCU',
    lens: 'normal',
    angle: { azimuth_rel: -26, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.40, screen_y_eye: 0.34, lead_room: true },
    move: { type: 'static', motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 50 },
    in: { type: 'cut', motivation: 'reaction' },
    out: { type: 'fade', frames: 16 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
  // Shot 11: Time jump dusk -> night via 16f fade, Lao Hac CU (looking left)
  {
    shot_id: 'D11_YARD_NIGHT_CU',
    scene: 'village_yard',
    time: 'night',
    duration_f: 56,
    subjects: [
      { id: 'ongGiao', mark: 'center', yaw: 72, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -108, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'laoHac.face',
    scale: 'CU',
    lens: 'portrait',
    angle: { azimuth_rel: 38, elevation: 2, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.60, screen_y_eye: 0.36, lead_room: true },
    move: { type: 'dolly_out', delta_m: 0.25, motivation: 'emphasize', ease: 'inOutCubic', start_f: 6, end_f: 50 },
    in: { type: 'fade', motivation: 'reaction' },
    out: { type: 'dissolve', frames: 8 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['laoHac.face'], cutaway: [] },
  },
  // Shot 12: Closing crane pullback EWS of village_yard at night
  {
    shot_id: 'D12_YARD_CLOSING_EWS',
    scene: 'village_yard',
    time: 'night',
    duration_f: 64,
    subjects: [
      { id: 'ongGiao', mark: 'center', yaw: 72, heightScale: 1.0, characterId: 'ong_giao' },
      { id: 'laoHac', mark: 'partner', yaw: -108, heightScale: 1.0, characterId: 'lao_hac' },
    ],
    focus: 'ongGiao.face',
    scale: 'EWS',
    lens: 'wide',
    angle: { azimuth_rel: -35, elevation: 12, height: 'eye', roll_deg: 0 },
    framing: { screen_x: 0.48, screen_y_eye: 0.44, lead_room: false },
    move: { type: 'crane', delta_m: 0.5, motivation: 'reveal', ease: 'inOutCubic', start_f: 6, end_f: 58 },
    in: { type: 'dissolve', motivation: 'reveal' },
    out: { type: 'fade', frames: 16 },
    axis: { pair: ['ongGiao', 'laoHac'], side: '+', axis_cross: 'none' },
    constraints: { no_clip: true, visible: ['ongGiao.face'], cutaway: [] },
  },
];

export interface SolvedSequenceBundle {
  readonly aspect: AspectPreset;
  readonly totalFrames: number;
  readonly schedule: readonly ScheduledShot[];
  readonly audit: SequenceAuditReport;
  readonly sequenceHash: string;
}

export function solveSequenceSchedule(
  specs: readonly ShotSpec[],
  options?: { aspect?: AspectPreset; seed?: number }
): SolvedSequenceBundle {
  const aspect = options?.aspect ?? '16:9';
  const seed = options?.seed ?? 245;

  // Cache built scenes by sceneId so collision rays test against real scene geometry
  const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
  const solvedList: SolvedShot[] = [];
  const schedule: ScheduledShot[] = [];
  let cursor = 0;

  try {
    for (const sp of specs) {
      let built = sceneCache.get(sp.scene);
      if (!built) {
        built = buildSceneV3(sp.scene, { seed, timeOfDay: sp.time, enableShadows: false });
        sceneCache.set(sp.scene, built);
      }
      const sol = solveShot(sp, {
        aspect,
        sceneSpec: built.spec,
        sceneRoot: built.root,
      });
      solvedList.push(sol);
      const startFrame = sp.start_frame ?? cursor;
      const endFrame = startFrame + sp.duration_f;
      schedule.push({ spec: sp, solved: sol, startFrame, endFrame });
      cursor = endFrame;
    }
  } finally {
    for (const b of sceneCache.values()) {
      b.dispose();
    }
  }

  const audit = validateShotSequence(specs, solvedList);
  const seqSig = solvedList.map((s) => `${s.shotId}:${s.keyframeHash}`).join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < seqSig.length; i++) {
    h ^= seqSig.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }

  return {
    aspect,
    totalFrames: cursor,
    schedule,
    audit,
    sequenceHash: (h >>> 0).toString(16).padStart(8, '0'),
  };
}

export function evaluateShotRunnerAtFrame(
  schedule: readonly ScheduledShot[],
  globalFrame: number
): ShotRunnerState {
  if (schedule.length === 0) {
    throw new Error('[ShotRunner] Empty schedule');
  }
  let idx = schedule.findIndex((s) => globalFrame >= s.startFrame && globalFrame < s.endFrame);
  if (idx === -1) idx = schedule.length - 1;
  const active = schedule[idx]!;
  const localF = Math.max(0, Math.min(active.spec.duration_f - 1, globalFrame - active.startFrame));
  const activeKf = sampleKeyframeAtFrame(active.solved.keyframes, localF);

  let transition: ShotRunnerState['transition'] = null;
  if (idx > 0) {
    const prev = schedule[idx - 1]!;
    const tFrames = prev.spec.out.frames;
    if (prev.spec.out.type !== 'cut' && tFrames > 0 && localF < tFrames) {
      transition = {
        type: prev.spec.out.type,
        progress01: Number((localF / tFrames).toFixed(3)),
        outgoingShot: prev,
        outgoingKeyframe: sampleKeyframeAtFrame(
          prev.solved.keyframes,
          prev.spec.duration_f - 1
        ),
      };
    }
  }

  return {
    globalFrame,
    activeShot: active,
    activeLocalFrame: localF,
    activeKeyframe: activeKf,
    transition,
  };
}

export interface ShotRunnerOverlayProps {
  readonly runnerState: ShotRunnerState;
}

/** Deterministic React transition overlay (dissolve/fade blackout & active shot telemetry) */
export const ShotRunnerTransitionOverlay: React.FC<ShotRunnerOverlayProps> = ({ runnerState }) => {
  const tr = runnerState.transition;
  if (!tr) return null;
  if (tr.type === 'fade') {
    const opacity = Math.max(0, Math.min(1, 1 - tr.progress01));
    return (
      <div
        className="pointer-events-none absolute inset-0 bg-[#0d0b09]"
        style={{ opacity }}
        aria-hidden="true"
      />
    );
  }
  if (tr.type === 'dissolve') {
    const opacity = Math.max(0, Math.min(0.45, (1 - tr.progress01) * 0.45));
    return (
      <div
        className="pointer-events-none absolute inset-0 bg-[#1a1510]"
        style={{ opacity }}
        aria-hidden="true"
      />
    );
  }
  return null;
};
