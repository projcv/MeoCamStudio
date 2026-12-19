import {
  CHARACTER_ARCHETYPES,
  type CharacterWorkshopSpec,
} from '../../studio-core/src/character';
import { CHARACTER_PRESETS } from '../../studio-core/src/content/characters/presets';
import { STORYTELLING_SCENES } from '../../studio-core/src/content/scenes/presets';
import {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  type InteractivePropMeta,
} from '../../studio-core/src/packs/storytelling/propCatalog';
import type { AudioCatalog, PackManifest } from '../../studio-core/src/schemas';
import {
  Fx2dTypeSchema,
  InteractionVerbSchema,
  type Fx2dType,
  type InteractionVerb,
} from '../../studio-core/src/schemas/v2';
import {
  ALL_CAMERA_INTENTS,
  ALL_MOODS,
  TOKENS,
  type CameraIntent,
  type MoodType,
} from '../../studio-core/src/tokens/tokens';
import { ALL_SCENE_SPECS_V3 } from '../scene/specs';
import {
  ASSET_LIBRARY_CATEGORIES,
  mergeAssetCatalog,
  type AssetLibraryCategory,
  type Character3DInteraction,
  type StudioAsset,
} from './assetLibrary';
import type { ProjectWorkspaceState, VoiceProfilesCatalog } from './projectRegistry';

export interface AgentGuideCharacterItem {
  id: string;
  name: string;
  source: 'custom' | 'stage_preset' | 'archetype';
  summary: string;
  insertSnippet: string;
}

export interface AgentGuideSceneItem {
  id: string;
  label: string;
  kind: 'v2_stage' | 'v3_scene';
  defaultTime: 'day' | 'dusk' | 'night';
  stageMarks: readonly string[];
  insertSnippet: string;
}

export interface AgentGuideCameraItem {
  id: CameraIntent;
  labelVi: string;
  descriptionVi: string;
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
  Record<CameraIntent, { labelVi: string; descriptionVi: string }>
> = {
  establishing_wide: {
    labelVi: 'Toàn cảnh mở màn (Establishing Wide)',
    descriptionVi: 'Lấy rộng toàn bộ bối cảnh 3D, vị trí nhiều nhân vật và vật thể xung quanh',
  },
  readable_action: {
    labelVi: 'Toàn thân hành động (Readable Action)',
    descriptionVi: 'Thấy rõ cơ thể nhân vật đang bước đi, ngồi xuống ghế, cầm đạo cụ tương tác',
  },
  reaction: {
    labelVi: 'Cận cảnh biểu cảm (Reaction)',
    descriptionVi: 'Tập trung gương mặt, ánh mắt, nhấp trà hoặc biểu cảm hài hước/kịch tính',
  },
  insert: {
    labelVi: 'Cận đạo cụ (Insert)',
    descriptionVi: 'Lấy sát đạo cụ cầm tay hoặc vật thể 3D quan trọng đang được tương tác',
  },
  reveal_pullback: {
    labelVi: 'Lùi máy hé lộ (Reveal Pullback)',
    descriptionVi: 'Từ từ kéo lùi máy quay để hé lộ thêm bối cảnh, nhân vật phụ hoặc vật thể mới',
  },
  orbit: {
    labelVi: 'Xoay vòng quanh chủ thể (Orbit)',
    descriptionVi: 'Quay vòng nhẹ quanh nhân vật tạo cảm giác điện ảnh và chiều sâu 3D',
  },
  ots: {
    labelVi: 'Qua vai đối thoại (Over-the-shoulder)',
    descriptionVi: 'Đặt máy từ phía sau vai đối tác nhìn về phía người nói khi đối thoại 2 người',
  },
  low_angle: {
    labelVi: 'Góc thấp hất lên (Low Angle)',
    descriptionVi: 'Đặt máy thấp hất lên nhấn mạnh uy lực, bất ngờ hoặc cao trào của cảnh',
  },
  high_angle: {
    labelVi: 'Góc cao nhìn xuống (High Angle)',
    descriptionVi: 'Nhìn bao quát từ trên xuống thấy rõ bố cục không gian và đội hình nhân vật',
  },
};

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
];

const VERB_GUIDE_DETAILS: Readonly<
  Record<InteractionVerb, { syntax: string; descriptionVi: string }>
> = {
  walk_to: {
    syntax: 'walk_to(chair_spot)',
    descriptionVi: 'Đi bộ tự nhiên tới Stage Mark hoặc vị trí ghế/bàn/cửa',
  },
  sit: {
    syntax: 'sit(chair_spot)',
    descriptionVi: 'Ngồi xuống ghế khớp chiều cao mặt ghế, gối gập 90°, chân bám sàn',
  },
  stand_up: {
    syntax: 'stand_up(chair_approach)',
    descriptionVi: 'Đứng dậy khỏi ghế, rướn người lấy đà và bước thoát mép ghế',
  },
  pick_up: {
    syntax: 'pick_up(tea_cup)',
    descriptionVi: 'Vươn tay cầm đạo cụ từ bàn (tự ẩn bản bàn & gắn vào tay nhân vật)',
  },
  drink: {
    syntax: 'drink(tea_cup)',
    descriptionVi: 'Đưa cốc lên miệng, nghiêng nhấp (hạ mực nước trong cốc) rồi hạ tay',
  },
  put_down: {
    syntax: 'put_down(tea_cup)',
    descriptionVi: 'Đặt trả đạo cụ xuống bàn đúng tọa độ',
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
    descriptionVi: 'Trao đạo cụ từ tay người nói sang tay nhân vật partner',
  },
  look_at: {
    syntax: 'look_at(partner)',
    descriptionVi: 'Quay đầu và hướng ánh mắt nhìn đối tượng hoặc partner',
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
    return `{#L001 mood=neutral speaker=host_meocam cam=readable_action visual=tea_cup action=walk act=walk_to(chair_spot);sit(chair_spot);stand_up(chair_approach)} Ngồi xuống nghỉ một chút rồi đứng dậy đi tiếp.`;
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
    characters.push({
      id: spec.id,
      name: spec.name,
      source,
      summary: `${spec.bodyType} · ${spec.outfit} · ${spec.headwear}`,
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
    characters.push({
      id: preset.id,
      name: preset.name,
      source: 'stage_preset',
      summary: `${preset.archetype} · ${preset.outfit.top} · ${preset.hair_or_hat.id}`,
      insertSnippet: buildDefaultLineSnippet(preset.id),
    });
  }
  for (const arch of CHARACTER_ARCHETYPES) {
    pushWorkshopChar(arch, stagePresetIds.has(arch.id) ? 'stage_preset' : 'archetype');
  }

  // 2. Scenes (6 V2 Storytelling Stage Presets + all additional V3 scenes)
  const seenSceneIds = new Set<string>();
  const scenes: AgentGuideSceneItem[] = [];

  for (const sc of STORYTELLING_SCENES) {
    seenSceneIds.add(sc.id);
    const marks = Object.keys(sc.zones.stage_marks);
    scenes.push({
      id: sc.id,
      label: sc.label,
      kind: 'v2_stage',
      defaultTime: sc.lighting.default_time,
      stageMarks: marks,
      insertSnippet: `## @scene ${sc.id} time=${sc.lighting.default_time}`,
    });
  }

  for (const v3 of ALL_SCENE_SPECS_V3) {
    if (seenSceneIds.has(v3.id)) continue;
    seenSceneIds.add(v3.id);
    const marks = v3.stageMarks.map((m) => m.id);
    const defaultTime: 'day' | 'dusk' | 'night' =
      v3.id.includes('night') || v3.id.includes('fog')
        ? 'night'
        : v3.id.includes('dusk') || v3.id.includes('temple')
          ? 'dusk'
          : 'day';
    scenes.push({
      id: v3.id,
      label: v3.titleVi,
      kind: 'v3_scene',
      defaultTime,
      stageMarks: marks,
      insertSnippet: `## @scene ${v3.id} time=${defaultTime}`,
    });
  }

  // 3. All 9 Camera Angles
  const cameras: AgentGuideCameraItem[] = ALL_CAMERA_INTENTS.map((cam) => ({
    id: cam,
    labelVi: CAMERA_GUIDE_DETAILS[cam].labelVi,
    descriptionVi: CAMERA_GUIDE_DETAILS[cam].descriptionVi,
    insertSnippet: `{#L001 mood=neutral speaker=host_meocam cam=${cam} visual=host action=talk} Khung hình góc ${CAMERA_GUIDE_DETAILS[cam].labelVi.toLowerCase()}.`,
  }));

  // 4. All 82+ Shared 3D Objects (built-in + custom session objects)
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

  // 5. All 36 Interactive Hand/Scene Props
  const props: AgentGuidePropItem[] = INTERACTIVE_PROP_CATALOG.map((prop) => ({
    id: prop.id,
    labelVi: prop.labelVi,
    kind: prop.kind,
    themeLabel: PROP_THEME_LABELS.get(prop.theme) ?? prop.theme,
    verbs: prop.supportedVerbs,
    insertSnippet: buildPropActionSnippet(prop),
  }));

  // 6. All 13 Interaction Verbs
  const verbs: AgentGuideVerbItem[] = InteractionVerbSchema.options.map((verb) => ({
    verb,
    syntax: VERB_GUIDE_DETAILS[verb].syntax,
    descriptionVi: VERB_GUIDE_DETAILS[verb].descriptionVi,
  }));

  // 7. Mood -> Allowed Actions
  const moodActions = ALL_MOODS.map((mood) => ({
    mood,
    actions: TOKENS.moodActions[mood],
  }));

  // 8. 2D FX
  const fxTypes = Fx2dTypeSchema.options.map((id) => ({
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
highlights:
  - { id: h1, from: L001, to: L004, title: "Bước vào gian phòng, nhấp trà cùng chú chó Corgi" }
---

## @scene ${scene} time=dusk
@object animal_corgi_dog x=1.25 z=0.45 scale=0.95 anim=walk interact=follow_character actor=speaker
@object furn_table_lamp x=-1.1 z=-0.4 scale=0.9 anim=activate interact=none
{#L001 mood=neutral speaker=${speaker} partner=${partner} extras=ba_ngoai cam=establishing_wide visual=oil_lamp,tea_cup action=walk act=walk_to(chair_spot);sit(chair_spot) sfx=footsteps_wood} Chiều nay gió se lạnh, [thở dài] ta cứ ngồi xuống đây nghỉ một chút đã.
{#L002 mood=witty speaker=${speaker} partner=${partner} extras=ba_ngoai cam=reaction visual=tea_cup action=hold act=pick_up(tea_cup);drink(tea_cup);put_down(tea_cup) fx=smoke_curl} Chén trà sen còn bốc khói ấm, nhấp một ngụm là thấy lòng [cười nhẹ] dịu lại ngay.
{#L003 mood=dramatic speaker=${partner} partner=${speaker} cam=ots visual=letter action=hold act=pick_up(letter);read(letter);hand_over(letter) fx=sparkle sfx=paper_rustle} Nhưng khoan đã, [nhấn mạnh] bức thư vừa gửi tới này lại nhắc đến một bí mật cũ.

## @scene cafe_corner time=day
@object animal_tabby_cat x=1.15 z=0.35 scale=0.9 anim=idle interact=look_at actor=speaker
@object vehicle_motorbike x=-2.1 z=-1.1 scale=1.0 rot=25 anim=idle interact=none
{#L004 mood=neutral speaker=${speaker} partner=${partner} cam=readable_action visual=coffee_mug action=walk act=stand_up(chair_approach);walk_to(center);look_at(${partner})} Thôi nào, đứng dậy đi thôi — câu chuyện này còn dài lắm đấy!
`;
}

export function buildAgentScriptPromptMarkdown(params: {
  workspace: ProjectWorkspaceState;
  manifest: PackManifest;
  sfxCatalog: AudioCatalog;
  bgmCatalog: AudioCatalog;
  voiceProfiles: VoiceProfilesCatalog;
}): string {
  const guide = buildAgentGuideData({
    workspace: params.workspace,
    sfxCatalog: params.sfxCatalog,
    bgmCatalog: params.bgmCatalog,
    voiceProfiles: params.voiceProfiles,
  });

  const customChars = guide.characters.filter((c) => c.source === 'custom');
  const builtinChars = guide.characters.filter((c) => c.source !== 'custom');

  const lines: string[] = [];
  lines.push(`# SKILL TẠO KỊCH BẢN HOẠT HÌNH 3D (STUDIO 3D RENDER)`);
  lines.push('');
  lines.push(
    `> **Vai trò của AI**: Bạn là Đạo diễn & Biên kịch hoạt hình 3D. Dựa vào toàn bộ thư viện **${guide.characters.length} nhân vật**, **${guide.scenes.length} bối cảnh 3D**, **${guide.cameras.length} góc quay**, **${guide.objects3d.length} vật thể 3D**, **${guide.props.length} đạo cụ cầm tay** và **${guide.verbs.length} động từ tương tác IK** dưới đây, hãy viết file kịch bản \`script.md\` chi tiết để hệ thống Studio 3D đọc trực tiếp và **render thành video hoạt hình 3D hoàn chỉnh**.`
  );
  lines.push('');

  lines.push(`## 1. QUY TẮC CÚ PHÁP BẮT BUỘC (\`script.md\`)`);
  lines.push(
    `1. **YAML Frontmatter** đặt giữa hai dấu \`---\` gồm đủ: \`slug\`, \`title\`, \`pack: storytelling\`, \`formats: [long_16x9, short_9x16]\`, \`rights: original\`, \`sources: [...]\`, \`target_duration_sec: <giây>\`, và ít nhất 1 mục \`highlights\`.`
  );
  lines.push(
    `2. **Chuyển bối cảnh 3D**: \`## @scene <scene_id> time=day|dusk|night\` (chỉ dùng \`scene_id\` trong Mục 3; tự động xóa danh sách \`@object\` của cảnh trước).`
  );
  lines.push(
    `3. **Đặt vật thể 3D & quy định tương tác trong cảnh** (có thể đặt nhiều dòng \`@object\` liên tiếp ngay dưới \`## @scene\` hoặc trước dòng thoại; dùng \`@clear_objects\` để dọn trống):`
  );
  lines.push(
    '   `@object <asset_id> x=<mét> y=<mét> z=<mét> scale=<tỷ_lệ> rot=<độ> anim=<hoạt_ảnh> interact=<kiểu_tương_tác> actor=speaker|partner`'
  );
  lines.push(
    `   - Hoặc viết gọn ngay trong dòng thoại: \`obj=<asset_id>@(x,z,scale):<anim>:<interact>:<actor>\` (nhiều vật thể cách nhau bởi \`,\`).`
  );
  lines.push(`4. **Mỗi dòng thoại chi tiết đầy đủ nhân vật, góc quay, hành động & tương tác**:`);
  lines.push(
    '   `{#L001 mood=<mood> speaker=<char_id> partner=<char_id> extras=<char3,char4> cam=<camera_intent> visual=<prop_id|asset_id|host> action=<action> act=<chuoi_IK> fx=<fx_id> sfx=<sfx_id>} Nội dung lời thoại tiếng Việt...`'
  );
  lines.push(`5. **Quy tắc kiểm duyệt 0 lỗi**:`);
  lines.push(`   - Mã dòng \`#L001\`, \`#L002\`... duy nhất, không trùng.`);
  lines.push(
    `   - Số lượng nhân vật trong khung hình: \`speaker=\` (người nói chính, bắt buộc) + \`partner=\` (đối tác đối thoại, tùy chọn) + \`extras=char3,char4\` (tối đa 4 nhân vật phụ cùng đứng trong khung hình).`
  );
  lines.push(
    `   - Góc quay \`cam=\` (tùy chọn nhưng **nên chỉ định rõ** ở từng cảnh theo Mục 4 để đạo diễn hình ảnh mượt mà).`
  );
  lines.push(
    `   - \`visual=\` BẮT BUỘC (dùng \`host\`, mã đạo cụ trong Mục 6 hoặc mã vật thể 3D trong Mục 5).`
  );
  lines.push(
    `   - \`action=\` PHẢI hợp lệ với \`mood=\` theo Bảng Mood ↔ Action ở Mục 7.`
  );
  lines.push(
    `   - Chuỗi hành động IK \`act=\` nối nhiều bước bằng dấu \`;\` (vd: \`act=walk_to(chair_spot);sit(chair_spot);pick_up(tea_cup);drink(tea_cup);put_down(tea_cup);stand_up(chair_approach)\`).`
  );
  lines.push(
    `   - Thẻ biểu cảm giọng đọc hợp lệ trong lời thoại: ${guide.supportedVoiceTags.map((t) => `\`[${t}]\``).join(', ')}.`
  );
  lines.push('');

  lines.push(`## 2. THƯ VIỆN NHÂN VẬT 3D (${guide.characters.length} nhân vật — dùng cho speaker=, partner=, extras=)`);
  if (customChars.length > 0) {
    lines.push(`### Nhân vật tùy chỉnh hiện có (Ưu tiên dùng):`);
    for (const c of customChars) {
      lines.push(`- \`${c.id}\` — **${c.name}** (${c.summary})`);
    }
    lines.push('');
  }
  lines.push(`### Nhân vật dựng sẵn trong thư viện:`);
  for (const c of builtinChars) {
    lines.push(`- \`${c.id}\` — ${c.name} (${c.summary})`);
  }
  lines.push('');

  lines.push(`## 3. THƯ VIỆN BỐI CẢNH 3D & STAGE MARKS (${guide.scenes.length} bối cảnh — dùng cho ## @scene)`);
  for (const s of guide.scenes) {
    lines.push(
      `- \`${s.id}\` — **${s.label}** | Mặc định: \`time=${s.defaultTime}\` | Điểm đứng (\`walk_to\`/\`sit\`): ${s.stageMarks.map((m) => `\`${m}\``).join(', ')}`
    );
  }
  lines.push('');

  lines.push(`## 4. GÓC QUAY CAMERA 3D (${guide.cameras.length} góc máy — dùng cho cam=)`);
  for (const cam of guide.cameras) {
    lines.push(`- \`cam=${cam.id}\` — **${cam.labelVi}**: ${cam.descriptionVi}`);
  }
  lines.push('');

  lines.push(`## 5. THƯ VIỆN VẬT THỂ 3D & TƯƠNG TÁC NHÂN VẬT ↔ ĐỒ VẬT (${guide.objects3d.length} vật thể 3D — dùng cho @object / obj=)`);
  lines.push(`### 6 chế độ tương tác (\`interact=\`) giữa nhân vật và vật thể 3D:`);
  for (const mode of OBJECT_INTERACTION_GUIDE) {
    lines.push(`- \`interact=${mode.id}\` — **${mode.labelVi}**: ${mode.descriptionVi}`);
  }
  lines.push('');
  lines.push(`### Toàn bộ danh sách vật thể 3D theo 8 nhóm:`);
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

  lines.push(`## 7. ĐỘNG TỪ TƯƠNG TÁC IK (act=) & BẢNG MOOD ↔ ACTION`);
  lines.push(`### 13 động từ tương tác cảnh (\`act=\`):`);
  for (const v of guide.verbs) {
    lines.push(`- \`${v.syntax}\` — ${v.descriptionVi}`);
  }
  lines.push('');
  lines.push(`### Ma trận Mood ↔ Action hợp lệ (tránh lỗi \`MOOD_ACTION_MISMATCH\`):`);
  for (const row of guide.moodActions) {
    lines.push(
      `- \`mood=${row.mood}\` → chỉ dùng \`action=\`: ${row.actions.map((a) => `\`${a}\``).join(', ')}`
    );
  }
  lines.push('');

  lines.push(`## 8. HIỆU ỨNG BIỂU CẢM (fx=) & ÂM THANH (sfx= / BGM)`);
  lines.push(`- **fx=**: ${guide.fxTypes.map((f) => `\`${f.id}\` (${f.labelVi})`).join(', ')}`);
  lines.push(
    `- **sfx=**: ${guide.sfxIds.map((s) => `\`${s.id}\` (${s.durationSec.toFixed(1)}s)`).join(', ')}`
  );
  lines.push(
    `- **Nhạc nền BGM**: ${guide.bgmIds.map((b) => `\`${b.id}\``).join(', ')}`
  );
  lines.push('');

  lines.push(`## 9. KỊCH BẢN MẪU CHUẨN 0 LỖI (ĐỦ NHÂN VẬT, GÓC QUAY, VẬT THỂ 3D & TƯƠNG TÁC)`);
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
  lines.push(
    `> **Đầu ra yêu cầu cho AI**: Khi người dùng đưa chủ đề/câu chuyện, hãy chỉ trả về toàn bộ nội dung file \`script.md\` hoàn chỉnh (bắt đầu bằng \`---\`), chỉ định rõ bối cảnh (\`@scene\`), vật thể 3D & tương tác (\`@object\`), nhân vật trong khung (\`speaker=\`, \`partner=\`, \`extras=\`), góc quay (\`cam=\`), chuỗi hành động (\`act=\`) và lời thoại tiếng Việt — KHÔNG giải thích thừa để người dùng dán trực tiếp vào Studio và bấm **Sinh Video 3D**.`
  );

  return lines.join('\n');
}
