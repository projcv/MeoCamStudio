import {
  evaluateInteractionSequence,
  type InteractionEvalContext,
  type InteractionFrameState,
} from '../../../studio-core/src/engine/interaction/verbs';

export interface DeterministicInteractionResult {
  readonly current: InteractionFrameState;
  /** Pure frame-0 anchor state so camera plans never depend on which frame was rendered first */
  readonly shotStartAnchor: InteractionFrameState;
}

/**
 * Evaluates both the requested frame and the deterministic shot start anchor (frame 0 of shot).
 * Used by both viewport stage rendering and headless QA probes so random-access evaluation
 * matches sequential frame playback with 0.000m drift.
 */
export function evaluateDeterministicStageInteraction(
  ctx: InteractionEvalContext
): DeterministicInteractionResult {
  const current = evaluateInteractionSequence(ctx);
  if (ctx.frame === ctx.shotStartFrame) {
    return { current, shotStartAnchor: current };
  }
  const shotStartAnchor = evaluateInteractionSequence({
    ...ctx,
    frame: ctx.shotStartFrame,
  });
  return { current, shotStartAnchor };
}
