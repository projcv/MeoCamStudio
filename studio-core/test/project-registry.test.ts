import { describe, expect, it } from 'vitest';
import sfxCatalogJson from '../public/audio/sfx/sfx-catalog.json';
import bgmCatalogJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import { AudioCatalogSchema } from '../src/schemas';
import { HOST_DEFAULT_SPEC } from '../src/character';
import {
  buildUnifiedProjectCatalog,
  createDefaultProjectWorkspace,
  deleteCustomCharacter,
  deleteCustomEpisode,
  filterProjectCatalog,
  parseProjectBundle,
  saveEpisodeSnapshot,
  serializeProjectBundle,
  upsertCustomCharacter,
} from '../../src/studio/projectRegistry';

const SFX_CATALOG = AudioCatalogSchema.parse(sfxCatalogJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmCatalogJson);

describe('Unified Project Registry & Workspace Manager', () => {
  it('indexes characters, 14 scenes, 36 props, actions/choreographies, audio, and episodes in one standardized catalog', () => {
    const ws = createDefaultProjectWorkspace();
    const catalog = buildUnifiedProjectCatalog({
      workspace: ws,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
      voiceProfiles: voiceProfilesJson,
      episodes: [
        {
          slug: 'demo-test',
          label: 'Demo Test',
          pack: 'storytelling',
          markdown: '---\nslug: demo-test\n---\n[host_meocam] Xin chào',
        },
      ],
    });

    const byCat = (cat: string) => catalog.filter((r) => r.category === cat);
    expect(byCat('character').length).toBe(24);
    expect(byCat('scene').length).toBe(27);
    expect(byCat('prop').length).toBe(38);
    expect(byCat('action').length).toBeGreaterThanOrEqual(40);
    expect(byCat('audio').length).toBe(
      SFX_CATALOG.items.length +
        BGM_CATALOG.items.length +
        Object.keys(voiceProfilesJson.profiles).length
    );
    expect(byCat('episode').length).toBe(1);

    // Search filter finds new props & choreographies cleanly
    const bobaMatches = filterProjectCatalog(catalog, { category: 'prop', query: 'trân châu' });
    expect(bobaMatches.some((r) => r.id === 'boba_tea')).toBe(true);

    const doorLoopMatches = filterProjectCatalog(catalog, {
      category: 'action',
      query: 'walk_open_door_enter',
    });
    expect(doorLoopMatches.length).toBe(1);
  });

  it('supports CRUD for custom characters & episode snapshots and clean JSON bundle roundtrip', () => {
    let ws = createDefaultProjectWorkspace();
    ws.projectName = 'Phim Ngắn Quán Trà Đêm';

    const customSpec = {
      ...HOST_DEFAULT_SPEC,
      id: 'chu_quan_tra',
      name: 'Chú Chủ Quán Trà',
      heightScale: 1.05,
    };
    const savedChar = upsertCustomCharacter(ws, customSpec, 'Nhân vật chính tập 2', ['Quán trà']);
    ws = savedChar.workspace;
    expect(ws.customCharacters.length).toBe(1);

    const savedEp = saveEpisodeSnapshot(ws, 'Tập 2 Bản Nháp', '## SCENE: cafe_corner\n[chu_quan_tra] Mời khách!');
    ws = savedEp.workspace;
    expect(ws.customEpisodes.length).toBe(1);

    const json = serializeProjectBundle(ws, '## SCENE: cafe_corner');
    const parsed = parseProjectBundle(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.bundle.workspace.projectName).toBe('Phim Ngắn Quán Trà Đêm');
      expect(parsed.bundle.workspace.customCharacters[0]?.spec.id).toBe('chu_quan_tra');
      expect(parsed.bundle.workspace.customEpisodes[0]?.label).toBe('Tập 2 Bản Nháp');
      expect(parsed.bundle.activeScriptMarkdown).toBe('## SCENE: cafe_corner');
    }

    ws = deleteCustomCharacter(ws, savedChar.saved.uid);
    ws = deleteCustomEpisode(ws, savedEp.saved.uid);
    expect(ws.customCharacters.length).toBe(0);
    expect(ws.customEpisodes.length).toBe(0);
  });
});
