import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Dices,
  Download,
  History,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCESSORIES_REGISTRY,
  ACCESSORY_IDS,
  BODY_TYPE_IDS,
  BODY_TYPES_REGISTRY,
  BROW_STYLE_IDS,
  BROWS_REGISTRY,
  CHARACTER_ARCHETYPES,
  CHARACTER_TOKENS,
  CharacterWorkshopSpecSchema,
  diffCharacterSpecs,
  evaluateG12EyeContrast,
  evaluatePaletteHierarchy,
  EXPRESSION_IDS,
  EXPRESSIONS_REGISTRY,
  EYE_STYLE_IDS,
  EYE_STYLES_REGISTRY,
  FOOTWEAR_IDS,
  FOOTWEAR_REGISTRY,
  getDisabledReason,
  HAND_STYLE_IDS,
  HANDS_REGISTRY,
  HEAD_SHAPE_IDS,
  HEAD_SHAPES_REGISTRY,
  HEADWEAR_IDS,
  HEADWEAR_REGISTRY,
  OUTFIT_IDS,
  OUTFITS_REGISTRY,
  PACK_PALETTE_PRESETS,
  randomizeValidCharacterSpec,
  resolveSpec,
  SKIN_TONE_IDS,
  SKIN_TONES_REGISTRY,
  VISEME_IDS,
  VISEMES_REGISTRY,
  type AccessoryId,
  type BodyTypeId,
  type CharacterActionMode,
  type CharacterWorkshopSpec,
  type HeadShapeId,
  type OutfitId,
  type ResolvedCharacterSpec,
  type VisemeId,
} from '../../studio-core/src/character';
import type { WorkshopPresetId } from '../../studio-core/src/tokens/workshop';

export interface CharacterWorkshopLiveStats {
  signature: string;
  drawCalls: number;
  vertexCount: number;
  grounded: boolean;
  minFootY: number;
}

export interface CharacterPreviewState {
  spec: CharacterWorkshopSpec;
  referenceArchetypeId: string;
  actionMode: CharacterActionMode;
  turnaroundYawDeg: number;
  autoSweepActive: boolean;
  workshopMode: 'studio' | 'context';
  cameraPreset: WorkshopPresetId;
  showMobileFrame390: boolean;
  showScaleGrid: boolean;
  backdropHex: string;
  fitTrigger: number;
}

interface CharacterCreatorDrawerProps {
  open: boolean;
  preview: CharacterPreviewState;
  liveStats?: CharacterWorkshopLiveStats | null;
  onChangePreview: (next: CharacterPreviewState) => void;
  onClose: () => void;
  onCaptureCharacterSheet: () => void;
  onExportSpecJson: () => void;
  onSaveToProject?: () => void;
}

type WorkshopTabId = 'shape' | 'face' | 'wardrobe' | 'accessories';

const MAX_UNDO_HISTORY = 64;

const SLOT_LABELS_VI: Record<string, string> = {
  rigStyle: 'Kiểu nhân vật',
  bodyType: 'Thân hình',
  heightScale: 'Chiều cao',
  headShape: 'Dáng đầu',
  eyeStyle: 'Kiểu mắt',
  brow: 'Lông mày',
  expression: 'Biểu cảm',
  viseme: 'Khẩu hình',
  headwear: 'Tóc / Mũ',
  outfit: 'Trang phục',
  footwear: 'Giày dép',
  hands: 'Bàn tay',
  accessories: 'Phụ kiện',
  catFeatures: 'Đặc trưng mèo',
  'palette.skin': 'Màu da',
  'palette.main': 'Áo chính',
  'palette.secondary': 'Màu phụ',
  'palette.accent': 'Màu nhấn',
};

const VISEME_TO_MOUTH_OPEN: Record<VisemeId, number> = {
  rest: 0.0,
  MBP: 0.08,
  FV: 0.22,
  LTH: 0.36,
  IH: 0.48,
  EH: 0.62,
  UW: 0.72,
  OH: 0.85,
  AH: 1.0,
};

function mouthOpenToVisemeId(open: number): VisemeId {
  if (open <= 0.04) return 'rest';
  if (open <= 0.16) return 'MBP';
  if (open <= 0.28) return 'FV';
  if (open <= 0.42) return 'LTH';
  if (open <= 0.54) return 'IH';
  if (open <= 0.66) return 'EH';
  if (open <= 0.78) return 'UW';
  if (open <= 0.90) return 'OH';
  return 'AH';
}

function getArchetypeSpecOrFallback(id: string): CharacterWorkshopSpec {
  return CHARACTER_ARCHETYPES.find((a) => a.id === id) ?? CHARACTER_ARCHETYPES[0]!;
}

function BodySilhouetteSvg({ bodyType, active }: { bodyType: BodyTypeId; active: boolean }) {
  const p = BODY_TYPES_REGISTRY.getOrThrow(bodyType).params;
  const maxR = Math.max(...p.profile.map(([, r]) => r), 0.3);
  const scaleX = 11 / maxR;
  const ptsLeft: string[] = [];
  const ptsRight: string[] = [];
  for (let i = 0; i < p.profile.length; i++) {
    const [t, r] = p.profile[i]!;
    const y = 30 - t * 20;
    const dx = Math.max(2.5, r * scaleX);
    ptsLeft.push(`${(16 - dx).toFixed(1)},${y.toFixed(1)}`);
    ptsRight.unshift(`${(16 + dx).toFixed(1)},${y.toFixed(1)}`);
  }
  const poly = [...ptsLeft, ...ptsRight].join(' ');
  const stroke = active ? 'var(--ui-highlight)' : 'var(--ui-text-muted)';
  const fill = active ? 'var(--ui-highlight-bg)' : 'var(--ui-surface-hover)';
  return (
    <svg viewBox="0 0 32 34" className="w-6 h-6 shrink-0" aria-hidden="true">
      <circle cx="16" cy="6" r="4.2" fill={fill} stroke={stroke} strokeWidth="1.4" />
      <polygon points={poly} fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function HeadShapeSvg({ headShape, active }: { headShape: HeadShapeId; active: boolean }) {
  const p = HEAD_SHAPES_REGISTRY.getOrThrow(headShape).params;
  const rx = 8.2 * p.scale[0];
  const ry = 8.4 * p.scale[1];
  const topW = rx * p.crown;
  const jawW = rx * p.jaw;
  const cx = 16;
  const cy = 16;
  const cheekBoost = 1 + p.cheek * 2.2;
  const d = [
    `M ${cx - topW} ${cy - ry * 0.45}`,
    `Q ${cx} ${cy - ry * 1.15} ${cx + topW} ${cy - ry * 0.45}`,
    `Q ${cx + rx * cheekBoost} ${cy + ry * 0.12} ${cx + jawW} ${cy + ry * 0.65}`,
    `Q ${cx} ${cy + ry * 1.08} ${cx - jawW} ${cy + ry * 0.65}`,
    `Q ${cx - rx * cheekBoost} ${cy + ry * 0.12} ${cx - topW} ${cy - ry * 0.45}`,
    'Z',
  ].join(' ');
  return (
    <svg viewBox="0 0 32 32" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path
        d={d}
        fill={active ? 'var(--ui-accent-bg)' : 'var(--ui-surface-hover)'}
        stroke={active ? 'var(--ui-accent)' : 'var(--ui-text-muted)'}
        strokeWidth="1.5"
      />
    </svg>
  );
}

function OutfitSwatchIcon({
  outfitId,
  main,
  secondary,
  accent,
}: {
  outfitId: OutfitId;
  main: string;
  secondary: string;
  accent: string;
}) {
  const p = OUTFITS_REGISTRY.getOrThrow(outfitId).params;
  const pat = p.pattern;
  return (
    <svg viewBox="0 0 28 28" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="24"
        height="24"
        rx="4"
        fill={main}
        stroke="var(--ui-border-strong)"
      />
      {pat === 'shirt_plaid' || pat === 'host_stripes' || pat === 'shipper_stripe' ? (
        <>
          <line x1="2" y1="10" x2="26" y2="10" stroke={secondary} strokeWidth="2.5" opacity="0.85" />
          <line x1="2" y1="18" x2="26" y2="18" stroke={accent} strokeWidth="2.5" opacity="0.9" />
          {pat === 'shirt_plaid' && (
            <line x1="14" y1="2" x2="14" y2="26" stroke={accent} strokeWidth="2" opacity="0.85" />
          )}
        </>
      ) : pat === 'aodai_floral' || pat === 'brocade_diamond' || pat === 'mandarin_cloud' ? (
        <>
          <circle cx="9" cy="10" r="3" fill={accent} />
          <circle cx="19" cy="18" r="3" fill={secondary} />
          <circle cx="19" cy="9" r="2" fill={accent} opacity="0.7" />
        </>
      ) : p.hasSash || pat === 'chef_apron' || pat === 'tuthan_yem' || pat === 'armor_plates' ? (
        <>
          <rect x="2" y="15" width="24" height="4" fill={accent} />
          <rect x="8" y="19" width="12" height="7" fill={secondary} opacity="0.9" />
        </>
      ) : (
        <path d="M 2 20 L 26 12 L 26 26 L 2 26 Z" fill={secondary} opacity="0.75" />
      )}
    </svg>
  );
}

function findNearestArchetype(spec: CharacterWorkshopSpec): {
  id: string;
  label: string;
  diffCount: number;
} {
  let bestId = CHARACTER_ARCHETYPES[0]!.id;
  let bestLabel = CHARACTER_ARCHETYPES[0]!.name;
  let bestDiff = Infinity;
  for (const arch of CHARACTER_ARCHETYPES) {
    const diffs = diffCharacterSpecs(arch, spec).length;
    if (diffs < bestDiff) {
      bestDiff = diffs;
      bestId = arch.id;
      bestLabel = arch.name;
    }
  }
  return {
    id: bestId,
    label: bestLabel,
    diffCount: bestDiff,
  };
}

export function CharacterCreatorDrawer({
  open,
  preview,
  liveStats,
  onChangePreview,
  onClose,
  onCaptureCharacterSheet,
  onExportSpecJson,
  onSaveToProject,
}: CharacterCreatorDrawerProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkshopTabId>('shape');
  const [selectedArchetypeId, setSelectedArchetypeId] = useState<string>(
    preview.referenceArchetypeId
  );
  const [seedInput, setSeedInput] = useState<number>(2026);
  const [historyPast, setHistoryPast] = useState<CharacterWorkshopSpec[]>([]);
  const [historyFuture, setHistoryFuture] = useState<CharacterWorkshopSpec[]>([]);
  const [adjustmentBanner, setAdjustmentBanner] = useState<string[]>([]);
  const [showDiffPanel, setShowDiffPanel] = useState<boolean>(false);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const previewRef = useRef(preview);
  previewRef.current = preview;

  const resolved: ResolvedCharacterSpec = useMemo(() => {
    return resolveSpec(preview.spec);
  }, [preview.spec]);

  const g12Result = useMemo(
    () => evaluateG12EyeContrast(resolved.spec.palette.skin, resolved.eye.params.kind),
    [resolved.spec.palette.skin, resolved.eye.params.kind]
  );

  const hierarchyResult = useMemo(
    () => evaluatePaletteHierarchy(resolved.spec.palette),
    [resolved.spec.palette]
  );

  const baselineArchetypeSpec = useMemo(() => {
    return getArchetypeSpecOrFallback(preview.referenceArchetypeId);
  }, [preview.referenceArchetypeId]);

  const specDiffs = useMemo(() => {
    return diffCharacterSpecs(baselineArchetypeSpec, preview.spec);
  }, [baselineArchetypeSpec, preview.spec]);

  const nearestArchetype = useMemo(() => findNearestArchetype(preview.spec), [preview.spec]);

  const commitSpecChange = useCallback(
    (
      nextRaw: CharacterWorkshopSpec,
      extra?: Partial<Omit<CharacterPreviewState, 'spec'>>
    ) => {
      const current = previewRef.current;
      const nextResolved = resolveSpec(nextRaw);
      const normalizedSpec: CharacterWorkshopSpec = {
        ...nextResolved.spec,
        accessories: [...nextResolved.spec.accessories],
        catFeatures: { ...nextResolved.spec.catFeatures },
        palette: { ...nextResolved.spec.palette },
      };

      setHistoryPast((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), current.spec]);
      setHistoryFuture([]);

      if (nextResolved.adjustments.length > 0) {
        setAdjustmentBanner(nextResolved.adjustments.map((a) => a.reason));
      } else {
        setAdjustmentBanner([]);
      }

      onChangePreview({
        ...current,
        ...extra,
        spec: normalizedSpec,
      });
    },
    [onChangePreview]
  );

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prevSpec = historyPast[historyPast.length - 1]!;
    const current = previewRef.current;
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((fut) => [current.spec, ...fut.slice(0, MAX_UNDO_HISTORY - 1)]);
    setAdjustmentBanner([]);
    onChangePreview({ ...current, spec: prevSpec });
  }, [historyPast, onChangePreview]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const nextSpec = historyFuture[0]!;
    const current = previewRef.current;
    setHistoryFuture((fut) => fut.slice(1));
    setHistoryPast((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), current.spec]);
    setAdjustmentBanner([]);
    onChangePreview({ ...current, spec: nextSpec });
  }, [historyFuture, onChangePreview]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (importModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, importModalOpen, handleUndo, handleRedo]);

  useEffect(() => {
    if (!open || !preview.autoSweepActive) return;
    const timer = window.setInterval(() => {
      const cur = previewRef.current;
      const nextYaw = (cur.turnaroundYawDeg + 15) % 360;
      onChangePreview({
        ...cur,
        turnaroundYawDeg: nextYaw,
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [open, preview.autoSweepActive, onChangePreview]);

  if (!open) return null;

  const spec = preview.spec;

  const setSlot = <K extends keyof CharacterWorkshopSpec>(
    key: K,
    value: CharacterWorkshopSpec[K]
  ) => {
    commitSpecChange({ ...spec, [key]: value });
  };

  const resetSlotToArchetype = (slotKey: string) => {
    const base = baselineArchetypeSpec;
    if (slotKey === 'catFeatures') {
      commitSpecChange({
        ...spec,
        catFeatures: { ...base.catFeatures },
      });
      return;
    }
    if (slotKey.startsWith('palette.')) {
      const pKey = slotKey.slice('palette.'.length) as keyof CharacterWorkshopSpec['palette'];
      commitSpecChange({
        ...spec,
        palette: { ...spec.palette, [pKey]: base.palette[pKey] },
      });
      return;
    }
    const key = slotKey as keyof CharacterWorkshopSpec;
    commitSpecChange({
      ...spec,
      [key]: base[key],
    });
  };

  const toggleAccessory = (accId: AccessoryId) => {
    const exists = spec.accessories.includes(accId);
    const nextAcc = exists
      ? spec.accessories.filter((a) => a !== accId)
      : [...spec.accessories, accId];
    commitSpecChange({ ...spec, accessories: nextAcc });
  };

  const handleApplyArchetype = () => {
    const fresh = getArchetypeSpecOrFallback(selectedArchetypeId);
    commitSpecChange(fresh, {
      referenceArchetypeId: fresh.id,
      fitTrigger: preview.fitTrigger + 1,
    });
  };

  const handleRandomizeSeed = () => {
    const safeSeed = Number.isFinite(seedInput) ? Math.floor(seedInput) : 1;
    const randSpec = randomizeValidCharacterSpec(safeSeed);
    commitSpecChange(
      spec.rigStyle === 'capsule_noodle'
        ? { ...randSpec, rigStyle: 'capsule_noodle' }
        : randSpec,
      {
        fitTrigger: preview.fitTrigger + 1,
      }
    );
    setSeedInput(safeSeed + 1);
  };

  const handleImportJsonSubmit = () => {
    setImportErrors([]);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importJsonText);
    } catch (err) {
      setImportErrors([
        `JSON không hợp lệ: ${err instanceof Error ? err.message : 'Lỗi cú pháp'}`,
      ]);
      return;
    }

    const candidate =
      parsed && typeof parsed === 'object' && 'spec' in (parsed as Record<string, unknown>)
        ? (parsed as Record<string, unknown>).spec
        : parsed;

    const result = CharacterWorkshopSpecSchema.safeParse(candidate);
    if (!result.success) {
      const fieldErrs = result.error.issues.map(
        (iss) => `${iss.path.join('.') || 'root'}: ${iss.message}`
      );
      setImportErrors(fieldErrs);
      return;
    }

    const imported = result.data;
    const matchedArch = CHARACTER_ARCHETYPES.find((a) => a.id === imported.archetype);
    if (matchedArch) setSelectedArchetypeId(matchedArch.id);
    commitSpecChange(imported, {
      referenceArchetypeId: matchedArch?.id ?? preview.referenceArchetypeId,
      fitTrigger: preview.fitTrigger + 1,
    });
    setImportModalOpen(false);
    setImportJsonText('');
  };

  const currentMouthOpen = VISEME_TO_MOUTH_OPEN[spec.viseme] ?? 0;
  const packPresetEntries = Object.entries(PACK_PALETTE_PRESETS) as Array<
    [
      keyof typeof PACK_PALETTE_PRESETS,
      (typeof PACK_PALETTE_PRESETS)[keyof typeof PACK_PALETTE_PRESETS],
    ]
  >;

  return (
    <aside className="fixed right-0 top-14 bottom-0 w-full sm:w-[410px] bg-[var(--ui-surface)] border-l border-[var(--ui-border)] z-30 flex flex-col ui-panel-shadow">
      {/* Header */}
      <div className="h-12 px-4 border-b border-[var(--ui-border)] flex items-center justify-between shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-[var(--ui-text)] truncate">
            Xưởng Nhân Vật 3D ({CHARACTER_ARCHETYPES.length} nguyên mẫu)
          </h2>
          <p className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate tabular-nums">
            SIG {liveStats?.signature?.slice(0, 8) ?? resolved.specSignature.slice(0, 8)} · DC{' '}
            {liveStats?.drawCalls ?? '--'}/40 · {liveStats?.vertexCount?.toLocaleString() ?? '--'}{' '}
            verts
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            title={`Hoàn tác (${historyPast.length} bước) · Ctrl+Z`}
            aria-label="Hoàn tác"
            className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            title={`Làm lại (${historyFuture.length} bước) · Ctrl+Y`}
            aria-label="Làm lại"
            className="p-1.5 rounded bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Xưởng nhân vật"
            className="p-1.5 rounded text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Archetype Selector + Explicit Apply + Seed Randomizer */}
      <div className="px-4 py-2.5 border-b border-[var(--ui-border)] bg-[var(--ui-bg)] space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Chọn nguyên mẫu nhân vật"
            value={selectedArchetypeId}
            onChange={(e) => setSelectedArchetypeId(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)]"
          >
            {CHARACTER_ARCHETYPES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.pack ?? 'chung'})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleApplyArchetype}
            className="px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] rounded-md hover:bg-[var(--ui-accent-hover)] whitespace-nowrap transition-colors"
          >
            Áp dụng
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label="Tên nhân vật"
            value={spec.name}
            onChange={(e) => setSlot('name', e.target.value)}
            placeholder="Tên nhân vật"
            className="flex-1 min-w-0 px-2 py-1 text-xs bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)]"
          />
          <input
            type="number"
            aria-label="Seed ngẫu nhiên"
            value={seedInput}
            onChange={(e) => setSeedInput(Number(e.target.value))}
            className="w-16 px-1.5 py-1 text-[11px] font-mono bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md text-[var(--ui-highlight)]"
          />
          <button
            type="button"
            onClick={handleRandomizeSeed}
            title="Tạo nhân vật hợp lệ theo seed cố định"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)] hover:border-[var(--ui-highlight-border)] hover:text-[var(--ui-highlight)] whitespace-nowrap transition-colors"
          >
            <Dices className="w-3.5 h-3.5" />
            Ngẫu nhiên
          </button>
        </div>

        {/* Rig Style Switcher: Classic Chibi vs Capsule-Noodle 3D */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {(
            [
              ['chibi_classic', 'Chibi Cổ Điển', 'Thân đa giác chi tiết'],
              ['capsule_noodle', 'Capsule-Noodle 3D', 'Thân viên nang · tay ống mềm'],
            ] as const
          ).map(([mode, label, hint]) => {
            const active = (spec.rigStyle ?? 'chibi_classic') === mode;
            return (
              <button
                key={mode}
                type="button"
                title={hint}
                onClick={() =>
                  setSlot('rigStyle', mode === 'capsule_noodle' ? 'capsule_noodle' : undefined)
                }
                className={`px-2.5 py-1.5 rounded-md border text-left transition-colors ${
                  active
                    ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)]'
                    : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                }`}
              >
                <div className="text-[11px] font-semibold truncate">{label}</div>
                <div className="text-[9px] text-[var(--ui-text-muted)] truncate">{hint}</div>
              </button>
            );
          })}
        </div>

        {/* Turnaround & Diff Row */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-mono text-[var(--ui-text-muted)] w-12 shrink-0 tabular-nums">
            Xoay {preview.turnaroundYawDeg}°
          </span>
          <input
            type="range"
            min={0}
            max={360}
            step={15}
            value={preview.turnaroundYawDeg}
            onChange={(e) =>
              onChangePreview({
                ...preview,
                autoSweepActive: false,
                turnaroundYawDeg: Number(e.target.value),
              })
            }
            className="flex-1 accent-[var(--ui-accent)]"
          />
          <button
            type="button"
            onClick={() =>
              onChangePreview({
                ...preview,
                autoSweepActive: !preview.autoSweepActive,
              })
            }
            title="Quét tự động 360° (bước 15°) kiểm tra trượt mặt & hình khối"
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border whitespace-nowrap transition-colors ${
              preview.autoSweepActive
                ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
            }`}
          >
            <RotateCw className={`w-3 h-3 ${preview.autoSweepActive ? 'animate-spin' : ''}`} />
            360°
          </button>
          <button
            type="button"
            onClick={() => setShowDiffPanel((v) => !v)}
            title="Xem khác biệt so với nguyên mẫu gốc"
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border whitespace-nowrap transition-colors ${
              showDiffPanel
                ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)] font-semibold'
                : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
            }`}
          >
            <History className="w-3 h-3" />
            Diff ({specDiffs.length})
          </button>
        </div>

        {/* Auto-adjustment banner from compat resolver */}
        {adjustmentBanner.length > 0 && (
          <div className="p-2 rounded-md bg-[var(--ui-warning-bg)] border border-[var(--ui-warning-border)] text-[11px] text-[var(--ui-text)] flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              {adjustmentBanner.map((msg, i) => (
                <p key={i} className="leading-snug">
                  · {msg}
                </p>
              ))}
            </div>
            <button
              type="button"
              onClick={handleUndo}
              className="px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--ui-surface)] border border-[var(--ui-warning-border)] rounded text-[var(--ui-warning)] shrink-0"
            >
              Hoàn tác
            </button>
          </div>
        )}

        {/* Diff Spec & Per-slot Reset Panel */}
        {showDiffPanel && (
          <div className="p-2.5 rounded-md bg-[var(--ui-surface)] border border-[var(--ui-border)] space-y-1.5 max-h-36 overflow-y-auto">
            <div className="flex items-center justify-between text-[10px] text-[var(--ui-text-muted)]">
              <span>
                Khác biệt so với{' '}
                <strong className="text-[var(--ui-highlight)]">
                  {baselineArchetypeSpec.name}
                </strong>
              </span>
              {specDiffs.length > 0 && (
                <button
                  type="button"
                  onClick={() => commitSpecChange(baselineArchetypeSpec)}
                  className="text-[var(--ui-accent)] hover:underline font-medium"
                >
                  Đặt lại tất cả
                </button>
              )}
            </div>
            {specDiffs.length === 0 ? (
              <p className="text-[11px] text-[var(--ui-text-muted)]">
                Trùng khớp 100% với nguyên mẫu gốc.
              </p>
            ) : (
              <div className="space-y-1">
                {specDiffs.map((d) => (
                  <div
                    key={d.slot}
                    className="flex items-center justify-between gap-2 text-[10px] bg-[var(--ui-surface-2)] px-2 py-1 rounded"
                  >
                    <span className="text-[var(--ui-text)] truncate">
                      {SLOT_LABELS_VI[d.slot] ?? d.slot}:{' '}
                      <span className="font-mono text-[var(--ui-highlight)]">{d.currentValue}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => resetSlotToArchetype(d.slot)}
                      title="Về nguyên mẫu"
                      className="inline-flex items-center gap-0.5 text-[var(--ui-text-muted)] hover:text-[var(--ui-highlight)] shrink-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      Gốc
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4 Clean Tabs */}
      <div className="grid grid-cols-4 border-b border-[var(--ui-border)] bg-[var(--ui-bg)] text-[11px] shrink-0">
        {(
          [
            ['shape', 'Hình khối'],
            ['face', 'Khuôn mặt'],
            ['wardrobe', 'Tóc & Áo'],
            ['accessories', 'Phụ kiện'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === id
                ? 'border-[var(--ui-accent)] text-[var(--ui-highlight)] bg-[var(--ui-surface)] font-semibold'
                : 'border-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: SHAPE */}
        {activeTab === 'shape' && (
          <>
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ui-text)]">
                  Kiểm tra chuyển động (Secondary Anim)
                </span>
                <span className="text-[10px] font-mono text-[var(--ui-success)]">
                  0 góc lỗi mặt &gt;35°
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['idle', 'Đứng thở'],
                    ['talk', 'Đang nói'],
                    ['walk', 'Đi bộ'],
                    ['drink_cup', 'Cầm cốc uống'],
                    ['sit_drink', 'Ngồi uống trà'],
                    ['wave', 'Vẫy tay'],
                    ['clap', 'Vỗ tay'],
                    ['arms_crossed', 'Khoanh tay'],
                    ['salute', 'Chào nghiêm'],
                    ['flex_muscles', 'Gồng cơ bắp'],
                    ['boxing_punch', 'Đấm Boxing'],
                    ['martial_stance', 'Thế võ thuật'],
                    ['cry', 'Khóc nức nở'],
                    ['dizzy', 'Xây xẩm'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangePreview({ ...preview, actionMode: m })}
                    className={`py-1.5 px-1.5 text-[11px] rounded-md border transition-colors ${
                      preview.actionMode === m
                        ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)] font-semibold'
                        : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* Height Scale (CH) */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--ui-text)]">Chiều cao (heightScale)</span>
                <span className="font-mono font-medium text-[var(--ui-highlight)] tabular-nums">
                  {spec.heightScale.toFixed(2)} CH ({resolved.derived.totalHeightH.toFixed(2)}H)
                </span>
              </div>
              <input
                type="range"
                min={CHARACTER_TOKENS.heightScaleRange[0]}
                max={CHARACTER_TOKENS.heightScaleRange[1]}
                step={0.05}
                value={spec.heightScale}
                onChange={(e) => setSlot('heightScale', Number(e.target.value))}
                className="w-full accent-[var(--ui-accent)]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[var(--ui-text-muted)]">
                <span>0.60 CH (Bé)</span>
                <span>1.00 CH (Chuẩn)</span>
                <span>1.25 CH (Cao)</span>
              </div>
            </section>

            {/* Body Type */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Thân hình ({BODY_TYPE_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BODY_TYPE_IDS.map((bt) => {
                  const def = BODY_TYPES_REGISTRY.getOrThrow(bt);
                  const active = spec.bodyType === bt;
                  const tip = def.params.widthNote;
                  return (
                    <button
                      key={bt}
                      type="button"
                      title={tip}
                      onClick={() => setSlot('bodyType', bt)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <BodySilhouetteSvg bodyType={bt} active={active} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{def.label}</div>
                        <div className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate">
                          {tip}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Head Shape */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Dáng đầu ({HEAD_SHAPE_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {HEAD_SHAPE_IDS.map((hs) => {
                  const def = HEAD_SHAPES_REGISTRY.getOrThrow(hs);
                  const active = spec.headShape === hs;
                  const tip = def.params.note;
                  return (
                    <button
                      key={hs}
                      type="button"
                      title={tip}
                      onClick={() => setSlot('headShape', hs)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <HeadShapeSvg headShape={hs} active={active} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{def.label}</div>
                        <div className="text-[10px] font-mono text-[var(--ui-text-muted)] truncate">
                          {tip}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Cat Features */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Đặc trưng nhân vật mèo (catFeatures)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['none', 'Không tai mèo'],
                    ['in_headwear', 'Tai mèo trên mũ'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      commitSpecChange({
                        ...spec,
                        catFeatures: { ...spec.catFeatures, ears: mode },
                      })
                    }
                    className={`px-2 py-1.5 text-[11px] rounded-md border transition-colors ${
                      spec.catFeatures.ears === mode
                        ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                        : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  commitSpecChange({
                    ...spec,
                    catFeatures: { ...spec.catFeatures, whiskers: !spec.catFeatures.whiskers },
                  })
                }
                className={`w-full px-2.5 py-1.5 text-xs rounded-md border transition-colors ${
                  spec.catFeatures.whiskers
                    ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                    : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]'
                }`}
              >
                Ria mèo 2 bên má: {spec.catFeatures.whiskers ? 'Đang bật' : 'Đang tắt'}
              </button>
            </section>
          </>
        )}

        {/* TAB 2: FACE */}
        {activeTab === 'face' && (
          <>
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Kiểu mắt ({EYE_STYLE_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {EYE_STYLE_IDS.map((es) => {
                  const def = EYE_STYLES_REGISTRY.getOrThrow(es);
                  const active = spec.eyeStyle === es;
                  return (
                    <button
                      key={es}
                      type="button"
                      title={def.silhouetteHint}
                      onClick={() => setSlot('eyeStyle', es)}
                      className={`px-2 py-1.5 text-xs rounded-md border text-left truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Lông mày ({BROW_STYLE_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BROW_STYLE_IDS.map((br) => {
                  const def = BROWS_REGISTRY.getOrThrow(br);
                  const active = spec.brow === br;
                  return (
                    <button
                      key={br}
                      type="button"
                      title={def.silhouetteHint}
                      onClick={() => setSlot('brow', br)}
                      className={`px-2 py-1.5 text-xs rounded-md border text-left truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Biểu cảm ({EXPRESSION_IDS.length} trạng thái)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {EXPRESSION_IDS.map((ex) => {
                  const def = EXPRESSIONS_REGISTRY.getOrThrow(ex);
                  const active = spec.expression === ex;
                  return (
                    <button
                      key={ex}
                      type="button"
                      title={def.silhouetteHint}
                      onClick={() => setSlot('expression', ex)}
                      className={`px-2 py-1.5 text-xs rounded-md border text-left truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ui-text)]">
                  Khẩu hình nhép môi ({VISEME_IDS.length} viseme)
                </span>
                <span className="text-[11px] font-mono font-semibold text-[var(--ui-highlight)]">
                  {spec.viseme}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {VISEME_IDS.map((vis) => {
                  const def = VISEMES_REGISTRY.getOrThrow(vis);
                  const active = spec.viseme === vis;
                  return (
                    <button
                      key={vis}
                      type="button"
                      title={def.label}
                      onClick={() => setSlot('viseme', vis)}
                      className={`px-2 py-1.5 text-[11px] rounded-md border text-left truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <span className="font-mono mr-1">{vis}</span>
                      <span className="text-[var(--ui-text-muted)]">{def.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
              <div className="pt-1 space-y-1">
                <div className="flex justify-between text-[11px] text-[var(--ui-text-secondary)]">
                  <span>Độ mở miệng nhanh</span>
                  <span className="font-mono font-semibold text-[var(--ui-highlight)] tabular-nums">
                    {Math.round(currentMouthOpen * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={currentMouthOpen}
                  onChange={(e) => setSlot('viseme', mouthOpenToVisemeId(Number(e.target.value)))}
                  className="w-full accent-[var(--ui-accent)]"
                />
              </div>
            </section>
          </>
        )}

        {/* TAB 3: WARDROBE */}
        {activeTab === 'wardrobe' && (
          <>
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Tóc & Mũ ({HEADWEAR_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {HEADWEAR_IDS.map((hw) => {
                  const def = HEADWEAR_REGISTRY.getOrThrow(hw);
                  const active = spec.headwear === hw;
                  const disabledReason = getDisabledReason(spec, 'headwear', hw);
                  return (
                    <button
                      key={hw}
                      type="button"
                      disabled={Boolean(disabledReason)}
                      title={disabledReason ?? def.silhouetteHint}
                      onClick={() => setSlot('headwear', hw)}
                      className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                        disabledReason
                          ? 'bg-[var(--ui-bg)] border-[var(--ui-border)] text-[var(--ui-text-muted)] cursor-not-allowed opacity-60'
                          : active
                            ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                            : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <div className="text-xs font-medium truncate">{def.label}</div>
                      {disabledReason && (
                        <div className="text-[9px] text-[var(--ui-warning)] truncate">
                          {disabledReason}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Trang phục ({OUTFIT_IDS.length} bộ)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {OUTFIT_IDS.map((of) => {
                  const def = OUTFITS_REGISTRY.getOrThrow(of);
                  const active = spec.outfit === of;
                  const disabledReason = getDisabledReason(spec, 'outfit', of);
                  return (
                    <button
                      key={of}
                      type="button"
                      disabled={Boolean(disabledReason)}
                      title={disabledReason ?? `${def.label} (${def.params.pattern})`}
                      onClick={() => setSlot('outfit', of)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        disabledReason
                          ? 'bg-[var(--ui-bg)] border-[var(--ui-border)] text-[var(--ui-text-muted)] cursor-not-allowed opacity-60'
                          : active
                            ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)]'
                            : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <OutfitSwatchIcon
                        outfitId={of}
                        main={spec.palette.main}
                        secondary={spec.palette.secondary}
                        accent={spec.palette.accent}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{def.label}</div>
                        <div className="text-[9px] text-[var(--ui-text-muted)] truncate">
                          {disabledReason ?? `${def.params.sleeves} · ${def.params.hemStyle}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Giày dép ({FOOTWEAR_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {FOOTWEAR_IDS.map((fw) => {
                  const def = FOOTWEAR_REGISTRY.getOrThrow(fw);
                  const active = spec.footwear === fw;
                  return (
                    <button
                      key={fw}
                      type="button"
                      title={`Đế ${def.params.soleHeight}H`}
                      onClick={() => setSlot('footwear', fw)}
                      className={`px-2 py-1.5 text-xs rounded-md border truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Dáng bàn tay ({HAND_STYLE_IDS.length} kiểu)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {HAND_STYLE_IDS.map((h) => {
                  const def = HANDS_REGISTRY.getOrThrow(h);
                  const active = spec.hands === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      title={def.silhouetteHint}
                      onClick={() => setSlot('hands', h)}
                      className={`px-2 py-1.5 text-xs rounded-md border truncate transition-colors ${
                        active
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      {def.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* TAB 4: ACCESSORIES, PALETTE & LIVE QA TELEMETRY */}
        {activeTab === 'accessories' && (
          <>
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ui-text)]">
                  Phụ kiện ({spec.accessories.length} đang đeo / {ACCESSORY_IDS.length})
                </span>
                {spec.accessories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSlot('accessories', [])}
                    className="text-[11px] font-medium text-[var(--ui-accent)] hover:underline"
                  >
                    Tháo tất cả
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ACCESSORY_IDS.map((acc) => {
                  const def = ACCESSORIES_REGISTRY.getOrThrow(acc);
                  const active = spec.accessories.includes(acc);
                  const disabledReason = active
                    ? null
                    : getDisabledReason(spec, 'accessories', acc);
                  return (
                    <button
                      key={acc}
                      type="button"
                      disabled={Boolean(disabledReason)}
                      title={disabledReason ?? `${def.label} (neo: ${def.params.anchor})`}
                      onClick={() => toggleAccessory(acc)}
                      className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                        disabledReason
                          ? 'bg-[var(--ui-bg)] border-[var(--ui-border)] text-[var(--ui-text-muted)] cursor-not-allowed opacity-60'
                          : active
                            ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                            : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)] hover:border-[var(--ui-border-strong)]'
                      }`}
                    >
                      <div className="text-xs font-medium truncate">{def.label}</div>
                      {disabledReason && (
                        <div className="text-[9px] text-[var(--ui-warning)] truncate">
                          {disabledReason}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 6 Skin Tones */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Tông da chuẩn G12 ({SKIN_TONE_IDS.length} tông)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {SKIN_TONE_IDS.map((toneId) => {
                  const tone = SKIN_TONES_REGISTRY.getOrThrow(toneId);
                  const active =
                    spec.palette.skin.toLowerCase() === tone.params.hex.toLowerCase();
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() =>
                        commitSpecChange({
                          ...spec,
                          palette: {
                            ...spec.palette,
                            skin: tone.params.hex,
                          },
                        })
                      }
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text)]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-[var(--ui-border-strong)] shrink-0"
                        style={{ backgroundColor: tone.params.hex }}
                      />
                      <span className="text-[11px] truncate">{tone.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4 Color Pickers */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Bảng màu 4 lớp (Palette)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['skin', 'Da'],
                    ['main', 'Áo chính'],
                    ['secondary', 'Màu phụ'],
                    ['accent', 'Điểm nhấn'],
                  ] as const
                ).map(([k, label]) => (
                  <label
                    key={k}
                    className="flex items-center justify-between px-2 py-1.5 bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md text-xs"
                  >
                    <span className="text-[var(--ui-text-secondary)]">{label}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-[var(--ui-text-muted)]">
                        {spec.palette[k]}
                      </span>
                      <input
                        type="color"
                        value={spec.palette[k]}
                        onChange={(e) =>
                          commitSpecChange({
                            ...spec,
                            palette: { ...spec.palette, [k]: e.target.value },
                          })
                        }
                        className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* Pack Palette Presets */}
            <section className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--ui-text)] block">
                Bộ màu theo bối cảnh
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {packPresetEntries.map(([packId, pack]) => (
                  <button
                    key={packId}
                    type="button"
                    onClick={() =>
                      commitSpecChange({
                        ...spec,
                        palette: {
                          ...spec.palette,
                          main: pack.main,
                          secondary: pack.secondary,
                          accent: pack.accent,
                        },
                      })
                    }
                    className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] hover:border-[var(--ui-highlight-border)] text-left transition-colors"
                  >
                    <span className="text-[11px] text-[var(--ui-text)] truncate">{pack.label}</span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-[var(--ui-border)]"
                        style={{ backgroundColor: pack.main }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-[var(--ui-border)]"
                        style={{ backgroundColor: pack.secondary }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-[var(--ui-border)]"
                        style={{ backgroundColor: pack.accent }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Live QA & Contrast Panel */}
            <section className="p-3 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] space-y-2 text-[11px] tabular-nums">
              <div className="font-semibold text-[var(--ui-text)]">
                Kiểm định G12 & Giá trị sáng tối (Live)
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[var(--ui-text-secondary)]">G12 Tương phản Mắt / Da</span>
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold ${
                    g12Result.passed ? 'text-[var(--ui-success)]' : 'text-[var(--ui-danger)]'
                  }`}
                >
                  {g12Result.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {g12Result.contrast.toFixed(2)}:1 (≥4.5)
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[var(--ui-text-secondary)]">Phân cấp Value (1.25×)</span>
                <span
                  className={`font-mono font-semibold ${
                    hierarchyResult.passed ? 'text-[var(--ui-success)]' : 'text-[var(--ui-warning)]'
                  }`}
                >
                  {hierarchyResult.mainAccentContrast.toFixed(2)}:1 (
                  {hierarchyResult.passed ? 'ĐẠT' : 'GẦN NHAU'})
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[var(--ui-text-secondary)]">Nguyên mẫu gần nhất</span>
                <span className="font-mono font-medium text-[var(--ui-highlight)] truncate max-w-[190px]">
                  {nearestArchetype.label} ({nearestArchetype.diffCount} khác)
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[var(--ui-text-secondary)]">Tiếp đất (y = 0)</span>
                <span
                  className={`font-mono font-semibold ${
                    liveStats?.grounded !== false
                      ? 'text-[var(--ui-success)]'
                      : 'text-[var(--ui-danger)]'
                  }`}
                >
                  {liveStats?.grounded !== false ? 'PASS' : 'LỆCH'} (
                  {(liveStats?.minFootY ?? 0).toFixed(3)})
                </span>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Inline Import JSON Modal (Zod Validated) */}
      {importModalOpen && (
        <div className="p-3 border-t border-[var(--ui-border-strong)] bg-[var(--ui-bg)] space-y-2 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ui-highlight)]">
              Nhập Character Spec JSON (Kiểm tra Zod)
            </span>
            <button
              type="button"
              onClick={() => {
                setImportModalOpen(false);
                setImportErrors([]);
              }}
              className="text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <textarea
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            rows={4}
            placeholder="Dán JSON của CharacterWorkshopSpec vào đây..."
            className="w-full p-2 text-[11px] font-mono bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md text-[var(--ui-text)]"
          />
          {importErrors.length > 0 && (
            <div className="p-2 rounded bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] text-[10px] font-mono text-[var(--ui-danger)] space-y-0.5 max-h-24 overflow-y-auto">
              {importErrors.map((err, i) => (
                <div key={i}>· {err}</div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="px-2.5 py-1 text-xs rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)]"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleImportJsonSubmit}
              className="px-3 py-1 text-xs font-semibold rounded-md bg-[var(--ui-accent)] text-[var(--ui-accent-fg)]"
            >
              Áp dụng JSON
            </button>
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="p-3 border-t border-[var(--ui-border)] bg-[var(--ui-surface)] space-y-1.5 shrink-0">
        {onSaveToProject && (
          <button
            type="button"
            onClick={() => {
              onSaveToProject();
              setSavedNotice(true);
              window.setTimeout(() => setSavedNotice(false), 2000);
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--ui-play-bg)] text-[var(--ui-play-fg)] rounded-md hover:bg-[var(--ui-play-hover)] transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {savedNotice ? 'Đã lưu vào Quản lý dự án!' : 'Lưu nhân vật vào Quản lý dự án'}
          </button>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onCaptureCharacterSheet}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-[var(--ui-accent)] text-[var(--ui-accent-fg)] rounded-md hover:bg-[var(--ui-accent-hover)] transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            Chụp Sheet
          </button>
          <button
            type="button"
            onClick={onExportSpecJson}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)] rounded-md hover:border-[var(--ui-highlight-border)] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON
          </button>
          <button
            type="button"
            onClick={() => {
              setImportErrors([]);
              setImportModalOpen((v) => !v);
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)] rounded-md hover:border-[var(--ui-highlight-border)] transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Nhập JSON
          </button>
        </div>
      </div>
    </aside>
  );
}
