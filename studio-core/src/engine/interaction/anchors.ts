import { AssetSidecarSchema, type AssetSidecar } from '../../schemas/v2';

/**
 * Certified CC0-1.0 Asset Sidecar Catalog (Section 6.1 & 8):
 * Real-world meter dimensions, readability_scale in [1.0, 1.25], and interaction anchors.
 */
export const ASSET_SIDECARS: readonly AssetSidecar[] = [
  AssetSidecarSchema.parse({
    id: 'oil_lamp',
    label: 'Đèn dầu thủy tinh',
    category: 'prop',
    real_size_m: [0.14, 0.26, 0.14],
    readability_scale: 1.2,
    tags: ['light_source', 'carryable', 'storytelling'],
    anchors: {
      grip_r: { pos: [-0.09, 0.11, 0.0], rot: [0, 0, 0], hand_pose: 'grip_handle' },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
      light_point: { pos: [0, 0.19, 0], rot: [0, 0, 0] },
    },
    interact: ['pick_up', 'put_down', 'hold', 'carry'],
    budget: { tris: 1200 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/oil_lamp',
  }),
  AssetSidecarSchema.parse({
    id: 'letter',
    label: 'Bức thư giấy dó',
    category: 'prop',
    real_size_m: [0.22, 0.16, 0.015],
    readability_scale: 1.22,
    tags: ['carryable', 'readable', 'storytelling'],
    anchors: {
      grip_r: { pos: [0, 0, 0.01], rot: [-0.25, 0.2, 0], hand_pose: 'grip_small' },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['pick_up', 'put_down', 'hold', 'read', 'hand_over'],
    budget: { tris: 420 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/letter',
  }),
  AssetSidecarSchema.parse({
    id: 'bamboo_pipe',
    label: 'Điếu cày tre',
    category: 'prop',
    real_size_m: [0.1, 0.56, 0.1],
    readability_scale: 1.15,
    tags: ['carryable', 'storytelling'],
    anchors: {
      grip_r: { pos: [0, 0.24, 0], rot: [0.45, 0, 0], hand_pose: 'grip_handle' },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['pick_up', 'put_down', 'hold', 'carry'],
    budget: { tris: 760 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/bamboo_pipe',
  }),
  AssetSidecarSchema.parse({
    id: 'tea_cup',
    label: 'Chén trà men ngọc',
    category: 'prop',
    real_size_m: [0.1, 0.1, 0.1],
    readability_scale: 1.25,
    tags: ['carryable', 'drinkable', 'storytelling'],
    anchors: {
      grip_r: { pos: [0, 0.04, 0], rot: [0, 0, 0], hand_pose: 'grip_small' },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['pick_up', 'put_down', 'hold', 'drink'],
    budget: { tris: 680 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/tea_cup',
  }),
  AssetSidecarSchema.parse({
    id: 'wooden_door',
    label: 'Cánh cửa gỗ xưa',
    category: 'architecture',
    real_size_m: [0.9, 2.0, 0.14],
    readability_scale: 1.0,
    tags: ['door', 'storytelling'],
    anchors: {
      door_handle: { pos: [0.34, 1.0, 0.1], rot: [0, 0, 0], hand_pose: 'grip_handle' },
      door_swing: { pos: [-0.45, 0, 0], rot: [0, 0, 0] },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['open_door'],
    budget: { tris: 920 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/wooden_door',
  }),
  AssetSidecarSchema.parse({
    id: 'desk_wood',
    label: 'Bàn gỗ Ông Giáo',
    category: 'furniture',
    real_size_m: [1.35, 0.75, 0.72],
    readability_scale: 1.0,
    tags: ['table', 'focal', 'storytelling'],
    anchors: {
      table_top_center: { pos: [0, 0.75, 0], rot: [0, 0, 0] },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['put_down'],
    budget: { tris: 1400 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/desk_wood',
  }),
  AssetSidecarSchema.parse({
    id: 'chair_wood',
    label: 'Ghế tựa gỗ xưa',
    category: 'furniture',
    real_size_m: [0.48, 0.88, 0.48],
    readability_scale: 1.0,
    tags: ['seat', 'storytelling'],
    anchors: {
      chair_seat: { pos: [0, 0.45, 0], rot: [0, 0, 0] },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: ['sit'],
    budget: { tris: 1100 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/chair_wood',
  }),
  AssetSidecarSchema.parse({
    id: 'bookshelf_tall',
    label: 'Tủ sách gỗ cao',
    category: 'furniture',
    real_size_m: [1.15, 2.0, 0.36],
    readability_scale: 1.0,
    tags: ['storage', 'storytelling'],
    anchors: {
      shelf_slot_1: { pos: [0, 0.9, 0.05], rot: [0, 0, 0] },
      place_bottom: { pos: [0, 0, 0], rot: [0, 0, 0] },
    },
    interact: [],
    budget: { tris: 1850 },
    license: 'CC0-1.0',
    source_url: 'https://meocam.local/cc0/storytelling/bookshelf_tall',
  }),
];

export function getAssetSidecar(id: string): AssetSidecar | null {
  return ASSET_SIDECARS.find((a) => a.id === id) ?? null;
}
