import * as THREE from 'three';
import { TOKENS, type BodyVariant, type QualityTier } from '../tokens/tokens';
import { seededRandom } from './random';

let sharedToonGradientMap: THREE.DataTexture | null = null;
let sharedBlobShadowTexture: THREE.Texture | null = null;
const outfitTextureCache = new Map<string, THREE.Texture>();

/**
 * Shared 3-band toon gradient map (created once, NearestFilter).
 */
export function getSharedToonGradientMap(): THREE.DataTexture {
  if (sharedToonGradientMap) {
    return sharedToonGradientMap;
  }
  const [s0, s1, s2] = TOKENS.toon.gradientStops;
  const data = new Uint8Array([s0, s1, s2]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradientMap = tex;
  return tex;
}

/**
 * Shared soft radial contact shadow texture (for quality tiers 'mid' and 'low').
 */
export function getSharedBlobShadowTexture(): THREE.Texture {
  if (sharedBlobShadowTexture) {
    return sharedBlobShadowTexture;
  }
  if (typeof document === 'undefined') {
    const data = new Uint8Array([13, 11, 10, 140]);
    const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    sharedBlobShadowTexture = tex;
    return tex;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(13, 11, 10, 0.72)');
    grad.addColorStop(0.55, 'rgba(13, 11, 10, 0.34)');
    grad.addColorStop(1, 'rgba(13, 11, 10, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedBlobShadowTexture = tex;
  return tex;
}

/**
 * Distance-compensated Inverted-Hull outline ShaderMaterial.
 * Keeps apparent stroke width stable during Pull-Back / Orbit camera moves.
 */
export function createOutlineMaterial(
  baseThickness: number = TOKENS.H * TOKENS.toon.outlineWidthRatio * 0.45,
  outlineColor: string = TOKENS.colors.outline
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color(outlineColor) },
      uBaseThickness: { value: baseThickness },
      uRefDist: { value: TOKENS.toon.outlineReferenceDistance },
      uMinScale: { value: TOKENS.toon.outlineMinScale },
      uMaxScale: { value: TOKENS.toon.outlineMaxScale },
    },
    vertexShader: /* glsl */ `
      uniform float uBaseThickness;
      uniform float uRefDist;
      uniform float uMinScale;
      uniform float uMaxScale;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float dist = distance(cameraPosition, worldPos.xyz);
        float scale = clamp(dist / uRefDist, uMinScale, uMaxScale);
        vec3 extruded = position + normalize(normal) * (uBaseThickness * scale);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

export interface ToonMeshOptions {
  color: string | number;
  map?: THREE.Texture | null;
  emissive?: string | number;
  emissiveIntensity?: number;
  outline?: boolean;
  outlineThickness?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  qualityTier?: QualityTier;
  name?: string;
}

export interface ToonMeshBundle {
  group: THREE.Group;
  mainMesh: THREE.Mesh;
  outlineMesh: THREE.Mesh | null;
  material: THREE.MeshToonMaterial;
  setQualityTier: (tier: QualityTier) => void;
}

/**
 * Builds a Toon-shaded mesh sharing geometry with its Inverted-Hull outline mesh.
 */
export function createToonMesh(
  geometry: THREE.BufferGeometry,
  options: ToonMeshOptions
): ToonMeshBundle {
  const tier = options.qualityTier ?? 'mid';
  const group = new THREE.Group();
  if (options.name) {
    group.name = options.name;
  }

  const material = new THREE.MeshToonMaterial({
    color: new THREE.Color(options.color),
    gradientMap: getSharedToonGradientMap(),
    map: options.map ?? null,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });

  const mainMesh = new THREE.Mesh(geometry, material);
  mainMesh.castShadow = tier === 'high' && (options.castShadow ?? true);
  mainMesh.receiveShadow = tier === 'high' && (options.receiveShadow ?? true);
  group.add(mainMesh);

  let outlineMesh: THREE.Mesh | null = null;
  if (options.outline !== false) {
    const outlineMat = createOutlineMaterial(options.outlineThickness);
    outlineMesh = new THREE.Mesh(geometry, outlineMat);
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    outlineMesh.visible = tier !== 'low';
    outlineMesh.name = `${options.name ?? 'toon'}_outline`;
    group.add(outlineMesh);
  }

  const setQualityTier = (nextTier: QualityTier) => {
    mainMesh.castShadow = nextTier === 'high' && (options.castShadow ?? true);
    mainMesh.receiveShadow = nextTier === 'high' && (options.receiveShadow ?? true);
    if (outlineMesh) {
      outlineMesh.visible = nextTier !== 'low';
    }
  };

  return { group, mainMesh, outlineMesh, material, setQualityTier };
}

/**
 * Creates a soft radial contact blob shadow plane flush above y=0.
 */
export function createBlobShadowMesh(radius: number = TOKENS.ground.blobShadowRadius): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2.2, radius * 2.2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getSharedBlobShadowTexture(),
    transparent: true,
    opacity: TOKENS.ground.blobShadowOpacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = TOKENS.ground.blobShadowYOffset;
  mesh.renderOrder = 1;
  mesh.name = 'blob_shadow';
  return mesh;
}

/**
 * Procedural 512x512 CanvasTexture for character outfits, cached by characterId+outfit+variant.
 * Satisfies Section 3.3 performance budget: created ONCE per outfit key.
 */
export function getCachedOutfitTexture(
  characterId: string,
  outfitId: string,
  variant: BodyVariant
): THREE.Texture {
  const cacheKey = `${characterId}:${outfitId}:${variant}`;
  const existing = outfitTextureCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  if (typeof document === 'undefined') {
    const data = new Uint8Array([92, 74, 58, 255]);
    const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    outfitTextureCache.set(cacheKey, tex);
    return tex;
  }

  const size = TOKENS.toon.outfitTextureSize;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const rand = seededRandom(cacheKey);

    // Base fabric palette per character/variant
    let baseColor: string = TOKENS.colors.hostTunic;
    let trimColor: string = TOKENS.colors.hostTrim;
    let accentColor: string = TOKENS.colors.hostScarf;

    if (variant === 'elder') {
      baseColor = '#5b4636';
      trimColor = '#c5a67c';
      accentColor = '#3f2f24';
    } else if (variant === 'belly_chief') {
      baseColor = '#6b2737';
      trimColor = '#e2b857';
      accentColor = '#2c181d';
    } else if (variant === 'woman_tuthan') {
      baseColor = '#6f422b';
      trimColor = '#d49a5a';
      accentColor = '#a33b2e';
    } else if (outfitId === 'host_meocam') {
      baseColor = '#2b3342';
      trimColor = TOKENS.colors.hostTrim;
      accentColor = TOKENS.colors.hostScarf;
    }

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // Subtle woven textile grain (deterministic)
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let x = 0; x < size; x += 24) {
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.03)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }

    // Collar & waist sash / belt band
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, size * 0.56, size, size * 0.11);
    ctx.fillStyle = trimColor;
    ctx.fillRect(0, size * 0.55, size, 6);
    ctx.fillRect(0, size * 0.67, size, 6);

    // Front lapel seam & buttons
    ctx.strokeStyle = TOKENS.colors.outline;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();

    ctx.fillStyle = trimColor;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(size * 0.54, size * (0.2 + i * 0.1), 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = TOKENS.colors.outline;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Subtle pocket emblem for Host Méo Cam
    if (outfitId === 'host_meocam') {
      ctx.fillStyle = TOKENS.colors.hostScarf;
      ctx.beginPath();
      ctx.arc(size * 0.36, size * 0.34, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = TOKENS.colors.outline;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  outfitTextureCache.set(cacheKey, texture);
  return texture;
}

export function getOutfitTextureCacheSize(): number {
  return outfitTextureCache.size;
}
