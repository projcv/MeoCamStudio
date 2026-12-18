import * as THREE from 'three';
import { STYLE, type DepthLayer } from '../../tokens/style';
import { applyValueHierarchyColor } from '../../tokens/materials';
import type { QualityTier } from '../../tokens/tokens';
import { createScreenPxOutlineMaterial } from './outline';

let sharedCelGradient: THREE.DataTexture | null = null;

/**
 * Creates a crisp 3-band toon step gradient calibrated to STYLE.bandThresholds [0.32, 0.68].
 */
export function getStyleCelGradientMap(): THREE.DataTexture {
  if (sharedCelGradient) return sharedCelGradient;
  // 16-texel stepped ramp gives exact control over threshold positions [0.32, 0.68]
  const width = 16;
  const data = new Uint8Array(width);
  const [t1, t2] = STYLE.bandThresholds;
  for (let i = 0; i < width; i++) {
    const u = i / (width - 1);
    if (u < t1) {
      data[i] = Math.round(255 * STYLE.shadowTint.valMul); // ~158 shadow band
    } else if (u < t2) {
      data[i] = 212; // midtone cel band
    } else {
      data[i] = 255; // lit cel band
    }
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedCelGradient = tex;
  return tex;
}

export interface StyleToonOptions {
  color: string;
  map?: THREE.Texture | null;
  layer?: DepthLayer;
  emissive?: string;
  emissiveIntensity?: number;
  outline?: boolean;
  isHeroProp?: boolean;
  lineBoil?: boolean;
  qualityTier?: QualityTier;
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
}

export interface StyleToonBundle {
  group: THREE.Group;
  mainMesh: THREE.Mesh;
  outlineMesh: THREE.Mesh | null;
  material: THREE.MeshToonMaterial;
  outlineMaterial: THREE.ShaderMaterial | null;
  setQualityTier: (tier: QualityTier) => void;
}

/**
 * ToonMaterialFactory (Section V1B-T02):
 * Enforces 3-band cel shading, valueHierarchy layer saturation (char 1.25x, mid 0.8x, back 0.6x),
 * cool-tinted shadow bias, and screen-px outline strictly on characters and hero props (never background).
 */
export function createStyleToonMaterial(options: {
  color: string;
  map?: THREE.Texture | null;
  layer?: DepthLayer;
  emissive?: string;
  emissiveIntensity?: number;
}): THREE.MeshToonMaterial {
  const layer = options.layer ?? 'char';
  const adjustedColor = options.map
    ? new THREE.Color('#ffffff')
    : applyValueHierarchyColor(options.color, layer);

  const mat = new THREE.MeshToonMaterial({
    color: adjustedColor,
    gradientMap: getStyleCelGradientMap(),
    map: options.map ?? null,
    emissive: options.emissive ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });

  // Certify for Gate G15 scene-graph style audit
  mat.userData.toonCertified = true;
  mat.userData.depthLayer = layer;
  mat.userData.sourceHex = options.color;
  return mat;
}

export function createStyleToonMesh(
  geometry: THREE.BufferGeometry,
  options: StyleToonOptions
): StyleToonBundle {
  const tier = options.qualityTier ?? 'mid';
  const layer = options.layer ?? 'char';
  const group = new THREE.Group();
  if (options.name) group.name = options.name;

  const material = createStyleToonMaterial({
    color: options.color,
    map: options.map,
    layer,
    emissive: options.emissive,
    emissiveIntensity: options.emissiveIntensity,
  });

  const mainMesh = new THREE.Mesh(geometry, material);
  mainMesh.castShadow = tier === 'high' && (options.castShadow ?? layer === 'char');
  mainMesh.receiveShadow = tier === 'high' && (options.receiveShadow ?? true);
  mainMesh.userData.depthLayer = layer;
  group.add(mainMesh);

  // Per Section 2A.3: Hull outlines ONLY on characters & hero props — NEVER background!
  const allowHull = options.outline ?? (layer === 'char' || Boolean(options.isHeroProp));
  let outlineMesh: THREE.Mesh | null = null;
  let outlineMaterial: THREE.ShaderMaterial | null = null;

  if (allowHull && layer !== 'back') {
    const px = options.isHeroProp
      ? STYLE.outline.propPxAt1920
      : layer === 'char'
        ? STYLE.outline.charPxAt1920
        : STYLE.outline.envPxAt1920;

    outlineMaterial = createScreenPxOutlineMaterial({
      baseColorHex: options.color,
      pxAt1920: px,
      isHeroProp: options.isHeroProp,
      lineBoil: options.lineBoil ?? layer === 'char',
    });

    outlineMesh = new THREE.Mesh(geometry, outlineMaterial);
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    outlineMesh.visible = true; // Characters & hero props keep hull across all tiers (Table 2A.9)
    outlineMesh.name = `${options.name ?? 'toon'}_hull`;
    group.add(outlineMesh);
  }

  const setQualityTier = (nextTier: QualityTier) => {
    mainMesh.castShadow = nextTier === 'high' && (options.castShadow ?? layer === 'char');
    mainMesh.receiveShadow = nextTier === 'high' && (options.receiveShadow ?? true);
    if (outlineMesh && layer === 'mid' && !options.isHeroProp) {
      outlineMesh.visible = nextTier !== 'low';
    }
  };

  return { group, mainMesh, outlineMesh, material, outlineMaterial, setQualityTier };
}
