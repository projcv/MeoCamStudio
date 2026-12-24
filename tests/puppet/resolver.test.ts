import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { ALL_SCENE_SPECS_V3 } from '../../src/scene/specs';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';
import { CHARACTER_ARCHETYPES } from '../../studio-core/src/character/spec/archetypes';
import { CHARACTER_PRESETS } from '../../studio-core/src/content/characters/presets';
import { INTERACTIVE_PROP_CATALOG } from '../../studio-core/src/packs/storytelling/propCatalog';
import { AudioCatalogSchema, PackManifestSchema } from '../../studio-core/src/schemas';
import {
  CHARACTER_ALIASES,
  fromCharacterSpec,
  resolveCharacter,
} from '../../src/puppet/fromCharacterSpec';
import { PUPPET_TOKENS } from '../../src/puppet/tokens';

function loadValidationContext() {
  const readJson = <T,>(rel: string): T =>
    JSON.parse(fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')) as T;

  const baseManifest = PackManifestSchema.parse(
    readJson('studio-core/src/packs/storytelling/manifest.json')
  );
  const sfxCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/sfx/sfx-catalog.json')
  );
  const bgmCatalog = AudioCatalogSchema.parse(
    readJson('studio-core/public/audio/bgm/bgm-catalog.json')
  );
  const profiles = readJson<{ supported_tags: string[] }>('voice-engine/profiles.json');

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
    ...Object.keys(CHARACTER_ALIASES),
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

  return { manifest, supportedTags: profiles.supported_tags, validationOptions };
}

describe('P1-1 & P1-2: Puppet tokens and strict character resolver', () => {
  it('defines exact §5.3 canvas & world plane tokens', () => {
    expect(PUPPET_TOKENS.canvasWidth).toBe(1024);
    expect(PUPPET_TOKENS.canvasHeight).toBe(1536);
    expect(PUPPET_TOKENS.pixelsPerMetre).toBe(620);
    expect(PUPPET_TOKENS.footLineY).toBe(1480);
    expect(PUPPET_TOKENS.footCenterX).toBe(512);
    expect(PUPPET_TOKENS.planeWidthWorld).toBe(1.982);
    expect(PUPPET_TOKENS.planeHeightWorld).toBe(2.973);
    expect(PUPPET_TOKENS.outlineWidthPx).toBe(9);
    expect(PUPPET_TOKENS.limbStrokeWidthPx).toBe(14);
  });

  it('resolves all §3.5 aliases, presets, archetypes, and custom workspace characters', () => {
    expect(resolveCharacter('narrator').id).toBe('host_meocam');
    expect(resolveCharacter('host').id).toBe('host_meocam');
    expect(resolveCharacter('elder').id).toBe('lao_hac');
    expect(resolveCharacter('scholar').id).toBe('ong_giao');
    expect(resolveCharacter('chief').id).toBe('ly_truong');

    for (const preset of CHARACTER_PRESETS) {
      expect(resolveCharacter(preset.id).id).toBe(preset.id);
    }
    for (const arch of CHARACTER_ARCHETYPES) {
      expect(resolveCharacter(arch.id).id).toBe(arch.id);
    }

    const customSpec = { ...CHARACTER_ARCHETYPES[0]!, id: 'custom_hero_1' };
    const resolved = resolveCharacter('custom_hero_1', {
      customCharacters: [{ spec: customSpec }],
    });
    expect(resolved.id).toBe('custom_hero_1');
  });

  it('throws with id and line number on unknown character or unsupported part', () => {
    expect(() => resolveCharacter('nobody', undefined, { line: 17 })).toThrow(/nobody.*17/);
    expect(() => resolveCharacter('nobody')).toThrow(/nobody/);

    const badPartSpec = {
      ...CHARACTER_ARCHETYPES[0]!,
      headwear: 'magic_unicorn_hat' as never,
    };
    expect(() => fromCharacterSpec(badPartSpec, { line: 99 })).toThrow(/magic_unicorn_hat.*99/);
  });

  it('resolves every speaker, partner, and extra across all 15 episodes', () => {
    const { manifest, supportedTags, validationOptions } = loadValidationContext();
    const episodesRoot = path.resolve(process.cwd(), 'episodes');
    const slugs = fs
      .readdirSync(episodesRoot)
      .filter((d) => fs.existsSync(path.join(episodesRoot, d, 'script.md')))
      .sort();

    expect(slugs.length).toBe(15);
    let checkedRefs = 0;

    for (const slug of slugs) {
      const md = fs.readFileSync(path.join(episodesRoot, slug, 'script.md'), 'utf8');
      const res = parseAndValidateScript(md, manifest, supportedTags, validationOptions);
      expect(res.script, `episode ${slug} must parse cleanly`).toBeTruthy();
      for (const line of res.script!.lines) {
        const lineNo = line.lineNumber;
        if (line.speaker) {
          const p = resolveCharacter(line.speaker, undefined, { line: lineNo });
          expect(p.id).toBeTruthy();
          checkedRefs++;
        }
        if (line.partner) {
          const p = resolveCharacter(line.partner, undefined, { line: lineNo });
          expect(p.id).toBeTruthy();
          checkedRefs++;
        }
        for (const extraId of line.extras ?? []) {
          const p = resolveCharacter(extraId, undefined, { line: lineNo });
          expect(p.id).toBeTruthy();
          checkedRefs++;
        }
      }
    }

    expect(checkedRefs).toBeGreaterThan(50);
  });
});
