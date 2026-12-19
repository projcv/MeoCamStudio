import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  assertCharacterGrounded,
  BODY_TYPE_IDS,
  buildCharacter,
  getLiveCharacterMemoryStats,
  HOST_DEFAULT_SPEC,
} from '../src/character';
import { getCharacterSpecById } from '../src/content/characters/presets';
import { getSceneSpecById } from '../src/content/scenes/presets';
import { Actor3DRig } from '../src/engine/Actor3D';
import { evaluateActionPose } from '../src/engine/actions';
import { assertContact, evaluateInteractionSequence } from '../src/engine/interaction/verbs';
import {
  computeArmForwardKinematics,
  solveTwoBoneArmIK,
  solveWristOrientation,
} from '../src/engine/rig/ik';
import { buildSceneFromSpec } from '../src/engine/scene/SceneBuilder';
import {
  INTERACTIVE_PROP_CATALOG,
  PROP_THEMES,
  createStorytellingProp,
} from '../src/packs/storytelling/props';
import type { InteractionStep } from '../src/schemas/v2';

describe('3D Kinematics, Arm IK & Strict Prop/Scene Interaction Logic', () => {
  it('solveTwoBoneArmIK lands wrist accurately (<0.005) on 3D targets with anatomical elbow pole', () => {
    const upperLen = 0.36;
    const lowerLen = 0.36;
    const targets = [
      new THREE.Vector3(-0.26, 0.30, 0.44), // mouth approach
      new THREE.Vector3(0.08, -0.22, 0.48), // table teacup reach
      new THREE.Vector3(-0.14, -0.18, 0.42), // chest carry
      new THREE.Vector3(0.28, -0.35, 0.30), // side-front
    ];

    for (const target of targets) {
      const ik = solveTwoBoneArmIK(target, upperLen, lowerLen, 1);
      expect(ik.reachable).toBe(true);
      const fk = computeArmForwardKinematics(
        ik.shoulderPitchX,
        ik.shoulderYawY,
        ik.shoulderRollZ,
        ik.elbowBend,
        upperLen,
        lowerLen
      );
      expect(fk.wristPos.distanceTo(target)).toBeLessThan(0.005);
      // Right arm elbow stays anatomically outward (+X) relative to shoulder/wrist midline
      expect(ik.elbowPos.x).toBeGreaterThan(-0.15);
    }
  });

  it('solveWristOrientation keeps held cup strictly upright when desiredPitchX=0 and tilts cleanly when sipping', () => {
    const ik = solveTwoBoneArmIK(new THREE.Vector3(-0.24, 0.28, 0.44), 0.36, 0.36, 1);
    const torsoPitch = 0.08;

    const evalCupUp = (desiredPitchX: number) => {
      const w = solveWristOrientation({
        torsoPitchX: torsoPitch,
        shoulderPitchX: ik.shoulderPitchX,
        shoulderYawY: ik.shoulderYawY,
        shoulderRollZ: ik.shoulderRollZ,
        elbowBend: ik.elbowBend,
        desiredPitchX,
      });
      const qTorso = new THREE.Quaternion().setFromEuler(new THREE.Euler(torsoPitch, 0, 0, 'XYZ'));
      const qShoulder = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(ik.shoulderPitchX, ik.shoulderYawY, ik.shoulderRollZ, 'XYZ')
      );
      const qElbow = new THREE.Quaternion().setFromEuler(new THREE.Euler(-ik.elbowBend, 0, 0, 'XYZ'));
      const qWrist = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(w.wristRotX, w.wristRotY, w.wristRotZ, 'XYZ')
      );
      const qWorld = qTorso.multiply(qShoulder).multiply(qElbow).multiply(qWrist);
      return new THREE.Vector3(0, 1, 0).applyQuaternion(qWorld);
    };

    const uprightUp = evalCupUp(0);
    expect(uprightUp.y).toBeGreaterThan(0.999);
    expect(Math.hypot(uprightUp.x, uprightUp.z)).toBeLessThan(0.02);

    const tiltedUp = evalCupUp(-0.58);
    expect(tiltedUp.y).toBeCloseTo(Math.cos(0.58), 2);
    expect(tiltedUp.z).toBeLessThan(-0.50);
  });

  it('5-phase drink(tea_cup) keeps cup upright during lift, tilts + syncs head/mouth/liquid on sip, and levels BEFORE lowering', () => {
    const steps: InteractionStep[] = [
      { verb: 'drink', args: ['tea_cup'], start_frame: 0, end_frame: 120 },
    ];
    const marks = { center: [0, 0, 0] as const };
    const props = { tea_cup: [0.22, 0.85, 0.55] as const };

    let sawLift = false;
    let sawSipPeak = false;
    let sawLevelLower = false;
    let prevLiquid = 1.01;
    let maxTiltDuringLift = 0;
    let maxTiltDuringLevelLower = 0;

    for (let f = 0; f <= 120; f++) {
      const st = evaluateInteractionSequence({
        frame: f,
        shotStartFrame: 0,
        shotEndFrame: 120,
        steps,
        stageMarks: marks,
        propScenePositions: props,
      });

      expect(st.holdingPropId).toBe('tea_cup');
      expect(st.rightArmIK).not.toBeNull();
      expect(st.cupLiquidLevel01).toBeLessThanOrEqual(prevLiquid + 1e-4);
      prevLiquid = st.cupLiquidLevel01;

      if (st.drinkPhase === 'lift') {
        sawLift = true;
        maxTiltDuringLift = Math.max(maxTiltDuringLift, Math.abs(st.cupWorldTiltX));
      }
      if (st.drinkPhase === 'sip' && st.cupWorldTiltX < -0.35) {
        sawSipPeak = true;
        expect(st.headNodX).toBeLessThan(-0.08);
        expect(st.mouthOverride).toBe('sip');
      }
      if (st.drinkPhase === 'level_lower') {
        sawLevelLower = true;
        maxTiltDuringLevelLower = Math.max(maxTiltDuringLevelLower, Math.abs(st.cupWorldTiltX));
      }
    }

    expect(sawLift).toBe(true);
    expect(sawSipPeak).toBe(true);
    expect(sawLevelLower).toBe(true);
    expect(maxTiltDuringLift).toBeLessThan(0.01);
    expect(maxTiltDuringLevelLower).toBeLessThan(0.01);
    expect(prevLiquid).toBeLessThan(0.65);
  });

  it('pick_up -> drink -> put_down performs atomic scene-to-hand prop transfer with ZERO duplicate frames and syncs BuiltSceneV2', () => {
    const builtScene = buildSceneFromSpec(getSceneSpecById('old_study'), 'day', 101, 'mid');
    const steps: InteractionStep[] = [
      { verb: 'pick_up', args: ['tea_cup'], start_frame: 0, end_frame: 45 },
      { verb: 'drink', args: ['tea_cup'], start_frame: 45, end_frame: 135 },
      { verb: 'put_down', args: ['tea_cup'], start_frame: 135, end_frame: 180 },
    ];

    let heldFrames = 0;
    let tableVisibleBeforePickup = false;
    let tableHiddenWhileHeld = false;
    let tableRestoredAfterPutDown = false;

    for (let f = 0; f <= 180; f += 2) {
      const st = evaluateInteractionSequence({
        frame: f,
        shotStartFrame: 0,
        shotEndFrame: 180,
        steps,
        stageMarks: builtScene.stageMarksWorld,
        propScenePositions: builtScene.propWorldPositions,
        obstacles: builtScene.navObstacles,
      });

      const contact = assertContact(st);
      expect(contact.pass).toBe(true);

      // Strict atomic invariant: cup is either on table OR in hand — NEVER both!
      if (st.holdingPropId === 'tea_cup') {
        expect(st.scenePropHiddenId).toBe('tea_cup');
        heldFrames++;
      } else {
        expect(st.scenePropHiddenId).toBeNull();
      }

      builtScene.syncInteractiveState({
        hiddenPropId: st.scenePropHiddenId,
        placedPropOverride: st.placedPropOverride,
        doorOpenAngleRad: st.doorOpenAngleRad,
      });

      const tableCup = builtScene.group.getObjectByName('tea_cup_prop');
      if (tableCup) {
        if (f <= 10) tableVisibleBeforePickup = tableCup.visible;
        if (st.holdingPropId === 'tea_cup') {
          expect(tableCup.visible).toBe(false);
          tableHiddenWhileHeld = true;
        }
        if (f >= 176) tableRestoredAfterPutDown = tableCup.visible;
      }
    }

    expect(heldFrames).toBeGreaterThan(20);
    expect(tableVisibleBeforePickup).toBe(true);
    expect(tableHiddenWhileHeld).toBe(true);
    expect(tableRestoredAfterPutDown).toBe(true);
  });

  it('open_door couples hand reach to hinged door swing and rotates door_hinge_pivot in BuiltSceneV2', () => {
    const builtScene = buildSceneFromSpec(getSceneSpecById('old_study'), 'night', 202, 'mid');
    const steps: InteractionStep[] = [
      { verb: 'open_door', args: ['door'], start_frame: 0, end_frame: 100 },
    ];

    const early = evaluateInteractionSequence({
      frame: 10,
      shotStartFrame: 0,
      shotEndFrame: 100,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });
    const mid = evaluateInteractionSequence({
      frame: 65,
      shotStartFrame: 0,
      shotEndFrame: 100,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });
    const late = evaluateInteractionSequence({
      frame: 95,
      shotStartFrame: 0,
      shotEndFrame: 100,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });

    expect(early.doorOpenAngleRad).toBeCloseTo(0, 3);
    expect(mid.doorOpenAngleRad).toBeGreaterThan(0.5);
    expect(late.doorOpenAngleRad).toBeGreaterThan(1.0);

    builtScene.syncInteractiveState({ doorOpenAngleRad: late.doorOpenAngleRad });
    const doorPivot = builtScene.group.getObjectByName('door_hinge_pivot');
    if (doorPivot) {
      expect(doorPivot.rotation.y).toBeCloseTo(late.doorOpenAngleRad, 3);
    }
  });

  it('sit lowers pelvis with grounded feet and walk_to drives smooth stride weight envelope', () => {
    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'host_meocam',
      variant: 'standard',
      isHost: true,
      spec: getCharacterSpecById('host_meocam'),
    });
    actor.setHoldingProp('tea_cup', createStorytellingProp);

    const walkAndSitSteps: InteractionStep[] = [
      { verb: 'walk_to', args: ['chair'], start_frame: 0, end_frame: 60 },
      { verb: 'sit', args: ['chair'], start_frame: 60, end_frame: 120 },
    ];
    const marks = {
      center: [-1.4, 0, 0.2] as const,
      chair: [0.2, 0, 0.2] as const,
    };

    const midWalk = evaluateInteractionSequence({
      frame: 30,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: walkAndSitSteps,
      stageMarks: marks,
      propScenePositions: {},
    });
    expect(midWalk.walkWeight).toBeGreaterThan(0.5);
    expect(midWalk.sitBlend).toBe(0);

    const seated = evaluateInteractionSequence({
      frame: 118,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: walkAndSitSteps,
      stageMarks: marks,
      propScenePositions: {},
    });
    expect(seated.walkWeight).toBe(0);
    expect(seated.sitBlend).toBeGreaterThan(0.95);
    expect(seated.isSeated).toBe(true);

    const basePose = evaluateActionPose('idle', 118, {
      fps: 30,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: true,
    });
    actor.applyPose(basePose, {
      frame: 118,
      fps: 30,
      mood: 'neutral',
      interactionLayer: {
        torsoLeanX: seated.torsoLeanX,
        torsoYawY: seated.torsoYawY,
        headNodX: seated.headNodX,
        headTurnY: seated.headTurnY,
        headTiltZ: seated.headTiltZ,
        sitBlend: seated.sitBlend,
        walkWeight: seated.walkWeight,
        walkPhaseRad: seated.walkPhaseRad,
        cupLiquidLevel01: 0.65,
      },
    });
    expect(actor.leftHipGroup.rotation.x).toBeLessThan(-1.2);
    expect(actor.leftKneeGroup.rotation.x).toBeGreaterThan(1.2);
  });

  it('Character Workshop drink_cup & sit_drink stay grounded across all 10 bodyTypes, hide cup in idle/talk/walk, and dispose with 0 leaks', () => {
    const baseline = getLiveCharacterMemoryStats();

    for (const bodyType of BODY_TYPE_IDS) {
      const built = buildCharacter({
        ...HOST_DEFAULT_SPEC,
        id: `test_drink_${bodyType}`,
        bodyType,
      });

      const cup = built.animParts.actionCupGroup;
      expect(cup).toBeDefined();

      // Strictly hidden in idle/talk/walk/wave so default workshop shots & C1-C11 stay untouched
      for (const nonDrink of ['idle', 'talk', 'walk', 'wave'] as const) {
        built.applyAction(20, nonDrink, 0.25);
        expect(cup?.visible).toBe(false);
      }

      // Visible + grounded across all 5 phases of drink_cup & sit_drink
      for (const drinkMode of ['drink_cup', 'sit_drink'] as const) {
        let liquidAtStart = 0;
        let liquidAtSipEnd = 0;
        for (const f of [5, 35, 72, 102, 130]) {
          built.applyAction(f, drinkMode, 0.25);
          expect(cup?.visible).toBe(true);
          const g = assertCharacterGrounded(built.animParts);
          expect(g.grounded).toBe(true);
          const liq = cup?.getObjectByName('tea_liquid');
          if (liq) {
            if (f === 5) liquidAtStart = liq.position.y;
            if (f === 102) liquidAtSipEnd = liq.position.y;
          }
        }
        expect(liquidAtSipEnd).toBeLessThan(liquidAtStart);
      }

      built.dispose();
    }

    const after = getLiveCharacterMemoryStats();
    expect(after.geometries).toBe(baseline.geometries);
    expect(after.materials).toBe(baseline.materials);
    expect(after.textures).toBe(baseline.textures);
  });

  it('two-handed hold(oil_lamp) -> point_at(wooden_door) -> open_door(wooden_door) keeps lamp upright in right arm while free LEFT arm points & opens door', () => {
    const builtScene = buildSceneFromSpec(getSceneSpecById('old_study'), 'night', 303, 'mid');
    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'host_meocam',
      variant: 'standard',
      isHost: true,
      spec: getCharacterSpecById('host_meocam'),
    });

    const steps: InteractionStep[] = [
      { verb: 'hold', args: ['oil_lamp'], start_frame: 0, end_frame: 24 },
      { verb: 'point_at', args: ['wooden_door'], start_frame: 24, end_frame: 72 },
      { verb: 'open_door', args: ['wooden_door'], start_frame: 72, end_frame: 140 },
    ];

    // During point_at while holding lamp: right arm keeps holding lamp, LEFT arm points!
    const pointing = evaluateInteractionSequence({
      frame: 48,
      shotStartFrame: 0,
      shotEndFrame: 140,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });
    expect(pointing.holdingPropId).toBe('oil_lamp');
    expect(pointing.rightArmIK).not.toBeNull();
    expect(pointing.rightArmIK?.handPose).toBe('grip_handle');
    expect(pointing.leftArmIK).not.toBeNull();
    expect(pointing.leftArmIK?.handPose).toBe('point');

    // During open_door while holding lamp: right arm keeps holding lamp, LEFT arm grasps handle & swings door!
    const opening = evaluateInteractionSequence({
      frame: 112,
      shotStartFrame: 0,
      shotEndFrame: 140,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });
    expect(opening.holdingPropId).toBe('oil_lamp');
    expect(opening.rightArmIK).not.toBeNull();
    expect(opening.leftArmIK).not.toBeNull();
    expect(opening.leftArmIK?.handPose).toBe('grip_handle');
    expect(opening.doorOpenAngleRad).toBeGreaterThan(0.5);

    const lateDoor = evaluateInteractionSequence({
      frame: 136,
      shotStartFrame: 0,
      shotEndFrame: 140,
      steps,
      stageMarks: builtScene.stageMarksWorld,
      propScenePositions: builtScene.propWorldPositions,
    });
    expect(lateDoor.doorOpenAngleRad).toBeGreaterThan(1.0);

    // Apply two-handed IK onto Actor3DRig and verify leftHandGroup articulates cleanly
    const basePose = evaluateActionPose('idle', 112, {
      fps: 30,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: true,
    });
    actor.applyPose(basePose, {
      frame: 112,
      fps: 30,
      mood: 'neutral',
      rightArmOverride: opening.rightArmIK ?? undefined,
      leftArmOverride: opening.leftArmIK ?? undefined,
    });
    expect(actor.leftHandGroup.name).toBe('hand_l_mount');
    expect(Math.abs(actor.leftShoulderGroup.rotation.x)).toBeGreaterThan(0.1);
  });

  it('read(letter) -> hand_over(letter) conserves prop atomically across 2 actors (zero vanishing, zero duplicates)', () => {
    const steps: InteractionStep[] = [
      { verb: 'read', args: ['letter'], start_frame: 0, end_frame: 60 },
      { verb: 'hand_over', args: ['letter'], start_frame: 60, end_frame: 140 },
    ];
    const marks = {
      center: [-0.45, 0, 0.1] as const,
      partner: [0.55, 1.35, 0.1] as const,
    };

    let speakerHeldCount = 0;
    let partnerHeldCount = 0;
    let partnerReachedOutBeforeHandoff = false;

    for (let f = 0; f <= 140; f += 2) {
      const st = evaluateInteractionSequence({
        frame: f,
        shotStartFrame: 0,
        shotEndFrame: 140,
        steps,
        stageMarks: marks,
        propScenePositions: {},
        partnerPos: [0.55, 0, 0.1],
      });

      const speakerHasLetter = st.holdingPropId === 'letter';
      const partnerHasLetter = st.partnerState?.holdingPropId === 'letter';

      // Strict conservation invariant: EXACTLY ONE actor holds 'letter' on every single frame!
      expect(Number(speakerHasLetter) + Number(partnerHasLetter)).toBe(1);
      expect(st.scenePropHiddenId).toBe('letter');

      if (speakerHasLetter) speakerHeldCount++;
      if (partnerHasLetter) partnerHeldCount++;
      if (f >= 80 && f <= 102 && st.partnerState?.rightArmIK && !partnerHasLetter) {
        partnerReachedOutBeforeHandoff = true;
      }
    }

    expect(speakerHeldCount).toBeGreaterThan(20);
    expect(partnerHeldCount).toBeGreaterThan(10);
    expect(partnerReachedOutBeforeHandoff).toBe(true);
  });

  it('SceneBuilder places nested tea_cup_prop accurately via worldToLocal and sets wooden_door at doorknob height (~1.05m)', () => {
    const builtScene = buildSceneFromSpec(getSceneSpecById('old_study'), 'day', 404, 'mid');
    builtScene.group.updateMatrixWorld(true);

    // Architectural door prop position must sit at doorknob height, NOT floor y=0
    if (builtScene.propWorldPositions.wooden_door) {
      expect(builtScene.propWorldPositions.wooden_door[1]).toBeGreaterThan(0.9);
      expect(builtScene.propWorldPositions.wooden_door[1]).toBeLessThan(1.25);
    }

    const tableCup = builtScene.group.getObjectByName('tea_cup_prop');
    expect(tableCup).toBeDefined();
    if (tableCup) {
      const desiredWorld = new THREE.Vector3(0.45, 0.88, -0.35);
      builtScene.syncInteractiveState({
        hiddenPropId: null,
        placedPropOverride: { propId: 'tea_cup', position: desiredWorld },
      });
      builtScene.group.updateMatrixWorld(true);
      const actualWorld = new THREE.Vector3();
      tableCup.getWorldPosition(actualWorld);
      expect(actualWorld.distanceTo(desiredWorld)).toBeLessThan(0.01);
    }
  });

  it('all 36 multi-theme interactive props across 6 themes build as composite 3D groups with valid bounds, drinkware liquid, and two-hand reading support', () => {
    expect(PROP_THEMES.length).toBe(6);
    expect(INTERACTIVE_PROP_CATALOG.length).toBe(36);

    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'host_meocam',
      variant: 'standard',
      isHost: true,
      spec: getCharacterSpecById('host_meocam'),
    });

    for (const meta of INTERACTIVE_PROP_CATALOG) {
      const built = createStorytellingProp(meta.id, 'high');
      expect(built).not.toBeNull();
      if (!built) continue;

      built.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built);
      const size = new THREE.Vector3();
      box.getSize(size);
      expect(Number.isFinite(size.x) && size.x > 0.02).toBe(true);
      expect(Number.isFinite(size.y) && size.y > 0.02).toBe(true);
      expect(Number.isFinite(size.z) && size.z > 0.005).toBe(true);
      expect(built.children.length).toBeGreaterThanOrEqual(3);

      // Every drinkware prop must include a dynamic `tea_liquid` mesh that lowers during sipping
      if (meta.kind === 'drinkware') {
        expect(meta.hasLiquid).toBe(true);
        const liq = built.getObjectByName('tea_liquid');
        expect(liq).toBeDefined();
        actor.setHoldingProp(meta.id, createStorytellingProp);
        const sipState = evaluateInteractionSequence({
          frame: 65,
          shotStartFrame: 0,
          shotEndFrame: 120,
          steps: [{ verb: 'drink', args: [meta.id], start_frame: 0, end_frame: 120 }],
          stageMarks: { center: [0, 0, 0] },
          propScenePositions: {},
        });
        expect(sipState.holdingPropId).toBe(meta.id);
        expect(sipState.cupLiquidLevel01).toBeLessThan(0.95);
      }

      // Wide readable props (open_book, scroll_map, tablet_pad) engage leftArmIK reading support
      if (meta.kind === 'readable') {
        const readState = evaluateInteractionSequence({
          frame: 40,
          shotStartFrame: 0,
          shotEndFrame: 100,
          steps: [{ verb: 'read', args: [meta.id], start_frame: 0, end_frame: 100 }],
          stageMarks: { center: [0, 0, 0] },
          propScenePositions: {},
        });
        expect(readState.holdingPropId).toBe(meta.id);
        expect(readState.rightArmIK).not.toBeNull();
        if (meta.twoHandReadSupport) {
          expect(readState.leftArmIK).not.toBeNull();
        }
      }

      // Seating furniture must sit flush on floor (min.y ~ 0) with realistic seat height
      if (meta.kind === 'seat') {
        expect(meta.seatHeightM).toBeGreaterThanOrEqual(0.32);
        expect(meta.seatHeightM).toBeLessThanOrEqual(0.48);
        expect(Math.abs(box.min.y)).toBeLessThan(0.05);
      }
    }
  });

  it('Character Workshop teacup stays strictly outside head ellipsoid & torso across all 10 bodyTypes and extreme heightScales (0.60, 1.0, 1.25)', () => {
    const scales = [0.6, 1.0, 1.25] as const;
    const cupBox = new THREE.Box3();
    const cupCenter = new THREE.Vector3();
    const headCenter = new THREE.Vector3();
    const cupUp = new THREE.Vector3();
    const cupQuat = new THREE.Quaternion();

    for (const bodyType of BODY_TYPE_IDS) {
      for (const heightScale of scales) {
        const built = buildCharacter({
          ...HOST_DEFAULT_SPEC,
          id: `test_clear_${bodyType}_${heightScale}`,
          bodyType,
          heightScale,
        });
        const cupBody = built.animParts.actionCupGroup?.getObjectByName('action_prop_cup_body');
        expect(cupBody).toBeDefined();

        const { headRadiusX, headRadiusY, headRadiusZ } = built.resolved.derived;

        for (const drinkMode of ['drink_cup', 'sit_drink'] as const) {
          for (const f of [5, 35, 72, 102, 130]) {
            built.applyAction(f, drinkMode, 0.25);
            built.root.updateMatrixWorld(true);

            cupBox.setFromObject(cupBody!);
            cupBox.getCenter(cupCenter);
            built.animParts.headPivot.getWorldPosition(headCenter);

            // Cup center MUST be strictly outside the head ellipsoid (never swallowed inside skull!)
            const dx = (cupCenter.x - headCenter.x) / headRadiusX;
            const dy = (cupCenter.y - headCenter.y) / headRadiusY;
            const dz = (cupCenter.z - headCenter.z) / headRadiusZ;
            const normHeadDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            expect(normHeadDist).toBeGreaterThan(1.02);

            const hipWorld = new THREE.Vector3();
            built.animParts.hipPivot.getWorldPosition(hipWorld);
            // Cup must always project cleanly in front (+Z) of the character's torso/hips
            expect(cupCenter.z - hipWorld.z).toBeGreaterThan(0.32);

            // Cup stays strictly upright during lift (f=35) and lower (f=130)
            built.animParts.handGroupR.getWorldQuaternion(cupQuat);
            cupUp.set(0, 1, 0).applyQuaternion(cupQuat);
            if (f === 35 || f === 130) {
              expect(cupUp.y).toBeGreaterThan(0.985);
            }
          }
        }

        built.dispose();
      }
    }
  });

  it('full scene interaction loop: walk_to -> sit -> pick_up -> drink -> put_down -> stand_up -> walk_to aligns chair height/yaw and never glides seated', () => {
    const meterScale = 1.7 / 2.9875;
    const seatHeightM = 0.40;
    const chairYaw = 0;

    const actor = new Actor3DRig({
      characterId: 'host_meocam',
      outfitId: 'host_meocam',
      variant: 'standard',
      isHost: true,
      spec: getCharacterSpecById('host_meocam'),
    });
    actor.root.scale.setScalar(meterScale);

    const marks = {
      chair_approach: [0.0, 0, 0.38] as const,
      chair_spot: [0.0, 0, 0.06] as const,
      exit_spot: [0.55, 0, 0.88] as const,
    };
    const props = {
      tea_cup: [0.34, 0.66, 0.42] as const,
    };
    const seats = {
      chair_spot: {
        pos: [0.0, 0, 0.06] as const,
        yaw: chairYaw,
        seatHeightWorldY: seatHeightM,
      },
    };
    const steps: InteractionStep[] = [
      { verb: 'walk_to', args: ['chair_approach'], start_frame: 0, end_frame: 42 },
      { verb: 'sit', args: ['chair_spot'], start_frame: 42, end_frame: 82 },
      { verb: 'pick_up', args: ['tea_cup'], start_frame: 82, end_frame: 116 },
      { verb: 'drink', args: ['tea_cup'], start_frame: 116, end_frame: 176 },
      { verb: 'put_down', args: ['tea_cup'], start_frame: 176, end_frame: 206 },
      { verb: 'stand_up', args: ['chair_approach'], start_frame: 206, end_frame: 234 },
      { verb: 'walk_to', args: ['exit_spot'], start_frame: 234, end_frame: 270 },
    ];

    const evalAt = (f: number) =>
      evaluateInteractionSequence({
        frame: f,
        shotStartFrame: 0,
        shotEndFrame: 270,
        steps,
        stageMarks: marks,
        propScenePositions: props,
        seatTargets: seats,
        actorWorldScale: meterScale,
        initialPos: [-0.42, 0, 0.84],
        initialYaw: Math.atan2(0.42, -0.46),
      });

    // 1. Walking toward chair
    const walkingIn = evalAt(20);
    expect(walkingIn.activeVerb).toBe('walk_to');
    expect(walkingIn.isSeated).toBe(false);
    expect(walkingIn.walkWeight).toBeGreaterThan(0.5);

    // 2. Seated cleanly ON chair, facing chairYaw (back to backrest!), pelvis ABOVE chair seat!
    const seated = evalAt(80);
    expect(seated.isSeated).toBe(true);
    expect(seated.sitBlend).toBeGreaterThan(0.95);
    expect(Math.abs(seated.actorYaw - chairYaw)).toBeLessThan(0.06);
    expect(seated.seatHeightWorldY).toBeCloseTo(seatHeightM, 3);

    const idlePose = evaluateActionPose('idle', 80, {
      fps: 30,
      mood: 'neutral',
      characterId: 'host_meocam',
      isTalking: false,
      hasProp: false,
    });
    actor.applyPose(idlePose, {
      frame: 80,
      fps: 30,
      mood: 'neutral',
      interactionLayer: {
        sitBlend: seated.sitBlend,
        seatHeightNative: seated.seatHeightWorldY! / meterScale,
      },
    });
    actor.root.updateMatrixWorld(true);
    const pelvisWorld = new THREE.Vector3();
    actor.pelvisGroup.getWorldPosition(pelvisWorld);
    expect(pelvisWorld.y).toBeGreaterThanOrEqual(seatHeightM + 0.015);

    // 3. Picking up cup while seated: legs stay locked to chairYaw (torso rotates instead!), atomic transfer
    const pickingSeated = evalAt(106);
    expect(pickingSeated.activeVerb).toBe('pick_up');
    expect(pickingSeated.isSeated).toBe(true);
    expect(Math.abs(pickingSeated.actorYaw - chairYaw)).toBeLessThan(0.06);
    expect(pickingSeated.holdingPropId).toBe('tea_cup');
    expect(pickingSeated.scenePropHiddenId).toBe('tea_cup');

    // 4. Drinking while seated
    const sippingSeated = evalAt(148);
    expect(sippingSeated.activeVerb).toBe('drink');
    expect(sippingSeated.drinkPhase).toBe('sip');
    expect(sippingSeated.cupWorldTiltX).toBeLessThan(-0.35);
    expect(sippingSeated.cupLiquidLevel01).toBeLessThan(0.9);

    // 5. Put down restores table prop atomically
    const putDownDone = evalAt(200);
    expect(putDownDone.holdingPropId).toBeNull();
    expect(putDownDone.scenePropHiddenId).toBeNull();

    // 6. Stand up cleanly resets sitBlend & seatHeightWorldY
    const stoodUp = evalAt(232);
    expect(stoodUp.activeVerb).toBe('stand_up');
    expect(stoodUp.isSeated).toBe(false);
    expect(stoodUp.sitBlend).toBeLessThan(0.05);
    expect(stoodUp.seatHeightWorldY).toBeNull();

    // 7. Walking away cleanly while standing
    const walkingOut = evalAt(254);
    expect(walkingOut.activeVerb).toBe('walk_to');
    expect(walkingOut.isSeated).toBe(false);
    expect(walkingOut.sitBlend).toBe(0);
    expect(walkingOut.walkWeight).toBeGreaterThan(0.5);

    const arrivedExit = evalAt(270);
    expect(arrivedExit.actorPosition.distanceTo(new THREE.Vector3(0.55, 0, 0.88))).toBeLessThan(0.05);

    // 8. Safety: walk_to immediately after sit (without explicit stand_up) must still stand up automatically!
    const directWalkFromSit = evaluateInteractionSequence({
      frame: 100,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [
        { verb: 'sit', args: ['chair_spot'], start_frame: 0, end_frame: 40 },
        { verb: 'walk_to', args: ['exit_spot'], start_frame: 40, end_frame: 120 },
      ],
      stageMarks: marks,
      propScenePositions: props,
      seatTargets: seats,
      actorWorldScale: meterScale,
      initialPos: [0, 0, 0.38],
      initialYaw: 0,
    });
    expect(directWalkFromSit.isSeated).toBe(false);
    expect(directWalkFromSit.sitBlend).toBe(0);
  });
});
