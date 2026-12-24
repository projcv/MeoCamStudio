import { useMemo, useState } from 'react';
import {
  Box,
  Check,
  Clapperboard,
  Copy,
  FolderKanban,
  Layers,
  MapPin,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CharacterActionMode,
  CharacterWorkshopSpec,
} from '../../studio-core/src/character';
import type { InteractivePropMeta } from '../../studio-core/src/packs/storytelling/propCatalog';
import type { ActionType } from '../../studio-core/src/tokens/tokens';
import type { TimeOfDayV3 } from '../../studio-core/src/scene/SceneSpec';
import type { SceneInteractionDemoId } from './SceneStudioDrawer';
import {
  filterProjectCatalog,
  type ProjectAssetCategory,
  type ProjectAssetRecord,
  type ProjectWorkspaceState,
} from '../studio/projectRegistry';
import { BUILTIN_STUDIO_ASSETS, type StudioAsset } from '../studio/assetLibrary';
import { AssetLibraryView } from './AssetLibraryView';

interface ProjectManagerDrawerProps {
  workspace: ProjectWorkspaceState;
  catalog: readonly ProjectAssetRecord[];
  activeCharacterSpec: CharacterWorkshopSpec;
  onUpdateWorkspace: (next: ProjectWorkspaceState) => void;
  onSaveCurrentCharacterToProject: () => void;
  onDuplicateCharacter: (spec: CharacterWorkshopSpec) => void;
  onDeleteCustomCharacter: (uid: string) => void;
  onOpenCharacterInWorkshop: (spec: CharacterWorkshopSpec, actionMode?: CharacterActionMode) => void;
  onOpenSceneInStudio: (sceneId: string, timeOfDay?: TimeOfDayV3) => void;
  onTestPropInSceneStudio: (prop: InteractivePropMeta) => void;
  onRunChoreographyInSceneStudio: (choreoId: SceneInteractionDemoId) => void;
  onApplyStageAction: (action: ActionType) => void;
  onPreviewSfx: (sfxId: string) => void;
  onInsertSnippetIntoScript: (snippet: string) => void;
  onAddAssetToScene: (asset: StudioAsset) => void;
  onClose: () => void;
}

const CATEGORY_ITEMS: readonly {
  id: 'all' | Exclude<ProjectAssetCategory, 'episode'>;
  label: string;
  icon: typeof Layers;
}[] = [
  { id: 'all', label: 'Tất cả thành phần', icon: FolderKanban },
  { id: 'character', label: 'Nhân vật 3D', icon: Users },
  { id: 'scene', label: 'Bối cảnh 3D', icon: MapPin },
  { id: 'prop', label: 'Đạo cụ tay & Nội thất', icon: Box },
  { id: 'action', label: 'Hành động & Tương tác', icon: Clapperboard },
  { id: 'audio', label: 'Âm thanh & Giọng', icon: Volume2 },
];

export function ProjectManagerDrawer({
  workspace,
  catalog,
  activeCharacterSpec,
  onUpdateWorkspace,
  onSaveCurrentCharacterToProject,
  onDuplicateCharacter,
  onDeleteCustomCharacter,
  onOpenCharacterInWorkshop,
  onOpenSceneInStudio,
  onTestPropInSceneStudio,
  onRunChoreographyInSceneStudio,
  onApplyStageAction,
  onPreviewSfx,
  onInsertSnippetIntoScript,
  onAddAssetToScene,
  onClose,
}: ProjectManagerDrawerProps) {
  const [hubMode, setHubMode] = useState<'library' | 'studio'>('library');
  const [activeCategory, setActiveCategory] = useState<
    'all' | Exclude<ProjectAssetCategory, 'episode'>
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'custom' | 'builtin'>('all');
  const [selectedUid, setSelectedUid] = useState<string>(catalog[0]?.uid ?? '');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Exclude episode history records — pure 3D render resource library
  const resourceCatalog = useMemo(
    () => catalog.filter((item) => item.category !== 'episode'),
    [catalog]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: resourceCatalog.length,
      character: 0,
      scene: 0,
      prop: 0,
      action: 0,
      audio: 0,
    };
    for (const item of resourceCatalog) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [resourceCatalog]);

  const filteredItems = useMemo(() => {
    return filterProjectCatalog(resourceCatalog, {
      category: activeCategory,
      query: searchQuery,
      sourceFilter,
    });
  }, [resourceCatalog, activeCategory, searchQuery, sourceFilter]);

  const selectedRecord = useMemo(() => {
    return (
      filteredItems.find((r) => r.uid === selectedUid) ??
      resourceCatalog.find((r) => r.uid === selectedUid) ??
      filteredItems[0] ??
      null
    );
  }, [filteredItems, resourceCatalog, selectedUid]);

  const notify = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleCopySnippet = (rec: ProjectAssetRecord) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(rec.scriptSnippet);
    }
    setCopiedUid(rec.uid);
    notify(`Đã sao chép lệnh ${rec.id}`);
    window.setTimeout(() => setCopiedUid((c) => (c === rec.uid ? null : c)), 1800);
  };

  const handlePrimaryAction = (rec: ProjectAssetRecord) => {
    if (rec.category === 'character' && rec.characterSpec) {
      onOpenCharacterInWorkshop(rec.characterSpec);
      return;
    }
    if (rec.category === 'scene' && rec.sceneId) {
      onOpenSceneInStudio(rec.sceneId);
      return;
    }
    if (rec.category === 'prop' && rec.propMeta) {
      onTestPropInSceneStudio(rec.propMeta);
      return;
    }
    if (rec.category === 'action') {
      if (rec.choreographyId) {
        onRunChoreographyInSceneStudio(rec.choreographyId);
        return;
      }
      if (rec.workshopActionId) {
        onOpenCharacterInWorkshop(activeCharacterSpec, rec.workshopActionId);
        return;
      }
      if (rec.stageActionId) {
        onApplyStageAction(rec.stageActionId);
        return;
      }
      onInsertSnippetIntoScript(rec.scriptSnippet);
      notify(`Đã chèn lệnh ${rec.id} vào kịch bản`);
      return;
    }
    if (rec.category === 'audio') {
      if (rec.audioKind === 'sfx') {
        onPreviewSfx(rec.id);
        notify(`Đang phát thử SFX: ${rec.id}`);
      } else {
        onInsertSnippetIntoScript(rec.scriptSnippet);
        notify(`Đã chèn ${rec.id} vào kịch bản`);
      }
    }
  };

  const getPrimaryActionLabel = (rec: ProjectAssetRecord): string => {
    if (rec.category === 'character') return 'Mở Xưởng 3D';
    if (rec.category === 'scene') return 'Mở Bối cảnh';
    if (rec.category === 'prop') return 'Thử trong cảnh 3D';
    if (rec.category === 'action') {
      if (rec.choreographyId) return 'Chạy chuỗi 3D';
      if (rec.workshopActionId) return 'Thử Xưởng 3D';
      if (rec.stageActionId) return 'Thử trên Sân khấu';
      return 'Chèn lệnh DSL';
    }
    if (rec.category === 'audio') {
      return rec.audioKind === 'sfx' ? 'Nghe thử SFX' : 'Chèn vào kịch bản';
    }
    return 'Chèn vào kịch bản';
  };

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[var(--ui-bg)] border-t border-[var(--ui-border)] flex flex-col">
      {/* Clean Resource Library Header (No Project Name/History/Notes Clutter) */}
      <div className="px-6 py-3.5 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="min-w-0 flex items-center gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[var(--ui-text)]">
              Thư viện Tài nguyên 3D
            </h2>
            <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 tabular-nums">
              {BUILTIN_STUDIO_ASSETS.length + workspace.customAssets.length} vật thể 3D ·{' '}
              {categoryCounts.character} nhân vật · {categoryCounts.scene} bối cảnh 3D ·{' '}
              {categoryCounts.prop} đạo cụ tương tác
            </p>
          </div>

          {/* Hub Mode Switcher (82 Shared 3D Objects <-> Characters, Scenes & Actions) */}
          <div className="inline-flex rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-2)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setHubMode('library')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                hubMode === 'library'
                  ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
              }`}
            >
              Vật thể 3D ({BUILTIN_STUDIO_ASSETS.length + workspace.customAssets.length})
            </button>
            <button
              type="button"
              onClick={() => setHubMode('studio')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                hubMode === 'studio'
                  ? 'bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
              }`}
            >
              Nhân vật, Bối cảnh & Tương tác
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {feedbackMsg && (
            <span className="text-xs text-[var(--ui-success)] font-medium px-2 whitespace-nowrap">
              {feedbackMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onSaveCurrentCharacterToProject();
              notify(`Đã thêm nhân vật "${activeCharacterSpec.name}" vào thư viện`);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--ui-highlight)]" />
            Thêm nhân vật đang tạo
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Thư viện Tài nguyên"
            className="p-2 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      {hubMode === 'library' ? (
        <AssetLibraryView
          workspace={workspace}
          onUpdateWorkspace={onUpdateWorkspace}
          onAddAssetToScene={onAddAssetToScene}
          onNotify={notify}
        />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Column 1: Category Rail */}
          <aside className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--ui-border)] bg-[var(--ui-surface)] overflow-y-auto">
            <div className="p-3 space-y-1">
              {CATEGORY_ITEMS.map((cat) => {
                const Icon = cat.icon;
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
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ui-text-muted)] tabular-nums">
                      {categoryCounts[cat.id] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Column 2: Searchable Catalog */}
          <section className="flex-1 min-w-0 flex flex-col bg-[var(--ui-bg)]">
            <div className="px-5 py-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[var(--ui-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh nhân vật, bối cảnh, đạo cụ, hành động..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)] placeholder:text-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
                />
              </div>

              <button
                type="button"
                onClick={() => setSourceFilter((cur) => (cur === 'custom' ? 'all' : 'custom'))}
                className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === 'custom'
                    ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)] font-semibold'
                    : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                }`}
              >
                Tự tạo ({workspace.customCharacters.length})
              </button>

              <span className="text-xs text-[var(--ui-text-muted)] tabular-nums ml-auto whitespace-nowrap">
                {filteredItems.length} kết quả
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              {filteredItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 text-xs text-[var(--ui-text-muted)] space-y-2.5">
                  <p>Không tìm thấy thành phần nào khớp bộ lọc hiện tại.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSourceFilter('all');
                      setActiveCategory('all');
                    }}
                    className="px-3 py-1.5 rounded-md bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-accent)]"
                  >
                    Đặt lại bộ lọc
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredItems.map((rec) => {
                    const isSelected = selectedRecord?.uid === rec.uid;

                    return (
                      <div
                        key={rec.uid}
                        onClick={() => setSelectedUid(rec.uid)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedUid(rec.uid);
                          }
                        }}
                        className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'bg-[var(--ui-surface)] border-[var(--ui-accent)] ring-1 ring-[var(--ui-accent-border)]'
                            : 'bg-[var(--ui-surface)] border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--ui-text)] truncate">
                              {rec.title}
                            </div>
                            <div className="text-[11px] text-[var(--ui-text-muted)] truncate mt-0.5 tabular-nums">
                              {rec.subType} · {rec.group}
                            </div>
                          </div>

                          <p className="text-xs text-[var(--ui-text-secondary)] line-clamp-2 leading-relaxed">
                            {rec.subtitle}
                          </p>

                          {rec.swatches && rec.swatches.length > 0 && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {rec.swatches.map((hex, i) => (
                                <span
                                  key={`${rec.uid}-sw-${i}`}
                                  title={hex}
                                  className="w-4 h-4 rounded-sm border border-[var(--ui-border-strong)] shrink-0"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                              <span className="text-[10px] font-mono text-[var(--ui-text-muted)] ml-1 truncate">
                                {rec.id}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ui-border)]">
                          <span className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate">
                            {rec.source === 'custom' ? 'Tự tạo · ' : ''}
                            {rec.id}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePrimaryAction(rec);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[var(--ui-highlight)] bg-[var(--ui-highlight-bg)] hover:bg-[var(--ui-accent)] hover:text-[var(--ui-accent-fg)] border border-[var(--ui-highlight-border)] rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            <Play className="w-3 h-3" />
                            {getPrimaryActionLabel(rec)}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Column 3: Clean Asset Inspector (No Notes / No Project Persistence) */}
          <aside className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--ui-border)] bg-[var(--ui-surface)] flex flex-col overflow-y-auto">
            {selectedRecord ? (
              <div className="p-5 space-y-5 text-xs">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono font-medium text-[var(--ui-highlight)]">
                    {selectedRecord.subType} · {selectedRecord.id}
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--ui-text)]">
                    {selectedRecord.title}
                  </h3>
                  <p className="text-xs text-[var(--ui-text-secondary)] leading-relaxed">
                    {selectedRecord.subtitle}
                  </p>
                </div>

                {/* Metadata Readout */}
                <div className="p-3 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] space-y-2 tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--ui-text-muted)]">Nhóm tài nguyên</span>
                    <span className="text-[var(--ui-text)] text-right font-medium">
                      {selectedRecord.group}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--ui-text-muted)]">Nguồn gốc</span>
                    <span className="text-[var(--ui-text)]">
                      {selectedRecord.source === 'custom' ? 'Tự tạo trong phiên' : 'Thư viện chuẩn 3D'}
                    </span>
                  </div>
                  {selectedRecord.metaPairs.map((pair) => (
                    <div key={pair.label} className="flex justify-between gap-2">
                      <span className="text-[var(--ui-text-muted)] shrink-0">{pair.label}</span>
                      <span className="text-[var(--ui-text-secondary)] font-mono text-[11px] text-right truncate">
                        {pair.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Direct Actions */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handlePrimaryAction(selectedRecord)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] rounded-md transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {getPrimaryActionLabel(selectedRecord)}
                  </button>

                  {selectedRecord.category === 'scene' && selectedRecord.sceneId && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['day', 'Mở Ban ngày'],
                          ['dusk', 'Mở Chiều tà'],
                          ['night', 'Mở Ban đêm'],
                        ] as const
                      ).map(([tod, label]) => (
                        <button
                          key={tod}
                          type="button"
                          onClick={() => onOpenSceneInStudio(selectedRecord.sceneId!, tod)}
                          className="py-1.5 px-2 text-[11px] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] transition-colors"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedRecord.category === 'character' && selectedRecord.characterSpec && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDuplicateCharacter(selectedRecord.characterSpec!);
                          notify(`Đã nhân bản "${selectedRecord.title}"`);
                        }}
                        className="py-1.5 px-2.5 text-xs bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded text-[var(--ui-text)]"
                      >
                        Nhân bản
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCharacterInWorkshop(selectedRecord.characterSpec!, 'sit_drink')
                        }
                        className="py-1.5 px-2.5 text-xs bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded text-[var(--ui-highlight)] font-medium"
                      >
                        Thử ngồi uống trà
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onInsertSnippetIntoScript(selectedRecord.scriptSnippet);
                        notify(`Đã chèn "${selectedRecord.id}" vào kịch bản`);
                      }}
                      className="py-1.5 px-2.5 text-xs bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded text-[var(--ui-text)]"
                    >
                      Chèn vào kịch bản
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet(selectedRecord)}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
                    >
                      {copiedUid === selectedRecord.uid ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--ui-success)]" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Chép cú pháp
                        </>
                      )}
                    </button>
                  </div>

                  {selectedRecord.source === 'custom' && selectedRecord.category === 'character' && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCustomCharacter(selectedRecord.uid);
                        notify(`Đã xóa nhân vật "${selectedRecord.title}"`);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] rounded-md transition-colors hover:opacity-90"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa nhân vật
                    </button>
                  )}
                </div>

                {/* Script Syntax Box */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[var(--ui-text-secondary)] block">
                    Cú pháp chuẩn trong script.md
                  </label>
                  <pre className="p-2.5 rounded bg-[var(--ui-code-bg)] border border-[var(--ui-border)] text-[11px] font-mono text-[var(--ui-highlight)] whitespace-pre-wrap break-all">
                    {selectedRecord.scriptSnippet}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="p-6 text-xs text-[var(--ui-text-muted)]">
                Chọn một thành phần ở danh sách bên trái để xem thông số và thao tác.
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
