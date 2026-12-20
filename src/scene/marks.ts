/**
 * K2 — STAGE MARKS LOOKUP & VALIDATION
 * Strictly resolves stage marks per SceneSpecV3 (Rule 5: throws on unknown mark ID, zero silent fallback).
 */

import { SCENE_TOKENS } from '../../studio-core/src/tokens/scene.tokens';
import type { SeatTargetSpec } from '../../studio-core/src/engine/interaction/verbs';
import type { ScenePropSpec, SceneSpecV3, StageMarkSpec } from './SceneSpec';
import { computeDressingLayout } from './dress/dress';
import { isFloorBlockingCategory, pointToRectDistXZ } from './dress/rules';

/** All V3 architectural/furniture meshKinds that provide a real sittable surface. */
export const SEAT_MESH_KINDS: ReadonlySet<string> = new Set([
  'cafe_chair',
  'office_chair',
  'lounge_armchair',
  'modern_sofa',
  'wooden_park_bench',
  'fallen_log_bench',
  'bamboo_bench',
  'daybed_phan',
  'chair_wood',
  'student_desk_pair',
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
 * ScenePropSpec's real 3D geometry in `src/scene/dress/dress.ts`.
 */
export function computeSeatSurfaceFromProp(prop: ScenePropSpec): ComputedSeatSurface | null {
  if (!SEAT_MESH_KINDS.has(prop.meshKind)) return null;
  const [px, py, pz] = prop.posM;
  const [w, h, d] = prop.dimsM;
  const rad = (prop.yawDeg * Math.PI) / 180;
  const sinY = Math.sin(rad);
  const cosY = Math.cos(rad);

  let localX = 0;
  let localZ = 0;
  let localSeatTopY = 0.45;
  let yawOffsetDeg = 0;

  switch (prop.meshKind) {
    case 'cafe_chair':
      localSeatTopY = 0.47;
      break;
    case 'office_chair':
      localSeatTopY = 0.495;
      break;
    case 'lounge_armchair':
      localZ = 0.04;
      localSeatTopY = 0.43;
      break;
    case 'modern_sofa':
      localZ = 0.10;
      localSeatTopY = 0.37;
      break;
    case 'wooden_park_bench':
      localZ = 0.06;
      localSeatTopY = 0.465;
      break;
    case 'fallen_log_bench':
      localSeatTopY = h * 0.95;
      break;
    case 'bamboo_bench':
      localSeatTopY = h;
      break;
    case 'daybed_phan':
      localSeatTopY = h + 0.028;
      break;
    case 'chair_wood':
      localSeatTopY = SCENE_TOKENS.realDims.chairSeatHeight + 0.022;
      break;
    case 'student_desk_pair':
      // Built-in student bench sits at local +d*0.32 facing the desk (-Z)
      localZ = d * 0.32;
      localSeatTopY = 0.46;
      yawOffsetDeg = 180;
      break;
    case 'wooden_bed_canopy':
      // Sit naturally on the open right side of the bed facing into the room
      localX = w * 0.38;
      localSeatTopY = SCENE_TOKENS.realDims.bedHeight + 0.11;
      yawOffsetDeg = 90;
      break;
    case 'hospital_bed':
      localX = w * 0.38;
      localSeatTopY = 0.67;
      yawOffsetDeg = 90;
      break;
    default:
      return null;
  }

  // Local-to-world rotation around +Y (Three.js right-handed rotation.y)
  const worldX = px + localX * cosY + localZ * sinY;
  const worldZ = pz - localX * sinY + localZ * cosY;

  return {
    propId: prop.id,
    meshKind: prop.meshKind,
    posXZ: [round3(worldX), round3(worldZ)],
    floorY: round3(py),
    seatHeightM: round3(py + localSeatTopY),
    seatYawDeg: normalizeDeg(prop.yawDeg + yawOffsetDeg),
  };
}

/** Returns all built-in sittable props defined in a V3 scene spec. */
export function getBuiltInSeatProps(spec: SceneSpecV3): ScenePropSpec[] {
  return spec.props.filter((p) => SEAT_MESH_KINDS.has(p.meshKind));
}

export function sceneHasBuiltInSeat(spec: SceneSpecV3): boolean {
  return getBuiltInSeatProps(spec).length > 0;
}

/**
 * Resolves exact `SeatTargetSpec` entries for `evaluateInteractionSequence`
 * from a V3 scene's synced `chair_spot` mark (and bound seat prop).
 * Returns an empty record for outdoor/street/open scenes with no seats!
 */
export function resolveSceneSeatTargets(spec: SceneSpecV3): Record<string, SeatTargetSpec> {
  const targets: Record<string, SeatTargetSpec> = {};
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
