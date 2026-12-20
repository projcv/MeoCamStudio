/**
 * B8 — UNIFIED SCENE V3 BUILDER
 * Assembles closed shell (B2/B4) + world exterior (B3) + seeded set dressing (B5) + live lighting (B6)
 * with live `setTimeOfDay` (ZERO geometry rebuild), `setCutawayWalls`, and `updateDollhouseFade` (B7).
 */

import * as THREE from 'three';
import type { OpeningAperture } from '../../studio-core/src/world/rasterizer';
import type { Vec3 } from '../../studio-core/src/world/coords';
import type { SceneSpecV3, TimeOfDayV3 } from './SceneSpec';
import { getSceneSpecV3 } from './specs';
import { buildSceneShell, type BuiltShell } from './builders/buildShell';
import { buildSceneExterior, type BuiltExterior } from './builders/buildExterior';
import { buildSceneLighting, type BuiltSceneLighting, type SceneLightingState } from './builders/buildLighting';
import { buildSceneDressing, type BuiltDressing } from './dress/dress';

export interface BuiltSceneV3 {
  readonly spec: SceneSpecV3;
  readonly seed: number;
  readonly root: THREE.Group;
  readonly shell: BuiltShell;
  readonly exterior: BuiltExterior;
  readonly dressing: BuiltDressing;
  readonly lighting: BuiltSceneLighting;
  readonly openingApertures: readonly OpeningAperture[];
  getLightingState: () => SceneLightingState;
  setTimeOfDay: (time: TimeOfDayV3, targetScene?: THREE.Scene) => SceneLightingState;
  setCutawayWalls: (wallIds: readonly string[]) => void;
  updateDollhouseFade: (camPos: Vec3, enabled: boolean) => void;
  dispose: () => void;
}

function computeOpeningApertures(spec: SceneSpecV3): OpeningAperture[] {
  const hw = spec.dimsReal.w * 0.5;
  const hd = spec.dimsReal.d * 0.5;
  const out: OpeningAperture[] = [];
  for (const op of spec.shell.openings) {
    const u0 = op.offsetM - op.widthM * 0.44;
    const u1 = op.offsetM + op.widthM * 0.44;
    const v0 = op.sillM + 0.05;
    const v1 = op.sillM + op.heightM - 0.05;
    let corners: [Vec3, Vec3, Vec3, Vec3];
    if (op.wall === 'north') {
      corners = [
        [u0, v0, -hd],
        [u1, v0, -hd],
        [u1, v1, -hd],
        [u0, v1, -hd],
      ];
    } else if (op.wall === 'south') {
      corners = [
        [u1, v0, hd],
        [u0, v0, hd],
        [u0, v1, hd],
        [u1, v1, hd],
      ];
    } else if (op.wall === 'west') {
      corners = [
        [-hw, v0, u1],
        [-hw, v0, u0],
        [-hw, v1, u0],
        [-hw, v1, u1],
      ];
    } else {
      corners = [
        [hw, v0, u0],
        [hw, v0, u1],
        [hw, v1, u1],
        [hw, v1, u0],
      ];
    }
    out.push({ id: op.id, corners });
  }
  return out;
}

export function buildSceneV3(
  sceneIdOrSpec: string | SceneSpecV3,
  options?: {
    seed?: number;
    timeOfDay?: TimeOfDayV3;
    enableShadows?: boolean;
    targetScene?: THREE.Scene;
  }
): BuiltSceneV3 {
  const spec = typeof sceneIdOrSpec === 'string' ? getSceneSpecV3(sceneIdOrSpec) : sceneIdOrSpec;
  const seed = options?.seed ?? 245;
  const initialTime = options?.timeOfDay ?? 'day';
  const enableShadows = options?.enableShadows ?? true;

  const root = new THREE.Group();
  root.name = `built_scene_v3_${spec.id}`;

  const exterior = buildSceneExterior(spec, seed, initialTime);
  const shell = buildSceneShell(spec, seed, { receiveShadow: enableShadows });
  const dressing = buildSceneDressing(spec, seed);
  const lighting = buildSceneLighting(spec, initialTime, { enableShadows });

  root.add(exterior.group);
  root.add(shell.group);
  root.add(dressing.group);
  root.add(lighting.group);

  if (options?.targetScene) {
    lighting.applyTimeOfDay(initialTime, options.targetScene);
  }

  const openingApertures = computeOpeningApertures(spec);

  return {
    spec,
    seed,
    root,
    shell,
    exterior,
    dressing,
    lighting,
    openingApertures,
    getLightingState: () => lighting.getState(),
    setTimeOfDay(time: TimeOfDayV3, targetScene?: THREE.Scene) {
      exterior.applyTimeOfDay(time);
      return lighting.applyTimeOfDay(time, targetScene);
    },
    setCutawayWalls(wallIds: readonly string[]) {
      shell.setCutawayWalls(wallIds);
      lighting.setHiddenWalls(shell.getHiddenWallIds());
    },
    updateDollhouseFade(camPos: Vec3, enabled: boolean) {
      shell.updateDollhouseFade(camPos, enabled);
      lighting.setHiddenWalls(shell.getHiddenWallIds());
    },
    dispose() {
      const disposedGeoms = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !disposedGeoms.has(obj.geometry)) {
            disposedGeoms.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && typeof m.dispose === 'function' && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        }
      });
    },
  };
}
