/**
 * K2 — STAGE MARKS LOOKUP & VALIDATION
 * Strictly resolves stage marks per SceneSpecV3 (Rule 5: throws on unknown mark ID, zero silent fallback).
 */

import { SCENE_TOKENS } from '../tokens/scene.tokens';
import type { SeatTargetSpec } from '../engine/interaction/verbs';
import type { ScenePropSpec, SceneSpecV3, StageMarkSpec } from './SceneSpec';
import { computeDressingLayout } from './dress/dress';
import { isFloorBlockingCategory, pointToRectDistXZ } from './dress/rules';
import {
  extractPropAffordanceSlots,
  extractSceneAffordances,
  isRealSeatMeshKind,
} from '../world/affordances';

/** All V3 architectural/furniture meshKinds that provide a real sittable surface. */
export const SEAT_MESH_KINDS: ReadonlySet<string> = new Set([
  'cafe_chair',
  'office_chair',
  'lounge_armchair',
  'modern_sofa',
  'rooftop_lounge_sofa',
  'wooden_park_bench',
  'fallen_log_bench',
  'bamboo_bench',
  'gym_weight_bench',
  'plastic_stool_stack',
  'daybed_phan',
  'chair_wood',
  'student_desk_pair',
  'vn_inox_dining_set',
  'tra_da_plastic_set',
  'street_stool_table',
  'wooden_bed_canopy',
  'hospital_bed',
]);

export interface ComputedSeatSurface {
  readonly propId: string;
  readonly meshKind: string;
  readonly posXZ: readonly [number, number];
  readonly floorY: number;
  readonly seatHeightM: number;
  readonly seatYawDeg: number;
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function normalizeDeg(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return Number(d.toFixed(1));
}

/**
 * Computes the EXACT world-space seat center `(x, z)`, floor elevation `floorY`,
 * seat surface height `seatHeightM`, and facing angle `seatYawDeg` directly from a
 * ScenePropSpec's real 3D geometry via the unified Affordance registry.
 */
export function computeSeatSurfaceFromProp(prop: ScenePropSpec): ComputedSeatSurface | null {
  if (!isRealSeatMeshKind(prop.meshKind)) return null;
  const slots = extractPropAffordanceSlots(prop);
  const seatSlot = slots.find((s) => s.type === 'seat');
  if (!seatSlot) return null;

  return {
    propId: prop.id,
    meshKind: prop.meshKind,
    posXZ: [round3(seatSlot.pos[0]), round3(seatSlot.pos[2])],
    floorY: round3(seatSlot.pos[1]),
    seatHeightM: round3(seatSlot.supportSurfaceY),
    seatYawDeg: normalizeDeg((seatSlot.yawRad * 180) / Math.PI),
  };
}

/** Returns all built-in sittable props defined in a V3 scene spec. */
export function getBuiltInSeatProps(spec: SceneSpecV3): ScenePropSpec[] {
  return spec.props.filter((p) => isRealSeatMeshKind(p.meshKind));
}

export function sceneHasBuiltInSeat(spec: SceneSpecV3): boolean {
  return getBuiltInSeatProps(spec).length > 0;
}

/**
 * Resolves exact `SeatTargetSpec` entries for `evaluateInteractionSequence`
 * from BOTH explicit `chair_spot` stage marks AND all geometry-derived seat
 * affordances in the V3 scene spec.
 * Returns an empty record for outdoor/street/open scenes with zero real seats.
 */
export function resolveSceneSeatTargets(spec: SceneSpecV3): Record<string, SeatTargetSpec> {
  const targets: Record<string, SeatTargetSpec> = {};
  const affordances = extractSceneAffordances(spec);

  // 1) Register every geometry-derived seat affordance slot (and propId alias)
  for (const slot of affordances.seats) {
    const approach = slot.approach[0] ?? [
      round3(slot.pos[0] + Math.sin(slot.yawRad) * 0.64),
      slot.pos[1],
      round3(slot.pos[2] + Math.cos(slot.yawRad) * 0.64),
    ];
    const target: SeatTargetSpec = {
      pos: [slot.pos[0], slot.pos[1], slot.pos[2]],
      yaw: slot.yawRad,
      seatHeightWorldY: slot.supportSurfaceY,
      approachPos: [approach[0], approach[1], approach[2]],
    };
    targets[slot.id] = target;
    if (!targets[slot.propId]) {
      targets[slot.propId] = target;
    }
  }

  // 2) Honor explicit stage mark overrides (e.g., authored chair_spot bound to a seat prop)
  for (const mark of spec.stageMarks) {
    if (mark.id !== 'chair_spot' && !mark.seatPropId && mark.seatHeightM === undefined) continue;
    const boundProp = mark.seatPropId
      ? spec.props.find((p) => p.id === mark.seatPropId)
      : undefined;
    const computed = boundProp ? computeSeatSurfaceFromProp(boundProp) : null;
    const posY = mark.posY ?? computed?.floorY ?? 0;
    const seatHeightWorldY = mark.seatHeightM ?? computed?.seatHeightM ?? posY + 0.45;
    const yawRad = (mark.yaw * Math.PI) / 180;
    const approachDist = 0.68;
    const target: SeatTargetSpec = {
      pos: [mark.pos[0], posY, mark.pos[1]],
      yaw: yawRad,
      seatHeightWorldY,
      approachPos: [
        round3(mark.pos[0] + Math.sin(yawRad) * approachDist),
        posY,
        round3(mark.pos[1] + Math.cos(yawRad) * approachDist),
      ],
    };
    targets[mark.id] = target;
    if (mark.seatPropId) {
      targets[mark.seatPropId] = target;
    }
  }

  // 3) If scene has real non-bed seats (e.g. quan_pho_dem, classroom_vn, cafe_corner)
  //    but no explicit `chair_spot` mark, bind `chair_spot` to the primary real seat slot
  //    so generic `sit_on chair_spot` targets real geometry instead of falling back to air!
  if (!targets['chair_spot'] && affordances.seats.length > 0) {
    const preferred =
      affordances.seats.find((s) => !s.tags.includes('bed_edge')) ?? affordances.seats[0]!;
    const mapped = targets[preferred.id];
    if (mapped) {
      targets['chair_spot'] = mapped;
    }
  }

  return targets;
}

export function getStageMark(spec: SceneSpecV3, markId: string): StageMarkSpec {
  const found = spec.stageMarks.find((m) => m.id === markId);
  if (!found) {
    throw new Error(
      `[StageMark] Unknown mark "${markId}" in scene "${spec.id}". Available: ${spec.stageMarks
        .map((m) => m.id)
        .join(', ')}`
    );
  }
  return found;
}

export interface MarkCheckResult {
  readonly sceneId: string;
  readonly markId: string;
  readonly pos: readonly [number, number];
  readonly yaw: number;
  readonly inWalkableZone: boolean;
  readonly minPropClearanceM: number;
  readonly minWallClearanceM: number;
  readonly passed: boolean;
  readonly issues: readonly string[];
}

export function auditSceneStageMarks(spec: SceneSpecV3, seed = 245): MarkCheckResult[] {
  const layout = computeDressingLayout(spec, seed);
  const blockers = layout.footprints.filter(
    (f) => isFloorBlockingCategory(f.category) && f.minY < 1.2 && !f.id.includes('gate_arch')
  );
  const walkZones = spec.zones.filter((z) => z.kind === 'walkable');
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;

  return spec.stageMarks.map((mark) => {
    const [mx, mz] = mark.pos;
    const issues: string[] = [];
    const isSeatBound = Boolean(mark.seatPropId);

    const inWalkableZone =
      isSeatBound ||
      walkZones.some(
        (z) => mx >= z.minX - 0.15 && mx <= z.maxX + 0.15 && mz >= z.minZ - 0.15 && mz <= z.maxZ + 0.15
      );
    if (!inWalkableZone) {
      issues.push('Outside walkable zone');
    }

    let minProp = 99;
    for (const fb of blockers) {
      if (isSeatBound && fb.id === mark.seatPropId) continue;
      const d = pointToRectDistXZ(mx, mz, fb);
      if (d < minProp) minProp = d;
    }
    if (!isSeatBound && minProp < SCENE_TOKENS.dressing.stageMarkClearRadiusM - 0.005) {
      issues.push(`Prop clearance ${minProp.toFixed(3)}m < ${SCENE_TOKENS.dressing.stageMarkClearRadiusM}m`);
    }

    const minWall = Math.min(hw - Math.abs(mx), hd - Math.abs(mz));
    if (spec.kind === 'interior' && !isSeatBound && minWall < 0.42) {
      issues.push(`Wall clearance ${minWall.toFixed(3)}m < 0.42m`);
    }

    return {
      sceneId: spec.id,
      markId: mark.id,
      pos: mark.pos,
      yaw: mark.yaw,
      inWalkableZone,
      minPropClearanceM: Number(minProp.toFixed(3)),
      minWallClearanceM: Number(minWall.toFixed(3)),
      passed: issues.length === 0,
      issues,
    };
  });
}
