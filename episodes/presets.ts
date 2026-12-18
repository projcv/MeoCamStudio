import laoHacRaw from './lao-hac-pilot/script.md?raw';
import demo30sRaw from './demo-30s/script.md?raw';

export interface EpisodePreset {
  slug: string;
  label: string;
  pack: string;
  markdown: string;
}

export const EPISODE_PRESETS: readonly EpisodePreset[] = [
  {
    slug: 'lao-hac-pilot',
    label: 'Lão Hạc Pilot (Storytelling MVP)',
    pack: 'storytelling',
    markdown: laoHacRaw,
  },
  {
    slug: 'demo-30s',
    label: 'Demo 30s (Vertical Slice)',
    pack: 'storytelling',
    markdown: demo30sRaw,
  },
];
