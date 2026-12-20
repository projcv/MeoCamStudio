import * as THREE from 'three';
import type { WeatherDirective, WeatherType } from '../../schemas/index';
import type { QualityTier } from '../../tokens/tokens';
import { seededRandom } from '../random';

const PARTICLE_BUDGET: Record<QualityTier, number> = {
  low: 80,
  mid: 220,
  high: 450,
};

// Pre-allocated atmosphere tint targets (Zero-GC in per-frame update)
const COLOR_FOG_MIST = new THREE.Color('#c8d4df');
const COLOR_FOG_BG = new THREE.Color('#c2cfd9');
const COLOR_STORM_CLOUD = new THREE.Color('#344154');
const COLOR_LIGHTNING_FOG = new THREE.Color('#dceeff');
const COLOR_LIGHTNING_BG = new THREE.Color('#e6f2ff');
const COLOR_SAND_FOG = new THREE.Color('#c9a46c');
const COLOR_SAND_BG = new THREE.Color('#d2ae78');
const COLOR_EMBER_FOG = new THREE.Color('#42261e');
const COLOR_SUNNY_BG = new THREE.Color('#fff1d2');
const COLOR_BLIZZARD_FOG = new THREE.Color('#d9e6f2');
const COLOR_DRIZZLE_FOG = new THREE.Color('#9fb2c4');

const COLOR_LEAF_PALETTE = [
  new THREE.Color('#d97706'),
  new THREE.Color('#c2410c'),
  new THREE.Color('#eab308'),
  new THREE.Color('#b45309'),
] as const;

const COLOR_PETAL_PALETTE = [
  new THREE.Color('#fbcfe8'),
  new THREE.Color('#f9a8d4'),
  new THREE.Color('#fda4af'),
  new THREE.Color('#ffe4e6'),
] as const;

const COLOR_EMBER_PALETTE = [
  new THREE.Color('#ff5722'),
  new THREE.Color('#ff9800'),
  new THREE.Color('#ffeb3b'),
  new THREE.Color('#57534e'),
] as const;

const COLOR_FIREFLY_PALETTE = [
  new THREE.Color('#bef264'),
  new THREE.Color('#fef08a'),
  new THREE.Color('#a3e635'),
] as const;

const COLOR_SUN_MOTE = new THREE.Color('#fff5c0');
const COLOR_SAND_MOTE = new THREE.Color('#d4aa6a');
const COLOR_SNOW_WHITE = new THREE.Color('#f4f9ff');

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  scale: number;
  spin: number;
  colorIdx: number;
}

/**
 * WeatherController3D — Deterministic, GPU-lightweight 3D procedural weather engine.
 * Supports 15 distinct 3D atmospheric weather states:
 *   clear | cloudy | sunny_rays | drizzle | rain | storm | fog | snow | blizzard |
 *   wind | autumn_leaves | cherry_blossom | fireflies | sandstorm | ash_embers
 * - Single InstancedMesh draw calls with per-instance color variation
 * - Full wind_dir_deg directional vector advection
 * - Storm lightning flashes + synchronized fog & sky atmosphere tinting (zero GC per frame)
 * - Quality-tier particle caps (low: 80, mid: 220, high: 450)
 * - Full reset & dispose with zero memory leaks
 */
export class WeatherController3D {
  public readonly group = new THREE.Group();
  private readonly rainGeo: THREE.CylinderGeometry;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly snowGeo: THREE.OctahedronGeometry;
  private readonly snowMat: THREE.MeshBasicMaterial;
  private readonly leafGeo: THREE.PlaneGeometry;
  private readonly leafMat: THREE.MeshBasicMaterial;
  private readonly glowOrbGeo: THREE.SphereGeometry;
  private readonly glowOrbMat: THREE.MeshBasicMaterial;

  private rainMesh: THREE.InstancedMesh;
  private snowMesh: THREE.InstancedMesh;
  private leafMesh: THREE.InstancedMesh;
  private glowOrbMesh: THREE.InstancedMesh;
  private readonly lightningLight: THREE.DirectionalLight;

  private seeds: ParticleSeed[] = [];
  private maxParticles: number;
  private qualityTier: QualityTier;
  private lastLeafPaletteMode: 'wind' | 'autumn' | 'petal' | 'none' = 'none';
  private lastOrbPaletteMode: 'fireflies' | 'embers' | 'sunny' | 'sand' | 'none' = 'none';
  private activeDirective: WeatherDirective = {
    type: 'clear',
    intensity: 0,
    wind: 0,
    wind_dir_deg: 25,
    duration_sec: 2.0,
    fog: 0,
    cloud: 0,
  };
  private baseFogColor = new THREE.Color('#1c2434');
  private baseFogDensity = 0.028;
  private baseBackgroundColor: THREE.Color | null = null;
  private hasCapturedBase = false;

  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();

  constructor(tier: QualityTier = 'mid') {
    this.qualityTier = tier;
    this.maxParticles = PARTICLE_BUDGET[tier];
    this.group.name = 'weather_controller_3d';

    this.rainGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: '#c9e4ff',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    this.snowGeo = new THREE.OctahedronGeometry(0.036, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });

    this.leafGeo = new THREE.PlaneGeometry(0.115, 0.07);
    this.leafMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    this.glowOrbGeo = new THREE.SphereGeometry(0.032, 6, 5);
    this.glowOrbMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });

    this.rainMesh = this.createInstanced(this.rainGeo, this.rainMat);
    this.snowMesh = this.createInstanced(this.snowGeo, this.snowMat);
    this.leafMesh = this.createInstanced(this.leafGeo, this.leafMat);
    this.glowOrbMesh = this.createInstanced(this.glowOrbGeo, this.glowOrbMat);

    this.lightningLight = new THREE.DirectionalLight('#dbeeff', 0);
    this.lightningLight.position.set(-4, 12, 3);
    this.lightningLight.castShadow = false;

    this.group.add(
      this.rainMesh,
      this.snowMesh,
      this.leafMesh,
      this.glowOrbMesh,
      this.lightningLight
    );
    this.rebuildSeeds();
  }

  private createInstanced(
    geo: THREE.BufferGeometry,
    mat: THREE.Material
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  private rebuildSeeds(): void {
    const rand = seededRandom(`weather_seeds:${this.maxParticles}`);
    this.seeds = [];
    for (let i = 0; i < this.maxParticles; i++) {
      this.seeds.push({
        x: (rand() - 0.5) * 18,
        y: rand() * 10,
        z: (rand() - 0.5) * 16,
        speed: 0.75 + rand() * 0.65,
        phase: rand() * Math.PI * 2,
        scale: 0.7 + rand() * 0.65,
        spin: (rand() - 0.5) * 4.5,
        colorIdx: Math.floor(rand() * 12),
      });
    }
    this.lastLeafPaletteMode = 'none';
    this.lastOrbPaletteMode = 'none';
  }

  private applyLeafColors(mode: 'wind' | 'autumn' | 'petal'): void {
    if (this.lastLeafPaletteMode === mode) return;
    this.lastLeafPaletteMode = mode;
    const palette =
      mode === 'petal'
        ? COLOR_PETAL_PALETTE
        : COLOR_LEAF_PALETTE;
    for (let i = 0; i < this.maxParticles; i++) {
      const idx = this.seeds[i]?.colorIdx ?? i;
      const col = palette[idx % palette.length]!;
      this.leafMesh.setColorAt(i, col);
    }
    if (this.leafMesh.instanceColor) {
      this.leafMesh.instanceColor.needsUpdate = true;
    }
  }

  private applyOrbColors(mode: 'fireflies' | 'embers' | 'sunny' | 'sand'): void {
    if (this.lastOrbPaletteMode === mode) return;
    this.lastOrbPaletteMode = mode;
    for (let i = 0; i < this.maxParticles; i++) {
      const idx = this.seeds[i]?.colorIdx ?? i;
      let col: THREE.Color;
      if (mode === 'fireflies') {
        col = COLOR_FIREFLY_PALETTE[idx % COLOR_FIREFLY_PALETTE.length]!;
      } else if (mode === 'embers') {
        col = COLOR_EMBER_PALETTE[idx % COLOR_EMBER_PALETTE.length]!;
      } else if (mode === 'sand') {
        col = COLOR_SAND_MOTE;
      } else {
        col = COLOR_SUN_MOTE;
      }
      this.glowOrbMesh.setColorAt(i, col);
    }
    if (this.glowOrbMesh.instanceColor) {
      this.glowOrbMesh.instanceColor.needsUpdate = true;
    }
  }

  public setQualityTier(tier: QualityTier): void {
    if (tier === this.qualityTier) return;
    this.qualityTier = tier;
    this.maxParticles = PARTICLE_BUDGET[tier];

    this.group.remove(this.rainMesh, this.snowMesh, this.leafMesh, this.glowOrbMesh);
    this.rainMesh.dispose();
    this.snowMesh.dispose();
    this.leafMesh.dispose();
    this.glowOrbMesh.dispose();

    this.rainMesh = this.createInstanced(this.rainGeo, this.rainMat);
    this.snowMesh = this.createInstanced(this.snowGeo, this.snowMat);
    this.leafMesh = this.createInstanced(this.leafGeo, this.leafMat);
    this.glowOrbMesh = this.createInstanced(this.glowOrbGeo, this.glowOrbMat);
    this.group.add(this.rainMesh, this.snowMesh, this.leafMesh, this.glowOrbMesh);
    this.rebuildSeeds();
  }

  private activeSceneKey: string | null = null;
  private baseFogNear = 12;
  private baseFogFar = 64;
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  private clearInstancedLayer(mesh: THREE.InstancedMesh): void {
    const hadActive = mesh.visible || mesh.count > 0;
    mesh.visible = false;
    mesh.count = 0;
    if (hadActive) {
      const cap = Math.min(this.maxParticles, mesh.instanceMatrix.count);
      for (let i = 0; i < cap; i++) {
        mesh.setMatrixAt(i, this.zeroMatrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public captureBaseSceneAtmosphere(scene: THREE.Scene, sceneKey?: string): void {
    if (sceneKey && this.activeSceneKey === sceneKey && this.hasCapturedBase) {
      return;
    }
    this.activeSceneKey = sceneKey ?? null;
    if (scene.fog instanceof THREE.FogExp2) {
      this.baseFogColor.copy(scene.fog.color);
      this.baseFogDensity = scene.fog.density;
    } else if (scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(scene.fog.color);
      this.baseFogDensity = 0.024;
      this.baseFogNear = scene.fog.near;
      this.baseFogFar = scene.fog.far;
    } else {
      this.baseFogColor.set('#222a38');
      this.baseFogDensity = 0.015;
    }
    if (scene.background instanceof THREE.Color) {
      this.baseBackgroundColor = scene.background.clone();
    } else {
      this.baseBackgroundColor = null;
    }
    this.hasCapturedBase = true;
  }

  public invalidateScene(): void {
    this.activeSceneKey = null;
  }

  public reset(scene?: THREE.Scene): void {
    this.activeDirective = {
      type: 'clear',
      intensity: 0,
      wind: 0,
      wind_dir_deg: 25,
      duration_sec: 2.0,
      fog: 0,
      cloud: 0,
    };
    this.clearInstancedLayer(this.rainMesh);
    this.clearInstancedLayer(this.snowMesh);
    this.clearInstancedLayer(this.leafMesh);
    this.clearInstancedLayer(this.glowOrbMesh);
    this.group.visible = false;
    this.lightningLight.intensity = 0;
    if (scene && this.hasCapturedBase) {
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(this.baseFogColor);
        scene.fog.density = this.baseFogDensity;
      } else if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(this.baseFogColor);
        scene.fog.near = this.baseFogNear;
        scene.fog.far = this.baseFogFar;
      }
      if (this.baseBackgroundColor && scene.background instanceof THREE.Color) {
        scene.background.copy(this.baseBackgroundColor);
      }
    }
  }

  public getActiveDirective(): WeatherDirective {
    return { ...this.activeDirective };
  }

  public getLayerStates(): {
    rain: { visible: boolean; count: number };
    snow: { visible: boolean; count: number };
    leaves: { visible: boolean; count: number };
    orbs: { visible: boolean; count: number };
  } {
    return {
      rain: { visible: this.rainMesh.visible, count: this.rainMesh.count },
      snow: { visible: this.snowMesh.visible, count: this.snowMesh.count },
      leaves: { visible: this.leafMesh.visible, count: this.leafMesh.count },
      orbs: { visible: this.glowOrbMesh.visible, count: this.glowOrbMesh.count },
    };
  }

  public getActiveParticleCount(): number {
    let total = 0;
    if (this.rainMesh.visible) total += this.rainMesh.count;
    if (this.snowMesh.visible) total += this.snowMesh.count;
    if (this.leafMesh.visible) total += this.leafMesh.count;
    if (this.glowOrbMesh.visible) total += this.glowOrbMesh.count;
    return total;
  }

  public getLightningIntensity(): number {
    return this.lightningLight.intensity;
  }

  /**
   * Evaluates deterministic 3D weather particles, lightning, and fog/cloud tint at a given time.
   */
  public update(params: {
    scene: THREE.Scene;
    weather?: WeatherDirective | null;
    timeSec: number;
    anchorWorld?: readonly [number, number, number];
  }): void {
    const dir: WeatherDirective = params.weather ?? {
      type: 'clear',
      intensity: 0,
      wind: 0,
      wind_dir_deg: 25,
      duration_sec: 2.0,
      fog: 0,
      cloud: 0,
    };
    this.activeDirective = dir;

    const weatherType: WeatherType = dir.type;
    const isRainFamily = weatherType === 'rain' || weatherType === 'storm' || weatherType === 'drizzle';
    const isSnowFamily = weatherType === 'snow' || weatherType === 'blizzard';
    const isLeafFamily =
      weatherType === 'wind' ||
      weatherType === 'autumn_leaves' ||
      weatherType === 'cherry_blossom';
    const isOrbFamily =
      weatherType === 'fireflies' ||
      weatherType === 'ash_embers' ||
      weatherType === 'sunny_rays' ||
      weatherType === 'sandstorm';

    const defaultIntensity =
      weatherType === 'clear'
        ? 0
        : weatherType === 'storm' || weatherType === 'blizzard' || weatherType === 'sandstorm'
          ? 0.9
          : weatherType === 'drizzle'
            ? 0.42
            : 0.65;

    const intensity = THREE.MathUtils.clamp(
      (isRainFamily ? dir.rain_density : undefined) ??
        (isSnowFamily ? dir.snow_intensity : undefined) ??
        dir.intensity ??
        defaultIntensity,
      0,
      1
    );

    const defaultWind =
      weatherType === 'wind' || weatherType === 'blizzard' || weatherType === 'sandstorm'
        ? 0.85
        : weatherType === 'storm'
          ? 0.78
          : weatherType === 'autumn_leaves' || weatherType === 'cherry_blossom'
            ? 0.34
            : weatherType === 'fireflies' || weatherType === 'sunny_rays'
              ? 0.08
              : 0.18;

    const wind = THREE.MathUtils.clamp(dir.wind ?? defaultWind, 0, 1);
    const windRad = THREE.MathUtils.degToRad(dir.wind_dir_deg ?? 25);
    const windDirX = Math.cos(windRad);
    const windDirZ = Math.sin(windRad);

    const fogBoost = THREE.MathUtils.clamp(
      dir.fog_density ??
        dir.fog ??
        (weatherType === 'fog'
          ? 0.78
          : weatherType === 'sandstorm'
            ? 0.68
            : weatherType === 'blizzard'
              ? 0.56
              : weatherType === 'storm'
                ? 0.45
                : weatherType === 'ash_embers'
                  ? 0.36
                  : weatherType === 'rain'
                    ? 0.25
                    : weatherType === 'drizzle'
                      ? 0.2
                      : 0),
      0,
      1
    );
    const cloudBoost = THREE.MathUtils.clamp(
      dir.cloud ??
        (weatherType === 'cloudy'
          ? 0.7
          : weatherType === 'storm'
            ? 0.85
            : weatherType === 'blizzard'
              ? 0.62
              : weatherType === 'rain'
                ? 0.5
                : weatherType === 'drizzle'
                  ? 0.34
                  : weatherType === 'ash_embers'
                    ? 0.42
                    : 0),
      0,
      1
    );

    const ax = params.anchorWorld?.[0] ?? 0;
    const az = params.anchorWorld?.[2] ?? 0;
    const t = params.timeSec;

    // Strict clear / zero-intensity fast path: zero all counts, clear transforms, hide group, zero buffer churn!
    if (weatherType === 'clear' || (intensity <= 0.001 && fogBoost <= 0.001 && cloudBoost <= 0.001 && wind <= 0.48)) {
      this.clearInstancedLayer(this.rainMesh);
      this.clearInstancedLayer(this.snowMesh);
      this.clearInstancedLayer(this.leafMesh);
      this.clearInstancedLayer(this.glowOrbMesh);
      this.group.visible = false;
      this.lightningLight.intensity = 0;
      return;
    }

    const showRain = isRainFamily && intensity > 0.001;
    const showSnow = isSnowFamily && intensity > 0.001;
    const showLeaves =
      (isLeafFamily || (wind > 0.48 && !isSnowFamily && !isOrbFamily)) &&
      (intensity > 0.001 || wind > 0.48);
    const showOrbs = isOrbFamily && intensity > 0.001;

    this.group.visible = showRain || showSnow || showLeaves || showOrbs || weatherType === 'storm';

    if (!showRain) this.clearInstancedLayer(this.rainMesh);
    else this.rainMesh.visible = true;

    if (!showSnow) this.clearInstancedLayer(this.snowMesh);
    else this.snowMesh.visible = true;

    if (!showLeaves) this.clearInstancedLayer(this.leafMesh);
    else this.leafMesh.visible = true;

    if (!showOrbs) this.clearInstancedLayer(this.glowOrbMesh);
    else this.glowOrbMesh.visible = true;

    if (showRain) {
      const isDrizzle = weatherType === 'drizzle';
      const count = Math.max(
        12,
        Math.round(this.maxParticles * intensity * (isDrizzle ? 0.62 : 1.0))
      );
      this.rainMesh.count = count;
      this.rainMat.opacity = isDrizzle ? 0.26 + intensity * 0.25 : 0.38 + intensity * 0.42;
      const windTiltZ = -wind * windDirX * (isDrizzle ? 0.24 : 0.44);
      const windTiltX = wind * windDirZ * (isDrizzle ? 0.18 : 0.32);
      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        const fallSpeed = (isDrizzle ? 5.6 + intensity * 3.5 : 9.5 + intensity * 7.8) * s.speed;
        const y = (((s.y - t * fallSpeed) % 10) + 10) % 10;
        const x = ax + ((((s.x + t * wind * windDirX * 5.2 * s.speed) % 18) + 27) % 18 - 9);
        const z =
          az +
          ((((s.z + t * wind * windDirZ * 4.0 * s.speed + Math.sin(t + s.phase) * 0.16) % 16) +
            24) %
            16 -
            8);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(windTiltX, 0, windTiltZ);
        this.dummy.scale.set(
          isDrizzle ? 0.72 : 1,
          isDrizzle ? 0.55 + intensity * 0.35 : 0.85 + intensity * 0.72,
          isDrizzle ? 0.72 : 1
        );
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    if (showSnow) {
      const isBlizzard = weatherType === 'blizzard';
      const count = Math.max(
        16,
        Math.round(this.maxParticles * intensity * (isBlizzard ? 1.0 : 0.85))
      );
      this.snowMesh.count = count;
      this.snowMat.color.copy(COLOR_SNOW_WHITE);
      this.snowMat.opacity = isBlizzard ? 0.72 + intensity * 0.24 : 0.55 + intensity * 0.35;
      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        const fallSpeed = (isBlizzard ? 2.6 + intensity * 2.4 : 1.05 + intensity * 1.35) * s.speed;
        const y = (((s.y - t * fallSpeed) % 10) + 10) % 10;
        const drift = Math.sin(t * (isBlizzard ? 3.4 : 1.8) + s.phase) * (isBlizzard ? 0.85 : 0.55);
        const windSpeed = isBlizzard ? 6.8 : 2.2;
        const x = ax + ((((s.x + drift + t * wind * windDirX * windSpeed) % 18) + 27) % 18 - 9);
        const z =
          az +
          ((((s.z + Math.cos(t * 1.4 + s.phase) * 0.4 + t * wind * windDirZ * windSpeed) % 16) +
            24) %
            16 -
            8);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(t * s.spin, t * s.spin * 0.7, 0);
        this.dummy.scale.setScalar(s.scale * (isBlizzard ? 0.95 + intensity * 0.5 : 0.85 + intensity * 0.4));
        this.dummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }

    if (showLeaves) {
      const leafMode =
        weatherType === 'cherry_blossom'
          ? 'petal'
          : weatherType === 'autumn_leaves'
            ? 'autumn'
            : 'wind';
      this.applyLeafColors(leafMode);
      const isPetal = leafMode === 'petal';
      const isAutumn = leafMode === 'autumn';
      const leafWeight = Math.max(wind, intensity * 0.85);
      const budgetFrac = isPetal || isAutumn ? 0.68 : 0.46;
      const count = Math.max(12, Math.round(this.maxParticles * budgetFrac * leafWeight));
      this.leafMesh.count = count;
      this.leafMat.opacity = isPetal ? 0.92 : 0.88;

      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        if (isPetal || isAutumn) {
          // Graceful downward fluttering swirl
          const fall = (isPetal ? 0.85 : 1.15) * s.speed;
          const y = (((s.y - t * fall) % 9.5) + 9.5) % 9.5 + 0.15;
          const swirlX = Math.sin(t * 1.9 + s.phase) * 0.9;
          const swirlZ = Math.cos(t * 1.5 + s.phase) * 0.75;
          const x = ax + ((((s.x + swirlX + t * wind * windDirX * 2.8) % 18) + 27) % 18 - 9);
          const z = az + ((((s.z + swirlZ + t * wind * windDirZ * 2.4) % 16) + 24) % 16 - 8);
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(
            t * s.spin * 0.7,
            t * s.spin * 1.1,
            Math.sin(t * 2.6 + s.phase) * 0.8
          );
          const sc = s.scale * (isPetal ? 0.78 : 1.15);
          this.dummy.scale.set(sc, sc * (isPetal ? 1.15 : 0.88), sc);
        } else {
          // Fast horizontal wind-blown gusts
          const horiz = (3.4 + wind * 6.8) * s.speed;
          const x = ax + ((((s.x + t * horiz * windDirX) % 18) + 27) % 18 - 9);
          const y = 0.4 + Math.abs(Math.sin(t * 1.6 + s.phase)) * 4.2 + (s.y % 2.4);
          const z =
            az +
            ((((s.z + t * horiz * windDirZ + Math.sin(t * 2.1 + s.phase) * 0.9) % 16) + 24) %
              16 -
              8);
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(t * s.spin, t * s.spin * 1.3, Math.sin(t * 3 + s.phase));
          this.dummy.scale.setScalar(s.scale);
        }
        this.dummy.updateMatrix();
        this.leafMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    if (showOrbs) {
      const orbMode =
        weatherType === 'fireflies'
          ? 'fireflies'
          : weatherType === 'ash_embers'
            ? 'embers'
            : weatherType === 'sandstorm'
              ? 'sand'
              : 'sunny';
      this.applyOrbColors(orbMode);

      const budgetFrac =
        orbMode === 'sand' ? 0.95 : orbMode === 'embers' ? 0.72 : orbMode === 'fireflies' ? 0.42 : 0.48;
      const count = Math.max(12, Math.round(this.maxParticles * budgetFrac * intensity));
      this.glowOrbMesh.count = count;
      this.glowOrbMat.opacity =
        orbMode === 'sunny' ? 0.48 : orbMode === 'sand' ? 0.56 : 0.92;

      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        if (orbMode === 'fireflies') {
          // Gentle bobbing & blinking near ground/bushes (0.3m .. 3.4m)
          const x = ax + s.x * 0.65 + Math.sin(t * 0.85 * s.speed + s.phase) * 0.85;
          const y = 0.35 + (s.y % 3.1) + Math.sin(t * 1.4 + s.phase * 1.7) * 0.28;
          const z = az + s.z * 0.65 + Math.cos(t * 0.75 * s.speed + s.phase) * 0.85;
          const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.1 * s.speed + s.phase), 2);
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.setScalar(s.scale * 1.25 * blink);
        } else if (orbMode === 'embers') {
          // Rising hot ash & glowing embers from battlefield / volcano floor
          const riseSpeed = (1.2 + intensity * 1.8) * s.speed;
          const y = (((s.y + t * riseSpeed) % 8.5) + 8.5) % 8.5;
          const x =
            ax +
            ((((s.x + t * wind * windDirX * 3.2 + Math.sin(t * 2.2 + s.phase) * 0.65) % 18) +
              27) %
              18 -
              9);
          const z =
            az +
            ((((s.z + t * wind * windDirZ * 2.6 + Math.cos(t * 1.8 + s.phase) * 0.55) % 16) +
              24) %
              16 -
              8);
          const flicker = 0.55 + 0.45 * Math.sin(t * 7.5 + s.phase);
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(t * s.spin, t * s.spin * 0.8, 0);
          this.dummy.scale.set(
            s.scale * 0.9 * flicker,
            s.scale * 1.35 * flicker,
            s.scale * 0.7 * flicker
          );
        } else if (orbMode === 'sand') {
          // Fast horizontal grit & sand sheets blowing across the ground
          const gust = (6.8 + wind * 8.5) * s.speed;
          const x = ax + ((((s.x + t * gust * windDirX) % 18) + 27) % 18 - 9);
          const y = 0.12 + (s.y % 4.6) + Math.sin(t * 3.4 + s.phase) * 0.35;
          const z = az + ((((s.z + t * gust * windDirZ) % 16) + 24) % 16 - 8);
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(0, -windRad, 0);
          this.dummy.scale.set(s.scale * 3.2, s.scale * 0.55, s.scale * 0.7);
        } else {
          // Warm golden sunbeams dust motes drifting lazily
          const x = ax + s.x * 0.75 + Math.sin(t * 0.45 + s.phase) * 0.45;
          const y = 0.5 + ((s.y + t * 0.18 * s.speed) % 5.5);
          const z = az + s.z * 0.75 + Math.cos(t * 0.38 + s.phase) * 0.45;
          const shimmer = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + s.phase));
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.setScalar(s.scale * 0.95 * shimmer);
        }
        this.dummy.updateMatrix();
        this.glowOrbMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.glowOrbMesh.instanceMatrix.needsUpdate = true;
    }

    // Deterministic storm lightning flashes
    if (weatherType === 'storm' && intensity > 0.25) {
      const cycle = (t * 0.42) % 1.0;
      const flash =
        (cycle > 0.78 && cycle < 0.82) || (cycle > 0.84 && cycle < 0.87)
          ? Math.sin(((cycle - 0.78) / 0.09) * Math.PI) * (2.6 * intensity)
          : 0;
      this.lightningLight.intensity = Math.max(0, flash);
    } else {
      this.lightningLight.intensity = 0;
    }

    // Atmospheric fog & sky tinting without mutating base state destructively (Zero-GC!)
    if (this.hasCapturedBase) {
      const targetDensity =
        this.baseFogDensity +
        fogBoost * 0.085 +
        (weatherType === 'rain' ? intensity * 0.018 : 0) +
        (weatherType === 'drizzle' ? intensity * 0.012 : 0);

      if (params.scene.fog instanceof THREE.FogExp2 || params.scene.fog instanceof THREE.Fog) {
        this.tempColor.copy(this.baseFogColor);
        if (weatherType === 'fog') {
          this.tempColor.lerp(COLOR_FOG_MIST, fogBoost * 0.65);
        } else if (weatherType === 'sandstorm') {
          this.tempColor.lerp(COLOR_SAND_FOG, fogBoost * 0.72);
        } else if (weatherType === 'blizzard') {
          this.tempColor.lerp(COLOR_BLIZZARD_FOG, fogBoost * 0.68);
        } else if (weatherType === 'ash_embers') {
          this.tempColor.lerp(COLOR_EMBER_FOG, fogBoost * 0.6);
        } else if (weatherType === 'drizzle') {
          this.tempColor.lerp(COLOR_DRIZZLE_FOG, fogBoost * 0.45);
        } else if (weatherType === 'storm' || cloudBoost > 0.1) {
          this.tempColor.lerp(COLOR_STORM_CLOUD, cloudBoost * 0.55);
        }
        if (this.lightningLight.intensity > 0.4) {
          this.tempColor.lerp(
            COLOR_LIGHTNING_FOG,
            Math.min(0.65, this.lightningLight.intensity * 0.25)
          );
        }
        params.scene.fog.color.copy(this.tempColor);
        if (params.scene.fog instanceof THREE.FogExp2) {
          params.scene.fog.density = targetDensity;
        } else {
          // Smoothly pull linear fog closer for V3 scenes without replacing the Fog object
          const shrink = THREE.MathUtils.clamp(1 - fogBoost * 0.52, 0.36, 1);
          params.scene.fog.near = this.baseFogNear * shrink;
          params.scene.fog.far = Math.max(this.baseFogNear * shrink + 6, this.baseFogFar * shrink);
        }
      } else if (fogBoost > 0.05) {
        params.scene.fog = new THREE.FogExp2('#bac6d4', targetDensity);
      }

      if (this.baseBackgroundColor && params.scene.background instanceof THREE.Color) {
        this.tempColor.copy(this.baseBackgroundColor);
        if (cloudBoost > 0.05) {
          this.tempColor.multiplyScalar(1 - cloudBoost * 0.34);
        }
        if (weatherType === 'fog') {
          this.tempColor.lerp(COLOR_FOG_BG, fogBoost * 0.55);
        } else if (weatherType === 'sandstorm') {
          this.tempColor.lerp(COLOR_SAND_BG, fogBoost * 0.62);
        } else if (weatherType === 'blizzard') {
          this.tempColor.lerp(COLOR_BLIZZARD_FOG, fogBoost * 0.58);
        } else if (weatherType === 'ash_embers') {
          this.tempColor.lerp(COLOR_EMBER_FOG, fogBoost * 0.45);
        } else if (weatherType === 'sunny_rays') {
          this.tempColor.lerp(COLOR_SUNNY_BG, intensity * 0.28);
        }
        if (this.lightningLight.intensity > 0.4) {
          this.tempColor.lerp(
            COLOR_LIGHTNING_BG,
            Math.min(0.6, this.lightningLight.intensity * 0.2)
          );
        }
        params.scene.background.copy(this.tempColor);
      }
    }
  }

  public dispose(): void {
    this.rainMesh.dispose();
    this.snowMesh.dispose();
    this.leafMesh.dispose();
    this.glowOrbMesh.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.leafGeo.dispose();
    this.leafMat.dispose();
    this.glowOrbGeo.dispose();
    this.glowOrbMat.dispose();
  }
}
