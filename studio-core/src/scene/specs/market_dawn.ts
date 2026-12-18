/**
 * B1 Spec 5/6 — market_dawn (Góc chợ quê buổi sớm)
 * Target real dims: market lane >= 12 m (5.0 × 4.2 × 13.0 m)
 * Required: stalls, cloth awnings, baskets, bamboo poles, background crowd silhouettes, dawn mist.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';

export const MARKET_DAWN_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'market_dawn',
  label: 'Góc chợ quê buổi sớm',
  kind: 'market',
  defaultTime: 'day',
  dimsReal: { w: 5.0, h: 4.2, peakH: 4.5, d: 13.0 },
  shell: {
    walls: [
      { id: 'market_shophouse_west', side: 'west', lengthM: 13.0, heightM: 3.4, thicknessM: 0.24, material: 'plaster_aged', wainscot: false, skirting: true, cornice: true, heightVariationM: 0.6 },
      { id: 'market_shophouse_east', side: 'east', lengthM: 13.0, heightM: 3.2, thicknessM: 0.24, material: 'brick_patched', wainscot: false, skirting: true, cornice: true, heightVariationM: 0.7 },
    ],
    openings: [],
    roof: {
      style: 'eaves_overhang',
      eaveHeightM: 3.2,
      peakHeightM: 4.5,
      bayCount: 4,
      hasColumns: true,
      tileColorHex: '#823f2f',
      timberColorHex: '#5a3b27',
    },
  },
  floor: {
    material: 'dirt_lane',
    baseHex: '#7d6954',
    gridSizeM: 0.90,
  },
  zones: [
    { id: 'market_aisle', kind: 'walkway', minX: -1.1, maxX: 1.1, minZ: -5.8, maxZ: 5.8 },
    { id: 'market_focal', kind: 'focal', minX: -2.2, maxX: 2.2, minZ: -3.2, maxZ: -0.6 },
  ],
  props: [
    { id: 'stall_west_1', kind: 'market_stall', category: 'furniture', sizeM: [1.05, 2.35, 2.25], anchor: 'wall_west', posM: [-1.85, 0, -1.8], yawDeg: 0, mustHave: true },
    { id: 'stall_east_1', kind: 'market_stall', category: 'furniture', sizeM: [1.05, 2.35, 2.25], anchor: 'wall_east', posM: [1.85, 0, -2.3], yawDeg: 180, mustHave: true },
    { id: 'stall_west_2', kind: 'market_stall', category: 'furniture', sizeM: [1.05, 2.35, 2.15], anchor: 'wall_west', posM: [-1.85, 0, 1.5], yawDeg: 0, mustHave: true },
    { id: 'bamboo_drying_pole', kind: 'bamboo_pole_overhead', category: 'hanging', sizeM: [4.6, 0.14, 0.14], anchor: 'ceiling_hang', posM: [0, 2.75, -0.5], yawDeg: 0, mustHave: true },
    { id: 'cloth_awning_overhead', kind: 'cloth_awning', category: 'textile', sizeM: [4.2, 0.08, 1.8], anchor: 'ceiling_hang', posM: [0, 2.92, -3.6], yawDeg: 0, mustHave: true },
    { id: 'basket_display_1', kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.46, 0.34, 0.46], anchor: 'wall_west', posM: [-1.25, 0, -0.35], yawDeg: 15, mustHave: true },
    { id: 'basket_display_2', kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.46, 0.34, 0.46], anchor: 'wall_east', posM: [1.52, 0, -0.85], yawDeg: -20, mustHave: false },
    { id: 'fg_pole_left', kind: 'awning_pole', category: 'furniture', sizeM: [0.14, 2.85, 0.14], anchor: 'fg_frame_left', posM: [-1.95, 0, 4.4], yawDeg: 0, mustHave: false, fgOccluder: true },
    { id: 'fg_basket_right', kind: 'bamboo_cluster', category: 'plant', sizeM: [0.48, 2.6, 0.48], anchor: 'fg_frame_right', posM: [2.05, 0, 4.2], yawDeg: 0, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'dawn_sun', kind: 'sun_window', posM: [9.0, 7.5, -6.0], dir: [-0.62, -0.68, 0.38], castShadow: true },
    { id: 'stall_lamp', kind: 'practical_lamp', posM: [-1.25, 2.15, -1.8], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa lối chợ', pos: [0.0, 0.45], yaw: 0, radiusClear: 0.65 },
    { id: 'partner', label: 'Người mua hàng', pos: [0.75, -0.35], yaw: -120, radiusClear: 0.65 },
    { id: 'stall_front', label: 'Trước sạp hàng', pos: [-0.65, -1.65], yaw: 70, radiusClear: 0.65 },
    { id: 'road_entry', label: 'Đầu lối chợ', pos: [0.15, -3.45], yaw: 0, radiusClear: 0.65 },
  ],
  camVolume: [
    { id: 'market_main_vol', minX: -1.15, maxX: 1.15, minY: 0.55, maxY: 3.3, minZ: -5.4, maxZ: 5.5 },
  ],
  exterior: {
    groundHex: '#6c794e',
    foliageHex: '#436339',
    villageRoofHex: '#844230',
    hillNearHex: '#637568',
    hillFarHex: '#82939c',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: true,
    alleyCurvatureM: 0.25,
  },
  fog: { enabled: true, densityMultiplier: 1.15 },
  seedRules: {
    defaultSeed: 205,
    clutterCountRange: [6, 10],
    clutterPool: [
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.44, 0.32, 0.44], anchor: 'wall_west' },
      { kind: 'wooden_crate', category: 'floorClutter', sizeM: [0.50, 0.42, 0.46], anchor: 'wall_east' },
      { kind: 'clay_jar', category: 'floorClutter', sizeM: [0.40, 0.52, 0.40], anchor: 'wall_west' },
      { kind: 'wooden_stool', category: 'floorClutter', sizeM: [0.34, 0.42, 0.34], anchor: 'wall_east' },
    ],
    dustMoteCount: 30,
  },
  archFeatures: [
    'timber_market_stalls_with_counters',
    'overhead_cloth_awnings',
    'hanging_bamboo_drying_poles',
    'woven_baskets_and_produce_crates',
    'background_market_crowd_silhouettes_and_mist',
  ],
});
