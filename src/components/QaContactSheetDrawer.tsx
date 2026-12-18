import { useState } from 'react';
import { Camera, Check, CheckCircle2, AlertCircle, Clock, X } from 'lucide-react';
import type { QaReport } from '../../studio-core/src/schemas';
import type { ContactSheetStill } from './StudioViewport3D';

interface QaContactSheetDrawerProps {
  report: QaReport;
  stills: ContactSheetStill[];
  isCapturingSheet: boolean;
  onGenerateContactSheet: () => void;
  onApproveMutedPreview: () => void;
  onJumpToShotId: (shotId: string) => void;
  onClose: () => void;
}

type GateFilter = 'all' | 'prod' | 'v2';

export function QaContactSheetDrawer({
  report,
  stills,
  isCapturingSheet,
  onGenerateContactSheet,
  onApproveMutedPreview,
  onJumpToShotId,
  onClose,
}: QaContactSheetDrawerProps) {
  const [filter, setFilter] = useState<GateFilter>('all');

  const visibleGates = report.gates.filter((g) => {
    const num = Number(g.gate.slice(1));
    if (filter === 'prod') return num <= 9;
    if (filter === 'v2') return num >= 10;
    return true;
  });

  const passCount = report.gates.filter((g) => g.status === 'pass').length;

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[#141210] border-t border-white/10 flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2eb]">
            Kiểm duyệt QA 21 Cổng & Contact Sheet
          </h2>
          <p className="text-xs text-[#9c9286] mt-0.5 tabular-nums">
            {passCount}/{report.gates.length} cổng đạt tự động · {report.passed_shots}/
            {report.total_shots} shot đạt · Mix {report.measured_lufs.toFixed(1)} LUFS /{' '}
            {report.measured_true_peak_dbtp.toFixed(1)} dBTP
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onApproveMutedPreview}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6cec2] bg-[#24201c] hover:bg-[#302a25] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            Duyệt Gate 5 (Tắt tiếng)
          </button>
          <button
            type="button"
            onClick={onGenerateContactSheet}
            disabled={isCapturingSheet}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#141210] bg-[#ffd84a] hover:bg-[#facc15] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            {isCapturingSheet ? 'Đang chụp...' : 'Chụp Contact Sheet'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng QA"
            className="p-2 text-[#9c9286] hover:text-[#f5f2eb] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-8">
        {/* 21-Gate Audit Table */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb]">
              Bảng kiểm duyệt G1–G9 (Sản xuất) & G10–G21 (3D–2D Toon v2)
            </h3>
            <div className="flex items-center p-0.5 bg-[#1e1a17] border border-white/10 rounded-md text-xs">
              {(
                [
                  ['all', `Tất cả (${report.gates.length})`],
                  ['prod', 'Sản xuất (G1–G9)'],
                  ['v2', 'Toon & Tương tác (G10–G21)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`px-3 py-1 rounded transition-colors ${
                    filter === id
                      ? 'bg-[#f97316] text-[#141210] font-semibold'
                      : 'text-[#b8afa3] hover:text-[#f5f2eb]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-white/10 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#1a1714] text-[#9c9286] border-b border-white/10">
                  <th className="py-2.5 px-4 font-medium w-16">Cổng</th>
                  <th className="py-2.5 px-4 font-medium w-60">Hạng mục</th>
                  <th className="py-2.5 px-4 font-medium w-24">Loại</th>
                  <th className="py-2.5 px-4 font-medium w-32">Kết quả</th>
                  <th className="py-2.5 px-4 font-medium">Chi tiết đo đạc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {visibleGates.map((g) => (
                  <tr key={g.gate} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#ffd84a]">
                      {g.gate}
                    </td>
                    <td className="py-2.5 px-4 text-[#f5f2eb] font-medium">{g.name}</td>
                    <td className="py-2.5 px-4 text-[#9c9286]">{g.kind}</td>
                    <td className="py-2.5 px-4">
                      {g.status === 'pass' && (
                        <span className="inline-flex items-center gap-1.5 text-[#4ade80] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đạt
                        </span>
                      )}
                      {g.status === 'fix' && (
                        <span className="inline-flex items-center gap-1.5 text-[#f87171] font-medium">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Cần sửa
                        </span>
                      )}
                      {g.status === 'needs_review' && (
                        <span className="inline-flex items-center gap-1.5 text-[#fbbf24] font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          Chờ duyệt
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[#c2b9ad]">{g.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Mobile-Scale Contact Sheet (Gate 4 visual check at ~390px) */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb]">
              Contact Sheet ảnh tĩnh cỡ điện thoại (Gate 4 & Gate 17)
            </h3>
            <span className="text-xs text-[#9c9286]">
              Kiểm tra độ rõ silhouette, khuôn mặt 3D, nét viền màn hình và tương phản
            </span>
          </div>

          {stills.length === 0 ? (
            <div className="border border-dashed border-white/15 rounded-lg py-12 px-6 text-center bg-[#181512]">
              <p className="text-sm text-[#d6cec2]">
                Chưa có ảnh Contact Sheet cho kế hoạch hiện tại.
              </p>
              <p className="text-xs text-[#8f857a] mt-1">
                Nhấn "Chụp Contact Sheet" để dựng ảnh đại diện từng shot trực tiếp từ engine 3D.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {stills.map((s) => (
                <button
                  key={s.shotId}
                  type="button"
                  onClick={() => {
                    onJumpToShotId(s.shotId);
                    onClose();
                  }}
                  className="text-left border border-white/10 rounded-lg overflow-hidden bg-[#1a1714] hover:border-[#f97316]/60 transition-colors"
                >
                  <img
                    src={s.dataUrl}
                    alt={`Shot ${s.shotId} — ${s.env}`}
                    className="w-full aspect-[16/9] object-cover bg-[#0f0d0c]"
                  />
                  <div className="p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#ffd84a]">{s.shotId}</span>
                      <span className="text-[#9c9286]">{s.env}</span>
                    </div>
                    <div className="mt-1 text-[#b8afa3]">
                      {s.cameraIntent} · {s.action}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
