import { describe, expect, it } from 'vitest';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxCatalogJson from '../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import {
  AudioCatalogSchema,
  CrowdActionSchema,
  ExpressionSchema,
  LightingPresetSchema,
  PackManifestSchema,
  ShotFramingSchema,
  WeatherTypeSchema,
} from '../src/schemas';
import { Fx2dTypeSchema, InteractionVerbSchema } from '../src/schemas/v2';
import { ALL_ACTIONS, ALL_CAMERA_INTENTS, ALL_MOODS } from '../src/tokens/tokens';
import { INTERACTIVE_PROP_CATALOG } from '../src/packs/storytelling/propCatalog';
import { HOST_DEFAULT_SPEC } from '../src/character';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
  upsertCustomCharacter,
} from '../../src/studio/projectRegistry';
import {
  buildAgentGuideData,
  buildAgentScriptPromptMarkdown,
  createAgentStarterScript,
  createCapsuleShortsSampleScript,
} from '../../src/studio/agentScriptGuide';
import { CAMERA_MODE_IDS, PARTICLE_FX_3D_IDS } from '../../src/studio/studioRegistry';
import { runNineGateQa } from '../../pipeline/qaEngine';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);
const KNOWN_OBJECT_IDS = new Set<string>(mergeAssetCatalog([]).map((a) => a.assetId));

describe('Agent Script Guide, Runtime Manifest & Script-to-Plan Pipeline', () => {
  it('merges all 36 interactive props, V3 scenes, and custom characters into runtimeManifest', () => {
    const baseWs = createDefaultProjectWorkspace();
    const { workspace } = upsertCustomCharacter(baseWs, {
      ...HOST_DEFAULT_SPEC,
      id: 'meo_barista',
      name: 'Mèo Pha Chế',
    });

    const runtime = buildRuntimePackManifest(BASE_MANIFEST, workspace);
    expect(runtime.hero_props.length).toBeGreaterThanOrEqual(36);
    expect(runtime.hero_props.some((p) => p.id === 'boba_tea')).toBe(true);
    expect(runtime.hero_props.some((p) => p.id === 'wooden_chair')).toBe(true);
    expect(runtime.environments.some((e) => e.id === 'cafe_corner')).toBe(true);
    expect(runtime.environments.some((e) => e.id === 'modern_office')).toBe(true);
    expect(runtime.environments.some((e) => e.id === 'old_study')).toBe(true);
    expect(runtime.crowd.includes('meo_barista')).toBe(true);
  });

  it('generates a complete AI Director Skill Markdown containing all 82 3D objects, 9 cameras, characters, scenes, props & verbs', () => {
    const baseWs = createDefaultProjectWorkspace();
    const { workspace } = upsertCustomCharacter(baseWs, {
      ...HOST_DEFAULT_SPEC,
      id: 'meo_barista',
      name: 'Mèo Pha Chế',
    });
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, workspace);

    const data = buildAgentGuideData({
      workspace,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
    });
    expect(data.props.length).toBe(38);
    expect(data.verbs.length).toBe(60);
    expect(data.cameras.length).toBe(9);
    expect(data.objects3d.length).toBeGreaterThanOrEqual(118);
    expect(data.scenes.length).toBeGreaterThanOrEqual(17);
    expect(data.characters.some((c) => c.id === 'meo_barista' && c.source === 'custom')).toBe(true);
    expect(data.scenes.some((s) => s.id === 'cafe_corner')).toBe(true);
    expect(data.scenes.some((s) => s.id === 'war_battlefield')).toBe(true);
    expect(data.scenes.some((s) => s.id === 'prehistoric_valley')).toBe(true);
    expect(data.scenes.some((s) => s.id === 'tropical_island')).toBe(true);

    const promptMd = buildAgentScriptPromptMarkdown({
      workspace,
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
    });
    expect(promptMd).toContain('SKILL TẠO KỊCH BẢN HOẠT HÌNH 3D');
    expect(promptMd).toContain('meo_barista');
    expect(promptMd).toContain('cafe_corner');
    expect(promptMd).toContain('war_battlefield');
    expect(promptMd).toContain('prehistoric_valley');
    expect(promptMd).toContain('tropical_island');
    expect(promptMd).toContain('vehicle_battle_tank');
    expect(promptMd).toContain('animal_dino_trex');
    expect(promptMd).toContain('vehicle_pirate_galleon');
    expect(promptMd).toContain('env_island_lighthouse');
    expect(promptMd).toContain('boba_tea');
    expect(promptMd).toContain('animal_corgi_dog');
    expect(promptMd).toContain('vehicle_motorbike');
    expect(promptMd).toContain('cam=ots');
    expect(promptMd).toContain('interact=follow_character');
    expect(promptMd).toContain('walk_to(chair_spot)');
    expect(promptMd).toContain('stand_up(chair_approach)');
    expect(promptMd).toContain('MOOD ↔ ACTION');
  });

  it('validates the Agent Starter Script with 0 errors and propagates cam=, extras=, and @object into ShotPlan', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const starter = createAgentStarterScript();

    const parsed = parseAndValidateScript(
      starter,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(parsed.script).not.toBeNull();

    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    const shorts = buildShortShotPlans(parsed.script!, timings, runtime);

    // The planner may split a long sentence into several consecutive sub-shots (same line_ids);
    // the FIRST sub-shot of each group keeps the author's original cam= intent.
    const groupFirst = fullPlan.shots.filter(
      (s, i, arr) => i === 0 || s.line_ids.join(',') !== arr[i - 1]!.line_ids.join(',')
    );
    expect(fullPlan.shots.length).toBeGreaterThanOrEqual(4);
    expect(groupFirst.length).toBe(4);
    expect(groupFirst[0]?.camera_intent).toBe('establishing_wide');
    expect(groupFirst[1]?.camera_intent).toBe('reaction');
    expect(groupFirst[2]?.camera_intent).toBe('ots');
    expect(groupFirst[3]?.camera_intent).toBe('readable_action');
    expect(groupFirst[0]?.extras).toEqual(['ba_lao']);
    expect(groupFirst[0]?.bgm).toBe('bgm_storytelling_lantern');
    expect(groupFirst[3]?.bgm).toBe('bgm_modern_lofi');
    expect(groupFirst[0]?.scene_objects?.some((o) => o.asset_id === 'animal_corgi_dog' && o.interact === 'follow_character')).toBe(true);
    expect(groupFirst[3]?.scene_objects?.some((o) => o.asset_id === 'vehicle_motorbike')).toBe(true);
    expect(groupFirst[3]?.scene_objects?.some((o) => o.asset_id === 'animal_corgi_dog')).toBe(false);
    expect(fullPlan.total_frames).toBeGreaterThan(60);
    expect(shorts.length).toBe(1);
  });

  it('accepts an agent-authored script using custom character + V3 scene + inline obj= + full sit-drink-stand choreography, and flags unknown 3D objects', () => {
    const baseWs = createDefaultProjectWorkspace();
    const { workspace } = upsertCustomCharacter(baseWs, {
      ...HOST_DEFAULT_SPEC,
      id: 'meo_barista',
      name: 'Mèo Pha Chế',
    });
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, workspace);

    const agentScript = `---
slug: meo-pha-che-quan-ca-phe
title: "Mèo Pha Chế và ly trà sữa chiều"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Agent generated script"]
target_duration_sec: 16
highlights:
  - { id: h1, from: L001, to: L002, title: "Ngồi uống trà sữa rồi đứng dậy" }
---

## @scene modern_office time=day
{#L001 mood=witty speaker=meo_barista cam=reaction visual=boba_tea action=walk obj=animal_corgi_dog@(1.1,0.4,0.9):walk:follow_character:speaker act=walk_to(chair_spot);sit(chair_spot);pick_up(boba_tea);drink(boba_tea) fx=sparkle} Làm xong việc rồi, [cười nhẹ] ngồi thưởng thức ly trà sữa mát lạnh nào!
{#L002 mood=neutral speaker=meo_barista cam=readable_action visual=laptop_open action=walk act=put_down(boba_tea);stand_up(chair_approach);walk_to(center)} Nạp đủ năng lượng rồi, giờ đứng dậy tiếp tục dự án mới thôi!
`;

    const parsed = parseAndValidateScript(
      agentScript,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(parsed.script?.lines.length).toBe(2);
    expect(parsed.script?.lines[0]?.speaker).toBe('meo_barista');
    expect(parsed.script?.lines[0]?.scene).toBe('modern_office');
    expect(parsed.script?.lines[0]?.scene_objects?.[0]?.asset_id).toBe('animal_corgi_dog');
    expect(parsed.script?.lines[0]?.scene_objects?.[0]?.interact).toBe('follow_character');
    expect(parsed.script?.lines[0]?.act?.map((s) => s.verb)).toEqual([
      'walk_to',
      'sit',
      'pick_up',
      'drink',
    ]);

    const badObjScript = agentScript.replace('animal_corgi_dog', 'nonexistent_ufo_999');
    const badParsed = parseAndValidateScript(
      badObjScript,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(badParsed.issues.some((i) => i.code === 'UNKNOWN_OBJECT_3D')).toBe(true);
  });

  it('validates all 36 canonical 3D scenes and parses War, Prehistoric & Ocean scripts with zero errors', async () => {
    const { ALL_SCENE_SPECS_V3 } = await import('../../src/scene/specs');
    const { validateSceneSpecV3 } = await import('../../src/scene/SceneSpec');
    expect(ALL_SCENE_SPECS_V3).toHaveLength(37);
    for (const sceneSpec of ALL_SCENE_SPECS_V3) {
      expect(validateSceneSpecV3(sceneSpec).valid, `scene ${sceneSpec.id} must validate`).toBe(true);
    }

    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const themedScript = `---
slug: themed-packs-smoke
title: "Hành trình qua 3 thế giới 3D"
pack: storytelling
formats: [long_16x9]
rights: original
sources: ["Themed packs test"]
target_duration_sec: 15
highlights:
  - { id: h1, from: L001, to: L003, title: "Khám phá 3 chủ đề" }
---

## @scene war_battlefield time=dusk
@object vehicle_battle_tank x=-1.4 z=-0.8 scale=1.0 anim=move interact=none
@object tool_military_binoculars x=0 z=0 scale=1.0 anim=interact interact=hold_in_hand actor=speaker
{#L001 mood=dramatic speaker=host_meocam cam=establishing_wide visual=host action=point} Toàn đội giữ vững vị trí hầm bao cát, xe tăng đang tiến vào!

## @scene prehistoric_valley time=day
@object animal_dino_trex x=1.5 z=-0.6 scale=1.1 anim=walk interact=follow_character actor=speaker
{#L002 mood=dramatic speaker=host_meocam cam=readable_action visual=host action=point} Nhìn kìa, khủng long bạo chúa đang tiến ra khỏi rừng dương xỉ!

## @scene tropical_island time=day
@object vehicle_pirate_galleon x=2.0 z=-1.8 scale=1.1 anim=move interact=none
@object prop_treasure_chest x=-0.8 z=0.4 scale=1.0 anim=interact interact=walk_and_interact actor=speaker
{#L003 mood=witty speaker=host_meocam cam=reaction visual=host action=talk} Chúng ta đã tìm thấy rương kho báu trên đảo nhiệt đới!
`;
    const parsed = parseAndValidateScript(
      themedScript,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script?.lines.map((l) => l.scene)).toEqual([
      'war_battlefield',
      'prehistoric_valley',
      'tropical_island',
    ]);
  });

  it('keeps Code and AI Director SKILL prompt 100% in sync across all runtime enums and catalogs', async () => {
    const { ALL_SCENE_SPECS_V3 } = await import('../../src/scene/specs');
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const promptMd = buildAgentScriptPromptMarkdown({
      workspace: ws,
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
    });

    for (const action of ALL_ACTIONS) expect(promptMd, `missing action ${action}`).toContain(`\`${action}\``);
    for (const mood of ALL_MOODS) expect(promptMd, `missing mood ${mood}`).toContain(`mood=${mood}`);
    for (const expr of ExpressionSchema.options) expect(promptMd, `missing expression ${expr}`).toContain(`\`${expr}\``);
    for (const weather of WeatherTypeSchema.options) expect(promptMd, `missing weather ${weather}`).toContain(weather);
    for (const light of LightingPresetSchema.options) expect(promptMd, `missing lighting ${light}`).toContain(light);
    for (const framing of ShotFramingSchema.options) expect(promptMd, `missing framing ${framing}`).toContain(framing);
    for (const crowdAct of CrowdActionSchema.options) expect(promptMd, `missing crowd action ${crowdAct}`).toContain(`\`${crowdAct}\``);
    for (const verb of InteractionVerbSchema.options) expect(promptMd, `missing verb ${verb}`).toContain(`${verb}(`);
    for (const cam of ALL_CAMERA_INTENTS) expect(promptMd, `missing cam ${cam}`).toContain(`\`${cam}\``);
    for (const fx of Fx2dTypeSchema.options) expect(promptMd, `missing fx ${fx}`).toContain(`\`${fx}\``);
    for (const prop of INTERACTIVE_PROP_CATALOG) expect(promptMd, `missing prop ${prop.id}`).toContain(`\`${prop.id}\``);
    for (const scene of ALL_SCENE_SPECS_V3) expect(promptMd, `missing scene ${scene.id}`).toContain(`\`${scene.id}\``);

    for (const fx3d of PARTICLE_FX_3D_IDS) expect(promptMd, `missing @fx3d ${fx3d}`).toContain(`\`${fx3d}\``);
    for (const camMode of CAMERA_MODE_IDS) expect(promptMd, `missing cam_mode ${camMode}`).toContain(camMode);

    expect(promptMd).not.toContain('[PARTIALLY_SUPPORTED]');
    expect(promptMd).toContain('v3.3 Capsule-Noodle 3D Engine');
    expect(promptMd).toContain('VISUAL-FIRST DIRECTOR PLAYBOOK');
    expect(promptMd).toContain('Context-to-Cinematic Matrix');
    expect(promptMd).toContain('drone_pullback');
    expect(promptMd).toContain('rig_style: capsule_noodle');
  });

  it('validates Sample 4 (createCapsuleShortsSampleScript) with 0 errors, 0 warnings, and ALL 21 QA gates PASS', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const sample4 = createCapsuleShortsSampleScript();
    const parsed = parseAndValidateScript(
      sample4,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.issues.filter((i) => i.severity === 'warning')).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.frontmatter.rig_style).toBe('capsule_noodle');

    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    const qa = runNineGateQa(parsed.script!, timings, fullPlan, {
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
    });
    expect(qa.report.overall_pass).toBe(true);
  });

  it('parses all SKILL v3.1 directives (extras_action, @lighting presets + direction, new framings, kneel->stand_up) with 0 errors and 0 false warnings', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const v31Script = `---
slug: skill-v31-parity-check
title: "Kiểm tra đồng bộ SKILL v3.1 và Parser"
pack: storytelling
formats: [short_9x16, long_16x9]
rights: original
sources: ["Parity test"]
target_duration_sec: 20
highlights:
  - { id: h1, from: L001, to: L004, title: "Kiểm tra đầy đủ cú pháp v3.1" }
---

## @scene kitchen_home time=day
@weather rain intensity=0.6 wind=0.4 fog=0.25 duration=2.0
@lighting sunrise intensity=1.1 temp=5400 direction=left duration=1.5
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk interact=pet actor=speaker
{#L001 mood=warm expression=happy speaker=host_meocam partner=ong_giao extras=ba_lao,be_ti extras_action=clap extras_formation=arc cam=readable_action dolly=in pan=right cam_duration=3.0 framing=medium_shot visual=letter action=walk act=walk_to(center);throw(letter,partner) fx=sparkle sfx=footsteps_wood} Mời bác đón lấy bức thư nhé!
@lighting cool_indoor intensity=1.2 direction=top duration=1.0
{#L002 mood=neutral speaker=host_meocam extras=ba_lao extras_act=cheer cam=reaction framing=medium_close_up visual=host action=kneel act=kneel(center)} Để cháu cúi xuống xem kỹ hơn một chút.
@lighting neon intensity=1.4 direction=right duration=0.8
{#L003 mood=dramatic speaker=host_meocam cam=low_angle framing=wide_shot dutch_angle=15 visual=host action=stand_up act=stand_up(center)} Rồi cháu đứng dậy ngay đây!
@lighting storm_dark intensity=0.9 direction=back duration=1.0
{#L004 mood=witty expression=love speaker=host_meocam cam=establishing_wide visual=host action=wave fx=heart} Mọi cú pháp đều đã khớp hoàn toàn với engine!
`;

    const parsed = parseAndValidateScript(
      v31Script,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.issues.some((i) => i.code === 'INVALID_STAND_UP')).toBe(false);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.lines[0]?.crowd?.action).toBe('clap');
    expect(parsed.script!.lines[0]?.lighting?.preset).toBe('sunrise');
    expect(parsed.script!.lines[0]?.lighting?.direction).toEqual([-7.5, 6.5, 4.0]);
    expect(parsed.script!.lines[1]?.crowd?.action).toBe('cheer');
    // cool_indoor is a supported alias that resolves to canonical cold_indoor
    expect(parsed.script!.lines[1]?.lighting?.preset).toBe('cold_indoor');
    expect(parsed.script!.lines[1]?.camera_params?.framing).toBe('medium_close_up');
    expect(parsed.script!.lines[2]?.lighting?.preset).toBe('neon');
    expect(parsed.script!.lines[2]?.camera_params?.framing).toBe('wide_shot');
    expect(parsed.script!.lines[3]?.lighting?.preset).toBe('storm_dark');
  });
});
