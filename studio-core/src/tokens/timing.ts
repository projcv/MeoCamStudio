/**
 * TIMING & ACTING TOKENS (Section 2A.2, 2A.4, 5.5)
 * Controls stepped "on twos" animation, fast_action "on ones" windows,
 * follow-through stagger, squash & stretch, and moving holds.
 */

export type EasingName = 'linear' | 'easeInOutCubic' | 'easeOutBack' | 'easeOutQuart';

export interface VerbActingProfile {
  readonly anticipationFrames: number;
  readonly overshootRatio: number;
  readonly settleFrames: number;
  readonly easing: EasingName;
  readonly fastAction?: boolean;
}

export const TIMING = {
  fps: 24,
  posesPerSecond: 12,
  step: 2, // "on twos"
  fastAction: {
    maxWindowFrames: 8,
    maxShareOfShot: 0.15,
  },
  followThroughStagger: 1,
  squash: {
    max: 0.18,
  },
  movingHold: {
    breathCycleFrames: 48,
    breathScaleAmp: 0.015,
    weightShiftCycleFrames: 64,
    weightShiftAmpCH: 0.01,
    headDriftAmpRad: 0.035,
  },
  gaze: {
    eyeLeadFrames: 4,
    blinkFramesOnTwos: 2,
    blinkScaleYMin: 0.1,
    maxEyeYawDeg: 26,
    maxEyePitchDeg: 16,
  },
  verbProfiles: {
    walk_to: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    look_at: { anticipationFrames: 2, overshootRatio: 0.08, settleFrames: 4, easing: 'easeOutBack' },
    pick_up: { anticipationFrames: 4, overshootRatio: 0.10, settleFrames: 4, easing: 'easeOutBack' },
    put_down: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 4, easing: 'easeOutQuart' },
    hold: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
    carry: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    open_door: { anticipationFrames: 4, overshootRatio: 0.09, settleFrames: 6, easing: 'easeOutBack' },
    sit: { anticipationFrames: 4, overshootRatio: 0.06, settleFrames: 6, easing: 'easeOutQuart' },
    stand_up: { anticipationFrames: 4, overshootRatio: 0.05, settleFrames: 5, easing: 'easeInOutCubic' },
    point_at: { anticipationFrames: 2, overshootRatio: 0.14, settleFrames: 4, easing: 'easeOutBack', fastAction: true },
    hand_over: { anticipationFrames: 3, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic' },
    read: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
    drink: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
  } as const satisfies Record<string, VerbActingProfile>,
} as const;
