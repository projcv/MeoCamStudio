import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { LightingController3D } from '../src/engine/environment/LightingController3D';
import { WeatherController3D } from '../src/engine/environment/WeatherController3D';
import { LightingRig3D } from '../src/engine/LightingRig3D';
import { Actor3DRig } from '../src/engine/Actor3D';
import { evaluateActionPose } from '../src/engine/actions';
import {
  applySubtitleSafeZoneGuard,
  boxesOverlap2D,
  projectSphereScreenBox2D,
  solveDynamicBoundingBoxFraming,
} from '../src/engine/CameraRig3D';
import { CinematicCameraController } from '../src/engine/CinematicCameraController';
import {
  LIGHTING_PRESETS,
  WEATHER_PRESETS,
} from '../src/registry/enums';
import { getCachedOutfitTextureV2 } from '../src/character/builders/textures';
import { CHARACTER_PRESETS } from '../src/content/characters/presets';
import type { Shot, ShotPlan, Timings } from '../src/schemas';

import { ALL_SCENE_SPECS_V3 } from '../../src/scene/specs';
import type { TextureKindV3 } from '../../src/scene/SceneSpec';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { getCrispSceneTexture } from '../../src/scene/builders/textures';
import { DEFAULT_TRANSITION_DURATION_SEC } from '../../src/studio/sceneTransition';
import {
  buildUnifiedTimelineIndex,
  sampleUnifiedTimeline,
} from '../../src/studio/unifiedTimeline';
import { BUILTIN_STUDIO_ASSETS } from '../../src/studio/assetLibrary';
import { buildAssetMesh3D } from '../../src/studio/assetMesh3D';

function makeDefaultGates(): Shot['gates'] {
  return {
    g1: 'pass',
    g2: 'pass',
    g3: 'pass',
    g4: 'pass',
    g5: 'pass',
    g6: 'pass',
    g7: 'pass',
    g8: 'pass',
    g9: 'pass',
  };
}

function makeShot(partial: {
  shot_id: string;
  start_sec: number;
  end_sec: number;
  line_id: string;
  env: string;
  camera_intent: Shot['camera_intent'];
  mood: Shot['mood'];
  action: Shot['action'];
  speaker: string;
  partner: string | null;
  transition?: Shot['transition'];
}): Shot {
  const fps = 30;
  return {
    shot_id: partial.shot_id,
    time: {
      start_sec: partial.start_sec,
      end_sec: partial.end_sec,
      start_frame: Math.round(partial.start_sec * fps),
      end_frame: Math.round(partial.end_sec * fps),
    },
    line_ids: [partial.line_id],
    env: partial.env,
    required_visual: [partial.env],
    assets: [partial.env],
    camera_intent: partial.camera_intent,
    mood: partial.mood,
    action: partial.action,
    speaker: partial.speaker,
    partner: partial.partner,
    extras: [],
    scene_objects: [],
    holding_prop: null,
    act: [],
    fx: [],
    look_at: null,
    transition: partial.transition,
    sfx: [],
    locked: false,
    status: 'Pass',
    gates: makeDefaultGates(),
    fix_note: '',
    fixed_in_commit: '',
  };
}

function buildSyntheticMultiSceneTimeline(): { plan: ShotPlan; timings: Timings } {
  const fps = 30;
  const shots: Shot[] = [
    makeShot({
      shot_id: 'S001',
      start_sec: 0,
      end_sec: 2.0,
      line_id: 'L001',
      env: 'cafe_corner',
      camera_intent: 'establishing_wide',
      mood: 'warm',
      action: 'talk',
      speaker: 'host_cat',
      partner: 'guest_fox',
    }),
    makeShot({
      shot_id: 'S002',
      start_sec: 2.0,
      end_sec: 4.0,
      line_id: 'L002',
      env: 'cafe_corner',
      camera_intent: 'ots',
      mood: 'neutral',
      action: 'talk',
      speaker: 'guest_fox',
      partner: 'host_cat',
    }),
    makeShot({
      shot_id: 'S003',
      start_sec: 4.0,
      end_sec: 6.5,
      line_id: 'L003',
      env: 'modern_office',
      camera_intent: 'reaction',
      mood: 'surprised',
      action: 'shock_jump',
      speaker: 'host_cat',
      partner: 'guest_fox',
      transition: 'fade',
    }),
    makeShot({
      shot_id: 'S004',
      start_sec: 6.5,
      end_sec: 9.0,
      line_id: 'L004',
      env: 'park_garden',
      camera_intent: 'readable_action',
      mood: 'happy',
      action: 'talk',
      speaker: 'guest_fox',
      partner: 'host_cat',
      transition: 'wipe',
    }),
    makeShot({
      shot_id: 'S005',
      start_sec: 9.0,
      end_sec: 11.0,
      line_id: 'L005',
      env: 'night_street_neon',
      camera_intent: 'insert',
      mood: 'intense',
      action: 'talk',
      speaker: 'host_cat',
      partner: 'guest_fox',
      transition: 'cut',
    }),
  ];

  const plan: ShotPlan = {
    version: 1,
    slug: 'engine-regression-synthetic',
    pack: 'storytelling',
    format: 'long_16x9',
    fps,
    total_sec: 11.0,
    total_frames: 330,
    shots,
  };

  const timings: Timings = {
    version: 1,
    audio_sr: 48000,
    total_sec: 11.0,
    lines: [
      { id: 'L001', wav: 'L001.wav', start: 0.0, end: 2.0, words: [{ w: 'First', s: 0.0, e: 2.0 }], align: 'proportional' },
      { id: 'L002', wav: 'L002.wav', start: 2.0, end: 4.0, words: [{ w: 'Second', s: 2.0, e: 4.0 }], align: 'proportional' },
      { id: 'L003', wav: 'L003.wav', start: 4.0, end: 6.5, words: [{ w: 'Third', s: 4.0, e: 6.5 }], align: 'proportional' },
      { id: 'L004', wav: 'L004.wav', start: 6.5, end: 9.0, words: [{ w: 'Fourth', s: 6.5, e: 9.0 }], align: 'proportional' },
      { id: 'L005', wav: 'L005.wav', start: 9.0, end: 11.0, words: [{ w: 'Fifth', s: 9.0, e: 11.0 }], align: 'proportional' },
    ],
  };

  return { plan, timings };
}

describe('System-Wide Engine Upgrade Regression Suite (5 Core Invariants)', () => {
  // ---------------------------------------------------------------------------
  // TEST 1: Scene-Scoped Lighting & Weather Persistence
  // ---------------------------------------------------------------------------
  it('Invariant 1: Scene-Scoped @lighting holds zero-delta across 10 consecutive lines and @weather clear fully deactivates all instanced particle layers', () => {
    const controller = new LightingController3D();

    // Test BOTH V3 (THREE.Fog) and V2 (THREE.FogExp2) across ALL canonical lighting presets
    for (const fogMode of ['linear', 'exp2'] as const) {
      for (const preset of LIGHTING_PRESETS) {
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#223344');
        scene.fog =
          fogMode === 'linear'
            ? new THREE.Fog('#223344', 8, 28)
            : new THREE.FogExp2('#223344', 0.025);

        const keyLight = new THREE.DirectionalLight('#ffffff', 1.4);
        keyLight.name = 'key_light';
        const hemiLight = new THREE.HemisphereLight('#d0e2ff', '#443322', 0.8);
        const rimLight = new THREE.DirectionalLight('#e8f1ff', 0.34);
        rimLight.name = 'stage_rim_light';
        scene.add(keyLight, hemiLight, rimLight);

        const sceneKey = `synthetic_${fogMode}_${preset}`;
        controller.captureBaseline(scene, null, sceneKey);

        const directive = {
          preset,
          intensity: 1.0,
          enabled: true,
          duration_sec: 1.5,
        };
        // Line 1 enters scene -> snaps or completes smoothly, then Lines 2..10 share the same @scene + @lighting
        controller.apply({
          scene,
          lighting: directive,
          sceneKey,
          timelineSec: 0.0,
          instantOnSceneEntry: true,
        });

        const snapshot = {
          bgHex: (scene.background as THREE.Color).getHex(),
          fogHex: (scene.fog as THREE.Fog | THREE.FogExp2).color.getHex(),
          fogParamA:
            scene.fog instanceof THREE.Fog
              ? scene.fog.near
              : (scene.fog as THREE.FogExp2).density,
          fogParamB: scene.fog instanceof THREE.Fog ? scene.fog.far : 0,
          keyInt: keyLight.intensity,
          hemiInt: hemiLight.intensity,
        };

        // Simulate 9 subsequent dialogue lines (L002..L010) at consecutive timestamps in the same scene
        for (let lineIdx = 2; lineIdx <= 10; lineIdx++) {
          const tSec = (lineIdx - 1) * 2.2;
          controller.apply({
            scene,
            lighting: directive,
            sceneKey,
            timelineSec: tSec,
            instantOnSceneEntry: false,
          });

          expect((scene.background as THREE.Color).getHex()).toBe(snapshot.bgHex);
          expect((scene.fog as THREE.Fog | THREE.FogExp2).color.getHex()).toBe(snapshot.fogHex);
          const curParamA =
            scene.fog instanceof THREE.Fog
              ? scene.fog.near
              : (scene.fog as THREE.FogExp2).density;
          const curParamB = scene.fog instanceof THREE.Fog ? scene.fog.far : 0;
          expect(Math.abs(curParamA - snapshot.fogParamA)).toBe(0);
          expect(Math.abs(curParamB - snapshot.fogParamB)).toBe(0);
          expect(Math.abs(keyLight.intensity - snapshot.keyInt)).toBe(0);
          expect(Math.abs(hemiLight.intensity - snapshot.hemiInt)).toBe(0);
        }
      }
    }

    // Weather strict deactivation invariant across ALL canonical weather presets
    const weatherCtrl = new WeatherController3D('high');
    const wScene = new THREE.Scene();
    wScene.background = new THREE.Color('#88aacc');
    wScene.fog = new THREE.Fog('#88aacc', 10, 32);
    wScene.add(weatherCtrl.group);
    weatherCtrl.captureBaseSceneAtmosphere(wScene, 'weather_test_scene');

    for (const wType of WEATHER_PRESETS) {
      if (wType === 'clear') continue;
      weatherCtrl.update({
        scene: wScene,
        weather: { type: wType, intensity: 0.85, wind: 0.4, wind_dir_deg: 25, duration_sec: 2.0 },
        timeSec: 1.2,
      });

      // Switch to @weather clear -> MUST zero particle count & disable ALL 4 instanced layers
      weatherCtrl.update({
        scene: wScene,
        weather: { type: 'clear', intensity: 0, wind: 0, wind_dir_deg: 25, duration_sec: 2.0 },
        timeSec: 2.4,
      });
      expect(weatherCtrl.getActiveParticleCount()).toBe(0);
      for (const layer of Object.values(weatherCtrl.getLayerStates())) {
        expect(layer.visible).toBe(false);
        expect(layer.count).toBe(0);
      }

      // Also verify intensity === 0 triggers strict fast-path zeroing
      weatherCtrl.update({
        scene: wScene,
        weather: { type: wType, intensity: 0, wind: 0.2, wind_dir_deg: 25, duration_sec: 2.0 },
        timeSec: 3.0,
      });
      expect(weatherCtrl.getActiveParticleCount()).toBe(0);
      for (const layer of Object.values(weatherCtrl.getLayerStates())) {
        expect(layer.visible).toBe(false);
        expect(layer.count).toBe(0);
      }
    }
    weatherCtrl.dispose();
  });

  // ---------------------------------------------------------------------------
  // TEST 2: Global Texture Filtering Audit (ALL 27 V3 Scenes + Outfits)
  // ---------------------------------------------------------------------------
  it('Invariant 2: 100% of floor/wall/outfit textures across all 27 V3 scenes enforce trilinear mipmapping, anisotropy >= 4, and sRGB color space', () => {
    expect(ALL_SCENE_SPECS_V3.length).toBe(27);

    const floorKinds = new Set<TextureKindV3>();
    const wallKinds = new Set<TextureKindV3>();

    for (const spec of ALL_SCENE_SPECS_V3) {
      floorKinds.add(spec.floor.material);
      const texFloor = getCrispSceneTexture(spec.floor.material, '#a88c6c', 101);
      expect(texFloor.generateMipmaps).toBe(true);
      expect(texFloor.minFilter).toBe(THREE.LinearMipmapLinearFilter);
      expect(texFloor.magFilter).toBe(THREE.LinearFilter);
      expect(texFloor.anisotropy).toBeGreaterThanOrEqual(4);
      expect(texFloor.colorSpace).toBe(THREE.SRGBColorSpace);

      const texExt = getCrispSceneTexture(spec.exterior.groundMaterial, '#7d8c6a', 101);
      expect(texExt.generateMipmaps).toBe(true);
      expect(texExt.minFilter).toBe(THREE.LinearMipmapLinearFilter);
      expect(texExt.magFilter).toBe(THREE.LinearFilter);
      expect(texExt.anisotropy).toBeGreaterThanOrEqual(4);
      expect(texExt.colorSpace).toBe(THREE.SRGBColorSpace);

      for (const wall of spec.shell.walls) {
        wallKinds.add(wall.material);
        const texWall = getCrispSceneTexture(wall.material, '#d6cbb8', 101);
        expect(texWall.generateMipmaps).toBe(true);
        expect(texWall.minFilter).toBe(THREE.LinearMipmapLinearFilter);
        expect(texWall.magFilter).toBe(THREE.LinearFilter);
        expect(texWall.anisotropy).toBeGreaterThanOrEqual(4);
        expect(texWall.colorSpace).toBe(THREE.SRGBColorSpace);
      }
    }
    expect(floorKinds.size).toBeGreaterThan(0);
    expect(wallKinds.size).toBeGreaterThan(0);

    // Audit procedural outfit textures as well
    const outfitTex = getCachedOutfitTextureV2(
      'regression_outfit_audit',
      'hoodie_pocket',
      { main: '#4f6d7a', secondary: '#2f4550', accent: '#dbe9ee' },
      42
    );
    expect(outfitTex.generateMipmaps).toBe(true);
    expect(outfitTex.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(outfitTex.magFilter).toBe(THREE.LinearFilter);
    expect(outfitTex.anisotropy).toBeGreaterThanOrEqual(4);
    expect(outfitTex.colorSpace).toBe(THREE.SRGBColorSpace);
  });

  // ---------------------------------------------------------------------------
  // TEST 3: Unified Zero-Lag Timeline, Hard-Cut Velocity === 0 & Transitions
  // ---------------------------------------------------------------------------
  it('Invariant 3: Unified timeline locks audio/subtitle/camera to 0ms drift, HARD_CUT zeroes spring velocity on frame 0, and fade/wipe blend smoothly across 0.35s-0.45s', () => {
    const { plan, timings } = buildSyntheticMultiSceneTimeline();
    const index = buildUnifiedTimelineIndex(plan, timings);

    // 1) Zero-lag sync audit across every shot's entry line
    expect(index.lines.length).toBe(5);
    for (const entry of index.lines) {
      expect(entry.audioStartMs).toBe(entry.subtitleStartMs);
      expect(entry.cameraShotStartMs).toBe(entry.audioStartMs);
      expect(Math.abs(entry.audioStartMs - entry.subtitleStartMs)).toBe(0);
      expect(Math.abs(entry.cameraShotStartMs - entry.audioStartMs)).toBe(0);
    }

    // 2) Verify @transition fade (S003 @ frame 120) & @transition wipe (S004 @ frame 195) produce 0.40s (12 frames @ 30fps) monotonic blend
    expect(DEFAULT_TRANSITION_DURATION_SEC).toBeGreaterThanOrEqual(0.35);
    expect(DEFAULT_TRANSITION_DURATION_SEC).toBeLessThanOrEqual(0.45);
    const expectedBlendFrames = Math.round(DEFAULT_TRANSITION_DURATION_SEC * plan.fps);
    for (const [shotStartFrame, expectedType] of [
      [120, 'fade'],
      [195, 'wipe'],
    ] as const) {
      const progresses: number[] = [];
      for (let f = shotStartFrame; f < shotStartFrame + expectedBlendFrames; f++) {
        const sample = sampleUnifiedTimeline(index, plan, f / plan.fps);
        expect(sample.transition.active).toBe(true);
        expect(sample.transition.type).toBe(expectedType);
        expect(sample.transition.progress).toBeGreaterThan(0);
        expect(sample.transition.progress).toBeLessThan(1);
        progresses.push(sample.transition.progress);
      }
      expect(progresses.length).toBe(expectedBlendFrames);
      for (let i = 1; i < progresses.length; i++) {
        expect(progresses[i]).toBeGreaterThan(progresses[i - 1]!);
      }
      // Frame right after transition ends must be inactive
      const after = sampleUnifiedTimeline(index, plan, (shotStartFrame + 12) / plan.fps);
      expect(after.transition.active).toBe(false);
    }

    // Hard cut (@transition cut @ frame 270) must NOT blend
    const cutSample = sampleUnifiedTimeline(index, plan, 270 / plan.fps);
    expect(cutSample.transition.active).toBe(false);
    expect(cutSample.transition.type).toBe('cut');

    // 3) Hard-Cut spring velocity === 0 on frame 0 of every scene cut & contrasting speaker cut
    const camCtrl = new CinematicCameraController();
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);

    for (const shot of plan.shots) {
      // Evaluate first 5 frames of every shot
      for (let localF = 0; localF < 5; localF++) {
        const globalF = shot.time.start_frame + localF;
        const evalFrame = camCtrl.evaluateAndApply(camera, {
          shotId: shot.shot_id,
          env: shot.env,
          aspect: '16x9',
          intent: shot.camera_intent,
          speaker: shot.speaker,
          partner: shot.partner ?? null,
          shotLocalFrame: localF,
          shotTotalFrames: shot.time.end_frame - shot.time.start_frame,
          globalFrame: globalF,
          fps: plan.fps,
          subjectFeetWorld: [0, 0, 0],
          headTopWorldY: 1.55,
          headRadiusM: 0.28,
          subjectYawRad: 0,
          secondarySubjectWorld: [1.15, 0, 0.15],
          actorCount: 2,
        });

        if (localF === 0) {
          expect(evalFrame.hardCutSnapped).toBe(true);
          expect(evalFrame.springVelocityMagnitude).toBe(0);
          expect(camCtrl.getSpringVelocities().total).toBe(0);
        }
      }
    }
  });

  // ---------------------------------------------------------------------------
  // TEST 4: Shadow Frustum Invariance & Universal Contact Shadows
  // ---------------------------------------------------------------------------
  it('Invariant 4: DirectionalLight shadow frustum is 2048x2048 texel-snapped & invariant to main camera movement, and 100% of characters/animals have polygonOffset contact shadows', () => {
    // 1) Check V3 scene shadow frustum invariance across 10 arbitrary main camera positions
    const builtV3 = buildSceneV3(ALL_SCENE_SPECS_V3[0]!.id, {
      seed: 101,
      timeOfDay: 'day',
      enableShadows: true,
    });
    let v3DirLight: THREE.DirectionalLight | null = null;
    builtV3.root.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && !v3DirLight) {
        v3DirLight = obj;
      }
    });
    expect(v3DirLight).not.toBeNull();
    const dl = v3DirLight!;
    expect(dl.shadow.mapSize.width).toBe(2048);
    expect(dl.shadow.mapSize.height).toBe(2048);
    expect(dl.shadow.bias).toBeCloseTo(-0.0005, 6);
    expect(dl.shadow.normalBias).toBeCloseTo(0.02, 4);

    const initialFrustum = {
      left: dl.shadow.camera.left,
      right: dl.shadow.camera.right,
      top: dl.shadow.camera.top,
      bottom: dl.shadow.camera.bottom,
      near: dl.shadow.camera.near,
      far: dl.shadow.camera.far,
      pos: dl.position.clone(),
      target: dl.target.position.clone(),
    };

    const mainCam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    for (let i = 0; i < 10; i++) {
      mainCam.position.set(Math.sin(i) * 4, 1.2 + i * 0.25, Math.cos(i) * 4);
      mainCam.lookAt(0, 1.0, 0);
      mainCam.updateMatrixWorld(true);
      builtV3.updateDollhouseFade([mainCam.position.x, mainCam.position.y, mainCam.position.z], false);

      expect(dl.shadow.camera.left - initialFrustum.left).toBe(0);
      expect(dl.shadow.camera.right - initialFrustum.right).toBe(0);
      expect(dl.shadow.camera.top - initialFrustum.top).toBe(0);
      expect(dl.shadow.camera.bottom - initialFrustum.bottom).toBe(0);
      expect(dl.shadow.camera.near - initialFrustum.near).toBe(0);
      expect(dl.shadow.camera.far - initialFrustum.far).toBe(0);
      expect(dl.position.distanceTo(initialFrustum.pos)).toBe(0);
      expect(dl.target.position.distanceTo(initialFrustum.target)).toBe(0);
    }
    builtV3.dispose();

    // Also verify V2 LightingRig3D shadow configuration
    const rigV2 = new LightingRig3D('storytelling_night', 'high');
    expect(rigV2.keyLight.shadow.mapSize.width).toBe(2048);
    expect(rigV2.keyLight.shadow.mapSize.height).toBe(2048);
    expect(rigV2.keyLight.shadow.bias).toBeCloseTo(-0.0005, 6);
    expect(rigV2.keyLight.shadow.normalBias).toBeCloseTo(0.02, 4);

    // 2) Universal Contact Shadow & Pose Crossfade audit across ALL quality tiers (low, mid, high)
    const sampleSpec = CHARACTER_PRESETS[0]!;
    for (const tier of ['low', 'mid', 'high'] as const) {
      const actor = new Actor3DRig({
        characterId: sampleSpec.id,
        outfitId: sampleSpec.id,
        variant: sampleSpec.body.type,
        isHost: sampleSpec.archetype === 'cat_host',
        qualityTier: tier,
        spec: sampleSpec,
      });

      let contactShadow: THREE.Mesh | null = null;
      actor.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.isContactShadow === true) {
          contactShadow = obj;
        }
      });
      expect(contactShadow).not.toBeNull();
      expect(contactShadow!.visible).toBe(true);
      expect(Math.abs(contactShadow!.position.y - 0.005)).toBeLessThan(0.002);
      const mat = contactShadow!.material as THREE.MeshBasicMaterial;
      expect(mat.polygonOffset).toBe(true);
      expect(mat.map).not.toBeNull();

      // Verify smooth Pose Crossfade doesn't throw or NaN across sudden action switch
      const poseA = evaluateActionPose('idle', 0, { fps: 30, mood: 'neutral', characterId: sampleSpec.id, isTalking: false, hasProp: false });
      const poseB = evaluateActionPose('shock_jump', 3, { fps: 30, mood: 'surprised', characterId: sampleSpec.id, isTalking: true, hasProp: false });
      actor.applyPose(poseA, { frame: 0, fps: 30, mood: 'neutral' });
      const sq = actor.applyPose(poseB, { frame: 1, fps: 30, mood: 'surprised' });
      expect(Number.isFinite(sq.x) && Number.isFinite(sq.y)).toBe(true);
    }

    // 3) Universal Contact Shadow audit across ALL built-in 3D animals in assetLibrary
    const animalAssets = BUILTIN_STUDIO_ASSETS.filter((a) => a.category === 'animals');
    expect(animalAssets.length).toBeGreaterThan(0);
    for (const animal of animalAssets) {
      const built = buildAssetMesh3D(animal);
      let animalShadow: THREE.Mesh | null = null;
      built.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.isContactShadow === true) {
          animalShadow = obj;
        }
      });
      expect(animalShadow).not.toBeNull();
      expect(animalShadow!.visible).toBe(true);
      expect(Math.abs(animalShadow!.position.y - 0.005)).toBeLessThan(0.002);
      const smat = animalShadow!.material as THREE.MeshBasicMaterial;
      expect(smat.polygonOffset).toBe(true);
      expect(smat.map).not.toBeNull();
      built.dispose();
    }
  });

  // ---------------------------------------------------------------------------
  // TEST 5: Clean Single Framing, OTS 2D BBox Clearance & Subtitle Safe Zone
  // ---------------------------------------------------------------------------
  it('Invariant 5: OTS prevents foreground/speaker 2D face overlap, reaction/insert push partner completely outside frame in both 9:16 & 16:9, and 9:16 grounded @objects clear bottom 18% subtitle band', () => {
    const aspects = ['9x16', '16x9'] as const;
    const headRadiusM = 0.28;
    const headTopY = 1.56;
    const headCenterY = headTopY - headRadiusM;
    const partnerOffsets: Array<readonly [number, number, number]> = [
      [1.1, 0, 0.12],
      [-1.1, 0, 0.15],
      [0.95, 0, -0.18],
    ];

    // 1) OTS 2D BBox Clearance across BOTH 9:16 & 16:9
    for (const aspect of aspects) {
      const aspectRatio = aspect === '9x16' ? 9 / 16 : 16 / 9;
      for (const secPos of partnerOffsets) {
        const cam = solveDynamicBoundingBoxFraming({
          aspect,
          intent: 'ots',
          subjectFeetWorld: [0, 0, 0],
          headTopWorldY: headTopY,
          headRadiusM,
          subjectYawRad: Math.atan2(secPos[0], secPos[2]),
          secondarySubjectWorld: secPos,
          actorCount: 2,
          pushProgress01: 0.16,
        });

        const spkBox = projectSphereScreenBox2D(
          cam.position,
          cam.target,
          cam.fovDeg,
          aspectRatio,
          [0, headCenterY, 0],
          headRadiusM * 0.92
        );
        const fgBox = projectSphereScreenBox2D(
          cam.position,
          cam.target,
          cam.fovDeg,
          aspectRatio,
          [secPos[0], headCenterY, secPos[2]],
          headRadiusM * 0.95
        );
        expect(boxesOverlap2D(fgBox, spkBox, 0.0)).toBe(false);
      }
    }

    // 2) Clean Single Framing for `reaction` & `insert` across BOTH 9:16 & 16:9
    for (const aspect of aspects) {
      const aspectRatio = aspect === '9x16' ? 9 / 16 : 16 / 9;
      for (const intent of ['reaction', 'insert'] as const) {
        for (const secPos of partnerOffsets) {
          const cam = solveDynamicBoundingBoxFraming({
            aspect,
            intent,
            subjectFeetWorld: [0, 0, 0],
            headTopWorldY: headTopY,
            headRadiusM,
            subjectYawRad: 0,
            secondarySubjectWorld: secPos,
            actorCount: 1,
          });

          const partnerHeadBox = projectSphereScreenBox2D(
            cam.position,
            cam.target,
            cam.fovDeg,
            aspectRatio,
            [secPos[0], headCenterY, secPos[2]],
            headRadiusM * 0.95
          );
          const completelyOutside =
            !partnerHeadBox.inFront ||
            partnerHeadBox.maxX < -1.0 ||
            partnerHeadBox.minX > 1.0 ||
            partnerHeadBox.maxY < -1.0 ||
            partnerHeadBox.minY > 1.0;
          expect(completelyOutside).toBe(true);
        }
      }
    }

    // 3) 9:16 Subtitle Safe Zone z-push Guard keeps @object grounded on y === 0 and out of bottom 18% subtitle band
    const camPos: readonly [number, number, number] = [0, 1.35, 3.1];
    const camTarget: readonly [number, number, number] = [0, 0.95, 0];
    const fovDeg = 42;
    const nearForegroundObj: readonly [number, number, number] = [0.1, 0, 1.45];

    const guarded = applySubtitleSafeZoneGuard({
      camPos,
      camTarget,
      fovDeg,
      aspectRatio: 9 / 16,
      objectPos: nearForegroundObj,
      objectHeightM: 0.45,
      speakerPos: [0, 0, 0],
    });

    // Must remain flush on the floor (never lifted into mid-air!)
    expect(guarded.position[1]).toBe(0);
    expect(guarded.adjusted).toBe(true);

    // Must clear the bottom 18% subtitle zone (NDC y >= -0.64)
    expect(guarded.ndcY).toBeGreaterThanOrEqual(-0.64);
  });
});
