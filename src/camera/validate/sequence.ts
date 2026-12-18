/**
 * K7 — EDITORIAL SEQUENCE & CINEMATOGRAPHY RULES VALIDATOR (K-G6, K-G7, K-G9)
 * Audits adjacent shot pairs and scene blocks for:
 * 1. 180-degree axis rule (K-G6)
 * 2. 30-degree rule OR >= 1 scale-tier change (K-G7)
 * 3. Dialogue eyeline match (A looks right => B looks left; opposing screen_x)
 * 4. Cut motivation validity
 * 5. Establishing shot (EWS/WS) within first 2 shots of every new scene (K-G9)
 * 6. Transition type & frame-duration validity (cut, dissolve 6–10f, fade 12–20f, reveal_pullback 15–32f, whip_pan 6–10f; time-of-day change never hard cut) (K-G9)
 * 7. Dialogue pacing: max 2 consecutive same-scale shots, no repeating same angle >= 3 times
 */

import { CAMERA_TOKENS, SHOT_SCALES } from '../../../studio-core/src/tokens/camera.tokens';
import { add3, angleBetween, axisSide, projectWorldPoint, scale3 } from '../coords';
import type { ShotSpec } from '../ShotSpec';
import type { SolvedShot } from '../solveShot';

export interface SequenceViolation {
  readonly rule: 'K-G6' | 'K-G7' | 'K-G9' | 'eyeline' | 'motivation' | 'pacing';
  readonly pair: string;
  readonly message: string;
}

export interface ShotPairAudit {
  readonly prevShotId: string;
  readonly nextShotId: string;
  readonly sameScene: boolean;
  readonly angleChangeDeg: number;
  readonly scaleStepDiff: number;
  readonly axisSidePrev: number | null;
  readonly axisSideNext: number | null;
  readonly transitionOut: string;
  readonly violations: readonly SequenceViolation[];
}

export interface SequenceAuditReport {
  readonly passed: boolean;
  readonly kg6Passed: boolean;
  readonly kg7Passed: boolean;
  readonly kg9Passed: boolean;
  readonly shotCount: number;
  readonly pairs: readonly ShotPairAudit[];
  readonly violations: readonly SequenceViolation[];
}

const VALID_MOTIVATIONS = new Set(['line_start', 'action', 'reaction', 'reveal', 'insert']);

function scaleIndex(scale: ShotSpec['scale']): number {
  return SHOT_SCALES.indexOf(scale);
}

export function validateShotSequence(
  specs: readonly ShotSpec[],
  solved: readonly SolvedShot[]
): SequenceAuditReport {
  const violations: SequenceViolation[] = [];
  const pairs: ShotPairAudit[] = [];
  const seqTok = CAMERA_TOKENS.sequence;

  // Track scene blocks for establishing shot rule (within first 2 shots of every new scene)
  let sceneBlockStartIdx = 0;
  const checkSceneEstablishing = (startIdx: number, endIdxExclusive: number) => {
    const windowEnd = Math.min(endIdxExclusive, startIdx + seqTok.establishingWithinFirstNShots);
    let hasEst = false;
    for (let k = startIdx; k < windowEnd; k++) {
      const sc = specs[k]!.scale;
      if (sc === 'EWS' || sc === 'WS') {
        hasEst = true;
        break;
      }
    }
    if (!hasEst && specs[startIdx]) {
      violations.push({
        rule: 'K-G9',
        pair: specs[startIdx]!.shot_id,
        message: `Scene "${specs[startIdx]!.scene}" lacks EWS/WS establishing shot within first 2 shots`,
      });
    }
  };

  // Validate per-shot cut motivation & transition durations
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i]!;
    if (!VALID_MOTIVATIONS.has(sp.in.motivation)) {
      violations.push({
        rule: 'motivation',
        pair: sp.shot_id,
        message: `Invalid cut motivation "${sp.in.motivation}"`,
      });
    }

    const out = sp.out;
    if (out.type === 'dissolve') {
      const [lo, hi] = seqTok.dissolveFramesRange;
      if (out.frames < lo || out.frames > hi) {
        violations.push({
          rule: 'K-G9',
          pair: sp.shot_id,
          message: `Dissolve duration ${out.frames}f outside [${lo}, ${hi}]`,
        });
      }
    } else if (out.type === 'fade') {
      const [lo, hi] = seqTok.fadeFramesRange;
      if (out.frames < lo || out.frames > hi) {
        violations.push({
          rule: 'K-G9',
          pair: sp.shot_id,
          message: `Fade duration ${out.frames}f outside [${lo}, ${hi}]`,
        });
      }
    } else if (out.type === 'reveal_pullback') {
      const [lo, hi] = seqTok.revealPullbackFramesRange;
      if (out.frames < lo || out.frames > hi) {
        violations.push({
          rule: 'K-G9',
          pair: sp.shot_id,
          message: `Reveal pullback duration ${out.frames}f outside [${lo}, ${hi}]`,
        });
      }
    } else if (out.type === 'whip_pan') {
      const [lo, hi] = seqTok.whipPanFramesRange;
      if (out.frames < lo || out.frames > hi) {
        violations.push({
          rule: 'K-G9',
          pair: sp.shot_id,
          message: `Whip pan duration ${out.frames}f outside [${lo}, ${hi}]`,
        });
      }
    }
  }

  // Pairwise editorial rules
  let consecutiveSameScale = 1;
  let consecutiveSameAngle = 1;

  for (let i = 1; i < specs.length; i++) {
    const prevSpec = specs[i - 1]!;
    const nextSpec = specs[i]!;
    const prevSol = solved[i - 1]!;
    const nextSol = solved[i]!;
    const pairLabel = `${prevSpec.shot_id}->${nextSpec.shot_id}`;
    const pairViolations: SequenceViolation[] = [];

    const sameScene = prevSol.sceneId === nextSol.sceneId;
    if (!sameScene) {
      checkSceneEstablishing(sceneBlockStartIdx, i);
      sceneBlockStartIdx = i;
      consecutiveSameScale = 1;
      consecutiveSameAngle = 1;

      // Scene location change should not use a raw cut unless whip_pan / dissolve / fade / reveal_pullback
      if (prevSpec.out.type === 'cut') {
        pairViolations.push({
          rule: 'K-G9',
          pair: pairLabel,
          message: `Scene change (${prevSol.sceneId} -> ${nextSol.sceneId}) uses hard cut instead of dissolve/fade/whip_pan`,
        });
      }
    }

    // Time-of-day change MUST use dissolve or fade, never hard cut
    if (prevSpec.time !== nextSpec.time && prevSpec.out.type === 'cut') {
      pairViolations.push({
        rule: 'K-G9',
        pair: pairLabel,
        message: `Time-of-day jump (${prevSpec.time} -> ${nextSpec.time}) uses hard cut instead of dissolve/fade`,
      });
    }

    let angChange = 0;
    const scaleDiff = Math.abs(scaleIndex(prevSpec.scale) - scaleIndex(nextSpec.scale));
    let sidePrev: number | null = null;
    let sideNext: number | null = null;

    if (sameScene) {
      // 1. 180-degree axis rule (K-G6)
      if (prevSpec.axis && nextSpec.axis) {
        const [aId, bId] = nextSpec.axis.pair;
        const prevA = prevSol.subjects[aId];
        const prevB = prevSol.subjects[bId];
        const nextA = nextSol.subjects[aId];
        const nextB = nextSol.subjects[bId];
        if (prevA && prevB && nextA && nextB) {
          sidePrev = axisSide(prevA.pos, prevB.pos, prevSol.C);
          sideNext = axisSide(nextA.pos, nextB.pos, nextSol.C);
          const allowedCross =
            nextSpec.axis.axis_cross === 'neutral' ||
            nextSpec.axis.axis_cross === 'in_shot' ||
            prevSpec.axis.axis_cross === 'neutral';
          if (!allowedCross && sidePrev !== 0 && sideNext !== 0 && sidePrev !== sideNext) {
            pairViolations.push({
              rule: 'K-G6',
              pair: pairLabel,
              message: `180° axis crossed (${sidePrev} -> ${sideNext}) without neutral/in_shot crossing`,
            });
          }
        }
      }

      // 2. 30-degree rule (K-G7) when shooting the same primary focus subject
      const prevSubjId = prevSpec.focus.split('.')[0];
      const nextSubjId = nextSpec.focus.split('.')[0];
      const sameSubject =
        prevSubjId === nextSubjId &&
        Boolean(prevSol.subjects[prevSubjId ?? '']) &&
        Boolean(nextSol.subjects[nextSubjId ?? '']);
      const pivotS = sameSubject ? nextSol.subjects[nextSubjId!]!.face : nextSol.focusPoint;
      angChange = angleBetween(prevSol.C, nextSol.C, pivotS);

      if (sameSubject && angChange < seqTok.minAngleChangeDeg - 0.5 && scaleDiff < 1) {
        pairViolations.push({
          rule: 'K-G7',
          pair: pairLabel,
          message: `30° jump cut violation on "${nextSubjId}": angle=${angChange.toFixed(1)}° (<30°) and same scale (${nextSpec.scale})`,
        });
      }

      // 3. Dialogue eyeline match when switching between two conversing characters A -> B
      if (
        !sameSubject &&
        prevSpec.axis &&
        nextSpec.axis &&
        prevSubjId &&
        nextSubjId &&
        prevSol.subjects[prevSubjId] &&
        nextSol.subjects[nextSubjId] &&
        prevSpec.scale !== 'WS' &&
        prevSpec.scale !== 'EWS' &&
        nextSpec.scale !== 'WS' &&
        nextSpec.scale !== 'EWS'
      ) {
        const sPrev = prevSol.subjects[prevSubjId]!;
        const sNext = nextSol.subjects[nextSubjId]!;
        const pPrevEye = projectWorldPoint({
          point: sPrev.face,
          camPos: prevSol.C,
          target: prevSol.T,
          vfovDeg: prevSol.fov,
          aspect: prevSol.aspect,
        });
        const pPrevLook = projectWorldPoint({
          point: add3(sPrev.face, scale3(sPrev.forward, 0.5)),
          camPos: prevSol.C,
          target: prevSol.T,
          vfovDeg: prevSol.fov,
          aspect: prevSol.aspect,
        });
        const pNextEye = projectWorldPoint({
          point: sNext.face,
          camPos: nextSol.C,
          target: nextSol.T,
          vfovDeg: nextSol.fov,
          aspect: nextSol.aspect,
        });
        const pNextLook = projectWorldPoint({
          point: add3(sNext.face, scale3(sNext.forward, 0.5)),
          camPos: nextSol.C,
          target: nextSol.T,
          vfovDeg: nextSol.fov,
          aspect: nextSol.aspect,
        });
        const dirPrev = pPrevLook.sx - pPrevEye.sx;
        const dirNext = pNextLook.sx - pNextEye.sx;
        if (Math.abs(dirPrev) > 0.04 && Math.abs(dirNext) > 0.04 && Math.sign(dirPrev) === Math.sign(dirNext)) {
          pairViolations.push({
            rule: 'eyeline',
            pair: pairLabel,
            message: `Eyeline mismatch: ${prevSubjId} and ${nextSubjId} both look ${dirPrev > 0 ? 'right' : 'left'}`,
          });
        }
      }

      // 4. Dialogue scale & angle repetition pacing caps
      if (prevSpec.scale === nextSpec.scale) {
        consecutiveSameScale++;
        if (consecutiveSameScale > seqTok.maxConsecutiveSameScaleDialogue) {
          pairViolations.push({
            rule: 'pacing',
            pair: pairLabel,
            message: `> ${seqTok.maxConsecutiveSameScaleDialogue} consecutive shots with identical scale "${nextSpec.scale}"`,
          });
        }
      } else {
        consecutiveSameScale = 1;
      }

      const sameAngleBucket =
        Math.abs(prevSpec.angle.azimuth_rel - nextSpec.angle.azimuth_rel) < 12 &&
        prevSpec.focus === nextSpec.focus;
      if (sameAngleBucket) {
        consecutiveSameAngle++;
        if (consecutiveSameAngle >= 3) {
          pairViolations.push({
            rule: 'pacing',
            pair: pairLabel,
            message: `Repeated identical angle >= 3 times consecutively on "${nextSpec.focus}"`,
          });
        }
      } else {
        consecutiveSameAngle = 1;
      }
    }

    violations.push(...pairViolations);
    pairs.push({
      prevShotId: prevSpec.shot_id,
      nextShotId: nextSpec.shot_id,
      sameScene,
      angleChangeDeg: Number(angChange.toFixed(2)),
      scaleStepDiff: scaleDiff,
      axisSidePrev: sidePrev,
      axisSideNext: sideNext,
      transitionOut: `${prevSpec.out.type}(${prevSpec.out.frames}f)`,
      violations: pairViolations,
    });
  }

  // Verify final scene block establishing shot
  if (specs.length > 0) {
    checkSceneEstablishing(sceneBlockStartIdx, specs.length);
  }

  const kg6Passed = !violations.some((v) => v.rule === 'K-G6');
  const kg7Passed = !violations.some((v) => v.rule === 'K-G7');
  const kg9Passed = !violations.some((v) => v.rule === 'K-G9');

  return {
    passed: violations.length === 0,
    kg6Passed,
    kg7Passed,
    kg9Passed,
    shotCount: specs.length,
    pairs,
    violations,
  };
}
