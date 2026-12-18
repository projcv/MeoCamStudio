/**
 * K2 — SUBJECT & ANCHOR RESOLVER (Character / Prop / StageMark)
 * Bridges character module (`resolveSpec().anchors` in H units) to real-meter world coordinates
 * grounded at a SceneV3 stage mark (or prop anchor).
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import { getStageMarkStrict } from '../scene/marks';
import { dressSceneV3 } from '../scene/dress/dress';
import { WORLD_UNITS, hToMeters } from '../world/coords';
import { CAMERA_TOKENS } from './camera.tokens';
import { resolveSpec } from '../character/resolve/resolveSpec';
import type { CharacterWorkshopSpec } from '../character/spec/CharacterSpec';
import { DEFAULT_CHARACTER_SPEC } from '../character/spec/defaults';
import { CHARACTER_ARCHETYPES } from '../character/spec/archetypes';

export interface SubjectAnchorWorld {
  readonly id: string;
  readonly kind: 'character' | 'prop' | 'mark';
  readonly markId?: string;
  readonly basePos: THREE.Vector3; // grounded y = 0 (or prop bottom)
  readonly facingYawDeg: number;
  readonly forwardDir: THREE.Vector3;
  readonly rightDir: THREE.Vector3;
  readonly totalHeightM: number;
  readonly widthM: number;
  readonly depthM: number;
  readonly eyePos: THREE.Vector3; // head.faceFront / eyes
  readonly crownPos: THREE.Vector3; // head.crown
  readonly chinPos: THREE.Vector3;
  readonly waistPos: THREE.Vector3; // body.waist
  readonly footPos: THREE.Vector3;
  readonly faceRayPoints: readonly THREE.Vector3[]; // 5 points (center, left, right, brow, chin) for K-G5
}

export interface ShotSubjectInput {
  readonly id: string;
  readonly mark?: string;
  readonly role?: 'lead' | 'partner' | 'bg';
  readonly facing?: number | 'to_partner' | 'to_camera' | 'to_window';
  readonly posture?: 'stand' | 'sit';
  readonly archetypeId?: string;
  readonly characterSpec?: CharacterWorkshopSpec;
}

/**
 * Resolves a character's vertical metrics in meters directly from character module's `resolveSpec().derived`!
 */
export function resolveCharacterMetricProfile(
  characterSpec?: CharacterWorkshopSpec,
  archetypeId?: string,
  posture: 'stand' | 'sit' = 'stand'
): {
  totalHeightM: number;
  eyeYM: number;
  crownYM: number;
  chinYM: number;
  waistYM: number;
  shoulderWidthM: number;
  headRadiusM: number;
} {
  let specToResolve = characterSpec ?? DEFAULT_CHARACTER_SPEC;
  if (!characterSpec && archetypeId) {
    const found = CHARACTER_ARCHETYPES.find((a) => a.id === archetypeId || a.archetype === archetypeId);
    if (found) specToResolve = found;
  }

  const resolved = resolveSpec(specToResolve);
  const { derived, body } = resolved;

  const rawCrownM = hToMeters(derived.totalHeightH);
  const rawHeadCenterM = hToMeters(derived.headCenterY);
  const rawWaistM = hToMeters(derived.pelvisY + derived.torsoH * 0.42);
  const headRadiusM = hToMeters(derived.headRadiusY);
  const sitDropM = posture === 'sit' ? 0.32 : 0;

  const totalHeightM = Math.max(0.85, rawCrownM - sitDropM);
  const crownYM = totalHeightM;
  // Blend stylized headCenter with cinematic eyeHeightFrac (0.87) so crown-to-eye is ~13% of CH (~0.21m)
  const eyeYM = Math.max(0.55, totalHeightM * CAMERA_TOKENS.eyeHeightFrac);
  const chinYM = Math.max(0.45, totalHeightM * CAMERA_TOKENS.headBottomFrac);
  const waistYM = Math.max(0.35, rawWaistM - sitDropM);
  const maxProfileR = body.params.profile.reduce((acc, p) => Math.max(acc, p[1] * 2), 0.72);
  const shoulderWidthM = Math.max(
    hToMeters(CAMERA_TOKENS.subjectShoulderWidthH),
    hToMeters(maxProfileR)
  );

  return {
    totalHeightM,
    eyeYM,
    crownYM,
    chinYM,
    waistYM,
    shoulderWidthM,
    headRadiusM,
  };
}

/**
 * Resolves all subjects in a ShotSpec to exact world-space meter anchors.
 * Supports:
 * - character on a strict stage mark (`mark` field)
 * - `prop:<id>` target (reads real prop position & size from SceneSpecV3 / dressed layout)
 * - `mark:<id>` target (empty mark location)
 */
export function resolveShotSubjects(
  spec: SceneSpecV3,
  subjects: readonly ShotSubjectInput[],
  seed?: number
): Map<string, SubjectAnchorWorld> {
  const result = new Map<string, SubjectAnchorWorld>();
  const dressed = dressSceneV3(spec, seed ?? spec.seedRules.defaultSeed);

  // First pass: resolve base positions
  const rawEntries: {
    input: ShotSubjectInput;
    basePos: THREE.Vector3;
    defaultYaw: number;
    posture: 'stand' | 'sit';
    kind: 'character' | 'prop' | 'mark';
    propSize?: readonly [number, number, number];
  }[] = [];

  for (const sub of subjects) {
    if (sub.id.startsWith('prop:')) {
      const propId = sub.id.slice(5);
      const found = dressed.placements.find((p) => p.id === propId || p.kind === propId);
      if (!found) {
        throw new Error(`[CameraSubjects] Unknown prop target "${propId}" in scene "${spec.id}".`);
      }
      rawEntries.push({
        input: sub,
        basePos: new THREE.Vector3(found.posM[0], found.posM[1], found.posM[2]),
        defaultYaw: found.yawDeg,
        posture: 'stand',
        kind: 'prop',
        propSize: found.sizeM,
      });
    } else if (sub.id.startsWith('mark:')) {
      const markId = sub.id.slice(5);
      const mk = getStageMarkStrict(spec, markId);
      rawEntries.push({
        input: sub,
        basePos: mk.posWorld.clone(),
        defaultYaw: mk.facingYawDeg,
        posture: sub.posture ?? mk.posture,
        kind: 'mark',
      });
    } else {
      const markId = sub.mark ?? 'center';
      const mk = getStageMarkStrict(spec, markId);
      rawEntries.push({
        input: sub,
        basePos: mk.posWorld.clone(),
        defaultYaw: mk.facingYawDeg,
        posture: sub.posture ?? mk.posture,
        kind: 'character',
      });
    }
  }

  // Second pass: resolve facing yaw (supporting `to_partner` / `to_window`) & full anchors
  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i]!;
    let yawDeg = entry.defaultYaw;
    const facing = entry.input.facing;

    if (typeof facing === 'number') {
      yawDeg = facing;
    } else if (facing === 'to_partner' && rawEntries.length > 1) {
      const partner = rawEntries.find((_, idx) => idx !== i)!;
      const dx = partner.basePos.x - entry.basePos.x;
      const dz = partner.basePos.z - entry.basePos.z;
      yawDeg = (Math.atan2(dx, dz) * 180) / Math.PI;
    } else if (facing === 'to_window') {
      const win = spec.shell.openings.find((o) => o.kind === 'window');
      if (win) {
        const wall = spec.shell.walls.find((w) => w.id === win.wallId);
        let wx = 0;
        let wz = -spec.dimsReal.d * 0.5;
        if (wall?.side === 'west') {
          wx = -spec.dimsReal.w * 0.5;
          wz = win.offsetM;
        } else if (wall?.side === 'east') {
          wx = spec.dimsReal.w * 0.5;
          wz = win.offsetM;
        } else if (wall?.side === 'north') {
          wx = win.offsetM;
          wz = -spec.dimsReal.d * 0.5;
        }
        yawDeg = (Math.atan2(wx - entry.basePos.x, wz - entry.basePos.z) * 180) / Math.PI;
      }
    }

    const yawRad = (yawDeg * Math.PI) / 180;
    const forwardDir = new THREE.Vector3(Math.sin(yawRad), 0, Math.cos(yawRad)).normalize();
    const rightDir = new THREE.Vector3(Math.cos(yawRad), 0, -Math.sin(yawRad)).normalize();

    if (entry.kind === 'prop' && entry.propSize) {
      const [pw, ph, pd] = entry.propSize;
      const center = entry.basePos.clone().add(new THREE.Vector3(0, ph * 0.5, 0));
      const crown = entry.basePos.clone().add(new THREE.Vector3(0, ph, 0));
      const facePts = [
        center.clone(),
        center.clone().addScaledVector(rightDir, -pw * 0.25),
        center.clone().addScaledVector(rightDir, pw * 0.25),
        center.clone().add(new THREE.Vector3(0, ph * 0.22, 0)),
        center.clone().add(new THREE.Vector3(0, -ph * 0.22, 0)),
      ];
      result.set(entry.input.id, {
        id: entry.input.id,
        kind: 'prop',
        basePos: entry.basePos,
        facingYawDeg: yawDeg,
        forwardDir,
        rightDir,
        totalHeightM: Math.max(0.25, ph),
        widthM: Math.max(0.25, pw),
        depthM: Math.max(0.25, pd),
        eyePos: center,
        crownPos: crown,
        chinPos: entry.basePos.clone().add(new THREE.Vector3(0, ph * 0.25, 0)),
        waistPos: center.clone(),
        footPos: entry.basePos.clone(),
        faceRayPoints: facePts,
      });
      continue;
    }

    const prof = resolveCharacterMetricProfile(
      entry.input.characterSpec,
      entry.input.archetypeId,
      entry.posture
    );
    const faceFwdOffset = prof.headRadiusM * 0.92;
    const eyePos = entry.basePos
      .clone()
      .add(new THREE.Vector3(0, prof.eyeYM, 0))
      .addScaledVector(forwardDir, faceFwdOffset);
    const crownPos = entry.basePos.clone().add(new THREE.Vector3(0, prof.crownYM, 0));
    const chinPos = entry.basePos
      .clone()
      .add(new THREE.Vector3(0, prof.chinYM, 0))
      .addScaledVector(forwardDir, faceFwdOffset * 0.85);
    const waistPos = entry.basePos.clone().add(new THREE.Vector3(0, prof.waistYM, 0));

    // 5 face visibility ray points (center, left cheek, right cheek, brow, chin) for Gate K-G5
    const rFace = prof.headRadiusM * 0.45;
    const faceRayPoints: THREE.Vector3[] = [
      eyePos.clone(),
      eyePos.clone().addScaledVector(rightDir, -rFace),
      eyePos.clone().addScaledVector(rightDir, rFace),
      eyePos.clone().add(new THREE.Vector3(0, rFace * 0.65, 0)),
      chinPos.clone(),
    ];

    result.set(entry.input.id, {
      id: entry.input.id,
      kind: entry.kind,
      markId: entry.input.mark,
      basePos: entry.basePos,
      facingYawDeg: yawDeg,
      forwardDir,
      rightDir,
      totalHeightM: prof.totalHeightM,
      widthM: prof.shoulderWidthM,
      depthM: prof.headRadiusM * 2.1,
      eyePos,
      crownPos,
      chinPos,
      waistPos,
      footPos: entry.basePos.clone(),
      faceRayPoints,
    });
  }

  return result;
}

/**
 * Helper to scale an existing legacy `Actor3DRig` (built in 1.2 world units/meter)
 * into real-meter SceneV3 space (`1.70 m` height).
 */
export const ACTOR_RIG_TO_METER_SCALE = 1 / WORLD_UNITS.LEGACY_WORLD_PER_METER;
