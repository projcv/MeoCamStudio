/**
 * B1 Spec 6/6 — old_bedroom (Buồng ngủ nhà xưa)
 * Target real dims: 3.4 × 2.8 (peak 3.1) × 3.2 m
 * Required: wooden bed/phan (1.8×1.2×0.45), chest/trunk, small barred window, oil lamp, mosquito net.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';

const { wallThicknessInterior, doorMain, bedOrPlatform } = SCENE_TOKENS.realDims;

export const OLD_BEDROOM_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'old_bedroom',
  label: 'Buồng ngủ nhà xưa',
  kind: 'interior',
  defaultTime: 'night',
  dimsReal: { w: 3.4, h: 2.8, peakH: 3.1, d: 3.2 },
  shell: {
    walls: [
      { id: 'wall_north', side: 'north', lengthM: 3.4, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_west', side: 'west', lengthM: 3.2, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_east', side: 'east', lengthM: 3.2, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_south', side: 'south', lengthM: 3.4, heightM: 2.8, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true, isFrontFourthWall: true },
    ],
    openings: [
      { id: 'win_east_small', kind: 'window', wallId: 'wall_east', offsetM: -0.25, widthM: 0.92, heightM: 1.12, sillM: 0.95, barsCount: 4, hasShutters: true, leadsTo: 'exterior' },
      { id: 'door_west_hall', kind: 'door', wallId: 'wall_west', offsetM: 0.65, widthM: doorMain.w, heightM: doorMain.h, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'portal_room', doorSwingSide: 'outward' },
    ],
    roof: {
      style: 'pitched_timber',
      eaveHeightM: 2.8,
      peakHeightM: 3.1,
      bayCount: 2,
      hasColumns: true,
      tileColorHex: '#6c3528',
      timberColorHex: '#482d1f',
    },
  },
  floor: {
    material: 'wood_plank_015',
    baseHex: '#6b4c37',
    gridSizeM: 0.15,
    rug: { posXZ: [0.15, 0.2], sizeWM: 1.5, sizeDM: 1.2, colorHex: '#7d3f34' },
  },
  zones: [
    { id: 'bedroom_walkway', kind: 'walkway', minX: -1.35, maxX: 1.35, minZ: -0.2, maxZ: 1.2 },
    { id: 'bedroom_bed_zone', kind: 'focal', minX: -1.5, maxX: 0.4, minZ: -1.45, maxZ: -0.2 },
  ],
  props: [
    { id: 'wooden_bed_canopy', kind: 'bed_with_net', category: 'furniture', sizeM: [bedOrPlatform.w, 1.95, bedOrPlatform.d], anchor: 'wall_north', posM: [-0.62, 0, -0.92], yawDeg: 0, mustHave: true },
    { id: 'wooden_trunk', kind: 'wooden_chest', category: 'furniture', sizeM: [0.76, 0.48, 0.44], anchor: 'wall_east', posM: [1.38, 0, -0.95], yawDeg: -90, mustHave: true },
    { id: 'bedside_stand', kind: 'nightstand', category: 'furniture', sizeM: [0.46, 0.65, 0.42], anchor: 'wall_north', posM: [0.68, 0, -1.30], yawDeg: 0, mustHave: true },
    { id: 'oil_lamp_bed', kind: 'oil_lamp', category: 'tabletop', sizeM: [0.16, 0.28, 0.16], anchor: 'tabletop', posM: [0.68, 0.65, -1.30], yawDeg: 0, mustHave: true, parentPropId: 'bedside_stand' },
    { id: 'bedroom_chair', kind: 'chair_wood', category: 'furniture', sizeM: [0.46, 0.88, 0.46], anchor: 'wall_east', posM: [1.34, 0, 0.45], yawDeg: -105, mustHave: false },
    { id: 'wall_mirror_frame', kind: 'wall_scroll', category: 'wallHang', sizeM: [0.48, 0.72, 0.04], anchor: 'wall_north', posM: [0.72, 1.72, -1.56], yawDeg: 0, mustHave: false },
    { id: 'fg_pillar_left', kind: 'door_frame_edge', category: 'furniture', sizeM: [0.18, 2.7, 0.18], anchor: 'fg_frame_left', posM: [-1.52, 0, 1.32], yawDeg: 0, mustHave: false, fgOccluder: true },
    { id: 'fg_curtain_right', kind: 'curtain_drape', category: 'textile', sizeM: [0.22, 2.35, 0.20], anchor: 'fg_frame_right', posM: [1.50, 0, 1.30], yawDeg: -16, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'moon_east_win', kind: 'moon_rim', posM: [4.2, 2.5, -0.25], dir: [-0.84, -0.52, 0.14], openingId: 'win_east_small', castShadow: true },
    { id: 'lamp_bedside', kind: 'practical_lamp', posM: [0.68, 0.96, -1.30], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa buồng', pos: [0.12, 0.35], yaw: 0, radiusClear: 0.60 },
    { id: 'partner', label: 'Người đối diện', pos: [0.78, 0.45], yaw: -70, radiusClear: 0.60 },
    { id: 'bed_side', label: 'Cạnh giường phản', pos: [-0.25, 0.25], yaw: 20, radiusClear: 0.60 },
    { id: 'window_side', label: 'Bên cửa sổ nhỏ', pos: [0.92, -0.22], yaw: -85, radiusClear: 0.60 },
  ],
  camVolume: [
    { id: 'bedroom_main_vol', minX: -1.32, maxX: 1.32, minY: 0.50, maxY: 2.45, minZ: -1.22, maxZ: 1.22 },
  ],
  exterior: {
    groundHex: '#4f5e42',
    foliageHex: '#2f492d',
    villageRoofHex: '#6c382a',
    hillNearHex: '#2e3b4f',
    hillFarHex: '#1d273b',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: false,
    alleyCurvatureM: 0,
  },
  fog: { enabled: true, densityMultiplier: 1.05 },
  seedRules: {
    defaultSeed: 206,
    clutterCountRange: [3, 6],
    clutterPool: [
      { kind: 'ceramic_vase', category: 'floorClutter', sizeM: [0.24, 0.40, 0.24], anchor: 'wall_east' },
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.32, 0.28, 0.32], anchor: 'wall_west' },
      { kind: 'wooden_stool', category: 'floorClutter', sizeM: [0.32, 0.40, 0.32], anchor: 'wall_south' },
    ],
    dustMoteCount: 30,
  },
  archFeatures: [
    'timber_columns_and_pitched_rafters',
    'canopy_mosquito_net_bed_frame',
    'wainscot_plaster_two_tone_walls',
    'small_barred_shuttered_window',
    'paneled_door_with_portal_room',
  ],
});
