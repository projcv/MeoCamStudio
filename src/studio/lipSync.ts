import type { Timings } from '../../studio-core/src/schemas';
import type { VisemeId } from '../../studio-core/src/character/spec/CharacterSpec';

export interface TtsLineAudioEntry {
  lineId: string;
  voice: string;
  audioUrl: string;
  durationSec: number;
  sampleRate: number;
  envelopeFps: number;
  envelope: number[];
  mode: 'vieneu' | 'fallback';
  cached?: boolean;
  warning?: string;
}

export type TtsAudioMap = Record<string, TtsLineAudioEntry>;

export interface LipSyncSample {
  isTalking: boolean;
  viseme: VisemeId;
  mouthOpen: number;
  activeLineId: string | null;
  energy: number;
}

const VI_NORMALIZE_MAP: Record<string, string> = {
  à: 'a', á: 'a', ả: 'a', ã: 'a', ạ: 'a',
  ă: 'a', ằ: 'a', ắ: 'a', ẳ: 'a', ẵ: 'a', ặ: 'a',
  â: 'a', ầ: 'a', ấ: 'a', ẩ: 'a', ẫ: 'a', ậ: 'a',
  è: 'e', é: 'e', ẻ: 'e', ẽ: 'e', ẹ: 'e',
  ê: 'e', ề: 'e', ế: 'e', ể: 'e', ễ: 'e', ệ: 'e',
  ì: 'i', í: 'i', ỉ: 'i', ĩ: 'i', ị: 'i',
  ò: 'o', ó: 'o', ỏ: 'o', õ: 'o', ọ: 'o',
  ô: 'o', ồ: 'o', ố: 'o', ổ: 'o', ỗ: 'o', ộ: 'o',
  ơ: 'o', ờ: 'o', ớ: 'o', ở: 'o', ỡ: 'o', ợ: 'o',
  ù: 'u', ú: 'u', ủ: 'u', ũ: 'u', ụ: 'u',
  ư: 'u', ừ: 'u', ứ: 'u', ử: 'u', ữ: 'u', ự: 'u',
  ỳ: 'y', ý: 'y', ỷ: 'y', ỹ: 'y', ỵ: 'y',
  đ: 'd',
};

function normalizeViWord(word: string): string {
  const lower = word.toLowerCase().replace(/[^a-zà-ỹđ]/gi, '');
  let out = '';
  for (const ch of lower) {
    out += VI_NORMALIZE_MAP[ch] ?? ch;
  }
  return out;
}

/** Converts a Vietnamese word into a compact sequence of viseme shapes (onset -> vowel -> coda). */
export function wordToVisemeSequence(rawWord: string): VisemeId[] {
  const w = normalizeViWord(rawWord);
  if (!w) return ['rest'];

  const seq: VisemeId[] = [];
  // Onset consonant
  if (/^(ph|f|v)/.test(w)) seq.push('FV');
  else if (/^(m|b|p)/.test(w)) seq.push('MBP');
  else if (/^(l|th|t|d|n|s|x|tr|ch)/.test(w)) seq.push('LTH');

  // Primary vowel nucleus
  if (/(oa|ua|ao|au|a)/.test(w)) seq.push('AH');
  else if (/(oi|eo|o)/.test(w)) seq.push('OH');
  else if (/(ui|uy|u)/.test(w)) seq.push('UW');
  else if (/(ei|eu|e)/.test(w)) seq.push('EH');
  else if (/(i|y)/.test(w)) seq.push('IH');
  else seq.push('AH');

  // Coda consonant closure
  if (/(m|p)$/.test(w)) seq.push('MBP');
  else if (/(n|t|l)$/.test(w)) seq.push('LTH');
  else if (/(o|u)$/.test(w)) seq.push('UW');

  return seq.length > 0 ? seq : ['AH'];
}

const VISEME_BASE_OPEN: Record<VisemeId, number> = {
  rest: 0.0,
  MBP: 0.05,
  FV: 0.24,
  IH: 0.36,
  UW: 0.44,
  LTH: 0.48,
  EH: 0.58,
  OH: 0.80,
  AH: 0.94,
};

/**
 * Evaluates frame-accurate Vietnamese lip-sync combining:
 * 1) Real WAV RMS energy envelope from VieNeu-TTS (if generated)
 * 2) Word-level Vietnamese phoneme -> viseme sequence from timings.json
 */
export function evaluateLipSyncAtTime(
  timeSec: number,
  timings: Timings,
  baseOffsetSec: number,
  ttsAudioMap?: TtsAudioMap
): LipSyncSample {
  for (const line of timings.lines) {
    const lineStart = line.start - baseOffsetSec;
    const lineEnd = line.end - baseOffsetSec;
    if (timeSec < lineStart || timeSec > lineEnd) continue;

    const localSec = timeSec - lineStart;
    const audioEntry = ttsAudioMap?.[line.id];

    // Real audio RMS energy if available
    let energy = 0.72;
    if (audioEntry && audioEntry.envelope.length > 0) {
      const fps = audioEntry.envelopeFps || 30;
      const idx = Math.floor(localSec * fps);
      const curr = audioEntry.envelope[Math.max(0, Math.min(audioEntry.envelope.length - 1, idx))] ?? 0;
      const prev = audioEntry.envelope[Math.max(0, Math.min(audioEntry.envelope.length - 1, idx - 1))] ?? curr;
      const next = audioEntry.envelope[Math.max(0, Math.min(audioEntry.envelope.length - 1, idx + 1))] ?? curr;
      energy = curr * 0.6 + prev * 0.2 + next * 0.2;
      // Silent gap inside audio waveform -> close mouth immediately
      if (energy < 0.06) {
        return {
          isTalking: false,
          viseme: 'rest',
          mouthOpen: 0,
          activeLineId: line.id,
          energy,
        };
      }
    }

    // Active word within line
    let viseme: VisemeId = 'AH';
    for (const word of line.words) {
      const ws = word.s - baseOffsetSec;
      const we = word.e - baseOffsetSec;
      if (timeSec >= ws && timeSec <= we) {
        const seq = wordToVisemeSequence(word.w);
        const progress = Math.max(0, Math.min(0.999, (timeSec - ws) / Math.max(0.05, we - ws)));
        viseme = seq[Math.floor(progress * seq.length)] ?? 'AH';
        break;
      }
    }

    const baseOpen = VISEME_BASE_OPEN[viseme] ?? 0.5;
    const mouthOpen = Math.max(0.02, Math.min(1, baseOpen * (0.4 + 0.75 * energy)));
    return {
      isTalking: mouthOpen > 0.08,
      viseme,
      mouthOpen,
      activeLineId: line.id,
      energy,
    };
  }

  return {
    isTalking: false,
    viseme: 'rest',
    mouthOpen: 0,
    activeLineId: null,
    energy: 0,
  };
}

/**
 * Rebuilds timings.json with real durations returned by VieNeu-TTS batch synthesis,
 * keeping proportional word timestamps inside each line's true audio span.
 */
export function applyTtsDurationsToTimings(
  baseTimings: Timings,
  ttsMap: TtsAudioMap
): Timings {
  let cursor = 0.35;
  const nextLines = baseTimings.lines.map((line) => {
    const entry = ttsMap[line.id];
    const origDur = Math.max(0.4, line.end - line.start);
    const dur = entry && entry.durationSec > 0.1 ? entry.durationSec : origDur;
    const start = Number(cursor.toFixed(3));
    const end = Number((start + dur).toFixed(3));
    const scale = dur / origDur;
    const words = line.words.map((w) => {
      const relS = Math.max(0, w.s - line.start);
      const relE = Math.max(relS + 0.06, w.e - line.start);
      const ws = Number((start + relS * scale).toFixed(3));
      const we = Number(Math.min(end, start + relE * scale).toFixed(3));
      return { w: w.w, s: ws, e: Math.max(ws + 0.06, we) };
    });
    cursor = end + 0.28;
    return {
      ...line,
      wav: entry ? entry.audioUrl : line.wav,
      start,
      end,
      words,
      align: (entry ? 'forced' : line.align) as Timings['lines'][number]['align'],
    };
  });

  return {
    version: 1,
    audio_sr: 48000,
    total_sec: Number((cursor + 0.4).toFixed(3)),
    lines: nextLines,
  };
}
