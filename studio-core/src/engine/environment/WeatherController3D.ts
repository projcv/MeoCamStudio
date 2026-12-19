import * as THREE from 'three';
import type { WeatherDirective, WeatherType } from '../../schemas/index';
import type { QualityTier } from '../../tokens/tokens';
import { seededRandom } from '../random';

const PARTICLE_BUDGET: Record<QualityTier, number> = {
  low: 80,
  mid: 220,
  high: 450,
};

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  scale: number;
  spin: number;
}

/**
 * WeatherController3D — Deterministic, GPU-lightweight 3D procedural weather engine.
 * - Single InstancedMesh draw call for rain streaks, snow flakes, and wind-blown leaves
 * - Storm lightning flashes + synchronized fog & cloud atmosphere darkening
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

  private rainMesh: THREE.InstancedMesh;
  private snowMesh: THREE.InstancedMesh;
  private leafMesh: THREE.InstancedMesh;
  private readonly lightningLight: THREE.DirectionalLight;

  private seeds: ParticleSeed[] = [];
  private maxParticles: number;
  private qualityTier: QualityTier;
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
      color: '#f4f9ff',
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });

    this.leafGeo = new THREE.PlaneGeometry(0.11, 0.065);
    this.leafMat = new THREE.MeshBasicMaterial({
      color: '#c4833b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });

    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.maxParticles);
    this.snowMesh = new THREE.InstancedMesh(this.snowGeo, this.snowMat, this.maxParticles);
    this.leafMesh = new THREE.InstancedMesh(this.leafGeo, this.leafMat, this.maxParticles);
    this.rainMesh.frustumCulled = false;
    this.snowMesh.frustumCulled = false;
    this.leafMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.snowMesh.visible = false;
    this.leafMesh.visible = false;

    this.lightningLight = new THREE.DirectionalLight('#dbeeff', 0);
    this.lightningLight.position.set(-4, 12, 3);
    this.lightningLight.castShadow = false;

    this.group.add(this.rainMesh, this.snowMesh, this.leafMesh, this.lightningLight);
    this.rebuildSeeds();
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
      });
    }
  }

  public setQualityTier(tier: QualityTier): void {
    if (tier === this.qualityTier) return;
    this.qualityTier = tier;
    const nextMax = PARTICLE_BUDGET[tier];
    this.maxParticles = nextMax;

    this.group.remove(this.rainMesh, this.snowMesh, this.leafMesh);
    this.rainMesh.dispose();
    this.snowMesh.dispose();
    this.leafMesh.dispose();

    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.maxParticles);
    this.snowMesh = new THREE.InstancedMesh(this.snowGeo, this.snowMat, this.maxParticles);
    this.leafMesh = new THREE.InstancedMesh(this.leafGeo, this.leafMat, this.maxParticles);
    this.rainMesh.frustumCulled = false;
    this.snowMesh.frustumCulled = false;
    this.leafMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.snowMesh.visible = false;
    this.leafMesh.visible = false;
    this.group.add(this.rainMesh, this.snowMesh, this.leafMesh);
    this.rebuildSeeds();
  }

  public captureBaseSceneAtmosphere(scene: THREE.Scene): void {
    if (scene.fog instanceof THREE.FogExp2) {
      this.baseFogColor.copy(scene.fog.color);
      this.baseFogDensity = scene.fog.density;
    } else if (scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(scene.fog.color);
      this.baseFogDensity = 0.024;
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
    this.rainMesh.visible = false;
    this.snowMesh.visible = false;
    this.leafMesh.visible = false;
    this.lightningLight.intensity = 0;
    if (scene && this.hasCapturedBase) {
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(this.baseFogColor);
        scene.fog.density = this.baseFogDensity;
      }
      if (this.baseBackgroundColor && scene.background instanceof THREE.Color) {
        scene.background.copy(this.baseBackgroundColor);
      }
    }
  }

  public getActiveDirective(): WeatherDirective {
    return { ...this.activeDirective };
  }

  public getActiveParticleCount(): number {
    const t = this.activeDirective.type;
    if (t === 'rain' || t === 'storm') return this.rainMesh.visible ? this.rainMesh.count : 0;
    if (t === 'snow') return this.snowMesh.visible ? this.snowMesh.count : 0;
    if (t === 'wind') return this.leafMesh.visible ? this.leafMesh.count : 0;
    return 0;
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
    const intensity = THREE.MathUtils.clamp(
      (weatherType === 'rain' || weatherType === 'storm' ? dir.rain_density : undefined) ??
        (weatherType === 'snow' ? dir.snow_intensity : undefined) ??
        dir.intensity ??
        (weatherType === 'clear' ? 0 : weatherType === 'storm' ? 0.9 : 0.65),
      0,
      1
    );
    const wind = THREE.MathUtils.clamp(
      dir.wind ?? (weatherType === 'wind' ? 0.8 : weatherType === 'storm' ? 0.75 : 0.18),
      0,
      1
    );
    const fogBoost = THREE.MathUtils.clamp(
      dir.fog_density ?? dir.fog ?? (weatherType === 'fog' ? 0.75 : weatherType === 'storm' ? 0.45 : weatherType === 'rain' ? 0.25 : 0),
      0,
      1
    );
    const cloudBoost = THREE.MathUtils.clamp(
      dir.cloud ?? (weatherType === 'cloudy' ? 0.7 : weatherType === 'storm' ? 0.85 : weatherType === 'rain' ? 0.5 : 0),
      0,
      1
    );

    const ax = params.anchorWorld?.[0] ?? 0;
    const az = params.anchorWorld?.[2] ?? 0;
    const t = params.timeSec;

    const showRain = (weatherType === 'rain' || weatherType === 'storm') && intensity > 0.01;
    const showSnow = weatherType === 'snow' && intensity > 0.01;
    const showLeaves = (weatherType === 'wind' || (wind > 0.45 && weatherType !== 'snow')) && (intensity > 0.01 || wind > 0.45);

    this.rainMesh.visible = showRain;
    this.snowMesh.visible = showSnow;
    this.leafMesh.visible = showLeaves;

    if (showRain) {
      const count = Math.max(12, Math.round(this.maxParticles * intensity));
      this.rainMesh.count = count;
      this.rainMat.opacity = 0.35 + intensity * 0.42;
      const windTiltZ = -wind * 0.42;
      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        const fallSpeed = (9.5 + intensity * 7.5) * s.speed;
        const y = ((s.y - t * fallSpeed) % 10 + 10) % 10;
        const x = ax + (((s.x + t * wind * 5.2 * s.speed) % 18 + 27) % 18 - 9);
        const z = az + (((s.z + Math.sin(t + s.phase) * 0.2) % 16 + 24) % 16 - 8);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, 0, windTiltZ);
        this.dummy.scale.set(1, 0.8 + intensity * 0.7, 1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    if (showSnow) {
      const count = Math.max(12, Math.round(this.maxParticles * intensity));
      this.snowMesh.count = count;
      this.snowMat.opacity = 0.55 + intensity * 0.35;
      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        const fallSpeed = (1.1 + intensity * 1.4) * s.speed;
        const y = ((s.y - t * fallSpeed) % 10 + 10) % 10;
        const drift = Math.sin(t * 1.8 + s.phase) * 0.55;
        const x = ax + (((s.x + drift + t * wind * 2.2) % 18 + 27) % 18 - 9);
        const z = az + (((s.z + Math.cos(t * 1.4 + s.phase) * 0.4) % 16 + 24) % 16 - 8);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(t * s.spin, t * s.spin * 0.7, 0);
        this.dummy.scale.setScalar(s.scale * (0.85 + intensity * 0.45));
        this.dummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }

    if (showLeaves) {
      const leafWeight = Math.max(wind, intensity * 0.8);
      const count = Math.max(10, Math.round(this.maxParticles * 0.45 * leafWeight));
      this.leafMesh.count = count;
      for (let i = 0; i < count; i++) {
        const s = this.seeds[i]!;
        const x = ax + (((s.x + t * (3.2 + wind * 6.5) * s.speed) % 18 + 27) % 18 - 9);
        const y = 0.4 + Math.abs(Math.sin(t * 1.6 + s.phase)) * 4.2 + (s.y % 2.4);
        const z = az + (((s.z + Math.sin(t * 2.1 + s.phase) * 0.9) % 16 + 24) % 16 - 8);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(t * s.spin, t * s.spin * 1.3, Math.sin(t * 3 + s.phase));
        this.dummy.scale.setScalar(s.scale);
        this.dummy.updateMatrix();
        this.leafMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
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

    // Atmospheric fog & cloud darkening without mutating base state destructively
    if (this.hasCapturedBase) {
      const targetDensity =
        this.baseFogDensity + fogBoost * 0.085 + (weatherType === 'rain' ? intensity * 0.018 : 0);
      if (params.scene.fog instanceof THREE.FogExp2) {
        params.scene.fog.density = targetDensity;
        this.tempColor.copy(this.baseFogColor);
        if (weatherType === 'fog') {
          this.tempColor.lerp(new THREE.Color('#c8d4df'), fogBoost * 0.65);
        } else if (weatherType === 'storm' || cloudBoost > 0.1) {
          this.tempColor.lerp(new THREE.Color('#344154'), cloudBoost * 0.55);
        }
        if (this.lightningLight.intensity > 0.4) {
          this.tempColor.lerp(new THREE.Color('#dceeff'), Math.min(0.65, this.lightningLight.intensity * 0.25));
        }
        params.scene.fog.color.copy(this.tempColor);
      } else if (fogBoost > 0.05) {
        params.scene.fog = new THREE.FogExp2('#bac6d4', targetDensity);
      }

      if (this.baseBackgroundColor && params.scene.background instanceof THREE.Color) {
        this.tempColor.copy(this.baseBackgroundColor);
        if (cloudBoost > 0.05) {
          this.tempColor.multiplyScalar(1 - cloudBoost * 0.34);
        }
        if (weatherType === 'fog') {
          this.tempColor.lerp(new THREE.Color('#c2cfd9'), fogBoost * 0.55);
        }
        if (this.lightningLight.intensity > 0.4) {
          this.tempColor.lerp(new THREE.Color('#e6f2ff'), Math.min(0.6, this.lightningLight.intensity * 0.2));
        }
        params.scene.background.copy(this.tempColor);
      }
    }
  }

  public dispose(): void {
    this.rainMesh.dispose();
    this.snowMesh.dispose();
    this.leafMesh.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.leafGeo.dispose();
    this.leafMat.dispose();
  }
}
