import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import {
  ANIMATION_STATE_LABELS,
  ASSET_LIBRARY_CATEGORIES,
  createCustomStudioAsset,
  sanitizeSvgMarkup,
  type AssetAnimationState,
  type AssetFacing,
  type AssetLibraryCategory,
  type StudioAsset,
} from '../studio/assetLibrary';
import { drawStudioAssetOnCanvas } from '../studio/assetRenderer';

interface GeneratedVariantPayload {
  label: string;
  svgCode: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

interface GeneratedAssetResponse {
  name: string;
  description: string;
  subCategory: string;
  tags: string[];
  recommendedAnimations: AssetAnimationState[];
  recommendedInteractions: string[];
  variants: GeneratedVariantPayload[];
}

interface AiAssetGeneratorModalProps {
  defaultCategory: AssetLibraryCategory;
  onConfirmSave: (asset: StudioAsset) => void;
  onClose: () => void;
}

const QUICK_PROMPTS: readonly { label: string; category: AssetLibraryCategory; prompt: string }[] = [
  {
    label: 'Chó Corgi đội nón lá',
    category: 'animals',
    prompt: 'Chú chó Corgi vàng dễ thương đội nón lá Việt Nam nhỏ, biểu cảm vui vẻ',
  },
  {
    label: 'Xe đạp giao hàng',
    category: 'vehicles',
    prompt: 'Xe đạp giao hàng màu xanh có giỏ chở đồ phía sau, chi tiết sắc nét',
  },
  {
    label: 'Máy pha cà phê cổ',
    category: 'equipment',
    prompt: 'Máy pha cà phê espresso vintage bằng đồng có đồng hồ áp suất và tách nhỏ',
  },
  {
    label: 'Chậu hoa hướng dương',
    category: 'plants',
    prompt: 'Chậu đất nung trồng bông hoa hướng dương nở rộ rực rỡ',
  },
];

export function AiAssetGeneratorModal({
  defaultCategory,
  onConfirmSave,
  onClose,
}: AiAssetGeneratorModalProps) {
  const [prompt, setPrompt] = useState('');
  const [category, setCategory] = useState<AssetLibraryCategory>(defaultCategory);
  const [facing, setFacing] = useState<AssetFacing>('right');
  const [variantCount, setVariantCount] = useState<number>(2);
  const [selectedAnims, setSelectedAnims] = useState<AssetAnimationState[]>(['idle', 'interact']);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Staged preview before explicit user confirmation (NEVER auto-saved!)
  const [stagedAsset, setStagedAsset] = useState<StudioAsset | null>(null);
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);
  const [previewAnim, setPreviewAnim] = useState<AssetAnimationState>('idle');
  const [editName, setEditName] = useState('');
  const [editTags, setEditTags] = useState('');
  const [imageTick, setImageTick] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!stagedAsset || !previewCanvasRef.current) return;
    let rafId = 0;
    let frame = 0;
    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderLoop = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const variant = stagedAsset.variants[activeVariantIdx];
      drawStudioAssetOnCanvas(ctx, stagedAsset, canvas.width / 2, canvas.height / 2, 190, 190, {
        state: previewAnim,
        facing,
        variantId: variant?.id,
        frame,
        fps: 24,
        onImageLoaded: () => setImageTick((v) => v + 1),
      });
      frame += 1;
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [stagedAsset, activeVariantIdx, previewAnim, facing, imageTick]);

  const toggleAnim = (anim: AssetAnimationState) => {
    setSelectedAnims((prev) =>
      prev.includes(anim)
        ? prev.length > 1
          ? prev.filter((a) => a !== anim)
          : prev
        : [...prev, anim]
    );
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setErrorMsg('Vui lòng nhập mô tả tài nguyên cần tạo.');
      return;
    }
    setIsGenerating(true);
    setErrorMsg(null);
    setStagedAsset(null);

    try {
      const res = await fetch('/api/assets/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          category,
          style: '2d_cartoon',
          facing,
          variantCount,
          animations: selectedAnims,
          transparentBackground: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Lỗi máy chủ (${res.status})`);
      }

      const payload = data as GeneratedAssetResponse;
      if (!payload.variants || payload.variants.length === 0) {
        throw new Error('AI không trả về biến thể đồ họa hợp lệ. Vui lòng thử lại với mô tả cụ thể hơn.');
      }

      const safeVariants = payload.variants
        .map((v, idx) => ({
          id: `ai_v_${idx + 1}`,
          label: v.label || `Biến thể ${idx + 1}`,
          primaryColor: v.primaryColor || '#e07b39',
          secondaryColor: v.secondaryColor || '#334155',
          accentColor: v.accentColor || '#ffd84a',
          svgCode: sanitizeSvgMarkup(v.svgCode),
        }))
        .filter((v) => v.svgCode.length > 0);

      if (safeVariants.length === 0) {
        throw new Error('Đồ họa SVG tạo ra không hợp lệ. Vui lòng bấm Tạo lại.');
      }

      const primaryVar = safeVariants[0]!;
      const draft = createCustomStudioAsset({
        name: payload.name || prompt.trim().slice(0, 40),
        description: payload.description || prompt.trim(),
        category,
        subCategory: payload.subCategory || 'AI Generated',
        style: '2d_cartoon',
        tags: payload.tags?.length ? payload.tags : ['ai', category],
        sourceKind: 'svg',
        svgCode: primaryVar.svgCode,
        primaryColor: primaryVar.primaryColor,
        secondaryColor: primaryVar.secondaryColor,
        accentColor: primaryVar.accentColor,
        transparency: true,
        facing,
        animationList:
          payload.recommendedAnimations?.length > 0
            ? payload.recommendedAnimations
            : selectedAnims,
        interactionList: payload.recommendedInteractions ?? ['pick_up', 'interact'],
        variants: safeVariants,
        source: 'ai',
        extraMeta: {
          'Nguồn AI': 'Gemini Vector/SVG Studio',
          'Nền trong suốt': 'Có (Alpha 100%)',
          'Hướng nhìn': facing,
        },
      });

      setStagedAsset(draft);
      setActiveVariantIdx(0);
      setPreviewAnim(draft.animationList[0] ?? 'idle');
      setEditName(draft.name);
      setEditTags(draft.tags.join(', '));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ AI tạo tài nguyên.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmSave = () => {
    if (!stagedAsset) return;
    const chosenVar = stagedAsset.variants[activeVariantIdx] ?? stagedAsset.variants[0];
    const finalAsset: StudioAsset = {
      ...stagedAsset,
      name: editName.trim() || stagedAsset.name,
      tags: editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      svgCode: chosenVar?.svgCode || stagedAsset.svgCode,
      primaryColor: chosenVar?.primaryColor || stagedAsset.primaryColor,
      secondaryColor: chosenVar?.secondaryColor || stagedAsset.secondaryColor,
      accentColor: chosenVar?.accentColor || stagedAsset.accentColor,
      updatedAt: new Date().toISOString(),
    };
    onConfirmSave(finalAsset);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[var(--ui-surface)] border border-[var(--ui-border-strong)] rounded-xl ui-panel-shadow flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--ui-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--ui-highlight)]" />
            <h2 className="font-display text-base font-semibold text-[var(--ui-text)]">
              Tạo vật thể / đạo cụ mới bằng AI (Nền trong suốt)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ tạo AI"
            className="p-1.5 rounded-md text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Form */}
          <div className="lg:col-span-6 p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-[var(--ui-border)] text-xs">
            <div className="space-y-1.5">
              <label className="font-medium text-[var(--ui-text)] block">
                Mô tả tài nguyên cần tạo (Prompt)
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ví dụ: Con mèo mướp nằm cuộn tròn trên gối đỏ, chi tiết rõ nét..."
                className="w-full p-2.5 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)] placeholder:text-[var(--ui-text-muted)] focus:outline-none focus:border-[var(--ui-accent)]"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => {
                      setPrompt(q.prompt);
                      setCategory(q.category);
                    }}
                    className="px-2 py-1 text-[11px] rounded bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)]"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-[var(--ui-text-secondary)] block">
                Nhóm tài nguyên
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetLibraryCategory)}
                className="w-full px-2.5 py-2 rounded-md bg-[var(--ui-surface-2)] border border-[var(--ui-border)] text-[var(--ui-text)]"
              >
                {ASSET_LIBRARY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelVi}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium text-[var(--ui-text-secondary)] block">
                  Góc nhìn / Hướng
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['right', 'Phải'],
                      ['left', 'Trái'],
                      ['front', 'Trước'],
                      ['back', 'Sau'],
                    ] as const
                  ).map(([dir, lbl]) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setFacing(dir)}
                      className={`py-1.5 rounded border text-[11px] font-medium ${
                        facing === dir
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-[var(--ui-text-secondary)] block">
                  Số biến thể tạo ({variantCount})
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setVariantCount(n)}
                      className={`py-1.5 rounded border text-[11px] font-medium ${
                        variantCount === n
                          ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                          : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                      }`}
                    >
                      {n} mẫu
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-[var(--ui-text-secondary)] block">
                Trạng thái hoạt ảnh mong muốn
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['idle', 'move', 'walk', 'jump', 'rotate', 'interact', 'activate'] as const).map(
                  (anim) => {
                    const active = selectedAnims.includes(anim);
                    return (
                      <button
                        key={anim}
                        type="button"
                        onClick={() => toggleAnim(anim)}
                        className={`px-2 py-1 rounded border text-[11px] ${
                          active
                            ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)] font-semibold'
                            : 'bg-[var(--ui-surface-2)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                        }`}
                      >
                        {ANIMATION_STATE_LABELS[anim]}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-md bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] text-[var(--ui-danger)]">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerate}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md font-semibold text-xs text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] disabled:opacity-60 transition-colors"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tạo tài nguyên bằng AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Tạo bản xem trước bằng AI
                </>
              )}
            </button>
          </div>

          {/* Right Staging Preview (Explicit Confirmation Before Save) */}
          <div className="lg:col-span-6 p-5 flex flex-col justify-between gap-4 bg-[var(--ui-bg)] text-xs">
            {stagedAsset ? (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--ui-text)]">
                      Xem trước kết quả (Chưa lưu vào thư viện)
                    </span>
                    <span className="text-[11px] font-mono text-[var(--ui-success)]">
                      Nền trong suốt SVG
                    </span>
                  </div>

                  {/* Checkerboard Preview Canvas */}
                  <div
                    className="w-full h-56 rounded-lg border border-[var(--ui-border-strong)] flex items-center justify-center overflow-hidden"
                    style={{
                      backgroundImage:
                        'repeating-conic-gradient(rgba(148,163,184,0.18) 0% 25%, transparent 0% 50%)',
                      backgroundSize: '18px 18px',
                    }}
                  >
                    <canvas ref={previewCanvasRef} width={280} height={220} />
                  </div>

                  {/* Variant Switcher */}
                  {stagedAsset.variants.length > 1 && (
                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--ui-text-muted)]">
                        Chọn biến thể giữ làm mặc định:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {stagedAsset.variants.map((v, idx) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setActiveVariantIdx(idx)}
                            className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                              activeVariantIdx === idx
                                ? 'bg-[var(--ui-accent-bg)] border-[var(--ui-accent-border)] text-[var(--ui-highlight)]'
                                : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preview Animation Switcher */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--ui-text-muted)] mr-1">Thử chuyển động:</span>
                    {stagedAsset.animationList.map((anim) => (
                      <button
                        key={anim}
                        type="button"
                        onClick={() => setPreviewAnim(anim)}
                        className={`px-2 py-0.5 rounded border text-[11px] ${
                          previewAnim === anim
                            ? 'bg-[var(--ui-highlight-bg)] border-[var(--ui-highlight-border)] text-[var(--ui-highlight)]'
                            : 'bg-[var(--ui-surface)] border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                        }`}
                      >
                        {anim}
                      </button>
                    ))}
                  </div>

                  {/* Editable Name & Tags before saving */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">
                        Tên lưu trong thư viện
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[var(--ui-text-muted)] block mb-1">
                        Thẻ tìm kiếm (cách nhau dấu phẩy)
                      </label>
                      <input
                        type="text"
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded bg-[var(--ui-surface)] border border-[var(--ui-border)] text-[var(--ui-text)]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-[var(--ui-border)]">
                  <button
                    type="button"
                    onClick={() => setStagedAsset(null)}
                    className="px-3 py-2 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface)] text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)]"
                  >
                    Hủy bản này
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSave}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)]"
                  >
                    <Check className="w-4 h-4" />
                    Xác nhận lưu vào thư viện dùng chung
                  </button>
                </div>
              </>
            ) : (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-2 text-[var(--ui-text-muted)] px-6">
                <Sparkles className="w-8 h-8 opacity-40" />
                <p className="text-sm font-medium text-[var(--ui-text-secondary)]">
                  Bản xem trước sẽ xuất hiện tại đây
                </p>
                <p className="text-xs leading-relaxed">
                  Tài nguyên AI tạo ra luôn hiển thị trên nền trong suốt để bạn kiểm tra, đổi biến thể và chạy thử hoạt ảnh trước khi bấm xác nhận lưu vào thư viện.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
