import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Armchair,
  Box,
  Car,
  Copy,
  Cpu,
  Download,
  Edit3,
  FolderPlus,
  Grid,
  Heart,
  Layers,
  List,
  PawPrint,
  Plus,
  Search,
  Sparkles,
  Sprout,
  Trash2,
  Trees,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  ANIMATION_STATE_LABELS,
  ASSET_LIBRARY_CATEGORIES,
  createCustomStudioAsset,
  duplicateStudioAsset,
  filterStudioAssets,
  mergeAssetCatalog,
  parseImportedAssetPayload,
  sanitizeSvgMarkup,
  serializeAssetLibraryExport,
  type AssetAnimationState,
  type AssetCollection,
  type AssetFacing,
  type AssetLibraryCategory,
  type StudioAsset,
} from '../studio/assetLibrary';
import { renderAsset3DThumbnailDataUrl } from '../studio/assetThumb3D';
import type { ProjectWorkspaceState } from '../studio/projectRegistry';
import { AiAssetGeneratorModal } from './AiAssetGeneratorModal';
import { Asset3DPreviewCanvas } from './Asset3DPreviewCanvas';

interface AssetLibraryViewProps {
  workspace: ProjectWorkspaceState;
  onUpdateWorkspace: (next: ProjectWorkspaceState) => void;
  onAddAssetToScene: (asset: StudioAsset) => void;
  onNotify: (message: string) => void;
}

const CATEGORY_ICON_MAP: Record<AssetLibraryCategory, typeof Layers> = {
  animals: PawPrint,
  vehicles: Car,
  tools: Wrench,
  equipment: Cpu,
  plants: Sprout,
  props: Box,
  furniture: Armchair,
  environment: Trees,
};

function AssetThumbPreview({ asset }: { asset: StudioAsset }) {
  const thumbUrl = useMemo(() => {
    return renderAsset3DThumbnailDataUrl(asset);
  }, [asset]);

  return (
    <div
      className="w-full h-28 rounded-md border border-[var(--ui-border)] flex items-center justify-center overflow-hidden bg-[var(--ui-surface-2)]"
      style={{
        backgroundImage:
          'repeating-conic-gradient(rgba(148,163,184,0.12) 0% 25%, transparent 0% 50%)',
        backgroundSize: '14px 14px',
      }}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={asset.name}
          loading="lazy"
          className="max-w-[90%] max-h-[90%] object-contain select-none pointer-events-none"
        />
      ) : (
        <span className="text-[11px] text-[var(--ui-text-muted)]">{asset.name}</span>
      )}
    </div>
  );
}

export function AssetLibraryView({
  workspace,
  onUpdateWorkspace,
  onAddAssetToScene,
  onNotify,
}: AssetLibraryViewProps) {
  const allAssets = useMemo(
    () => mergeAssetCatalog(workspace.customAssets),
    [workspace.customAssets]
  );

  const [activeCategory, setActiveCategory] = useState<'all' | AssetLibraryCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [animFilter, setAnimFilter] = useState<'all' | AssetAnimationState>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'builtin' | 'custom' | 'ai'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [collectionFilter, setCollectionFilter] = useState<'all' | string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    allAssets[0]?.assetId ?? ''
  );
  const [previewState, setPreviewState] = useState<AssetAnimationState>('idle');
  const [previewFacing, setPreviewFacing] = useState<AssetFacing>('right');
  const [previewVariantId, setPreviewVariantId] = useState<string | undefined>(undefined);

  // Modals
  const [showAiModal, setShowAiModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState<StudioAsset | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showNewCollection, setShowNewCollection] = useState(false);

  // Import state
  const [importName, setImportName] = useState('');
  const [importCategory, setImportCategory] = useState<AssetLibraryCategory>('props');
  const [importIsSpriteSheet, setImportIsSpriteSheet] = useState(false);
  const [importCols, setImportCols] = useState(4);
  const [importRows, setImportRows] = useState(1);
  const [importFps, setImportFps] = useState(8);
  const [importDataUrl, setImportDataUrl] = useState('');
  const [importSvgCode, setImportSvgCode] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);

  const favoriteSet = useMemo(
    () => new Set(workspace.favoriteAssetIds),
    [workspace.favoriteAssetIds]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allAssets.length };
    for (const c of ASSET_LIBRARY_CATEGORIES) counts[c.id] = 0;
    for (const a of allAssets) counts[a.category] = (counts[a.category] ?? 0) + 1;
    return counts;
  }, [allAssets]);

  const filteredAssets = useMemo(
    () =>
      filterStudioAssets(allAssets, {
        category: activeCategory,
        query: searchQuery,
        style: 'all',
        animationState: animFilter,
        source: sourceFilter,
        onlyFavorites,
        collectionId: collectionFilter,
        favoriteIds: favoriteSet,
      }),
    [
      allAssets,
      activeCategory,
      searchQuery,
      animFilter,
      sourceFilter,
      onlyFavorites,
      collectionFilter,
      favoriteSet,
    ]
  );

  const selectedAsset = useMemo(
    () =>
      filteredAssets.find((a) => a.assetId === selectedAssetId) ??
      allAssets.find((a) => a.assetId === selectedAssetId) ??
      filteredAssets[0] ??
      null,
    [filteredAssets, allAssets, selectedAssetId]
  );

  useEffect(() => {
    if (!selectedAsset) return;
    setPreviewState(selectedAsset.animationList[0] ?? 'idle');
    setPreviewFacing(selectedAsset.facing ?? 'right');
    setPreviewVariantId(selectedAsset.variants[0]?.id);
  }, [selectedAsset?.assetId]);

  const toggleFavorite = (assetId: string) => {
    const exists = favoriteSet.has(assetId);
    const nextFavs = exists
      ? workspace.favoriteAssetIds.filter((id) => id !== assetId)
      : [assetId, ...workspace.favoriteAssetIds];
    onUpdateWorkspace({ ...workspace, favoriteAssetIds: nextFavs });
  };

  const upsertCustomAsset = (asset: StudioAsset) => {
    const exists = workspace.customAssets.some((a) => a.assetId === asset.assetId);
    const nextCustom = exists
      ? workspace.customAssets.map((a) => (a.assetId === asset.assetId ? asset : a))
      : [asset, ...workspace.customAssets];
    onUpdateWorkspace({ ...workspace, customAssets: nextCustom });
    setSelectedAssetId(asset.assetId);
  };

  const handleDeleteAsset = (asset: StudioAsset) => {
    if (asset.source === 'builtin') return;
    onUpdateWorkspace({
      ...workspace,
      customAssets: workspace.customAssets.filter((a) => a.assetId !== asset.assetId),
      favoriteAssetIds: workspace.favoriteAssetIds.filter((id) => id !== asset.assetId),
    });
    onNotify(`Đã xóa tài nguyên "${asset.name}"`);
  };

  const handleDuplicate = (asset: StudioAsset) => {
    const copy = duplicateStudioAsset(asset);
    upsertCustomAsset(copy);
    onNotify(`Đã nhân bản "${asset.name}" vào thư viện cá nhân`);
  };

  const handleToggleCollectionForAsset = (asset: StudioAsset, colId: string) => {
    const has = asset.collections.includes(colId);
    const nextCols = has
      ? asset.collections.filter((c) => c !== colId)
      : [...asset.collections, colId];
    const updated: StudioAsset = {
      ...asset,
      collections: nextCols,
      updatedAt: new Date().toISOString(),
    };
    upsertCustomAsset(updated);
  };

  const handleCreateCollection = () => {
    const name = newCollectionName.trim();
    if (!name) return;
    const col: AssetCollection = {
      id: `col_${Date.now().toString(36)}`,
      name,
      description: 'Bộ sưu tập tài nguyên tự tạo',
      color: '#e07b39',
    };
    onUpdateWorkspace({
      ...workspace,
      assetCollections: [...workspace.assetCollections, col],
    });
    setNewCollectionName('');
    setShowNewCollection(false);
    onNotify(`Đã tạo bộ sưu tập "${name}"`);
  };

  const handleExportAssets = (list: readonly StudioAsset[], filename: string) => {
    const raw = serializeAssetLibraryExport(list, workspace.assetCollections);
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Đã xuất ${list.length} tài nguyên (${filename})`);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    setImportErr(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    if (!importName) setImportName(baseName);

    if (file.name.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = () => {
        setImportJsonText(String(reader.result ?? ''));
        setImportDataUrl('');
        setImportSvgCode('');
      };
      reader.readAsText(file);
      return;
    }

    if (file.name.endsWith('.svg') || file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => {
        const clean = sanitizeSvgMarkup(String(reader.result ?? ''));
        if (!clean) {
          setImportErr('Tệp SVG không hợp lệ.');
          return;
        }
        setImportSvgCode(clean);
        setImportDataUrl('');
        setImportJsonText('');
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setImportDataUrl(String(reader.result ?? ''));
      setImportSvgCode('');
      setImportJsonText('');
    };
    reader.readAsDataURL(file);
  };

  const handleCommitImport = () => {
    setImportErr(null);
    if (importJsonText.trim()) {
      const parsed = parseImportedAssetPayload(importJsonText);
      if (!parsed.ok) {
        setImportErr(parsed.error);
        return;
      }
      const mergedCustom = [...parsed.assets, ...workspace.customAssets];
      const existingColIds = new Set(workspace.assetCollections.map((c) => c.id));
      const nextCols = [
        ...workspace.assetCollections,
        ...parsed.collections.filter((c) => !existingColIds.has(c.id)),
      ];
      onUpdateWorkspace({
        ...workspace,
        customAssets: mergedCustom,
        assetCollections: nextCols,
      });
      if (parsed.assets[0]) setSelectedAssetId(parsed.assets[0].assetId);
      setShowImportModal(false);
      setImportJsonText('');
      onNotify(`Đã nhập ${parsed.assets.length} tài nguyên JSON vào thư viện`);
      return;
    }

    if (!importDataUrl && !importSvgCode) {
      setImportErr('Vui lòng chọn tệp PNG, SVG, WebP hoặc JSON từ máy tính.');
      return;
    }

    const created = createCustomStudioAsset({
      name: importName.trim() || 'Tài nguyên nhập từ máy',
      description: importIsSpriteSheet
        ? `Sprite Sheet ${importCols}x${importRows} (${importFps} fps)`
        : 'Tài nguyên đồ họa nền trong suốt nhập từ máy tính',
      category: importCategory,
      subCategory: 'Nhập từ máy',
      style: '2d_cartoon',
      sourceKind: importSvgCode
        ? 'svg'
        : importIsSpriteSheet
          ? 'spritesheet'
          : 'image',
      sourceDataUrl: importDataUrl || undefined,
      svgCode: importSvgCode || undefined,
      spriteSheet: importIsSpriteSheet
        ? {
            cols: importCols,
            rows: importRows,
            frameCount: importCols * importRows,
            fps: importFps,
          }
        : undefined,
      transparency: true,
      tags: ['import', importCategory],
      animationList: importIsSpriteSheet
        ? ['idle', 'move', 'interact', 'custom']
        : ['idle', 'move', 'jump', 'rotate', 'interact'],
      source: 'custom',
    });

    upsertCustomAsset(created);
    setShowImportModal(false);
    setImportName('');
    setImportDataUrl('');
    setImportSvgCode('');
    onNotify(`Đã nhập "${created.name}" vào thư viện dùng chung`);
  };

  const openCreateNewModal = () => {
    const draft = createCustomStudioAsset({
      name: 'Tài nguyên mới',
      description: 'Tài nguyên tùy chỉnh dùng chung cho toàn dự án.',
      category: activeCategory === 'all' ? 'props' : activeCategory,
      subCategory: 'Tùy chỉnh',
      style: '2d_cartoon',
      shapeKind: activeCategory === 'animals' ? 'animal_dog' : activeCategory === 'vehicles' ? 'vehicle_car' : 'prop_gift',
      tags: ['tùy chỉnh'],
      animationList: ['idle', 'move', 'interact'],
      source: 'custom',
    });
    setIsCreatingNew(true);
    setEditingAsset(draft);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      {/* Column 1: 8 Standardized Categories + Project Graphic Style + Collections */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--ui-border)] bg-[var(--ui-surface)] flex flex-col justify-between overflow-y-auto">
        <div className="p-3 space-y-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                activeCategory === 'all'
                  ? 'bg-[var(--ui-accent-bg)] text-[var(--ui-highlight)] border border-[var(--ui-accent-border)] font-semibold'
                  : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Layers className="w-4 h-4 shrink-0" />
                <span className="truncate">Tất cả 8 nhóm tài nguyên</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--ui-text-muted)] tabular-nums">
                {categoryCounts.all}
              </span>
            </button>

            {ASSET_LIBRARY_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICON_MAP[cat.id];
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--ui-accent-bg)] text-[var(--ui-highlight)] border border-[var(--ui-accent-border)] font-semibold'
                      : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-2)] hover:text-[var(--ui-text)] border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{cat.labelVi}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ui-text-muted)] tabular-nums">
                    {categoryCounts[cat.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Collections */}
          <div className="pt-3 border-t border-[var(--ui-border)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--ui-text)]">
                Bộ sưu tập (Collections)
              </span>
              <button
                type="button"
                onClick={() => setShowNewCollection((v) => !v)}
                aria-label="Tạo bộ sưu tập mới"
                className="p-1 rounded text-[var(--ui-text-muted)] hover:text-[var(--ui-highlight)] hover:bg-[var(--ui-surface-2)]"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>

            {showNewCollection && (
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Tên bộ sưu tập..."
                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                />
                <button
                  type="button"
                  onClick={handleCreateCollection}
                  className="px-2 py-1 text-xs font-semibold rounded bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]"
                >
                  Lưu
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCollectionFilter('all')}
              className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors ${
                collectionFilter === 'all'
                  ? 'bg-[var(--ui-surface-2)] text-[var(--ui-highlight)] font-medium'
                  : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-2)]'
              }`}
            >
              Tất cả bộ sưu tập
            </button>
            {workspace.assetCollections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setCollectionFilter(col.id)}
                className={`w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded text-xs transition-colors ${
                  collectionFilter === col.id
                    ? 'bg-[var(--ui-surface-2)] text-[var(--ui-highlight)] font-medium'
                    : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-2)]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: col.color }}
                />
                <span className="truncate">{col.name}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Column 2: Search, Multi-Filter Bar, Actions & Grid/List Browser */}
      <section className="flex-1 min-w-0 flex flex-col bg-[var(--ui-bg)]">
        {/* Action & Search Toolbar */}
        <div className="px-5 py-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--ui-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm động vật, phương tiện, dụng cụ, cây cỏ, nội thất, thẻ..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)] placeholder:text-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
              />
            </div>

            <button
              type="button"
              onClick={openCreateNewModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text)] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
              Tạo mới
            </button>
            <button
              type="button"
              onClick={() => {
                setImportErr(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text)] whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Nhập PNG/SVG/JSON
            </button>
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] text-[var(--ui-accent-fg)] whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Tạo bằng AI
            </button>
            <button
              type="button"
              onClick={() =>
                handleExportAssets(
                  filteredAssets,
                  `thu-vien-tai-nguyen-${activeCategory}.json`
                )
              }
              title="Xuất danh sách hiện tại ra JSON"
              className="p-1.5 rounded-md bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Filter Chips Row */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Lọc trạng thái hoạt ảnh"
              value={animFilter}
              onChange={(e) => setAnimFilter(e.target.value as 'all' | AssetAnimationState)}
              className="px-2 py-1 text-xs rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]"
            >
              <option value="all">Mọi hoạt ảnh</option>
              {(Object.keys(ANIMATION_STATE_LABELS) as AssetAnimationState[]).map((k) => (
                <option key={k} value={k}>
                  {ANIMATION_STATE_LABELS[k]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc nguồn tài nguyên"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | 'builtin' | 'custom' | 'ai')
              }
              className="px-2 py-1 text-xs rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]"
            >
              <option value="all">Tất cả nguồn</option>
              <option value="builtin">Có sẵn ({allAssets.filter((a) => a.source === 'builtin').length})</option>
              <option value="custom">Tự tạo / Nhập ({allAssets.filter((a) => a.source === 'custom').length})</option>
              <option value="ai">Tạo bằng AI ({allAssets.filter((a) => a.source === 'ai').length})</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs transition-colors ${
                onlyFavorites
                  ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                  : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
              }`}
            >
              <Heart className="w-3 h-3" fill={onlyFavorites ? 'currentColor' : 'none'} />
              Yêu thích ({workspace.favoriteAssetIds.length})
            </button>

            <div className="ml-auto flex items-center gap-2">
              <span className="text-[11px] text-[var(--ui-text-muted)] tabular-nums">
                {filteredAssets.length} tài nguyên
              </span>
              <div className="flex rounded-md border border-[var(--ui-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Xem dạng lưới"
                  className={`p-1.5 ${
                    viewMode === 'grid'
                      ? 'bg-[var(--ui-accent-bg)] text-[var(--ui-highlight)]'
                      : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-muted)]'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="Xem dạng danh sách"
                  className={`p-1.5 ${
                    viewMode === 'list'
                      ? 'bg-[var(--ui-accent-bg)] text-[var(--ui-highlight)]'
                      : 'bg-[var(--ui-surface-2)] text-[var(--ui-text-muted)]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Asset Cards Grid / List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {filteredAssets.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 text-xs text-[var(--ui-text-muted)] space-y-2.5">
              <p>Không tìm thấy tài nguyên nào khớp bộ lọc hiện tại.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setAnimFilter('all');
                  setSourceFilter('all');
                  setOnlyFavorites(false);
                  setCollectionFilter('all');
                  setActiveCategory('all');
                }}
                className="px-3 py-1.5 rounded-md bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-accent)]"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredAssets.map((asset) => {
                const isSelected = selectedAsset?.assetId === asset.assetId;
                const isFav = favoriteSet.has(asset.assetId);
                return (
                  <div
                    key={asset.assetId}
                    onClick={() => setSelectedAssetId(asset.assetId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAssetId(asset.assetId);
                      }
                    }}
                    className={`p-3 rounded-lg border transition-colors cursor-pointer flex flex-col gap-2.5 ${
                      isSelected
                        ? 'bg-[var(--ui-surface)] border-[var(--ui-accent)] ring-1 ring-[var(--ui-accent-border)]'
                        : 'bg-[var(--ui-surface)] border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'
                    }`}
                  >
                    <AssetThumbPreview asset={asset} />
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ui-text)] truncate">
                            {asset.name}
                          </div>
                          <div className="text-[11px] text-[var(--ui-text-muted)] truncate">
                            {asset.subCategory} · {asset.animationList.length} hoạt ảnh
                            {asset.source === 'ai' ? ' · AI' : asset.source === 'custom' ? ' · Cá nhân' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(asset.assetId);
                          }}
                          aria-label={isFav ? 'Bỏ yêu thích' : 'Thêm yêu thích'}
                          className={`p-1 rounded shrink-0 ${
                            isFav
                              ? 'text-[var(--ui-danger)]'
                              : 'text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ui-border)]">
                      <span className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate">
                        {asset.assetId}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddAssetToScene(asset);
                          onNotify(`Đã thêm mô hình 3D "${asset.name}" vào Cảnh sân khấu`);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[var(--ui-highlight-bg)] hover:bg-[var(--ui-accent)] text-[var(--ui-highlight)] hover:text-[var(--ui-accent-fg)] border border-[var(--ui-highlight-border)] transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        Thêm 3D
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredAssets.map((asset) => {
                const isSelected = selectedAsset?.assetId === asset.assetId;
                const isFav = favoriteSet.has(asset.assetId);
                return (
                  <div
                    key={asset.assetId}
                    onClick={() => setSelectedAssetId(asset.assetId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedAssetId(asset.assetId);
                      }
                    }}
                    className={`px-3 py-2 rounded-lg border flex items-center gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[var(--ui-surface)] border-[var(--ui-accent)]'
                        : 'bg-[var(--ui-surface)] border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'
                    }`}
                  >
                    <div className="w-12 h-10 shrink-0 rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] flex items-center justify-center overflow-hidden">
                      <img
                        src={renderAsset3DThumbnailDataUrl(asset)}
                        alt={asset.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[var(--ui-text)] truncate">
                        {asset.name}
                      </div>
                      <div className="text-[11px] text-[var(--ui-text-muted)] truncate">
                        {asset.subCategory} · {asset.tags.slice(0, 4).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(asset.assetId);
                      }}
                      className={isFav ? 'text-[var(--ui-danger)]' : 'text-[var(--ui-text-muted)]'}
                    >
                      <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddAssetToScene(asset);
                        onNotify(`Đã thêm "${asset.name}" vào Cảnh`);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] whitespace-nowrap"
                    >
                      + Thêm vào Cảnh
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Column 3: Live Animated Preview & Full Metadata Inspector */}
      <aside className="w-full lg:w-[350px] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--ui-border)] bg-[var(--ui-surface)] overflow-y-auto">
        {selectedAsset ? (
          <div className="p-4 space-y-4 text-xs">
            <div>
              <div className="text-[11px] font-mono text-[var(--ui-highlight)]">
                {selectedAsset.category} · {selectedAsset.subCategory}
              </div>
              <h3 className="font-display text-base font-semibold text-[var(--ui-text)]">
                {selectedAsset.name}
              </h3>
              <p className="text-[11px] text-[var(--ui-text-secondary)] mt-0.5 leading-relaxed">
                {selectedAsset.description}
              </p>
            </div>

            {/* Live Interactive 3D Turntable Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--ui-text-secondary)]">
                  Mô hình 3D (kéo xoay 360°)
                </span>
              </div>

              <Asset3DPreviewCanvas
                asset={selectedAsset}
                animationState={previewState}
                facing={previewFacing}
                variantId={previewVariantId}
                className="w-full h-48"
              />
            </div>

            {/* Interactive Animation State & Facing Tester */}
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[var(--ui-text-secondary)]">
                Chạy thử trạng thái hoạt ảnh
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedAsset.animationList.map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => setPreviewState(anim)}
                    className={`px-2 py-1 rounded border text-[11px] ${
                      previewState === anim
                        ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)] font-semibold'
                        : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                    }`}
                  >
                    {anim}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['left', 'Trái'],
                    ['right', 'Phải'],
                    ['front', 'Trước'],
                    ['back', 'Sau'],
                  ] as const
                ).map(([dir, lbl]) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setPreviewFacing(dir)}
                    className={`py-1 rounded border text-[11px] ${
                      previewFacing === dir
                        ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-medium'
                        : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Variants */}
            {selectedAsset.variants.length > 1 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[var(--ui-text-secondary)]">
                  Biến thể màu / phiên bản
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedAsset.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPreviewVariantId(v.id)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] ${
                        previewVariantId === v.id
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-xs border border-black/30"
                        style={{ backgroundColor: v.primaryColor }}
                      />
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Actions */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onAddAssetToScene(selectedAsset);
                  onNotify(`Đã thêm mô hình 3D "${selectedAsset.name}" vào Cảnh sân khấu`);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)]"
              >
                <Plus className="w-4 h-4" />
                Thêm 3D vào Cảnh hiện tại
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingNew(false);
                    setEditingAsset({ ...selectedAsset });
                  }}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                >
                  <Edit3 className="w-3 h-3" />
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(selectedAsset)}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                >
                  <Copy className="w-3 h-3" />
                  Nhân bản
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleExportAssets([selectedAsset], `${selectedAsset.assetId}.asset.json`)
                  }
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                >
                  <Download className="w-3 h-3" />
                  Xuất
                </button>
              </div>

              {selectedAsset.source !== 'builtin' && (
                <button
                  type="button"
                  onClick={() => handleDeleteAsset(selectedAsset)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa tài nguyên cá nhân
                </button>
              )}
            </div>

            {/* Metadata Box */}
            <div className="p-3 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] space-y-1.5 text-[11px] tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ui-text-muted)]">Mã ID</span>
                <span className="font-mono text-[var(--ui-text)] truncate">{selectedAsset.assetId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ui-text-muted)]">Kích thước chuẩn</span>
                <span className="font-mono text-[var(--ui-text)]">
                  {selectedAsset.defaultWidth} × {selectedAsset.defaultHeight}px
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ui-text-muted)]">Điểm neo (Anchor)</span>
                <span className="font-mono text-[var(--ui-text)]">
                  ({selectedAsset.anchorPoint.x}, {selectedAsset.anchorPoint.y})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--ui-text-muted)]">Nền trong suốt</span>
                <span className="text-[var(--ui-success)] font-medium">
                  {selectedAsset.transparency ? 'Hỗ trợ Alpha' : 'Nền đặc'}
                </span>
              </div>
              {Object.entries(selectedAsset.extraMeta).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <span className="text-[var(--ui-text-muted)]">{k}</span>
                  <span className="text-[var(--ui-text-secondary)] text-right">{v}</span>
                </div>
              ))}
            </div>

            {/* Assign Collections */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--ui-text-secondary)]">
                Gán vào bộ sưu tập
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workspace.assetCollections.map((col) => {
                  const assigned = selectedAsset.collections.includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => handleToggleCollectionForAsset(selectedAsset, col.id)}
                      className={`px-2 py-1 rounded border text-[11px] ${
                        assigned
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-medium'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {assigned ? '✓ ' : '+ '}
                      {col.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 text-xs text-[var(--ui-text-muted)]">
            Chọn một tài nguyên để xem trước hoạt ảnh và cấu hình.
          </div>
        )}
      </aside>

      {/* AI Asset Generator Modal */}
      {showAiModal && (
        <AiAssetGeneratorModal
          defaultCategory={activeCategory === 'all' ? 'animals' : activeCategory}
          onConfirmSave={(asset) => {
            upsertCustomAsset(asset);
            onNotify(`Đã lưu tài nguyên AI "${asset.name}" vào thư viện dùng chung`);
          }}
          onClose={() => setShowAiModal(false)}
        />
      )}

      {/* Import PNG / SVG / SpriteSheet / JSON Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[var(--ui-surface)] border border-[var(--ui-border-strong)] rounded-xl p-5 space-y-4 text-xs ui-panel-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[var(--ui-text)]">
                Nhập tài nguyên từ máy (PNG / SVG / Sprite Sheet / JSON)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="file"
                accept=".png,.svg,.webp,.jpg,.jpeg,.json"
                onChange={handleFileUpload}
                className="w-full text-xs text-[var(--ui-text-secondary)] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-[var(--ui-accent)] file:text-[var(--ui-accent-fg)] file:font-semibold"
              />

              {(importDataUrl || importSvgCode) && (
                <div
                  className="h-32 rounded-md border border-[var(--ui-border)] flex items-center justify-center overflow-hidden"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(rgba(148,163,184,0.18) 0% 25%, transparent 0% 50%)',
                    backgroundSize: '14px 14px',
                  }}
                >
                  <img
                    src={
                      importDataUrl ||
                      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(importSvgCode)}`
                    }
                    alt="Preview"
                    className="max-h-28 max-w-[90%] object-contain"
                  />
                </div>
              )}

              {!importJsonText && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">
                        Tên tài nguyên
                      </label>
                      <input
                        type="text"
                        value={importName}
                        onChange={(e) => setImportName(e.target.value)}
                        placeholder="Ví dụ: Chó Shiba PNG"
                        className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">
                        Nhóm danh mục
                      </label>
                      <select
                        value={importCategory}
                        onChange={(e) =>
                          setImportCategory(e.target.value as AssetLibraryCategory)
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                      >
                        {ASSET_LIBRARY_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.labelVi}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-[var(--ui-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importIsSpriteSheet}
                      onChange={(e) => setImportIsSpriteSheet(e.target.checked)}
                    />
                    Là ảnh Sprite Sheet hoạt ảnh
                  </label>

                  {importIsSpriteSheet && (
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)]">
                      <div>
                        <label className="text-[10px] text-[var(--ui-text-muted)] block">Số cột</label>
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={importCols}
                          onChange={(e) => setImportCols(Math.max(1, Number(e.target.value)))}
                          className="w-full px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[var(--ui-text-muted)] block">Số hàng</label>
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={importRows}
                          onChange={(e) => setImportRows(Math.max(1, Number(e.target.value)))}
                          className="w-full px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[var(--ui-text-muted)] block">Tốc độ FPS</label>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={importFps}
                          onChange={(e) => setImportFps(Math.max(1, Number(e.target.value)))}
                          className="w-full px-2 py-1 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {importErr && <p className="text-[var(--ui-danger)]">{importErr}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--ui-border)]">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-3 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleCommitImport}
                className="px-4 py-1.5 rounded font-semibold bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]"
              >
                Lưu vào thư viện
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Asset Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[var(--ui-surface)] border border-[var(--ui-border-strong)] rounded-xl p-5 space-y-4 text-xs ui-panel-shadow max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[var(--ui-text)]">
                {isCreatingNew ? 'Tạo tài nguyên mới' : `Chỉnh sửa: ${editingAsset.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="p-1 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Tên tài nguyên</label>
                  <input
                    type="text"
                    value={editingAsset.name}
                    onChange={(e) => setEditingAsset({ ...editingAsset, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Nhóm danh mục</label>
                  <select
                    value={editingAsset.category}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        category: e.target.value as AssetLibraryCategory,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                  >
                    {ASSET_LIBRARY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.labelVi}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={2}
                  value={editingAsset.description}
                  onChange={(e) =>
                    setEditingAsset({ ...editingAsset, description: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Màu chính</label>
                  <input
                    type="color"
                    value={editingAsset.primaryColor}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        primaryColor: e.target.value,
                        variants: editingAsset.variants.map((v, i) =>
                          i === 0 ? { ...v, primaryColor: e.target.value } : v
                        ),
                      })
                    }
                    className="w-full h-8 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Màu phụ</label>
                  <input
                    type="color"
                    value={editingAsset.secondaryColor}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        secondaryColor: e.target.value,
                        variants: editingAsset.variants.map((v, i) =>
                          i === 0 ? { ...v, secondaryColor: e.target.value } : v
                        ),
                      })
                    }
                    className="w-full h-8 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">Màu nhấn</label>
                  <input
                    type="color"
                    value={editingAsset.accentColor}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        accentColor: e.target.value,
                        variants: editingAsset.variants.map((v, i) =>
                          i === 0 ? { ...v, accentColor: e.target.value } : v
                        ),
                      })
                    }
                    className="w-full h-8 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">
                  Thẻ tags (cách nhau dấu phẩy)
                </label>
                <input
                  type="text"
                  value={editingAsset.tags.join(', ')}
                  onChange={(e) =>
                    setEditingAsset({
                      ...editingAsset,
                      tags: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--ui-border)]">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="px-3 py-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const saved: StudioAsset = {
                    ...editingAsset,
                    source: editingAsset.source === 'ai' ? 'ai' : 'custom',
                    updatedAt: new Date().toISOString(),
                  };
                  upsertCustomAsset(saved);
                  setEditingAsset(null);
                  onNotify(`Đã lưu tài nguyên "${saved.name}"`);
                }}
                className="px-4 py-1.5 rounded font-semibold bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
