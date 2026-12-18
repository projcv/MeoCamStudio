import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_PRESETS } from '../../src/content/characters/presets';
import { STORYTELLING_SCENES, getSceneSpecById } from '../../src/content/scenes/presets';
import { Actor3DRig } from '../../src/engine/Actor3D';
import { buildSceneFromSpec } from '../../src/engine/scene/SceneBuilder';
import { WorkshopStage3D } from '../../src/engine/creator/WorkshopStage3D';
import {
  computeCharacterWorldBox,
  computeWorkshopCameraPose,
  hasCharacterBoundsShifted,
  interpolateWorkshopCameraPose,
} from '../../src/engine/creator/workshopCamera';
import {
  runWorkshopGateG22,
  runWorkshopGateG22Context,
} from '../../src/engine/creator/workshopQa';
import { STYLE } from '../../src/tokens/style';
import { WORKSHOP } from '../../src/tokens/workshop';
import { OcclusionFadeController } from '../../src/engine/creator/occlusionFade';
import { EPISODE_PRESETS } from '../../../episodes/presets';
import { parseAndValidateScript } from '../../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../../pipeline/planner';
import { runNineGateQa } from '../../../pipeline/qaEngine';
import { AudioCatalogSchema, PackManifestSchema } from '../../src/schemas';
import manifestJson from '../../src/packs/storytelling/manifest.json';
import sfxJson from '../../public/audio/sfx/sfx-catalog.json';
import bgmJson from '../../public/audio/bgm/bgm-catalog.json';
import voiceProfilesJson from '../../../voice-engine/profiles.json';

describe('Character Workshop Studio Stage, Camera & Gate G22 (VW-T01..VW-T05)', () => {
  it('baseline snapshot records pre-fix G22 framing violations', () => {
    const baselinePath = path.join(
      process.cwd(),
      'studio-core/test/workshop/baseline/baseline-metrics.json'
    );
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as {
      summary: { charactersAudited: number; g22BaselinePass: boolean; g23BaselinePass: boolean };
    };
    expect(baseline.summary.charactersAudited).toBe(9);
    expect(baseline.summary.g22BaselinePass).toBe(false);
    expect(baseline.summary.g23BaselinePass).toBe(false);
  });

  it('WorkshopStage3D creates isolated 3-point stage with zero dust motes and toggleable scale guides', () => {
    const stage = new WorkshopStage3D();
    expect(stage.lightsGroup.children.length).toBe(3);

    const keyLight = stage.lightsGroup.children[0] as THREE.DirectionalLight;
    const keyYawDeg = Math.abs(
      THREE.MathUtils.radToDeg(Math.atan2(keyLight.position.x, keyLight.position.z))
    );
    expect(keyYawDeg).toBeLessThanOrEqual(STYLE.characterLight.maxYawOffsetDeg);

    // Zero dust motes
    let hasDust = false;
    stage.group.traverse((obj) => {
      if (obj.name.toLowerCase().includes('dust')) hasDust = true;
    });
    expect(hasDust).toBe(false);
    expect(WORKSHOP.atmosphere.workshopDust).toBe(false);

    // Scale guides hidden by default, toggleable with 2.0m door & 0.75m desk refs
    expect(stage.scaleGuidesGroup.visible).toBe(false);
    stage.setShowScaleGrid(true);
    expect(stage.scaleGuidesGroup.visible).toBe(true);
    expect(stage.scaleGuidesGroup.getObjectByName('scale_ref_door_2m')).toBeDefined();
    expect(stage.scaleGuidesGroup.getObjectByName('scale_ref_desk_075m')).toBeDefined();

    // Neutral backdrop color switching
    stage.setBackdropColor(WORKSHOP.stage.backdropOptions[1].hex);
    expect(stage.getBackdropColor()).toBe(WORKSHOP.stage.backdropOptions[1].hex);
  });

  it('workshopCamera deterministic transitions & auto-fit delta detection (>5%)', () => {
    const hostSpec = CHARACTER_PRESETS[0]!;
    const rigA = new Actor3DRig({
      characterId: hostSpec.id,
      outfitId: hostSpec.id,
      variant: hostSpec.body.type,
      isHost: true,
      qualityTier: 'mid',
      spec: hostSpec,
    });
    const poseFull = computeWorkshopCameraPose({
      actorRoot: rigA.root,
      boundsRoot: rigA.squashRoot,
      presetId: 'full',
      aspect: 16 / 9,
    });
    const poseFace = computeWorkshopCameraPose({
      actorRoot: rigA.root,
      boundsRoot: rigA.squashRoot,
      presetId: 'face',
      aspect: 16 / 9,
    });

    // Deterministic fixed-frame transition (identical across calls)
    const mid1 = interpolateWorkshopCameraPose(poseFull, poseFace, 4, WORKSHOP.camera.transitionFrames);
    const mid2 = interpolateWorkshopCameraPose(poseFull, poseFace, 4, WORKSHOP.camera.transitionFrames);
    expect(mid1.position.distanceTo(mid2.position)).toBe(0);
    expect(mid1.target.distanceTo(mid2.target)).toBe(0);

    // Auto-fit shift triggers when character height/hat changes > 5%
    const tallerSpec = { ...hostSpec, height_ch: hostSpec.height_ch + 0.14 };
    const rigB = new Actor3DRig({
      characterId: tallerSpec.id,
      outfitId: tallerSpec.id,
      variant: tallerSpec.body.type,
      isHost: true,
      qualityTier: 'mid',
      spec: tallerSpec,
    });
    const boxA = computeCharacterWorldBox(rigA.root, rigA.squashRoot);
    const boxB = computeCharacterWorldBox(rigB.root, rigB.squashRoot);
    expect(hasCharacterBoundsShifted(boxA, boxA)).toBe(false);
    expect(hasCharacterBoundsShifted(boxA, boxB)).toBe(true);
  });

  it('Gate G22 passes 100% across all 9 characters x 6 presets x 6 yaws in studio mode', () => {
    const g22 = runWorkshopGateG22('studio');
    expect(g22.totalChecks).toBe(9 * 6 * 6);
    expect(g22.failures).toEqual([]);
    expect(g22.pass).toBe(true);
    expect(g22.maxOccludedRatio).toBe(0);
  });

  it('Gate G22(b) passes in context mode (old_study) with <=5% occlusion and clean resetAll (VW-T06)', () => {
    const g22Ctx = runWorkshopGateG22Context('old_study');
    expect(g22Ctx.totalChecks).toBe(9 * 6 * 6);
    expect(g22Ctx.maxOccludedRatio).toBeLessThanOrEqual(0.05);
    expect(g22Ctx.fadedCountAfterReset).toBe(0);
    expect(g22Ctx.failures).toEqual([]);
    expect(g22Ctx.pass).toBe(true);
  });

  it('Gate G23 passes across all 6 scenes with old_study >= 6x3x5m, >= 15 items, wall_4th tag, and <=1.5px dust (VW-T07)', () => {
    const oldStudySpec = getSceneSpecById('old_study');
    expect(oldStudySpec.shell.size_m[0]).toBeGreaterThanOrEqual(6.0);
    expect(oldStudySpec.shell.size_m[1]).toBeGreaterThanOrEqual(3.0);
    expect(oldStudySpec.shell.size_m[2]).toBeGreaterThanOrEqual(5.0);

    for (const spec of STORYTELLING_SCENES) {
      const built = buildSceneFromSpec(spec, spec.lighting.default_time, spec.seed, 'mid');
      expect(built.uvAudit.pass).toBe(true);
      expect(built.uvAudit.violations).toBe(0);
      expect(built.uvAudit.entries.length).toBeGreaterThanOrEqual(2);
      expect(built.dustMoteRadiusWorld).toBeLessThanOrEqual(0.01);

      if (spec.id === 'old_study') {
        expect(built.dressingCount).toBeGreaterThanOrEqual(15);
        const frontWall = built.group.getObjectByName('wall_front_backface');
        expect(frontWall?.userData?.wall_4th).toBe(true);
        // Must audit desk_wood UV too
        expect(built.uvAudit.entries.some((e) => e.kind === 'desk_wood')).toBe(true);
      }
    }
  });

  it('VW-T08 regression: story shots (G1-G21) stay deterministic & untouched, context mode <=400 draw calls', () => {
    // 1. Context mode draw-call budget <= 400 (old_study + hero actor)
    const oldStudy = buildSceneFromSpec(getSceneSpecById('old_study'), 'dusk', 201, 'mid');
    const hostRig = new Actor3DRig({
      characterId: CHARACTER_PRESETS[0]!.id,
      outfitId: CHARACTER_PRESETS[0]!.id,
      variant: CHARACTER_PRESETS[0]!.body.type,
      isHost: true,
      qualityTier: 'mid',
      spec: CHARACTER_PRESETS[0]!,
    });
    let actorMeshes = 0;
    hostRig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) actorMeshes++;
    });
    const totalContextMeshes = oldStudy.toonAudit.totalMeshes + actorMeshes;
    expect(totalContextMeshes).toBeLessThanOrEqual(400);

    // 2. OcclusionFadeController.resetAll() leaves story scene 100% restored
    const ctrl = new OcclusionFadeController();
    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
    cam.position.set(0, 1.4, 3.8);
    cam.lookAt(0, 1.1, 0.25);
    const box = computeCharacterWorldBox(hostRig.root, hostRig.squashRoot);
    ctrl.update(cam, box, oldStudy.group, true);
    expect(oldStudy.group.getObjectByName('wall_front_backface')?.visible).toBe(false);
    expect(oldStudy.group.getObjectByName('atmosphere_dust_motes')?.visible).toBe(false);
    ctrl.resetAll();
    expect(ctrl.getFadedMeshCount()).toBe(0);
    expect(oldStudy.group.getObjectByName('wall_front_backface')?.visible).toBe(true);
    expect(oldStudy.group.getObjectByName('atmosphere_dust_motes')?.visible).toBe(true);

    // 3. Story episodes pass G1-G21 deterministically (unchanged by workshop changes)
    const manifest = PackManifestSchema.parse(manifestJson);
    const sfxCatalog = AudioCatalogSchema.parse(sfxJson);
    const bgmCatalog = AudioCatalogSchema.parse(bgmJson);

    for (const ep of EPISODE_PRESETS) {
      const parsed = parseAndValidateScript(ep.markdown, manifest, voiceProfilesJson.supported_tags);
      expect(parsed.script).toBeTruthy();
      const timings = generateDeterministicTimings(parsed.script!);
      const plan1 = buildFullShotPlan(parsed.script!, timings, manifest);
      const plan2 = buildFullShotPlan(parsed.script!, timings, manifest);
      expect(plan1).toEqual(plan2);
      const qa = runNineGateQa(parsed.script!, timings, plan1, {
        manifest,
        sfxCatalog,
        bgmCatalog,
      });
      expect(qa.report.overall_pass).toBe(true);
    }
  });
});
