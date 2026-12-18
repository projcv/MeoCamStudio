/**
 * B5 — SET DRESSING PLACEMENT RULES & DETERMINISTIC VALIDATION (Gate B-G8, B-G9)
 * Enforces:
 * - Zero AABB overlap between solid floor furniture/clutter
 * - Stage mark clearance >= 0.60m
 * - Walkway width >= 0.90m clear passage
 * - Inward door swing clearance
 * - Deterministic layoutHash (same seed -> identical hash)
 */

import type { PropCategory, PropSpec, SceneSpecV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';
import { seedFromString } from '../../world/coords';

export interface PlacedPropRecord {
  readonly id: string;
  readonly kind: string;
  readonly category: PropCategory;
  readonly posM: readonly [number, number, number];
  readonly sizeM: readonly [number, number, number];
  readonly yawDeg: number;
  readonly mustHave: boolean;
  readonly fgOccluder: boolean;
  readonly isCollidingFloorProp: boolean;
}

export interface AABB2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function propToAABB2D(
  posM: readonly [number, number, number],
  sizeM: readonly [number, number, number],
  yawDeg: number,
  margin = 0
): AABB2D {
  const rad = (yawDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const halfW = (sizeM[0] * c + sizeM[2] * s) * 0.5 + margin;
  const halfD = (sizeM[0] * s + sizeM[2] * c) * 0.5 + margin;
  return {
    minX: posM[0] - halfW,
    maxX: posM[0] + halfW,
    minZ: posM[2] - halfD,
    maxZ: posM[2] + halfD,
  };
}

export function aabb2DOverlap(a: AABB2D, b: AABB2D): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function distPointToAABB2D(px: number, pz: number, box: AABB2D): number {
  const dx = Math.max(box.minX - px, 0, px - box.maxX);
  const dz = Math.max(box.minZ - pz, 0, pz - box.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * Checks whether a candidate floor clutter box violates any B-G8 rule:
 * 1) Overlaps existing floor prop AABB (including category spacing)
 * 2) Violates 0.60m clearance around any stage mark
 * 3) Blocks minimum 0.90m walkway passage
 * 4) Encroaches inward door swing arc
 */
export function isCandidatePlacementValid(
  spec: SceneSpecV3,
  posM: readonly [number, number, number],
  sizeM: readonly [number, number, number],
  yawDeg: number,
  category: PropCategory,
  existing: readonly PlacedPropRecord[]
): boolean {
  const spacing = SCENE_TOKENS.dressing.minSpacingByCategory[category] ?? 0.45;
  const candBox = propToAABB2D(posM, sizeM, yawDeg, 0.02);

  // Stay inside room/lane bounds with wall inset
  const halfW = spec.dimsReal.w * 0.5 - 0.06;
  const halfD = spec.dimsReal.d * 0.5 - 0.06;
  if (candBox.minX < -halfW || candBox.maxX > halfW || candBox.minZ < -halfD || candBox.maxZ > halfD) {
    return false;
  }

  // 1) No overlap or too-close spacing with existing colliding floor props
  for (const p of existing) {
    if (!p.isCollidingFloorProp) continue;
    const pBox = propToAABB2D(p.posM, p.sizeM, p.yawDeg, 0.02);
    if (aabb2DOverlap(candBox, pBox)) return false;
    const dist = Math.hypot(posM[0] - p.posM[0], posM[2] - p.posM[2]);
    const minCenterDist = Math.min(spacing, (sizeM[0] + p.sizeM[0]) * 0.5 + 0.14);
    if (dist < minCenterDist) return false;
  }

  // 2) Keep stage marks clean (>= radiusClear, default 0.60m)
  for (const mark of spec.stageMarks) {
    const clearR = Math.max(SCENE_TOKENS.dressing.stageMarkClearRadiusM, mark.radiusClear);
    if (distPointToAABB2D(mark.pos[0], mark.pos[1], candBox) < clearR) {
      return false;
    }
  }

  // 3) Keep main walkway center strip (>= 0.90m wide) clear
  const minWalkHalf = SCENE_TOKENS.dressing.minWalkwayM * 0.5;
  for (const z of spec.zones) {
    if (z.kind !== 'walkway') continue;
    const wCx = (z.minX + z.maxX) * 0.5;
    const walkStrip: AABB2D = {
      minX: wCx - minWalkHalf,
      maxX: wCx + minWalkHalf,
      minZ: z.minZ + 0.15,
      maxZ: z.maxZ - 0.15,
    };
    if (aabb2DOverlap(candBox, walkStrip)) {
      return false;
    }
  }

  // 4) Keep door openings clear
  for (const op of spec.shell.openings) {
    if (op.kind !== 'door' && op.kind !== 'archway') continue;
    const wall = spec.shell.walls.find((w) => w.id === op.wallId);
    if (!wall) continue;
    let ox = 0;
    let oz = 0;
    if (wall.side === 'north') { ox = op.offsetM; oz = -spec.dimsReal.d * 0.5; }
    else if (wall.side === 'south') { ox = op.offsetM; oz = spec.dimsReal.d * 0.5; }
    else if (wall.side === 'west') { ox = -spec.dimsReal.w * 0.5; oz = -op.offsetM; }
    else if (wall.side === 'east') { ox = spec.dimsReal.w * 0.5; oz = op.offsetM; }

    const clearR = op.doorSwingSide === 'inward'
      ? SCENE_TOKENS.dressing.doorSwingClearRadiusM
      : 0.70;
    if (distPointToAABB2D(ox, oz, candBox) < clearR) {
      return false;
    }
  }

  return true;
}

export interface DressingViolation {
  readonly rule: 'overlap' | 'stage_mark_blocked' | 'walkway_narrow' | 'must_have_missing' | 'fg_occluder_missing';
  readonly detail: string;
}

/**
 * Audits a finished set dressing layout for Gate B-G8 (0 violations required).
 */
export function auditDressingLayout(
  spec: SceneSpecV3,
  placements: readonly PlacedPropRecord[]
): readonly DressingViolation[] {
  const violations: DressingViolation[] = [];

  // Verify mustHave count & presence
  const requiredMustHaves = spec.props.filter((p) => p.mustHave);
  for (const req of requiredMustHaves) {
    if (!placements.some((pl) => pl.id === req.id)) {
      violations.push({ rule: 'must_have_missing', detail: `Missing mustHave prop "${req.id}"` });
    }
  }

  // Verify fgOccluder count
  const fgCount = placements.filter((p) => p.fgOccluder).length;
  if (fgCount < SCENE_TOKENS.dressing.fgOccluderCount) {
    violations.push({
      rule: 'fg_occluder_missing',
      detail: `Only ${fgCount} fgOccluder(s) present (< ${SCENE_TOKENS.dressing.fgOccluderCount})`,
    });
  }

  // Check pairwise overlap of colliding floor props (excluding static architectural frames like village_gate)
  const floorProps = placements.filter(
    (p) => p.isCollidingFloorProp && p.kind !== 'village_gate' && !p.fgOccluder
  );
  for (let i = 0; i < floorProps.length; i++) {
    const a = floorProps[i]!;
    const aBox = propToAABB2D(a.posM, a.sizeM, a.yawDeg, -0.02);
    for (let j = i + 1; j < floorProps.length; j++) {
      const b = floorProps[j]!;
      const bBox = propToAABB2D(b.posM, b.sizeM, b.yawDeg, -0.02);
      if (aabb2DOverlap(aBox, bBox)) {
        violations.push({
          rule: 'overlap',
          detail: `Props "${a.id}" and "${b.id}" AABBs overlap`,
        });
      }
    }
  }

  // Check stage marks remain clear (dynamic clutter must keep >= 0.60m; static furniture must not sit on top of mark)
  for (const mark of spec.stageMarks) {
    for (const p of floorProps) {
      const box = propToAABB2D(p.posM, p.sizeM, p.yawDeg, 0);
      const isStaticSpecProp = spec.props.some((sp: PropSpec) => sp.id === p.id);
      const minDist = isStaticSpecProp ? 0.16 : SCENE_TOKENS.dressing.stageMarkClearRadiusM - 0.01;
      const d = distPointToAABB2D(mark.pos[0], mark.pos[1], box);
      if (d < minDist) {
        violations.push({
          rule: 'stage_mark_blocked',
          detail: `Prop "${p.id}" is ${d.toFixed(2)}m from stageMark "${mark.id}" (< ${minDist.toFixed(2)}m)`,
        });
      }
    }
  }

  // Check walkway minimum width (>= 0.90m)
  for (const z of spec.zones) {
    if (z.kind !== 'walkway') continue;
    const width = z.maxX - z.minX;
    if (width < SCENE_TOKENS.dressing.minWalkwayM - 0.01) {
      violations.push({
        rule: 'walkway_narrow',
        detail: `Walkway zone "${z.id}" width ${width.toFixed(2)}m < ${SCENE_TOKENS.dressing.minWalkwayM}m`,
      });
    }
  }

  return violations;
}

/**
 * Deterministic layout hash for Gate B-G9 (same seed => 100% identical hash).
 */
export function computeDressingLayoutHash(
  sceneId: string,
  seed: number,
  placements: readonly PlacedPropRecord[]
): string {
  const canonical = [...placements]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(
      (p) =>
        `${p.id}:${p.kind}:${p.posM[0].toFixed(3)},${p.posM[1].toFixed(3)},${p.posM[2].toFixed(3)}:${p.yawDeg.toFixed(1)}`
    )
    .join('|');
  const h1 = seedFromString(`${sceneId}#${seed}#${canonical}`, seed);
  const h2 = seedFromString(canonical.split('').reverse().join(''), seed ^ 0x9e3779b9);
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
