import { useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Square,
  X,
} from 'lucide-react';
import type { ReleasePackageBundle } from '../../pipeline/packager';
import { formatQaReportMarkdown } from '../../pipeline/qaEngine';
import type { QaReport } from '../../studio-core/src/schemas';
import type { CaptionStyleId } from '../studio/karaokeCaption';
import { CaptionStylePicker } from './CaptionStylePicker';
import type { RenderedEpisodeVideo, VideoRenderProgress } from './StudioViewport3D';

interface ExportPackageDrawerProps {
  pkg: ReleasePackageBundle;
  qaReport: QaReport;
  thumbnailDataUrl: string | null;
  renderedVideo: RenderedEpisodeVideo | null;
  isRenderingVideo: boolean;
  videoProgress: VideoRenderProgress | null;
  captionStyle: CaptionStyleId;
  onChangeCaptionStyle: (next: CaptionStyleId) => void;
  onGenerateThumbnail: () => void;
  onRenderFullVideo: (fps: 24 | 30 | 60) => void;
  onCancelRenderVideo: () => void;
  onDownloadTextFile: (filename: string, content: string) => void;
  onDownloadDataUrl: (filename: string, dataUrl: string) => void;
  onClose: () => void;
}

export function ExportPackageDrawer({
  pkg,
  qaReport,
  thumbnailDataUrl,
  renderedVideo,
  isRenderingVideo,
  videoProgress,
  captionStyle,
  onChangeCaptionStyle,
  onGenerateThumbnail,
  onRenderFullVideo,
  onCancelRenderVideo,
  onDownloadTextFile,
  onDownloadDataUrl,
  onClose,
}: ExportPackageDrawerProps) {
  const [copiedField, setCopiedField] = useState<'title' | 'desc' | null>(null);
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(60);

  const handleCopyText = async (field: 'title' | 'desc', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } catch {
      // Ignore clipboard denial in restricted iframe
    }
  };

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[var(--ui-bg)] border-t border-[var(--ui-border)] flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--ui-text)]">
            Gói Đăng Tải, Video 3D & Thumbnail 1280×720
          </h2>
          <p className="text-xs text-[var(--ui-text-muted)] mt-0.5 font-mono tabular-nums">
            Tag phát hành: {pkg.versionTag} · Tiêu đề {pkg.youtube.title.length}/100 ký tự
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() =>
              onDownloadTextFile(`${pkg.slug}_release-note.md`, pkg.releaseNoteMarkdown)
            }
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Tải release-note.md
          </button>
          <button
            type="button"
            onClick={() =>
              onDownloadTextFile(`${pkg.slug}_qa-report.md`, formatQaReportMarkdown(qaReport))
            }
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Tải qa-report.md
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng xuất gói"
            className="p-2 text-[var(--ui-text-muted)] hover:text-[var(--ui-text)] hover:bg-[var(--ui-surface-2)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Column 1: Generated 3D Video + Thumbnail 1280x720 + File Manifest */}
        <div className="space-y-6">
          <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[var(--ui-text)]">
                Video 3D xuất từ kịch bản (MP4 / 60fps)
              </h3>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Tốc độ khung hình xuất video"
                  value={exportFps}
                  disabled={isRenderingVideo}
                  onChange={(e) => setExportFps(Number(e.target.value) as 24 | 30 | 60)}
                  className="bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded-md px-2 py-1.5 text-xs text-[var(--ui-text)] focus:outline-none focus:border-[var(--ui-accent)]"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
                {isRenderingVideo ? (
                  <button
                    type="button"
                    onClick={onCancelRenderVideo}
                    className="px-3 py-1.5 text-xs font-semibold text-[var(--ui-danger)] bg-[var(--ui-danger-bg)] border border-[var(--ui-danger-border)] rounded-md transition-colors whitespace-nowrap"
                  >
                    Hủy ({videoProgress?.percent ?? 0}%)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRenderFullVideo(exportFps)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Sinh Video {exportFps}fps
                  </button>
                )}
                {renderedVideo && (
                  <button
                    type="button"
                    onClick={() => onDownloadDataUrl(renderedVideo.filename, renderedVideo.url)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--ui-play-fg)] bg-[var(--ui-play-bg)] hover:bg-[var(--ui-play-hover)] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải Video
                  </button>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--ui-border)]">
              <CaptionStylePicker
                value={captionStyle}
                onChange={onChangeCaptionStyle}
                disabled={isRenderingVideo}
                compact
              />
            </div>

            {isRenderingVideo && videoProgress && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-mono text-[var(--ui-text-secondary)] tabular-nums">
                  <span>
                    {videoProgress.shotId} · {videoProgress.env}
                  </span>
                  <span>
                    {videoProgress.frame}/{videoProgress.totalFrames} ({videoProgress.percent}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--ui-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--ui-accent)] transition-all duration-150"
                    style={{ width: `${videoProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {renderedVideo ? (
              <video
                key={renderedVideo.url}
                src={renderedVideo.url}
                controls
                playsInline
                className="w-full max-h-64 rounded-md border border-[var(--ui-border)] bg-[#0d0b0a]"
              />
            ) : (
              <p className="text-xs text-[var(--ui-text-muted)] leading-relaxed">
                Nhấn &quot;Sinh Video FULL 16:9&quot; để dựng tệp video 3D hoàn chỉnh kèm phụ đề từ
                kịch bản hiện tại.
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display text-sm font-semibold text-[var(--ui-text)]">
                Thumbnail chuẩn YouTube (1280×720)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGenerateThumbnail}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--ui-accent-fg)] bg-[var(--ui-accent)] hover:bg-[var(--ui-accent-hover)] rounded-md transition-colors whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Dựng từ khung hiện tại
                </button>
                {thumbnailDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onDownloadDataUrl(`${pkg.slug}_thumb_1280x720.png`, thumbnailDataUrl)
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ui-text)] bg-[var(--ui-surface-2)] hover:bg-[var(--ui-surface-hover)] border border-[var(--ui-border)] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải PNG
                  </button>
                )}
              </div>
            </div>

            {thumbnailDataUrl ? (
              <img
                src={thumbnailDataUrl}
                alt="Thumbnail 1280x720"
                className="w-full aspect-[16/9] rounded-lg border border-[var(--ui-border)] object-cover"
              />
            ) : (
              <div className="w-full aspect-[16/9] rounded-lg border border-dashed border-[var(--ui-border-strong)] bg-[var(--ui-surface)] flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm text-[var(--ui-text-secondary)]">
                  Nhấn &quot;Dựng từ khung hiện tại&quot; để xuất thumbnail 1280×720 kèm chữ tiêu
                  đề.
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--ui-border)] pt-5">
            <h3 className="font-display text-sm font-semibold text-[var(--ui-text)] mb-3">
              Quy ước đặt tên tệp sản phẩm
            </h3>
            <ul className="space-y-1.5 text-xs font-mono text-[var(--ui-text-secondary)]">
              <li>FULL: {pkg.files.fullVideo}</li>
              {pkg.files.shorts.map((s, idx) => (
                <li key={s}>
                  Short {idx + 1}: {s}
                </li>
              ))}
              <li>Thumbnail: {pkg.files.thumbnail}</li>
              <li>Release note: {pkg.files.releaseNoteMd}</li>
            </ul>
          </div>
        </div>

        {/* Column 2: YouTube Metadata + Synthetic Content Disclosure Checklist */}
        <div className="space-y-6">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--ui-text)] mb-2">
              Tiêu đề & Mô tả đăng tải
            </h3>
            <div className="bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-lg p-4 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--ui-text-muted)]">
                    Tiêu đề (&lt; 100 ký tự)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('title', pkg.youtube.title)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded transition-colors"
                  >
                    {copiedField === 'title' ? (
                      <>
                        <Check className="w-3 h-3 text-[var(--ui-success)]" />
                        Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Chép tiêu đề
                      </>
                    )}
                  </button>
                </div>
                <div className="text-sm font-medium text-[var(--ui-text)] mt-1">
                  {pkg.youtube.title}
                </div>
              </div>
              <div className="border-t border-[var(--ui-border)] pt-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] text-[var(--ui-text-muted)]">
                    Mô tả & Mục lục phân cảnh
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('desc', pkg.youtube.description)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-[var(--ui-text-secondary)] hover:text-[var(--ui-highlight)] bg-[var(--ui-surface-2)] border border-[var(--ui-border)] rounded transition-colors"
                  >
                    {copiedField === 'desc' ? (
                      <>
                        <Check className="w-3 h-3 text-[var(--ui-success)]" />
                        Đã chép
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Chép mô tả
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-xs font-mono text-[var(--ui-text-secondary)] whitespace-pre-wrap leading-relaxed bg-[var(--ui-code-bg)] p-3 rounded border border-[var(--ui-border)]">
                  {pkg.youtube.description}
                </pre>
              </div>
              <div className="border-t border-[var(--ui-border)] pt-3">
                <div className="text-[11px] text-[var(--ui-text-muted)]">Từ khóa</div>
                <div className="text-xs text-[var(--ui-text-secondary)] mt-1">
                  {pkg.youtube.tags.join(' · ')}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--ui-text)] mb-2">
              Checklist tuân thủ & khai báo nội dung tổng hợp (M9)
            </h3>
            <div className="space-y-2">
              {pkg.youtube.syntheticDisclosureChecklist.map((row) => (
                <div
                  key={row.item}
                  className="flex items-start gap-2.5 text-xs text-[var(--ui-text-secondary)] bg-[var(--ui-surface)] border border-[var(--ui-border)] rounded-md px-3.5 py-2.5"
                >
                  {row.checked ? (
                    <CheckSquare className="w-4 h-4 text-[var(--ui-success)] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[var(--ui-warning)] shrink-0 mt-0.5" />
                  )}
                  <span>{row.item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
