/**
 * CHARACTER WORKSHOP DETERMINISTIC TESTKIT
 * Pure Three.js + CPU z-buffered triangle rasterizer (zero WebGL dependency,
 * 100% deterministic in Node/Vitest and CLI scripts) for C1–C11 verification.
 */

import * as THREE from 'three';

export interface RasterCameraPreset {
  readonly width: number;
  readonly height: number;
  readonly fov: number;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const RASTER_PRESETS = {
  fullBody: {
    width: 220,
    height: 390,
    fov: 32,
    position: [0.0, 1.45, 6.2],
    target: [0.0, 1.38, 0.0],
  },
  threeQuarter: {
    width: 240,
    height: 390,
    fov: 32,
    position: [2.2, 1.55, 5.8],
    target: [0.0, 1.38, 0.0],
  },
  sideProfile: {
    width: 220,
    height: 390,
    fov: 32,
    position: [6.0, 1.45, 0.0],
    target: [0.0, 1.38, 0.0],
  },
  faceClose: {
    width: 220,
    height: 220,
    fov: 28,
    position: [0.0, 2.25, 2.75],
    target: [0.0, 2.22, 0.0],
  },
  torsoClose: {
    width: 220,
    height: 260,
    fov: 30,
    position: [0.0, 1.25, 3.4],
    target: [0.0, 1.20, 0.0],
  },
  feetClose: {
    width: 220,
    height: 200,
    fov: 26,
    position: [0.6, 0.28, 2.2],
    target: [0.0, 0.16, 0.0],
  },
} as const satisfies Record<string, RasterCameraPreset>;

export interface SilhouetteMask {
  readonly width: number;
  readonly height: number;
  readonly mask: Uint8Array;
  readonly foregroundCount: number;
}

export interface ColorBuffer {
  readonly width: number;
  readonly height: number;
  readonly rgb: Uint8Array;
  readonly mask: Uint8Array;
}

function fnv1aUpdate(hash: number, value: number): number {
  let h = hash ^ (value & 0xff);
  h = Math.imul(h, 0x01000193);
  return h >>> 0;
}

export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h = fnv1aUpdate(h, input.charCodeAt(i));
  }
  let h2 = 0x9e3779b9;
  for (let i = input.length - 1; i >= 0; i--) {
    h2 = fnv1aUpdate(h2, input.charCodeAt(i) ^ (i & 0xff));
  }
  return `${h.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function isMeshIncludedForSilhouette(obj: THREE.Object3D): boolean {
  if (!obj.visible) return false;
  const n = obj.name.toLowerCase();
  if (n.includes('blob_shadow') || n.includes('ground_shadow') || n.includes('helper')) {
    return false;
  }
  return true;
}

function isObjectVisibleInHierarchy(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Computes a deterministic structural + visual signature directly from a built
 * Three.js Object3D hierarchy (geometry vertices, bounding box, materials, textures).
 */
export function computeObjectSignature(root: THREE.Object3D): {
  signature: string;
  meshCount: number;
  vertexCount: number;
  triangleCount: number;
  bboxMin: [number, number, number];
  bboxMax: [number, number, number];
} {
  root.updateMatrixWorld(true);
  const parts: string[] = [];
  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isObjectVisibleInHierarchy(obj) || !isMeshIncludedForSilhouette(obj)) return;
    const geom = obj.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position');
    if (!pos) return;
    meshCount++;
    vertexCount += pos.count;
    triangleCount += geom.index ? Math.floor(geom.index.count / 3) : Math.floor(pos.count / 3);

    // Sample deterministic vertex hash in world space
    let vHash = 0x811c9dc5;
    const step = Math.max(1, Math.floor(pos.count / 64));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      box.expandByPoint(v);
      const qx = Math.round(v.x * 1000);
      const qy = Math.round(v.y * 1000);
      const qz = Math.round(v.z * 1000);
      vHash = fnv1aUpdate(vHash, qx & 0xff);
      vHash = fnv1aUpdate(vHash, (qx >> 8) & 0xff);
      vHash = fnv1aUpdate(vHash, qy & 0xff);
      vHash = fnv1aUpdate(vHash, (qy >> 8) & 0xff);
      vHash = fnv1aUpdate(vHash, qz & 0xff);
      vHash = fnv1aUpdate(vHash, (qz >> 8) & 0xff);
    }

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    let matTag = 'none';
    if (mat) {
      const col = (mat as THREE.MeshToonMaterial).color?.getHexString?.() ?? 'nocolor';
      const op = Math.round(((mat as THREE.Material).opacity ?? 1) * 100);
      const tex = (mat as THREE.MeshToonMaterial).map;
      const texKey = tex?.userData?.cacheKey ?? (tex ? `tex:${tex.uuid.slice(0, 6)}` : 'nomap');
      matTag = `${mat.type}:${col}:${op}:${mat.side}:${texKey}`;
    }

    parts.push(`${obj.name}|${pos.count}|${vHash.toString(16)}|${matTag}`);
  });

  const min: [number, number, number] = box.isEmpty()
    ? [0, 0, 0]
    : [
        Math.round(box.min.x * 1000) / 1000,
        Math.round(box.min.y * 1000) / 1000,
        Math.round(box.min.z * 1000) / 1000,
      ];
  const max: [number, number, number] = box.isEmpty()
    ? [0, 0, 0]
    : [
        Math.round(box.max.x * 1000) / 1000,
        Math.round(box.max.y * 1000) / 1000,
        Math.round(box.max.z * 1000) / 1000,
      ];

  const signature = hashString(`${meshCount}|${vertexCount}|${min.join(',')}|${max.join(',')}|${parts.join(';')}`);
  return { signature, meshCount, vertexCount, triangleCount, bboxMin: min, bboxMax: max };
}

function getMaterialRgb(mat: THREE.Material | THREE.Material[]): [number, number, number] {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (!m) return [180, 180, 180];
  const anyM = m as THREE.MeshToonMaterial & { uniforms?: Record<string, { value: unknown }> };
  if (anyM.color instanceof THREE.Color) {
    return [
      Math.round(anyM.color.r * 255),
      Math.round(anyM.color.g * 255),
      Math.round(anyM.color.b * 255),
    ];
  }
  if (anyM.uniforms?.uColor?.value instanceof THREE.Color) {
    const c = anyM.uniforms.uColor.value;
    return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
  }
  return [31, 26, 24];
}

function sampleTexturePixel(
  tex: THREE.Texture | null | undefined,
  u: number,
  v: number
): [number, number, number] | null {
  if (!tex) return null;
  const img = tex.image as
    | { width?: number; height?: number; data?: Uint8Array | Uint8ClampedArray }
    | undefined;
  if (!img || !img.data || !img.width || !img.height) return null;
  const uu = ((u % 1) + 1) % 1;
  const vv = ((v % 1) + 1) % 1;
  const x = Math.min(img.width - 1, Math.floor(uu * img.width));
  const y = Math.min(img.height - 1, Math.floor(vv * img.height));
  const idx = (y * img.width + x) * 4;
  return [img.data[idx] ?? 255, img.data[idx + 1] ?? 255, img.data[idx + 2] ?? 255];
}

function buildCamera(preset: RasterCameraPreset): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(preset.fov, preset.width / preset.height, 0.1, 60);
  cam.position.set(preset.position[0], preset.position[1], preset.position[2]);
  cam.lookAt(preset.target[0], preset.target[1], preset.target[2]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/**
 * Deterministic CPU z-buffered triangle rasterizer.
 * Renders a real Three.js character mesh hierarchy from any PerspectiveCamera preset.
 */
export function renderColorBuffer(
  root: THREE.Object3D,
  preset: RasterCameraPreset = RASTER_PRESETS.fullBody,
  options?: {
    normalizeHeightTo?: number;
    bgRgb?: readonly [number, number, number];
    excludeOutlines?: boolean;
    silhouetteOnly?: boolean;
  }
): ColorBuffer {
  root.updateMatrixWorld(true);
  const { width, height } = preset;
  const silhouetteOnly = options?.silhouetteOnly === true;
  const rgb = silhouetteOnly ? new Uint8Array(0) : new Uint8Array(width * height * 3);
  const mask = new Uint8Array(width * height);
  const zbuf = new Float32Array(width * height);
  zbuf.fill(Infinity);

  if (!silhouetteOnly) {
    const bg = options?.bgRgb ?? [26, 22, 20];
    for (let i = 0; i < width * height; i++) {
      rgb[i * 3] = bg[0];
      rgb[i * 3 + 1] = bg[1];
      rgb[i * 3 + 2] = bg[2];
    }
  }

  // Optional height normalization (used for C6 silhouette IoU at same normalized height)
  const normMatrix = new THREE.Matrix4();
  if (options?.normalizeHeightTo) {
    const box = new THREE.Box3();
    const tmp = new THREE.Vector3();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!isObjectVisibleInHierarchy(obj) || !isMeshIncludedForSilhouette(obj)) return;
      const pos = (obj.geometry as THREE.BufferGeometry).getAttribute('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 128))) {
        tmp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        box.expandByPoint(tmp);
      }
    });
    const sizeY = Math.max(0.1, box.max.y - box.min.y);
    const scale = options.normalizeHeightTo / sizeY;
    const cx = (box.min.x + box.max.x) * 0.5;
    const cz = (box.min.z + box.max.z) * 0.5;
    normMatrix
      .makeTranslation(-cx * scale, -box.min.y * scale, -cz * scale)
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  }

  const cam = buildCamera(preset);
  const vpMatrix = new THREE.Matrix4().multiplyMatrices(
    cam.projectionMatrix,
    cam.matrixWorldInverse
  );

  const lightDir = new THREE.Vector3(0.45, 0.72, 0.55).normalize();
  const aW = new THREE.Vector3();
  const bW = new THREE.Vector3();
  const cW = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();
  const aP = new THREE.Vector4();
  const bP = new THREE.Vector4();
  const cP = new THREE.Vector4();
  const mvp = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();

  const halfW = width * 0.5;
  const halfH = height * 0.5;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isObjectVisibleInHierarchy(obj) || !isMeshIncludedForSilhouette(obj)) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const isBackSide = mat.side === THREE.BackSide;
    if (options?.excludeOutlines && (isBackSide || obj.name.toLowerCase().includes('outline'))) {
      return;
    }

    const geom = obj.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position');
    if (!pos) return;
    const uvAttr = geom.getAttribute('uv');
    const index = geom.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

    worldMat.multiplyMatrices(normMatrix, obj.matrixWorld);
    mvp.multiplyMatrices(vpMatrix, worldMat);

    const [mr, mg, mb] = getMaterialRgb(mat);
    const tex = (mat as THREE.MeshToonMaterial).map;

    if (silhouetteOnly) {
      const me = mvp.elements;
      const m0 = me[0]!, m1 = me[1]!, m3 = me[3]!;
      const m4 = me[4]!, m5 = me[5]!, m7 = me[7]!;
      const m8 = me[8]!, m9 = me[9]!, m11 = me[11]!;
      const m12 = me[12]!, m13 = me[13]!, m15 = me[15]!;
      const pArr = pos.array as ArrayLike<number>;
      const iArr = index ? (index.array as ArrayLike<number>) : null;
      const sideMode = mat.side;

      for (let t = 0; t < triCount; t++) {
        const t3 = t * 3;
        const i0 = (iArr ? iArr[t3]! : t3) * 3;
        const i1 = (iArr ? iArr[t3 + 1]! : t3 + 1) * 3;
        const i2 = (iArr ? iArr[t3 + 2]! : t3 + 2) * 3;

        const x0 = pArr[i0]!, y0 = pArr[i0 + 1]!, z0 = pArr[i0 + 2]!;
        const w0c = m3 * x0 + m7 * y0 + m11 * z0 + m15;
        if (w0c <= 0.05) continue;

        const x1 = pArr[i1]!, y1 = pArr[i1 + 1]!, z1 = pArr[i1 + 2]!;
        const w1c = m3 * x1 + m7 * y1 + m11 * z1 + m15;
        if (w1c <= 0.05) continue;

        const x2 = pArr[i2]!, y2 = pArr[i2 + 1]!, z2 = pArr[i2 + 2]!;
        const w2c = m3 * x2 + m7 * y2 + m11 * z2 + m15;
        if (w2c <= 0.05) continue;

        const ax = ((m0 * x0 + m4 * y0 + m8 * z0 + m12) / w0c) * halfW + halfW;
        const ay = (-(m1 * x0 + m5 * y0 + m9 * z0 + m13) / w0c) * halfH + halfH;
        const bx = ((m0 * x1 + m4 * y1 + m8 * z1 + m12) / w1c) * halfW + halfW;
        const by = (-(m1 * x1 + m5 * y1 + m9 * z1 + m13) / w1c) * halfH + halfH;
        const cx = ((m0 * x2 + m4 * y2 + m8 * z2 + m12) / w2c) * halfW + halfW;
        const cy = (-(m1 * x2 + m5 * y2 + m9 * z2 + m13) / w2c) * halfH + halfH;

        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (area > -1e-4 && area < 1e-4) continue;
        if (sideMode === THREE.FrontSide && area > 0) continue;
        if (sideMode === THREE.BackSide && area < 0) continue;

        const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
        const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
        const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
        if (minX > maxX || minY > maxY) continue;

        const invArea = 1 / area;
        for (let py = minY; py <= maxY; py++) {
          const y = py + 0.5;
          const rowOff = py * width;
          for (let px = minX; px <= maxX; px++) {
            const x = px + 0.5;
            const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) * invArea;
            if (w0 < -1e-4) continue;
            const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) * invArea;
            if (w1 < -1e-4 || 1 - w0 - w1 < -1e-4) continue;
            mask[rowOff + px] = 1;
          }
        }
      }
      return;
    }

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      aW.fromBufferAttribute(pos, i0).applyMatrix4(worldMat);
      bW.fromBufferAttribute(pos, i1).applyMatrix4(worldMat);
      cW.fromBufferAttribute(pos, i2).applyMatrix4(worldMat);

      aP.set(aW.x, aW.y, aW.z, 1).applyMatrix4(vpMatrix);
      bP.set(bW.x, bW.y, bW.z, 1).applyMatrix4(vpMatrix);
      cP.set(cW.x, cW.y, cW.z, 1).applyMatrix4(vpMatrix);

      if (aP.w <= 0.05 || bP.w <= 0.05 || cP.w <= 0.05) continue;

      const ax = (aP.x / aP.w) * halfW + halfW;
      const ay = (-aP.y / aP.w) * halfH + halfH;
      const az = aP.z / aP.w;

      const bx = (bP.x / bP.w) * halfW + halfW;
      const by = (-bP.y / bP.w) * halfH + halfH;
      const bz = bP.z / bP.w;

      const cx = (cP.x / cP.w) * halfW + halfW;
      const cy = (-cP.y / cP.w) * halfH + halfH;
      const cz = cP.z / cP.w;

      // Signed area in screen space (y-down -> front faces have negative area)
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-4) continue;
      if (mat.side === THREE.FrontSide && area > 0) continue;
      if (mat.side === THREE.BackSide && area < 0) continue;

      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      if (minX > maxX || minY > maxY) continue;

      const invArea = 1 / area;

      // 3-band toon shading factor
      ab.subVectors(bW, aW);
      ac.subVectors(cW, aW);
      faceNormal.crossVectors(ab, ac).normalize();
      const ndotl = isBackSide ? 0.25 : Math.max(0, faceNormal.dot(lightDir));
      const band = isBackSide ? 1.0 : ndotl > 0.68 ? 1.04 : ndotl > 0.32 ? 0.84 : 0.64;

      const u0 = uvAttr ? uvAttr.getX(i0) : 0;
      const v0 = uvAttr ? uvAttr.getY(i0) : 0;
      const u1 = uvAttr ? uvAttr.getX(i1) : 0;
      const v1 = uvAttr ? uvAttr.getY(i1) : 0;
      const u2 = uvAttr ? uvAttr.getX(i2) : 0;
      const v2 = uvAttr ? uvAttr.getY(i2) : 0;

      for (let py = minY; py <= maxY; py++) {
        const y = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const x = px + 0.5;
          const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) * invArea;
          const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) * invArea;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

          const z = w0 * az + w1 * bz + w2 * cz;
          const idx = py * width + px;
          if (z < zbuf[idx]!) {
            zbuf[idx] = z;
            mask[idx] = 1;
            let tr = mr;
            let tg = mg;
            let tb = mb;
            if (tex && uvAttr) {
              const s = sampleTexturePixel(tex, w0 * u0 + w1 * u1 + w2 * u2, w0 * v0 + w1 * v1 + w2 * v2);
              if (s) {
                tr = Math.round((tr * s[0]) / 255);
                tg = Math.round((tg * s[1]) / 255);
                tb = Math.round((tb * s[2]) / 255);
              }
            }
            rgb[idx * 3] = Math.min(255, Math.round(tr * band));
            rgb[idx * 3 + 1] = Math.min(255, Math.round(tg * band));
            rgb[idx * 3 + 2] = Math.min(255, Math.round(tb * band));
          }
        }
      }
    }
  });

  return { width, height, rgb, mask };
}

export function renderSilhouette(
  root: THREE.Object3D,
  preset: RasterCameraPreset = RASTER_PRESETS.fullBody,
  options?: { normalizeHeightTo?: number }
): SilhouetteMask {
  const buf = renderColorBuffer(root, preset, {
    normalizeHeightTo: options?.normalizeHeightTo,
    excludeOutlines: false,
    silhouetteOnly: true,
  });
  let foregroundCount = 0;
  for (let i = 0; i < buf.mask.length; i++) {
    if (buf.mask[i]) foregroundCount++;
  }
  return {
    width: buf.width,
    height: buf.height,
    mask: buf.mask,
    foregroundCount,
  };
}

/**
 * Silhouette XOR percentage over union of foreground pixels:
 * 100 * |A Δ B| / |A ∪ B| = (1 - IoU) * 100.
 */
export function xorPct(a: SilhouetteMask, b: SilhouetteMask): number {
  let xor = 0;
  let union = 0;
  const len = Math.min(a.mask.length, b.mask.length);
  for (let i = 0; i < len; i++) {
    const ma = a.mask[i]! > 0;
    const mb = b.mask[i]! > 0;
    if (ma || mb) union++;
    if (ma !== mb) xor++;
  }
  if (union === 0) return 0;
  return Number(((xor / union) * 100).toFixed(2));
}

/**
 * Silhouette Intersection over Union (0..1) for Gate C6 (IoU <= 0.85).
 */
export function silhouetteIoU(a: SilhouetteMask, b: SilhouetteMask): number {
  let inter = 0;
  let union = 0;
  const len = Math.min(a.mask.length, b.mask.length);
  for (let i = 0; i < len; i++) {
    const ma = a.mask[i]! > 0;
    const mb = b.mask[i]! > 0;
    if (ma || mb) union++;
    if (ma && mb) inter++;
  }
  if (union === 0) return 1;
  return Number((inter / union).toFixed(4));
}

/**
 * Color pixel difference percentage over the union foreground region (or full frame).
 */
export function colorDiffPct(a: ColorBuffer, b: ColorBuffer, threshold = 8): number {
  let changed = 0;
  let total = 0;
  const len = Math.min(a.mask.length, b.mask.length);
  for (let i = 0; i < len; i++) {
    if (!a.mask[i] && !b.mask[i]) continue;
    total++;
    const dr = Math.abs(a.rgb[i * 3]! - b.rgb[i * 3]!);
    const dg = Math.abs(a.rgb[i * 3 + 1]! - b.rgb[i * 3 + 1]!);
    const db = Math.abs(a.rgb[i * 3 + 2]! - b.rgb[i * 3 + 2]!);
    if (Math.max(dr, dg, db) >= threshold) {
      changed++;
    }
  }
  if (total === 0) return 0;
  return Number(((changed / total) * 100).toFixed(2));
}

/**
 * Computes multi-angle max silhouette XOR (front + 3/4 + side) to catch changes
 * visible from front OR side/3-quarter (e.g. lean, backpack, cheek, footwear).
 */
export function maxMultiViewXorPct(rootA: THREE.Object3D, rootB: THREE.Object3D): {
  frontXor: number;
  threeQuarterXor: number;
  sideXor: number;
  maxXor: number;
} {
  const frontXor = xorPct(
    renderSilhouette(rootA, RASTER_PRESETS.fullBody),
    renderSilhouette(rootB, RASTER_PRESETS.fullBody)
  );
  const threeQuarterXor = xorPct(
    renderSilhouette(rootA, RASTER_PRESETS.threeQuarter),
    renderSilhouette(rootB, RASTER_PRESETS.threeQuarter)
  );
  const sideXor = xorPct(
    renderSilhouette(rootA, RASTER_PRESETS.sideProfile),
    renderSilhouette(rootB, RASTER_PRESETS.sideProfile)
  );
  return {
    frontXor,
    threeQuarterXor,
    sideXor,
    maxXor: Math.max(frontXor, threeQuarterXor, sideXor),
  };
}
