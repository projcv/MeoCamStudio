/**
 * GĐ2 — UNIFIED AFFORDANCE & SLOT REGISTRY (SINGLE SOURCE OF TRUTH)
 *
 * Every sittable, lieable, support-surface, door, switch, vehicle, or standable
 * object in any SceneSpecV3 or Asset Library exposes geometry-derived `AffordanceSlot`s.
 *
 * Rules enforced (Section 0 + Section 2.3 + Section 2.11):
 *  - Zero hardcoded scene-specific if/else branches; all slot transforms derive from
 *    each prop's `meshKind` profile + `posM`, `dimsM`, `yawDeg`.
 *  - Extensible at runtime via `registerPropAffordanceProfile(meshKind, profile)` without
 *    editing engine code.
 *  - Zero silent fallback: semantic queries return structured `{ slot, validOptions }` so
 *    missing targets fail loudly with actionable suggestions.
 */

import { SCENE_TOKENS } from '../tokens/scene.tokens';
import type { ScenePropSpec, SceneSpecV3 } from '../scene/SceneSpec';

export type AffordanceSlotType =
  | 'seat'
  | 'bed'
  | 'surface'
  | 'door'
  | 'cover'
  | 'switch'
  | 'vehicle'
  | 'stand';

export interface AffordanceContacts {
  readonly pelvisY?: number;
  readonly backZ?: number;
  readonly feetY?: number;
  readonly headPos?: readonly [number, number, number];
  readonly leftHand?: readonly [number, number, number];
  readonly rightHand?: readonly [number, number, number];
}

export interface AffordanceSlot {
  readonly id: string;
  readonly propId: string;
  readonly meshKind: string;
  readonly type: AffordanceSlotType;
  /** World-space anchor [x, floorY, z] in meters */
  readonly pos: readonly [number, number, number];
  /** World-space facing yaw (radians, 0 = +Z) */
  readonly yawRad: number;
  /** Exact top support elevation in world meters (seat cushion top, mattress top, tabletop) */
  readonly supportSurfaceY: number;
  /** For 'bed' slots: unit vector in XZ from head/pillow toward feet */
  readonly bodyAxis?: readonly [number, number, number];
  /** For 'bed' slots: world position of head/pillow end on mattress */
  readonly headWorldPos?: readonly [number, number, number];
  /** Safe standing approach points in world meters */
  readonly approach: readonly (readonly [number, number, number])[];
  readonly contacts: AffordanceContacts;
  readonly allowedRoles?: readonly string[];
  readonly zoneId?: string;
  readonly capacity: number;
  readonly dimsM: readonly [number, number, number];
  readonly tags: readonly string[];
}

export interface PropSlotTemplate {
  readonly suffix: string;
  readonly type: AffordanceSlotType;
  /** Offset in prop-local meters relative to prop.posM (as fractions of [w, h, d] OR absolute meters) */
  readonly localOffsetM?: readonly [number, number];
  readonly localOffsetFrac?: readonly [number, number];
  /** Surface top height above prop.posM[1] (absolute meters OR fraction of dimsM[1]) */
  readonly surfaceYAbs?: number;
  readonly surfaceYFrac?: number;
  /** Facing yaw offset relative to prop.yawDeg */
  readonly yawOffsetDeg?: number;
  /** Approach offset in slot-local forward direction (meters) */
  readonly approachDistM?: number;
  /** For beds: local head->foot axis in prop local XZ before yaw rotation (default [0, 1] = +Z) */
  readonly localBodyAxisXZ?: readonly [number, number];
  readonly capacity?: number;
  readonly tags?: readonly string[];
}

export interface PropAffordanceProfile {
  readonly meshKind: string;
  readonly family:
    | 'seat'
    | 'bed'
    | 'table_surface'
    | 'dining_set'
    | 'door'
    | 'vehicle'
    | 'switch_device'
    | 'container'
    | 'decor';
  readonly slots: readonly PropSlotTemplate[];
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function localToWorldXZ(
  px: number,
  pz: number,
  localX: number,
  localZ: number,
  yawRad: number
): [number, number] {
  const sinY = Math.sin(yawRad);
  const cosY = Math.cos(yawRad);
  // Three.js right-handed rotation around +Y
  return [
    round3(px + localX * cosY + localZ * sinY),
    round3(pz - localX * sinY + localZ * cosY),
  ];
}

function rotateDirXZ(lx: number, lz: number, yawRad: number): [number, number, number] {
  const sinY = Math.sin(yawRad);
  const cosY = Math.cos(yawRad);
  const wx = lx * cosY + lz * sinY;
  const wz = -lx * sinY + lz * cosY;
  const len = Math.hypot(wx, wz) || 1;
  return [round3(wx / len), 0, round3(wz / len)];
}

/**
 * Canonical data-driven prop affordance registry covering ALL 37 V3 scene meshKinds.
 * New props can be registered dynamically via `registerPropAffordanceProfile` without editing core code.
 */
const BUILTIN_PROP_PROFILES: readonly PropAffordanceProfile[] = [
  // ─── SEATS (chairs, armchairs, sofas, benches, logs, stools) ───
  {
    meshKind: 'cafe_chair',
    family: 'seat',
    slots: [{ suffix: 'seat_0', type: 'seat', surfaceYAbs: 0.47, approachDistM: 0.62, tags: ['chair', 'seat'] }],
  },
  {
    meshKind: 'office_chair',
    family: 'seat',
    slots: [{ suffix: 'seat_0', type: 'seat', surfaceYAbs: 0.495, approachDistM: 0.66, tags: ['chair', 'office', 'seat'] }],
  },
  {
    meshKind: 'lounge_armchair',
    family: 'seat',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetM: [0, 0.04],
        surfaceYAbs: 0.43,
        approachDistM: 0.72,
        tags: ['armchair', 'lounge', 'seat'],
      },
    ],
  },
  {
    meshKind: 'chair_wood',
    family: 'seat',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        surfaceYAbs: SCENE_TOKENS.realDims.chairSeatHeight + 0.022,
        approachDistM: 0.62,
        tags: ['chair', 'wood', 'seat'],
      },
    ],
  },
  {
    meshKind: 'modern_sofa',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetFrac: [-0.26, 0.10], surfaceYAbs: 0.42, approachDistM: 0.76, tags: ['sofa', 'seat'] },
      { suffix: 'seat_1', type: 'seat', localOffsetFrac: [0.0, 0.10], surfaceYAbs: 0.42, approachDistM: 0.76, tags: ['sofa', 'seat'] },
      { suffix: 'seat_2', type: 'seat', localOffsetFrac: [0.26, 0.10], surfaceYAbs: 0.42, approachDistM: 0.76, tags: ['sofa', 'seat'] },
    ],
  },
  {
    meshKind: 'rooftop_lounge_sofa',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetFrac: [-0.24, 0.10], surfaceYAbs: 0.44, approachDistM: 0.78, tags: ['sofa', 'lounge', 'seat'] },
      { suffix: 'seat_1', type: 'seat', localOffsetFrac: [0.24, 0.10], surfaceYAbs: 0.44, approachDistM: 0.78, tags: ['sofa', 'lounge', 'seat'] },
    ],
  },
  {
    meshKind: 'wooden_park_bench',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetFrac: [-0.24, 0.06], surfaceYAbs: 0.465, approachDistM: 0.66, tags: ['bench', 'seat'] },
      { suffix: 'seat_1', type: 'seat', localOffsetFrac: [0.24, 0.06], surfaceYAbs: 0.465, approachDistM: 0.66, tags: ['bench', 'seat'] },
    ],
  },
  {
    meshKind: 'bamboo_bench',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetFrac: [-0.22, 0], surfaceYFrac: 0.96, approachDistM: 0.64, tags: ['bench', 'bamboo', 'seat'] },
      { suffix: 'seat_1', type: 'seat', localOffsetFrac: [0.22, 0], surfaceYFrac: 0.96, approachDistM: 0.64, tags: ['bench', 'bamboo', 'seat'] },
    ],
  },
  {
    meshKind: 'fallen_log_bench',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetFrac: [-0.22, 0], surfaceYFrac: 0.92, approachDistM: 0.64, tags: ['log', 'bench', 'seat'] },
      { suffix: 'seat_1', type: 'seat', localOffsetFrac: [0.22, 0], surfaceYFrac: 0.92, approachDistM: 0.64, tags: ['log', 'bench', 'seat'] },
    ],
  },
  {
    meshKind: 'gym_weight_bench',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetM: [0, 0], surfaceYAbs: 0.46, approachDistM: 0.66, tags: ['bench', 'gym', 'seat'] },
    ],
  },
  {
    meshKind: 'plastic_stool_stack',
    family: 'seat',
    slots: [
      { suffix: 'seat_0', type: 'seat', localOffsetM: [0.46, 0], surfaceYAbs: 0.45, approachDistM: 0.56, tags: ['stool', 'seat'] },
    ],
  },

  // ─── COMBINED DINING / CLASSROOM SETS (both real seats AND tabletop surfaces!) ───
  {
    meshKind: 'student_desk_pair',
    family: 'dining_set',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetFrac: [-0.22, 0.32],
        surfaceYAbs: 0.46,
        yawOffsetDeg: 180,
        approachDistM: 0.56,
        tags: ['desk', 'student', 'seat'],
      },
      {
        suffix: 'seat_1',
        type: 'seat',
        localOffsetFrac: [0.22, 0.32],
        surfaceYAbs: 0.46,
        yawOffsetDeg: 180,
        approachDistM: 0.56,
        tags: ['desk', 'student', 'seat'],
      },
      {
        suffix: 'surface_0',
        type: 'surface',
        localOffsetFrac: [0, -0.18],
        surfaceYFrac: 1.0,
        tags: ['desk', 'table', 'surface'],
      },
    ],
  },
  {
    meshKind: 'vn_inox_dining_set',
    family: 'dining_set',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetFrac: [-0.26, 0.42],
        surfaceYAbs: 0.46,
        yawOffsetDeg: 180,
        approachDistM: 0.54,
        tags: ['dining', 'stool', 'customer', 'seat'],
      },
      {
        suffix: 'seat_1',
        type: 'seat',
        localOffsetFrac: [0.26, 0.42],
        surfaceYAbs: 0.46,
        yawOffsetDeg: 180,
        approachDistM: 0.54,
        tags: ['dining', 'stool', 'customer', 'seat'],
      },
      {
        suffix: 'surface_0',
        type: 'surface',
        localOffsetFrac: [0, 0],
        surfaceYFrac: 1.0,
        tags: ['dining', 'table', 'surface'],
      },
    ],
  },
  {
    meshKind: 'tra_da_plastic_set',
    family: 'dining_set',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetFrac: [-0.34, 0.34],
        surfaceYAbs: 0.32,
        yawOffsetDeg: -135,
        approachDistM: 0.52,
        tags: ['stool', 'trada', 'customer', 'seat'],
      },
      {
        suffix: 'seat_1',
        type: 'seat',
        localOffsetFrac: [0.34, 0.34],
        surfaceYAbs: 0.32,
        yawOffsetDeg: 135,
        approachDistM: 0.52,
        tags: ['stool', 'trada', 'customer', 'seat'],
      },
      {
        suffix: 'surface_0',
        type: 'surface',
        localOffsetFrac: [0, 0],
        surfaceYFrac: 1.0,
        tags: ['table', 'trada', 'surface'],
      },
    ],
  },
  {
    meshKind: 'street_stool_table',
    family: 'dining_set',
    slots: [
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetFrac: [-0.36, 0.25],
        surfaceYAbs: 0.38,
        yawOffsetDeg: -120,
        approachDistM: 0.54,
        tags: ['stool', 'street', 'seat'],
      },
      {
        suffix: 'seat_1',
        type: 'seat',
        localOffsetFrac: [0.36, 0.25],
        surfaceYAbs: 0.38,
        yawOffsetDeg: 120,
        approachDistM: 0.54,
        tags: ['stool', 'street', 'seat'],
      },
      {
        suffix: 'surface_0',
        type: 'surface',
        localOffsetFrac: [0, 0],
        surfaceYFrac: 1.0,
        tags: ['table', 'surface'],
      },
    ],
  },

  // ─── BEDS & DAYBEDS (edge seat + full lying slot with exact mattress height & bodyAxis!) ───
  {
    meshKind: 'wooden_bed_canopy',
    family: 'bed',
    slots: [
      {
        suffix: 'bed_0',
        type: 'bed',
        localOffsetFrac: [0, 0],
        surfaceYAbs: SCENE_TOKENS.realDims.bedHeight + 0.14,
        yawOffsetDeg: 0,
        approachDistM: 0.95,
        localBodyAxisXZ: [0, 1], // head at -Z headboard -> feet toward +Z
        tags: ['bed', 'sleep', 'mattress'],
      },
      {
        suffix: 'edge_seat',
        type: 'seat',
        localOffsetFrac: [0.38, 0.05],
        surfaceYAbs: SCENE_TOKENS.realDims.bedHeight + 0.12,
        yawOffsetDeg: 90,
        approachDistM: 0.65,
        tags: ['bed_edge', 'seat'],
      },
    ],
  },
  {
    meshKind: 'hospital_bed',
    family: 'bed',
    slots: [
      {
        suffix: 'bed_0',
        type: 'bed',
        localOffsetFrac: [0, 0],
        surfaceYAbs: 0.68,
        yawOffsetDeg: 0,
        approachDistM: 0.92,
        localBodyAxisXZ: [0, 1],
        tags: ['bed', 'hospital', 'sleep', 'mattress'],
      },
      {
        suffix: 'edge_seat',
        type: 'seat',
        localOffsetFrac: [0.38, 0.05],
        surfaceYAbs: 0.67,
        yawOffsetDeg: 90,
        approachDistM: 0.64,
        tags: ['bed_edge', 'seat'],
      },
    ],
  },
  {
    meshKind: 'daybed_phan',
    family: 'bed',
    slots: [
      {
        suffix: 'bed_0',
        type: 'bed',
        localOffsetFrac: [0, 0],
        surfaceYFrac: 1.02,
        yawOffsetDeg: 0,
        approachDistM: 0.85,
        localBodyAxisXZ: [1, 0],
        tags: ['bed', 'daybed', 'sleep'],
      },
      {
        suffix: 'seat_0',
        type: 'seat',
        localOffsetFrac: [0, 0.32],
        surfaceYFrac: 1.02,
        yawOffsetDeg: 0,
        approachDistM: 0.66,
        tags: ['daybed', 'seat'],
      },
    ],
  },

  // ─── SUPPORT SURFACES (tables, desks, counters, consoles, carts, stands) ───
  ...[
    'desk_wood',
    'cafe_table',
    'cafe_counter',
    'kitchen_counter',
    'dining_table',
    'coffee_table',
    'low_tea_table',
    'narrow_console',
    'office_workstation',
    'studio_broadcast_desk',
    'teacher_podium',
    'market_stall',
    'mechanic_workbench',
    'medical_monitor_cart',
    'rooftop_firepit_table',
    'street_coffee_kiosk',
    'street_noodle_cart',
    'tra_da_stall_meocam',
    'tv_console_unit',
    'vn_grocery_counter',
    'vn_pho_noodle_cart',
    'wooden_trunk',
    'altar_table',
    'bar_counter',
    'reception_desk',
    'holo_console',
  ].map(
    (meshKind): PropAffordanceProfile => ({
      meshKind,
      family: 'table_surface',
      slots: [
        {
          suffix: 'surface_0',
          type: 'surface',
          localOffsetFrac: [0, 0],
          surfaceYFrac: 1.0,
          approachDistM: 0.72,
          tags: ['table', 'surface', meshKind],
        },
      ],
    })
  ),
];

const dynamicProfiles = new Map<string, PropAffordanceProfile>(
  BUILTIN_PROP_PROFILES.map((p) => [p.meshKind, p])
);

/**
 * Extensible plugin hook (Section 2.11): register a new prop affordance profile
 * at runtime or via data file without editing engine code.
 */
export function registerPropAffordanceProfile(profile: PropAffordanceProfile): void {
  dynamicProfiles.set(profile.meshKind, profile);
}

export function getPropAffordanceProfile(meshKind: string): PropAffordanceProfile | null {
  const direct = dynamicProfiles.get(meshKind);
  if (direct) return direct;
  // Pattern-based fallback for custom/extended table & counter props (never matches flower beds or curtains)
  const k = meshKind.toLowerCase();
  if (/(table|desk|counter|console|cart|podium|workbench|bar|stall|stand|shelf)/.test(k) && !/(lamp|lantern|banner|monitor_stand|whiteboard)/.test(k)) {
    return {
      meshKind,
      family: 'table_surface',
      slots: [
        {
          suffix: 'surface_0',
          type: 'surface',
          localOffsetFrac: [0, 0],
          surfaceYFrac: 1.0,
          approachDistM: 0.7,
          tags: ['table', 'surface'],
        },
      ],
    };
  }
  return null;
}

export function isRealSeatMeshKind(meshKind: string): boolean {
  const prof = getPropAffordanceProfile(meshKind);
  return Boolean(prof?.slots.some((s) => s.type === 'seat'));
}

export function isRealBedMeshKind(meshKind: string): boolean {
  const prof = getPropAffordanceProfile(meshKind);
  return Boolean(prof?.slots.some((s) => s.type === 'bed'));
}

export function isRealSurfaceMeshKind(meshKind: string): boolean {
  const prof = getPropAffordanceProfile(meshKind);
  return Boolean(prof?.slots.some((s) => s.type === 'surface'));
}

/**
 * Computes all world-space `AffordanceSlot`s from a single `ScenePropSpec`.
 */
export function extractPropAffordanceSlots(prop: ScenePropSpec): AffordanceSlot[] {
  const profile = getPropAffordanceProfile(prop.meshKind);
  if (!profile) return [];

  const [px, py, pz] = prop.posM;
  const [w, h, d] = prop.dimsM;
  const propYawRad = (prop.yawDeg * Math.PI) / 180;
  const out: AffordanceSlot[] = [];

  for (const tpl of profile.slots) {
    const lx =
      tpl.localOffsetM !== undefined
        ? tpl.localOffsetM[0]
        : tpl.localOffsetFrac !== undefined
          ? tpl.localOffsetFrac[0] * w
          : 0;
    const lz =
      tpl.localOffsetM !== undefined
        ? tpl.localOffsetM[1]
        : tpl.localOffsetFrac !== undefined
          ? tpl.localOffsetFrac[1] * d
          : 0;

    const [wx, wz] = localToWorldXZ(px, pz, lx, lz, propYawRad);
    const slotYawRad = ((prop.yawDeg + (tpl.yawOffsetDeg ?? 0)) * Math.PI) / 180;
    const surfaceY = round3(
      py +
        (tpl.surfaceYAbs !== undefined
          ? tpl.surfaceYAbs
          : tpl.surfaceYFrac !== undefined
            ? h * tpl.surfaceYFrac
            : h)
    );
    const approachDist = tpl.approachDistM ?? 0.68;

    let approach: [number, number, number][];
    let bodyAxis: [number, number, number] | undefined;
    let headWorldPos: [number, number, number] | undefined;

    if (tpl.type === 'bed') {
      const [alx, alz] = tpl.localBodyAxisXZ ?? [0, 1];
      bodyAxis = rotateDirXZ(alx, alz, propYawRad);
      // Head/pillow sits 32% toward -bodyAxis from bed center
      const halfLen = Math.max(w, d) * 0.34;
      headWorldPos = [
        round3(wx - bodyAxis[0] * halfLen),
        surfaceY,
        round3(wz - bodyAxis[2] * halfLen),
      ];
      // Approach from either side perpendicular to bed length
      const sideX = bodyAxis[2];
      const sideZ = -bodyAxis[0];
      const sideDist = Math.min(w, d) * 0.5 + 0.38;
      approach = [
        [round3(wx + sideX * sideDist), round3(py), round3(wz + sideZ * sideDist)],
        [round3(wx - sideX * sideDist), round3(py), round3(wz - sideZ * sideDist)],
      ];
    } else {
      approach = [
        [
          round3(wx + Math.sin(slotYawRad) * approachDist),
          round3(py),
          round3(wz + Math.cos(slotYawRad) * approachDist),
        ],
      ];
    }

    out.push({
      id: `${prop.id}:${tpl.suffix}`,
      propId: prop.id,
      meshKind: prop.meshKind,
      type: tpl.type,
      pos: [wx, round3(py), wz],
      yawRad: slotYawRad,
      supportSurfaceY: surfaceY,
      bodyAxis,
      headWorldPos,
      approach,
      contacts:
        tpl.type === 'seat'
          ? { pelvisY: surfaceY, feetY: round3(py) }
          : tpl.type === 'bed'
            ? { pelvisY: surfaceY, headPos: headWorldPos }
            : {},
      capacity: tpl.capacity ?? 1,
      dimsM: prop.dimsM,
      tags: tpl.tags ?? [tpl.type],
    });
  }

  return out;
}

export interface SceneAffordanceIndex {
  readonly sceneId: string;
  readonly allSlots: readonly AffordanceSlot[];
  readonly seats: readonly AffordanceSlot[];
  readonly beds: readonly AffordanceSlot[];
  readonly surfaces: readonly AffordanceSlot[];
  readonly stands: readonly AffordanceSlot[];
  readonly byId: ReadonlyMap<string, AffordanceSlot>;
  readonly byPropId: ReadonlyMap<string, readonly AffordanceSlot[]>;
}

/**
 * Extracts the complete, geometry-derived `SceneAffordanceIndex` for any `SceneSpecV3`.
 */
export function extractSceneAffordances(spec: SceneSpecV3): SceneAffordanceIndex {
  const allSlots: AffordanceSlot[] = [];
  const byId = new Map<string, AffordanceSlot>();
  const byPropId = new Map<string, AffordanceSlot[]>();

  for (const prop of spec.props) {
    const slots = extractPropAffordanceSlots(prop);
    if (slots.length > 0) {
      byPropId.set(prop.id, slots);
      for (const s of slots) {
        allSlots.push(s);
        byId.set(s.id, s);
      }
    }
  }

  // Register stage marks as stand slots (unless explicitly bound to a seat)
  for (const mark of spec.stageMarks) {
    if (mark.seatPropId) continue;
    const posY = mark.posY ?? 0;
    const standSlot: AffordanceSlot = {
      id: mark.id,
      propId: mark.id,
      meshKind: 'stage_mark',
      type: 'stand',
      pos: [round3(mark.pos[0]), round3(posY), round3(mark.pos[1])],
      yawRad: (mark.yaw * Math.PI) / 180,
      supportSurfaceY: round3(posY),
      approach: [[round3(mark.pos[0]), round3(posY), round3(mark.pos[1])]],
      contacts: { feetY: round3(posY) },
      capacity: 1,
      dimsM: [0.6, 0.01, 0.6],
      tags: ['stand', 'mark', mark.id],
    };
    allSlots.push(standSlot);
    if (!byId.has(mark.id)) byId.set(mark.id, standSlot);
  }

  const seats = allSlots.filter((s) => s.type === 'seat');
  const beds = allSlots.filter((s) => s.type === 'bed');
  const surfaces = allSlots.filter((s) => s.type === 'surface');
  const stands = allSlots.filter((s) => s.type === 'stand');

  return {
    sceneId: spec.id,
    allSlots,
    seats,
    beds,
    surfaces,
    stands,
    byId,
    byPropId,
  };
}

export interface SlotQueryResult {
  readonly slot: AffordanceSlot | null;
  readonly validOptions: readonly string[];
  readonly reason?: string;
}

/**
 * Semantic slot resolver (Section 2.9 & 2.11):
 * Supports exact slot ID, prop ID, generic semantic targets (`chair_spot`, `nearest_free_seat`,
 * `seat`, `bed`, `table`, `surface`), role filtering, and occupancy exclusion.
 * Never fabricates nonexistent coordinates!
 */
export function resolveAffordanceSlot(params: {
  index: SceneAffordanceIndex;
  target: string;
  preferredType?: AffordanceSlotType;
  actorPosXZ?: readonly [number, number];
  actorRole?: string | null;
  occupiedSlotIds?: ReadonlySet<string>;
}): SlotQueryResult {
  const { index, target, preferredType, actorPosXZ, actorRole, occupiedSlotIds } = params;
  const occ = occupiedSlotIds ?? new Set<string>();
  const norm = target.trim();

  const isAvailable = (s: AffordanceSlot): boolean => {
    if (occ.has(s.id)) return false;
    if (s.allowedRoles && s.allowedRoles.length > 0 && actorRole) {
      if (!s.allowedRoles.includes(actorRole)) return false;
    }
    return true;
  };

  const pickClosest = (candidates: readonly AffordanceSlot[]): AffordanceSlot | null => {
    if (candidates.length === 0) return null;
    if (!actorPosXZ) return candidates[0]!;
    let best = candidates[0]!;
    let bestD = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(c.pos[0] - actorPosXZ[0], c.pos[2] - actorPosXZ[1]);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  };

  // 1) Exact slot ID match
  const exact = index.byId.get(norm);
  if (exact && (!preferredType || exact.type === preferredType)) {
    if (isAvailable(exact)) return { slot: exact, validOptions: [exact.id] };
    const freeAlternatives = index.allSlots
      .filter((s) => s.type === exact.type && isAvailable(s))
      .map((s) => s.id);
    return {
      slot: null,
      validOptions: freeAlternatives,
      reason: `Slot "${exact.id}" is already occupied.`,
    };
  }

  // 2) Prop ID match (e.g., `wooden_bed`, `living_sofa_main`, `cafe_chair_1`)
  const propSlots = index.byPropId.get(norm);
  if (propSlots && propSlots.length > 0) {
    const typed = preferredType ? propSlots.filter((s) => s.type === preferredType) : propSlots;
    const free = typed.filter(isAvailable);
    if (free.length > 0) {
      return { slot: pickClosest(free), validOptions: free.map((s) => s.id) };
    }
    if (typed.length > 0) {
      return {
        slot: null,
        validOptions: index.allSlots
          .filter((s) => (!preferredType || s.type === preferredType) && isAvailable(s))
          .map((s) => s.id),
        reason: `All slots on "${norm}" are currently occupied.`,
      };
    }
  }

  // 3) Semantic generic queries (ONLY resolves if scene actually contains a real matching slot!)
  const isSeatQuery =
    preferredType === 'seat' &&
    (norm === '' ||
      norm === 'chair_spot' ||
      norm === 'seat' ||
      norm === 'nearest_free_seat' ||
      norm === 'chair' ||
      norm === 'sofa' ||
      norm === 'bench' ||
      norm === 'stool' ||
      norm === 'table_seat');
  if (isSeatQuery) {
    // Prefer real chairs/sofas/benches over bed-edge seats unless only bed-edge exists
    const nonBedSeats = index.seats.filter((s) => !s.tags.includes('bed_edge') && isAvailable(s));
    const freeSeats = nonBedSeats.length > 0 ? nonBedSeats : index.seats.filter(isAvailable);
    if (freeSeats.length > 0) {
      return { slot: pickClosest(freeSeats), validOptions: freeSeats.map((s) => s.id) };
    }
    return {
      slot: null,
      validOptions: index.seats.map((s) => s.id),
      reason:
        index.seats.length === 0
          ? `Scene "${index.sceneId}" has no sittable furniture.`
          : `All ${index.seats.length} seats in "${index.sceneId}" are occupied.`,
    };
  }

  const isBedQuery =
    preferredType === 'bed' &&
    (norm === '' || norm === 'bed' || norm === 'nearest_free_bed' || norm === 'bed_side');
  if (isBedQuery) {
    const freeBeds = index.beds.filter(isAvailable);
    if (freeBeds.length > 0) {
      return { slot: pickClosest(freeBeds), validOptions: freeBeds.map((s) => s.id) };
    }
    return {
      slot: null,
      validOptions: index.beds.map((s) => s.id),
      reason: `Scene "${index.sceneId}" has no available bed.`,
    };
  }

  const isSurfaceQuery =
    preferredType === 'surface' &&
    (norm === '' || norm === 'table' || norm === 'surface' || norm === 'desk' || norm === 'counter');
  if (isSurfaceQuery) {
    if (index.surfaces.length > 0) {
      return { slot: pickClosest(index.surfaces), validOptions: index.surfaces.map((s) => s.id) };
    }
    return {
      slot: null,
      validOptions: [],
      reason: `Scene "${index.sceneId}" has no tabletop/counter support surface.`,
    };
  }

  // 4) Tag match (e.g. `sofa`, `desk`, `window_seat`)
  const byTag = index.allSlots.filter(
    (s) =>
      (!preferredType || s.type === preferredType) &&
      (s.tags.includes(norm) || s.meshKind === norm) &&
      isAvailable(s)
  );
  if (byTag.length > 0) {
    return { slot: pickClosest(byTag), validOptions: byTag.map((s) => s.id) };
  }

  // 5) Not found -> strict refusal with actionable valid options (zero silent fallback!)
  const pool = preferredType
    ? index.allSlots.filter((s) => s.type === preferredType)
    : index.allSlots;
  return {
    slot: null,
    validOptions: pool.map((s) => s.id),
    reason: `Target "${norm}" does not exist as a ${preferredType ?? 'valid'} slot in scene "${index.sceneId}".`,
  };
}
