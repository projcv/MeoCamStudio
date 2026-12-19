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
import { solveTwoBoneArmIK, solveWristOrientation } from '../../engine/rig/ik';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import type { VisemeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';

export type CharacterActionMode =
  | 'idle'
  | 'talk'
  | 'walk'
  | 'drink_cup'
  | 'wave'
  | 'sit_drink';

export interface CharacterAnimParts {
  readonly root: THREE.Group;
  readonly hipPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly armPivotL: THREE.Group;
  readonly armPivotR: THREE.Group;
  readonly elbowPivotL?: THREE.Group;
  readonly elbowPivotR?: THREE.Group;
  readonly legPivotL: THREE.Group;
  readonly legPivotR: THREE.Group;
  readonly kneePivotL?: THREE.Group;
  readonly kneePivotR?: THREE.Group;
  readonly footGroupL: THREE.Group;
  readonly footGroupR: THREE.Group;
  readonly handGroupL: THREE.Group;
  readonly handGroupR: THREE.Group;
  readonly hemChain: readonly THREE.Group[];
  readonly scarfTailChain: readonly THREE.Group[];
  readonly sleeveCuffL?: THREE.Object3D;
  readonly sleeveCuffR?: THREE.Object3D;
  readonly ponytailChain?: THREE.Group;
  readonly actionCupGroup?: THREE.Group;
  readonly applyFaceViseme?: (viseme: VisemeId | null) => void;
}

export interface GroundedCheckResult {
  readonly grounded: boolean;
  readonly minFootL_Y: number;
  readonly minFootR_Y: number;
  readonly lowestFootY: number;
  readonly toleranceH: number;
}

// Reusable scratch vectors (Zero-GC in animation loop)
const _targetR = new THREE.Vector3();
const _targetL = new THREE.Vector3();
const _readyPos = new THREE.Vector3();
const _arcPos = new THREE.Vector3();
const _mouthPos = new THREE.Vector3();
const _poleR = new THREE.Vector3();
const _poleL = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function quadBezierInto(
  out: THREE.Vector3,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  t: number
): THREE.Vector3 {
  const u = 1 - t;
  out.set(
    u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z
  );
  return out;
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
  const { pelvisY, legLen, armLen, headRadiusY, headRadiusZ } = resolved.derived;

  // Reset base transforms cleanly so repeated calls are 100% idempotent
  parts.hipPivot.position.set(0, pelvisY, 0);
  parts.hipPivot.rotation.set(baseLean, 0, 0);

  const headTiltRad = (expr.headTiltDeg * Math.PI) / 180;
  parts.headPivot.rotation.set(0, 0, headTiltRad);
  parts.headPivot.position.x = 0;

  parts.armPivotL.rotation.set(0, 0, 0);
  parts.armPivotR.rotation.set(0, 0, 0);
  if (parts.elbowPivotL) parts.elbowPivotL.rotation.set(0, 0, 0);
  if (parts.elbowPivotR) parts.elbowPivotR.rotation.set(0, 0, 0);
  parts.handGroupL.rotation.set(0, 0, 0);
  parts.handGroupR.rotation.set(0, 0, 0);

  parts.legPivotL.rotation.set(0, 0, 0);
  parts.legPivotR.rotation.set(0, 0, 0);
  if (parts.kneePivotL) parts.kneePivotL.rotation.set(0, 0, 0);
  if (parts.kneePivotR) parts.kneePivotR.rotation.set(0, 0, 0);
  parts.legPivotL.position.y = pelvisY;
  parts.legPivotR.position.y = pelvisY;

  const isDrinkAction = action === 'drink_cup' || action === 'sit_drink';
  if (parts.actionCupGroup) {
    parts.actionCupGroup.visible = isDrinkAction;
  }
  if (!isDrinkAction) {
    parts.applyFaceViseme?.(null);
  }

  let bodySpeed = 0;
  let sitFactor = 0;

  if (action === 'idle') {
    const breath = Math.sin(t * 2.1);
    parts.hipPivot.rotation.x = baseLean + breath * 0.018;
    parts.armPivotL.rotation.z = -0.04 - breath * 0.025;
    parts.armPivotR.rotation.z = 0.04 + breath * 0.025;
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.08 - breath * 0.02;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -0.08 - breath * 0.02;
    parts.headPivot.rotation.x = breath * 0.02;
  } else if (action === 'talk') {
    const gesture = Math.sin(t * 5.2);
    const gesture2 = Math.cos(t * 3.4);
    const nod = Math.sin(t * 7.8);
    parts.hipPivot.rotation.x = baseLean + nod * 0.024;
    parts.hipPivot.rotation.y = Math.sin(t * 1.9) * 0.045;
    parts.headPivot.rotation.x = nod * 0.065;
    parts.headPivot.rotation.y = Math.sin(t * 2.6) * 0.085;
    parts.armPivotL.rotation.x = -0.22 + gesture * 0.16;
    parts.armPivotR.rotation.x = -0.28 - gesture * 0.18;
    parts.armPivotL.rotation.z = -0.10 - gesture2 * 0.05;
    parts.armPivotR.rotation.z = 0.10 + gesture2 * 0.05;
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.45 - Math.max(0, gesture) * 0.42;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -0.52 - Math.max(0, -gesture) * 0.48;
    bodySpeed = 0.35;
  } else if (action === 'walk') {
    const strideFreq = 6.2;
    const phase = t * strideFreq;
    const swing = Math.sin(phase);
    const stepAmp = isFloorRobe ? 0.24 : 0.38;
    bodySpeed = 1.0;

    // Articulated leg stride: thigh swings + knee bends on swing leg (passing pose!)
    parts.legPivotL.rotation.x = swing * stepAmp;
    parts.legPivotR.rotation.x = -swing * stepAmp;
    const kneeFlexL = Math.max(0, -Math.cos(phase)) * (isFloorRobe ? 0.26 : 0.56);
    const kneeFlexR = Math.max(0, Math.cos(phase)) * (isFloorRobe ? 0.26 : 0.56);
    if (parts.kneePivotL) parts.kneePivotL.rotation.x = kneeFlexL;
    if (parts.kneePivotR) parts.kneePivotR.rotation.x = kneeFlexR;

    // Only lift the swinging foot upward (+Y), NEVER let the stance foot sink below y=0
    const liftL = Math.max(0, -swing) * (isFloorRobe ? 0.05 : 0.08);
    const liftR = Math.max(0, swing) * (isFloorRobe ? 0.05 : 0.08);
    parts.legPivotL.position.y = pelvisY + liftL;
    parts.legPivotR.position.y = pelvisY + liftR;

    // Counter-swing arms with anatomical elbow bend on forward swing + torso counter-twist
    const bounce = Math.abs(Math.sin(phase)) * 0.024;
    parts.hipPivot.position.y = pelvisY + bounce;
    parts.hipPivot.rotation.x = baseLean + 0.045;
    parts.hipPivot.rotation.y = swing * 0.075;
    parts.armPivotL.rotation.x = -swing * 0.42;
    parts.armPivotR.rotation.x = swing * 0.42;
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.14 - Math.max(0, swing) * 0.44;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -0.14 - Math.max(0, -swing) * 0.44;
  } else if (action === 'wave') {
    const waveOsc = Math.sin(t * 8.5);
    const breath = Math.sin(t * 2.2);
    // Friendly articulated right-hand wave with torso counterbalance & head tilt
    parts.hipPivot.rotation.x = baseLean + breath * 0.015;
    parts.hipPivot.rotation.y = -0.08 + waveOsc * 0.03;
    parts.hipPivot.rotation.z = -0.04;
    parts.headPivot.rotation.z = headTiltRad - 0.09 + waveOsc * 0.03;
    parts.headPivot.rotation.y = 0.06;

    // Raised right shoulder + bent elbow + rhythmic wrist wave
    parts.armPivotR.rotation.set(-0.55, 0.12, 2.15 + waveOsc * 0.14);
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -0.82 - waveOsc * 0.24;
    parts.handGroupR.rotation.z = waveOsc * 0.24;

    // Natural relaxed left arm counterbalance
    parts.armPivotL.rotation.set(0.08, 0, -0.14);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.22;
    bodySpeed = 0.28;
  } else if (isDrinkAction) {
    // 5-PHASE STRICT BIOMECHANICAL TEACUP DRINKING (150-frame / 5.0s deterministic cycle):
    // 1. [0.00..0.14] Anticipate & glance down at level cup in front of waist
    // 2. [0.14..0.36] Curved upright lift (cup strictly level 0° tilt — zero spill!)
    // 3. [0.36..0.62] Lip contact + synchronized cup tilt (-0.56 rad) + head tilt back (-0.16 rad) + 'UW' sip viseme + liquid lowers
    // 4. [0.62..0.74] Level cup BACK to 0° BEFORE pulling away + gentle swallow nod
    // 5. [0.74..1.00] Upright lowering back to ready pose & settle
    const cycleFrames = 150;
    const normFrame = ((frame % cycleFrames) + cycleFrames) % cycleFrames;
    const u = normFrame / cycleFrames;

    // Sitting posture for `sit_drink`: hip flexion + knee flexion keeping soles strictly on y = 0
    if (action === 'sit_drink') {
      sitFactor = 1.0;
      const sitTheta = 1.32;
      const halfLeg = legLen * 0.5;
      const sitDrop = halfLeg * (1 - Math.cos(sitTheta));
      parts.hipPivot.position.y = pelvisY - sitDrop;
      parts.legPivotL.position.y = pelvisY - sitDrop;
      parts.legPivotR.position.y = pelvisY - sitDrop;
      parts.legPivotL.rotation.x = -sitTheta;
      parts.legPivotR.rotation.x = -sitTheta;
      if (parts.kneePivotL) parts.kneePivotL.rotation.x = sitTheta;
      if (parts.kneePivotR) parts.kneePivotR.rotation.x = sitTheta;
    }

    // Measure actual arm segment lengths from rig pivots (works for all 10 bodyTypes!)
    const upperLen = parts.elbowPivotR ? parts.elbowPivotR.position.length() : armLen * 0.5;
    const lowerLen = parts.elbowPivotR ? parts.handGroupR.position.length() : armLen * 0.5;
    const totalArm = upperLen + lowerLen;
    const shoulderX = parts.armPivotR.position.x;
    const shoulderY = parts.armPivotR.position.y;

    // Ready pose (holding cup comfortably in front of right waist)
    _readyPos.set(
      -shoulderX * 0.35,
      -totalArm * 0.44,
      Math.max(0.28, totalArm * 0.48)
    );

    // Mouth contact pose in right-shoulder local coordinates:
    // Cup sits at (-0.085, +0.095 rim, +0.04) relative to handGroupR, so wrist sits slightly right & below mouth
    const headLocalY = parts.headPivot.position.y;
    const mouthYRelShoulder = headLocalY - headRadiusY * 0.32 - shoulderY - 0.085;
    const mouthZRelShoulder = Math.max(0.32, headRadiusZ + 0.08);
    const mouthXRelShoulder = -shoulderX + 0.085;
    _mouthPos.set(mouthXRelShoulder, mouthYRelShoulder, mouthZRelShoulder);

    // Clamp mouth target smoothly inside anatomical max reach so even child/short_stocky never over-extend
    const maxSafeReach = totalArm * 0.94;
    if (_mouthPos.length() > maxSafeReach) {
      _mouthPos.setLength(maxSafeReach);
    }

    // Clearance arc control point: swings forward (+Z) and slightly right (+X) so cup never clips chest or chin!
    _arcPos.set(
      (_readyPos.x + _mouthPos.x) * 0.5 + 0.11,
      (_readyPos.y + _mouthPos.y) * 0.5 + 0.04,
      Math.max(_readyPos.z, _mouthPos.z) + 0.13
    );

    let cupWorldTiltX = 0;
    let cupLiquidLevel = 1.0;
    let headPitch = 0;
    let headYaw = 0;
    let torsoYaw = 0;
    let torsoLeanDelta = 0;
    let activeViseme: VisemeId | null = null;

    if (u < 0.14) {
      // Phase 1: Anticipate & glance down at cup
      const p = smoothstep(0.0, 0.14, u);
      const breath = Math.sin(p * Math.PI);
      _targetR.copy(_readyPos);
      _targetR.y -= breath * 0.025;
      headPitch = 0.16 * breath;
      headYaw = -0.07 * breath;
      torsoLeanDelta = 0.025 * breath;
      cupWorldTiltX = 0;
      cupLiquidLevel = 1.0;
    } else if (u < 0.36) {
      // Phase 2: Smooth curved upright lift toward lips (STRICTLY LEVEL — 0° tilt!)
      const p = smoothstep(0.14, 0.36, u);
      quadBezierInto(_targetR, _readyPos, _arcPos, _mouthPos, p);
      torsoYaw = -0.14 * p;
      torsoLeanDelta = 0.03 * Math.sin(p * Math.PI);
      headPitch = 0.08 * (1 - p);
      headYaw = -0.05 * (1 - p);
      cupWorldTiltX = 0;
      cupLiquidLevel = 1.0;
    } else if (u < 0.62) {
      // Phase 3: Lip contact + synchronized cup tilt + head tilt back + sip mouth + liquid lowering
      const p = (u - 0.36) / 0.26;
      const tiltIn = smoothstep(0.0, 0.28, p);
      const tiltOut = 1 - smoothstep(0.76, 1.0, p);
      const sipCurve = tiltIn * tiltOut;

      _targetR.copy(_mouthPos);
      _targetR.y += 0.022 * sipCurve;
      _targetR.z -= 0.022 * sipCurve;

      torsoYaw = -0.14;
      torsoLeanDelta = -0.03 * sipCurve;
      cupWorldTiltX = -0.56 * sipCurve;
      headPitch = -0.17 * sipCurve;
      activeViseme = sipCurve > 0.25 ? 'UW' : 'MBP';
      cupLiquidLevel = 1.0 - 0.44 * smoothstep(0.14, 0.86, p);
    } else if (u < 0.74) {
      // Phase 4: Cup is ALREADY LEVEL (0°), pull slightly away & perform gentle swallow nod
      const p = smoothstep(0.62, 0.74, u);
      const swallow = Math.sin(p * Math.PI);
      _targetR.copy(_mouthPos);
      _targetR.z += 0.055 * p;
      _targetR.y -= 0.025 * p;

      torsoYaw = -0.14 * (1 - p * 0.25);
      headPitch = 0.095 * swallow;
      cupWorldTiltX = 0;
      activeViseme = 'MBP';
      cupLiquidLevel = 0.56;
    } else {
      // Phase 5: Smooth upright lowering along clearance arc & settle
      const p = smoothstep(0.74, 1.0, u);
      quadBezierInto(_targetR, _mouthPos, _arcPos, _readyPos, p);
      torsoYaw = -0.105 * (1 - p);
      torsoLeanDelta = Math.sin(p * Math.PI) * 0.015;
      cupWorldTiltX = 0;
      activeViseme = null;
      // Gently refill liquid only at the very end of the loop when resting
      cupLiquidLevel = p > 0.92 ? THREE.MathUtils.lerp(0.56, 1.0, (p - 0.92) / 0.08) : 0.56;
    }

    const totalTorsoPitch = baseLean + torsoLeanDelta;
    parts.hipPivot.rotation.x = totalTorsoPitch;
    parts.hipPivot.rotation.y = torsoYaw;
    parts.headPivot.rotation.x = headPitch;
    parts.headPivot.rotation.y = headYaw - torsoYaw * 0.65;

    // Solve exact 3D 2-bone IK for right arm
    _poleR.set(0.62, -0.56, -0.52);
    const ikR = solveTwoBoneArmIK(_targetR, upperLen, lowerLen, 1, _poleR);
    parts.armPivotR.rotation.set(ikR.shoulderPitchX, ikR.shoulderYawY, ikR.shoulderRollZ);
    if (parts.elbowPivotR) {
      parts.elbowPivotR.rotation.x = -ikR.elbowBend;
    }

    // Solve exact wrist orientation so teacup stays strictly UPRIGHT when carrying & tilts cleanly on sip!
    const wristR = solveWristOrientation({
      torsoPitchX: totalTorsoPitch,
      shoulderPitchX: ikR.shoulderPitchX,
      shoulderYawY: ikR.shoulderYawY,
      shoulderRollZ: ikR.shoulderRollZ,
      elbowBend: ikR.elbowBend,
      desiredPitchX: cupWorldTiltX,
      desiredYawY: 0,
      desiredRollZ: 0,
    });
    parts.handGroupR.rotation.set(wristR.wristRotX, wristR.wristRotY, wristR.wristRotZ);

    // Subtle counterbalance left arm (resting on lap when sitting, relaxed waist poise when standing)
    const upperLenL = parts.elbowPivotL ? parts.elbowPivotL.position.length() : armLen * 0.5;
    const lowerLenL = parts.elbowPivotL ? parts.handGroupL.position.length() : armLen * 0.5;
    if (action === 'sit_drink') {
      _targetL.set(0.06, -(upperLenL + lowerLenL) * 0.54, (upperLenL + lowerLenL) * 0.44);
      _poleL.set(-0.62, -0.55, -0.52);
      const ikL = solveTwoBoneArmIK(_targetL, upperLenL, lowerLenL, -1, _poleL);
      parts.armPivotL.rotation.set(ikL.shoulderPitchX, ikL.shoulderYawY, ikL.shoulderRollZ);
      if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -ikL.elbowBend;
    } else {
      parts.armPivotL.rotation.set(-0.10, 0.04, -0.09);
      if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.28;
    }

    // Update animated tea liquid surface inside the cup
    if (parts.actionCupGroup) {
      const liquidObj = parts.actionCupGroup.getObjectByName('tea_liquid');
      if (liquidObj) {
        const baseY = typeof liquidObj.userData.baseY === 'number' ? liquidObj.userData.baseY : 0.042;
        const fullY = typeof liquidObj.userData.fullY === 'number' ? liquidObj.userData.fullY : 0.092;
        liquidObj.position.y = THREE.MathUtils.lerp(baseY, fullY, cupLiquidLevel);
        liquidObj.visible = cupLiquidLevel > 0.05;
      }
    }

    parts.applyFaceViseme?.(activeViseme);
    bodySpeed = 0.22;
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
    const sitDrape = sitFactor > 0 ? -(0.46 - i * 0.08) * sitFactor : 0;
    seg.rotation.x = swayX + walkOpen + sitDrape - baseLean * 0.18;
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
  if (parts.sleeveCuffR && !isDrinkAction) {
    parts.sleeveCuffR.rotation.x = -Math.sin(t * 5.0 - 0.5) * (0.03 + bodySpeed * 0.10);
  } else if (parts.sleeveCuffR) {
    parts.sleeveCuffR.rotation.x = 0;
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

  // Guarantee grounded stance during walk/sit: settle stance foot strictly onto y = 0 (zero float, zero sink!)
  parts.root.updateMatrixWorld(true);
  const footLBox = new THREE.Box3().setFromObject(parts.footGroupL);
  const footRBox = new THREE.Box3().setFromObject(parts.footGroupR);
  const minL = footLBox.isEmpty() ? 0 : footLBox.min.y;
  const minR = footRBox.isEmpty() ? 0 : footRBox.min.y;
  const lowest = Math.min(minL, minR);
  if (lowest > 0.0005) {
    parts.hipPivot.position.y -= lowest;
    parts.legPivotL.position.y -= lowest;
    parts.legPivotR.position.y -= lowest;
  } else {
    if (minL < 0) parts.legPivotL.position.y -= minL;
    if (minR < 0) parts.legPivotR.position.y -= minR;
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
