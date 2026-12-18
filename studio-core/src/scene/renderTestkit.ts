/**
 * SCENE & CAMERA DETERMINISTIC RENDER TESTKIT (Pure Node CPU + PNG Encoder)
 * Zero WebGL / zero external binary dependency.
 * Features:
 *  - Perspective camera rasterizer with exact clip-space near-plane clipping (handles 220m ground & close walls!)
 *  - InstancedMesh support
 *  - Mesh ID pass (for max_plane_pct, subject_frame_fraction, face_visible_pct)
 *  - Linear depth pass in meters (for depth_layers in 5m bins)
 *  - Clear-color ΔE ≤ 3 void detection (void_pct & window_door_void_pct)
 *  - 14-ray (8 horizontal + 6 axis) Raycaster min_clearance
 *  - Pure Node PNG encoder (zlib.deflateSync + CRC32) + contact sheet builder
 */

import * as THREE from 'three';
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { SCENE_TOKENS } from './scene.tokens';
import { CAMERA_TOKENS } from '../camera/camera.tokens';

export interface SceneRenderOptions {
  readonly width: number;
  readonly height: number;
  readonly camera: THREE.PerspectiveCamera;
  readonly clearColorHex?: string;
  readonly fogColorHex?: string;
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly keyLightDir?: readonly [number, number, number];
  readonly keyLightColorHex?: string;
  readonly ambientStrength?: number;
  readonly hiddenMeshIds?: ReadonlySet<string>;
}

export interface MeshMeta {
  readonly idNum: number;
  readonly name: string;
  readonly isSubject: boolean;
  readonly isFace: boolean;
  readonly isFgOccluder: boolean;
  readonly isFlatPlane: boolean;
  readonly isOpeningVoidMarker: boolean;
  readonly isSkyOrExterior: boolean;
}

export interface RenderedSceneFrame {
  readonly width: number;
  readonly height: number;
  readonly rgb: Uint8Array;
  readonly meshIdBuf: Uint16Array; // 0 = clear/void
  readonly depthMeters: Float32Array; // Infinity = clear/void
  readonly meshTable: readonly MeshMeta[];
  readonly clearRgb: readonly [number, number, number];
  readonly frameHash: string;
}

export interface SceneFrameMetrics {
  readonly voidPct: number;
  readonly maxPlanePct: number;
  readonly maxPlaneName: string;
  readonly minClearanceM: number;
  readonly depthLayers: number;
  readonly depthHistogramBins: readonly number[];
  readonly windowDoorVoidPct: number;
  readonly blackOrBlownPct: number;
  readonly frameHash: string;
}

// --- CRC32 & PNG Encoder ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const len = data.length;
  const out = new Uint8Array(12 + len);
  const view = new DataView(out.buffer);
  view.setUint32(0, len, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  view.setUint32(8 + len, crc, false);
  return out;
}

export function encodeRgbToPng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0; // filter none
    const srcStart = y * width * 3;
    raw.set(rgb.subarray(srcStart, srcStart + width * 3), rowStart + 1);
  }
  const idat = deflateSync(raw, { level: 6 });

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', idat);
  const c3 = pngChunk('IEND', new Uint8Array(0));

  const total = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  total.set(sig, off); off += sig.length;
  total.set(c1, off); off += c1.length;
  total.set(c2, off); off += c2.length;
  total.set(c3, off);
  return total;
}

export function writeRgbPngFile(filePath: string, width: number, height: number, rgb: Uint8Array): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, encodeRgbToPng(width, height, rgb));
}

export function composeContactSheet(
  tiles: readonly { width: number; height: number; rgb: Uint8Array }[],
  cols: number,
  pad = 4,
  bgRgb: readonly [number, number, number] = [18, 16, 15]
): { width: number; height: number; rgb: Uint8Array } {
  if (tiles.length === 0) {
    return { width: 16, height: 16, rgb: new Uint8Array(16 * 16 * 3) };
  }
  const tw = tiles[0]!.width;
  const th = tiles[0]!.height;
  const rows = Math.ceil(tiles.length / cols);
  const width = cols * tw + (cols + 1) * pad;
  const height = rows * th + (rows + 1) * pad;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    rgb[i * 3] = bgRgb[0];
    rgb[i * 3 + 1] = bgRgb[1];
    rgb[i * 3 + 2] = bgRgb[2];
  }
  tiles.forEach((tile, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const ox = pad + c * (tw + pad);
    const oy = pad + r * (th + pad);
    for (let y = 0; y < Math.min(th, tile.height); y++) {
      const dst = ((oy + y) * width + ox) * 3;
      const src = y * tile.width * 3;
      rgb.set(tile.rgb.subarray(src, src + Math.min(tw, tile.width) * 3), dst);
    }
  });
  return { width, height, rgb };
}

// --- Color ΔE (CIE76 Lab) ---
function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE76(
  rgb1: readonly [number, number, number],
  rgb2: readonly [number, number, number]
): number {
  const [l1, a1, b1] = rgbToLab(rgb1[0], rgb1[1], rgb1[2]);
  const [l2, a2, b2] = rgbToLab(rgb2[0], rgb2[1], rgb2[2]);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function fnvHashBytes(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const step = Math.max(1, Math.floor(bytes.length / 8192));
  for (let i = 0; i < bytes.length; i += step) {
    const b = bytes[i]!;
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (b + (i & 0xff)) & 0xff;
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function isObjectVisibleInTree(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function hasAncestorTag(obj: THREE.Object3D, tag: string): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData?.[tag]) return true;
    cur = cur.parent;
  }
  return false;
}

const _tmpSrgbColor = new THREE.Color();

function getMatColorRgb(mat: THREE.Material): [number, number, number] {
  const anyM = mat as THREE.MeshToonMaterial & { uniforms?: Record<string, { value: unknown }> };
  if (anyM.color instanceof THREE.Color) {
    _tmpSrgbColor.copy(anyM.color).convertLinearToSRGB();
    return [
      Math.round(_tmpSrgbColor.r * 255),
      Math.round(_tmpSrgbColor.g * 255),
      Math.round(_tmpSrgbColor.b * 255),
    ];
  }
  if (anyM.uniforms?.uColor?.value instanceof THREE.Color) {
    _tmpSrgbColor.copy(anyM.uniforms.uColor.value).convertLinearToSRGB();
    return [
      Math.round(_tmpSrgbColor.r * 255),
      Math.round(_tmpSrgbColor.g * 255),
      Math.round(_tmpSrgbColor.b * 255),
    ];
  }
  return [140, 130, 120];
}

function sampleDataTexture(
  tex: THREE.Texture | null | undefined,
  u: number,
  v: number
): [number, number, number] | null {
  if (!tex) return null;
  const img = tex.image as
    | { width?: number; height?: number; data?: Uint8Array | Uint8ClampedArray }
    | undefined;
  if (!img || !img.data || !img.width || !img.height) return null;
  const su = u * tex.repeat.x + tex.offset.x;
  const sv = v * tex.repeat.y + tex.offset.y;
  const uu = ((su % 1) + 1) % 1;
  const vv = ((sv % 1) + 1) % 1;
  const x = Math.min(img.width - 1, Math.floor(uu * img.width));
  const y = Math.min(img.height - 1, Math.floor(vv * img.height));
  const idx = (y * img.width + x) * 4;
  return [img.data[idx] ?? 255, img.data[idx + 1] ?? 255, img.data[idx + 2] ?? 255];
}

interface ClipVert {
  cx: number;
  cy: number;
  cz: number;
  cw: number;
  vz: number; // positive distance in meters from camera along forward axis
  u: number;
  v: number;
}

/**
 * Clips polygon against near plane (cw >= nearClip) so large walls/floors never drop out.
 */
function clipPolygonNear(poly: ClipVert[], nearClip: number): ClipVert[] {
  const out: ClipVert[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    const aIn = a.cw >= nearClip;
    const bIn = b.cw >= nearClip;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = (nearClip - a.cw) / (b.cw - a.cw);
      out.push({
        cx: a.cx + t * (b.cx - a.cx),
        cy: a.cy + t * (b.cy - a.cy),
        cz: a.cz + t * (b.cz - a.cz),
        cw: nearClip,
        vz: a.vz + t * (b.vz - a.vz),
        u: a.u + t * (b.u - a.u),
        v: a.v + t * (b.v - a.v),
      });
    } else if (!aIn && bIn) {
      const t = (nearClip - a.cw) / (b.cw - a.cw);
      out.push({
        cx: a.cx + t * (b.cx - a.cx),
        cy: a.cy + t * (b.cy - a.cy),
        cz: a.cz + t * (b.cz - a.cz),
        cw: nearClip,
        vz: a.vz + t * (b.vz - a.vz),
        u: a.u + t * (b.u - a.u),
        v: a.v + t * (b.v - a.v),
      });
      out.push(b);
    }
  }
  return out;
}

/**
 * Rasterizes a Three.js scene/group from a PerspectiveCamera into RGB + MeshID + Linear Depth buffers.
 */
export function renderSceneFrame(
  root: THREE.Object3D,
  opts: SceneRenderOptions
): RenderedSceneFrame {
  root.updateMatrixWorld(true);
  const { width, height, camera } = opts;
  camera.aspect = width / height;
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const clearRgb = hexToRgb(opts.clearColorHex ?? '#1b2b4a');
  const fogRgb = opts.fogColorHex ? hexToRgb(opts.fogColorHex) : null;
  const fogNear = opts.fogNear ?? 14;
  const fogFar = opts.fogFar ?? 120;
  const keyRgb = opts.keyLightColorHex ? hexToRgb(opts.keyLightColorHex) : [255, 245, 225];
  const amb = opts.ambientStrength ?? 0.45;
  const keyDir = new THREE.Vector3(
    opts.keyLightDir?.[0] ?? -0.5,
    opts.keyLightDir?.[1] ?? 0.72,
    opts.keyLightDir?.[2] ?? 0.48
  ).normalize();

  const pxCount = width * height;
  const rgb = new Uint8Array(pxCount * 3);
  const meshIdBuf = new Uint16Array(pxCount);
  const depthMeters = new Float32Array(pxCount);
  const ndcZBuf = new Float32Array(pxCount);
  depthMeters.fill(Infinity);
  ndcZBuf.fill(Infinity);

  for (let i = 0; i < pxCount; i++) {
    rgb[i * 3] = clearRgb[0];
    rgb[i * 3 + 1] = clearRgb[1];
    rgb[i * 3 + 2] = clearRgb[2];
  }

  const viewMat = camera.matrixWorldInverse;
  const projMat = camera.projectionMatrix;
  const vpMat = new THREE.Matrix4().multiplyMatrices(projMat, viewMat);

  const meshTable: MeshMeta[] = [];
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const nearClip = Math.max(0.05, camera.near);

  const aW = new THREE.Vector3();
  const bW = new THREE.Vector3();
  const cW = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normalW = new THREE.Vector3();
  const aV = new THREE.Vector3();
  const bV = new THREE.Vector3();
  const cV = new THREE.Vector3();
  const aP = new THREE.Vector4();
  const bP = new THREE.Vector4();
  const cP = new THREE.Vector4();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();

  const rasterizeMeshInstance = (
    obj: THREE.Mesh,
    mat: THREE.Material,
    wMat: THREE.Matrix4,
    idNum: number,
    isFlatUnlit: boolean,
    instanceColor?: THREE.Color
  ) => {
    const geom = obj.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position');
    if (!pos) return;
    const uvAttr = geom.getAttribute('uv');
    const colAttr = (mat as THREE.MeshBasicMaterial).vertexColors ? geom.getAttribute('color') : null;
    const index = geom.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

    const [baseR, baseG, baseB] = getMatColorRgb(mat);
    const mr = instanceColor ? Math.round(baseR * instanceColor.r) : baseR;
    const mg = instanceColor ? Math.round(baseG * instanceColor.g) : baseG;
    const mb = instanceColor ? Math.round(baseB * instanceColor.b) : baseB;
    const tex = (mat as THREE.MeshToonMaterial).map;
    const isBasic = mat instanceof THREE.MeshBasicMaterial || isFlatUnlit;
    const isFogged = (mat as { fog?: boolean }).fog !== false && fogRgb !== null;
    const opacity = mat.transparent ? (mat.opacity ?? 1) : 1;
    if (opacity < 0.04) return;

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      aW.fromBufferAttribute(pos, i0).applyMatrix4(wMat);
      bW.fromBufferAttribute(pos, i1).applyMatrix4(wMat);
      cW.fromBufferAttribute(pos, i2).applyMatrix4(wMat);

      aV.copy(aW).applyMatrix4(viewMat);
      bV.copy(bW).applyMatrix4(viewMat);
      cV.copy(cW).applyMatrix4(viewMat);

      // Entirely behind near plane
      if (-aV.z < nearClip && -bV.z < nearClip && -cV.z < nearClip) continue;

      aP.set(aW.x, aW.y, aW.z, 1).applyMatrix4(vpMat);
      bP.set(bW.x, bW.y, bW.z, 1).applyMatrix4(vpMat);
      cP.set(cW.x, cW.y, cW.z, 1).applyMatrix4(vpMat);

      const u0 = uvAttr ? uvAttr.getX(i0) : 0;
      const v0 = uvAttr ? uvAttr.getY(i0) : 0;
      const u1 = uvAttr ? uvAttr.getX(i1) : 0;
      const v1 = uvAttr ? uvAttr.getY(i1) : 0;
      const u2 = uvAttr ? uvAttr.getX(i2) : 0;
      const v2 = uvAttr ? uvAttr.getY(i2) : 0;

      let triMr = mr;
      let triMg = mg;
      let triMb = mb;
      if (colAttr) {
        _tmpSrgbColor
          .setRGB(
            (colAttr.getX(i0) + colAttr.getX(i1) + colAttr.getX(i2)) / 3,
            (colAttr.getY(i0) + colAttr.getY(i1) + colAttr.getY(i2)) / 3,
            (colAttr.getZ(i0) + colAttr.getZ(i1) + colAttr.getZ(i2)) / 3
          )
          .convertLinearToSRGB();
        triMr = Math.round((mr * _tmpSrgbColor.r * 255) / 255);
        triMg = Math.round((mg * _tmpSrgbColor.g * 255) / 255);
        triMb = Math.round((mb * _tmpSrgbColor.b * 255) / 255);
      }

      const clipped = clipPolygonNear(
        [
          { cx: aP.x, cy: aP.y, cz: aP.z, cw: aP.w, vz: -aV.z, u: u0, v: v0 },
          { cx: bP.x, cy: bP.y, cz: bP.z, cw: bP.w, vz: -bV.z, u: u1, v: v1 },
          { cx: cP.x, cy: cP.y, cz: cP.z, cw: cP.w, vz: -cV.z, u: u2, v: v2 },
        ],
        nearClip
      );
      if (clipped.length < 3) continue;

      ab.subVectors(bW, aW);
      ac.subVectors(cW, aW);
      normalW.crossVectors(ab, ac).normalize();
      const ndotl = Math.max(0, normalW.dot(keyDir));
      // 3-band toon shading matching cel pipeline
      const toonBand = isBasic ? 1.0 : ndotl > 0.65 ? 1.02 : ndotl > 0.25 ? 0.82 : 0.62;
      const shade = isBasic ? 1.0 : Math.min(1.08, amb + (1 - amb) * toonBand);

      for (let k = 1; k < clipped.length - 1; k++) {
        const va = clipped[0]!;
        const vb = clipped[k]!;
        const vc = clipped[k + 1]!;

        const ax = (va.cx / va.cw) * halfW + halfW;
        const ay = (-va.cy / va.cw) * halfH + halfH;
        const az = va.cz / va.cw;
        const bx = (vb.cx / vb.cw) * halfW + halfW;
        const by = (-vb.cy / vb.cw) * halfH + halfH;
        const bz = vb.cz / vb.cw;
        const cx = (vc.cx / vc.cw) * halfW + halfW;
        const cy = (-vc.cy / vc.cw) * halfH + halfH;
        const cz = vc.cz / vc.cw;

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
        for (let py = minY; py <= maxY; py++) {
          const y = py + 0.5;
          for (let px = minX; px <= maxX; px++) {
            const x = px + 0.5;
            const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) * invArea;
            const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) * invArea;
            const w2 = 1 - w0 - w1;
            if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

            const z = w0 * az + w1 * bz + w2 * cz;
            if (z < -1.0 || z > 1.0) continue;

            const idx = py * width + px;
            if (z < ndcZBuf[idx]!) {
              const distM = w0 * va.vz + w1 * vb.vz + w2 * vc.vz;
              let tr = triMr;
              let tg = triMg;
              let tb = triMb;
              if (tex && uvAttr) {
                const s = sampleDataTexture(
                  tex,
                  w0 * va.u + w1 * vb.u + w2 * vc.u,
                  w0 * va.v + w1 * vb.v + w2 * vc.v
                );
                if (s) {
                  tr = Math.round((tr * s[0]) / 255);
                  tg = Math.round((tg * s[1]) / 255);
                  tb = Math.round((tb * s[2]) / 255);
                }
              }
              let fr = Math.min(255, Math.round(tr * shade * (isBasic ? 1 : keyRgb[0] / 255)));
              let fg = Math.min(255, Math.round(tg * shade * (isBasic ? 1 : keyRgb[1] / 255)));
              let fb = Math.min(255, Math.round(tb * shade * (isBasic ? 1 : keyRgb[2] / 255)));

              if (isFogged && fogRgb) {
                const fFactor = Math.max(0, Math.min(1, (distM - fogNear) / Math.max(1, fogFar - fogNear)));
                fr = Math.round(fr * (1 - fFactor) + fogRgb[0] * fFactor);
                fg = Math.round(fg * (1 - fFactor) + fogRgb[1] * fFactor);
                fb = Math.round(fb * (1 - fFactor) + fogRgb[2] * fFactor);
              }

              if (opacity < 0.99) {
                const inv = 1 - opacity;
                rgb[idx * 3] = Math.round(fr * opacity + rgb[idx * 3]! * inv);
                rgb[idx * 3 + 1] = Math.round(fg * opacity + rgb[idx * 3 + 1]! * inv);
                rgb[idx * 3 + 2] = Math.round(fb * opacity + rgb[idx * 3 + 2]! * inv);
              } else {
                ndcZBuf[idx] = z;
                depthMeters[idx] = distM;
                meshIdBuf[idx] = idNum;
                rgb[idx * 3] = fr;
                rgb[idx * 3 + 1] = fg;
                rgb[idx * 3 + 2] = fb;
              }
            }
          }
        }
      }
    }
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isObjectVisibleInTree(obj)) return;
    if (opts.hiddenMeshIds?.has(obj.name) || (obj.userData.wallId && opts.hiddenMeshIds?.has(obj.userData.wallId))) {
      return;
    }
    const nameLower = obj.name.toLowerCase();
    if (nameLower.includes('blob_shadow') || nameLower.includes('helper') || nameLower.includes('dust_mote')) {
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;

    const idNum = meshTable.length + 1;
    const isSubject = hasAncestorTag(obj, 'isSubject') || nameLower.includes('actor') || nameLower.includes('mannequin');
    const isFace = Boolean(obj.userData.isFace) || nameLower.includes('face') || nameLower.includes('head_mesh') || nameLower.includes('head_deformed');
    const isFgOccluder = hasAncestorTag(obj, 'fgOccluder');
    const isSkyOrExterior =
      Boolean(obj.userData.isExteriorBackdrop) ||
      Boolean(obj.userData.isSky) ||
      nameLower.includes('sky') ||
      nameLower.includes('horizon') ||
      nameLower.includes('exterior_ground') ||
      nameLower.includes('backdrop');
    const isFlatPlane =
      Boolean(obj.userData.isFlatWall) ||
      nameLower === 'wall_back' ||
      nameLower === 'wall_left' ||
      nameLower === 'wall_right' ||
      nameLower === 'wall_front_backface' ||
      nameLower === 'room_ceiling' ||
      nameLower.startsWith('wall_seg_');
    const isOpeningVoidMarker =
      Boolean(obj.userData.isOpeningMarker) ||
      (nameLower === '' && obj.parent?.name === 'recessed_window');

    meshTable.push({
      idNum,
      name: obj.name || obj.parent?.name || `mesh_${idNum}`,
      isSubject,
      isFace,
      isFgOccluder,
      isFlatPlane,
      isOpeningVoidMarker,
      isSkyOrExterior,
    });

    if (obj instanceof THREE.InstancedMesh) {
      const tmpColor = new THREE.Color();
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        let col: THREE.Color | undefined;
        if (obj.instanceColor) {
          obj.getColorAt(i, tmpColor);
          col = tmpColor;
        }
        rasterizeMeshInstance(obj, mat, worldMat, idNum, false, col);
      }
    } else {
      rasterizeMeshInstance(obj, mat, obj.matrixWorld, idNum, Boolean(obj.userData.unlit));
    }
  });

  return {
    width,
    height,
    rgb,
    meshIdBuf,
    depthMeters,
    meshTable,
    clearRgb,
    frameHash: fnvHashBytes(rgb),
  };
}

/**
 * Measures minimum clearance (meters) from camera position to any solid surface
 * along 8 horizontal rays (45° steps) + 6 axis rays (±X, ±Y, ±Z) = 14 rays (Section B0).
 */
export function measureCameraMinClearance(
  root: THREE.Object3D,
  cameraPos: THREE.Vector3,
  options?: {
    ignoreMeshNames?: ReadonlySet<string>;
    ignoreCutawayWallIds?: ReadonlySet<string>;
    maxDistM?: number;
  }
): number {
  root.updateMatrixWorld(true);
  const dirs: THREE.Vector3[] = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
  ];
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    dirs.push(new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).normalize());
  }

  const meshes: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isObjectVisibleInTree(obj)) return;
    if (obj.userData.isSky || obj.userData.isExteriorBackdrop || obj.userData.isLightShaft || obj.userData.nonColliding) return;
    if (obj.userData.wall_4th || obj.name === 'wall_front_backface') return;
    if (options?.ignoreMeshNames?.has(obj.name)) return;
    if (obj.userData.wallId && options?.ignoreCutawayWallIds?.has(obj.userData.wallId)) return;
    const n = obj.name.toLowerCase();
    if (n.includes('blob_shadow') || n.includes('dust_mote') || n.includes('light_pool') || n.includes('ao')) return;
    if (hasAncestorTag(obj, 'isSubject')) return;
    meshes.push(obj);
  });

  const raycaster = new THREE.Raycaster();
  raycaster.near = 0.001;
  raycaster.far = options?.maxDistM ?? 30;

  let minClearance = options?.maxDistM ?? 30;
  for (const dir of dirs) {
    raycaster.set(cameraPos, dir);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0 && hits[0]!.distance < minClearance) {
      minClearance = hits[0]!.distance;
    }
  }
  return Number(minClearance.toFixed(4));
}

/**
 * Evaluates B0 / B-G1..B-G7 metrics on a rendered scene frame.
 */
export function evaluateSceneFrameMetrics(
  root: THREE.Object3D,
  frame: RenderedSceneFrame,
  camera: THREE.PerspectiveCamera,
  options?: {
    ignoreCutawayWallIds?: ReadonlySet<string>;
    openingRectsNdc?: readonly { minX: number; maxX: number; minY: number; maxY: number }[];
  }
): SceneFrameMetrics {
  const total = frame.width * frame.height;
  let voidCount = 0;
  let blackOrBlown = 0;
  const planeCounts = new Map<number, number>();
  const depthBins = new Map<number, number>();
  const binSize = SCENE_TOKENS.gates.depthBinSizeM;

  // Map meshId -> meta
  const metaById = new Map<number, MeshMeta>();
  for (const m of frame.meshTable) metaById.set(m.idNum, m);

  for (let i = 0; i < total; i++) {
    const id = frame.meshIdBuf[i]!;
    const r = frame.rgb[i * 3]!;
    const g = frame.rgb[i * 3 + 1]!;
    const b = frame.rgb[i * 3 + 2]!;

    if (id === 0) {
      voidCount++;
    } else {
      const meta = metaById.get(id);
      // Only treat clear color match as void if it isn't a real exterior sky/backdrop mesh
      if (!meta?.isSkyOrExterior && deltaE76([r, g, b], frame.clearRgb) <= SCENE_TOKENS.gates.maxClearColorDeltaE) {
        voidCount++;
      }
      if (meta?.isFlatPlane && !meta.isSubject && !meta.isSkyOrExterior) {
        planeCounts.set(id, (planeCounts.get(id) ?? 0) + 1);
      }
      const d = frame.depthMeters[i]!;
      if (Number.isFinite(d) && d > 0) {
        const bin = Math.min(30, Math.floor(d / binSize));
        depthBins.set(bin, (depthBins.get(bin) ?? 0) + 1);
      }
    }

    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 5 || lum > 251) {
      blackOrBlown++;
    }
  }

  let maxPlaneCount = 0;
  let maxPlaneName = 'none';
  for (const [id, count] of planeCounts.entries()) {
    if (count > maxPlaneCount) {
      maxPlaneCount = count;
      maxPlaneName = metaById.get(id)?.name ?? `mesh_${id}`;
    }
  }

  // Distinct depth layers: bins with >= 0.4% frame coverage
  const populatedBins: number[] = [];
  for (const [bin, count] of depthBins.entries()) {
    if (count / total >= 0.004) {
      populatedBins.push(bin);
    }
  }
  populatedBins.sort((a, b) => a - b);

  // Also detect foreground/midground/background depth separation within interior rooms
  // (e.g. near < 2.2m, mid 2.2..5m, far/exterior > 5m) if depth spans across >= 3 distinct bands
  let depthLayers = populatedBins.length;
  if (depthLayers < 3) {
    let nearPx = 0;
    let midPx = 0;
    let farPx = 0;
    for (let i = 0; i < total; i++) {
      const d = frame.depthMeters[i]!;
      if (!Number.isFinite(d)) continue;
      if (d < 2.5) nearPx++;
      else if (d < 5.5) midPx++;
      else farPx++;
    }
    const bandCount = (nearPx / total >= 0.01 ? 1 : 0) + (midPx / total >= 0.02 ? 1 : 0) + (farPx / total >= 0.01 ? 1 : 0);
    depthLayers = Math.max(depthLayers, bandCount);
  }

  // Window/door opening void check
  let openingTotal = 0;
  let openingVoid = 0;
  if (options?.openingRectsNdc && options.openingRectsNdc.length > 0) {
    for (const rect of options.openingRectsNdc) {
      const x0 = Math.max(0, Math.floor(((rect.minX + 1) * 0.5) * frame.width));
      const x1 = Math.min(frame.width - 1, Math.ceil(((rect.maxX + 1) * 0.5) * frame.width));
      const y0 = Math.max(0, Math.floor(((1 - rect.maxY) * 0.5) * frame.height));
      const y1 = Math.min(frame.height - 1, Math.ceil(((1 - rect.minY) * 0.5) * frame.height));
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          openingTotal++;
          const idx = py * frame.width + px;
          const id = frame.meshIdBuf[idx]!;
          if (id === 0) {
            openingVoid++;
          } else {
            const meta = metaById.get(id);
            if (meta?.isOpeningVoidMarker) {
              // Legacy flat fake window plane (not real opening to exterior world!)
              openingVoid++;
            }
          }
        }
      }
    }
  } else {
    // Auto-detect legacy flat window planes or clear pixels inside opening bounds
    for (let i = 0; i < total; i++) {
      const id = frame.meshIdBuf[i]!;
      const meta = metaById.get(id);
      if (meta?.isOpeningVoidMarker) {
        openingTotal++;
        openingVoid++;
      }
    }
  }

  const windowDoorVoidPct =
    openingTotal > 0 ? Number(((openingVoid / openingTotal) * 100).toFixed(2)) : 0;

  const minClearanceM = measureCameraMinClearance(root, camera.position, {
    ignoreCutawayWallIds: options?.ignoreCutawayWallIds,
  });

  return {
    voidPct: Number(((voidCount / total) * 100).toFixed(2)),
    maxPlanePct: Number(((maxPlaneCount / total) * 100).toFixed(2)),
    maxPlaneName,
    minClearanceM,
    depthLayers,
    depthHistogramBins: populatedBins,
    windowDoorVoidPct,
    blackOrBlownPct: Number(((blackOrBlown / total) * 100).toFixed(2)),
    frameHash: frame.frameHash,
  };
}

/**
 * Computes discrete 2D Laplacian variance on an RGBA image buffer for Gate B-G6 texture sharpness.
 */
export function computeLaplacianVariance(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): number {
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  const lum = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  };
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const lap =
        lum(x - 1, y) +
        lum(x + 1, y) +
        lum(x, y - 1) +
        lum(x, y + 1) -
        4 * lum(x, y);
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  return Number((sumSq / count - mean * mean).toFixed(2));
}

/**
 * Helper to project a 3D world point to normalized screen coords:
 * sx in [0,1] from left, sy in [0,1] from top, inFront = behind-camera check.
 */
export function projectWorldToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera
): { sx: number; sy: number; ndcZ: number; inFront: boolean } {
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const v = worldPos.clone().project(camera);
  const viewPos = worldPos.clone().applyMatrix4(camera.matrixWorldInverse);
  return {
    sx: (v.x + 1) * 0.5,
    sy: (1 - v.y) * 0.5,
    ndcZ: v.z,
    inFront: viewPos.z < -camera.near,
  };
}

export function createStandardCamera(aspect = CAMERA_TOKENS.aspects['16:9'], fov = 40): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(fov, aspect, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
}
