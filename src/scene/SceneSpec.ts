/**
 * B1 — SCENE SPEC V3 (Zod Schema)
 * Authoritative real-meter architectural & dressing schema for Méo Cam Studio scenes.
 * Enforces ±10% real-world dimension checks (B-G5) and zero silent fallback on IDs (Rule 5).
 */

import { z } from 'zod';
import { CANONICAL_SCENE_IDS, SCENE_TOKENS } from '../../studio-core/src/tokens/scene.tokens';

export const TextureKindV3Schema = z.enum([
  'plaster_aged',
  'wood_planks_015m',
  'brick_tile_030m',
  'brick_wall_aged',
  'wainscot_wood',
  'dirt_cobble',
  'roof_tiles_vn',
  'cloth_awning',
  'rug_woven',
  'terrazzo_tile',
  'concrete_modern',
  'acoustic_slat',
  'asphalt_road',
  'water_ripples',
  'forest_moss',
  'stone_courtyard',
  'classroom_tile',
]);
export type TextureKindV3 = z.infer<typeof TextureKindV3Schema>;

export const TimeOfDayV3Schema = z.enum(['day', 'dusk', 'night']);
export type TimeOfDayV3 = z.infer<typeof TimeOfDayV3Schema>;

export const WallSideSchema = z.enum(['north', 'south', 'east', 'west']);
export type WallSide = z.infer<typeof WallSideSchema>;

export const SceneKindSchema = z.enum([
  'interior',
  'alley',
  'yard',
  'market',
  'street',
  'waterfront',
  'forest',
  'temple',
]);
export type SceneKind = z.infer<typeof SceneKindSchema>;

export const ExteriorBiomeSchema = z.enum([
  'village',
  'city_skyline',
  'riverside',
  'forest',
  'campus',
  'temple_hills',
]);
export type ExteriorBiome = z.infer<typeof ExteriorBiomeSchema>;

export const SceneCategorySchema = z.enum(['urban', 'workspace', 'nature', 'heritage']);
export type SceneCategory = z.infer<typeof SceneCategorySchema>;

export const WallSpecSchema = z.object({
  id: WallSideSchema,
  thicknessM: z.number().min(0.1).max(0.4),
  material: TextureKindV3Schema,
  wainscotHeightM: z.number().min(0).max(1.5),
  skirtingHeightM: z.number().min(0).max(0.25),
  singleSidedInward: z.boolean(),
  heightOverrideM: z.number().positive().optional(),
});
export type WallSpec = z.infer<typeof WallSpecSchema>;

export const OpeningSpecSchema = z.object({
  id: z.string().min(1),
  wall: WallSideSchema,
  kind: z.enum(['door', 'window', 'archway']),
  offsetM: z.number(),
  widthM: z.number().min(0.5).max(3.0),
  heightM: z.number().min(0.6).max(2.6),
  sillM: z.number().min(0).max(1.5),
  leadsTo: z.enum(['exterior', 'portalRoom']),
  hasBars: z.boolean().default(false),
  barCount: z.number().int().min(0).max(8).default(0),
  doorOpenDeg: z.number().min(0).max(120).default(0),
});
export type OpeningSpec = z.infer<typeof OpeningSpecSchema>;

export const RoofSpecSchema = z.object({
  kind: z.enum([
    'exposed_timber_gable',
    'beamed_corridor',
    'modern_flat_beams',
    'acoustic_baffle',
    'open_sky',
  ]),
  beamCount: z.number().int().min(0).max(16),
  columnBayCount: z.number().int().min(0).max(12),
});
export type RoofSpec = z.infer<typeof RoofSpecSchema>;

export const FloorSpecSchema = z.object({
  material: TextureKindV3Schema,
  tileCycleM: z.number().min(0.2).max(SCENE_TOKENS.textures.maxCycleMeters),
  hasRug: z.boolean(),
  rugRect: z
    .object({
      x: z.number(),
      z: z.number(),
      w: z.number().positive(),
      d: z.number().positive(),
    })
    .optional(),
});
export type FloorSpec = z.infer<typeof FloorSpecSchema>;

export const RectZoneSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['walkable', 'furniture', 'clutter', 'forbidden']),
  minX: z.number(),
  maxX: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
});
export type RectZone = z.infer<typeof RectZoneSchema>;

export const PropCategorySchema = z.enum([
  'furniture',
  'tabletop',
  'wallHang',
  'floorClutter',
  'hanging',
  'plant',
  'textile',
]);
export type PropCategory = z.infer<typeof PropCategorySchema>;

export const ScenePropSpecSchema = z.object({
  id: z.string().min(1),
  meshKind: z.string().min(1),
  category: PropCategorySchema,
  dimsM: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  posM: z.tuple([z.number(), z.number(), z.number()]),
  yawDeg: z.number(),
  mustHave: z.boolean().default(false),
  fgOccluder: z.boolean().default(false),
  wallAnchor: WallSideSchema.optional(),
  onSurfacePropId: z.string().optional(),
  colorHex: z.string().optional(),
});
export type ScenePropSpec = z.infer<typeof ScenePropSpecSchema>;

export const SceneLightAnchorSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['window_sun', 'practical_lamp', 'street_lantern']),
  posM: z.tuple([z.number(), z.number(), z.number()]),
});
export type SceneLightAnchor = z.infer<typeof SceneLightAnchorSchema>;

export const StageMarkSpecSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  pos: z.tuple([z.number(), z.number()]), // [x, z] in meters
  yaw: z.number(), // degrees, 0 = +Z
  radiusClear: z.number().min(SCENE_TOKENS.dressing.stageMarkClearRadiusM),
  /** Optional vertical floor/platform elevation in meters (default 0) */
  posY: z.number().optional(),
  /** Optional world-space top surface height of the seat in meters (for seat-bound marks) */
  seatHeightM: z.number().positive().optional(),
  /** Optional prop ID in spec.props that this seat mark is bound to */
  seatPropId: z.string().min(1).optional(),
});
export type StageMarkSpec = z.infer<typeof StageMarkSpecSchema>;

export const CamVolumeBoxSchema = z.object({
  id: z.string().min(1),
  min: z.tuple([z.number(), z.number(), z.number()]),
  max: z.tuple([z.number(), z.number(), z.number()]),
});
export type CamVolumeBox = z.infer<typeof CamVolumeBoxSchema>;

export const FogTimePresetSchema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  skyTop: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  skyHorizon: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  near: z.number().positive(),
  far: z.number().positive(),
});
export type FogTimePreset = z.infer<typeof FogTimePresetSchema>;

export const SceneSpecV3Schema = z.object({
  id: z.enum(CANONICAL_SCENE_IDS),
  aliasIds: z.array(z.string()).default([]),
  titleVi: z.string().min(1),
  category: SceneCategorySchema.default('heritage'),
  summaryVi: z.string().default(''),
  kind: SceneKindSchema,
  dimsReal: z.object({
    w: z.number().positive(),
    h: z.number().positive(),
    peakH: z.number().positive(),
    d: z.number().positive(),
  }),
  shell: z.object({
    walls: z.array(WallSpecSchema),
    openings: z.array(OpeningSpecSchema),
    roof: RoofSpecSchema,
  }),
  floor: FloorSpecSchema,
  zones: z.array(RectZoneSchema).min(1),
  props: z.array(ScenePropSpecSchema).min(4),
  lights: z.array(SceneLightAnchorSchema).min(1),
  stageMarks: z.array(StageMarkSpecSchema).min(3),
  camVolume: z.array(CamVolumeBoxSchema).min(1),
  exterior: z.object({
    biome: ExteriorBiomeSchema.default('village'),
    groundExtentM: z.number().min(200),
    groundMaterial: TextureKindV3Schema,
    layersM: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    hasStarsAtNight: z.boolean(),
    hasDistantVillageLights: z.boolean(),
    curveAmpM: z.number().min(0).default(0),
  }),
  fog: z.object({
    day: FogTimePresetSchema,
    dusk: FogTimePresetSchema,
    night: FogTimePresetSchema,
  }),
  seedRules: z.object({
    clutterCount: z.number().int().min(2).max(16),
    dustMotes: z.number().int().min(0).max(SCENE_TOKENS.dressing.maxDustMotes),
    clutterPool: z.array(
      z.object({
        meshKind: z.string().min(1),
        category: PropCategorySchema,
        dimsM: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
        minSpacingM: z.number().positive(),
      })
    ),
  }),
});

export type SceneSpecV3 = z.infer<typeof SceneSpecV3Schema>;

export interface SceneSpecValidationResult {
  readonly sceneId: string;
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly dimErrorsPct: Readonly<Record<string, number>>;
}

/**
 * Validates a SceneSpecV3 against Zod schema, ±10% real-world dimension table (B-G5),
 * and internal referential integrity (mustHave count, fgOccluder count, unique IDs).
 */
export function validateSceneSpecV3(spec: unknown): SceneSpecValidationResult {
  const parsed = SceneSpecV3Schema.safeParse(spec);
  if (!parsed.success) {
    return {
      sceneId: typeof spec === 'object' && spec && 'id' in spec ? String((spec as { id: unknown }).id) : 'unknown',
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      dimErrorsPct: {},
    };
  }
  const s = parsed.data;
  const errors: string[] = [];
  const target = SCENE_TOKENS.sceneTargets[s.id];
  const dimErrorsPct: Record<string, number> = {};

  for (const key of ['w', 'h', 'peakH', 'd'] as const) {
    const errPct = (Math.abs(s.dimsReal[key] - target[key]) / target[key]) * 100;
    dimErrorsPct[key] = Number(errPct.toFixed(2));
    if (errPct > SCENE_TOKENS.gates.maxDimErrorPct) {
      errors.push(`dimsReal.${key}=${s.dimsReal[key]}m deviates ${errPct.toFixed(1)}% from target ${target[key]}m (>10%)`);
    }
  }

  // Unique stageMark IDs
  const markIds = new Set<string>();
  for (const m of s.stageMarks) {
    if (markIds.has(m.id)) errors.push(`Duplicate stageMark id "${m.id}"`);
    markIds.add(m.id);
  }

  // Unique prop IDs + surface anchor verification
  const propIds = new Set<string>();
  for (const p of s.props) {
    if (propIds.has(p.id)) errors.push(`Duplicate prop id "${p.id}"`);
    propIds.add(p.id);
  }
  for (const p of s.props) {
    if (p.onSurfacePropId && !propIds.has(p.onSurfacePropId)) {
      errors.push(`Prop "${p.id}" references missing surface prop "${p.onSurfacePropId}"`);
    }
  }

  // Must-have & fgOccluder minimums (B5)
  const mustHaveCount = s.props.filter((p) => p.mustHave).length;
  if (mustHaveCount < SCENE_TOKENS.dressing.mustHaveCount) {
    errors.push(`mustHave props=${mustHaveCount} < ${SCENE_TOKENS.dressing.mustHaveCount}`);
  }
  const fgCount = s.props.filter((p) => p.fgOccluder).length;
  if (fgCount < SCENE_TOKENS.dressing.fgOccluderCount) {
    errors.push(`fgOccluder props=${fgCount} < ${SCENE_TOKENS.dressing.fgOccluderCount}`);
  }

  // Check interior doors & windows against real-world reference ±25% sanity and door/window tokens
  for (const op of s.shell.openings) {
    if (op.kind === 'door') {
      const wErr = (Math.abs(op.widthM - SCENE_TOKENS.realDims.doorWidth) / SCENE_TOKENS.realDims.doorWidth) * 100;
      const hErr = (Math.abs(op.heightM - SCENE_TOKENS.realDims.doorHeight) / SCENE_TOKENS.realDims.doorHeight) * 100;
      if (wErr > 35 || hErr > 12) {
        errors.push(`Door "${op.id}" dims ${op.widthM}×${op.heightM}m out of real range`);
      }
    } else if (op.kind === 'window') {
      const hErr = (Math.abs(op.heightM - SCENE_TOKENS.realDims.windowHeight) / SCENE_TOKENS.realDims.windowHeight) * 100;
      if (hErr > 35) {
        errors.push(`Window "${op.id}" height ${op.heightM}m out of real range`);
      }
    }
  }

  return {
    sceneId: s.id,
    valid: errors.length === 0,
    errors,
    dimErrorsPct,
  };
}
