import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxCatalogJson from '../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import {
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_TYPES,
  ORBIT_DIAGRAM_PRESETS,
} from '../src/registry/ssot';
import {
  ASSET_LIBRARY_CATEGORIES,
  BUILTIN_STUDIO_ASSETS,
  DEFAULT_ASSET_COLLECTIONS,
  mergeAssetCatalog,
} from '../../src/studio/assetLibrary';
import { animateAssetMesh3D, buildAssetMesh3D } from '../../src/studio/assetMesh3D';
import {
  animateFormattedNumberString,
  drawExplainerDiagramOnCanvas,
  formatDiagramValue,
} from '../../src/studio/explainerDiagram';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
} from '../../src/studio/projectRegistry';
import { buildAgentScriptPromptMarkdown } from '../../src/studio/agentScriptGuide';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);
const RUNTIME_MANIFEST = buildRuntimePackManifest(BASE_MANIFEST, createDefaultProjectWorkspace());
const KNOWN_OBJECT_IDS = new Set<string>(mergeAssetCatalog([]).map((a) => a.assetId));

const NEW_EXPLAINER_COLLECTIONS = [
  'col_space_astronomy',
  'col_science_biology',
  'col_charts_finance',
  'col_tech_history',
] as const;

const NEW_EXPLAINER_ASSET_IDS = [
  // Space & Astronomy (10)
  'space_earth_moon_system',
  'space_earth_tilted_axis',
  'space_moon_craters',
  'space_sun_corona',
  'space_solar_eclipse_model',
  'space_ocean_tide_model',
  'space_saturn_planet',
  'space_rocket_launch',
  'space_satellite_orbit',
  'space_telescope_tripod',
  // Science, Biology & Medicine (10)
  'sci_dna_helix',
  'sci_atom_model',
  'sci_human_brain',
  'sci_human_heart',
  'sci_microscope_lab',
  'sci_flask_beaker_set',
  'sci_magnet_field',
  'sci_prism_rainbow',
  'sci_greenhouse_earth',
  'sci_ecosystem_foodweb',
  // Charts, Finance & Productivity (8)
  'chart_bar_3d_stand',
  'chart_pie_3d_stand',
  'chart_line_stock_board',
  'chart_balance_scale',
  'prop_gold_coin_stack',
  'prop_piggy_bank',
  'prop_hourglass_time',
  'prop_idea_lightbulb',
  // Tech, AI & History (8)
  'tech_ai_chip_core',
  'tech_server_rack',
  'tech_hologram_board',
  'tech_robot_helper',
  'tech_cyber_shield',
  'hist_world_globe',
  'hist_pyramid_egypt',
  'hist_compass_vintage',
] as const;

function createMockCanvasContext(): CanvasRenderingContext2D {
  const noop = vi.fn();
  const mockGrad = { addColorStop: vi.fn() };
  return {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    clearRect: noop,
    fillText: noop,
    setLineDash: noop,
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    createLinearGradient: vi.fn(() => mockGrad),
    createRadialGradient: vi.fn(() => mockGrad),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
  } as unknown as CanvasRenderingContext2D;
}

describe('Explainer 3D Library & Live @diagram Engine', () => {
  it('registers 4 new explainer collections and 36 bespoke multi-part 3D assets while preserving 8 categories', () => {
    expect(ASSET_LIBRARY_CATEGORIES).toHaveLength(8);
    expect(BUILTIN_STUDIO_ASSETS.length).toBeGreaterThanOrEqual(154);

    for (const colId of NEW_EXPLAINER_COLLECTIONS) {
      expect(DEFAULT_ASSET_COLLECTIONS.some((c) => c.id === colId)).toBe(true);
    }

    for (const assetId of NEW_EXPLAINER_ASSET_IDS) {
      const asset = BUILTIN_STUDIO_ASSETS.find((a) => a.assetId === assetId);
      expect(asset, `Missing builtin asset ${assetId}`).toBeDefined();
      const built = buildAssetMesh3D(asset!);
      let meshCount = 0;
      built.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) meshCount += 1;
      });
      expect(meshCount, `Asset ${assetId} must have >= 6 detailed meshes`).toBeGreaterThanOrEqual(6);
      for (const state of asset!.animationList) {
        expect(() => animateAssetMesh3D(built, state, 1.25, 1.0)).not.toThrow();
      }
      expect(() => built.dispose()).not.toThrow();
    }
  });

  it('parses and plans a rich Moon-disappearance explainer script with 0 errors and all 7 @diagram types', () => {
    const bgmId = BGM_CATALOG.items[0]!.id;
    const sfxId = SFX_CATALOG.items[0]!.id;
    const explainerScript = `---
slug: neu-mat-trang-bien-mat-v2
title: "Nếu Mặt Trăng biến mất, Trái Đất sẽ ra sao?"
pack: storytelling
formats: [short_9x16, long_16x9]
rights: original
sources: ["NASA Earth Observatory", "ESA Lunar Science"]
target_duration_sec: 48
bgm: ${bgmId}
highlights:
  - { id: h1, from: L001, to: L004, title: "Thủy triều tụt 70% ngay lập tức!" }
---

## @scene podcast_studio time=night
@lighting neon intensity=1.1
@object space_earth_moon_system x=0.92 z=0.32 scale=1.05 anim=idle interact=look_at
@diagram orbit preset=earth_moon_tide title="Cơ chế lực hút Mặt Trăng" subtitle="Tạo hai đỉnh triều cường đối xứng"
{#L001 mood=dramatic expression=surprised speaker=host_meocam cam=establishing_wide visual=host action=point fx=exclaim sfx=${sfxId}} Nếu tối nay Mặt Trăng biến mất, Trái Đất sẽ ra sao?
@diagram pie title="Nguồn tạo lực thủy triều" data="Mặt Trăng:70|Mặt Trời:30"
{#L002 mood=neutral speaker=host_meocam cam=readable_action visual=host action=talk} Thực tế Mặt Trăng tạo ra tới bảy mươi phần trăm lực kéo thủy triều đại dương.
@object space_ocean_tide_model x=-0.9 z=0.35 scale=1.0 anim=idle interact=none
@diagram bar title="Độ mạnh sóng thủy triều" data="Có Mặt Trăng:100|Mất Mặt Trăng:30" unit="%"
{#L003 mood=intense speaker=host_meocam cam=reaction visual=host action=point fx=sparkle} Thiếu Mặt Trăng, thủy triều lập tức tụt xuống chỉ còn khoảng ba mươi phần trăm.
@diagram flow title="Hiệu ứng domino đại dương" data="Mất lực hút -> Tụt thủy triều 70% -> Đứt chuỗi sinh thái"
{#L004 mood=sad speaker=host_meocam cam=readable_action visual=host action=talk} Hàng triệu sinh vật ven bờ sẽ cạn kiệt nguồn dinh dưỡng và suy giảm nhanh chóng.

## @scene modern_office time=night
@transition fade
@object space_earth_tilted_axis x=0.95 z=0.3 scale=1.05 anim=idle interact=look_at
@diagram orbit preset=axis_tilt title="Độ nghiêng trục Trái Đất" subtitle="Mặt Trăng như con quay giữ thăng bằng"
{#L005 mood=dramatic speaker=host_meocam cam=establishing_wide visual=host action=point} Chưa dừng ở đó, trục nghiêng hai mươi ba phẩy năm độ của Trái Đất sẽ mất ổn định.
@diagram stat title="Độ nghiêng chuẩn hiện tại" value="23.5°" subtitle="Giữ bốn mùa Xuân Hạ Thu Đông ổn định"
{#L006 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Chính lực hấp dẫn của Mặt Trăng giúp giữ trục này ổn định suốt hàng tỷ năm.
@diagram compare title="Khí hậu Trái Đất" data="Có Mặt Trăng:Bốn mùa ổn định, Nhiệt độ ôn hòa|Mất Mặt Trăng:Trục đảo 0-85 độ, Bão siêu cực đoan"
{#L007 mood=intense speaker=host_meocam cam=low_angle visual=host action=point fx=exclaim} Nếu trục nghiêng đảo lộn, vùng cực có thể nóng rực còn xích đạo đóng băng.
@diagram line title="Độ dài một ngày Trái Đất" data="1 tỷ năm:6|Hiện tại:24|Không trăng:8" unit="h"
{#L008 mood=witty speaker=host_meocam cam=readable_action visual=host action=talk} Chưa kể một ngày xưa kia chỉ dài sáu giờ nhờ chưa bị Mặt Trăng hãm tốc.
@clear_diagram
{#L009 mood=happy speaker=host_meocam cam=reaction visual=host action=wave fx=sparkle} Bạn thấy điều nào đáng sợ nhất? Hãy bình luận và đăng ký kênh Méo Cam Studio nhé!
`;

    const res = parseAndValidateScript(
      explainerScript,
      RUNTIME_MANIFEST,
      voiceProfilesJson.supported_tags,
      {
        knownObjectIds: KNOWN_OBJECT_IDS,
      }
    );
    const errors = res.issues.filter((i) => i.severity === 'error');
    expect(errors).toEqual([]);
    expect(res.script).not.toBeNull();

    const parsed = res.script!;
    expect(parsed.lines[0]?.diagram?.type).toBe('orbit');
    expect(parsed.lines[0]?.diagram?.preset).toBe('earth_moon_tide');
    expect(parsed.lines[1]?.diagram?.type).toBe('pie');
    expect(parsed.lines[1]?.diagram?.items).toHaveLength(2);
    expect(parsed.lines[2]?.diagram?.type).toBe('bar');
    expect(parsed.lines[3]?.diagram?.type).toBe('flow');
    expect(parsed.lines[3]?.diagram?.items.map((it) => it.label)).toEqual([
      'Mất lực hút',
      'Tụt thủy triều 70%',
      'Đứt chuỗi sinh thái',
    ]);
    expect(parsed.lines[4]?.diagram?.preset).toBe('axis_tilt');
    expect(parsed.lines[5]?.diagram?.type).toBe('stat');
    expect(parsed.lines[5]?.diagram?.value).toBe('23.5°');
    expect(parsed.lines[6]?.diagram?.type).toBe('compare');
    expect(parsed.lines[7]?.diagram?.type).toBe('line');
    expect(parsed.lines[8]?.diagram).toBeUndefined();

    const timings = generateDeterministicTimings(parsed);
    const plan = buildFullShotPlan(parsed, timings, RUNTIME_MANIFEST);
    const shotsWithDiagram = plan.shots.filter((s) => Boolean(s.diagram));
    expect(shotsWithDiagram.length).toBeGreaterThanOrEqual(8);
    expect(plan.shots[plan.shots.length - 1]?.diagram).toBeUndefined();
  });

  it('rejects invalid @diagram types, presets, and positions with INVALID_DIAGRAM errors', () => {
    const badScript = `---
slug: bad-diagram-test
title: "Kiểm thử lỗi biểu đồ"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Internal"]
target_duration_sec: 20
highlights:
  - { id: h1, from: L001, to: L001, title: "Test" }
---

## @scene podcast_studio time=night
@diagram unknown_chart title="Sai loại"
@diagram orbit preset=black_hole_fake title="Sai preset"
@diagram bar pos=bottom_center title="Sai vị trí" data="A:10|B:20"
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Dòng kiểm thử lỗi biểu đồ.
`;
    const res = parseAndValidateScript(
      badScript,
      RUNTIME_MANIFEST,
      voiceProfilesJson.supported_tags,
      {
        knownObjectIds: KNOWN_OBJECT_IDS,
      }
    );
    const diagErrors = res.issues.filter((i) => i.code === 'INVALID_DIAGRAM' && i.severity === 'error');
    expect(diagErrors).toHaveLength(3);
  });

  it('parses ledger, gauge, timeline, real-world formatted numbers, and rejects invalid format=', () => {
    const bgmId = BGM_CATALOG.items[0]!.id;
    const financeScript = `---
slug: tai-chinh-lai-kep-v1
title: "Dòng tiền & Lãi kép thực tế"
pack: storytelling
formats: [short_9x16, long_16x9]
rights: original
sources: ["Internal Finance Model"]
target_duration_sec: 30
bgm: ${bgmId}
highlights:
  - { id: h1, from: L001, to: L004, title: "Sức mạnh lãi kép!" }
---

## @scene modern_office time=day
@diagram ledger title="Bảng dòng tiền tháng" format=vnd data="Thu nhập:+15.000.000đ|Chi phí:-9.500.000đ|Tiết kiệm:= 5.500.000đ"
{#L001 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=talk} Mỗi tháng bạn thu về mười lăm triệu và tiết kiệm được năm triệu rưỡi.
@diagram gauge title="Chỉ số lạm phát" format=percent data="Rủi ro:78|Tối đa:100"
{#L002 mood=intense speaker=host_meocam cam=reaction visual=host action=point} Khi chỉ số lạm phát chạm ngưỡng bảy mươi tám phần trăm, tiền mặt mất giá rất nhanh.
@diagram timeline title="Hành trình lãi kép" data="Năm 1:Gửi 100 triệu -> Năm 10:Đạt 259 triệu -> Năm 20:Vượt 672 triệu"
{#L003 mood=happy speaker=host_meocam cam=readable_action visual=host action=talk} Nhờ lãi kép, số tiền ban đầu tăng gần bảy lần sau hai mươi năm.
@diagram orbit preset=compound_interest title="Lãi kép vs Lãi đơn"
{#L004 mood=dramatic speaker=host_meocam cam=low_angle visual=host action=point} Đường cong hàm mũ tạo ra khoảng cách khổng lồ so với lãi đơn.
`;
    const res = parseAndValidateScript(
      financeScript,
      RUNTIME_MANIFEST,
      voiceProfilesJson.supported_tags,
      { knownObjectIds: KNOWN_OBJECT_IDS }
    );
    expect(res.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const parsed = res.script!;
    expect(parsed.lines[0]?.diagram?.type).toBe('ledger');
    expect(parsed.lines[0]?.diagram?.format).toBe('vnd');
    expect(parsed.lines[0]?.diagram?.items[0]?.value).toBe(15_000_000);
    expect(parsed.lines[0]?.diagram?.items[0]?.displayValue).toBe('+15.000.000đ');
    expect(parsed.lines[0]?.diagram?.items[1]?.value).toBe(-9_500_000);
    expect(parsed.lines[0]?.diagram?.items[2]?.value).toBe(5_500_000);
    expect(parsed.lines[0]?.diagram?.items[2]?.displayValue).toBe('= 5.500.000đ');
    expect(parsed.lines[1]?.diagram?.type).toBe('gauge');
    expect(parsed.lines[1]?.diagram?.format).toBe('percent');
    expect(parsed.lines[2]?.diagram?.type).toBe('timeline');
    expect(parsed.lines[2]?.diagram?.items).toHaveLength(3);
    expect(parsed.lines[3]?.diagram?.preset).toBe('compound_interest');

    // Verify exact real-world number formatter behavior
    expect(formatDiagramValue(49_999, { displayValue: '49.999đ', progress: 1 })).toBe('49.999đ');
    expect(formatDiagramValue(15_000_000, { format: 'vnd', progress: 1 })).toBe('15.000.000đ');
    expect(formatDiagramValue(1250.5, { format: 'usd', progress: 1 })).toBe('$1,250.50');
    expect(formatDiagramValue(125_000, { format: 'exact', unit: 'đ', progress: 1 })).toBe('125.000đ');
    expect(formatDiagramValue(1_500_000, { format: 'compact', progress: 1 })).toBe('1.5M');
    expect(animateFormattedNumberString('49.999đ', 0.5)).toBe('25.000đ');
    expect(animateFormattedNumberString('49.999đ', 1)).toBe('49.999đ');
    expect(animateFormattedNumberString('$1,250.50', 1)).toBe('$1,250.50');

    // Invalid format= should emit INVALID_DIAGRAM error
    const badFmt = `---
slug: bad-fmt-test
title: "Sai format"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Internal"]
target_duration_sec: 15
highlights:
  - { id: h1, from: L001, to: L001, title: "Test" }
---

## @scene podcast_studio time=night
@diagram ledger format=bitcoin title="Sai định dạng" data="A:100"
{#L001 mood=neutral speaker=host_meocam cam=reaction visual=host action=talk} Kiểm thử sai format.
`;
    const badRes = parseAndValidateScript(badFmt, RUNTIME_MANIFEST, voiceProfilesJson.supported_tags, {
      knownObjectIds: KNOWN_OBJECT_IDS,
    });
    expect(badRes.issues.some((i) => i.code === 'INVALID_DIAGRAM' && i.severity === 'error')).toBe(true);
  });

  it('renders all 10 diagram types and all 15 orbit presets onto 2D canvas cleanly in both 16:9 and 9:16', () => {
    expect(DIAGRAM_TYPES).toHaveLength(10);
    expect(ORBIT_DIAGRAM_PRESETS).toHaveLength(15);
    expect(DIAGRAM_NUMBER_FORMATS).toHaveLength(6);

    const ctx = createMockCanvasContext();
    for (const isPortrait of [false, true]) {
      const w = isPortrait ? 1080 : 1920;
      const h = isPortrait ? 1920 : 1080;
      for (const type of DIAGRAM_TYPES) {
        if (type === 'orbit') {
          for (const preset of ORBIT_DIAGRAM_PRESETS) {
            expect(() =>
              drawExplainerDiagramOnCanvas(
                ctx,
                {
                  type: 'orbit',
                  preset,
                  title: `Mô phỏng ${preset}`,
                  items: [],
                  position: 'top_right',
                },
                1.4,
                w,
                h,
                isPortrait
              )
            ).not.toThrow();
          }
        } else {
          expect(() =>
            drawExplainerDiagramOnCanvas(
              ctx,
              {
                type,
                title: `Biểu đồ ${type}`,
                subtitle: 'Giải thích trực quan',
                value: '49.999đ',
                unit: '%',
                format: type === 'ledger' ? 'vnd' : 'auto',
                items: [
                  { label: 'Mục A', value: 70, displayValue: '+70.000đ', detail: 'Điểm 1, Điểm 2' },
                  { label: 'Mục B', value: -30, displayValue: '-30.000đ', detail: 'Điểm 3, Điểm 4' },
                  { label: 'Tổng kết', value: 40, displayValue: '= 40.000đ', detail: 'Kết quả cuối' },
                ],
                position: 'top_right',
              },
              1.1,
              w,
              h,
              isPortrait
            )
          ).not.toThrow();
        }
      }
    }
  });

  it('documents @diagram, all 10 types, 15 orbit presets, 6 formats, and explainer 3D models in AI Director SKILL.md', () => {
    const md = buildAgentScriptPromptMarkdown({
      workspace: createDefaultProjectWorkspace(),
      manifest: RUNTIME_MANIFEST,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
    });
    expect(md).toContain('@diagram');
    expect(md).toContain('@clear_diagram');
    for (const type of DIAGRAM_TYPES) {
      expect(md).toContain(`\`${type}\``);
    }
    for (const preset of ORBIT_DIAGRAM_PRESETS) {
      expect(md).toContain(`\`${preset}\``);
    }
    for (const fmt of DIAGRAM_NUMBER_FORMATS) {
      expect(md).toContain(fmt);
    }
    expect(md).toContain('space_earth_moon_system');
    expect(md).toContain('sci_dna_helix');
    expect(md).toContain('chart_bar_3d_stand');
    expect(md).toContain('tech_ai_chip_core');
  });
});
