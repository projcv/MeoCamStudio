import fs from 'node:fs';
import path from 'node:path';
import {
  AudioCatalogSchema,
  ChannelConfigSchema,
  PackManifestSchema,
  StudioConfigSchema,
} from '../studio-core/src/schemas';
import { parseAndValidateScript } from './scriptParser';
import { CHARACTER_ARCHETYPES } from '../studio-core/src/character';
import { INTERACTIVE_PROP_CATALOG } from '../studio-core/src/packs/storytelling/propCatalog';
import { mergeAssetCatalog } from '../src/studio/assetLibrary';
import { generateDeterministicTimings } from './timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from './planner';
import { formatQaReportMarkdown, runNineGateQa } from './qaEngine';
import { buildReleasePackage } from './packager';
import { ALL_SCENE_SPECS_V3 } from '../studio-core/src/scene/specs';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import { checkFaceReadabilitySpec } from '../studio-core/src/engine/face/FaceRig3D';
import {
  runWorkshopGateG22,
  runWorkshopGateG22Context,
} from '../studio-core/src/engine/creator/workshopQa';
import { STYLE } from '../studio-core/src/tokens/style';
import { TIMING } from '../studio-core/src/tokens/timing';

const ROOT = process.cwd();

function readJson<T>(relPath: string): T {
  const full = path.join(ROOT, relPath);
  return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
}

function loadCoreAssets(packId: string) {
  const channelConfig = ChannelConfigSchema.parse(readJson('config/channel.config.json'));
  const studioConfig = StudioConfigSchema.parse(readJson('config/studio.config.json'));
  const baseManifest = PackManifestSchema.parse(
    readJson(`studio-core/src/packs/${packId}/manifest.json`)
  );
  const sfxCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/sfx/sfx-catalog.json')
  );
  const bgmCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/bgm/bgm-catalog.json')
  );
  const profiles = readJson<{
    supported_tags: string[];
    profiles: Record<string, { mood: string; seed: number }>;
  }>('voice-engine/profiles.json');

  // Build unified V3 runtime manifest (all 27 V3 scenes + all interactive props) + full validation catalogs
  const existingEnvIds = new Set(baseManifest.environments.map((e) => e.id));
  const extraEnvs = ALL_SCENE_SPECS_V3.filter((s) => !existingEnvIds.has(s.id)).map((s) => ({
    id: s.id,
    label: s.titleVi,
    version: 3,
    palette: baseManifest.palette,
  }));
  const existingPropIds = new Set(baseManifest.hero_props.map((p) => p.id));
  const extraProps = INTERACTIVE_PROP_CATALOG.filter((p) => !existingPropIds.has(p.id)).map((p) => ({
    id: p.id,
    label: p.labelVi,
    version: 2,
    grip: 'hand_r' as const,
  }));
  const manifest = {
    ...baseManifest,
    environments: [...baseManifest.environments, ...extraEnvs],
    hero_props: [...baseManifest.hero_props, ...extraProps],
  };

  const mergedAssets = mergeAssetCatalog([]);
  const knownCharIds = new Set<string>([
    'narrator',
    'elder',
    ...CHARACTER_PRESETS.map((c) => c.id),
    ...CHARACTER_ARCHETYPES.map((a) => a.id),
  ]);
  const validationOptions = {
    knownObjectIds: new Set<string>(mergedAssets.map((a) => a.assetId)),
    knownObjectAnims: new Map<string, readonly string[]>(
      mergedAssets.map((a) => [a.assetId, a.animationList])
    ),
    knownCharIds,
    knownSfxIds: new Set<string>(sfxCatalog.items.map((s) => s.id)),
    knownBgmIds: new Set<string>(bgmCatalog.items.map((b) => b.id)),
  };

  return {
    channelConfig,
    studioConfig,
    manifest,
    sfxCatalog,
    bgmCatalog,
    profiles,
    validationOptions,
  };
}

function cmdValidate(): void {
  const { manifest, profiles, validationOptions } = loadCoreAssets('storytelling');
  const episodesDir = path.join(ROOT, 'episodes');
  const entries = fs.readdirSync(episodesDir, { withFileTypes: true });
  let errorCount = 0;

  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const scriptPath = path.join(episodesDir, ent.name, 'script.md');
    if (!fs.existsSync(scriptPath)) continue;
    const raw = fs.readFileSync(scriptPath, 'utf-8');
    const res = parseAndValidateScript(raw, manifest, profiles.supported_tags, validationOptions);
    const errors = res.issues.filter((i) => i.severity === 'error');
    if (errors.length > 0 || !res.script) {
      errorCount += errors.length;
      console.error(`[FAIL] episodes/${ent.name}/script.md:`);
      for (const e of errors) console.error(`  - (${e.code}) ${e.message}`);
    } else {
      console.log(`[PASS] episodes/${ent.name}/script.md (${res.script.lines.length} lines)`);
    }
  }

  if (errorCount > 0) {
    process.exit(1);
  }
  console.log('All configs, manifests, audio catalogs, and episode scripts validated cleanly.');
}

function cmdEpNew(slug: string, packId: string): void {
  const epDir = path.join(ROOT, 'episodes', slug);
  fs.mkdirSync(path.join(epDir, 'qa'), { recursive: true });
  fs.mkdirSync(path.join(epDir, 'audio'), { recursive: true });
  const template = `---
slug: ${slug}
title: "Tập mới: ${slug}"
pack: ${packId}
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản gốc của kênh"]
target_duration_sec: 120
highlights:
  - { id: h1, from: L001, to: L002, title: "Mở đầu" }
---

## @scene corridor_night
{#L001 mood=dramatic speaker=narrator visual=oil_lamp action=walk sfx=footsteps_wood} Câu mở đầu của tập ${slug} trong không gian hành lang đêm.
{#L002 mood=witty speaker=narrator visual=host action=wave} Chào mừng khán giả đến với tập mới!
`;
  fs.writeFileSync(path.join(epDir, 'script.md'), template, 'utf-8');
  console.log(`Created episode scaffold at episodes/${slug}/script.md`);
}

function cmdEpPlan(slug: string): void {
  const { manifest, profiles, validationOptions } = loadCoreAssets('storytelling');
  const epDir = path.join(ROOT, 'episodes', slug);
  const raw = fs.readFileSync(path.join(epDir, 'script.md'), 'utf-8');
  const parsed = parseAndValidateScript(raw, manifest, profiles.supported_tags, validationOptions);
  if (!parsed.script) {
    console.error('Script validation failed:', parsed.issues);
    process.exit(1);
  }
  const timings = generateDeterministicTimings(parsed.script);
  fs.writeFileSync(path.join(epDir, 'timings.json'), JSON.stringify(timings, null, 2));

  const fullPlan = buildFullShotPlan(parsed.script, timings, manifest);
  fs.writeFileSync(path.join(epDir, 'shot-plan.json'), JSON.stringify(fullPlan, null, 2));

  const shorts = buildShortShotPlans(parsed.script, timings, manifest);
  for (const sp of shorts) {
    fs.writeFileSync(
      path.join(epDir, `shot-plan.short-${sp.highlight_id ?? 'h'}.json`),
      JSON.stringify(sp, null, 2)
    );
  }
  console.log(`Planned ${slug}: ${fullPlan.shots.length} FULL shots + ${shorts.length} Shorts.`);
}

function cmdEpQa(slug: string): void {
  const { manifest, sfxCatalog, bgmCatalog, profiles, validationOptions } =
    loadCoreAssets('storytelling');
  const epDir = path.join(ROOT, 'episodes', slug);
  const raw = fs.readFileSync(path.join(epDir, 'script.md'), 'utf-8');
  const parsed = parseAndValidateScript(raw, manifest, profiles.supported_tags, validationOptions);
  if (!parsed.script) process.exit(1);
  const timings = generateDeterministicTimings(parsed.script);
  const fullPlan = buildFullShotPlan(parsed.script, timings, manifest);
  const { report, updatedPlan } = runNineGateQa(parsed.script, timings, fullPlan, {
    manifest,
    sfxCatalog,
    bgmCatalog,
  });

  fs.mkdirSync(path.join(epDir, 'qa'), { recursive: true });
  fs.writeFileSync(path.join(epDir, 'shot-plan.json'), JSON.stringify(updatedPlan, null, 2));
  fs.writeFileSync(path.join(epDir, 'qa', 'qa-report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(epDir, 'qa', 'qa-report.md'), formatQaReportMarkdown(report));
  console.log(
    `QA ${slug}: ${report.overall_pass ? 'PASS' : 'FIX'} (${report.passed_shots}/${report.total_shots} shots)`
  );
}

function cmdEpPackage(slug: string): void {
  const { channelConfig, manifest, sfxCatalog, bgmCatalog, profiles, validationOptions } =
    loadCoreAssets('storytelling');
  const epDir = path.join(ROOT, 'episodes', slug);
  const raw = fs.readFileSync(path.join(epDir, 'script.md'), 'utf-8');
  const parsed = parseAndValidateScript(raw, manifest, profiles.supported_tags, validationOptions);
  if (!parsed.script) process.exit(1);
  const timings = generateDeterministicTimings(parsed.script);
  const fullPlan = buildFullShotPlan(parsed.script, timings, manifest);
  const shortPlans = buildShortShotPlans(parsed.script, timings, manifest);
  const { report } = runNineGateQa(parsed.script, timings, fullPlan, {
    manifest,
    sfxCatalog,
    bgmCatalog,
  });
  const pkg = buildReleasePackage(parsed.script, fullPlan, shortPlans, report, channelConfig, 1);

  const outDir = path.join(ROOT, 'product', slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'release-note.md'), pkg.releaseNoteMarkdown, 'utf-8');
  fs.writeFileSync(path.join(outDir, 'youtube-metadata.json'), JSON.stringify(pkg.youtube, null, 2));
  console.log(`Packaged ${slug} -> product/${slug}/release-note.md`);
}

function cmdPackNew(packId: string): void {
  const packDir = path.join(ROOT, 'studio-core', 'src', 'packs', packId);
  fs.mkdirSync(packDir, { recursive: true });
  const manifest = {
    id: packId,
    name: `Pack ${packId}`,
    status: 'draft',
    palette: 'explainer_studio',
    lighting_preset: 'explainer_studio',
    environments: [{ id: `${packId}_stage`, label: 'Sân khấu mặc định', version: 1, palette: 'explainer_studio' }],
    hero_props: [{ id: `${packId}_prop_1`, label: 'Đạo cụ chính 1', version: 1, grip: 'hand_r' }],
    crowd: ['crowd_a'],
    sfx_tags: ['footsteps_wood'],
  };
  fs.writeFileSync(path.join(packDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Created new pack scaffold: studio-core/src/packs/${packId}/manifest.json`);
}

function cmdSceneCheck(): void {
  let fails = 0;
  for (const spec of ALL_SCENE_SPECS_V3) {
    const ok = spec.props.length >= 1 && spec.stageMarks.length >= 1 && spec.camVolume.length >= 1;
    if (!ok) fails++;
    console.log(
      `[${ok ? 'PASS' : 'FAIL'}] v3 scene=${spec.id} (${spec.kind}) props=${spec.props.length} marks=${spec.stageMarks.length} camVol=${spec.camVolume.length}`
    );
  }
  if (fails > 0) process.exit(1);
}

function cmdCharCheck(): void {
  let fails = 0;
  for (const c of CHARACTER_PRESETS) {
    const face = checkFaceReadabilitySpec(c.palette.skin);
    if (!face.pass) fails++;
    console.log(
      `[${face.pass ? 'PASS' : 'FAIL'}] char=${c.id} (${c.archetype}) h=${c.height_ch}CH eyeContrast=${face.eyeSkinContrast}:1 eyePx@390=${face.eyePxAt390}px`
    );
  }
  const g22 = runWorkshopGateG22('studio');
  if (!g22.pass) {
    fails++;
    for (const f of g22.failures.slice(0, 8)) {
      console.error(
        `  [G22 FAIL] ${f.characterId} preset=${f.presetId} yaw=${f.yawDeg}° -> ${f.reasons.join(', ')}`
      );
    }
  }
  console.log(
    `[${g22.pass ? 'PASS' : 'FAIL'}] Gate G22 (studio) ${g22.passedChecks}/${g22.totalChecks} checks (9 chars x 6 presets x 6 yaws)`
  );
  const g22Ctx = runWorkshopGateG22Context('old_study');
  if (!g22Ctx.pass) {
    fails++;
    for (const f of g22Ctx.failures.slice(0, 8)) {
      console.error(
        `  [G22 CTX FAIL] ${f.characterId} preset=${f.presetId} yaw=${f.yawDeg}° -> ${f.reasons.join(', ')}`
      );
    }
  }
  console.log(
    `[${g22Ctx.pass ? 'PASS' : 'FAIL'}] Gate G22 (context old_study) ${g22Ctx.passedChecks}/${g22Ctx.totalChecks} checks maxOcclusion=${(g22Ctx.maxOccludedRatio * 100).toFixed(1)}%`
  );
  if (fails > 0) process.exit(1);
}

function cmdStyleCheck(): void {
  const vh = STYLE.valueHierarchy;
  const ok =
    STYLE.celBands === 3 &&
    TIMING.step === 2 &&
    vh.char.satMul > vh.mid.satMul &&
    vh.mid.satMul > vh.back.satMul &&
    STYLE.outline.charPxAt1920 > STYLE.outline.propPxAt1920;
  console.log(
    `[${ok ? 'PASS' : 'FAIL'}] styleLock celBands=${STYLE.celBands} step=${TIMING.step} valueHierarchy=${vh.char.satMul}/${vh.mid.satMul}/${vh.back.satMul} outlinePx=${STYLE.outline.charPxAt1920}/${STYLE.outline.propPxAt1920}/${STYLE.outline.envPxAt1920}`
  );
  if (!ok) process.exit(1);
}

const [cmd, arg1, arg2, arg3] = process.argv.slice(2);
switch (cmd) {
  case 'validate':
    cmdValidate();
    break;
  case 'ep:new':
    cmdEpNew(arg1 || 'new-episode', arg2 === '--pack' && arg3 ? arg3 : 'storytelling');
    break;
  case 'ep:plan':
    cmdEpPlan(arg1 || 'lao-hac-pilot');
    break;
  case 'ep:qa':
    cmdEpQa(arg1 || 'lao-hac-pilot');
    break;
  case 'ep:package':
    cmdEpPackage(arg1 || 'lao-hac-pilot');
    break;
  case 'pack:new':
    cmdPackNew(arg1 || 'explainer');
    break;
  case 'scene:check':
    cmdSceneCheck();
    break;
  case 'char:check':
    cmdCharCheck();
    break;
  case 'style:check':
    cmdStyleCheck();
    break;
  default:
    console.log(
      'Available commands: validate | ep:new | ep:plan | ep:qa | ep:package | pack:new | scene:check | char:check | style:check'
    );
}
