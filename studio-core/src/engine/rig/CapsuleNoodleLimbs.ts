import * as THREE from 'three';

const TUBE_SEGMENTS = 10;
const RADIAL_SEGMENTS = 8;

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _upHint = new THREE.Vector3(0, 0, 1);
const _altHint = new THREE.Vector3(1, 0, 0);

/**
 * Reusable, zero-GC-per-frame procedural Bezier rubber-hose limb mesh
 * for the universal `capsule_noodle` rig style.
 * Updates its pre-allocated ring-tube BufferGeometry in-place every frame
 * along P0 (shoulder/hip) -> P1 (elbow/knee bend) -> P2 (hand/foot tip).
 */
export class NoodleLimb3D {
  public readonly group = new THREE.Group();
  public readonly tubeMesh: THREE.Mesh;
  public readonly tipMesh: THREE.Mesh;
  public readonly startCapMesh: THREE.Mesh;

  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly radius: number;
  private readonly material: THREE.MeshToonMaterial;
  private readonly tipMaterial: THREE.MeshToonMaterial;

  constructor(options: {
    name: string;
    radius: number;
    tipRadius: number;
    color?: string;
    tipColor?: string;
  }) {
    this.radius = options.radius;
    this.group.name = options.name;

    const ringCount = TUBE_SEGMENTS + 1;
    const vertsPerRing = RADIAL_SEGMENTS + 1;
    const totalVerts = ringCount * vertsPerRing;

    this.positions = new Float32Array(totalVerts * 3);
    this.normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices: number[] = [];

    for (let i = 0; i <= TUBE_SEGMENTS; i++) {
      const v = i / TUBE_SEGMENTS;
      for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
        const u = j / RADIAL_SEGMENTS;
        const idx = (i * vertsPerRing + j) * 2;
        uvs[idx] = u;
        uvs[idx + 1] = v;
      }
    }

    for (let i = 0; i < TUBE_SEGMENTS; i++) {
      for (let j = 0; j < RADIAL_SEGMENTS; j++) {
        const a = i * vertsPerRing + j;
        const b = (i + 1) * vertsPerRing + j;
        const c = (i + 1) * vertsPerRing + (j + 1);
        const d = i * vertsPerRing + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    this.material = new THREE.MeshToonMaterial({
      color: new THREE.Color(options.color ?? '#18181b'),
    });
    this.material.userData.toonCertified = true;

    this.tipMaterial = new THREE.MeshToonMaterial({
      color: new THREE.Color(options.tipColor ?? options.color ?? '#18181b'),
    });
    this.tipMaterial.userData.toonCertified = true;

    this.tubeMesh = new THREE.Mesh(this.geometry, this.material);
    this.tubeMesh.name = `${options.name}_tube`;
    this.tubeMesh.castShadow = true;
    this.tubeMesh.receiveShadow = false;
    this.tubeMesh.frustumCulled = false;

    const capGeo = new THREE.SphereGeometry(options.radius * 1.05, 10, 8);
    this.startCapMesh = new THREE.Mesh(capGeo, this.material);
    this.startCapMesh.name = `${options.name}_cap`;

    const tipGeo = new THREE.SphereGeometry(options.tipRadius, 12, 10);
    this.tipMesh = new THREE.Mesh(tipGeo, this.tipMaterial);
    this.tipMesh.name = `${options.name}_tip`;
    this.tipMesh.castShadow = true;

    this.group.add(this.tubeMesh, this.startCapMesh, this.tipMesh);
  }

  /**
   * Re-sweeps the smooth quadratic Bezier rubber-hose tube from `start` through `mid` to `end`
   * in parent local coordinates without allocating any new buffers.
   */
  public updateCurve(
    start: THREE.Vector3,
    mid: THREE.Vector3,
    end: THREE.Vector3,
    tipScale?: [number, number, number]
  ): void {
    _p0.copy(start);
    _p2.copy(end);
    // Elevate quadratic control point so the Bezier passes smoothly near the true elbow/knee joint
    _p1.set(
      2 * mid.x - 0.5 * (_p0.x + _p2.x),
      2 * mid.y - 0.5 * (_p0.y + _p2.y),
      2 * mid.z - 0.5 * (_p0.z + _p2.z)
    );

    const vertsPerRing = RADIAL_SEGMENTS + 1;
    let prevNormalSet = false;

    for (let i = 0; i <= TUBE_SEGMENTS; i++) {
      const t = i / TUBE_SEGMENTS;
      const omt = 1 - t;

      // Quadratic Bezier position: (1-t)^2 P0 + 2(1-t)t P1 + t^2 P2
      _pt.set(
        omt * omt * _p0.x + 2 * omt * t * _p1.x + t * t * _p2.x,
        omt * omt * _p0.y + 2 * omt * t * _p1.y + t * t * _p2.y,
        omt * omt * _p0.z + 2 * omt * t * _p1.z + t * t * _p2.z
      );

      // Derivative: 2(1-t)(P1-P0) + 2t(P2-P1)
      _tangent.set(
        2 * omt * (_p1.x - _p0.x) + 2 * t * (_p2.x - _p1.x),
        2 * omt * (_p1.y - _p0.y) + 2 * t * (_p2.y - _p1.y),
        2 * omt * (_p1.z - _p0.z) + 2 * t * (_p2.z - _p1.z)
      );
      if (_tangent.lengthSq() < 1e-8) {
        _tangent.set(0, -1, 0);
      } else {
        _tangent.normalize();
      }

      // Parallel transport frame to prevent twisting artifacts
      if (!prevNormalSet) {
        const ref = Math.abs(_tangent.dot(_upHint)) > 0.92 ? _altHint : _upHint;
        _binormal.crossVectors(_tangent, ref).normalize();
        _normal.crossVectors(_binormal, _tangent).normalize();
        prevNormalSet = true;
      } else {
        _binormal.crossVectors(_tangent, _normal);
        if (_binormal.lengthSq() < 1e-8) {
          const ref = Math.abs(_tangent.dot(_upHint)) > 0.92 ? _altHint : _upHint;
          _binormal.crossVectors(_tangent, ref);
        }
        _binormal.normalize();
        _normal.crossVectors(_binormal, _tangent).normalize();
      }

      // Subtle organic rubber-hose taper (slightly fuller near shoulder/hip, crisp uniform wrist/ankle)
      const r = this.radius * (1.06 - t * 0.12);

      for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
        const theta = (j / RADIAL_SEGMENTS) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = _normal.x * cosT + _binormal.x * sinT;
        const ny = _normal.y * cosT + _binormal.y * sinT;
        const nz = _normal.z * cosT + _binormal.z * sinT;

        const outIdx = (i * vertsPerRing + j) * 3;
        this.positions[outIdx] = _pt.x + nx * r;
        this.positions[outIdx + 1] = _pt.y + ny * r;
        this.positions[outIdx + 2] = _pt.z + nz * r;

        this.normals[outIdx] = nx;
        this.normals[outIdx + 1] = ny;
        this.normals[outIdx + 2] = nz;
      }
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.computeBoundingSphere();

    this.startCapMesh.position.copy(_p0);
    this.tipMesh.position.copy(_p2);
    if (tipScale) {
      this.tipMesh.scale.set(tipScale[0], tipScale[1], tipScale[2]);
    } else {
      this.tipMesh.scale.set(1, 1, 1);
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.startCapMesh.geometry.dispose();
    this.tipMesh.geometry.dispose();
    this.material.dispose();
    this.tipMaterial.dispose();
  }
}
