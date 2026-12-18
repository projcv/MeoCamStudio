/**
 * B1 Spec 1/6 — old_study (Phòng đọc Ông Giáo)
 * Target real dims: 4.5 × 3.0 (peak 3.4) × 3.8 m
 * Required: 1 main door + 2 barred windows, wooden columns/rafters, writing desk,
 * bookshelf, wooden platform/phan, oil lamp, inkstone & brush.
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';

const { wallThicknessInterior, doorMain, windowStd, desk, bedOrPlatform } = SCENE_TOKENS.realDims;

export const OLD_STUDY_SPEC: SceneSpecV3 = SceneSpecV3Schema.parse({
  id: 'old_study',
  label: 'Phòng đọc Ông Giáo',
  kind: 'interior',
  defaultTime: 'dusk',
  dimsReal: { w: 4.5, h: 3.0, peakH: 3.4, d: 3.8 },
  shell: {
    walls: [
      { id: 'wall_north', side: 'north', lengthM: 4.5, heightM: 3.0, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_west', side: 'west', lengthM: 3.8, heightM: 3.0, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_east', side: 'east', lengthM: 3.8, heightM: 3.0, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true },
      { id: 'wall_south', side: 'south', lengthM: 4.5, heightM: 3.0, thicknessM: wallThicknessInterior, material: 'plaster_aged', wainscot: true, skirting: true, cornice: true, isFrontFourthWall: true },
    ],
    openings: [
      {
        id: 'win_west_main',
        kind: 'window',
        wallId: 'wall_west',
        offsetM: -0.35,
        widthM: windowStd.w,
        heightM: windowStd.h,
        sillM: windowStd.sill,
        barsCount: 4,
        hasShutters: true,
        leadsTo: 'exterior',
      },
      {
        id: 'win_north_garden',
        kind: 'window',
        wallId: 'wall_north',
        offsetM: 1.05,
        widthM: windowStd.w,
        heightM: windowStd.h,
        sillM: windowStd.sill,
        barsCount: 4,
        hasShutters: true,
        leadsTo: 'exterior',
      },
      {
        id: 'door_east_hall',
        kind: 'door',
        wallId: 'wall_east',
        offsetM: 0.75,
        widthM: doorMain.w,
        heightM: doorMain.h,
        sillM: 0,
        barsCount: 0,
        hasShutters: false,
        leadsTo: 'portal_room',
        doorSwingSide: 'outward',
      },
    ],
    roof: {
      style: 'pitched_timber',
      eaveHeightM: 3.0,
      peakHeightM: 3.4,
      bayCount: 3,
      hasColumns: true,
      tileColorHex: '#733829',
      timberColorHex: '#4f3222',
    },
  },
  floor: {
    material: 'wood_plank_015',
    baseHex: '#846144',
    gridSizeM: 0.15,
    rug: { posXZ: [0.0, 0.2], sizeWM: 2.1, sizeDM: 1.5, colorHex: '#924436' },
  },
  zones: [
    { id: 'walkway_main', kind: 'walkway', minX: -1.6, maxX: 1.9, minZ: -0.6, maxZ: 1.4 },
    { id: 'focal_desk', kind: 'focal', minX: -0.7, maxX: 0.7, minZ: -1.6, maxZ: -0.7 },
  ],
  props: [
    { id: 'writing_desk', kind: 'desk_wood', category: 'furniture', sizeM: [desk.w, desk.h, desk.d], anchor: 'wall_north', posM: [-0.25, 0, -1.35], yawDeg: 0, mustHave: true },
    { id: 'scholar_chair', kind: 'chair_wood', category: 'furniture', sizeM: [0.46, 0.88, 0.46], anchor: 'floor_free', posM: [-0.25, 0, -0.78], yawDeg: 180, mustHave: true },
    { id: 'bookshelf_tall', kind: 'bookshelf_tall', category: 'furniture', sizeM: [1.05, 1.95, 0.36], anchor: 'wall_north', posM: [-1.55, 0, -1.68], yawDeg: 0, mustHave: true },
    { id: 'wooden_phan', kind: 'wooden_phan', category: 'furniture', sizeM: [bedOrPlatform.d, bedOrPlatform.h, bedOrPlatform.w], anchor: 'wall_east', posM: [1.58, 0, -0.82], yawDeg: 0, mustHave: true },
    { id: 'oil_lamp', kind: 'oil_lamp', category: 'tabletop', sizeM: [0.16, 0.28, 0.16], anchor: 'tabletop', posM: [0.18, desk.h, -1.32], yawDeg: 0, mustHave: true, parentPropId: 'writing_desk' },
    { id: 'inkstone_brush', kind: 'inkstone_brush', category: 'tabletop', sizeM: [0.22, 0.14, 0.16], anchor: 'tabletop', posM: [-0.42, desk.h, -1.26], yawDeg: 12, mustHave: true, parentPropId: 'writing_desk' },
    { id: 'tea_set', kind: 'tea_set', category: 'tabletop', sizeM: [0.28, 0.14, 0.22], anchor: 'tabletop', posM: [-0.08, desk.h, -1.42], yawDeg: -15, mustHave: false, parentPropId: 'writing_desk' },
    { id: 'calligraphy_scroll', kind: 'wall_scroll', category: 'wallHang', sizeM: [0.58, 1.15, 0.04], anchor: 'wall_north', posM: [-0.25, 1.85, -1.86], yawDeg: 0, mustHave: false },
    { id: 'fg_curtain_left', kind: 'curtain_drape', category: 'textile', sizeM: [0.26, 2.35, 0.22], anchor: 'fg_frame_left', posM: [-2.06, 0, 1.56], yawDeg: 18, mustHave: false, fgOccluder: true },
    { id: 'fg_pillar_right', kind: 'door_frame_edge', category: 'furniture', sizeM: [0.22, 2.85, 0.22], anchor: 'fg_frame_right', posM: [2.06, 0, 1.58], yawDeg: 0, mustHave: false, fgOccluder: true },
  ],
  lights: [
    { id: 'sun_west', kind: 'sun_window', posM: [-4.5, 2.8, -0.35], dir: [0.85, -0.52, 0.12], openingId: 'win_west_main', castShadow: true },
    { id: 'lamp_desk', kind: 'practical_lamp', posM: [0.18, 1.08, -1.32], dir: [0, -1, 0], castShadow: false },
  ],
  stageMarks: [
    { id: 'center', label: 'Giữa phòng', pos: [-0.05, 0.35], yaw: 0, radiusClear: 0.60 },
    { id: 'desk_front', label: 'Trước bàn viết', pos: [-0.25, -0.15], yaw: 180, radiusClear: 0.60 },
    { id: 'partner', label: 'Khách đối diện', pos: [0.90, 0.45], yaw: -65, radiusClear: 0.60 },
    { id: 'window_side', label: 'Bên cửa sổ', pos: [-1.42, -0.10], yaw: 85, radiusClear: 0.60 },
    { id: 'door_way', label: 'Lối cửa chính', pos: [1.32, 0.80], yaw: -90, radiusClear: 0.60 },
  ],
  camVolume: [
    { id: 'study_main_vol', minX: -1.88, maxX: 1.88, minY: 0.50, maxY: 2.65, minZ: -1.48, maxZ: 1.52 },
  ],
  exterior: {
    groundHex: '#637648',
    foliageHex: '#3f5f37',
    villageRoofHex: '#7d3f2e',
    hillNearHex: '#506454',
    hillFarHex: '#6d7c86',
    hasDistantVillage: true,
    hasBambooGrove: true,
    hasCrowdSilhouettes: false,
    alleyCurvatureM: 0,
  },
  fog: { enabled: true, densityMultiplier: 0.9 },
  seedRules: {
    defaultSeed: 245,
    clutterCountRange: [4, 7],
    clutterPool: [
      { kind: 'book_stack', category: 'floorClutter', sizeM: [0.28, 0.24, 0.24], anchor: 'wall_west' },
      { kind: 'ceramic_vase', category: 'floorClutter', sizeM: [0.26, 0.44, 0.26], anchor: 'wall_north' },
      { kind: 'bamboo_basket', category: 'floorClutter', sizeM: [0.34, 0.30, 0.34], anchor: 'wall_west' },
      { kind: 'wooden_stool', category: 'floorClutter', sizeM: [0.34, 0.42, 0.34], anchor: 'wall_east' },
      { kind: 'potted_fern', category: 'plant', sizeM: [0.34, 0.52, 0.34], anchor: 'wall_west' },
    ],
    dustMoteCount: 34,
  },
  archFeatures: [
    'timber_columns_bay_grid',
    'pitched_rafter_purlin_roof',
    'wainscot_plaster_two_tone_wall',
    'barred_shuttered_windows_2x',
    'paneled_door_with_portal_room',
  ],
});
