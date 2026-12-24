import type { Shot, ShotPlan, Timings } from '../schemas';
import type { AspectMode } from '../tokens/tokens';
import { getSceneSpecV3 } from '../scene/specs';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import type { ShotTransitionDescriptor } from '../engine/CinematicCameraController';
import type {
  CompileDiagnostic,
  CompiledCaptionSpan,
  CompiledDiagramSpan,
  CompiledShotEntry,
  CompiledWorldTimeline,
} from './types';
import { compileWorldTimeline } from '../world/worldTimeline';
import { compileCameraBeats } from '../camera/cameraDirector';

function resolveAspectFromPlan(plan: ShotPlan): AspectMode {
  const fmt = (plan.format ?? '').toLowerCase();
  if (fmt.includes('9x16') || fmt.includes('short') || fmt.includes('vertical')) return '9x16';
  return '16x9';
}

function buildShotDescriptor(shot: Shot): ShotTransitionDescriptor {
  return {
    shotId: shot.shot_id,
    env: shot.env,
    speaker: shot.speaker,
    partner: shot.partner ?? null,
    intent: shot.camera_intent,
    cameraParams: shot.camera_params ?? null,
  };
}

function buildDiagramKey(shot: Shot): string | null {
  if (!shot.diagram) return null;
  return `${shot.diagram.type}:${shot.diagram.title}:${shot.diagram.items.length}`;
}

/**
 * Pure episode compiler: transforms a validated `ShotPlan` into an immutable
 * `CompiledWorldTimeline` containing:
 *  - Ordered shot table with frame boundaries & pre-computed previous shot descriptors
 *  - GĐ3 Beat-level camera plan (`cameraBeats`) grouping continuous same-speaker ideas
 *  - Resolved canonical `SceneSpecV3` references
 *  - `TextPlan` (captions + continuous multi-shot diagram spans)
 *  - Structured `CompileDiagnostic[]`
 */
export function compileEpisodeTimeline(
  plan: ShotPlan,
  options?: { aspect?: AspectMode; timings?: Timings }
): CompiledWorldTimeline {
  const fps = Math.max(1, plan.fps || 30);
  const lineTextById = new Map<string, string>();
  if (options?.timings) {
    for (const ln of options.timings.lines) {
      lineTextById.set(ln.id, ln.words.map((w) => w.w).join(' '));
    }
  }
  const aspect = options?.aspect ?? resolveAspectFromPlan(plan);
  const diagnostics: CompileDiagnostic[] = [];
  const captions: CompiledCaptionSpan[] = [];
  const diagramSpans: CompiledDiagramSpan[] = [];

  if (plan.shots.length === 0) {
    diagnostics.push({
      code: 'E_EMPTY_PLAN',
      severity: 'error',
      shotId: null,
      message: 'ShotPlan contains 0 shots.',
      hint: 'Ensure the script has at least one dialogue line before compiling.',
    });
  }

  // First pass: normalize shot frame spans and compile GĐ3 beat-level camera plan
  const rawShotSpans = plan.shots.map((shot, i) => {
    const startFrame = Math.max(0, Math.round(shot.time.start_frame));
    const endFrame = Math.max(startFrame + 1, Math.round(shot.time.end_frame));
    return { index: i, shot, startFrame, endFrame };
  });
  const { beats: cameraBeats, beatByShotIndex } = compileCameraBeats(rawShotSpans, fps);

  const compiledShots: CompiledShotEntry[] = [];

  let activeDiagKey: string | null = null;
  let activeDiagStart = 0;
  let activeDiagEnd = 0;
  let activeDiagShotIds: string[] = [];

  const flushDiagramSpan = () => {
    if (activeDiagKey && activeDiagShotIds.length > 0) {
      diagramSpans.push({
        diagramKey: activeDiagKey,
        startFrame: activeDiagStart,
        endFrame: activeDiagEnd,
        shotIds: [...activeDiagShotIds],
      });
    }
    activeDiagKey = null;
    activeDiagShotIds = [];
  };

  let prevDescriptor: ShotTransitionDescriptor | null = null;
  let maxEndFrame = 0;

  for (let i = 0; i < rawShotSpans.length; i++) {
    const { shot, startFrame, endFrame } = rawShotSpans[i]!;
    const durationFrames = endFrame - startFrame;
    if (endFrame > maxEndFrame) maxEndFrame = endFrame;

    let sceneSpec: SceneSpecV3 | null = null;
    try {
      sceneSpec = getSceneSpecV3(shot.env);
    } catch {
      diagnostics.push({
        code: 'W_UNKNOWN_SCENE_SPEC',
        severity: 'warning',
        shotId: shot.shot_id,
        message: `Scene "${shot.env}" is not registered in canonical ALL_SCENE_SPECS_V3.`,
        hint: 'Use a canonical scene ID from studio-core/src/scene/specs.',
      });
    }

    const diagKey = buildDiagramKey(shot);
    let diagramSpanStartFrame: number | null = null;
    if (diagKey) {
      if (activeDiagKey === diagKey && startFrame <= activeDiagEnd + 1) {
        activeDiagEnd = endFrame;
        activeDiagShotIds.push(shot.shot_id);
        diagramSpanStartFrame = activeDiagStart;
      } else {
        flushDiagramSpan();
        activeDiagKey = diagKey;
        activeDiagStart = startFrame;
        activeDiagEnd = endFrame;
        activeDiagShotIds = [shot.shot_id];
        diagramSpanStartFrame = startFrame;
      }
    } else {
      flushDiagramSpan();
    }

    const captionText = shot.line_ids
      .map((id) => lineTextById.get(id) ?? '')
      .filter((t) => t.trim().length > 0)
      .join(' ')
      .trim();
    if (captionText.length > 0) {
      captions.push({
        shotId: shot.shot_id,
        speaker: shot.speaker,
        text: captionText,
        startFrame,
        endFrame,
      });
    }

    const descriptor = buildShotDescriptor(shot);
    const cameraBeat = beatByShotIndex.get(i)!;
    compiledShots.push({
      index: i,
      shot,
      startFrame,
      endFrame,
      durationFrames,
      sceneSpec,
      diagramSpanStartFrame,
      previousShotDescriptor: prevDescriptor,
      descriptor,
      cameraBeat,
    });
    prevDescriptor = descriptor;
  }
  flushDiagramSpan();

  const worldState = compileWorldTimeline(plan);
  for (const wd of worldState.diagnostics) {
    diagnostics.push({
      code: wd.code,
      severity: wd.severity,
      shotId: wd.shotId,
      message: wd.message,
      hint: wd.validOptions && wd.validOptions.length > 0 ? `Valid options: ${wd.validOptions.join(', ')}` : undefined,
    });
  }

  return {
    plan,
    aspect,
    fps,
    totalFrames: Math.max(1, Math.round(plan.total_frames || maxEndFrame)),
    shots: compiledShots,
    textPlan: {
      captions,
      diagrams: diagramSpans,
    },
    diagnostics,
    worldState,
    cameraBeats,
  };
}
