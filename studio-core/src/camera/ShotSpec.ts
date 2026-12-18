/**
 * K3 — SHOT SPEC SCHEMA (Zod validated, zero magic strings/numbers)
 * Defines the declarative cinematography contract consumed by `solveShot()`.
 */

import { z } from 'zod';
import { CAMERA_TOKENS, LENS_TYPES, SHOT_SCALES } from './camera.tokens';

export const ShotMoveTypeSchema = z.enum([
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
export type ShotMoveType = z.infer<typeof ShotMoveTypeSchema>;

export const ShotTransitionSchema = z.object({
  type: z.enum(['cut', 'dissolve', 'fade_in', 'fade_out', 'dip_black', 'whip']),
  frames: z.number().int().min(0).max(48).default(0),
});
export type ShotTransitionSpec = z.infer<typeof ShotTransitionSchema>;

export const ShotSubjectSchema = z.object({
  id: z.string().min(1),
  mark: z.string().optional(),
  role: z.enum(['lead', 'partner', 'bg']).default('lead'),
  facing: z.union([z.number(), z.enum(['to_partner', 'to_camera', 'to_window'])]).optional(),
  posture: z.enum(['stand', 'sit']).optional(),
  archetypeId: z.string().optional(),
});

export const ShotFocusSchema = z.object({
  type: z.enum(['subject', 'two_shot', 'ots', 'prop', 'scene']),
  primary: z.string().min(1),
  secondary: z.string().optional(),
});

export const ShotAngleSchema = z.object({
  azimuth: z.number().min(-180).max(180).default(25), // deg relative to subject facing (0 = straight front)
  elevation: z.number().min(-40).max(65).default(2), // deg (-15 low, 0 eye, +15 high)
  dutch: z.number().min(-CAMERA_TOKENS.maxDutchRollDeg).max(CAMERA_TOKENS.maxDutchRollDeg).default(0),
});

export const ShotFramingSchema = z.object({
  screenX: z.number().min(0.18).max(0.82).default(0.45),
  screenY: z.number().min(0.22).max(0.68).default(0.34),
  leadRoom: z.enum(['auto', 'left', 'right', 'none']).default('auto'),
  headroom: z.number().min(0.04).max(0.18).default(0.08),
});

export const ShotMoveSchema = z.object({
  type: ShotMoveTypeSchema.default('static'),
  amount: z.number().default(0), // meters (dolly/truck/pedestal/crane) or deg (pan/tilt/orbit/whip_pan)
  ease: z.enum(['inOutCubic', 'outCubic', 'linear']).default('inOutCubic'),
  motivation: z.enum(['none', 'line_start', 'action', 'reaction', 'reveal', 'insert', 'follow', 'beat']).default('none'),
  settleFrames: z.number().int().min(0).max(12).default(6),
  targetSubjectId: z.string().optional(), // for rack_to_subject
});

export const ShotAxisSchema = z.object({
  pair: z.tuple([z.string(), z.string()]).optional(),
  side: z.union([z.literal(1), z.literal(-1)]).default(1),
});

export const ShotConstraintsSchema = z.object({
  stayInCamVolume: z.boolean().default(true),
  allowCutaway: z.boolean().default(true),
  minClearance: z.number().min(0.20).max(1.5).default(CAMERA_TOKENS.collision.cameraRadiusM),
  respectRule180: z.boolean().default(true),
  respectRule30: z.boolean().default(true),
  explicitFov: z.number().min(18).max(75).optional(),
  aspect: z.enum(['16:9', '9:16']).default('16:9'),
});

export const ShotSpecSchema = z.object({
  shot_id: z.string().min(1),
  scene: z.string().min(1),
  time: z.enum(['day', 'dusk', 'night']).default('dusk'),
  duration_f: z.number().int().min(6).max(600).default(72),
  subjects: z.array(ShotSubjectSchema).min(1),
  focus: ShotFocusSchema,
  scale: z.enum(SHOT_SCALES),
  lens: z.enum(LENS_TYPES).default('normal'),
  angle: ShotAngleSchema.default({ azimuth: 25, elevation: 2, dutch: 0 }),
  framing: ShotFramingSchema.default({ screenX: 0.45, screenY: 0.34, leadRoom: 'auto', headroom: 0.08 }),
  move: ShotMoveSchema.default({ type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 }),
  in: ShotTransitionSchema.default({ type: 'cut', frames: 0 }),
  out: ShotTransitionSchema.default({ type: 'cut', frames: 0 }),
  axis: ShotAxisSchema.optional(),
  constraints: ShotConstraintsSchema.default({
    stayInCamVolume: true,
    allowCutaway: true,
    minClearance: CAMERA_TOKENS.collision.cameraRadiusM,
    respectRule180: true,
    respectRule30: true,
    aspect: '16:9',
  }),
  cutMotivation: z.enum(['line_start', 'action', 'reaction', 'reveal', 'insert']).optional(),
});

export type ShotSpec = z.infer<typeof ShotSpecSchema>;
export type ShotSpecInput = z.input<typeof ShotSpecSchema>;
