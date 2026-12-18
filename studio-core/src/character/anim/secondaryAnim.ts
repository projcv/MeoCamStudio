/**
 * DETERMINISTIC CHARACTER SECONDARY ANIMATION & GROUNDING ASSERTION (Section 9 & Gate C9)
 * 100% pure function of `frame` (zero Math.random() / Date.now() / performance.now()).
 * Drives:
 *  - Hip-pivot torso lean (bodyType.lean + expression.leanDelta)
 *  - 4-segment phase-lagged skirt/robe hem chain (+ robe_floor walk lift variant)
 *  - 3-segment wind-reactive scarf tail
 *  - Wide-sleeve secondary lag & ponytail sway
 *  - Deterministic scared tremble & walk/talk/idle poses with guaranteed >= 1 grounded foot
 */

import * as THREE from 'three';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { CHARACTER_TOKENS } from '../tokens';

export type CharacterActionMode = 'idle' | 'talk' | 'walk';

export interface CharacterAnimParts {
  readonly root: THREE.Group;
  readonly hipPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly armPivotL: THREE.Group;
  readonly armPivotR: THREE.Group;
  readonly legPivotL: THREE.Group;
  readonly legPivotR: THREE.Group;
  readonly footGroupL: THREE.Group;
  readonly footGroupR: THREE.Group;
  readonly handGroupL: THREE.Group;
  readonly handGroupR: THREE.Group;
  readonly hemChain: readonly THREE.Group[];
  readonly scarfTailChain: readonly THREE.Group[];
  readonly sleeveCuffL?: THREE.Object3D;
  readonly sleeveCuffR?: THREE.Object3D;
  readonly ponytailChain?: THREE.Group;
}

export interface GroundedCheckResult {
  readonly grounded: boolean;
  readonly minFootL_Y: number;
  readonly minFootR_Y: number;
  readonly lowestFootY: number;
  readonly toleranceH: number;
}

/**
 * Applies deterministic frame-driven primary + secondary motion.
 * Calling twice with the same `(parts, resolved, frame, action, wind)` produces identical transforms.
 */
export function applyCharacterSecondaryAnim(
  parts: CharacterAnimParts,
  resolved: ResolvedCharacterSpec,
  frame: number,
  action: CharacterActionMode = 'idle',
  wind = 0.25,
  fps = 30
): void {
  const t = frame / fps;
  const baseLean = resolved.derived.leanRad;
  const expr = resolved.expression.params;
  const isFloorRobe = resolved.outfit.params.lower === 'robe_floor';

  // Reset base transforms cleanly so repeated calls are idempotent
  parts.hipPivot.position.set(0, resolved.derived.pelvisY, 0);
  parts.hipPivot.rotation.set(baseLean, 0, 0);

  const headTiltRad = (expr.headTiltDeg * Math.PI) / 180;
  parts.headPivot.rotation.set(0, 0, headTiltRad);
  parts.headPivot.position.x = 0;

  parts.armPivotL.rotation.set(0, 0, 0);
  parts.armPivotR.rotation.set(0, 0, 0);
  parts.legPivotL.rotation.set(0, 0, 0);
  parts.legPivotR.rotation.set(0, 0, 0);
  parts.legPivotL.position.y = resolved.derived.pelvisY;
  parts.legPivotR.position.y = resolved.derived.pelvisY;

  let bodySpeed = 0;

  if (action === 'idle') {
    const breath = Math.sin(t * 2.1);
    parts.hipPivot.rotation.x = baseLean + breath * 0.018;
    parts.armPivotL.rotation.z = -0.04 - breath * 0.025;
    parts.armPivotR.rotation.z = 0.04 + breath * 0.025;
    parts.headPivot.rotation.x = breath * 0.02;
  } else if (action === 'talk') {
    const gesture = Math.sin(t * 5.2);
    const nod = Math.sin(t * 7.8);
    parts.hipPivot.rotation.x = baseLean + nod * 0.022;
    parts.headPivot.rotation.x = nod * 0.06;
    parts.headPivot.rotation.y = Math.sin(t * 2.6) * 0.08;
    parts.armPivotL.rotation.x = -0.24 + gesture * 0.18;
    parts.armPivotR.rotation.x = -0.28 - gesture * 0.16;
    parts.armPivotL.rotation.z = -0.10;
    parts.armPivotR.rotation.z = 0.10;
    bodySpeed = 0.35;
  } else if (action === 'walk') {
    const strideFreq = 6.2;
    const phase = t * strideFreq;
    const swing = Math.sin(phase);
    const stepAmp = isFloorRobe ? 0.24 : 0.36;
    bodySpeed = 1.0;

    // Legs alternate stride, keeping the stance foot planted strictly at y = 0!
    parts.legPivotL.rotation.x = swing * stepAmp;
    parts.legPivotR.rotation.x = -swing * stepAmp;

    // Only lift the swinging foot upward (+Y), NEVER let the stance foot sink below y=0
    const liftL = Math.max(0, -swing) * (isFloorRobe ? 0.05 : 0.09);
    const liftR = Math.max(0, swing) * (isFloorRobe ? 0.05 : 0.09);
    parts.legPivotL.position.y = resolved.derived.pelvisY + liftL;
    parts.legPivotR.position.y = resolved.derived.pelvisY + liftR;

    // Counter-swing arms & slight torso stride bounce
    const bounce = Math.abs(Math.sin(phase)) * 0.022;
    parts.hipPivot.position.y = resolved.derived.pelvisY + bounce;
    parts.hipPivot.rotation.x = baseLean + 0.04;
    parts.hipPivot.rotation.y = swing * 0.06;
    parts.armPivotL.rotation.x = -swing * 0.42;
    parts.armPivotR.rotation.x = swing * 0.42;
  }

  // Deterministic scared tremble (Section 6.5 — zero Math.random!)
  if (expr.trembleAmp > 0) {
    parts.headPivot.position.x = Math.sin(frame * 1.9) * expr.trembleAmp;
  }

  // 4-segment phase-lagged hem chain (Section 9)
  for (let i = 0; i < parts.hemChain.length; i++) {
    const seg = parts.hemChain[i]!;
    const lag = i * 0.55;
    const swayX = Math.sin(t * (3.2 + bodySpeed * 3.0) - lag) * (0.025 + bodySpeed * 0.075);
    const walkOpen = action === 'walk' && isFloorRobe ? -0.055 * (i + 1) * 0.35 : 0;
    seg.rotation.x = swayX + walkOpen - baseLean * 0.18;
    seg.rotation.z = Math.cos(t * 2.4 - lag) * (0.015 + wind * 0.04);
  }

  // 3-segment wind-reactive scarf tail (Section 9)
  for (let i = 0; i < parts.scarfTailChain.length; i++) {
    const seg = parts.scarfTailChain[i]!;
    const lag = i * 0.65;
    const flutter = Math.sin(t * 4.4 - lag) * (0.04 + wind * 0.14 + bodySpeed * 0.09);
    seg.rotation.x = -baseLean * 0.32 + Math.abs(flutter) * 0.45 + wind * 0.12;
    seg.rotation.z = flutter;
  }

  // Wide sleeve secondary lag
  if (parts.sleeveCuffL) {
    parts.sleeveCuffL.rotation.x = Math.sin(t * 5.0 - 0.5) * (0.03 + bodySpeed * 0.10);
  }
  if (parts.sleeveCuffR) {
    parts.sleeveCuffR.rotation.x = -Math.sin(t * 5.0 - 0.5) * (0.03 + bodySpeed * 0.10);
  }

  // Ponytail 3-segment lag
  if (parts.ponytailChain) {
    let cur: THREE.Object3D | undefined = parts.ponytailChain.children[0];
    let idx = 0;
    while (cur) {
      cur.rotation.z = Math.sin(t * 3.8 - idx * 0.6) * (0.05 + wind * 0.10 + bodySpeed * 0.08);
      cur.rotation.x = 0.08 + bodySpeed * 0.12 + Math.cos(t * 3.2 - idx * 0.5) * 0.04;
      cur = cur.children.find((c) => c.name.startsWith('char_ponytail_seg_'));
      idx++;
    }
  }

  // Guarantee grounded stance during walk: shift leg roots minimally if rotated foot dipped below 0
  parts.root.updateMatrixWorld(true);
  const footLBox = new THREE.Box3().setFromObject(parts.footGroupL);
  const footRBox = new THREE.Box3().setFromObject(parts.footGroupR);
  if (!footLBox.isEmpty() && footLBox.min.y < 0) {
    parts.legPivotL.position.y -= footLBox.min.y;
  }
  if (!footRBox.isEmpty() && footRBox.min.y < 0) {
    parts.legPivotR.position.y -= footRBox.min.y;
  }
  parts.root.updateMatrixWorld(true);
}

/**
 * Gate C9 Grounded Assertion:
 * Verifies that at least one foot is strictly touching the ground plane y = 0 (±toleranceH)
 * and neither foot penetrates below ground.
 */
export function assertCharacterGrounded(
  parts: CharacterAnimParts,
  toleranceH: number = CHARACTER_TOKENS.gates.c9GroundToleranceH
): GroundedCheckResult {
  parts.root.updateMatrixWorld(true);
  const boxL = new THREE.Box3().setFromObject(parts.footGroupL);
  const boxR = new THREE.Box3().setFromObject(parts.footGroupR);
  const minFootL_Y = Number((boxL.isEmpty() ? 0 : boxL.min.y).toFixed(4));
  const minFootR_Y = Number((boxR.isEmpty() ? 0 : boxR.min.y).toFixed(4));
  const lowestFootY = Math.min(minFootL_Y, minFootR_Y);

  const grounded =
    Math.abs(lowestFootY) <= toleranceH &&
    minFootL_Y >= -toleranceH &&
    minFootR_Y >= -toleranceH;

  return {
    grounded,
    minFootL_Y,
    minFootR_Y,
    lowestFootY,
    toleranceH,
  };
}
