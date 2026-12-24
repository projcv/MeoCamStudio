import { z } from 'zod';
import {
  CHARACTER_ARCHETYPES,
  CharacterWorkshopSpecSchema,
  type CharacterActionMode,
  type CharacterWorkshopSpec,
} from '../../studio-core/src/character';
import { CHARACTER_PRESETS } from '../../studio-core/src/content/characters/presets';
import {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  type InteractivePropMeta,
} from '../../studio-core/src/packs/storytelling/propCatalog';
import type { AudioCatalog, PackManifest, ParsedScript, ShotPlan } from '../../studio-core/src/schemas';
import type { InteractionVerb } from '../../studio-core/src/schemas/v2';
import { SCENE_CATEGORIES } from '../../studio-core/src/tokens/scene.tokens';
import { ALL_ACTIONS, type ActionType } from '../../studio-core/src/tokens/tokens';
import { ALL_SCENE_SPECS_V3 } from '../../studio-core/src/scene/specs';
import { EPISODE_PRESETS, type EpisodePreset } from '../../episodes/presets';
import {
  SCENE_INTERACTION_OPTIONS,
  type SceneInteractionDemoId,
} from '../components/SceneStudioDrawer';
import {
  AssetCollectionSchema,
  DEFAULT_ASSET_COLLECTIONS,
  GraphicStyleSchema,
  PlacedSceneAssetSchema,
  StudioAssetSchema,
  type AssetCollection,
  type GraphicStyle,
  type PlacedSceneAsset,
  type StudioAsset,
} from './assetLibrary';

export type ProjectAssetCategory =
  | 'character'
  | 'scene'
  | 'prop'
  | 'action'
  | 'audio'
  | 'episode';

export interface SavedProjectCharacter {
  uid: string;
  savedAt: string;
  notes: string;
  tags: string[];
  spec: CharacterWorkshopSpec;
}

export interface SavedProjectEpisode {
  uid: string;
  slug: string;
  label: string;
  savedAt: string;
  markdown: string;
}

export interface ProjectWorkspaceState {
  version: 1;
  projectName: string;
  projectNotes: string;
  updatedAt: string;
  customCharacters: SavedProjectCharacter[];
  customEpisodes: SavedProjectEpisode[];
  pinnedUids: string[];
  assetNotes: Record<string, string>;
  projectGraphicStyle: GraphicStyle;
  customAssets: StudioAsset[];
  assetCollections: AssetCollection[];
  favoriteAssetIds: string[];
  sceneAssets: PlacedSceneAsset[];
}

export interface ProjectAssetRecord {
  uid: string;
  id: string;
  category: ProjectAssetCategory;
  subType: string;
  title: string;
  subtitle: string;
  group: string;
  tags: readonly string[];
  source: 'builtin' | 'custom';
  scriptSnippet: string;
  swatches?: readonly string[];
  metaPairs: readonly { label: string; value: string }[];
  characterSpec?: CharacterWorkshopSpec;
  propMeta?: InteractivePropMeta;
  sceneId?: string;
  choreographyId?: SceneInteractionDemoId;
  workshopActionId?: CharacterActionMode;
  stageActionId?: ActionType;
  audioKind?: 'sfx' | 'bgm' | 'voice';
  episodeMarkdown?: string;
}

export interface ProjectUsageMap {
  byCategoryAndId: Map<string, number>;
  activeCharacters: Set<string>;
  activeScenes: Set<string>;
  activeProps: Set<string>;
  activeActions: Set<string>;
  activeAudio: Set<string>;
}

export const PROJECT_STORAGE_KEY = 'meocam_studio_project_workspace_v1';

const SavedProjectCharacterSchema = z.object({
  uid: z.string().min(1),
  savedAt: z.string(),
  notes: z.string().default(''),
  tags: z.array(z.string()).default([]),
  spec: CharacterWorkshopSpecSchema,
});

const SavedProjectEpisodeSchema = z.object({
  uid: z.string().min(1),
  slug: z.string().min(1),
  label: z.string().min(1),
  savedAt: z.string(),
  markdown: z.string(),
});

export const ProjectWorkspaceStateSchema = z.object({
  version: z.literal(1),
  projectName: z.string().min(1),
  projectNotes: z.string().default(''),
  updatedAt: z.string(),
  customCharacters: z.array(SavedProjectCharacterSchema).default([]),
  customEpisodes: z.array(SavedProjectEpisodeSchema).default([]),
  pinnedUids: z.array(z.string()).default([]),
  assetNotes: z.record(z.string(), z.string()).default({}),
  projectGraphicStyle: GraphicStyleSchema.default('2d_cartoon'),
  customAssets: z.array(StudioAssetSchema).default([]),
  assetCollections: z
    .array(AssetCollectionSchema)
    .default([...DEFAULT_ASSET_COLLECTIONS]),
  favoriteAssetIds: z.array(z.string()).default([]),
  sceneAssets: z.array(PlacedSceneAssetSchema).default([]),
});

export function createDefaultProjectWorkspace(): ProjectWorkspaceState {
  return {
    version: 1,
    projectName: 'Dự án Hoạt hình Studio 3D',
    projectNotes:
      'Kho quản lý chuẩn hóa toàn bộ nhân vật, bối cảnh 3D, đạo cụ tương tác, hành động, âm thanh, thư viện tài nguyên dùng chung và kịch bản của dự án.',
    updatedAt: new Date().toISOString(),
    customCharacters: [],
    customEpisodes: [],
    pinnedUids: [
      'char_arch:host_meocam',
      'scene:old_study',
      'prop:tea_cup',
      'prop:wooden_chair',
      'choreo:walk_sit_drink_stand_walk',
    ],
    assetNotes: {},
    projectGraphicStyle: '2d_cartoon',
    customAssets: [],
    assetCollections: [...DEFAULT_ASSET_COLLECTIONS],
    favoriteAssetIds: ['animal_corgi_dog', 'vehicle_motorbike', 'plant_ancient_tree'],
    sceneAssets: [],
  };
}

export function loadProjectWorkspace(): ProjectWorkspaceState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultProjectWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(PROJECT_STORAGE_KEY);
    if (!raw) return createDefaultProjectWorkspace();
    const parsed = JSON.parse(raw);
    const validated = ProjectWorkspaceStateSchema.safeParse(parsed);
    if (validated.success) {
      return validated.data;
    }
    return createDefaultProjectWorkspace();
  } catch {
    return createDefaultProjectWorkspace();
  }
}

export function saveProjectWorkspace(state: ProjectWorkspaceState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: ProjectWorkspaceState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export interface ProjectBundleExport {
  format: 'meocam-studio-project-bundle';
  version: 1;
  exportedAt: string;
  workspace: ProjectWorkspaceState;
  activeScriptMarkdown?: string;
}

const ProjectBundleSchema = z.object({
  format: z.literal('meocam-studio-project-bundle'),
  version: z.literal(1),
  exportedAt: z.string(),
  workspace: ProjectWorkspaceStateSchema,
  activeScriptMarkdown: z.string().optional(),
});

export function serializeProjectBundle(
  workspace: ProjectWorkspaceState,
  activeScriptMarkdown?: string
): string {
  const bundle: ProjectBundleExport = {
    format: 'meocam-studio-project-bundle',
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace,
    activeScriptMarkdown,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseProjectBundle(rawJson: string): {
  ok: true;
  bundle: ProjectBundleExport;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: `JSON không hợp lệ: ${err instanceof Error ? err.message : 'Lỗi cú pháp'}`,
    };
  }
  const bundleRes = ProjectBundleSchema.safeParse(parsed);
  if (bundleRes.success) {
    return { ok: true, bundle: bundleRes.data };
  }
  // Fallback: allow raw ProjectWorkspaceState JSON directly
  const wsRes = ProjectWorkspaceStateSchema.safeParse(parsed);
  if (wsRes.success) {
    return {
      ok: true,
      bundle: {
        format: 'meocam-studio-project-bundle',
        version: 1,
        exportedAt: new Date().toISOString(),
        workspace: wsRes.data,
      },
    };
  }
  const firstIssue = bundleRes.error.issues[0];
  return {
    ok: false,
    error: `Cấu trúc gói dự án không khớp (${firstIssue?.path.join('.') || 'root'}: ${firstIssue?.message ?? 'Sai định dạng'})`,
  };
}

export function upsertCustomCharacter(
  workspace: ProjectWorkspaceState,
  spec: CharacterWorkshopSpec,
  notes = '',
  tags: string[] = []
): { workspace: ProjectWorkspaceState; saved: SavedProjectCharacter } {
  const safeId = spec.id.trim() || `custom_${Date.now()}`;
  const uid = `char_custom:${safeId}`;
  const existing = workspace.customCharacters.find((c) => c.uid === uid);
  const saved: SavedProjectCharacter = {
    uid,
    savedAt: new Date().toISOString(),
    notes: notes || existing?.notes || '',
    tags: tags.length > 0 ? tags : existing?.tags ?? ['Tự tạo', spec.pack ?? 'chung'],
    spec: {
      ...spec,
      id: safeId,
      accessories: [...spec.accessories],
      catFeatures: { ...spec.catFeatures },
      palette: { ...spec.palette },
    },
  };
  const nextList = existing
    ? workspace.customCharacters.map((c) => (c.uid === uid ? saved : c))
    : [saved, ...workspace.customCharacters];
  return {
    workspace: {
      ...workspace,
      updatedAt: new Date().toISOString(),
      customCharacters: nextList,
    },
    saved,
  };
}

export function deleteCustomCharacter(
  workspace: ProjectWorkspaceState,
  uid: string
): ProjectWorkspaceState {
  return {
    ...workspace,
    updatedAt: new Date().toISOString(),
    customCharacters: workspace.customCharacters.filter((c) => c.uid !== uid),
    pinnedUids: workspace.pinnedUids.filter((p) => p !== uid),
  };
}

export function saveEpisodeSnapshot(
  workspace: ProjectWorkspaceState,
  label: string,
  markdown: string
): { workspace: ProjectWorkspaceState; saved: SavedProjectEpisode } {
  const slugBase = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const slug = slugBase || `episode-${Date.now()}`;
  const uid = `ep_custom:${slug}`;
  const saved: SavedProjectEpisode = {
    uid,
    slug,
    label: label.trim() || slug,
    savedAt: new Date().toISOString(),
    markdown,
  };
  const exists = workspace.customEpisodes.some((e) => e.uid === uid);
  const nextEpisodes = exists
    ? workspace.customEpisodes.map((e) => (e.uid === uid ? saved : e))
    : [saved, ...workspace.customEpisodes];
  return {
    workspace: {
      ...workspace,
      updatedAt: new Date().toISOString(),
      customEpisodes: nextEpisodes,
    },
    saved,
  };
}

export function deleteCustomEpisode(
  workspace: ProjectWorkspaceState,
  uid: string
): ProjectWorkspaceState {
  return {
    ...workspace,
    updatedAt: new Date().toISOString(),
    customEpisodes: workspace.customEpisodes.filter((e) => e.uid !== uid),
    pinnedUids: workspace.pinnedUids.filter((p) => p !== uid),
  };
}

const INTERACTION_VERB_META: Readonly<
  Record<InteractionVerb, { labelVi: string; hintVi: string; example: string }>
> = {
  walk_to: { labelVi: 'Bước tới điểm (walk_to)', hintVi: 'Di chuyển tự nhiên theo trục đường tới Stage Mark hoặc ghế/bàn', example: 'walk_to(chair_spot)' },
  sit: { labelVi: 'Ngồi xuống ghế (sit)', hintVi: 'Gập gối 90°, hạ hông khớp mặt ghế & giữ chân tiếp sàn', example: 'sit(chair_spot)' },
  stand_up: { labelVi: 'Đứng dậy khỏi ghế (stand_up)', hintVi: 'Rướn thân lấy đà, đẩy đứng thẳng & bước thoát mép ghế', example: 'stand_up(chair_approach)' },
  pick_up: { labelVi: 'Nhặt đạo cụ (pick_up)', hintVi: 'Vươn tay nắm vật trên bàn, ẩn bản bàn & gắn vào tay phải đồng bộ', example: 'pick_up(tea_cup)' },
  drink: { labelVi: 'Uống nước / Trà (drink)', hintVi: 'Nâng thẳng đứng trước miệng, nghiêng nhấp cạn mực nước & hạ tay', example: 'drink(tea_cup)' },
  put_down: { labelVi: 'Đặt đạo cụ xuống (put_down)', hintVi: 'Đưa tay về mặt bàn & đặt trả đạo cụ đúng tọa độ không xuyên khối', example: 'put_down(tea_cup)' },
  read: { labelVi: 'Cầm đọc tài liệu (read)', hintVi: 'Nâng sách/thư/laptop tầm mắt, lia đầu đọc & đỡ 2 tay nếu khổ rộng', example: 'read(open_book)' },
  hold: { labelVi: 'Cầm giữ trên tay (hold)', hintVi: 'Giữ đạo cụ ổn định bằng tay phải (đèn dầu, micro, quạt...)', example: 'hold(oil_lamp)' },
  carry: { labelVi: 'Mang đi di chuyển (carry)', hintVi: 'Cầm vật ổn định khi bước đi hoặc chờ thao tác tiếp theo', example: 'carry(ceramic_teapot)' },
  open_door: { labelVi: 'Mở cửa bản lề (open_door)', hintVi: 'Tay vươn nắm tay nắm & đẩy cánh cửa xoay mở mượt mà', example: 'open_door(wooden_door)' },
  point_at: { labelVi: 'Chỉ tay định hướng (point_at)', hintVi: 'Dùng tay trái/phải chỉ về đối tượng hoặc hướng câu chuyện', example: 'point_at(wooden_door)' },
  hand_over: { labelVi: 'Trao tận tay đối tác (hand_over)', hintVi: 'Chuyển giao đạo cụ chính xác sang tay nhân vật đối diện', example: 'hand_over(letter)' },
  look_at: { labelVi: 'Quay nhìn đối tượng (look_at)', hintVi: 'Xoay đầu và ánh mắt bám mục tiêu hoặc nhân vật khác', example: 'look_at(partner)' },
  run_to: { labelVi: 'Chạy nhanh tới điểm (run_to)', hintVi: 'Chạy nhanh hướng tới mục tiêu kèm bụi chân', example: 'run_to(door_front)' },
  turn_to: { labelVi: 'Xoay người về phía (turn_to)', hintVi: 'Xoay thân mượt mà hướng mặt về phía đối tượng', example: 'turn_to(partner)' },
  kneel: { labelVi: 'Quỳ xuống (kneel)', hintVi: 'Quỳ một gối trang trọng hoặc cúi sát mặt đất', example: 'kneel(center)' },
  lie_down: { labelVi: 'Nằm xuống (lie_down)', hintVi: 'Hạ thân nằm nghỉ trên sàn hoặc giường', example: 'lie_down(center)' },
  bow: { labelVi: 'Cúi chào (bow)', hintVi: 'Cúi người lễ phép chào đối tác hoặc khán giả', example: 'bow(partner)' },
  stand: { labelVi: 'Đứng thẳng (stand)', hintVi: 'Trở về tư thế đứng thẳng cân bằng', example: 'stand(center)' },
  crouch: { labelVi: 'Ngồi xổm (crouch)', hintVi: 'Hạ trọng tâm quan sát hoặc né tránh', example: 'crouch(center)' },
  jump: { labelVi: 'Bật nhảy (jump)', hintVi: 'Bật nhảy tại chỗ lên cao rồi tiếp đất mềm', example: 'jump(center)' },
  wave: { labelVi: 'Vẫy tay chào (wave)', hintVi: 'Vẫy tay thân thiện hướng về đối tác', example: 'wave(partner)' },
  nod: { labelVi: 'Gật đầu (nod)', hintVi: 'Gật đầu xác nhận hoặc đồng tình', example: 'nod(partner)' },
  clap: { labelVi: 'Vỗ tay (clap)', hintVi: 'Vỗ tay cổ vũ nhiệt tình trước ngực', example: 'clap(partner)' },
  hug: { labelVi: 'Ôm đối tác (hug)', hintVi: 'Bước tới ôm thân tình cùng đối tác', example: 'hug(partner)' },
  shake_hand: { labelVi: 'Bắt tay (shake_hand)', hintVi: 'Bắt tay giao tiếp hai chiều với đối tác', example: 'shake_hand(partner)' },
  high_five: { labelVi: 'Đập tay (high_five)', hintVi: 'Đập tay ăn mừng cùng đối tác', example: 'high_five(partner)' },
  pet: { labelVi: 'Vuốt ve động vật (pet)', hintVi: 'Tự động cúi phù hợp chiều cao thú cưng để vuốt ve', example: 'pet(animal_corgi_dog)' },
  feed: { labelVi: 'Cho động vật ăn (feed)', hintVi: 'Đưa thức ăn cho thú cưng/động vật', example: 'feed(animal_corgi_dog)' },
  ride_on: { labelVi: 'Cưỡi lên (ride_on)', hintVi: 'Ngồi dạng chân lên yên ngựa hoặc xe hai bánh', example: 'ride_on(vehicle_motorbike)' },
  drive: { labelVi: 'Lái xe (drive)', hintVi: 'Ngồi ghế lái cầm vô lăng hai tay', example: 'drive(vehicle_sedan_car)' },
  dismount: { labelVi: 'Xuống xe/ngựa (dismount)', hintVi: 'Bước xuống về lại tư thế đứng trên sàn', example: 'dismount(center)' },
  push: { labelVi: 'Đẩy vật (push)', hintVi: 'Dùng hai tay tì lực đẩy vật thể về phía trước', example: 'push(cart_front)' },
  pull: { labelVi: 'Kéo vật (pull)', hintVi: 'Dùng hai tay kéo vật thể lùi lại', example: 'pull(cart_front)' },
  throw: { labelVi: 'Ném vật (throw)', hintVi: 'Ném đạo cụ theo quỹ đạo parabol xác định', example: 'throw(tea_cup,partner)' },
  catch: { labelVi: 'Bắt vật (catch)', hintVi: 'Đưa hai tay đón bắt đạo cụ bay tới', example: 'catch(tea_cup)' },
  receive: { labelVi: 'Đón nhận vật (receive)', hintVi: 'Nhận đạo cụ trao từ tay đối tác', example: 'receive(letter)' },
  eat: { labelVi: 'Ăn (eat)', hintVi: 'Đưa thức ăn từ bát/đĩa lên miệng', example: 'eat(rice_bowl_chopsticks)' },
  play: { labelVi: 'Chơi đùa (play)', hintVi: 'Tương tác vui chơi năng động', example: 'play(partner)' },
  write: { labelVi: 'Viết (write)', hintVi: 'Cúi đầu viết tay trên sổ/giấy', example: 'write(notebook)' },
  sweep: { labelVi: 'Quét dọn (sweep)', hintVi: 'Cầm chổi quét sàn qua lại bằng hai tay', example: 'sweep(center)' },
  dig: { labelVi: 'Đào đất (dig)', hintVi: 'Cầm cuốc/xẻng đào đất theo nhịp', example: 'dig(center)' },
  cut: { labelVi: 'Cắt / Thái (cut)', hintVi: 'Thao tác cắt gọn gàng trên mặt bàn', example: 'cut(center)' },
  photograph: { labelVi: 'Chụp ảnh (photograph)', hintVi: 'Đưa máy ảnh ngang mắt căn khung chụp', example: 'photograph(partner)' },
  roll: { labelVi: 'Lăn vật trên sàn (roll)', hintVi: 'Cúi thấp đẩy vật thể lăn sát mặt đất có vòng xoay thực tế', example: 'roll(prop_soccer_ball,partner)' },
  inspect: { labelVi: 'Cầm xem xét 2 tay (inspect)', hintVi: 'Nâng vật ngang tầm mắt bằng hai tay và nghiêng xoay quan sát', example: 'inspect(tea_cup)' },
  strike: { labelVi: 'Vung tay giáng đòn (strike)', hintVi: 'Giơ cao lấy đà rồi vung mạnh xuống mục tiêu kèm rung va chạm', example: 'strike(wooden_club,prop_ammo_crate)' },
  hide_behind: { labelVi: 'Nấp sau vật cản (hide_behind)', hintVi: 'Lách người cúi rạp nấp phòng thủ phía sau vật cản', example: 'hide_behind(prop_ammo_crate)' },
  peek: { labelVi: 'Thò đầu quan sát (peek)', hintVi: 'Nghiêng người ló mặt thận trọng quét ánh nhìn quanh vật cản', example: 'peek(partner)' },
  fall_over: { labelVi: 'Ngã bật ngửa (fall_over)', hintVi: 'Mất thăng bằng ngã lăn ra sàn kèm khói bụi và sao choáng', example: 'fall_over' },
  steer: { labelVi: 'Đánh lái vô-lăng (steer)', hintVi: 'Cầm vô-lăng 2 tay tư thế 10-2 đánh lái mượt trong khoang xe', example: 'steer(vehicle_sedan_car)' },
  buckle: { labelVi: 'Thắt dây an toàn (buckle)', hintVi: 'Vươn tay kéo dây an toàn chéo ngực rồi bấm khóa chốt', example: 'buckle(vehicle_sedan_car)' },
  operate: { labelVi: 'Thao tác máy móc/dụng cụ (operate)', hintVi: 'Bấm công tắc, xoay cần gạt hoặc vặn bu-lông cơ khí chuẩn xác', example: 'operate(vehicle_sedan_car)' },
  pull_cord: { labelVi: 'Kéo dây rèm/đèn (pull_cord)', hintVi: 'Vươn tay nắm kéo dây rèm cửa sổ hoặc công tắc dây giật', example: 'pull_cord(prop_window_blinds)' },
  plant: { labelVi: 'Gieo hạt / Trồng cây (plant)', hintVi: 'Cúi xuống gieo hạt, vỗ đất kích hoạt hạt bụi 3D và cây mọc bật lên', example: 'plant(plant_ancient_tree)' },
  climb: { labelVi: 'Leo thang (climb)', hintVi: 'Bám từng bậc thang 3D bằng tay chân tự động nâng độ cao theo bậc', example: 'climb(prop_ladder)' },
  hammer: { labelVi: 'Đóng búa / Lắp biển (hammer)', hintVi: 'Vung búa nhịp nhàng đóng đinh hoặc lắp biển hiệu kèm tia va chạm 3D', example: 'hammer(prop_marquee_arrow)' },
  chop: { labelVi: 'Chặt cây / Bổ củi (chop)', hintVi: 'Cầm rìu hai tay vung mạnh chặt đổ thân cây kèm mảnh gỗ và lá bay 3D', example: 'chop(tool_axe,plant_ancient_tree)' },
  lounge: { labelVi: 'Ngả lưng thư giãn (lounge)', hintVi: 'Ngả người ra sau trên ghế xếp thư giãn, tay đặt tay vịn tự nhiên', example: 'lounge(prop_lawn_chair)' },
  toss_items: { labelVi: 'Tung tiền / Rải vật phẩm (toss_items)', hintVi: 'Vung hai tay tung mưa tờ tiền/vật phẩm 3D bay lơ lửng quanh người', example: 'toss_items(prop_lawn_chair)' },
  climb_onto: { labelVi: 'Trèo lên giường / bệ (climb_onto)', hintVi: 'Trèo lên giường hoặc bề mặt nâng cao qua bước ngồi mép tự nhiên', example: 'climb_onto(bed)' },
  get_off: { labelVi: 'Bước xuống giường / bệ (get_off)', hintVi: 'Ngồi dậy ra mép giường rồi hạ chân đứng xuống sàn', example: 'get_off(bed)' },
  turn_over: { labelVi: 'Trở mình khi nằm (turn_over)', hintVi: 'Xoay thân mượt giữa nằm ngửa, nằm nghiêng và nằm sấp', example: 'turn_over(side)' },
  cover: { labelVi: 'Đắp chăn (cover)', hintVi: 'Kéo chăn phủ dần lên thân khi đang nằm trên giường', example: 'cover(blanket)' },
  uncover: { labelVi: 'Vén / Hất chăn (uncover)', hintVi: 'Thu chăn ra khỏi người trước khi ngồi dậy', example: 'uncover(blanket)' },
  wear: { labelVi: 'Đội / Mặc phụ kiện (wear)', hintVi: 'Đội nón/mũ hoặc khoác trang phục phụ kiện lên người', example: 'wear(hat)' },
  take_off: { labelVi: 'Tháo / Cởi phụ kiện (take_off)', hintVi: 'Tháo phụ kiện hoặc trang phục đang mang', example: 'take_off(hat)' },
  open: { labelVi: 'Mở cửa / nắp (open)', hintVi: 'Mở cửa phòng, tủ hoặc vật chứa trong bối cảnh', example: 'open(door)' },
  close: { labelVi: 'Đóng cửa / nắp (close)', hintVi: 'Đóng cửa phòng, tủ hoặc vật chứa', example: 'close(door)' },
  put_in: { labelVi: 'Cất vào vật chứa (put_in)', hintVi: 'Đặt đạo cụ đang cầm vào trong hộp hoặc tủ', example: 'put_in(box)' },
  take_out: { labelVi: 'Lấy ra từ vật chứa (take_out)', hintVi: 'Rút đạo cụ từ trong hộp hoặc tủ ra cầm trên tay', example: 'take_out(box)' },
  switch: { labelVi: 'Bật / Tắt công tắc (switch)', hintVi: 'Chạm bật hoặc tắt đèn, quạt, thiết bị trong bối cảnh', example: 'switch(lamp)' },
  close_eyes: { labelVi: 'Nhắm mắt (close_eyes)', hintVi: 'Nhắm kín mí mắt và giữ liên tục qua các shot kế tiếp', example: 'close_eyes' },
  open_eyes: { labelVi: 'Mở mắt (open_eyes)', hintVi: 'Mở mắt trở lại bình thường', example: 'open_eyes' },
  sleep: { labelVi: 'Ngủ (sleep)', hintVi: 'Nhắm mắt ngủ yên kèm nhịp thở sâu chậm đều', example: 'sleep' },
  wake_up: { labelVi: 'Thức giấc (wake_up)', hintVi: 'Mở mắt tỉnh dậy sau giấc ngủ', example: 'wake_up' },
  lean_on: { labelVi: 'Tựa vào vật (lean_on)', hintVi: 'Tựa tay/vai lên quầy, bàn hoặc tường một cách tự nhiên', example: 'lean_on(counter)' },
};

const STAGE_ACTION_LABEL: Readonly<Record<ActionType, string>> = {
  idle: 'Đứng thở tự nhiên',
  talk: 'Diễn thoại & tay cử chỉ',
  walk: 'Đi bộ tiêu chuẩn',
  push_cart: 'Đẩy xe hàng',
  eat: 'Ăn uống nhịp nhàng',
  shock_jump: 'Giật mình bật nhảy',
  wave: 'Vẫy tay chào',
  laugh_bounce: 'Cười nhún vai',
  point: 'Chỉ tay nhấn mạnh',
  cry: 'Khóc gục xúc động',
  neutral: 'Trung tính lắng nghe',
  hold: 'Cầm đạo cụ đứng yên',
  carry: 'Bưng / Mang vật đi',
  run: 'Chạy nhanh',
  jump: 'Bật nhảy',
  crouch: 'Ngồi xổm',
  crawl: 'Bò sát mặt đất',
  walk_back: 'Bước lùi thận trọng',
  kneel: 'Quỳ một gối',
  lie_down: 'Nằm nghỉ',
  bow: 'Cúi chào lễ phép',
  stand: 'Đứng thẳng ngay ngắn',
  sit: 'Ngồi gọn trên ghế',
  stand_up: 'Đứng bật dậy',
  nod: 'Gật đầu đồng tình',
  clap: 'Vỗ tay cổ vũ',
  hug: 'Mở tay ôm ấm áp',
  laugh: 'Cười sảng khoái',
  dance: 'Nhún nhảy vui tươi',
  celebrate: 'Giơ tay ăn mừng',
  shrug: 'Nhún vai bối rối',
  push: 'Đẩy vật về trước',
  pull: 'Kéo vật lại gần',
  throw: 'Ném vật parabol',
  catch: 'Đón bắt vật',
  sweep: 'Quét dọn sàn',
  dig: 'Đào đất nhịp nhàng',
  cut: 'Cắt / Thái nguyên liệu',
  write: 'Viết ghi chép',
  photograph: 'Giơ máy chụp ảnh',
  play: 'Chơi đùa năng động',
  dizzy: 'Xây xẩm choáng váng',
  shake_hand: 'Bắt tay thân thiện',
  high_five: 'Đập tay ăn mừng',
  salute: 'Chào kiểu nhà binh',
  arms_crossed: 'Khoanh tay tự tin',
  thinking_chin: 'Chống cằm suy tư',
  pray_namaste: 'Chắp tay cảm ơn / cầu nguyện',
  flex_muscles: 'Gồng cơ bắp lực sĩ',
  boxing_punch: 'Tung cú đấm Boxing',
  martial_stance: 'Thủ thế võ thuật',
  kick_strike: 'Đá cao võ thuật',
  check_phone: 'Xem điện thoại',
  stretch_yawn: 'Vươn vai thư giãn',
};

const WORKSHOP_ACTION_ITEMS: readonly {
  id: CharacterActionMode;
  labelVi: string;
  hintVi: string;
}[] = [
  { id: 'idle', labelVi: 'Xưởng: Đứng thở', hintVi: 'Kiểm tra tỷ lệ hình khối và ánh sáng đứng yên' },
  { id: 'talk', labelVi: 'Xưởng: Đang nói', hintVi: 'Kiểm tra khẩu hình viseme và nhịp tay diễn thoại' },
  { id: 'walk', labelVi: 'Xưởng: Đi bộ', hintVi: 'Kiểm tra chân tiếp đất y=0 và đánh tay tự nhiên' },
  { id: 'drink_cup', labelVi: 'Xưởng: Cầm cốc uống', hintVi: 'Kiểm tra tay cong uống trà không xuyên đầu/bụng' },
  { id: 'sit_drink', labelVi: 'Xưởng: Ngồi ghế uống trà', hintVi: 'Kiểm tra ghế đẩu tự khớp hông & động tác nhấp trà' },
  { id: 'wave', labelVi: 'Xưởng: Vẫy tay chào', hintVi: 'Kiểm tra biên độ khớp vai và khuỷu tay' },
  { id: 'clap', labelVi: 'Xưởng: Vỗ tay cổ vũ', hintVi: 'Kiểm tra vỗ tay nhịp nhàng trước ngực' },
  { id: 'arms_crossed', labelVi: 'Xưởng: Khoanh tay tự tin', hintVi: 'Kiểm tra tư thế khoanh tay bản lĩnh' },
  { id: 'salute', labelVi: 'Xưởng: Chào nghiêm', hintVi: 'Kiểm tra cử chỉ chào trang trọng' },
  { id: 'flex_muscles', labelVi: 'Xưởng: Gồng cơ bắp', hintVi: 'Kiểm tra dáng lực sĩ khoe bắp tay & hình xăm' },
  { id: 'boxing_punch', labelVi: 'Xưởng: Đấm Boxing', hintVi: 'Kiểm tra tung đòn tay trái phải nhịp nhàng' },
  { id: 'martial_stance', labelVi: 'Xưởng: Thế võ thuật', hintVi: 'Kiểm tra hạ tấn thủ thế võ cổ truyền' },
  { id: 'cry', labelVi: 'Xưởng: Khóc nức nở', hintVi: 'Kiểm tra biểu cảm nước mắt 3D và cử chỉ dụi mắt' },
  { id: 'dizzy', labelVi: 'Xưởng: Xây xẩm', hintVi: 'Kiểm tra mắt xoáy ốc và dáng lảo đảo ôm đầu' },
];

const PROP_KIND_VI: Readonly<Record<InteractivePropMeta['kind'], string>> = {
  drinkware: 'Đồ uống',
  readable: 'Đọc & Tài liệu',
  handheld: 'Đạo cụ cầm tay',
  seat: 'Ghế ngồi',
  door: 'Cửa bản lề',
};

const SCENE_CATEGORY_LABEL = new Map<string, string>(
  SCENE_CATEGORIES.map((c) => [c.id, c.labelVi])
);

const PROP_THEME_LABEL = new Map<string, string>(
  PROP_THEMES.map((t) => [t.id, t.labelVi])
);

export interface VoiceProfilesCatalog {
  version: number;
  sample_rate: number;
  supported_tags: readonly string[];
  profiles: Record<
    string,
    { mood: string; temp: number; top_k: number; top_p: number; silence_p: number; seed: number }
  >;
}

export function buildUnifiedProjectCatalog(params: {
  workspace: ProjectWorkspaceState;
  sfxCatalog: AudioCatalog;
  bgmCatalog: AudioCatalog;
  voiceProfiles: VoiceProfilesCatalog;
  episodes?: readonly EpisodePreset[];
}): ProjectAssetRecord[] {
  const { workspace, sfxCatalog, bgmCatalog, voiceProfiles } = params;
  const episodes = params.episodes ?? EPISODE_PRESETS;
  const records: ProjectAssetRecord[] = [];

  // 1A. User-saved custom characters (top priority!)
  for (const saved of workspace.customCharacters) {
    const sp = saved.spec;
    records.push({
      uid: saved.uid,
      id: sp.id,
      category: 'character',
      subType: 'Nhân vật tự tạo',
      title: sp.name,
      subtitle: `${sp.bodyType} · Cao ${sp.heightScale.toFixed(2)} CH · Áo ${sp.outfit}`,
      group: 'Nhân vật của dự án',
      tags: [...saved.tags, sp.bodyType, sp.headShape, sp.outfit, sp.headwear],
      source: 'custom',
      scriptSnippet: `{#L099 mood=neutral speaker=${sp.id} visual=host action=talk} Lời thoại của ${sp.name}.`,
      swatches: [sp.palette.skin, sp.palette.main, sp.palette.secondary, sp.palette.accent],
      metaPairs: [
        { label: 'Thân hình', value: sp.bodyType },
        { label: 'Chiều cao', value: `${sp.heightScale.toFixed(2)} CH` },
        { label: 'Trang phục', value: sp.outfit },
        { label: 'Tóc / Mũ', value: sp.headwear },
      ],
      characterSpec: sp,
    });
  }

  // 1B. Built-in 24 Character Workshop Archetypes
  const stagePresetIds = new Set(CHARACTER_PRESETS.map((c) => c.id));
  for (const arch of CHARACTER_ARCHETYPES) {
    const hasStageCast = stagePresetIds.has(arch.id);
    records.push({
      uid: `char_arch:${arch.id}`,
      id: arch.id,
      category: 'character',
      subType: hasStageCast ? 'Diễn viên chính 3D' : 'Nguyên mẫu Xưởng 3D',
      title: arch.name,
      subtitle: `${arch.bodyType} · Cao ${arch.heightScale.toFixed(2)} CH · ${arch.outfit}`,
      group: arch.pack ? `Gói ${arch.pack}` : 'Nguyên mẫu chuẩn',
      tags: [arch.id, arch.pack ?? 'chung', arch.bodyType, arch.outfit, arch.headwear],
      source: 'builtin',
      scriptSnippet: `{#L099 mood=neutral speaker=${arch.id} visual=host action=talk} Lời thoại của ${arch.name}.`,
      swatches: [arch.palette.skin, arch.palette.main, arch.palette.secondary, arch.palette.accent],
      metaPairs: [
        { label: 'Mã ID', value: arch.id },
        { label: 'Thân hình', value: arch.bodyType },
        { label: 'Chiều cao', value: `${arch.heightScale.toFixed(2)} CH` },
        { label: 'Trang phục', value: arch.outfit },
      ],
      characterSpec: arch,
    });
  }

  // 2. All 14 V3 Scenes
  for (const scene of ALL_SCENE_SPECS_V3) {
    const catLabel = SCENE_CATEGORY_LABEL.get(scene.category) ?? scene.category;
    records.push({
      uid: `scene:${scene.id}`,
      id: scene.id,
      category: 'scene',
      subType: catLabel,
      title: scene.titleVi,
      subtitle: scene.summaryVi ?? `${scene.dimsReal.w}×${scene.dimsReal.d}m · ${scene.stageMarks.length} điểm đứng`,
      group: catLabel,
      tags: [scene.id, scene.category, scene.kind, scene.exterior.biome],
      source: 'builtin',
      scriptSnippet: `## @scene ${scene.id} time=dusk`,
      metaPairs: [
        { label: 'Kích thước', value: `${scene.dimsReal.w}×${scene.dimsReal.h}×${scene.dimsReal.d}m` },
        { label: 'Điểm đứng', value: `${scene.stageMarks.length} marks` },
        { label: 'Vật thể gốc', value: `${scene.props.length} món` },
        { label: 'Khung mở', value: `${scene.shell.openings.length} cửa/sổ` },
      ],
      sceneId: scene.id,
    });
  }

  // 3. All 36 Interactive Props & Furniture
  for (const prop of INTERACTIVE_PROP_CATALOG) {
    const themeLabel = PROP_THEME_LABEL.get(prop.theme) ?? prop.theme;
    const kindLabel = PROP_KIND_VI[prop.kind];
    const snippet =
      prop.kind === 'seat'
        ? `act=walk_to(chair_spot);sit(chair_spot);stand_up(chair_approach)`
        : prop.kind === 'door'
          ? `act=walk_to(door_front);open_door(wooden_door)`
          : prop.kind === 'drinkware'
            ? `act=pick_up(${prop.id});drink(${prop.id});put_down(${prop.id})`
            : prop.kind === 'readable'
              ? `act=pick_up(${prop.id});read(${prop.id});put_down(${prop.id})`
              : `act=pick_up(${prop.id});hold(${prop.id})`;

    records.push({
      uid: `prop:${prop.id}`,
      id: prop.id,
      category: 'prop',
      subType: kindLabel,
      title: prop.labelVi,
      subtitle: prop.hintVi,
      group: themeLabel,
      tags: [prop.id, prop.theme, prop.kind, ...prop.supportedVerbs],
      source: 'builtin',
      scriptSnippet: snippet,
      metaPairs: [
        { label: 'Chủ đề', value: themeLabel },
        { label: 'Nhóm', value: kindLabel },
        { label: 'Tương tác', value: prop.supportedVerbs.join(', ') },
        ...(prop.seatHeightM
          ? [{ label: 'Chiều cao mặt ghế', value: `${Math.round(prop.seatHeightM * 100)} cm` }]
          : prop.hasLiquid
            ? [{ label: 'Mực nước động', value: 'Có (hạ khi uống)' }]
            : [{ label: 'Kiểu cầm', value: prop.gripStyle }]),
      ],
      propMeta: prop,
    });
  }

  // 4A. Scene Studio Interactive Choreographies (14 full-loop demos)
  for (const ch of SCENE_INTERACTION_OPTIONS) {
    records.push({
      uid: `choreo:${ch.id}`,
      id: ch.id,
      category: 'action',
      subType: 'Chuỗi tương tác 3D',
      title: ch.label,
      subtitle: ch.hint,
      group: 'Chuỗi tương tác cảnh (Scene Studio)',
      tags: [ch.id, 'choreography', ...ch.verbs],
      source: 'builtin',
      scriptSnippet: `act=${ch.verbs.map((v) => INTERACTION_VERB_META[v as InteractionVerb]?.example ?? v).join(';')}`,
      metaPairs: [
        { label: 'Số bước', value: `${ch.verbs.length} bước` },
        { label: 'Động từ IK', value: ch.verbs.join(' → ') },
      ],
      choreographyId: ch.id,
    });
  }

  // 4B. 13 Standardized Interaction Verbs (DSL)
  for (const verb of Object.keys(INTERACTION_VERB_META) as InteractionVerb[]) {
    const meta = INTERACTION_VERB_META[verb];
    records.push({
      uid: `verb:${verb}`,
      id: verb,
      category: 'action',
      subType: 'Lệnh tương tác IK',
      title: meta.labelVi,
      subtitle: meta.hintVi,
      group: '13 Động từ tương tác chuẩn (DSL)',
      tags: [verb, 'dsl', 'ik'],
      source: 'builtin',
      scriptSnippet: `act=${meta.example}`,
      metaPairs: [
        { label: 'Cú pháp', value: meta.example },
        { label: 'Hệ thống', value: 'IK + Scene Anchor' },
      ],
    });
  }

  // 4C. Character Workshop & Stage Actions
  for (const wa of WORKSHOP_ACTION_ITEMS) {
    records.push({
      uid: `workshop_act:${wa.id}`,
      id: wa.id,
      category: 'action',
      subType: 'Hành động Xưởng',
      title: wa.labelVi,
      subtitle: wa.hintVi,
      group: 'Kiểm tra Xưởng Nhân vật',
      tags: [wa.id, 'workshop'],
      source: 'builtin',
      scriptSnippet: `act=${wa.id}`,
      metaPairs: [{ label: 'Chế độ', value: 'Character Workshop 3D' }],
      workshopActionId: wa.id,
    });
  }

  for (const act of ALL_ACTIONS) {
    records.push({
      uid: `stage_act:${act}`,
      id: act,
      category: 'action',
      subType: 'Động tác Sân khấu',
      title: `${STAGE_ACTION_LABEL[act]} (${act})`,
      subtitle: `Hành động sân khấu chuẩn cho dòng thoại script.md`,
      group: '13 Động tác Sân khấu',
      tags: [act, 'stage'],
      source: 'builtin',
      scriptSnippet: `act=${act}`,
      metaPairs: [
        { label: 'Mã hành động', value: act },
        { label: 'Môi trường', value: 'Sân khấu chính' },
      ],
      stageActionId: act,
    });
  }

  // 5. Audio: SFX, BGM, Voice Profiles
  for (const sfx of sfxCatalog.items) {
    records.push({
      uid: `sfx:${sfx.id}`,
      id: sfx.id,
      category: 'audio',
      subType: 'Hiệu ứng SFX',
      title: sfx.id,
      subtitle: `${sfx.duration_sec.toFixed(1)}s · ${sfx.loudness_lufs} LUFS · ${sfx.license}`,
      group: 'Hiệu ứng âm thanh (SFX)',
      tags: [sfx.id, 'sfx', ...sfx.tags],
      source: 'builtin',
      scriptSnippet: `sfx=${sfx.id}`,
      metaPairs: [
        { label: 'Thời lượng', value: `${sfx.duration_sec.toFixed(1)}s` },
        { label: 'Độ lớn', value: `${sfx.loudness_lufs} LUFS` },
        { label: 'Bản quyền', value: sfx.license },
      ],
      audioKind: 'sfx',
    });
  }

  for (const bgm of bgmCatalog.items) {
    records.push({
      uid: `bgm:${bgm.id}`,
      id: bgm.id,
      category: 'audio',
      subType: 'Nhạc nền BGM',
      title: bgm.id,
      subtitle: `${bgm.duration_sec.toFixed(0)}s · ${bgm.loudness_lufs} LUFS · ${bgm.tags.join(', ')}`,
      group: 'Nhạc nền (BGM)',
      tags: [bgm.id, 'bgm', ...bgm.tags],
      source: 'builtin',
      scriptSnippet: `bgm: ${bgm.id}`,
      metaPairs: [
        { label: 'Thời lượng', value: `${bgm.duration_sec.toFixed(0)}s` },
        { label: 'Độ lớn', value: `${bgm.loudness_lufs} LUFS` },
        { label: 'Bản quyền', value: bgm.license },
      ],
      audioKind: 'bgm',
    });
  }

  for (const [profileId, cfg] of Object.entries(voiceProfiles.profiles)) {
    records.push({
      uid: `voice:${profileId}`,
      id: profileId,
      category: 'audio',
      subType: 'Hồ sơ giọng đọc',
      title: profileId,
      subtitle: `Mood ${cfg.mood} · Seed ${cfg.seed} · ${voiceProfiles.sample_rate / 1000}kHz`,
      group: 'Giọng đọc (Voice Profiles)',
      tags: [profileId, 'voice', cfg.mood],
      source: 'builtin',
      scriptSnippet: `voice_profile: ${profileId}`,
      metaPairs: [
        { label: 'Sắc thái', value: cfg.mood },
        { label: 'Tần số mẫu', value: `${voiceProfiles.sample_rate} Hz` },
        { label: 'Seed', value: String(cfg.seed) },
      ],
      audioKind: 'voice',
    });
  }

  // 6. Episodes (Custom Snapshots + Built-in Presets)
  for (const ce of workspace.customEpisodes) {
    records.push({
      uid: ce.uid,
      id: ce.slug,
      category: 'episode',
      subType: 'Bản lưu dự án',
      title: ce.label,
      subtitle: `Lưu lúc ${new Date(ce.savedAt).toLocaleString('vi-VN')} · ${ce.markdown.split('\n').length} dòng`,
      group: 'Kịch bản đã lưu',
      tags: [ce.slug, 'custom', 'episode'],
      source: 'custom',
      scriptSnippet: ce.slug,
      metaPairs: [
        { label: 'Slug', value: ce.slug },
        { label: 'Số dòng', value: String(ce.markdown.split('\n').length) },
      ],
      episodeMarkdown: ce.markdown,
    });
  }

  for (const ep of episodes) {
    records.push({
      uid: `ep:${ep.slug}`,
      id: ep.slug,
      category: 'episode',
      subType: 'Tập mẫu chuẩn',
      title: ep.label,
      subtitle: `Gói ${ep.pack} · ${ep.markdown.split('\n').length} dòng kịch bản`,
      group: 'Tập phim mẫu',
      tags: [ep.slug, ep.pack, 'episode'],
      source: 'builtin',
      scriptSnippet: ep.slug,
      metaPairs: [
        { label: 'Slug', value: ep.slug },
        { label: 'Gói', value: ep.pack },
      ],
      episodeMarkdown: ep.markdown,
    });
  }

  return records;
}

export function computeActiveScriptUsage(
  parsedScript: ParsedScript | null,
  plan: ShotPlan
): ProjectUsageMap {
  const byCategoryAndId = new Map<string, number>();
  const activeCharacters = new Set<string>();
  const activeScenes = new Set<string>();
  const activeProps = new Set<string>();
  const activeActions = new Set<string>();
  const activeAudio = new Set<string>();

  const bump = (key: string) => {
    byCategoryAndId.set(key, (byCategoryAndId.get(key) ?? 0) + 1);
  };

  for (const shot of plan.shots) {
    if (shot.speaker) {
      activeCharacters.add(shot.speaker);
      bump(`character:${shot.speaker}`);
    }
    if (shot.partner) {
      activeCharacters.add(shot.partner);
      bump(`character:${shot.partner}`);
    }
    if (shot.env) {
      activeScenes.add(shot.env);
      bump(`scene:${shot.env}`);
    }
    if (shot.holding_prop) {
      activeProps.add(shot.holding_prop);
      bump(`prop:${shot.holding_prop}`);
    }
    if (shot.action) {
      activeActions.add(shot.action);
      bump(`action:${shot.action}`);
    }
    for (const step of shot.act ?? []) {
      activeActions.add(step.verb);
      bump(`action:${step.verb}`);
      for (const arg of step.args) {
        activeProps.add(arg);
        bump(`prop:${arg}`);
      }
    }
    for (const cue of shot.sfx ?? []) {
      activeAudio.add(cue.id);
      bump(`audio:${cue.id}`);
    }
  }

  if (parsedScript) {
    if (parsedScript.frontmatter.slug) {
      bump(`episode:${parsedScript.frontmatter.slug}`);
    }
  }

  return {
    byCategoryAndId,
    activeCharacters,
    activeScenes,
    activeProps,
    activeActions,
    activeAudio,
  };
}

export function filterProjectCatalog(
  records: readonly ProjectAssetRecord[],
  options: {
    category: 'all' | ProjectAssetCategory;
    query: string;
    onlyPinned?: boolean;
    onlyUsedInActive?: boolean;
    sourceFilter?: 'all' | 'custom' | 'builtin';
    pinnedUids?: ReadonlySet<string>;
    usage?: ProjectUsageMap;
  }
): ProjectAssetRecord[] {
  const q = options.query.trim().toLowerCase();
  return records.filter((rec) => {
    if (options.category !== 'all' && rec.category !== options.category) return false;
    if (options.sourceFilter && options.sourceFilter !== 'all' && rec.source !== options.sourceFilter) {
      return false;
    }
    if (options.onlyPinned && options.pinnedUids && !options.pinnedUids.has(rec.uid)) {
      return false;
    }
    if (options.onlyUsedInActive && options.usage) {
      const count = options.usage.byCategoryAndId.get(`${rec.category}:${rec.id}`) ?? 0;
      if (count === 0) return false;
    }
    if (!q) return true;
    return (
      rec.title.toLowerCase().includes(q) ||
      rec.id.toLowerCase().includes(q) ||
      rec.subtitle.toLowerCase().includes(q) ||
      rec.group.toLowerCase().includes(q) ||
      rec.subType.toLowerCase().includes(q) ||
      rec.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

/**
 * Dynamically merges all built-in V2/V3 scenes, all 36 interactive 3D props,
 * all 24 character archetypes, and user-saved custom characters into a live
 * PackManifest so scripts authored by an agent validate with 0 false errors.
 */
export function buildRuntimePackManifest(
  baseManifest: PackManifest,
  workspace: ProjectWorkspaceState
): PackManifest {
  // 1. Environments: unified V3 scenes (all 17 scenes including canonical replacements of legacy V2 IDs)
  const envMap = new Map<string, PackManifest['environments'][number]>();
  for (const v3 of ALL_SCENE_SPECS_V3) {
    envMap.set(v3.id, {
      id: v3.id,
      label: v3.titleVi,
      version: 3,
      palette: v3.category,
    });
  }
  for (const env of baseManifest.environments) {
    if (!envMap.has(env.id)) {
      envMap.set(env.id, { ...env, version: 3 });
    }
  }

  // 2. Hero Props: base manifest + all 36 interactive catalog props
  const propMap = new Map<string, PackManifest['hero_props'][number]>();
  for (const p of baseManifest.hero_props) {
    propMap.set(p.id, p);
  }
  for (const prop of INTERACTIVE_PROP_CATALOG) {
    if (!propMap.has(prop.id)) {
      propMap.set(prop.id, {
        id: prop.id,
        label: prop.labelVi,
        version: 2,
        grip: prop.kind === 'seat' || prop.kind === 'door' ? 'scene' : 'hand_r',
      });
    }
  }

  // 3. Crowd / Cast Characters: string[] of all known cast IDs
  const crowdSet = new Set<string>(baseManifest.crowd);
  for (const preset of CHARACTER_PRESETS) {
    crowdSet.add(preset.id);
  }
  for (const arch of CHARACTER_ARCHETYPES) {
    crowdSet.add(arch.id);
  }
  for (const saved of workspace.customCharacters) {
    crowdSet.add(saved.spec.id);
  }

  return {
    ...baseManifest,
    environments: Array.from(envMap.values()),
    hero_props: Array.from(propMap.values()),
    crowd: Array.from(crowdSet),
  };
}

