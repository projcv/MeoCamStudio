import {
  CHARACTER_ARCHETYPES,
  type CharacterWorkshopSpec,
} from '../../studio-core/src/character';
import { CHARACTER_PRESETS } from '../../studio-core/src/content/characters/presets';
import {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  type InteractivePropMeta,
} from '../../studio-core/src/packs/storytelling/propCatalog';
import type { AudioCatalog, PackManifest } from '../../studio-core/src/schemas';
import type { Fx2dType, InteractionVerb } from '../../studio-core/src/schemas/v2';
import {
  TOKENS,
  type ActionType,
  type CameraIntent,
  type MoodType,
} from '../../studio-core/src/tokens/tokens';
import { ALL_SCENE_SPECS_V3 } from '../../studio-core/src/scene/specs';
import {
  ASSET_LIBRARY_CATEGORIES,
  mergeAssetCatalog,
  type AssetLibraryCategory,
  type Character3DInteraction,
  type StudioAsset,
} from './assetLibrary';
import type { ProjectWorkspaceState, VoiceProfilesCatalog } from './projectRegistry';
import {
  ACTION_IDS,
  ACT_VERBS,
  CAMERA_INTENT_IDS,
  CAMERA_MODE_IDS,
  CROWD_ACTION_IDS,
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  EXPRESSION_IDS,
  FX_IDS,
  LIGHTING_PRESETS,
  LIGHTING_PRESET_ALIASES,
  MOOD_IDS,
  ORBIT_DIAGRAM_PRESETS,
  PARTICLE_FX_3D_IDS,
  SHOT_FRAMING_IDS,
  WEATHER_PRESETS,
} from './studioRegistry';

export interface AgentGuideCharacterItem {
  id: string;
  name: string;
  source: 'custom' | 'stage_preset' | 'archetype';
  summary: string;
  eraTag: string;
  voiceHint: string;
  insertSnippet: string;
}

export interface AgentGuideSceneItem {
  id: string;
  label: string;
  kind: 'v2_stage' | 'v3_scene';
  defaultTime: 'day' | 'dusk' | 'night';
  allowedTimes: readonly ('day' | 'dusk' | 'night')[];
  eraTag: string;
  safeBounds: string;
  builtInObjects: readonly string[];
  stageMarks: readonly string[];
  insertSnippet: string;
}

export interface AgentGuideCameraItem {
  id: CameraIntent;
  labelVi: string;
  descriptionVi: string;
  preconditionVi: string;
  insertSnippet: string;
}

export interface AgentGuideObject3DItem {
  id: string;
  name: string;
  category: AssetLibraryCategory;
  categoryLabel: string;
  subCategory: string;
  animations: readonly string[];
  defaultInteract: Character3DInteraction;
  insertSnippet: string;
}

export interface AgentGuidePropItem {
  id: string;
  labelVi: string;
  kind: InteractivePropMeta['kind'];
  themeLabel: string;
  verbs: readonly string[];
  insertSnippet: string;
}

export interface AgentGuideVerbItem {
  verb: InteractionVerb;
  syntax: string;
  descriptionVi: string;
}

export interface AgentGuideData {
  projectName: string;
  characters: AgentGuideCharacterItem[];
  scenes: AgentGuideSceneItem[];
  cameras: AgentGuideCameraItem[];
  objects3d: AgentGuideObject3DItem[];
  props: AgentGuidePropItem[];
  verbs: AgentGuideVerbItem[];
  moodActions: readonly { mood: MoodType; actions: readonly string[] }[];
  fxTypes: readonly { id: Fx2dType; labelVi: string }[];
  sfxIds: readonly { id: string; tags: readonly string[]; durationSec: number }[];
  bgmIds: readonly { id: string; tags: readonly string[]; durationSec: number }[];
  supportedVoiceTags: readonly string[];
}

const CAMERA_GUIDE_DETAILS: Readonly<
  Record<CameraIntent, { labelVi: string; descriptionVi: string; preconditionVi: string }>
> = {
  establishing_wide: {
    labelVi: 'Toàn cảnh mở màn (Establishing Wide)',
    descriptionVi: 'Lấy rộng toàn bộ bối cảnh 3D, vị trí nhiều nhân vật và vật thể xung quanh',
    preconditionVi: 'Ưu tiên mở đầu mỗi @scene mới; tránh dùng cho câu cận cảnh 1 đạo cụ nhỏ',
  },
  readable_action: {
    labelVi: 'Toàn thân hành động (Readable Action)',
    descriptionVi: 'Thấy rõ cơ thể nhân vật đang bước đi, ngồi xuống ghế, cầm đạo cụ tương tác',
    preconditionVi: 'Ưu tiên khi có act= di chuyển/IK (walk_to, sit, stand_up, open_door)',
  },
  reaction: {
    labelVi: 'Cận cảnh biểu cảm (Reaction)',
    descriptionVi: 'Tập trung gương mặt, ánh mắt, nhấp trà hoặc biểu cảm hài hước/kịch tính',
    preconditionVi: 'Phù hợp câu cảm xúc cao, có fx= hoặc thoại phản ứng; tránh khi đang đi bộ dài',
  },
  insert: {
    labelVi: 'Cận đạo cụ (Insert)',
    descriptionVi: 'Lấy sát đạo cụ cầm tay hoặc vật thể 3D quan trọng đang được tương tác',
    preconditionVi: 'BẮT BUỘC có đạo cụ trong visual= (khác host) hoặc @object trong cảnh',
  },
  reveal_pullback: {
    labelVi: 'Lùi máy hé lộ (Reveal Pullback)',
    descriptionVi: 'Từ từ kéo lùi máy quay để hé lộ thêm bối cảnh, nhân vật phụ hoặc vật thể mới',
    preconditionVi: 'Tối đa 1–2 lần/cảnh; hiệu quả khi hé lộ cảnh mới hoặc bất ngờ',
  },
  orbit: {
    labelVi: 'Xoay vòng quanh chủ thể (Orbit)',
    descriptionVi: 'Quay vòng nhẹ quanh nhân vật tạo cảm giác điện ảnh và chiều sâu 3D',
    preconditionVi: 'Tối đa 1 lần/cảnh ở cao trào; hạn chế khi cảnh quá đông extras (>2)',
  },
  ots: {
    labelVi: 'Qua vai đối thoại (Over-the-shoulder)',
    descriptionVi: 'Đặt máy từ phía sau vai đối tác nhìn về phía người nói khi đối thoại 2 người',
    preconditionVi: 'BẮT BUỘC có partner= trong dòng thoại (thiếu sẽ bị cảnh báo BAD_CAM_FOR_CONTEXT)',
  },
  low_angle: {
    labelVi: 'Góc thấp hất lên (Low Angle)',
    descriptionVi: 'Đặt máy thấp hất lên nhấn mạnh uy lực, bất ngờ hoặc cao trào của cảnh',
    preconditionVi: 'Rất hợp mood=dramatic / intense, khủng long, xe tăng hoặc nhân vật quyền uy',
  },
  high_angle: {
    labelVi: 'Góc cao nhìn xuống (High Angle)',
    descriptionVi: 'Nhìn bao quát từ trên xuống thấy rõ bố cục không gian và đội hình nhân vật',
    preconditionVi: 'Hợp cảnh đông người, sân làng, chiến trường; tránh lạm dụng ở định dạng short_9x16',
  },
};

function getAllowedMoodsForAction(actionId: ActionType): MoodType[] {
  return MOOD_IDS.filter((mood) =>
    (TOKENS.moodActions[mood] as readonly string[]).includes(actionId)
  );
}

const ACTION_DEFINITIONS: Readonly<
  Record<ActionType, { meaningVi: string; moods: readonly MoodType[] }>
> = {
  // Legacy 13 core actions (100% backward compatible)
  idle: { meaningVi: 'Đứng thở tự nhiên, quan sát nhẹ', moods: ['dramatic', 'sad', 'witty', 'neutral', 'happy', 'warm', 'mysterious', 'surprised'] },
  talk: { meaningVi: 'Đứng trò chuyện, tay cử chỉ tự nhiên theo lời thoại', moods: ['dramatic', 'intense', 'sad', 'witty', 'neutral', 'happy', 'scared', 'angry', 'warm', 'mysterious', 'surprised'] },
  walk: { meaningVi: 'Bước đi bộ ổn định (dùng cùng walk_to/sit/stand_up)', moods: ['dramatic', 'intense', 'sad', 'witty', 'neutral', 'happy', 'scared', 'angry', 'warm', 'mysterious', 'surprised'] },
  push_cart: { meaningVi: 'Gồng người đẩy xe/hàng nặng hoặc tiến lên mạnh mẽ', moods: ['intense', 'angry'] },
  eat: { meaningVi: 'Đưa thức ăn lên miệng thưởng thức', moods: ['witty', 'neutral', 'happy', 'warm'] },
  shock_jump: { meaningVi: 'Giật mình bật nhảy bất ngờ / hoảng hốt', moods: ['dramatic', 'intense', 'scared', 'surprised'] },
  wave: { meaningVi: 'Vẫy tay chào thân thiện hoặc gọi người khác', moods: ['witty', 'neutral', 'happy', 'warm'] },
  laugh_bounce: { meaningVi: 'Cười vui nhún nhảy nhịp nhàng', moods: ['witty', 'happy'] },
  point: { meaningVi: 'Giơ tay chỉ dứt khoát về phía mục tiêu / nhấn mạnh', moods: ['dramatic', 'intense', 'witty', 'neutral', 'happy', 'angry', 'mysterious', 'surprised'] },
  cry: { meaningVi: 'Cúi đầu gạt nước mắt, vai run xúc động', moods: ['sad', 'scared'] },
  neutral: { meaningVi: 'Tư thế điềm tĩnh, trung tính, lắng nghe', moods: ['dramatic', 'sad', 'neutral', 'warm', 'mysterious'] },
  hold: { meaningVi: 'Cầm giữ đạo cụ ngang ngực (chén trà, thư, đèn dầu...)', moods: ['dramatic', 'intense', 'sad', 'witty', 'neutral', 'happy', 'scared', 'angry', 'warm', 'mysterious', 'surprised'] },
  carry: { meaningVi: 'Mang vác đạo cụ/vật nặng trên tay khi di chuyển', moods: ['dramatic', 'intense', 'neutral', 'happy', 'warm'] },
  // Phase 1 Locomotion & Posture (11 actions)
  run: { meaningVi: 'Chạy nhanh về phía trước với nhịp tay và bước dài', moods: ['intense', 'dramatic', 'happy', 'scared', 'angry'] },
  jump: { meaningVi: 'Bật nhảy năng động lên không trung rồi tiếp đất', moods: ['happy', 'witty', 'intense', 'surprised'] },
  crouch: { meaningVi: 'Ngồi xổm thấp xuống quan sát hoặc tránh nguy hiểm', moods: ['scared', 'mysterious', 'intense', 'neutral'] },
  crawl: { meaningVi: 'Bò sát mặt đất thận trọng tránh chướng ngại', moods: ['scared', 'mysterious', 'intense'] },
  walk_back: { meaningVi: 'Bước lùi chậm lại phòng thủ hoặc né tránh', moods: ['scared', 'surprised', 'mysterious', 'dramatic'] },
  kneel: { meaningVi: 'Quỳ một gối trang trọng, cúi chào hoặc chăm sóc gần mặt đất', moods: ['sad', 'warm', 'dramatic', 'neutral'] },
  lie_down: { meaningVi: 'Nằm nghỉ trên sàn/giường với nhịp thở đều', moods: ['sad', 'neutral', 'warm'] },
  bow: { meaningVi: 'Cúi gập người chào lễ phép hoặc cảm ơn', moods: ['neutral', 'warm', 'sad', 'dramatic'] },
  stand: { meaningVi: 'Đứng thẳng ngay ngắn vững chãi tại chỗ', moods: ['neutral', 'warm', 'dramatic', 'mysterious'] },
  sit: { meaningVi: 'Ngồi gọn gàng giữ thăng bằng trên ghế/bậc', moods: ['neutral', 'warm', 'sad', 'happy', 'witty', 'mysterious'] },
  stand_up: { meaningVi: 'Đứng bật dậy từ tư thế ngồi/quỳ', moods: ['neutral', 'dramatic', 'intense', 'happy', 'angry', 'surprised'] },
  // Phase 1 Expressive Gestures (7 actions)
  nod: { meaningVi: 'Gật đầu đồng tình nhịp nhàng', moods: ['neutral', 'warm', 'happy', 'sad', 'mysterious'] },
  clap: { meaningVi: 'Vỗ tay cổ vũ nhiệt tình trước ngực', moods: ['happy', 'witty', 'warm'] },
  hug: { meaningVi: 'Mở rộng hai tay ôm ấm áp', moods: ['warm', 'happy', 'sad'] },
  laugh: { meaningVi: 'Cười sảng khoái ngả vai vui vẻ', moods: ['happy', 'witty', 'warm'] },
  dance: { meaningVi: 'Nhún nhảy xoay vai theo nhịp nhạc vui tươi', moods: ['happy', 'witty', 'warm'] },
  celebrate: { meaningVi: 'Giơ hai tay ăn mừng chiến thắng đầy phấn khích', moods: ['happy', 'witty', 'warm', 'intense'] },
  shrug: { meaningVi: 'Nhún vai mở hai tay bày tỏ bối rối/không biết', moods: ['witty', 'neutral', 'surprised'] },
  // Phase 1 Labor & Prop Manipulation (10 actions)
  push: { meaningVi: 'Tì hai tay đẩy vật thể về phía trước', moods: ['intense', 'angry', 'neutral'] },
  pull: { meaningVi: 'Nắm kéo vật thể lùi về phía mình', moods: ['intense', 'angry', 'neutral'] },
  throw: { meaningVi: 'Vung tay ném đạo cụ theo quỹ đạo parabol', moods: ['intense', 'happy', 'witty', 'angry'] },
  catch: { meaningVi: 'Đưa hai tay đón bắt vật đang bay tới', moods: ['happy', 'witty', 'surprised', 'intense'] },
  sweep: { meaningVi: 'Cầm chổi quét dọn qua lại đều đặn', moods: ['neutral', 'warm', 'sad'] },
  dig: { meaningVi: 'Cầm cuốc/xẻng đào đất bằng hai tay', moods: ['intense', 'neutral', 'dramatic'] },
  cut: { meaningVi: 'Cắt/thái nguyên liệu gọn gàng trước mặt', moods: ['neutral', 'warm', 'intense'] },
  write: { meaningVi: 'Cúi nhẹ cầm bút viết/ghi chép đều tay', moods: ['neutral', 'warm', 'mysterious', 'dramatic'] },
  photograph: { meaningVi: 'Nâng máy ảnh ngang mắt căn khung chụp', moods: ['happy', 'witty', 'neutral', 'mysterious'] },
  play: { meaningVi: 'Tương tác vui chơi năng động nhịp nhàng', moods: ['happy', 'witty', 'warm'] },
  dizzy: { meaningVi: 'Xây xẩm choáng váng, lảo đảo ôm đầu kèm sao quay quanh đầu', moods: ['witty', 'dramatic', 'intense', 'scared', 'surprised', 'sad'] },
  // Phase 2 Interactive, Social, Martial & Muscular Actions (12 actions)
  shake_hand: { meaningVi: 'Chìa tay bắt tay xã giao thân thiện với đối tác', moods: ['happy', 'warm', 'neutral', 'witty', 'dramatic'] },
  high_five: { meaningVi: 'Giơ tay đập tay ăn mừng đầy hào hứng', moods: ['happy', 'witty', 'warm', 'surprised', 'neutral'] },
  salute: { meaningVi: 'Đứng thẳng giơ tay chào nghiêm trang kiểu quân đội/kính lễ', moods: ['dramatic', 'neutral', 'warm', 'happy', 'intense', 'witty'] },
  arms_crossed: { meaningVi: 'Khoanh tay trước ngực đầy tự tin, bản lĩnh hoặc đang đánh giá', moods: ['dramatic', 'intense', 'angry', 'mysterious', 'neutral', 'witty', 'sad'] },
  thinking_chin: { meaningVi: 'Đưa tay chống cằm nghiêng đầu suy tư, phân tích vấn đề', moods: ['mysterious', 'neutral', 'witty', 'dramatic', 'sad'] },
  pray_namaste: { meaningVi: 'Chắp hai tay trước ngực cúi nhẹ cảm ơn hoặc cầu nguyện', moods: ['warm', 'sad', 'neutral', 'happy', 'dramatic', 'scared'] },
  flex_muscles: { meaningVi: 'Gồng hai tay khoe cơ bắp lực sĩ đầy uy lực (hợp dáng muscular_titan)', moods: ['intense', 'happy', 'witty', 'dramatic', 'angry', 'neutral'] },
  boxing_punch: { meaningVi: 'Vào thế boxing tung cú đấm trái phải lách vai mạnh mẽ', moods: ['intense', 'angry', 'dramatic', 'neutral'] },
  martial_stance: { meaningVi: 'Hạ tấn thủ thế võ thuật cổ truyền oai phong sẵn sàng giao đấu', moods: ['intense', 'dramatic', 'angry', 'mysterious', 'scared', 'surprised', 'neutral'] },
  kick_strike: { meaningVi: 'Tung cú đá cao võ thuật dứt khoát và giữ thăng bằng', moods: ['intense', 'angry', 'dramatic', 'neutral'] },
  check_phone: { meaningVi: 'Cầm điện thoại ngang ngực cúi đầu lướt xem tin nhắn', moods: ['neutral', 'witty', 'happy', 'warm', 'mysterious', 'surprised', 'sad'] },
  stretch_yawn: { meaningVi: 'Giơ hai tay vươn vai ngả lưng thư giãn thoải mái', moods: ['happy', 'warm', 'witty', 'neutral'] },
};

const MOOD_FX_CAMERA_GUIDE: ReadonlyArray<{
  mood: MoodType;
  recommendedFx: readonly Fx2dType[];
  recommendedCams: readonly CameraIntent[];
  noteVi: string;
}> = [
  {
    mood: 'neutral',
    recommendedFx: ['smoke_curl', 'dust_puff'],
    recommendedCams: ['establishing_wide', 'readable_action', 'ots'],
    noteVi: 'Dẫn truyện tự nhiên, mở cảnh, sinh hoạt đời thường',
  },
  {
    mood: 'witty',
    recommendedFx: ['sparkle', 'sweat_drop', 'dizzy_stars', 'lightbulb', 'question'],
    recommendedCams: ['reaction', 'ots', 'readable_action'],
    noteVi: 'Tình huống hóm hỉnh, bất ngờ dễ thương, pha trò',
  },
  {
    mood: 'dramatic',
    recommendedFx: ['exclaim', 'sparkle', 'speed_lines', 'dizzy_stars'],
    recommendedCams: ['low_angle', 'reveal_pullback', 'orbit', 'insert'],
    noteVi: 'Hé lộ bí mật, ngoặt cốt truyện, nhấn mạnh chủ đề',
  },
  {
    mood: 'intense',
    recommendedFx: ['anger_vein', 'impact_star', 'speed_lines', 'exclaim'],
    recommendedCams: ['low_angle', 'reaction', 'high_angle'],
    noteVi: 'Cao trào hành động, khẩn cấp, đối đầu căng thẳng',
  },
  {
    mood: 'sad',
    recommendedFx: ['tear_stream', 'gloom_cloud', 'broken_heart', 'sweat_drop'],
    recommendedCams: ['reaction', 'reveal_pullback', 'high_angle'],
    noteVi: 'Trầm lắng, chia ly, hoài niệm, đồng cảm sâu sắc',
  },
  {
    mood: 'happy',
    recommendedFx: ['sparkle', 'heart', 'music_note'],
    recommendedCams: ['reaction', 'readable_action', 'orbit'],
    noteVi: 'Vui vẻ, hân hoan, chúc mừng, năng lượng tích cực',
  },
  {
    mood: 'scared',
    recommendedFx: ['sweat_drop', 'exclaim', 'dizzy_stars', 'speed_lines'],
    recommendedCams: ['low_angle', 'reaction', 'high_angle'],
    noteVi: 'Lo sợ, hoảng hốt, tránh né nguy hiểm',
  },
  {
    mood: 'angry',
    recommendedFx: ['anger_vein', 'impact_star', 'exclaim'],
    recommendedCams: ['low_angle', 'reaction', 'ots'],
    noteVi: 'Phẫn nộ, phản đối mạnh mẽ, tranh cãi cao trào',
  },
  {
    mood: 'warm',
    recommendedFx: ['heart', 'smoke_curl', 'sparkle', 'music_note'],
    recommendedCams: ['reaction', 'ots', 'readable_action'],
    noteVi: 'Ấm áp, thân tình, gia đình, quan tâm chăm sóc',
  },
  {
    mood: 'mysterious',
    recommendedFx: ['question', 'smoke_curl', 'lightbulb'],
    recommendedCams: ['reveal_pullback', 'insert', 'low_angle'],
    noteVi: 'Bí ẩn, điều tra, rình mò, hé mở manh mối',
  },
  {
    mood: 'surprised',
    recommendedFx: ['exclaim', 'question', 'impact_star', 'dizzy_stars'],
    recommendedCams: ['reaction', 'insert', 'orbit'],
    noteVi: 'Ngỡ ngàng, phát hiện đột ngột, bước ngoặt bất ngờ',
  },
];

const OVERLAPPING_SECTION5_VS_SECTION6_PAIRS: ReadonlyArray<{
  propId: string;
  objectId: string;
  usageRuleVi: string;
}> = [
  {
    propId: 'tea_cup',
    objectId: 'prop_ceramic_cup',
    usageRuleVi: 'Dùng tea_cup trong visual=/act= để nhân vật nhặt & nhấp trà; dùng prop_ceramic_cup trong @object để trang trí cố định trên bàn.',
  },
  {
    propId: 'rice_bowl_chopsticks',
    objectId: 'prop_rice_bowl',
    usageRuleVi: 'Dùng rice_bowl_chopsticks khi nhân vật cầm bát ăn (visual=/act=); dùng prop_rice_bowl khi bày mâm cơm tĩnh (@object).',
  },
  {
    propId: 'smartphone',
    objectId: 'equip_smartphone',
    usageRuleVi: 'Dùng smartphone trong visual=/act=read(smartphone); dùng equip_smartphone khi đặt điện thoại trên bàn làm đạo cụ 3D (@object).',
  },
  {
    propId: 'wooden_chair',
    objectId: 'furn_wooden_chair',
    usageRuleVi: 'Dùng wooden_chair với stage mark chair_spot cho sit()/stand_up(); dùng furn_wooden_chair khi đặt thêm ghế 3D tùy tọa độ (interact=sit_on).',
  },
  {
    propId: 'umbrella_folded',
    objectId: 'prop_umbrella',
    usageRuleVi: 'Dùng umbrella_folded khi nhân vật cầm/mang ô (visual=/act=); dùng prop_umbrella khi đặt chiếc ô mở làm điểm nhấn cảnh 3D (@object).',
  },
];

interface SceneMetaExtra {
  allowedTimes: readonly ('day' | 'dusk' | 'night')[];
  eraTag: string;
  safeBounds: string;
  builtInObjects: readonly string[];
}

const SCENE_META_EXTRAS: Readonly<Record<string, SceneMetaExtra>> = {
  old_study: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / classical',
    safeBounds: 'x ∈ [-2.4, 2.4], z ∈ [-1.8, 1.6]',
    builtInObjects: ['bàn học gỗ (desk_front)', 'ghế gỗ (chair_spot)', 'tủ sách', 'đèn dầu', 'cửa sổ song gỗ'],
  },
  corridor_night: {
    allowedTimes: ['dusk', 'night'],
    eraTag: 'rural / classical',
    safeBounds: 'x ∈ [-1.4, 1.4], z ∈ [-2.8, 2.4]',
    builtInObjects: ['cửa gỗ (door_front)', 'đèn lồng hành lang', 'hàng cột gỗ'],
  },
  village_yard: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / classical',
    safeBounds: 'x ∈ [-4.8, 4.8], z ∈ [-3.2, 3.2]',
    builtInObjects: ['nhà 3 gian mái ngói', 'sân gạch', 'lu nước (jar_corner)', 'cổng làng', 'hàng tre'],
  },
  alley_fog: {
    allowedTimes: ['dusk', 'night'],
    eraTag: 'urban / transitional',
    safeBounds: 'x ∈ [-1.8, 1.8], z ∈ [-3.8, 3.0]',
    builtInObjects: ['xe đẩy hàng cũ (cart_front)', 'dãy nhà phố hẻm', 'đèn đường vàng'],
  },
  market_edge: {
    allowedTimes: ['day', 'dusk'],
    eraTag: 'rural / modern',
    safeBounds: 'x ∈ [-4.2, 4.2], z ∈ [-3.0, 3.0]',
    builtInObjects: ['sạp hàng mái bạt (stall_front)', 'quang gánh', 'dãy nhà mặt phố'],
  },
  bedroom_old: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / classical',
    safeBounds: 'x ∈ [-2.3, 2.3], z ∈ [-1.7, 1.6]',
    builtInObjects: ['giường gỗ màn tuyn', 'rương gỗ', 'tủ đầu giường', 'chiếu cói'],
  },
  cafe_corner: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern',
    safeBounds: 'x ∈ [-2.8, 2.8], z ∈ [-2.0, 2.0]',
    builtInObjects: ['quầy pha chế (counter_front)', 'bàn cà phê & ghế', 'cửa kính mặt tiền'],
  },
  podcast_studio: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern',
    safeBounds: 'x ∈ [-2.2, 2.2], z ∈ [-1.6, 1.6]',
    builtInObjects: ['bàn thu âm trung tâm', 'tấm tiêu âm tường', 'đèn LED studio'],
  },
  classroom_vn: {
    allowedTimes: ['day', 'dusk'],
    eraTag: 'modern',
    safeBounds: 'x ∈ [-3.2, 3.2], z ∈ [-2.2, 2.2]',
    builtInObjects: ['bảng xanh phấn trắng (board_front)', 'bục giảng', 'dãy bàn ghế học sinh'],
  },
  modern_office: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern',
    safeBounds: 'x ∈ [-3.0, 3.0], z ∈ [-2.0, 2.0]',
    builtInObjects: ['bàn làm việc', 'ghế xoay văn phòng', 'cửa kính nhìn ra thành phố'],
  },
  night_street_neon: {
    allowedTimes: ['dusk', 'night'],
    eraTag: 'modern',
    safeBounds: 'x ∈ [-4.5, 4.5], z ∈ [-3.5, 3.5]',
    builtInObjects: ['nhà phố biển hiệu neon', 'vỉa hè & vạch kẻ đường', 'đèn đường'],
  },
  riverside_dock: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / adventure',
    safeBounds: 'x ∈ [-2.6, 2.6], z ∈ [-3.2, 3.0]',
    builtInObjects: ['cầu gỗ bến sông', 'cọc neo dây thừng', 'thuyền nan mui tre đậu sát bến'],
  },
  forest_clearing: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'universal / adventure',
    safeBounds: 'x ∈ [-5.0, 5.0], z ∈ [-4.0, 4.0]',
    builtInObjects: ['rừng thông & cây tán rộng bao quanh', 'tảng đá rêu', 'lều dã ngoại & đống củi'],
  },
  temple_courtyard: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / classical',
    safeBounds: 'x ∈ [-4.8, 4.8], z ∈ [-3.5, 3.5]',
    builtInObjects: ['đình chùa hai tầng mái đao', 'lư hương đá (incense_front)', 'cổng tam quan', 'tường sân'],
  },
  war_battlefield: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'war / historical',
    safeBounds: 'x ∈ [-5.5, 5.5], z ∈ [-4.2, 4.0]',
    builtInObjects: ['công sự bao cát vòng ngoài', 'chướng ngại vật chống tăng', 'chòi canh gỗ', 'ván lót chiến hào'],
  },
  prehistoric_valley: {
    allowedTimes: ['day', 'dusk'],
    eraTag: 'prehistoric',
    safeBounds: 'x ∈ [-5.8, 5.8], z ∈ [-4.5, 4.2]',
    builtInObjects: ['3 đỉnh núi lửa phun nham thạch xa', 'trụ đá bazan', 'rừng dương xỉ cổ đại khổng lồ'],
  },
  tropical_island: {
    allowedTimes: ['day', 'dusk'],
    eraTag: 'ocean / adventure',
    safeBounds: 'x ∈ [-5.5, 5.5], z ∈ [-4.2, 4.0]',
    builtInObjects: ['bãi cát vàng', 'đầm nước xanh ngọc', 'cầu tàu gỗ hướng Bắc', 'rặng dừa nghiêng'],
  },
  kitchen_home: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / daily',
    safeBounds: 'x ∈ [-2.2, 2.3], z ∈ [-1.2, 2.0]',
    builtInObjects: ['kệ bếp & bồn rửa (counter_front)', 'bếp nấu & máy hút mùi', 'tủ lạnh hai cánh', 'bàn ăn gỗ sồi & giỏ hoa quả (chair_spot)'],
  },
  living_room_modern: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / daily',
    safeBounds: 'x ∈ [-2.4, 2.5], z ∈ [-1.4, 2.2]',
    builtInObjects: ['ghế sofa hiện đại (chair_spot)', 'bàn trà mặt kính', 'kệ tivi màn hình lớn (tv_front)', 'đèn sàn vòm đồng'],
  },
  rice_field_farm: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / heritage',
    safeBounds: 'x ∈ [-6.0, 6.0], z ∈ [-5.8, 5.8]',
    builtInObjects: ['ruộng lúa chín bậc thang', 'cây rơm vàng (haystack_spot)', 'bù nhìn nón lá', 'xe bò gỗ', 'chõng tre (chair_spot)'],
  },
  workshop_garage: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / workspace',
    safeBounds: 'x ∈ [-2.6, 2.6], z ∈ [-1.6, 2.4]',
    builtInObjects: ['bàn nguội cơ khí & bảng dụng cụ (workbench_front)', 'cầu nâng thủy lực (lift_bay)', 'tủ đồ nghề đỏ đẩy tay', 'chồng lốp xe'],
  },
  hospital_clinic: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / medical',
    safeBounds: 'x ∈ [-2.2, 2.3], z ∈ [-1.4, 2.2]',
    builtInObjects: ['giường bệnh có thanh chắn (bedside)', 'cây truyền dịch IV', 'máy đo nhịp tim ECG', 'tủ thuốc chữ thập đỏ', 'bàn tư vấn bác sĩ (chair_spot)'],
  },
  train_station: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / transport',
    safeBounds: 'x ∈ [-4.2, -0.9], z ∈ [-7.5, 7.5]',
    builtInObjects: ['sân ga vạch vàng & đường ray thép', 'đồng hồ nhà ga cổ điển', 'quầy bán vé (ticket_front)', 'ghế chờ sân ga (chair_spot)'],
  },
  underwater_reef: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'ocean / underwater',
    safeBounds: 'x ∈ [-6.2, 6.2], z ∈ [-5.8, 6.2]',
    builtInObjects: ['vòm đá san hô (coral_arch)', 'rương kho báu chìm (treasure_front)', 'cụm san hô rực rỡ', 'hải quỳ phát sáng', 'rừng tảo bẹ'],
  },
  city_street_day: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / urban',
    safeBounds: 'x ∈ [-2.8, 2.8], z ∈ [-8.0, 8.0]',
    builtInObjects: ['trạm chờ xe buýt kính (bus_stop_front)', 'cột đèn giao thông 3 màu', 'quầy cà phê vỉa hè', 'ghế vỉa hè (chair_spot)'],
  },
  park_garden: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / nature',
    safeBounds: 'x ∈ [-6.0, 6.0], z ∈ [-5.8, 6.0]',
    builtInObjects: ['đài phun nước đá (fountain_front)', 'nhà chòi lục giác', 'bồn hoa rực rỡ', 'ghế đá công viên (chair_spot)'],
  },
  mountain_pass: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'adventure / highland',
    safeBounds: 'x ∈ [-4.2, 4.2], z ∈ [-6.8, 6.8]',
    builtInObjects: ['cung đường đèo vách đá & thung lũng', 'điểm ngắm cảnh kính viễn vọng (overlook_spot)', 'cột mốc cây số (milestone_spot)', 'hộ lan đường đèo'],
  },
  rooftop_skyline: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / urban / lifestyle',
    safeBounds: 'x ∈ [-5.2, 5.2], z ∈ [-4.0, 5.0]',
    builtInObjects: ['lan can ngắm đường chân trời (overlook_edge)', 'khu sofa lounge & bàn lò sưởi (lounge_spot)', 'quầy bar sân thượng (bar_front)', 'giàn đèn dây ngoài trời'],
  },
  martial_arts_dojo: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'traditional / martial_arts',
    safeBounds: 'x ∈ [-2.3, 2.4], z ∈ [-1.5, 2.1]',
    builtInObjects: ['thảm tỷ võ giữa võ đường (center)', 'giá binh khí cổ', 'mộc nhân luyện quyền (dummy_front)', 'trống trận võ đường'],
  },
  gym_boxing_ring: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / sports / fitness',
    safeBounds: 'x ∈ [-2.4, 2.5], z ∈ [-1.5, 2.1]',
    builtInObjects: ['sàn võ đài boxing (center)', 'bao cát hạng nặng (bag_station)', 'giá tạ tay chrome', 'ghế đẩy tạ Olympic', 'cọc góc đài đỏ xanh'],
  },
  ancient_palace: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'historical / imperial',
    safeBounds: 'x ∈ [-6.0, 6.0], z ∈ [-1.0, 7.2]',
    builtInObjects: ['bình phong rồng vàng hoàng triều (throne_front)', 'điện hoàng cung hai tầng mái vàng', 'cặp đỉnh đồng lớn', 'hàng cờ phướn son đỏ'],
  },
  cyber_lab_sci_fi: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'sci_fi / tech / futuristic',
    safeBounds: 'x ∈ [-2.3, 2.4], z ∈ [-1.4, 2.1]',
    builtInObjects: ['trạm điều khiển hologram cyan (holo_station)', 'buồng năng lượng kính trụ (cryo_bay)', 'tủ máy chủ AI phát sáng'],
  },
  tra_da_via_he: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / vietnam_street',
    safeBounds: 'x ∈ [-2.4, 2.4], z ∈ [-7.5, 7.5]',
    builtInObjects: ['quầy trà đá vỉa hè bạt sọc biển hiệu "TRÀ ĐÁ MÉO CAM" kèm tủ kính hướng dương, phích Rạng Đông & thùng đá (stall_front)', 'biển đứng vỉa hè "TRÀ ĐÁ MÉO CAM" (sign_spot)', '8 bộ bàn ghế nhựa xanh/đỏ/ngọc uống trà đá & hướng dương trải dọc vỉa hè (east_table)', 'xe máy cổ đậu bên lề', 'cây xanh bồn gạch tỏa bóng mát sát bức tường vàng cổ điển'],
  },
  quan_pho_dem: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / vietnam_street',
    safeBounds: 'x ∈ [-2.1, 2.4], z ∈ [-1.4, 2.2]',
    builtInObjects: ['tủ kính phở gia truyền & nồi nước dùng bốc khói (pho_counter)', 'bảng thực đơn PHỞ BÒ GIA TRUYỀN', 'bàn inox & ghế nhựa xanh đỏ (table_seat)', 'lọ tương ớt, dấm tỏi & ống đũa'],
  },
  tiem_tap_hoa_vn: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / vietnam_street',
    safeBounds: 'x ∈ [-2.0, 2.2], z ∈ [-1.3, 2.1]',
    builtInObjects: ['quầy kính tạp hóa & cân Nhơn Hòa đỏ (counter_front)', 'kệ mì gói bánh kẹo đầy màu sắc (snack_aisle)', 'tủ mát nước ngọt', 'biển hiệu TẠP HÓA TỔNG HỢP'],
  },
  ben_do_que: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'rural / vietnam_heritage',
    safeBounds: 'x ∈ [-4.2, 4.2], z ∈ [-6.2, 7.2]',
    builtInObjects: ['cây đa cổ thụ rủ rễ (banyan_shade)', 'chòi lá nghỉ chân uống chè xanh (hut_front)', 'chiếc đò gỗ mui tre neo bến (ferry_edge)', 'biển gỗ BẾN ĐÒ QUÊ'],
  },
  endless_highway: {
    allowedTimes: ['day', 'dusk', 'night'],
    eraTag: 'modern / outdoor_highway',
    safeBounds: 'x ∈ [-5.4, 5.4], z ∈ [-8.5, 8.5]',
    builtInObjects: ['đại lộ 2 làn kẻ vạch vàng bất tận (center, horizon_north)', 'hộ lan thép hai bên (roadside_left, roadside_right)', 'cột mốc cây số & biển chỉ đường', 'đồng cỏ xanh rộng mở tối ưu góc máy drone_pullback'],
  },
};

function inferCharacterEraAndVoice(id: string, name: string): { eraTag: string; voiceHint: string } {
  const lower = `${id} ${name}`.toLowerCase();
  if (id === 'host_meocam') {
    return { eraTag: 'universal (MC dẫn truyện)', voiceHint: 'Nam/Trung tính · hoạt bát, thân thiện, dẫn chuyện mạch lạc' };
  }
  if (lower.includes('bo_doi') || lower.includes('chien_si') || lower.includes('linh')) {
    return { eraTag: 'war / historical', voiceHint: 'Nam trưởng thành · trầm ấm, dứt khoát, hào sảng' };
  }
  if (lower.includes('vo_si') || lower.includes('luc_si') || lower.includes('dai_ca') || lower.includes('ho_xam')) {
    return { eraTag: 'modern / martial_arts', voiceHint: 'Nam trầm nội lực · dứt khoát, uy nghiêm, bản lĩnh' };
  }
  if (lower.includes('lao') || lower.includes('ong_') || lower.includes('cu_')) {
    return { eraTag: 'rural / classical', voiceHint: 'Nam cao tuổi · trầm khàn, chậm rãi, giàu trải nghiệm' };
  }
  if (lower.includes('ba_')) {
    return { eraTag: 'rural / classical', voiceHint: 'Nữ cao tuổi · ấm áp, dịu dàng, truyền cảm' };
  }
  if (lower.includes('be_') || lower.includes('nhoc') || lower.includes('hoc_sinh') || lower.includes('cau_be')) {
    return { eraTag: 'universal', voiceHint: 'Thiếu nhi / Học sinh · trong trẻo, nhanh nhẹn, hồn nhiên' };
  }
  if (lower.includes('co_') || lower.includes('chi_') || lower.includes('nu_') || lower.includes('me_')) {
    return { eraTag: 'modern / rural', voiceHint: 'Nữ trưởng thành · rõ ràng, giàu cảm xúc' };
  }
  if (
    lower.includes('dev') ||
    lower.includes('bac_si') ||
    lower.includes('van_phong') ||
    lower.includes('barista') ||
    lower.includes('canh_sat') ||
    lower.includes('shipper') ||
    lower.includes('giao_vien')
  ) {
    return { eraTag: 'modern', voiceHint: 'Trưởng thành hiện đại · tự tin, rõ ràng, tiết tấu vừa phải' };
  }
  return { eraTag: 'rural / universal', voiceHint: 'Trưởng thành · giọng kể tự nhiên, rõ chữ' };
}

const OBJECT_INTERACTION_GUIDE: ReadonlyArray<{
  id: Character3DInteraction;
  labelVi: string;
  descriptionVi: string;
}> = [
  {
    id: 'none',
    labelVi: 'Đặt cố định trong cảnh',
    descriptionVi: 'Đặt vật thể 3D tại tọa độ (x, y, z) với góc xoay rot và hoạt ảnh anim',
  },
  {
    id: 'hold_in_hand',
    labelVi: 'Cầm trên tay nhân vật',
    descriptionVi: 'Gắn trực tiếp vật thể 3D vào tay phải của speaker hoặc partner (dụng cụ, đồ vật nhỏ)',
  },
  {
    id: 'sit_on',
    labelVi: 'Nhân vật ngồi lên vật thể',
    descriptionVi: 'Khớp chiều cao mặt ghế/sofa/xe để nhân vật ngồi trực tiếp lên vật thể 3D',
  },
  {
    id: 'walk_and_interact',
    labelVi: 'Đi tới và tương tác',
    descriptionVi: 'Nhân vật tự bước tới sát vật thể 3D, vươn tay kích hoạt/chạm vào vật thể',
  },
  {
    id: 'look_at',
    labelVi: 'Quay đầu nhìn vật thể',
    descriptionVi: 'Nhân vật quay mặt và hướng ánh mắt nhìn về phía vật thể 3D trong khung hình',
  },
  {
    id: 'follow_character',
    labelVi: 'Đi theo nhân vật',
    descriptionVi: 'Vật thể/thú cưng tự động đi theo sát bên cạnh speaker hoặc partner',
  },
  {
    id: 'ride_on',
    labelVi: 'Cưỡi lên động vật/xe 2 bánh',
    descriptionVi: 'Nhân vật ngồi dạng chân lên yên ngựa/xe máy/xe đạp với IK hai tay giữ dây cương/tay lái',
  },
  {
    id: 'drive',
    labelVi: 'Lái phương tiện 3D',
    descriptionVi: 'Nhân vật ngồi trong khoang lái cầm vô lăng và di chuyển đồng bộ theo đường đi to=(x,z) của xe',
  },
  {
    id: 'pet',
    labelVi: 'Vuốt ve động vật',
    descriptionVi: 'Nhân vật bước tới gần, tự động cúi/khom phù hợp chiều cao thú cưng và đưa tay vuốt ve',
  },
  {
    id: 'feed',
    labelVi: 'Cho động vật ăn',
    descriptionVi: 'Nhân vật bước tới gần, đưa thức ăn cho thú cưng và kích hoạt hoạt ảnh phản hồi của động vật',
  },
];

const VERB_GUIDE_DETAILS: Readonly<
  Record<InteractionVerb, { syntax: string; descriptionVi: string }>
> = {
  // Legacy 13 Verbs
  walk_to: {
    syntax: 'walk_to(chair_spot)',
    descriptionVi: 'Đi bộ tự nhiên tới Stage Mark hoặc vị trí ghế/bàn/cửa',
  },
  sit: {
    syntax: 'sit(chair_spot)',
    descriptionVi: 'Ngồi xuống ghế khớp chiều cao mặt ghế, gối gập 90°, chân bám sàn (giữ tư thế ngồi tới khi gọi stand_up hoặc đổi @scene)',
  },
  stand_up: {
    syntax: 'stand_up(chair_approach)',
    descriptionVi: 'Đứng dậy khỏi ghế/tư thế quỳ/nằm (CHỈ gọi sau khi đã sit/kneel/lie_down trong cùng @scene)',
  },
  pick_up: {
    syntax: 'pick_up(tea_cup)',
    descriptionVi: 'Vươn tay cầm đạo cụ từ bàn (tự ẩn bản bàn & gắn vào tay nhân vật; bắt buộc khai báo trong visual=)',
  },
  drink: {
    syntax: 'drink(tea_cup)',
    descriptionVi: 'Đưa cốc lên miệng, nghiêng nhấp (hạ mực nước trong cốc) rồi hạ tay',
  },
  put_down: {
    syntax: 'put_down(tea_cup)',
    descriptionVi: 'Đặt trả đạo cụ xuống bàn đúng tọa độ và giải phóng tay nhân vật',
  },
  read: {
    syntax: 'read(open_book)',
    descriptionVi: 'Nâng sách/thư/tài liệu ngang tầm mắt, lia đầu đọc',
  },
  hold: {
    syntax: 'hold(oil_lamp)',
    descriptionVi: 'Cầm giữ đạo cụ ổn định trên tay phải',
  },
  carry: {
    syntax: 'carry(ceramic_teapot)',
    descriptionVi: 'Mang đạo cụ theo khi di chuyển hoặc đứng chờ',
  },
  open_door: {
    syntax: 'open_door(wooden_door)',
    descriptionVi: 'Vươn tay mở cánh cửa xoay quanh bản lề',
  },
  point_at: {
    syntax: 'point_at(wooden_door)',
    descriptionVi: 'Chỉ tay nhấn mạnh về phía mục tiêu hoặc đối tác',
  },
  hand_over: {
    syntax: 'hand_over(letter)',
    descriptionVi: 'Trao đạo cụ từ tay người nói sang tay nhân vật partner (cần có partner=)',
  },
  look_at: {
    syntax: 'look_at(partner)',
    descriptionVi: 'Quay đầu và hướng ánh mắt nhìn đối tượng hoặc partner',
  },
  // Phase 1 Locomotion & Posture Verbs (8)
  run_to: {
    syntax: 'run_to(door_front)',
    descriptionVi: 'Chạy nhanh tới Stage Mark hoặc vị trí mục tiêu kèm bụi chân',
  },
  turn_to: {
    syntax: 'turn_to(partner)',
    descriptionVi: 'Xoay người mượt mà hướng mặt về phía nhân vật hoặc vật thể',
  },
  kneel: {
    syntax: 'kneel(center)',
    descriptionVi: 'Quỳ xuống một gối tại vị trí hiện tại hoặc mark chỉ định',
  },
  lie_down: {
    syntax: 'lie_down(center)',
    descriptionVi: 'Nằm xuống nghỉ ngơi trên sàn hoặc giường',
  },
  bow: {
    syntax: 'bow(partner)',
    descriptionVi: 'Cúi đầu chào lễ phép hướng về đối tác hoặc khán giả',
  },
  stand: {
    syntax: 'stand(center)',
    descriptionVi: 'Chuyển về tư thế đứng thẳng ổn định tại chỗ',
  },
  crouch: {
    syntax: 'crouch(center)',
    descriptionVi: 'Hạ thấp trọng tâm ngồi xổm quan sát gần mặt đất',
  },
  jump: {
    syntax: 'jump(center)',
    descriptionVi: 'Bật nhảy tại chỗ lên cao rồi tiếp đất mềm',
  },
  // Phase 1 Social & Expressive Verbs (6)
  wave: {
    syntax: 'wave(partner)',
    descriptionVi: 'Vẫy tay chào thân thiện về phía đối tác',
  },
  nod: {
    syntax: 'nod(partner)',
    descriptionVi: 'Gật đầu xác nhận/đồng ý rõ ràng',
  },
  clap: {
    syntax: 'clap(partner)',
    descriptionVi: 'Vỗ tay tán thưởng nhiệt tình',
  },
  hug: {
    syntax: 'hug(partner)',
    descriptionVi: 'Bước lại gần và ôm đối tác thân tình (cần partner=)',
  },
  shake_hand: {
    syntax: 'shake_hand(partner)',
    descriptionVi: 'Bắt tay giao tiếp hai chiều với đối tác (cần partner=)',
  },
  high_five: {
    syntax: 'high_five(partner)',
    descriptionVi: 'Đập tay ăn mừng hai chiều với đối tác (cần partner=)',
  },
  // Phase 1 Object, Animal & Vehicle IK Verbs (17)
  pet: {
    syntax: 'pet(animal_corgi_dog)',
    descriptionVi: 'Bước tới gần, cúi người vuốt ve thú cưng/động vật',
  },
  feed: {
    syntax: 'feed(animal_corgi_dog)',
    descriptionVi: 'Đưa thức ăn cho thú cưng/động vật',
  },
  ride_on: {
    syntax: 'ride_on(vehicle_motorbike)',
    descriptionVi: 'Ngồi dạng chân lên yên ngựa hoặc xe hai bánh, hai tay giữ dây cương/tay lái',
  },
  drive: {
    syntax: 'drive(vehicle_sedan_car)',
    descriptionVi: 'Ngồi ghế lái điều khiển vô lăng phương tiện bằng hai tay',
  },
  dismount: {
    syntax: 'dismount(center)',
    descriptionVi: 'Bước xuống khỏi xe hoặc động vật về lại tư thế đứng trên sàn',
  },
  push: {
    syntax: 'push(cart_front)',
    descriptionVi: 'Dùng hai tay tì lực đẩy vật thể về phía trước',
  },
  pull: {
    syntax: 'pull(cart_front)',
    descriptionVi: 'Dùng hai tay nắm và kéo vật thể về phía mình',
  },
  throw: {
    syntax: 'throw(tea_cup,partner)',
    descriptionVi: 'Ném đạo cụ theo quỹ đạo parabol vật lý (`ThrowPhysics3D`), xoay trên không và nảy giảm chấn trên sàn/bàn',
  },
  catch: {
    syntax: 'catch(tea_cup)',
    descriptionVi: 'Đưa hai tay đón bắt đạo cụ đang bay tới từ quỹ đạo `ThrowPhysics3D`',
  },
  receive: {
    syntax: 'receive(letter)',
    descriptionVi: 'Đưa tay đón nhận đạo cụ từ đối tác',
  },
  eat: {
    syntax: 'eat(rice_bowl_chopsticks)',
    descriptionVi: 'Đưa thức ăn từ bát/đĩa lên miệng theo nhịp tự nhiên',
  },
  play: {
    syntax: 'play(partner)',
    descriptionVi: 'Tương tác vui chơi năng động với đạo cụ, thú cưng hoặc đối tác',
  },
  write: {
    syntax: 'write(notebook)',
    descriptionVi: 'Cúi đầu viết tay trên sổ/giấy với cử động cổ tay tinh tế',
  },
  sweep: {
    syntax: 'sweep(center)',
    descriptionVi: 'Cầm chổi quét dọn sàn qua lại bằng hai tay',
  },
  dig: {
    syntax: 'dig(center)',
    descriptionVi: 'Dùng hai tay cầm xẻng/cuốc đào đất theo nhịp',
  },
  cut: {
    syntax: 'cut(center)',
    descriptionVi: 'Cắt/thái vật liệu đều tay trên mặt bàn',
  },
  photograph: {
    syntax: 'photograph(partner)',
    descriptionVi: 'Đưa máy ảnh lên ngang mắt căn góc chụp mục tiêu',
  },
  // Universal cinematic physical interaction verbs (6)
  roll: {
    syntax: 'roll(prop_soccer_ball,partner)',
    descriptionVi: 'Cúi thấp đẩy vật thể lăn trên sàn theo vật lý ma sát với góc xoay lăn thực tế, kết hợp tốt với `track=` và `cam=low_angle`',
  },
  inspect: {
    syntax: 'inspect(tea_cup)',
    descriptionVi: 'Nâng vật thể ngang tầm mắt bằng cả hai tay, nghiêng xoay quan sát tò mò (IK hai tay đồng bộ ánh nhìn)',
  },
  strike: {
    syntax: 'strike(wooden_club,prop_ammo_crate)',
    descriptionVi: 'Vung lấy đà từ trên cao rồi giáng xuống mục tiêu kèm hiệu ứng va chạm `impact_star` và rung chấn động camera tự động',
  },
  hide_behind: {
    syntax: 'hide_behind(prop_ammo_crate)',
    descriptionVi: 'Lách nhanh ra sau vật cản/đạo cụ và cúi rạp người phòng thủ',
  },
  peek: {
    syntax: 'peek(partner)',
    descriptionVi: 'Nhô nhẹ và nghiêng đầu ló mặt quan sát thận trọng quanh vật cản',
  },
  fall_over: {
    syntax: 'fall_over()',
    descriptionVi: 'Mất đà ngã bật ra sàn kèm khói bụi, sao choáng và rung nhẹ khi tiếp đất',
  },
  steer: {
    syntax: 'steer(vehicle_sedan_car)',
    descriptionVi: 'Đặt hai tay ở tư thế 10-2 đánh lái vô-lăng nhịp nhàng trong khoang lái rỗng, đồng bộ hướng chuyển động xe',
  },
  buckle: {
    syntax: 'buckle(vehicle_sedan_car)',
    descriptionVi: 'Vươn tay trái kéo dây đai an toàn chéo ngực và bấm khóa vào chốt ghế',
  },
  operate: {
    syntax: 'operate(vehicle_sedan_car)',
    descriptionVi: 'Thao tác cơ khí chính xác hai tay (vặn bu-lông, lắp phụ kiện, bấm nút bảng điều khiển)',
  },
  pull_cord: {
    syntax: 'pull_cord(prop_window_blinds)',
    descriptionVi: 'Vươn tay nắm dây kéo rèm sáo cửa sổ hoặc dây giật công tắc kéo xuống mượt mà',
  },
  plant: {
    syntax: 'plant(plant_ancient_tree)',
    descriptionVi: 'Cúi thấp gieo hạt, vỗ đất trồng cây kèm bụi đất 3D tự động',
  },
  climb: {
    syntax: 'climb(prop_ladder)',
    descriptionVi: 'Leo thang 3D bám chuẩn bậc thang bằng hai tay hai chân và nâng cao độ Y mượt mà',
  },
  hammer: {
    syntax: 'hammer(prop_marquee_arrow)',
    descriptionVi: 'Vung búa nhịp nhàng đóng đinh/lắp biển hiệu kèm hiệu ứng tia va chạm 3D',
  },
  chop: {
    syntax: 'chop(tool_axe,plant_ancient_tree)',
    descriptionVi: 'Cầm rìu hai tay vung mạnh chặt đổ thân cây kèm tia mảnh vụn và lá cây 3D bung tỏa',
  },
  lounge: {
    syntax: 'lounge(prop_lawn_chair)',
    descriptionVi: 'Ngả lưng thoải mái trên ghế xếp nghỉ dưỡng, tay bám đúng tay vịn ghế',
  },
  toss_items: {
    syntax: 'toss_items(prop_lawn_chair)',
    descriptionVi: 'Vung hai tay tung mưa tờ tiền/vật phẩm 3D bay xoay quanh nhân vật',
  },
  // GĐ2 Universal Daily-Life, Bed & Container Verbs (17)
  climb_onto: {
    syntax: 'climb_onto(bed)',
    descriptionVi: 'Trèo lên giường, phản gỗ hoặc bề mặt nâng cao theo chuyển tiếp nhiều bước tự nhiên',
  },
  get_off: {
    syntax: 'get_off(bed)',
    descriptionVi: 'Ngồi dậy ra mép giường/bề mặt rồi bước chân xuống sàn an toàn',
  },
  turn_over: {
    syntax: 'turn_over(side)',
    descriptionVi: 'Trở mình khi đang nằm (ngửa supine, nghiêng side, hoặc sấp prone)',
  },
  cover: {
    syntax: 'cover(blanket)',
    descriptionVi: 'Kéo chăn đắp lên thân trên khi đang nằm nghỉ trên giường',
  },
  uncover: {
    syntax: 'uncover(blanket)',
    descriptionVi: 'Hất/vén chăn ra khỏi người trước khi ngồi dậy hoặc đứng lên',
  },
  wear: {
    syntax: 'wear(hat)',
    descriptionVi: 'Đội hoặc mặc vật phẩm/phụ kiện lên người',
  },
  take_off: {
    syntax: 'take_off(hat)',
    descriptionVi: 'Tháo hoặc cởi phụ kiện/vật phẩm đang đeo trên người',
  },
  open: {
    syntax: 'open(door)',
    descriptionVi: 'Mở cửa, nắp hộp, ngăn kéo hoặc vật chứa trong bối cảnh',
  },
  close: {
    syntax: 'close(door)',
    descriptionVi: 'Đóng cửa, nắp hộp, ngăn kéo hoặc vật chứa trong bối cảnh',
  },
  put_in: {
    syntax: 'put_in(box)',
    descriptionVi: 'Bỏ đạo cụ đang cầm vào bên trong vật chứa hoặc ngăn tủ',
  },
  take_out: {
    syntax: 'take_out(box)',
    descriptionVi: 'Lấy đạo cụ từ bên trong vật chứa hoặc ngăn tủ ra tay',
  },
  switch: {
    syntax: 'switch(lamp)',
    descriptionVi: 'Bật hoặc tắt công tắc đèn, quạt hoặc thiết bị trong phòng',
  },
  close_eyes: {
    syntax: 'close_eyes()',
    descriptionVi: 'Nhắm mắt và giữ trạng thái nhắm xuyên suốt các shot tiếp theo cho tới khi mở mắt',
  },
  open_eyes: {
    syntax: 'open_eyes()',
    descriptionVi: 'Mở mắt trở lại bình thường sau khi nhắm mắt hoặc thức giấc',
  },
  sleep: {
    syntax: 'sleep()',
    descriptionVi: 'Ngủ yên với mí mắt nhắm kín và nhịp thở ngực chậm đều',
  },
  wake_up: {
    syntax: 'wake_up()',
    descriptionVi: 'Thức giấc, mở mắt và tỉnh táo trở lại trên giường hoặc ghế',
  },
  lean_on: {
    syntax: 'lean_on(counter)',
    descriptionVi: 'Tựa vai/khuỷu tay thư thái lên quầy, bàn hoặc vách tường',
  },
};

const FX2D_LABELS_VI: Readonly<Record<Fx2dType, string>> = {
  dust_puff: 'Khói bụi chân bước',
  smoke_curl: 'Làn khói / hơi ấm bốc lên',
  impact_star: 'Tia chớp va chạm / nhấn mạnh',
  speed_lines: 'Vệt tốc độ kịch tính',
  sweat_drop: 'Giọt mồ hôi bối rối',
  anger_vein: 'Gân giận dữ hoạt hình',
  heart: 'Trái tim cảm xúc',
  question: 'Dấu hỏi chấm ngạc nhiên',
  exclaim: 'Dấu chấm than bất ngờ',
  sparkle: 'Lấp lánh ý tưởng / tỏa sáng',
  zzz: 'Chữ Zzz buồn ngủ',
  dizzy_stars: 'Vòng sao 3D quay quanh đầu (xây xẩm choáng váng)',
  tear_stream: 'Dòng nước mắt rơi (khóc xúc động)',
  lightbulb: 'Bóng đèn sáng ý tưởng',
  music_note: 'Nốt nhạc vui tươi / ngân nga',
  broken_heart: 'Trái tim tan vỡ / hụt hẫng',
  gloom_cloud: 'Đám mây u ám trên đầu',
};

const PROP_THEME_LABELS = new Map<string, string>(
  PROP_THEMES.map((t) => [t.id, t.labelVi])
);

const CATEGORY_LABELS = new Map<AssetLibraryCategory, string>(
  ASSET_LIBRARY_CATEGORIES.map((c) => [c.id, c.labelVi])
);

function recommendObjectInteraction(asset: StudioAsset): Character3DInteraction {
  if (asset.category === 'animals') return 'follow_character';
  if (asset.category === 'tools' || asset.assetId === 'prop_military_helmet') return 'hold_in_hand';
  if (
    asset.category === 'furniture' &&
    (asset.assetId.includes('chair') ||
      asset.assetId.includes('sofa') ||
      asset.assetId.includes('bench') ||
      asset.assetId.includes('stool'))
  ) {
    return 'sit_on';
  }
  if (asset.category === 'equipment' || asset.category === 'props') return 'walk_and_interact';
  return 'none';
}

function buildObject3DSnippet(asset: StudioAsset): string {
  const interact = recommendObjectInteraction(asset);
  const anim = asset.animationList[1] ?? asset.animationList[0] ?? 'idle';
  if (interact === 'follow_character') {
    return `@object ${asset.assetId} x=1.1 z=0.4 scale=1.0 anim=walk interact=follow_character actor=speaker`;
  }
  if (interact === 'hold_in_hand') {
    return `@object ${asset.assetId} x=0 z=0 scale=1.0 anim=interact interact=hold_in_hand actor=speaker`;
  }
  if (interact === 'sit_on') {
    return `@object ${asset.assetId} x=-0.55 z=-0.15 scale=1.0 rot=15 anim=idle interact=sit_on actor=speaker`;
  }
  if (interact === 'walk_and_interact') {
    return `@object ${asset.assetId} x=1.0 z=0.35 scale=1.0 anim=${anim} interact=walk_and_interact actor=speaker`;
  }
  return `@object ${asset.assetId} x=1.4 z=-0.6 scale=1.0 rot=0 anim=${anim} interact=none`;
}

function buildDefaultLineSnippet(speakerId: string, propId = 'host'): string {
  return `{#L001 mood=neutral speaker=${speakerId} cam=readable_action visual=${propId} action=talk} Lời thoại tại đây.`;
}

function buildPropActionSnippet(prop: InteractivePropMeta): string {
  if (prop.kind === 'seat') {
    return `{#L001 mood=neutral speaker=host_meocam cam=readable_action visual=wooden_chair action=walk act=walk_to(chair_spot);sit(chair_spot);stand_up(chair_approach)} Ngồi xuống nghỉ một chút rồi đứng dậy đi tiếp.`;
  }
  if (prop.kind === 'door') {
    return `{#L001 mood=dramatic speaker=host_meocam cam=readable_action visual=wooden_door action=walk act=walk_to(door_front);open_door(wooden_door) sfx=door_creak} Cánh cửa từ từ hé mở.`;
  }
  if (prop.kind === 'drinkware') {
    return `{#L001 mood=neutral speaker=host_meocam cam=reaction visual=${prop.id} action=hold act=pick_up(${prop.id});drink(${prop.id});put_down(${prop.id})} Nhấp một ngụm thật chậm rãi.`;
  }
  if (prop.kind === 'readable') {
    return `{#L001 mood=neutral speaker=host_meocam cam=insert visual=${prop.id} action=hold act=pick_up(${prop.id});read(${prop.id});put_down(${prop.id})} Đọc kỹ từng dòng chữ trên trang giấy.`;
  }
  return `{#L001 mood=neutral speaker=host_meocam cam=readable_action visual=${prop.id} action=hold act=pick_up(${prop.id});hold(${prop.id})} Cầm lấy ${prop.labelVi.toLowerCase()} trên tay.`;
}

export function buildAgentGuideData(params: {
  workspace: ProjectWorkspaceState;
  sfxCatalog: AudioCatalog;
  bgmCatalog: AudioCatalog;
  voiceProfiles: VoiceProfilesCatalog;
}): AgentGuideData {
  const { workspace, sfxCatalog, bgmCatalog, voiceProfiles } = params;

  // 1. Characters (Custom -> Stage Presets -> Workshop Archetypes, deduplicated by ID)
  const seenCharIds = new Set<string>();
  const characters: AgentGuideCharacterItem[] = [];

  const pushWorkshopChar = (
    spec: CharacterWorkshopSpec,
    source: 'custom' | 'stage_preset' | 'archetype'
  ) => {
    if (seenCharIds.has(spec.id)) return;
    seenCharIds.add(spec.id);
    const meta = inferCharacterEraAndVoice(spec.id, spec.name);
    characters.push({
      id: spec.id,
      name: spec.name,
      source,
      summary: `${spec.bodyType} · ${spec.outfit} · ${spec.headwear}`,
      eraTag: meta.eraTag,
      voiceHint: meta.voiceHint,
      insertSnippet: buildDefaultLineSnippet(spec.id),
    });
  };

  for (const saved of workspace.customCharacters) {
    pushWorkshopChar(saved.spec, 'custom');
  }
  const stagePresetIds = new Set(CHARACTER_PRESETS.map((c) => c.id));
  for (const preset of CHARACTER_PRESETS) {
    if (seenCharIds.has(preset.id)) continue;
    seenCharIds.add(preset.id);
    const meta = inferCharacterEraAndVoice(preset.id, preset.name);
    characters.push({
      id: preset.id,
      name: preset.name,
      source: 'stage_preset',
      summary: `${preset.archetype} · ${preset.outfit.top} · ${preset.hair_or_hat.id}`,
      eraTag: meta.eraTag,
      voiceHint: meta.voiceHint,
      insertSnippet: buildDefaultLineSnippet(preset.id),
    });
  }
  for (const arch of CHARACTER_ARCHETYPES) {
    pushWorkshopChar(arch, stagePresetIds.has(arch.id) ? 'stage_preset' : 'archetype');
  }

  // 2. Scenes — unified V3-only pipeline (36 canonical scenes)
  const scenes: AgentGuideSceneItem[] = ALL_SCENE_SPECS_V3.map((v3) => {
    const marks = v3.stageMarks.map((m) => m.id);
    const defaultTime: 'day' | 'dusk' | 'night' =
      v3.id.includes('night') || v3.id.includes('fog')
        ? 'night'
        : v3.id.includes('dusk') || v3.id.includes('temple') || v3.id === 'war_battlefield'
          ? 'dusk'
          : 'day';
    const extra = SCENE_META_EXTRAS[v3.id];
    return {
      id: v3.id,
      label: v3.titleVi,
      kind: 'v3_scene' as const,
      defaultTime,
      allowedTimes: extra?.allowedTimes ?? ['day', 'dusk', 'night'],
      eraTag: extra?.eraTag ?? 'universal',
      safeBounds: extra?.safeBounds ?? 'x ∈ [-3.5, 3.5], z ∈ [-3.0, 3.0]',
      builtInObjects: extra?.builtInObjects ?? [],
      stageMarks: marks,
      insertSnippet: `## @scene ${v3.id} time=${defaultTime}`,
    };
  });

  // 3. All 9 Camera Angles (SSOT: CAMERA_INTENT_IDS)
  const cameras: AgentGuideCameraItem[] = CAMERA_INTENT_IDS.map((cam) => ({
    id: cam,
    labelVi: CAMERA_GUIDE_DETAILS[cam].labelVi,
    descriptionVi: CAMERA_GUIDE_DETAILS[cam].descriptionVi,
    preconditionVi: CAMERA_GUIDE_DETAILS[cam].preconditionVi,
    insertSnippet: `{#L001 mood=neutral speaker=host_meocam cam=${cam} visual=host action=talk} Khung hình góc ${CAMERA_GUIDE_DETAILS[cam].labelVi.toLowerCase()}.`,
  }));

  // 4. All Shared 3D Objects (built-in + custom session objects)
  const mergedObjects = mergeAssetCatalog(workspace.customAssets);
  const objects3d: AgentGuideObject3DItem[] = mergedObjects.map((asset) => ({
    id: asset.assetId,
    name: asset.name,
    category: asset.category,
    categoryLabel: CATEGORY_LABELS.get(asset.category) ?? asset.category,
    subCategory: asset.subCategory,
    animations: asset.animationList,
    defaultInteract: recommendObjectInteraction(asset),
    insertSnippet: buildObject3DSnippet(asset),
  }));

  // 5. All Interactive Hand/Scene Props
  const props: AgentGuidePropItem[] = INTERACTIVE_PROP_CATALOG.map((prop) => ({
    id: prop.id,
    labelVi: prop.labelVi,
    kind: prop.kind,
    themeLabel: PROP_THEME_LABELS.get(prop.theme) ?? prop.theme,
    verbs: prop.supportedVerbs,
    insertSnippet: buildPropActionSnippet(prop),
  }));

  // 6. All Interaction Verbs (SSOT: ACT_VERBS)
  const verbs: AgentGuideVerbItem[] = ACT_VERBS.map((verb) => ({
    verb,
    syntax: VERB_GUIDE_DETAILS[verb].syntax,
    descriptionVi: VERB_GUIDE_DETAILS[verb].descriptionVi,
  }));

  // 7. Mood -> Allowed Actions (SSOT: MOOD_IDS)
  const moodActions = MOOD_IDS.map((mood) => ({
    mood,
    actions: TOKENS.moodActions[mood],
  }));

  // 8. 2D/3D FX (SSOT: FX_IDS)
  const fxTypes = FX_IDS.map((id) => ({
    id,
    labelVi: FX2D_LABELS_VI[id],
  }));

  return {
    projectName: workspace.projectName,
    characters,
    scenes,
    cameras,
    objects3d,
    props,
    verbs,
    moodActions,
    fxTypes,
    sfxIds: sfxCatalog.items.map((item) => ({
      id: item.id,
      tags: item.tags,
      durationSec: item.duration_sec,
    })),
    bgmIds: bgmCatalog.items.map((item) => ({
      id: item.id,
      tags: item.tags,
      durationSec: item.duration_sec,
    })),
    supportedVoiceTags: voiceProfiles.supported_tags,
  };
}

/**
 * Sample 1 (Starter Script) — 0 errors, 0 warnings.
 * Demonstrates: valid character IDs (ba_lao), visual=a+b, universal chair_spot/chair_approach,
 * proper sit->stand_up continuity inside the same scene, @bgm, @transition, @object, follow_character, look_at.
 */
export function createAgentStarterScript(params?: {
  slug?: string;
  title?: string;
  primarySpeakerId?: string;
  partnerId?: string;
  sceneId?: string;
}): string {
  const slug = params?.slug ?? 'truyen-tra-chieu-studio';
  const title = params?.title ?? 'Chén trà chiều trong gian nhà xưa';
  const speaker = params?.primarySpeakerId ?? 'host_meocam';
  const partner = params?.partnerId ?? 'ong_giao';
  const scene = params?.sceneId ?? 'old_study';

  return `---
slug: ${slug}
title: "${title}"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản gốc từ Studio 3D"]
target_duration_sec: 30
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L004, title: "Bước vào gian phòng, nhấp trà cùng chú chó Corgi" }
---

## @scene ${scene} time=dusk
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.25 z=0.45 scale=0.95 anim=walk interact=follow_character actor=speaker
@object furn_table_lamp x=-1.1 z=-0.4 scale=0.9 anim=activate interact=none
{#L001 mood=neutral speaker=${speaker} partner=${partner} extras=ba_lao cam=establishing_wide visual=tea_cup action=walk act=walk_to(chair_spot);sit(chair_spot) sfx=footsteps_wood} Chiều nay gió se lạnh, [thở dài] ta cứ ngồi xuống đây nghỉ một chút đã.
{#L002 mood=witty speaker=${speaker} partner=${partner} extras=ba_lao cam=reaction visual=oil_lamp+tea_cup action=hold act=pick_up(tea_cup);drink(tea_cup);put_down(tea_cup) fx=smoke_curl} Chén trà sen còn bốc khói ấm, nhấp một ngụm là thấy lòng [cười nhẹ] dịu lại ngay.
{#L003 mood=dramatic speaker=${partner} partner=${speaker} cam=ots visual=letter action=hold act=pick_up(letter);read(letter);hand_over(letter) fx=sparkle sfx=paper_rustle} Nhưng khoan đã, [nhấn mạnh] bức thư vừa gửi tới này lại nhắc đến một bí mật cũ.

## @scene cafe_corner time=day
@transition fade
@bgm bgm_modern_lofi
@object animal_tabby_cat x=1.15 z=0.35 scale=0.9 anim=idle interact=look_at actor=speaker
@object vehicle_motorbike x=-2.1 z=-1.1 scale=1.0 rot=25 anim=idle interact=none
{#L004 mood=neutral speaker=${speaker} partner=${partner} cam=readable_action visual=coffee_mug action=walk act=walk_to(chair_spot);sit(chair_spot);pick_up(coffee_mug);drink(coffee_mug) sfx=crowd_chatter} Sang quán cà phê góc phố cho thoáng nào — câu chuyện này còn dài lắm đấy!
`;
}

/**
 * Sample 2 — Historical battlefield (non-graphic, all-ages).
 * Demonstrates: low_angle, high_angle, insert, reveal_pullback, @move_object, @remove_object,
 * to=(x,z) speed=, sad + intense + dramatic moods, multiple extras, pause=, multi fx/sfx, narrator VO.
 */
export function createBattlefieldSampleScript(): string {
  return `---
slug: ky-uc-chien-hao-binh-minh
title: "Ký ức chiến hào lúc bình minh"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản lịch sử phi bạo lực từ Studio 3D"]
target_duration_sec: 32
bgm: bgm_battle_epic
language: vi
highlights:
  - { id: h1, from: L001, to: L004, title: "Đoàn quân giữ vững tuyến phòng thủ lúc bình minh" }
---

## @scene war_battlefield time=dusk
@bgm bgm_battle_epic
@object vehicle_battle_tank x=-2.8 z=-1.6 scale=1.0 rot=20 anim=move interact=none to=(-0.9,-1.2) speed=0.8
@object tool_military_binoculars x=0 z=0 scale=1.0 anim=interact interact=hold_in_hand actor=speaker
{#L001 mood=dramatic speaker=narrator cam=establishing_wide visual=host action=neutral pause=1.2 sfx=wind_night,explosion_distant} Bình minh vừa hé phía chân trời, cả tuyến phòng thủ bao cát đã vào vị trí sẵn sàng.
{#L002 mood=intense speaker=nguoi_linh partner=host_meocam extras=ong_giao,be_ti cam=low_angle visual=compass_pocket action=point act=pick_up(compass_pocket);hold(compass_pocket) fx=exclaim,speed_lines sfx=footsteps_stone} Giữ vững đội hình! Quan sát kỹ hướng Bắc và báo tin ngay khi đoàn xe tiếp cận!
@move_object vehicle_battle_tank to=(0.2,-1.1) speed=1.0
{#L003 mood=dramatic speaker=host_meocam partner=nguoi_linh cam=insert visual=letter action=hold act=pick_up(letter);read(letter);put_down(letter) fx=sparkle sfx=paper_rustle} Bức mật thư chỉ huy vừa gửi tới: nhiệm vụ của chúng ta là bảo vệ đoàn dân công rút lui an toàn.
@remove_object tool_military_binoculars
{#L004 mood=sad speaker=nguoi_linh partner=host_meocam cam=high_angle visual=host action=talk pause=1.0 fx=sweat_drop sfx=wind_night} [thở dài] Hòa bình chẳng tự nhiên mà có — mỗi bước chân hôm nay đều vì ngày mai bình yên.
{#L005 mood=neutral speaker=host_meocam cam=reveal_pullback visual=host action=neutral} Câu chuyện lịch sử ấy vẫn luôn nhắc nhở thế hệ hôm nay biết trân trọng từng phút giây hòa bình.
`;
}

/**
 * Sample 3 — Prehistoric & Tropical Island adventure + modern comedy pacing.
 * Demonstrates: @clear_objects, compact obj= syntax with ';', sit_on, orbit, establishing_wide,
 * reaction, insert, readable_action, moving animals/vehicles, themed BGMs & SFX.
 */
export function createPrehistoricOceanSampleScript(): string {
  return `---
slug: tham-hiem-thung-lung-va-dao-ngoc
title: "Thám hiểm thung lũng khủng long và đảo ngọc"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản phiêu lưu giả tưởng Studio 3D"]
target_duration_sec: 30
bgm: bgm_prehistoric_drums
language: vi
highlights:
  - { id: h1, from: L001, to: L004, title: "Chạm trán T-Rex rồi tìm thấy kho báu ngoài đảo ngọc" }
---

## @scene prehistoric_valley time=day
@bgm bgm_prehistoric_drums
@object animal_dino_trex x=2.1 z=-1.1 scale=1.15 rot=-30 anim=walk interact=none to=(1.2,-0.8) speed=0.9
@object furn_wooden_chair x=-1.2 z=0.4 scale=0.95 rot=15 anim=idle interact=sit_on actor=speaker
{#L001 mood=dramatic speaker=host_meocam partner=be_ti cam=establishing_wide visual=compass_pocket action=point act=pick_up(compass_pocket);hold(compass_pocket) sfx=dino_roar} Cẩn thận nhé! Phía sau rặng dương xỉ khổng lồ kia là chú khủng long bạo chúa đang tiến ra!
@clear_objects
{#L002 mood=witty speaker=be_ti partner=host_meocam cam=orbit visual=host action=laugh_bounce obj=animal_dino_triceratops@(-1.8,-0.6,1.0,20):idle:look_at:speaker;prop_dino_egg_nest@(0.9,0.5,0.95):idle:none:speaker fx=sparkle,question} [cười] Khoan đã, hình như cậu Triceratops bên này chỉ đang trông ổ trứng thôi mà!

## @scene tropical_island time=day
@transition wipe
@bgm bgm_tropical_breeze
@object vehicle_pirate_galleon x=2.6 z=-2.2 scale=1.1 rot=-25 anim=move interact=none
@object prop_treasure_chest x=-0.9 z=0.35 scale=1.0 anim=interact interact=walk_and_interact actor=speaker
{#L003 mood=dramatic speaker=host_meocam partner=be_ti cam=readable_action visual=flashlight action=walk act=walk_to(center);pick_up(flashlight);hold(flashlight) sfx=ocean_waves,birds_morning} Vượt qua biển xanh, cuối cùng chúng ta cũng đặt chân lên bãi cát đảo ngọc!
{#L004 mood=witty speaker=host_meocam partner=be_ti cam=reaction visual=host action=wave fx=sparkle,heart} Chiếc rương kho báu đã mở — [cười nhẹ] hành trình khám phá kỳ thú nhất mới chỉ bắt đầu thôi!
`;
}

export function createCapsuleShortsSampleScript(): string {
  return `---
slug: nghich-ly-den-do-short-sample
title: "Nghịch Lý Đèn Đỏ Càng Vội Càng Kẹt (Mẫu 9:16 Capsule-Noodle)"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Mẫu kịch bản 9:16 chuẩn nhịp cắt nhanh @RicksClips3000"]
target_duration_sec: 32
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L008, title: "Vì Sao Càng Vội Lại Càng Dính Đèn Đỏ?" }
---

## @scene city_street_day time=day
@lighting daylight
@object prop_traffic_light x=1.05 z=-0.65 scale=1.05 anim=activate interact=none state=traffic_cycle
@object vehicle_sedan_car x=-0.15 z=0.95 scale=0.95 anim=move interact=drive actor=speaker path=(-0.15,2.2)>(-0.15,0.65)>(-0.15,-0.25) brake_at=0.62
@fx3d dust_cloud at=vehicle_sedan_car scale=1.05
{#L001 mood=surprised expression=shocked speaker=shipper cam=readable_action framing=medium_shot dolly=in visual=host action=sit act=steer(vehicle_sedan_car) sfx=footsteps_wood} Cứ hôm nào vội nhất, đèn lại đỏ ngay trước mặt!
@clear_fx3d
@object prop_flip_counter x=0.15 z=-0.45 scale=1.02 anim=activate interact=none state=flip_counter count=9..0 label="SO DEN DO LIEN TIEP"
{#L002 mood=witty expression=suspicious speaker=host_meocam cam=insert cam_mode=macro cam_target=prop_flip_counter dolly=in visual=host action=point sfx=paper_rustle} Chín ngã tư liền đỏ, nhưng thực ra não đang lừa bạn.
@clear_objects
@clear_fx3d
@object prop_traffic_light x=1.05 z=-0.65 scale=1.05 anim=activate interact=none state=red
@object vehicle_taxi x=0.85 z=-0.15 scale=0.95 anim=idle interact=none state=crash_damage
@object vehicle_sedan_car x=-0.25 z=1.15 scale=0.95 anim=move interact=none path=(-0.25,2.4)>(0.15,0.85)>(0.75,-0.05) crash_at=0.75 state=crash_damage
@fx3d debris_shockwave at=vehicle_taxi scale=1.2
@fx3d smoke_plume at=vehicle_taxi scale=1.0
{#L003 mood=intense expression=shocked speaker=shipper cam=low_angle cam_shake=0.65 track=vehicle_sedan_car cam_target=vehicle_sedan_car visual=host action=shock_jump fx=impact_star sfx=door_creak} Sốt ruột tạt sang làn mới, lại kẹt cứng ngay trước mũi!

## @scene endless_highway time=day
@transition dissolve
@lighting daylight
@object prop_lawn_chair x=-0.35 z=0.25 scale=1.0 anim=idle interact=sit_on actor=speaker
@fx3d cash_rain at=speaker scale=1.05
{#L004 mood=witty expression=cool_shades speaker=thuong_nhan cam=reaction framing=medium_shot dolly=in visual=host action=sit act=lounge(prop_lawn_chair);toss_items(prop_lawn_chair) sfx=paper_rustle} Người thong dong giữ đúng nhịp lại lướt qua êm ru!

## @scene city_street_day time=dusk
@transition cut
@lighting sunset
@object prop_ladder x=0.35 z=-0.65 scale=1.0 anim=idle interact=none
@object prop_marquee_arrow x=0.95 z=-0.10 scale=1.02 anim=activate interact=none state=marquee_flash label="XANH DI NHA"
{#L005 mood=angry expression=angry_fire speaker=nguoi_linh partner=shipper cam=establishing_wide framing=medium_shot pan=right cam_shake=0.35 visual=host action=stand act=climb(prop_ladder);hammer(prop_marquee_arrow) fx=anger_vein sfx=footsteps_wood} Kẻ nóng tính chỉ muốn bắc thang gõ bảng bắt đèn xanh!

## @scene endless_highway time=night
@transition dissolve
@lighting dramatic
@weather rain intensity=0.65 wind=0.30
@object prop_traffic_light x=0.85 z=-1.35 scale=1.05 anim=activate interact=none state=red
@object vehicle_sedan_car x=0.0 z=0.65 scale=1.02 anim=move interact=drive actor=speaker path=(0.0,1.6)>(0.05,0.2)>(0.25,-0.95) state=wipers_on
{#L006 mood=mysterious expression=target_lock speaker=host_meocam cam=ots cam_mode=pov mount=vehicle_sedan_car visual=host action=sit act=steer(vehicle_sedan_car) sfx=wind_night} Đêm mưa càng vội, mắt càng khóa chặt bóng đèn đỏ.
@clear_objects
@weather clear
@lighting cinematic
@diagram compare title="Cảm giác chờ đèn đỏ" data="Khi đang vội:Thấy dài gấp 3 lần|Khi thư giãn:Trôi qua cực nhanh" pos=top
{#L007 mood=warm expression=confident speaker=host_meocam cam=reaction framing=medium_shot dolly=in visual=host action=point sfx=paper_rustle} Đó là thiên kiến xác nhận: não chỉ nhớ mỗi đèn đỏ!
@clear_diagram
@lighting daylight
{#L008 mood=happy expression=happy speaker=host_meocam cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=wave fx=sparkle sfx=wind_night} Bạn hay dính mấy đèn đỏ? Đăng ký Méo Cam Studio nhé!
`;
}

export function buildAgentScriptPromptMarkdown(params: {
  workspace: ProjectWorkspaceState;
  manifest: PackManifest;
  sfxCatalog: AudioCatalog;
  bgmCatalog: AudioCatalog;
  voiceProfiles: VoiceProfilesCatalog;
  targetFormat?: '9x16' | '16x9';
}): string {
  const guide = buildAgentGuideData({
    workspace: params.workspace,
    sfxCatalog: params.sfxCatalog,
    bgmCatalog: params.bgmCatalog,
    voiceProfiles: params.voiceProfiles,
  });

  const targetFormat = params.targetFormat ?? '9x16';
  const customChars = guide.characters.filter((c) => c.source === 'custom');
  const builtinChars = guide.characters.filter((c) => c.source !== 'custom');

  const weatherList = WEATHER_PRESETS;
  const lightingList = LIGHTING_PRESETS;
  const lightingAliasText = Object.entries(LIGHTING_PRESET_ALIASES)
    .map(([alias, target]) => `\`${alias}\` → \`${target}\``)
    .join(', ');
  const expressionList = EXPRESSION_IDS;
  const framingList = SHOT_FRAMING_IDS;
  const crowdActionList = CROWD_ACTION_IDS;

  const lines: string[] = [];
  lines.push(
    `# SKILL TẠO KỊCH BẢN HOẠT HÌNH 3D (STUDIO 3D RENDER — v3.3 Capsule-Noodle 3D Engine) — ${targetFormat === '9x16' ? 'KHUNG DỌC 9:16 (TIKTOK / SHORTS / REELS)' : 'KHUNG NGANG 16:9 (YOUTUBE)'}`
  );
  lines.push(`> Toàn bộ nhân vật đã đồng nhất 100% sang **Capsule-Noodle 3D (@RicksClips3000 — \`rig_style: capsule_noodle\`)**; hệ bối cảnh V3 (${guide.scenes.length} bối cảnh chuẩn mét thực trong \`src/scene/specs/\`); mọi danh mục ID được đồng bộ trực tiếp từ nguồn chân lý duy nhất (\`src/studio/studioRegistry.ts\`).`);
  lines.push('');
  if (targetFormat === '9x16') {
    lines.push(`## QUY TẮC BẮT BUỘC CHO KHUNG DỌC 9:16 (SHORTS / TIKTOK / REELS)`);
    lines.push(`- **Frontmatter**: dùng \`rig_style: capsule_noodle\` và \`formats: [short_9x16]\` (hoặc \`[short_9x16, long_16x9]\`).`);
    lines.push(`- **Hook 3 giây đầu**: câu \`L001\` phải **9–13 từ (~3.5 giây)**, đánh thẳng vào mâu thuẫn/nghịch lý kèm **hành động vật lý diễn ra ngay lập tức** (KHÔNG mở bài chào hỏi dài dòng).`);
    lines.push(`- **Tối đa 1–2 nhân vật chính mỗi shot**: tránh nhồi 3–4 người dàn hàng ngang khiến khung dọc bị chật hoặc phải bóp góc rộng.`);
    lines.push(`- **Độc thoại / Kể chuyện 1 nhân vật / Kết bài (MC)**: **TUYỆT ĐỐI KHÔNG gắn \`partner=\`** để nhân vật không liên quan không lọt khung và chủ thể đứng gọn giữa màn hình dọc (chỉ gắn \`partner=\` khi thật sự có 2 nhân vật đối thoại/tương tác).`);
    lines.push(`- **Tách block \`## @scene\` hoặc dùng \`@clear_objects\` + \`@clear_fx3d\` khi đổi nhóm vật thể**: tránh để xe hỏng/đạo cụ/khói của beat trước lọt nhầm sang beat sau.`);
    lines.push(`- **Tọa độ \`@object\` gọn vào trung tâm**: đặt đạo cụ tiêu điểm trong \`x ∈ [-1.15, 1.15]\`, \`z ∈ [-0.85, 0.85]\` (xe đang chạy có thể bắt đầu xa hơn qua \`path=\`) để nằm trọn trong khung dọc, không bị cắt rìa.`);
    lines.push(`- **Biểu cảm & FX**: khai thác 3 biểu cảm nhấn mạnh Capsule-Noodle (\`angry_fire\`, \`target_lock\`, \`cool_shades\`) cùng \`@fx3d\` vật lý; **khuyến nghị tối đa 1–2 icon \`fx=\` mỗi câu**, hạn chế \`dust_puff\` cho thoại tĩnh.`);
    lines.push(`- **Đạo cụ & hành động đúng ngữ cảnh**: **KHÔNG tự ý chèn \`drink(tea_cup)\` / \`drink(coffee_mug)\`** khi nhân vật đang đứng nói chuyện ngoài sân/đường cao tốc; chỉ dùng đạo cụ (\`visual=\`, \`act=\`) khớp chặt với lời thoại và bối cảnh.`);
    lines.push(`- **Vị trí \`@diagram\` cho khung dọc**: khi dùng \`@diagram\`, LUÔN ưu tiên \`pos=top\` để biểu đồ nằm gọn phía trên, không đè nhân vật hoặc phụ đề phía dưới.`);
    lines.push(`- **Đoạn kết bắt buộc (Outro CTA)**: câu cuối cùng (\`host_meocam\`, KHÔNG gắn \`partner=\`) nên dùng \`cam=reveal_pullback dolly=drone_pullback\` (hoặc \`cam=reaction dolly=in\`), có **câu hỏi tương tác đúng chủ đề** kèm **lời mời đăng ký kênh Méo Cam Studio**.`);
    lines.push('');
  } else {
    lines.push(`## QUY TẮC BẮT BUỘC CHO KHUNG NGANG 16:9 (YOUTUBE LONG)`);
    lines.push(`- **Frontmatter**: dùng \`rig_style: capsule_noodle\` và \`formats: [long_16x9]\`.`);
    lines.push(`- **Bố cục màn ảnh rộng**: hỗ trợ 2–4 nhân vật đối thoại, \`extras=\` / \`crowd\` dàn ngang tự nhiên, \`@object\` đặt linh hoạt trong \`x ∈ [-2.2, 2.2]\`.`);
    lines.push(`- **Độc thoại / Livestream / Kết bài (MC)**: **KHÔNG gắn \`partner=\`** nếu nhân vật đang nói thẳng với khán giả để camera luôn quay chính diện mặt.`);
    lines.push(`- **Tách block \`## @scene\` hoặc dùng \`@clear_objects\` + \`@clear_fx3d\` khi đổi nhóm vật thể**: không để vật thể của tuyến truyện khác xuất hiện lạc quẻ trong cảnh.`);
    lines.push(`- **Biểu cảm & FX**: dùng \`cam=reaction\` khi cần nhấn cảm xúc (\`angry_fire\`, \`target_lock\`, \`cool_shades\`), \`cam=establishing_wide\` / \`ots\` / \`readable_action\` khi có tương tác; **khuyến nghị 1 icon \`fx=\` tập trung mỗi câu**.`);
    lines.push(`- **Đạo cụ & hành động đúng ngữ cảnh**: **KHÔNG tự ý chèn \`drink(tea_cup)\` / \`drink(coffee_mug)\`** khi không có bàn/quán nước; chỉ dùng đạo cụ (\`visual=\`, \`act=\`) khi thực sự khớp với lời thoại và bối cảnh.`);
    lines.push(`- **Vị trí \`@diagram\` cho khung ngang**: ưu tiên \`pos=top_right\` hoặc \`pos=top_left\` để đặt biểu đồ thoáng cạnh nhân vật mà không che mặt/tâm cảnh.`);
    lines.push(`- **Đoạn kết bắt buộc (Outro CTA)**: câu cuối cùng (\`host_meocam\`, KHÔNG gắn \`partner=\`) phải có **câu hỏi tương tác theo chủ đề video** kèm **lời mời đăng ký kênh Méo Cam Studio để nhận thông báo video mới nhất**.`);
    lines.push('');
  }

  // =========================================================================
  // SECTION 0: VISUAL-FIRST CONTEXTUAL DIRECTING PLAYBOOK (@RicksClips3000)
  // =========================================================================
  lines.push(`## 0. NGỮ CẢNH ĐẠO DIỄN CAPSULE-NOODLE 3D (@RicksClips3000 — VISUAL-FIRST DIRECTOR PLAYBOOK)`);
  lines.push(`> **Nguyên tắc vàng để Agent hiểu đúng ngữ cảnh video**: Đừng viết "kịch bản đọc bài" để nhân vật đứng im nói chay. Hãy tư duy như **Đạo diễn hoạt hình 3D trực quan**: mỗi câu thoại là **1 beat hành động vật lý có nguyên nhân → hệ quả** diễn ra đồng bộ trên sân khấu 3D.`);
  lines.push('');
  lines.push(`### 0.1. Luật "Nói Gì Thấy Nấy" & Công Thức Nhịp Cắt Thực Nghiệm (VieNeu-TTS)`);
  lines.push(`- **100% Visual-Verbal Lock (CẤM Talking Head Đứng Im)**: Mọi câu nói PHẢI gắn với ít nhất 1 biến cố thị giác đang xảy ra (\`act=\` bám mỏ neo đạo cụ, xe chạy \`path=\` + \`brake_at=\`/\`crash_at=\`, bảng đếm/đèn đổi \`state=\`, hạt 3D \`@fx3d\`, biểu cảm phóng đại \`expression=\`, hoặc \`@diagram\`).`);
  lines.push(`- **Công thức Đếm Từ → Thời Lượng Shot Thực Tế (Đã đo trên VieNeu-TTS + Timings Engine)**:`);
  lines.push(`  - **9:16 Viral Shorts (khuyên dùng chuẩn @RicksClips3000)**: viết **9–13 từ tiếng Việt/dòng** → mỗi shot dài **3.5–4.4 giây** (video 40–60 giây = **10–14 dòng**, nhịp cắt sắc gọn, giữ chân người xem tối đa).`);
  lines.push(`  - **16:9 Kể chuyện / Giải thích dài**: viết **14–20 từ tiếng Việt/dòng** → mỗi shot dài **4.5–6.0 giây**.`);
  lines.push(`  - **CẢNH BÁO**: Viết 22–28 từ trong 1 dòng sẽ kéo shot thành 6.5–8.5 giây tĩnh lặng — phá vỡ nhịp dựng nhanh! Nếu ý dài, hãy **chẻ thành 2 dòng ngắn với 2 góc máy khác nhau**.`);
  lines.push(`- **Động lực Camera (Camera Motivation — GĐ3)**: Mọi chuyển động máy (\`dolly=\`, \`pan=\`, \`track=\`, \`cam_shake=\`, \`cam=reveal_pullback\`, \`cam=orbit\`) phải xuất phát từ **động lực kịch bản** (theo hành động, tiết lộ không gian, nhấn biểu cảm) thay vì gượng ép tỷ lệ cố định. Camera đứng yên vững khung khi đối thoại/giải thích ngắn hoàn toàn hợp lệ; tránh đảo góc hay lắc máy vô cớ.`);
  lines.push('');
  lines.push(`### 0.2. Cấu Trúc 4 Hồi & Neo Tọa Độ Không Gian (Spatial Continuity)`);
  lines.push(`1. **Hồi 1 — Hook Vật Lý Trực Diện (L001, 0–4s)**: Mở ngay bằng nghịch lý/hành động gây sốc + vật thể chuyển động/phát nổ/đâm xe/biến đổi ngay giây đầu tiên.`);
  lines.push(`2. **Hồi 2 — Leo Thang Phi Lý + Giữ Neo Không Gian (50% thời lượng)**:`);
  lines.push(`   - **Spatial Continuity Anchor**: Nếu nhiều shot diễn ra tại cùng một địa điểm (vd: gốc cây bên đường, cột đèn đỏ ở ngã tư, bàn trà đá), **GIỮ NGUYÊN tọa độ \`(x, z)\`** của vật thể trung tâm qua các shot liên tiếp để mắt người xem xây được bản đồ 3D nhất quán (không để cây/biển nhảy tọa độ vô lý).`);
  lines.push(`   - **Tương phản Cỡ Cảnh (Shot-Scale Alternation)**: Luôn đảo cỡ cảnh liên tục: \`readable_action\` (trung cảnh hành động) → \`insert cam_mode=macro dolly=in\` (đặc tả bảng số/radar/đèn) → \`low_angle cam_shake=\` (góc thấp va chạm) → \`reveal_pullback dolly=drone_pullback\` (kéo drone bay cao thấy quy mô) → \`reaction dolly=in\` (cận mặt biểu cảm đơ/kính râm/bốc lửa).`);
  lines.push(`3. **Hồi 3 — Bước Ngoặt Giải Mã Tâm Lý / Khoa Học ("Vì sao lại thế?")**:`);
  lines.push(`   - Tạo cú chuyển không khí mạnh mẽ để báo hiệu giải thích nguyên lý: đổi sang \`time=night\` + \`@weather rain\` + \`@lighting dramatic\` + góc nhìn nhập vai \`cam=ots cam_mode=pov mount=<vehicle>\` + \`expression=target_lock\`, HOẶC bật \`@diagram compare|flow|orbit|stat pos=top\` giải mã trực quan.`);
  lines.push(`4. **Hồi 4 — Cú Chốt Thị Giác + Pullback Thoát Cảnh**: 1 câu punchline hài hước + câu kết \`host_meocam\` solo (không \`partner=\`) với \`cam=reveal_pullback dolly=drone_pullback\` + câu hỏi tương tác đúng chủ đề & mời đăng ký kênh.`);
  lines.push('');
  lines.push(`### 0.3. Bảng Ánh Xạ Ngữ Cảnh → Combo Kỹ Thuật Sẵn Dùng (Context-to-Cinematic Matrix)`);
  lines.push(`| Ngữ cảnh trong câu chuyện | Combo lệnh Studio 3D tối ưu (dùng trực tiếp) |`);
  lines.push(`|---|---|`);
  lines.push(`| **Trồng cây / Vật thể mọc lớn bất ngờ** | \`@object plant_ancient_tree ... state=grow\` + \`@fx3d dust_cloud at=plant_ancient_tree\` + \`act=plant(plant_ancient_tree)\` + \`cam=readable_action dolly=in\` |`);
  lines.push(`| **Xe lao tới, phanh gấp hoặc đâm va chạm** | \`@object vehicle_sedan_car anim=move path=(x0,z0)>(x1,z1)>(x2,z2) brake_at=0.62 crash_at=0.75 state=crash_damage\` + \`@fx3d debris_shockwave\` + \`@fx3d smoke_plume\` + \`cam=low_angle cam_shake=0.65 track=vehicle_sedan_car\` |`);
  lines.push(`| **Đặc tả bảng đếm ngày / radar tốc độ / đèn giao thông** | \`@object prop_flip_counter state=flip_counter count=7..0 label="..."\` (hoặc \`prop_speed_radar state=speed_radar count=15..15\`, \`prop_traffic_light state=traffic_cycle\`) + \`cam=insert cam_mode=macro cam_target=<asset_id> dolly=in\` |`);
  lines.push(`| **Khoe quy mô rộng lớn / đường dài bất tận / thoát cảnh** | \`cam=reveal_pullback framing=wide_shot dolly=drone_pullback\` (ưu tiên \`endless_highway\`, \`city_street_day\`, \`mountain_pass\`, \`village_yard\`) |`);
  lines.push(`| **Leo thang lắp biển / đóng đinh / sửa chữa** | \`@object prop_ladder ...\` + \`@object prop_marquee_arrow state=marquee_flash label="..."\` + \`act=climb(prop_ladder);hammer(prop_marquee_arrow)\` + \`cam=establishing_wide pan=right\` |`);
  lines.push(`| **Nhân vật ung dung hưởng lợi / đếm tiền mỏi tay** | \`@object prop_lawn_chair interact=sit_on actor=speaker\` + \`@fx3d cash_rain at=speaker\` + \`expression=cool_shades action=sit act=lounge(prop_lawn_chair);toss_items(prop_lawn_chair)\` + \`cam=reaction dolly=in\` |`);
  lines.push(`| **Nhân vật tức điên bùng nổ / chặt phá vật cản** | \`@object plant_ancient_tree state=chop_fall\` + \`@object tool_axe interact=hold_in_hand actor=speaker\` + \`@fx3d leaf_burst\` + \`@fx3d debris_shockwave\` + \`mood=intense expression=angry_fire action=hold act=chop(tool_axe,plant_ancient_tree)\` + \`cam=low_angle cam_shake=0.75\` |`);
  lines.push(`| **Lái xe đêm mưa góc nhìn thứ nhất (POV) / bị hút mắt** | \`## @scene endless_highway time=night\` + \`@weather rain intensity=0.65\` + \`@object vehicle_sedan_car anim=move interact=drive actor=speaker path=... state=wipers_on\` + \`cam=ots cam_mode=pov mount=vehicle_sedan_car expression=target_lock action=sit act=steer(vehicle_sedan_car)\` |`);
  lines.push(`| **Giải thích cơ chế khoa học / tâm lý / tài chính** | \`@diagram compare|flow|bar|stat|orbit title="..." data="..." pos=top\` + \`cam=reaction dolly=in action=point\` (gọi \`@clear_diagram\` trước câu kết) |`);
  lines.push(`| **Đối thoại đời thường / tán gẫu quán trà đá** | \`## @scene tra_da_via_he time=day\` + luân phiên \`cam=ots\` ↔ \`cam=reaction dolly=in\` giữa 2 nhân vật, chỉ dùng \`drink(tea_cup)\` khi đang ngồi ở quán |`);
  lines.push('');
  lines.push(`### 0.4. 8 Cạm Bẫy Kỹ Thuật Thực Tế Của Engine (Agent Bắt Buộc Tránh)`);
  lines.push(`1. **Đúng từ khóa \`dolly=\`**: CHỈ dùng \`in|out|crane_up|crane_down|drone_pullback|zoom_in|zoom_out|slow|fast\` hoặc số \`-3..3\` (**CẤM** viết \`push_in\` hay \`pull_out\`).`);
  lines.push(`2. **Đúng từ khóa \`pan=\` & \`cam=\`**: \`pan=\` chỉ nhận \`left|right|slow|fast\` hoặc số (**CẤM** \`left_to_right\`); góc toàn cảnh là \`cam=establishing_wide\` (**CẤM** viết tắt \`establishing\`).`);
  lines.push(`3. **Không trùng điều khiển xe**: Khi đã đặt \`@object vehicle_* interact=drive actor=speaker\`, trong dòng thoại dùng \`action=sit act=steer(vehicle_*)\` (**KHÔNG** lặp \`act=drive(vehicle_*)\`).`);
  lines.push(`4. **Luôn tuân thủ Ma trận Mood ↔ Action (Bảng 7.3)**: Kể cả khi đã gắn \`expression=\`, cặp \`mood=\` và \`action=\` VẪN phải hợp lệ trong Bảng 7.3 để vượt qua cổng QA G6 (vd: \`action=shock_jump\` phải đi với \`mood=dramatic|intense|surprised|scared\`, KHÔNG dùng \`mood=witty\`).`);
  lines.push(`5. **Góc POV lái xe 1 mình**: Khi dùng \`cam_mode=pov\` hoặc \`cam_mode=interior\` cùng \`mount=<vehicle>\`, được phép viết \`cam=ots\` mà KHÔNG cần \`partner=\`.`);
  lines.push(`6. **Dọn sạch \`@fx3d\` & \`@object\` giữa các beat**: Trong cùng một \`## @scene\`, \`@fx3d\` và \`@object\` sẽ tiếp tục tồn tại sang câu sau cho tới khi bạn gọi \`@clear_fx3d\` hoặc \`@clear_objects\` (hoặc đổi \`## @scene\`).`);
  lines.push(`7. **Không dùng \`act=stand_up\` khi chưa ngồi/quỳ/nằm/ngồi xổm**: Đổi \`## @scene\` tự reset về tư thế đứng.`);
  lines.push(`8. **Mọi vật thể đặt trong cảnh phải tồn tại trong Mục 5 & đúng \`anim=\`**: Kiểm tra đúng danh sách \`anim:\` của từng vật thể (vd: \`prop_traffic_light\`, \`prop_flip_counter\`, \`prop_marquee_arrow\`, \`prop_speed_radar\` dùng \`anim=activate\`, còn \`vehicle_*\` chạy theo \`path=\` dùng \`anim=move\`).`);
  lines.push('');
  lines.push(
    `> **Vai trò của AI**: Bạn là Đạo diễn & Biên kịch hoạt hình 3D. Dựa vào toàn bộ thư viện **${guide.characters.length} nhân vật Capsule-Noodle 3D** (gồm nhân vật lực sĩ xăm rồng/hổ \`vo_si_luc_si\`, \`dai_ca_ho_xam\`), **${guide.scenes.length} bối cảnh 3D**, **${guide.cameras.length} góc quay (+ ${CAMERA_MODE_IDS.length} chế độ \`cam_mode=\`, \`drone_pullback\` & ${framingList.length} khung hình \`framing=\`)**, **${guide.objects3d.length} vật thể 3D (gồm trọn bộ mô hình 3D Giải thích Khoa học, Vũ trụ, Biểu đồ, Tài chính, Công nghệ, Lịch sử, Giao thông, Âm nhạc/DJ, Thể thao, Ẩm thực Việt & Thần thoại; 10 chế độ \`interact=\`; trạng thái tự nhiên \`smoke_rise\`, \`fire_burn\`, \`water_flow\`)**, **${DIAGRAM_TYPES.length} loại Biểu đồ & Mô phỏng nguyên lý động (\`@diagram\`: ${DIAGRAM_TYPES.join(', ')})**, **${guide.props.length} đạo cụ cầm tay**, **${ACTION_IDS.length} hành động cơ thể (\`action=\`)**, **${guide.verbs.length} động từ tương tác IK (\`act=\`)**, **${MOOD_IDS.length} mood & ${expressionList.length} biểu cảm (\`expression=\`, gồm \`angry_fire\`, \`target_lock\`, \`cool_shades\`, \`crying\`, \`dizzy\`, \`love\`, \`shocked\`)**, **${guide.fxTypes.length} FX2D & ${PARTICLE_FX_3D_IDS.length} hạt vật lý 3D (\`@fx3d\`)**, **${weatherList.length} trạng thái \`@weather\` & ${lightingList.length} preset \`@lighting\` động**, **quần chúng (\`extras_action=\` với ${crowdActionList.length} hành vi)**, **${guide.sfxIds.length} SFX** và **${guide.bgmIds.length} BGM** dưới đây, hãy viết file kịch bản \`script.md\` chuẩn 0 lỗi để Studio 3D render thành video hoạt hình 3D hoàn chỉnh.`
  );
  lines.push('');

  // =========================================================================
  // SECTION 1: SYNTAX, STATE CONTINUITY & COORDINATE SYSTEM
  // =========================================================================
  lines.push(`## 1. QUY TẮC CÚ PHÁP BẮT BUỘC, TRẠNG THÁI & HỆ TỌA ĐỘ (\`script.md\`)`);
  lines.push(`### 1.1. YAML Frontmatter (đặt đầu file giữa hai dấu \`---\`)`);
  lines.push(
    `- **Trường BẮT BUỘC**: \`slug\` (chữ thường không dấu nối bằng \`-\`), \`title\`, \`pack: storytelling\`, \`formats: [long_16x9, short_9x16]\`, \`rights: original\`, \`sources: [...]\`, \`target_duration_sec: <15..900>\`, và ít nhất 1 mục \`highlights: - { id: h1, from: L001, to: L004, title: "..." }\`.`
  );
  lines.push(
    `- **Trường TÙY CHỌN**: \`rig_style: capsule_noodle\` (mặc định toàn dự án), \`bgm: <bgm_id>\` (nhạc nền mặc định toàn tập), \`language: vi\`, \`description: "..."\`, \`tags: [tag1, tag2]\`.`
  );
  lines.push('');
  lines.push(`### 1.2. Lệnh cấp bối cảnh (\`@scene\`, \`@weather\`, \`@lighting\`, \`@bgm\`, \`@transition\`, \`@object\`, \`@fx3d\`)`);
  lines.push(
    `- **Chuyển bối cảnh**: \`## @scene <scene_id> time=day|dusk|night\` — chỉ dùng \`scene_id\` trong Mục 3; tự động reset \`@object\`, \`@fx3d\`, \`@weather\`, \`@lighting\`, tư thế ngồi/quỳ/nằm/cưỡi và đạo cụ cầm tay.`
  );
  lines.push(
    `- **Thời tiết 3D động [SUPPORTED] (${weatherList.length} loại)**: \`@weather <${weatherList.join('|')}> intensity=<0..1> wind=<0..1> wind_dir=<-360..360> fog=<0..1> cloud=<0..1> duration=<0..30>\` (tối ưu hóa \`InstancedMesh\`: nắng tia sáng, mưa phùn/mưa rào/giông sét, sương mù, tuyết/bão tuyết, gió, lá thu, hoa anh đào, đom đóm đêm, bão cát, tro núi lửa).`
  );
  lines.push(
    `- **Ánh sáng 3D động [SUPPORTED] (${lightingList.length} preset, alias: ${lightingAliasText})**: \`@lighting <${lightingList.join('|')}> intensity=<0..2.5> temp=<1800..12000> color=<#rrggbb> direction=<left|right|front|back|top> duration=<0..30>\` (hỗ trợ đầy đủ 10 preset chuẩn + \`neon\` + \`storm_dark\` + alias \`cool_indoor\` → \`cold_indoor\`).`
  );
  lines.push(
    `- **Nhạc nền theo cảnh**: \`@bgm <bgm_id>\` — đổi nhạc nền ngay từ cảnh đó (chỉ dùng mã BGM ở Mục 8; tự động loop mượt, crossfade khi đổi nhạc và auto-ducking khi có thoại).`
  );
  lines.push(
    `- **Chuyển cảnh**: \`@transition cut|fade|wipe|dissolve\` — đặt ngay dưới \`## @scene\` trước dòng thoại đầu tiên của cảnh (thực thi blend khung hình mượt 0.4s khi xuất MP4).`
  );
  lines.push(
    `- **Đặt vật thể 3D & Trạng thái Động**: \`@object <asset_id> x=<m> y=<m> z=<m> scale=<tỷ_lệ> rot=<độ> anim=<hoạt_ảnh> interact=<chế_độ> actor=speaker|partner [to=(x,z) | path=(x1,z1)>(x2,z2)>(x3,z3)] [speed=<0.1..5>] [brake_at=<0..1>] [crash_at=<0..1>] [state=<grow|chop_fall|crash_damage|flip_crash|wipers_on|door_open|marquee_flash|speed_radar|flip_counter|traffic_cycle|red|yellow|green|spike_install|airbag_inflate|seatbelt_latch|wheel_swap|blinds_open|blinds_close|phone_notify>] [count=<from..to>] [label="..."] [screen="Dong1|Dong2"]\``
  );
  lines.push(
    `- **Hiệu ứng hạt vật lý 3D (\`@fx3d\`) [SUPPORTED] (${PARTICLE_FX_3D_IDS.length} loại)**: \`@fx3d <${PARTICLE_FX_3D_IDS.join('|')}> [at=<asset_id|speaker|partner|0..0.95>] [x=<m> y=<m> z=<m>] [scale=<0.2..4>] [color=#rrggbb]\` · dùng \`@clear_fx3d\` để dọn sạch hạt 3D trước beat mới trong cùng cảnh.`
  );
  lines.push(
    `- **Di chuyển / Xóa vật thể giữa cảnh**: \`@move_object <asset_id> to=(x,z) speed=1.0\` · \`@remove_object <asset_id>\` · \`@clear_objects\` (xóa toàn bộ \`@object\` đang đặt trong cảnh) · \`@transition cut|fade|wipe|dissolve\` (hỗ trợ \`dissolve\` mờ chồng cảnh kiểu montage).`
  );
  lines.push(
    `- **Biểu đồ 3D & Máy Quay Số "TING!" (\`@diagram\`) [SUPPORTED]**: \`@diagram <${DIAGRAM_TYPES.join('|')}> [style=3d|slot|2d] [persist=true] title="..." [subtitle="..."] [data="..."] [value="..."] [unit="..."] [format=${DIAGRAM_NUMBER_FORMATS.join('|')}] [preset=${ORBIT_DIAGRAM_PRESETS.join('|')}] [pos=${DIAGRAM_POSITIONS.join('|')}] [accent=#rrggbb]\` — mặc định dựng **vật thể 3D nổi trong sân khấu** (cột 3D mọc lên, bánh xe 3D, đồng hồ kim 3D, đặc biệt \`stat style=slot\` quay số kiểu trò quay thưởng rồi chốt **"TING!"** kèm vòng sáng vàng & tiếng chuông). **Mặc định chỉ hiện đúng 1 câu thoại ngay sau nó rồi tự ẩn** để không che kín cả video (chỉ giữ liên tục khi ghi \`persist=true\`, và có thể tắt sớm bằng \`@clear_diagram\`). Kết hợp \`action=point look_at=diagram\` để nhân vật tự ngước nhìn và chỉ tay thẳng lên bảng số 3D!`
  );
  lines.push(
    `- **Cú pháp gọn inline trong dòng thoại (\`obj=\`)**: \`obj=<asset_id>@(x,z[,scale[,rot]]):<anim>:<interact>:<actor>\` — nhiều vật thể cách nhau bằng **dấu chấm phẩy \`;\`** (KHÔNG dùng dấu phẩy \`,\` vì đã dùng trong tọa độ \`(x,z)\`).`
  );
  lines.push('');
  lines.push(`### 1.3. Cú pháp dòng thoại, \`expression=\`, Camera nâng cao (\`cam_mode=\`, \`mount=\`, \`beats=\`, \`drone_pullback\`), Quần chúng (\`extras_action=\`), \`visual=\`, \`fx=\`, \`sfx=\` & \`pause=\``);
  lines.push(
    `- Mẫu chuẩn: \`{#L001 mood=<mood> expression=<expr> speaker=<char_id|narrator> partner=<char_id> extras=<c3,c4> extras_action=<crowd_act> extras_formation=<arc|line|cluster|scatter> cam=<camera_intent> cam_mode=<${CAMERA_MODE_IDS.join('|')}> mount=<asset_id> beats=<0.0:intent[:mode[:target]]|0.5:...> dolly=<in|out|crane_up|crane_down|drone_pullback|zoom_in|zoom_out|-3..3> pan=<left|right|slow|fast|-3..3> tilt=<up|down|-2..2> cam_target=<id> track=<id|true> cam_duration=<0.1..15> cam_shake=<0..1> dutch_angle=<-35..35> framing=<${framingList.join('|')}> transition=<cut|fade|wipe|dissolve> visual=<id1+id2|host> action=<action> act=<bước1;bước2> fx=<fx1> sfx=<sfx1,sfx2> pause=<0..10>} Nội dung thoại...\``
  );
  lines.push(
    `- **Biểu cảm tách riêng (\`expression=\`) [SUPPORTED] (${expressionList.length} biểu cảm)**: ${expressionList.map((e) => `\`${e}\``).join(', ')} — cho phép ghi đè nét mặt độc lập với \`mood=\` (nổi bật cho phong cách Capsule-Noodle: \`angry_fire\` mắt bốc lửa giận dữ, \`target_lock\` mắt khóa mục tiêu phát sáng, \`cool_shades\` đeo kính râm ngầu, \`crying\` nước mắt 3D, \`dizzy\` mắt xoáy ốc, \`love\` mắt trái tim).`
  );
  lines.push(
    `- **Quần chúng nhiều nhân vật (\`extras_action=\` — alias cũ \`extras_act=\`, \`extras_stagger=\`, \`extras_delay=\`, \`extras_formation=\`, \`extras_target=\`) [SUPPORTED]**: Hỗ trợ tối đa **12 nhân vật phụ** diễn tự nhiên lệch pha (không đồng bộ máy móc) với ${crowdActionList.length} hành vi: ${crowdActionList.map((a) => `\`${a}\``).join(', ')}.`
  );
  lines.push(
    `- **Định nghĩa \`visual=host\`**: Dùng \`visual=host\` khi khung hình tập trung vào nhân vật dẫn chuyện/người nói mà **không yêu cầu đạo cụ cầm tay cụ thể**.`
  );
  lines.push(
    `- **Quy tắc \`visual=\` nhiều món & đồng bộ với \`act=\`**: \`visual=\` BẮT BUỘC trên mọi dòng; nối nhiều món bằng **dấu \`+\`** (vd: \`visual=oil_lamp+tea_cup\`). Mọi đạo cụ thao tác trong \`act=\` phải xuất hiện trong \`visual=\` trừ khi đã cầm từ dòng trước.`
  );
  lines.push(
    `- **Đa giá trị \`fx=\` và \`sfx=\`**: Cho phép gắn 1 hoặc nhiều mã cách nhau bởi dấu phẩy \`,\` (khuyến nghị 1 icon \`fx=\` tập trung, tối đa 2 hiệu ứng/dòng).`
  );
  lines.push(
    `- **Nhịp nghỉ & Người dẫn chuyện (Voice-Over)**: Dùng \`pause=<0.5..4.0>\` và \`speaker=narrator\` (hoặc \`voice_over=true\`).`
  );
  lines.push(
    `- **Stage Marks toàn cục (hợp lệ ở MỌI bối cảnh)**: \`chair_spot\`, \`chair_approach\`, và \`center\`.`
  );
  lines.push(
    `- **Quy tắc duy trì trạng thái xuyên dòng (Persistent State)**: (1) Sau \`sit(...)\`, \`kneel(...)\`, \`lie_down(...)\` hoặc \`crouch(...)\`, nhân vật giữ tư thế thấp cho đến khi gọi \`stand_up(...)\` hoặc đổi \`## @scene\`; **KHÔNG BAO GIỜ** gọi \`stand_up\` khi chưa ở tư thế ngồi/quỳ/nằm/ngồi xổm trong cùng cảnh. (2) Sau \`pick_up(X)\`, đạo cụ \`X\` vẫn nằm trên tay nhân vật qua các dòng kế tiếp tới khi gọi \`put_down(X)\`, \`hand_over(X)\` hoặc đổi \`## @scene\`. (3) Mỗi \`## @scene\` mới sẽ reset vị trí đứng, tư thế, đạo cụ đang cầm và toàn bộ \`@object\`.`
  );
  lines.push(
    `- **Thẻ biểu cảm giọng đọc hợp lệ trong lời thoại**: ${guide.supportedVoiceTags.map((t) => `\`[${t}]\``).join(', ')}.`
  );
  lines.push('');
  lines.push(`### 1.4. Hệ tọa độ 3D & Giới hạn đặt vật thể (\`@object\`)`);
  lines.push(`- **Gốc tọa độ**: \`(0, 0, 0)\` là tâm mặt sàn bối cảnh (đơn vị: **mét**). Trục **+X** sang phải, **+Y** lên trên (sàn \`y=0\`), **+Z** hướng về phía máy quay.`);
  lines.push(`- **Góc xoay \`rot\`**: Tính bằng **độ (degrees)** xoay quanh trục đứng **Y** (\`rot=0\` hướng thẳng về máy quay, \`rot=90\` quay phải, \`rot=-90\` quay trái).`);
  lines.push(`- **Vùng cấm chồng lấn nhân vật (No-go zone)**: Tránh đặt vật thể tĩnh lớn (\`interact=none\`) đè vào vùng đứng chính \`x ∈ [-0.7, 0.7], z ∈ [-0.5, 0.7]\` (nơi \`speaker\` và \`partner\` đứng thoại). **Tất cả vật thể treo tường (\`prop_wall_clock\`, tranh, bảng) BẮT BUỘC đặt trên tường sau (\`z ≤ -2.2, y ∈ [1.7, 2.3]\`)** — TUYỆT ĐỐI KHÔNG đặt lơ lửng trước mặt nhân vật (\`z > -1.0\`). Phương tiện/máy móc lớn (\`vehicle_*\`, \`equip_printer\`) đặt lùi hẳn ra hậu cảnh (\`z ≤ -1.1, |x| ≥ 1.8\`).`);
  lines.push(`- **Chống khựng chuyển động (\`act=\`)**: Tối đa **2 verb/dòng** (KHÔNG nhồi 3–4 verb kiểu \`walk_to;sit;pick_up;read\` trong 1 câu). Không lặp động từ giữa \`action=\` và \`act=\` (vd: nếu đã dùng \`act=stand_up(...)\` thì đặt \`action=talk\` thay vì \`action=stand_up\`).`);
  lines.push(`- **Chống quay lưng nhân vật**: Khi cảnh chỉ có 1 nhân vật hoặc sau \`sit(chair_spot)\`, ưu tiên góc \`reaction\`, \`readable_action\`, \`establishing_wide\`, \`insert\` (tránh \`cam=ots\` khi không có \`partner\`).`);
  lines.push(`- **Tỷ lệ \`scale\` khuyến nghị**: Động vật nhỏ \`0.7–1.1\` · Khủng long/voi/tàu \`0.9–1.3\` · Phương tiện \`0.85–1.15\` · Nội thất \`0.9–1.1\` · Dụng cụ cầm tay \`0.8–1.1\` · Cây cối/môi trường \`0.9–1.4\`.`);
  lines.push(`- **Giới hạn mật độ**: Tối đa **6 \`@object\`** đồng thời trong một cảnh (dùng \`@remove_object\` hoặc \`@clear_objects\` khi cần dọn bớt).`);
  lines.push('');
  lines.push(`### 1.5. Quy tắc Lời thoại VieNeu-TTS (26 giọng), Gán giọng, Khẩu hình miệng (Lip-Sync) & Phụ đề`);
  lines.push(`- **Engine TTS mặc định**: \`VieNeu-TTS-v3-Turbo\` (48kHz, chạy local qua \`voice-engine/vieneu_local\`, 25 giọng preset + 1 chế độ \`Voice Clone\`).`);
  lines.push(`- **Thứ tự tự động gán giọng theo giới tính (\`Nam\`/\`Nữ\`)**:`);
  lines.push(`  1. Mỗi nhân vật (\`speaker\`) được tự suy luận giới tính và gán ngẫu nhiên 1 giọng cùng giới tính, tránh trùng lặp nếu còn giọng.`);
  lines.push(`  2. **Ưu tiên số 1**: Các giọng đánh dấu sao (\`★ featured 1→10\`) theo thứ tự từ trên xuống dưới.`);
  lines.push(`  3. **Ưu tiên số 2 (khi hết giọng ★ cùng giới)**: Xếp theo vùng miền **Bắc → Nam → Trung**.`);
  lines.push(`- **Chuẩn câu thoại cho Lip-Sync 9 visemes tiếng Việt**: Viết câu ngắn gọn, đúng dấu tiếng Việt, ngắt câu rõ ràng (\`,\`, \`.\`, \`?\`, \`!\`, \`…\`) để hệ thống khớp 9 khẩu hình (\`rest\`, \`MBP\`, \`FV\`, \`IH\`, \`UW\`, \`LTH\`, \`EH\`, \`OH\`, \`AH\`) và **RMS amplitude envelope 30fps** từ file WAV thật.`);
  lines.push(`- **Thẻ cảm xúc hợp lệ**: Đặt trong ngoặc vuông ngay trong lời thoại (${guide.supportedVoiceTags.map((t) => `\`[${t}]\``).join(', ')}); phụ đề tự ẩn thẻ khi hiển thị.`);
  lines.push(`- **Phụ đề tùy chọn trước khi xuất video (5 kiểu)**: Mặc định dùng kiểu **Viền đen tô vàng không nền** (\`outline_yellow\` — chữ trắng viền đen đậm, từ đang đọc bôi vàng nổi bật); người dùng có thể đổi sang \`outline_progressive\`, \`tiktok_pill\`, \`minimal_clean\` hoặc \`none\` ngay trước khi sinh video.`);
  lines.push(`- **Định dạng video mặc định**: **9:16 dọc** (\`formats: [short_9x16, long_16x9]\`, xuất **MP4** tự đính kèm thoại VieNeu-TTS + khẩu hình miệng khớp thoại + phụ đề đã chọn).`);
  lines.push(`- **Quy trình xuất video có thoại**: Bấm **Kịch bản → Tạo Video** (mặc định \`FULL 9:16 Dọc\`; hệ thống tự động tạo âm thanh VieNeu-TTS cho các câu còn thiếu rồi đính kèm thẳng vào file MP4).`);
  lines.push('');

  // =========================================================================
  // SECTION 2: CHARACTERS
  // =========================================================================
  lines.push(`## 2. THƯ VIỆN NHÂN VẬT 3D (${guide.characters.length} nhân vật — dùng cho speaker=, partner=, extras=)`);
  lines.push(`> Ngoài ${guide.characters.length} nhân vật hình thể dưới đây, luôn được phép dùng \`speaker=narrator\` cho lời dẫn truyện ngoài khung hình (voice-over).`);
  if (customChars.length > 0) {
    lines.push(`### Nhân vật tùy chỉnh hiện có (Ưu tiên dùng):`);
    for (const c of customChars) {
      lines.push(`- \`${c.id}\` — **${c.name}** (${c.summary}) | Thời đại: \`${c.eraTag}\` | Giọng gợi ý: ${c.voiceHint}`);
    }
    lines.push('');
  }
  lines.push(`### Nhân vật dựng sẵn trong thư viện:`);
  for (const c of builtinChars) {
    lines.push(`- \`${c.id}\` — **${c.name}** (${c.summary}) | Thời đại: \`${c.eraTag}\` | Giọng gợi ý: ${c.voiceHint}`);
  }
  lines.push('');

  // =========================================================================
  // SECTION 3: SCENES, ALLOWED TIMES, BOUNDS & BUILT-IN OBJECTS
  // =========================================================================
  lines.push(`## 3. THƯ VIỆN BỐI CẢNH 3D, STAGE MARKS & VẬT THỂ DỰNG SẴN (${guide.scenes.length} bối cảnh — dùng cho ## @scene)`);
  lines.push(`> Các điểm toàn cục \`chair_spot\`, \`chair_approach\`, \`center\` hợp lệ ở mọi bối cảnh. Các đồ vật liệt kê ở mục **Có sẵn trong cảnh** đã được dựng cố định trong kiến trúc 3D — KHÔNG đặt trùng bằng \`@object\`.`);
  for (const s of guide.scenes) {
    const builtInText = s.builtInObjects.length > 0 ? ` | Có sẵn trong cảnh: ${s.builtInObjects.join(', ')}` : '';
    lines.push(
      `- \`${s.id}\` — **${s.label}** | Thời đại: \`${s.eraTag}\` | Giờ mặc định: \`time=${s.defaultTime}\` (hợp lệ: \`${s.allowedTimes.join('|')}\`) | Vùng đặt an toàn: \`${s.safeBounds}\` | Marks: ${s.stageMarks.map((m) => `\`${m}\``).join(', ')}${builtInText}`
    );
  }
  lines.push('');

  // =========================================================================
  // SECTION 4: CAMERA SYSTEM (PHASE 7)
  // =========================================================================
  lines.push(`## 4. HỆ THỐNG 9 GÓC QUAY CAMERA 3D & QUY TẮC ĐẠO DIỄN HÌNH ẢNH (\`cam=\`)`);
  lines.push(`### 4.1. Quy tắc bắt buộc & Mặc định khi bỏ qua`);
  lines.push(`- **Khuyến nghị chỉ định rõ \`cam=\` trên MỌI dòng thoại**. Nếu bỏ qua, hệ thống tự chọn: \`establishing_wide\` ở dòng đầu mỗi cảnh mới, \`insert\` khi cầm đạo cụ nổi bật, và xoay vòng 8 góc còn lại sao cho không lặp 2 shot liên tiếp.`);
  lines.push(`- **Quy tắc nhịp điệu & đa dạng góc máy**: (1) Mở mỗi \`## @scene\` mới bằng \`establishing_wide\` hoặc \`reveal_pullback\`. (2) **KHÔNG lặp cùng một \`cam=\` 3 dòng liên tiếp** (gây cảnh báo \`CAM_REPEAT_3X\`). (3) Giới hạn động tác đặc biệt \`orbit\` và \`reveal_pullback\` tối đa 1–2 lần/cảnh.`);
  lines.push('');
  lines.push(`### 4.2. Chi tiết 9 góc quay, Điều kiện hợp lệ & Thông số kỹ thuật Engine (16:9 vs 9:16)`);
  lines.push(`| Mã \`cam=\` | Tên góc quay | Điều kiện hợp lệ | 16:9 (FOV / Cao độ / Nhịp chuyển) | 9:16 Shorts (FOV) |`);
  lines.push(`|---|---|---|---|---|`);
  for (const cam of guide.cameras) {
    const p16 = TOKENS.camera.presets16x9[cam.id];
    const p9 = TOKENS.camera.presets9x16[cam.id];
    lines.push(
      `| \`${cam.id}\` | **${cam.labelVi}** | ${cam.preconditionVi} | FOV ${p16.fov}° · ${p16.elevation} · ${p16.durationFrames}f | FOV ${p9.fov}° (dựng khung dọc riêng, không cắt xén 16:9) |`
    );
  }
  lines.push('');
  lines.push(`### 4.3. Bảng chọn \`cam=\` theo mục đích kể chuyện`);
  lines.push(`- **Mở bối cảnh mới / giới thiệu không gian**: \`establishing_wide\` hoặc \`reveal_pullback\``);
  lines.push(`- **Nhân vật di chuyển, ngồi/đứng, mở cửa, tương tác IK**: \`readable_action\``);
  lines.push(`- **Đối thoại 2 nhân vật (có \`partner=\`)**: \`ots\` xen kẽ \`reaction\``);
  lines.push(`- **Nhấn mạnh biểu cảm hài hước, xúc động, nhấp trà**: \`reaction\``);
  lines.push(`- **Tập trung vào lá thư, đèn dầu, la bàn, rương kho báu**: \`insert\``);
  lines.push(`- **Cao trào uy lực, bất ngờ, khủng long/xe tăng**: \`low_angle\` hoặc \`orbit\``);
  lines.push(`- **Đội hình nhiều nhân vật, không gian rộng, cảm giác cô đơn**: \`high_angle\``);
  lines.push('');
  lines.push(`### 4.4. Quy tắc định dạng dọc \`short_9x16\``);
  lines.push(`- Studio 3D dùng hệ thống preset camera dọc riêng (\`presets9x16\`), **KHÔNG cắt xén (crop) thô từ 16:9**. Tuy nhiên với kịch bản xuất \`short_9x16\`, ưu tiên \`reaction\`, \`insert\`, \`ots\`, \`low_angle\`; giữ \`extras\` tối đa **1–2 nhân vật** và hạn chế lạm dụng \`establishing_wide\` / \`high_angle\` quá nhiều dòng liên tiếp.`);
  lines.push('');

  // =========================================================================
  // SECTION 5: 3D OBJECTS & DISAMBIGUATION VS SECTION 6
  // =========================================================================
  lines.push(`## 5. THƯ VIỆN VẬT THỂ 3D & TƯƠNG TÁC NHÂN VẬT ↔ ĐỒ VẬT (${guide.objects3d.length} vật thể 3D — dùng cho @object / obj=)`);
  lines.push(`### 5.1. Quy tắc phân biệt Mục 5 (\`@object\`) và Mục 6 (\`visual=\` / \`act=\`)`);
  lines.push(`- **Mục 6 (${guide.props.length} Đạo cụ IK)** dùng cho \`visual=\` và \`act=\` (nhân vật nhặt từ bàn, uống, đọc, trao tay).`);
  lines.push(`- **Mục 5 (${guide.objects3d.length} Vật thể 3D)** dùng cho \`@object\` / \`obj=\` (đặt tại tọa độ \`(x,z)\` trong cảnh, thú cưng đi theo, xe cộ, nội thất, cây cối).`);
  lines.push(`- **Bảng phân biệt 5 cặp dễ nhầm lẫn**:`);
  lines.push(`| Đạo cụ IK (Mục 6 — \`visual=/act=\`) | Vật thể 3D (Mục 5 — \`@object/obj=\`) | Cách chọn đúng |`);
  lines.push(`|---|---|---|`);
  for (const pair of OVERLAPPING_SECTION5_VS_SECTION6_PAIRS) {
    lines.push(`| \`${pair.propId}\` | \`${pair.objectId}\` | ${pair.usageRuleVi} |`);
  }
  lines.push('');
  lines.push(`### 5.2. 10 chế độ tương tác (\`interact=\`) giữa nhân vật và vật thể 3D [SUPPORTED]:`);
  for (const mode of OBJECT_INTERACTION_GUIDE) {
    lines.push(`- \`interact=${mode.id}\` — **${mode.labelVi}**: ${mode.descriptionVi}`);
  }
  lines.push('');
  lines.push(`### 5.3. Toàn bộ danh sách ${guide.objects3d.length} vật thể 3D theo 8 nhóm:`);
  const groupedObjects = new Map<string, AgentGuideObject3DItem[]>();
  for (const obj of guide.objects3d) {
    const arr = groupedObjects.get(obj.categoryLabel) ?? [];
    arr.push(obj);
    groupedObjects.set(obj.categoryLabel, arr);
  }
  for (const [catLabel, list] of groupedObjects.entries()) {
    lines.push(`#### ${catLabel} (${list.length})`);
    for (const obj of list) {
      lines.push(
        `- \`${obj.id}\` — ${obj.name} | anim: ${obj.animations.join(', ')} | gợi ý: \`interact=${obj.defaultInteract}\``
      );
    }
  }
  lines.push('');
  lines.push(`### 5.4. Chế độ Video Giải thích Khoa học / Kiến thức (Explainer Mode: \`@diagram\` + Mô hình 3D)`);
  lines.push(`> Khi kịch bản giải thích **nguyên lý khoa học, vũ trụ, sinh học, tài chính, kinh tế, công nghệ AI hoặc lịch sử**, LUÔN kết hợp **Mô hình 3D trực quan (\`@object\`)** đứng cạnh MC (\`x=0.85..1.1, z=0.25\`) cùng **Biểu đồ/Mô phỏng động (\`@diagram\`)** — không để MC đứng nói chay toàn bộ video.`);
  lines.push(`- **${DIAGRAM_TYPES.length} loại \`@diagram\` được hỗ trợ đầy đủ**:`);
  lines.push(`  - \`bar\`: Biểu đồ cột tăng trưởng động (hỗ trợ cả giá trị âm/dương) — vd: \`@diagram bar title="Độ mạnh thủy triều" data="Có Mặt Trăng:100|Mất Mặt Trăng:30" unit="%"\``);
  lines.push(`  - \`line\`: Biểu đồ đường xu hướng có vùng sáng — vd: \`@diagram line title="Tốc độ tự quay Trái Đất" data="1 tỷ năm:6|Hiện tại:24|Không trăng:8" unit="h"\``);
  lines.push(`  - \`pie\`: Biểu đồ tròn (Donut) + chú giải % — vd: \`@diagram pie title="Tác nhân gây thủy triều" data="Mặt Trăng:70|Mặt Trời:30"\``);
  lines.push(`  - \`compare\`: Thẻ so sánh 2 cột VS — vd: \`@diagram compare title="Có vs Mất Mặt Trăng" data="Có Mặt Trăng:Trục ổn định 23.5°, 4 mùa rõ rệt|Mất Mặt Trăng:Trục đảo 0°-85°, Khí hậu hỗn loạn"\``);
  lines.push(`  - \`flow\`: Sơ đồ nguyên nhân → hệ quả có mũi tên chạy — vd: \`@diagram flow title="Hiệu ứng domino" data="Mất lực hút -> Tụt thủy triều 70% -> Đứt chuỗi sinh thái -> Khí hậu cực đoan"\``);
  lines.push(`  - \`stat\`: Con số ấn tượng tự đếm tăng (KPI) — vd: \`@diagram stat title="Độ nghiêng trục Trái Đất" value="23.5°" subtitle="Mặt Trăng giữ thăng bằng như con quay khổng lồ"\``);
  lines.push(`  - \`ledger\`: Bảng dòng tiền / thu-chi / phân rã tài chính (tự tô xanh \`+\`, đỏ \`-\`, nhấn vàng \`=\`) — vd: \`@diagram ledger title="Dòng tiền hàng tháng" format=vnd data="Thu nhập:+15.000.000đ|Chi tiêu:-9.500.000đ|Tiết kiệm:= 5.500.000đ"\``);
  lines.push(`  - \`gauge\`: Đồng hồ đo mức độ / chỉ số rủi ro / tiến độ bán nguyệt có kim quay — vd: \`@diagram gauge title="Chỉ số lạm phát" data="Rủi ro:78|Tối đa:100" unit="%"\``);
  lines.push(`  - \`timeline\`: Dòng thời gian mốc lịch sử / tiến trình tích lũy có tia sáng chạy — vd: \`@diagram timeline title="Sức mạnh lãi kép 20 năm" data="Năm 1:Gửi 100 triệu|Năm 10:Tăng lên 259 triệu|Năm 20:Đạt 672 triệu"\``);
  lines.push(`  - \`orbit\`: **${ORBIT_DIAGRAM_PRESETS.length} mô phỏng nguyên lý chuyển động thời gian thực (\`preset=\`)**:`);
  lines.push(`    - *Vũ trụ & Khí hậu*: \`earth_moon_tide\` (Trái Đất–Mặt Trăng & phình thủy triều), \`axis_tilt\` (Trục nghiêng 23.5° ổn định vs đảo lộn 0°–85°), \`eclipse\` (Nhật thực & vùng bóng tối), \`greenhouse\` (Hiệu ứng nhà kính CO₂ giữ nhiệt).`);
  lines.push(`    - *Tài chính & Kinh tế*: \`supply_demand\` (Đường Cung–Cầu & điểm cân bằng E), \`compound_interest\` (Đường cong lãi kép hàm mũ vs lãi đơn), \`inflation_erosion\` (Lạm phát bào mòn sức mua tiền tệ theo năm).`);
  lines.push(`    - *Địa chất & Thiên nhiên*: \`tsunami_wave\` (Sóng thần ngoài khơi dâng cao khi vào bờ), \`earthquake_fault\` (Đứt gãy kiến tạo, tâm chấn & sóng địa chấn), \`volcano_eruption\` (Buồng magma & núi lửa phun trào), \`water_cycle\` (Vòng tuần hoàn nước bốc hơi–mưa), \`lightning_storm\` (Phân cực điện tích đám mây & tia sét).`);
  lines.push(`    - *Sinh học, Não bộ & Vật lý bay*: \`blood_circulation\` (Tim bơm máu tuần hoàn phổi–cơ thể), \`dopamine_loop\` (Vòng lặp thói quen & xung Dopamine), \`aerodynamics_lift\` (Luồng khí cánh máy bay & lực nâng Lift).`);
  lines.push(`- **Định dạng số thực tế (\`format=\`)**: Hỗ trợ \`${DIAGRAM_NUMBER_FORMATS.join('|')}\` và tự giữ nguyên số tiền/số lẻ thực tế như \`1 / 28.989.675\`, \`49.999đ\`, \`100.000.000 VNĐ\`, \`$1,250.50\`, \`+12.5%\` khi chạy hiệu ứng quay số / đếm số 3D.`);
  lines.push(`- **Chế độ 3D & Tự động ẩn sau từng cảnh**: Mặc định mọi biểu đồ dữ liệu dựng **3D nổi trong không gian** (\`style=3d\` hoặc \`style=slot\` kiểu quay thưởng nổ **"TING!"**) và **tự biến mất sau 1 câu thoại** để xen kẽ tự nhiên với cảnh diễn xuất thuần túy (chỉ thêm \`persist=true\` nếu thật sự muốn giữ sang câu kế tiếp, hoặc gọi \`@clear_diagram\` để tắt ngay). Thêm \`action=point look_at=diagram\` để nhân vật chỉ tay lên đúng vị trí biểu đồ 3D.`);
  lines.push(`- **4 bộ Mô hình 3D Giải thích chuyên sâu**: Vũ trụ (\`space_earth_moon_system\`, \`space_earth_tilted_axis\`, \`space_ocean_tide_model\`, \`space_solar_eclipse_model\`, \`space_moon_craters\`, \`space_sun_corona\`, \`space_saturn_planet\`, \`space_rocket_launch\`, \`space_satellite_orbit\`, \`space_telescope_tripod\`) · Khoa học–Sinh học (\`sci_dna_helix\`, \`sci_atom_model\`, \`sci_human_brain\`, \`sci_human_heart\`, \`sci_microscope_lab\`, \`sci_flask_beaker_set\`, \`sci_magnet_field\`, \`sci_prism_rainbow\`, \`sci_greenhouse_earth\`, \`sci_ecosystem_foodweb\`) · Biểu đồ–Tài chính (\`chart_bar_3d_stand\`, \`chart_pie_3d_stand\`, \`chart_line_stock_board\`, \`chart_balance_scale\`, \`prop_gold_coin_stack\`, \`prop_piggy_bank\`, \`prop_hourglass_time\`, \`prop_idea_lightbulb\`) · Công nghệ–Lịch sử (\`tech_ai_chip_core\`, \`tech_server_rack\`, \`tech_hologram_board\`, \`tech_robot_helper\`, \`tech_cyber_shield\`, \`hist_world_globe\`, \`hist_pyramid_egypt\`, \`hist_compass_vintage\`).`);
  lines.push('');

  // =========================================================================
  // SECTION 6: INTERACTIVE HAND/SCENE PROPS
  // =========================================================================
  lines.push(`## 6. ĐẠO CỤ CẦM TAY & NỘI THẤT IK (${guide.props.length} món — dùng cho visual= và act=)`);
  const groupedProps = new Map<string, AgentGuidePropItem[]>();
  for (const p of guide.props) {
    const arr = groupedProps.get(p.themeLabel) ?? [];
    arr.push(p);
    groupedProps.set(p.themeLabel, arr);
  }
  for (const [themeLabel, list] of groupedProps.entries()) {
    lines.push(`### ${themeLabel}`);
    for (const p of list) {
      lines.push(`- \`${p.id}\` (${p.labelVi}) — hỗ trợ: ${p.verbs.join(', ')}`);
    }
  }
  lines.push('');

  // =========================================================================
  // SECTION 7: IK VERBS, ACTION DEFINITIONS & MOOD MATRIX
  // =========================================================================
  lines.push(`## 7. ĐỘNG TỪ TƯƠNG TÁC IK (\`act=\`), ĐỊNH NGHĨA \`action=\` & MA TRẬN MOOD ↔ ACTION`);
  lines.push(`### 7.1. ${guide.verbs.length} động từ tương tác cảnh (\`act=\`):`);
  for (const v of guide.verbs) {
    lines.push(`- \`${v.syntax}\` — ${v.descriptionVi}`);
  }
  lines.push('');
  lines.push(`### 7.2. Định nghĩa ${ACTION_IDS.length} hành động cơ thể (\`action=\`) [SUPPORTED]:`);
  for (const actionId of ACTION_IDS) {
    const info = ACTION_DEFINITIONS[actionId];
    const allowedMoods = getAllowedMoodsForAction(actionId);
    lines.push(
      `- \`${actionId}\` — ${info.meaningVi} (hợp mood: ${allowedMoods.map((m) => `\`${m}\``).join(', ')})`
    );
  }
  lines.push('');
  lines.push(`### 7.3. Ma trận Mood ↔ Action hợp lệ (tránh lỗi \`MOOD_ACTION_MISMATCH\`) & Gợi ý FX / Camera:`);
  for (const row of guide.moodActions) {
    const fxCam = MOOD_FX_CAMERA_GUIDE.find((g) => g.mood === row.mood);
    lines.push(
      `- \`mood=${row.mood}\` → chỉ dùng \`action=\`: ${row.actions.map((a) => `\`${a}\``).join(', ')} | Gợi ý \`fx=\`: ${fxCam?.recommendedFx.map((f) => `\`${f}\``).join(', ') ?? '-'} | Gợi ý \`cam=\`: ${fxCam?.recommendedCams.map((c) => `\`${c}\``).join(', ') ?? '-'}`
    );
  }
  lines.push('');

  // =========================================================================
  // SECTION 8: FX, SFX & BGM
  // =========================================================================
  lines.push(`## 8. HIỆU ỨNG BIỂU CẢM (\`fx=\`), HẠT VẬT LÝ 3D (\`@fx3d\`), ÂM THANH (\`sfx=\` — ${guide.sfxIds.length}) & NHẠC NỀN (\`bgm\` — ${guide.bgmIds.length})`);
  lines.push(`- **fx=** (icon 2D trên đầu nhân vật, ghép bằng \`,\`): ${guide.fxTypes.map((f) => `\`${f.id}\` (${f.labelVi})`).join(', ')}`);
  lines.push(
    `- **@fx3d** (${PARTICLE_FX_3D_IDS.length} hệ hạt vật lý 3D thật trên sân khấu, dùng lệnh riêng \`@fx3d <type> at=<asset_id|speaker> scale=<0.2..4>\` và \`@clear_fx3d\`): ${PARTICLE_FX_3D_IDS.map((f) => `\`${f}\``).join(', ')}`
  );
  lines.push(
    `- **sfx=** (có thể ghép bằng \`,\`): ${guide.sfxIds.map((s) => `\`${s.id}\` (${s.durationSec.toFixed(1)}s)`).join(', ')}`
  );
  lines.push(
    `- **Nhạc nền BGM** (dùng ở frontmatter \`bgm:\` hoặc lệnh \`@bgm <id>\`): ${guide.bgmIds.map((b) => `\`${b.id}\` (${b.tags.slice(0, 3).join('/')})`).join(', ')}`
  );
  lines.push('');

  // =========================================================================
  // SECTION 9: ERA COMPATIBILITY & ERROR CATALOGUE
  // =========================================================================
  lines.push(`## 9. MA TRẬN TƯƠNG THÍCH THỜI ĐẠI & BẢNG MÃ LỖI KIỂM DUYỆT (LINTER)`);
  lines.push(`### 9.1. Quy tắc tránh lệch thời đại (\`ANACHRONISM\`)`);
  lines.push(`- Bối cảnh **cổ điển / nông thôn / hoàng cung** (\`old_study\`, \`bedroom_old\`, \`corridor_night\`, \`village_yard\`, \`temple_courtyard\`, \`rice_field_farm\`, \`ben_do_que\`, \`ancient_palace\`, \`martial_arts_dojo\`): KHÔNG đặt điện thoại (\`smartphone\`, \`equip_smartphone\`), laptop, ô tô, xe buýt hay khủng long (trừ kịch bản xuyên không/giả tưởng chủ đích).`);
  lines.push(`- Bối cảnh **tiền sử** (\`prehistoric_valley\`): dùng khủng long, đá, cây cổ đại, dụng cụ thám hiểm; KHÔNG đặt đồ điện tử hiện đại.`);
  lines.push(`- Bối cảnh **hiện đại / phố Việt / công nghệ** (\`cafe_corner\`, \`modern_office\`, \`podcast_studio\`, \`classroom_vn\`, \`night_street_neon\`, \`kitchen_home\`, \`living_room_modern\`, \`workshop_garage\`, \`hospital_clinic\`, \`train_station\`, \`city_street_day\`, \`park_garden\`, \`rooftop_skyline\`, \`gym_boxing_ring\`, \`cyber_lab_sci_fi\`, \`tra_da_via_he\`, \`quan_pho_dem\`, \`tiem_tap_hoa_vn\`): KHÔNG đặt khủng long (\`animal_dino_*\`) trừ kịch bản hài/giả tưởng.`);
  lines.push('');
  lines.push(`### 9.2. Bảng mã lỗi kiểm duyệt của Studio 3D (AI bắt buộc tự kiểm tra trước khi xuất)`);
  lines.push(`| Mã lỗi / Cảnh báo | Mức độ | Nguyên nhân | Cách sửa |`);
  lines.push(`|---|---|---|---|`);
  lines.push(`| \`UNKNOWN_CHAR\` | Error | \`speaker=\`, \`partner=\` hoặc \`extras=\` không có trong Mục 2 | Đổi sang mã nhân vật hợp lệ hoặc \`narrator\` |`);
  lines.push(`| \`UNKNOWN_SCENE\` | Error | \`@scene\` không tồn tại trong Mục 3 | Chọn đúng \`scene_id\` trong ${guide.scenes.length} bối cảnh |`);
  lines.push(`| \`UNKNOWN_OBJECT_3D\` | Error | Mã \`@object\` / \`obj=\` không có trong Mục 5 | Chọn đúng \`asset_id\` trong Mục 5 |`);
  lines.push(`| \`UNKNOWN_VISUAL\` | Error | Mã \`visual=\` không phải \`host\`, đạo cụ Mục 6 hay vật thể Mục 5 | Sửa lại mã đúng theo Mục 5/6 |`);
  lines.push(`| \`DUPLICATE_LINE_ID\` | Error | Trùng mã \`#Lxxx\` giữa 2 dòng | Đánh số tăng dần duy nhất \`#L001\`, \`#L002\`... |`);
  lines.push(`| \`MISSING_VISUAL\` | Error | Dòng thoại thiếu thuộc tính \`visual=\` | Luôn thêm \`visual=host\` hoặc mã đạo cụ |`);
  lines.push(`| \`MISSING_ACT_VISUAL\` | Warning | \`act=\` thao tác đạo cụ chưa có trong \`visual=\` và chưa cầm từ trước | Thêm đạo cụ đó vào \`visual=\` (nối bằng \`+\`) |`);
  lines.push(`| \`UNKNOWN_ACTION\` | Error | \`action=\` không nằm trong ${ACTION_IDS.length} hành động Mục 7.2 | Chỉ dùng đúng mã hành động trong Mục 7.2 |`);
  lines.push(`| \`MOOD_ACTION_MISMATCH\` | Error / Info | \`action=\` không nằm trong danh sách cho phép của \`mood=\` (tự hạ xuống \`Info\` khi có \`expression=\` hợp lệ) | Đối chiếu lại Bảng 7.3 hoặc thêm \`expression=\` tường minh |`);
  lines.push(`| \`INVALID_EXPRESSION\` | Error | \`expression=\` không thuộc ${expressionList.length} biểu cảm khuôn mặt | Chọn đúng mã trong Mục 1.3 |`);
  lines.push(`| \`INVALID_WEATHER\` | Error | \`@weather\` sai loại (${weatherList.length} loại) hoặc tham số ngoài biên | Đối chiếu cú pháp \`@weather\` ở Mục 1.2 |`);
  lines.push(`| \`INVALID_LIGHTING\` | Error | \`@lighting\` sai preset (${lightingList.length} preset), sai \`direction=\` hoặc tham số ngoài biên | Đối chiếu cú pháp \`@lighting\` ở Mục 1.2 |`);
  lines.push(`| \`INVALID_CAMERA_PARAMETER\` | Error | \`dolly\` (\`-3..3\`), \`pan\` (\`-3..3\`), \`tilt\` (\`-2..2\`), \`dutch_angle\` (\`-35..35\`), \`cam_duration\` (\`0.1..15\`), \`framing\` sai giá trị | Giữ tham số đúng biên Mục 1.3 |`);
  lines.push(`| \`CAMERA_TARGET_NOT_FOUND\` | Warning | \`cam_target=\` hoặc \`track=\` tham chiếu tới ID không có trong cảnh | Đổi sang \`speaker\`, \`partner\`, \`center\` hoặc ID có trong cảnh |`);
  lines.push(`| \`INVALID_CROWD_ACTION\` | Error | \`extras_action=\` không nằm trong ${crowdActionList.length} hành vi quần chúng | Chọn đúng hành vi đám đông ở Mục 1.3 |`);
  lines.push(`| \`INVALID_ACT_VERB\` | Error | Động từ trong \`act=\` không nằm trong ${guide.verbs.length} động từ Mục 7.1 | Chỉ dùng ${guide.verbs.length} động từ chuẩn |`);
  lines.push(`| \`BAD_PROP_VERB\` | Error | Đạo cụ không hỗ trợ động từ đó (vd: \`drink(letter)\`) | Kiểm tra mục "hỗ trợ:" ở Mục 6 |`);
  lines.push(`| \`BAD_ANIM_FOR_ASSET\` | Error | \`anim=\` không thuộc danh sách hoạt ảnh của vật thể 3D | Xem mục \`anim:\` của từng vật thể ở Mục 5.3 |`);
  lines.push(`| \`INVALID_STAND_UP\` | Warning | Gọi \`stand_up\` khi nhân vật chưa \`sit\`/\`kneel\`/\`lie_down\`/\`crouch\` trong cùng cảnh | Gọi \`sit(chair_spot)\` (hoặc \`kneel\`/\`lie_down\`/\`crouch\`) trước hoặc bỏ \`stand_up\` |`);
  lines.push(`| \`INVALID_FX2D\` / \`UNKNOWN_SFX\` / \`UNKNOWN_BGM\` | Error | Mã \`fx=\`, \`sfx=\` hoặc \`bgm\` không có trong Mục 8 | Chọn đúng mã FX/âm thanh/BGM trong Mục 8 |`);
  lines.push(`| \`BAD_CAM_FOR_CONTEXT\` | Warning | \`cam=ots\` thiếu \`partner=\` hoặc \`cam=insert\` chỉ có \`visual=host\` | Bổ sung \`partner=\`/đạo cụ hoặc đổi \`cam=\` |`);
  lines.push(`| \`CAM_REPEAT_3X\` | Warning | Lặp cùng 1 \`cam=\` 3 dòng liên tiếp trong cùng cảnh | Đổi sang góc quay bổ trợ ở dòng thứ 3 |`);
  lines.push(`| \`TOO_MANY_OBJECTS\` / \`OUT_OF_BOUNDS\` | Warning | Quá 6 \`@object\`/cảnh hoặc tọa độ vượt biên an toàn | Giảm bớt bằng \`@remove_object\` và giữ \`x,z\` trong biên |`);
  lines.push(`| \`INVALID_DIAGRAM\` | Error | Loại \`@diagram\`, \`preset=\`, \`format=\` hoặc \`pos=\` không hợp lệ | Chỉ dùng loại \`${DIAGRAM_TYPES.join('|')}\`, preset \`${ORBIT_DIAGRAM_PRESETS.join('|')}\`, format \`${DIAGRAM_NUMBER_FORMATS.join('|')}\`, pos \`${DIAGRAM_POSITIONS.join('|')}\` |`);
  lines.push(`| \`ANACHRONISM\` | Warning | Vật thể lệch thời đại so với bối cảnh | Đổi sang vật thể cùng thời đại |`);
  lines.push('');

  // =========================================================================
  // SECTION 10: STORYTELLING, PACING, SAFETY & WORKFLOW
  // =========================================================================
  lines.push(`## 10. QUY TẮC KỂ CHUYỆN, NHỊP ĐIỆU, AN TOÀN & QUY TRÌNH TỰ KIỂM DUYỆT`);
  lines.push(`1. **Cấu trúc kịch bản 4 hồi**: Hook vật lý trong **3 giây đầu** (L001) → Leo thang nhân-quả giữ neo tọa độ không gian → Bước ngoặt giải mã (đổi ánh sáng/thời tiết, POV hoặc \`@diagram\`) → Cú chốt hài hước + Outro CTA (\`host_meocam\` solo).`);
  lines.push(`2. **Nhịp điệu thực nghiệm (Pacing)**: Với **9:16 Shorts**, mỗi dòng thoại **9–13 từ** tiếng Việt (≈ **3.5–4.4s/shot**, tức \`target_duration_sec / 4.0\` dòng) để khớp nhịp cắt sắc gọn; với **16:9 dài**, mỗi dòng **14–20 từ** (≈ 4.5–6.0s/shot). Dùng chuyển động camera có mục đích rõ ràng theo nhịp kịch bản (tĩnh khi cần tập trung, động khi theo hành động hoặc tiết lộ).`);
  lines.push(`3. **Quy tắc \`highlights\`**: Tối thiểu 1 highlight (tối đa 3); mỗi đoạn highlight dài khoảng 12–60 giây, \`from\` và \`to\` phải tồn tại, liên tục (\`from <= to\`), tiêu đề ngắn gọn hấp dẫn (< 70 ký tự).`);
  lines.push(`4. **An toàn nội dung**: Các cảnh chiến tranh, lịch sử hoặc đối đầu (\`war_battlefield\`, vũ khí) phải thể hiện **phi bạo lực, không máu me, mang tính giáo dục/anh hùng, phù hợp mọi lứa tuổi**.`);
  lines.push(`5. **Quy trình nội bộ của AI (KHÔNG in ra ngoài)**: (1) Chọn 1 nghịch lý/chủ đề + chia 4 hồi theo Mục 0.2 → (2) Map từng câu thoại sang 1 combo thị giác trong Mục 0.3 (tuyệt đối không nói chay) → (3) Cân độ dài từng câu 9–13 từ (9:16) → (4) Tự đối chiếu 8 cạm bẫy Mục 0.4 + Bảng lỗi Mục 9.2 + Ma trận Mood↔Action Mục 7.3 → (5) **CHỈ xuất duy nhất file \`script.md\` hoàn chỉnh**. Nếu đề bài người dùng còn ngắn hoặc thiếu chi tiết, tự suy luận mặc định hợp lý thay vì hỏi lại.`);
  lines.push('');

  // =========================================================================
  // SECTION 11: 4 VERIFIED FULL SAMPLE SCRIPTS + BAD->GOOD TABLE
  // =========================================================================
  lines.push(`## 11. 4 KỊCH BẢN MẪU CHUẨN 0 LỖI (BAO PHỦ ĐỦ 9 GÓC QUAY & PHONG CÁCH @RicksClips3000) & LỖI THƯỜNG GẶP`);
  lines.push(`### Mẫu 1 — Kể chuyện cổ điển & Đời thường (\`establishing_wide\`, \`reaction\`, \`ots\`, \`readable_action\`)`);
  lines.push('```markdown');
  lines.push(
    createAgentStarterScript({
      primarySpeakerId: customChars[0]?.id ?? 'host_meocam',
      partnerId: customChars[1]?.id ?? 'ong_giao',
      sceneId: 'old_study',
    }).trim()
  );
  lines.push('```');
  lines.push('');
  lines.push(`### Mẫu 2 — Chiến trường lịch sử phi bạo lực (\`establishing_wide\`, \`low_angle\`, \`insert\`, \`high_angle\`, \`reveal_pullback\`, \`@move_object\`, \`@remove_object\`, \`pause=\`, \`narrator\`)`);
  lines.push('```markdown');
  lines.push(createBattlefieldSampleScript().trim());
  lines.push('```');
  lines.push('');
  lines.push(`### Mẫu 3 — Phiêu lưu Tiền sử & Đảo ngọc (\`orbit\`, \`@clear_objects\`, \`obj=\` gọn nối bằng \`;\`, \`sit_on\`, \`walk_and_interact\`)`);
  lines.push('```markdown');
  lines.push(createPrehistoricOceanSampleScript().trim());
  lines.push('```');
  lines.push('');
  lines.push(`### Mẫu 4 — Short 9:16 Viral Capsule-Noodle 3D kiểu @RicksClips3000 (\`@fx3d\`, \`path=\`/\`crash_at=\`, \`cam_mode=macro|pov\`, \`drone_pullback\`, \`angry_fire\`/\`cool_shades\`/\`target_lock\`, \`@diagram\`)`);
  lines.push('```markdown');
  lines.push(createCapsuleShortsSampleScript().trim());
  lines.push('```');
  lines.push('');
  lines.push(`### Bảng Lỗi thường gặp (Sai → Đúng)`);
  lines.push(`- **Sai**: \`extras=ba_ngoai\` → **Đúng**: \`extras=ba_lao\` (chỉ dùng ID có trong Mục 2).`);
  lines.push(`- **Sai**: Đổi \`## @scene cafe_corner\` rồi gọi ngay \`act=stand_up(chair_approach)\` → **Đúng**: Đổi cảnh tự reset tư thế đứng; chỉ gọi \`stand_up\` sau \`sit\` trong cùng cảnh.`);
  lines.push(`- **Sai**: \`cam=ots\` (không phải \`cam_mode=pov|interior\`) mà thiếu \`partner=\` → **Đúng**: Thêm \`partner=ong_giao\`, hoặc dùng \`cam_mode=pov mount=<vehicle>\` khi quay POV lái xe 1 mình.`);
  lines.push(`- **Sai**: \`dolly=push_in\` / \`pan=left_to_right\` / \`cam=establishing\` → **Đúng**: \`dolly=in\` / \`pan=right\` / \`cam=establishing_wide\`.`);
  lines.push(`- **Sai**: \`@object vehicle_sedan_car interact=drive actor=speaker\` rồi lại viết \`act=drive(vehicle_sedan_car)\` → **Đúng**: Viết \`action=sit act=steer(vehicle_sedan_car)\` để tránh trùng đăng ký điều khiển.`);
  lines.push(`- **Sai**: \`mood=witty expression=dizzy action=shock_jump\` → **Đúng**: \`mood=surprised expression=dizzy action=shock_jump\` (luôn khớp Ma trận Mood↔Action để pass Gate G6).`);
  lines.push(`- **Sai**: \`cam=insert visual=host\` (không có đạo cụ/vật thể) → **Đúng**: Đặt \`@object\` mục tiêu (vd: \`prop_flip_counter\`) cùng \`cam_mode=macro cam_target=prop_flip_counter dolly=in\`, hoặc thêm đạo cụ vào \`visual=\`.`);
  lines.push(`- **Sai**: \`obj=animal_corgi_dog@(1,0.5),prop_lantern@(-1,0)\` → **Đúng**: Nối nhiều \`obj=\` bằng dấu chấm phẩy \`;\`: \`obj=animal_corgi_dog@(1,0.5,1):walk:follow_character:speaker;prop_lantern@(-1,0,1):idle:none:speaker\`.`);
  lines.push(`- **Sai**: \`act=drink(letter)\` → **Đúng**: \`act=pick_up(letter);read(letter)\` (đúng động từ đạo cụ hỗ trợ ở Mục 6).`);
  lines.push('');

  // =========================================================================
  // SECTION 12: ENGINE CAPABILITY STATUS (v3.3 — UNIFIED CAPSULE-NOODLE 3D)
  // =========================================================================
  lines.push(`## 12. TRẠNG THÁI TÍNH NĂNG ENGINE (v3.3 — CAPSULE-NOODLE 3D TOÀN HỆ THỐNG)`);
  lines.push(`### 12.1. Tất cả tính năng đã hỗ trợ đầy đủ (\`SUPPORTED\`)`);
  lines.push(`- \`SUPPORTED\` **${guide.scenes.length} bối cảnh 3D chuẩn mét thực** (17 bối cảnh cốt lõi + 10 bối cảnh Phase 2 + 5 bối cảnh mở rộng \`rooftop_skyline\`, \`martial_arts_dojo\`, \`gym_boxing_ring\`, \`ancient_palace\`, \`cyber_lab_sci_fi\` + 4 bối cảnh Việt Nam quen thuộc \`tra_da_via_he\` "Trà Đá Méo Cam", \`quan_pho_dem\`, \`tiem_tap_hoa_vn\`, \`ben_do_que\` + đại lộ ngoại ô \`endless_highway\`).`);
  lines.push(`- \`SUPPORTED\` **${guide.characters.length} nhân vật 3D đồng nhất chuẩn Capsule-Noodle 3D (@RicksClips3000 — \`rig_style: capsule_noodle\`)** (thân viên nang gọn mượt, tay chân ống cao su Bezier tự bám mỏ neo đạo cụ, đa dạng dáng người & trang phục/mũ nón).`);
  lines.push(`- \`SUPPORTED\` **${ACTION_IDS.length} hành động 3D (\`action=\`)**, **${guide.verbs.length} động từ IK (\`act=\`)** (gồm bộ 6 động từ tương tác đạo cụ đa chủ đề \`plant\`, \`climb\`, \`hammer\`, \`chop\`, \`lounge\`, \`toss_items\` cùng \`throw\`/\`catch\` \`ThrowPhysics3D\`), **${guide.objects3d.length} vật thể 3D** (gồm xe cứu hộ \`vehicle_tow_truck\`, xe cảnh sát \`vehicle_police_suv\`, biển mũi tên đèn nháy \`prop_marquee_arrow\`, súng/biển radar tốc độ \`prop_speed_radar\`, thang leo \`prop_ladder\`, ghế xếp \`prop_lawn_chair\`, rìu \`tool_axe\`) với vòng đời & hư hại (\`grow\`, \`chop_fall\`, \`crash_damage\`, \`flip_crash\`, \`marquee_flash\`, \`speed_radar\`, \`wipers_on\`, \`door_open\`).`);
  lines.push(`- \`SUPPORTED\` **${MOOD_IDS.length} Mood**, **${expressionList.length} biểu cảm khuôn mặt (\`expression=\`, gồm \`angry_fire\` mắt rực lửa, \`target_lock\` mắt khóa mục tiêu, \`cool_shades\` kính râm ngầu, \`crying\`, \`dizzy\`, \`love\`, \`shocked\`)**, **${guide.fxTypes.length} hiệu ứng FX2D/3D** & **6 hạt vật lý 3D (\`@fx3d dust_cloud|leaf_burst|debris_shockwave|smoke_plume|cash_rain|rain_streaks\`)**.`);
  lines.push(`- \`SUPPORTED\` **\`@weather\`** (${weatherList.length} loại thời tiết InstancedMesh 3D) & **\`@lighting\`** (${lightingList.length} preset + Kelvin \`temp=\` + hướng chiếu \`direction=\` + chuyển mượt \`duration=\`).`);
  lines.push(`- \`SUPPORTED\` **Camera nâng cao**: \`cam_target=\`, \`cam_duration=\`, \`cam_shake=\`, \`dolly=\` (gồm \`crane_up\`, \`crane_down\`, \`drone_pullback\` bay cao kéo lùi), \`cam_mode=\` (\`standard|interior|pov|macro\`), \`mount=\`, \`beats=\`, \`pan=\`, \`tilt=\`, \`track=\`, \`dutch_angle=\`, \`close_up\`, \`two_shot\`, \`framing=\` (${framingList.length} khung hình chuẩn điện ảnh).`);
  lines.push(`- \`SUPPORTED\` **Quần chúng thông minh**: \`extras_action=\` (${crowdActionList.length} hành vi, hỗ trợ alias \`extras_act=\`), \`extras_formation=\` (\`arc|line|cluster|scatter\`), \`extras_delay=\`, \`extras_stagger=\`, tối đa 12 diễn viên phụ lệch pha tự nhiên.`);
  lines.push(`- \`SUPPORTED\` **Lip-Sync 9 visemes tiếng Việt & 5 kiểu phụ đề tùy chọn** (mặc định \`outline_yellow\` không nền viền đen tô vàng từ đang đọc, xem trước trực tiếp & xuất đồng bộ vào MP4).`);
  lines.push(`- \`SUPPORTED\` **Explainer Mode (\`@diagram\` + 36 mô hình 3D chuyên sâu)**: ${DIAGRAM_TYPES.length} loại biểu đồ/sơ đồ động (\`${DIAGRAM_TYPES.join('`, `')}\`), định dạng số thực tế (\`${DIAGRAM_NUMBER_FORMATS.join('`, `')}\`), ${ORBIT_DIAGRAM_PRESETS.length} mô phỏng vật lý–tài chính–khoa học thời gian thực (\`${ORBIT_DIAGRAM_PRESETS.join('`, `')}\`) và 4 bộ mô hình 3D Vũ trụ, Khoa học–Sinh học, Biểu đồ–Tài chính, Công nghệ–Lịch sử.`);
  lines.push(`### 12.2. 7 Gói Chủ Đề 3D (Theme Packs) gợi ý phối cảnh`);
  lines.push(`- **Đời sống & Gia đình**: \`kitchen_home\`, \`living_room_modern\`, \`bedroom_old\`, \`cafe_corner\`, \`tra_da_via_he\`, \`quan_pho_dem\`, \`tiem_tap_hoa_vn\`.`);
  lines.push(`- **Phố thị & Giao thông**: \`city_street_day\`, \`endless_highway\`, \`night_street_neon\`, \`rooftop_skyline\`, \`train_station\`, \`alley_fog\`, \`market_edge\`.`);
  lines.push(`- **Công sở, Thể thao & Khoa học**: \`modern_office\`, \`podcast_studio\`, \`classroom_vn\`, \`workshop_garage\`, \`hospital_clinic\`, \`gym_boxing_ring\`, \`cyber_lab_sci_fi\`.`);
  lines.push(`- **Thiên nhiên & Phiêu lưu**: \`park_garden\`, \`forest_clearing\`, \`mountain_pass\`, \`riverside_dock\`.`);
  lines.push(`- **Làng quê, Võ đường & Cổ điển**: \`village_yard\`, \`rice_field_farm\`, \`ben_do_que\`, \`old_study\`, \`temple_courtyard\`, \`martial_arts_dojo\`, \`ancient_palace\`, \`corridor_night\`.`);
  lines.push(`- **Chiến tranh & Lịch sử**: \`war_battlefield\`.`);
  lines.push(`- **Tiền sử & Đại dương**: \`prehistoric_valley\`, \`tropical_island\`, \`underwater_reef\`.`);
  lines.push(`### 12.3. Lộ trình mở rộng tương lai (\`PROPOSED\` — chưa kích hoạt trong bản v3.3)`);
  lines.push(`- \`PROPOSED\` Mô phỏng vải/nước mềm động (soft-body cloth/fluid simulation) và biểu cảm vi mô tự động bằng blendshape 3D.`);
  lines.push('');
  lines.push(
    `> **Đầu ra yêu cầu cho AI**: Khi người dùng đưa chủ đề/câu chuyện, hãy **chỉ trả về toàn bộ nội dung file \`script.md\` hoàn chỉnh** (bắt đầu bằng \`---\`), chỉ định rõ bối cảnh (\`@scene\`), thời tiết/ánh sáng (\`@weather\`, \`@lighting\`), nhạc nền (\`@bgm\`), vật thể 3D & tương tác (\`@object\`), nhân vật trong khung (\`speaker=\`, \`partner=\`, \`extras=\`), góc quay (\`cam=\`), chuỗi hành động (\`act=\`) và lời thoại tiếng Việt — KHÔNG giải thích thừa để người dùng dán trực tiếp vào Studio và bấm **Sinh Video 3D**.`
  );

  return lines.join('\n');
}
