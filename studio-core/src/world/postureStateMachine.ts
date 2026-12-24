/**
 * GĐ2 — DECLARATIVE POSTURE STATE MACHINE & CHANNEL CONFLICT SYSTEM (Section 2.4)
 *
 * Enforces physically plausible posture transitions:
 *  - Never interpolates directly `standing -> lying_*` (automatically inserts
 *    `standing -> seated_edge -> lying_supine/side/prone`, and the reverse on stand_up/get_off).
 *  - Tracks body channels so concurrent actions declare conflicts cleanly.
 */

export type PostureState =
  | 'standing'
  | 'walking'
  | 'running'
  | 'crouching'
  | 'kneeling'
  | 'seated_chair'
  | 'seated_floor'
  | 'seated_edge'
  | 'lying_supine'
  | 'lying_side'
  | 'lying_prone'
  | 'leaning'
  | 'jumping'
  | 'riding';

export const ALL_POSTURE_STATES: readonly PostureState[] = [
  'standing',
  'walking',
  'running',
  'crouching',
  'kneeling',
  'seated_chair',
  'seated_floor',
  'seated_edge',
  'lying_supine',
  'lying_side',
  'lying_prone',
  'leaning',
  'jumping',
  'riding',
];

export type BodyChannel =
  | 'legs'
  | 'torso'
  | 'leftArm'
  | 'rightArm'
  | 'head'
  | 'face'
  | 'eyelids'
  | 'mouth';

export type LieMode = 'supine' | 'side' | 'prone';

export interface PostureTransitionEdge {
  readonly from: PostureState;
  readonly to: PostureState;
  readonly durationSec: number;
  readonly label: string;
}

/**
 * Valid physical posture transition graph.
 * Notice: `standing` has NO direct edge to `lying_supine`, `lying_side`, or `lying_prone`!
 * Any request `standing -> lying_*` automatically routes through `seated_edge` (or `seated_floor`).
 */
export const POSTURE_TRANSITIONS: readonly PostureTransitionEdge[] = [
  // Standing <-> locomotion / agile
  { from: 'standing', to: 'walking', durationSec: 0.25, label: 'start_walk' },
  { from: 'walking', to: 'standing', durationSec: 0.25, label: 'stop_walk' },
  { from: 'standing', to: 'running', durationSec: 0.22, label: 'start_run' },
  { from: 'walking', to: 'running', durationSec: 0.22, label: 'accelerate_run' },
  { from: 'running', to: 'walking', durationSec: 0.28, label: 'decelerate_walk' },
  { from: 'running', to: 'standing', durationSec: 0.30, label: 'stop_run' },
  { from: 'standing', to: 'jumping', durationSec: 0.20, label: 'jump_launch' },
  { from: 'jumping', to: 'standing', durationSec: 0.24, label: 'jump_land' },
  { from: 'standing', to: 'leaning', durationSec: 0.45, label: 'lean_in' },
  { from: 'leaning', to: 'standing', durationSec: 0.40, label: 'unlean' },
  { from: 'standing', to: 'riding', durationSec: 0.65, label: 'mount_vehicle' },
  { from: 'riding', to: 'standing', durationSec: 0.65, label: 'dismount_vehicle' },

  // Standing <-> crouch / kneel / floor
  { from: 'standing', to: 'crouching', durationSec: 0.48, label: 'crouch_down' },
  { from: 'crouching', to: 'standing', durationSec: 0.50, label: 'rise_from_crouch' },
  { from: 'standing', to: 'kneeling', durationSec: 0.60, label: 'kneel_down' },
  { from: 'crouching', to: 'kneeling', durationSec: 0.35, label: 'drop_to_kneel' },
  { from: 'kneeling', to: 'standing', durationSec: 0.65, label: 'rise_from_kneel' },
  { from: 'kneeling', to: 'seated_floor', durationSec: 0.45, label: 'sit_on_floor' },
  { from: 'seated_floor', to: 'kneeling', durationSec: 0.45, label: 'floor_to_kneel' },

  // Standing <-> chair
  { from: 'standing', to: 'seated_chair', durationSec: 0.65, label: 'sit_chair' },
  { from: 'seated_chair', to: 'standing', durationSec: 0.65, label: 'stand_from_chair' },

  // Standing <-> bed edge <-> lying postures (NEVER standing -> lying directly!)
  { from: 'standing', to: 'seated_edge', durationSec: 0.60, label: 'sit_bed_edge' },
  { from: 'seated_edge', to: 'standing', durationSec: 0.60, label: 'stand_from_edge' },
  { from: 'seated_edge', to: 'lying_supine', durationSec: 0.85, label: 'climb_onto_supine' },
  { from: 'seated_edge', to: 'lying_side', durationSec: 0.85, label: 'climb_onto_side' },
  { from: 'seated_edge', to: 'lying_prone', durationSec: 0.90, label: 'climb_onto_prone' },
  { from: 'lying_supine', to: 'seated_edge', durationSec: 0.80, label: 'sit_up_to_edge' },
  { from: 'lying_side', to: 'seated_edge', durationSec: 0.78, label: 'sit_up_from_side' },
  { from: 'lying_prone', to: 'seated_edge', durationSec: 0.85, label: 'sit_up_from_prone' },

  // Turning over while lying
  { from: 'lying_supine', to: 'lying_side', durationSec: 0.65, label: 'turn_supine_to_side' },
  { from: 'lying_side', to: 'lying_supine', durationSec: 0.65, label: 'turn_side_to_supine' },
  { from: 'lying_side', to: 'lying_prone', durationSec: 0.65, label: 'turn_side_to_prone' },
  { from: 'lying_prone', to: 'lying_side', durationSec: 0.65, label: 'turn_prone_to_side' },
  { from: 'lying_supine', to: 'lying_prone', durationSec: 0.95, label: 'turn_supine_to_prone' },
  { from: 'lying_prone', to: 'lying_supine', durationSec: 0.95, label: 'turn_prone_to_supine' },

  // Floor lying fallback (via seated_floor)
  { from: 'seated_floor', to: 'lying_supine', durationSec: 0.80, label: 'floor_lie_supine' },
  { from: 'lying_supine', to: 'seated_floor', durationSec: 0.80, label: 'floor_sit_up' },
];

const adjacency = new Map<PostureState, PostureTransitionEdge[]>();
for (const edge of POSTURE_TRANSITIONS) {
  let list = adjacency.get(edge.from);
  if (!list) {
    list = [];
    adjacency.set(edge.from, list);
  }
  list.push(edge);
}

/**
 * Returns whether a direct 1-step transition between `from` and `to` is physically legal.
 */
export function isDirectPostureTransitionValid(from: PostureState, to: PostureState): boolean {
  if (from === to) return true;
  return (adjacency.get(from) ?? []).some((e) => e.to === to);
}

/**
 * Finds the shortest physically legal posture transition sequence from `from` to `to`
 * using BFS over `POSTURE_TRANSITIONS`.
 * Example: `planPosturePath('standing', 'lying_supine')` ->
 *   `[standing -> seated_edge (0.60s), seated_edge -> lying_supine (0.85s)]`.
 */
export function planPosturePath(
  from: PostureState,
  to: PostureState
): readonly PostureTransitionEdge[] {
  if (from === to) return [];
  const queue: { state: PostureState; path: PostureTransitionEdge[] }[] = [
    { state: from, path: [] },
  ];
  const visited = new Set<PostureState>([from]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const edges = adjacency.get(cur.state) ?? [];
    for (const edge of edges) {
      if (visited.has(edge.to)) continue;
      const nextPath = [...cur.path, edge];
      if (edge.to === to) return nextPath;
      visited.add(edge.to);
      queue.push({ state: edge.to, path: nextPath });
    }
  }
  return [];
}

export function isSeatedPosture(p: PostureState): boolean {
  return p === 'seated_chair' || p === 'seated_edge' || p === 'seated_floor';
}

export function isLyingPosture(p: PostureState): boolean {
  return p === 'lying_supine' || p === 'lying_side' || p === 'lying_prone';
}

export function postureToSitBlend(p: PostureState): number {
  if (p === 'seated_chair' || p === 'seated_edge' || p === 'seated_floor') return 1;
  return 0;
}

export function postureToLieBlend(p: PostureState): number {
  return isLyingPosture(p) ? 1 : 0;
}

export function postureToLieMode(p: PostureState): LieMode {
  if (p === 'lying_side') return 'side';
  if (p === 'lying_prone') return 'prone';
  return 'supine';
}

/**
 * Checks whether two concurrent body-channel sets conflict (overlapping channels).
 */
export function detectChannelConflicts(
  channelsA: readonly BodyChannel[],
  channelsB: readonly BodyChannel[]
): BodyChannel[] {
  const setA = new Set<BodyChannel>(channelsA);
  const out: BodyChannel[] = [];
  for (const ch of channelsB) {
    if (setA.has(ch)) out.push(ch);
  }
  return out;
}
