import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Shuffle,
  Square,
  Star,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { ParsedScript } from '../../studio-core/src/schemas';
import type { TtsAudioMap, TtsLineAudioEntry } from '../studio/lipSync';
import {
  autoAssignVoicesByGender,
  inferCharacterGender,
  isStarredVoice,
  sortVoicesByPriority,
} from '../studio/voiceAssigner';

export interface VieNeuVoice {
  id: string;
  name: string;
  gender: string;
  region: string;
  style: string;
  featured: number;
  description: string;
  engine: string;
  sample_rate: number;
}

export interface TtsStatus {
  pythonAvailable: boolean;
  localPackageAvailable: boolean;
  workerRunning: boolean;
  voicesCount: number;
  defaultVoice: string;
  engine: string;
  sampleRate: number;
}

interface VoiceStudioDrawerProps {
  parsedScript: ParsedScript | null;
  ttsAudioMap: TtsAudioMap;
  voices?: VieNeuVoice[];
  loadingVoices?: boolean;
  ttsStatus?: TtsStatus | null;
  voicesError?: string | null;
  defaultVoice?: string;
  onChangeDefaultVoice?: (voiceId: string) => void;
  speakerVoices?: Record<string, string>;
  onChangeSpeakerVoice?: (speakerId: string, voiceId: string) => void;
  onRandomizeSpeakerVoices?: () => void;
  onResetAutoSpeakerVoices?: () => void;
  onUpdateTtsAudioMap: (next: TtsAudioMap) => void;
  onAppendDialogueLine: (speakerId: string, text: string) => void;
  onOpenVideoExport: () => void;
  onClose: () => void;
}

const EMOTION_TAGS = ['[cười nhẹ]', '[thở dài]', '[nhấn mạnh]', '[ngập ngừng]', '[thì thầm]', '[cười]'];

export function VoiceStudioDrawer({
  parsedScript,
  ttsAudioMap,
  voices: sharedVoices,
  loadingVoices: sharedLoadingVoices,
  ttsStatus: sharedStatus,
  voicesError: sharedVoicesError,
  defaultVoice: sharedDefaultVoice,
  onChangeDefaultVoice,
  speakerVoices: sharedSpeakerVoices,
  onChangeSpeakerVoice,
  onRandomizeSpeakerVoices,
  onResetAutoSpeakerVoices,
  onUpdateTtsAudioMap,
  onAppendDialogueLine,
  onOpenVideoExport,
  onClose,
}: VoiceStudioDrawerProps) {
  const [tab, setTab] = useState<'script' | 'single'>('script');
  const [localVoices, setLocalVoices] = useState<VieNeuVoice[]>([]);
  const [localStatus, setLocalStatus] = useState<TtsStatus | null>(null);
  const [localLoadingVoices, setLocalLoadingVoices] = useState(!sharedVoices);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | 'Bắc' | 'Trung' | 'Nam'>('all');
  const [localDefaultVoice, setLocalDefaultVoice] = useState<string>('Hải Đăng');
  const [localSpeakerVoices, setLocalSpeakerVoices] = useState<Record<string, string>>({});

  const voices = sharedVoices ?? localVoices;
  const status = sharedStatus !== undefined ? sharedStatus : localStatus;
  const loadingVoices = sharedLoadingVoices !== undefined ? sharedLoadingVoices : localLoadingVoices;
  const defaultVoice = sharedDefaultVoice ?? localDefaultVoice;
  const speakerVoices = sharedSpeakerVoices ?? localSpeakerVoices;

  const setDefaultVoice = (next: string) => {
    if (onChangeDefaultVoice) onChangeDefaultVoice(next);
    else setLocalDefaultVoice(next);
  };

  // Single line creator
  const [singleText, setSingleText] = useState('Xin chào! Hôm nay Méo Cam sẽ kể bạn nghe một câu chuyện thú vị.');
  const [singleVoice, setSingleVoice] = useState(sharedDefaultVoice || 'Hải Đăng');
  const [singleSpeaker, setSingleSpeaker] = useState('host_meocam');
  const [temperature, setTemperature] = useState(0.65);
  const [singleResult, setSingleResult] = useState<TtsLineAudioEntry | null>(null);
  const [isGeneratingSingle, setIsGeneratingSingle] = useState(false);

  // Batch script generation
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [playingLineId, setPlayingLineId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (sharedVoices !== undefined) {
      return () => {
        audioRef.current?.pause();
      };
    }
    let active = true;
    setLocalLoadingVoices(true);
    fetch('/api/tts/voices')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list = sortVoicesByPriority(
          Array.isArray(data.voices) ? (data.voices as VieNeuVoice[]) : []
        );
        setLocalVoices(list);
        if (data.status) setLocalStatus(data.status as TtsStatus);
        if (data.default_voice) {
          setLocalDefaultVoice(String(data.default_voice));
          setSingleVoice(String(data.default_voice));
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(`Không tải được danh sách giọng VieNeu-TTS: ${String(err)}`);
      })
      .finally(() => {
        if (active) setLocalLoadingVoices(false);
      });
    return () => {
      active = false;
      audioRef.current?.pause();
    };
  }, [sharedVoices]);

  const filteredVoices = useMemo(() => {
    return voices.filter((v) => {
      if (genderFilter !== 'all' && v.gender !== genderFilter) return false;
      if (regionFilter !== 'all' && v.region !== regionFilter) return false;
      return true;
    });
  }, [voices, genderFilter, regionFilter]);

  const scriptSpeakers = useMemo(() => {
    if (!parsedScript) return [];
    const set = new Set<string>();
    parsedScript.lines.forEach((l) => {
      if (l.speaker) set.add(l.speaker);
    });
    return Array.from(set);
  }, [parsedScript]);

  // Auto-assign voices by gender whenever voices or script speakers load (standalone fallback only)
  useEffect(() => {
    if (sharedSpeakerVoices !== undefined) return;
    if (voices.length === 0 || scriptSpeakers.length === 0) return;
    setLocalSpeakerVoices((prev) => {
      const missing = scriptSpeakers.filter((spk) => !prev[spk]);
      if (missing.length === 0) return prev;
      const assigned = autoAssignVoicesByGender(scriptSpeakers, voices, false);
      const next = { ...prev };
      for (const spk of missing) {
        if (assigned[spk]) next[spk] = assigned[spk];
      }
      return next;
    });
  }, [sharedSpeakerVoices, voices, scriptSpeakers]);

  const handleAutoRandomizeVoices = () => {
    if (onRandomizeSpeakerVoices) {
      onRandomizeSpeakerVoices();
      return;
    }
    if (voices.length === 0 || scriptSpeakers.length === 0) return;
    setLocalSpeakerVoices(autoAssignVoicesByGender(scriptSpeakers, voices, true));
  };

  const handleSpeakerVoiceSelect = (spk: string, voiceId: string) => {
    if (onChangeSpeakerVoice) {
      onChangeSpeakerVoice(spk, voiceId);
    } else {
      setLocalSpeakerVoices((prev) => ({ ...prev, [spk]: voiceId }));
    }
  };

  const displayError = errorMsg || sharedVoicesError;

  const playUrl = (url: string, key: string) => {
    if (playingLineId === key) {
      audioRef.current?.pause();
      setPlayingLineId(null);
      return;
    }
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingLineId(null);
    }
    audioRef.current.src = url;
    audioRef.current.play().catch(() => setPlayingLineId(null));
    setPlayingLineId(key);
  };

  const handleGenerateSingle = async () => {
    if (!singleText.trim()) return;
    setErrorMsg(null);
    setIsGeneratingSingle(true);
    try {
      const resp = await fetch('/api/tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: singleText.trim(),
          voice: singleVoice,
          temperature,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Lỗi tạo giọng nói.');
      const entry: TtsLineAudioEntry = {
        lineId: 'single_preview',
        voice: data.voice,
        audioUrl: data.audioUrl,
        durationSec: data.durationSec,
        sampleRate: data.sampleRate,
        envelopeFps: data.envelopeFps,
        envelope: data.envelope ?? [],
        mode: data.mode,
        cached: data.cached,
        warning: data.warning,
      };
      setSingleResult(entry);
      playUrl(entry.audioUrl, 'single_preview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingSingle(false);
    }
  };

  const handleGenerateBatch = async () => {
    if (!parsedScript || parsedScript.lines.length === 0) {
      setErrorMsg('Kịch bản chưa có câu thoại nào để tạo giọng.');
      return;
    }
    setErrorMsg(null);
    setIsGeneratingBatch(true);
    setBatchProgress(`Đang tạo ${parsedScript.lines.length} câu thoại bằng VieNeu-TTS...`);
    try {
      const linesPayload = parsedScript.lines.map((l) => ({
        id: l.id,
        text: l.displayText,
        voice: speakerVoices[l.speaker] || defaultVoice,
        temperature,
      }));
      const resp = await fetch('/api/tts/synthesize-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: linesPayload,
          defaultVoice,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Lỗi tạo hàng loạt TTS.');
      const nextMap: TtsAudioMap = {};
      const currentSlug = parsedScript.frontmatter.slug;
      const lineTextById = new Map(parsedScript.lines.map((l) => [l.id, l.displayText]));
      for (const item of data.lines as TtsLineAudioEntry[]) {
        nextMap[item.lineId] = {
          ...item,
          scriptSlug: currentSlug,
          text: lineTextById.get(item.lineId),
        };
      }
      onUpdateTtsAudioMap(nextMap);
      setBatchProgress(`Hoàn tất ${data.count} câu thoại & đã đồng bộ khẩu hình 3D.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setBatchProgress(null);
    } finally {
      setIsGeneratingBatch(false);
    }
  };

  const generatedCount = useMemo(() => {
    if (!parsedScript) return 0;
    const currentSlug = parsedScript.frontmatter.slug;
    return parsedScript.lines.filter((l) => {
      const entry = ttsAudioMap[l.id];
      return Boolean(entry && entry.scriptSlug === currentSlug && entry.text === l.displayText);
    }).length;
  }, [parsedScript, ttsAudioMap]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#141418] text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-100">
                Phòng thu Lời thoại &amp; TTS (VieNeu-TTS)
              </h2>
              <p className="text-xs text-stone-400">
                {status
                  ? `${status.voicesCount} giọng (${status.engine} · ${status.sampleRate / 1000}kHz) · Local package: ${status.localPackageAvailable ? 'Sẵn sàng' : 'Thiếu'} · Python: ${status.pythonAvailable ? 'OK' : 'Chưa cấu hình'}`
                  : 'Đang kết nối engine VieNeu-TTS...'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
            title="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub tabs */}
        <div className="flex items-center justify-between border-b border-stone-800 bg-[#18181d] px-5 py-2">
          <div className="flex gap-2">
            <button
              onClick={() => setTab('script')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'script'
                  ? 'bg-amber-500 text-stone-950'
                  : 'bg-stone-800/70 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Đồng bộ kịch bản ({generatedCount}/{parsedScript?.lines.length ?? 0})
            </button>
            <button
              onClick={() => setTab('single')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'single'
                  ? 'bg-amber-500 text-stone-950'
                  : 'bg-stone-800/70 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Tạo lời thoại lẻ &amp; Thử 26 giọng
            </button>
          </div>
          <button
            onClick={() => {
              onClose();
              onOpenVideoExport();
            }}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Film className="h-3.5 w-3.5" />
            Xuất Video có Thoại
          </button>
        </div>

        {displayError && (
          <div className="mx-5 mt-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {displayError}
          </div>
        )}

        {/* Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left: Voice filter & list (26 voices) */}
          <div className="flex w-72 shrink-0 flex-col border-r border-stone-800 bg-[#111115] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                26 Giọng VieNeu-TTS
              </span>
              {loadingVoices && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />}
            </div>
            <div className="mb-2 flex gap-1.5">
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as 'all' | 'male' | 'female')}
                className="w-1/2 rounded-md border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-200"
              >
                <option value="all">Tất cả giới</option>
                <option value="male">Nam</option>
                <option value="female">Nữ</option>
              </select>
              <select
                value={regionFilter}
                onChange={(e) =>
                  setRegionFilter(e.target.value as 'all' | 'Bắc' | 'Trung' | 'Nam')
                }
                className="w-1/2 rounded-md border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-200"
              >
                <option value="all">Tất cả miền</option>
                <option value="Bắc">Bắc</option>
                <option value="Trung">Trung</option>
                <option value="Nam">Nam</option>
              </select>
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {filteredVoices.map((v) => {
                const selected = tab === 'single' ? singleVoice === v.id : defaultVoice === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => {
                      if (tab === 'single') setSingleVoice(v.id);
                      else setDefaultVoice(v.id);
                    }}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                      selected
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                        : 'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-stone-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="flex items-center gap-1 truncate">
                        {isStarredVoice(v) && (
                          <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                        )}
                        <span className="truncate">{v.name}</span>
                      </span>
                      <span className="text-[10px] text-stone-400">{v.region}</span>
                    </div>
                    <div className="truncate text-[10px] text-stone-400">{v.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active workspace */}
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
            {tab === 'single' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-400">
                      Giọng đang chọn
                    </label>
                    <div className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-sm font-semibold text-amber-300">
                      {singleVoice}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-400">
                      Biến thiên cảm xúc (temp: {temperature.toFixed(2)})
                    </label>
                    <input
                      type="range"
                      min={0.2}
                      max={1.2}
                      step={0.05}
                      value={temperature}
                      onChange={(e) => setTemperature(Number(e.target.value))}
                      className="mt-2 w-full accent-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-stone-400">
                      Nội dung lời thoại
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {EMOTION_TAGS.map((tag) => (
                        <button
                          key={tag}
                          onClick={() => setSingleText((t) => `${t} ${tag}`)}
                          className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-stone-700"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    value={singleText}
                    onChange={(e) => setSingleText(e.target.value)}
                    className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 text-sm text-stone-100 focus:border-amber-400 focus:outline-none"
                    placeholder="Nhập câu thoại tiếng Việt..."
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleGenerateSingle}
                    disabled={isGeneratingSingle || !singleText.trim()}
                    className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    {isGeneratingSingle ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4" />
                    )}
                    Tạo giọng nói
                  </button>

                  <input
                    value={singleSpeaker}
                    onChange={(e) => setSingleSpeaker(e.target.value)}
                    placeholder="speaker id"
                    className="w-36 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-xs text-stone-200"
                  />
                  <button
                    onClick={() => {
                      if (!singleText.trim()) return;
                      onAppendDialogueLine(singleSpeaker || 'host_meocam', singleText.trim());
                    }}
                    className="rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                  >
                    + Thêm vào kịch bản
                  </button>
                </div>

                {singleResult && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        Đã tạo ({singleResult.durationSec.toFixed(2)}s ·{' '}
                        {singleResult.sampleRate / 1000}kHz · {singleResult.mode})
                      </span>
                      <a
                        href={singleResult.audioUrl}
                        download={`vieneu_${singleResult.voice}.wav`}
                        className="flex items-center gap-1 rounded-md bg-stone-800 px-2 py-1 text-stone-200 hover:bg-stone-700"
                      >
                        <Download className="h-3 w-3" />
                        Tải WAV
                      </a>
                    </div>
                    {singleResult.warning && (
                      <p className="mb-2 text-[11px] text-amber-300">{singleResult.warning}</p>
                    )}
                    <audio controls src={singleResult.audioUrl} className="w-full" />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/60 p-3">
                  <div>
                    <div className="text-sm font-bold text-stone-100">
                      Tự động tạo giọng &amp; khớp khẩu hình (Lip-sync)
                    </div>
                    <div className="text-xs text-stone-400">
                      Giọng mặc định: <span className="text-amber-300 font-semibold">{defaultVoice}</span>
                      {' · '}Chọn từng giọng ở cột trái hoặc gán riêng cho từng nhân vật bên dưới.
                    </div>
                  </div>
                  <button
                    onClick={handleGenerateBatch}
                    disabled={isGeneratingBatch || !parsedScript?.lines.length}
                    className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    {isGeneratingBatch ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Tạo toàn bộ giọng &amp; Khớp miệng
                  </button>
                </div>

                {batchProgress && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                    {batchProgress}
                  </div>
                )}

                {scriptSpeakers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-400">
                        Tự gán giọng theo giới tính (ưu tiên ★ trên→dưới, hết ★: Bắc → Nam → Trung)
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onResetAutoSpeakerVoices && (
                          <button
                            onClick={onResetAutoSpeakerVoices}
                            className="flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-800 px-2.5 py-1 text-xs font-medium text-stone-200 hover:bg-stone-700"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            Tự động
                          </button>
                        )}
                        <button
                          onClick={handleAutoRandomizeVoices}
                          className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Random lại
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {scriptSpeakers.map((spk) => {
                        const gender = inferCharacterGender(spk);
                        return (
                          <div
                            key={spk}
                            className="flex items-center justify-between gap-2 rounded-lg border border-stone-800 bg-stone-900/50 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-stone-200">{spk}</div>
                              <div className="text-[10px] text-stone-400">
                                {gender === 'female' ? 'Nữ' : 'Nam'}
                              </div>
                            </div>
                            <select
                              value={speakerVoices[spk] || defaultVoice}
                              onChange={(e) => handleSpeakerVoiceSelect(spk, e.target.value)}
                              className="max-w-[170px] rounded border border-stone-700 bg-stone-950 px-2 py-1 text-xs text-amber-300"
                            >
                              {voices.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {isStarredVoice(v) ? '★ ' : ''}
                                  {v.name} ({v.gender === 'female' ? 'Nữ' : v.gender === 'male' ? 'Nam' : 'Tùy'} · {v.region})
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {(parsedScript?.lines ?? []).map((line) => {
                    const entry = ttsAudioMap[line.id];
                    const isPlayingThis = playingLineId === line.id;
                    return (
                      <div
                        key={line.id}
                        className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-900/40 px-3 py-2.5"
                      >
                        <div className="w-14 shrink-0 font-mono text-[11px] font-bold text-amber-400">
                          {line.id}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs text-stone-100">{line.displayText}</div>
                          <div className="text-[10px] text-stone-400">
                            {line.speaker} · {entry ? `${entry.voice} · ${entry.durationSec.toFixed(2)}s (${entry.mode})` : 'Chưa tạo audio'}
                          </div>
                        </div>
                        {entry ? (
                          <button
                            onClick={() => playUrl(entry.audioUrl, line.id)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600/25 text-emerald-300 hover:bg-emerald-600/40"
                            title="Nghe thử"
                          >
                            {isPlayingThis ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          </button>
                        ) : (
                          <Volume2 className="h-4 w-4 shrink-0 text-stone-600" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
