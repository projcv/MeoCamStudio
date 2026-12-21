import * as THREE from 'three';
import { PACK_PALETTES, type PackPaletteId } from '../tokens/palettes';
import { TOKENS, type QualityTier } from '../tokens/tokens';
import { stabilizeDirectionalShadowFrustum } from './textureFiltering';

/**
 * LightingRig3D — Enforces Section 3.3 hard budget:
 *   <= 1 primary directional shadow caster (2048) + <= 1 secondary fill (1024)
 * Warm key light + cool HemisphereLight fill + rim light + horizon-matched Fog.
 */
export class LightingRig3D {
  public readonly group = new THREE.Group();
  public readonly keyLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;

  private qualityTier: QualityTier;

  constructor(paletteId: PackPaletteId = 'storytelling_night', tier: QualityTier = 'mid') {
    this.qualityTier = tier;
    this.group.name = 'lighting_rig_3d';

    const palette = PACK_PALETTES[paletteId];

    // 1. Warm Key Directional Light (primary shadow caster when tier === 'high')
    this.keyLight = new THREE.DirectionalLight(palette.keyLightColor, palette.keyLightIntensity);
    this.keyLight.target.position.set(0, 0, 0);
    this.keyLight.castShadow = tier === 'high';
    this.keyLight.shadow.radius = 3.2;
    stabilizeDirectionalShadowFrustum(this.keyLight, {
      sceneCenter: [0, 0, 0],
      keyDir: [5.5, 8.2, 5.2],
      shadowSpanM: 8,
      lightDistanceM: 12,
      mapSize: TOKENS.lighting.primaryShadowMapSize,
      bias: TOKENS.lighting.shadowBias,
      normalBias: TOKENS.lighting.shadowNormalBias,
    });
    this.group.add(this.keyLight);
    this.group.add(this.keyLight.target);

    // 2. Cool Sky / Warm Ground Hemisphere Fill (never flat white AmbientLight alone)
    this.hemiLight = new THREE.HemisphereLight(
      palette.hemiSkyColor,
      palette.hemiGroundColor,
      palette.hemiIntensity
    );
    this.group.add(this.hemiLight);

    // 3. Rim / Backlight (zero shadow cost, crisp silhouette separation)
    this.rimLight = new THREE.DirectionalLight(palette.rimLightColor, palette.rimLightIntensity);
    this.rimLight.position.set(-4.5, 5.0, -5.8);
    this.rimLight.castShadow = false;
    this.group.add(this.rimLight);

    this.assertShadowBudget();
  }

  public applyPalette(scene: THREE.Scene, paletteId: PackPaletteId): void {
    const palette = PACK_PALETTES[paletteId];
    this.keyLight.color.set(palette.keyLightColor);
    this.keyLight.intensity = palette.keyLightIntensity;
    this.hemiLight.color.set(palette.hemiSkyColor);
    this.hemiLight.groundColor.set(palette.hemiGroundColor);
    this.hemiLight.intensity = palette.hemiIntensity;
    this.rimLight.color.set(palette.rimLightColor);
    this.rimLight.intensity = palette.rimLightIntensity;

    if (scene.background instanceof THREE.Color) {
      scene.background.set(palette.skyTop);
    } else {
      scene.background = new THREE.Color(palette.skyTop);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(palette.fogColor);
      scene.fog.density = 0.036;
    } else {
      scene.fog = new THREE.FogExp2(palette.fogColor, 0.036);
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.keyLight.castShadow = tier === 'high';
    this.assertShadowBudget();
  }

  public getShadowCasterCount(): number {
    let count = 0;
    this.group.traverse((obj) => {
      if ((obj as THREE.Light).isLight && obj.castShadow) {
        count += 1;
      }
    });
    return count;
  }

  public assertShadowBudget(): void {
    const casters = this.getShadowCasterCount();
    if (casters > TOKENS.lighting.maxShadowCasters) {
      throw new Error(
        `LightingRig3D budget violation: ${casters} shadow lights > max ${TOKENS.lighting.maxShadowCasters}`
      );
    }
  }
}
