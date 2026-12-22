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
import mirrorHorseRaceRaw from '../../episodes/mirror-horse-race/script.md?raw';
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

describe('Mirror Horse Race Reference Adaptation — Full 3D Technical Audit (9:16)', () => {
  const ws = createDefaultProjectWorkspace();
  const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);
  const parsed = parseAndValidateScript(
    mirrorHorseRaceRaw,
    runtime,
    voiceProfilesJson.supported_tags,
    KNOWN_OBJECTS
  );
  const timings = parsed.script ? generateDeterministicTimings(parsed.script) : null;
  const fullPlan =
    parsed.script && timings ? buildFullShotPlan(parsed.script, timings, runtime) : null;
  const shortPlans =
    parsed.script && timings ? buildShortShotPlans(parsed.script, timings, runtime) : [];

  it('parses cleanly with 0 errors/warnings, ~55-82s pacing matching 63s reference, diverse cameras, day→dusk→night arc & shot-scoped 3D diagrams', () => {
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    const warnings = parsed.issues.filter((i) => i.severity === 'warning');
    expect(errors, `Parser errors: ${JSON.stringify(errors)}`).toEqual([]);
    expect(warnings, `Parser warnings: ${JSON.stringify(warnings)}`).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(fullPlan).not.toBeNull();

    const script = parsed.script!;
    const plan = fullPlan!;
    expect(script.frontmatter.rig_style).toBe('capsule_noodle');
    expect(plan.shots.length).toBe(15);
    expect(shortPlans.length).toBeGreaterThanOrEqual(1);

    const totalSec = plan.total_frames / plan.fps;
    expect(totalSec).toBeGreaterThanOrEqual(50);
    expect(totalSec).toBeLessThanOrEqual(82);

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

    // Day -> Dusk -> Night emotional lighting progression
    const times = new Set(plan.shots.map((s) => s.time_of_day));
    expect(times.has('day')).toBe(true);
    expect(times.has('dusk')).toBe(true);
    expect(times.has('night')).toBe(true);

    // 3D Diagrams strictly scoped to L002 (100-1 odds), L013 (light vs telegraph), L015 (#9 winner)
    const diagramShots = plan.shots
      .filter((s) => Boolean(s.diagram))
      .map((s) => s.line_ids[0]);
    expect(diagramShots).toEqual(['L002', 'L013', 'L015']);
  });

  it('passes 100% of 21/21 Studio QA gates and 9:16 PreRender QA with 0 critical violations', () => {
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

  it('builds every 3D scene, prop, elevated piggy bank on table, moving horse/cart paths, diegetic counters & 3D particle FX cleanly', () => {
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

        if (obj.state) {
          const res = applyStatefulSubPartAnimation(builtObj.root, {
            state: obj.state,
            progress01: 0.75,
            stateFrom: obj.state_from,
            stateTo: obj.state_to,
          });
          expect(res).toBeTruthy();
        }
      }

      if ((shot.fx3d?.length ?? 0) > 0) {
        const fxMgr = new ParticleFX3D();
        fxMgr.update(
          shot.fx3d!.map((fx) => ({
            type: fx.type,
            origin: [0, 0.8, 0] as const,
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

    // Specific L001 check: piggy bank sits cleanly ON TOP of furn_wooden_table (no floating/sinking)
    const l001 = plan.shots[0]!;
    const tableSpec = l001.scene_objects?.find((o) => o.asset_id === 'furn_wooden_table');
    const piggySpec = l001.scene_objects?.find((o) => o.asset_id === 'prop_piggy_bank');
    expect(tableSpec).toBeTruthy();
    expect(piggySpec).toBeTruthy();

    const tableMesh = buildAssetMesh3D(findAsset('furn_wooden_table'), { instanceId: 'l001_tbl' });
    tableMesh.root.scale.setScalar(tableSpec!.scale ?? 1);
    tableMesh.root.updateMatrixWorld(true);
    const tableTopY = new THREE.Box3().setFromObject(tableMesh.root).max.y;

    const piggyMesh = buildAssetMesh3D(findAsset('prop_piggy_bank'), { instanceId: 'l001_piggy' });
    piggyMesh.root.position.set(piggySpec!.x, piggySpec!.y ?? 0, piggySpec!.z);
    piggyMesh.root.scale.setScalar(piggySpec!.scale ?? 1);
    piggyMesh.root.updateMatrixWorld(true);
    const piggyMinY = new THREE.Box3().setFromObject(piggyMesh.root).min.y;

    expect(
      piggyMinY,
      `Piggy bank bottom (${piggyMinY.toFixed(3)}m) vs table top (${tableTopY.toFixed(3)}m)`
    ).toBeGreaterThanOrEqual(tableTopY - 0.14);
    expect(
      piggyMinY,
      `Piggy bank bottom (${piggyMinY.toFixed(3)}m) vs table top (${tableTopY.toFixed(3)}m)`
    ).toBeLessThanOrEqual(tableTopY + 0.14);

    // Moving paths exist on L001 (slow horse), L008 (favorite horse), L012 (milk cart + horse), L014 (comeback horse)
    for (const lineId of ['L001', 'L008', 'L012', 'L014']) {
      const s = plan.shots.find((x) => x.line_ids.includes(lineId))!;
      const moving = (s.scene_objects ?? []).filter((o) => (o.path?.length ?? 0) >= 2);
      expect(moving.length, `${lineId} should have moving path objects`).toBeGreaterThanOrEqual(1);
    }
  });

  it('audits Capsule-Noodle 3D rigs, hammer/inspect/hand_over IK verbs, foot grounding & indoor crowd clearance across all 15 shots', () => {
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

      const pose = evaluateActionPose(shot.action, midFrame, {
        fps: plan.fps,
        mood: shot.mood,
        characterId: shot.speaker,
        isTalking: true,
        hasProp: Boolean(inter?.holdingPropId),
      });
      actor.applyPose(pose, {
        frame: midFrame,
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

      // Verify L001 hammer(prop_piggy_bank) approaches within striking distance without overlapping table center
      if (lineId === 'L001' && inter) {
        const dist = Math.hypot(pos.x - 0.75, pos.z - -0.15);
        expect(dist, `L001 hammer approach dist=${dist.toFixed(2)}m`).toBeGreaterThanOrEqual(0.45);
        expect(dist, `L001 hammer approach dist=${dist.toFixed(2)}m`).toBeLessThanOrEqual(1.15);
      }

      // Verify L010 hand_over(letter) reaches partner cleanly without clipping
      if (lineId === 'L010' && inter) {
        const dist = Math.hypot(pos.x - partner[0], pos.z - partner[2]);
        expect(dist, `L010 hand_over dist=${dist.toFixed(2)}m`).toBeGreaterThanOrEqual(0.68);
        expect(dist, `L010 hand_over dist=${dist.toFixed(2)}m`).toBeLessThanOrEqual(1.15);
      }

      // Verify indoor cafe_corner walkable zone comfortably fits crowd extras (L002, L007, L015)
      if ((shot.extras?.length ?? 0) > 0) {
        const walkable = builtScene.spec.zones.find((z) => z.kind === 'walkable');
        expect(walkable).toBeTruthy();
        expect(walkable!.maxX - walkable!.minX).toBeGreaterThanOrEqual(3.5);
        expect(walkable!.maxZ - walkable!.minZ).toBeGreaterThanOrEqual(3.0);
      }
    }
  });

  it('audits 3D Slot-Reel TING! counters (L002, L015), 3D Compare Chart (L013) & 9:16 portrait camera framing/occlusion across all 15 shots', () => {
    const plan = fullPlan!;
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

      const totalFrames = Math.max(1, shot.time.end_frame - shot.time.start_frame);
      const durSec = totalFrames / plan.fps;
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
      let maxFrameJump = 0;
      const stableHeadTopY = Math.max(1.72, actor.getStandingHeadTopHeightMeters() + 0.18);

      // True 30fps frame-by-frame simulation across the entire shot (every 1/30s)
      for (let localF = 0; localF < totalFrames; localF++) {
        const globalF = shot.time.start_frame + localF;

        camCtrl.evaluateAndApply(cam, {
          shotId: shot.shot_id,
          env: shot.env,
          aspect: '9x16',
          intent: shot.camera_intent,
          speaker: shot.speaker,
          partner: shot.partner ?? null,
          shotLocalFrame: localF,
          shotTotalFrames: totalFrames,
          globalFrame: globalF,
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
        expect(cam.position.y, `${lineId} f=${localF} camera below floor`).toBeGreaterThan(0.25);

        // Verify speaker head stays inside 9:16 portrait vertical frustum on sampled frames
        if (localF % 15 === 0 || localF === totalFrames - 1) {
          cam.updateMatrixWorld(true);
          cam.updateProjectionMatrix();
          const headNdc = new THREE.Vector3(center[0], 1.45, center[2]).project(cam);
          expect(
            Math.abs(headNdc.y),
            `${lineId} f=${localF} speaker head clipped vertically in 9:16 (ndc.y=${headNdc.y.toFixed(2)})`
          ).toBeLessThan(0.98);
        }

        if (prevCamPos) {
          maxFrameJump = Math.max(maxFrameJump, prevCamPos.distanceTo(cam.position));
        }
        prevCamPos = cam.position.clone();

        if (shot.diagram && (localF % 15 === 0 || localF === totalFrames - 1)) {
          expect(shouldRenderDiagramIn3D(shot.diagram)).toBe(true);
          const diagFrame = diagStage.updateFrame(shot.diagram, {
            camera: cam,
            actorWorldPos: [center[0], 0, center[2]],
            actorHeadTopY: stableHeadTopY,
            isPortrait: true,
            shotElapsedSec: localF / plan.fps,
            shotDurationSec: durSec,
          });
          expect(diagFrame.visible).toBe(true);
          expect(Number.isFinite(diagFrame.worldCenter.y)).toBe(true);
        }
      }

      // Smooth 30fps motion: no sudden per-frame teleportation (>0.35m in 1/30s)
      expect(
        maxFrameJump,
        `${lineId} per-frame 30fps camera jump too large (${maxFrameJump.toFixed(3)}m/frame)`
      ).toBeLessThan(0.35);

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
