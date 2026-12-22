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
import targetFixationRaw from '../../episodes/target-fixation-highway/script.md?raw';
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
import { CinematicCameraController } from '../src/engine/CinematicCameraController';

const BASE_MANIFEST = PackManifestSchema.parse(storytellingManifestJson);
const SFX_CATALOG = AudioCatalogSchema.parse(sfxJson);
const BGM_CATALOG = AudioCatalogSchema.parse(bgmJson);
const ALL_ASSETS_LIST = mergeAssetCatalog([]);
const KNOWN_OBJECTS = new Set<string>(ALL_ASSETS_LIST.map((a) => a.assetId));
const ALL_ASSETS_MAP = new Map(ALL_ASSETS_LIST.map((a) => [a.assetId, a]));

describe('Reference-Matched @RicksClips3000 9:16 Highway Episode (Target Fixation)', () => {
  it('parses, plans, passes ALL 21 QA gates & 9:16 PreRender QA, and verifies every 3D Capsule-Noodle shot at 30fps', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);

    // 1. Parse & Validate
    const parsed = parseAndValidateScript(
      targetFixationRaw,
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
    expect(parsed.script!.lines).toHaveLength(12);

    // 2. Deterministic Timings & 9:16 Shot Plan
    const timings = generateDeterministicTimings(parsed.script!);
    const fullPlan = buildFullShotPlan(parsed.script!, timings, runtime);
    const shortPlans = buildShortShotPlans(parsed.script!, timings, runtime);
    expect(fullPlan.rig_style).toBe('capsule_noodle');
    expect(fullPlan.shots).toHaveLength(12);
    expect(shortPlans.length).toBeGreaterThanOrEqual(1);
    const totalSec = fullPlan.total_frames / fullPlan.fps;
    expect(totalSec).toBeGreaterThanOrEqual(45);
    expect(totalSec).toBeLessThanOrEqual(78);

    // 3. All 21 QA Gates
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

    // 4. PreRender QA for 9:16 vertical format
    const preRender = validateShotPlanPreRender(fullPlan, '9:16');
    const criticalViolations = preRender.violations.filter((v) => v.severity === 'critical');
    expect(
      criticalViolations,
      `PreRender 9:16 critical violations: ${JSON.stringify(criticalViolations)}`
    ).toEqual([]);
    expect(preRender.status).not.toBe('FAIL');
    expect(preRender.staticCameraRatio).toBeLessThanOrEqual(0.35);

    // 5. Real 3D Shot-by-Shot Verification (Capsule-Noodle Rig + Prop Anchors + Path Motion + 30fps Camera)
    const sceneCache = new Map<string, ReturnType<typeof buildSceneV3>>();
    const getScene = (tod: 'day' | 'dusk' | 'night') => {
      if (!sceneCache.has(tod)) {
        sceneCache.set(
          tod,
          buildSceneV3('endless_highway', { seed: 245, timeOfDay: tod, enableShadows: true })
        );
      }
      return sceneCache.get(tod)!;
    };

    const camCtrl = new CinematicCameraController();
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 200);
    const auditRows: string[] = [];

    try {
      for (const shot of fullPlan.shots) {
        const tod = (shot.time_of_day ?? 'day') as 'day' | 'dusk' | 'night';
        const builtScene = getScene(tod);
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
          }
          // Verify moving vehicle paths evaluate cleanly with crash triggers
          if (obj.path && obj.path.length >= 2) {
            const pathRes = evaluatePathMotion({
              waypoints: obj.path,
              progress01: typeof obj.crash_at === 'number' ? Math.min(0.99, obj.crash_at + 0.03) : 0.78,
              brakeAt: obj.brake_at,
              crashAt: obj.crash_at,
            });
            expect(Number.isFinite(pathRes.x)).toBe(true);
            expect(Number.isFinite(pathRes.z)).toBe(true);
            if (typeof obj.crash_at === 'number') {
              expect(pathRes.isCrashing).toBe(true);
            }
          }
        }

        // Sample start, mid, and end frames of the shot
        let worstMinY = Infinity;
        let lastVerb = shot.action as string;
        let heldProp = '-';
        let camStartPos: readonly [number, number, number] | null = null;
        let camEndPos: readonly [number, number, number] | null = null;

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

          if (frac === 0.5 && inter) {
            lastVerb = inter.activeVerb ?? (shot.action as string);
            heldProp = inter.holdingPropId ?? '-';
          }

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
          expect(Number.isFinite(rigBox.min.y), `${shot.shot_id} rig minY finite`).toBe(true);
          expect(Number.isFinite(rigBox.max.y), `${shot.shot_id} rig maxY finite`).toBe(true);
          // Capsule-Noodle rig must NEVER sink below floor (y >= -0.05m)
          expect(
            rigBox.min.y,
            `${shot.shot_id} @${frac} actor sank below ground`
          ).toBeGreaterThanOrEqual(-0.05);
          worstMinY = Math.min(worstMinY, rigBox.min.y);

          const subj: [number, number, number] = [
            inter?.actorPosition.x ?? 0,
            inter?.actorPosition.y ?? 0,
            inter?.actorPosition.z ?? 0,
          ];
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
            subjectFeetWorld: subj,
            headTopWorldY: rig.getStandingHeadTopHeightMeters(),
            headRadiusM: rig.getHeadRadiusMeters(),
            subjectYawRad: inter?.actorYaw ?? 0,
            roomBounds,
            cameraParams: shot.camera_params,
          });
          expect(Number.isFinite(camEval.position[0])).toBe(true);
          expect(Number.isFinite(camEval.position[1])).toBe(true);
          expect(Number.isFinite(camEval.position[2])).toBe(true);
          expect(camEval.position[1], `${shot.shot_id} camera above ground`).toBeGreaterThan(0.15);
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

        auditRows.push(
          `${shot.shot_id} | ${(dur / 30).toFixed(1)}s | ${shot.speaker.padEnd(11)} | ${shot.camera_intent.padEnd(17)} | ${String(shot.camera_params?.dolly ?? shot.camera_params?.cam_mode ?? '-').padEnd(14)} | ${lastVerb.padEnd(10)} | prop=${heldProp.padEnd(11)} | minY=${worstMinY.toFixed(3)} | camMove=${camMove.toFixed(2)}m`
        );

        for (const b of builtAssets.values()) b.dispose();
        rig.dispose();
      }
    } finally {
      for (const s of sceneCache.values()) s.dispose();
    }

    console.log('\n[TARGET FIXATION 9:16 SHOT AUDIT]\n' + auditRows.join('\n'));
    expect(auditRows).toHaveLength(12);
  });
});
