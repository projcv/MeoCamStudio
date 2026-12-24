import type { Shot, ShotPlan } from '../schemas';
import type { AspectMode } from '../tokens/tokens';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import type { ShotTransitionDescriptor } from '../engine/CinematicCameraController';
import type { CompiledCameraBeat } from '../camera/cameraDirector';
import type {
  CompiledWorldTimeline as EpisodeWorldState,
  WorldFrameSnapshot,
} from '../world/worldTimeline';

export type CompileDiagnosticSeverity = 'error' | 'warning' | 'info';

export interface CompileDiagnostic {
  readonly code: string;
  readonly severity: CompileDiagnosticSeverity;
  readonly shotId: string | null;
  readonly message: string;
  readonly hint?: string;
}

export interface CompiledDiagramSpan {
  readonly diagramKey: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly shotIds: readonly string[];
}

export interface CompiledCaptionSpan {
  readonly shotId: string;
  readonly speaker: string;
  readonly text: string;
  readonly startFrame: number;
  readonly endFrame: number;
}

export interface CompiledTextPlan {
  readonly captions: readonly CompiledCaptionSpan[];
  readonly diagrams: readonly CompiledDiagramSpan[];
}

export interface CompiledShotEntry {
  readonly index: number;
  readonly shot: Shot;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly durationFrames: number;
  readonly sceneSpec: SceneSpecV3 | null;
  readonly diagramSpanStartFrame: number | null;
  readonly previousShotDescriptor: ShotTransitionDescriptor | null;
  readonly descriptor: ShotTransitionDescriptor;
  /** GĐ3 Compiled camera beat containing this shot (beat-level continuous camera plan) */
  readonly cameraBeat: CompiledCameraBeat;
}

export interface CompiledWorldTimeline {
  readonly plan: ShotPlan;
  readonly aspect: AspectMode;
  readonly fps: number;
  readonly totalFrames: number;
  readonly shots: readonly CompiledShotEntry[];
  readonly textPlan: CompiledTextPlan;
  readonly diagnostics: readonly CompileDiagnostic[];
  /** GĐ2 Stateful world timeline (actor continuity, seat/bed occupancy, grounded props, @cast/@rule) */
  readonly worldState: EpisodeWorldState;
  /** GĐ3 Beat-level camera plan grouping consecutive same-idea/same-speaker shots */
  readonly cameraBeats: readonly CompiledCameraBeat[];
}

export interface EvaluatedFrameContext {
  readonly frame: number;
  readonly fps: number;
  readonly absTimeSec: number;
  readonly shotIndex: number;
  readonly entry: CompiledShotEntry;
  readonly shot: Shot;
  readonly shotLocalFrame: number;
  readonly shotTotalFrames: number;
  readonly shotProgress01: number;
  /** GĐ3 Active camera beat & normalized progress across the beat */
  readonly cameraBeat: CompiledCameraBeat;
  readonly beatProgress01: number;
  readonly diagramElapsedSec: number;
  readonly previousShotDescriptor: ShotTransitionDescriptor | null;
  /** Pure deterministic world snapshot at `frame` (actors, postures, slots, grounded props) */
  readonly worldFrame: WorldFrameSnapshot;
  /** Pure deterministic world snapshot at `entry.startFrame` (for stable camera anchor) */
  readonly shotStartWorldFrame: WorldFrameSnapshot;
  /** Pure deterministic world snapshot at shot midpoint (for deterministic mid-shot visibility & transition framing) */
  readonly shotMidWorldFrame: WorldFrameSnapshot;
  /** Pure deterministic world snapshot at `entry.endFrame - 1` (for locomotion/posture-transition detection) */
  readonly shotEndWorldFrame: WorldFrameSnapshot;
  /** Pure deterministic world snapshot at `cameraBeat.startFrame` (for continuous beat camera anchor) */
  readonly beatStartWorldFrame: WorldFrameSnapshot;
}
