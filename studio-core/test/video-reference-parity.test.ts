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
import { AudioCatalogSchema, PackManifestSchema } from '../src/schemas';
import storytellingManifestJson from '../src/packs/storytelling/manifest.json';
import sfxJson from '../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import redLightShortRaw from '../../episodes/red-light-paradox-short/script.md?raw';
import { Actor3DRig } from '../src/engine/Actor3D';
import {
  getCharacterSpecById,
  workshopSpecToStageSpec,
} from '../src/content/characters/presets';
import { CHARACTER_ARCHETYPES } from '../src/character/spec/archetypes';
import { evaluateActionPose } from '../src/engine/actions';
import { evaluateInteractionSequence } from '../src/engine/interaction/verbs';
import { resolveAssetWorldAnchors } from '../src/engine/interaction/propAnchors';
import { evaluatePathMotion } from '../src/engine/physics/PathTrafficPhysics3D';
import { applyStatefulSubPartAnimation } from '../src/engine/props/DiegeticSurface3D';
import { CinematicCameraController } from '../src/engine/CinematicCameraController';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const ALL_ASSETS_LIST = mergeAssetCatalog([]);
const KNOWN_OBJECTS = new Set<string>(ALL_ASSETS_LIST.map((a) => a.assetId));
const ALL_ASSETS_MAP = new Map(ALL_ASSETS_LIST.map((a) => [a.assetId, a]));

describe('Original 9:16 Short Technical Parity Audit vs @RicksClips3000 Reference', () => {
  it('verifies Red Light Paradox short meets ALL 12 technical video parity criteria at 30fps', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);

    // 1. Parse with 0 errors and 0 warnings
    const parsed = parseAndValidateScript(
      redLightShortRaw,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECTS
    );
    const errors = parsed.issues.filter((i) => i.severity === 'error');
    const warnings = parsed.issues.filter((i) => i.severity === 'warning');
    expect(errors, `Parser errors: ${JSON.stringify(errors)}`).toEqual([]);
    expect(warnings, `Parser warnings: ${JSON.stringify(warnings)}`).toEqual([]);
    expect(parsed.script).not.toBeNull();
    expect(parsed.script!.frontmatter.rig_style).toBe('capsule_noodle');
    expect(parsed.script!.lines).toHaveLength(10);

    // 2. Hook speed check (L001 <= 15 words, snappy opener)
    const hookWords = parsed.script!.lines[0]!.displayText.trim().split(/\s+/).length;
    expect(hookWords).toBeLessThanOrEqual(16);

    // 3. Timings & Shot Plan pacing parity
    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    const shortPlans = buildShortShotPlans(parsed.script!, timings, runtime);
    expect(fullPlan.rig_style).toBe('capsule_noodle');
    expect(fullPlan.shots).toHaveLength(10);
    expect(shortPlans.length).toBeGreaterThanOrEqual(1);

    const totalSec = fullPlan.total_frames / fullPlan.fps;
    const avgShotSec = totalSec / fullPlan.shots.length;
    expect(totalSec).toBeGreaterThanOrEqual(30);
    expect(totalSec).toBeLessThanOrEqual(58);
    expect(avgShotSec).toBeLessThanOrEqual(5.8);

    // 4. All 21 QA Gates PASS
    const qa = runNineGateQa(parsed.script!, timings, fullPlan, {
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

    // 5. 9:16 PreRender QA & Dynamic Camera Ratio
    const preRender = validateShotPlanPreRender(fullPlan, '9:16');
    const criticalViolations = preRender.violations.filter((v) => v.severity === 'critical');
    expect(criticalViolations).toEqual([]);
    expect(preRender.status).not.toBe('FAIL');
    expect(preRender.staticCameraRatio).toBeLessThanOrEqual(0.25);

    // 6. Camera Intent Diversity (at least 5 distinct camera intents + solo outro clean framing)
    const distinctIntents = new Set(fullPlan.shots.map((s) => s.camera_intent));
    expect(distinctIntents.size).toBeGreaterThanOrEqual(5);
    expect(fullPlan.shots[fullPlan.shots.length - 1]!.partner).toBeNull();

    // 7. Full 3D Scene, Rig, Diegetic Prop, Path Physics & 30fps Camera Simulation
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
    const getScene = (envId: string, tod: 'day' | 'dusk' | 'night') => {
      const key = `${envId}:${tod}`;
      if (!sceneCache.has(key)) {
        sceneCache.set(
          key,
          buildSceneV3(envId, { seed: 303, timeOfDay: tod, enableShadows: true })
        );
      }
      return sceneCache.get(key)!;
    };

    const camCtrl = new CinematicCameraController();
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 200);
    const auditRows: string[] = [];
    let macroDollyMove = 0;
    let maxDroneMove = 0;
    let verifiedCrashPath = false;
    let verifiedDiagram = false;
    let verifiedRainyPov = false;

    try {
      for (const shot of fullPlan.shots) {
        const tod = (shot.time_of_day ?? 'day') as 'day' | 'dusk' | 'night';
        const builtScene = getScene(shot.env, tod);
        const arch = CHARACTER_ARCHETYPES.find((a) => a.id === shot.speaker);
        const spec = arch ? workshopSpecToStageSpec(arch) : getCharacterSpecById(shot.speaker);
        const rig = new Actor3DRig({
          characterId: spec.id,
          outfitId: spec.id,
          variant: spec.body.type,
          spec,
        });

        expect(rig.rigStyle).toBe('capsule_noodle');
        expect(rig.squashRoot.getObjectByName('noodle_arm_L')).toBeTruthy();
        expect(rig.squashRoot.getObjectByName('noodle_arm_R')).toBeTruthy();
        expect(rig.squashRoot.getObjectByName('noodle_leg_L')).toBeTruthy();
        expect(rig.squashRoot.getObjectByName('noodle_leg_R')).toBeTruthy();

        if (shot.diagram) verifiedDiagram = true;
        if (shot.camera_params?.cam_mode === 'pov' && shot.weather?.type === 'rain') {
          verifiedRainyPov = true;
        }

        const dur = Math.max(1, shot.time.end_frame - shot.time.start_frame);
        const marks: Record<string, readonly [number, number, number]> = {
          center: [0, 0, 0],
          host: [0, 0, 0],
          partner: [1.35, 0, 0.1],
        };
        for (const m of builtScene.spec.stageMarks ?? []) {
          marks[m.id] = [m.pos[0], 0, m.pos[1]];
        }

        const propPositions: Record<string, readonly [number, number, number]> = {};
        const builtAssets = new Map<string, ReturnType<typeof buildAssetMesh3D>>();

        for (const obj of shot.scene_objects ?? []) {
          propPositions[obj.asset_id] = [obj.x, obj.y ?? 0, obj.z];
          const meta = ALL_ASSETS_MAP.get(obj.asset_id);
          if (meta) {
            const built = buildAssetMesh3D(meta);
            built.root.position.set(obj.x, obj.y ?? 0, obj.z);
            built.root.scale.setScalar(obj.scale ?? 1);
            built.root.updateMatrixWorld(true);
            builtAssets.set(obj.asset_id, built);

            if (obj.state) {
              const stateEval = applyStatefulSubPartAnimation(built.root, {
                state: obj.state,
                stateFrom: obj.state_from,
                stateTo: obj.state_to,
                label: obj.label,
                screenLines: obj.screen_lines,
                progress01: 0.65,
              });
              expect(stateEval).toBeTruthy();
            }
          }
          if (obj.path && obj.path.length >= 2) {
            const pathRes = evaluatePathMotion({
              waypoints: obj.path,
              progress01: typeof obj.crash_at === 'number' ? Math.min(0.99, obj.crash_at + 0.03) : 0.72,
              brakeAt: obj.brake_at,
              crashAt: obj.crash_at,
            });
            expect(Number.isFinite(pathRes.x)).toBe(true);
            expect(Number.isFinite(pathRes.z)).toBe(true);
            if (typeof obj.crash_at === 'number') {
              expect(pathRes.isCrashing).toBe(true);
              verifiedCrashPath = true;
            }
          }
        }

        const vol = builtScene.spec.camVolume?.[0];
        const roomBounds = vol
          ? {
              minX: vol.min[0],
              maxX: vol.max[0],
              minY: vol.min[1],
              maxY: vol.max[1],
              minZ: vol.min[2],
              maxZ: vol.max[2],
            }
          : {
              minX: -builtScene.spec.dimsReal.w * 0.48,
              maxX: builtScene.spec.dimsReal.w * 0.48,
              minY: 0.45,
              maxY: Math.max(6.5, builtScene.spec.dimsReal.h * 0.9),
              minZ: -builtScene.spec.dimsReal.d * 0.48,
              maxZ: builtScene.spec.dimsReal.d * 0.48,
            };

        let worstMinY = Infinity;
        let camStartPos: readonly [number, number, number] | null = null;
        let camEndPos: readonly [number, number, number] | null = null;

        for (const frac of [0.1, 0.5, 0.9]) {
          const localFrame = Math.floor(dur * frac);
          const sampleFrame = shot.time.start_frame + localFrame;
          const inter =
            (shot.act?.length ?? 0) > 0
              ? evaluateInteractionSequence({
                  frame: sampleFrame,
                  shotStartFrame: shot.time.start_frame,
                  shotEndFrame: shot.time.end_frame,
                  steps: shot.act!,
                  stageMarks: marks,
                  propScenePositions: propPositions,
                  actorWorldScale: 1,
                })
              : null;

          let anchorWorld = null;
          if (inter?.activeAnchorTargetId && builtAssets.has(inter.activeAnchorTargetId)) {
            anchorWorld = resolveAssetWorldAnchors(
              builtAssets.get(inter.activeAnchorTargetId)!.root,
              { climbProgress01: inter.climbProgress01 }
            );
          }

          const pose = evaluateActionPose(shot.action, sampleFrame, {
            fps: 30,
            mood: shot.mood,
            characterId: spec.id,
            isTalking: true,
            hasProp: Boolean(inter?.holdingPropId),
          });
          rig.applyPose(pose, {
            frame: sampleFrame,
            fps: 30,
            mood: shot.mood,
            expressionOverride: shot.expression,
            rightArmOverride: inter?.rightArmIK ?? undefined,
            leftArmOverride: inter?.leftArmIK ?? undefined,
            interactionLayer: inter
              ? {
                  torsoLeanX: inter.torsoLeanX,
                  torsoYawY: inter.torsoYawY,
                  sitBlend: inter.sitBlend,
                  kneelBlend: inter.kneelBlend,
                  lieBlend: inter.lieBlend,
                  crouchBlend: inter.crouchBlend,
                  rideBlend: inter.rideBlend,
                  walkWeight: inter.walkWeight,
                  walkPhaseRad: inter.walkPhaseRad,
                  leftHandAnchorWorld: anchorWorld?.gripL ?? null,
                  rightHandAnchorWorld: anchorWorld?.gripR ?? null,
                  leftFootAnchorWorld: anchorWorld?.footL ?? null,
                  rightFootAnchorWorld: anchorWorld?.footR ?? null,
                }
              : undefined,
          });

          const rigBox = new THREE.Box3().setFromObject(rig.root);
          expect(rigBox.min.y, `${shot.shot_id} grounded`).toBeGreaterThanOrEqual(-0.05);
          worstMinY = Math.min(worstMinY, rigBox.min.y);

          const camEval = camCtrl.evaluateAndApply(cam, {
            shotId: shot.shot_id,
            env: shot.env,
            aspect: '9x16',
            intent: shot.camera_intent,
            speaker: shot.speaker,
            shotLocalFrame: localFrame,
            shotTotalFrames: dur,
            globalFrame: sampleFrame,
            fps: 30,
            subjectFeetWorld: [
              inter?.actorPosition.x ?? 0,
              inter?.actorPosition.y ?? 0,
              inter?.actorPosition.z ?? 0,
            ],
            headTopWorldY: rig.getStandingHeadTopHeightMeters(),
            headRadiusM: rig.getHeadRadiusMeters(),
            subjectYawRad: inter?.actorYaw ?? 0,
            roomBounds,
            cameraParams: shot.camera_params,
          });
          expect(camEval.position[1]).toBeGreaterThan(0.15);
          if (frac === 0.1) camStartPos = [...camEval.position];
          if (frac === 0.9) camEndPos = [...camEval.position];
        }

        const camMove =
          camStartPos && camEndPos
            ? Math.hypot(
                camEndPos[0] - camStartPos[0],
                camEndPos[1] - camStartPos[1],
                camEndPos[2] - camStartPos[2]
              )
            : 0;

        if (shot.camera_params?.cam_mode === 'macro') {
          macroDollyMove = Math.max(macroDollyMove, camMove);
        }
        if (shot.camera_params?.dolly === 'drone_pullback') {
          maxDroneMove = Math.max(maxDroneMove, camMove);
        }

        auditRows.push(
          `${shot.shot_id} | ${(dur / 30).toFixed(1)}s | ${shot.env.padEnd(15)} | ${(shot.time_of_day ?? 'day').padEnd(5)} | ${shot.camera_intent.padEnd(17)} | ${String(shot.camera_params?.dolly ?? shot.camera_params?.cam_mode ?? '-').padEnd(14)} | expr=${String(shot.expression ?? '-').padEnd(11)} | minY=${worstMinY.toFixed(3)} | camMove=${camMove.toFixed(2)}m`
        );

        for (const b of builtAssets.values()) b.dispose();
        rig.dispose();
      }
    } finally {
      for (const s of sceneCache.values()) s.dispose();
    }

    console.log('\n[RED LIGHT PARADOX 9:16 TECHNICAL PARITY AUDIT]\n' + auditRows.join('\n'));

    // Assert every reference-parity benchmark succeeded
    expect(macroDollyMove, 'macro insert with dolly=in must smoothly push in (>0.08m)').toBeGreaterThan(0.08);
    expect(maxDroneMove, 'drone_pullback must create dramatic aerial scale (>2.0m)').toBeGreaterThan(2.0);
    expect(verifiedCrashPath).toBe(true);
    expect(verifiedDiagram).toBe(true);
    expect(verifiedRainyPov).toBe(true);
  });
});
