/**
 * GLOBAL ENGINE TEXTURE FILTERING & SHADOW STABILITY UTILITIES
 *
 * Enforces system-wide anti-moiré, anti-aliasing, and anti-shadow-swimming standards
 * across ALL scenes (V2 & V3), characters, outfits, floors, walls, furniture, and 3D assets:
 *   - Mipmap generation (`generateMipmaps = true`)
 *   - Trilinear filtering (`LinearMipmapLinearFilter` / `LinearFilter`)
 *   - Anisotropic filtering (`Math.min(maxAnisotropy, 8)`, floor `>= 4`)
 *   - sRGB color space for albedo/color textures
 *   - Scene-anchored texel-snapped DirectionalLight shadow camera frustum (invariant to main camera movement)
 */

import * as THREE from 'three';

let globalMaxAnisotropy = 8;

export interface StandardTextureOptions {
  /** True for albedo / color maps (sets SRGBColorSpace). Default: true */
  isColorMap?: boolean;
  /** True for tiling textures (RepeatWrapping). Default: true */
  repeat?: boolean;
  /** Clamp V axis while repeating U axis (used for vertical outfit wraps). Default: false */
  clampY?: boolean;
  /** Optional explicit anisotropy cap (always clamped to [4, globalMaxAnisotropy] unless pixelArt). */
  anisotropy?: number;
  /** Intentional pixel-art aesthetic override (disables mipmaps / linear smoothing). Default: false */
  pixelArt?: boolean;
}

/**
 * Configures global max anisotropy from the active WebGLRenderer capabilities.
 * Clamped to `[4, 8]` so grazing-angle surfaces (floors, tiles, streets, walls) remain razor-sharp
 * without moiré shimmer on both high-end GPUs and software WebGL.
 */
export function setGlobalRendererMaxAnisotropy(rendererMaxAnisotropy: number): number {
  const safe = Number.isFinite(rendererMaxAnisotropy) ? Math.floor(rendererMaxAnisotropy) : 8;
  globalMaxAnisotropy = Math.max(4, Math.min(8, safe));
  return globalMaxAnisotropy;
}

export function getGlobalAnisotropy(): number {
  return globalMaxAnisotropy;
}

/**
 * Applies engine-standard trilinear mipmapping + anisotropic filtering to ANY procedural
 * or loaded Three.js texture (DataTexture, CanvasTexture, Texture).
 */
export function configureStandardTexture<T extends THREE.Texture>(
  tex: T,
  options?: StandardTextureOptions
): T {
  const isColorMap = options?.isColorMap ?? true;
  const pixelArt = options?.pixelArt ?? false;

  if (isColorMap) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }

  if (options?.repeat !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = options?.clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }

  if (pixelArt) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.anisotropy = 1;
  } else {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const requested = options?.anisotropy ?? globalMaxAnisotropy;
    tex.anisotropy = Math.max(4, Math.min(globalMaxAnisotropy, Math.floor(requested)));
  }

  tex.needsUpdate = true;
  return tex;
}

const _snapUp = new THREE.Vector3(0, 1, 0);
const _snapZ = new THREE.Vector3();
const _snapX = new THREE.Vector3();
const _snapY = new THREE.Vector3();
const _snapTarget = new THREE.Vector3();

/**
 * Anchors a DirectionalLight's orthographic shadow frustum strictly to the scene bounds center
 * (NEVER chasing the main camera) and snaps the shadow origin to world-space shadow texels
 * to guarantee zero shadow swimming during camera pan/dolly/orbit.
 */
export function stabilizeDirectionalShadowFrustum(
  light: THREE.DirectionalLight,
  params: {
    sceneCenter: readonly [number, number, number];
    keyDir: readonly [number, number, number];
    shadowSpanM: number;
    lightDistanceM?: number;
    mapSize?: number;
    bias?: number;
    normalBias?: number;
  }
): void {
  const mapSize = params.mapSize ?? 2048;
  const span = Math.max(4, params.shadowSpanM);
  const dist = params.lightDistanceM ?? Math.max(18, span * 1.65);

  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.bias = params.bias ?? -0.0005;
  light.shadow.normalBias = params.normalBias ?? 0.02;

  const sc = light.shadow.camera;
  sc.left = -span;
  sc.right = span;
  sc.top = span;
  sc.bottom = -span;
  sc.near = 0.5;
  sc.far = dist * 2.2 + span * 2;

  // Build light-space basis and snap target center to exact shadow texel increments
  _snapZ.set(params.keyDir[0], params.keyDir[1], params.keyDir[2]).normalize();
  if (Math.abs(_snapZ.y) > 0.98) {
    _snapUp.set(0, 0, 1);
  } else {
    _snapUp.set(0, 1, 0);
  }
  _snapX.crossVectors(_snapUp, _snapZ).normalize();
  _snapY.crossVectors(_snapZ, _snapX).normalize();

  const worldUnitsPerTexel = (span * 2) / mapSize;
  _snapTarget.set(params.sceneCenter[0], params.sceneCenter[1], params.sceneCenter[2]);

  const tx = Math.round(_snapTarget.dot(_snapX) / worldUnitsPerTexel) * worldUnitsPerTexel;
  const ty = Math.round(_snapTarget.dot(_snapY) / worldUnitsPerTexel) * worldUnitsPerTexel;
  const tz = _snapTarget.dot(_snapZ);

  light.target.position
    .set(0, 0, 0)
    .addScaledVector(_snapX, tx)
    .addScaledVector(_snapY, ty)
    .addScaledVector(_snapZ, tz);
  light.position.copy(light.target.position).addScaledVector(_snapZ, dist);

  light.target.updateMatrixWorld(true);
  sc.updateProjectionMatrix();
}
