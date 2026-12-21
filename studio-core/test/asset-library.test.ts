import { describe, expect, it } from 'vitest';
import {
  ASSET_LIBRARY_CATEGORIES,
  BUILTIN_STUDIO_ASSETS,
  createCustomStudioAsset,
  createPlacedSceneAsset,
  duplicateStudioAsset,
  filterStudioAssets,
  interpolateAssetTransform,
  mergeAssetCatalog,
  parseImportedAssetPayload,
  sanitizeSvgMarkup,
  serializeAssetLibraryExport,
  upsertAssetKeyframe,
} from '../../src/studio/assetLibrary';
import { ProjectWorkspaceStateSchema } from '../../src/studio/projectRegistry';

describe('Shared Asset Library System (8 Categories, Keyframes, Import/Export)', () => {
  it('populates all 8 required asset categories and 3 themed packs (War, Prehistoric, Ocean) with rich metadata', () => {
    expect(ASSET_LIBRARY_CATEGORIES).toHaveLength(8);
    expect(BUILTIN_STUDIO_ASSETS.length).toBeGreaterThanOrEqual(194);

    for (const colId of ['col_war_battlefield', 'col_prehistoric_dino', 'col_ocean_island']) {
      const themed = BUILTIN_STUDIO_ASSETS.filter((a) => a.collections.includes(colId));
      expect(themed.length, `collection ${colId} should have 12 themed 3D assets`).toBe(12);
    }

    for (const colId of [
      'col_food_cuisine',
      'col_sports_music',
      'col_fantasy_myth',
      'col_medical_school',
      'col_nature_weather',
    ]) {
      const themed = BUILTIN_STUDIO_ASSETS.filter((a) => a.collections.includes(colId));
      expect(themed.length, `new themed collection ${colId} should have >= 8 3D assets`).toBeGreaterThanOrEqual(8);
    }

    for (const cat of ASSET_LIBRARY_CATEGORIES) {
      const items = BUILTIN_STUDIO_ASSETS.filter((a) => a.category === cat.id);
      expect(items.length).toBeGreaterThanOrEqual(8);
      for (const item of items) {
        expect(item.transparency).toBe(true);
        expect(item.animationList.length).toBeGreaterThanOrEqual(1);
        expect(item.variants.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('filters assets accurately by category, keyword, animation state, style, favorites, and collection', () => {
    const customPixel = createCustomStudioAsset({
      name: 'Xe Đạp Pixel Đỏ',
      category: 'vehicles',
      style: 'pixel_art',
      tags: ['pixel', 'xe đạp'],
      animationList: ['idle', 'move'],
      collections: ['col_city_street'],
    });
    const merged = mergeAssetCatalog([customPixel]);
    const favs = new Set<string>([customPixel.assetId, 'animal_corgi_dog']);

    const byPixel = filterStudioAssets(merged, {
      category: 'vehicles',
      query: 'pixel',
      style: 'pixel_art',
      animationState: 'move',
      source: 'custom',
      onlyFavorites: true,
      collectionId: 'col_city_street',
      favoriteIds: favs,
    });
    expect(byPixel).toHaveLength(1);
    expect(byPixel[0]?.assetId).toBe(customPixel.assetId);

    const byVietnameseSearch = filterStudioAssets(merged, {
      category: 'all',
      query: 'cứu thương',
      style: 'all',
      animationState: 'all',
      source: 'all',
      onlyFavorites: false,
      collectionId: 'all',
      favoriteIds: favs,
    });
    expect(byVietnameseSearch.some((a) => a.assetId === 'vehicle_ambulance')).toBe(true);
  });

  it('duplicates assets into editable custom assets without mutating the source', () => {
    const src = BUILTIN_STUDIO_ASSETS[0]!;
    const copy = duplicateStudioAsset(src);
    expect(copy.assetId).not.toBe(src.assetId);
    expect(copy.source).toBe('custom');
    expect(copy.name).toContain('Bản sao');
    expect(src.source).toBe('builtin');
  });

  it('interpolates transform keyframes smoothly and respects frame appearance window', () => {
    const dog = BUILTIN_STUDIO_ASSETS.find((a) => a.assetId === 'animal_corgi_dog')!;
    let placed = createPlacedSceneAsset(dog, 'ep-test', 120, 12);
    placed = { ...placed, startFrame: 10, endFrame: 100, x: 20, y: 70, scale: 1, rotation: 0, opacity: 1 };

    // Before startFrame -> invisible
    expect(interpolateAssetTransform(placed, 5).visibleAtFrame).toBe(false);
    // After endFrame -> invisible
    expect(interpolateAssetTransform(placed, 105).visibleAtFrame).toBe(false);

    // Add keyframes at frame 10 and frame 50
    placed = upsertAssetKeyframe(placed, 10);
    placed = { ...placed, x: 80, y: 50, scale: 1.5, rotation: 20, opacity: 0.5 };
    placed = {
      ...placed,
      keyframes: [
        ...placed.keyframes,
        { frame: 50, x: 80, y: 50, scale: 1.5, rotation: 20, opacity: 0.5 },
      ],
    };

    const mid = interpolateAssetTransform(placed, 30);
    expect(mid.visibleAtFrame).toBe(true);
    expect(mid.x).toBeCloseTo(50, 1);
    expect(mid.y).toBeCloseTo(60, 1);
    expect(mid.scale).toBeCloseTo(1.25, 2);
    expect(mid.rotation).toBeCloseTo(10, 1);
    expect(mid.opacity).toBeCloseTo(0.75, 2);
  });

  it('sanitizes untrusted SVG markup by stripping script tags and inline event handlers', () => {
    const dirty =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)"><script>evil()</script><circle cx="50" cy="50" r="30" onclick="hack()" fill="#f97316"/></svg>';
    const clean = sanitizeSvgMarkup(dirty);
    expect(clean).toContain('<circle');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload');
    expect(clean).not.toContain('onclick');
  });

  it('round-trips single and bundle JSON export/import cleanly', () => {
    const item = createCustomStudioAsset({
      name: 'Bình Trà Tùy Chỉnh',
      category: 'props',
      style: 'vector_2d',
    });
    const raw = serializeAssetLibraryExport([item], [
      { id: 'col_test', name: 'Test Col', description: '', color: '#22c55e' },
    ]);
    const parsed = parseImportedAssetPayload(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.assets).toHaveLength(1);
      expect(parsed.assets[0]?.name).toBe('Bình Trà Tùy Chỉnh');
      expect(parsed.collections).toHaveLength(1);
    }
  });

  it('loads legacy ProjectWorkspaceState JSON without new fields (100% backwards-compatible)', () => {
    const legacy = {
      version: 1,
      projectName: 'Old Project',
      projectNotes: 'Notes',
      updatedAt: '2026-01-01T00:00:00.000Z',
      customCharacters: [],
      customEpisodes: [],
      pinnedUids: [],
      assetNotes: {},
    };
    const res = ProjectWorkspaceStateSchema.safeParse(legacy);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.projectGraphicStyle).toBe('2d_cartoon');
      expect(res.data.customAssets).toEqual([]);
      expect(res.data.sceneAssets).toEqual([]);
      expect(res.data.assetCollections.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('builds grounded multi-part 3D models for all 82 built-in assets and animates + disposes cleanly', async () => {
    const THREE = await import('three');
    const { buildAssetMesh3D, animateAssetMesh3D } = await import('../../src/studio/assetMesh3D');

    for (const asset of BUILTIN_STUDIO_ASSETS) {
      const built = buildAssetMesh3D(asset, { instanceId: `test_${asset.assetId}` });
      let meshCount = 0;
      let taggedCount = 0;
      built.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount += 1;
          if (obj.userData.placedInstanceId === `test_${asset.assetId}`) {
            taggedCount += 1;
          }
        }
      });
      // Every bespoke 3D asset has rich multi-part geometry + contact shadow + selection ring
      expect(meshCount, `${asset.assetId} (${asset.shapeKind}) should have >= 6 detailed meshes`).toBeGreaterThanOrEqual(6);
      expect(taggedCount).toBe(meshCount);
      expect(built.seatHeight).toBeGreaterThan(0);
      expect(built.interactHeight).toBeGreaterThan(0);

      for (const state of asset.animationList) {
        expect(() => animateAssetMesh3D(built, state, 18, 24, 1)).not.toThrow();
      }
      expect(() => built.dispose()).not.toThrow();
    }
  });

  it('interpolates 3D worldX, worldY, worldZ, and rotationY keyframes smoothly', () => {
    const chair = BUILTIN_STUDIO_ASSETS.find((a) => a.shapeKind === 'furn_chair')!;
    let placed = createPlacedSceneAsset(chair, 'ep-3d', 120, 10);
    placed = {
      ...placed,
      worldX: -1.0,
      worldY: 0,
      worldZ: 0.2,
      rotationY: 0,
      characterInteraction: 'sit_on',
    };
    placed = upsertAssetKeyframe(placed, 0);
    placed = {
      ...placed,
      keyframes: [
        ...placed.keyframes,
        {
          frame: 40,
          x: 70,
          y: 62,
          scale: 1.4,
          rotation: 0,
          opacity: 1,
          worldX: 1.0,
          worldY: 0.4,
          worldZ: 1.0,
          rotationY: 90,
        },
      ],
    };

    const mid = interpolateAssetTransform(placed, 20);
    expect(mid.worldX).toBeCloseTo(0, 2);
    expect(mid.worldY).toBeCloseTo(0.2, 2);
    expect(mid.worldZ).toBeCloseTo(0.6, 2);
    expect(mid.rotationY).toBeCloseTo(45, 1);
    expect(mid.scale).toBeCloseTo(1.2, 2);
  });
});
