import * as THREE from 'three';
import { TOKENS, type BodyVariant, type QualityTier } from '../tokens/tokens';
import { OUTFITS_REGISTRY, type OutfitPatternStyle } from '../character/registry/outfits';
import type { OutfitId } from '../character/spec/CharacterSpec';
import { getCachedOutfitTextureV2 } from '../character/builders/textures';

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
 * Shared soft radial contact shadow texture (used across ALL quality tiers: low, mid, high).
 * Smooth alpha falloff from dark core to 0 at edges so grounded entities never look pasted or floating.
 */
export function getSharedBlobShadowTexture(): THREE.Texture {
  if (sharedBlobShadowTexture) {
    return sharedBlobShadowTexture;
  }
  if (typeof document === 'undefined') {
    // True 32x32 smooth radial gradient DataTexture for deterministic headless/Node audits
    const size = 32;
    const data = new Uint8Array(size * size * 4);
    const half = (size - 1) * 0.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x - half) / half;
        const dy = (y - half) / half;
        const r = Math.min(1, Math.hypot(dx, dy));
        const alpha = Math.pow(Math.max(0, 1 - r), 1.85) * 0.78;
        const idx = (y * size + x) * 4;
        data[idx] = 12;
        data[idx + 1] = 10;
        data[idx + 2] = 10;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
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
    grad.addColorStop(0, 'rgba(13, 11, 10, 0.76)');
    grad.addColorStop(0.52, 'rgba(13, 11, 10, 0.36)');
    grad.addColorStop(0.85, 'rgba(13, 11, 10, 0.08)');
    grad.addColorStop(1, 'rgba(13, 11, 10, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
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
 * Creates a soft radial contact shadow decal plane flush above y=0 (y = 0.005)
 * with polygonOffset anti-Z-fighting so EVERY grounded character & 3D entity stays firmly anchored.
 */
export function createBlobShadowMesh(radius: number = TOKENS.ground.blobShadowRadius): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2.35, radius * 2.35);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getSharedBlobShadowTexture(),
    transparent: true,
    opacity: TOKENS.ground.blobShadowOpacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.005;
  mesh.renderOrder = 2;
  mesh.name = 'blob_shadow';
  mesh.userData = { isContactShadow: true, nonColliding: true, ignoreCameraOcclusion: true };
  return mesh;
}

/**
 * Procedural 512x512 CanvasTexture (or headless DataTexture) for character outfits,
 * unified with OUTFITS_REGISTRY + getCachedOutfitTextureV2 so modern/occupational
 * outfits NEVER fall back to ancient brown/red stripes.
 */
export function getCachedOutfitTexture(
  characterId: string,
  outfitId: string,
  variant: BodyVariant,
  palette?: { main: string; secondary: string; accent: string; skin?: string }
): THREE.Texture {
  const palKey = palette ? `${palette.main}:${palette.secondary}:${palette.accent}:${palette.skin ?? ''}` : 'default';
  const cacheKey = `${characterId}:${outfitId}:${variant}:${palKey}`;
  const existing = outfitTextureCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const legacyPatternMap: Record<string, OutfitPatternStyle> = {
    jacket_stripes: 'host_stripes',
    ao_dai_scholar: 'scholar_ink',
    tunic_merchant: 'brocade_diamond',
    vest_village: 'plain_buttons',
    ao_ba_ba: 'plain_buttons',
  };

  const regOutfit = OUTFITS_REGISTRY.has(outfitId)
    ? OUTFITS_REGISTRY.getOrThrow(outfitId)
    : undefined;
  const pattern: OutfitPatternStyle =
    regOutfit?.params.pattern ??
    legacyPatternMap[outfitId] ??
    (outfitId === 'host_meocam' ? 'host_stripes' : 'plain_buttons');

  let main = palette?.main ?? TOKENS.colors.hostTunic;
  let secondary = palette?.secondary ?? '#1e293b';
  let accent = palette?.accent ?? TOKENS.colors.hostScarf;

  if (!palette) {
    if (outfitId === 'host_meocam' || outfitId === 'jacket_stripes' || outfitId === 'vest_scarf_host') {
      main = '#2b3342';
      secondary = '#1e293b';
      accent = TOKENS.colors.hostScarf;
    } else if (variant === 'elder') {
      main = '#5b4636';
      secondary = '#3f2f24';
      accent = '#c5a67c';
    } else if (variant === 'belly_chief') {
      main = '#6b2737';
      secondary = '#2c181d';
      accent = '#e2b857';
    } else if (variant === 'woman_tuthan') {
      main = '#6f422b';
      secondary = '#3b2419';
      accent = '#d49a5a';
    }
  }

  const seedNum = Math.abs(
    Array.from(cacheKey).reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) | 0), 7)
  );
  const texture = getCachedOutfitTextureV2(
    `stage_${cacheKey}`,
    pattern,
    { main, secondary, accent, skin: palette?.skin },
    seedNum
  );
  outfitTextureCache.set(cacheKey, texture);
  return texture;
}

export function getOutfitTextureCacheSize(): number {
  return outfitTextureCache.size;
}
