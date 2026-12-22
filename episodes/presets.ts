import laoHacRaw from './lao-hac-pilot/script.md?raw';
import demo30sRaw from './demo-30s/script.md?raw';
import cinematicInteractionDemoRaw from './cinematic-interaction-demo/script.md?raw';
import spikeStyleShowcaseRaw from './spike-style-showcase/script.md?raw';
import capsuleExplainerShowcaseRaw from './capsule-explainer-showcase/script.md?raw';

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
  {
    slug: 'cinematic-interaction-demo',
    label: 'Demo Góc Máy & Tương Tác Vật Lý (Universal)',
    pack: 'storytelling',
    markdown: cinematicInteractionDemoRaw,
  },
  {
    slug: 'spike-style-showcase',
    label: 'Demo Toàn Diện (Khoang Xe, POV, Macro & Montage)',
    pack: 'storytelling',
    markdown: spikeStyleShowcaseRaw,
  },
  {
    slug: 'capsule-explainer-showcase',
    label: 'Demo Capsule-Noodle 3D (Đa Chủ Đề, Hạt 3D & Drone)',
    pack: 'storytelling',
    markdown: capsuleExplainerShowcaseRaw,
  },
];
