import { Download, Image as ImageIcon, CheckSquare, Square, X } from 'lucide-react';
import type { ReleasePackageBundle } from '../../pipeline/packager';
import { formatQaReportMarkdown } from '../../pipeline/qaEngine';
import type { QaReport } from '../../studio-core/src/schemas';

interface ExportPackageDrawerProps {
  pkg: ReleasePackageBundle;
  qaReport: QaReport;
  thumbnailDataUrl: string | null;
  onGenerateThumbnail: () => void;
  onDownloadTextFile: (filename: string, content: string) => void;
  onDownloadDataUrl: (filename: string, dataUrl: string) => void;
  onClose: () => void;
}

export function ExportPackageDrawer({
  pkg,
  qaReport,
  thumbnailDataUrl,
  onGenerateThumbnail,
  onDownloadTextFile,
  onDownloadDataUrl,
  onClose,
}: ExportPackageDrawerProps) {
  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[#141210] border-t border-white/10 flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2eb]">
            Gói Đăng Tải & Thumbnail 1280×720
          </h2>
          <p className="text-xs text-[#9c9286] mt-0.5 font-mono">
            Tag phát hành: {pkg.versionTag} · Tiêu đề {pkg.youtube.title.length}/100 ký tự
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              onDownloadTextFile(`${pkg.slug}_release-note.md`, pkg.releaseNoteMarkdown)
            }
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6cec2] bg-[#24201c] hover:bg-[#302a25] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Tải release-note.md
          </button>
          <button
            type="button"
            onClick={() =>
              onDownloadTextFile(`${pkg.slug}_qa-report.md`, formatQaReportMarkdown(qaReport))
            }
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6cec2] bg-[#24201c] hover:bg-[#302a25] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Tải qa-report.md
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng xuất gói"
            className="p-2 text-[#9c9286] hover:text-[#f5f2eb] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Column 1: Thumbnail 1280x720 + File Manifest */}
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-semibold text-[#f5f2eb]">
                Thumbnail chuẩn YouTube (1280×720)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGenerateThumbnail}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141210] bg-[#f97316] hover:bg-[#ea580c] rounded-md transition-colors whitespace-nowrap"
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
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#f5f2eb] bg-[#24201c] hover:bg-[#302a25] rounded-md transition-colors whitespace-nowrap"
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
                className="w-full aspect-[16/9] rounded-lg border border-white/10 object-cover"
              />
            ) : (
              <div className="w-full aspect-[16/9] rounded-lg border border-dashed border-white/15 bg-[#181512] flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm text-[#d6cec2]">
                  Nhấn "Dựng từ khung hiện tại" để xuất thumbnail 1280×720 kèm chữ tiêu đề.
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-white/10 pt-5">
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb] mb-3">
              Quy ước đặt tên tệp sản phẩm
            </h3>
            <ul className="space-y-1.5 text-xs font-mono text-[#c2b9ad]">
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
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb] mb-2">
              Tiêu đề & Mô tả đăng tải
            </h3>
            <div className="bg-[#1a1714] border border-white/10 rounded-lg p-4 space-y-3">
              <div>
                <div className="text-[11px] text-[#9c9286]">Tiêu đề (&lt; 100 ký tự)</div>
                <div className="text-sm font-medium text-[#f5f2eb] mt-0.5">
                  {pkg.youtube.title}
                </div>
              </div>
              <div className="border-t border-white/10 pt-3">
                <div className="text-[11px] text-[#9c9286] mb-1">Mô tả & Mục lục phân cảnh</div>
                <pre className="text-xs font-mono text-[#c2b9ad] whitespace-pre-wrap leading-relaxed">
                  {pkg.youtube.description}
                </pre>
              </div>
              <div className="border-t border-white/10 pt-3">
                <div className="text-[11px] text-[#9c9286]">Từ khóa</div>
                <div className="text-xs text-[#d6cec2] mt-1">
                  {pkg.youtube.tags.join(' · ')}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb] mb-2">
              Checklist tuân thủ & khai báo nội dung tổng hợp (M9)
            </h3>
            <div className="space-y-2">
              {pkg.youtube.syntheticDisclosureChecklist.map((row) => (
                <div
                  key={row.item}
                  className="flex items-start gap-2.5 text-xs text-[#d6cec2] bg-[#1a1714] border border-white/10 rounded-md px-3.5 py-2.5"
                >
                  {row.checked ? (
                    <CheckSquare className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" />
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
