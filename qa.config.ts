/**
 * MEOCAM STUDIO — SINGLE SOURCE OF TRUTH QA CONFIGURATION
 * Every framing, pacing, camera, audio, caption, and asset threshold lives here.
 */

export type QaAspectPreset = '9:16' | '16:9' | '1:1';
export type ShotSizeId = 'wide' | 'medium' | 'close' | 'ots' | 'insert';

export interface QaFramingThresholds {
  /** Safe normalized screen rect for head bounding box (0..1) */
  safeXMin: number;
  safeXMax: number;
  safeYMin: number;
  safeYMax: number;
  /** Target eye-line band as fraction of frame height (0..1, top = 0) */
  eyeLineMin: number;
  eyeLineMax: number;
  /** Minimum face height ratio on screen per shot size */
  minFaceHeightRatio: Record<'close' | 'medium' | 'wide', number>;
  /** Default vertical FOV in degrees */
  defaultVFovDeg: number;
  /** Framing cushion multiplier around tight bounding height */
  paddingFactor: number;
}

export interface QaPacingThresholds {
  targetAvgShotSecMin: number;
  targetAvgShotSecMax: number;
  minShotSec: number;
  maxStaticShotSec: number;
  maxMovingShotSec: number;
  maxShortReactionShots: number;
  maxCutsPer1s: number;
  maxCutsPer5s: number;
  /** Maximum ratio of video duration where camera is effectively static (0..1) */
  maxStaticCameraRatio: number;
  minOutroShots: number;
}

export interface QaAudioThresholds {
  targetLufs: number;
  lufsTolerance: number;
  maxTruePeakDbtp: number;
  minLraLu: number;
  sampleRate: number;
}

export interface QaCaptionThresholds {
  maxLines: number;
  /** Platform UI safe areas (0..1 of frame height) */
  topAvoidPct: number;
  bottomAvoidPct: number;
}

export interface QaPresetConfig {
  aspect: QaAspectPreset;
  width: number;
  height: number;
  fps: number;
  framing: QaFramingThresholds;
  pacing: QaPacingThresholds;
  audio: QaAudioThresholds;
  caption: QaCaptionThresholds;
}

const SHARED_PACING: QaPacingThresholds = {
  targetAvgShotSecMin: 1.5,
  targetAvgShotSecMax: 3.5,
  minShotSec: 0.7,
  maxStaticShotSec: 4.0,
  maxMovingShotSec: 7.0,
  maxShortReactionShots: 2,
  maxCutsPer1s: 3,
  maxCutsPer5s: 6,
  maxStaticCameraRatio: 0.35,
  minOutroShots: 2,
};

const SHARED_AUDIO: QaAudioThresholds = {
  targetLufs: -14.0,
  lufsTolerance: 1.0,
  maxTruePeakDbtp: -1.0,
  minLraLu: 4.0,
  sampleRate: 48000,
};

const SHARED_CAPTION: QaCaptionThresholds = {
  maxLines: 2,
  topAvoidPct: 0.1,
  bottomAvoidPct: 0.2,
};

export const QA_CONFIG: Record<QaAspectPreset, QaPresetConfig> = {
  '9:16': {
    aspect: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    framing: {
      safeXMin: 0.02,
      safeXMax: 0.98,
      safeYMin: 0.04,
      safeYMax: 0.78,
      eyeLineMin: 0.25,
      eyeLineMax: 0.4,
      minFaceHeightRatio: { close: 0.22, medium: 0.1, wide: 0.04 },
      defaultVFovDeg: 50,
      paddingFactor: 1.15,
    },
    pacing: SHARED_PACING,
    audio: SHARED_AUDIO,
    caption: SHARED_CAPTION,
  },
  '16:9': {
    aspect: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    framing: {
      safeXMin: 0.08,
      safeXMax: 0.92,
      safeYMin: 0.08,
      safeYMax: 0.72,
      eyeLineMin: 0.28,
      eyeLineMax: 0.42,
      minFaceHeightRatio: { close: 0.22, medium: 0.1, wide: 0.04 },
      defaultVFovDeg: 40,
      paddingFactor: 1.15,
    },
    pacing: SHARED_PACING,
    audio: SHARED_AUDIO,
    caption: { ...SHARED_CAPTION, topAvoidPct: 0.06, bottomAvoidPct: 0.14 },
  },
  '1:1': {
    aspect: '1:1',
    width: 1080,
    height: 1080,
    fps: 30,
    framing: {
      safeXMin: 0.07,
      safeXMax: 0.93,
      safeYMin: 0.1,
      safeYMax: 0.68,
      eyeLineMin: 0.26,
      eyeLineMax: 0.4,
      minFaceHeightRatio: { close: 0.22, medium: 0.1, wide: 0.04 },
      defaultVFovDeg: 45,
      paddingFactor: 1.15,
    },
    pacing: SHARED_PACING,
    audio: SHARED_AUDIO,
    caption: { ...SHARED_CAPTION, topAvoidPct: 0.08, bottomAvoidPct: 0.16 },
  },
};

/**
 * Low-poly asset guardrails: prevent cameras from pushing closer than allowed
 * on blocky procedural models until their geometry detail is upgraded.
 */
export const ASSET_ALLOWED_SHOT_SIZES: Record<string, readonly ShotSizeId[]> = {
  animal_tabby_cat: ['wide', 'medium'],
  animal_corgi_dog: ['wide', 'medium'],
  animal_dino_trex: ['wide', 'medium'],
  animal_dino_triceratops: ['wide', 'medium'],
  animal_dino_pterodactyl: ['wide'],
};

export function getQaConfig(aspect: QaAspectPreset = '9:16'): QaPresetConfig {
  return QA_CONFIG[aspect] ?? QA_CONFIG['9:16'];
}

export function isShotSizeAllowedForAsset(assetId: string, shotSize: ShotSizeId): boolean {
  const allowed = ASSET_ALLOWED_SHOT_SIZES[assetId];
  if (!allowed) return true;
  return allowed.includes(shotSize);
}

/**
 * Pure deterministic framing distance helper:
 * d = (regionHeight / 2) / tan(vFOV / 2) * paddingFactor
 */
export function computeFramingDistance(
  regionHeightM: number,
  vFovDeg: number,
  paddingFactor = 1.15
): number {
  const halfRad = (Math.max(10, Math.min(120, vFovDeg)) * Math.PI) / 360;
  return (Math.max(0.1, regionHeightM) * 0.5 * paddingFactor) / Math.tan(halfRad);
}
