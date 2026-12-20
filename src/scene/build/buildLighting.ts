/**
 * SCENE V3 LIGHTING RIG (B6)
 * Live day / dusk / night switching without scene rebuild.
 * Enforces max 1 shadow-casting directional light (Gate B-G9),
 * atmospheric fog matching expanded scenes, practical lamps, and subtle window light shafts.
 */

import * as THREE from 'three';
import { stabilizeDirectionalShadowFrustum } from '../../../studio-core/src/engine/textureFiltering';
import type { Vec3 } from '../../../studio-core/src/world/coords';
import type { SceneSpecV3, TimeOfDayV3 } from '../SceneSpec';

export interface SceneLightingState {
  readonly clearColorHex: string;
  readonly fogColorHex: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly keyDir: Vec3;
  readonly directionalCount: number;
}

export interface BuiltSceneLighting {
  readonly group: THREE.Group;
  readonly getState: () => SceneLightingState;
  readonly applyTimeOfDay: (time: TimeOfDayV3, targetScene?: THREE.Scene) => SceneLightingState;
  readonly setHiddenWalls: (hiddenWallIds: ReadonlySet<string>) => void;
}

function getLightingRigParams(spec: SceneSpecV3, time: TimeOfDayV3) {
  const fogSpec = spec.fog[time];
  const isInterior = spec.kind === 'interior';
  const isNeon = spec.id === 'night_street_neon' || spec.id === 'alley_fog';

  if (time === 'day') {
    return {
      clearColorHex: '#6fa4d4',
      fogColorHex: fogSpec.color,
      fogNear: Math.max(fogSpec.near, isInterior ? 20 : 28),
      fogFar: Math.max(fogSpec.far, isInterior ? 142 : 180),
      keyHex: '#fff0d1',
      keyIntensity: isInterior ? 1.65 : 1.98,
      keyPos: [14, 22, 12] as Vec3,
      hemiSkyHex: '#c8e4ff',
      hemiGroundHex: '#9c7e5d',
      hemiIntensity: isInterior ? 0.96 : 1.08,
      ambientIntensity: 0.30,
      practicalMul: isInterior ? 0.52 : 0.25,
      shaftOpacity: isInterior ? 0.14 : 0.05,
      shaftHex: '#ffecc2',
    };
  }

  if (time === 'dusk') {
    return {
      clearColorHex: '#352645',
      fogColorHex: fogSpec.color,
      fogNear: Math.max(fogSpec.near, isInterior ? 17 : 25),
      fogFar: Math.max(fogSpec.far, isInterior ? 132 : 168),
      keyHex: '#ff9d52',
      keyIntensity: isInterior ? 1.38 : 1.68,
      keyPos: [-16, 11, 14] as Vec3,
      hemiSkyHex: '#8a7ab8',
      hemiGroundHex: '#5e4238',
      hemiIntensity: 0.88,
      ambientIntensity: 0.28,
      practicalMul: 1.15,
      shaftOpacity: isInterior ? 0.16 : 0.07,
      shaftHex: '#ffaf63',
    };
  }

  // Night: keep clearColorHex distinct from fogColorHex so rasterizer void detection stays exact
  return {
    clearColorHex: '#070b14',
    fogColorHex: fogSpec.color,
    fogNear: Math.max(fogSpec.near, isInterior ? 16 : 24),
    fogFar: Math.max(fogSpec.far, isInterior ? 124 : 160),
    keyHex: isNeon ? '#86b5ff' : '#96b6eb',
    keyIntensity: isInterior ? 0.84 : 1.02,
    keyPos: [-12, 18, -10] as Vec3,
    hemiSkyHex: '#4b6ca3',
    hemiGroundHex: '#382c25',
    hemiIntensity: 0.78,
    ambientIntensity: isInterior ? 0.34 : 0.30,
    practicalMul: 1.65,
    shaftOpacity: isInterior ? 0.07 : 0.02,
    shaftHex: '#8bb2ec',
  };
}

export function buildSceneLighting(
  spec: SceneSpecV3,
  initialTime: TimeOfDayV3,
  options?: { enableShadows?: boolean }
): BuiltSceneLighting {
  const group = new THREE.Group();
  group.name = `lighting_${spec.id}`;

  const maxSpan = Math.max(spec.dimsReal.w, spec.dimsReal.d);

  // Exactly ONE directional shadow caster (Gate B-G9), upgraded to 2048x2048 scene-anchored texel-snapped frustum
  const shadowSpan = Math.max(10, Math.min(24, maxSpan * 0.85));
  const keyLight = new THREE.DirectionalLight('#fff4e0', 1.6);
  keyLight.name = 'key_directional';
  keyLight.target.position.set(0, 0, 0);
  group.add(keyLight);
  group.add(keyLight.target);
  if (options?.enableShadows) {
    keyLight.castShadow = true;
    stabilizeDirectionalShadowFrustum(keyLight, {
      sceneCenter: [0, 0, 0],
      keyDir: [0.55, 0.72, 0.42],
      shadowSpanM: shadowSpan,
      mapSize: 2048,
      bias: -0.0005,
      normalBias: 0.02,
    });
  }

  const hemi = new THREE.HemisphereLight('#d9ecff', '#7c6a55', 0.9);
  hemi.name = 'fill_hemisphere';
  group.add(hemi);

  const ambient = new THREE.AmbientLight('#f4eee4', 0.34);
  ambient.name = 'fill_ambient';
  group.add(ambient);

  // Practical lights driven by spec.lights (capped to 3 for clean GPU cost)
  const practicalLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
  const practicalAnchors = spec.lights.filter((l) => l.kind !== 'window_sun').slice(0, 3);
  if (practicalAnchors.length === 0) {
    const pLight = new THREE.PointLight('#ffcf91', 1.2, Math.max(14, maxSpan * 1.15), 1.35);
    pLight.position.set(0, Math.min(spec.dimsReal.h - 0.35, 3.0), 0);
    pLight.name = 'practical_center';
    group.add(pLight);
    practicalLights.push({ light: pLight, baseIntensity: 1.2 });
  } else {
    practicalAnchors.forEach((anchor, idx) => {
      const isNeonScene = spec.id === 'night_street_neon';
      const color = isNeonScene
        ? idx % 2 === 0
          ? '#ff70a6'
          : '#52e5ff'
        : anchor.kind === 'street_lantern'
          ? '#ffbe70'
          : '#ffd296';
      const baseInt = anchor.kind === 'street_lantern' ? 1.65 : 1.4;
      const pLight = new THREE.PointLight(color, baseInt, Math.max(12, maxSpan * 0.95), 1.35);
      pLight.position.set(anchor.posM[0], anchor.posM[1], anchor.posM[2]);
      pLight.name = `practical_${anchor.id}`;
      group.add(pLight);
      practicalLights.push({ light: pLight, baseIntensity: baseInt });
    });
  }

  // Subtle volumetric light shafts through interior windows
  const shaftMats: THREE.MeshBasicMaterial[] = [];
  const shaftMeshes: { mesh: THREE.Mesh; wallId: string }[] = [];
  if (spec.kind === 'interior') {
    const hw = spec.dimsReal.w * 0.5;
    const hd = spec.dimsReal.d * 0.5;
    for (const op of spec.shell.openings) {
      if (op.kind !== 'window') continue;
      const shaftMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#fff0cc'),
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      shaftMats.push(shaftMat);

      const shaftLen = Math.min(3.4, Math.min(spec.dimsReal.w, spec.dimsReal.d) * 0.44);
      const geom = new THREE.PlaneGeometry(op.widthM * 0.9, shaftLen);
      const mesh = new THREE.Mesh(geom, shaftMat);
      mesh.name = `light_shaft_${op.id}`;
      mesh.userData = { isLightShaft: true, nonColliding: true, skipRaster: true, wallId: op.wall };
      // Use 'YXZ' so pitch (Rx) slopes inward along local +Z BEFORE yaw (Ry) aligns to West/East walls
      mesh.rotation.order = 'YXZ';

      const centerY = op.sillM + op.heightM * 0.45 - 0.3;
      if (op.wall === 'north') {
        mesh.position.set(op.offsetM, centerY, -hd + shaftLen * 0.45);
        mesh.rotation.set(-Math.PI * 0.32, 0, 0);
      } else if (op.wall === 'south') {
        mesh.position.set(op.offsetM, centerY, hd - shaftLen * 0.45);
        mesh.rotation.set(-Math.PI * 0.32, Math.PI, 0);
      } else if (op.wall === 'west') {
        mesh.position.set(-hw + shaftLen * 0.45, centerY, op.offsetM);
        mesh.rotation.set(-Math.PI * 0.32, Math.PI * 0.5, 0);
      } else {
        mesh.position.set(hw - shaftLen * 0.45, centerY, op.offsetM);
        mesh.rotation.set(-Math.PI * 0.32, -Math.PI * 0.5, 0);
      }
      group.add(mesh);
      shaftMeshes.push({ mesh, wallId: op.wall });
    }
  }

  let currentState: SceneLightingState = {
    clearColorHex: '#6fa4d4',
    fogColorHex: spec.fog.day.color,
    fogNear: 20,
    fogFar: 150,
    keyDir: [0.55, 0.72, 0.42],
    directionalCount: 1,
  };

  const applyTimeOfDay = (time: TimeOfDayV3, targetScene?: THREE.Scene): SceneLightingState => {
    const p = getLightingRigParams(spec, time);
    keyLight.color.set(p.keyHex);
    keyLight.intensity = p.keyIntensity;
    const kLen = Math.hypot(p.keyPos[0], p.keyPos[1], p.keyPos[2]) || 1;
    const normKeyDir: Vec3 = [p.keyPos[0] / kLen, p.keyPos[1] / kLen, p.keyPos[2] / kLen];
    if (options?.enableShadows) {
      stabilizeDirectionalShadowFrustum(keyLight, {
        sceneCenter: [0, 0, 0],
        keyDir: normKeyDir,
        shadowSpanM: shadowSpan,
        lightDistanceM: Math.max(18, kLen),
        mapSize: 2048,
        bias: -0.0005,
        normalBias: 0.02,
      });
    } else {
      keyLight.position.set(p.keyPos[0], p.keyPos[1], p.keyPos[2]);
      keyLight.target.position.set(0, 0, 0);
    }

    hemi.color.set(p.hemiSkyHex);
    hemi.groundColor.set(p.hemiGroundHex);
    hemi.intensity = p.hemiIntensity;
    ambient.intensity = p.ambientIntensity;

    for (const item of practicalLights) {
      item.light.intensity = item.baseIntensity * p.practicalMul;
    }
    for (const sm of shaftMats) {
      sm.color.set(p.shaftHex);
      sm.opacity = p.shaftOpacity;
    }

    currentState = {
      clearColorHex: p.clearColorHex,
      fogColorHex: p.fogColorHex,
      fogNear: p.fogNear,
      fogFar: p.fogFar,
      keyDir: normKeyDir,
      directionalCount: 1,
    };

    if (targetScene) {
      if (targetScene.background instanceof THREE.Color) {
        targetScene.background.set(currentState.clearColorHex);
      } else {
        targetScene.background = new THREE.Color(currentState.clearColorHex);
      }
      if (targetScene.fog instanceof THREE.Fog) {
        targetScene.fog.color.set(currentState.fogColorHex);
        targetScene.fog.near = currentState.fogNear;
        targetScene.fog.far = currentState.fogFar;
      } else {
        targetScene.fog = new THREE.Fog(
          currentState.fogColorHex,
          currentState.fogNear,
          currentState.fogFar
        );
      }
    }

    return currentState;
  };

  applyTimeOfDay(initialTime);

  return {
    group,
    getState: () => currentState,
    applyTimeOfDay,
    setHiddenWalls(hiddenWallIds: ReadonlySet<string>) {
      for (const item of shaftMeshes) {
        item.mesh.visible = !hiddenWallIds.has(item.wallId);
      }
    },
  };
}
