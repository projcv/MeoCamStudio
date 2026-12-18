import type { Timings } from '../schemas';
import { TOKENS } from '../tokens/tokens';

export interface CaptionGroup {
  lineId: string;
  text: string;
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  accentWordIndex: number;
}

/**
 * Groups word timestamps into 1-2 word rhythmic Word-Pop captions
 * while preserving protected fixed phrases (e.g. "Méo Cam", "Lão Hạc", numbers + units)
 * and honoring minimum display duration (6 frames).
 */
export function buildCaptionGroups(timings: Timings, fps: number = TOKENS.fps): CaptionGroup[] {
  const groups: CaptionGroup[] = [];
  const protectedLower = TOKENS.caption.protectedPhrases.map((p) => p.toLowerCase());

  for (const line of timings.lines) {
    const words = line.words;
    let i = 0;
    while (i < words.length) {
      const current = words[i];
      if (!current) break;

      const next = words[i + 1];
      let takeTwo = false;

      if (next) {
        const pair = `${current.w} ${next.w}`.replace(/[.,!?;:"]/g, '').toLowerCase();
        const isProtected = protectedLower.some((p) => pair.includes(p));
        const isNumberUnit = /^\d+$/.test(current.w.replace(/[.,]/g, ''));
        const bothShort = current.w.length + next.w.length <= 13;
        takeTwo = isProtected || isNumberUnit || bothShort;
      }

      const endWord = takeTwo && next ? next : current;
      const startFrame = Math.round(current.s * fps);
      const rawEndFrame = Math.round(endWord.e * fps);
      const endFrame = Math.max(startFrame + TOKENS.caption.minDisplayFrames, rawEndFrame);

      groups.push({
        lineId: line.id,
        text: takeTwo && next ? `${current.w} ${next.w}` : current.w,
        startSec: current.s,
        endSec: endFrame / fps,
        startFrame,
        endFrame,
        accentWordIndex: takeTwo ? 1 : 0,
      });

      i += takeTwo ? 2 : 1;
    }
  }

  return groups;
}

export function getActiveCaptionAtFrame(
  groups: readonly CaptionGroup[],
  frame: number
): CaptionGroup | null {
  for (const g of groups) {
    if (frame >= g.startFrame && frame < g.endFrame) {
      return g;
    }
  }
  return null;
}
