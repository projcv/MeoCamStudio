import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import { PackManifestSchema, WeatherTypeSchema } from '../src/schemas';
import { Fx2dTypeSchema } from '../src/schemas/v2';
import { ALL_ACTIONS, ALL_CAMERA_INTENTS, ALL_MOODS, type ActionType } from '../src/tokens/tokens';
import { ALL_EXPRESSIONS, FACE_TOKENS } from '../src/tokens/face';
import { evaluateActionPose, getActionMetadata } from '../src/engine/actions';
import { assertGrounded, blendActorPoses } from '../src/engine/actions/types';
import { FaceRig3D } from '../src/engine/face/FaceRig3D';
import { Fx2dLayer } from '../src/engine/fx2d';
import { buildCharacter, DEFAULT_CHARACTER_SPEC } from '../src/character';
import { evaluateActingModifiers } from '../src/engine/rig/acting';
import { evaluateInteractionSequence } from '../src/engine/interaction/verbs';
import { EngineStateManager } from '../src/engine/core/StateManager';
import {
  WeatherController3D,
} from '../src/engine/environment/WeatherController3D';
import {
  kelvinToColor,
  LIGHTING_PRESETS,
  LightingController3D,
} from '../src/engine/environment/LightingController3D';
import { applyCameraRigFrame } from '../src/engine/CameraRig3D';
import {
  evaluateCrowdFrame,
  MAX_CROWD_ACTORS,
} from '../src/engine/crowd/CrowdController3D';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
} from '../../src/studio/projectRegistry';
import {
  createAgentStarterScript,
  createBattlefieldSampleScript,
  createPrehistoricOceanSampleScript,
} from '../../src/studio/agentScriptGuide';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';
import { animateAssetMesh3D, buildAssetMesh3D } from '../../src/studio/assetMesh3D';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const RUNTIME_MANIFEST = buildRuntimePackManifest(BASE_MANIFEST, createDefaultProjectWorkspace());
const KNOWN_OBJECT_IDS = new Set<string>(mergeAssetCatalog([]).map((a) => a.assetId));

describe('Studio 3D Engine — Phase 1 Upgrade (10 Mandatory Verification Scenarios)', () => {
  // =========================================================================
  // TEST 1: ANIMATION SYSTEM (42 Actions, Blending, Grounding, Fallback)
  // =========================================================================
  it('Test 1 (Animation): evaluates all 54 3D actions cleanly, supports smooth blending & safe fallback', () => {
    expect(ALL_ACTIONS.length).toBe(54);

    const signatures = new Set<string>();
    for (const action of ALL_ACTIONS) {
      const pose = evaluateActionPose(action, 18, {
        fps: 30,
        mood: 'neutral',
        characterId: 'host_meocam',
        isTalking: false,
        hasProp: false,
      });
      expect(Number.isFinite(pose.pelvisY)).toBe(true);
      expect(Number.isFinite(pose.bodyTiltX)).toBe(true);
      expect(Number.isFinite(pose.leftShoulderRotX)).toBe(true);
      expect(Number.isFinite(pose.rightShoulderRotX)).toBe(true);

      const meta = getActionMetadata(action);
      expect(meta.id).toBe(action);

      // All standing/seated/kneeling/lying actions keep feet grounded (>= -0.02)
      if (action !== 'jump' && action !== 'shock_jump') {
        const g = assertGrounded(pose);
        expect(g.grounded, `Action ${action} must keep feet grounded (minFootY=${g.minFootY})`).toBe(true);
      }

      signatures.add(
        `${pose.pelvisY.toFixed(2)}:${pose.bodyTiltX.toFixed(2)}:${pose.rightShoulderRotX.toFixed(2)}:${pose.leftKneeBend.toFixed(2)}`
      );
    }
    // Distinct procedural animation curves across the 41 actions
    expect(signatures.size).toBeGreaterThanOrEqual(25);

    // Smooth pose blending
    const poseA = evaluateActionPose('idle', 10, { fps: 30, mood: 'neutral', characterId: 'host_meocam', isTalking: false, hasProp: false });
    const poseB = evaluateActionPose('celebrate', 10, { fps: 30, mood: 'happy', characterId: 'host_meocam', isTalking: false, hasProp: false });
    const mid = blendActorPoses(poseA, poseB, 0.5);
    expect(mid.rightShoulderRotX).toBeCloseTo((poseA.rightShoulderRotX + poseB.rightShoulderRotX) / 2, 4);

    // Unknown action safely falls back to idle
    const fallback = evaluateActionPose('totally_unknown_action' as ActionType, 12, {
      fps: 30,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: false,
    });
    expect(fallback.action).toBe('idle');
  });

  // =========================================================================
  // TEST 2: OBJECT INTERACTION & STATE MANAGER (IK Verbs + Continuity + Reset)
  // =========================================================================
  it('Test 2 (Object Interaction): runs walk->pick_up->drink->put_down, push/pull/throw/catch, kneel/lie_down & StateManager resets', () => {
    const marks: Record<string, readonly [number, number, number]> = {
      center: [0, 0, 0],
      chair_spot: [-0.8, 0, -0.3],
      chair_approach: [-0.8, 0, 0.3],
      cart_front: [1.1, 0, -0.2],
      partner: [1.4, 0, 0.1],
    };
    const props: Record<string, readonly [number, number, number]> = {
      tea_cup: [0.3, 0.72, -0.2],
    };

    const drinkSeq = evaluateInteractionSequence({
      frame: 45,
      shotStartFrame: 0,
      shotEndFrame: 90,
      steps: [
        { verb: 'walk_to', args: ['chair_spot'] },
        { verb: 'pick_up', args: ['tea_cup'] },
        { verb: 'drink', args: ['tea_cup'] },
        { verb: 'put_down', args: ['tea_cup'] },
      ],
      stageMarks: marks,
      propScenePositions: props,
      actorWorldScale: 1,
    });
    expect(drinkSeq.holdingPropId).toBe('tea_cup');
    expect(drinkSeq.rightArmIK).not.toBeNull();

    // Throw ballistic arc + catch
    const throwState = evaluateInteractionSequence({
      frame: 18,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'throw', args: ['tea_cup', 'partner'] }],
      stageMarks: marks,
      propScenePositions: props,
      partnerPos: marks.partner,
      actorWorldScale: 1,
    });
    expect(throwState.activeVerb).toBe('throw');
    expect(throwState.thrownPropWorldPos).not.toBeNull();
    expect(throwState.thrownPropWorldPos!.y).toBeGreaterThan(0.5);

    // Push & Pull
    const pushState = evaluateInteractionSequence({
      frame: 15,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'push', args: ['cart_front'] }],
      stageMarks: marks,
      propScenePositions: props,
      actorWorldScale: 1,
    });
    expect(pushState.leftArmIK).not.toBeNull();
    expect(pushState.rightArmIK).not.toBeNull();
    expect(pushState.torsoLeanX).toBeGreaterThan(0.15);

    // Kneel & Lie Down posture blends
    const kneelState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'kneel', args: ['center'] }],
      stageMarks: marks,
      propScenePositions: props,
      actorWorldScale: 1,
    });
    expect(kneelState.kneelBlend).toBeGreaterThan(0.5);

    const lieState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'lie_down', args: ['center'] }],
      stageMarks: marks,
      propScenePositions: props,
      actorWorldScale: 1,
    });
    expect(lieState.lieBlend).toBeGreaterThan(0.5);

    // StateManager continuity & scene-change reset
    const sm = new EngineStateManager();
    sm.applyCharacterLine({
      characterId: 'host_meocam',
      action: 'sit',
      mood: 'neutral',
      propId: 'tea_cup',
    });
    expect(sm.getCharacterState('host_meocam')?.posture).toBe('sitting');
    expect(sm.getCharacterState('host_meocam')?.holdingPropId).toBe('tea_cup');

    sm.resetForScene('cafe_corner');
    expect(sm.getCharacterState('host_meocam')).toBeUndefined();
    expect(sm.ensureCharacter('host_meocam').posture).toBe('standing');
    expect(sm.ensureCharacter('host_meocam').holdingPropId).toBeNull();
  });

  // =========================================================================
  // TEST 3: ANIMAL INTERACTION (pet & feed IK + Script Parsing)
  // =========================================================================
  it('Test 3 (Animal Interaction): evaluates pet & feed IK crouch/reach and parses interact=pet / interact=feed cleanly', () => {
    const marks: Record<string, readonly [number, number, number]> = {
      center: [0, 0, 0],
      animal_corgi_dog: [0.8, 0, 0.2],
    };

    const petState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'pet', args: ['animal_corgi_dog'] }],
      stageMarks: marks,
      propScenePositions: {},
      actorWorldScale: 1,
    });
    expect(petState.crouchBlend).toBeGreaterThan(0.4);
    expect(petState.rightArmIK).not.toBeNull();

    const feedState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'feed', args: ['animal_corgi_dog'] }],
      stageMarks: marks,
      propScenePositions: {},
      actorWorldScale: 1,
    });
    expect(feedState.rightArmIK).not.toBeNull();

    const animalScript = `---
slug: test-animal-pet-feed
title: "Chăm sóc cún Corgi"
pack: storytelling
formats: [long_16x9]
rights: original
sources: ["Unit test"]
target_duration_sec: 15
highlights:
  - { id: h1, from: L001, to: L002, title: "Vuốt ve và cho cún ăn" }
---

## @scene village_yard time=day
@object animal_corgi_dog x=1.0 z=0.3 scale=0.95 anim=idle interact=pet actor=speaker
{#L001 mood=warm expression=happy speaker=host_meocam cam=readable_action visual=host action=talk act=pet(animal_corgi_dog)} Ngoan nào Corgi, lại đây cho anh vuốt ve một chút nhé!
@object animal_tabby_cat x=-1.0 z=0.3 scale=0.9 anim=idle interact=feed actor=speaker
{#L002 mood=happy speaker=host_meocam cam=reaction visual=host action=talk act=feed(animal_tabby_cat)} Và đây là phần cá thơm ngon cho mèo mướp nữa!
`;
    const parsed = parseAndValidateScript(
      animalScript,
      RUNTIME_MANIFEST,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script?.lines[0]?.scene_objects?.some((o) => o.interact === 'pet')).toBe(true);
    expect(parsed.script?.lines[1]?.scene_objects?.some((o) => o.interact === 'feed')).toBe(true);
  });

  // =========================================================================
  // TEST 4: VEHICLE INTERACTION (ride_on, drive, mount, dismount)
  // =========================================================================
  it('Test 4 (Vehicle Interaction): evaluates mount/ride/drive/dismount blends & parses interact=ride_on / interact=drive', () => {
    const marks: Record<string, readonly [number, number, number]> = {
      center: [0, 0, 0],
      vehicle_motorbike: [0.6, 0, -0.4],
      vehicle_sedan_car: [1.0, 0, -0.5],
    };

    const rideState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'ride_on', args: ['vehicle_motorbike'] }],
      stageMarks: marks,
      propScenePositions: {},
      actorWorldScale: 1,
    });
    expect(rideState.rideBlend).toBeGreaterThan(0.7);
    expect(rideState.leftArmIK).not.toBeNull();
    expect(rideState.rightArmIK).not.toBeNull();

    const driveState = evaluateInteractionSequence({
      frame: 20,
      shotStartFrame: 0,
      shotEndFrame: 30,
      steps: [{ verb: 'drive', args: ['vehicle_sedan_car'] }],
      stageMarks: marks,
      propScenePositions: {},
      actorWorldScale: 1,
    });
    expect(driveState.sitBlend).toBeGreaterThan(0.7);
    expect(driveState.leftArmIK).not.toBeNull();
    expect(driveState.rightArmIK).not.toBeNull();

    const vehicleScript = `---
slug: test-vehicle-ride-drive
title: "Chuyến đi trên phố đêm"
pack: storytelling
formats: [long_16x9]
rights: original
sources: ["Unit test"]
target_duration_sec: 15
highlights:
  - { id: h1, from: L001, to: L002, title: "Lái xe và cưỡi xe máy" }
---

## @scene night_street_neon time=night
@object vehicle_motorbike x=-1.4 z=-0.6 scale=1.0 anim=move interact=ride_on actor=speaker to=(0.8,-0.6) speed=1.4
{#L001 mood=happy speaker=host_meocam cam=readable_action visual=host action=idle} Phóng xe máy dọc phố đêm mát rượi luôn!
@clear_objects
@object vehicle_sedan_car x=-1.6 z=-0.8 scale=1.0 anim=move interact=drive actor=speaker to=(1.2,-0.8) speed=1.2
{#L002 mood=neutral speaker=host_meocam cam=establishing_wide visual=host action=idle} Giờ mình lái ô tô sang khu chợ đêm nhé!
`;
    const parsed = parseAndValidateScript(
      vehicleScript,
      RUNTIME_MANIFEST,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script?.lines[0]?.scene_objects?.[0]?.interact).toBe('ride_on');
    expect(parsed.script?.lines[1]?.scene_objects?.[0]?.interact).toBe('drive');
  });

  // =========================================================================
  // TEST 5: MOOD & EMOTION (11 Moods, 21 Expressions, FaceRig3D, Acting Speed)
  // =========================================================================
  it('Test 5 (Mood & Emotion): supports all 11 moods and 21 expressions with distinct FaceRig3D and acting speed modulation', () => {
    expect(ALL_MOODS.length).toBe(11);
    expect(ALL_EXPRESSIONS.length).toBe(21);

    // Every mood maps to a valid expression
    for (const m of ALL_MOODS) {
      const expr = FACE_TOKENS.moodToExpression[m];
      expect(ALL_EXPRESSIONS).toContain(expr);
    }

    // FaceRig3D handles all 17 expressions without errors
    const rig = new FaceRig3D({
      headRadius: 0.42,
      headScale: [1, 1, 1],
      eyeStyle: 'oval_big',
      browStyle: 'thick',
      noseStyle: 'cat_tri',
      whiskers: true,
      cheeks: true,
      skinHex: '#f3d2b8',
    });
    for (const expr of ALL_EXPRESSIONS) {
      expect(() =>
        rig.update({
          expression: expr,
          blinking: false,
          mouthShape: 'A',
          loudSpeech: false,
        })
      ).not.toThrow();
    }

    // Acting speed modulation reflects expression energy
    expect(FACE_TOKENS.expressions.happy.motionSpeedMul).toBeGreaterThan(
      FACE_TOKENS.expressions.sad.motionSpeedMul
    );
    const modHappy = evaluateActingModifiers({
      frame: 14,
      fps: 30,
      characterId: 'host_meocam',
      action: 'celebrate',
      expression: 'happy',
      posture: 'upright',
    });
    const modSad = evaluateActingModifiers({
      frame: 14,
      fps: 30,
      characterId: 'host_meocam',
      action: 'cry',
      expression: 'sad',
      posture: 'upright',
    });
    expect(modSad.moodPosturePitchRad).toBeGreaterThan(modHappy.moodPosturePitchRad);
  });

  // =========================================================================
  // TEST 6: WEATHER & LIGHTING ENGINE (7 Weathers, 10 Presets, Kelvin, Reset)
  // =========================================================================
  it('Test 6 (Weather & Lighting): drives 3D weather particles with tier caps, lightning, 10 lighting presets & Kelvin curve', () => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#223344');
    scene.fog = new THREE.FogExp2('#223344', 0.02);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.4);
    const hemiLight = new THREE.HemisphereLight('#aaccff', '#443322', 0.65);
    const rimLight = new THREE.DirectionalLight('#ddeeff', 0.5);
    scene.add(keyLight, hemiLight, rimLight);

    // Weather quality caps
    const wcLow = new WeatherController3D('low');
    wcLow.captureBaseSceneAtmosphere(scene);
    wcLow.update({
      scene,
      weather: { type: 'rain', intensity: 1, wind: 0.4, wind_dir_deg: 20, duration_sec: 1 },
      timeSec: 1.5,
    });
    expect(wcLow.getActiveParticleCount()).toBeLessThanOrEqual(80);
    expect(wcLow.getActiveParticleCount()).toBeGreaterThan(0);

    wcLow.setQualityTier('high');
    wcLow.update({
      scene,
      weather: { type: 'snow', intensity: 1, wind: 0.3, wind_dir_deg: 10, duration_sec: 1 },
      timeSec: 2.0,
    });
    expect(wcLow.getActiveParticleCount()).toBeGreaterThan(200);
    expect(wcLow.getActiveParticleCount()).toBeLessThanOrEqual(450);

    // Storm triggers deterministic lightning spikes across time window
    let maxFlash = 0;
    for (let t = 0; t < 12; t += 0.08) {
      wcLow.update({
        scene,
        weather: { type: 'storm', intensity: 1, wind: 0.9, wind_dir_deg: 30, duration_sec: 1 },
        timeSec: t,
      });
      maxFlash = Math.max(maxFlash, wcLow.getLightningIntensity());
    }
    expect(maxFlash).toBeGreaterThan(0.5);

    wcLow.reset(scene);
    expect(wcLow.getActiveParticleCount()).toBe(0);
    wcLow.dispose();

    // Lighting presets & Kelvin color temperature (13 canonical presets)
    expect(Object.keys(LIGHTING_PRESETS).length).toBe(13);
    const warm = kelvinToColor(3200);
    const cool = kelvinToColor(8000);
    expect(warm.r).toBeGreaterThan(warm.b);
    expect(cool.b).toBeGreaterThan(cool.r);

    const lc = new LightingController3D();
    lc.captureBaseline(scene, { keyLight, hemiLight, rimLight });
    lc.apply({
      scene,
      lighting: {
        preset: 'sunset',
        intensity: 1.2,
        color_temp_k: 3000,
        enabled: true,
        duration_sec: 1.0,
      },
      shotElapsedSec: 1.0,
    });
    expect(lc.getActiveState().preset).toBe('sunset');
    expect(keyLight.color.r).toBeGreaterThan(keyLight.color.b);
    lc.reset(scene);
    expect(lc.getActiveState().preset).toBeNull();
  });

  // =========================================================================
  // TEST 7: ADVANCED CAMERA (Dolly, Pan, Tilt, Shake, Dutch, Framing, Bounds)
  // =========================================================================
  it('Test 7 (Advanced Camera): applies dolly, pan, tilt, shake, dutch_angle, framing & roomBounds anti-clipping', () => {
    const camBase = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    const camDolly = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    const camDutch = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    const camClamped = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    applyCameraRigFrame(camBase, {
      intent: 'readable_action',
      aspect: '16x9',
      shotLocalFrame: 30,
      shotTotalFrames: 60,
      fps: 30,
      subjectAnchorWorld: [0, 0, 0],
    });
    applyCameraRigFrame(camDolly, {
      intent: 'readable_action',
      aspect: '16x9',
      shotLocalFrame: 30,
      shotTotalFrames: 60,
      fps: 30,
      subjectAnchorWorld: [0, 0, 0],
      cameraParams: { dolly: 'in', framing: 'close_up', cam_shake: 0.4 },
    });
    // Dolly-in + close_up moves closer and/or narrows FOV
    expect(camDolly.position.z).toBeLessThan(camBase.position.z);

    applyCameraRigFrame(camDutch, {
      intent: 'readable_action',
      aspect: '16x9',
      shotLocalFrame: 30,
      shotTotalFrames: 60,
      fps: 30,
      subjectAnchorWorld: [0, 0, 0],
      cameraParams: { dutch_angle: 18, pan: 'right', tilt: 'up' },
    });
    expect(camDutch.quaternion.angleTo(camBase.quaternion)).toBeGreaterThan(0.12);

    // Room bounds clamping prevents wall clipping
    applyCameraRigFrame(camClamped, {
      intent: 'establishing_wide',
      aspect: '16x9',
      shotLocalFrame: 0,
      shotTotalFrames: 60,
      fps: 30,
      subjectAnchorWorld: [10, 0, 10],
      roomBounds: { minX: -4, maxX: 4, minY: 0.5, maxY: 4, minZ: -4, maxZ: 4 },
    });
    expect(camClamped.position.x).toBeLessThanOrEqual(4);
    expect(camClamped.position.z).toBeLessThanOrEqual(4);
    expect(camClamped.position.y).toBeGreaterThanOrEqual(0.5);
  });

  // =========================================================================
  // TEST 8: CROWD SYSTEM (Multi-Character Desync, Stagger, Formations, Cap)
  // =========================================================================
  it('Test 8 (Crowd System): animates multi-character crowds with non-robotic variation, staggering & MAX_CROWD_ACTORS cap', () => {
    const sixExtras = ['ba_lao', 'ong_giao', 'be_ti', 'co_mai', 'anh_nam', 'chi_lan'];
    const frames = evaluateCrowdFrame({
      extraIds: sixExtras,
      directive: {
        action: 'cheer',
        delay_sec: 0.1,
        stagger_sec: 0.2,
        intensity: 1.1,
        formation: 'arc',
      },
      shotLocalFrame: 36,
      fps: 30,
      mood: 'happy',
      centerWorld: [0, 0, 0],
      lookTargetWorld: [0, 0, 1.5],
      actorScale: 1,
    });
    expect(frames).toHaveLength(6);
    const uniquePhases = new Set(frames.map((f) => f.phaseOffsetFrames.toFixed(2)));
    const uniqueSpeeds = new Set(frames.map((f) => f.speedMul.toFixed(3)));
    expect(uniquePhases.size).toBe(6);
    expect(uniqueSpeeds.size).toBeGreaterThanOrEqual(4);

    // Cap at MAX_CROWD_ACTORS (12)
    const twentyExtras = Array.from({ length: 20 }, (_, i) => `extra_${i}`);
    const capped = evaluateCrowdFrame({
      extraIds: twentyExtras,
      directive: { action: 'flee', delay_sec: 0, stagger_sec: 0.1, intensity: 1, formation: 'scatter' },
      shotLocalFrame: 24,
      fps: 30,
      mood: 'scared',
    });
    expect(capped).toHaveLength(MAX_CROWD_ACTORS);
  });

  // =========================================================================
  // TEST 9: OLD SCRIPT REGRESSION TEST (All 3 SKILL v2.0 Scripts)
  // =========================================================================
  it('Test 9 (Regression): parses all 3 legacy SKILL v2.0 sample scripts with 0 errors & builds valid ShotPlans', () => {
    const legacyScripts = [
      createAgentStarterScript(),
      createBattlefieldSampleScript(),
      createPrehistoricOceanSampleScript(),
    ];

    for (const md of legacyScripts) {
      const parsed = parseAndValidateScript(
        md,
        RUNTIME_MANIFEST,
        voiceProfilesJson.supported_tags,
        KNOWN_OBJECT_IDS
      );
      expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
      expect(parsed.script).not.toBeNull();
      const timings = generateDeterministicTimings(parsed.script!);
      const fullPlan = buildFullShotPlan(parsed.script!, timings, RUNTIME_MANIFEST);
      const shortPlans = buildShortShotPlans(parsed.script!, timings, RUNTIME_MANIFEST);
      expect(fullPlan.shots.length).toBeGreaterThan(0);
      expect(fullPlan.total_frames).toBeGreaterThan(30);
      expect(shortPlans.length).toBeGreaterThan(0);
    }
  });

  // =========================================================================
  // TEST 10: PORTRAIT 9:16 vs LANDSCAPE 16:9 COMPOSITION
  // =========================================================================
  it('Test 10 (Aspect Composition): renders dedicated 16:9 and 9:16 framing across all 9 camera intents', () => {
    const cam16 = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    const cam9 = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);

    for (const intent of ALL_CAMERA_INTENTS) {
      applyCameraRigFrame(cam16, {
        intent,
        aspect: '16x9',
        shotLocalFrame: 15,
        shotTotalFrames: 60,
        fps: 30,
        subjectAnchorWorld: [0, 0, 0],
        cameraParams: { framing: 'medium_shot' },
      });
      applyCameraRigFrame(cam9, {
        intent,
        aspect: '9x16',
        shotLocalFrame: 15,
        shotTotalFrames: 60,
        fps: 30,
        subjectAnchorWorld: [0, 0, 0],
        cameraParams: { framing: 'medium_shot' },
      });
      // Dedicated 9:16 composition differs meaningfully from 16:9 (FOV or camera position)
      const posDelta = cam16.position.distanceTo(cam9.position);
      const fovDelta = Math.abs(cam16.fov - cam9.fov);
      expect(posDelta + fovDelta, `Intent ${intent} must differentiate 16:9 vs 9:16`).toBeGreaterThan(0.05);
    }
  });

  // =========================================================================
  // TEST 11: WEATHER (15), DIZZY/CRYING FX, THEMED COSTUMES, UMBRELLA & PETS
  // =========================================================================
  it('Test 11 (Polish Upgrade): verifies 15 weathers, dizzy_stars 3D halo, prehistoric costume, umbrella open/close & dog actions', () => {
    // 1. All 15 weather states run cleanly
    expect(WeatherTypeSchema.options.length).toBe(15);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#223344');
    const wc = new WeatherController3D('mid');
    wc.captureBaseSceneAtmosphere(scene);
    for (const wType of WeatherTypeSchema.options) {
      expect(() =>
        wc.update({
          scene,
          weather: { type: wType, intensity: 0.85, wind: 0.5, wind_dir_deg: 35, duration_sec: 1 },
          timeSec: 1.2,
        })
      ).not.toThrow();
    }
    wc.dispose();

    // 2. Fx2dLayer supports all 17 FX types including 3D orbiting dizzy_stars
    expect(Fx2dTypeSchema.options.length).toBe(17);
    const fx = new Fx2dLayer();
    const anchor = new THREE.Vector3(0, 1.8, 0);
    for (const t of Fx2dTypeSchema.options) {
      expect(() => fx.update([{ type: t, anchorWorldPos: anchor }], 18, 'high', 'test')).not.toThrow();
    }
    fx.update([{ type: 'dizzy_stars', anchorWorldPos: anchor }], 18, 'high', 'test');
    const dizzyHalo = fx.group.getObjectByName('fx2d_dizzy_orbit_halo');
    expect(dizzyHalo?.visible).toBe(true);

    // 3. Themed prehistoric / war / ocean character specs build, animate cry/dizzy & dispose cleanly
    const prehistoricBuilt = buildCharacter({
      ...DEFAULT_CHARACTER_SPEC,
      id: 'caveman_test',
      outfit: 'prehistoric_fur',
      headwear: 'prehistoric_bone_hair',
      accessories: ['bone_necklace', 'prehistoric_club'],
      expression: 'dizzy',
    });
    expect(() => prehistoricBuilt.applyAction(24, 'dizzy', 0.3)).not.toThrow();
    expect(() => prehistoricBuilt.applyFaceState({ expression: 'crying', frame: 30 })).not.toThrow();
    prehistoricBuilt.dispose();

    // 4. Articulated umbrella opens wide & folds tight
    const catalog = mergeAssetCatalog([]);
    const umbrellaAsset = catalog.find((a) => a.assetId === 'prop_umbrella');
    expect(umbrellaAsset).toBeDefined();
    const umbrellaBuilt = buildAssetMesh3D(umbrellaAsset!);
    expect(umbrellaBuilt.parts.umbrellaPanels?.length).toBe(8);
    animateAssetMesh3D(umbrellaBuilt, 'open', 10, 30);
    const openAngle = umbrellaBuilt.parts.umbrellaPanels![0]!.rotation.x;
    const openSliderY = umbrellaBuilt.parts.umbrellaSlider!.position.y;
    animateAssetMesh3D(umbrellaBuilt, 'close', 10, 30);
    const closeAngle = umbrellaBuilt.parts.umbrellaPanels![0]!.rotation.x;
    const closeSliderY = umbrellaBuilt.parts.umbrellaSlider!.position.y;
    expect(Math.abs(openAngle - closeAngle)).toBeGreaterThan(0.8);
    expect(openSliderY).toBeGreaterThan(closeSliderY + 0.2);
    umbrellaBuilt.dispose();

    // 5. Corgi dog executes bark, pant, roll_over, sit, eat, sleep cleanly & resets on idle
    const dogAsset = catalog.find((a) => a.assetId === 'animal_corgi_dog');
    expect(dogAsset).toBeDefined();
    const dogBuilt = buildAssetMesh3D(dogAsset!);
    expect(dogBuilt.parts.bodyPivot).toBeDefined();
    expect(dogBuilt.parts.jaw).toBeDefined();
    expect(dogBuilt.parts.tongue).toBeDefined();
    expect(dogBuilt.parts.barkWave).toBeDefined();

    animateAssetMesh3D(dogBuilt, 'bark', 5, 30);
    expect(dogBuilt.parts.jaw!.rotation.x).toBeGreaterThan(0.2);
    expect(dogBuilt.parts.barkWave!.visible).toBe(true);

    animateAssetMesh3D(dogBuilt, 'pant', 8, 30);
    expect(dogBuilt.parts.tongue!.scale.y).toBeGreaterThan(1.2);
    expect(dogBuilt.parts.barkWave!.visible).toBe(false);

    animateAssetMesh3D(dogBuilt, 'roll_over', 16, 30);
    expect(Math.abs(dogBuilt.parts.bodyPivot!.rotation.z)).toBeGreaterThan(0.5);

    animateAssetMesh3D(dogBuilt, 'idle', 0, 30);
    expect(dogBuilt.parts.bodyPivot!.rotation.z).toBe(0);
    expect(dogBuilt.parts.barkWave!.visible).toBe(false);
    dogBuilt.dispose();
  });
});
