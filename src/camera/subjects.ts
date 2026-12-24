/**
 * K2 — SUBJECT ANCHOR RESOLVER & REAL-METER ACTOR3D MANNEQUIN BUILDER
 * Resolves exact 3D anchors (`face`, `eyeL`, `eyeR`, `nose`, `crown`, `chin`, `waist`, `feet`, `shoulders`)
 * for characters placed at any StageMark, props (`prop:<id>`), or marks (`mark:<id>`).
 * Uses real `Actor3DRig` scaled via `actorNativeUnitsToMetersScale()` so 1 CH = 1.70 m.
 */

import * as THREE from 'three';
import { Actor3DRig } from '../../studio-core/src/engine/Actor3D';
import { getCharacterSpecById } from '../../studio-core/src/content/characters/presets';
import {
  CH_METERS,
  actorNativeUnitsToMetersScale,
  forwardFromYawDeg,
  headUnitToMeters,
  type Vec3,
} from '../../studio-core/src/world/coords';
import { CAMERA_TOKENS } from '../../studio-core/src/tokens/camera.tokens';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import { getStageMark } from '../scene/marks';

export interface SubjectPlacement {
  readonly id: string;
  readonly mark: string;
  readonly yaw?: number;
  readonly heightScale?: number;
  readonly characterId?: string;
}

export interface SubjectAnchors {
  readonly id: string;
  readonly markId: string;
  readonly pos: Vec3;
  readonly yawDeg: number;
  readonly heightScale: number;
  readonly heightM: number;
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly feet: Vec3;
  readonly waist: Vec3;
  readonly chest: Vec3;
  readonly chin: Vec3;
  readonly face: Vec3;
  readonly nose: Vec3;
  readonly eyeL: Vec3;
  readonly eyeR: Vec3;
  readonly crown: Vec3;
  readonly shoulderL: Vec3;
  readonly shoulderR: Vec3;
  readonly headRadiusM: number;
}

export function resolveSubjectAnchors(
  spec: SceneSpecV3,
  placement: SubjectPlacement
): SubjectAnchors {
  const mark = getStageMark(spec, placement.mark);
  const yawDeg = placement.yaw ?? mark.yaw;
  const heightScale = placement.heightScale ?? 1.0;
  const heightM = CH_METERS * heightScale;
  const forward = forwardFromYawDeg(yawDeg);
  // Character right vector in XZ plane: forward × +Y = (cosψ, 0, -sinψ) -> actually +Y × forward = (cosψ, 0, -sinψ)
  const right: Vec3 = [forward[2], 0, -forward[0]];
  const px = mark.pos[0];
  const pz = mark.pos[1];

  const headDiameter = headUnitToMeters(1.0, heightScale);
  const headRadiusM = headDiameter * 0.5;
  const eyeY = heightM * CAMERA_TOKENS.eyeHeightFracOfCH;
  const chinY = heightM * CAMERA_TOKENS.chinHeightFracOfCH;
  const waistY = heightM * CAMERA_TOKENS.waistHeightFracOfCH;
  const chestY = heightM * 0.68;
  const shoulderHalf = headUnitToMeters(CAMERA_TOKENS.subjectShoulderWidthH * 0.5, heightScale);
  const eyeHalf = headRadiusM * 0.34;
  const faceFwdOff = headRadiusM * 0.65;

  const at = (y: number, fwd = 0, rgt = 0): Vec3 => [
    px + forward[0] * fwd + right[0] * rgt,
    y,
    pz + forward[2] * fwd + right[2] * rgt,
  ];

  return {
    id: placement.id,
    markId: mark.id,
    pos: [px, 0, pz],
    yawDeg,
    heightScale,
    heightM,
    forward,
    right,
    feet: [px, 0, pz],
    waist: at(waistY),
    chest: at(chestY),
    chin: at(chinY, faceFwdOff * 0.7),
    face: at(eyeY, faceFwdOff * 0.45),
    nose: at(eyeY - headRadiusM * 0.12, faceFwdOff),
    eyeL: at(eyeY, faceFwdOff * 0.85, -eyeHalf),
    eyeR: at(eyeY, faceFwdOff * 0.85, eyeHalf),
    crown: at(heightM),
    shoulderL: at(heightM * 0.72, 0, -shoulderHalf),
    shoulderR: at(heightM * 0.72, 0, shoulderHalf),
    headRadiusM,
  };
}

/**
 * Builds camera SubjectAnchors directly from a 2.5D Puppet's real semantic Anchors (P4-4).
 * Keeps framing, headroom, eye-line, and focus calculations locked to the actual drawn puppet.
 */
export function resolveSubjectAnchorsFromPuppet(
  spec: SceneSpecV3,
  placement: SubjectPlacement,
  puppetAnchors: {
    readonly headTop: { readonly x: number; readonly y: number; readonly z: number };
    readonly eye: { readonly x: number; readonly y: number; readonly z: number };
    readonly mouth: { readonly x: number; readonly y: number; readonly z: number };
    readonly chest: { readonly x: number; readonly y: number; readonly z: number };
    readonly footCenter: { readonly x: number; readonly y: number; readonly z: number };
  }
): SubjectAnchors {
  const base = resolveSubjectAnchors(spec, placement);
  const heightM = Math.max(0.8, puppetAnchors.headTop.y - puppetAnchors.footCenter.y);
  const headRadiusM = Math.max(0.14, (puppetAnchors.headTop.y - puppetAnchors.eye.y) * 0.9);
  const eyeHalf = headRadiusM * 0.34;
  const r = base.right;

  return {
    ...base,
    pos: [puppetAnchors.footCenter.x, puppetAnchors.footCenter.y, puppetAnchors.footCenter.z],
    heightM,
    headRadiusM,
    feet: [puppetAnchors.footCenter.x, puppetAnchors.footCenter.y, puppetAnchors.footCenter.z],
    waist: [
      puppetAnchors.footCenter.x,
      puppetAnchors.footCenter.y + heightM * 0.45,
      puppetAnchors.footCenter.z,
    ],
    chest: [puppetAnchors.chest.x, puppetAnchors.chest.y, puppetAnchors.chest.z],
    chin: [puppetAnchors.mouth.x, puppetAnchors.mouth.y - headRadiusM * 0.25, puppetAnchors.mouth.z],
    face: [puppetAnchors.eye.x, puppetAnchors.eye.y, puppetAnchors.eye.z],
    nose: [
      puppetAnchors.eye.x,
      (puppetAnchors.eye.y + puppetAnchors.mouth.y) * 0.5,
      puppetAnchors.eye.z,
    ],
    eyeL: [
      puppetAnchors.eye.x - r[0] * eyeHalf,
      puppetAnchors.eye.y,
      puppetAnchors.eye.z - r[2] * eyeHalf,
    ],
    eyeR: [
      puppetAnchors.eye.x + r[0] * eyeHalf,
      puppetAnchors.eye.y,
      puppetAnchors.eye.z + r[2] * eyeHalf,
    ],
    crown: [puppetAnchors.headTop.x, puppetAnchors.headTop.y, puppetAnchors.headTop.z],
  };
}

/**
 * Resolves a focus string such as `ongGiao.face`, `ongGiao.chest`, `prop:desk_wood`, or `mark:center`.
 */
export function resolveFocusPoint(
  spec: SceneSpecV3,
  focus: string,
  subjects: ReadonlyMap<string, SubjectAnchors>
): { point: Vec3; subject?: SubjectAnchors } {
  if (focus.startsWith('prop:')) {
    const propId = focus.slice(5);
    const prop = spec.props.find((p) => p.id === propId);
    if (!prop) {
      throw new Error(`[CameraFocus] Unknown prop "${propId}" in scene "${spec.id}"`);
    }
    return {
      point: [prop.posM[0], prop.posM[1] + prop.dimsM[1] * 0.55, prop.posM[2]],
    };
  }

  if (focus.startsWith('mark:')) {
    const markId = focus.slice(5);
    const mark = getStageMark(spec, markId);
    return {
      point: [mark.pos[0], CH_METERS * 0.72, mark.pos[1]],
    };
  }

  const [subjId, part = 'face'] = focus.split('.');
  const subj = subjects.get(subjId ?? '');
  if (!subj) {
    throw new Error(
      `[CameraFocus] Unknown focus subject "${focus}". Registered subjects: ${Array.from(subjects.keys()).join(', ')}`
    );
  }

  switch (part) {
    case 'face':
    case 'eyes':
      return { point: subj.face, subject: subj };
    case 'nose':
      return { point: subj.nose, subject: subj };
    case 'crown':
      return { point: subj.crown, subject: subj };
    case 'chin':
      return { point: subj.chin, subject: subj };
    case 'chest':
      return { point: subj.chest, subject: subj };
    case 'waist':
      return { point: subj.waist, subject: subj };
    case 'feet':
      return { point: subj.feet, subject: subj };
    default:
      throw new Error(`[CameraFocus] Unknown subject anchor part "${part}" in "${focus}"`);
  }
}

/**
 * Builds a real `Actor3DRig` mannequin accurately scaled to 1 CH = 1.70 m at the specified StageMark!
 */
export function createScaledActorMannequin(
  spec: SceneSpecV3,
  placement: SubjectPlacement
): { group: THREE.Group; rig: Actor3DRig; anchors: SubjectAnchors } {
  const anchors = resolveSubjectAnchors(spec, placement);
  const charId = placement.characterId ?? 'host_meocam';
  const charSpec = getCharacterSpecById(charId);

  const rig = new Actor3DRig({
    characterId: charId,
    outfitId: charSpec.id,
    variant: charSpec.body.type,
    isHost: charSpec.archetype === 'cat_host',
    spec: charSpec,
  });

  const s = actorNativeUnitsToMetersScale(anchors.heightScale);
  const group = new THREE.Group();
  group.name = `mannequin_${placement.id}`;
  group.position.set(anchors.pos[0], 0, anchors.pos[2]);
  group.rotation.y = (anchors.yawDeg * Math.PI) / 180;

  rig.root.scale.setScalar(s);
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.isSubject = true;
      obj.userData.subjectId = placement.id;
    }
  });
  group.add(rig.root);

  return { group, rig, anchors };
}
