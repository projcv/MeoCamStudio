import { z } from 'zod';

/**
 * CHARACTER WORKSHOP CONSTANTS — Single Source of Truth (Section B6 & B2).
 * Zero magic numbers in camera framing, studio stage, occlusion fade, or G22 checks.
 */
export const WORKSHOP = {
  defaultMode: 'studio' as const,
  fit: {
    margin: 0.08,
    fullBodyFrac: [0.7, 0.88] as readonly [number, number],
    faceHeadFrac: 0.45,
    autoFitDeltaThreshold: 0.05,
  },
  camera: {
    fovDeg: 30,
    pitchClampDeg: [-10, 35] as readonly [number, number],
    transitionFrames: 8,
    dollyScaleRange: [0.55, 2.1] as readonly [number, number],
    minClearanceFromObstacle: 0.25,
  },
  stage: {
    floorRadiusCH: 2.0,
    backdrop: '#2a2a33',
    shadow: 'blob_soft' as const,
    backdropOptions: [
      { id: 'slate', label: 'Xám studio', hex: '#2a2a33' },
      { id: 'warm', label: 'Nâu ấm', hex: '#2f2925' },
      { id: 'olive', label: 'Xanh trầm', hex: '#27312e' },
      { id: 'light', label: 'Xám sáng', hex: '#4a4d57' },
    ] as const,
  },
  occlusion: {
    fadeOpacity: 0.15,
    fadeFrames: 6,
    samplePoints: 9,
  },
  atmosphere: {
    workshopDust: false,
  },
} as const;

export const WorkshopModeSchema = z.enum(['studio', 'context']);
export type WorkshopMode = z.infer<typeof WorkshopModeSchema>;

export const WorkshopPresetIdSchema = z.enum([
  'full',
  'three_quarter',
  'bust',
  'face',
  'hands',
  'back',
]);
export type WorkshopPresetId = z.infer<typeof WorkshopPresetIdSchema>;

export interface WorkshopCameraPresetSpec {
  readonly id: WorkshopPresetId;
  readonly label: string;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  /** Vertical slice [yMinFrac, yMaxFrac] of character bbox framed by this preset */
  readonly verticalSlice: readonly [number, number];
  /** Target vertical fill fraction of viewport height */
  readonly targetFillFrac: number;
  /** Additional local focus X/Z bias (in bbox width/depth units) */
  readonly focusBias: readonly [number, number];
}

export const WORKSHOP_CAMERA_PRESETS: Record<WorkshopPresetId, WorkshopCameraPresetSpec> = {
  full: {
    id: 'full',
    label: 'Toàn thân',
    yawDeg: 0,
    pitchDeg: 8,
    verticalSlice: [0.0, 1.0],
    targetFillFrac: 0.8,
    focusBias: [0, 0],
  },
  three_quarter: {
    id: 'three_quarter',
    label: '3/4',
    yawDeg: 35,
    pitchDeg: 8,
    verticalSlice: [0.0, 1.0],
    targetFillFrac: 0.8,
    focusBias: [0, 0],
  },
  bust: {
    id: 'bust',
    label: 'Nửa người',
    yawDeg: 20,
    pitchDeg: 5,
    verticalSlice: [0.46, 1.0],
    targetFillFrac: 0.8,
    focusBias: [0, 0],
  },
  face: {
    id: 'face',
    label: 'Mặt',
    yawDeg: 15,
    pitchDeg: 0,
    verticalSlice: [0.64, 1.0],
    targetFillFrac: 0.62,
    focusBias: [0, 0.04],
  },
  hands: {
    id: 'hands',
    label: 'Tay',
    yawDeg: 25,
    pitchDeg: 15,
    verticalSlice: [0.34, 0.72],
    targetFillFrac: 0.76,
    focusBias: [0.08, 0.08],
  },
  back: {
    id: 'back',
    label: 'Lưng',
    yawDeg: 180,
    pitchDeg: 8,
    verticalSlice: [0.0, 1.0],
    targetFillFrac: 0.8,
    focusBias: [0, 0],
  },
};

export const ALL_WORKSHOP_PRESETS: readonly WorkshopCameraPresetSpec[] = [
  WORKSHOP_CAMERA_PRESETS.full,
  WORKSHOP_CAMERA_PRESETS.three_quarter,
  WORKSHOP_CAMERA_PRESETS.bust,
  WORKSHOP_CAMERA_PRESETS.face,
  WORKSHOP_CAMERA_PRESETS.hands,
  WORKSHOP_CAMERA_PRESETS.back,
];
