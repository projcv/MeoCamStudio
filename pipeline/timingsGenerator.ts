import type { LineTiming, ParsedScript, Timings } from '../studio-core/src/schemas';

/**
 * Deterministic proportional Vietnamese word-timestamp generator.
 * Mirrors voice-engine/align.py fallback so editing script.md yields
 * immediate, frame-accurate timings.json (48kHz contract).
 */
export function generateDeterministicTimings(script: ParsedScript): Timings {
  const lines: LineTiming[] = [];
  let cursor = 0.35; // Initial lead-in breath

  const moodTempoMultiplier: Record<string, number> = {
    dramatic: 1.08,
    intense: 0.92,
    sad: 1.18,
    witty: 0.94,
    neutral: 1.0,
  };

  for (const line of script.lines) {
    const wordsRaw = line.displayText.split(/\s+/).filter(Boolean);
    const tempo = moodTempoMultiplier[line.mood] ?? 1.0;

    // Vietnamese syllables average ~0.27s per word in clear storytelling narration
    const totalChars = wordsRaw.reduce((acc, w) => acc + Math.max(2, w.length), 0);
    const isSilentBeat = /^(\[im lặng\]|\.\.\.|—|-)$/i.test(line.displayText.trim());
    const baseDuration = isSilentBeat
      ? Math.max(0.8, line.pause_sec ?? 1.5)
      : Math.max(1.85, (wordsRaw.length * 0.285 + totalChars * 0.012) * tempo);
    const tagPause = line.inlineTags.length * 0.25;
    const extraPause = !isSilentBeat && line.pause_sec ? line.pause_sec : 0;
    const duration = Number((baseDuration + tagPause).toFixed(3));

    const start = Number(cursor.toFixed(3));
    const end = Number((start + duration).toFixed(3));

    const words: Array<{ w: string; s: number; e: number }> = [];
    let wordCursor = start;
    const speakWindow = Math.max(0.6, duration - tagPause * 0.6);

    for (let i = 0; i < wordsRaw.length; i++) {
      const w = wordsRaw[i]!;
      const weight = Math.max(2, w.length) / Math.max(1, totalChars);
      const wordDur = speakWindow * weight;
      const ws = Number(wordCursor.toFixed(3));
      const we = Number(Math.min(end, wordCursor + wordDur).toFixed(3));
      words.push({ w, s: ws, e: Math.max(ws + 0.08, we) });
      wordCursor += wordDur;
    }

    lines.push({
      id: line.id,
      wav: `audio/${line.id}.wav`,
      start,
      end,
      words,
      align: 'proportional',
    });

    // Honor explicit pause=<sec> verbatim; otherwise insert natural punctuation/mood breath
    const endsStrong = /[.!?…]$/.test(line.displayText);
    const naturalGap = line.mood === 'sad' ? 0.45 : endsStrong ? 0.36 : 0.24;
    cursor = end + (extraPause > 0 ? extraPause : naturalGap);
  }

  return {
    version: 1,
    audio_sr: 48000,
    total_sec: Number((cursor + 0.4).toFixed(3)),
    lines,
  };
}
