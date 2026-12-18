import { useState } from 'react';
import { Camera, Check, CheckCircle2, AlertCircle, Clock, Play, X } from 'lucide-react';
import type { QaReport } from '../../studio-core/src/schemas';
import { CANONICAL_SCENE_IDS } from '../../studio-core/src/tokens/scene.tokens';
import { ALL_SCENE_SPECS_V3 } from '../scene/specs';
import { evaluateSceneGates, type SceneEvaluationSummary } from '../scene/qa/sceneGates';
import { evaluateCameraGates, type CameraSuiteReport } from '../camera/qa/cameraGates';
import type { ContactSheetStill } from './StudioViewport3D';

interface QaContactSheetDrawerProps {
  report: QaReport;
  activeSceneId: string;
  stills: ContactSheetStill[];
  isCapturingSheet: boolean;
  onGenerateContactSheet: () => void;
  onApproveMutedPreview: () => void;
  onJumpToShotId: (shotId: string) => void;
  onClose: () => void;
}

type GateFilter = 'all' | 'prod' | 'v2' | 'scene_v3' | 'camera_v3';

export function QaContactSheetDrawer({
  report,
  activeSceneId,
  stills,
  isCapturingSheet,
  onGenerateContactSheet,
  onApproveMutedPreview,
  onJumpToShotId,
  onClose,
}: QaContactSheetDrawerProps) {
  const [filter, setFilter] = useState<GateFilter>('all');
  const [v3SceneId, setV3SceneId] = useState<string>(
    (CANONICAL_SCENE_IDS as readonly string[]).includes(activeSceneId)
      ? activeSceneId
      : 'cafe_corner'
  );
  const [sceneAudit, setSceneAudit] = useState<SceneEvaluationSummary | null>(null);
  const [cameraAudit, setCameraAudit] = useState<CameraSuiteReport | null>(null);
  const [isRunningV3, setIsRunningV3] = useState(false);

  const visibleGates = report.gates.filter((g) => {
    const num = Number(g.gate.slice(1));
    if (filter === 'prod') return num <= 9;
    if (filter === 'v2') return num >= 10;
    return true;
  });

  const passCount = report.gates.filter((g) => g.status === 'pass').length;

  const handleRunV3Audit = (targetSceneId = v3SceneId) => {
    setIsRunningV3(true);
    window.setTimeout(() => {
      try {
        const sRes = evaluateSceneGates(targetSceneId, {
          timeOfDay: 'day',
          seed: 245,
          dressSeeds: 10,
          width: 160,
          height: 90,
        });
        const cRes = evaluateCameraGates({
          sceneIds: [targetSceneId],
          seed: 245,
        });
        setSceneAudit(sRes);
        setCameraAudit(cRes);
      } finally {
        setIsRunningV3(false);
      }
    }, 20);
  };

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[#141210] border-t border-white/10 flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2eb]">
            Kiểm duyệt QA 21 Cổng + Bối cảnh V3 (B-G1–B-G9) & Máy quay V3 (K-G1–K-G12)
          </h2>
          <p className="text-xs text-[#9c9286] mt-0.5 tabular-nums">
            {passCount}/{report.gates.length} cổng tập phim đạt · {report.passed_shots}/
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
        {/* Filter Tabs */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="font-display text-sm font-semibold text-[#f5f2eb]">
              {filter === 'scene_v3'
                ? 'Cổng kiểm định Bối cảnh V3 (B-G1–B-G9)'
                : filter === 'camera_v3'
                  ? 'Cổng kiểm định Máy quay V3 (K-G1–K-G12)'
                  : 'Bảng kiểm duyệt G1–G9 (Sản xuất) & G10–G21 (3D–2D Toon v2)'}
            </h3>
            <div className="flex flex-wrap items-center p-0.5 bg-[#1e1a17] border border-white/10 rounded-md text-xs">
              {(
                [
                  ['all', `Tập phim (${report.gates.length})`],
                  ['prod', 'G1–G9'],
                  ['v2', 'G10–G21'],
                  ['scene_v3', 'Bối cảnh (B-G1–9)'],
                  ['camera_v3', 'Máy quay (K-G1–12)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setFilter(id);
                    if ((id === 'scene_v3' || id === 'camera_v3') && !sceneAudit && !isRunningV3) {
                      handleRunV3Audit(v3SceneId);
                    }
                  }}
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

          {/* V3 Scene/Camera Audit Controls */}
          {(filter === 'scene_v3' || filter === 'camera_v3') && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3 bg-[#1a1714] border border-white/10 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#9c9286]">Kiểm định bối cảnh:</span>
                <select
                  aria-label="Chọn bối cảnh kiểm định V3"
                  value={v3SceneId}
                  onChange={(e) => {
                    setV3SceneId(e.target.value);
                    handleRunV3Audit(e.target.value);
                  }}
                  className="bg-[#24201c] text-[#f5f2eb] border border-white/10 rounded px-2.5 py-1 text-xs focus:outline-none focus:border-[#f97316]"
                >
                  {ALL_SCENE_SPECS_V3.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.titleVi} ({s.id})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={isRunningV3}
                onClick={() => handleRunV3Audit(v3SceneId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#f97316] hover:bg-[#ea580c] text-[#141210] font-semibold disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {isRunningV3 ? 'Đang đo thực tế...' : 'Chạy đo lại B-G & K-G'}
              </button>
            </div>
          )}

          {/* Episode 21-Gate Table */}
          {(filter === 'all' || filter === 'prod' || filter === 'v2') && (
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
          )}

          {/* Scene V3 Gates Table (B-G1..B-G9) */}
          {filter === 'scene_v3' && (
            <div className="border border-white/10 rounded-lg overflow-hidden">
              {!sceneAudit ? (
                <div className="p-8 text-center text-xs text-[#9c9286]">
                  {isRunningV3 ? 'Đang chạy bộ kiểm định B-G1…B-G9...' : 'Nhấn "Chạy đo lại B-G & K-G" để đo bối cảnh.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#1a1714] text-[#9c9286] border-b border-white/10">
                      <th className="py-2.5 px-4 font-medium w-20">Cổng</th>
                      <th className="py-2.5 px-4 font-medium w-64">Hạng mục</th>
                      <th className="py-2.5 px-4 font-medium w-32">Đo được</th>
                      <th className="py-2.5 px-4 font-medium w-28">Ngưỡng</th>
                      <th className="py-2.5 px-4 font-medium w-24">Kết quả</th>
                      <th className="py-2.5 px-4 font-medium">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sceneAudit.gates.map((g) => (
                      <tr key={g.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#ffd84a]">
                          {g.id}
                        </td>
                        <td className="py-2.5 px-4 text-[#f5f2eb] font-medium">{g.title}</td>
                        <td className="py-2.5 px-4 font-mono text-[#d6cec2]">{g.value}</td>
                        <td className="py-2.5 px-4 font-mono text-[#9c9286]">{g.threshold}</td>
                        <td className="py-2.5 px-4">
                          {g.passed ? (
                            <span className="inline-flex items-center gap-1.5 text-[#4ade80] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Đạt
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[#f87171] font-medium">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Lỗi
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-[#c2b9ad]">{g.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Camera V3 Gates Table (K-G1..K-G12) */}
          {filter === 'camera_v3' && (
            <div className="border border-white/10 rounded-lg overflow-hidden">
              {!cameraAudit ? (
                <div className="p-8 text-center text-xs text-[#9c9286]">
                  {isRunningV3 ? 'Đang chạy bộ kiểm định K-G1…K-G12...' : 'Nhấn "Chạy đo lại B-G & K-G" để đo máy quay.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#1a1714] text-[#9c9286] border-b border-white/10">
                      <th className="py-2.5 px-4 font-medium w-20">Cổng</th>
                      <th className="py-2.5 px-4 font-medium w-64">Hạng mục</th>
                      <th className="py-2.5 px-4 font-medium w-32">Đo được</th>
                      <th className="py-2.5 px-4 font-medium w-28">Ngưỡng</th>
                      <th className="py-2.5 px-4 font-medium w-24">Kết quả</th>
                      <th className="py-2.5 px-4 font-medium">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {cameraAudit.gates.map((g) => (
                      <tr key={g.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#ffd84a]">
                          {g.id}
                        </td>
                        <td className="py-2.5 px-4 text-[#f5f2eb] font-medium">{g.title}</td>
                        <td className="py-2.5 px-4 font-mono text-[#d6cec2]">{g.value}</td>
                        <td className="py-2.5 px-4 font-mono text-[#9c9286]">{g.threshold}</td>
                        <td className="py-2.5 px-4">
                          {g.passed ? (
                            <span className="inline-flex items-center gap-1.5 text-[#4ade80] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Đạt
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[#f87171] font-medium">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Lỗi
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-[#c2b9ad]">{g.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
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
