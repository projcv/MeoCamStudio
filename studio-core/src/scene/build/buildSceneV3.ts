/**
 * B8 — UNIFIED SCENE V3 BUILDER
 * Assembles B2 Shell + B3 Exterior World + B4 Arch Kit + B5 Poisson Dressing + B6 Lighting + B7 Cutaway/Dollhouse.
 * Includes full GPU resource dispose() and instant time-of-day switching without rebuilding geometry.
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../SceneSpec';
import type { TimeOfDay } from '../../tokens/style';
import { getSceneSpecV3 } from '../specs';
import { buildSceneShellV3, type BuiltShellV3 } from './buildShell';
import { buildSceneExteriorV3, type BuiltExteriorV3 } from './buildExterior';
import { dressSceneV3, type DressedSceneResult } from '../dress/dress';
import { buildSceneLightingV3, type BuiltSceneLightingV3 } from './buildLighting';
import { applyWallVisibility } from '../camVolume';
import { auditAllSceneMaterialTextures } from './sceneTextures';

export interface BuiltSceneV3 {
  readonly spec: SceneSpecV3;
  readonly seed: number;
  readonly group: THREE.Group;
  readonly shell: BuiltShellV3;
  readonly exterior: BuiltExteriorV3;
  readonly dressing: DressedSceneResult;
  readonly lighting: BuiltSceneLightingV3;
  readonly stageMarksWorld: Record<string, [number, number, number]>;
  readonly archDetailCount: number;
  readonly timeOfDay: () => TimeOfDay;
  readonly setTimeOfDay: (nextTime: TimeOfDay) => void;
  readonly setHiddenWalls: (wallIds: ReadonlySet<string>) => void;
  readonly updateAtmosphere: (frame: number) => void;
  readonly dispose: () => void;
}

export function buildSceneV3(
  sceneIdOrSpec: string | SceneSpecV3,
  timeOfDay?: TimeOfDay,
  seed?: number
): BuiltSceneV3 {
  const spec = typeof sceneIdOrSpec === 'string' ? getSceneSpecV3(sceneIdOrSpec) : sceneIdOrSpec;
  let activeTime: TimeOfDay = timeOfDay ?? spec.defaultTime;
  const activeSeed = seed ?? spec.seedRules.defaultSeed;

  const group = new THREE.Group();
  group.name = `scene_v3_${spec.id}_${activeSeed}`;

  const shell = buildSceneShellV3(spec, activeSeed);
  const exterior = buildSceneExteriorV3(spec, shell.openingPortals, activeTime, activeSeed);
  const dressing = dressSceneV3(spec, activeSeed);
  const lighting = buildSceneLightingV3(spec, shell.openingPortals, exterior, activeTime);

  group.add(shell.group, exterior.group, dressing.group, lighting.group);

  // Stage marks in real-meter world coordinates
  const stageMarksWorld: Record<string, [number, number, number]> = {};
  for (const m of spec.stageMarks) {
    stageMarksWorld[m.id] = [m.pos[0], 0, m.pos[1]];
  }

  // Count distinct architectural details across shell + exterior + dressing
  const archTags = new Set<string>(shell.archDetailTags);
  group.traverse((obj) => {
    if (typeof obj.userData?.archDetail === 'string') {
      archTags.add(obj.userData.archDetail);
    }
  });
  for (const f of spec.archFeatures) archTags.add(f);

  const setTimeOfDay = (nextTime: TimeOfDay) => {
    activeTime = nextTime;
    lighting.applyTimePreset(nextTime);
  };

  const setHiddenWalls = (wallIds: ReadonlySet<string>) => {
    applyWallVisibility(shell.group, wallIds);
  };

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return {
    spec,
    seed: activeSeed,
    group,
    shell,
    exterior,
    dressing,
    lighting,
    stageMarksWorld,
    archDetailCount: archTags.size,
    timeOfDay: () => activeTime,
    setTimeOfDay,
    setHiddenWalls,
    updateAtmosphere: (frame: number) => dressing.updateDust(frame),
    dispose,
  };
}

export { auditAllSceneMaterialTextures };
