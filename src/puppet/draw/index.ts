/**
 * Pure 2D Puppet Renderer Entry (P1-3)
 * Orchestrates draw order across the 2 plane layers ('body' and 'frontHand' per §5.3a),
 * creates rest poses in metres, and computes semantic 3D Anchors for camera & props.
 * MUST NOT import React or use non-deterministic APIs.
 */

import { ACTION_BEND_DEFAULTS, getScaledBodyMetrics, PUPPET_TOKENS } from '../tokens';
import type {
  Anchors,
  FaceState,
  Pose2D,
  PuppetCanvasContext,
  PuppetLayer,
  PuppetSpec,
  View,
} from '../types';
import { drawBodyBase } from './body';
import { drawFace } from './face';
import { drawHead } from './head';
import { drawHeadwear } from './headwear';
import { drawArm, drawLegs } from './limbs';
import { drawOutfit } from './outfit';

export const DEFAULT_FACE_STATE: FaceState = {
  expression: 'neutral',
  viseme: 'rest',
  blink: 0,
  lookX: 0,
  lookY: 0,
};

/**
 * Builds a grounded rest pose in metres (origin at foot centre, +y up)
 * tailored to the puppet's bodyType, heightScale, and view.
 */
export function createRestPose(spec: PuppetSpec, view: View = 'front'): Pose2D {
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const footY = 0;
  const hipY = m.legLengthM;
  const chestY = hipY + m.torsoHeightM * 0.62;
  const neckY = hipY + m.torsoHeightM;
  const headY = neckY + m.headRadiusYM * 0.92;

  const isSide = view === 'side';
  const is3Q = view === 'three_quarter';
  const hipDx = isSide ? m.hipSpacingM * 0.28 : is3Q ? m.hipSpacingM * 0.78 : m.hipSpacingM;
  const shoulderHalfW =
    m.torsoWidthM * 0.5 * (isSide ? 0.32 : is3Q ? 0.84 : 1.0) - m.shoulderInsetM * 0.5;
  const leanX = Math.sin(m.torsoLeanRad) * (isSide ? 1 : is3Q ? 0.6 : 0) * m.torsoHeightM;

  const kneeY = hipY * 0.5;
  const shoulderY = neckY - m.torsoHeightM * 0.14;
  const armLen = m.upperArmM + m.lowerArmM;

  // Gentle natural outward arm curve in rest pose
  const armOutL = isSide ? -0.05 : is3Q ? -0.11 : -0.14;
  const armOutR = isSide ? 0.08 : is3Q ? 0.12 : 0.14;
  const elbowDrop = m.upperArmM * 0.92;
  const handDrop = armLen * 0.94;

  const bendDefaults = ACTION_BEND_DEFAULTS.idle;

  return {
    joints: {
      hip: { x: 0, y: hipY },
      chest: { x: leanX * 0.55, y: chestY },
      neck: { x: leanX, y: neckY },
      head: { x: leanX * 1.15, y: headY },
      shoulderL: { x: leanX - shoulderHalfW, y: shoulderY },
      elbowL: { x: leanX - shoulderHalfW + armOutL * 0.65, y: shoulderY - elbowDrop },
      handL: { x: leanX - shoulderHalfW + armOutL, y: Math.max(0.18, shoulderY - handDrop) },
      shoulderR: { x: leanX + shoulderHalfW, y: shoulderY },
      elbowR: { x: leanX + shoulderHalfW + armOutR * 0.65, y: shoulderY - elbowDrop },
      handR: { x: leanX + shoulderHalfW + armOutR, y: Math.max(0.18, shoulderY - handDrop) },
      hipL: { x: -hipDx, y: hipY },
      kneeL: { x: -hipDx + (isSide ? 0.02 : -0.01), y: kneeY },
      footL: { x: -hipDx + (isSide ? -0.04 : -0.015), y: footY },
      hipR: { x: hipDx, y: hipY },
      kneeR: { x: hipDx + (isSide ? 0.04 : 0.01), y: kneeY },
      footR: { x: hipDx + (isSide ? 0.05 : 0.015), y: footY },
    },
    bend: {
      armL: bendDefaults.arms,
      armR: bendDefaults.arms,
      legL: bendDefaults.legs,
      legR: bendDefaults.legs,
    },
    headTilt: 0,
    squash: 1,
    handShapeL: spec.hands || 'mitten',
    handShapeR: spec.hands || 'mitten',
    frontHand: null,
    rootLift: 0,
  };
}

/**
 * Computes semantic 3D Anchors in local puppet metres (origin at foot centre, +y up).
 */
export function computeAnchors(spec: PuppetSpec, pose: Pose2D): Anchors {
  const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
  const lift = pose.rootLift;
  const headwearExtra =
    spec.headwear === 'non_la' || spec.headwear === 'mu_noi'
      ? m.headRadiusYM * 0.55
      : spec.headwear === 'wool_cap_cat' || spec.headwear === 'khan_dong'
        ? m.headRadiusYM * 0.35
        : m.headRadiusYM * 0.12;

  return {
    headTop: {
      x: pose.joints.head.x,
      y: pose.joints.head.y + m.headRadiusYM + headwearExtra + lift,
      z: 0,
    },
    eye: {
      x: pose.joints.head.x,
      y: pose.joints.head.y + m.headRadiusYM * 0.06 + lift,
      z: 0.02,
    },
    mouth: {
      x: pose.joints.head.x,
      y: pose.joints.head.y - m.headRadiusYM * 0.36 + lift,
      z: 0.02,
    },
    chest: {
      x: pose.joints.chest.x,
      y: pose.joints.chest.y + lift,
      z: 0,
    },
    handR: {
      x: pose.joints.handR.x,
      y: pose.joints.handR.y + lift,
      z: 0.02,
    },
    handL: {
      x: pose.joints.handL.x,
      y: pose.joints.handL.y + lift,
      z: 0.02,
    },
    footCenter: {
      x: (pose.joints.footL.x + pose.joints.footR.x) * 0.5,
      y: Math.min(pose.joints.footL.y, pose.joints.footR.y) + lift,
      z: 0,
    },
  };
}

/**
 * Pure Canvas2D puppet draw function (§5.2 & §5.3a).
 * Clears the 1024x1536 canvas first so every call is stateless and deterministic.
 * When pose.frontHand is 'L' or 'R', that ENTIRE arm (shoulder->elbow->hand + hand)
 * is drawn ONLY on the 'frontHand' layer so 3D props sit cleanly between torso and hand.
 */
export function draw(
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  face: FaceState,
  view: View,
  layer: PuppetLayer,
  secondary?: { readonly scarfSwayPx: number; readonly scarfTiltRad: number; readonly headwearBobPx: number }
): void {
  ctx.clearRect(0, 0, PUPPET_TOKENS.canvasWidth, PUPPET_TOKENS.canvasHeight);

  if (layer === 'frontHand') {
    if (pose.frontHand === 'L' || pose.frontHand === 'R') {
      drawArm(ctx, spec, pose, pose.frontHand);
    }
    return;
  }

  // layer === 'body'
  const isFrontL = pose.frontHand === 'L';
  const isFrontR = pose.frontHand === 'R';
  const isSideOr3Q = view === 'side' || view === 'three_quarter';
  const isBack = view === 'back';

  // 1. Back arm (behind torso in 3/4 and side views; both arms behind torso in back view)
  if (isBack) {
    if (!isFrontL) drawArm(ctx, spec, pose, 'L');
    if (!isFrontR) drawArm(ctx, spec, pose, 'R');
  } else if (isSideOr3Q) {
    if (!isFrontL) drawArm(ctx, spec, pose, 'L');
  }

  // 2. Legs + grounded footwear
  drawLegs(ctx, spec, pose, view);

  // 3. Capsule torso base + outfit details
  const torsoBox = drawBodyBase(ctx, spec, pose, view);
  drawOutfit(ctx, spec, pose, view, torsoBox, secondary);

  // 4. Head + face + headwear (headwear receives subtle closed-form bob)
  const headMetrics = drawHead(ctx, spec, pose, view);
  drawFace(ctx, spec, face, view, headMetrics);
  const bobbedHeadMetrics = secondary?.headwearBobPx
    ? { ...headMetrics, cy: headMetrics.cy - secondary.headwearBobPx }
    : headMetrics;
  drawHeadwear(ctx, spec, view, bobbedHeadMetrics);

  // 5. Foreground body-plane arms (unless routed to frontHand plane)
  if (!isBack) {
    if (!isSideOr3Q && !isFrontL) {
      drawArm(ctx, spec, pose, 'L');
    }
    if (!isFrontR) {
      drawArm(ctx, spec, pose, 'R');
    }
  }
}

export const drawPuppet = draw;
