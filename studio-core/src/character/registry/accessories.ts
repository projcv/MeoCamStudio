/**
 * REGISTRY 6.10 — ACCESSORIES (16 anchor-bound accessories, Zero Floating Props)
 */

import type { AccessoryId, HandStyleId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export type AccessoryAnchorSlot =
  | 'head.faceFront'
  | 'head.chin'
  | 'body.neckBase'
  | 'body.shoulder'
  | 'body.back'
  | 'hand.R'
  | 'hand.L';

export interface AccessoryParams {
  readonly anchor: AccessoryAnchorSlot;
  readonly handSlot?: 'L' | 'R';
  readonly preferredHandPose?: HandStyleId;
  readonly isBeard: boolean;
  readonly isGlasses: boolean;
  readonly isScarf: boolean;
  readonly note: string;
}

export interface AccessoryRecord extends RegistryRecordBase<AccessoryId> {
  readonly params: AccessoryParams;
}

const RECORDS: readonly AccessoryRecord[] = [
  {
    id: 'glasses_round',
    label: 'Kính tròn',
    silhouetteHint: 'round_eyeglasses',
    requires: [],
    conflicts: ['glasses_square'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'head.faceFront', isBeard: false, isGlasses: true, isScarf: false, note: 'gọng tròn gắn trước mắt' },
  },
  {
    id: 'glasses_square',
    label: 'Kính vuông',
    silhouetteHint: 'square_eyeglasses',
    requires: [],
    conflicts: ['glasses_round'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'head.faceFront', isBeard: false, isGlasses: true, isScarf: false, note: 'gọng vuông dày gắn trước mắt' },
  },
  {
    id: 'beard_goat',
    label: 'Râu dê',
    silhouetteHint: 'pointed_goatee',
    requires: [],
    conflicts: ['bodyType=child', 'beard_long_white'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'head.chin', isBeard: true, isGlasses: false, isScarf: false, note: 'chòm râu cằm nhọn' },
  },
  {
    id: 'beard_long_white',
    label: 'Râu bạc dài',
    silhouetteHint: 'long_white_beard',
    requires: [],
    conflicts: ['bodyType=child', 'beard_goat'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'head.chin', isBeard: true, isGlasses: false, isScarf: false, note: 'chòm râu bạc buông ngực' },
  },
  {
    id: 'mustache',
    label: 'Ria mép',
    silhouetteHint: 'wide_mustache',
    requires: [],
    conflicts: ['bodyType=child'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'head.chin', isBeard: true, isGlasses: false, isScarf: false, note: 'ria mép vểnh hai bên' },
  },
  {
    id: 'scarf_wool',
    label: 'Khăn len (3 đoạn)',
    silhouetteHint: 'wool_scarf_tail',
    requires: [],
    conflicts: ['scarf_red', 'bone_necklace'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.neckBase', isBeard: false, isGlasses: false, isScarf: true, note: 'vòng cổ len + đuôi 3 đoạn tất định' },
  },
  {
    id: 'scarf_red',
    label: 'Khăn đỏ buộc cổ',
    silhouetteHint: 'red_scarf_tail',
    requires: [],
    conflicts: ['scarf_wool', 'bone_necklace'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.neckBase', isBeard: false, isGlasses: false, isScarf: true, note: 'khăn đỏ 2 vạt chéo vai' },
  },
  {
    id: 'bone_necklace',
    label: 'Vòng cổ nanh thú (Tiền sử)',
    silhouetteHint: 'prehistoric_fang_necklace',
    requires: [],
    conflicts: ['scarf_wool', 'scarf_red'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.neckBase', isBeard: false, isGlasses: false, isScarf: false, note: 'dây da đeo cổ đính 5 nanh thú trắng tiền sử' },
  },
  {
    id: 'bag_cloth',
    label: 'Tay nải vải',
    silhouetteHint: 'cloth_sling_bag',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.shoulder', isBeard: false, isGlasses: false, isScarf: false, note: 'túi vải đeo chéo hông trái' },
  },
  {
    id: 'backpack',
    label: 'Ba lô lưng',
    silhouetteHint: 'boxy_backpack',
    requires: [],
    conflicts: ['satchel', 'oxygen_tank', 'life_buoy'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.back', isBeard: false, isGlasses: false, isScarf: false, note: 'ba lô lớn đeo sau lưng' },
  },
  {
    id: 'satchel',
    label: 'Túi đeo chéo da',
    silhouetteHint: 'leather_satchel',
    requires: [],
    conflicts: ['backpack', 'oxygen_tank', 'life_buoy'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.shoulder', isBeard: false, isGlasses: false, isScarf: false, note: 'cặp da chéo hông phải' },
  },
  {
    id: 'oxygen_tank',
    label: 'Bình dưỡng khí lặn biển',
    silhouetteHint: 'scuba_oxygen_tank',
    requires: [],
    conflicts: ['backpack', 'satchel', 'life_buoy'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.back', isBeard: false, isGlasses: false, isScarf: false, note: 'bình khí lặn vàng đeo sau lưng kèm van áp suất' },
  },
  {
    id: 'life_buoy',
    label: 'Phao cứu sinh biển đảo',
    silhouetteHint: 'orange_life_buoy',
    requires: [],
    conflicts: ['backpack', 'satchel', 'oxygen_tank'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.back', isBeard: false, isGlasses: false, isScarf: false, note: 'phao tròn cam trắng đeo sau lưng đi biển' },
  },
  {
    id: 'shoulder_pole_baskets',
    label: 'Quang gánh hai thúng',
    silhouetteHint: 'carrying_pole_baskets',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'body.shoulder', isBeard: false, isGlasses: false, isScarf: false, note: 'đòn gánh tre + 2 giỏ quang hai đầu' },
  },
  {
    id: 'cane',
    label: 'Gậy chống tre',
    silhouetteHint: 'walking_cane',
    requires: [],
    conflicts: ['umbrella', 'lantern', 'prehistoric_club', 'stone_spear', 'wrench_tool'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'gậy tre gắn hand.R chạm đất' },
  },
  {
    id: 'fan',
    label: 'Quạt xếp giấy',
    silhouetteHint: 'folding_fan',
    requires: [],
    conflicts: ['book', 'war_shield'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.L', handSlot: 'L', preferredHandPose: 'pinch', isBeard: false, isGlasses: false, isScarf: false, note: 'quạt xòe gắn hand.L' },
  },
  {
    id: 'umbrella',
    label: 'Ô / Dù che',
    silhouetteHint: 'held_umbrella',
    requires: [],
    conflicts: ['cane', 'lantern', 'prehistoric_club', 'stone_spear', 'wrench_tool'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'dù mở gắn hand.R' },
  },
  {
    id: 'book',
    label: 'Sách dày',
    silhouetteHint: 'held_book',
    requires: [],
    conflicts: ['fan', 'war_shield'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.L', handSlot: 'L', preferredHandPose: 'pinch', isBeard: false, isGlasses: false, isScarf: false, note: 'cuốn sách gắn hand.L' },
  },
  {
    id: 'lantern',
    label: 'Đèn lồng giấy',
    silhouetteHint: 'held_lantern',
    requires: [],
    conflicts: ['cane', 'umbrella', 'prehistoric_club', 'stone_spear', 'wrench_tool'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'đèn lồng treo tay hand.R' },
  },
  {
    id: 'prehistoric_club',
    label: 'Chùy gỗ gai (Tiền sử)',
    silhouetteHint: 'caveman_wooden_club',
    requires: [],
    conflicts: ['cane', 'umbrella', 'lantern', 'stone_spear', 'wrench_tool'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'chùy gỗ to đính gai đá cầm tay phải thời tiền sử' },
  },
  {
    id: 'stone_spear',
    label: 'Giáo đá buộc dây (Tiền sử)',
    silhouetteHint: 'prehistoric_stone_spear',
    requires: [],
    conflicts: ['cane', 'umbrella', 'lantern', 'prehistoric_club', 'wrench_tool'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'giáo gỗ dài mũi đá sắc buộc dây thừng thời tiền sử' },
  },
  {
    id: 'war_shield',
    label: 'Khiên gỗ bọc sắt',
    silhouetteHint: 'round_war_shield',
    requires: [],
    conflicts: ['fan', 'book'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.L', handSlot: 'L', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'khiên tròn viền thép đinh tán cầm tay trái' },
  },
  {
    id: 'wrench_tool',
    label: 'Cờ lê thợ máy',
    silhouetteHint: 'steel_wrench_tool',
    requires: [],
    conflicts: ['cane', 'umbrella', 'lantern', 'prehistoric_club', 'stone_spear'],
    minEffect: { slot: 'accessories', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.accessories },
    params: { anchor: 'hand.R', handSlot: 'R', preferredHandPose: 'grip_handle', isBeard: false, isGlasses: false, isScarf: false, note: 'cờ lê kim loại cầm tay phải sửa xe / máy móc' },
  },
];

export const ACCESSORIES_REGISTRY = createStrictRegistry<AccessoryId, AccessoryRecord>(
  'accessories',
  RECORDS
);
