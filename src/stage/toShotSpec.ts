/**
 * Shot -> ShotSpec Converter (P4-4)
 * Translates any episode Shot from plan.json + SceneSpecV3 into a declarative ShotSpec
 * solved independently for 16:9 and 9:16 via solveShot().
 * MUST NOT import React or use non-deterministic APIs.
 */

import type { Shot } from '../../studio-core/src/schemas';
import type { LensKind, ShotScale } from '../../studio-core/src/tokens/camera.tokens';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import type { CameraMoveType, ShotSpec, ShotSubjectSpec } from '../camera/ShotSpec';
import { resolveShotTimeOfDay } from './time';
import { resolveCharacter, type PuppetWorkspaceLike } from '../puppet/fromCharacterSpec';

function pickScale(shot: Shot, aspect: '16:9' | '9:16' = '16:9'): ShotScale {
  const framing = shot.camera_params?.framing;
  if (framing === 'extreme_close_up') return aspect === '9:16' ? 'MS' : 'MCU';
  if (framing === 'close_up' || shot.camera_params?.close_up) return aspect === '9:16' ? 'MS' : 'MCU';
  if (framing === 'medium_close_up') return 'MS';
  if (framing === 'medium_shot') return aspect === '9:16' ? 'MWS' : 'MS';
  if (framing === 'full_body') return 'MWS';
  if (framing === 'two_shot' || shot.camera_params?.two_shot) return 'MWS';
  if (framing === 'group_shot' || framing === 'wide_shot') return 'WS';

  switch (shot.camera_intent) {
    case 'establishing_wide':
      return 'WS';
    case 'reveal_pullback':
      return 'MWS';
    case 'reaction':
      return aspect === '9:16' ? 'MWS' : 'MS';
    case 'insert':
      return 'MS';
    case 'ots':
      return 'MWS';
    case 'low_angle':
      return 'MWS';
    case 'high_angle':
      return 'WS';
    case 'orbit':
      return 'MWS';
    case 'readable_action':
    default:
      return aspect === '9:16' ? 'MWS' : 'MS';
  }
}

function pickLens(scale: ShotScale): LensKind {
  if (scale === 'EWS' || scale === 'WS') return 'wide';
  if (scale === 'CU' || scale === 'ECU') return 'portrait';
  return 'normal';
}

function pickMove(shot: Shot, durationF: number): ShotSpec['move'] {
  const params = shot.camera_params;
  const endF = Math.max(12, durationF - 4);
  const startF = Math.min(6, Math.floor(durationF * 0.1));

  if (shot.camera_intent === 'reveal_pullback' || params?.dolly === 'drone_pullback' || params?.dolly === 'out' || params?.dolly === 'zoom_out') {
    return {
      type: 'reveal_pullback',
      motivation: 'reveal',
      ease: 'inOutCubic',
      start_f: startF,
      end_f: endF,
      delta_m: 1.2,
    };
  }
  if (params?.dolly === 'in' || params?.dolly === 'zoom_in' || (typeof params?.dolly === 'number' && params.dolly > 0)) {
    return {
      type: 'dolly_in',
      motivation: 'emphasize',
      ease: 'inOutCubic',
      start_f: startF,
      end_f: endF,
      delta_m: 0.45,
    };
  }
  if (params?.dolly === 'crane_up' || params?.dolly === 'crane_down') {
    return {
      type: 'crane',
      motivation: 'reveal',
      ease: 'inOutCubic',
      start_f: startF,
      end_f: endF,
      delta_m: params.dolly === 'crane_up' ? 0.55 : -0.45,
    };
  }
  if (shot.camera_intent === 'orbit') {
    return {
      type: 'orbit',
      motivation: 'reveal',
      ease: 'inOutSine',
      start_f: startF,
      end_f: endF,
      delta_deg: 24,
    };
  }
  if (params?.pan) {
    const dir = params.pan === 'left' || (typeof params.pan === 'number' && params.pan < 0) ? -1 : 1;
    return {
      type: 'pan',
      motivation: 'follow_action',
      ease: 'inOutSine',
      start_f: startF,
      end_f: endF,
      delta_deg: dir * 12,
    };
  }

  const moveType: CameraMoveType = shot.camera_intent === 'establishing_wide' ? 'dolly_in' : 'static';
  if (moveType === 'dolly_in') {
    return {
      type: 'dolly_in',
      motivation: 'reveal',
      ease: 'inOutSine',
      start_f: startF,
      end_f: endF,
      delta_m: 0.35,
    };
  }
  return undefined;
}

function pickStageMark(spec: SceneSpecV3, index: number, preferredHint?: string): string {
  const marks = spec.stageMarks;
  if (preferredHint) {
    const exact = marks.find((m) => m.id === preferredHint);
    if (exact) return exact.id;
  }
  if (index === 0) {
    const center = marks.find((m) => m.id.includes('center') || m.id.includes('hero') || m.id.includes('desk'));
    return (center ?? marks[0]).id;
  }
  const alt = marks.find((m, i) => i > 0 && !m.id.includes('center'));
  return (alt ?? marks[Math.min(index, marks.length - 1)] ?? marks[0]).id;
}

/**
 * Converts a Shot from episode plan.json into a declarative ShotSpec for solveShot().
 */
export function toShotSpec(
  shot: Shot,
  sceneSpec: SceneSpecV3,
  options?: {
    readonly workspace?: PuppetWorkspaceLike | null;
    readonly fps?: number;
    readonly aspect?: '16:9' | '9:16';
  }
): ShotSpec {
  const fps = options?.fps ?? 30;
  const aspect = options?.aspect ?? '16:9';
  const durationF = Math.max(
    12,
    Math.min(600, Math.round((shot.time.end_sec - shot.time.start_sec) * fps))
  );
  const scale = pickScale(shot, aspect);
  const lens = pickLens(scale);

  const primarySpec = resolveCharacter(shot.speaker, options?.workspace);
  const primaryMark = pickStageMark(sceneSpec, 0);

  // Puppet plane uses 1.2 world units per metre (PUPPET_TOKENS.metersToWorld); clamp to ShotSubjectSpecSchema [0.6, 1.25]
  const clampHeightScale = (s: number) => Math.max(0.6, Math.min(1.25, Number((s * 1.2).toFixed(3))));
  const subjects: ShotSubjectSpec[] = [
    {
      id: 'speaker',
      mark: primaryMark,
      heightScale: clampHeightScale(primarySpec.heightScale),
      characterId: primarySpec.id,
    },
  ];

  if (shot.partner) {
    const partnerSpec = resolveCharacter(shot.partner, options?.workspace);
    const partnerMark = pickStageMark(sceneSpec, 1);
    subjects.push({
      id: 'partner',
      mark: partnerMark,
      heightScale: clampHeightScale(partnerSpec.heightScale),
      characterId: partnerSpec.id,
    });
  }

  let azimuthRel = 18;
  let elevation = 3;
  let height: 'low' | 'eye' | 'high' | 'bird' = 'eye';
  let screenX = aspect === '9:16' ? 0.5 : 0.46;
  let screenYEye = aspect === '9:16' ? 0.38 : 0.36;
  let otsShoulderSubject: string | undefined;

  if (shot.camera_intent === 'low_angle') {
    elevation = -6;
    height = 'low';
    azimuthRel = 18;
  } else if (shot.camera_intent === 'high_angle') {
    elevation = 16;
    height = 'high';
    azimuthRel = -20;
  } else if (shot.camera_intent === 'ots' && subjects.length >= 2) {
    azimuthRel = 24;
    screenX = aspect === '9:16' ? 0.5 : 0.42;
    otsShoulderSubject = 'partner';
  } else if (shot.camera_intent === 'reaction') {
    azimuthRel = -16;
    screenX = aspect === '9:16' ? 0.5 : 0.54;
  } else if (shot.camera_intent === 'establishing_wide') {
    azimuthRel = 14;
    elevation = 6;
    screenX = 0.5;
  }

  const rollDeg = Math.max(-8, Math.min(8, shot.camera_params?.dutch_angle ?? 0));
  const move = pickMove(shot, durationF);
  const transitionIn =
    shot.transition === 'fade' || shot.transition === 'dissolve' ? shot.transition : 'cut';

  return {
    shot_id: shot.shot_id,
    scene: sceneSpec.id,
    time: resolveShotTimeOfDay(shot),
    duration_f: durationF,
    start_frame: shot.time.start_frame,
    subjects,
    focus: 'speaker.face',
    secondary_focus: subjects.length >= 2 ? 'partner.face' : undefined,
    scale,
    lens,
    angle: {
      azimuth_rel: azimuthRel,
      elevation,
      height,
      roll_deg: rollDeg,
      ots_shoulder_subject: otsShoulderSubject,
    },
    framing: {
      screen_x: screenX,
      screen_y_eye: screenYEye,
      lead_room: scale !== 'WS' && scale !== 'EWS',
    },
    move,
    in: {
      type: transitionIn,
      motivation: shot.camera_intent === 'reaction' ? 'reaction' : 'line_start',
    },
    out: {
      type: 'cut',
      frames: 0,
    },
    constraints: {
      no_clip: true,
      visible: [],
      cutaway: [],
    },
  };
}
