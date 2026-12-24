import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveCharacter } from '../../src/puppet/fromCharacterSpec';
import { getScaledBodyMetrics, PUPPET_TOKENS } from '../../src/puppet/tokens';
import { solveTwoBoneIK2D, getElbowBendDir, getKneeBendDir, clampBendStep } from '../../src/puppet/anim/ik2d';
import {
  ACTION_TABLE,
  ALL_ACTION_IDS,
  evaluateActionPose,
  UNSUPPORTED_ACTIONS,
} from '../../src/puppet/anim/actionTable';
import { evaluateSecondaryMotion } from '../../src/puppet/anim/secondary';
import { ALL_STAGE_VERBS, evaluateStageVerbs, parseActChain, VERB_TO_ACTION } from '../../src/stage/verbs';
import { PUPPET_JOINT_NAMES, type View } from '../../src/puppet/types';

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

describe('2.5D Puppet Motion, IK, Actions, Verbs & Secondary Motion (P3)', () => {
  it('P3-1: two-bone IK keeps exact constant bone lengths and clamps unreachable targets without NaN', () => {
    const root = { x: 0.1, y: 1.0 };
    const l1 = 0.25;
    const l2 = 0.25;
    const testTargets = [
      { x: 0.3, y: 0.8 },
      { x: 5.0, y: 5.0 }, // far unreachable
      { x: 0.1, y: 1.0 }, // coincident with root
      { x: -1.2, y: 0.2 }, // opposite side unreachable
      { x: 0.1, y: 0.501 }, // nearly straight
    ];

    for (const target of testTargets) {
      for (const dir of [1, -1] as const) {
        const res = solveTwoBoneIK2D(root, target, l1, l2, dir);
        expect(Number.isFinite(res.mid.x)).toBe(true);
        expect(Number.isFinite(res.mid.y)).toBe(true);
        expect(Number.isFinite(res.end.x)).toBe(true);
        expect(Number.isFinite(res.end.y)).toBe(true);

        expect(dist(res.root, res.mid)).toBeCloseTo(l1, 5);
        expect(dist(res.mid, res.end)).toBeCloseTo(l2, 5);
      }
    }

    // Fixed bend side per limb & view
    expect(getElbowBendDir('R', 'side')).toBe(-1);
    expect(getKneeBendDir('R', 'side')).toBe(1);

    // Bend step clamping <= 0.34 per pose frame
    const clamped = clampBendStep(
      { armL: 0.1, armR: 0.1, legL: 0.1, legR: 0.1 },
      { armL: 1.0, armR: 1.0, legL: 1.0, legR: 1.0 }
    );
    expect(clamped.armR - 0.1).toBeLessThanOrEqual(PUPPET_TOKENS.maxBendDeltaPerPoseFrame + 1e-9);
  });

  it('P3-2 & P3-3: covers all 54 ACTION_IDS with constant bone lengths, zero NaN, smooth continuity, and grounded stance feet', () => {
    expect(ALL_ACTION_IDS.length).toBe(54);
    expect(Object.keys(ACTION_TABLE).length).toBe(54);
    expect(UNSUPPORTED_ACTIONS.length).toBe(0);

    const spec = resolveCharacter('host_meocam');
    const m = getScaledBodyMetrics(spec.bodyType, spec.heightScale);
    const thighLen = m.legLengthM * 0.52;
    const shinLen = m.legLengthM * 0.50;
    const views: View[] = ['front', 'three_quarter', 'side', 'back'];

    for (const actionId of ALL_ACTION_IDS) {
      for (const view of views) {
        let prevPose = evaluateActionPose(actionId, spec, view, 0);
        for (let step = 0; step <= 12; step++) {
          const t = step / 12; // 12 fps pose rate
          const pose = evaluateActionPose(actionId, spec, view, t);

          // Zero NaN across all 16 joints
          for (const jn of PUPPET_JOINT_NAMES) {
            const pt = pose.joints[jn];
            expect(Number.isFinite(pt.x), `${actionId} ${view} ${jn}.x`).toBe(true);
            expect(Number.isFinite(pt.y), `${actionId} ${view} ${jn}.y`).toBe(true);
          }

          // Exact constant bone lengths for arms & legs
          expect(dist(pose.joints.shoulderL, pose.joints.elbowL)).toBeCloseTo(m.upperArmM, 4);
          expect(dist(pose.joints.elbowL, pose.joints.handL)).toBeCloseTo(m.lowerArmM, 4);
          expect(dist(pose.joints.shoulderR, pose.joints.elbowR)).toBeCloseTo(m.upperArmM, 4);
          expect(dist(pose.joints.elbowR, pose.joints.handR)).toBeCloseTo(m.lowerArmM, 4);
          expect(dist(pose.joints.hipL, pose.joints.kneeL)).toBeCloseTo(thighLen, 4);
          expect(dist(pose.joints.kneeL, pose.joints.footL)).toBeCloseTo(shinLen, 4);
          expect(dist(pose.joints.hipR, pose.joints.kneeR)).toBeCloseTo(thighLen, 4);
          expect(dist(pose.joints.kneeR, pose.joints.footR)).toBeCloseTo(shinLen, 4);

          // No bend jump > 0.34 per pose frame
          expect(Math.abs(pose.bend.armL - prevPose.bend.armL)).toBeLessThanOrEqual(PUPPET_TOKENS.maxBendDeltaPerPoseFrame + 1e-6);
          expect(Math.abs(pose.bend.armR - prevPose.bend.armR)).toBeLessThanOrEqual(PUPPET_TOKENS.maxBendDeltaPerPoseFrame + 1e-6);
          expect(Math.abs(pose.bend.legL - prevPose.bend.legL)).toBeLessThanOrEqual(PUPPET_TOKENS.maxBendDeltaPerPoseFrame + 1e-6);
          expect(Math.abs(pose.bend.legR - prevPose.bend.legR)).toBeLessThanOrEqual(PUPPET_TOKENS.maxBendDeltaPerPoseFrame + 1e-6);

          prevPose = pose;
        }
      }
    }

    // Planted foot height during walk stance phase must stay strictly grounded (<= 1 cm)
    for (let f = 0; f < 24; f++) {
      const pose = evaluateActionPose('walk', spec, 'side', f / 24);
      const minFootY = Math.min(pose.joints.footL.y, pose.joints.footR.y);
      expect(Math.abs(minFootY)).toBeLessThanOrEqual(0.01);
    }
  });

  it('P3-3: resolves every action= used across all 15 episodes with zero errors', () => {
    const episodesDir = path.resolve(process.cwd(), 'episodes');
    const dirs = fs.readdirSync(episodesDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    const spec = resolveCharacter('host_meocam');
    let checked = 0;

    for (const dir of dirs) {
      const scriptPath = path.join(episodesDir, dir.name, 'script.md');
      if (!fs.existsSync(scriptPath)) continue;
      const text = fs.readFileSync(scriptPath, 'utf8');
      const matches = text.matchAll(/action=([a-z0-9_]+)/gi);
      for (const m of matches) {
        const pose = evaluateActionPose(m[1], spec, 'three_quarter', 0.25);
        expect(pose.joints.head.y).toBeGreaterThan(0.5);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('P3-4: stage verbs bridge covers all 60 ACT_VERBS and preserves pick-up, hold, put-down timings', () => {
    expect(ALL_STAGE_VERBS.length).toBe(60);
    for (const verb of ALL_STAGE_VERBS) {
      expect(VERB_TO_ACTION[verb]).toBeDefined();
    }

    const spec = resolveCharacter('ong_giao');
    const steps = parseActChain('pick_up(tea_cup);hold(tea_cup);put_down(tea_cup,desk)');
    const baseCtx = {
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps,
      stageMarks: { center: [0, 0, 0] as const, desk: [0.4, 0.72, 0.35] as const },
      propScenePositions: { tea_cup: [0.4, 0.75, 0.35] as const },
      actorWorldScale: 1.2,
    };

    // Early pick-up approach (before grasp) -> not yet holding
    const early = evaluateStageVerbs({ ...baseCtx, frame: 2 }, spec, 'three_quarter', 2 / 30);
    expect(early.interaction.activeVerb).toBe('pick_up');

    // Mid hold -> holding tea_cup, frontHand = 'R', prop hidden on table
    const mid = evaluateStageVerbs({ ...baseCtx, frame: 60 }, spec, 'three_quarter', 60 / 30);
    expect(mid.interaction.holdingPropId).toBe('tea_cup');
    expect(mid.pose.frontHand).toBe('R');
    expect(mid.heldPropLocalAnchor).not.toBeNull();

    // End of put_down -> released cleanly onto desk
    const end = evaluateStageVerbs({ ...baseCtx, frame: 118 }, spec, 'three_quarter', 118 / 30);
    expect(end.interaction.holdingPropId).toBeNull();
  });

  it('P3-5: closed-form secondary motion is order-independent and identical on direct seek', () => {
    const spec = resolveCharacter('host_meocam');
    const a = evaluateSecondaryMotion(spec, 'run', 1.75);
    const b = evaluateSecondaryMotion(spec, 'run', 0.2);
    const c = evaluateSecondaryMotion(spec, 'run', 1.75);
    expect(a).toEqual(c);
    expect(a.scarfSwayPx).not.toBe(b.scarfSwayPx);
  });
});
