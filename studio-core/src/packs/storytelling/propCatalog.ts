import type { HandPoseId } from '../../engine/Actor3D';
import type { InteractionVerb } from '../../schemas/v2';

export type PropThemeId =
  | 'daily_cafe'
  | 'furniture_seat'
  | 'study_school'
  | 'office_podcast'
  | 'folk_vn'
  | 'adventure_outdoor';

export type InteractivePropKind = 'drinkware' | 'readable' | 'handheld' | 'seat' | 'door';

export interface PropThemeMeta {
  readonly id: PropThemeId;
  readonly labelVi: string;
}

export interface InteractivePropMeta {
  readonly id: string;
  readonly labelVi: string;
  readonly theme: PropThemeId;
  readonly kind: InteractivePropKind;
  readonly supportedVerbs: readonly InteractionVerb[];
  readonly gripStyle: HandPoseId;
  /** Local offset inside Actor3DRig.rightHandGroup so prop aligns naturally to palm/fingers */
  readonly handOffset: readonly [number, number, number];
  /** Whether the prop has a dynamic `tea_liquid` mesh that lowers during drinking */
  readonly hasLiquid?: boolean;
  /** Whether the prop benefits from left-hand support when reading (wide book, tablet, scroll) */
  readonly twoHandReadSupport?: boolean;
  /** Seat top surface height in real meters (for seating furniture) */
  readonly seatHeightM?: number;
  /** Resting vertical lift above tabletop surface (in actor native units) */
  readonly tableLiftOffset?: number;
  /** Short Vietnamese interaction summary */
  readonly hintVi: string;
}

export const PROP_THEMES: readonly PropThemeMeta[] = [
  { id: 'daily_cafe', labelVi: 'Đời sống & Quán xá' },
  { id: 'furniture_seat', labelVi: 'Ghế ngồi & Cửa' },
  { id: 'study_school', labelVi: 'Học tập & Đọc sách' },
  { id: 'office_podcast', labelVi: 'Văn phòng & Podcast' },
  { id: 'folk_vn', labelVi: 'Dân gian & Hoài cổ' },
  { id: 'adventure_outdoor', labelVi: 'Phiêu lưu & Dã ngoại' },
];

export const INTERACTIVE_PROP_CATALOG: readonly InteractivePropMeta[] = [
  // 1. Đời sống & Quán xá (Drinkware)
  {
    id: 'water_glass',
    labelVi: 'Cốc nước lọc',
    theme: 'daily_cafe',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, -0.02, 0.065],
    hasLiquid: true,
    tableLiftOffset: 0.055,
    hintVi: 'Nhặt, nâng thẳng, uống cạn mực nước',
  },
  {
    id: 'tea_cup',
    labelVi: 'Chén trà gốm',
    theme: 'daily_cafe',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, -0.02, 0.065],
    hasLiquid: true,
    tableLiftOffset: 0.045,
    hintVi: 'Cầm quai chén, giữ thăng bằng & nhấp trà',
  },
  {
    id: 'coffee_mug',
    labelVi: 'Ly cà phê nóng',
    theme: 'daily_cafe',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.01, -0.02, 0.068],
    hasLiquid: true,
    tableLiftOffset: 0.052,
    hintVi: 'Ly sứ có quai + lớp crema nóng hổi',
  },
  {
    id: 'iced_drink',
    labelVi: 'Ly nước đá ống hút',
    theme: 'daily_cafe',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, -0.025, 0.068],
    hasLiquid: true,
    tableLiftOffset: 0.06,
    hintVi: 'Ly nhựa quán nước có đá viên & ống hút',
  },
  {
    id: 'boba_tea',
    labelVi: 'Ly trà sữa trân châu',
    theme: 'daily_cafe',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, -0.025, 0.068],
    hasLiquid: true,
    tableLiftOffset: 0.06,
    hintVi: 'Ly trà sữa có hạt trân châu & ống hút cỡ lớn',
  },
  {
    id: 'ceramic_teapot',
    labelVi: 'Ấm trà tử sa',
    theme: 'daily_cafe',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, -0.02, 0.085],
    tableLiftOffset: 0.055,
    hintVi: 'Ấm gốm có vòi rót & quai cầm thưởng trà',
  },
  {
    id: 'rice_bowl_chopsticks',
    labelVi: 'Bát cơm & Đôi đũa',
    theme: 'daily_cafe',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.0, -0.01, 0.09],
    tableLiftOffset: 0.045,
    hintVi: 'Bát sứ trắng xanh kèm đũa tre bữa cơm gia đình',
  },

  // 2. Ghế ngồi & Cửa (Furniture & Architecture)
  {
    id: 'wooden_stool',
    labelVi: 'Ghế đẩu gỗ',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.36,
    hintVi: 'Ghế đẩu quán nước / sân nhà cổ',
  },
  {
    id: 'wooden_chair',
    labelVi: 'Ghế gỗ tựa lưng',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.40,
    hintVi: 'Ghế bàn học, thư phòng, quán ăn',
  },
  {
    id: 'armchair_lounge',
    labelVi: 'Ghế bành đọc sách',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.40,
    hintVi: 'Ghế nệm có tay vịn cho phòng khách / podcast',
  },
  {
    id: 'park_bench',
    labelVi: 'Ghế băng gỗ sân vườn',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.40,
    hintVi: 'Ghế dài ngoài trời, công viên, sân đình',
  },
  {
    id: 'bar_stool',
    labelVi: 'Ghế cao quầy cà phê',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.45,
    hintVi: 'Ghế đệm da chân sắt cho quán cà phê / studio',
  },
  {
    id: 'bamboo_chair',
    labelVi: 'Ghế tre làng quê',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.37,
    hintVi: 'Ghế nan tre truyền thống sân nhà & trà đá',
  },
  {
    id: 'rocking_chair',
    labelVi: 'Ghế bập bênh gỗ',
    theme: 'furniture_seat',
    kind: 'seat',
    supportedVerbs: ['walk_to', 'sit', 'stand_up'],
    gripStyle: 'relaxed',
    handOffset: [0, 0, 0],
    seatHeightM: 0.40,
    hintVi: 'Ghế chân cong đọc sách, nghỉ ngơi hiên nhà',
  },
  {
    id: 'wooden_door',
    labelVi: 'Cửa gỗ bản lề',
    theme: 'furniture_seat',
    kind: 'door',
    supportedVerbs: ['point_at', 'open_door'],
    gripStyle: 'grip_handle',
    handOffset: [0, 0, 0],
    hintVi: 'Tay vươn nắm tay cửa & đẩy mở xoay bản lề',
  },

  // 3. Học tập & Đọc sách (Study & Reading)
  {
    id: 'open_book',
    labelVi: 'Sách đang mở',
    theme: 'study_school',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.04, 0.0, 0.11],
    twoHandReadSupport: true,
    tableLiftOffset: 0.025,
    hintVi: 'Mở trang sách, lia mắt đọc & đỡ nhẹ 2 tay',
  },
  {
    id: 'notebook_pen',
    labelVi: 'Sổ tay ghi chép',
    theme: 'study_school',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.02, 0.0, 0.10],
    twoHandReadSupport: false,
    tableLiftOffset: 0.02,
    hintVi: 'Sổ kẻ dòng kèm bút mực cài mép',
  },
  {
    id: 'letter',
    labelVi: 'Thư niêm phong sáp',
    theme: 'study_school',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.03, -0.01, 0.10],
    twoHandReadSupport: false,
    tableLiftOffset: 0.02,
    hintVi: 'Phong thư giấy cổ niêm phong sáp đỏ',
  },
  {
    id: 'scroll_map',
    labelVi: 'Cuộn bản đồ cổ',
    theme: 'study_school',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.04, 0.0, 0.11],
    twoHandReadSupport: true,
    tableLiftOffset: 0.03,
    hintVi: 'Bản đồ cuộn trục gỗ có tuyến đường đỏ',
  },
  {
    id: 'newspaper_folded',
    labelVi: 'Tờ báo giấy mở đôi',
    theme: 'study_school',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.04, 0.01, 0.11],
    twoHandReadSupport: true,
    tableLiftOffset: 0.022,
    hintVi: 'Đọc báo sáng 2 tay tại quán cà phê hoặc hiên nhà',
  },

  // 4. Văn phòng & Podcast (Modern & Studio)
  {
    id: 'smartphone',
    labelVi: 'Điện thoại thông minh',
    theme: 'office_podcast',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, 0.01, 0.08],
    twoHandReadSupport: false,
    tableLiftOffset: 0.018,
    hintVi: 'Xem màn hình, nhắn tin & đưa cho đối tác',
  },
  {
    id: 'tablet_pad',
    labelVi: 'Máy tính bảng',
    theme: 'office_podcast',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.03, 0.01, 0.11],
    twoHandReadSupport: true,
    tableLiftOffset: 0.02,
    hintVi: 'Đọc kịch bản / tài liệu trên màn hình lớn',
  },
  {
    id: 'laptop_open',
    labelVi: 'Laptop làm việc',
    theme: 'office_podcast',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [-0.04, -0.01, 0.12],
    twoHandReadSupport: true,
    tableLiftOffset: 0.028,
    hintVi: 'Mở màn hình xem số liệu & gõ kịch bản',
  },
  {
    id: 'hand_mic',
    labelVi: 'Micro thu âm cầm tay',
    theme: 'office_podcast',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, 0.01, 0.075],
    tableLiftOffset: 0.04,
    hintVi: 'Micro dẫn chuyện / phỏng vấn podcast',
  },
  {
    id: 'briefcase_folder',
    labelVi: 'Tập hồ sơ công việc',
    theme: 'office_podcast',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, -0.02, 0.10],
    tableLiftOffset: 0.03,
    hintVi: 'Tài liệu kẹp bìa có khóa đồng văn phòng',
  },
  {
    id: 'camera_vintage',
    labelVi: 'Máy ảnh phim cổ điển',
    theme: 'office_podcast',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, 0.0, 0.095],
    tableLiftOffset: 0.04,
    hintVi: 'Máy ảnh du lịch, phóng viên & hậu trường',
  },

  // 5. Dân gian & Hoài cổ Việt Nam
  {
    id: 'oil_lamp',
    labelVi: 'Đèn dầu cổ',
    theme: 'folk_vn',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.05, -0.02, 0.12],
    tableLiftOffset: 0.05,
    hintVi: 'Giữ thẳng đứng phát sáng ấm, tay kia tự do',
  },
  {
    id: 'paper_fan',
    labelVi: 'Quạt giấy xếp',
    theme: 'folk_vn',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.02, 0.0, 0.08],
    tableLiftOffset: 0.02,
    hintVi: 'Quạt nan tre giấy dó phong cách cổ truyền',
  },
  {
    id: 'bamboo_pipe',
    labelVi: 'Điếu cày tre',
    theme: 'folk_vn',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.03, -0.03, 0.10],
    tableLiftOffset: 0.05,
    hintVi: 'Đạo cụ dân gian làng quê Việt Nam',
  },
  {
    id: 'lantern_red',
    labelVi: 'Đèn lồng đỏ',
    theme: 'folk_vn',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.03, -0.02, 0.11],
    tableLiftOffset: 0.06,
    hintVi: 'Đèn lồng cầm tay có ánh sáng ấm lễ hội',
  },
  {
    id: 'umbrella_folded',
    labelVi: 'Ô dù cán gỗ',
    theme: 'folk_vn',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, -0.02, 0.09],
    tableLiftOffset: 0.05,
    hintVi: 'Dù gấp đi mưa trên phố đêm & ngõ sương',
  },

  // 6. Phiêu lưu & Dã ngoại
  {
    id: 'flashlight',
    labelVi: 'Đèn pin dã ngoại',
    theme: 'adventure_outdoor',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, -0.01, 0.09],
    tableLiftOffset: 0.03,
    hintVi: 'Soi sáng ban đêm trong rừng / ngõ tối',
  },
  {
    id: 'canteen_bottle',
    labelVi: 'Bình nước dã ngoại',
    theme: 'adventure_outdoor',
    kind: 'drinkware',
    supportedVerbs: ['pick_up', 'drink', 'put_down', 'hold', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.01, -0.025, 0.068],
    hasLiquid: true,
    tableLiftOffset: 0.06,
    hintVi: 'Bình nước leo núi có nắp & dây đeo',
  },
  {
    id: 'magnifying_glass',
    labelVi: 'Kính lúp thám tử',
    theme: 'adventure_outdoor',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'read', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, 0.01, 0.09],
    tableLiftOffset: 0.025,
    hintVi: 'Soi chi tiết manh mối & tài liệu',
  },
  {
    id: 'compass_pocket',
    labelVi: 'La bàn cổ bỏ túi',
    theme: 'adventure_outdoor',
    kind: 'readable',
    supportedVerbs: ['pick_up', 'read', 'hold', 'put_down', 'hand_over'],
    gripStyle: 'grip_small',
    handOffset: [0.01, -0.01, 0.09],
    twoHandReadSupport: false,
    tableLiftOffset: 0.02,
    hintVi: 'Mở nắp xem kim chỉ hướng hành trình',
  },
  {
    id: 'acoustic_guitar',
    labelVi: 'Đàn guitar gỗ mộc',
    theme: 'adventure_outdoor',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [-0.03, -0.04, 0.12],
    tableLiftOffset: 0.08,
    hintVi: 'Đàn mộc cho cảnh lửa trại, quán cà phê & du ca',
  },
  {
    id: 'wooden_club',
    labelVi: 'Chùy gỗ gai tiền sử',
    theme: 'adventure_outdoor',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.02, -0.01, 0.09],
    tableLiftOffset: 0.05,
    hintVi: 'Chùy gỗ đính gai đá cầm tay cho cảnh tiền sử khủng long',
  },
  {
    id: 'stone_spear',
    labelVi: 'Giáo đá buộc dây tiền sử',
    theme: 'adventure_outdoor',
    kind: 'handheld',
    supportedVerbs: ['pick_up', 'hold', 'carry', 'put_down', 'hand_over'],
    gripStyle: 'grip_handle',
    handOffset: [0.03, -0.02, 0.08],
    tableLiftOffset: 0.06,
    hintVi: 'Giáo săn thời tiền sử mũi đá sắc buộc dây thừng',
  },
];

const PROP_CATALOG_MAP = new Map<string, InteractivePropMeta>(
  INTERACTIVE_PROP_CATALOG.map((item) => [item.id, item])
);

export function getInteractivePropMeta(propId: string | null | undefined): InteractivePropMeta | null {
  if (!propId) return null;
  return PROP_CATALOG_MAP.get(propId) ?? null;
}

export function getPropsByTheme(theme: PropThemeId | 'all'): readonly InteractivePropMeta[] {
  if (theme === 'all') return INTERACTIVE_PROP_CATALOG;
  return INTERACTIVE_PROP_CATALOG.filter((p) => p.theme === theme);
}
