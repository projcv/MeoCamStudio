// @ts-nocheck
import * as THREE from 'three';
import {
  NearestFilter,
  DataTexture,
  RGBAFormat,
  Color,
  MeshToonMaterial,
  MeshBasicMaterial,
  Matrix4,
  Quaternion,
  Euler,
  Vector3,
  Matrix3,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
} from 'three';

/**
* SCENE V3 GEOMETRY BATCHER & TOON MATERIAL POOL
* Merges static props and architectural elements by material to keep draw calls well under budget.
* Uses 3-band NearestFilter toon gradient maps matching Méo Cam Studio visual language.
*/
var _sharedToonGradient = null;
export function getSceneToonGradient() {
	if (_sharedToonGradient) return _sharedToonGradient;
	const bytes = new Uint8Array([
		148,
		148,
		148,
		255,
		208,
		208,
		208,
		255,
		255,
		255,
		255,
		255
	]);
	const tex = new DataTexture(bytes, 3, 1, RGBAFormat);
	tex.minFilter = NearestFilter;
	tex.magFilter = NearestFilter;
	tex.generateMipmaps = false;
	tex.needsUpdate = true;
	_sharedToonGradient = tex;
	return tex;
}
export class SceneMaterialPool {
	constructor() {
		this.cache = /* @__PURE__ */ new Map();
		this.basicCache = /* @__PURE__ */ new Map();
	}
	getToon(req) {
		const mapId = req.map ? req.map.uuid : "none";
		const key = [
			req.color.toLowerCase(),
			req.emissive ? req.emissive.toLowerCase() : "noem",
			(req.emissiveIntensity ?? 0).toFixed(2),
			req.layer ?? "default",
			mapId,
			(req.opacity ?? 1).toFixed(2),
			req.transparent ? "tr" : "op",
			String(req.side ?? 0)
		].join("|");
		const existing = this.cache.get(key);
		if (existing) return existing;
		const params = {
			color: new Color(req.color),
			gradientMap: getSceneToonGradient(),
			side: req.side ?? 0
		};
		if (req.map) params.map = req.map;
		if (req.emissive) {
			params.emissive = new Color(req.emissive);
			params.emissiveIntensity = req.emissiveIntensity ?? .6;
		}
		if (req.transparent || req.opacity !== void 0 && req.opacity < 1) {
			params.transparent = true;
			params.opacity = req.opacity ?? .85;
		}
		const mat = new MeshToonMaterial(params);
		this.cache.set(key, mat);
		return mat;
	}
	getBasic(req) {
		const key = [
			req.color.toLowerCase(),
			(req.opacity ?? 1).toFixed(2),
			req.transparent ? "tr" : "op",
			String(req.side ?? 0),
			req.depthWrite === false ? "nodw" : "dw"
		].join("|");
		const existing = this.basicCache.get(key);
		if (existing) return existing;
		const mat = new MeshBasicMaterial({
			color: new Color(req.color),
			transparent: req.transparent ?? (req.opacity !== void 0 && req.opacity < 1),
			opacity: req.opacity ?? 1,
			side: req.side ?? 0,
			depthWrite: req.depthWrite ?? true
		});
		this.basicCache.set(key, mat);
		return mat;
	}
}
export class SceneGeometryBatcher {
	constructor() {
		this.batches = /* @__PURE__ */ new Map();
		this.tmpMat = new Matrix4();
		this.tmpQuat = new Quaternion();
		this.tmpEuler = new Euler();
		this.tmpPos = new Vector3();
		this.tmpScale = new Vector3();
		this.tmpNormalMat = new Matrix3();
		this.tmpV = new Vector3();
		this.tmpN = new Vector3();
	}
	add(mat, geom, transform) {
		let entry = this.batches.get(mat.uuid);
		if (!entry) {
			entry = {
				mat,
				positions: [],
				normals: [],
				uvs: []
			};
			this.batches.set(mat.uuid, entry);
		}
		const src = geom.index ? geom.toNonIndexed() : geom;
		const posAttr = src.getAttribute("position");
		if (!posAttr) {
			if (src !== geom) src.dispose();
			geom.dispose();
			return;
		}
		if (!src.getAttribute("normal")) src.computeVertexNormals();
		const normAttr = src.getAttribute("normal");
		const uvAttr = src.getAttribute("uv");
		this.tmpPos.set(transform?.pos?.[0] ?? 0, transform?.pos?.[1] ?? 0, transform?.pos?.[2] ?? 0);
		this.tmpEuler.set(transform?.rot?.[0] ?? 0, transform?.rot?.[1] ?? 0, transform?.rot?.[2] ?? 0, transform?.order ?? "XYZ");
		this.tmpQuat.setFromEuler(this.tmpEuler);
		this.tmpScale.set(transform?.scale?.[0] ?? 1, transform?.scale?.[1] ?? 1, transform?.scale?.[2] ?? 1);
		this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
		this.tmpNormalMat.getNormalMatrix(this.tmpMat);
		for (let i = 0; i < posAttr.count; i++) {
			this.tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(this.tmpMat);
			entry.positions.push(this.tmpV.x, this.tmpV.y, this.tmpV.z);
			if (normAttr) {
				this.tmpN.fromBufferAttribute(normAttr, i).applyMatrix3(this.tmpNormalMat).normalize();
				entry.normals.push(this.tmpN.x, this.tmpN.y, this.tmpN.z);
			} else entry.normals.push(0, 1, 0);
			if (uvAttr) entry.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
			else entry.uvs.push(0, 0);
		}
		if (src !== geom) src.dispose();
		geom.dispose();
	}
	flushToGroup(parent, opts) {
		const created = [];
		let idx = 0;
		const prefix = opts?.namePrefix ?? "batched";
		for (const entry of this.batches.values()) {
			if (entry.positions.length === 0) continue;
			const merged = new BufferGeometry();
			merged.setAttribute("position", new Float32BufferAttribute(entry.positions, 3));
			merged.setAttribute("normal", new Float32BufferAttribute(entry.normals, 3));
			merged.setAttribute("uv", new Float32BufferAttribute(entry.uvs, 2));
			merged.computeBoundingBox();
			merged.computeBoundingSphere();
			const mesh = new Mesh(merged, entry.mat);
			mesh.name = `${prefix}_${idx++}`;
			mesh.castShadow = opts?.castShadow ?? true;
			mesh.receiveShadow = opts?.receiveShadow ?? true;
			if (opts?.userData) mesh.userData = { ...opts.userData };
			parent.add(mesh);
			created.push(mesh);
		}
		this.batches.clear();
		return created;
	}
}

