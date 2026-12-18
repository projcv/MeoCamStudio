/**
 * B1 Spec 3/6 — alley_fog (Ngõ nhỏ sương đêm)
 * Target real dims: width 2.4–3.0 (2.7m), length >= 14 (15.0m), gently curved
 * Required: varying-height walls/fences on both sides, village gate, lantern posts, overhanging eaves, distant houses.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';

export const ALLEY_FOG_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'alley_fog',
  label: 'Ngõ nhỏ sương đêm',
  kind: 'alley',
  defaultTime: 'night',
  dimsReal: { w: 2.7, h: 4.0, peakH: 4.5, d: 15.0 },
  shell: {
    walls: [
      { id: 'alley_wall_west', side: 'west', lengthM: 15.0, heightM: 2.5, thicknessM: 0.24, material: 'brick_patched', wainscot: false, skirting: true, cornice: false, heightVariationM: 0.9 },
      { id: 'alley_wall_east', side: 'east', lengthM: 15.0, heightM: 2.8, thicknessM: 0.24, material: 'plaster_aged', wainscot: false, skirting: true, cornice: false, heightVariationM: 1.1 },
    ],
    openings: [
      { id: 'alley_side_gate_west', kind: 'door', wallId: 'alley_wall_west', offsetM: -1.8, widthM: 1.0, heightM: 2.0, sillM: 0, barsCount: 0, hasShutters: false, leadsTo: 'courtyard', doorSwingSide: 'outward' },
    ],
    roof: {
      style: 'eaves_overhang',
      eaveHeightM: 2.7,
      peakHeightM: 4.5,
      bayCount: 5,
      hasColumns: true,
      tileColorHex: '#6c362a',
      timberColorHex: '#462c1e',
    },
  },
  floor: {
    material: 'dirt_lane',
    baseHex: '#665445',
    gridSizeM: 0.90,
  },
  zones: [
    { id: 'alley_lane', kind: 'walkway', minX: -1.0, maxX: 1.0, minZ: -6.8, maxZ: 6.8 },
    { id: 'alley_gate_focal', kind: 'focal', minX: -1.1, maxX: 1.1, minZ: -4.5, maxZ: -2.0 },
  ],
  props: [
    { id: 'village_gate_arch', kind: 'village_gate', category: 'furniture', sizeM: [2.5, 3.2, 0.55], anchor: 'floor_free', posM: [0.15, 0, -4.6], yawDeg: 6, mustHave: true },
    { id: 'lantern_post_main', kind: 'lantern_post', category: 'furniture', sizeM: [0.35, 2.8, 0.35], anchor: 'wall_west', posM: [-1.12, 0, -1.6], yawDeg: 10, mustHave: true },
    { id: 'lantern_post_far', kind: 'lantern_post', category: 'furniture', sizeM: [0.35, 2.8, 0.35], anchor: 'wall_east', posM: [1.14, 0, -5.8], yawDeg: -165, mustHave: true },
    { id: 'wooden_crate_alley', kind: 'wooden_crate', category: 'furniture', sizeM: [0.55, 0.45, 0.48], anchor: 'wall_east', posM: [1.02, 0, 1.05], yawDeg: -8, mustHave: true },
    { id: 'bamboo_fence_sec', kind: 'bamboo_fence', category: 'furniture', sizeM: [0.16, 1.45, 2.4], anchor: 'wall_west', posM: [-1.20, 0, 2.2], yawDeg: 0, mustHave: false },
    { id: 'fg_eave_left', kind: 'eave_beam', category: 'hanging', sizeM: [0.45, 0.32, 0.45], anchor: 'fg_frame_left', posM: [-1.22, 2.45, 4.9], yawDeg: 0, mustHave: false, fgOccluder: true },
    { id: 'fg_branch_right', kind: 'tree_branch', category: 'plant', sizeM: [0.65, 0.48, 0.45], anchor: 'fg_frame_right', posM: [1.18, 2.40, 4.7], yawDeg: 0, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'moon_alley', kind: 'moon_rim', posM: [6.0, 9.5, -5.0], dir: [-0.45, -0.75, 0.48], castShadow: true },
    { id: 'lantern_warm', kind: 'practical_lamp', posM: [-0.82, 2.45, -1.6], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa ngõ', pos: [0.0, 0.6], yaw: 0, radiusClear: 0.60 },
    { id: 'partner', label: 'Người đối diện', pos: [0.52, -0.8], yaw: -160, radiusClear: 0.60 },
    { id: 'lantern_post', label: 'Dưới cột đèn', pos: [-0.35, -1.5], yaw: 35, radiusClear: 0.60 },
    { id: 'alley_far', label: 'Cổng ngõ xa', pos: [0.15, -3.4], yaw: 0, radiusClear: 0.60 },
  ],
  camVolume: [
    { id: 'alley_main_vol', minX: -0.95, maxX: 0.95, minY: 0.55, maxY: 3.1, minZ: -6.5, maxZ: 6.5 },
  ],
  exterior: {
    groundHex: '#4f5a42',
    foliageHex: '#2f4931',
    villageRoofHex: '#6c392d',
    hillNearHex: '#2c394d',
    hillFarHex: '#1f293d',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: false,
    alleyCurvatureM: 0.55,
  },
  fog: { enabled: true, densityMultiplier: 1.45 },
  seedRules: {
    defaultSeed: 203,
    clutterCountRange: [5, 8],
    clutterPool: [
      { kind: 'clay_jar', category: 'floorClutter', sizeM: [0.42, 0.55, 0.42], anchor: 'wall_west' },
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.36, 0.30, 0.36], anchor: 'wall_east' },
      { kind: 'wooden_stool', category: 'floorClutter', sizeM: [0.34, 0.42, 0.34], anchor: 'wall_west' },
      { kind: 'potted_fern', category: 'plant', sizeM: [0.38, 0.58, 0.38], anchor: 'wall_east' },
    ],
    dustMoteCount: 40,
  },
  archFeatures: [
    'stepped_patched_brick_alley_walls',
    'gently_curved_alley_perspective',
    'tiled_village_gate_archway',
    'overhanging_clay_tile_eaves',
    'timber_lantern_posts_and_distant_houses',
  ],
});
