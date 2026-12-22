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
import { solveTwoBoneArmIK } from '../../engine/rig/ik';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import type { VisemeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';

export type CharacterActionMode =
  | 'idle'
  | 'talk'
  | 'walk'
  | 'drink_cup'
  | 'wave'
  | 'sit_drink'
  | 'cry'
  | 'dizzy'
  | 'flex_muscles'
  | 'boxing_punch'
  | 'martial_stance'
  | 'arms_crossed'
  | 'salute'
  | 'clap';

export interface HeldAccessoryHandle {
  readonly id: string;
  readonly side: 'L' | 'R';
  readonly group: THREE.Group;
  readonly handParent: THREE.Group;
  readonly restPos: readonly [number, number, number];
  readonly restRot: readonly [number, number, number];
  readonly groundPos: readonly [number, number, number];
  readonly groundRot: readonly [number, number, number];
}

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
  readonly groundPropsGroup?: THREE.Group;
  readonly heldAccessories?: readonly HeldAccessoryHandle[];
  readonly applyFaceViseme?: (viseme: VisemeId | null) => void;
}

export interface GroundedCheckResult {
  readonly grounded: boolean;
  readonly minFootL_Y: number;
  readonly minFootR_Y: number;
  readonly lowestFootY: number;
  readonly toleranceH: number;
}

// Reusable scratch math objects (Zero-GC in animation loop)
const _NEG_Y = new THREE.Vector3(0, -1, 0);
const _targetR = new THREE.Vector3();
const _targetL = new THREE.Vector3();
const _readyCupHip = new THREE.Vector3();
const _arcCupHip = new THREE.Vector3();
const _mouthCupHip = new THREE.Vector3();
const _cupTargetHip = new THREE.Vector3();
const _handTargetHip = new THREE.Vector3();
const _cupOffsetLocal = new THREE.Vector3(-0.015, 0.048, 0.095);
const _cupOffsetInHip = new THREE.Vector3();
const _poleR = new THREE.Vector3();
const _poleL = new THREE.Vector3();
const _tmpDirA = new THREE.Vector3();
const _tmpDirB = new THREE.Vector3();
const _qHip = new THREE.Quaternion();
const _qHipInv = new THREE.Quaternion();
const _qDesiredCupRoot = new THREE.Quaternion();
const _qUpperStraight = new THREE.Quaternion();
const _qElbowStraight = new THREE.Quaternion();
const _qRestUpper = new THREE.Quaternion();
const _qRestUpperInv = new THREE.Quaternion();
const _qRestLower = new THREE.Quaternion();
const _qArmFinal = new THREE.Quaternion();
const _qElbowFinal = new THREE.Quaternion();
const _qParentHand = new THREE.Quaternion();
const _qHandFinal = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'XYZ');
const _footLBox = new THREE.Box3();
const _footRBox = new THREE.Box3();
const _propBox = new THREE.Box3();
const _rootWorldPos = new THREE.Vector3();
const _dropTargetHip = new THREE.Vector3();

const CUP_BODY_RADIUS = 0.074;
const MARTIAL_COMBAT_PROPS = new Set(['prehistoric_club', 'stone_spear', 'war_shield']);

/**
 * Reparents a hand-held accessory cleanly between the character's hand and the floor (y = 0)
 * beside the character, guaranteeing flush floor contact and 100% idempotent restoration.
 */
function placeHeldAccessory(
  item: HeldAccessoryHandle,
  mode: 'in_hand' | 'on_ground',
  groundPropsGroup: THREE.Group | undefined,
  root: THREE.Group
): void {
  if (mode === 'in_hand' || !groundPropsGroup) {
    if (item.group.parent !== item.handParent) {
      item.handParent.add(item.group);
    }
    item.group.position.set(item.restPos[0], item.restPos[1], item.restPos[2]);
    item.group.rotation.set(item.restRot[0], item.restRot[1], item.restRot[2]);
    item.group.scale.set(1, 1, 1);
    return;
  }

  if (item.group.parent !== groundPropsGroup) {
    groundPropsGroup.add(item.group);
  }
  item.group.rotation.set(item.groundRot[0], item.groundRot[1], item.groundRot[2]);
  item.group.scale.set(1, 1, 1);

  if (typeof item.group.userData.groundOffsetY !== 'number') {
    item.group.position.set(item.groundPos[0], 0, item.groundPos[2]);
    root.updateMatrixWorld(true);
    root.getWorldPosition(_rootWorldPos);
    _propBox.setFromObject(item.group);
    const localMinY = _propBox.isEmpty() ? 0 : _propBox.min.y - _rootWorldPos.y;
    item.group.userData.groundOffsetY = -localMinY + 0.002;
  }
  item.group.position.set(
    item.groundPos[0],
    item.group.userData.groundOffsetY as number,
    item.groundPos[2]
  );
}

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
 * Computes exact seated pelvis drop and hip Z setback for `sit_drink`.
 * Exported so WorkshopStage3D can align its studio stool top right beneath the character's seated hips.
 */
export function computeWorkshopSitMetrics(resolved: ResolvedCharacterSpec): {
  sitTheta: number;
  sitDrop: number;
  seatedPelvisY: number;
  hipBackZ: number;
} {
  const { pelvisY, legLen } = resolved.derived;
  const sitTheta = 1.50; // ~86° natural horizontal thigh angle
  const halfLeg = legLen * 0.5;
  const sitDrop = halfLeg * (1 - Math.cos(sitTheta));
  const seatedPelvisY = pelvisY - sitDrop;
  const hipBackZ = -halfLeg * 0.36;
  return { sitTheta, sitDrop, seatedPelvisY, hipBackZ };
}

/**
 * Guarantees a cup center point in `hipPivot` local space stays strictly outside BOTH
 * the torso/belly outfit shell AND the chibi head ellipsoid (+ safety margin).
 */
function pushCupClearOfBodyAndHead(
  cupHip: THREE.Vector3,
  resolved: ResolvedCharacterSpec,
  headLocalY: number,
  extraMargin = 0.032
): void {
  const { torsoH, headRadiusX, headRadiusY, headRadiusZ } = resolved.derived;
  const { profile, depthRatio } = resolved.body.params;

  // 1. Torso / belly + outfit shell clearance
  if (cupHip.y >= -0.10 && cupHip.y <= torsoH + 0.12) {
    const tY = THREE.MathUtils.clamp(cupHip.y / Math.max(0.05, torsoH), 0, 1);
    const bodyR = sampleBodyProfileRadius(profile, tY);
    const outfitShellMargin = 0.055;
    const clearX = bodyR + outfitShellMargin + CUP_BODY_RADIUS + extraMargin;
    const clearZ = bodyR * depthRatio + outfitShellMargin + CUP_BODY_RADIUS + extraMargin;
    const nx = cupHip.x / Math.max(0.05, clearX);
    if (Math.abs(nx) < 0.98) {
      const minZ = clearZ * Math.sqrt(Math.max(0.02, 1 - nx * nx));
      if (cupHip.z < minZ) {
        cupHip.z = minZ;
      }
    }
  }

  // 2. Head ellipsoid clearance (prevents cup from ever being swallowed by giant chibi heads)
  const headClearX = headRadiusX + CUP_BODY_RADIUS + extraMargin;
  const headClearY = headRadiusY + CUP_BODY_RADIUS + extraMargin;
  const headClearZ = headRadiusZ + CUP_BODY_RADIUS + extraMargin;
  const hnx = cupHip.x / Math.max(0.05, headClearX);
  const hny = (cupHip.y - headLocalY) / Math.max(0.05, headClearY);
  const planarSq = hnx * hnx + hny * hny;
  if (planarSq < 0.995) {
    const minHeadZ = headClearZ * Math.sqrt(Math.max(0.01, 1 - planarSq));
    if (cupHip.z < minHeadZ) {
      cupHip.z = minHeadZ;
    }
  }
}

/**
 * Applies exact 2-bone IK to an arm whose rest-pose segments (`elbowPivot.position`, `handGroup.position`)
 * are curved outward rather than lying straight along `-Y`.
 */
function applyCurvedArmIK(
  armPivot: THREE.Group,
  elbowPivot: THREE.Group | undefined,
  handGroup: THREE.Group,
  targetInShoulder: THREE.Vector3,
  side: 1 | -1,
  pole: THREE.Vector3,
  reachScale: number
): void {
  const e0 = elbowPivot ? elbowPivot.position : _NEG_Y;
  const h0 = handGroup.position;
  const rawUpperLen = elbowPivot ? Math.max(0.02, e0.length()) : 0.25;
  const rawLowerLen = elbowPivot ? Math.max(0.02, h0.length()) : 0.25;
  const upperLen = rawUpperLen * reachScale;
  const lowerLen = rawLowerLen * reachScale;

  const ik = solveTwoBoneArmIK(targetInShoulder, upperLen, lowerLen, side, pole);
  _eulerTmp.set(ik.shoulderPitchX, ik.shoulderYawY, ik.shoulderRollZ, 'XYZ');
  _qUpperStraight.setFromEuler(_eulerTmp);

  if (elbowPivot) {
    _tmpDirA.copy(e0).normalize();
    _qRestUpper.setFromUnitVectors(_tmpDirA, _NEG_Y);
    _qRestUpperInv.copy(_qRestUpper).invert();

    _tmpDirB.copy(h0).normalize();
    _qRestLower.setFromUnitVectors(_tmpDirB, _NEG_Y);

    _eulerTmp.set(-ik.elbowBend, 0, 0, 'XYZ');
    _qElbowStraight.setFromEuler(_eulerTmp);

    // armPivot maps e0 -> Q_upper * (0, -upperLen, 0)
    _qArmFinal.copy(_qUpperStraight).multiply(_qRestUpper);
    armPivot.quaternion.copy(_qArmFinal);

    // elbowPivot undoes Q_rest_upper, applies hinge -elbowBend, and aligns h0 with -Y
    _qElbowFinal.copy(_qRestUpperInv).multiply(_qElbowStraight).multiply(_qRestLower);
    elbowPivot.quaternion.copy(_qElbowFinal);
  } else {
    armPivot.quaternion.copy(_qUpperStraight);
  }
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
  const { pelvisY, torsoH, legLen, armLen, headRadiusY, headRadiusZ } = resolved.derived;

  // Snapshot original build-time arm pivot positions once so shoulder protraction resets 100% idempotently
  if (!parts.armPivotR.userData.basePos) {
    parts.armPivotR.userData.basePos = [
      parts.armPivotR.position.x,
      parts.armPivotR.position.y,
      parts.armPivotR.position.z,
    ];
  }
  if (!parts.armPivotL.userData.basePos) {
    parts.armPivotL.userData.basePos = [
      parts.armPivotL.position.x,
      parts.armPivotL.position.y,
      parts.armPivotL.position.z,
    ];
  }
  const baseArmR = parts.armPivotR.userData.basePos as [number, number, number];
  const baseArmL = parts.armPivotL.userData.basePos as [number, number, number];

  // Reset base transforms cleanly so repeated calls are 100% idempotent
  parts.hipPivot.position.set(0, pelvisY, 0);
  parts.hipPivot.rotation.set(baseLean, 0, 0);

  const headTiltRad = (expr.headTiltDeg * Math.PI) / 180;
  parts.headPivot.rotation.set(0, 0, headTiltRad);
  parts.headPivot.position.x = 0;

  parts.armPivotL.position.set(baseArmL[0], baseArmL[1], baseArmL[2]);
  parts.armPivotR.position.set(baseArmR[0], baseArmR[1], baseArmR[2]);
  parts.armPivotL.scale.set(1, 1, 1);
  parts.armPivotR.scale.set(1, 1, 1);
  parts.armPivotL.rotation.set(0, 0, 0);
  parts.armPivotR.rotation.set(0, 0, 0);
  if (parts.elbowPivotL) parts.elbowPivotL.rotation.set(0, 0, 0);
  if (parts.elbowPivotR) parts.elbowPivotR.rotation.set(0, 0, 0);
  parts.handGroupL.scale.set(1, 1, 1);
  parts.handGroupR.scale.set(1, 1, 1);
  parts.handGroupL.rotation.set(0, 0, 0);
  parts.handGroupR.rotation.set(0, 0, 0);

  parts.legPivotL.rotation.set(0, 0, 0);
  parts.legPivotR.rotation.set(0, 0, 0);
  if (parts.kneePivotL) parts.kneePivotL.rotation.set(0, 0, 0);
  if (parts.kneePivotR) parts.kneePivotR.rotation.set(0, 0, 0);
  parts.legPivotL.position.y = pelvisY;
  parts.legPivotR.position.y = pelvisY;
  parts.legPivotL.position.z = 0;
  parts.legPivotR.position.z = 0;

  const isDrinkAction = action === 'drink_cup' || action === 'sit_drink';
  const heldList = parts.heldAccessories ?? [];
  const rightHeldItems = heldList.filter((h) => h.side === 'R');
  const leftHeldItems = heldList.filter((h) => h.side === 'L');
  const hasRightHeld = rightHeldItems.length > 0;

  // Enforce physically consistent free-hand / ground-placed prop rules across ALL actions:
  // - idle / talk / walk: keep equipped items in hand
  // - wave / salute: set down right-hand item on floor so hand doesn't smash prop into face
  // - clap / arms_crossed / flex_muscles / boxing_punch / cry / dizzy: set down BOTH hands' items
  // - martial_stance: keep combat weapons/shield in hand, set down everyday items
  // - drink_cup / sit_drink: right-hand item is physically placed down on floor BEFORE holding cup!
  if (!isDrinkAction) {
    for (const item of heldList) {
      let mode: 'in_hand' | 'on_ground' = 'in_hand';
      if (
        action === 'clap' ||
        action === 'arms_crossed' ||
        action === 'flex_muscles' ||
        action === 'boxing_punch' ||
        action === 'cry' ||
        action === 'dizzy'
      ) {
        mode = 'on_ground';
      } else if ((action === 'wave' || action === 'salute') && item.side === 'R') {
        mode = 'on_ground';
      } else if (action === 'martial_stance' && !MARTIAL_COMBAT_PROPS.has(item.id)) {
        mode = 'on_ground';
      }
      placeHeldAccessory(item, mode, parts.groundPropsGroup, parts.root);
    }
  } else {
    // When sitting to drink, place any left-hand item (shield/book/fan) cleanly on the floor beside left foot
    // so it never clips into the character's lap or stool!
    for (const item of leftHeldItems) {
      placeHeldAccessory(
        item,
        action === 'sit_drink' ? 'on_ground' : 'in_hand',
        parts.groundPropsGroup,
        parts.root
      );
    }
  }

  if (parts.actionCupGroup) {
    parts.actionCupGroup.visible = isDrinkAction && !hasRightHeld;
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
    // STRICT BIOMECHANICAL TEACUP DRINKING:
    // If character is holding a right-hand accessory (club, spear, cane, umbrella, lantern, wrench):
    //   Phase 0 [0.00..0.22] Reach down & set held item cleanly onto floor y=0 (cup NOT in hand yet!)
    //   Phase 1..5 [0.22..0.86] Free-hand cup lift -> sip -> level -> lower (held item rests on floor!)
    //   Phase 6 [0.86..1.00] Set cup aside & pick held item cleanly back up (seamless loop!)
    // Otherwise: standard 150-frame 5-phase drinking cycle.
    const cycleFrames = hasRightHeld ? 195 : 150;
    const normFrame = ((frame % cycleFrames) + cycleFrames) % cycleFrames;
    const rawCycleU = normFrame / cycleFrames;

    // Sitting posture for `sit_drink`: crisp ~86° thigh bend, vertical shins, hips shifted back over stool, soles on y=0
    let activeHipY = pelvisY;
    let activeHipZ = 0;
    if (action === 'sit_drink') {
      sitFactor = 1.0;
      const sit = computeWorkshopSitMetrics(resolved);
      activeHipY = sit.seatedPelvisY;
      activeHipZ = sit.hipBackZ;
      parts.hipPivot.position.y = sit.seatedPelvisY;
      parts.hipPivot.position.z = sit.hipBackZ;
      parts.legPivotL.position.y = sit.seatedPelvisY;
      parts.legPivotR.position.y = sit.seatedPelvisY;
      parts.legPivotL.position.z = sit.hipBackZ;
      parts.legPivotR.position.z = sit.hipBackZ;
      parts.legPivotL.rotation.x = -sit.sitTheta;
      parts.legPivotR.rotation.x = -sit.sitTheta;
      if (parts.kneePivotL) parts.kneePivotL.rotation.x = sit.sitTheta;
      if (parts.kneePivotR) parts.kneePivotR.rotation.x = sit.sitTheta;
    }

    // Handle Put-Down (Phase 0) & Pick-Back-Up (Phase 6) when holding a right-hand prop:
    // Guarantees ZERO frames where handR holds BOTH an equipped prop AND the teacup!
    if (hasRightHeld && (rawCycleU < 0.22 || rawCycleU >= 0.86)) {
      const isPutDown = rawCycleU < 0.22;
      const phaseU = isPutDown ? rawCycleU / 0.22 : (rawCycleU - 0.86) / 0.14;
      const onGroundNow = isPutDown ? phaseU >= 0.56 : phaseU < 0.52;

      for (const item of rightHeldItems) {
        placeHeldAccessory(
          item,
          onGroundNow ? 'on_ground' : 'in_hand',
          parts.groundPropsGroup,
          parts.root
        );
      }
      if (parts.actionCupGroup) {
        parts.actionCupGroup.visible = false;
      }

      // Smooth reach-down-to-floor & return envelope (peaks at handoff moment ~0.54)
      const reachDownEnv =
        phaseU < 0.54
          ? smoothstep(0.0, 0.54, phaseU)
          : 1 - smoothstep(0.54, 1.0, phaseU);

      const primaryDrop = rightHeldItems[0]!.groundPos;
      const torsoLeanDelta = reachDownEnv * (action === 'sit_drink' ? 0.26 : 0.34);
      const torsoYaw = -0.24 * reachDownEnv;
      const torsoRoll = -0.14 * reachDownEnv;
      parts.hipPivot.rotation.set(baseLean + torsoLeanDelta, torsoYaw, torsoRoll);
      parts.headPivot.rotation.set(0.28 * reachDownEnv, -0.22 * reachDownEnv, headTiltRad);

      const readyX = Math.max(0.22, baseArmR[0] + 0.08);
      const readyY = Math.max(0.06, torsoH * 0.26);
      const readyZ = 0.24;
      const dropLocalX = primaryDrop[0];
      const dropLocalY = Math.max(-activeHipY + 0.14, 0.18 - activeHipY);
      const dropLocalZ = primaryDrop[2] - activeHipZ;

      _dropTargetHip.set(
        THREE.MathUtils.lerp(readyX, dropLocalX, reachDownEnv),
        THREE.MathUtils.lerp(readyY, dropLocalY, reachDownEnv),
        THREE.MathUtils.lerp(readyZ, dropLocalZ, reachDownEnv)
      );

      const rawUpperLen = parts.elbowPivotR ? parts.elbowPivotR.position.length() : armLen * 0.5;
      const rawLowerLen = parts.elbowPivotR ? parts.handGroupR.position.length() : armLen * 0.5;
      const rawTotalArm = Math.max(0.08, rawUpperLen + rawLowerLen);
      _targetR.copy(_dropTargetHip).sub(parts.armPivotR.position);
      const reqDist = _targetR.length();
      const reachScale =
        reqDist > rawTotalArm * 0.92
          ? THREE.MathUtils.clamp(reqDist / (rawTotalArm * 0.92), 1.0, 2.55)
          : 1.0;
      parts.armPivotR.scale.setScalar(reachScale);
      parts.handGroupR.scale.setScalar(1 / reachScale);
      _poleR.set(0.62, -0.35, -0.58);
      applyCurvedArmIK(
        parts.armPivotR,
        parts.elbowPivotR,
        parts.handGroupR,
        _targetR,
        1,
        _poleR,
        reachScale
      );

      // Counterbalance left arm cleanly
      const upperLenL = parts.elbowPivotL ? parts.elbowPivotL.position.length() : armLen * 0.5;
      const lowerLenL = parts.elbowPivotL ? parts.handGroupL.position.length() : armLen * 0.5;
      if (action === 'sit_drink') {
        _targetL.set(0.06, -(upperLenL + lowerLenL) * 0.52, (upperLenL + lowerLenL) * 0.48);
        _poleL.set(-0.62, -0.55, -0.52);
        applyCurvedArmIK(
          parts.armPivotL,
          parts.elbowPivotL,
          parts.handGroupL,
          _targetL,
          -1,
          _poleL,
          1.0
        );
      } else {
        parts.armPivotL.rotation.set(-0.08, 0.04, -0.14 - reachDownEnv * 0.14);
        if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.24;
      }

      parts.applyFaceViseme?.(null);
      bodySpeed = 0.26;
    } else {
      // Drinking window: ALL right-hand items are guaranteed resting on floor y = 0, handR is free for cup!
      if (hasRightHeld) {
        for (const item of rightHeldItems) {
          placeHeldAccessory(item, 'on_ground', parts.groundPropsGroup, parts.root);
        }
      }
      if (parts.actionCupGroup) {
        parts.actionCupGroup.visible = true;
      }

      const u = hasRightHeld
        ? THREE.MathUtils.clamp((rawCycleU - 0.22) / 0.64, 0, 1)
        : rawCycleU;

    // Read cup local center from buildCharacter userData so math always matches geometry
    const storedCenter = parts.actionCupGroup?.userData.cupCenterLocal as
      | [number, number, number]
      | undefined;
    if (storedCenter) {
      _cupOffsetLocal.set(storedCenter[0], storedCenter[1], storedCenter[2]);
    } else {
      _cupOffsetLocal.set(-0.015, 0.048, 0.095);
    }

    const headLocalY = parts.headPivot.position.y;
    let maxTorsoRadius = 0.25;
    for (let i = 0; i <= 8; i++) {
      maxTorsoRadius = Math.max(
        maxTorsoRadius,
        sampleBodyProfileRadius(resolved.body.params.profile, i / 8)
      );
    }
    const torsoFrontZ = maxTorsoRadius * resolved.body.params.depthRatio + 0.055;

    // 1. Ready cup position in `hipPivot` local space (always cleanly in front of belly & waist)
    _readyCupHip.set(
      Math.max(0.14, baseArmR[0] * 0.56),
      Math.max(0.10, torsoH * 0.42),
      Math.max(0.36, torsoFrontZ + CUP_BODY_RADIUS + 0.06)
    );
    pushCupClearOfBodyAndHead(_readyCupHip, resolved, headLocalY, 0.036);

    // 2. Mouth sip cup position in `hipPivot` local space:
    // Cup center stays strictly outside head front (+Z), with rim (+0.059 Y) right at mouth height!
    const mouthYInHip = headLocalY - headRadiusY * 0.30;
    _mouthCupHip.set(
      0.03,
      mouthYInHip - 0.042,
      headRadiusZ + CUP_BODY_RADIUS + 0.042
    );
    pushCupClearOfBodyAndHead(_mouthCupHip, resolved, headLocalY, 0.036);

    // 3. Clearance arc control point (swings out forward + slightly right so cup never clips chest or chin)
    _arcCupHip.set(
      Math.max(_readyCupHip.x, _mouthCupHip.x) + 0.09,
      (_readyCupHip.y + _mouthCupHip.y) * 0.5 + 0.02,
      Math.max(_readyCupHip.z, _mouthCupHip.z) + 0.11
    );
    pushCupClearOfBodyAndHead(_arcCupHip, resolved, headLocalY, 0.042);

    let cupWorldTiltX = 0;
    let cupLiquidLevel = 1.0;
    let headPitch = 0;
    let headYaw = 0;
    let torsoYaw = 0;
    let torsoLeanDelta = 0;
    let activeViseme: VisemeId | null = null;
    let reachLiftBlend = 0;

    if (u < 0.14) {
      // Phase 1: Anticipate & glance down at cup
      const p = smoothstep(0.0, 0.14, u);
      const breath = Math.sin(p * Math.PI);
      _cupTargetHip.copy(_readyCupHip);
      _cupTargetHip.y -= breath * 0.02;
      headPitch = 0.15 * breath;
      headYaw = -0.07 * breath;
      torsoLeanDelta = 0.02 * breath;
      cupWorldTiltX = 0;
      cupLiquidLevel = 1.0;
      reachLiftBlend = 0.15 * breath;
    } else if (u < 0.36) {
      // Phase 2: Smooth curved upright lift toward lips (STRICTLY LEVEL — 0° tilt!)
      const p = smoothstep(0.14, 0.36, u);
      quadBezierInto(_cupTargetHip, _readyCupHip, _arcCupHip, _mouthCupHip, p);
      torsoYaw = -0.14 * p;
      torsoLeanDelta = 0.025 * Math.sin(p * Math.PI);
      headPitch = 0.07 * (1 - p);
      headYaw = -0.05 * (1 - p);
      cupWorldTiltX = 0;
      cupLiquidLevel = 1.0;
      reachLiftBlend = p;
    } else if (u < 0.62) {
      // Phase 3: Lip contact + synchronized cup tilt + head tilt back + sip mouth + liquid lowering
      const p = (u - 0.36) / 0.26;
      const tiltIn = smoothstep(0.0, 0.28, p);
      const tiltOut = 1 - smoothstep(0.76, 1.0, p);
      const sipCurve = tiltIn * tiltOut;

      _cupTargetHip.copy(_mouthCupHip);
      _cupTargetHip.y += 0.032 * sipCurve;
      // Keep cup center safely outside head while rim tips cleanly into lips!
      _cupTargetHip.z += 0.008 * sipCurve;

      torsoYaw = -0.14;
      torsoLeanDelta = -0.025 * sipCurve;
      cupWorldTiltX = -0.52 * sipCurve;
      headPitch = -0.15 * sipCurve;
      activeViseme = sipCurve > 0.25 ? 'UW' : 'MBP';
      cupLiquidLevel = 1.0 - 0.44 * smoothstep(0.14, 0.86, p);
      reachLiftBlend = 1.0;
    } else if (u < 0.74) {
      // Phase 4: Cup is ALREADY LEVEL (0°), pull slightly away & perform gentle swallow nod
      const p = smoothstep(0.62, 0.74, u);
      const swallow = Math.sin(p * Math.PI);
      _cupTargetHip.copy(_mouthCupHip);
      _cupTargetHip.z += 0.055 * p;
      _cupTargetHip.y -= 0.022 * p;

      torsoYaw = -0.14 * (1 - p * 0.25);
      headPitch = 0.095 * swallow;
      cupWorldTiltX = 0;
      activeViseme = 'MBP';
      cupLiquidLevel = 0.56;
      reachLiftBlend = 1.0 - p * 0.12;
    } else {
      // Phase 5: Smooth upright lowering along clearance arc & settle
      const p = smoothstep(0.74, 1.0, u);
      quadBezierInto(_cupTargetHip, _mouthCupHip, _arcCupHip, _readyCupHip, p);
      torsoYaw = -0.105 * (1 - p);
      torsoLeanDelta = Math.sin(p * Math.PI) * 0.015;
      cupWorldTiltX = 0;
      activeViseme = null;
      cupLiquidLevel = p > 0.92 ? THREE.MathUtils.lerp(0.56, 1.0, (p - 0.92) / 0.08) : 0.56;
      reachLiftBlend = (1 - p) * 0.88;
    }

    // Re-enforce body & head ellipsoid clearance on the interpolated trajectory point!
    pushCupClearOfBodyAndHead(_cupTargetHip, resolved, headLocalY, 0.032);

    const totalTorsoPitch = baseLean + torsoLeanDelta;
    parts.hipPivot.rotation.set(totalTorsoPitch, torsoYaw, 0);
    parts.headPivot.rotation.set(headPitch, headYaw - torsoYaw * 0.65, headTiltRad);

    // Exact hip & desired cup orientations so cup stays strictly level (0° pitch/roll) in character root space
    _eulerTmp.set(totalTorsoPitch, torsoYaw, 0, 'XYZ');
    _qHip.setFromEuler(_eulerTmp);
    _qHipInv.copy(_qHip).invert();

    _eulerTmp.set(cupWorldTiltX, 0, 0, 'XYZ');
    _qDesiredCupRoot.setFromEuler(_eulerTmp);

    // Convert desired cup center in hip space -> exact handGroupR origin in hip space
    _cupOffsetInHip
      .copy(_cupOffsetLocal)
      .applyQuaternion(_qDesiredCupRoot)
      .applyQuaternion(_qHipInv);
    _handTargetHip.copy(_cupTargetHip).sub(_cupOffsetInHip);

    // Anatomical shoulder protraction within torso silhouette so arm emerges naturally forward
    const maxProtractZ = Math.min(0.22, torsoFrontZ * 0.46);
    const shoulderProtractZ = maxProtractZ * (0.35 + 0.65 * reachLiftBlend);
    parts.armPivotR.position.set(baseArmR[0], baseArmR[1], baseArmR[2] + shoulderProtractZ);

    // Compute exact shoulder-relative target & shear-free cartoon reach adaptation for extreme chibi proportions
    const rawUpperLen = parts.elbowPivotR ? parts.elbowPivotR.position.length() : armLen * 0.5;
    const rawLowerLen = parts.elbowPivotR ? parts.handGroupR.position.length() : armLen * 0.5;
    const rawTotalArm = Math.max(0.08, rawUpperLen + rawLowerLen);

    _targetR.copy(_handTargetHip).sub(parts.armPivotR.position);
    const requiredDist = _targetR.length();
    // Uniform scale on armPivotR + exact inverse uniform scale on handGroupR:
    // zero shear, rigid rotations, exact original cup/hand size, and guaranteed reach for short-armed chibi!
    const reachScale =
      requiredDist > rawTotalArm * 0.92
        ? THREE.MathUtils.clamp(requiredDist / (rawTotalArm * 0.92), 1.0, 2.65)
        : 1.0;

    parts.armPivotR.scale.setScalar(reachScale);
    parts.handGroupR.scale.setScalar(1 / reachScale);

    // Solve exact curved-arm 2-bone IK for right arm
    _poleR.set(0.66, -0.52, -0.52);
    applyCurvedArmIK(
      parts.armPivotR,
      parts.elbowPivotR,
      parts.handGroupR,
      _targetR,
      1,
      _poleR,
      reachScale
    );

    // Exact world-frame wrist orientation: Q_hand = (Q_hip * Q_arm * Q_elbow)^-1 * Q_desiredCupRoot
    _qParentHand.copy(_qHip).multiply(parts.armPivotR.quaternion);
    if (parts.elbowPivotR) {
      _qParentHand.multiply(parts.elbowPivotR.quaternion);
    }
    _qHandFinal.copy(_qParentHand).invert().multiply(_qDesiredCupRoot);
    parts.handGroupR.quaternion.copy(_qHandFinal);

    // Subtle counterbalance left arm (resting naturally on lap when sitting, relaxed waist poise when standing)
    const upperLenL = parts.elbowPivotL ? parts.elbowPivotL.position.length() : armLen * 0.5;
    const lowerLenL = parts.elbowPivotL ? parts.handGroupL.position.length() : armLen * 0.5;
    if (action === 'sit_drink') {
      _targetL.set(0.06, -(upperLenL + lowerLenL) * 0.52, (upperLenL + lowerLenL) * 0.48);
      _poleL.set(-0.62, -0.55, -0.52);
      applyCurvedArmIK(
        parts.armPivotL,
        parts.elbowPivotL,
        parts.handGroupL,
        _targetL,
        -1,
        _poleL,
        1.0
      );
    } else {
      parts.armPivotL.rotation.set(-0.10, 0.04, -0.09);
      if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.28;
    }

    // Update animated tea liquid surface inside the cup
    if (parts.actionCupGroup) {
      const liquidObj = parts.actionCupGroup.getObjectByName('tea_liquid');
      if (liquidObj) {
        const baseY = typeof liquidObj.userData.baseY === 'number' ? liquidObj.userData.baseY : 0.044;
        const fullY = typeof liquidObj.userData.fullY === 'number' ? liquidObj.userData.fullY : 0.098;
        liquidObj.position.y = THREE.MathUtils.lerp(baseY, fullY, cupLiquidLevel);
        liquidObj.visible = cupLiquidLevel > 0.05;
      }
    }

    parts.applyFaceViseme?.(activeViseme);
    bodySpeed = 0.22;
    }
  } else if (action === 'cry') {
    // Expressive sobbing heave + alternating hands wiping tears + shoulder shiver
    const sob = Math.abs(Math.sin(t * 7.2));
    const wipe = Math.sin(t * 3.8);
    const shiver = Math.sin(t * 24) * 0.012;
    parts.hipPivot.position.y = pelvisY - 0.03 + sob * 0.018;
    parts.hipPivot.rotation.set(baseLean + 0.16 + sob * 0.06, 0, Math.sin(t * 3.6) * 0.04 + shiver);
    parts.headPivot.rotation.set(0.24 + sob * 0.09, Math.sin(t * 4.2) * 0.12, headTiltRad + Math.sin(t * 3.6) * 0.08);

    // Hands raised near face wiping eyes alternately
    parts.armPivotL.rotation.set(-1.25 - Math.max(0, wipe) * 0.16, 0, 0.42);
    parts.armPivotR.rotation.set(-1.25 - Math.max(0, -wipe) * 0.16, 0, -0.42);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -1.32 - Math.max(0, wipe) * 0.18;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.32 - Math.max(0, -wipe) * 0.18;
    bodySpeed = 0.25;
  } else if (action === 'dizzy') {
    // Wobbling circular torso sway, drooping dizzy head orbit & flailing balance arms
    const swayX = Math.sin(t * 2.8);
    const swayZ = Math.cos(t * 2.8);
    const wobble = Math.sin(t * 6.2);
    parts.hipPivot.position.y = pelvisY - 0.025 + Math.abs(swayX) * 0.014;
    parts.hipPivot.rotation.set(baseLean + swayZ * 0.14, wobble * 0.10, swayX * 0.17);
    parts.headPivot.rotation.set(
      0.06 + Math.cos(t * 3.6) * 0.16,
      Math.sin(t * 3.6) * 0.24,
      headTiltRad + Math.sin(t * 2.8) * 0.26
    );

    parts.armPivotL.rotation.set(-0.22 + swayZ * 0.28, 0, -0.45 - swayX * 0.24);
    parts.armPivotR.rotation.set(-0.22 - swayZ * 0.28, 0, 0.45 - swayX * 0.24);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.36 - Math.abs(swayX) * 0.22;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -0.36 - Math.abs(swayZ) * 0.22;
    bodySpeed = 0.4;
  } else if (action === 'flex_muscles') {
    const pump = Math.sin(t * 4.5) * 0.5 + 0.5;
    parts.hipPivot.rotation.set(baseLean - 0.08 - pump * 0.04, Math.sin(t * 1.8) * 0.14, 0);
    parts.headPivot.rotation.set(-0.04, -Math.sin(t * 1.8) * 0.08, headTiltRad);
    parts.armPivotL.rotation.set(-0.22, 0, -1.28 - pump * 0.14);
    parts.armPivotR.rotation.set(-0.22, 0, 1.28 + pump * 0.14);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -1.68 - pump * 0.16;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.68 - pump * 0.16;
    parts.legPivotL.rotation.z = -0.08;
    parts.legPivotR.rotation.z = 0.08;
    bodySpeed = 0.35;
  } else if (action === 'boxing_punch') {
    const cycle = t * 5.4;
    const jabL = Math.max(0, Math.sin(cycle));
    const crossR = Math.max(0, -Math.sin(cycle));
    parts.hipPivot.rotation.set(baseLean + 0.10, (jabL - crossR) * 0.34, 0);
    parts.headPivot.rotation.set(0.06, -(jabL - crossR) * 0.22, headTiltRad);
    parts.armPivotL.rotation.set(-1.02 - jabL * 0.55, 0, -0.22);
    parts.armPivotR.rotation.set(-1.02 - crossR * 0.58, 0, 0.22);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -1.42 + jabL * 1.22;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.42 + crossR * 1.24;
    parts.legPivotL.rotation.x = -0.18;
    parts.legPivotR.rotation.x = 0.18;
    if (parts.kneePivotL) parts.kneePivotL.rotation.x = 0.24;
    if (parts.kneePivotR) parts.kneePivotR.rotation.x = 0.24;
    bodySpeed = 0.72;
  } else if (action === 'martial_stance') {
    const breath = Math.sin(t * 2.8);
    parts.hipPivot.position.y = pelvisY - 0.09;
    parts.hipPivot.rotation.set(baseLean + 0.06, -0.32, 0);
    parts.headPivot.rotation.set(0.02, 0.28, headTiltRad);
    parts.armPivotL.rotation.set(-1.18 + breath * 0.08, 0, -0.28);
    parts.armPivotR.rotation.set(-0.48, 0, 0.34);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.68;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.38;
    parts.legPivotL.rotation.set(-0.28, 0, -0.18);
    parts.legPivotR.rotation.set(0.24, 0, 0.18);
    if (parts.kneePivotL) parts.kneePivotL.rotation.x = 0.42;
    if (parts.kneePivotR) parts.kneePivotR.rotation.x = 0.38;
    bodySpeed = 0.22;
  } else if (action === 'arms_crossed') {
    const breath = Math.sin(t * 2.0);
    parts.hipPivot.rotation.set(baseLean - 0.04 + breath * 0.015, 0.10, 0);
    parts.headPivot.rotation.set(Math.sin(t * 1.3) * 0.03, -0.08, headTiltRad);
    parts.armPivotL.rotation.set(-0.78, 0.36, 0.18);
    parts.armPivotR.rotation.set(-0.82, -0.36, -0.18);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -1.48;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.48;
    bodySpeed = 0.12;
  } else if (action === 'salute') {
    const breath = Math.sin(t * 2.0);
    parts.hipPivot.rotation.set(baseLean - 0.02 + breath * 0.01, 0, 0);
    parts.headPivot.rotation.set(-0.03, 0, headTiltRad);
    parts.armPivotR.rotation.set(-1.68, 0, 0.44);
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.56;
    parts.armPivotL.rotation.set(0.04, 0, -0.12);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -0.14;
    bodySpeed = 0.10;
  } else if (action === 'clap') {
    const clapWave = Math.sin(t * 9.0) * 0.5 + 0.5;
    parts.hipPivot.rotation.set(baseLean + 0.03, 0, Math.sin(t * 4.5) * 0.03);
    parts.headPivot.rotation.set(Math.sin(t * 4.5) * 0.05, 0, headTiltRad);
    parts.armPivotL.rotation.set(-0.92, 0.24 - clapWave * 0.20, -0.14 + clapWave * 0.24);
    parts.armPivotR.rotation.set(-0.92, -0.24 + clapWave * 0.20, 0.14 - clapWave * 0.24);
    if (parts.elbowPivotL) parts.elbowPivotL.rotation.x = -1.16;
    if (parts.elbowPivotR) parts.elbowPivotR.rotation.x = -1.16;
    bodySpeed = 0.32;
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
  _footLBox.setFromObject(parts.footGroupL);
  _footRBox.setFromObject(parts.footGroupR);
  const minL = _footLBox.isEmpty() ? 0 : _footLBox.min.y;
  const minR = _footRBox.isEmpty() ? 0 : _footRBox.min.y;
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
