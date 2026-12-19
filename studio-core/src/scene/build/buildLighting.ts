/**
 * B6 — TIME-OF-DAY LIGHTING PRESETS (day / dusk / night) WITHOUT GEOMETRY REBUILD
 * - Max 1 DirectionalLight + 1 shadow caster; practical lamps castShadow = false
 * - Sun/Moon direction aligned with opening portal position
 * - Stylized volumetric light shaft cards through windows
 * - Switching timeOfDay only mutates lighting/fog/exterior uniforms — zero mesh rebuild!
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../SceneSpec';
import type { TimeOfDay } from '../../tokens/style';
import { SCENE_TOKENS } from '../scene.tokens';
import type { OpeningPortalWorld } from './buildShell';
import type { BuiltExteriorV3 } from './buildExterior';

export interface BuiltSceneLightingV3 {
  readonly group: THREE.Group;
  readonly keyLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly practicalLight: THREE.PointLight;
  readonly shaftMeshes: readonly THREE.Mesh[];
  readonly currentClearHex: () => string;
  readonly currentFogConfig: () => { colorHex: string; near: number; far: number; density: number };
  readonly currentKeyDir: () => readonly [number, number, number];
  readonly applyTimePreset: (time: TimeOfDay) => void;
}

export function buildSceneLightingV3(
  spec: SceneSpecV3,
  portals: readonly OpeningPortalWorld[],
  exterior: BuiltExteriorV3,
  initialTime: TimeOfDay
): BuiltSceneLightingV3 {
  const group = new THREE.Group();
  group.name = `lighting_v3_${spec.id}`;

  // Max 1 directional light (only shadow caster in the scene)
  const keyLight = new THREE.DirectionalLight('#fff1d4', 2.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.name = 'key_directional_sun_moon';
  group.add(keyLight);

  const hemiLight = new THREE.HemisphereLight('#98b4cf', '#7a634b', 0.9);
  hemiLight.name = 'hemi_sky_ground_fill';
  group.add(hemiLight);

  // Motivated practical warm oil lamp (no shadows -> obeys <= 1 shadow caster budget)
  const lampSpec = spec.lights.find((l) => l.kind === 'practical_lamp' || l.kind === 'lantern_hang');
  const practicalLight = new THREE.PointLight('#ffad4d', 1.6, 6.5, 1.5);
  practicalLight.castShadow = false;
  if (lampSpec) {
    practicalLight.position.set(lampSpec.posM[0], lampSpec.posM[1], lampSpec.posM[2]);
  } else {
    practicalLight.position.set(0, 1.8, -0.5);
    practicalLight.visible = false;
  }
  practicalLight.name = 'practical_oil_lamp';
  group.add(practicalLight);

  // Determine primary light-bearing opening so key light angle aligns with real window/archway!
  const primaryLightSpec = spec.lights.find((l) => l.kind === 'sun_window' || l.kind === 'moon_rim');
  const linkedPortal = primaryLightSpec?.openingId
    ? portals.find((p) => p.opening.id === primaryLightSpec.openingId)
    : portals.find((p) => p.opening.kind === 'window' || p.opening.kind === 'archway');

  // Stylized volumetric light shaft cards angled inward through window openings
  const shaftMeshes: THREE.Mesh[] = [];
  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#ffe7b8',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  shaftMat.userData.toonCertified = true;

  for (const portal of portals) {
    if (portal.opening.kind !== 'window' && portal.opening.kind !== 'archway') continue;
    const shaftGeo = new THREE.PlaneGeometry(portal.widthM * 0.92, 2.2);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    const inward = portal.outwardNormal.clone().negate();
    shaft.position.copy(portal.centerWorld).addScaledVector(inward, 0.85);
    shaft.position.y = Math.max(0.65, portal.centerWorld.y - 0.35);
    const yaw = Math.atan2(inward.x, inward.z);
    shaft.rotation.set(0.42, yaw, 0);
    shaft.name = `light_shaft_${portal.opening.id}`;
    shaft.userData.isLightShaft = true;
    shaft.userData.nonColliding = true;
    group.add(shaft);
    shaftMeshes.push(shaft);
  }

  let activeTime: TimeOfDay = initialTime;
  let activeKeyDir: [number, number, number] = [-0.6, 0.7, 0.38];

  const applyTimePreset = (time: TimeOfDay) => {
    activeTime = time;
    const p = SCENE_TOKENS.lightingPresets[time];
    const elevRad = (p.sunElevationDeg * Math.PI) / 180;

    if (linkedPortal) {
      // Place sun/moon OUTSIDE the linked window/archway so rays shine through it
      const out = linkedPortal.outwardNormal;
      const horiz = Math.cos(elevRad);
      const vx = out.x * horiz;
      const vy = Math.sin(elevRad);
      const vz = out.z * horiz;
      activeKeyDir = [vx, vy, vz];
      keyLight.position.set(
        linkedPortal.centerWorld.x + vx * 12,
        linkedPortal.centerWorld.y + vy * 12,
        linkedPortal.centerWorld.z + vz * 12
      );
    } else if (primaryLightSpec) {
      const [dx, dy, dz] = primaryLightSpec.dir;
      const len = Math.hypot(dx, dy, dz) || 1;
      activeKeyDir = [-dx / len, Math.abs(dy / len), -dz / len];
      keyLight.position.set(activeKeyDir[0] * 14, Math.max(4, activeKeyDir[1] * 14), activeKeyDir[2] * 14);
    }

    keyLight.color.set(p.sunColor);
    keyLight.intensity = p.sunIntensity;
    hemiLight.color.set(p.hemiSky);
    hemiLight.groundColor.set(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    if (lampSpec) {
      practicalLight.visible = p.lampIntensity > 0.05;
      practicalLight.color.set(p.lampColor);
      practicalLight.intensity = p.lampIntensity;
      practicalLight.distance = p.lampDistance;
    }

    shaftMat.color.set(time === 'night' ? '#8fb2f0' : p.sunColor);
    shaftMat.opacity = p.shaftOpacity;
    exterior.updateForTime(time);
  };

  applyTimePreset(initialTime);

  return {
    group,
    keyLight,
    hemiLight,
    practicalLight,
    shaftMeshes,
    currentClearHex: () => SCENE_TOKENS.lightingPresets[activeTime].clearHex,
    currentFogConfig: () => {
      const p = SCENE_TOKENS.lightingPresets[activeTime];
      return {
        colorHex: p.fogHex,
        near: p.fogNear,
        far: p.fogFar,
        density: p.fogDensity * spec.fog.densityMultiplier,
      };
    },
    currentKeyDir: () => activeKeyDir,
    applyTimePreset,
  };
}
