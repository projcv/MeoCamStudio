import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GraphicStyle, StudioAsset } from './assetLibrary';
import { buildAssetMesh3D } from './assetMesh3D';
import { renderAssetThumbnailDataUrl } from './assetRenderer';

const THUMB_W = 240;
const THUMB_H = 176;
const THUMB_3D_CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 260;

interface OffscreenThumbStudio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
}

let sharedStudio: OffscreenThumbStudio | null = null;
let webglUnavailable = false;

function getOffscreenThumbStudio(): OffscreenThumbStudio | null {
  if (webglUnavailable) return null;
  if (sharedStudio) return sharedStudio;
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    webglUnavailable = true;
    return null;
  }

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(THUMB_W, THUMB_H, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#ffffff', '#475569', 1.05);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff8ee', 1.55);
    key.position.set(2.8, 3.8, 3.0);
    scene.add(key);

    const fill = new THREE.DirectionalLight('#dbeafe', 0.65);
    fill.position.set(-2.6, 1.8, 1.4);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#bae6fd', 0.6);
    rim.position.set(-1.8, 2.4, -2.8);
    scene.add(rim);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const camera = new THREE.PerspectiveCamera(32, THUMB_W / THUMB_H, 0.05, 60);

    sharedStudio = { renderer, scene, camera, pivot };
    return sharedStudio;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

function getHeroAnglesForAsset(asset: StudioAsset): { yaw: number; pitch: number } {
  // Animals & vehicles face +X; showing (+X, +Z) hero 3/4 view displays BOTH face/cab AND side profile details.
  if (asset.category === 'animals') {
    return { yaw: 0.78, pitch: 0.24 };
  }
  if (asset.category === 'vehicles') {
    return { yaw: 0.72, pitch: 0.28 };
  }
  // Equipment, furniture, props, tools, plants, environment face +Z; slight 3/4 turn reveals 3D depth.
  if (asset.category === 'equipment' || asset.category === 'furniture') {
    return { yaw: 0.56, pitch: 0.26 };
  }
  if (asset.category === 'tools') {
    return { yaw: 0.62, pitch: 0.3 };
  }
  return { yaw: 0.64, pitch: 0.27 };
}

/**
 * Renders a crisp 3D snapshot thumbnail for any StudioAsset using a single shared
 * offscreen WebGLRenderer so every Library card displays its true high-detail 3D model
 * without exceeding browser WebGL context limits. Falls back cleanly to 2D canvas if
 * WebGL is unavailable (e.g. headless Node/Vitest).
 */
export function renderAsset3DThumbnailDataUrl(
  asset: StudioAsset,
  styleOverride?: GraphicStyle,
  variantId?: string
): string {
  // Imported raster / SVG / spritesheet assets keep their native artwork directly
  if (asset.sourceKind === 'image' && asset.sourceDataUrl) {
    return asset.sourceDataUrl;
  }
  if (asset.sourceKind === 'svg' && asset.svgCode) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svgCode)}`;
  }

  const effectiveStyle = asset.source === 'builtin' ? styleOverride ?? asset.style : asset.style;
  const cacheKey = `${asset.assetId}|${asset.updatedAt}|${effectiveStyle}|${variantId ?? ''}`;
  const cached = THUMB_3D_CACHE.get(cacheKey);
  if (cached) return cached;

  const studio = getOffscreenThumbStudio();
  if (!studio) {
    return renderAssetThumbnailDataUrl(asset, effectiveStyle);
  }

  const built = buildAssetMesh3D(asset, {
    styleOverride: effectiveStyle,
    variantId,
  });

  try {
    built.selectionRing.visible = false;
    studio.pivot.add(built.root);
    built.root.updateMatrixWorld(true);

    // Measure tight bounds strictly from the 3D bodyGroup (ignoring flat ground shadow disc)
    const box = new THREE.Box3().setFromObject(built.parts.bodyGroup);
    if (box.isEmpty()) {
      box.setFromObject(built.root);
    }

    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const center = sphere.center;
    const radius = Math.max(0.18, sphere.radius);

    const { yaw, pitch } = getHeroAnglesForAsset(asset);
    const vFovRad = THREE.MathUtils.degToRad(studio.camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * studio.camera.aspect);
    const limitingHalfFov = Math.min(vFovRad, hFovRad) * 0.5;
    const dist = (radius / Math.sin(limitingHalfFov)) * 1.08;

    studio.camera.position.set(
      center.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      center.y + Math.sin(pitch) * dist,
      center.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    studio.camera.lookAt(center.x, center.y, center.z);
    studio.camera.updateMatrixWorld(true);

    studio.renderer.render(studio.scene, studio.camera);
    const dataUrl = studio.renderer.domElement.toDataURL('image/png');

    if (THUMB_3D_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = THUMB_3D_CACHE.keys().next().value;
      if (oldestKey) THUMB_3D_CACHE.delete(oldestKey);
    }
    THUMB_3D_CACHE.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return renderAssetThumbnailDataUrl(asset, effectiveStyle);
  } finally {
    studio.pivot.remove(built.root);
    built.dispose();
  }
}

export function clearAsset3DThumbnailCache(): void {
  THUMB_3D_CACHE.clear();
}
