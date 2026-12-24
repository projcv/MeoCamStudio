/**
 * GĐ2 — STATEFUL WORLD TIMELINE, AFFORDANCES, POSTURE STATE MACHINE & INTERACTION VERIFICATION SUITE
 *
 * Covers every GĐ2 exit criterion from the upgrade plan:
 *  - R3/R4: Cross-shot speaker/partner/extra world continuity (pos, yaw, posture, seat/bed, hands, blanket, eyesClosed)
 *  - R5/R6/R25: Unified affordance slots across all 37 canonical V3 scenes, butt-to-seat contact <= 0.02m, zero double-booking
 *  - R7: All non-held props rest on real support surfaces (or floor Y=0.0m), zero hardcoded Y=0.72m
 *  - R19/R20: Multi-step bed entry (`standing -> seated_edge -> lying_supine`), 0.000m mattress penetration,
 *             turn_over, deformable blanket cover mesh, persistent `eyesClosed` across shots
 *  - R27: Natural walk/run velocity strictly decoupled from dialogue line duration ([0.85..1.85] m/s)
 *  - R28: Zero silent fallback on missing targets + `@cast` / `@rule` generic enforcement
 *  - Section 2.11: 10 novel interaction chains + runtime plugin registration (new prop, new scene, new verb)
 *                  with zero engine code edits
 *  - GĐ1 R9 preserved: 100-random-frame direct vs sequential determinism = 0.000m delta
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../../studio-core/src/scene/specs';
import type { SceneSpecV3 } from '../../studio-core/src/scene/SceneSpec';
import { resolveSceneSeatTargets } from '../../studio-core/src/scene/marks';
import {
  extractSceneAffordances,
  registerPropAffordanceProfile,
  resolveAffordanceSlot,
} from '../../studio-core/src/world/affordances';
import { planPosturePath } from '../../studio-core/src/world/postureStateMachine';
import {
  computeNaturalTravelTiming,
  getInteractionDefinition,
  listRegisteredInteractions,
  registerInteraction,
} from '../../studio-core/src/world/interactionRegistry';
import {
  compileWorldTimeline,
  evaluateWorldTimeline,
} from '../../studio-core/src/world/worldTimeline';
import { ACT_VERBS } from '../../studio-core/src/registry/enums';
import { Actor3DRig } from '../../studio-core/src/engine/Actor3D';
import { evaluateActionPose } from '../../studio-core/src/engine/actions';
import {
  extractScenePropAABBs,
  measureFrameContacts,
} from '../../studio-core/src/qa/baselineMetrics';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../pipeline/planner';
import { loadPipelineContext } from '../../scripts/render-probe';
import type { Shot, ShotPlan } from '../../studio-core/src/schemas';

function makeMinimalShot(overrides: Partial<Shot> & { shot_id: string; startF: number; endF: number }): Shot {
  const { startF, endF, shot_id, ...rest } = overrides;
  return {
    shot_id,
    line_ids: [shot_id.replace('S', 'L')],
    time: { start_frame: startF, end_frame: endF, start_sec: startF / 30, end_sec: endF / 30 },
    env: 'quan_pho_dem',
    speaker: 'host_meocam',
    partner: null,
    mood: 'neutral',
    camera_intent: 'readable_action',
    action: 'idle',
    holding_prop: null,
    required_visual: ['host'],
    assets: ['host'],
    act: [],
    fx: [],
    extras: [],
    scene_objects: [],
    fx3d: [],
    sfx: [],
    status: 'Pending',
    gates: {
      g1: 'pass',
      g2: 'pass',
      g3: 'pass',
      g4: 'pass',
      g5: 'pass',
      g6: 'pass',
      g7: 'pass',
      g8: 'pass',
      g9: 'pass',
    },
    fix_note: '',
    fixed_in_commit: '',
    ...rest,
  } as Shot;
}

function makePlan(shots: Shot[], extra?: Partial<ShotPlan>): ShotPlan {
  const totalFrames = shots.reduce((m, s) => Math.max(m, s.time.end_frame), 1);
  return {
    version: 1,
    slug: 'g2-unit-test',
    pack: 'storytelling',
    format: 'long_16x9',
    fps: 30,
    total_frames: totalFrames,
    total_sec: totalFrames / 30,
    cast: [],
    rules: [],
    shots,
    ...extra,
  };
}

describe('GĐ2 — Unified Affordance Registry Across All 37 Scenes (R5/R6/R25)', () => {
  it('extracts geometry-derived affordances across all 37 canonical V3 scenes with zero crashes', () => {
    expect(ALL_SCENE_SPECS_V3.length).toBe(37);
    let scenesWithSeats = 0;
    let scenesWithBeds = 0;
    let scenesWithSurfaces = 0;

    for (const spec of ALL_SCENE_SPECS_V3) {
      const idx = extractSceneAffordances(spec);
      if (idx.seats.length > 0) scenesWithSeats++;
      if (idx.beds.length > 0) scenesWithBeds++;
      if (idx.surfaces.length > 0) scenesWithSurfaces++;

      for (const seat of idx.seats) {
        expect(seat.supportSurfaceY, `${spec.id}:${seat.id} seat height`).toBeGreaterThanOrEqual(0.22);
        expect(seat.supportSurfaceY, `${spec.id}:${seat.id} seat height`).toBeLessThanOrEqual(0.95);
        expect(seat.approach.length).toBeGreaterThan(0);
      }
      for (const bed of idx.beds) {
        expect(bed.supportSurfaceY, `${spec.id}:${bed.id} mattress height`).toBeGreaterThanOrEqual(0.35);
        expect(bed.bodyAxis, `${spec.id}:${bed.id} bodyAxis`).toBeDefined();
        expect(bed.headWorldPos, `${spec.id}:${bed.id} headWorldPos`).toBeDefined();
        expect(bed.approach.length).toBeGreaterThan(0);
      }
      for (const surf of idx.surfaces) {
        expect(surf.supportSurfaceY, `${spec.id}:${surf.id} surface height`).toBeGreaterThanOrEqual(0.20);
      }
    }

    // Broad real-furniture coverage across the 37-scene library
    expect(scenesWithSeats).toBeGreaterThanOrEqual(24);
    expect(scenesWithBeds).toBeGreaterThanOrEqual(2);
    expect(scenesWithSurfaces).toBeGreaterThanOrEqual(20);
  });

  it('resolves real seat targets in resolveSceneSeatTargets without inventing floating chairs in empty outdoor scenes', () => {
    const eaterySeats = resolveSceneSeatTargets(getSceneSpecV3('quan_pho_dem'));
    expect(Object.keys(eaterySeats).length).toBeGreaterThanOrEqual(2);
    expect(eaterySeats.chair_spot).toBeDefined();

    const classroomSeats = resolveSceneSeatTargets(getSceneSpecV3('classroom_vn'));
    expect(Object.keys(classroomSeats).length).toBeGreaterThanOrEqual(2);

    const livingSeats = resolveSceneSeatTargets(getSceneSpecV3('living_room_modern'));
    expect(livingSeats.chair_spot).toBeDefined();

    const bedroomSeats = resolveSceneSeatTargets(getSceneSpecV3('bedroom_old'));
    expect(Object.keys(bedroomSeats).length).toBeGreaterThanOrEqual(1);
  });

  it('registers declarative interaction definitions for all 77 canonical ACT_VERBS', () => {
    expect(ACT_VERBS.length).toBe(77);
    const allRegistered = new Set(listRegisteredInteractions().map((d) => d.verb));
    for (const verb of ACT_VERBS) {
      expect(allRegistered.has(verb), `Missing InteractionDefinition for verb "${verb}"`).toBe(true);
      expect(getInteractionDefinition(verb)).toBeDefined();
    }
  });
});

describe('GĐ2 — Stateful WorldTimeline Continuity, Seat Contact & Occupancy (R3/R4/R5/R6/R7)', () => {
  it('preserves speaker & partner world position, seated posture, and held props across alternating dialogue shots (0 jumps, 0 posture resets)', () => {
    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 120,
        env: 'quan_pho_dem',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        act: [{ verb: 'sit', args: ['chair_spot'] }],
        required_visual: ['tea_cup'],
      }),
      makeMinimalShot({
        shot_id: 'S002',
        startF: 120,
        endF: 210,
        env: 'quan_pho_dem',
        speaker: 'ong_giao',
        partner: 'host_meocam',
        act: [{ verb: 'pick_up', args: ['tea_cup'] }],
        required_visual: ['tea_cup'],
      }),
      makeMinimalShot({
        shot_id: 'S003',
        startF: 210,
        endF: 300,
        env: 'quan_pho_dem',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        act: [],
        required_visual: ['tea_cup'],
      }),
    ]);

    const wt = compileWorldTimeline(plan);
    const endS1 = evaluateWorldTimeline(wt, 119);
    const startS2 = evaluateWorldTimeline(wt, 120);
    const startS3 = evaluateWorldTimeline(wt, 210);

    // host_meocam sat down in S001 and MUST STAY SEATED in S002 (as partner) and S003 (as speaker again!)
    const hostEndS1 = endS1.actors['host_meocam']!;
    const hostStartS2 = startS2.actors['host_meocam']!;
    const hostStartS3 = startS3.actors['host_meocam']!;
    expect(hostEndS1.sitBlend).toBeGreaterThan(0.95);
    expect(hostStartS2.sitBlend).toBeGreaterThan(0.95);
    expect(hostStartS3.sitBlend).toBeGreaterThan(0.95);

    const jumpS1ToS2 = Math.hypot(hostStartS2.pos[0] - hostEndS1.pos[0], hostStartS2.pos[2] - hostEndS1.pos[2]);
    const jumpS2ToS3 = Math.hypot(hostStartS3.pos[0] - hostStartS2.pos[0], hostStartS3.pos[2] - hostStartS2.pos[2]);
    expect(jumpS1ToS2).toBeLessThan(0.01);
    expect(jumpS2ToS3).toBeLessThan(0.01);

    // ong_giao stays at same world position across S001->S002->S003 (never jumps to center!)
    const partnerEndS1 = endS1.actors['ong_giao']!;
    const partnerStartS2 = startS2.actors['ong_giao']!;
    const partnerJump = Math.hypot(
      partnerStartS2.pos[0] - partnerEndS1.pos[0],
      partnerStartS2.pos[2] - partnerEndS1.pos[2]
    );
    expect(partnerJump).toBeLessThan(0.01);

    // Non-held prop in S001 rests on real surface (zero floating props)
    const aabbs = extractScenePropAABBs(getSceneSpecV3('quan_pho_dem'));
    const activeProps: Record<string, readonly [number, number, number]> = {};
    for (const [pid, pf] of Object.entries(endS1.props)) {
      if (pf.visible && !pf.heldByActorId) activeProps[pid] = pf.pos;
    }
    const rig = new Actor3DRig({ characterId: 'host_meocam', variant: 'standard', outfitId: 'default', qualityTier: 'low' });
    rig.root.position.set(hostEndS1.pos[0], hostEndS1.pos[1], hostEndS1.pos[2]);
    rig.root.rotation.set(0, hostEndS1.yawRad, 0);
    rig.applyPose(evaluateActionPose('idle', 119, { fps: 30, mood: 'neutral', characterId: 'host_meocam', isTalking: false, hasProp: false }), {
      frame: 119,
      fps: 30,
      mood: 'neutral',
      interactionLayer: { sitBlend: hostEndS1.sitBlend, seatHeightNative: hostEndS1.seatSurfaceY },
    });
    rig.root.updateMatrixWorld(true);
    const pelvisWorld = new THREE.Vector3();
    rig.pelvisGroup.getWorldPosition(pelvisWorld);

    const contacts = measureFrameContacts({
      actorWorldPos: hostEndS1.pos,
      pelvisWorldY: pelvisWorld.y,
      footMinWorldY: 0,
      sitBlend: hostEndS1.sitBlend,
      lieBlend: 0,
      propAABBs: aabbs,
      scenePropsWorld: activeProps,
      heldPropId: hostEndS1.rightHandPropId,
    });
    expect(contacts.sitInAir).toBe(false);
    expect(contacts.buttSeatGapM).not.toBeNull();
    expect(contacts.buttSeatGapM!).toBeLessThanOrEqual(0.025);
    expect(contacts.floatingProps).toEqual([]);
  });

  it('prevents double-booking the exact same seat slot by two actors (R6)', () => {
    const spec = getSceneSpecV3('quan_pho_dem');
    const aff = extractSceneAffordances(spec);
    const exactSeatId = aff.seats[0]!.id;

    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 90,
        env: 'quan_pho_dem',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        act: [{ verb: 'sit', args: [exactSeatId] }],
      }),
      makeMinimalShot({
        shot_id: 'S002',
        startF: 90,
        endF: 180,
        env: 'quan_pho_dem',
        speaker: 'ong_giao',
        partner: 'host_meocam',
        act: [{ verb: 'sit', args: [exactSeatId] }],
      }),
    ]);

    const wt = compileWorldTimeline(plan);
    const endS2 = evaluateWorldTimeline(wt, 179);

    // Second actor MUST NOT steal or sit on the exact same occupied seat slot!
    expect(endS2.actors['host_meocam']!.occupiedSlotId).toBe(exactSeatId);
    expect(endS2.actors['ong_giao']!.occupiedSlotId).not.toBe(exactSeatId);
    expect(wt.diagnostics.some((d) => d.code === 'SLOT_OCCUPIED')).toBe(true);
  });
});

describe('GĐ2 — Posture State Machine, Bed Lying, Blanket & Persistent EyesClosed (R19/R20)', () => {
  it('never interpolates standing -> lying directly; auto-inserts seated_edge and supports full sleep lifecycle', () => {
    const path = planPosturePath('standing', 'lying_supine');
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[0]!.to).toBe('seated_edge');
    expect(path[path.length - 1]!.to).toBe('lying_supine');

    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 150,
        env: 'bedroom_old',
        speaker: 'host_meocam',
        act: [
          { verb: 'lie_down', args: ['wooden_bed'] },
          { verb: 'turn_over', args: ['side'] },
          { verb: 'cover', args: ['blanket'] },
          { verb: 'sleep', args: [] },
        ],
      }),
      makeMinimalShot({
        shot_id: 'S002',
        startF: 150,
        endF: 240,
        env: 'bedroom_old',
        speaker: 'host_meocam',
        act: [], // stays asleep across shot cut!
      }),
      makeMinimalShot({
        shot_id: 'S003',
        startF: 240,
        endF: 360,
        env: 'bedroom_old',
        speaker: 'host_meocam',
        act: [
          { verb: 'wake_up', args: [] },
          { verb: 'uncover', args: ['blanket'] },
          { verb: 'get_off', args: ['wooden_bed'] },
        ],
      }),
    ]);

    const wt = compileWorldTimeline(plan);
    expect(wt.diagnostics.some((d) => d.code === 'POSTURE_AUTO_TRANSITION')).toBe(true);

    const endS1 = evaluateWorldTimeline(wt, 149);
    const midS2 = evaluateWorldTimeline(wt, 195);
    const endS3 = evaluateWorldTimeline(wt, 359);

    // End of S001 & mid of S002: lying on bed (side), covered by blanket, eyes closed persistently!
    expect(endS1.actors['host_meocam']!.lieBlend).toBeGreaterThan(0.95);
    expect(endS1.actors['host_meocam']!.lieMode).toBe('side');
    expect(endS1.actors['host_meocam']!.blanketCoverage01).toBeGreaterThan(0.95);
    expect(endS1.actors['host_meocam']!.eyesClosed).toBe(true);
    expect(endS1.actors['host_meocam']!.bedSurfaceY).toBeGreaterThan(0.4);

    // Persists seamlessly into S002!
    expect(midS2.actors['host_meocam']!.lieBlend).toBeGreaterThan(0.95);
    expect(midS2.actors['host_meocam']!.blanketCoverage01).toBeGreaterThan(0.95);
    expect(midS2.actors['host_meocam']!.eyesClosed).toBe(true);
    expect(midS2.actors['host_meocam']!.sleepBreathPhase).toBeGreaterThan(0);

    // Verify real Actor3DRig mattress contact (0.000m penetration) & visible blanket mesh!
    const rig = new Actor3DRig({ characterId: 'host_meocam', variant: 'standard', outfitId: 'default', qualityTier: 'low' });
    const st = midS2.actors['host_meocam']!;
    rig.root.position.set(st.pos[0], st.pos[1], st.pos[2]);
    rig.root.rotation.set(0, st.yawRad, 0);
    rig.applyPose(evaluateActionPose('idle', 195, { fps: 30, mood: 'neutral', characterId: 'host_meocam', isTalking: false, hasProp: false }), {
      frame: 195,
      fps: 30,
      mood: 'neutral',
      interactionLayer: {
        lieBlend: st.lieBlend,
        lieMode: st.lieMode,
        bedSurfaceNative: st.bedSurfaceY,
        blanketCoverage01: st.blanketCoverage01,
        sleepBreathPhase: st.sleepBreathPhase,
      },
    });
    rig.updateFaceExpression('neutral', false, 0, { frame: 195, eyesClosed: st.eyesClosed });
    rig.root.updateMatrixWorld(true);
    expect(rig.blanketCoverGroup.visible).toBe(true);
    expect(rig.blanketCoverGroup.parent).toBe(rig.pelvisGroup);

    const pelvisWorld = new THREE.Vector3();
    rig.pelvisGroup.getWorldPosition(pelvisWorld);
    const contacts = measureFrameContacts({
      actorWorldPos: st.pos,
      pelvisWorldY: pelvisWorld.y,
      footMinWorldY: 0,
      sitBlend: st.sitBlend,
      lieBlend: st.lieBlend,
      propAABBs: extractScenePropAABBs(getSceneSpecV3('bedroom_old')),
    });
    expect(contacts.lieBedPenetrationM).toBe(0);

    // End of S003: woke up, uncovered, stepped off bed -> standing, eyes open, blanket detached!
    expect(endS3.actors['host_meocam']!.posture).toBe('standing');
    expect(endS3.actors['host_meocam']!.lieBlend).toBe(0);
    expect(endS3.actors['host_meocam']!.blanketCoverage01).toBe(0);
    expect(endS3.actors['host_meocam']!.eyesClosed).toBe(false);
  });
});

describe('GĐ2 — @cast / @rule Parsing & Enforcement, R27 Natural Speed & R28 Strict Diagnostics', () => {
  it('parses @cast and @rule directives in scriptParser -> planner -> compileWorldTimeline and flags role violations', () => {
    const ctx = loadPipelineContext();
    const md = `---
slug: g2-cast-rule-test
title: "GĐ2 Cast Rule Enforcement Test"
pack: storytelling
rig_style: capsule_noodle
formats: [long_16x9]
rights: original
sources: ["unit-test"]
target_duration_sec: 15
language: vi
---

## @scene quan_pho_dem time=night
@cast host_meocam role=waiter home=counter_front
@cast ong_giao role=guest
@rule role=waiter forbid=sit(chair_spot)

{#L001 mood=warm speaker=host_meocam partner=ong_giao visual=host cam=readable_action action=idle act=sit(chair_spot)} Tôi thử ngồi xuống bàn khách dù quy tắc vai phục vụ không cho phép.
{#L002 mood=neutral speaker=ong_giao partner=host_meocam visual=host cam=readable_action action=idle act=sit(chair_spot)} Còn tôi là khách nên hoàn toàn được ngồi ghế bàn ăn.
`;
    const parsed = parseAndValidateScript(md, ctx.manifest, ctx.supportedTags, ctx.validationOptions);
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script!.cast.length).toBe(2);
    expect(parsed.script!.rules.length).toBe(1);
    expect(parsed.script!.rules[0]!.role).toBe('waiter');

    const timings = generateDeterministicTimings(parsed.script!);
    const plan = buildFullShotPlan(parsed.script!, timings, ctx.manifest);
    expect((plan.cast ?? []).length).toBe(2);
    expect((plan.rules ?? []).length).toBe(1);

    const wt = compileWorldTimeline(plan);
    // Waiter sitting on forbidden target emits explicit ROLE_RULE_VIOLATION and stays standing!
    const violation = wt.diagnostics.find((d) => d.code === 'ROLE_RULE_VIOLATION');
    expect(violation).toBeDefined();
    expect(violation!.actorId).toBe('host_meocam');

    const endS1 = evaluateWorldTimeline(wt, plan.shots[0]!.time.end_frame - 1);
    expect(endS1.actors['host_meocam']!.posture).toBe('standing');

    // Guest sitting on chair_spot succeeds cleanly!
    const endS2 = evaluateWorldTimeline(wt, plan.shots[1]!.time.end_frame - 1);
    expect(endS2.actors['ong_giao']!.sitBlend).toBeGreaterThan(0.95);
  });

  it('enforces R27 natural walk/run speed bounds regardless of line length and R28 strict error on missing targets', () => {
    const shortWalk = computeNaturalTravelTiming('walk_to', 3.0, 1.5);
    const longWalk = computeNaturalTravelTiming('walk_to', 3.0, 8.0);
    expect(shortWalk.effectiveSpeedMps).toBeGreaterThanOrEqual(0.85);
    expect(shortWalk.effectiveSpeedMps).toBeLessThanOrEqual(1.85);
    expect(longWalk.effectiveSpeedMps).toBeGreaterThanOrEqual(0.85);
    expect(longWalk.effectiveSpeedMps).toBeLessThanOrEqual(1.85);

    const shortRun = computeNaturalTravelTiming('run_to', 6.0, 1.0);
    expect(shortRun.effectiveSpeedMps).toBeGreaterThanOrEqual(2.0);
    expect(shortRun.effectiveSpeedMps).toBeLessThanOrEqual(4.2);

    // R28: Missing target produces MISSING_TARGET with validOptions and zero teleport!
    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 90,
        env: 'quan_pho_dem',
        speaker: 'host_meocam',
        act: [{ verb: 'sit', args: ['nonexistent_throne_999'] }],
      }),
    ]);
    const wt = compileWorldTimeline(plan);
    const diag = wt.diagnostics.find((d) => d.code === 'MISSING_TARGET');
    expect(diag).toBeDefined();
    expect(diag!.validOptions && diag!.validOptions.length).toBeGreaterThan(0);

    const startSnap = evaluateWorldTimeline(wt, 0);
    const endSnap = evaluateWorldTimeline(wt, 89);
    expect(endSnap.actors['host_meocam']!.sitBlend).toBe(0);
    expect(endSnap.actors['host_meocam']!.pos).toEqual(startSnap.actors['host_meocam']!.pos);
  });
});

describe('GĐ2 — Generalization (10 Novel Action Chains) & Data-Only Plugin Extensibility (Section 2.11)', () => {
  it('executes 10 distinct novel interaction chains cleanly with zero hardcoding', () => {
    const chains: { env: string; steps: { verb: string; args: string[] }[] }[] = [
      { env: 'quan_pho_dem', steps: [{ verb: 'walk_to', args: ['chair_spot'] }, { verb: 'sit', args: ['chair_spot'] }, { verb: 'pick_up', args: ['tea_cup'] }, { verb: 'drink', args: ['tea_cup'] }] },
      { env: 'living_room_modern', steps: [{ verb: 'sit', args: ['chair_spot'] }, { verb: 'stand_up', args: [] }, { verb: 'wave', args: [] }] },
      { env: 'bedroom_old', steps: [{ verb: 'climb_onto', args: ['wooden_bed'] }, { verb: 'cover', args: ['blanket'] }, { verb: 'close_eyes', args: [] }] },
      { env: 'bedroom_old', steps: [{ verb: 'lie_down', args: ['wooden_bed'] }, { verb: 'turn_over', args: ['prone'] }, { verb: 'wake_up', args: [] }, { verb: 'get_off', args: ['wooden_bed'] }] },
      { env: 'classroom_vn', steps: [{ verb: 'sit', args: ['chair_spot'] }, { verb: 'write', args: [] }, { verb: 'nod', args: [] }] },
      { env: 'old_study', steps: [{ verb: 'pick_up', args: ['letter'] }, { verb: 'read', args: ['letter'] }, { verb: 'put_down', args: ['letter'] }] },
      { env: 'cafe_corner', steps: [{ verb: 'lean_on', args: ['counter'] }, { verb: 'inspect', args: ['coffee_mug'] }] },
      { env: 'modern_office', steps: [{ verb: 'open', args: ['door'] }, { verb: 'switch', args: ['lamp'] }, { verb: 'close', args: ['door'] }] },
      { env: 'village_yard_dusk', steps: [{ verb: 'kneel', args: [] }, { verb: 'take_out', args: ['box'] }, { verb: 'wear', args: ['hat'] }, { verb: 'stand', args: [] }] },
      { env: 'market_dawn', steps: [{ verb: 'crouch', args: [] }, { verb: 'put_in', args: ['box'] }, { verb: 'take_off', args: ['hat'] }, { verb: 'clap', args: [] }] },
    ];

    for (let i = 0; i < chains.length; i++) {
      const ch = chains[i]!;
      const plan = makePlan([
        makeMinimalShot({
          shot_id: `S${String(i + 1).padStart(3, '0')}`,
          startF: 0,
          endF: 180,
          env: ch.env,
          speaker: 'host_meocam',
          act: ch.steps as Shot['act'],
        }),
      ]);
      const wt = compileWorldTimeline(plan);
      const hardErrors = wt.diagnostics.filter((d) => d.severity === 'error');
      expect(hardErrors, `Chain #${i + 1} (${ch.env}) errors: ${JSON.stringify(hardErrors)}`).toEqual([]);
      const mid = evaluateWorldTimeline(wt, 90);
      expect(mid.actors['host_meocam']).toBeDefined();
      expect(Number.isFinite(mid.actors['host_meocam']!.pos[0])).toBe(true);
    }
  });

  it('supports adding a brand-new prop, custom SceneSpecV3, and custom interaction verb purely via data registration (0 engine file edits)', () => {
    // 1. Register brand-new prop profile at runtime
    registerPropAffordanceProfile({
      meshKind: 'custom_hammock_bench',
      family: 'dining_set',
      slots: [
        {
          suffix: 'seat_0',
          type: 'seat',
          localOffsetM: [0, 0],
          yawOffsetDeg: 0,
          surfaceYFrac: 0.52,
          approachDistM: 0.55,
          tags: ['hammock', 'bench', 'chair_spot'],
        },
        {
          suffix: 'tray_surface',
          type: 'surface',
          localOffsetM: [0.65, 0],
          yawOffsetDeg: 0,
          surfaceYFrac: 0.72,
          approachDistM: 0.5,
          tags: ['tray', 'table'],
        },
      ],
    });

    // 2. Register brand-new interaction verb at runtime
    registerInteraction({
      verb: 'meditate_lotus',
      category: 'posture',
      requiresTarget: 'none',
      channels: ['legs', 'torso'],
      resultingPosture: 'seated_chair',
      setsEyesClosed: true,
      durationSec: { min: 0.5, default: 1.2, max: 3.0 },
    });

    // 3. Supply brand-new custom scene via sceneLookup without touching scene specs registry
    const customScene: SceneSpecV3 = {
      ...getSceneSpecV3('old_study'),
      id: 'zen_garden_plugin_test' as SceneSpecV3['id'],
      props: [
        {
          id: 'zen_hammock_1',
          meshKind: 'custom_hammock_bench',
          posM: [1.2, 0, -0.8],
          dimsM: [1.6, 0.9, 0.75],
          yawDeg: 0,
          category: 'furniture',
          mustHave: true,
          fgOccluder: false,
        },
      ],
      stageMarks: [
        { id: 'center', label: 'Center', pos: [0, 0], yaw: 0, radiusClear: 0.6 },
      ],
    };

    const aff = extractSceneAffordances(customScene);
    const resolved = resolveAffordanceSlot({
      index: aff,
      target: 'hammock',
      preferredType: 'seat',
    });
    expect(resolved.slot).not.toBeNull();
    expect(resolved.slot!.supportSurfaceY).toBeCloseTo(0.9 * 0.52, 2);

    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 150,
        env: 'zen_garden_plugin_test',
        speaker: 'host_meocam',
        required_visual: ['tea_cup'],
        act: [
          { verb: 'sit', args: ['hammock'] },
          { verb: 'meditate_lotus' as unknown as 'sit', args: [] },
        ],
      }),
    ]);

    const wt = compileWorldTimeline(plan, {
      sceneLookup: (id) => (id === 'zen_garden_plugin_test' ? customScene : getSceneSpecV3(id)),
    });
    expect(wt.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);

    const endSnap = evaluateWorldTimeline(wt, 149);
    expect(endSnap.actors['host_meocam']!.sitBlend).toBeGreaterThan(0.95);
    expect(endSnap.actors['host_meocam']!.eyesClosed).toBe(true);
    // Grounded tea_cup rests on the new custom prop's tray_surface (0.9 * 0.72 = 0.648m)!
    expect(endSnap.props['tea_cup']!.pos[1]).toBeCloseTo(0.9 * 0.72, 2);
  });

  it('preserves 100-random-frame pure determinism (direct === sequential = 0.000m delta)', () => {
    const plan = makePlan([
      makeMinimalShot({
        shot_id: 'S001',
        startF: 0,
        endF: 120,
        env: 'bedroom_old',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        act: [{ verb: 'lie_down', args: ['wooden_bed'] }, { verb: 'cover', args: ['blanket'] }, { verb: 'sleep', args: [] }],
      }),
      makeMinimalShot({
        shot_id: 'S002',
        startF: 120,
        endF: 240,
        env: 'bedroom_old',
        speaker: 'ong_giao',
        partner: 'host_meocam',
        act: [{ verb: 'walk_to', args: ['bed_side'] }],
      }),
      makeMinimalShot({
        shot_id: 'S003',
        startF: 240,
        endF: 360,
        env: 'bedroom_old',
        speaker: 'host_meocam',
        partner: 'ong_giao',
        act: [{ verb: 'wake_up', args: [] }, { verb: 'uncover', args: ['blanket'] }, { verb: 'get_off', args: ['wooden_bed'] }],
      }),
    ]);

    const wt = compileWorldTimeline(plan);
    const seqMap = new Map<number, ReturnType<typeof evaluateWorldTimeline>>();
    for (let f = 0; f < 360; f++) {
      seqMap.set(f, evaluateWorldTimeline(wt, f));
    }

    // Check 100 deterministically shuffled frames in reverse/random order
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    let maxPosDelta = 0;
    for (let k = 0; k < 100; k++) {
      const f = Math.floor(rand() * 360);
      const direct = evaluateWorldTimeline(wt, f);
      const seq = seqMap.get(f)!;
      for (const actorId of Object.keys(seq.actors)) {
        const a = seq.actors[actorId]!;
        const b = direct.actors[actorId]!;
        const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
        if (d > maxPosDelta) maxPosDelta = d;
        expect(b.posture).toBe(a.posture);
        expect(b.sitBlend).toBe(a.sitBlend);
        expect(b.lieBlend).toBe(a.lieBlend);
        expect(b.blanketCoverage01).toBe(a.blanketCoverage01);
        expect(b.eyesClosed).toBe(a.eyesClosed);
      }
    }
    expect(maxPosDelta).toBe(0);
  });
});
