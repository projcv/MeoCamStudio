import { z } from 'zod';
import {
  ACTION_IDS,
  CAMERA_INTENT_IDS,
  CAMERA_MODE_IDS,
  CROWD_ACTION_IDS,
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  EXPRESSION_IDS,
  LIGHTING_PRESETS,
  MOOD_IDS,
  ORBIT_DIAGRAM_PRESETS,
  PARTICLE_FX_3D_IDS,
  RIG_STYLE_IDS,
  SCENE_TRANSITION_IDS,
  SHOT_FRAMING_IDS,
  WEATHER_PRESETS,
} from '../registry/enums';
import { Fx2dTypeSchema, InteractionStepSchema } from './v2';

export const RigStyleSchema = z.enum(RIG_STYLE_IDS);
export const ParticleFx3dTypeSchema = z.enum(PARTICLE_FX_3D_IDS);
export const ParticleFx3dDirectiveSchema = z.object({
  type: ParticleFx3dTypeSchema,
  x: z.number().default(0),
  y: z.number().default(0.2),
  z: z.number().default(0),
  at: z.number().min(0).max(0.95).default(0),
  target: z.string().min(1).optional(),
  scale: z.number().positive().default(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
export type ParticleFx3dDirective = z.infer<typeof ParticleFx3dDirectiveSchema>;

export const QualityTierSchema = z.enum(['high', 'mid', 'low']);
export const TimeOfDaySchema = z.enum(['day', 'dusk', 'night']);
export const MoodSchema = z.enum(MOOD_IDS);

export const ExpressionSchema = z.enum(EXPRESSION_IDS);

export const ActionSchema = z.enum(ACTION_IDS);
export const BodyVariantSchema = z.enum(['standard', 'belly_chief', 'elder', 'woman_tuthan']);
export const CameraIntentSchema = z.enum(CAMERA_INTENT_IDS);
export const FormatSchema = z.enum(['long_16x9', 'short_9x16']);
export const RightsSchema = z.enum(['public_domain', 'licensed', 'original']);

export const HighlightRangeSchema = z.object({
  id: z.string().min(1),
  from: z.string().regex(/^L\d{3,}$/),
  to: z.string().regex(/^L\d{3,}$/),
  title: z.string().optional(),
});

export const ScriptFrontmatterSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(120),
  pack: z.string().min(1),
  formats: z.array(FormatSchema).min(1),
  rights: RightsSchema,
  sources: z.array(z.string().min(1)).default([]),
  target_duration_sec: z.number().min(15).max(900),
  highlights: z.array(HighlightRangeSchema).default([]),
  bgm: z.string().min(1).optional(),
  language: z.string().min(2).optional(),
  rig_style: RigStyleSchema.optional(),
  description: z.string().optional(),
  tags: z.array(z.string().min(1)).optional(),
});

export const ScriptObjectInteractionSchema = z.enum([
  'none',
  'hold_in_hand',
  'sit_on',
  'walk_and_interact',
  'look_at',
  'follow_character',
  'ride_on',
  'drive',
  'pet',
  'feed',
]);

export const SceneTransitionSchema = z.enum(SCENE_TRANSITION_IDS);

export const WeatherTypeSchema = z.enum(WEATHER_PRESETS);

export const WeatherDirectiveSchema = z.object({
  type: WeatherTypeSchema.default('clear'),
  intensity: z.number().min(0).max(1).default(0.6),
  wind: z.number().min(0).max(1).default(0.25),
  wind_dir_deg: z.number().min(-360).max(360).default(25),
  rain_density: z.number().min(0).max(1).optional(),
  fog_density: z.number().min(0).max(1).optional(),
  fog: z.number().min(0).max(1).optional(),
  cloud: z.number().min(0).max(1).optional(),
  snow_intensity: z.number().min(0).max(1).optional(),
  duration_sec: z.number().min(0).max(30).default(2.0),
  hold_sec: z.number().min(0).max(600).optional(),
});

export const LightingPresetSchema = z.enum(LIGHTING_PRESETS);

export const LightingDirectiveSchema = z.object({
  preset: LightingPresetSchema.default('daylight'),
  intensity: z.number().min(0).max(2.5).default(1.0),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  color_temp_k: z.number().min(1800).max(12000).optional(),
  direction: z.tuple([z.number(), z.number(), z.number()]).optional(),
  enabled: z.boolean().default(true),
  duration_sec: z.number().min(0).max(30).default(1.5),
  fill_intensity: z.number().min(0).max(2.5).optional(),
  rim_intensity: z.number().min(0).max(2.5).optional(),
});

export const ShotFramingSchema = z.enum(SHOT_FRAMING_IDS);
export const CameraModeSchema = z.enum(CAMERA_MODE_IDS);

export const CameraBeatSchema = z.object({
  at: z.number().min(0).max(0.98),
  camera_intent: CameraIntentSchema,
  cam_mode: CameraModeSchema.optional(),
  framing: ShotFramingSchema.optional(),
  cam_target: z.string().min(1).optional(),
  mount: z.string().min(1).optional(),
  dutch_angle: z.number().min(-35).max(35).optional(),
});
export type CameraBeat = z.infer<typeof CameraBeatSchema>;

export const CameraParamsSchema = z.object({
  cam_target: z.string().min(1).optional(),
  cam_duration: z.number().min(0.1).max(15).optional(),
  cam_shake: z.number().min(0).max(1).optional(),
  dolly: z
    .union([
      z.number().min(-3).max(3),
      z.enum([
        'in',
        'out',
        'zoom_in',
        'zoom_out',
        'slow',
        'fast',
        'crane_up',
        'crane_down',
        'drone_pullback',
      ]),
    ])
    .optional(),
  pan: z.union([z.number().min(-3).max(3), z.enum(['left', 'right', 'slow', 'fast'])]).optional(),
  tilt: z.union([z.number().min(-2).max(2), z.enum(['up', 'down', 'slow', 'fast'])]).optional(),
  track: z.union([z.boolean(), z.string().min(1)]).optional(),
  dutch_angle: z.number().min(-35).max(35).optional(),
  close_up: z.boolean().optional(),
  two_shot: z.boolean().optional(),
  framing: ShotFramingSchema.optional(),
  cam_mode: CameraModeSchema.optional(),
  mount: z.string().min(1).optional(),
  beats: z.array(CameraBeatSchema).optional(),
  slow: z.boolean().optional(),
  dynamic: z.boolean().optional(),
});

export const CrowdActionSchema = z.enum(CROWD_ACTION_IDS);

export const CrowdDirectiveSchema = z.object({
  action: CrowdActionSchema.default('idle'),
  target: z.string().min(1).optional(),
  delay_sec: z.number().min(0).max(10).default(0),
  stagger_sec: z.number().min(0).max(3).default(0.18),
  intensity: z.number().min(0.1).max(1.5).default(1.0),
  formation: z.enum(['arc', 'line', 'cluster', 'scatter']).default('arc'),
});

export const ScriptSceneObjectSchema = z.object({
  asset_id: z.string().min(1),
  x: z.number().default(0.95),
  y: z.number().default(0),
  z: z.number().default(0.45),
  scale: z.number().positive().default(1),
  rot_y: z.number().default(0),
  anim: z.string().default('idle'),
  interact: ScriptObjectInteractionSchema.default('none'),
  actor: z.enum(['speaker', 'partner']).default('speaker'),
  to_x: z.number().optional(),
  to_z: z.number().optional(),
  speed: z.number().positive().optional(),
  path: z.array(z.tuple([z.number(), z.number()])).optional(),
  brake_at: z.number().min(0).max(1).optional(),
  crash_at: z.number().min(0).max(1).optional(),
  state: z.string().min(1).optional(),
  state_from: z.number().optional(),
  state_to: z.number().optional(),
  label: z.string().optional(),
  screen_lines: z.array(z.string()).optional(),
});

export const DiagramTypeSchema = z.enum(DIAGRAM_TYPES);
export const DiagramPositionSchema = z.enum(DIAGRAM_POSITIONS);
export const DiagramNumberFormatSchema = z.enum(DIAGRAM_NUMBER_FORMATS);
export const OrbitDiagramPresetSchema = z.enum(ORBIT_DIAGRAM_PRESETS);

export const DiagramItemSchema = z.object({
  label: z.string().min(1),
  value: z.number().optional(),
  displayValue: z.string().optional(),
  detail: z.string().optional(),
  color: z.string().optional(),
});

export const ExplainerDiagramSchema = z.object({
  type: DiagramTypeSchema,
  title: z.string().min(1).default('Minh họa nguyên lý'),
  subtitle: z.string().optional(),
  items: z.array(DiagramItemSchema).default([]),
  value: z.string().optional(),
  unit: z.string().optional(),
  format: DiagramNumberFormatSchema.optional(),
  preset: OrbitDiagramPresetSchema.optional(),
  position: DiagramPositionSchema.default('top_right'),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  style: z.enum(['3d', 'slot', '2d']).optional(),
  persist: z.boolean().optional(),
});

export const ScriptLineSchema = z.object({
  id: z.string().regex(/^L\d{3,}$/),
  scene: z.string().min(1),
  mood: MoodSchema,
  expression: ExpressionSchema.optional(),
  speaker: z.string().min(1).default('narrator'),
  visual: z.array(z.string().min(1)).min(1),
  camera_intent: CameraIntentSchema.optional(),
  camera_params: CameraParamsSchema.optional(),
  action: ActionSchema.optional(),
  act: z.array(InteractionStepSchema).default([]),
  fx: z.array(Fx2dTypeSchema).default([]),
  look_at: z.string().optional(),
  partner: z.string().optional(),
  extras: z.array(z.string().min(1)).default([]),
  crowd: CrowdDirectiveSchema.optional(),
  scene_objects: z.array(ScriptSceneObjectSchema).default([]),
  fx3d: z.array(ParticleFx3dDirectiveSchema).default([]),
  diagram: ExplainerDiagramSchema.optional(),
  time_of_day: TimeOfDaySchema.optional(),
  weather: WeatherDirectiveSchema.optional(),
  lighting: LightingDirectiveSchema.optional(),
  bgm: z.string().min(1).optional(),
  transition: SceneTransitionSchema.optional(),
  pause_sec: z.number().min(0).max(10).optional(),
  voice_over: z.boolean().optional(),
  sfx: z.array(z.string().min(1)).default([]),
  inlineTags: z.array(z.string()).default([]),
  displayText: z.string().min(1),
  rawText: z.string().min(1),
  lineNumber: z.number().int().positive(),
});

export const CastMemberSchema = z.object({
  actor_id: z.string().min(1),
  role: z.string().min(1),
  home: z.string().min(1).optional(),
  may: z.array(z.string().min(1)).default([]),
  may_not: z.array(z.string().min(1)).default([]),
  lineNumber: z.number().int().positive().optional(),
});
export type CastMemberSpec = z.infer<typeof CastMemberSchema>;
export type CastMember = CastMemberSpec;

export const RoleRuleSchema = z.object({
  role: z.string().min(1),
  forbid: z.array(z.string().min(1)).default([]),
  require_zone: z.string().min(1).optional(),
  lineNumber: z.number().int().positive().optional(),
});
export type RoleRuleSpec = z.infer<typeof RoleRuleSchema>;
export type RoleRule = RoleRuleSpec;

export const ParsedScriptSchema = z.object({
  frontmatter: ScriptFrontmatterSchema,
  cast: z.array(CastMemberSchema).default([]),
  rules: z.array(RoleRuleSchema).default([]),
  lines: z.array(ScriptLineSchema).min(1),
});

export const WordTimingSchema = z.object({
  w: z.string().min(1),
  s: z.number().min(0),
  e: z.number().min(0),
});

export const LineTimingSchema = z.object({
  id: z.string().regex(/^L\d{3,}$/),
  wav: z.string().min(1),
  start: z.number().min(0),
  end: z.number().min(0),
  words: z.array(WordTimingSchema),
  align: z.enum(['forced', 'proportional']),
});

export const TimingsSchema = z.object({
  version: z.literal(1),
  audio_sr: z.number().int().positive(),
  total_sec: z.number().positive(),
  lines: z.array(LineTimingSchema).min(1),
});

export const GateStateSchema = z.enum(['pass', 'fix', 'pending', 'n/a']);

export const ShotGatesSchema = z.object({
  g1: GateStateSchema,
  g2: GateStateSchema,
  g3: GateStateSchema,
  g4: GateStateSchema,
  g5: GateStateSchema,
  g6: GateStateSchema,
  g7: GateStateSchema,
  g8: GateStateSchema,
  g9: GateStateSchema,
});

export const ShotSfxCueSchema = z.object({
  id: z.string().min(1),
  at_frame: z.number().int().min(0),
});

export const ShotSchema = z.object({
  shot_id: z.string().regex(/^S\d{3,}$/),
  time: z.object({
    start_sec: z.number().min(0),
    end_sec: z.number().positive(),
    start_frame: z.number().int().min(0),
    end_frame: z.number().int().positive(),
  }),
  line_ids: z.array(z.string().regex(/^L\d{3,}$/)).min(1),
  env: z.string().min(1),
  required_visual: z.array(z.string().min(1)).min(1),
  assets: z.array(z.string().min(1)).min(1),
  camera_intent: CameraIntentSchema,
  camera_params: CameraParamsSchema.optional(),
  mood: MoodSchema,
  expression: ExpressionSchema.optional(),
  action: ActionSchema,
  speaker: z.string().min(1).default('narrator'),
  partner: z.string().nullable().default(null),
  extras: z.array(z.string().min(1)).default([]),
  crowd: CrowdDirectiveSchema.optional(),
  scene_objects: z.array(ScriptSceneObjectSchema).default([]),
  fx3d: z.array(ParticleFx3dDirectiveSchema).optional(),
  diagram: ExplainerDiagramSchema.optional(),
  holding_prop: z.string().nullable().default(null),
  act: z.array(InteractionStepSchema).default([]),
  fx: z.array(Fx2dTypeSchema).default([]),
  look_at: z.string().nullable().default(null),
  time_of_day: TimeOfDaySchema.optional(),
  weather: WeatherDirectiveSchema.optional(),
  lighting: LightingDirectiveSchema.optional(),
  bgm: z.string().min(1).optional(),
  transition: SceneTransitionSchema.optional(),
  voice_over: z.boolean().optional(),
  sfx: z.array(ShotSfxCueSchema).default([]),
  locked: z.boolean().default(false),
  talk_reason: z.string().optional(),
  muted_ok: z.boolean().optional(),
  status: z.enum(['Pending', 'Pass', 'Fix']).default('Pending'),
  gates: ShotGatesSchema,
  fix_note: z.string().default(''),
  fixed_in_commit: z.string().default(''),
});

export const ShotPlanSchema = z.object({
  version: z.literal(1),
  slug: z.string().min(1),
  pack: z.string().min(1),
  format: FormatSchema,
  rig_style: RigStyleSchema.optional(),
  highlight_id: z.string().optional(),
  fps: z.number().int().positive(),
  total_frames: z.number().int().positive(),
  total_sec: z.number().positive(),
  cast: z.array(CastMemberSchema).optional(),
  rules: z.array(RoleRuleSchema).optional(),
  shots: z.array(ShotSchema).min(1),
});

export const PackEnvironmentSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  version: z.number().int().positive(),
  palette: z.string().min(1),
});

export const PackHeroPropSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  version: z.number().int().positive(),
  grip: z.enum(['hand_r', 'hand_l', 'both_hands', 'scene']),
});

export const PackManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(['draft', 'mvp', 'complete']),
  palette: z.string().min(1),
  lighting_preset: z.string().min(1),
  environments: z.array(PackEnvironmentSchema).min(1),
  hero_props: z.array(PackHeroPropSchema).min(1),
  crowd: z.array(z.string().min(1)),
  sfx_tags: z.array(z.string().min(1)),
});

export const AudioCatalogItemSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  tags: z.array(z.string().min(1)).min(1),
  duration_sec: z.number().positive(),
  loudness_lufs: z.number(),
  source_url: z.string().min(1),
  license: z.string().min(2),
  license_proof: z.string().min(2),
});

export const AudioCatalogSchema = z.object({
  version: z.literal(1),
  kind: z.enum(['sfx', 'bgm']),
  items: z.array(AudioCatalogItemSchema),
});

export const ChannelConfigSchema = z.object({
  version: z.literal(1),
  channelName: z.string().min(1),
  handle: z.string().min(1),
  hostName: z.string().min(1),
  brandColors: z.object({
    primary: z.string(),
    secondary: z.string(),
    ink: z.string(),
    paper: z.string(),
  }),
  defaultHashtags: z.array(z.string()),
  pillars: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      order: z.number().int().positive(),
    })
  ),
  cadence: z.object({
    longPerWeek: z.number().int().positive(),
    shortsPerEpisode: z.tuple([z.number(), z.number()]),
    shortsPerDayDefault: z.number().int().positive(),
    shortsBufferWeeksForDouble: z.number().int().positive(),
  }),
});

export const StudioConfigSchema = z.object({
  version: z.literal(1),
  fps: z.number().int().positive(),
  resolutions: z.object({
    long_16x9: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
    short_9x16: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
  }),
  defaultQualityTier: QualityTierSchema,
  concurrency: z.number().int().min(1).max(8),
  glBackend: z.string().min(1),
  tts: z.object({
    provider: z.string().min(1),
    fallbackProvider: z.string().min(1),
    sampleRate: z.number().int().positive(),
    alignmentMode: z.string().min(1),
  }),
  paths: z.object({
    episodesDir: z.string(),
    productDir: z.string(),
    audioPublicDir: z.string(),
    voiceEngineDir: z.string(),
  }),
  performanceBudget: z.object({
    minEffectiveFps: z.number().positive(),
    hardFloorFps: z.number().positive(),
    maxStillSeconds: z.number().positive(),
    maxPreview5sSeconds: z.number().positive(),
    maxDrawCalls: z.number().int().positive(),
  }),
});

export const QaGateSummarySchema = z.object({
  gate: z.enum([
    'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9',
    'G10', 'G11', 'G12', 'G13', 'G14', 'G15', 'G16', 'G17', 'G18', 'G19', 'G20', 'G21',
  ]),
  name: z.string(),
  kind: z.enum(['auto', 'hybrid', 'manual']),
  status: z.enum(['pass', 'fix', 'needs_review']),
  detail: z.string(),
});

export const QaReportSchema = z.object({
  version: z.literal(1),
  slug: z.string(),
  format: FormatSchema,
  total_shots: z.number().int().nonnegative(),
  passed_shots: z.number().int().nonnegative(),
  fix_shots: z.number().int().nonnegative(),
  first_pass_fix_rate: z.number().min(0).max(1),
  measured_lufs: z.number(),
  measured_true_peak_dbtp: z.number(),
  gates: z.array(QaGateSummarySchema),
  fix_list: z.array(
    z.object({
      shot_id: z.string(),
      timestamp: z.string(),
      gate: z.string(),
      reason: z.string(),
    })
  ),
  overall_pass: z.boolean(),
});

export type WeatherType = z.infer<typeof WeatherTypeSchema>;
export type WeatherDirective = z.infer<typeof WeatherDirectiveSchema>;
export type LightingPreset = z.infer<typeof LightingPresetSchema>;
export type LightingDirective = z.infer<typeof LightingDirectiveSchema>;
export type ShotFraming = z.infer<typeof ShotFramingSchema>;
export type CameraParams = z.infer<typeof CameraParamsSchema>;
export type CrowdAction = z.infer<typeof CrowdActionSchema>;
export type CrowdDirective = z.infer<typeof CrowdDirectiveSchema>;
export type ScriptSceneObject = z.infer<typeof ScriptSceneObjectSchema>;
export type DiagramType = z.infer<typeof DiagramTypeSchema>;
export type DiagramPosition = z.infer<typeof DiagramPositionSchema>;
export type DiagramNumberFormat = z.infer<typeof DiagramNumberFormatSchema>;
export type OrbitDiagramPreset = z.infer<typeof OrbitDiagramPresetSchema>;
export type DiagramItem = z.infer<typeof DiagramItemSchema>;
export type ExplainerDiagram = z.infer<typeof ExplainerDiagramSchema>;
export type ParsedScript = z.infer<typeof ParsedScriptSchema>;
export type ScriptLine = z.infer<typeof ScriptLineSchema>;
export type ScriptFrontmatter = z.infer<typeof ScriptFrontmatterSchema>;
export type Timings = z.infer<typeof TimingsSchema>;
export type LineTiming = z.infer<typeof LineTimingSchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type ShotPlan = z.infer<typeof ShotPlanSchema>;
export type PackManifest = z.infer<typeof PackManifestSchema>;
export type AudioCatalog = z.infer<typeof AudioCatalogSchema>;
export type ChannelConfig = z.infer<typeof ChannelConfigSchema>;
export type StudioConfig = z.infer<typeof StudioConfigSchema>;
export type QaReport = z.infer<typeof QaReportSchema>;
