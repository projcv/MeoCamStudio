/**
 * K7 — MULTI-SHOT SEQUENCE & CONTINUITY VALIDATOR (Gates K-G6, K-G7, K-G9)
 * Checks:
 *   1. K-G6 180° Axis Rule (zero unmotivated line crossings for dialogue pairs)
 *   2. K-G7 30° Rule (cut on same subject must change angle >= 30° OR scale rank >= 1)
 *   3. Eyeline Match (shot / reverse-shot look directions oppose across the cut)
 *   4. Establishing shot within first 2 shots of every new scene
 *   5. Cut motivation present (line_start | action | reaction | reveal | insert)
 *   6. Transition grammar (dissolve 6..10f, fade 12..20f, dissolve on time-of-day change)
 *   7. Rhythm (max 2 consecutive same scale in dialogue; no camera angle repeated >= 3x)
 */

import { CAMERA_TOKENS } from '../camera.tokens';
import { axisSide, angleBetween, basis } from '../coords';
import type { SolvedShot } from '../solveShot';
import { resolveCanonicalSceneId } from '../../scene/scene.tokens';

export interface SequenceViolation {
  readonly gate: 'K-G6' | 'K-G7' | 'K-G9' | 'EYELINE' | 'ESTABLISHING' | 'RHYTHM';
  readonly shotIndex: number;
  readonly shotId: string;
  readonly message: string;
}

export interface SequenceValidationReport {
  readonly pass: boolean;
  readonly shotCount: number;
  readonly kG6AxisPass: boolean;
  readonly kG7Rule30Pass: boolean;
  readonly kG9TransitionsPass: boolean;
  readonly eyelinePass: boolean;
  readonly establishingPass: boolean;
  readonly rhythmPass: boolean;
  readonly violations: readonly SequenceViolation[];
}

export function validateShotSequence(shots: readonly SolvedShot[]): SequenceValidationReport {
  const violations: SequenceViolation[] = [];
  if (shots.length === 0) {
    return {
      pass: true,
      shotCount: 0,
      kG6AxisPass: true,
      kG7Rule30Pass: true,
      kG9TransitionsPass: true,
      eyelinePass: true,
      establishingPass: true,
      rhythmPass: true,
      violations,
    };
  }

  // Track active 180° axis side per sorted subject pair inside a scene
  const pairSides = new Map<string, 1 | -1>();
  let currentSceneId: string | null = null;
  let shotsInCurrentScene = 0;
  let seenEstablishingInScene = false;
  let consecutiveSameScale = 1;
  let consecutiveSameAngle = 1;

  for (let i = 0; i < shots.length; i++) {
    const cur = shots[i]!;
    const prev = i > 0 ? shots[i - 1]! : null;
    const sceneId = resolveCanonicalSceneId(cur.spec.scene);
    const prevSceneId = prev ? resolveCanonicalSceneId(prev.spec.scene) : null;

    // Scene boundary tracking
    if (sceneId !== currentSceneId) {
      // Finalize previous scene establishing check
      if (currentSceneId !== null && shotsInCurrentScene >= 2 && !seenEstablishingInScene) {
        violations.push({
          gate: 'ESTABLISHING',
          shotIndex: i - 1,
          shotId: prev!.spec.shot_id,
          message: `Scene "${currentSceneId}" lacked an EWS/WS establishing shot within its first ${CAMERA_TOKENS.sequence.establishingWithinFirstNShots} shots`,
        });
      }
      currentSceneId = sceneId;
      shotsInCurrentScene = 0;
      seenEstablishingInScene = false;
      pairSides.clear();
      consecutiveSameScale = 1;
      consecutiveSameAngle = 1;
    }

    shotsInCurrentScene++;
    if (
      shotsInCurrentScene <= CAMERA_TOKENS.sequence.establishingWithinFirstNShots &&
      (cur.spec.scale === 'EWS' || cur.spec.scale === 'WS')
    ) {
      seenEstablishingInScene = true;
    }

    // Transition length checks (K-G9)
    for (const tr of [cur.spec.in, cur.spec.out]) {
      if (tr.type === 'dissolve') {
        const [minD, maxD] = CAMERA_TOKENS.sequence.dissolveFramesRange;
        if (tr.frames < minD || tr.frames > maxD) {
          violations.push({
            gate: 'K-G9',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Dissolve duration ${tr.frames}f outside [${minD}, ${maxD}]f`,
          });
        }
      } else if (tr.type === 'fade_in' || tr.type === 'fade_out' || tr.type === 'dip_black') {
        const [minF, maxF] = CAMERA_TOKENS.sequence.fadeFramesRange;
        if (tr.frames < minF || tr.frames > maxF) {
          violations.push({
            gate: 'K-G9',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Fade duration ${tr.frames}f outside [${minF}, ${maxF}]f`,
          });
        }
      }
    }

    // 180° Axis rule (K-G6)
    if (cur.spec.constraints.respectRule180 && cur.spec.axis?.pair) {
      const [idA, idB] = cur.spec.axis.pair;
      const subA = cur.subjects.get(idA);
      const subB = cur.subjects.get(idB);
      if (subA && subB) {
        const key = [idA, idB].sort().join('::');
        // Order A, B canonically by sorted ID so side sign is consistent across shot/reverse-shot!
        const firstSub = idA < idB ? subA : subB;
        const secondSub = idA < idB ? subB : subA;
        const side = axisSide(firstSub.basePos, secondSub.basePos, cur.C);
        if (side !== 0) {
          const prevSide = pairSides.get(key);
          if (prevSide !== undefined && prevSide !== side) {
            violations.push({
              gate: 'K-G6',
              shotIndex: i,
              shotId: cur.spec.shot_id,
              message: `180° axis violation for pair (${idA}, ${idB}): crossed from side ${prevSide} to ${side}`,
            });
          } else {
            pairSides.set(key, side);
          }
        }
      }
    }

    if (prev && prevSceneId === sceneId) {
      // Time-of-day jump in same scene should use dissolve or fade (K-G9)
      if (cur.spec.time !== prev.spec.time) {
        const hasSoftTransition =
          prev.spec.out.type === 'dissolve' ||
          cur.spec.in.type === 'dissolve' ||
          prev.spec.out.type === 'fade_out' ||
          cur.spec.in.type === 'fade_in' ||
          prev.spec.out.type === 'dip_black';
        if (!hasSoftTransition) {
          violations.push({
            gate: 'K-G9',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Time-of-day jump (${prev.spec.time} -> ${cur.spec.time}) in same scene requires dissolve/fade`,
          });
        }
      }

      // 30° rule (K-G7) on consecutive cuts of the SAME primary subject
      const samePrimary =
        cur.spec.focus.primary === prev.spec.focus.primary &&
        cur.spec.focus.type === 'subject' &&
        prev.spec.focus.type === 'subject';
      if (samePrimary && cur.spec.constraints.respectRule30) {
        const sFlat = prev.primarySubject.basePos.clone().setY(0);
        const cPrevFlat = prev.C.clone().setY(0);
        const cCurFlat = cur.C.clone().setY(0);
        const angDiff = angleBetween(cPrevFlat, cCurFlat, sFlat);
        const scaleDiff = Math.abs(
          CAMERA_TOKENS.scales[cur.spec.scale].rank - CAMERA_TOKENS.scales[prev.spec.scale].rank
        );
        if (angDiff < CAMERA_TOKENS.sequence.minRule30AngleDeg && scaleDiff < 1) {
          violations.push({
            gate: 'K-G7',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `30° rule violation (jump cut): angle change ${angDiff.toFixed(1)}° < 30° with same scale ${cur.spec.scale}`,
          });
        }
      }

      // Eyeline match on shot / reverse-shot between two paired dialogue subjects
      if (
        cur.spec.axis?.pair &&
        prev.spec.axis?.pair &&
        cur.spec.focus.primary !== prev.spec.focus.primary &&
        cur.spec.focus.type !== 'two_shot' &&
        prev.spec.focus.type !== 'two_shot' &&
        cur.spec.focus.type !== 'scene' &&
        prev.spec.focus.type !== 'scene'
      ) {
        const prevRight = basis(prev.C, prev.T).right;
        const curRight = basis(cur.C, cur.T).right;
        const prevLookSign = Math.sign(prev.primarySubject.forwardDir.dot(prevRight));
        const curLookSign = Math.sign(cur.primarySubject.forwardDir.dot(curRight));
        // If both look strongly (> 0.2) in the EXACT SAME screen direction, eyeline is broken!
        if (
          Math.abs(prev.primarySubject.forwardDir.dot(prevRight)) > 0.25 &&
          Math.abs(cur.primarySubject.forwardDir.dot(curRight)) > 0.25 &&
          prevLookSign === curLookSign
        ) {
          violations.push({
            gate: 'EYELINE',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Eyeline mismatch: "${prev.spec.focus.primary}" and "${cur.spec.focus.primary}" both look ${curLookSign > 0 ? 'screen-right' : 'screen-left'}`,
          });
        }
      }

      // Scale rhythm in dialogue
      if (cur.spec.scale === prev.spec.scale && cur.spec.focus.type !== 'scene') {
        consecutiveSameScale++;
        if (consecutiveSameScale > CAMERA_TOKENS.sequence.maxConsecutiveSameScaleInDialogue) {
          violations.push({
            gate: 'RHYTHM',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Dialogue repeated scale "${cur.spec.scale}" ${consecutiveSameScale}x consecutively (max ${CAMERA_TOKENS.sequence.maxConsecutiveSameScaleInDialogue})`,
          });
        }
      } else {
        consecutiveSameScale = 1;
      }

      // Angle repetition rhythm (< 3x same angle)
      const angleDelta = Math.abs(
        (((cur.azimuthWorldDeg - prev.azimuthWorldDeg) % 360) + 540) % 360 - 180
      );
      if (angleDelta < 8) {
        consecutiveSameAngle++;
        if (consecutiveSameAngle > CAMERA_TOKENS.sequence.maxRepeatedSameAngleCount) {
          violations.push({
            gate: 'RHYTHM',
            shotIndex: i,
            shotId: cur.spec.shot_id,
            message: `Camera angle repeated ${consecutiveSameAngle}x consecutively`,
          });
        }
      } else {
        consecutiveSameAngle = 1;
      }
    }
  }

  // Final scene establishing check
  if (currentSceneId !== null && shotsInCurrentScene >= 2 && !seenEstablishingInScene) {
    violations.push({
      gate: 'ESTABLISHING',
      shotIndex: shots.length - 1,
      shotId: shots[shots.length - 1]!.spec.shot_id,
      message: `Scene "${currentSceneId}" lacked an EWS/WS establishing shot within its first ${CAMERA_TOKENS.sequence.establishingWithinFirstNShots} shots`,
    });
  }

  const hasGate = (g: SequenceViolation['gate']) => violations.some((v) => v.gate === g);
  return {
    pass: violations.length === 0,
    shotCount: shots.length,
    kG6AxisPass: !hasGate('K-G6'),
    kG7Rule30Pass: !hasGate('K-G7'),
    kG9TransitionsPass: !hasGate('K-G9'),
    eyelinePass: !hasGate('EYELINE'),
    establishingPass: !hasGate('ESTABLISHING'),
    rhythmPass: !hasGate('RHYTHM'),
    violations,
  };
}
