import type { ShotPlan, Timings } from '../../../studio-core/src/schemas';
import type { TtsAudioMap } from '../../studio/lipSync';
import type { CaptionStyleId } from '../../studio/karaokeCaption';
import type { StageLookDevSettings, StageWorkspace } from '../../stage/createStage';

export interface PreviewPortProps {
  plan: ShotPlan | null;
  timings: Timings | null;
  ttsMap?: TtsAudioMap;
  workspace?: StageWorkspace | null;
  aspect: '16:9' | '9:16';
  quality: 'low' | 'mid' | 'high';
  outputFps: 30 | 60;
  frame: number;
  captionStyle?: CaptionStyleId;
  lookDev?: StageLookDevSettings;
  showSafeArea?: boolean;
  showCaptions?: boolean;
  onFrameRendered?: (info: { frame: number; shotId: string; sceneId: string }) => void;
}
