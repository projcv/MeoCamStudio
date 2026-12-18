/**
 * B1 — SCENE SPEC V3 (Zod Schema)
 * Metric-exact architecture, real wall openings, stage marks with yaw & clear radius,
 * valid camera volumes (camVolume), exterior parallax layers, and deterministic seed rules.
 */

import { z } from 'zod';
import { CANONICAL_SCENE_IDS } from './scene.tokens';

export const SceneKindSchema = z.enum(['interior', 'alley', 'yard', 'market']);
export type SceneKind = z.infer<typeof SceneKindSchema>;

export const WallSideSchema = z.enum(['north', 'south', 'east', 'west']);
export type WallSide = z.infer<typeof WallSideSchema>;

export const MaterialKindV3Schema = z.enum([
  'plaster_aged',
  'wood_plank_015',
  'terracotta_tile_030',
  'wood_wainscot',
  'brick_patched',
  'roof_tile_clay',
  'dirt_lane',
]);
export type MaterialKindV3 = z.infer<typeof MaterialKindV3Schema>;

export const WallSpecSchema = z.object({
  id: z.string().min(1),
  side: WallSideSchema,
  lengthM: z.number().positive(),
  heightM: z.number().positive(),
  thicknessM: z.number().min(0.10).max(0.50),
  material: MaterialKindV3Schema,
  wainscot: z.boolean().default(true),
  skirting: z.boolean().default(true),
  cornice: z.boolean().default(true),
  /** If true, wall is on the default camera front side (+Z) and auto-hidden from outside */
  isFrontFourthWall: z.boolean().default(false),
  /** Optional curved/stepped height profile for exterior alley walls */
  heightVariationM: z.number().min(0).max(2.0).default(0),
});
export type WallSpec = z.infer<typeof WallSpecSchema>;

export const OpeningSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['door', 'window', 'archway']),
  wallId: z.string().min(1),
  /** Offset along wall center in meters */
  offsetM: z.number(),
  widthM: z.number().positive(),
  heightM: z.number().positive(),
  sillM: z.number().min(0),
  barsCount: z.number().int().min(0).max(8).default(0),
  hasShutters: z.boolean().default(false),
  /** What lies behind the opening: exterior backdrop or an adjacent interior portalRoom */
  leadsTo: z.enum(['exterior', 'portal_room', 'courtyard']),
  doorSwingSide: z.enum(['inward', 'outward', 'none']).default('inward'),
});
export type OpeningSpec = z.infer<typeof OpeningSpecSchema>;

export const RoofSpecSchema = z.object({
  style: z.enum(['pitched_timber', 'flat_beam_corridor', 'eaves_overhang', 'open_sky']),
  eaveHeightM: z.number().positive(),
  peakHeightM: z.number().positive(),
  bayCount: z.number().int().min(1).max(8),
  hasColumns: z.boolean().default(true),
  tileColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#7c3b2c'),
  timberColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#4f3222'),
});
export type RoofSpec = z.infer<typeof RoofSpecSchema>;

export const FloorSpecSchema = z.object({
  material: MaterialKindV3Schema,
  baseHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  gridSizeM: z.number().positive(),
  rug: z
    .object({
      posXZ: z.tuple([z.number(), z.number()]),
      sizeWM: z.number().positive(),
      sizeDM: z.number().positive(),
      colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    })
    .optional(),
});
export type FloorSpec = z.infer<typeof FloorSpecSchema>;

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

export const PropAnchorKindSchema = z.enum([
  'wall_north',
  'wall_south',
  'wall_east',
  'wall_west',
  'floor_free',
  'tabletop',
  'ceiling_hang',
  'fg_frame_left',
  'fg_frame_right',
]);
export type PropAnchorKind = z.infer<typeof PropAnchorKindSchema>;

export const PropSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  category: PropCategorySchema,
  sizeM: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  anchor: PropAnchorKindSchema,
  /** Preferred world [x, y, z] in meters (tabletop uses parent prop surface Y) */
  posM: z.tuple([z.number(), z.number(), z.number()]),
  yawDeg: z.number().default(0),
  mustHave: z.boolean().default(false),
  fgOccluder: z.boolean().default(false),
  parentPropId: z.string().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
export type PropSpec = z.infer<typeof PropSpecSchema>;

export const ZoneSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['walkway', 'focal', 'acting', 'exterior_vista']),
  minX: z.number(),
  maxX: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
});
export type ZoneSpec = z.infer<typeof ZoneSpecSchema>;

export const StageMarkSpecSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** [x, z] in real meters */
  pos: z.tuple([z.number(), z.number()]),
  /** Facing yaw in degrees (0 = facing +Z) */
  yaw: z.number().min(-180).max(360),
  /** Clear radius around mark in meters (>= 0.60m) */
  radiusClear: z.number().min(0.55).max(2.0),
});
export type StageMarkSpec = z.infer<typeof StageMarkSpecSchema>;

export const CamVolumeBoxSchema = z.object({
  id: z.string().min(1),
  minX: z.number(),
  maxX: z.number(),
  minY: z.number().min(0.35),
  maxY: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
});
export type CamVolumeBox = z.infer<typeof CamVolumeBoxSchema>;

export const SceneLightSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['sun_window', 'practical_lamp', 'moon_rim', 'lantern_hang']),
  posM: z.tuple([z.number(), z.number(), z.number()]),
  /** Target or direction vector */
  dir: z.tuple([z.number(), z.number(), z.number()]),
  openingId: z.string().optional(),
  castShadow: z.boolean().default(false),
});
export type SceneLightSpec = z.infer<typeof SceneLightSpecSchema>;

export const ExteriorSpecSchema = z.object({
  groundHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  foliageHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  villageRoofHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hillNearHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hillFarHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hasDistantVillage: z.boolean().default(true),
  hasBambooGrove: z.boolean().default(true),
  hasCrowdSilhouettes: z.boolean().default(false),
  alleyCurvatureM: z.number().default(0),
});
export type ExteriorSpec = z.infer<typeof ExteriorSpecSchema>;

export const SeedRulesSpecSchema = z.object({
  defaultSeed: z.number().int(),
  clutterCountRange: z.tuple([z.number().int().min(2), z.number().int().max(24)]),
  clutterPool: z.array(
    z.object({
      kind: z.string().min(1),
      category: PropCategorySchema,
      sizeM: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
      anchor: PropAnchorKindSchema,
    })
  ),
  dustMoteCount: z.number().int().min(0).max(42),
});
export type SeedRulesSpec = z.infer<typeof SeedRulesSpecSchema>;

export const SceneSpecV3Schema = z.object({
  id: z.enum(CANONICAL_SCENE_IDS),
  label: z.string().min(1),
  kind: SceneKindSchema,
  defaultTime: z.enum(['day', 'dusk', 'night']),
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
  zones: z.array(ZoneSpecSchema).min(1),
  props: z.array(PropSpecSchema).min(4),
  lights: z.array(SceneLightSpecSchema).min(1),
  stageMarks: z.array(StageMarkSpecSchema).min(3),
  camVolume: z.array(CamVolumeBoxSchema).min(1),
  exterior: ExteriorSpecSchema,
  fog: z.object({
    enabled: z.boolean().default(true),
    densityMultiplier: z.number().min(0.4).max(2.2).default(1.0),
  }),
  seedRules: SeedRulesSpecSchema,
  /** Expected architectural details for B4 verification (>= 5 per scene) */
  archFeatures: z.array(z.string().min(1)).min(5),
});

export type SceneSpecV3 = z.infer<typeof SceneSpecV3Schema>;
