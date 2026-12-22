import laoHacRaw from './lao-hac-pilot/script.md?raw';
import demo30sRaw from './demo-30s/script.md?raw';
import cinematicInteractionDemoRaw from './cinematic-interaction-demo/script.md?raw';
import spikeStyleShowcaseRaw from './spike-style-showcase/script.md?raw';
import capsuleExplainerShowcaseRaw from './capsule-explainer-showcase/script.md?raw';
import targetFixationHighwayRaw from './target-fixation-highway/script.md?raw';
import redLightParadoxShortRaw from './red-light-paradox-short/script.md?raw';
import fullInteractionAudit80sRaw from './full-interaction-audit-80s/script.md?raw';
import vietlottXacSuat3dRaw from './vietlott-xac-suat-3d/script.md?raw';
import mirrorHorseRaceRaw from './mirror-horse-race/script.md?raw';
import spaceSunVanishRaw from './space-sun-vanish-60fps/script.md?raw';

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
  {
    slug: 'target-fixation-highway',
    label: 'Bản Năng Đâm Xe — Target Fixation (9:16 @RicksClips3000)',
    pack: 'storytelling',
    markdown: targetFixationHighwayRaw,
  },
  {
    slug: 'red-light-paradox-short',
    label: 'Nghịch Lý Đèn Đỏ Càng Vội Càng Kẹt (9:16 Ngắn)',
    pack: 'storytelling',
    markdown: redLightParadoxShortRaw,
  },
  {
    slug: 'full-interaction-audit-80s',
    label: 'Kiểm Thử Toàn Diện 80s (Lái Xe, Mở Cửa, Trồng/Chặt Cây & Tương Tác)',
    pack: 'storytelling',
    markdown: fullInteractionAudit80sRaw,
  },
  {
    slug: 'vietlott-xac-suat-3d',
    label: 'Xác Suất Trúng Vietlott — Biểu Đồ 3D Quay Số "TING!" (9:16)',
    pack: 'storytelling',
    markdown: vietlottXacSuat3dRaw,
  },
  {
    slug: 'mirror-horse-race',
    label: 'Chiếc Gương Gian Lận Trường Đua Ngựa — 100 Ăn 1 (9:16)',
    pack: 'storytelling',
    markdown: mirrorHorseRaceRaw,
  },
  {
    slug: 'space-sun-vanish-60fps',
    label: 'Vũ Trụ 3D 60fps — Nếu Mặt Trời Bỗng Biến Mất Ngay Lúc Này? (9:16)',
    pack: 'storytelling',
    markdown: spaceSunVanishRaw,
  },
];
