/**
 * B1–B8 SCENE V3 GATE TESTS (B-G1 .. B-G9)
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  CANONICAL_SCENE_IDS,
  SCENE_TOKENS,
  resolveCanonicalSceneId,
} from '../../src/scene/scene.tokens';
import { getSceneSpecV3, validateAllSceneSpecs } from '../../src/scene/specs';
import { buildSceneV3, auditAllSceneMaterialTextures } from '../../src/scene/build/buildSceneV3';
import { dressSceneV3 } from '../../src/scene/dress/dress';
import { evaluateStudioOrbitPose, isPointInsideCamVolume } from '../../src/scene/camVolume';
import { auditAllStageMarks, getStageMarkStrict } from '../../src/scene/marks';
import { evaluateSceneTime } from '../../../scripts/scene-cli';
import { renderSceneFrame, evaluateSceneFrameMetrics } from '../../src/scene/renderTestkit';
import type { TimeOfDay } from '../../src/tokens/style';

const TIMES: readonly TimeOfDay[] = ['day', 'dusk', 'night'];

describe('Scene v3 (B1–B8) Gates B-G1..B-G9', () => {
  it('B1 / B-G5: all 6 scene specs pass Zod, real dims ±10%, and strict ID lookup throws on unknown', () => {
    const check = validateAllSceneSpecs();
    expect(check.results.length).toBe(6);
    expect(check.pass, JSON.stringify(check.results.filter((r) => r.errors.length > 0))).toBe(true);

    // Alias mapping works
    expect(resolveCanonicalSceneId('village_yard')).toBe('village_yard_dusk');
    expect(resolveCanonicalSceneId('market_edge')).toBe('market_dawn');
    expect(resolveCanonicalSceneId('bedroom_old')).toBe('old_bedroom');

    // Law 5: zero silent fallback
    expect(() => getSceneSpecV3('non_existent_scene')).toThrow();
    expect(() => getStageMarkStrict('old_study', 'unknown_mark')).toThrow();
  });

  it('B2 / B-G6: all 7 procedural materials have cycle <= 1.0m and Laplacian variance >= threshold', () => {
    const audit = auditAllSceneMaterialTextures();
    expect(audit.entries.length).toBe(7);
    expect(audit.pass, JSON.stringify(audit.entries.filter((m) => !m.pass))).toBe(true);
  });

  it('B5 / B-G8: deterministic dressing per scene with zero prop/stageMark overlap', () => {
    for (const id of CANONICAL_SCENE_IDS) {
      const spec = getSceneSpecV3(id);
      const hashes = new Set<string>();
      for (let s = 1; s <= 40; s++) {
        const res = dressSceneV3(spec, s);
        expect(res.violations.length, `${id} seed ${s}: ${JSON.stringify(res.violations)}`).toBe(0);
        const mustHaveCount = res.placements.filter((p) => p.mustHave).length;
        expect(mustHaveCount).toBeGreaterThanOrEqual(SCENE_TOKENS.dressing.minMustHaveCount);
        hashes.add(res.layoutHash);
      }
      // Determinism: identical seed -> identical layoutHash
      expect(dressSceneV3(spec, 7).layoutHash).toBe(dressSceneV3(spec, 7).layoutHash);
      expect(hashes.size).toBeGreaterThanOrEqual(5);
    }
  });

  it('K2 / B8: all stage marks across 6 scenes are valid and unobstructed', () => {
    const report = auditAllStageMarks();
    expect(report.totalMarks).toBeGreaterThanOrEqual(14);
    expect(report.pass, JSON.stringify(report.issues)).toBe(true);
  });

  it('B6: setTimeOfDay switches day -> dusk -> night without rebuilding geometry & keeps <=1 directional shadow caster', () => {
    const built = buildSceneV3('old_study', 'day', 1);
    let dirCount = 0;
    let shadowCount = 0;
    built.group.traverse((o) => {
      if (o instanceof THREE.DirectionalLight) dirCount++;
      if (o instanceof THREE.Light && o.castShadow) shadowCount++;
    });
    expect(dirCount).toBeLessThanOrEqual(1);
    expect(shadowCount).toBeLessThanOrEqual(1);

    const meshIdsBefore: string[] = [];
    built.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshIdsBefore.push(o.uuid);
    });
    const sunColorDay = built.lighting.keyLight.color.getHex();
    built.setTimeOfDay('dusk');
    const sunColorDusk = built.lighting.keyLight.color.getHex();
    built.setTimeOfDay('night');
    const sunColorNight = built.lighting.keyLight.color.getHex();
    const meshIdsAfter: string[] = [];
    built.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshIdsAfter.push(o.uuid);
    });

    expect(meshIdsAfter).toEqual(meshIdsBefore);
    expect(sunColorDay).not.toBe(sunColorDusk);
    expect(sunColorDusk).not.toBe(sunColorNight);
    built.dispose();
  });

  it('B-G1, B-G2, B-G3, B-G4, B-G7, B4, B6: all 6 scenes x 3 times pass visual & metric gates', () => {
    for (const id of CANONICAL_SCENE_IDS) {
      for (const time of TIMES) {
        const res = evaluateSceneTime(id, time, { width: 240, height: 135 });
        expect(res.pass, `${id}/${time}: ${res.fails.join(' | ')}`).toBe(true);
      }
    }
  });

  it('B7: FreeLook stays inside camVolume & Dollhouse orbit 0..360 hides blocking walls with void <= 0.5%', () => {
    for (const id of CANONICAL_SCENE_IDS) {
      const built = buildSceneV3(id, 'dusk', 1);
      const pivot = new THREE.Vector3(
        built.spec.stageMarks[0].pos[0],
        1.1,
        built.spec.stageMarks[0].pos[1]
      );

      // FreeLook clamping inside camVolume
      const fl = evaluateStudioOrbitPose(
        {
          mode: 'FreeLook',
          spec: built.spec,
          pivotWorld: pivot,
          yawDeg: 140,
          pitchDeg: 40,
          distanceM: 6.0,
        },
        built.shell.wallHandles
      );
      expect(isPointInsideCamVolume(fl.position, built.spec.camVolume)).toBe(true);

      // Dollhouse 0..360 sweep (step 90°)
      const clearHex = built.lighting.currentClearHex();
      const fog = built.lighting.currentFogConfig();
      for (let yaw = 0; yaw < 360; yaw += 90) {
        const dh = evaluateStudioOrbitPose(
          {
            mode: 'Dollhouse',
            spec: built.spec,
            pivotWorld: pivot,
            yawDeg: yaw,
            pitchDeg: 24,
            distanceM: 5.5,
          },
          built.shell.wallHandles
        );
        built.setHiddenWalls(dh.hiddenWallIds);
        const cam = new THREE.PerspectiveCamera(dh.fov, 16 / 9, 0.05, 300);
        cam.position.copy(dh.position);
        cam.lookAt(dh.target);
        cam.updateMatrixWorld(true);
        const frame = renderSceneFrame(built.group, {
          width: 160,
          height: 90,
          camera: cam,
          clearColorHex: clearHex,
          fogColorHex: fog.colorHex,
          fogNear: fog.near,
          fogFar: fog.far,
          keyLightDir: built.lighting.currentKeyDir(),
        });
        const m = evaluateSceneFrameMetrics(built.group, frame, cam, {
          ignoreCutawayWallIds: dh.hiddenWallIds,
        });
        expect(m.voidPct, `${id} Dollhouse yaw=${yaw} voidPct`).toBeLessThanOrEqual(SCENE_TOKENS.gates.maxVoidPct);
      }
      built.dispose();
    }
  });
});
