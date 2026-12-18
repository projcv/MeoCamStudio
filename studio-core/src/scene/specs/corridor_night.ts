/**
 * B1 Spec 2/6 — corridor_night (Hành lang đêm đèn dầu)
 * Target real dims: 1.6 × 2.8 × 9.0 m
 * Required: 3 side doors, 1 open far archway to courtyard, 0.3m tile grid, hanging oil lamps.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';

const { wallThicknessInterior, doorMain } = SCENE_TOKENS.realDims;

export const CORRIDOR_NIGHT_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'corridor_night',
  label: 'Hành lang đêm đèn dầu',
  kind: 'interior',
  defaultTime: 'night',
  dimsReal: { w: 1.6, h: 2.8, peakH: 2.8, d: 9.0 },
  shell: {
    walls: [
      { id: 'wall_north', side: 'north', lengthM: 1.6, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_west', side: 'west', lengthM: 9.0, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_east', side: 'east', lengthM: 9.0, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_south', side: 'south', lengthM: 1.6, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true, isFrontFourthWall: true },
    ],
    openings: [
      { id: 'door_west_1', kind: 'door', wallId: 'wall_west', offsetM: -2.4, widthM: doorMain.w, heightM: doorMain.h, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'portal_room', doorSwingSide: 'outward' },
      { id: 'door_west_2', kind: 'door', wallId: 'wall_west', offsetM: 0.6, widthM: doorMain.w, heightM: doorMain.h, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'portal_room', doorSwingSide: 'outward' },
      { id: 'door_east_1', kind: 'door', wallId: 'wall_east', offsetM: -1.1, widthM: doorMain.w, heightM: doorMain.h, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'portal_room', doorSwingSide: 'outward' },
      { id: 'arch_north_yard', kind: 'archway', wallId: 'wall_north', offsetM: 0.0, widthM: 1.15, heightM: 2.25, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'courtyard', doorSwingSide: 'none' },
    ],
    roof: {
      style: 'flat_beam_corridor',
      eaveHeightM: 2.8,
      peakHeightM: 2.8,
      bayCount: 5,
      hasColumns: true,
      tileColorHex: '#5c3329',
      timberColorHex: '#432a1c',
    },
  },
  floor: {
    material: 'terracotta_tile_030',
    baseHex: '#7d4a36',
    gridSizeM: 0.30,
  },
  zones: [
    { id: 'corridor_passage', kind: 'walkway', minX: -0.58, maxX: 0.58, minZ: -4.1, maxZ: 4.1 },
    { id: 'corridor_focal', kind: 'focal', minX: -0.6, maxX: 0.6, minZ: -4.2, maxZ: -2.2 },
  ],
  props: [
    { id: 'hanging_lamp_1', kind: 'hanging_oil_lamp', category: 'hanging', sizeM: [0.24, 0.42, 0.24], anchor: 'ceiling_hang', posM: [0, 2.28, -2.5], yawDeg: 0, mustHave: true },
    { id: 'hanging_lamp_2', kind: 'hanging_oil_lamp', category: 'hanging', sizeM: [0.24, 0.42, 0.24], anchor: 'ceiling_hang', posM: [0, 2.28, 0.2], yawDeg: 0, mustHave: true },
    { id: 'hanging_lamp_3', kind: 'hanging_oil_lamp', category: 'hanging', sizeM: [0.24, 0.42, 0.24], anchor: 'ceiling_hang', posM: [0, 2.28, 2.6], yawDeg: 0, mustHave: true },
    { id: 'console_narrow', kind: 'console_narrow', category: 'furniture', sizeM: [0.28, 0.80, 0.82], anchor: 'wall_east', posM: [0.64, 0, -2.85], yawDeg: -90, mustHave: true },
    { id: 'wall_scroll_east', kind: 'wall_scroll', category: 'wallHang', sizeM: [0.46, 0.92, 0.04], anchor: 'wall_east', posM: [0.77, 1.78, 1.2], yawDeg: -90, mustHave: false },
    { id: 'fg_pillar_left', kind: 'door_frame_edge', category: 'furniture', sizeM: [0.16, 2.75, 0.16], anchor: 'fg_frame_left', posM: [-0.70, 0, 3.85], yawDeg: 0, mustHave: false, fgOccluder: true },
    { id: 'fg_curtain_right', kind: 'curtain_drape', category: 'textile', sizeM: [0.18, 2.35, 0.18], anchor: 'fg_frame_right', posM: [0.69, 0, 3.80], yawDeg: -10, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'moon_courtyard', kind: 'moon_rim', posM: [0, 3.2, -7.2], dir: [0.05, -0.42, 0.91], openingId: 'arch_north_yard', castShadow: true },
    { id: 'lamp_mid_warm', kind: 'lantern_hang', posM: [0, 2.15, 0.2], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa hành lang', pos: [0.0, 0.65], yaw: 0, radiusClear: 0.60 },
    { id: 'door_front', label: 'Trước cửa cuối', pos: [0.0, -2.9], yaw: 0, radiusClear: 0.60 },
    { id: 'partner', label: 'Người đối diện', pos: [0.0, -0.85], yaw: 0, radiusClear: 0.60 },
    { id: 'lamp_niche', label: 'Dưới đèn dầu', pos: [0.0, 2.1], yaw: 180, radiusClear: 0.60 },
  ],
  camVolume: [
    { id: 'corridor_main_vol', minX: -0.44, maxX: 0.44, minY: 0.55, maxY: 2.40, minZ: -3.90, maxZ: 4.10 },
  ],
  exterior: {
    groundHex: '#46543c',
    foliageHex: '#283f28',
    villageRoofHex: '#5a3228',
    hillNearHex: '#263448',
    hillFarHex: '#1c263b',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: false,
    alleyCurvatureM: 0,
  },
  fog: { enabled: true, densityMultiplier: 1.2 },
  seedRules: {
    defaultSeed: 202,
    clutterCountRange: [3, 5],
    clutterPool: [
      { kind: 'ceramic_vase', category: 'floorClutter', sizeM: [0.22, 0.42, 0.22], anchor: 'wall_east' },
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.24, 0.28, 0.24], anchor: 'wall_west' },
      { kind: 'lantern_stand', category: 'floorClutter', sizeM: [0.20, 0.45, 0.20], anchor: 'wall_east' },
    ],
    dustMoteCount: 38,
  },
  archFeatures: [
    'repeating_column_bay_rhythm_5x',
    'exposed_corridor_crossbeams',
    'terracotta_tile_030_grid',
    'three_paneled_side_doors_with_portals',
    'far_open_courtyard_archway',
  ],
});
