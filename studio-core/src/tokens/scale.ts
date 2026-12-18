/**
 * WORLD SCALE & STYLIZED PROPORTION STANDARD (Section V1-T02 & 5.5)
 * 1 CH (Character Height) = standard adult character height = 1.70 meters real-world.
 * All architecture and furniture dimensions are defined in real meters, converted by worldScale.
 */

export const SCALE = {
  /** 1.0 CH corresponds to 1.70m real-world height */
  standardHumanMeters: 1.7,
  /** World units per meter (so standard character = ~2.05 world units matching legacy stage scale) */
  chInWorldUnits: 2.04,
  get metersToWorld(): number {
    return this.chInWorldUnits / this.standardHumanMeters; // 1.2 world units per meter
  },

  /** Real-world architectural & furniture reference sizes in meters */
  realMeters: {
    doorHeight: 2.0,
    doorWidth: 0.9,
    deskHeight: 0.75,
    deskWidth: 1.35,
    deskDepth: 0.72,
    chairSeatHeight: 0.45,
    chairBackHeight: 0.88,
    windowSill: 0.9,
    windowHeight: 1.3,
    windowWidth: 1.1,
    bookshelfHeight: 2.0,
    bookshelfWidth: 1.1,
    bookshelfDepth: 0.36,
    cupHeight: 0.10,
    oilLampHeight: 0.26,
    roomCeilingHeight: 2.7,
    wallThickness: 0.18,
    baseboardHeight: 0.12,
    wainscotHeight: 0.92,
    crownHeight: 0.10,
  },

  /** Stylized character proportion ratios (head fraction of total character height) */
  proportion: {
    host: { headHeightFrac: 0.38, limbWidthToHead: 0.105, heightCH: 1.0 },
    child: { headHeightFrac: 0.42, limbWidthToHead: 0.10, heightCH: 0.78 },
    elder: { headHeightFrac: 0.32, limbWidthToHead: 0.095, heightCH: 0.94 },
    chief: { headHeightFrac: 0.34, limbWidthToHead: 0.12, heightCH: 1.04 },
    standard: { headHeightFrac: 0.36, limbWidthToHead: 0.105, heightCH: 1.0 },
    scholar: { headHeightFrac: 0.35, limbWidthToHead: 0.098, heightCH: 1.02 },
  },

  /** Allowed readability scale range for handheld/hero props at 390px mobile preview */
  readabilityScaleRange: [1.0, 1.25] as readonly [number, number],

  /** Dialogue spacing between two characters in CH */
  dialogueDistanceCH: [0.9, 1.4] as readonly [number, number],
  /** Max arm reach ratio before planner repositions actor to nearest stage mark */
  maxArmReachRatio: 0.95,
} as const;

export function metersToWorld(meters: number): number {
  return meters * SCALE.metersToWorld;
}

export function chToWorld(ch: number): number {
  return ch * SCALE.chInWorldUnits;
}
