/**
 * STUDIO 3D — SCENE TRANSITION COMPOSITOR (`cut | fade | wipe`)
 *
 * Implements deterministic 0.40s (within 0.35s–0.45s) frame-blending transitions
 * at scene/shot boundaries whenever `@transition fade` or `@transition wipe` is specified.
 */

import type { Shot, ShotPlan } from '../../studio-core/src/schemas';

export type SceneTransitionType = 'cut' | 'fade' | 'wipe' | 'dissolve';

/** Default transition duration (0.40s = 12 frames @ 30fps, inside 0.35s–0.45s spec; dissolve uses 0.65s montage overlap) */
export const DEFAULT_TRANSITION_DURATION_SEC = 0.4;
export const DISSOLVE_TRANSITION_DURATION_SEC = 0.65;

export interface ResolvedShotTransition {
  active: boolean;
  type: SceneTransitionType;
  /** Smoothstepped blend progress in [0, 1] (0 = outgoing scene, 1 = incoming scene) */
  progress: number;
  shot: Shot;
  shotIndex: number;
  prevShot: Shot | null;
  prevShotHoldFrame: number;
  /** Unique key per shot boundary so outgoing frame can be rendered once & cached */
  boundaryKey: string;
}

export function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Resolves whether `frame` lies inside an active `@transition fade` or `@transition wipe`
 * window at the start of a shot (especially between two consecutive `## @scene` blocks).
 */
export function resolveShotTransition(
  plan: ShotPlan,
  frame: number,
  durationSec = DEFAULT_TRANSITION_DURATION_SEC
): ResolvedShotTransition {
  let shotIndex = plan.shots.findIndex(
    (s) => frame >= s.time.start_frame && frame < s.time.end_frame
  );
  if (shotIndex < 0) {
    shotIndex = Math.max(0, plan.shots.length - 1);
  }
  const shot = plan.shots[shotIndex]!;
  const type: SceneTransitionType = shot.transition ?? 'cut';

  if (shotIndex === 0 || type === 'cut') {
    return {
      active: false,
      type,
      progress: 1,
      shot,
      shotIndex,
      prevShot: null,
      prevShotHoldFrame: 0,
      boundaryKey: '',
    };
  }

  const prevShot = plan.shots[shotIndex - 1]!;
  const fps = Math.max(1, plan.fps || 30);
  const clampedDur =
    type === 'dissolve'
      ? Math.max(0.45, Math.min(0.85, durationSec === DEFAULT_TRANSITION_DURATION_SEC ? DISSOLVE_TRANSITION_DURATION_SEC : durationSec))
      : Math.max(0.35, Math.min(0.45, durationSec));
  const shotSpanFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
  const transitionFrames = Math.max(
    4,
    Math.min(Math.floor(shotSpanFrames * (type === 'dissolve' ? 0.55 : 0.45)), Math.round(clampedDur * fps))
  );

  const localFrame = frame - shot.time.start_frame;
  if (localFrame < 0 || localFrame >= transitionFrames) {
    return {
      active: false,
      type,
      progress: 1,
      shot,
      shotIndex,
      prevShot,
      prevShotHoldFrame: Math.max(prevShot.time.start_frame, prevShot.time.end_frame - 1),
      boundaryKey: `${prevShot.shot_id}->${shot.shot_id}`,
    };
  }

  const raw = (localFrame + 0.5) / transitionFrames;
  return {
    active: true,
    type,
    progress: smoothstep01(raw),
    shot,
    shotIndex,
    prevShot,
    prevShotHoldFrame: Math.max(prevShot.time.start_frame, prevShot.time.end_frame - 1),
    boundaryKey: `${prevShot.shot_id}->${shot.shot_id}`,
  };
}

/**
 * Composites outgoing and incoming frames onto `ctx` using the requested transition mode:
 *   - `cut`:  hard cut directly to incoming frame
 *   - `fade`: smooth cross-dissolve (outgoing @ 1.0 + incoming @ progress)
 *   - `wipe`: smooth directional left-to-right wipe with subtle soft feathered seam
 */
export function compositeSceneTransition(
  ctx: CanvasRenderingContext2D,
  outgoingSource: CanvasImageSource,
  incomingSource: CanvasImageSource,
  width: number,
  height: number,
  type: SceneTransitionType,
  progress: number
): void {
  const p = Math.max(0, Math.min(1, progress));

  if (type === 'cut' || p >= 0.999) {
    ctx.drawImage(incomingSource, 0, 0, width, height);
    return;
  }

  if (p <= 0.001) {
    ctx.drawImage(outgoingSource, 0, 0, width, height);
    return;
  }

  if (type === 'fade' || type === 'dissolve') {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(outgoingSource, 0, 0, width, height);
    // Montage dissolve keeps both frames richly visible in the middle band (subtle S-curve overlap)
    ctx.globalAlpha = type === 'dissolve' ? 0.5 - 0.5 * Math.cos(Math.PI * p) : p;
    ctx.drawImage(incomingSource, 0, 0, width, height);
    ctx.restore();
    return;
  }

  // Directional cinema wipe (left-to-right reveal with soft feathered seam)
  const wipeX = Math.round(width * p);
  ctx.save();
  ctx.drawImage(outgoingSource, 0, 0, width, height);

  if (wipeX > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, wipeX, height);
    ctx.clip();
    ctx.drawImage(incomingSource, 0, 0, width, height);
    ctx.restore();
  }

  // Subtle feathered seam so wipe edge feels cinematic instead of razor-harsh
  const feather = Math.max(12, Math.round(width * 0.025));
  const seamGrad = ctx.createLinearGradient(wipeX - feather, 0, wipeX + feather, 0);
  seamGrad.addColorStop(0, 'rgba(18, 16, 14, 0)');
  seamGrad.addColorStop(0.5, 'rgba(18, 16, 14, 0.22)');
  seamGrad.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = seamGrad;
  ctx.fillRect(wipeX - feather, 0, feather * 2, height);
  ctx.restore();
}
