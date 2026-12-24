/**
 * 2.5D Puppet Contracts (§5.2)
 * Pure TypeScript types — MUST NOT import React.
 */

import { EXPRESSION_IDS } from '../../studio-core/src/registry/enums';
import { VISEME_IDS } from '../../studio-core/src/character/spec/CharacterSpec';

export type ExpressionId = (typeof EXPRESSION_IDS)[number];
export type VisemeId = (typeof VISEME_IDS)[number];

export type View = 'front' | 'three_quarter' | 'side' | 'back';

/** 2D point in metres, origin at foot centre, +y up. */
export interface Pt {
  x: number;
  y: number;
}

/** 3D vector in metres, world axes (+x right, +y up, +z forward). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const PUPPET_JOINT_NAMES = [
  'hip',
  'chest',
  'neck',
  'head',
  'shoulderL',
  'elbowL',
  'handL',
  'shoulderR',
  'elbowR',
  'handR',
  'hipL',
  'kneeL',
  'footL',
  'hipR',
  'kneeR',
  'footR',
] as const;

export type JointName = (typeof PUPPET_JOINT_NAMES)[number];

export interface PuppetSpec {
  id: string;
  heightScale: number;
  headShape: string;
  bodyType: string;
  eyes: string;
  brows: string;
  headwear: string;
  outfit: string;
  footwear: string;
  hands: string;
  accessories: string[];
  catFeatures: { ears: 'none' | 'in_headwear'; whiskers: boolean };
  palette: { skin: string; main: string; secondary: string; accent: string };
}

export interface LimbBend {
  armL: number;
  armR: number;
  legL: number;
  legR: number;
}

export interface Pose2D {
  joints: Record<JointName, Pt>;
  /** 0 = soft noodle, 1 = crisp joint (§5.3a) */
  bend: LimbBend;
  /** radians */
  headTilt: number;
  /** 1 = none */
  squash: number;
  handShapeL: string;
  handShapeR: string;
  /** Drawn on the front plane so 3D props can sit between torso and hand */
  frontHand: 'L' | 'R' | null;
  /** metres; jumps move the plane, not the drawing */
  rootLift: number;
}

export interface FaceState {
  expression: ExpressionId;
  viseme: VisemeId;
  /** 0 = open, 1 = closed */
  blink: number;
  /** -1..1 horizontal eye gaze */
  lookX: number;
  /** -1..1 vertical eye gaze */
  lookY: number;
}

/** Semantic anchors in metres, world axes */
export interface Anchors {
  headTop: Vec3;
  eye: Vec3;
  mouth: Vec3;
  chest: Vec3;
  handR: Vec3;
  handL: Vec3;
  footCenter: Vec3;
}

export type PuppetLayer = 'body' | 'frontHand';

/**
 * Minimal Canvas2D context interface satisfied by both browser
 * `CanvasRenderingContext2D` and `@napi-rs/canvas` `SKRSContext2D`.
 */
export interface PuppetCanvasContext {
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void;
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean
  ): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean
  ): void;
  rect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'bevel' | 'round' | 'miter';
  globalAlpha: number;
}

export type PuppetDrawFn = (
  ctx: PuppetCanvasContext,
  spec: PuppetSpec,
  pose: Pose2D,
  face: FaceState,
  view: View,
  layer: PuppetLayer
) => void;
