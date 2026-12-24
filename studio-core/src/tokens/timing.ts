/**
 * TIMING & ACTING TOKENS (Section 2A.2, 2A.4, 5.5 + Phase 1 Engine Upgrade)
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
    // Legacy 13 verbs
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
    // Phase 1: 31 new verbs
    run_to: { anticipationFrames: 2, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic', fastAction: true },
    turn_to: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 3, easing: 'easeOutQuart' },
    kneel: { anticipationFrames: 4, overshootRatio: 0.04, settleFrames: 5, easing: 'easeOutQuart' },
    lie_down: { anticipationFrames: 5, overshootRatio: 0.03, settleFrames: 6, easing: 'easeOutQuart' },
    bow: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 5, easing: 'easeInOutCubic' },
    stand: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
    crouch: { anticipationFrames: 3, overshootRatio: 0.06, settleFrames: 4, easing: 'easeOutQuart' },
    jump: { anticipationFrames: 4, overshootRatio: 0.14, settleFrames: 5, easing: 'easeOutBack', fastAction: true },
    wave: { anticipationFrames: 2, overshootRatio: 0.10, settleFrames: 4, easing: 'easeOutBack' },
    nod: { anticipationFrames: 1, overshootRatio: 0.06, settleFrames: 3, easing: 'easeInOutCubic' },
    clap: { anticipationFrames: 2, overshootRatio: 0.08, settleFrames: 4, easing: 'easeInOutCubic' },
    hug: { anticipationFrames: 4, overshootRatio: 0.05, settleFrames: 6, easing: 'easeInOutCubic' },
    shake_hand: { anticipationFrames: 3, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic' },
    high_five: { anticipationFrames: 3, overshootRatio: 0.15, settleFrames: 4, easing: 'easeOutBack', fastAction: true },
    pet: { anticipationFrames: 3, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    feed: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
    ride_on: { anticipationFrames: 4, overshootRatio: 0.07, settleFrames: 5, easing: 'easeOutQuart' },
    drive: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    dismount: { anticipationFrames: 4, overshootRatio: 0.06, settleFrames: 5, easing: 'easeOutQuart' },
    push: { anticipationFrames: 4, overshootRatio: 0.05, settleFrames: 5, easing: 'easeInOutCubic' },
    pull: { anticipationFrames: 4, overshootRatio: 0.06, settleFrames: 5, easing: 'easeInOutCubic' },
    throw: { anticipationFrames: 4, overshootRatio: 0.16, settleFrames: 5, easing: 'easeOutBack', fastAction: true },
    catch: { anticipationFrames: 3, overshootRatio: 0.10, settleFrames: 4, easing: 'easeOutQuart', fastAction: true },
    receive: { anticipationFrames: 3, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic' },
    eat: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
    play: { anticipationFrames: 2, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic' },
    write: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
    sweep: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
    dig: { anticipationFrames: 4, overshootRatio: 0.08, settleFrames: 5, easing: 'easeInOutCubic' },
    cut: { anticipationFrames: 2, overshootRatio: 0.06, settleFrames: 3, easing: 'easeInOutCubic' },
    photograph: { anticipationFrames: 3, overshootRatio: 0.04, settleFrames: 4, easing: 'easeOutQuart' },
    // Universal cinematic physical interaction verbs
    roll: { anticipationFrames: 4, overshootRatio: 0.12, settleFrames: 5, easing: 'easeOutQuart', fastAction: true },
    inspect: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    strike: { anticipationFrames: 5, overshootRatio: 0.18, settleFrames: 6, easing: 'easeOutBack', fastAction: true },
    hide_behind: { anticipationFrames: 3, overshootRatio: 0.08, settleFrames: 5, easing: 'easeOutQuart', fastAction: true },
    peek: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
    fall_over: { anticipationFrames: 3, overshootRatio: 0.14, settleFrames: 6, easing: 'easeOutBack', fastAction: true },
    // Universal mechanical, vehicle & sub-part interaction verbs
    steer: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
    buckle: { anticipationFrames: 3, overshootRatio: 0.07, settleFrames: 4, easing: 'easeOutQuart' },
    operate: { anticipationFrames: 2, overshootRatio: 0.06, settleFrames: 4, easing: 'easeInOutCubic' },
    pull_cord: { anticipationFrames: 3, overshootRatio: 0.10, settleFrames: 4, easing: 'easeOutBack' },
    // Universal anchor-driven prop & physical storytelling verbs
    plant: { anticipationFrames: 3, overshootRatio: 0.08, settleFrames: 5, easing: 'easeOutQuart' },
    climb: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 4, easing: 'easeInOutCubic' },
    hammer: { anticipationFrames: 3, overshootRatio: 0.16, settleFrames: 4, easing: 'easeOutBack', fastAction: true },
    chop: { anticipationFrames: 5, overshootRatio: 0.20, settleFrames: 6, easing: 'easeOutBack', fastAction: true },
    lounge: { anticipationFrames: 3, overshootRatio: 0.04, settleFrames: 6, easing: 'easeOutQuart' },
    toss_items: { anticipationFrames: 2, overshootRatio: 0.14, settleFrames: 4, easing: 'easeOutBack', fastAction: true },
    // GĐ2 universal world & daily-life verbs (17)
    climb_onto: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 5, easing: 'easeInOutCubic' },
    get_off: { anticipationFrames: 3, overshootRatio: 0.04, settleFrames: 5, easing: 'easeOutQuart' },
    turn_over: { anticipationFrames: 3, overshootRatio: 0.03, settleFrames: 6, easing: 'easeInOutCubic' },
    cover: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 5, easing: 'easeInOutCubic' },
    uncover: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 5, easing: 'easeOutQuart' },
    wear: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    take_off: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeOutQuart' },
    open: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 4, easing: 'easeOutQuart' },
    close: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    put_in: { anticipationFrames: 2, overshootRatio: 0.04, settleFrames: 4, easing: 'easeInOutCubic' },
    take_out: { anticipationFrames: 2, overshootRatio: 0.05, settleFrames: 4, easing: 'easeOutQuart' },
    switch: { anticipationFrames: 1, overshootRatio: 0.06, settleFrames: 3, easing: 'easeOutQuart' },
    close_eyes: { anticipationFrames: 1, overshootRatio: 0.02, settleFrames: 4, easing: 'easeInOutCubic' },
    open_eyes: { anticipationFrames: 1, overshootRatio: 0.04, settleFrames: 3, easing: 'easeOutQuart' },
    sleep: { anticipationFrames: 3, overshootRatio: 0.02, settleFrames: 6, easing: 'easeInOutCubic' },
    wake_up: { anticipationFrames: 3, overshootRatio: 0.05, settleFrames: 5, easing: 'easeOutQuart' },
    lean_on: { anticipationFrames: 2, overshootRatio: 0.03, settleFrames: 4, easing: 'easeInOutCubic' },
  } as const satisfies Record<string, VerbActingProfile>,
} as const;
