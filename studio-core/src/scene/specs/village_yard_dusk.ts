/**
 * B1 Spec 4/6 — village_yard_dusk (Sân làng chiều tà)
 * Target real dims: yard >= 14 × 14 (15 × 4.5 × 15 m) + distant village
 * Required: traditional house facade, brick well, trees, fence, 3 distant hill layers.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';

export const VILLAGE_YARD_DUSK_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'village_yard_dusk',
  label: 'Sân làng chiều tà',
  kind: 'yard',
  defaultTime: 'dusk',
  dimsReal: { w: 15.0, h: 4.5, peakH: 5.0, d: 15.0 },
  shell: {
    walls: [
      { id: 'cottage_facade_north', side: 'north', lengthM: 7.4, heightM: 2.9, thicknessM: 0.22, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
    ],
    openings: [
      { id: 'cottage_door_center', kind: 'door', wallId: 'cottage_facade_north', offsetM: 0.0, widthM: 1.0, heightM: 2.0, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'portal_room', doorSwingSide: 'inward' },
      { id: 'cottage_win_left', kind: 'window', wallId: 'cottage_facade_north', offsetM: -2.0, widthM: 1.0, heightM: 1.15, sillM: 0.92, barsCount: 4, hasShutters: true, leadsTo: 'portal_room' },
      { id: 'cottage_win_right', kind: 'window', wallId: 'cottage_facade_north', offsetM: 2.0, widthM: 1.0, heightM: 1.15, sillM: 0.92, barsCount: 4, hasShutters: true, leadsTo: 'portal_room' },
    ],
    roof: {
      style: 'open_sky',
      eaveHeightM: 2.9,
      peakHeightM: 5.0,
      bayCount: 3,
      hasColumns: true,
      tileColorHex: '#843e2d',
      timberColorHex: '#523424',
    },
  },
  floor: {
    material: 'terracotta_tile_030',
    baseHex: '#945b43',
    gridSizeM: 0.30,
  },
  zones: [
    { id: 'yard_courtyard', kind: 'walkway', minX: -5.2, maxX: 5.2, minZ: -3.2, maxZ: 5.2 },
    { id: 'yard_focal', kind: 'focal', minX: -2.5, maxX: 2.5, minZ: -4.2, maxZ: -1.2 },
  ],
  props: [
    { id: 'brick_well', kind: 'brick_well', category: 'furniture', sizeM: [1.35, 1.05, 1.35], anchor: 'floor_free', posM: [2.85, 0, -1.6], yawDeg: 0, mustHave: true },
    { id: 'bamboo_bench', kind: 'bamboo_bench', category: 'furniture', sizeM: [1.55, 0.48, 0.44], anchor: 'floor_free', posM: [-1.85, 0, -2.15], yawDeg: 18, mustHave: true },
    { id: 'tea_table_yard', kind: 'tea_table', category: 'furniture', sizeM: [0.95, 0.58, 0.58], anchor: 'floor_free', posM: [-0.95, 0, -1.35], yawDeg: 0, mustHave: true },
    { id: 'clay_jar_yard', kind: 'clay_jar', category: 'furniture', sizeM: [0.62, 0.82, 0.62], anchor: 'floor_free', posM: [2.55, 0, -3.5], yawDeg: 0, mustHave: true },
    { id: 'banyan_tree_west', kind: 'village_tree', category: 'plant', sizeM: [2.4, 4.8, 2.4], anchor: 'floor_free', posM: [-5.1, 0, -4.1], yawDeg: 0, mustHave: true },
    { id: 'yard_fence_west', kind: 'bamboo_fence', category: 'furniture', sizeM: [0.18, 1.35, 5.8], anchor: 'floor_free', posM: [-5.8, 0, 1.8], yawDeg: 0, mustHave: true },
    { id: 'yard_fence_east', kind: 'bamboo_fence', category: 'furniture', sizeM: [0.18, 1.35, 5.8], anchor: 'floor_free', posM: [5.8, 0, 1.8], yawDeg: 0, mustHave: false },
    { id: 'tea_set_yard', kind: 'tea_set', category: 'tabletop', sizeM: [0.28, 0.14, 0.22], anchor: 'tabletop', posM: [-0.95, 0.58, -1.35], yawDeg: 0, mustHave: false, parentPropId: 'tea_table_yard' },
    { id: 'fg_branch_left', kind: 'tree_branch', category: 'plant', sizeM: [0.95, 0.65, 0.65], anchor: 'fg_frame_left', posM: [-3.6, 2.65, 3.6], yawDeg: 12, mustHave: false, fgOccluder: true },
    { id: 'fg_bamboo_right', kind: 'bamboo_cluster', category: 'plant', sizeM: [0.52, 3.4, 0.52], anchor: 'fg_frame_right', posM: [3.8, 0, 3.4], yawDeg: -10, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'dusk_sun', kind: 'sun_window', posM: [-14.0, 5.5, 6.0], dir: [0.86, -0.34, -0.37], castShadow: true },
    { id: 'porch_lamp', kind: 'practical_lamp', posM: [0.0, 2.35, -3.55], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa sân gạch', pos: [0.0, 0.4], yaw: 0, radiusClear: 0.65 },
    { id: 'partner', label: 'Đối diện trò chuyện', pos: [1.35, 0.2], yaw: -75, radiusClear: 0.65 },
    { id: 'porch', label: 'Hiên nhà xưa', pos: [-0.45, -2.55], yaw: 0, radiusClear: 0.65 },
    { id: 'well_side', label: 'Bên giếng gạch', pos: [1.75, -1.55], yaw: -35, radiusClear: 0.65 },
  ],
  camVolume: [
    { id: 'yard_main_vol', minX: -5.2, maxX: 5.2, minY: 0.55, maxY: 4.2, minZ: -3.2, maxZ: 6.5 },
  ],
  exterior: {
    groundHex: '#637645',
    foliageHex: '#3c5c34',
    villageRoofHex: '#844130',
    hillNearHex: '#596356',
    hillFarHex: '#736f7d',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: false,
    alleyCurvatureM: 0,
  },
  fog: { enabled: true, densityMultiplier: 0.85 },
  seedRules: {
    defaultSeed: 204,
    clutterCountRange: [5, 8],
    clutterPool: [
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.42, 0.34, 0.42], anchor: 'floor_free' },
      { kind: 'wooden_stool', category: 'floorClutter', sizeM: [0.36, 0.44, 0.36], anchor: 'floor_free' },
      { kind: 'hay_bundle', category: 'floorClutter', sizeM: [0.58, 0.48, 0.58], anchor: 'floor_free' },
      { kind: 'ceramic_vase', category: 'floorClutter', sizeM: [0.30, 0.46, 0.30], anchor: 'floor_free' },
    ],
    dustMoteCount: 32,
  },
  archFeatures: [
    'traditional_three_bay_house_facade',
    'veranda_columns_and_pitched_tiled_roof',
    'brick_village_well_with_curb',
    'woven_bamboo_yard_fences',
    'three_layer_distant_hills_and_village_backdrop',
  ],
});
