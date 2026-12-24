/**
 * GĐ2 — STATEFUL EPISODE WORLD TIMELINE COMPILER & PURE EVALUATOR
 * (Section 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11)
 *
 * Single source of truth for actor & prop world-state across an entire episode.
 * Solves:
 *  - R3: Speakers stay at their true world coordinates instead of jumping to center [0,0,0].
 *  - R4: Actors retain position, yaw, posture, occupied seat/bed, held props, blanket cover,
 *        and closed eyelids across consecutive shots in the same scene.
 *  - R5 & R6 & R25: Real geometry-derived seat & bed binding with occupancy tracking (zero
 *        sitting in air, zero double-booking, all 37 scenes supported via affordances).
 *  - R7: Every non-held scene prop rests on a real `surface` slot (`supportSurfaceY`) or floor
 *        (never floating at hardcoded `Y = 0.72`).
 *  - R19 & R20: Multi-step bed entry (`standing -> seated_edge -> lying_supine`) at exact mattress
 *        elevation with `bodyAxis` alignment, deformable blanket cover, and persistent `eyesClosed`.
 *  - R27: Natural walk/run velocity strictly decoupled from dialogue line duration.
 *  - R28: Zero silent fallback on missing targets or `@cast`/`@rule` violations (structured diagnostics).
 *  - R29: Unifies `action=` and `act=` through one declarative interaction pipeline.
 *  - R9: `evaluateWorldTimeline(wt, frame)` is 100% pure O(log N) deterministic (direct === sequential).
 */

import type { CastMember, RoleRule, Shot, ShotPlan } from '../schemas';
import type { InteractionStep } from '../schemas/v2';
import { getSceneSpecV3 } from '../scene/specs';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import {
  extractSceneAffordances,
  resolveAffordanceSlot,
  type AffordanceSlot,
  type SceneAffordanceIndex,
} from './affordances';
import {
  isLyingPosture,
  isSeatedPosture,
  planPosturePath,
  postureToLieBlend,
  postureToLieMode,
  postureToSitBlend,
  type LieMode,
  type PostureState,
} from './postureStateMachine';
import {
  computeNaturalTravelTiming,
  getInteractionDefinition,
  normalizeVerbName,
} from './interactionRegistry';

export type WorldDiagnosticCode =
  | 'MISSING_TARGET'
  | 'SLOT_OCCUPIED'
  | 'ROLE_RULE_VIOLATION'
  | 'POSTURE_AUTO_TRANSITION'
  | 'PROP_FLOOR_FALLBACK'
  | 'UNKNOWN_VERB';

export interface WorldDiagnostic {
  readonly severity: 'error' | 'warning' | 'info';
  readonly code: WorldDiagnosticCode;
  readonly shotId: string;
  readonly actorId?: string;
  readonly verb?: string;
  readonly target?: string;
  readonly message: string;
  readonly validOptions?: readonly string[];
}

export interface ActorTrackSegment {
  readonly startSec: number;
  readonly endSec: number;
  readonly startPos: readonly [number, number, number];
  readonly endPos: readonly [number, number, number];
  readonly startYawRad: number;
  readonly endYawRad: number;
  readonly startPosture: PostureState;
  readonly endPosture: PostureState;
  readonly startSitBlend: number;
  readonly endSitBlend: number;
  readonly startLieBlend: number;
  readonly endLieBlend: number;
  readonly lieMode: LieMode;
  readonly seatSurfaceY: number | null;
  readonly bedSurfaceY: number | null;
  readonly occupiedSlotId: string | null;
  readonly walkSpeedMps: number;
  readonly leftHandPropId: string | null;
  readonly rightHandPropId: string | null;
  readonly startBlanketCoverage01: number;
  readonly endBlanketCoverage01: number;
  readonly eyesClosed: boolean;
  readonly sleeping: boolean;
  readonly verb: string | null;
  readonly verbTarget: string | null;
}

export interface CompiledActorTrack {
  readonly actorId: string;
  readonly role: string | null;
  readonly segments: readonly ActorTrackSegment[];
  readonly endState: ActorPersistentState;
}

export interface ActorPersistentState {
  pos: [number, number, number];
  yawRad: number;
  posture: PostureState;
  seatSurfaceY: number | null;
  bedSurfaceY: number | null;
  occupiedSlotId: string | null;
  leftHandPropId: string | null;
  rightHandPropId: string | null;
  blanketCoverage01: number;
  eyesClosed: boolean;
  sleeping: boolean;
}

export interface PropTrackSegment {
  readonly startSec: number;
  readonly endSec: number;
  readonly pos: readonly [number, number, number];
  readonly supportSlotId: string | null;
  readonly heldByActorId: string | null;
  readonly visible: boolean;
}

export interface CompiledPropTrack {
  readonly propId: string;
  readonly segments: readonly PropTrackSegment[];
}

export interface CompiledWorldShot {
  readonly shotIndex: number;
  readonly shotId: string;
  readonly env: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly startSec: number;
  readonly endSec: number;
  readonly primarySpeakerId: string;
  readonly partnerId: string | null;
  readonly actorIds: readonly string[];
  readonly actorTracks: Readonly<Record<string, CompiledActorTrack>>;
  readonly propTracks: Readonly<Record<string, CompiledPropTrack>>;
}

export interface CompiledWorldTimeline {
  readonly fps: number;
  readonly totalFrames: number;
  readonly shots: readonly CompiledWorldShot[];
  readonly diagnostics: readonly WorldDiagnostic[];
  readonly affordancesByScene: ReadonlyMap<string, SceneAffordanceIndex>;
}

export interface ActorFrameState {
  readonly actorId: string;
  readonly role: string | null;
  readonly pos: readonly [number, number, number];
  readonly yawRad: number;
  readonly posture: PostureState;
  readonly sitBlend: number;
  readonly lieBlend: number;
  readonly lieMode: LieMode;
  readonly seatSurfaceY: number | null;
  readonly bedSurfaceY: number | null;
  readonly occupiedSlotId: string | null;
  readonly walkSpeedMps: number;
  readonly walkCyclePhase: number;
  readonly leftHandPropId: string | null;
  readonly rightHandPropId: string | null;
  readonly blanketCoverage01: number;
  readonly eyesClosed: boolean;
  readonly sleepBreathPhase: number;
  readonly activeVerb: string | null;
  readonly activeVerbTarget: string | null;
  readonly activeVerbProgress: number;
  readonly isPrimarySpeaker: boolean;
}

export interface PropFrameState {
  readonly propId: string;
  readonly pos: readonly [number, number, number];
  readonly supportSlotId: string | null;
  readonly heldByActorId: string | null;
  readonly visible: boolean;
}

export interface WorldFrameSnapshot {
  readonly frame: number;
  readonly timeSec: number;
  readonly shotIndex: number;
  readonly shotId: string;
  readonly env: string;
  readonly primaryActorId: string;
  readonly actors: Readonly<Record<string, ActorFrameState>>;
  readonly props: Readonly<Record<string, PropFrameState>>;
}

export interface CompileWorldOptions {
  readonly cast?: readonly CastMember[];
  readonly rules?: readonly RoleRule[];
  /** Override SceneSpecV3 lookup (useful for custom/plugin scenes in tests) */
  readonly sceneLookup?: (sceneId: string) => SceneSpecV3 | null | undefined;
}

// ─── Math & Geometry Helpers ─────────────────────────────────────────────────

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  const delta = normalizeAngle(b - a);
  return normalizeAngle(a + delta * t);
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function cloneState(s: ActorPersistentState): ActorPersistentState {
  return {
    pos: [s.pos[0], s.pos[1], s.pos[2]],
    yawRad: s.yawRad,
    posture: s.posture,
    seatSurfaceY: s.seatSurfaceY,
    bedSurfaceY: s.bedSurfaceY,
    occupiedSlotId: s.occupiedSlotId,
    leftHandPropId: s.leftHandPropId,
    rightHandPropId: s.rightHandPropId,
    blanketCoverage01: s.blanketCoverage01,
    eyesClosed: s.eyesClosed,
    sleeping: s.sleeping,
  };
}

interface ObstacleBox2D {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

function extractSolidObstacles(spec: SceneSpecV3 | null): ObstacleBox2D[] {
  if (!spec) return [];
  const boxes: ObstacleBox2D[] = [];
  for (const p of spec.props) {
    if (p.category !== 'furniture') continue;
    const [w, h, d] = p.dimsM;
    if (h < 0.25 || p.posM[1] > 1.5) continue;
    const rad = (p.yawDeg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const hx = (w * cos + d * sin) * 0.5;
    const hz = (w * sin + d * cos) * 0.5;
    boxes.push({
      id: p.id,
      minX: p.posM[0] - hx,
      maxX: p.posM[0] + hx,
      minZ: p.posM[2] - hz,
      maxZ: p.posM[2] + hz,
    });
  }
  return boxes;
}

function pointClearOfObstacles(
  x: number,
  z: number,
  obstacles: readonly ObstacleBox2D[],
  margin = 0.34,
  ignoreId?: string
): boolean {
  for (const b of obstacles) {
    if (ignoreId && b.id === ignoreId) continue;
    if (x >= b.minX - margin && x <= b.maxX + margin && z >= b.minZ - margin && z <= b.maxZ + margin) {
      return false;
    }
  }
  return true;
}

function clampToSceneWalkable(
  x: number,
  z: number,
  spec: SceneSpecV3 | null
): [number, number] {
  if (!spec) return [round3(x), round3(z)];
  const walkZones = spec.zones.filter((z0) => z0.kind === 'walkable');
  if (walkZones.length === 0) {
    const hw = spec.dimsReal.w * 0.5 - 0.55;
    const hd = spec.dimsReal.d * 0.5 - 0.55;
    return [
      round3(Math.max(-hw, Math.min(hw, x))),
      round3(Math.max(-hd, Math.min(hd, z))),
    ];
  }
  // Pick zone containing point or nearest walkable zone
  let bestX = x;
  let bestZ = z;
  let bestDist = Infinity;
  for (const wz of walkZones) {
    const cx = Math.max(wz.minX + 0.25, Math.min(wz.maxX - 0.25, x));
    const cz = Math.max(wz.minZ + 0.25, Math.min(wz.maxZ - 0.25, z));
    const d = Math.hypot(cx - x, cz - z);
    if (d < bestDist) {
      bestDist = d;
      bestX = cx;
      bestZ = cz;
    }
  }
  return [round3(bestX), round3(bestZ)];
}

/**
 * Finds a collision-free standing point in the scene respecting existing actor positions,
 * solid furniture AABBs, and optional preferred home zone/mark.
 */
function findFreeStandingSpot(params: {
  spec: SceneSpecV3 | null;
  affordances: SceneAffordanceIndex | null;
  obstacles: readonly ObstacleBox2D[];
  existingActors: readonly [number, number][];
  homeHint?: string;
  actorIndex: number;
}): { pos: [number, number, number]; yawRad: number } {
  const { spec, affordances, obstacles, existingActors, homeHint, actorIndex } = params;
  const minActorSpacing = 1.05;

  const isFree = (x: number, z: number): boolean => {
    if (!pointClearOfObstacles(x, z, obstacles, 0.34)) return false;
    for (const [ex, ez] of existingActors) {
      if (Math.hypot(x - ex, z - ez) < minActorSpacing) return false;
    }
    return true;
  };

  const candidates: { pos: [number, number, number]; yawRad: number }[] = [];

  // 1) Explicit @cast home hint matching a stage mark or affordance slot approach
  if (homeHint && affordances) {
    const exact = affordances.byId.get(homeHint);
    if (exact) {
      const p = exact.type === 'stand' ? exact.pos : (exact.approach[0] ?? exact.pos);
      candidates.push({ pos: [p[0], p[1], p[2]], yawRad: exact.yawRad });
    } else {
      const byTag = affordances.allSlots.find(
        (s) => s.tags.includes(homeHint) || s.propId.includes(homeHint) || s.meshKind.includes(homeHint)
      );
      if (byTag) {
        const p = byTag.approach[0] ?? byTag.pos;
        candidates.push({ pos: [p[0], p[1], p[2]], yawRad: byTag.yawRad });
      }
    }
  }

  // 2) Scene stage marks (non-seat marks first so standing cast doesn't overlap chairs)
  if (spec) {
    const standMarks = spec.stageMarks.filter((m) => !m.seatPropId);
    for (const m of standMarks) {
      candidates.push({
        pos: [round3(m.pos[0]), round3(m.posY ?? 0), round3(m.pos[1])],
        yawRad: (m.yaw * Math.PI) / 180,
      });
    }
  }

  // 3) Deterministic spread grid inside walkable zone
  const spreadOffsets: readonly [number, number][] = [
    [-0.75, 0.35],
    [0.85, 0.25],
    [-1.45, -0.35],
    [1.45, -0.35],
    [0.0, 0.95],
    [-0.95, 1.15],
    [0.95, 1.15],
    [0.0, -0.85],
    [-1.85, 0.65],
    [1.85, 0.65],
  ];
  for (let i = 0; i < spreadOffsets.length; i++) {
    const off = spreadOffsets[(actorIndex + i) % spreadOffsets.length]!;
    const [cx, cz] = clampToSceneWalkable(off[0], off[1], spec);
    candidates.push({ pos: [cx, 0, cz], yawRad: 0 });
  }

  for (const c of candidates) {
    if (isFree(c.pos[0], c.pos[2])) {
      return c;
    }
  }

  // Spiral search around walkable center if scene is very crowded
  for (let r = 0.6; r <= 3.6; r += 0.4) {
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const [cx, cz] = clampToSceneWalkable(Math.cos(rad) * r, Math.sin(rad) * r, spec);
      if (isFree(cx, cz)) {
        return { pos: [cx, 0, cz], yawRad: 0 };
      }
    }
  }

  const fallback = candidates[0] ?? { pos: [round3((actorIndex - 0.5) * 1.1), 0, 0.4] as [number, number, number], yawRad: 0 };
  return fallback;
}

/**
 * Checks whether an actor is allowed to perform a verb given `@cast` (`may`/`may_not`)
 * and `@rule` (`forbid`) declarations — 100% data-driven, zero hardcoded role names.
 */
function checkRolePermission(params: {
  actorId: string;
  verb: string;
  target?: string;
  castMap: ReadonlyMap<string, CastMember>;
  rules: readonly RoleRule[];
}): { allowed: boolean; reason?: string } {
  const { actorId, verb, target, castMap, rules } = params;
  const member = castMap.get(actorId);
  if (!member) return { allowed: true };

  const canonical = normalizeVerbName(verb);
  const normTarget = (target ?? '').trim().toLowerCase();
  const matchesList = (list: readonly string[]): boolean =>
    list.some((item) => {
      const trimmed = item.trim();
      const parenMatch = trimmed.match(/^([a-z0-9_]+)\(([^)]*)\)$/i);
      if (parenMatch) {
        const ruleVerb = parenMatch[1]!;
        const ruleTarget = parenMatch[2]!.trim().toLowerCase();
        const verbMatches = ruleVerb === verb || normalizeVerbName(ruleVerb) === canonical;
        if (!verbMatches) return false;
        return ruleTarget === '' || ruleTarget === '*' || ruleTarget === normTarget;
      }
      return trimmed === verb || normalizeVerbName(trimmed) === canonical;
    });

  if (matchesList(member.may_not)) {
    return {
      allowed: false,
      reason: `Actor "${actorId}" (role="${member.role}") is forbidden from "${verb}" by @cast may_not.`,
    };
  }
  if (member.may.length > 0 && !matchesList(member.may) && canonical !== 'turn_to' && canonical !== 'look_at') {
    const def = getInteractionDefinition(canonical);
    if (def && (def.category === 'posture' || def.category === 'sleep_cover' || def.category === 'locomotion')) {
      return {
        allowed: false,
        reason: `Actor "${actorId}" (role="${member.role}") may only perform [${member.may.join(', ')}], not "${verb}".`,
      };
    }
  }
  for (const rule of rules) {
    if (rule.role === member.role && matchesList(rule.forbid)) {
      return {
        allowed: false,
        reason: `Role "${member.role}" (actor "${actorId}") is forbidden from "${verb}" by @rule.`,
      };
    }
  }
  return { allowed: true };
}

/**
 * Checks if a segment between (x0,z0) and (x1,z1) crosses a solid furniture AABB;
 * if so, computes an obstacle-avoiding intermediate waypoint around the box.
 */
function computeWalkWaypoints(
  startPos: readonly [number, number, number],
  endPos: readonly [number, number, number],
  obstacles: readonly ObstacleBox2D[],
  spec: SceneSpecV3 | null,
  ignorePropId?: string
): [number, number, number][] {
  const dist = Math.hypot(endPos[0] - startPos[0], endPos[2] - startPos[2]);
  if (dist < 0.25) return [[endPos[0], endPos[1], endPos[2]]];

  // Sample 5 interior points along the line to see if any obstacle blocks the direct path
  let blocking: ObstacleBox2D | null = null;
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const px = lerp(startPos[0], endPos[0], t);
    const pz = lerp(startPos[2], endPos[2], t);
    for (const b of obstacles) {
      if (ignorePropId && b.id === ignorePropId) continue;
      if (px >= b.minX - 0.22 && px <= b.maxX + 0.22 && pz >= b.minZ - 0.22 && pz <= b.maxZ + 0.22) {
        blocking = b;
        break;
      }
    }
    if (blocking) break;
  }

  if (!blocking) {
    return [[endPos[0], endPos[1], endPos[2]]];
  }

  // Pick the shortest clear corner bypass around the blocking AABB
  const pad = 0.42;
  const corners: [number, number][] = [
    [blocking.minX - pad, blocking.minZ - pad],
    [blocking.maxX + pad, blocking.minZ - pad],
    [blocking.minX - pad, blocking.maxZ + pad],
    [blocking.maxX + pad, blocking.maxZ + pad],
  ];
  let bestCorner: [number, number] | null = null;
  let bestLen = Infinity;
  for (const [cx, cz] of corners) {
    const [wx, wz] = clampToSceneWalkable(cx, cz, spec);
    if (!pointClearOfObstacles(wx, wz, obstacles, 0.24, ignorePropId)) continue;
    const len =
      Math.hypot(wx - startPos[0], wz - startPos[2]) +
      Math.hypot(endPos[0] - wx, endPos[2] - wz);
    if (len < bestLen) {
      bestLen = len;
      bestCorner = [wx, wz];
    }
  }

  if (!bestCorner) {
    return [[endPos[0], endPos[1], endPos[2]]];
  }

  return [
    [round3(bestCorner[0]), startPos[1], round3(bestCorner[1])],
    [endPos[0], endPos[1], endPos[2]],
  ];
}

/**
 * Unifies `shot.action` (legacy single-action attribute) and `shot.act` (interaction steps)
 * into a single ordered list of `InteractionStep`s (R29).
 * Importantly: ambient actions like `idle`/`talk`/`think`/`gesticulate` NEVER override an
 * actor's persistent seated or lying posture!
 */
function normalizeShotSteps(
  shot: Shot,
  currentPosture: PostureState
): InteractionStep[] {
  if (shot.act && shot.act.length > 0) {
    return [...shot.act];
  }
  const act = shot.action;
  if (act === 'sit' && !isSeatedPosture(currentPosture)) {
    return [{ verb: 'sit', args: ['chair_spot'] }];
  }
  if (act === 'lie_down' && !isLyingPosture(currentPosture)) {
    return [{ verb: 'lie_down', args: ['bed'] }];
  }
  if (act === 'kneel' && currentPosture !== 'kneeling') {
    return [{ verb: 'kneel', args: [] }];
  }
  if (act === 'crouch' && currentPosture !== 'crouching') {
    return [{ verb: 'crouch', args: [] }];
  }
  return [];
}

/**
 * Resolves a location/target string for `walk_to`/`run_to` using scene affordances,
 * stage marks, or another actor's position — zero silent fallback on unknown targets!
 */
function resolveWalkTarget(params: {
  target: string;
  affordances: SceneAffordanceIndex | null;
  actorPosXZ: readonly [number, number];
  actorRole: string | null;
  occupiedSlotIds: ReadonlySet<string>;
  otherActors: ReadonlyMap<string, ActorPersistentState>;
}): {
  pos: [number, number, number] | null;
  yawRad: number | null;
  ignorePropId?: string;
  validOptions: readonly string[];
  reason?: string;
} {
  const { target, affordances, actorPosXZ, actorRole, occupiedSlotIds, otherActors } = params;
  const norm = target.trim();

  // 1) Target is another actor ID -> walk to 1.05m in front of them
  const other = otherActors.get(norm);
  if (other) {
    const dx = actorPosXZ[0] - other.pos[0];
    const dz = actorPosXZ[1] - other.pos[2];
    const d = Math.hypot(dx, dz) || 1;
    const stopDist = 1.05;
    const tx = round3(other.pos[0] + (dx / d) * stopDist);
    const tz = round3(other.pos[2] + (dz / d) * stopDist);
    const yaw = Math.atan2(other.pos[0] - tx, other.pos[2] - tz);
    return { pos: [tx, other.pos[1], tz], yawRad: yaw, validOptions: [norm] };
  }

  if (!affordances) {
    return { pos: null, yawRad: null, validOptions: [], reason: `No scene affordances available for "${norm}".` };
  }

  // 2) Try seat/bed/surface/stand slot lookup (walk to slot's safe approach point!)
  const isSeatAlias =
    norm === 'chair_spot' || norm === 'seat' || norm === 'nearest_free_seat' || norm === 'chair' || norm === 'sofa' || norm === 'bench';
  const isBedAlias = norm === 'bed' || norm === 'bed_side' || norm === 'nearest_free_bed';
  const isSurfAlias = norm === 'table' || norm === 'desk' || norm === 'counter' || norm === 'surface';

  const preferredType = isSeatAlias ? 'seat' : isBedAlias ? 'bed' : isSurfAlias ? 'surface' : undefined;
  const query = resolveAffordanceSlot({
    index: affordances,
    target: norm,
    preferredType,
    actorPosXZ,
    actorRole,
    occupiedSlotIds,
  });

  if (query.slot) {
    const slot = query.slot;
    let dest: [number, number, number] =
      slot.type === 'stand'
        ? [slot.pos[0], slot.pos[1], slot.pos[2]]
        : [...pickClosestApproach(slot, actorPosXZ)];
    let faceYaw =
      slot.type === 'stand'
        ? slot.yawRad
        : Math.atan2(slot.pos[0] - dest[0], slot.pos[2] - dest[2]);

    // Personal-space separation: if another actor already occupies this stand mark, stop cleanly
    // in front of them at >= 0.90m separation so two actors never fuse onto identical coordinates.
    if (slot.type === 'stand' && otherActors.size > 0) {
      for (const occ of otherActors.values()) {
        const odx = dest[0] - occ.pos[0];
        const odz = dest[2] - occ.pos[2];
        const odist = Math.hypot(odx, odz);
        if (odist < 0.88) {
          const adx = actorPosXZ[0] - occ.pos[0];
          const adz = actorPosXZ[1] - occ.pos[2];
          const adist = Math.hypot(adx, adz);
          const dirX = adist > 0.05 ? adx / adist : 0.72;
          const dirZ = adist > 0.05 ? adz / adist : 0.69;
          dest = [
            round3(occ.pos[0] + dirX * 0.95),
            dest[1],
            round3(occ.pos[2] + dirZ * 0.95),
          ];
          faceYaw = Math.atan2(occ.pos[0] - dest[0], occ.pos[2] - dest[2]);
          break;
        }
      }
    }

    return {
      pos: [dest[0], dest[1], dest[2]],
      yawRad: faceYaw,
      ignorePropId: slot.propId,
      validOptions: query.validOptions,
    };
  }

  return {
    pos: null,
    yawRad: null,
    validOptions: query.validOptions,
    reason: query.reason ?? `Walk target "${norm}" does not exist in scene "${affordances.sceneId}".`,
  };
}

function pickClosestApproach(
  slot: AffordanceSlot,
  actorPosXZ: readonly [number, number]
): readonly [number, number, number] {
  if (slot.approach.length === 0) return slot.pos;
  let best = slot.approach[0]!;
  let bestD = Infinity;
  for (const a of slot.approach) {
    const d = Math.hypot(a[0] - actorPosXZ[0], a[2] - actorPosXZ[1]);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

const NON_PROP_VISUAL_IDS = new Set(['host', 'speaker', 'partner', 'character', 'none', 'bg', 'background']);

/**
 * Compiles an entire `ShotPlan` into a deterministic, stateful `CompiledWorldTimeline`.
 */
export function compileWorldTimeline(
  plan: ShotPlan,
  options: CompileWorldOptions = {}
): CompiledWorldTimeline {
  const fps = plan.fps || 30;
  const shots = plan.shots ?? [];
  const diagnostics: WorldDiagnostic[] = [];
  const affordancesByScene = new Map<string, SceneAffordanceIndex>();
  const sceneLookup = options.sceneLookup ?? ((id: string) => getSceneSpecV3(id));

  const allCast: readonly CastMember[] = [...(plan.cast ?? []), ...(options.cast ?? [])];
  const allRules: readonly RoleRule[] = [...(plan.rules ?? []), ...(options.rules ?? [])];
  const castMap = new Map<string, CastMember>();
  for (const c of allCast) {
    castMap.set(c.actor_id, c);
  }

  const getSceneAndAffordances = (
    sceneId: string
  ): { spec: SceneSpecV3 | null; affordances: SceneAffordanceIndex | null } => {
    const spec = sceneLookup(sceneId) ?? null;
    if (!spec) return { spec: null, affordances: null };
    let idx = affordancesByScene.get(sceneId);
    if (!idx) {
      idx = extractSceneAffordances(spec);
      affordancesByScene.set(sceneId, idx);
    }
    return { spec, affordances: idx };
  };

  // Persistent per-scene-block world state
  let activeSceneId = '';
  let sceneActors = new Map<string, ActorPersistentState>();
  let occupiedSlots = new Map<string, string>(); // slotId -> actorId
  let sceneProps = new Map<
    string,
    {
      pos: [number, number, number];
      supportSlotId: string | null;
      heldByActorId: string | null;
      visible: boolean;
    }
  >();
  let sceneObstacles: ObstacleBox2D[] = [];
  let surfaceUseCount = new Map<string, number>();

  const releaseActorSlot = (actorId: string, st: ActorPersistentState) => {
    if (st.occupiedSlotId && occupiedSlots.get(st.occupiedSlotId) === actorId) {
      occupiedSlots.delete(st.occupiedSlotId);
    }
    st.occupiedSlotId = null;
    st.seatSurfaceY = null;
    st.bedSurfaceY = null;
  };

  const placePropOnRealSurface = (
    propId: string,
    affordances: SceneAffordanceIndex | null,
    shotId: string
  ): { pos: [number, number, number]; supportSlotId: string | null } => {
    if (affordances && affordances.surfaces.length > 0) {
      // Pick least-crowded tabletop/counter surface slot
      let best = affordances.surfaces[0]!;
      let bestCount = surfaceUseCount.get(best.id) ?? 0;
      for (const s of affordances.surfaces) {
        const c = surfaceUseCount.get(s.id) ?? 0;
        if (c < bestCount) {
          bestCount = c;
          best = s;
        }
      }
      surfaceUseCount.set(best.id, bestCount + 1);
      // Small deterministic offset along surface width so multiple props never overlap
      const spreadX = bestCount === 0 ? 0 : (bestCount % 2 === 1 ? 1 : -1) * Math.min(0.28, bestCount * 0.14);
      const halfW = Math.max(0.12, best.dimsM[0] * 0.35);
      const ox = Math.max(-halfW, Math.min(halfW, spreadX));
      const sinY = Math.sin(best.yawRad);
      const cosY = Math.cos(best.yawRad);
      const wx = round3(best.pos[0] + ox * cosY);
      const wz = round3(best.pos[2] - ox * sinY);
      return {
        pos: [wx, best.supportSurfaceY, wz],
        supportSlotId: best.id,
      };
    }

    // Scene has zero tabletops/counters -> place grounded on floor (Y = 0.0), NEVER floating at Y = 0.72!
    diagnostics.push({
      severity: 'info',
      code: 'PROP_FLOOR_FALLBACK',
      shotId,
      target: propId,
      message: `Scene "${activeSceneId}" has no support surfaces; prop "${propId}" grounded at floor Y=0.0m.`,
    });
    return {
      pos: [0.55, 0, 0.35],
      supportSlotId: null,
    };
  };

  const compiledShots: CompiledWorldShot[] = [];

  for (let shotIdx = 0; shotIdx < shots.length; shotIdx++) {
    const shot = shots[shotIdx]!;
    const { spec, affordances } = getSceneAndAffordances(shot.env);
    const isHardSceneReset =
      shotIdx === 0 ||
      shot.env !== activeSceneId ||
      shot.transition === 'fade' ||
      shot.transition === 'dissolve' ||
      shot.transition === 'wipe';

    // Collect every actor participating in this continuous scene block on scene entry
    if (isHardSceneReset) {
      activeSceneId = shot.env;
      sceneActors = new Map();
      occupiedSlots = new Map();
      sceneProps = new Map();
      surfaceUseCount = new Map();
      sceneObstacles = extractSolidObstacles(spec);

      // Scan ahead through consecutive shots in this continuous scene block to stage ALL cast once
      const blockActors: string[] = [];
      const addActor = (id: string | null | undefined) => {
        if (!id || id === 'narrator') return;
        if (!blockActors.includes(id)) blockActors.push(id);
      };
      for (let j = shotIdx; j < shots.length; j++) {
        const s2 = shots[j]!;
        if (j > shotIdx && (s2.env !== activeSceneId || s2.transition === 'fade' || s2.transition === 'dissolve' || s2.transition === 'wipe')) {
          break;
        }
        addActor(s2.speaker);
        addActor(s2.partner);
        for (const ex of s2.extras ?? []) addActor(ex);
      }
      if (blockActors.length === 0) {
        addActor(shot.speaker === 'narrator' ? 'host_meocam' : shot.speaker);
      }

      const placedXZ: [number, number][] = [];
      for (let ai = 0; ai < blockActors.length; ai++) {
        const actorId = blockActors[ai]!;
        const castEntry = castMap.get(actorId);
        const spot = findFreeStandingSpot({
          spec,
          affordances,
          obstacles: sceneObstacles,
          existingActors: placedXZ,
          homeHint: castEntry?.home,
          actorIndex: ai,
        });
        placedXZ.push([spot.pos[0], spot.pos[2]]);
        sceneActors.set(actorId, {
          pos: [spot.pos[0], spot.pos[1], spot.pos[2]],
          yawRad: spot.yawRad,
          posture: 'standing',
          seatSurfaceY: null,
          bedSurfaceY: null,
          occupiedSlotId: null,
          leftHandPropId: null,
          rightHandPropId: null,
          blanketCoverage01: 0,
          eyesClosed: false,
          sleeping: false,
        });
      }

      // Face initial dialogue pair naturally toward each other if 2+ actors start standing
      if (blockActors.length >= 2) {
        const a0 = sceneActors.get(blockActors[0]!)!;
        const a1 = sceneActors.get(blockActors[1]!)!;
        a0.yawRad = Math.atan2(a1.pos[0] - a0.pos[0], a1.pos[2] - a0.pos[2]);
        a1.yawRad = Math.atan2(a0.pos[0] - a1.pos[0], a0.pos[2] - a1.pos[2]);
      }
    }

    // Ensure every actor referenced in THIS shot exists in sceneActors (without resetting existing ones!)
    const primaryActorId =
      shot.speaker && shot.speaker !== 'narrator'
        ? shot.speaker
        : ([...sceneActors.keys()][0] ?? 'host_meocam');
    const shotActorIds: string[] = [];
    const ensureActor = (id: string | null | undefined) => {
      if (!id || id === 'narrator') return;
      if (!shotActorIds.includes(id)) shotActorIds.push(id);
      if (!sceneActors.has(id)) {
        const existingXZ = [...sceneActors.values()].map(
          (st) => [st.pos[0], st.pos[2]] as [number, number]
        );
        const spot = findFreeStandingSpot({
          spec,
          affordances,
          obstacles: sceneObstacles,
          existingActors: existingXZ,
          homeHint: castMap.get(id)?.home,
          actorIndex: sceneActors.size,
        });
        sceneActors.set(id, {
          pos: [spot.pos[0], spot.pos[1], spot.pos[2]],
          yawRad: spot.yawRad,
          posture: 'standing',
          seatSurfaceY: null,
          bedSurfaceY: null,
          occupiedSlotId: null,
          leftHandPropId: null,
          rightHandPropId: null,
          blanketCoverage01: 0,
          eyesClosed: false,
          sleeping: false,
        });
      }
    };
    ensureActor(primaryActorId);
    ensureActor(shot.partner);
    for (const ex of shot.extras ?? []) ensureActor(ex);
    // Keep all previously staged scene actors alive in the room (persisting their state!)
    for (const id of sceneActors.keys()) {
      if (!shotActorIds.includes(id)) shotActorIds.push(id);
    }

    // Register any required visual props on real support surfaces (NEVER floating Y=0.72!)
    const shotVisualProps = (shot.required_visual ?? []).filter(
      (v) => v && !NON_PROP_VISUAL_IDS.has(v) && !sceneActors.has(v)
    );
    const propTrackSegments = new Map<string, PropTrackSegment[]>();
    for (const propId of shotVisualProps) {
      if (!sceneProps.has(propId)) {
        const placed = placePropOnRealSurface(propId, affordances, shot.shot_id);
        sceneProps.set(propId, {
          pos: placed.pos,
          supportSlotId: placed.supportSlotId,
          heldByActorId: null,
          visible: true,
        });
      }
    }
    // Also register any props referenced by act steps (`drink`, `pick_up`, `hold`, `put_down`, `hand_over`)
    for (const step of shot.act ?? []) {
      const def = getInteractionDefinition(step.verb);
      const stepTarget = (step.args?.[0] ?? '').trim();
      if (
        stepTarget &&
        def &&
        (def.category === 'prop_acquire' || def.category === 'prop_consume' || def.category === 'prop_place') &&
        !sceneActors.has(stepTarget) &&
        !affordances?.byId.has(stepTarget) &&
        !affordances?.byPropId.has(stepTarget) &&
        !sceneProps.has(stepTarget)
      ) {
        const placed = placePropOnRealSurface(stepTarget, affordances, shot.shot_id);
        sceneProps.set(stepTarget, {
          pos: placed.pos,
          supportSlotId: placed.supportSlotId,
          heldByActorId: null,
          visible: true,
        });
      }
    }

    const startSec = Number.isFinite(shot.time.start_sec)
      ? shot.time.start_sec
      : shot.time.start_frame / fps;
    const rawEndSec = Number.isFinite(shot.time.end_sec)
      ? shot.time.end_sec
      : shot.time.end_frame / fps;
    const endSec = Math.max(startSec + 0.1, rawEndSec);
    const shotDurSec = endSec - startSec;

    // Record initial prop positions at shot start
    for (const [propId, pState] of sceneProps.entries()) {
      propTrackSegments.set(propId, [
        {
          startSec,
          endSec,
          pos: [...pState.pos],
          supportSlotId: pState.supportSlotId,
          heldByActorId: pState.heldByActorId,
          visible: pState.visible,
        },
      ]);
    }

    // Build tracks for each actor in this shot
    const actorTracks: Record<string, CompiledActorTrack> = {};
    const primaryState = sceneActors.get(primaryActorId)!;
    const normalizedSteps = normalizeShotSteps(shot, primaryState.posture);

    // Helper to compile primary actor's sequence of steps cleanly across [startSec, endSec]
    const primarySegments: ActorTrackSegment[] = [];
    let cursorSec = startSec;
    const actorRole = castMap.get(primaryActorId)?.role ?? null;

    const pushSegment = (
      fromState: ActorPersistentState,
      toState: ActorPersistentState,
      segStart: number,
      segEnd: number,
      opts: {
        walkSpeedMps?: number;
        verb?: string | null;
        verbTarget?: string | null;
        overrideLieMode?: LieMode;
      } = {}
    ) => {
      const s0 = Math.max(startSec, Math.min(endSec, segStart));
      const s1 = Math.max(s0, Math.min(endSec, segEnd));
      primarySegments.push({
        startSec: s0,
        endSec: s1,
        startPos: [fromState.pos[0], fromState.pos[1], fromState.pos[2]],
        endPos: [toState.pos[0], toState.pos[1], toState.pos[2]],
        startYawRad: fromState.yawRad,
        endYawRad: toState.yawRad,
        startPosture: fromState.posture,
        endPosture: toState.posture,
        startSitBlend: postureToSitBlend(fromState.posture),
        endSitBlend: postureToSitBlend(toState.posture),
        startLieBlend: postureToLieBlend(fromState.posture),
        endLieBlend: postureToLieBlend(toState.posture),
        lieMode: opts.overrideLieMode ?? postureToLieMode(toState.posture),
        seatSurfaceY: toState.seatSurfaceY ?? fromState.seatSurfaceY,
        bedSurfaceY: toState.bedSurfaceY ?? fromState.bedSurfaceY,
        occupiedSlotId: toState.occupiedSlotId,
        walkSpeedMps: opts.walkSpeedMps ?? 0,
        leftHandPropId: toState.leftHandPropId,
        rightHandPropId: toState.rightHandPropId,
        startBlanketCoverage01: fromState.blanketCoverage01,
        endBlanketCoverage01: toState.blanketCoverage01,
        eyesClosed: toState.eyesClosed,
        sleeping: toState.sleeping,
        verb: opts.verb ?? null,
        verbTarget: opts.verbTarget ?? null,
      });
    };

    const appendAutoPostureTransitions = (
      targetPosture: PostureState,
      slotSurfaceY: { seatY?: number | null; bedY?: number | null } = {},
      verbLabel: string | null = null,
      verbTarget: string | null = null,
      destPos?: readonly [number, number, number],
      destYawRad?: number,
      slotId?: string | null
    ) => {
      const path = planPosturePath(primaryState.posture, targetPosture);
      if (path.length === 0) {
        const before = cloneState(primaryState);
        if (targetPosture === 'seated_chair' || targetPosture === 'seated_edge') {
          if (slotSurfaceY.seatY !== undefined) primaryState.seatSurfaceY = slotSurfaceY.seatY;
          if (slotSurfaceY.bedY !== undefined) primaryState.bedSurfaceY = slotSurfaceY.bedY;
        }
        if (isLyingPosture(targetPosture)) {
          if (slotSurfaceY.bedY !== undefined) primaryState.bedSurfaceY = slotSurfaceY.bedY;
          primaryState.seatSurfaceY = null;
        }
        if (targetPosture === 'standing') {
          primaryState.seatSurfaceY = null;
          primaryState.bedSurfaceY = null;
        }
        if (destPos) primaryState.pos = [destPos[0], destPos[1], destPos[2]];
        if (destYawRad !== undefined) primaryState.yawRad = destYawRad;
        if (slotId !== undefined) primaryState.occupiedSlotId = slotId;
        const holdEnd = Math.min(endSec, cursorSec + 0.25);
        pushSegment(before, primaryState, cursorSec, holdEnd, {
          verb: verbLabel,
          verbTarget,
        });
        cursorSec = holdEnd;
        return;
      }

      if (path.length > 1) {
        diagnostics.push({
          severity: 'info',
          code: 'POSTURE_AUTO_TRANSITION',
          shotId: shot.shot_id,
          actorId: primaryActorId,
          verb: verbLabel ?? undefined,
          message: `Auto-inserted posture chain: ${primaryState.posture} -> ${path.map((e) => e.to).join(' -> ')}.`,
        });
      }

      const remaining = Math.max(0.25, endSec - cursorSec);
      const totalNatural = path.reduce((acc, e) => acc + e.durationSec, 0);
      const timeScale = totalNatural > remaining ? remaining / totalNatural : 1;

      for (let pi = 0; pi < path.length; pi++) {
        const edge = path[pi]!;
        const before = cloneState(primaryState);
        const dur = Math.max(0.12, edge.durationSec * timeScale);
        const segEnd = Math.min(endSec, cursorSec + dur);

        primaryState.posture = edge.to;
        if (edge.to === 'seated_chair' || edge.to === 'seated_edge') {
          if (slotSurfaceY.seatY !== undefined) primaryState.seatSurfaceY = slotSurfaceY.seatY;
          if (slotSurfaceY.bedY !== undefined) primaryState.bedSurfaceY = slotSurfaceY.bedY;
          if (edge.to === 'seated_edge' && slotSurfaceY.bedY !== undefined && slotSurfaceY.bedY !== null) {
            primaryState.seatSurfaceY = slotSurfaceY.bedY;
          }
        }
        if (isLyingPosture(edge.to)) {
          if (slotSurfaceY.bedY !== undefined) primaryState.bedSurfaceY = slotSurfaceY.bedY;
          primaryState.seatSurfaceY = null;
        }
        if (edge.to === 'standing') {
          primaryState.seatSurfaceY = null;
          primaryState.bedSurfaceY = null;
        }
        if (pi === path.length - 1) {
          if (destPos) primaryState.pos = [destPos[0], destPos[1], destPos[2]];
          if (destYawRad !== undefined) primaryState.yawRad = destYawRad;
          if (slotId !== undefined) primaryState.occupiedSlotId = slotId;
        } else if (edge.to === 'seated_edge' && destPos) {
          // Sit cleanly on bed edge midway between approach and mattress center
          primaryState.pos = [
            round3(lerp(before.pos[0], destPos[0], 0.45)),
            destPos[1],
            round3(lerp(before.pos[2], destPos[2], 0.45)),
          ];
          if (destYawRad !== undefined) primaryState.yawRad = destYawRad;
        }

        pushSegment(before, primaryState, cursorSec, segEnd, {
          verb: verbLabel,
          verbTarget,
        });
        cursorSec = segEnd;
      }
    };

    const appendNaturalWalk = (
      destPos: readonly [number, number, number],
      destYawRad: number | null,
      verb: 'walk_to' | 'run_to',
      verbTarget: string | null,
      maxTimeBudgetSec: number,
      ignorePropId?: string
    ) => {
      // Auto stand up if seated or lying before walking!
      if (primaryState.posture !== 'standing') {
        const oldSlotId = primaryState.occupiedSlotId;
        primaryState.blanketCoverage01 = 0;
        primaryState.eyesClosed = false;
        primaryState.sleeping = false;
        appendAutoPostureTransitions('standing', {}, 'stand_up', null);
        if (oldSlotId && occupiedSlots.get(oldSlotId) === primaryActorId) {
          occupiedSlots.delete(oldSlotId);
        }
        primaryState.occupiedSlotId = null;
      }

      const waypoints = computeWalkWaypoints(
        primaryState.pos,
        destPos,
        sceneObstacles,
        spec,
        ignorePropId
      );
      let totalDist = 0;
      let prevPt: readonly [number, number, number] = primaryState.pos;
      for (const wp of waypoints) {
        totalDist += Math.hypot(wp[0] - prevPt[0], wp[2] - prevPt[2]);
        prevPt = wp;
      }
      if (totalDist <= 0.04) {
        if (destYawRad !== null) {
          const before = cloneState(primaryState);
          primaryState.yawRad = destYawRad;
          const segEnd = Math.min(endSec, cursorSec + 0.2);
          pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget });
          cursorSec = segEnd;
        }
        return;
      }

      // Compute natural speed strictly decoupled from line length (R27!)
      const remainingBudget = Math.max(0.15, Math.min(maxTimeBudgetSec, endSec - cursorSec));
      const timing = computeNaturalTravelTiming(verb, totalDist, remainingBudget);

      let distCoveredTarget = totalDist * timing.completedFraction;
      let elapsedBudget = timing.travelDurationSec;
      for (let wi = 0; wi < waypoints.length && distCoveredTarget > 0.001 && elapsedBudget > 0.01; wi++) {
        const wp = waypoints[wi]!;
        const segDist = Math.hypot(wp[0] - primaryState.pos[0], wp[2] - primaryState.pos[2]);
        if (segDist <= 0.005) continue;

        const frac = Math.min(1, distCoveredTarget / segDist);
        const reachPos: [number, number, number] = [
          round3(lerp(primaryState.pos[0], wp[0], frac)),
          round3(lerp(primaryState.pos[1], wp[1], frac)),
          round3(lerp(primaryState.pos[2], wp[2], frac)),
        ];
        const actualDist = segDist * frac;
        const segDur = actualDist / Math.max(0.1, timing.effectiveSpeedMps);
        const segEnd = Math.min(endSec, cursorSec + segDur);

        const before = cloneState(primaryState);
        const moveYaw = Math.atan2(reachPos[0] - before.pos[0], reachPos[2] - before.pos[2]);
        primaryState.pos = reachPos;
        primaryState.yawRad =
          wi === waypoints.length - 1 && frac >= 0.99 && destYawRad !== null
            ? destYawRad
            : moveYaw;
        primaryState.posture = 'standing';

        pushSegment(before, primaryState, cursorSec, segEnd, {
          walkSpeedMps: timing.effectiveSpeedMps,
          verb,
          verbTarget,
        });
        cursorSec = segEnd;
        distCoveredTarget -= actualDist;
        elapsedBudget -= segDur;
      }
    };

    const updatePropInTrack = (
      propId: string,
      atSec: number,
      next: { pos: [number, number, number]; supportSlotId: string | null; heldByActorId: string | null }
    ) => {
      sceneProps.set(propId, { ...next, visible: true });
      const list = propTrackSegments.get(propId) ?? [];
      if (list.length > 0) {
        const last = list[list.length - 1]!;
        list[list.length - 1] = { ...last, endSec: Math.max(last.startSec, atSec) };
      }
      list.push({
        startSec: atSec,
        endSec,
        pos: [...next.pos],
        supportSlotId: next.supportSlotId,
        heldByActorId: next.heldByActorId,
        visible: true,
      });
      propTrackSegments.set(propId, list);
    };

    // Execute every interaction step in order
    const stepCount = normalizedSteps.length;
    for (let si = 0; si < stepCount; si++) {
      const step = normalizedSteps[si]!;
      const verb = normalizeVerbName(step.verb);
      const target = (step.args?.[0] ?? '').trim();
      const def = getInteractionDefinition(verb);
      if (!def) {
        diagnostics.push({
          severity: 'error',
          code: 'UNKNOWN_VERB',
          shotId: shot.shot_id,
          actorId: primaryActorId,
          verb,
          message: `Interaction verb "${verb}" is not registered in INTERACTION_REGISTRY.`,
        });
        continue;
      }

      // Check @cast / @rule permission before executing!
      const perm = checkRolePermission({
        actorId: primaryActorId,
        verb,
        target,
        castMap,
        rules: allRules,
      });
      if (!perm.allowed) {
        diagnostics.push({
          severity: 'error',
          code: 'ROLE_RULE_VIOLATION',
          shotId: shot.shot_id,
          actorId: primaryActorId,
          verb,
          target: target || undefined,
          message: perm.reason!,
        });
        continue;
      }

      const remainingSteps = Math.max(1, stepCount - si);
      const remainingTime = Math.max(0.2, endSec - cursorSec);
      const stepBudget = remainingTime / remainingSteps;

      if (verb === 'walk_to' || verb === 'run_to') {
        const resolved = resolveWalkTarget({
          target,
          affordances,
          actorPosXZ: [primaryState.pos[0], primaryState.pos[2]],
          actorRole,
          occupiedSlotIds: new Set(occupiedSlots.keys()),
          otherActors: sceneActors,
        });
        if (!resolved.pos) {
          diagnostics.push({
            severity: 'error',
            code: 'MISSING_TARGET',
            shotId: shot.shot_id,
            actorId: primaryActorId,
            verb,
            target,
            message: resolved.reason ?? `Unknown target "${target}".`,
            validOptions: resolved.validOptions,
          });
          continue;
        }
        const followReserve = (remainingSteps - 1) * 0.65;
        const walkBudget = Math.max(stepBudget, remainingTime - followReserve);
        appendNaturalWalk(resolved.pos, resolved.yawRad, verb, target, walkBudget, resolved.ignorePropId);
      } else if (verb === 'sit' || verb === 'lounge') {
        if (!affordances) {
          diagnostics.push({
            severity: 'error',
            code: 'MISSING_TARGET',
            shotId: shot.shot_id,
            actorId: primaryActorId,
            verb,
            target,
            message: `Scene "${shot.env}" has no affordance spec for ${verb}("${target}").`,
          });
          continue;
        }
        const occWithoutSelf = new Set<string>();
        for (const [sid, aid] of occupiedSlots.entries()) {
          if (aid !== primaryActorId) occWithoutSelf.add(sid);
        }
        const query = resolveAffordanceSlot({
          index: affordances,
          target: target || 'chair_spot',
          preferredType: 'seat',
          actorPosXZ: [primaryState.pos[0], primaryState.pos[2]],
          actorRole,
          occupiedSlotIds: occWithoutSelf,
        });
        if (!query.slot) {
          diagnostics.push({
            severity: 'error',
            code: query.reason?.includes('occupied') ? 'SLOT_OCCUPIED' : 'MISSING_TARGET',
            shotId: shot.shot_id,
            actorId: primaryActorId,
            verb,
            target: target || 'chair_spot',
            message: query.reason ?? `No available seat "${target}" in scene "${shot.env}".`,
            validOptions: query.validOptions,
          });
          continue;
        }
        const slot = query.slot;
        const approach = pickClosestApproach(slot, [primaryState.pos[0], primaryState.pos[2]]);
        const distToSeat = Math.hypot(primaryState.pos[0] - slot.pos[0], primaryState.pos[2] - slot.pos[2]);
        if (distToSeat > 0.78) {
          appendNaturalWalk(
            approach,
            slot.yawRad,
            'walk_to',
            slot.id,
            Math.max(0.6, remainingTime - 0.65),
            slot.propId
          );
        }
        releaseActorSlot(primaryActorId, primaryState);
        occupiedSlots.set(slot.id, primaryActorId);
        appendAutoPostureTransitions(
          'seated_chair',
          { seatY: slot.supportSurfaceY },
          verb,
          slot.id,
          slot.pos,
          slot.yawRad,
          slot.id
        );
      } else if (verb === 'lie_down' || verb === 'climb_onto') {
        if (!affordances) {
          diagnostics.push({
            severity: 'error',
            code: 'MISSING_TARGET',
            shotId: shot.shot_id,
            actorId: primaryActorId,
            verb,
            target,
            message: `Scene "${shot.env}" has no affordance spec for ${verb}("${target}").`,
          });
          continue;
        }
        const occWithoutSelf = new Set<string>();
        for (const [sid, aid] of occupiedSlots.entries()) {
          if (aid !== primaryActorId) occWithoutSelf.add(sid);
        }
        const query = resolveAffordanceSlot({
          index: affordances,
          target: target || 'bed',
          preferredType: 'bed',
          actorPosXZ: [primaryState.pos[0], primaryState.pos[2]],
          actorRole,
          occupiedSlotIds: occWithoutSelf,
        });
        if (!query.slot) {
          diagnostics.push({
            severity: 'error',
            code: query.reason?.includes('occupied') ? 'SLOT_OCCUPIED' : 'MISSING_TARGET',
            shotId: shot.shot_id,
            actorId: primaryActorId,
            verb,
            target: target || 'bed',
            message: query.reason ?? `No available bed "${target}" in scene "${shot.env}".`,
            validOptions: query.validOptions,
          });
          continue;
        }
        const slot = query.slot;
        const approach = pickClosestApproach(slot, [primaryState.pos[0], primaryState.pos[2]]);
        const distToBed = Math.hypot(primaryState.pos[0] - slot.pos[0], primaryState.pos[2] - slot.pos[2]);
        if (distToBed > 1.25 && !isLyingPosture(primaryState.posture)) {
          appendNaturalWalk(
            approach,
            slot.yawRad,
            'walk_to',
            slot.id,
            Math.max(0.6, remainingTime - 1.2),
            slot.propId
          );
        }
        releaseActorSlot(primaryActorId, primaryState);
        occupiedSlots.set(slot.id, primaryActorId);
        const bodyYaw = slot.bodyAxis
          ? Math.atan2(slot.bodyAxis[0], slot.bodyAxis[2])
          : slot.yawRad;
        appendAutoPostureTransitions(
          'lying_supine',
          { bedY: slot.supportSurfaceY, seatY: slot.supportSurfaceY },
          verb,
          slot.id,
          slot.pos,
          bodyYaw,
          slot.id
        );
      } else if (verb === 'stand_up' || verb === 'stand' || verb === 'get_off' || verb === 'dismount') {
        const oldSlotId = primaryState.occupiedSlotId;
        const oldSlot = oldSlotId ? affordances?.byId.get(oldSlotId) : undefined;
        const exitPos = oldSlot
          ? pickClosestApproach(oldSlot, [primaryState.pos[0], primaryState.pos[2]])
          : primaryState.pos;
        primaryState.blanketCoverage01 = 0;
        primaryState.eyesClosed = false;
        primaryState.sleeping = false;
        appendAutoPostureTransitions(
          'standing',
          { seatY: null, bedY: null },
          verb,
          null,
          exitPos,
          primaryState.yawRad,
          null
        );
        if (oldSlotId && occupiedSlots.get(oldSlotId) === primaryActorId) {
          occupiedSlots.delete(oldSlotId);
        }
        primaryState.occupiedSlotId = null;
      } else if (verb === 'turn_over') {
        const nextPosture: PostureState =
          primaryState.posture === 'lying_supine'
            ? 'lying_side'
            : primaryState.posture === 'lying_side'
              ? 'lying_prone'
              : 'lying_supine';
        appendAutoPostureTransitions(
          nextPosture,
          { bedY: primaryState.bedSurfaceY },
          'turn_over',
          target || null
        );
      } else if (verb === 'cover') {
        const before = cloneState(primaryState);
        primaryState.blanketCoverage01 = 1;
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb: 'cover', verbTarget: target || 'blanket' });
        cursorSec = segEnd;
      } else if (verb === 'uncover') {
        const before = cloneState(primaryState);
        primaryState.blanketCoverage01 = 0;
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb: 'uncover', verbTarget: target || 'blanket' });
        cursorSec = segEnd;
      } else if (verb === 'close_eyes' || verb === 'sleep') {
        const before = cloneState(primaryState);
        primaryState.eyesClosed = true;
        if (verb === 'sleep') primaryState.sleeping = true;
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: target || null });
        cursorSec = segEnd;
      } else if (verb === 'open_eyes' || verb === 'wake_up') {
        const before = cloneState(primaryState);
        primaryState.eyesClosed = false;
        primaryState.sleeping = false;
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: target || null });
        cursorSec = segEnd;
      } else if (verb === 'pick_up' || verb === 'hold' || verb === 'take_out') {
        const propId = target || shot.holding_prop || shotVisualProps[0] || '';
        const before = cloneState(primaryState);
        if (propId) {
          primaryState.rightHandPropId = propId;
          updatePropInTrack(propId, cursorSec, {
            pos: [primaryState.pos[0], primaryState.pos[1] + 1.0, primaryState.pos[2]],
            supportSlotId: null,
            heldByActorId: primaryActorId,
          });
        }
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: propId || null });
        cursorSec = segEnd;
      } else if (verb === 'drink' || verb === 'eat' || verb === 'read' || verb === 'inspect' || verb === 'use_phone') {
        const propId = target || primaryState.rightHandPropId || shot.holding_prop || '';
        const before = cloneState(primaryState);
        if (propId) {
          primaryState.rightHandPropId = propId;
          updatePropInTrack(propId, cursorSec, {
            pos: [primaryState.pos[0], primaryState.pos[1] + 1.15, primaryState.pos[2]],
            supportSlotId: null,
            heldByActorId: primaryActorId,
          });
        }
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: propId || null });
        cursorSec = segEnd;
      } else if (verb === 'put_down' || verb === 'drop' || verb === 'put_in') {
        const propId = target || primaryState.rightHandPropId || '';
        const before = cloneState(primaryState);
        primaryState.rightHandPropId = null;
        if (propId) {
          const placed = placePropOnRealSurface(propId, affordances, shot.shot_id);
          updatePropInTrack(propId, cursorSec, {
            pos: placed.pos,
            supportSlotId: placed.supportSlotId,
            heldByActorId: null,
          });
        }
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: propId || null });
        cursorSec = segEnd;
      } else if (verb === 'hand_over') {
        const receiverId = target && sceneActors.has(target) ? target : (shot.partner ?? '');
        const propId = primaryState.rightHandPropId || shot.holding_prop || '';
        const before = cloneState(primaryState);
        if (receiverId && sceneActors.has(receiverId)) {
          const rec = sceneActors.get(receiverId)!;
          primaryState.yawRad = Math.atan2(rec.pos[0] - primaryState.pos[0], rec.pos[2] - primaryState.pos[2]);
          if (propId) {
            primaryState.rightHandPropId = null;
            rec.rightHandPropId = propId;
            updatePropInTrack(propId, cursorSec + 0.4, {
              pos: [rec.pos[0], rec.pos[1] + 1.0, rec.pos[2]],
              supportSlotId: null,
              heldByActorId: receiverId,
            });
          }
        }
        const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
        pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: receiverId || propId || null });
        cursorSec = segEnd;
      } else if (verb === 'kneel' || verb === 'crouch' || verb === 'lean_on') {
        const tgtPosture: PostureState =
          verb === 'kneel' ? 'kneeling' : verb === 'crouch' ? 'crouching' : 'leaning';
        appendAutoPostureTransitions(tgtPosture, {}, verb, target || null);
      } else {
        // General gesture / device / social / custom registered plugin verb (Section 2.11!)
        const before = cloneState(primaryState);
        if (def.resultingPosture && def.resultingPosture !== primaryState.posture) {
          appendAutoPostureTransitions(def.resultingPosture, {}, verb, target || null);
        } else {
          if (def.setsEyesClosed !== undefined) primaryState.eyesClosed = def.setsEyesClosed;
          if (def.setsBlanketCoverage !== undefined) primaryState.blanketCoverage01 = def.setsBlanketCoverage;
          if (target && sceneActors.has(target)) {
            const other = sceneActors.get(target)!;
            primaryState.yawRad = Math.atan2(other.pos[0] - primaryState.pos[0], other.pos[2] - primaryState.pos[2]);
          }
          const segEnd = Math.min(endSec, cursorSec + Math.min(stepBudget, def.durationSec.default));
          pushSegment(before, primaryState, cursorSec, segEnd, { verb, verbTarget: target || null });
          cursorSec = segEnd;
        }
      }
    }

    // Ensure primary actor holds final persistent pose through endSec (and faces partner if standing idle)
    if (primarySegments.length === 0) {
      const before = cloneState(primaryState);
      if (shot.partner && sceneActors.has(shot.partner) && primaryState.posture === 'standing') {
        const partnerSt = sceneActors.get(shot.partner)!;
        primaryState.yawRad = Math.atan2(
          partnerSt.pos[0] - primaryState.pos[0],
          partnerSt.pos[2] - primaryState.pos[2]
        );
      }
      pushSegment(before, primaryState, startSec, endSec, {
        verb: shot.action ?? null,
        verbTarget: null,
      });
    } else if (cursorSec < endSec - 0.001) {
      const holdBefore = cloneState(primaryState);
      pushSegment(holdBefore, primaryState, cursorSec, endSec, {
        verb: null,
        verbTarget: null,
      });
    }

    actorTracks[primaryActorId] = {
      actorId: primaryActorId,
      role: actorRole,
      segments: primarySegments,
      endState: cloneState(primaryState),
    };

    // Build tracks for ALL non-primary actors in the scene (preserving their exact position, posture, seat/bed, eyesClosed!)
    for (const actorId of shotActorIds) {
      if (actorId === primaryActorId) continue;
      const st = sceneActors.get(actorId)!;
      const before = cloneState(st);
      // Standing listeners gently turn to face primary speaker without ever moving position or breaking posture!
      if (st.posture === 'standing') {
        const dx = primaryState.pos[0] - st.pos[0];
        const dz = primaryState.pos[2] - st.pos[2];
        if (Math.hypot(dx, dz) > 0.15) {
          st.yawRad = Math.atan2(dx, dz);
        }
      }
      actorTracks[actorId] = {
        actorId,
        role: castMap.get(actorId)?.role ?? null,
        segments: [
          {
            startSec,
            endSec,
            startPos: [before.pos[0], before.pos[1], before.pos[2]],
            endPos: [st.pos[0], st.pos[1], st.pos[2]],
            startYawRad: before.yawRad,
            endYawRad: st.yawRad,
            startPosture: before.posture,
            endPosture: st.posture,
            startSitBlend: postureToSitBlend(before.posture),
            endSitBlend: postureToSitBlend(st.posture),
            startLieBlend: postureToLieBlend(before.posture),
            endLieBlend: postureToLieBlend(st.posture),
            lieMode: postureToLieMode(st.posture),
            seatSurfaceY: st.seatSurfaceY,
            bedSurfaceY: st.bedSurfaceY,
            occupiedSlotId: st.occupiedSlotId,
            walkSpeedMps: 0,
            leftHandPropId: st.leftHandPropId,
            rightHandPropId: st.rightHandPropId,
            startBlanketCoverage01: before.blanketCoverage01,
            endBlanketCoverage01: st.blanketCoverage01,
            eyesClosed: st.eyesClosed,
            sleeping: st.sleeping,
            verb: null,
            verbTarget: null,
          },
        ],
        endState: cloneState(st),
      };
    }

    const compiledProps: Record<string, CompiledPropTrack> = {};
    for (const [propId, segs] of propTrackSegments.entries()) {
      compiledProps[propId] = { propId, segments: segs };
    }

    compiledShots.push({
      shotIndex: shotIdx,
      shotId: shot.shot_id,
      env: shot.env,
      startFrame: shot.time.start_frame,
      endFrame: shot.time.end_frame,
      startSec,
      endSec,
      primarySpeakerId: primaryActorId,
      partnerId: shot.partner ?? null,
      actorIds: shotActorIds,
      actorTracks,
      propTracks: compiledProps,
    });
  }

  return {
    fps,
    totalFrames: plan.total_frames || (compiledShots[compiledShots.length - 1]?.endFrame ?? 90),
    shots: compiledShots,
    diagnostics,
    affordancesByScene,
  };
}

/**
 * Pure O(log N) deterministic evaluator (Rule 4 / R9):
 * Calling `evaluateWorldTimeline(wt, frame)` in ANY order produces identical world state.
 */
export function evaluateWorldTimeline(
  timeline: CompiledWorldTimeline,
  frame: number
): WorldFrameSnapshot {
  const clampedFrame = Math.max(0, Math.min(Math.max(0, timeline.totalFrames - 1), Math.floor(frame)));
  const timeSec = clampedFrame / timeline.fps;

  if (timeline.shots.length === 0) {
    return {
      frame: clampedFrame,
      timeSec,
      shotIndex: 0,
      shotId: 'S000',
      env: 'old_study',
      primaryActorId: 'host_meocam',
      actors: {},
      props: {},
    };
  }

  // Binary search for active shot containing clampedFrame
  let lo = 0;
  let hi = timeline.shots.length - 1;
  let shotIdx = timeline.shots.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = timeline.shots[mid]!;
    if (clampedFrame < s.startFrame) {
      hi = mid - 1;
    } else if (clampedFrame >= s.endFrame && mid < timeline.shots.length - 1) {
      lo = mid + 1;
    } else {
      shotIdx = mid;
      break;
    }
  }

  const shot = timeline.shots[shotIdx]!;
  const actors: Record<string, ActorFrameState> = {};

  for (const actorId of shot.actorIds) {
    const track = shot.actorTracks[actorId];
    if (!track || track.segments.length === 0) continue;

    // Pick active segment at timeSec
    let seg = track.segments[track.segments.length - 1]!;
    for (let i = 0; i < track.segments.length; i++) {
      const candidate = track.segments[i]!;
      if (timeSec <= candidate.endSec + 1e-6 || i === track.segments.length - 1) {
        seg = candidate;
        break;
      }
    }

    const segDur = Math.max(1e-4, seg.endSec - seg.startSec);
    const rawAlpha = clamp01((timeSec - seg.startSec) / segDur);
    // Use linear interpolation for constant-speed walking (no robotic stop-start), smoothstep for posture transitions
    const posAlpha = seg.walkSpeedMps > 0.05 ? rawAlpha : smoothstep(rawAlpha);
    const poseAlpha = smoothstep(rawAlpha);

    const pos: [number, number, number] = [
      round3(lerp(seg.startPos[0], seg.endPos[0], posAlpha)),
      round3(lerp(seg.startPos[1], seg.endPos[1], posAlpha)),
      round3(lerp(seg.startPos[2], seg.endPos[2], posAlpha)),
    ];
    const yawRad = lerpAngle(seg.startYawRad, seg.endYawRad, poseAlpha);
    const sitBlend = lerp(seg.startSitBlend, seg.endSitBlend, poseAlpha);
    const lieBlend = lerp(seg.startLieBlend, seg.endLieBlend, poseAlpha);
    const blanketCoverage01 = lerp(seg.startBlanketCoverage01, seg.endBlanketCoverage01, poseAlpha);
    const walkCyclePhase =
      seg.walkSpeedMps > 0.05
        ? ((timeSec - seg.startSec) * (seg.walkSpeedMps * 1.45) * Math.PI * 2) % (Math.PI * 2)
        : 0;

    actors[actorId] = {
      actorId,
      role: track.role,
      pos,
      yawRad,
      posture: poseAlpha < 0.5 ? seg.startPosture : seg.endPosture,
      sitBlend: Number(sitBlend.toFixed(4)),
      lieBlend: Number(lieBlend.toFixed(4)),
      lieMode: seg.lieMode,
      seatSurfaceY: seg.seatSurfaceY,
      bedSurfaceY: seg.bedSurfaceY,
      occupiedSlotId: seg.occupiedSlotId,
      walkSpeedMps: seg.walkSpeedMps,
      walkCyclePhase,
      leftHandPropId: seg.leftHandPropId,
      rightHandPropId: seg.rightHandPropId,
      blanketCoverage01: Number(blanketCoverage01.toFixed(4)),
      eyesClosed: seg.eyesClosed,
      sleepBreathPhase: seg.sleeping ? (timeSec * 0.85) % (Math.PI * 2) : 0,
      activeVerb: seg.verb,
      activeVerbTarget: seg.verbTarget,
      activeVerbProgress: Number(rawAlpha.toFixed(4)),
      isPrimarySpeaker: actorId === shot.primarySpeakerId,
    };
  }

  const props: Record<string, PropFrameState> = {};
  for (const [propId, pTrack] of Object.entries(shot.propTracks)) {
    let seg = pTrack.segments[pTrack.segments.length - 1];
    for (let i = 0; i < pTrack.segments.length; i++) {
      const cand = pTrack.segments[i]!;
      if (timeSec <= cand.endSec + 1e-6 || i === pTrack.segments.length - 1) {
        seg = cand;
        break;
      }
    }
    if (!seg) continue;
    // If held by an actor, track that actor's current hand height dynamically
    let pos: readonly [number, number, number] = seg.pos;
    if (seg.heldByActorId && actors[seg.heldByActorId]) {
      const holder = actors[seg.heldByActorId]!;
      pos = [
        round3(holder.pos[0] + Math.sin(holder.yawRad) * 0.28),
        round3(holder.pos[1] + (holder.sitBlend > 0.5 ? 0.92 : 1.08)),
        round3(holder.pos[2] + Math.cos(holder.yawRad) * 0.28),
      ];
    }
    props[propId] = {
      propId,
      pos,
      supportSlotId: seg.supportSlotId,
      heldByActorId: seg.heldByActorId,
      visible: seg.visible,
    };
  }

  return {
    frame: clampedFrame,
    timeSec: Number(timeSec.toFixed(3)),
    shotIndex: shot.shotIndex,
    shotId: shot.shotId,
    env: shot.env,
    primaryActorId: shot.primarySpeakerId,
    actors,
    props,
  };
}
