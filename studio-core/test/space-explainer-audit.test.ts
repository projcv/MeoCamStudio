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
import { animateAssetMesh3D, buildAssetMesh3D } from '../../src/studio/assetMesh3D';
import type { AssetAnimationState } from '../../src/studio/assetLibrary';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { clampToCamVolume } from '../../src/scene/camVolume';
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxJson from '../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import spaceSunVanishRaw from '../../episodes/space-sun-vanish-60fps/script.md?raw';
import { Actor3DRig } from '../src/engine/Actor3D';
import {
  getCharacterSpecById,
  workshopSpecToStageSpec,
} from '../src/content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../src/character/spec/archetypes';
import { evaluateActionPose } from '../src/engine/actions';
import { evaluateInteractionSequence } from '../src/engine/interaction/verbs';
import { resolveActorSampleFrame } from '../src/engine/style/quantize';
import {
  CinematicCameraController,
  collectSceneCameraObstacles,
} from '../src/engine/CinematicCameraController';
import {
  ExplainerDiagram3DStage,
  computeDiagramTingTimeSec,
  shouldRenderDiagramIn3D,
} from '../src/engine/props/ExplainerDiagram3D';
import { mixDiagramTingIntoStereo } from '../../src/studio/diagramChimeAudio';
import { ParticleFX3D } from '../src/engine/fx/ParticleFX3D';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const ALL_ASSETS_LIST = mergeAssetCatalog([]);
const KNOWN_OBJECTS = new Set<string>(ALL_ASSETS_LIST.map((a) => a.assetId));
const ALL_ASSETS_MAP = new Map(ALL_ASSETS_LIST.map((a) => [a.assetId, a]));

const ALL_10_SPACE_ASSETS = [
  'space_earth_moon_system',
  'space_earth_tilted_axis',
  'space_moon_craters',
  'space_sun_corona',
  'space_solar_eclipse_model',
  'space_ocean_tide_model',
  'space_saturn_planet',
  'space_rocket_launch',
  'space_satellite_orbit',
  'space_telescope_tripod',
] as const;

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

describe('Space Explainer ("Nếu Mặt Trời Biến Mất") — True 60fps 3D Technical Audit (9:16)', () => {
  const ws = createDefaultProjectWorkspace();
  const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
  const parsed = parseAndValidateScript(
    spaceSunVanishRaw,
    runtime,
    voiceProfilesJson.supported_tags,
    KNOWN_OBJECTS
  );
  const timings = parsed.script ? generateDeterministicTimings(parsed.script) : null;
  const fullPlan =
    parsed.script && timings ? buildFullShotPlan(parsed.script, timings, runtime) : null;
  const shortPlans =
    parsed.script && timings ? buildShortShotPlans(parsed.script, timings, runtime) : [];

  it('parses cleanly with 0 errors/warnings, 60s viral pacing, all 10 space 3D assets, diverse cameras & shot-scoped diagrams', () => {
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    const warnings = parsed.issues.filter((i) => i.severity === 'warning');
    expect(errors, `Parser errors: ${JSON.stringify(errors)}`).toEqual([]);
    expect(warnings, `Parser warnings: ${JSON.stringify(warnings)}`).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(fullPlan).not.toBeNull();

    const script = parsed.script!;
    const plan = fullPlan!;
    expect(script.frontmatter.rig_style).toBe('capsule_noodle');
    expect(plan.shots.length).toBe(14);
    expect(shortPlans.length).toBeGreaterThanOrEqual(1);

    const totalSec = plan.total_frames / plan.fps;
    expect(totalSec, `Total duration=${totalSec.toFixed(2)}s`).toBeGreaterThanOrEqual(48);
    expect(totalSec, `Total duration=${totalSec.toFixed(2)}s`).toBeLessThanOrEqual(80);

    // Zero adjacent duplicate camera intents
    for (let i = 1; i < plan.shots.length; i++) {
      expect(
        plan.shots[i]!.camera_intent,
        `Adjacent duplicate cam on ${plan.shots[i - 1]!.shot_id} -> ${plan.shots[i]!.shot_id}`
      ).not.toBe(plan.shots[i - 1]!.camera_intent);
    }

    // Dynamic camera ratio >= 60%
    const dynamicCount = plan.shots.filter(
      (s) =>
        Boolean(s.camera_params?.dolly) ||
        Boolean(s.camera_params?.pan) ||
        Boolean(s.camera_params?.track) ||
        (s.camera_params?.cam_shake ?? 0) > 0 ||
        s.camera_intent === 'orbit' ||
        s.camera_intent === 'reveal_pullback'
    ).length;
    expect(dynamicCount / plan.shots.length).toBeGreaterThanOrEqual(0.6);

    // Full Day -> Night -> Dusk arc
    const times = new Set(plan.shots.map((s) => s.time_of_day));
    expect(times.has('day')).toBe(true);
    expect(times.has('night')).toBe(true);
    expect(times.has('dusk')).toBe(true);

    // All 10 dedicated space 3D assets are placed across the episode
    const usedAssets = new Set<string>();
    for (const s of plan.shots) {
      for (const obj of s.scene_objects ?? []) {
        usedAssets.add(obj.asset_id);
      }
    }
    for (const spaceId of ALL_10_SPACE_ASSETS) {
      expect(usedAssets.has(spaceId), `Missing space asset in script: ${spaceId}`).toBe(true);
    }

    // Diagrams strictly shot-scoped (auto-cleared on storytelling shots)
    const diagramShots = plan.shots
      .filter((s) => Boolean(s.diagram))
      .map((s) => s.line_ids[0]);
    expect(diagramShots).toEqual(['L002', 'L005', 'L006', 'L008', 'L009', 'L012']);
  });

  it('passes 21/21 Studio QA gates and 9:16 PreRender QA with 0 critical violations', () => {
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
    const critical = pre.violations.filter((v) => v.severity === 'critical');
    expect(
      critical,
      `PreRender 9:16 critical violations: ${JSON.stringify(critical)}`
    ).toEqual([]);
    expect(pre.status).not.toBe('FAIL');
  });

  it('builds and animates all 3 space scenes, all 10 space 3D models at 60Hz, rocket/satellite flight paths & 3D smoke_plume FX', () => {
    const plan = fullPlan!;
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();

    for (const shot of plan.shots) {
      const lineId = shot.line_ids[0] ?? shot.shot_id;
      const cacheKey = `${shot.env}_${shot.time_of_day ?? 'day'}`;
      if (!sceneCache.has(cacheKey)) {
        const built = buildSceneV3(shot.env, { timeOfDay: shot.time_of_day ?? 'day' });
        built.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(built.root);
        expect(Number.isFinite(box.min.x) && Number.isFinite(box.max.y)).toBe(true);
        sceneCache.set(cacheKey, built);
      }

      for (const obj of shot.scene_objects ?? []) {
        const meta = findAsset(obj.asset_id);
        const builtObj = buildAssetMesh3D(meta, {
          instanceId: `${lineId}_${obj.asset_id}`,
        });
        builtObj.root.position.set(obj.x, obj.y ?? 0, obj.z);
        builtObj.root.scale.setScalar(obj.scale ?? 1);
        builtObj.root.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(builtObj.root);
        expect(box.isEmpty(), `${lineId} ${obj.asset_id} mesh empty`).toBe(false);
        expect(Number.isFinite(box.min.y) && Number.isFinite(box.max.y)).toBe(true);

        // Animate at two 60Hz frames (frame 1 and frame 30 @ 60fps) and verify transforms stay finite
        const animState = (obj.anim ?? 'idle') as AssetAnimationState;
        animateAssetMesh3D(builtObj, animState, 1, 60);
        const rotorZ1 = builtObj.parts.rotors[0]?.rotation.z ?? 0;
        animateAssetMesh3D(builtObj, animState, 30, 60);
        const rotorZ30 = builtObj.parts.rotors[0]?.rotation.z ?? 0;
        if (builtObj.parts.rotors.length > 0 && animState === 'rotate') {
          expect(
            Math.abs(rotorZ30 - rotorZ1),
            `${lineId} ${obj.asset_id} rotor should smoothly rotate at 60Hz`
          ).toBeGreaterThan(0.1);
        }
        builtObj.root.updateMatrixWorld(true);
        const animBox = new THREE.Box3().setFromObject(builtObj.root);
        expect(Number.isFinite(animBox.min.x) && Number.isFinite(animBox.max.y)).toBe(true);
      }

      if ((shot.fx3d?.length ?? 0) > 0) {
        const fxMgr = new ParticleFX3D();
        fxMgr.update(
          shot.fx3d!.map((fx) => ({
            type: fx.type,
            origin: [fx.x ?? 0, fx.y ?? 0.5, fx.z ?? 0] as const,
            scale: fx.scale ?? 1,
            progress01: 0.45,
            timeSec: 0.45,
            seed: 42,
          }))
        );
        expect(fxMgr.getActiveParticleCount()).toBeGreaterThan(0);
        fxMgr.dispose();
      }
    }

    // Rocket launch & satellite orbit moving paths exist on L010/L011
    const l010 = plan.shots.find((s) => s.line_ids.includes('L010'))!;
    const moving = (l010.scene_objects ?? []).filter((o) => (o.path?.length ?? 0) >= 2);
    expect(moving.length).toBeGreaterThanOrEqual(2);
  });

  it('audits Capsule-Noodle 3D rigs, telescope inspect, planet point_at, high_five & foot grounding across all 14 shots', () => {
    const plan = fullPlan!;
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
    const actorCache = new Map<string, Actor3DRig>();

    for (const shot of plan.shots) {
      const lineId = shot.line_ids[0] ?? shot.shot_id;
      const cacheKey = `${shot.env}_${shot.time_of_day ?? 'day'}`;
      let builtScene = sceneCache.get(cacheKey);
      if (!builtScene) {
        builtScene = buildSceneV3(shot.env, { timeOfDay: shot.time_of_day ?? 'day' });
        sceneCache.set(cacheKey, builtScene);
      }

      let actor = actorCache.get(shot.speaker);
      if (!actor) {
        actor = buildActorForTest(shot.speaker);
        actorCache.set(shot.speaker, actor);
      }

      const stageMarks: Record<string, readonly [number, number, number]> = {
        center: [0, 0, 0],
        partner: [1.35, 0, 0.1],
      };
      for (const m of builtScene.spec.stageMarks ?? []) {
        stageMarks[m.id] = [m.pos[0], 0, m.pos[1]];
      }
      const center = stageMarks.center!;
      const partner = stageMarks.partner!;

      const propPositions: Record<string, readonly [number, number, number]> = {};
      for (const obj of shot.scene_objects ?? []) {
        propPositions[obj.asset_id] = [obj.x, obj.y ?? 0, obj.z];
      }

      const totalFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
      const midFrame = shot.time.start_frame + Math.floor(totalFrames * 0.55);

      const inter =
        shot.act && shot.act.length > 0
          ? evaluateInteractionSequence({
              frame: midFrame,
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

      // Verify true 60fps half-frame pose sampling produces valid finite intermediate pose
      const halfFrame = resolveActorSampleFrame(midFrame + 0.5, { enabled: false });
      expect(halfFrame).toBeCloseTo(midFrame + 0.5, 5);

      const pose = evaluateActionPose(shot.action, halfFrame, {
        fps: plan.fps,
        mood: shot.mood,
        characterId: shot.speaker,
        isTalking: true,
        hasProp: Boolean(inter?.holdingPropId),
      });
      actor.applyPose(pose, {
        frame: halfFrame,
        fps: plan.fps,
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

      const spBox = new THREE.Box3().setFromObject(actor.root);
      expect(Number.isFinite(spBox.min.y) && Number.isFinite(spBox.max.y)).toBe(true);
      expect(actor.root.position.y, `${lineId} actor sank below floor`).toBeGreaterThanOrEqual(-0.02);
      expect(spBox.min.y, `${lineId} actor feet sank`).toBeGreaterThanOrEqual(-0.08);
    }
  });

  it('audits TRUE 60fps continuous camera motion (0.5 source-frame steps), 3D Slot-Reels, negative-value 3D Bar Chart (-73°C), Orbit Diagram routing & 9:16 portrait framing across all 14 shots', () => {
    const plan = fullPlan!;
    const exportFps = 60;
    const step = plan.fps / exportFps; // 0.5 source frames per 60fps output frame
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
    const obstaclesCache = new Map<string, ReturnType<typeof collectSceneCameraObstacles>>();
    const actorCache = new Map<string, Actor3DRig>();
    const camCtrl = new CinematicCameraController();
    const diagStage = new ExplainerDiagram3DStage();
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.08, 220);

    for (const shot of plan.shots) {
      const lineId = shot.line_ids[0] ?? shot.shot_id;
      const cacheKey = `${shot.env}_${shot.time_of_day ?? 'day'}`;
      let builtScene = sceneCache.get(cacheKey);
      if (!builtScene) {
        builtScene = buildSceneV3(shot.env, { timeOfDay: shot.time_of_day ?? 'day' });
        sceneCache.set(cacheKey, builtScene);
        obstaclesCache.set(cacheKey, collectSceneCameraObstacles(builtScene.root));
      }
      const obstacles = obstaclesCache.get(cacheKey)!;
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

      const totalSourceFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
      const totalOut60Frames = Math.max(1, Math.round((totalSourceFrames / plan.fps) * exportFps));
      const durSec = totalSourceFrames / plan.fps;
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

      let prevCamPos: THREE.Vector3 | null = null;
      let maxFrameJump60Hz = 0;
      const stableHeadTopY = Math.max(1.72, actor.getStandingHeadTopHeightMeters() + 0.18);

      // True 60fps simulation: every 1/60s output frame
      for (let outIdx = 0; outIdx < totalOut60Frames; outIdx++) {
        const localSourceF = outIdx * step;
        const globalSourceF = shot.time.start_frame + localSourceF;

        camCtrl.evaluateAndApply(cam, {
          shotId: shot.shot_id,
          env: shot.env,
          aspect: '9x16',
          intent: shot.camera_intent,
          speaker: shot.speaker,
          partner: shot.partner ?? null,
          shotLocalFrame: localSourceF,
          shotTotalFrames: totalSourceFrames,
          globalFrame: globalSourceF,
          fps: plan.fps,
          subjectFeetWorld: [center[0], 0, center[2]],
          headTopWorldY: stableHeadTopY,
          headRadiusM: actor.getHeadRadiusMeters(),
          subjectYawRad: 0,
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
        expect(cam.position.y, `${lineId} out60=${outIdx} camera below floor`).toBeGreaterThan(0.25);

        // Speaker head stays inside 9:16 portrait vertical frustum (skip close-up insert L003 & rocket track L010)
        if (
          shot.camera_intent !== 'insert' &&
          !shot.camera_params?.track &&
          (outIdx % 30 === 0 || outIdx === totalOut60Frames - 1)
        ) {
          cam.updateMatrixWorld(true);
          cam.updateProjectionMatrix();
          const headNdc = new THREE.Vector3(center[0], 1.45, center[2]).project(cam);
          expect(
            Math.abs(headNdc.y),
            `${lineId} out60=${outIdx} speaker head clipped in 9:16 (ndc.y=${headNdc.y.toFixed(2)})`
          ).toBeLessThan(0.98);
        }

        if (prevCamPos) {
          maxFrameJump60Hz = Math.max(maxFrameJump60Hz, prevCamPos.distanceTo(cam.position));
        }
        prevCamPos = cam.position.clone();

        if (shot.diagram && (outIdx % 30 === 0 || outIdx === totalOut60Frames - 1)) {
          if (shot.diagram.type === 'orbit') {
            // Orbit physics simulation stays on dedicated vector overlay
            expect(shouldRenderDiagramIn3D(shot.diagram)).toBe(false);
          } else {
            expect(shouldRenderDiagramIn3D(shot.diagram)).toBe(true);
            const diagFrame = diagStage.updateFrame(shot.diagram, {
              camera: cam,
              actorWorldPos: [center[0], 0, center[2]],
              actorHeadTopY: stableHeadTopY,
              isPortrait: true,
              shotElapsedSec: outIdx / exportFps,
              shotDurationSec: durSec,
            });
            expect(diagFrame.visible).toBe(true);
            expect(Number.isFinite(diagFrame.worldCenter.y)).toBe(true);
          }
        }
      }

      // True 60Hz camera smoothness: per-1/60s step must be extra smooth (< 0.22m/frame)
      expect(
        maxFrameJump60Hz,
        `${lineId} 60fps per-frame camera jump too large (${maxFrameJump60Hz.toFixed(3)}m/frame)`
      ).toBeLessThan(0.22);

      // Verify negative bar chart (-73°C) geometry stays finite & non-NaN in ExplainerDiagram3DStage
      if (lineId === 'L008' && shot.diagram) {
        diagStage.root.updateMatrixWorld(true);
        const diagBox = new THREE.Box3().setFromObject(diagStage.root);
        expect(diagBox.isEmpty(), 'L008 negative-value 3D bar chart empty').toBe(false);
        expect(Number.isFinite(diagBox.min.y) && Number.isFinite(diagBox.max.y)).toBe(true);
      }

      // Verify Slot-Reel TING! timing & stereo chime on L002, L006, L012
      if (shot.diagram?.style === 'slot') {
        const tingSec = computeDiagramTingTimeSec(shot.diagram, durSec);
        expect(tingSec).toBeGreaterThan(0.7);
        expect(tingSec).toBeLessThan(durSec * 0.85);

        const sr = 44100;
        const left = new Float32Array(sr * 2);
        const right = new Float32Array(sr * 2);
        mixDiagramTingIntoStereo(left, right, sr, 0.25, 0.7);
        let peak = 0;
        for (let k = 0; k < left.length; k++) {
          peak = Math.max(peak, Math.abs(left[k]!));
        }
        expect(peak).toBeGreaterThan(0.15);
        expect(peak).toBeLessThanOrEqual(1.0);
      }
    }

    diagStage.dispose();
  });
});
