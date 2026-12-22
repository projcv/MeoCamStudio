import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../pipeline/timingsGenerator';
import { buildFullShotPlan, buildShortShotPlans } from '../../pipeline/planner';
import { runNineGateQa } from '../../pipeline/qaEngine';
import { validateShotPlanPreRender } from '../../pipeline/qaPreRender';
import {
  buildRuntimePackManifest,
  createDefaultProjectWorkspace,
} from '../../src/studio/projectRegistry';
import { mergeAssetCatalog } from '../../src/studio/assetLibrary';
import { buildAssetMesh3D } from '../../src/studio/assetMesh3D';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { clampToCamVolume } from '../../src/scene/camVolume';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxJson from '../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import fullAudit80sRaw from '../../episodes/full-interaction-audit-80s/script.md?raw';
import { Actor3DRig } from '../src/engine/Actor3D';
import {
  getCharacterSpecById,
  workshopSpecToStageSpec,
} from '../src/content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../src/character/spec/archetypes';
import { evaluateActionPose } from '../src/engine/actions';
import { evaluateInteractionSequence } from '../src/engine/interaction/verbs';
import { applyStatefulSubPartAnimation } from '../src/engine/props/DiegeticSurface3D';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
} from '../src/engine/CinematicCameraController';
import { CAMERA_INTENT_IDS } from '../src/registry/enums';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const ALL_ASSETS_LIST = mergeAssetCatalog([]);
const KNOWN_OBJECTS = new Set<string>(ALL_ASSETS_LIST.map((a) => a.assetId));
const ALL_ASSETS_MAP = new Map(ALL_ASSETS_LIST.map((a) => [a.assetId, a]));

function findAsset(id: string) {
  const item = ALL_ASSETS_MAP.get(id);
  if (!item) throw new Error(`Missing shared asset: ${id}`);
  return item;
}

function buildActorForTest(characterId: string): Actor3DRig {
  const arch = CHARACTER_ARCHETYPES.find((a) => a.id === characterId);
  const stageSpec = arch
    ? workshopSpecToStageSpec(arch)
    : getCharacterSpecById(characterId) ?? workshopSpecToStageSpec(CHARACTER_ARCHETYPES[0]!);
  return new Actor3DRig({
    characterId: stageSpec.id,
    outfitId: stageSpec.id,
    variant: stageSpec.body.type,
    spec: stageSpec,
  });
}

describe('80s Full Multi-Interaction & Camera 3D Technical Audit', () => {
  const ws = createDefaultProjectWorkspace();
  const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
  const parsed = parseAndValidateScript(
    fullAudit80sRaw,
    runtime,
    voiceProfilesJson.supported_tags,
    KNOWN_OBJECTS
  );
  const timings = parsed.script ? generateDeterministicTimings(parsed.script) : null;
  const fullPlan =
    parsed.script && timings
      ? buildFullShotPlan(parsed.script, timings, runtime)
      : null;
  const shortPlans =
    parsed.script && timings
      ? buildShortShotPlans(parsed.script, timings, runtime)
      : [];

  it('parses cleanly with 0 errors/warnings, ~70-110s duration, 18 shots, and covers ALL 9 camera intents + 4 scenes', () => {
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    const warnings = parsed.issues.filter((i) => i.severity === 'warning');
    expect(errors, `Parser errors: ${JSON.stringify(errors)}`).toEqual([]);
    expect(warnings, `Parser warnings: ${JSON.stringify(warnings)}`).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(fullPlan).not.toBeNull();

    expect(parsed.script!.frontmatter.rig_style).toBe('capsule_noodle');
    expect(fullPlan!.shots.length).toBe(18);
    expect(shortPlans.length).toBeGreaterThanOrEqual(1);

    const totalSec = fullPlan!.total_frames / fullPlan!.fps;
    expect(totalSec).toBeGreaterThanOrEqual(65);
    expect(totalSec).toBeLessThanOrEqual(120);

    // Every single canonical camera intent is exercised
    const usedIntents = new Set(fullPlan!.shots.map((s) => s.camera_intent));
    for (const intent of CAMERA_INTENT_IDS) {
      expect(usedIntents.has(intent), `Missing camera intent ${intent}`).toBe(true);
    }

    // All 4 scenes present
    const usedEnvs = new Set(fullPlan!.shots.map((s) => s.env));
    expect(usedEnvs.has('endless_highway')).toBe(true);
    expect(usedEnvs.has('city_street_day')).toBe(true);
    expect(usedEnvs.has('tra_da_via_he')).toBe(true);
    expect(usedEnvs.has('village_yard')).toBe(true);
  });

  it('passes 100% of 21/21 Studio QA gates and 9:16 PreRender QA', () => {
    expect(parsed.script).not.toBeNull();
    expect(timings).not.toBeNull();
    expect(fullPlan).not.toBeNull();

    const qa = runNineGateQa(parsed.script!, timings!, fullPlan!, {
      manifest: runtime,
      sfxCatalog: SFX_CATALOG,
      bgmCatalog: BGM_CATALOG,
    });
    const failedGates = qa.report.gates.filter((g) => g.status === 'fix');
    expect(
      failedGates,
      `Failed QA gates: ${JSON.stringify(failedGates.map((g) => `${g.gate}: ${g.detail}`))}`
    ).toEqual([]);
    expect(qa.report.overall_pass).toBe(true);

    const pre = validateShotPlanPreRender(fullPlan!, '9:16');
    const criticalViolations = pre.violations.filter((v) => v.severity === 'critical');
    expect(criticalViolations).toEqual([]);
    expect(pre.status).not.toBe('FAIL');
  });

  it('BUG #1 regression: car driver door swings cleanly OUTWARD (-X), NEVER inward through the driver seat', () => {
    for (const vehicleId of ['vehicle_sedan_car', 'vehicle_taxi', 'vehicle_police_suv']) {
      const built = buildAssetMesh3D(findAsset(vehicleId), { instanceId: `test_${vehicleId}` });
      built.root.updateMatrixWorld(true);
      const door = built.root.getObjectByName('part_driver_door');
      expect(door, `${vehicleId} must have part_driver_door`).toBeTruthy();

      const pivotWorld = new THREE.Vector3();
      door!.getWorldPosition(pivotWorld);

      // Measure back edge of the door panel (local z = -0.72) when closed vs open
      const closedBackEdge = new THREE.Vector3(0, 0, -0.72);
      door!.localToWorld(closedBackEdge);

      const res = applyStatefulSubPartAnimation(built.root, {
        state: 'door_open',
        progress01: 0.9,
      });
      built.root.updateMatrixWorld(true);
      expect(res.doorOpenAngleRad).toBeGreaterThan(0.9);
      expect(door!.rotation.y).toBeGreaterThan(0.9);

      const openBackEdge = new THREE.Vector3(0, 0, -0.72);
      door!.localToWorld(openBackEdge);

      // Driver door is on the LEFT (-X): opening MUST swing back edge FURTHER LEFT (-X), never +X into the cabin!
      expect(openBackEdge.x).toBeLessThan(pivotWorld.x - 0.35);
      expect(openBackEdge.x).toBeLessThan(closedBackEdge.x - 0.35);
    }
  });

  it('BUG #2 & #3 regression: act=dismount(vehicle_sedan_car) exits cleanly OUTSIDE left driver door, stands up, and releases wheel anchor', () => {
    const carPos: readonly [number, number, number] = [0.25, 0, -0.20];
    const startEval = evaluateInteractionSequence({
      frame: 0,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [{ verb: 'dismount', args: ['vehicle_sedan_car'] }],
      stageMarks: { center: [0, 0, 0] },
      propScenePositions: { vehicle_sedan_car: carPos },
      actorWorldScale: 1,
    });
    const endEval = evaluateInteractionSequence({
      frame: 118,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [{ verb: 'dismount', args: ['vehicle_sedan_car'] }],
      stageMarks: { center: [0, 0, 0] },
      propScenePositions: { vehicle_sedan_car: carPos },
      actorWorldScale: 1,
    });

    // Starts seated near driver seat, finishes standing cleanly outside the 0.46m car half-width on the left (-X)!
    expect(startEval.sitBlend).toBeGreaterThan(0.9);
    expect(endEval.sitBlend).toBeLessThan(0.05);
    expect(endEval.activeAnchorTargetId).toBeNull();
    expect(endEval.actorPosition.x).toBeLessThan(carPos[0] - 0.78);
    expect(Math.abs(endEval.actorPosition.y)).toBeLessThan(0.02);
  });

  it('BUG #4 regression: plant() and chop(tool_axe, plant_ancient_tree) approach within natural contact standoff of tree', () => {
    const treePos: readonly [number, number, number] = [1.45, 0, -0.60];

    const plantMid = evaluateInteractionSequence({
      frame: 65,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [{ verb: 'plant', args: ['plant_ancient_tree'] }],
      stageMarks: { center: [0, 0, 0] },
      propScenePositions: { plant_ancient_tree: treePos },
      actorWorldScale: 1,
    });
    const plantDist = Math.hypot(
      plantMid.actorPosition.x - treePos[0],
      plantMid.actorPosition.z - treePos[2]
    );
    expect(plantDist).toBeGreaterThanOrEqual(0.50);
    expect(plantDist).toBeLessThanOrEqual(0.75);
    expect(plantMid.kneelBlend).toBeGreaterThan(0.6);

    const chopMid = evaluateInteractionSequence({
      frame: 65,
      shotStartFrame: 0,
      shotEndFrame: 120,
      steps: [{ verb: 'chop', args: ['tool_axe', 'plant_ancient_tree'] }],
      stageMarks: { center: [0, 0, 0] },
      propScenePositions: {
        plant_ancient_tree: treePos,
        tool_axe: [0.55, 0, -0.20],
      },
      actorWorldScale: 1,
    });
    const chopDist = Math.hypot(
      chopMid.actorPosition.x - treePos[0],
      chopMid.actorPosition.z - treePos[2]
    );
    expect(chopDist).toBeGreaterThanOrEqual(0.65);
    expect(chopDist).toBeLessThanOrEqual(0.90);
    expect(chopMid.holdingPropId).toBe('tool_axe');
  });

  it('BUG #5 & #7 regression: shake_hand, high_five, hand_over, and hug step into physical reach without clipping', () => {
    const partnerPos: readonly [number, number, number] = [1.65, 0, 0.20];

    for (const [verb, args, minD, maxD] of [
      ['shake_hand', ['partner'], 0.72, 0.92],
      ['high_five', ['partner'], 0.72, 0.92],
      ['hand_over', ['letter'], 0.72, 0.92],
      ['hug', ['partner'], 0.56, 0.70],
    ] as const) {
      const mid = evaluateInteractionSequence({
        frame: 65,
        shotStartFrame: 0,
        shotEndFrame: 120,
        steps: [{ verb, args: [...args] }],
        stageMarks: { center: [0, 0, 0], partner: partnerPos },
        propScenePositions: {},
        partnerPos,
        actorWorldScale: 1,
      });
      const dist = Math.hypot(
        mid.actorPosition.x - partnerPos[0],
        mid.actorPosition.z - partnerPos[2]
      );
      expect(dist, `${verb} reach distance (${dist.toFixed(2)}m)`).toBeGreaterThanOrEqual(minD);
      expect(dist, `${verb} reach distance (${dist.toFixed(2)}m)`).toBeLessThanOrEqual(maxD);
      expect(mid.partnerState).toBeTruthy();
    }
  });

  it('full 18-shot 3D rig + camera simulation: grounded limbs, zero NaN, ladder climber stays in frame, unobstructed 9:16 camera', () => {
    expect(fullPlan).not.toBeNull();
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
    const obstaclesCache = new Map<string, ReturnType<typeof collectSceneCameraObstacles>>();
    const actorCache = new Map<string, Actor3DRig>();

    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.08, 220);
    const controller = new CinematicCameraController();

    for (const shot of fullPlan!.shots) {
      let builtScene = sceneCache.get(shot.env);
      if (!builtScene) {
        builtScene = buildSceneV3(shot.env, { timeOfDay: 'day' });
        sceneCache.set(shot.env, builtScene);
        obstaclesCache.set(shot.env, collectSceneCameraObstacles(builtScene.root));
      }
      const obstacles = obstaclesCache.get(shot.env)!;
      const spec = builtScene.spec;

      let actor = actorCache.get(shot.speaker);
      if (!actor) {
        actor = buildActorForTest(shot.speaker);
        actorCache.set(shot.speaker, actor);
      }

      const stageMarks: Record<string, readonly [number, number, number]> = {
        center: [0, 0, 0],
        partner: [1.35, 0, 0.1],
      };
      for (const m of spec.stageMarks ?? []) {
        stageMarks[m.id] = [m.pos[0], 0, m.pos[1]];
      }
      const center = stageMarks.center!;
      const partner = stageMarks.partner!;

      const propPositions: Record<string, readonly [number, number, number]> = {};
      for (const obj of shot.scene_objects ?? []) {
        propPositions[obj.asset_id] = [obj.x, obj.y ?? 0, obj.z];
      }

      const totalFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
      for (const frac of [0.1, 0.5, 0.9]) {
        const localF = Math.floor(totalFrames * frac);
        const globalF = shot.time.start_frame + localF;

        const inter =
          shot.act && shot.act.length > 0
            ? evaluateInteractionSequence({
                frame: globalF,
                shotStartFrame: shot.time.start_frame,
                shotEndFrame: shot.time.end_frame,
                steps: shot.act,
                stageMarks,
                propScenePositions: propPositions,
                partnerPos: shot.partner ? partner : undefined,
                actorWorldScale: 1,
              })
            : null;

        const pos = inter ? inter.actorPosition : new THREE.Vector3(center[0], 0, center[2]);
        actor.root.position.copy(pos);
        actor.root.rotation.set(0, inter ? inter.actorYaw : 0, 0);

        const pose = evaluateActionPose(shot.action, globalF, {
          fps: fullPlan!.fps,
          mood: shot.mood,
          characterId: shot.speaker,
          isTalking: frac === 0.5,
          hasProp: Boolean(inter?.holdingPropId),
        });
        actor.applyPose(pose, {
          frame: globalF,
          fps: fullPlan!.fps,
          mood: shot.mood,
          expressionOverride: shot.expression,
          rightArmOverride: inter?.rightArmIK ?? undefined,
          leftArmOverride: inter?.leftArmIK ?? undefined,
          interactionLayer: inter
            ? {
                torsoLeanX: inter.torsoLeanX,
                torsoYawY: inter.torsoYawY,
                headNodX: inter.headNodX,
                headTurnY: inter.headTurnY,
                headTiltZ: inter.headTiltZ,
                sitBlend: inter.sitBlend,
                kneelBlend: inter.kneelBlend,
                lieBlend: inter.lieBlend,
                crouchBlend: inter.crouchBlend,
                rideBlend: inter.rideBlend,
                walkWeight: inter.walkWeight,
                walkPhaseRad: inter.walkPhaseRad,
              }
            : undefined,
        });
        actor.root.updateMatrixWorld(true);

        // Verify all coordinates finite and actor never sinks beneath floor
        expect(Number.isFinite(actor.root.position.x)).toBe(true);
        expect(Number.isFinite(actor.root.position.y)).toBe(true);
        expect(Number.isFinite(actor.root.position.z)).toBe(true);
        expect(actor.root.position.y).toBeGreaterThanOrEqual(-0.02);

        // Match StudioViewport3D BUG #6 fix: track ladder elevation so climber stays framed!
        const stableFeetY = actor.root.position.y > 0.08 ? actor.root.position.y : 0;
        const stableHeadTopY =
          stableFeetY + Math.max(1.72, actor.getStandingHeadTopHeightMeters() + 0.18);

        const vol = spec.camVolume?.[0];
        const roomBounds = vol
          ? {
              minX: vol.min[0],
              maxX: vol.max[0],
              minY: vol.min[1],
              maxY: vol.max[1],
              minZ: vol.min[2],
              maxZ: vol.max[2],
            }
          : null;

        controller.evaluateAndApply(cam, {
          shotId: shot.shot_id,
          env: shot.env,
          aspect: '9x16',
          intent: shot.camera_intent,
          speaker: shot.speaker,
          partner: shot.partner ?? null,
          shotLocalFrame: localF,
          shotTotalFrames: totalFrames,
          globalFrame: globalF,
          fps: fullPlan!.fps,
          subjectFeetWorld: [actor.root.position.x, stableFeetY, actor.root.position.z],
          headTopWorldY: stableHeadTopY,
          headRadiusM: actor.getHeadRadiusMeters(),
          subjectYawRad: actor.root.rotation.y,
          secondarySubjectWorld: shot.partner ? partner : null,
          targetWorldOverride: null,
          targetIsProp: false,
          actorCount: shot.partner ? 2 : 1,
          roomBounds,
          clampCamVolume: spec.camVolume.length > 0 ? (v) => clampToCamVolume(spec, v) : null,
          cameraParams: shot.camera_params,
          furnitureMeshes: obstacles.furnitureMeshes,
          wallMeshes: obstacles.wallMeshes,
        });

        expect(Number.isFinite(cam.position.x)).toBe(true);
        expect(Number.isFinite(cam.position.y)).toBe(true);
        expect(Number.isFinite(cam.position.z)).toBe(true);
        expect(cam.position.y).toBeGreaterThan(0.25);

        // Specifically verify L006 ladder climber's head stays well inside the vertical 9:16 NDC frustum!
        if (shot.line_ids.includes('L006') && frac === 0.9) {
          expect(actor.root.position.y).toBeGreaterThan(1.0);
          cam.updateMatrixWorld(true);
          cam.updateProjectionMatrix();
          const headNdc = new THREE.Vector3(
            actor.root.position.x,
            actor.root.position.y + 1.55,
            actor.root.position.z
          ).project(cam);
          expect(headNdc.y).toBeLessThan(0.95);
          expect(headNdc.y).toBeGreaterThan(-0.95);
        }
      }
    }
  });
});
