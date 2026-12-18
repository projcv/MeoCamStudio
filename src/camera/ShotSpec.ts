/**
 * K3 — SHOT SPEC V3 (Zod Schema)
 * Complete declarative shot specification matching Section 4 (K3, K6, K7, K8, K9).
 */

import { z } from 'zod';
import { LENS_KINDS, SHOT_SCALES } from '../../studio-core/src/tokens/camera.tokens';
import { TimeOfDayV3Schema } from '../scene/SceneSpec';

export const CameraMoveTypeSchema = z.enum([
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
]);
export type CameraMoveType = z.infer<typeof CameraMoveTypeSchema>;

export const CameraEaseTypeSchema = z.enum(['linear', 'inOutCubic', 'outCubic', 'inCubic', 'inOutSine']);
export type CameraEaseType = z.infer<typeof CameraEaseTypeSchema>;

export const MoveMotivationSchema = z.enum(['follow_action', 'reveal', 'emphasize', 'transition']);
export type MoveMotivation = z.infer<typeof MoveMotivationSchema>;

export const CutInMotivationSchema = z.enum(['line_start', 'action', 'reaction', 'reveal', 'insert']);
export type CutInMotivation = z.infer<typeof CutInMotivationSchema>;

export const TransitionOutTypeSchema = z.enum(['cut', 'dissolve', 'fade', 'reveal_pullback', 'whip_pan']);
export type TransitionOutType = z.infer<typeof TransitionOutTypeSchema>;

export const ShotSubjectSpecSchema = z.object({
  id: z.string().min(1),
  mark: z.string().min(1),
  yaw: z.number().optional(),
  heightScale: z.number().min(0.6).max(1.25).default(1.0),
  characterId: z.string().optional(),
});
export type ShotSubjectSpec = z.infer<typeof ShotSubjectSpecSchema>;

export const ShotSpecSchema = z.object({
  shot_id: z.string().min(1),
  scene: z.string().min(1),
  time: TimeOfDayV3Schema.default('day'),
  duration_f: z.number().int().min(12).max(600).default(72),
  start_frame: z.number().int().min(0).optional(),
  subjects: z.array(ShotSubjectSpecSchema).min(1),
  focus: z.string().min(1),
  secondary_focus: z.string().optional(),
  scale: z.enum(SHOT_SCALES),
  lens: z.enum(LENS_KINDS).default('normal'),
  fov_override: z.number().min(18).max(65).optional(),
  angle: z.object({
    azimuth_rel: z.number().min(-180).max(180),
    elevation: z.number().min(-35).max(65).default(2),
    height: z.enum(['low', 'eye', 'high', 'bird']).default('eye'),
    roll_deg: z.number().min(-8).max(8).default(0),
    ots_shoulder_subject: z.string().optional(),
  }),
  framing: z.object({
    screen_x: z.number().min(0.15).max(0.85).default(0.5),
    screen_y_eye: z.number().min(0.20).max(0.55).default(0.34),
    lead_room: z.boolean().default(true),
  }),
  move: z
    .object({
      type: CameraMoveTypeSchema.default('static'),
      motivation: MoveMotivationSchema.default('emphasize'),
      to_scale: z.enum(SHOT_SCALES).optional(),
      ease: CameraEaseTypeSchema.default('inOutCubic'),
      start_f: z.number().int().min(0).default(6),
      end_f: z.number().int().min(1).default(66),
      delta_deg: z.number().optional(),
      delta_m: z.number().optional(),
      rack_to_focus: z.string().optional(),
    })
    .optional(),
  in: z
    .object({
      type: z.enum(['cut', 'dissolve', 'fade', 'whip_pan']).default('cut'),
      motivation: CutInMotivationSchema.default('line_start'),
    })
    .default({ type: 'cut', motivation: 'line_start' }),
  out: z
    .object({
      type: TransitionOutTypeSchema.default('cut'),
      frames: z.number().int().min(0).max(40).default(0),
    })
    .default({ type: 'cut', frames: 0 }),
  axis: z
    .object({
      pair: z.tuple([z.string(), z.string()]),
      side: z.enum(['+', '-']),
      axis_cross: z.enum(['none', 'neutral', 'in_shot']).default('none'),
    })
    .optional(),
  constraints: z
    .object({
      no_clip: z.boolean().default(true),
      visible: z.array(z.string()).default([]),
      cutaway: z.array(z.string()).default([]),
    })
    .default({ no_clip: true, visible: [], cutaway: [] }),
});

export type ShotSpec = z.infer<typeof ShotSpecSchema>;
