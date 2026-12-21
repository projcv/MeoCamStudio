/**
 * MÉO CAM 3D STUDIO — DESIGN TOKENS (SINGLE SOURCE OF TRUTH)
 * All geometry dimensions, colors, camera presets, mood-to-action rules,
 * caption styling, loudness/mix targets, and QA thresholds live here.
 * Components must NEVER hardcode magic numbers — import from tokens.
 */

import {
  ACTION_IDS,
  CAMERA_INTENT_IDS,
  MOOD_IDS,
} from '../registry/enums';

export type QualityTier = 'high' | 'mid' | 'low';
export type AspectMode = '16x9' | '9x16';
export type MoodType =
  | 'dramatic'
  | 'intense'
  | 'sad'
  | 'witty'
  | 'neutral'
  | 'happy'
  | 'scared'
  | 'angry'
  | 'warm'
  | 'mysterious'
  | 'surprised';

export type ActionType =
  // Legacy 13 actions (preserved verbatim)
  | 'idle'
  | 'talk'
  | 'walk'
  | 'push_cart'
  | 'eat'
  | 'shock_jump'
  | 'wave'
  | 'laugh_bounce'
  | 'point'
  | 'cry'
  | 'dizzy'
  | 'neutral'
  | 'hold'
  | 'carry'
  // Phase 1 Locomotion & Posture
  | 'run'
  | 'jump'
  | 'crouch'
  | 'crawl'
  | 'walk_back'
  | 'kneel'
  | 'lie_down'
  | 'bow'
  | 'stand'
  | 'sit'
  | 'stand_up'
  // Phase 1 Expressive Gestures
  | 'nod'
  | 'clap'
  | 'hug'
  | 'laugh'
  | 'dance'
  | 'celebrate'
  | 'shrug'
  // Phase 1 Labor & Prop Manipulation
  | 'push'
  | 'pull'
  | 'throw'
  | 'catch'
  | 'sweep'
  | 'dig'
  | 'cut'
  | 'write'
  | 'photograph'
  | 'play'
  // Phase 2 Interactive, Social, Martial & Muscular Actions
  | 'shake_hand'
  | 'high_five'
  | 'salute'
  | 'arms_crossed'
  | 'thinking_chin'
  | 'pray_namaste'
  | 'flex_muscles'
  | 'boxing_punch'
  | 'martial_stance'
  | 'kick_strike'
  | 'check_phone'
  | 'stretch_yawn';

export type BodyVariant =
  | 'standard'
  | 'belly_chief'
  | 'elder'
  | 'woman_tuthan'
  | 'child'
  | 'slim_tall'
  | 'stocky_worker'
  | 'soldier_broad'
  | 'round_plump'
  | 'hunched_porter'
  | 'muscular_titan';

export type CameraIntent =
  | 'establishing_wide'
  | 'readable_action'
  | 'reaction'
  | 'insert'
  | 'reveal_pullback'
  | 'orbit'
  | 'ots'
  | 'low_angle'
  | 'high_angle';

export type Vec3Tuple = readonly [number, number, number];

export interface CameraPresetConfig {
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly fov: number;
  readonly elevation: 'low' | 'eye' | 'high';
  readonly angleBand: 'front' | 'three_quarter' | 'side' | 'over_shoulder' | 'orbit';
  readonly durationFrames: number;
  readonly easing: 'linear' | 'easeInOutCubic' | 'easeInOutSine' | 'easeOutQuart';
}

export const TOKENS = {
  /** Base unit: vertical head diameter H = 1.0 */
  H: 1.0,
  fps: 30,

  head: {
    radius: 0.5,
    scale: [1.08, 1.0, 0.96] as Vec3Tuple,
    decalRadiusOffset: 0.012,
    blinkDurationFrames: 4,
    blinkMinIntervalFrames: 75,
    blinkMaxIntervalFrames: 165,
    mouthBeatsPerSecond: 5,
  },

  colors: {
    head: '#f8f7f2',
    angry: '#7b3fe4',
    outline: '#1f1a18',
    captionAccent: '#ffd84a',
    captionPrimary: '#ffffff',
    captionStroke: '#120f0d',
    hostScarf: '#f97316',
    hostBeanie: '#ea580c',
    hostTunic: '#2d3748',
    hostTrim: '#ffd84a',
    blobShadow: '#0d0b0a',
  },

  toon: {
    gradientStops: [72, 168, 255] as readonly [number, number, number],
    outlineWidthRatio: 0.04, // ~4% of head width
    outlineReferenceDistance: 5.0,
    outlineMinScale: 0.65,
    outlineMaxScale: 1.85,
    outfitTextureSize: 512,
  },

  body: {
    standard: {
      height: 1.22,
      width: 0.78,
      lean: 0.0,
      bellyFactor: 1.0,
      shoulderRatio: 0.92,
      hipRatio: 0.92,
      depthRatio: 0.86,
    },
    belly_chief: {
      height: 1.12,
      width: 0.96,
      lean: -0.04,
      bellyFactor: 1.32,
      shoulderRatio: 0.82,
      hipRatio: 1.02,
      depthRatio: 1.02,
    },
    elder: {
      height: 1.10,
      width: 0.64,
      lean: 0.10,
      bellyFactor: 0.92,
      shoulderRatio: 0.90,
      hipRatio: 0.90,
      depthRatio: 0.82,
    },
    woman_tuthan: {
      height: 1.24,
      width: 0.68,
      lean: 0.01,
      bellyFactor: 0.82,
      shoulderRatio: 0.88,
      hipRatio: 1.16,
      depthRatio: 0.80,
    },
    child: {
      height: 0.84,
      width: 0.62,
      lean: 0.0,
      bellyFactor: 1.0,
      shoulderRatio: 0.94,
      hipRatio: 0.92,
      depthRatio: 0.92,
    },
    slim_tall: {
      height: 1.34,
      width: 0.62,
      lean: 0.0,
      bellyFactor: 0.88,
      shoulderRatio: 0.96,
      hipRatio: 0.88,
      depthRatio: 0.78,
    },
    stocky_worker: {
      height: 1.12,
      width: 0.94,
      lean: 0.0,
      bellyFactor: 1.04,
      shoulderRatio: 1.04,
      hipRatio: 0.92,
      depthRatio: 0.94,
    },
    soldier_broad: {
      height: 1.26,
      width: 0.92,
      lean: -0.02,
      bellyFactor: 0.92,
      shoulderRatio: 1.06,
      hipRatio: 0.80,
      depthRatio: 0.88,
    },
    round_plump: {
      height: 1.10,
      width: 0.92,
      lean: 0.0,
      bellyFactor: 1.22,
      shoulderRatio: 0.84,
      hipRatio: 0.98,
      depthRatio: 1.0,
    },
    hunched_porter: {
      height: 1.14,
      width: 0.74,
      lean: 0.16,
      bellyFactor: 0.98,
      shoulderRatio: 0.94,
      hipRatio: 0.90,
      depthRatio: 0.88,
    },
    muscular_titan: {
      height: 1.30,
      width: 1.06,
      lean: -0.05,
      bellyFactor: 0.78,
      shoulderRatio: 1.18,
      hipRatio: 0.74,
      depthRatio: 0.94,
    },
  } as const satisfies Record<
    BodyVariant,
    {
      height: number;
      width: number;
      lean: number;
      bellyFactor: number;
      shoulderRatio: number;
      hipRatio: number;
      depthRatio: number;
    }
  >,

  limb: {
    armRadius: 0.029,
    legRadius: 0.035,
    armLength: 0.72,
    legLength: 0.68,
    footHeight: 0.09,
    footLength: 0.24,
    footWidth: 0.13,
    handRadius: 0.068,
    shoulderYRatio: 0.84,
    hipSpacing: 0.18,
    shoulderSpacing: 0.41,
  },

  ground: {
    levelY: 0.0,
    tolerance: 0.035,
    blobShadowYOffset: 0.008,
    blobShadowOpacity: 0.44,
    blobShadowRadius: 0.56,
  },

  lighting: {
    maxShadowCasters: 2,
    primaryShadowMapSize: 2048,
    secondaryShadowMapSize: 1024,
    shadowBias: -0.0005,
    shadowNormalBias: 0.02,
  },

  renderBudget: {
    maxDrawCalls: 400,
    minEffectiveFps: 1.0,
    hardFloorFps: 0.5,
  },

  camera: {
    pullBackFrames: 24, // within 15–32
    pullBackMinFrames: 15,
    pullBackMaxFrames: 32,
    crossDissolveFrames: 8, // within 6–10
    near: 0.1,
    far: 120,
    presets16x9: {
      establishing_wide: {
        position: [0.0, 2.9, 8.6],
        target: [0.0, 1.35, 0.0],
        fov: 46,
        elevation: 'high',
        angleBand: 'front',
        durationFrames: 30,
        easing: 'easeInOutCubic',
      },
      readable_action: {
        position: [2.4, 2.05, 5.2],
        target: [0.0, 1.35, 0.0],
        fov: 38,
        elevation: 'eye',
        angleBand: 'three_quarter',
        durationFrames: 24,
        easing: 'easeInOutCubic',
      },
      reaction: {
        position: [0.65, 2.08, 3.1],
        target: [0.0, 1.98, 0.0],
        fov: 32,
        elevation: 'eye',
        angleBand: 'front',
        durationFrames: 18,
        easing: 'easeOutQuart',
      },
      insert: {
        position: [1.35, 1.48, 2.35],
        target: [0.35, 1.28, 0.25],
        fov: 28,
        elevation: 'eye',
        angleBand: 'side',
        durationFrames: 16,
        easing: 'easeOutQuart',
      },
      reveal_pullback: {
        position: [-1.4, 2.35, 7.4],
        target: [0.0, 1.4, 0.0],
        fov: 42,
        elevation: 'eye',
        angleBand: 'three_quarter',
        durationFrames: 28,
        easing: 'easeInOutCubic',
      },
      orbit: {
        position: [4.2, 2.2, 4.2],
        target: [0.0, 1.4, 0.0],
        fov: 38,
        elevation: 'eye',
        angleBand: 'orbit',
        durationFrames: 32,
        easing: 'easeInOutSine',
      },
      ots: {
        position: [-2.2, 2.15, 3.6],
        target: [0.4, 1.75, -0.5],
        fov: 34,
        elevation: 'eye',
        angleBand: 'over_shoulder',
        durationFrames: 20,
        easing: 'easeInOutCubic',
      },
      low_angle: {
        position: [1.9, 0.92, 4.1],
        target: [0.0, 1.85, 0.0],
        fov: 40,
        elevation: 'low',
        angleBand: 'three_quarter',
        durationFrames: 22,
        easing: 'easeOutQuart',
      },
      high_angle: {
        position: [-2.6, 4.4, 5.4],
        target: [0.0, 1.2, 0.0],
        fov: 44,
        elevation: 'high',
        angleBand: 'three_quarter',
        durationFrames: 24,
        easing: 'easeInOutCubic',
      },
    } as const satisfies Record<CameraIntent, CameraPresetConfig>,

    /** Dedicated 9:16 Shorts framing — NOT cropped from 16:9 */
    presets9x16: {
      establishing_wide: {
        position: [0.0, 2.6, 9.8],
        target: [0.0, 1.25, 0.0],
        fov: 52,
        elevation: 'high',
        angleBand: 'front',
        durationFrames: 28,
        easing: 'easeInOutCubic',
      },
      readable_action: {
        position: [1.8, 1.95, 6.2],
        target: [0.0, 1.2, 0.0],
        fov: 44,
        elevation: 'eye',
        angleBand: 'three_quarter',
        durationFrames: 22,
        easing: 'easeInOutCubic',
      },
      reaction: {
        position: [0.45, 2.02, 3.8],
        target: [0.0, 1.85, 0.0],
        fov: 38,
        elevation: 'eye',
        angleBand: 'front',
        durationFrames: 18,
        easing: 'easeOutQuart',
      },
      insert: {
        position: [1.1, 1.45, 2.9],
        target: [0.3, 1.22, 0.25],
        fov: 34,
        elevation: 'eye',
        angleBand: 'side',
        durationFrames: 16,
        easing: 'easeOutQuart',
      },
      reveal_pullback: {
        position: [-1.1, 2.2, 8.6],
        target: [0.0, 1.25, 0.0],
        fov: 48,
        elevation: 'eye',
        angleBand: 'three_quarter',
        durationFrames: 26,
        easing: 'easeInOutCubic',
      },
      orbit: {
        position: [3.6, 2.1, 5.0],
        target: [0.0, 1.25, 0.0],
        fov: 44,
        elevation: 'eye',
        angleBand: 'orbit',
        durationFrames: 30,
        easing: 'easeInOutSine',
      },
      ots: {
        position: [-1.7, 2.05, 4.4],
        target: [0.3, 1.65, -0.3],
        fov: 40,
        elevation: 'eye',
        angleBand: 'over_shoulder',
        durationFrames: 20,
        easing: 'easeInOutCubic',
      },
      low_angle: {
        position: [1.4, 0.88, 5.0],
        target: [0.0, 1.7, 0.0],
        fov: 45,
        elevation: 'low',
        angleBand: 'three_quarter',
        durationFrames: 22,
        easing: 'easeOutQuart',
      },
      high_angle: {
        position: [-2.0, 4.2, 6.4],
        target: [0.0, 1.1, 0.0],
        fov: 48,
        elevation: 'high',
        angleBand: 'three_quarter',
        durationFrames: 24,
        easing: 'easeInOutCubic',
      },
    } as const satisfies Record<CameraIntent, CameraPresetConfig>,
  },

  caption: {
    yRatio: 0.68,
    minWordsPerGroup: 1,
    maxWordsPerGroup: 2,
    minDisplayFrames: 6,
    protectedPhrases: ['Méo Cam', 'Lão Hạc', 'Cậu Vàng', 'Ông Giáo', 'Binh Tư'],
  },

  safeArea: {
    short9x16: {
      bottomRatio: 0.2,
      rightRatio: 0,
      topRatio: 0.04,
      leftRatio: 0.02,
    },
  },

  mix: {
    vo: 1.0,
    sfxMin: 0.35,
    sfxMax: 0.55,
    sfxDefault: 0.45,
    bgm: 0.35,
    bgmDuckDbMin: 6,
    bgmDuckDbMax: 10,
    bgmDuckDbDefault: 8,
  },

  loudness: {
    targetLUFS: -15,
    toleranceLUFS: 1.0,
    truePeakMaxDBTP: -1.0,
  },

  shot: {
    minSec: 2.5,
    maxSec: 8.0,
    maxConsecutiveTalkSec: 8.0,
    maxDeadAirSec: 1.5,
    maxSyncDriftMs: 100,
    minContrastRatioHeadBg: 3.0,
  },

  /** Mood -> allowed ActionType whitelist (v2.0 + Phase 1 & Phase 2 Interactive Actions) */
  moodActions: {
    dramatic: [
      'walk', 'hold', 'point', 'talk', 'neutral', 'carry', 'shock_jump', 'idle', 'dizzy',
      'run', 'jump', 'kneel', 'bow', 'stand', 'sit', 'stand_up', 'nod', 'push', 'pull', 'throw', 'catch', 'cut', 'write', 'photograph', 'walk_back', 'crouch',
      'salute', 'arms_crossed', 'thinking_chin', 'pray_namaste', 'flex_muscles', 'boxing_punch', 'martial_stance', 'kick_strike', 'shake_hand',
    ],
    intense: [
      'shock_jump', 'point', 'walk', 'push_cart', 'talk', 'carry', 'hold', 'dizzy',
      'run', 'jump', 'crouch', 'crawl', 'walk_back', 'kneel', 'stand', 'push', 'pull', 'throw', 'catch', 'dig', 'cut', 'sweep',
      'flex_muscles', 'boxing_punch', 'martial_stance', 'kick_strike', 'arms_crossed', 'salute',
    ],
    sad: [
      'cry', 'dizzy', 'neutral', 'idle', 'hold', 'walk', 'talk',
      'kneel', 'lie_down', 'bow', 'stand', 'sit', 'stand_up', 'nod', 'hug', 'shrug', 'crouch', 'walk_back', 'write',
      'pray_namaste', 'thinking_chin', 'arms_crossed', 'check_phone',
    ],
    witty: [
      'wave', 'laugh_bounce', 'point', 'talk', 'eat', 'idle', 'walk', 'hold', 'dizzy',
      'run', 'jump', 'bow', 'stand', 'sit', 'stand_up', 'nod', 'clap', 'laugh', 'dance', 'celebrate', 'shrug', 'play', 'photograph', 'throw', 'catch',
      'high_five', 'shake_hand', 'flex_muscles', 'arms_crossed', 'thinking_chin', 'check_phone', 'stretch_yawn', 'salute',
    ],
    neutral: [
      'idle', 'talk', 'walk', 'neutral', 'hold', 'carry', 'eat', 'point', 'wave', 'dizzy',
      'run', 'jump', 'crouch', 'crawl', 'walk_back', 'kneel', 'lie_down', 'bow', 'stand', 'sit', 'stand_up', 'nod', 'clap', 'hug', 'shrug', 'push', 'pull', 'throw', 'catch', 'sweep', 'dig', 'cut', 'write', 'photograph', 'play', 'push_cart',
      'shake_hand', 'high_five', 'salute', 'arms_crossed', 'thinking_chin', 'pray_namaste', 'flex_muscles', 'boxing_punch', 'martial_stance', 'kick_strike', 'check_phone', 'stretch_yawn',
    ],
    happy: [
      'idle', 'talk', 'walk', 'wave', 'laugh_bounce', 'laugh', 'clap', 'dance', 'celebrate', 'hug', 'jump', 'run', 'nod', 'bow', 'eat', 'play', 'hold', 'carry', 'sit', 'stand', 'stand_up', 'photograph', 'point', 'throw', 'catch',
      'shake_hand', 'high_five', 'salute', 'flex_muscles', 'stretch_yawn', 'check_phone', 'pray_namaste',
    ],
    scared: [
      'shock_jump', 'run', 'crouch', 'crawl', 'walk_back', 'kneel', 'cry', 'dizzy', 'idle', 'talk', 'walk', 'hold', 'shrug', 'jump', 'sit', 'stand', 'stand_up',
      'pray_namaste', 'martial_stance',
    ],
    angry: [
      'point', 'talk', 'walk', 'run', 'push', 'pull', 'throw', 'shock_jump', 'push_cart', 'stand', 'stand_up', 'shrug', 'cut', 'dig', 'idle', 'hold', 'carry', 'jump',
      'arms_crossed', 'flex_muscles', 'boxing_punch', 'martial_stance', 'kick_strike',
    ],
    warm: [
      'idle', 'talk', 'walk', 'wave', 'hug', 'nod', 'bow', 'clap', 'laugh', 'eat', 'hold', 'carry', 'sit', 'stand', 'stand_up', 'play', 'write', 'sweep', 'photograph', 'neutral', 'point',
      'shake_hand', 'high_five', 'pray_namaste', 'stretch_yawn', 'salute', 'check_phone',
    ],
    mysterious: [
      'idle', 'talk', 'walk', 'neutral', 'hold', 'point', 'crouch', 'walk_back', 'sit', 'stand', 'stand_up', 'nod', 'bow', 'write', 'photograph', 'shrug', 'carry', 'dizzy',
      'arms_crossed', 'thinking_chin', 'martial_stance', 'check_phone',
    ],
    surprised: [
      'shock_jump', 'jump', 'talk', 'idle', 'walk_back', 'point', 'wave', 'clap', 'shrug', 'stand', 'stand_up', 'sit', 'hold', 'catch', 'crouch', 'dizzy',
      'high_five', 'martial_stance', 'check_phone',
    ],
  } as const satisfies Record<MoodType, readonly ActionType[]>,
} as const;

export const ALL_ACTIONS: readonly ActionType[] = ACTION_IDS;

export const ALL_CAMERA_INTENTS: readonly CameraIntent[] = CAMERA_INTENT_IDS;

export const ALL_MOODS: readonly MoodType[] = MOOD_IDS;
