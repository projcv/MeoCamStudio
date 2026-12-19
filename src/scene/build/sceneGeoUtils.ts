/**
 * SCENE V3 GEOMETRY BATCHER & TOON MATERIAL POOL
 * Merges static props and architectural elements by material to keep draw calls well under budget.
 * Uses 3-band NearestFilter toon gradient maps matching Méo Cam Studio visual language.
 */

import * as THREE from 'three';

let _sharedToonGradient: THREE.DataTexture | null = null;

export function getSceneToonGradient(): THREE.DataTexture {
  if (_sharedToonGradient) return _sharedToonGradient;
  const bytes = new Uint8Array([
    148, 148, 148, 255,
    208, 208, 208, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(bytes, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _sharedToonGradient = tex;
  return tex;
}

export interface ToonMatRequest {
  readonly color: string;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
  readonly layer?: string;
  readonly map?: THREE.Texture | null;
  readonly opacity?: number;
  readonly transparent?: boolean;
  readonly side?: THREE.Side;
}

export interface BasicMatRequest {
  readonly color: string;
  readonly opacity?: number;
  readonly transparent?: boolean;
  readonly side?: THREE.Side;
  readonly depthWrite?: boolean;
}

export class SceneMaterialPool {
  private readonly cache = new Map<string, THREE.MeshToonMaterial>();
  private readonly basicCache = new Map<string, THREE.MeshBasicMaterial>();

  getToon(req: ToonMatRequest): THREE.MeshToonMaterial {
    const mapId = req.map ? req.map.uuid : 'none';
    const key = [
      req.color.toLowerCase(),
      req.emissive ? req.emissive.toLowerCase() : 'noem',
      (req.emissiveIntensity ?? 0).toFixed(2),
      req.layer ?? 'default',
      mapId,
      (req.opacity ?? 1).toFixed(2),
      req.transparent ? 'tr' : 'op',
      String(req.side ?? THREE.FrontSide),
    ].join('|');

    const existing = this.cache.get(key);
    if (existing) return existing;

    const params: THREE.MeshToonMaterialParameters = {
      color: new THREE.Color(req.color),
      gradientMap: getSceneToonGradient(),
      side: req.side ?? THREE.FrontSide,
    };
    if (req.map) {
      params.map = req.map;
    }
    if (req.emissive) {
      params.emissive = new THREE.Color(req.emissive);
      params.emissiveIntensity = req.emissiveIntensity ?? 0.6;
    }
    if (req.transparent || (req.opacity !== undefined && req.opacity < 1)) {
      params.transparent = true;
      params.opacity = req.opacity ?? 0.85;
    }

    const mat = new THREE.MeshToonMaterial(params);
    this.cache.set(key, mat);
    return mat;
  }

  getBasic(req: BasicMatRequest): THREE.MeshBasicMaterial {
    const key = [
      req.color.toLowerCase(),
      (req.opacity ?? 1).toFixed(2),
      req.transparent ? 'tr' : 'op',
      String(req.side ?? THREE.FrontSide),
      req.depthWrite === false ? 'nodw' : 'dw',
    ].join('|');

    const existing = this.basicCache.get(key);
    if (existing) return existing;

    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(req.color),
      transparent: req.transparent ?? (req.opacity !== undefined && req.opacity < 1),
      opacity: req.opacity ?? 1,
      side: req.side ?? THREE.FrontSide,
      depthWrite: req.depthWrite ?? true,
    });
    this.basicCache.set(key, mat);
    return mat;
  }
}

export interface BatchTransform {
  readonly pos?: readonly [number, number, number];
  readonly rot?: readonly [number, number, number];
  readonly order?: THREE.EulerOrder;
  readonly scale?: readonly [number, number, number];
}

interface BatchEntry {
  readonly mat: THREE.Material;
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
}

export class SceneGeometryBatcher {
  private readonly batches = new Map<string, BatchEntry>();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpNormalMat = new THREE.Matrix3();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpN = new THREE.Vector3();

  add(mat: THREE.Material, geom: THREE.BufferGeometry, transform?: BatchTransform): void {
    let entry = this.batches.get(mat.uuid);
    if (!entry) {
      entry = { mat, positions: [], normals: [], uvs: [] };
      this.batches.set(mat.uuid, entry);
    }

    const src = geom.index ? geom.toNonIndexed() : geom;
    const posAttr = src.getAttribute('position');
    if (!posAttr) {
      if (src !== geom) src.dispose();
      geom.dispose();
      return;
    }
    if (!src.getAttribute('normal')) {
      src.computeVertexNormals();
    }
    const normAttr = src.getAttribute('normal');
    const uvAttr = src.getAttribute('uv');

    this.tmpPos.set(
      transform?.pos?.[0] ?? 0,
      transform?.pos?.[1] ?? 0,
      transform?.pos?.[2] ?? 0
    );
    this.tmpEuler.set(
      transform?.rot?.[0] ?? 0,
      transform?.rot?.[1] ?? 0,
      transform?.rot?.[2] ?? 0,
      transform?.order ?? 'XYZ'
    );
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(
      transform?.scale?.[0] ?? 1,
      transform?.scale?.[1] ?? 1,
      transform?.scale?.[2] ?? 1
    );
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    this.tmpNormalMat.getNormalMatrix(this.tmpMat);

    for (let i = 0; i < posAttr.count; i++) {
      this.tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(this.tmpMat);
      entry.positions.push(this.tmpV.x, this.tmpV.y, this.tmpV.z);

      if (normAttr) {
        this.tmpN.fromBufferAttribute(normAttr, i).applyMatrix3(this.tmpNormalMat).normalize();
        entry.normals.push(this.tmpN.x, this.tmpN.y, this.tmpN.z);
      } else {
        entry.normals.push(0, 1, 0);
      }

      if (uvAttr) {
        entry.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
      } else {
        entry.uvs.push(0, 0);
      }
    }

    if (src !== geom) src.dispose();
    geom.dispose();
  }

  flushToGroup(
    parent: THREE.Group,
    opts?: {
      readonly namePrefix?: string;
      readonly userData?: Record<string, unknown>;
      readonly castShadow?: boolean;
      readonly receiveShadow?: boolean;
    }
  ): THREE.Mesh[] {
    const created: THREE.Mesh[] = [];
    let idx = 0;
    const prefix = opts?.namePrefix ?? 'batched';

    for (const entry of this.batches.values()) {
      if (entry.positions.length === 0) continue;
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(entry.positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(entry.normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(entry.uvs, 2));
      merged.computeBoundingBox();
      merged.computeBoundingSphere();

      const mesh = new THREE.Mesh(merged, entry.mat);
      mesh.name = `${prefix}_${idx++}`;
      mesh.castShadow = opts?.castShadow ?? true;
      mesh.receiveShadow = opts?.receiveShadow ?? true;
      if (opts?.userData) {
        mesh.userData = { ...opts.userData };
      }
      parent.add(mesh);
      created.push(mesh);
    }

    this.batches.clear();
    return created;
  }
}
