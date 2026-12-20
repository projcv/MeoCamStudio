import * as THREE from 'three';
import { resolveLightingPreset } from '../../registry/enums';
import type { LightingDirective, LightingPreset } from '../../schemas/index';

export interface LightingPresetProfile {
  readonly id: LightingPreset;
  readonly keyColor: string;
  readonly keyIntensity: number;
  readonly keyPos: readonly [number, number, number];
  readonly hemiSkyColor: string;
  readonly hemiGroundColor: string;
  readonly hemiIntensity: number;
  readonly rimColor: string;
  readonly rimIntensity: number;
  readonly skyColor: string;
  readonly fogColor: string;
  readonly fogDensity: number;
  readonly defaultTempK: number;
}

export interface FaceFillProfile {
  readonly darkMode: boolean;
  readonly fillLightColor: string;
  readonly fillLightIntensity: number;
  readonly fillLightDistance: number;
  readonly emissiveTintHex: string;
  readonly emissiveIntensity: number;
}

/** Lighting presets / times-of-day that require automatic Global Face Fill protection */
export const DARK_LIGHTING_PRESETS = new Set<string>([
  'night',
  'dusk',
  'moonlight',
  'cinematic',
  'dramatic',
  'cold_indoor',
  'cool_indoor',
  'storm_dark',
  'neon',
  'stage',
]);

/**
 * Computes calibrated soft frontal face fill + warm skin luminance floor for any lighting preset or timeOfDay.
 * Prevents character faces from turning muddy gray or bruised purple in dark/cool presets.
 */
export function computeFaceFillProfile(presetOrTime?: string | null): FaceFillProfile {
  const raw = (presetOrTime ?? 'daylight').toLowerCase().trim();
  const key = raw === 'cool_indoor' ? 'cold_indoor' : raw;

  if (key === 'night' || key === 'storm_dark') {
    return {
      darkMode: true,
      fillLightColor: '#ffecd6',
      fillLightIntensity: 0.72,
      fillLightDistance: 2.8,
      emissiveTintHex: '#fff0dc',
      emissiveIntensity: 0.24,
    };
  }
  if (key === 'moonlight' || key === 'dusk') {
    return {
      darkMode: true,
      fillLightColor: '#fff1e0',
      fillLightIntensity: 0.58,
      fillLightDistance: 2.6,
      emissiveTintHex: '#ffeedb',
      emissiveIntensity: 0.20,
    };
  }
  if (key === 'dramatic' || key === 'cinematic' || key === 'neon' || key === 'stage') {
    return {
      darkMode: true,
      fillLightColor: '#ffefdc',
      fillLightIntensity: 0.54,
      fillLightDistance: 2.5,
      emissiveTintHex: '#fff1e2',
      emissiveIntensity: 0.19,
    };
  }
  if (key === 'cold_indoor') {
    return {
      darkMode: true,
      fillLightColor: '#fff3e4',
      fillLightIntensity: 0.44,
      fillLightDistance: 2.4,
      emissiveTintHex: '#fff2e4',
      emissiveIntensity: 0.17,
    };
  }
  // Daylight / sunrise / sunset / warm_indoor: gentle warm baseline protection
  return {
    darkMode: false,
    fillLightColor: '#fff6eb',
    fillLightIntensity: 0.16,
    fillLightDistance: 2.2,
    emissiveTintHex: '#fff3e6',
    emissiveIntensity: 0.08,
  };
}

export const LIGHTING_PRESETS: Record<LightingPreset, LightingPresetProfile> = {
  daylight: {
    id: 'daylight',
    keyColor: '#fff7e8',
    keyIntensity: 1.55,
    keyPos: [6.0, 9.5, 5.5],
    hemiSkyColor: '#bcd9ff',
    hemiGroundColor: '#7a6852',
    hemiIntensity: 0.78,
    rimColor: '#e4f0ff',
    rimIntensity: 0.42,
    skyColor: '#8ebae6',
    fogColor: '#bfd4e8',
    fogDensity: 0.018,
    defaultTempK: 5600,
  },
  sunset: {
    id: 'sunset',
    keyColor: '#ff9654',
    keyIntensity: 1.48,
    keyPos: [-7.5, 3.6, 5.0],
    hemiSkyColor: '#d97a6c',
    hemiGroundColor: '#4d3328',
    hemiIntensity: 0.62,
    rimColor: '#ffc480',
    rimIntensity: 0.68,
    skyColor: '#c96f55',
    fogColor: '#b36652',
    fogDensity: 0.026,
    defaultTempK: 3200,
  },
  sunrise: {
    id: 'sunrise',
    keyColor: '#ffb87a',
    keyIntensity: 1.38,
    keyPos: [7.8, 3.4, 4.6],
    hemiSkyColor: '#e8b0a4',
    hemiGroundColor: '#5c4b3b',
    hemiIntensity: 0.68,
    rimColor: '#ffe0b8',
    rimIntensity: 0.52,
    skyColor: '#d89c8a',
    fogColor: '#cfa593',
    fogDensity: 0.024,
    defaultTempK: 3600,
  },
  night: {
    id: 'night',
    keyColor: '#6f92cc',
    keyIntensity: 0.62,
    keyPos: [-4.5, 8.0, 4.0],
    hemiSkyColor: '#25375c',
    hemiGroundColor: '#12151f',
    hemiIntensity: 0.42,
    rimColor: '#89b4ff',
    rimIntensity: 0.55,
    skyColor: '#121c30',
    fogColor: '#162238',
    fogDensity: 0.036,
    defaultTempK: 7600,
  },
  moonlight: {
    id: 'moonlight',
    keyColor: '#9fc4ff',
    keyIntensity: 0.85,
    keyPos: [-5.2, 9.2, 3.8],
    hemiSkyColor: '#365080',
    hemiGroundColor: '#171d29',
    hemiIntensity: 0.46,
    rimColor: '#c2dcff',
    rimIntensity: 0.72,
    skyColor: '#182640',
    fogColor: '#1e2f4d',
    fogDensity: 0.032,
    defaultTempK: 8200,
  },
  warm_indoor: {
    id: 'warm_indoor',
    keyColor: '#ffd49c',
    keyIntensity: 1.32,
    keyPos: [3.2, 6.2, 4.0],
    hemiSkyColor: '#f5cfa0',
    hemiGroundColor: '#5c4330',
    hemiIntensity: 0.64,
    rimColor: '#ffe4b8',
    rimIntensity: 0.40,
    skyColor: '#4f3b2c',
    fogColor: '#5c4534',
    fogDensity: 0.024,
    defaultTempK: 3400,
  },
  cold_indoor: {
    id: 'cold_indoor',
    keyColor: '#d4e8ff',
    keyIntensity: 1.25,
    keyPos: [2.5, 6.8, 4.2],
    hemiSkyColor: '#9cbde0',
    hemiGroundColor: '#3a4654',
    hemiIntensity: 0.62,
    rimColor: '#b8dcff',
    rimIntensity: 0.44,
    skyColor: '#344457',
    fogColor: '#3e5066',
    fogDensity: 0.024,
    defaultTempK: 6800,
  },
  // Explicit alias mapped to `cold_indoor` (SSOT: LIGHTING_PRESET_ALIASES.cool_indoor -> cold_indoor)
  cool_indoor: {
    id: 'cold_indoor',
    keyColor: '#d4e8ff',
    keyIntensity: 1.25,
    keyPos: [2.5, 6.8, 4.2],
    hemiSkyColor: '#9cbde0',
    hemiGroundColor: '#3a4654',
    hemiIntensity: 0.62,
    rimColor: '#b8dcff',
    rimIntensity: 0.44,
    skyColor: '#344457',
    fogColor: '#3e5066',
    fogDensity: 0.024,
    defaultTempK: 6800,
  },
  dramatic: {
    id: 'dramatic',
    keyColor: '#ffcf9e',
    keyIntensity: 1.85,
    keyPos: [6.8, 5.2, 2.2],
    hemiSkyColor: '#2c334a',
    hemiGroundColor: '#141118',
    hemiIntensity: 0.28,
    rimColor: '#8eb8ff',
    rimIntensity: 0.92,
    skyColor: '#181c29',
    fogColor: '#1e2230',
    fogDensity: 0.035,
    defaultTempK: 4200,
  },
  cinematic: {
    id: 'cinematic',
    keyColor: '#ffbe82',
    keyIntensity: 1.52,
    keyPos: [5.5, 6.4, 4.2],
    hemiSkyColor: '#3b6d7c',
    hemiGroundColor: '#261e1c',
    hemiIntensity: 0.48,
    rimColor: '#66c2d6',
    rimIntensity: 0.78,
    skyColor: '#213540',
    fogColor: '#283f4a',
    fogDensity: 0.028,
    defaultTempK: 4400,
  },
  stage: {
    id: 'stage',
    keyColor: '#fff1d9',
    keyIntensity: 1.78,
    keyPos: [0.8, 8.8, 5.8],
    hemiSkyColor: '#5d4778',
    hemiGroundColor: '#241a2b',
    hemiIntensity: 0.44,
    rimColor: '#ff96c5',
    rimIntensity: 0.84,
    skyColor: '#1e1626',
    fogColor: '#291e33',
    fogDensity: 0.026,
    defaultTempK: 4800,
  },
  neon: {
    id: 'neon',
    keyColor: '#8cf0ff',
    keyIntensity: 1.42,
    keyPos: [4.2, 5.8, 4.8],
    hemiSkyColor: '#7a3ec4',
    hemiGroundColor: '#1a1129',
    hemiIntensity: 0.56,
    rimColor: '#ff52b8',
    rimIntensity: 1.05,
    skyColor: '#150d26',
    fogColor: '#211338',
    fogDensity: 0.032,
    defaultTempK: 6800,
  },
  storm_dark: {
    id: 'storm_dark',
    keyColor: '#8ea8c9',
    keyIntensity: 0.82,
    keyPos: [-5.8, 7.6, 3.6],
    hemiSkyColor: '#2c3d54',
    hemiGroundColor: '#141920',
    hemiIntensity: 0.46,
    rimColor: '#a6c6eb',
    rimIntensity: 0.62,
    skyColor: '#1b2636',
    fogColor: '#243245',
    fogDensity: 0.044,
    defaultTempK: 7200,
  },
};

/**
 * Converts Kelvin color temperature (1800K..12000K) into an sRGB THREE.Color using Tanner Helland's algorithm.
 */
export function kelvinToColor(kelvin: number, out = new THREE.Color()): THREE.Color {
  const temp = THREE.MathUtils.clamp(kelvin, 1800, 12000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return out.setRGB(
    THREE.MathUtils.clamp(r / 255, 0, 1),
    THREE.MathUtils.clamp(g / 255, 0, 1),
    THREE.MathUtils.clamp(b / 255, 0, 1)
  );
}

interface LightSnapshot {
  keyLight: THREE.DirectionalLight | null;
  hemiLight: THREE.HemisphereLight | null;
  rimLight: THREE.DirectionalLight | null;
  keyColor: THREE.Color;
  keyIntensity: number;
  keyPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
}

export function serializeLightingDirective(dir?: LightingDirective | null): string {
  if (!dir) return 'none';
  const preset = dir.preset ? (resolveLightingPreset(dir.preset) ?? dir.preset) : '';
  const dirStr = dir.direction ? dir.direction.map((v) => v.toFixed(2)).join(',') : '';
  return [
    dir.enabled === false ? 'off' : 'on',
    preset,
    dir.color ?? '',
    dir.color_temp_k ?? '',
    dir.intensity ?? '',
    dir.fill_intensity ?? '',
    dir.rim_intensity ?? '',
    dirStr,
  ].join('|');
}

/**
 * LightingController3D — Scene-Scoped persistent lighting, Kelvin color temperature, intensity,
 * and smooth transition engine working across BOTH V2 LightingRig3D (FogExp2) and V3 BuiltSceneV3 (Fog).
 *
 * Anti-Flicker Invariant:
 * - Baseline is captured ONCE per `@scene` (keyed by `sceneKey`).
 * - A `duration` transition runs ONCE on scene entry or when a genuinely new `@lighting` directive
 *   appears mid-scene. Advancing dialogue lines within the same `@scene` with unchanged `@lighting`
 *   NEVER resets `skyColor`, `fog`, or light intensities (`delta === 0`).
 */
export class LightingController3D {
  private base: LightSnapshot | null = null;
  private transitionFrom: LightSnapshot | null = null;
  private activeSceneKey: string | null = null;
  private activeDirectiveSig: string | null = null;
  private transitionOriginSec: number | null = null;
  private lastBlend = 1.0;
  private activePreset: LightingPreset | null = null;
  private activeTempK: number | null = null;
  private activeIntensityMul = 1.0;

  private readonly tmpKey = new THREE.Color();
  private readonly tmpSky = new THREE.Color();
  private readonly tmpGround = new THREE.Color();
  private readonly tmpRim = new THREE.Color();
  private readonly tmpBg = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpKelvin = new THREE.Color();
  private readonly tmpPos = new THREE.Vector3();

  private snapshotSceneLights(
    scene: THREE.Scene,
    explicitRig?: {
      keyLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      rimLight: THREE.DirectionalLight;
    } | null
  ): LightSnapshot {
    let keyLight: THREE.DirectionalLight | null = explicitRig?.keyLight ?? null;
    let hemiLight: THREE.HemisphereLight | null = explicitRig?.hemiLight ?? null;
    let rimLight: THREE.DirectionalLight | null = explicitRig?.rimLight ?? null;

    if (!keyLight || !hemiLight || !rimLight) {
      const dirLights: THREE.DirectionalLight[] = [];
      scene.traverse((obj) => {
        if (!obj.visible && obj !== scene) return;
        if (obj.name === 'weather_controller_3d') return;
        if ((obj as THREE.DirectionalLight).isDirectionalLight) {
          if (obj.name === 'stage_rim_light') {
            if (!rimLight) rimLight = obj as THREE.DirectionalLight;
          } else {
            dirLights.push(obj as THREE.DirectionalLight);
          }
        } else if (!hemiLight && (obj as THREE.HemisphereLight).isHemisphereLight) {
          hemiLight = obj as THREE.HemisphereLight;
        }
      });
      if (!keyLight && dirLights.length > 0) keyLight = dirLights[0]!;
      if (!rimLight && dirLights.length > 1) rimLight = dirLights[1]!;
    }

    const fogColor =
      scene.fog instanceof THREE.FogExp2 || scene.fog instanceof THREE.Fog
        ? scene.fog.color.clone()
        : new THREE.Color('#222a38');
    const fogDensity = scene.fog instanceof THREE.FogExp2 ? scene.fog.density : 0.025;
    const fogNear = scene.fog instanceof THREE.Fog ? scene.fog.near : 12;
    const fogFar = scene.fog instanceof THREE.Fog ? scene.fog.far : 64;

    return {
      keyLight,
      hemiLight,
      rimLight,
      keyColor: keyLight ? keyLight.color.clone() : new THREE.Color('#fff4e0'),
      keyIntensity: keyLight ? keyLight.intensity : 1.4,
      keyPos: keyLight ? keyLight.position.clone() : new THREE.Vector3(5.5, 8.2, 5.2),
      hemiSky: hemiLight ? hemiLight.color.clone() : new THREE.Color('#b0c8e8'),
      hemiGround: hemiLight ? hemiLight.groundColor.clone() : new THREE.Color('#4a4038'),
      hemiIntensity: hemiLight ? hemiLight.intensity : 0.65,
      rimColor: rimLight ? rimLight.color.clone() : new THREE.Color('#d0e4ff'),
      rimIntensity: rimLight ? rimLight.intensity : 0.45,
      skyColor: scene.background instanceof THREE.Color ? scene.background.clone() : new THREE.Color('#222a38'),
      fogColor,
      fogDensity,
      fogNear,
      fogFar,
    };
  }

  /**
   * Captures the scene's default lighting baseline ONCE per `@scene`.
   * When `sceneKey` matches the currently active scene, this call is a strict no-op
   * so mid-scene dialogue line advances never overwrite or flicker lighting state.
   */
  public captureBaseline(
    scene: THREE.Scene,
    explicitRig?: {
      keyLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      rimLight: THREE.DirectionalLight;
    } | null,
    sceneKey?: string
  ): void {
    if (sceneKey && this.activeSceneKey === sceneKey && this.base) {
      return;
    }
    this.base = this.snapshotSceneLights(scene, explicitRig);
    this.transitionFrom = null;
    this.activeSceneKey = sceneKey ?? null;
    this.activeDirectiveSig = null;
    this.transitionOriginSec = null;
    this.lastBlend = 1.0;
    this.activePreset = null;
    this.activeTempK = null;
    this.activeIntensityMul = 1.0;
  }

  public invalidateScene(): void {
    this.activeSceneKey = null;
    this.activeDirectiveSig = null;
    this.transitionFrom = null;
    this.transitionOriginSec = null;
  }

  public reset(scene: THREE.Scene): void {
    if (!this.base) return;
    const b = this.base;
    if (b.keyLight) {
      b.keyLight.color.copy(b.keyColor);
      b.keyLight.intensity = b.keyIntensity;
      b.keyLight.position.copy(b.keyPos);
    }
    if (b.hemiLight) {
      b.hemiLight.color.copy(b.hemiSky);
      b.hemiLight.groundColor.copy(b.hemiGround);
      b.hemiLight.intensity = b.hemiIntensity;
    }
    if (b.rimLight) {
      b.rimLight.color.copy(b.rimColor);
      b.rimLight.intensity = b.rimIntensity;
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(b.skyColor);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(b.fogColor);
      scene.fog.density = b.fogDensity;
    } else if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(b.fogColor);
      scene.fog.near = b.fogNear;
      scene.fog.far = b.fogFar;
    }
    this.activeDirectiveSig = null;
    this.transitionFrom = null;
    this.transitionOriginSec = null;
    this.lastBlend = 1.0;
    this.activePreset = null;
    this.activeTempK = null;
    this.activeIntensityMul = 1.0;
  }

  public getActiveState(): {
    preset: LightingPreset | null;
    tempK: number | null;
    intensityMul: number;
    sceneKey: string | null;
    blend: number;
  } {
    return {
      preset: this.activePreset,
      tempK: this.activeTempK,
      intensityMul: this.activeIntensityMul,
      sceneKey: this.activeSceneKey,
      blend: this.lastBlend,
    };
  }

  /**
   * Applies a LightingDirective with Scene-Scoped persistence:
   * - Runs smooth `duration` blend ONLY when entering a new `@scene` or when `@lighting` changes mid-scene.
   * - Holds `blend = 1.0` deterministically (zero delta) across subsequent lines in the same `@scene`.
   * - Supports both `THREE.Fog` (V3) and `THREE.FogExp2` (V2).
   */
  public apply(params: {
    scene: THREE.Scene;
    lighting?: LightingDirective | null;
    shotElapsedSec?: number;
    /** Optional monotonic timeline seconds (for exact scene-scoped transition timing) */
    timelineSec?: number;
    /** Optional scene identifier (`@scene` key) enforcing scene-scoped persistence */
    sceneKey?: string;
    /** If true (e.g., first frame of a new `@scene`), apply scene-entry lighting cleanly at blend=1 when duration<=0 or elapsed>=duration */
    instantOnSceneEntry?: boolean;
  }): void {
    if (!this.base) return;
    const b = this.base;

    const sceneChanged = Boolean(params.sceneKey && params.sceneKey !== this.activeSceneKey);
    if (sceneChanged && params.sceneKey) {
      this.activeSceneKey = params.sceneKey;
      this.activeDirectiveSig = null;
      this.transitionFrom = null;
      this.transitionOriginSec = null;
    }

    if (!params.lighting) {
      if (this.activePreset !== null || this.activeTempK !== null || this.activeIntensityMul !== 1.0) {
        this.reset(params.scene);
      }
      return;
    }

    const dir = params.lighting;
    if (dir.enabled === false) {
      if (b.keyLight) b.keyLight.intensity = 0.08;
      if (b.hemiLight) b.hemiLight.intensity = 0.12;
      if (b.rimLight) b.rimLight.intensity = 0.05;
      this.activeDirectiveSig = serializeLightingDirective(dir);
      return;
    }

    const sig = serializeLightingDirective(dir);
    const duration = Math.max(0.05, dir.duration_sec ?? 0.6);
    const shotElapsed = params.shotElapsedSec ?? 0;
    const hasSceneScope = Boolean(params.sceneKey || this.activeSceneKey);
    const nowSec = typeof params.timelineSec === 'number' ? params.timelineSec : shotElapsed;

    let blend: number;
    let fromSnap: LightSnapshot = b;

    if (hasSceneScope) {
      if (this.activeDirectiveSig === null) {
        // First lighting directive in this `@scene`
        this.activeDirectiveSig = sig;
        this.transitionFrom = null;
        if (params.instantOnSceneEntry) {
          this.transitionOriginSec = nowSec - duration;
          blend = 1.0;
        } else {
          this.transitionOriginSec = nowSec;
          // If caller already starts mid-scene or seeks deterministically via timelineSec
          const rawT = THREE.MathUtils.clamp(shotElapsed / duration, 0, 1);
          blend = rawT * rawT * (3 - 2 * rawT);
        }
      } else if (this.activeDirectiveSig !== sig) {
        // Genuine mid-scene `@lighting` directive change -> capture live state as smooth transition origin
        this.transitionFrom = this.snapshotSceneLights(params.scene, {
          keyLight: b.keyLight as THREE.DirectionalLight,
          hemiLight: b.hemiLight as THREE.HemisphereLight,
          rimLight: b.rimLight as THREE.DirectionalLight,
        });
        this.activeDirectiveSig = sig;
        this.transitionOriginSec = nowSec;
        fromSnap = this.transitionFrom;
        blend = 0.0;
      } else {
        // SAME `@scene` & SAME `@lighting` directive across dialogue lines:
        // NEVER restart the transition timer!
        if (typeof params.timelineSec === 'number' && this.transitionOriginSec !== null) {
          // Handle reverse scrubbing gracefully by keeping settled state if scrubbed forward or re-evaluating from origin
          const elapsedSinceDirective = Math.max(0, params.timelineSec - this.transitionOriginSec);
          const rawT = THREE.MathUtils.clamp(elapsedSinceDirective / duration, 0, 1);
          blend = rawT * rawT * (3 - 2 * rawT);
          if (blend >= 1.0) {
            this.transitionFrom = null;
          }
        } else {
          // Non-timeline caller advancing lines within the same scene: hold steady at settled target (zero flicker!)
          blend = 1.0;
          this.transitionFrom = null;
        }
        fromSnap = this.transitionFrom ?? b;
      }
    } else {
      // Legacy stateless mode (used when no sceneKey is supplied)
      const rawT = THREE.MathUtils.clamp(shotElapsed / duration, 0, 1);
      blend = rawT * rawT * (3 - 2 * rawT);
    }

    this.lastBlend = blend;

    const canonicalPreset = dir.preset ? (resolveLightingPreset(dir.preset) ?? dir.preset) : null;
    const profile = canonicalPreset ? LIGHTING_PRESETS[canonicalPreset] : null;
    const intensityMul = THREE.MathUtils.clamp(dir.intensity ?? 1.0, 0.1, 2.5);

    this.activePreset = canonicalPreset;
    this.activeTempK = dir.color_temp_k ?? profile?.defaultTempK ?? null;
    this.activeIntensityMul = intensityMul;

    this.tmpKey.copy(profile ? this.tmpKey.set(profile.keyColor) : b.keyColor);
    if (dir.color) {
      this.tmpKey.set(dir.color);
    } else if (typeof dir.color_temp_k === 'number' && Number.isFinite(dir.color_temp_k)) {
      kelvinToColor(dir.color_temp_k, this.tmpKelvin);
      this.tmpKey.lerp(this.tmpKelvin, 0.72);
    }

    const targetKeyInt = (profile ? profile.keyIntensity : b.keyIntensity) * intensityMul;
    const targetHemiInt =
      dir.fill_intensity !== undefined
        ? dir.fill_intensity
        : (profile ? profile.hemiIntensity : b.hemiIntensity) * Math.min(1.6, 0.55 + intensityMul * 0.45);
    const targetRimInt =
      dir.rim_intensity !== undefined
        ? dir.rim_intensity
        : (profile ? profile.rimIntensity : b.rimIntensity) * intensityMul;

    if (b.keyLight) {
      b.keyLight.color.copy(fromSnap.keyColor).lerp(this.tmpKey, blend);
      b.keyLight.intensity = THREE.MathUtils.lerp(fromSnap.keyIntensity, targetKeyInt, blend);
      if (dir.direction) {
        this.tmpPos.set(dir.direction[0], dir.direction[1], dir.direction[2]);
        b.keyLight.position.copy(fromSnap.keyPos).lerp(this.tmpPos, blend);
      } else if (profile) {
        this.tmpPos.set(profile.keyPos[0], profile.keyPos[1], profile.keyPos[2]);
        b.keyLight.position.copy(fromSnap.keyPos).lerp(this.tmpPos, blend);
      }
    }

    if (b.hemiLight) {
      this.tmpSky.set(profile ? profile.hemiSkyColor : b.hemiSky);
      this.tmpGround.set(profile ? profile.hemiGroundColor : b.hemiGround);
      b.hemiLight.color.copy(fromSnap.hemiSky).lerp(this.tmpSky, blend);
      b.hemiLight.groundColor.copy(fromSnap.hemiGround).lerp(this.tmpGround, blend);
      b.hemiLight.intensity = THREE.MathUtils.lerp(fromSnap.hemiIntensity, targetHemiInt, blend);
    }

    if (b.rimLight) {
      this.tmpRim.set(profile ? profile.rimColor : b.rimColor);
      b.rimLight.color.copy(fromSnap.rimColor).lerp(this.tmpRim, blend);
      b.rimLight.intensity = THREE.MathUtils.lerp(fromSnap.rimIntensity, targetRimInt, blend);
    }

    if (profile) {
      if (params.scene.background instanceof THREE.Color) {
        this.tmpBg.set(profile.skyColor);
        params.scene.background.copy(fromSnap.skyColor).lerp(this.tmpBg, blend);
      }
      if (params.scene.fog instanceof THREE.FogExp2) {
        this.tmpFog.set(profile.fogColor);
        params.scene.fog.color.copy(fromSnap.fogColor).lerp(this.tmpFog, blend);
        params.scene.fog.density = THREE.MathUtils.lerp(fromSnap.fogDensity, profile.fogDensity, blend);
      } else if (params.scene.fog instanceof THREE.Fog) {
        this.tmpFog.set(profile.fogColor);
        params.scene.fog.color.copy(fromSnap.fogColor).lerp(this.tmpFog, blend);
        // Scale linear fog distance gently according to preset fog density relative to daylight baseline (0.018)
        const densityRatio = THREE.MathUtils.clamp(0.018 / Math.max(0.008, profile.fogDensity), 0.45, 1.35);
        const targetNear = b.fogNear * densityRatio;
        const targetFar = b.fogFar * densityRatio;
        params.scene.fog.near = THREE.MathUtils.lerp(fromSnap.fogNear, targetNear, blend);
        params.scene.fog.far = THREE.MathUtils.lerp(fromSnap.fogFar, targetFar, blend);
      }
    }
  }
}
