import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CinematicCameraController,
  classifyShotTransition,
  resolveActiveCameraBeat,
} from '../src/engine/CinematicCameraController';
import { solveDynamicBoundingBoxFraming } from '../src/engine/CameraRig3D';
import { evaluateRolledPropTrajectory } from '../src/engine/physics/ThrowPhysics3D';
import {
  evaluateObjectCollisions,
  evaluatePathMotion,
} from '../src/engine/physics/PathTrafficPhysics3D';
import { applyStatefulSubPartAnimation } from '../src/engine/props/DiegeticSurface3D';
import { ParticleFX3D } from '../src/engine/fx/ParticleFX3D';
import { resolveAssetWorldAnchors } from '../src/engine/interaction/propAnchors';
import { evaluateInteractionSequence, parseActChain } from '../src/engine/interaction/verbs';
import { Actor3DRig } from '../src/engine/Actor3D';
import { evaluateActionPose } from '../src/engine/actions';
import { assertCharacterGrounded, buildCharacter, HOST_DEFAULT_SPEC } from '../src/character';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import { runNineGateQa } from '../../pipeline/qaEngine';
import { buildRuntimePackManifest, createDefaultProjectWorkspace } from '../../src/studio/projectRegistry';
import { BUILTIN_STUDIO_ASSETS, mergeAssetCatalog } from '../../src/studio/assetLibrary';
import { buildAssetMesh3D } from '../../src/studio/assetMesh3D';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { ENDLESS_HIGHWAY_SPEC } from '../../src/scene/specs/endless_highway';
import { resolveShotTransition } from '../../src/studio/sceneTransition';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxJson from '../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import demoRaw from '../../episodes/cinematic-interaction-demo/script.md?raw';
import spikeShowcaseRaw from '../../episodes/spike-style-showcase/script.md?raw';
import capsuleShowcaseRaw from '../../episodes/capsule-explainer-showcase/script.md?raw';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const KNOWN_OBJECT_IDS = new Set<string>(mergeAssetCatalog([]).map((a) => a.assetId));

describe('Universal Cinematography & Physical Interaction Upgrades', () => {
  it('honors ShotFraming presets (extreme_close_up < close_up < medium_shot < wide_shot) and prop-height framing', () => {
    const base = {
      intent: 'readable_action' as const,
      aspect: '16x9' as const,
      subjectFeetWorld: [0, 0, 0] as const,
      headTopWorldY: 1.72,
      headRadiusM: 0.22,
      subjectYawRad: 0,
    };

    const ecu = solveDynamicBoundingBoxFraming({ ...base, framing: 'extreme_close_up' });
    const cu = solveDynamicBoundingBoxFraming({ ...base, framing: 'close_up' });
    const med = solveDynamicBoundingBoxFraming({ ...base, framing: 'medium_shot' });
    const wide = solveDynamicBoundingBoxFraming({ ...base, framing: 'wide_shot' });

    const distOf = (p: readonly [number, number, number], t: readonly [number, number, number]) =>
      Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]);

    expect(distOf(ecu.position, ecu.target)).toBeLessThan(distOf(cu.position, cu.target));
    expect(distOf(cu.position, cu.target)).toBeLessThan(distOf(med.position, med.target));
    expect(distOf(med.position, med.target)).toBeLessThan(distOf(wide.position, wide.target));

    // Prop-height framing frames low ground prop (y ~ 0.16..0.35m) instead of empty character headroom (y ~ 1.1m)
    const propLow = solveDynamicBoundingBoxFraming({
      intent: 'low_angle',
      aspect: '16x9',
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 0.34,
      headRadiusM: 0.16,
      subjectYawRad: 0,
      targetIsProp: true,
      targetHeightM: 0.34,
    });
    expect(propLow.target[1]).toBeLessThan(0.45);
    expect(propLow.position[1]).toBeLessThan(0.75);
  });

  it('supports crane_up dolly lift, live spring follow-tracking, impactShakeImpulse, and tight<->wide INSTANT_CUT', () => {
    // Tight <-> Wide framing transition triggers clean INSTANT_CUT even for same speaker
    const cutCheck = classifyShotTransition(
      {
        shotId: 'S1',
        env: 'forest_clearing',
        speaker: 'host_meocam',
        intent: 'readable_action',
        cameraParams: { framing: 'wide_shot' },
      },
      {
        shotId: 'S2',
        env: 'forest_clearing',
        speaker: 'host_meocam',
        intent: 'readable_action',
        cameraParams: { framing: 'close_up' },
      }
    );
    expect(cutCheck.mode).toBe('INSTANT_CUT');

    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
    const ctrl = new CinematicCameraController();

    // Crane-up should smoothly elevate camera Y over shot duration
    const f0 = ctrl.evaluateAndApply(cam, {
      shotId: 'CRANE_1',
      env: 'forest_clearing',
      aspect: '16x9',
      intent: 'establishing_wide',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 60,
      globalFrame: 0,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.72,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      cameraParams: { dolly: 'crane_up' },
    });
    let fEnd = f0;
    for (let f = 1; f <= 60; f++) {
      fEnd = ctrl.evaluateAndApply(cam, {
        shotId: 'CRANE_1',
        env: 'forest_clearing',
        aspect: '16x9',
        intent: 'establishing_wide',
        speaker: 'host_meocam',
        shotLocalFrame: f,
        shotTotalFrames: 60,
        globalFrame: f,
        fps: 30,
        subjectFeetWorld: [0, 0, 0],
        headTopWorldY: 1.72,
        headRadiusM: 0.22,
        subjectYawRad: 0,
        cameraParams: { dolly: 'crane_up' },
      });
    }
    expect(fEnd.position[1]).toBeGreaterThan(f0.position[1] + 0.5);

    // Live spring tracking should follow a rolling ground prop smoothly across X
    ctrl.reset();
    const t0 = ctrl.evaluateAndApply(cam, {
      shotId: 'TRACK_1',
      env: 'forest_clearing',
      aspect: '16x9',
      intent: 'low_angle',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 60,
      globalFrame: 100,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 0.34,
      headRadiusM: 0.16,
      subjectYawRad: 0,
      targetWorldOverride: [0, 0, 0],
      targetIsProp: true,
      targetHeightM: 0.34,
      liveTrackWorld: [0, 0.16, 0],
    });
    let tLast = t0;
    for (let f = 1; f <= 45; f++) {
      const propX = (f / 45) * 2.4;
      tLast = ctrl.evaluateAndApply(cam, {
        shotId: 'TRACK_1',
        env: 'forest_clearing',
        aspect: '16x9',
        intent: 'low_angle',
        speaker: 'host_meocam',
        shotLocalFrame: f,
        shotTotalFrames: 60,
        globalFrame: 100 + f,
        fps: 30,
        subjectFeetWorld: [0, 0, 0],
        headTopWorldY: 0.34,
        headRadiusM: 0.16,
        subjectYawRad: 0,
        targetWorldOverride: [propX, 0, 0],
        targetIsProp: true,
        targetHeightM: 0.34,
        liveTrackWorld: [propX, 0.16, 0],
        impactShakeImpulse: f === 30 ? 0.6 : 0,
      });
    }
    expect(tLast.target[0]).toBeGreaterThan(t0.target[0] + 1.2);
    expect(tLast.position[0]).toBeGreaterThan(t0.position[0] + 0.6);
  });

  it('evaluates deterministic ground-rolling physics with exact floor contact and distance-based angular spin', () => {
    const start = evaluateRolledPropTrajectory({
      startPos: [0, 0, 0],
      targetPos: [2.0, 0, 0],
      rollU: 0,
      propRadiusM: 0.16,
      surfaceY: 0,
    });
    const mid = evaluateRolledPropTrajectory({
      startPos: [0, 0, 0],
      targetPos: [2.0, 0, 0],
      rollU: 0.5,
      propRadiusM: 0.16,
      surfaceY: 0,
    });
    const end = evaluateRolledPropTrajectory({
      startPos: [0, 0, 0],
      targetPos: [2.0, 0, 0],
      rollU: 1,
      propRadiusM: 0.16,
      surfaceY: 0,
    });

    expect(start.position.x).toBeCloseTo(0, 3);
    expect(mid.position.x).toBeGreaterThan(1.0); // friction deceleration covers >50% in first half
    expect(end.position.x).toBeCloseTo(2.0, 3);
    expect(end.position.y).toBeCloseTo(0.16, 3);
    expect(end.phase).toBe('settled');
    // True no-slip rolling angle: theta = distance / radius = 2.0 / 0.16 = 12.5 rad
    expect(end.rotationEuler[0]).toBeCloseTo(2.0 / 0.16, 2);
  });

  it('executes all 6 new universal verbs + auto-crouch low ground pickup + two-handed throw catch', () => {
    const common = {
      shotStartFrame: 0,
      shotEndFrame: 60,
      stageMarks: { center: [0, 0, 0] as const, partner: [2.0, 0, 0] as const },
      propScenePositions: {
        prop_soccer_ball: [0.35, 0.16, 0.4] as const,
        prop_ammo_crate: [-0.8, 0.45, -0.3] as const,
      },
      partnerPos: [2.0, 0, 0] as const,
      actorWorldScale: 1.0,
    };

    // 1. Auto-crouch on low ground pick_up
    const lowPick = evaluateInteractionSequence({
      ...common,
      frame: 22,
      steps: parseActChain('pick_up(prop_soccer_ball)'),
    });
    expect(lowPick.crouchBlend).toBeGreaterThan(0.35);
    expect(lowPick.rightArmIK).not.toBeNull();

    // 2. roll -> drives ground trajectory & spin
    const rollMid = evaluateInteractionSequence({
      ...common,
      frame: 42,
      steps: parseActChain('roll(prop_soccer_ball,partner)'),
    });
    expect(rollMid.thrownPropId).toBe('prop_soccer_ball');
    expect(rollMid.thrownPropWorldPos).not.toBeNull();
    expect(Math.abs(rollMid.thrownPropRotEuler?.[0] ?? 0)).toBeGreaterThan(1.0);

    // 3. inspect -> uses BOTH hands (rightArmIK & leftArmIK)
    const inspectMid = evaluateInteractionSequence({
      ...common,
      frame: 30,
      steps: parseActChain('inspect(tea_cup)'),
    });
    expect(inspectMid.holdingPropId).toBe('tea_cup');
    expect(inspectMid.rightArmIK).not.toBeNull();
    expect(inspectMid.leftArmIK).not.toBeNull();

    // 4. strike -> triggers impact_star + impactShakeImpulse at impact window
    const strikeHit = evaluateInteractionSequence({
      ...common,
      frame: 34,
      steps: parseActChain('strike(wooden_club,prop_ammo_crate)'),
    });
    expect(strikeHit.triggeredFx).toContain('impact_star');
    expect(strikeHit.impactShakeImpulse).toBeGreaterThan(0.15);

    // 5. hide_behind + peek
    const hideMid = evaluateInteractionSequence({
      ...common,
      frame: 36,
      steps: parseActChain('hide_behind(prop_ammo_crate)'),
    });
    expect(hideMid.crouchBlend).toBeGreaterThan(0.5);
    expect(hideMid.actorPosition.x).toBeLessThan(-0.4);

    const peekMid = evaluateInteractionSequence({
      ...common,
      frame: 28,
      steps: parseActChain('peek(partner)'),
    });
    expect(peekMid.crouchBlend).toBeGreaterThan(0.15);
    expect(Math.abs(peekMid.headTiltZ)).toBeGreaterThan(0.05);

    // 6. fall_over -> transitions to lieBlend + impact shake & dizzy_stars
    const fallHit = evaluateInteractionSequence({
      ...common,
      frame: 40,
      steps: parseActChain('fall_over()'),
    });
    expect(fallHit.lieBlend).toBeGreaterThan(0.6);
    expect(fallHit.triggeredFx).toContain('dizzy_stars');
    expect(fallHit.impactShakeImpulse).toBeGreaterThan(0.05);

    // 7. Reciprocal throw catch uses BOTH hands on partner
    const throwCatch = evaluateInteractionSequence({
      ...common,
      frame: 52,
      steps: parseActChain('throw(canteen_bottle,partner)'),
    });
    expect(throwCatch.partnerState?.rightArmIK).not.toBeNull();
    expect(throwCatch.partnerState?.leftArmIK).not.toBeNull();
  });

  it('adapts seated leg angles on low stools so feet stay above floor without sinking underground', () => {
    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'default',
      variant: 'standard',
      qualityTier: 'high',
    });
    const idlePose = evaluateActionPose('idle', 0, {
      fps: 30,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: false,
    });

    // Sit on a very low stool (0.24 native units)
    actor.applyPose(idlePose, {
      frame: 0,
      fps: 30,
      mood: 'neutral',
      interactionLayer: {
        sitBlend: 1,
        seatHeightNative: 0.24,
      },
    });
    actor.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(actor.root);
    // Feet must not sink significantly underground (allow small -0.04m outsole tolerance)
    expect(box.min.y).toBeGreaterThan(-0.06);
  });

  it('parses and plans the universal cinematography & physical interaction demo episode with zero errors', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const parsed = parseAndValidateScript(
      demoRaw,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.lines).toHaveLength(7);

    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    const shorts = buildShortShotPlans(parsed.script!, timings, runtime);

    expect(fullPlan.shots.length).toBeGreaterThanOrEqual(7);
    expect(shorts.length).toBe(1);
    expect(parsed.script!.lines[0]?.camera_params?.dolly).toBe('crane_up');
    expect(parsed.script!.lines[1]?.camera_params?.track).toBe('prop_soccer_ball');
    expect(parsed.script!.lines[1]?.act?.map((s) => s.verb)).toEqual(['roll']);
    expect(parsed.script!.lines[2]?.act?.map((s) => s.verb)).toEqual(['pick_up', 'inspect']);
    expect(parsed.script!.lines[4]?.act?.map((s) => s.verb)).toEqual(['hide_behind', 'peek']);
    expect(parsed.script!.lines[5]?.act?.map((s) => s.verb)).toEqual(['strike']);
    expect(parsed.script!.lines[6]?.act?.map((s) => s.verb)).toEqual(['fall_over']);
  });

  it('supports interior, POV, and macro camera modes, rigid vehicle mounting, and multi-beat rapid cuts inside 1 shot', () => {
    const beatParams = {
      beats: [
        { at: 0.0, camera_intent: 'establishing_wide' as const },
        { at: 0.4, camera_intent: 'reaction' as const, cam_mode: 'interior' as const },
        { at: 0.75, camera_intent: 'insert' as const, cam_mode: 'macro' as const, cam_target: 'vehicle_sedan_car' },
      ],
    };

    const b0 = resolveActiveCameraBeat('readable_action', beatParams, 0.1);
    const b1 = resolveActiveCameraBeat('readable_action', beatParams, 0.5);
    const b2 = resolveActiveCameraBeat('readable_action', beatParams, 0.85);
    expect(b0.beatIndex).toBe(0);
    expect(b0.intent).toBe('establishing_wide');
    expect(b1.beatIndex).toBe(1);
    expect(b1.cameraParams?.cam_mode).toBe('interior');
    expect(b2.beatIndex).toBe(2);
    expect(b2.cameraParams?.cam_mode).toBe('macro');
    expect(b2.cameraParams?.cam_target).toBe('vehicle_sedan_car');

    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 100);
    const ctrl = new CinematicCameraController();

    // Interior mode places camera tightly inside cabin (< 1.5m from subject) without exterior push-out
    const interiorEval = ctrl.evaluateAndApply(cam, {
      shotId: 'INT_1',
      env: 'market_edge',
      aspect: '16x9',
      intent: 'reaction',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 60,
      globalFrame: 0,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.45,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      cameraParams: { cam_mode: 'interior', mount: 'vehicle_sedan_car' },
      mountAnchorWorld: [0, 0, 0],
      mountYawRad: 0,
    });
    const distInterior = Math.hypot(
      interiorEval.position[0] - interiorEval.target[0],
      interiorEval.position[1] - interiorEval.target[1],
      interiorEval.position[2] - interiorEval.target[2]
    );
    expect(distInterior).toBeLessThan(1.5);

    // Rigid mount translates camera rigidly as vehicle advances +2.5m on X
    const movedEval = ctrl.evaluateAndApply(cam, {
      shotId: 'INT_1',
      env: 'market_edge',
      aspect: '16x9',
      intent: 'reaction',
      speaker: 'host_meocam',
      shotLocalFrame: 30,
      shotTotalFrames: 60,
      globalFrame: 30,
      fps: 30,
      subjectFeetWorld: [2.5, 0, 0],
      headTopWorldY: 1.45,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      cameraParams: { cam_mode: 'interior', mount: 'vehicle_sedan_car' },
      mountAnchorWorld: [2.5, 0, 0],
      mountYawRad: 0,
    });
    expect(movedEval.position[0]).toBeCloseTo(interiorEval.position[0] + 2.5, 1);

    // POV and Macro modes produce tight, unobstructed close framing
    const povEval = ctrl.evaluateAndApply(cam, {
      shotId: 'POV_1',
      env: 'old_study',
      aspect: '16x9',
      intent: 'insert',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 45,
      globalFrame: 60,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.7,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      targetWorldOverride: [0, 0.9, 0.8],
      targetIsProp: true,
      targetHeightM: 0.4,
      cameraParams: { cam_mode: 'pov' },
    });
    expect(povEval.transitionMode).toBe('INSTANT_CUT');
    expect(povEval.position[1]).toBeGreaterThan(1.0);

    const macroEval = ctrl.evaluateAndApply(cam, {
      shotId: 'MAC_1',
      env: 'village_yard',
      aspect: '16x9',
      intent: 'insert',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 45,
      globalFrame: 120,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.7,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      targetWorldOverride: [0.2, 0.5, 0],
      targetIsProp: true,
      targetHeightM: 0.38,
      cameraParams: { cam_mode: 'macro' },
    });
    const distMacro = Math.hypot(
      macroEval.position[0] - macroEval.target[0],
      macroEval.position[1] - macroEval.target[1],
      macroEval.position[2] - macroEval.target[2]
    );
    expect(distMacro).toBeLessThan(1.3);
  });

  it('builds hollow vehicle cabins with interior sub-parts and drives stateful animations + diegetic 3D props', () => {
    const sedanAsset = BUILTIN_STUDIO_ASSETS.find((a) => a.assetId === 'vehicle_sedan_car')!;
    const sedan = buildAssetMesh3D(sedanAsset);
    expect(sedan.parts.bodyGroup.userData.hasHollowCabin).toBe(true);
    expect(Array.isArray(sedan.parts.bodyGroup.userData.driverSeatLocal)).toBe(true);
    expect(sedan.root.getObjectByName('part_steering_wheel')).toBeTruthy();
    expect(sedan.root.getObjectByName('part_steering_spike')).toBeTruthy();
    expect(sedan.root.getObjectByName('part_airbag')).toBeTruthy();
    expect(sedan.root.getObjectByName('part_seatbelt')).toBeTruthy();
    expect(sedan.root.getObjectByName('part_wheel_fl')).toBeTruthy();

    // Stateful sub-part checks on hollow vehicle
    const spikeRes = applyStatefulSubPartAnimation(sedan.root, { state: 'spike_install', progress01: 0.65 });
    expect(spikeRes.spikeVisible).toBe(true);
    const airbagRes = applyStatefulSubPartAnimation(sedan.root, { state: 'airbag_inflate', progress01: 0.35 });
    expect(airbagRes.airbagScale).toBeGreaterThan(0.5);
    const beltRes = applyStatefulSubPartAnimation(sedan.root, { state: 'seatbelt_latch', progress01: 0.6 });
    expect(beltRes.seatbeltVisible).toBe(true);
    const wheelRes = applyStatefulSubPartAnimation(sedan.root, { state: 'wheel_swap', progress01: 0.5 });
    expect(wheelRes.wheelOffsetX).toBeLessThan(-0.15);
    sedan.dispose();

    // Check all 5 new universal diegetic/stateful assets exist, build cleanly, stay grounded, and animate
    const propIds = [
      'prop_flip_counter',
      'prop_phone_display',
      'prop_traffic_light',
      'prop_window_blinds',
      'prop_diegetic_sign',
    ] as const;
    for (const id of propIds) {
      const asset = BUILTIN_STUDIO_ASSETS.find((a) => a.assetId === id);
      expect(asset).toBeTruthy();
      const built = buildAssetMesh3D(asset!);
      built.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built.root);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.08);

      if (id === 'prop_flip_counter') {
        const res = applyStatefulSubPartAnimation(built.root, {
          state: 'flip_counter',
          stateFrom: 0,
          stateTo: 30,
          label: 'DAYS',
          progress01: 0.5,
        });
        expect(res.displayedCount).toBeGreaterThanOrEqual(10);
        expect(res.displayedCount).toBeLessThanOrEqual(20);
      } else if (id === 'prop_traffic_light') {
        const g = applyStatefulSubPartAnimation(built.root, { state: 'traffic_cycle', progress01: 0.1 });
        const y = applyStatefulSubPartAnimation(built.root, { state: 'traffic_cycle', progress01: 0.55 });
        const r = applyStatefulSubPartAnimation(built.root, { state: 'traffic_cycle', progress01: 0.9 });
        expect(g.activeSignalLight).toBe('green');
        expect(y.activeSignalLight).toBe('yellow');
        expect(r.activeSignalLight).toBe('red');
      } else if (id === 'prop_window_blinds') {
        const res = applyStatefulSubPartAnimation(built.root, { state: 'blinds_open', progress01: 0.85 });
        expect(res.blindsOpen01).toBeGreaterThan(0.8);
      } else if (id === 'prop_phone_display') {
        const res = applyStatefulSubPartAnimation(built.root, {
          state: 'phone_notify',
          screenLines: ['A: Hello', 'B: Look!', 'C: Now'],
          progress01: 0.9,
        });
        expect(res.visibleScreenLines).toBe(3);
      }
      built.dispose();
    }
  });

  it('evaluates PathTrafficPhysics3D curved paths, braking nose-dive, crash recoil, multi-object scatter & 4 mechanical verbs', () => {
    const waypoints: readonly (readonly [number, number])[] = [
      [-3, 0],
      [0, 0.8],
      [3, 0],
    ];
    const cruise = evaluatePathMotion({ waypoints, progress01: 0.4, brakeAt: 0.7 });
    const braking = evaluatePathMotion({ waypoints, progress01: 0.8, brakeAt: 0.7 });
    const crashed = evaluatePathMotion({ waypoints, progress01: 0.82, crashAt: 0.78 });

    expect(cruise.distanceM).toBeGreaterThan(1.5);
    expect(cruise.wheelSpinRad).toBeGreaterThan(5);
    expect(braking.pitchRad).toBeGreaterThan(0.02); // nose-dive under hard braking
    expect(braking.brakeSmoke01).toBeGreaterThan(0.1);
    expect(crashed.isCrashing).toBe(true);
    expect(crashed.impactShakeImpulse).toBeGreaterThan(0.2);

    const col = evaluateObjectCollisions(
      [
        { id: 'car', x: 0.2, z: 0, radiusM: 0.75, isMoving: true, yawRad: Math.PI / 2 },
        { id: 'crate', x: 0.6, z: 0.05, radiusM: 0.35, isMoving: false, yawRad: 0 },
      ],
      0.5
    );
    expect(col.collidedIds).toContain('crate');
    expect(col.impulses.crate?.collided).toBe(true);
    expect(col.maxImpactShake).toBeGreaterThan(0.1);

    // 4 new mechanical verbs: steer, buckle, operate, pull_cord
    const baseEval = {
      frame: 30,
      shotStartFrame: 0,
      shotEndFrame: 60,
      stageMarks: { center: [0, 0, 0] as const },
      propScenePositions: {
        vehicle_sedan_car: [0, 0.85, 0.4] as const,
        prop_window_blinds: [0.6, 1.1, -0.4] as const,
      },
      actorWorldScale: 1.0,
    };
    const steerRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('steer(vehicle_sedan_car)') });
    expect(steerRes.rightArmIK).not.toBeNull();
    expect(steerRes.leftArmIK).not.toBeNull();

    const buckleRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('buckle(vehicle_sedan_car)') });
    expect(buckleRes.leftArmIK).not.toBeNull();

    const opRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('operate(vehicle_sedan_car)') });
    expect(opRes.rightArmIK).not.toBeNull();

    const pullRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('pull_cord(prop_window_blinds)') });
    expect(pullRes.rightArmIK).not.toBeNull();
  });

  it('parses, plans, resolves dissolve transitions, and passes ALL 21 QA gates on the Spike-style universal showcase preset', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const parsed = parseAndValidateScript(
      spikeShowcaseRaw,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.lines).toHaveLength(8);

    // Verify parsed directives for all new syntax features
    const line1 = parsed.script!.lines[0]!;
    expect(line1.camera_params?.cam_mode).toBe('interior');
    expect(line1.camera_params?.mount).toBe('vehicle_sedan_car');
    expect(line1.camera_params?.beats?.length).toBe(3);
    expect(line1.act?.map((s) => s.verb)).toEqual(['buckle', 'steer']);
    expect(line1.scene_objects?.[0]?.path?.length).toBe(3);
    expect(line1.scene_objects?.[0]?.brake_at).toBeCloseTo(0.72, 2);
    expect(line1.scene_objects?.[2]?.label).toBe('CHU Y GAI NHON');

    const line3 = parsed.script!.lines[2]!;
    expect(line3.transition).toBe('dissolve');
    expect(line3.scene_objects?.[0]?.state).toBe('flip_counter');
    expect(line3.scene_objects?.[0]?.state_from).toBe(0);
    expect(line3.scene_objects?.[0]?.state_to).toBe(30);
    expect(line3.scene_objects?.[1]?.crash_at).toBeCloseTo(0.78, 2);

    const line6 = parsed.script!.lines[5]!;
    expect(line6.camera_params?.cam_mode).toBe('pov');
    expect(line6.scene_objects?.[1]?.screen_lines?.length).toBe(3);

    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);

    // Verify dissolve transition resolves smoothly across scene boundary
    const dissolveShot = fullPlan.shots.find((s) => s.transition === 'dissolve')!;
    expect(dissolveShot).toBeTruthy();
    const tr = resolveShotTransition(fullPlan, dissolveShot.time.start_frame + 4);
    expect(tr.active).toBe(true);
    expect(tr.type).toBe('dissolve');
    expect(tr.progress).toBeGreaterThan(0);
    expect(tr.progress).toBeLessThan(1);

    // Full 21-gate QA validation must pass 100%
    const qa = runNineGateQa(parsed.script!, timings, fullPlan, {
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
    });
    const failedGates = qa.report.gates.filter((g) => g.status === 'fix');
    expect(failedGates).toEqual([]);
    expect(qa.report.overall_pass).toBe(true);
  });

  it('builds universal Capsule-Noodle rig with rubber-hose Bezier limbs, prop anchor reach, and 3 exaggerated expressions', () => {
    const capsuleActor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'host_meocam',
      variant: 'standard',
      rigStyle: 'capsule_noodle',
    });
    expect(capsuleActor.rigStyle).toBe('capsule_noodle');
    expect(capsuleActor.root.getObjectByName('noodle_arm_L')).toBeTruthy();
    expect(capsuleActor.root.getObjectByName('noodle_arm_R')).toBeTruthy();
    expect(capsuleActor.root.getObjectByName('noodle_leg_L')).toBeTruthy();
    expect(capsuleActor.root.getObjectByName('noodle_leg_R')).toBeTruthy();

    const pose = evaluateActionPose('talk', 15, {
      fps: 30,
      mood: 'intense',
      characterId: 'host_meocam',
      isTalking: true,
      hasProp: false,
    });
    capsuleActor.applyPose(pose, {
      frame: 15,
      fps: 30,
      mood: 'intense',
      expressionOverride: 'angry_fire',
      interactionLayer: {
        leftHandAnchorWorld: new THREE.Vector3(-0.35, 0.95, 0.52),
        rightHandAnchorWorld: new THREE.Vector3(0.35, 0.95, 0.52),
      },
    });
    capsuleActor.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(capsuleActor.root);
    expect(box.min.y).toBeGreaterThan(-0.08);

    // Verify all 3 new exaggerated expressions update cleanly without NaN or errors
    for (const expr of ['angry_fire', 'target_lock', 'cool_shades'] as const) {
      capsuleActor.applyPose(pose, {
        frame: 22,
        fps: 30,
        mood: 'dramatic',
        expressionOverride: expr,
      });
    }
    capsuleActor.dispose();
  });

  it('evaluates 6 new universal prop-driven verbs, ParticleFX3D presets, PropAnchors3D, 7 new assets, and prop lifecycle states', () => {
    // 1. ParticleFX3D deterministic pooled engine
    const pfx = new ParticleFX3D();
    pfx.update([
      { type: 'dust_cloud', origin: [0, 0.2, 0], progress01: 0.4, timeSec: 1.0 },
      { type: 'leaf_burst', origin: [1, 1.2, 0], progress01: 0.5, timeSec: 1.0 },
      { type: 'debris_shockwave', origin: [0, 0.3, 0], progress01: 0.35, timeSec: 1.0 },
      { type: 'smoke_plume', origin: [-1, 0.8, 0], progress01: 0.6, timeSec: 2.2 },
      { type: 'cash_rain', origin: [0, 1.8, 0], progress01: 0.55, timeSec: 1.5 },
      { type: 'rain_streaks', origin: [0, 2.0, 0], progress01: 0.5, timeSec: 1.5 },
    ]);
    expect(pfx.getActiveParticleCount()).toBeGreaterThan(40);
    pfx.clear();
    expect(pfx.getActiveParticleCount()).toBe(0);
    pfx.dispose();

    // 2. 6 new universal verbs: plant, climb, hammer, chop, lounge, toss_items
    const baseEval = {
      frame: 30,
      shotStartFrame: 0,
      shotEndFrame: 60,
      stageMarks: { center: [0, 0, 0] as const },
      propScenePositions: {
        plant_tree: [1.0, 0, -0.3] as const,
        prop_ladder: [-0.4, 0, -0.6] as const,
        prop_marquee_arrow: [0.4, 1.6, -0.8] as const,
        prop_lawn_chair: [-1.0, 0, 0.3] as const,
        tool_axe: [0.5, 0.5, 0.2] as const,
      },
      actorWorldScale: 1.0,
    };
    const plantRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('plant(plant_ancient_tree)') });
    expect(plantRes.triggeredFx3d).toContain('dust_cloud');
    expect(plantRes.kneelBlend).toBeGreaterThan(0.1);

    const climbRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('climb(prop_ladder)') });
    expect(climbRes.climbProgress01).toBeGreaterThan(0.2);
    expect(climbRes.actorPosition.y).toBeGreaterThan(0.25);
    expect(climbRes.activeAnchorTargetId).toBe('prop_ladder');

    const hammerRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('hammer(prop_marquee_arrow)') });
    expect(hammerRes.rightArmIK).not.toBeNull();
    const hammerFxFrames = [12, 18, 24, 30, 36, 42, 48].flatMap(
      (f) => evaluateInteractionSequence({ ...baseEval, frame: f, steps: parseActChain('hammer(prop_marquee_arrow)') }).triggeredFx3d
    );
    expect(hammerFxFrames).toContain('debris_shockwave');

    const chopRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('chop(tool_axe,plant_ancient_tree)') });
    expect(chopRes.rightArmIK).not.toBeNull();
    const chopFxFrames = [14, 20, 26, 32, 38, 44, 50].flatMap(
      (f) => evaluateInteractionSequence({ ...baseEval, frame: f, steps: parseActChain('chop(tool_axe,plant_ancient_tree)') }).triggeredFx3d
    );
    expect(chopFxFrames).toContain('leaf_burst');

    const loungeRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('lounge(prop_lawn_chair)') });
    expect(loungeRes.sitBlend).toBeGreaterThan(0.5);
    expect(loungeRes.torsoLeanX).toBeLessThan(0);

    const tossRes = evaluateInteractionSequence({ ...baseEval, steps: parseActChain('toss_items(prop_lawn_chair)') });
    expect(tossRes.triggeredFx3d).toContain('cash_rain');

    // 3. 7 new universal assets + upgraded plant_ancient_tree lifecycle + anchors
    const newIds = [
      'vehicle_tow_truck',
      'vehicle_police_suv',
      'prop_marquee_arrow',
      'prop_speed_radar',
      'prop_ladder',
      'prop_lawn_chair',
      'tool_axe',
      'plant_ancient_tree',
    ] as const;
    for (const id of newIds) {
      const asset = BUILTIN_STUDIO_ASSETS.find((a) => a.assetId === id);
      expect(asset).toBeTruthy();
      const built = buildAssetMesh3D(asset!);
      built.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built.root);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.08);

      if (id === 'prop_ladder') {
        const anchors = resolveAssetWorldAnchors(built.root, { climbProgress01: 0.5 });
        expect(anchors).not.toBeNull();
        expect(anchors!.gripL).not.toBeNull();
        expect(anchors!.gripR).not.toBeNull();
        expect(anchors!.footL).not.toBeNull();
      } else if (id === 'prop_lawn_chair') {
        const anchors = resolveAssetWorldAnchors(built.root);
        expect(anchors).not.toBeNull();
        expect(anchors!.seat).not.toBeNull();
        expect(anchors!.seatLeanRad).toBeLessThan(0);
      } else if (id === 'vehicle_police_suv') {
        expect(built.parts.bodyGroup.userData.hasHollowCabin).toBe(true);
        const anchors = resolveAssetWorldAnchors(built.root);
        expect(anchors).not.toBeNull();
        expect(anchors!.gripL).not.toBeNull();
        const res = applyStatefulSubPartAnimation(built.root, { state: 'crash_damage', progress01: 0.7 });
        expect(res.crashDamaged).toBe(true);
      } else if (id === 'plant_ancient_tree') {
        const growRes = applyStatefulSubPartAnimation(built.root, { state: 'grow', progress01: 0.8 });
        expect(growRes.growthScale).toBeGreaterThan(0.8);
        const chopFallRes = applyStatefulSubPartAnimation(built.root, { state: 'chop_fall', progress01: 0.9 });
        expect(chopFallRes.chopFallAngleRad).toBeGreaterThan(0.8);
      } else if (id === 'prop_marquee_arrow') {
        const res = applyStatefulSubPartAnimation(built.root, { state: 'marquee_flash', label: 'SALE', progress01: 0.5 });
        expect(res).toBeTruthy();
      } else if (id === 'prop_speed_radar') {
        const res = applyStatefulSubPartAnimation(built.root, { state: 'speed_radar', stateFrom: 60, stateTo: 120, progress01: 0.5 });
        expect(res.radarSpeed).toBeGreaterThanOrEqual(80);
      }
      built.dispose();
    }
  });

  it('builds endless_highway V3 scene, executes drone_pullback camera, and passes ALL 21 QA gates on capsule-explainer-showcase', () => {
    const builtHw = buildSceneV3(ENDLESS_HIGHWAY_SPEC, { timeOfDay: 'day', seed: 42 });
    expect(builtHw.spec.id).toBe('endless_highway');
    expect(builtHw.spec.camVolume[0]!.max[1]).toBeGreaterThanOrEqual(6.0);
    builtHw.dispose();

    // Verify drone_pullback lifts camera significantly higher and pulls back
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 200);
    const ctrl = new CinematicCameraController();
    const startEval = ctrl.evaluateAndApply(cam, {
      shotId: 'DRONE_1',
      env: 'endless_highway',
      aspect: '16x9',
      intent: 'readable_action',
      speaker: 'host_meocam',
      shotLocalFrame: 0,
      shotTotalFrames: 90,
      globalFrame: 0,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.65,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      roomBounds: { minX: -7.5, maxX: 7.5, minY: 0.55, maxY: 6.6, minZ: -10.5, maxZ: 10.5 },
      cameraParams: { dolly: 'drone_pullback' },
    });
    const endEval = ctrl.evaluateAndApply(cam, {
      shotId: 'DRONE_1',
      env: 'endless_highway',
      aspect: '16x9',
      intent: 'readable_action',
      speaker: 'host_meocam',
      shotLocalFrame: 89,
      shotTotalFrames: 90,
      globalFrame: 89,
      fps: 30,
      subjectFeetWorld: [0, 0, 0],
      headTopWorldY: 1.65,
      headRadiusM: 0.22,
      subjectYawRad: 0,
      roomBounds: { minX: -7.5, maxX: 7.5, minY: 0.55, maxY: 6.6, minZ: -10.5, maxZ: 10.5 },
      cameraParams: { dolly: 'drone_pullback' },
    });
    expect(endEval.position[1]).toBeGreaterThan(startEval.position[1] + 2.0);
    expect(endEval.position[2]).toBeGreaterThan(startEval.position[2] + 2.0);

    // Parse, plan, and run all 21 QA gates on capsule-explainer-showcase
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
    const parsed = parseAndValidateScript(
      capsuleShowcaseRaw,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.frontmatter.rig_style).toBe('capsule_noodle');
    expect(parsed.script!.lines).toHaveLength(8);
    expect(parsed.script!.lines[0]?.fx3d?.[0]?.type).toBe('dust_cloud');
    expect(parsed.script!.lines[7]?.camera_params?.dolly).toBe('drone_pullback');

    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    expect(fullPlan.rig_style).toBe('capsule_noodle');

    const qa = runNineGateQa(parsed.script!, timings, fullPlan, {
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
    });
    const failedGates = qa.report.gates.filter((g) => g.status === 'fix');
    expect(failedGates).toEqual([]);
    expect(qa.report.overall_pass).toBe(true);
  });

  it('builds Character Workshop Capsule-Noodle 3D rigs & 3 exaggerated expressions cleanly within draw-call & grounding gates', () => {
    const chibi = buildCharacter(HOST_DEFAULT_SPEC);
    const capsule = buildCharacter({ ...HOST_DEFAULT_SPEC, rigStyle: 'capsule_noodle' });

    expect(capsule.signature).not.toBe(chibi.signature);
    expect(capsule.stats.drawCalls).toBeLessThanOrEqual(40);
    expect(capsule.root.getObjectByName('capsule_collar_accent')).toBeTruthy();

    for (const action of ['idle', 'walk', 'talk', 'wave', 'drink_cup'] as const) {
      capsule.applyAction(15, action, 0.25);
      expect(assertCharacterGrounded(capsule.animParts).grounded).toBe(true);
    }

    for (const expr of ['angry_fire', 'target_lock', 'cool_shades'] as const) {
      const exprChar = buildCharacter({
        ...HOST_DEFAULT_SPEC,
        rigStyle: 'capsule_noodle',
        expression: expr,
      });
      expect(exprChar.signature).not.toBe(capsule.signature);
      expect(exprChar.stats.drawCalls).toBeLessThanOrEqual(40);
      exprChar.dispose();
    }

    chibi.dispose();
    capsule.dispose();
  });

  it('sets held accessories cleanly down onto y=0 floor BEFORE holding a teacup or performing free-hand actions (zero overlap!)', () => {
    const equipped = buildCharacter({
      ...HOST_DEFAULT_SPEC,
      rigStyle: 'capsule_noodle',
      accessories: ['prehistoric_club', 'war_shield'],
    });
    const club = equipped.animParts.heldAccessories?.find((h) => h.id === 'prehistoric_club');
    const shield = equipped.animParts.heldAccessories?.find((h) => h.id === 'war_shield');
    expect(club).toBeTruthy();
    expect(shield).toBeTruthy();

    // Idle: both club & shield are held in hands; cup is hidden
    equipped.applyAction(0, 'idle', 0.25);
    expect(club!.group.parent).toBe(equipped.animParts.handGroupR);
    expect(shield!.group.parent).toBe(equipped.animParts.handGroupL);
    expect(equipped.animParts.actionCupGroup?.visible).toBe(false);

    // Across the ENTIRE sit_drink cycle (0..195 frames), NEVER hold club AND cup in handR simultaneously!
    let sawPutDownFrame = false;
    let sawDrinkWithClubOnFloor = false;
    for (let f = 0; f < 195; f += 5) {
      equipped.applyAction(f, 'sit_drink', 0.25);
      const clubInHand = club!.group.parent === equipped.animParts.handGroupR;
      const cupVisible = Boolean(equipped.animParts.actionCupGroup?.visible);
      expect(clubInHand && cupVisible, `frame=${f} club+cup overlap!`).toBe(false);

      if (clubInHand && !cupVisible) sawPutDownFrame = true;
      if (!clubInHand && cupVisible) {
        sawDrinkWithClubOnFloor = true;
        expect(club!.group.parent).toBe(equipped.animParts.groundPropsGroup);
        expect(shield!.group.parent).toBe(equipped.animParts.groundPropsGroup);
        const clubBox = new THREE.Box3().setFromObject(club!.group);
        expect(clubBox.min.y).toBeGreaterThanOrEqual(-0.015);
        expect(clubBox.min.y).toBeLessThanOrEqual(0.03);
      }
    }
    expect(sawPutDownFrame).toBe(true);
    expect(sawDrinkWithClubOnFloor).toBe(true);

    // Free-hand actions (clap, wave, arms_crossed) also place conflicting items on the ground
    equipped.applyAction(10, 'clap', 0.25);
    expect(club!.group.parent).toBe(equipped.animParts.groundPropsGroup);
    expect(shield!.group.parent).toBe(equipped.animParts.groundPropsGroup);

    // Returning to idle restores both items cleanly back into hands
    equipped.applyAction(0, 'idle', 0.25);
    expect(club!.group.parent).toBe(equipped.animParts.handGroupR);
    expect(shield!.group.parent).toBe(equipped.animParts.handGroupL);
    equipped.dispose();

    // Stage mode: picking up or drinking a different prop sets the old prop down FIRST
    const stageSteps = parseActChain('pick_up(tool_axe);drink(tea_cup)');
    expect(stageSteps.length).toBe(2);
    const stageStateHoldingAxe = evaluateInteractionSequence({
      frame: 28, // holding tool_axe at end of pick_up(tool_axe) [0..31.7]
      shotStartFrame: 0,
      shotEndFrame: 80,
      steps: stageSteps,
      stageMarks: { center: [0, 0, 0] },
      propScenePositions: { tool_axe: [0.4, 0.5, 0.3], tea_cup: [0.3, 0.7, 0.3] },
      seatTargets: {},
      obstacles: [],
    });
    expect(stageStateHoldingAxe.holdingPropId).toBe('tool_axe');

    let sawReleaseBeforeCup = false;
    let firstCupFrame = -1;
    let firstReleaseFrame = -1;
    for (let f = 32; f <= 70; f++) {
      const st = evaluateInteractionSequence({
        frame: f,
        shotStartFrame: 0,
        shotEndFrame: 80,
        steps: stageSteps,
        stageMarks: { center: [0, 0, 0] },
        propScenePositions: { tool_axe: [0.4, 0.5, 0.3], tea_cup: [0.3, 0.7, 0.3] },
        seatTargets: {},
        obstacles: [],
      });
      if (st.holdingPropId === null && firstReleaseFrame < 0) {
        firstReleaseFrame = f;
        sawReleaseBeforeCup = firstCupFrame < 0;
      }
      if (st.holdingPropId === 'tea_cup' && firstCupFrame < 0) {
        firstCupFrame = f;
      }
    }
    expect(sawReleaseBeforeCup).toBe(true);
    expect(firstReleaseFrame).toBeGreaterThanOrEqual(32);
    expect(firstCupFrame).toBeGreaterThan(firstReleaseFrame);
  });
});

