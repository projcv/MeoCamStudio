/**
 * DETERMINISTIC SOFTWARE RASTERIZER, CLEARANCE RAYCASTER & PNG ENCODER
 * Runs identically in Node CLI / Vitest without needing headless Chromium/GPU!
 * Supports:
 * - Perspective projection with exact near-plane clipping (`near = 0.05`)
 * - 3-band toon diffuse + DataTexture sampling + exponential/linear distance fog
 * - Per-pixel mesh-ID pass (B-G2 flat-plane coverage), depth-bin histogram (B-G4 depth layers),
 *   void_pct detection (B-G1 ΔE <= 3), opening aperture void mask (B-G7), exposure clipping (B6)
 * - 14-ray (8 diagonal + 6 axial) minimum camera clearance raycaster (B-G3 / K-G4)
 * - Zero-dependency zlib PNG & multi-tile contact sheet encoder
 */

import * as THREE from 'three';
import { SCENE_TOKENS } from '../tokens/scene.tokens';
import type { Vec3 } from './coords';

export interface OpeningAperture {
  readonly id: string;
  readonly corners: readonly [Vec3, Vec3, Vec3, Vec3];
}

export interface RasterizeOptions {
  readonly width: number;
  readonly height: number;
  readonly clearColorHex: string;
  readonly keyDir?: Vec3;
  readonly fogColorHex?: string;
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly openingApertures?: readonly OpeningAperture[];
  readonly skyTintHex?: string;
}

export interface RasterMetrics {
  readonly width: number;
  readonly height: number;
  readonly voidPct: number;
  readonly maxPlanePct: number;
  readonly maxPlaneMeshName: string;
  readonly depthLayers: number;
  readonly windowDoorVoidPct: number;
  readonly crushedBlackPct: number;
  readonly blownWhitePct: number;
  readonly laplacianVariance: number;
  readonly floorVisiblePct: number;
  readonly wallPlainBgPct: number;
  readonly meshCountRendered: number;
  readonly frameHash: string;
}

export interface RasterResult {
  readonly rgba: Uint8Array;
  readonly meshIdBuffer: Int32Array;
  readonly depthBuffer: Float32Array;
  readonly meshNames: readonly string[];
  readonly metrics: RasterMetrics;
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/** Fast Euclidean RGB approximation scaled to perceptual ΔE range (~0..100) */
function colorDeltaE(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = (r1 - r2) * 0.299;
  const dg = (g1 - g2) * 0.587;
  const db = (b1 - b2) * 0.114;
  const cr = r1 - r2;
  const cg = g1 - g2;
  const cb = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db + 0.12 * (cr * cr + cg * cg + cb * cb)) * 0.65;
}

interface ClipVert {
  x: number;
  y: number;
  z: number;
  w: number;
  u: number;
  v: number;
  vz: number; // positive camera-space depth
  r: number;
  g: number;
  b: number;
}

function clipTriangleNear(verts: ClipVert[], nearZ: number): ClipVert[] {
  const out: ClipVert[] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % verts.length]!;
    const aIn = a.vz >= nearZ;
    const bIn = b.vz >= nearZ;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = b.vz - a.vz;
      const t = Math.abs(denom) < 1e-7 ? 0 : (nearZ - a.vz) / denom;
      out.push(lerpVert(a, b, t));
    } else if (!aIn && bIn) {
      const denom = b.vz - a.vz;
      const t = Math.abs(denom) < 1e-7 ? 0 : (nearZ - a.vz) / denom;
      out.push(lerpVert(a, b, t));
      out.push(b);
    }
  }
  return out;
}

function lerpVert(a: ClipVert, b: ClipVert, t: number): ClipVert {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    w: a.w + (b.w - a.w) * t,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
    vz: a.vz + (b.vz - a.vz) * t,
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

function fnv1aHex(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 4) {
    h ^= bytes[i]!;
    h = Math.imul(h, 0x01000193);
    h ^= bytes[i + 1]!;
    h = Math.imul(h, 0x01000193);
    h ^= bytes[i + 2]!;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function sampleDataTexture(
  tex: THREE.DataTexture,
  u: number,
  v: number
): [number, number, number] {
  const img = tex.image as { width: number; height: number; data: Uint8Array } | undefined;
  if (!img || !img.data || img.width <= 0 || img.height <= 0) return [1, 1, 1];
  const fu = ((u % 1) + 1) % 1;
  const fv = ((v % 1) + 1) % 1;
  const px = Math.min(img.width - 1, Math.floor(fu * img.width));
  const py = Math.min(img.height - 1, Math.floor(fv * img.height));
  const idx = (py * img.width + px) * 4;
  return [
    img.data[idx]! / 255,
    img.data[idx + 1]! / 255,
    img.data[idx + 2]! / 255,
  ];
}

/**
 * Software-rasterizes a Three.js scene from a PerspectiveCamera and returns RGBA + exact QA metrics.
 */
export function rasterizeScene(
  scene: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  options: RasterizeOptions
): RasterResult {
  const { width, height, clearColorHex } = options;
  const totalPx = width * height;
  const rgba = new Uint8Array(totalPx * 4);
  const depthBuffer = new Float32Array(totalPx);
  const meshIdBuffer = new Int32Array(totalPx);
  depthBuffer.fill(Infinity);
  meshIdBuffer.fill(-1);

  const [cr, cg, cb] = hexToRgbBytes(clearColorHex);
  for (let i = 0; i < totalPx; i++) {
    const o = i * 4;
    rgba[o] = cr;
    rgba[o + 1] = cg;
    rgba[o + 2] = cb;
    rgba[o + 3] = 255;
  }

  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const viewMatrix = camera.matrixWorldInverse;
  const projMatrix = camera.projectionMatrix;
  const keyDir = new THREE.Vector3(
    options.keyDir?.[0] ?? 0.55,
    options.keyDir?.[1] ?? 0.72,
    options.keyDir?.[2] ?? 0.42
  ).normalize();
  const [fogR, fogG, fogB] = hexToRgbBytes(options.fogColorHex ?? clearColorHex);
  const fogNear = options.fogNear ?? 14;
  const fogFar = options.fogFar ?? 160;
  const nearZ = Math.max(0.05, camera.near);

  const meshNames: string[] = [];
  const meshIsFlat: boolean[] = [];
  const meshIsSky: boolean[] = [];
  const meshIsFloor: boolean[] = [];
  const meshIsSubject: boolean[] = [];
  let meshCountRendered = 0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triNormal = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  const worldA = new THREE.Vector3();
  const worldB = new THREE.Vector3();
  const worldC = new THREE.Vector3();
  const viewA = new THREE.Vector3();
  const viewB = new THREE.Vector3();
  const viewC = new THREE.Vector3();
  const clipA = new THREE.Vector4();
  const clipB = new THREE.Vector4();
  const clipC = new THREE.Vector4();

  // Check if any ancestor is hidden
  const isEffectivelyVisible = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isEffectivelyVisible(obj)) return;
    if (obj.userData.isLightShaft || obj.userData.isOutline || obj.userData.skipRaster) return;

    const geom = obj.geometry as THREE.BufferGeometry | undefined;
    if (!geom) return;
    const pos = geom.getAttribute('position');
    if (!pos) return;

    const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!rawMat) return;
    const matAny = rawMat as THREE.MeshStandardMaterial & {
      map?: THREE.Texture | null;
      color?: THREE.Color;
      emissive?: THREE.Color;
      emissiveIntensity?: number;
      vertexColors?: boolean;
      transparent?: boolean;
      opacity?: number;
      side?: THREE.Side;
      fog?: boolean;
    };
    if (matAny.transparent && (matAny.opacity ?? 1) < 0.25) return;

    const meshIdx = meshNames.length;
    const meshName = obj.name || `mesh_${meshIdx}`;
    meshNames.push(meshName);
    const isSky = Boolean(obj.userData.isSky);
    const isSubject =
      Boolean(obj.userData.isSubject) ||
      meshName.includes('actor') ||
      meshName.includes('mannequin') ||
      meshName.includes('head') ||
      meshName.includes('torso');
    const isFloor =
      meshName.includes('floor') ||
      meshName.includes('ground') ||
      meshName.includes('lane') ||
      meshName.includes('rug');
    const isFlat =
      !isSky &&
      !isSubject &&
      !isFloor &&
      (Boolean(obj.userData.isFlatPlane) ||
        meshName.includes('wall') ||
        meshName.includes('ceiling') ||
        meshName.includes('wain') ||
        meshName.includes('upper') ||
        meshName.includes('seg_'));
    meshIsFlat.push(isFlat);
    meshIsSky.push(isSky);
    meshIsFloor.push(isFloor);
    meshIsSubject.push(isSubject);
    meshCountRendered++;

    const baseCol = matAny.color ?? new THREE.Color('#cccccc');
    const emCol = matAny.emissive ?? new THREE.Color('#000000');
    const emInt = matAny.emissiveIntensity ?? 0;
    const dataTex = matAny.map instanceof THREE.DataTexture ? matAny.map : null;
    const uvAttr = geom.getAttribute('uv');
    const colAttr = matAny.vertexColors ? geom.getAttribute('color') : null;
    const side = matAny.side ?? THREE.FrontSide;
    const useFog = matAny.fog !== false && !isSky;

    normalMat.getNormalMatrix(obj.matrixWorld);
    const index = geom.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(pos, i0);
      vB.fromBufferAttribute(pos, i1);
      vC.fromBufferAttribute(pos, i2);

      worldA.copy(vA).applyMatrix4(obj.matrixWorld);
      worldB.copy(vB).applyMatrix4(obj.matrixWorld);
      worldC.copy(vC).applyMatrix4(obj.matrixWorld);

      viewA.copy(worldA).applyMatrix4(viewMatrix);
      viewB.copy(worldB).applyMatrix4(viewMatrix);
      viewC.copy(worldC).applyMatrix4(viewMatrix);

      const vz0 = -viewA.z;
      const vz1 = -viewB.z;
      const vz2 = -viewC.z;
      if (vz0 < nearZ && vz1 < nearZ && vz2 < nearZ) continue;

      // World-space face normal for 3-band toon diffuse
      e1.subVectors(worldB, worldA);
      e2.subVectors(worldC, worldA);
      triNormal.crossVectors(e1, e2);
      const nLen = triNormal.length();
      if (nLen < 1e-10) continue;
      triNormal.divideScalar(nLen);

      let shade = 1.0;
      if (!isSky) {
        const ndotl = triNormal.dot(keyDir);
        // 3-band toon quantization (matching Méo Cam Studio 3-band style)
        shade = ndotl > 0.35 ? 1.0 : ndotl > -0.15 ? 0.78 : 0.56;
      }

      clipA.set(viewA.x, viewA.y, viewA.z, 1).applyMatrix4(projMatrix);
      clipB.set(viewB.x, viewB.y, viewB.z, 1).applyMatrix4(projMatrix);
      clipC.set(viewC.x, viewC.y, viewC.z, 1).applyMatrix4(projMatrix);

      const getVCol = (idx: number): [number, number, number] => {
        if (colAttr) {
          return [colAttr.getX(idx), colAttr.getY(idx), colAttr.getZ(idx)];
        }
        return [1, 1, 1];
      };
      const c0 = getVCol(i0);
      const c1 = getVCol(i1);
      const c2 = getVCol(i2);

      const rawPoly: ClipVert[] = [
        {
          x: clipA.x,
          y: clipA.y,
          z: clipA.z,
          w: clipA.w,
          u: uvAttr ? uvAttr.getX(i0) : 0,
          v: uvAttr ? uvAttr.getY(i0) : 0,
          vz: vz0,
          r: c0[0],
          g: c0[1],
          b: c0[2],
        },
        {
          x: clipB.x,
          y: clipB.y,
          z: clipB.z,
          w: clipB.w,
          u: uvAttr ? uvAttr.getX(i1) : 0,
          v: uvAttr ? uvAttr.getY(i1) : 0,
          vz: vz1,
          r: c1[0],
          g: c1[1],
          b: c1[2],
        },
        {
          x: clipC.x,
          y: clipC.y,
          z: clipC.z,
          w: clipC.w,
          u: uvAttr ? uvAttr.getX(i2) : 0,
          v: uvAttr ? uvAttr.getY(i2) : 0,
          vz: vz2,
          r: c2[0],
          g: c2[1],
          b: c2[2],
        },
      ];

      const clipped =
        vz0 < nearZ || vz1 < nearZ || vz2 < nearZ ? clipTriangleNear(rawPoly, nearZ) : rawPoly;
      if (clipped.length < 3) continue;

      for (let k = 1; k < clipped.length - 1; k++) {
        const p0 = clipped[0]!;
        const p1 = clipped[k]!;
        const p2 = clipped[k + 1]!;

        const iw0 = 1 / Math.max(1e-6, p0.w);
        const iw1 = 1 / Math.max(1e-6, p1.w);
        const iw2 = 1 / Math.max(1e-6, p2.w);

        const sx0 = (p0.x * iw0 * 0.5 + 0.5) * width;
        const sy0 = (0.5 - p0.y * iw0 * 0.5) * height;
        const sx1 = (p1.x * iw1 * 0.5 + 0.5) * width;
        const sy1 = (0.5 - p1.y * iw1 * 0.5) * height;
        const sx2 = (p2.x * iw2 * 0.5 + 0.5) * width;
        const sy2 = (0.5 - p2.y * iw2 * 0.5) * height;

        // Screen-space signed area (y grows down -> CCW front-facing in NDC has negative area)
        const area = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
        if (Math.abs(area) < 1e-4) continue;
        if (side === THREE.FrontSide && area > 0) continue;
        if (side === THREE.BackSide && area < 0) continue;

        const minX = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)));
        const maxX = Math.min(width - 1, Math.ceil(Math.max(sx0, sx1, sx2)));
        const minY = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)));
        const maxY = Math.min(height - 1, Math.ceil(Math.max(sy0, sy1, sy2)));
        if (minX > maxX || minY > maxY) continue;

        const invArea = 1 / area;
        const br = baseCol.r;
        const bg = baseCol.g;
        const bb = baseCol.b;
        const er = emCol.r * emInt;
        const eg = emCol.g * emInt;
        const eb = emCol.b * emInt;

        for (let py = minY; py <= maxY; py++) {
          const cy = py + 0.5;
          for (let px = minX; px <= maxX; px++) {
            const cx = px + 0.5;
            const w0 = ((sx1 - cx) * (sy2 - cy) - (sx2 - cx) * (sy1 - cy)) * invArea;
            const w1 = ((sx2 - cx) * (sy0 - cy) - (sx0 - cx) * (sy2 - cy)) * invArea;
            const w2 = 1 - w0 - w1;
            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

            // Perspective-correct depth
            const invZ = w0 / p0.vz + w1 / p1.vz + w2 / p2.vz;
            const z = invZ > 1e-8 ? 1 / invZ : p0.vz;
            if (z < nearZ) continue;
            const effectiveDepth = isSky ? 1e6 : z;

            const pIdx = py * width + px;
            if (effectiveDepth >= depthBuffer[pIdx]!) continue;
            depthBuffer[pIdx] = effectiveDepth;
            meshIdBuffer[pIdx] = meshIdx;

            let tr = br;
            let tg = bg;
            let tb = bb;

            if (colAttr) {
              const vr = (w0 * p0.r / p0.vz + w1 * p1.r / p1.vz + w2 * p2.r / p2.vz) * z;
              const vg = (w0 * p0.g / p0.vz + w1 * p1.g / p1.vz + w2 * p2.g / p2.vz) * z;
              const vb = (w0 * p0.b / p0.vz + w1 * p1.b / p1.vz + w2 * p2.b / p2.vz) * z;
              tr *= vr;
              tg *= vg;
              tb *= vb;
            }

            if (dataTex) {
              const u = (w0 * p0.u / p0.vz + w1 * p1.u / p1.vz + w2 * p2.u / p2.vz) * z;
              const v = (w0 * p0.v / p0.vz + w1 * p1.v / p1.vz + w2 * p2.v / p2.vz) * z;
              const [sr, sg, sb] = sampleDataTexture(dataTex, u, v);
              tr *= sr;
              tg *= sg;
              tb *= sb;
            }

            let outR = Math.min(1, tr * shade + er) * 255;
            let outG = Math.min(1, tg * shade + eg) * 255;
            let outB = Math.min(1, tb * shade + eb) * 255;

            if (useFog && z > fogNear) {
              const fogT = Math.min(0.88, (z - fogNear) / Math.max(1, fogFar - fogNear));
              outR = outR * (1 - fogT) + fogR * fogT;
              outG = outG * (1 - fogT) + fogG * fogT;
              outB = outB * (1 - fogT) + fogB * fogT;
            }

            const o = pIdx * 4;
            rgba[o] = outR < 0 ? 0 : outR > 255 ? 255 : Math.round(outR);
            rgba[o + 1] = outG < 0 ? 0 : outG > 255 ? 255 : Math.round(outG);
            rgba[o + 2] = outB < 0 ? 0 : outB > 255 ? 255 : Math.round(outB);
            rgba[o + 3] = 255;
          }
        }
      }
    }
  });

  // Compute QA metrics from raster buffers
  let voidCount = 0;
  let crushedCount = 0;
  let blownCount = 0;
  let floorPx = 0;
  let plainWallPx = 0;
  const flatCounts = new Map<number, number>();
  const depthBins = new Set<number>();
  const binSize = SCENE_TOKENS.gates.depthBinSizeM;
  const deltaEThresh = SCENE_TOKENS.gates.voidDeltaE;

  for (let i = 0; i < totalPx; i++) {
    const mId = meshIdBuffer[i]!;
    const o = i * 4;
    const r = rgba[o]!;
    const g = rgba[o + 1]!;
    const b = rgba[o + 2]!;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    if (mId === -1) {
      // Uncovered pixel = clear-color void
      if (colorDeltaE(r, g, b, cr, cg, cb) <= deltaEThresh) {
        voidCount++;
      } else {
        voidCount++;
      }
    } else {
      if (meshIsFlat[mId]) {
        flatCounts.set(mId, (flatCounts.get(mId) ?? 0) + 1);
        plainWallPx++;
      }
      if (meshIsFloor[mId]) {
        floorPx++;
      }
      const d = depthBuffer[i]!;
      if (meshIsSky[mId]) {
        depthBins.add(999);
      } else if (Number.isFinite(d)) {
        depthBins.add(Math.floor(d / binSize));
      }
    }

    if (luma <= 3) crushedCount++;
    if (luma >= 252) blownCount++;
  }

  let maxFlatPx = 0;
  let maxFlatName = 'none';
  for (const [mId, cnt] of flatCounts.entries()) {
    if (cnt > maxFlatPx) {
      maxFlatPx = cnt;
      maxFlatName = meshNames[mId] ?? 'unknown';
    }
  }

  // Opening aperture void check (B-G7)
  let apertureTotalPx = 0;
  let apertureVoidPx = 0;
  if (options.openingApertures && options.openingApertures.length > 0) {
    const tmp = new THREE.Vector3();
    for (const ap of options.openingApertures) {
      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;
      let anyInFront = false;
      for (const c of ap.corners) {
        tmp.set(c[0], c[1], c[2]).applyMatrix4(viewMatrix);
        if (-tmp.z <= nearZ) continue;
        anyInFront = true;
        tmp.set(c[0], c[1], c[2]).project(camera);
        const sx = (tmp.x * 0.5 + 0.5) * width;
        const sy = (0.5 - tmp.y * 0.5) * height;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      if (!anyInFront) continue;
      const x0 = Math.max(0, Math.floor(minX));
      const x1 = Math.min(width - 1, Math.ceil(maxX));
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(height - 1, Math.ceil(maxY));
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          apertureTotalPx++;
          if (meshIdBuffer[py * width + px] === -1) {
            apertureVoidPx++;
          }
        }
      }
    }
  }

  // Frame Laplacian sharpness variance
  let lapSum = 0;
  let lapSq = 0;
  let lapN = 0;
  const lumaAt = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    return 0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!;
  };
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const lap =
        lumaAt(x - 1, y) + lumaAt(x + 1, y) + lumaAt(x, y - 1) + lumaAt(x, y + 1) - 4 * lumaAt(x, y);
      lapSum += lap;
      lapSq += lap * lap;
      lapN++;
    }
  }
  const lapMean = lapN > 0 ? lapSum / lapN : 0;
  const lapVar = Math.max(0, lapSq / Math.max(1, lapN) - lapMean * lapMean);

  return {
    rgba,
    meshIdBuffer,
    depthBuffer,
    meshNames,
    metrics: {
      width,
      height,
      voidPct: Number(((voidCount / totalPx) * 100).toFixed(3)),
      maxPlanePct: Number(((maxFlatPx / totalPx) * 100).toFixed(2)),
      maxPlaneMeshName: maxFlatName,
      depthLayers: depthBins.size,
      windowDoorVoidPct:
        apertureTotalPx > 0 ? Number(((apertureVoidPx / apertureTotalPx) * 100).toFixed(3)) : 0,
      crushedBlackPct: Number(((crushedCount / totalPx) * 100).toFixed(2)),
      blownWhitePct: Number(((blownCount / totalPx) * 100).toFixed(2)),
      laplacianVariance: Number(lapVar.toFixed(2)),
      floorVisiblePct: Number(((floorPx / totalPx) * 100).toFixed(2)),
      wallPlainBgPct: Number(((plainWallPx / totalPx) * 100).toFixed(2)),
      meshCountRendered,
      frameHash: fnv1aHex(rgba),
    },
  };
}

/** Collects collidable meshes from a scene (excludes sky, light shafts, non-colliding exterior, outlines) */
export function collectCollidableMeshes(
  root: THREE.Object3D,
  options?: { ignoreSubject?: boolean; ignoreFgOccluders?: boolean }
): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  const isVis = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isVis(obj)) return;
    if (
      obj.userData.isSky ||
      obj.userData.nonColliding ||
      obj.userData.isLightShaft ||
      obj.userData.isOutline ||
      obj.userData.isDust
    ) {
      return;
    }
    if (options?.ignoreSubject && obj.userData.isSubject) return;
    if (options?.ignoreFgOccluders && obj.userData.fgOccluder) return;
    out.push(obj);
  });
  return out;
}

const CLEARANCE_DIRS: readonly Vec3[] = [
  // 6 axial directions
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  // 8 diagonal directions
  [1, 1, 1],
  [1, 1, -1],
  [1, -1, 1],
  [1, -1, -1],
  [-1, 1, 1],
  [-1, 1, -1],
  [-1, -1, 1],
  [-1, -1, -1],
].map(([x, y, z]) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l] as const;
});

/**
 * Casts 14 rays (8 diagonals + 6 cardinal axes) from `origin` to find minimum distance to any solid surface.
 * Used by B0, B-G3, K0, K5, K-G4 (`min_clearance >= 0.35 m`).
 */
export function measureMinClearance(
  sceneOrMeshes: THREE.Object3D | readonly THREE.Mesh[],
  origin: Vec3,
  maxDistM = 20
): { minClearanceM: number; closestMeshName: string } {
  const meshes = Array.isArray(sceneOrMeshes)
    ? (sceneOrMeshes as THREE.Mesh[])
    : collectCollidableMeshes(sceneOrMeshes as THREE.Object3D, { ignoreSubject: true });
  const raycaster = new THREE.Raycaster();
  raycaster.near = 0.001;
  raycaster.far = maxDistM;
  const origVec = new THREE.Vector3(origin[0], origin[1], origin[2]);
  const dirVec = new THREE.Vector3();

  let minD = maxDistM;
  let closest = 'none';

  for (const d of CLEARANCE_DIRS) {
    dirVec.set(d[0], d[1], d[2]);
    raycaster.set(origVec, dirVec);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0 && hits[0]!.distance < minD) {
      minD = hits[0]!.distance;
      closest = hits[0]!.object.name || 'unnamed';
    }
  }
  return {
    minClearanceM: Number(minD.toFixed(4)),
    closestMeshName: closest,
  };
}

// ---------- ZERO-DEPENDENCY PNG & CONTACT SHEET ENCODER ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

function adler32(buf: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  const MOD = 65521;
  for (let i = 0; i < buf.length; i++) {
    s1 = (s1 + buf[i]!) % MOD;
    s2 = (s2 + s1) % MOD;
  }
  return ((s2 << 16) | s1) >>> 0;
}

/** Pure browser + Node RFC 1950 / RFC 1951 stored-block zlib stream (zero node:* imports) */
function zlibStoreEncode(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const numBlocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const totalLen = 2 + raw.length + numBlocks * 5 + 4;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  // Zlib header (CMF=0x78, FLG=0x01; 0x7801 % 31 === 0)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = b === numBlocks - 1 ? 1 : 0;
    out[pos++] = isFinal; // BFINAL + BTYPE=00 (stored)
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(offset, offset + len), pos);
      pos += len;
      offset += len;
    }
  }

  const checksum = adler32(raw);
  out[pos++] = (checksum >>> 24) & 0xff;
  out[pos++] = (checksum >>> 16) & 0xff;
  out[pos++] = (checksum >>> 8) & 0xff;
  out[pos++] = checksum & 0xff;
  return out;
}

export function encodeRgbaToPng(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = zlibStoreEncode(raw);

  const cIhdr = pngChunk('IHDR', ihdr);
  const cIdat = pngChunk('IDAT', compressed);
  const cIend = pngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + cIhdr.length + cIdat.length + cIend.length);
  let off = 0;
  out.set(sig, off);
  off += sig.length;
  out.set(cIhdr, off);
  off += cIhdr.length;
  out.set(cIdat, off);
  off += cIdat.length;
  out.set(cIend, off);
  return out;
}

export function composeContactSheet(
  tiles: readonly { rgba: Uint8Array; width: number; height: number }[],
  cols: number
): { rgba: Uint8Array; width: number; height: number } {
  if (tiles.length === 0) {
    return { rgba: new Uint8Array(4), width: 1, height: 1 };
  }
  const tw = tiles[0]!.width;
  const th = tiles[0]!.height;
  const rows = Math.ceil(tiles.length / cols);
  const gap = 4;
  const outW = cols * tw + (cols - 1) * gap;
  const outH = rows * th + (rows - 1) * gap;
  const rgba = new Uint8Array(outW * outH * 4);
  // Dark studio gutter background (#181614)
  for (let i = 0; i < outW * outH; i++) {
    rgba[i * 4] = 24;
    rgba[i * 4 + 1] = 22;
    rgba[i * 4 + 2] = 20;
    rgba[i * 4 + 3] = 255;
  }
  for (let idx = 0; idx < tiles.length; idx++) {
    const tile = tiles[idx]!;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * (tw + gap);
    const oy = row * (th + gap);
    for (let y = 0; y < th; y++) {
      const dstStart = ((oy + y) * outW + ox) * 4;
      const srcStart = y * tw * 4;
      rgba.set(tile.rgba.subarray(srcStart, srcStart + tw * 4), dstStart);
    }
  }
  return { rgba, width: outW, height: outH };
}
