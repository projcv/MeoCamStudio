import { describe, expect, it } from 'vitest';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxCatalogJson from '../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import { ALL_CAMERA_INTENTS, type CameraIntent } from '../src/tokens/tokens';
import { parseAndValidateScript, type ScriptValidationOptions } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { buildRuntimePackManifest, createDefaultProjectWorkspace } from '../../src/studio/projectRegistry';
import {
  buildAgentGuideData,
  buildAgentScriptPromptMarkdown,
  createAgentStarterScript,
  createBattlefieldSampleScript,
  createPrehistoricOceanSampleScript,
} from '../../src/studio/agentScriptGuide';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);

function createFullValidationSetup() {
  const ws = createDefaultProjectWorkspace();
  const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
  const guide = buildAgentGuideData({
    workspace: ws,
    sfxCatalog: SFX_CATALOG,
    bgmCatalog: BGM_CATALOG,
    voiceProfiles: voiceProfilesJson,
  });
  const merged = mergeAssetCatalog(ws.customAssets);
  const options: ScriptValidationOptions = {
    knownObjectIds: new Set(merged.map((a) => a.assetId)),
    knownObjectAnims: new Map(merged.map((a) => [a.assetId, a.animationList])),
    knownCharIds: new Set(guide.characters.map((c) => c.id)),
    knownSfxIds: new Set(SFX_CATALOG.items.map((s) => s.id)),
    knownBgmIds: new Set(BGM_CATALOG.items.map((b) => b.id)),
  };
  return { ws, runtime, guide, options };
}

describe('Studio 3D Script Linter, Skill Spec v2.0 & Sample Fixtures (Phases 1–7)', () => {
  it('validates all 3 official sample scripts with 0 errors & 0 warnings and covers all 9 camera intents', () => {
    const { runtime, options } = createFullValidationSetup();
    const samples = [
      { name: 'starter', md: createAgentStarterScript() },
      { name: 'battlefield', md: createBattlefieldSampleScript() },
      { name: 'prehistoric_ocean', md: createPrehistoricOceanSampleScript() },
    ];

    const seenCameras = new Set<CameraIntent>();

    for (const s of samples) {
      const res = parseAndValidateScript(
        s.md,
        runtime,
        voiceProfilesJson.supported_tags,
        options
      );
      expect(res.issues, `${s.name} should have 0 errors and 0 warnings`).toEqual([]);
      expect(res.script).not.toBeNull();

      for (const line of res.script!.lines) {
        if (line.camera_intent) seenCameras.add(line.camera_intent);
      }

      const timings = generateDeterministicTimings(res.script!);
      const plan = buildFullShotPlan(res.script!, timings, runtime);
      expect(plan.shots.length).toBeGreaterThanOrEqual(4);
    }

    for (const cam of ALL_CAMERA_INTENTS) {
      expect(seenCameras.has(cam), `All 9 cameras must appear across samples; missing ${cam}`).toBe(true);
    }
  });

  it('generates Skill v2.0 markdown with accurate counts, Section 5/6 disambiguation, camera rules, error catalogue, and PROPOSED roadmap', () => {
    const { ws, runtime, guide } = createFullValidationSetup();
    const md = buildAgentScriptPromptMarkdown({
      workspace: ws,
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
    });

    expect(guide.sfxIds.length).toBeGreaterThanOrEqual(21);
    expect(guide.bgmIds.length).toBeGreaterThanOrEqual(10);
    expect(guide.supportedVoiceTags.length).toBeGreaterThanOrEqual(9);

    expect(md).toContain('SKILL TẠO KỊCH BẢN HOẠT HÌNH 3D (STUDIO 3D RENDER — v2.0)');
    expect(md).toContain('Định nghĩa `visual=host`');
    expect(md).toContain('chair_spot');
    expect(md).toContain('chair_approach');
    expect(md).toContain('Bảng phân biệt 5 cặp dễ nhầm lẫn');
    expect(md).toContain('prop_ceramic_cup');
    expect(md).toContain('HỆ THỐNG 9 GÓC QUAY CAMERA 3D');
    expect(md).toContain('presets9x16');
    expect(md).toContain('BAD_CAM_FOR_CONTEXT');
    expect(md).toContain('CAM_REPEAT_3X');
    expect(md).toContain('BAD_PROP_VERB');
    expect(md).toContain('BAD_ANIM_FOR_ASSET');
    expect(md).toContain('ANACHRONISM');
    expect(md).toContain('PROPOSED');
    expect(md).toContain('bgm_battle_epic');
    expect(md).toContain('dino_roar');
  });

  it('catches every documented error and warning code with dedicated broken-script fixtures', () => {
    const { runtime, options } = createFullValidationSetup();

    const makeScript = (body: string, extraFm = '') => `---
slug: test-broken-fixture
title: "Fixture kiểm thử lỗi"
pack: storytelling
formats: [long_16x9]
rights: original
sources: ["Test"]
target_duration_sec: 20
${extraFm}highlights:
  - { id: h1, from: L001, to: L001, title: "Test" }
---
${body}
`;

    const lint = (md: string) =>
      parseAndValidateScript(md, runtime, voiceProfilesJson.supported_tags, options).issues;

    // 1. UNKNOWN_CHAR (the exact bug ba_ngoai from Phase 1 T1.1)
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam extras=ba_ngoai cam=establishing_wide visual=host action=talk} Xin chào.`)
      ).some((i) => i.code === 'UNKNOWN_CHAR' && i.severity === 'error')
    ).toBe(true);

    // 2. UNKNOWN_SCENE
    expect(
      lint(
        makeScript(`## @scene nonexistent_mars_base time=day
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Xin chào.`)
      ).some((i) => i.code === 'UNKNOWN_SCENE' && i.severity === 'error')
    ).toBe(true);

    // 3. UNKNOWN_OBJECT_3D & BAD_ANIM_FOR_ASSET
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
@object unknown_spaceship_99 x=1 z=0 anim=idle interact=none
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Xin chào.`)
      ).some((i) => i.code === 'UNKNOWN_OBJECT_3D' && i.severity === 'error')
    ).toBe(true);

    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
@object animal_corgi_dog x=1 z=0 anim=fly_to_moon interact=none
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Xin chào.`)
      ).some((i) => i.code === 'BAD_ANIM_FOR_ASSET' && i.severity === 'error')
    ).toBe(true);

    // 4. BAD_PROP_VERB (e.g. drink(letter)) & MISSING_ACT_VISUAL
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=letter action=hold act=drink(letter)} Không thể uống bức thư!`)
      ).some((i) => i.code === 'BAD_PROP_VERB' && i.severity === 'error')
    ).toBe(true);

    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=host action=hold act=pick_up(tea_cup)} Cầm chén trà nhưng quên visual.`)
      ).some((i) => i.code === 'MISSING_ACT_VISUAL' && i.severity === 'warning')
    ).toBe(true);

    // 5. INVALID_STAND_UP (T1.4 scene reset continuity bug)
    expect(
      lint(
        makeScript(`## @scene cafe_corner time=day
{#L001 mood=neutral speaker=host_meocam cam=readable_action visual=host action=walk act=stand_up(chair_approach)} Đứng dậy khi chưa hề ngồi!`)
      ).some((i) => i.code === 'INVALID_STAND_UP' && i.severity === 'warning')
    ).toBe(true);

    // 6. BAD_CAM_FOR_CONTEXT (ots without partner, insert with only visual=host)
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=ots visual=host action=talk} Quay qua vai nhưng không có đối tác.`)
      ).some((i) => i.code === 'BAD_CAM_FOR_CONTEXT' && i.severity === 'warning')
    ).toBe(true);

    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=insert visual=host action=talk} Lấy cận đạo cụ nhưng không có đạo cụ.`)
      ).some((i) => i.code === 'BAD_CAM_FOR_CONTEXT' && i.severity === 'warning')
    ).toBe(true);

    // 7. CAM_REPEAT_3X (3 identical cams in a row)
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Câu 1.
{#L002 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Câu 2.
{#L003 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Câu 3.`)
      ).some((i) => i.code === 'CAM_REPEAT_3X' && i.severity === 'warning')
    ).toBe(true);

    // 8. UNKNOWN_SFX & UNKNOWN_BGM
    expect(
      lint(
        makeScript(
          `## @scene old_study time=dusk
@bgm bgm_fake_track
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk sfx=fake_laser} Âm thanh giả.`,
          'bgm: bgm_nonexistent\n'
        )
      ).filter((i) => i.code === 'UNKNOWN_BGM' || i.code === 'UNKNOWN_SFX').length
    ).toBeGreaterThanOrEqual(3);

    // 9. ANACHRONISM (smartphone in old_study, dinosaur in cafe_corner)
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=smartphone action=hold} Lướt điện thoại trong phòng học cổ.`)
      ).some((i) => i.code === 'ANACHRONISM' && i.severity === 'warning')
    ).toBe(true);

    expect(
      lint(
        makeScript(`## @scene cafe_corner time=day
@object animal_dino_trex x=1.5 z=-0.8 anim=idle interact=none
{#L001 mood=witty speaker=host_meocam cam=establishing_wide visual=host action=talk} Khủng long vào quán cà phê.`)
      ).some((i) => i.code === 'ANACHRONISM' && i.severity === 'warning')
    ).toBe(true);

    // 10. OUT_OF_BOUNDS & TOO_MANY_OBJECTS
    expect(
      lint(
        makeScript(`## @scene old_study time=dusk
@object animal_corgi_dog x=9.5 z=0 anim=idle interact=none
@object animal_tabby_cat x=1.0 z=0.5 anim=idle interact=none
@object animal_white_rabbit x=-1.0 z=0.5 anim=idle interact=none
@object animal_hamster x=1.2 z=-0.5 anim=idle interact=none
@object furn_table_lamp x=-1.2 z=-0.5 anim=idle interact=none
@object prop_ceramic_cup x=0.5 z=0.8 anim=idle interact=none
@object furn_wooden_chair x=-1.6 z=0.8 anim=idle interact=none
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Quá nhiều vật thể.`)
      ).filter((i) => i.code === 'OUT_OF_BOUNDS' || i.code === 'TOO_MANY_OBJECTS').length
    ).toBeGreaterThanOrEqual(2);
  });
});
