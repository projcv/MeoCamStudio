/**
 * 2.5D Stage Automated QA Gates (P6-2, §7)
 * Reuses thresholds from `qa.config.ts`. Pure TypeScript — zero React imports.
 *
 * Evaluates at first, middle, and last frame of each shot:
 *   - speaker-safe: speaker's head stays inside safe area
 *   - speaker-size: speaker is >= 25% of frame height in close/medium shots
 *   - speaker-occluded: another character or set object covers <= 10% of speaker's face
 *   - speaker-facing: speaker does not show `back` view unless requested
 *   - caption-face: caption band does not overlap any speaking face
 *   - camera-volume: camera stays inside scene camVolume and does not show void
 *
 * `voice_over` shots skip speaker-* gates when the narrator is not on stage.
 */

import { getQaConfig, type QaAspectPreset } from '../../../qa.config';
import type { StageFrameMeta } from '../createStage';
import { getSceneSpecV3 } from '../../scene/specs';
import { clampToCamVolume } from '../../scene/camVolume';

export type StageQaGateId =
  | 'speaker-safe'
  | 'speaker-size'
  | 'speaker-occluded'
  | 'speaker-facing'
  | 'caption-face'
  | 'camera-volume';

export type ShotSamplePoint = 'first' | 'middle' | 'last';

export interface StageQaViolation {
  readonly gate: StageQaGateId;
  readonly shotId: string;
  readonly sample: ShotSamplePoint;
  readonly frame: number;
  readonly message: string;
  readonly value?: number;
  readonly threshold?: number;
}

export interface StageQaShotReport {
  readonly shotId: string;
  readonly sceneId: string;
  readonly pass: boolean;
  readonly skippedSpeakerGates: boolean;
  readonly violations: StageQaViolation[];
}

export interface StageQaReport {
  readonly pass: boolean;
  readonly aspect: QaAspectPreset;
  readonly totalShots: number;
  readonly passedShots: number;
  readonly failedShots: number;
  readonly violations: StageQaViolation[];
  readonly shots: StageQaShotReport[];
}

export interface StageQaThresholds {
  readonly minSpeakerHeightCloseMedium: number;
  readonly maxSpeakerOcclusionRatio: number;
  readonly cameraVolumeEpsilonM: number;
}

export const STAGE_QA_THRESHOLDS: StageQaThresholds = {
  minSpeakerHeightCloseMedium: 0.25,
  maxSpeakerOcclusionRatio: 0.1,
  cameraVolumeEpsilonM: 0.05,
};

export interface StageQaFrameInput {
  readonly shotId: string;
  readonly sample: ShotSamplePoint;
  readonly meta: StageFrameMeta;
  /** True when the script explicitly asks for a back-facing speaker */
  readonly allowBackFacing?: boolean;
  /** Normalized shot framing hint: 'close' | 'medium' | 'wide' | 'ots' | 'insert' */
  readonly shotSize?: 'close' | 'medium' | 'wide' | 'ots' | 'insert';
  /** True when captions are rendered on this frame */
  readonly hasCaption?: boolean;
  /** Optional caption vertical band top (0..1, 0 = top, 1 = bottom) */
  readonly captionTopY?: number;
  /** Optional pre-measured occlusion ratio (0..1) of the speaker's face by props/actors */
  readonly measuredOcclusionRatio?: number;
}

function estimatePartnerOcclusionRatio(meta: StageFrameMeta): number {
  if (!meta.speakerAnchors || !meta.partnerAnchors) return 0;
  const [cx, cy, cz] = meta.cameraPos;
  const { x: sx, y: sy, z: sz } = meta.speakerAnchors.eye;
  const { x: px, y: py, z: pz } = meta.partnerAnchors.eye;

  const camToSpeakerX = sx - cx;
  const camToSpeakerY = sy - cy;
  const camToSpeakerZ = sz - cz;
  const distS = Math.hypot(camToSpeakerX, camToSpeakerY, camToSpeakerZ);
  if (distS < 1e-4) return 0;

  const dirX = camToSpeakerX / distS;
  const dirY = camToSpeakerY / distS;
  const dirZ = camToSpeakerZ / distS;

  const camToPartnerX = px - cx;
  const camToPartnerY = py - cy;
  const camToPartnerZ = pz - cz;
  const proj = camToPartnerX * dirX + camToPartnerY * dirY + camToPartnerZ * dirZ;

  // Partner must be strictly between camera and speaker
  if (proj <= 0.15 || proj >= distS - 0.15) return 0;

  const perpX = camToPartnerX - dirX * proj;
  const perpY = camToPartnerY - dirY * proj;
  const perpZ = camToPartnerZ - dirZ * proj;
  const perpDist = Math.hypot(perpX, perpY, perpZ);

  // Approximate head/torso occluder radius in world units (~0.32m * 1.2)
  const occluderRadius = 0.38;
  const faceRadius = 0.22;
  if (perpDist >= occluderRadius + faceRadius) return 0;
  const overlap = Math.max(0, Math.min(1, (occluderRadius + faceRadius - perpDist) / (faceRadius * 2)));
  return overlap;
}

export function getShotSampleFrames(
  startFrame: number,
  endFrame: number,
  outputFps: 30 | 60
): Array<{ sample: ShotSamplePoint; frame: number }> {
  const scale = outputFps / 30;
  const first = Math.max(0, Math.round(startFrame * scale));
  const last = Math.max(first, Math.round(endFrame * scale) - 1);
  const middle = Math.round((first + last) * 0.5);
  return [
    { sample: 'first', frame: first },
    { sample: 'middle', frame: middle },
    { sample: 'last', frame: last },
  ];
}

export function evaluateStageQaFrame(
  input: StageQaFrameInput,
  aspect: QaAspectPreset
): StageQaViolation[] {
  const qa = getQaConfig(aspect);
  const { shotId, sample, meta } = input;
  const violations: StageQaViolation[] = [];

  const skipSpeakerGates = meta.isVoiceOver && !meta.speakerScreenVisible;

  if (!skipSpeakerGates) {
    // 1. speaker-safe
    if (meta.speakerHeadScreen) {
      const { x, y } = meta.speakerHeadScreen;
      const { safeXMin, safeXMax, safeYMin, safeYMax } = qa.framing;
      if (x < safeXMin || x > safeXMax || y < safeYMin || y > safeYMax) {
        violations.push({
          gate: 'speaker-safe',
          shotId,
          sample,
          frame: meta.frame,
          message: `Speaker head (${x.toFixed(3)}, ${y.toFixed(3)}) outside safe area [${safeXMin}..${safeXMax}, ${safeYMin}..${safeYMax}]`,
          value: y,
          threshold: safeYMax,
        });
      }
    }

    // 2. speaker-size
    const isCloseOrMedium = input.shotSize === 'close' || input.shotSize === 'medium';
    if (isCloseOrMedium && meta.speakerBoundsScreen) {
      const hFrac = meta.speakerBoundsScreen.heightFrac;
      const minH = STAGE_QA_THRESHOLDS.minSpeakerHeightCloseMedium;
      if (hFrac < minH) {
        violations.push({
          gate: 'speaker-size',
          shotId,
          sample,
          frame: meta.frame,
          message: `Speaker height ${(hFrac * 100).toFixed(1)}% < ${(minH * 100).toFixed(0)}% in ${input.shotSize} shot`,
          value: hFrac,
          threshold: minH,
        });
      }
    }

    // 3. speaker-occluded
    const occ = input.measuredOcclusionRatio ?? estimatePartnerOcclusionRatio(meta);
    if (occ > STAGE_QA_THRESHOLDS.maxSpeakerOcclusionRatio) {
      violations.push({
        gate: 'speaker-occluded',
        shotId,
        sample,
        frame: meta.frame,
        message: `Speaker face occluded by ${(occ * 100).toFixed(1)}% (> ${(STAGE_QA_THRESHOLDS.maxSpeakerOcclusionRatio * 100).toFixed(0)}%)`,
        value: occ,
        threshold: STAGE_QA_THRESHOLDS.maxSpeakerOcclusionRatio,
      });
    }

    // 4. speaker-facing
    if (meta.speakerView === 'back' && !input.allowBackFacing) {
      violations.push({
        gate: 'speaker-facing',
        shotId,
        sample,
        frame: meta.frame,
        message: `Speaker is showing back view without explicit script request`,
      });
    }

    // 5. caption-face
    if (input.hasCaption && meta.speakerHeadScreen) {
      const captionTopY = input.captionTopY ?? 1 - qa.caption.bottomAvoidPct;
      if (meta.speakerHeadScreen.y >= captionTopY) {
        violations.push({
          gate: 'caption-face',
          shotId,
          sample,
          frame: meta.frame,
          message: `Speaking face y=${meta.speakerHeadScreen.y.toFixed(3)} overlaps caption band y>=${captionTopY.toFixed(3)}`,
          value: meta.speakerHeadScreen.y,
          threshold: captionTopY,
        });
      }
    }
  }

  // 6. camera-volume (checked even on voice_over shots)
  if (meta.sceneId) {
    try {
      const spec = getSceneSpecV3(meta.sceneId);
      const posVec: [number, number, number] = [
        meta.cameraPos[0],
        meta.cameraPos[1],
        meta.cameraPos[2],
      ];
      const clamped = clampToCamVolume(spec, posVec);
      const delta = Math.hypot(
        clamped[0] - posVec[0],
        clamped[1] - posVec[1],
        clamped[2] - posVec[2]
      );
      if (delta > STAGE_QA_THRESHOLDS.cameraVolumeEpsilonM) {
        violations.push({
          gate: 'camera-volume',
          shotId,
          sample,
          frame: meta.frame,
          message: `Camera outside camVolume of "${meta.sceneId}" by ${delta.toFixed(3)}m`,
          value: delta,
          threshold: STAGE_QA_THRESHOLDS.cameraVolumeEpsilonM,
        });
      }
    } catch {
      // Unknown scene id is handled strictly elsewhere
    }
  }

  return violations;
}

export function buildStageQaReport(
  aspect: QaAspectPreset,
  samples: readonly StageQaFrameInput[]
): StageQaReport {
  const byShot = new Map<string, StageQaFrameInput[]>();
  for (const s of samples) {
    const list = byShot.get(s.shotId) ?? [];
    list.push(s);
    byShot.set(s.shotId, list);
  }

  const shots: StageQaShotReport[] = [];
  const allViolations: StageQaViolation[] = [];

  for (const [shotId, shotSamples] of byShot) {
    const violations: StageQaViolation[] = [];
    let skippedSpeakerGates = false;
    for (const s of shotSamples) {
      if (s.meta.isVoiceOver && !s.meta.speakerScreenVisible) {
        skippedSpeakerGates = true;
      }
      violations.push(...evaluateStageQaFrame(s, aspect));
    }
    allViolations.push(...violations);
    shots.push({
      shotId,
      sceneId: shotSamples[0]?.meta.sceneId ?? '',
      pass: violations.length === 0,
      skippedSpeakerGates,
      violations,
    });
  }

  const passedShots = shots.filter((s) => s.pass).length;
  return {
    pass: allViolations.length === 0,
    aspect,
    totalShots: shots.length,
    passedShots,
    failedShots: shots.length - passedShots,
    violations: allViolations,
    shots,
  };
}
