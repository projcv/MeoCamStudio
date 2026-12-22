import * as THREE from 'three';
import type { ParticleFx3dId } from '../../registry/enums';

export interface ParticleFx3dRequest {
  type: ParticleFx3dId;
  /** World-space origin [x, y, z] */
  origin: readonly [number, number, number];
  /** Scale multiplier (default 1.0) */
  scale?: number;
  /** Optional custom hex color override */
  color?: string;
  /** Normalized progress [0..1] within the burst/shot for deterministic scrubbing */
  progress01: number;
  /** Continuous global time in seconds for looping effects like smoke_plume and rain_streaks */
  timeSec: number;
  /** Seed for deterministic scatter */
  seed?: number;
}

const MAX_SPHERES = 96;
const MAX_CARDS = 96;
const MAX_SHARDS = 72;
const MAX_STREAKS = 120;
const MAX_RINGS = 8;

function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

/**
 * Universal, deterministic, scrub-safe 3D Particle FX Engine (`ParticleFX3D`).
 * Renders all 6 reusable particle presets (`dust_cloud`, `leaf_burst`, `debris_shockwave`,
 * `smoke_plume`, `cash_rain`, `rain_streaks`) using pooled InstancedMeshes with zero per-frame allocations.
 */
export class ParticleFX3D {
  public readonly group = new THREE.Group();

  private readonly sphereMesh: THREE.InstancedMesh;
  private readonly cardMesh: THREE.InstancedMesh;
  private readonly shardMesh: THREE.InstancedMesh;
  private readonly streakMesh: THREE.InstancedMesh;
  private readonly ringMeshes: THREE.Mesh[] = [];

  private activeCounts = { spheres: 0, cards: 0, shards: 0, streaks: 0, rings: 0 };

  constructor() {
    this.group.name = 'particle_fx_3d_root';

    const sphereGeo = new THREE.IcosahedronGeometry(0.16, 1);
    const sphereMat = new THREE.MeshToonMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
    });
    sphereMat.userData.toonCertified = true;
    this.sphereMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, MAX_SPHERES);
    this.sphereMesh.name = 'fx3d_spheres';
    this.sphereMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sphereMesh.frustumCulled = false;

    const cardGeo = new THREE.BoxGeometry(0.14, 0.008, 0.08);
    const cardMat = new THREE.MeshToonMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
    });
    cardMat.userData.toonCertified = true;
    this.cardMesh = new THREE.InstancedMesh(cardGeo, cardMat, MAX_CARDS);
    this.cardMesh.name = 'fx3d_cards';
    this.cardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cardMesh.frustumCulled = false;

    const shardGeo = new THREE.BoxGeometry(0.09, 0.05, 0.06);
    const shardMat = new THREE.MeshToonMaterial({
      color: '#ffffff',
    });
    shardMat.userData.toonCertified = true;
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, MAX_SHARDS);
    this.shardMesh.name = 'fx3d_shards';
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;

    const streakGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.58, 4);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    streakMat.userData.toonCertified = true;
    this.streakMesh = new THREE.InstancedMesh(streakGeo, streakMat, MAX_STREAKS);
    this.streakMesh.name = 'fx3d_streaks';
    this.streakMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.streakMesh.frustumCulled = false;

    this.group.add(this.sphereMesh, this.cardMesh, this.shardMesh, this.streakMesh);

    const ringGeo = new THREE.RingGeometry(0.68, 1.0, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      mat.userData.toonCertified = true;
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.name = `fx3d_shockwave_ring_${i}`;
      ring.visible = false;
      this.group.add(ring);
      this.ringMeshes.push(ring);
    }

    this.clear();
  }

  public clear(): void {
    this.sphereMesh.count = 0;
    this.cardMesh.count = 0;
    this.shardMesh.count = 0;
    this.streakMesh.count = 0;
    this.sphereMesh.visible = false;
    this.cardMesh.visible = false;
    this.shardMesh.visible = false;
    this.streakMesh.visible = false;
    for (const r of this.ringMeshes) {
      r.visible = false;
    }
    this.activeCounts = { spheres: 0, cards: 0, shards: 0, streaks: 0, rings: 0 };
  }

  public getActiveParticleCount(): number {
    return (
      this.activeCounts.spheres +
      this.activeCounts.cards +
      this.activeCounts.shards +
      this.activeCounts.streaks +
      this.activeCounts.rings
    );
  }

  /**
   * Re-evaluates all active 3D particle requests deterministically for the current frame.
   */
  public update(requests: readonly ParticleFx3dRequest[]): void {
    let sIdx = 0;
    let cIdx = 0;
    let shIdx = 0;
    let stIdx = 0;
    let rIdx = 0;

    for (const r of this.ringMeshes) {
      r.visible = false;
    }

    for (let reqIdx = 0; reqIdx < requests.length; reqIdx++) {
      const req = requests[reqIdx]!;
      const ox = req.origin[0];
      const oy = req.origin[1];
      const oz = req.origin[2];
      const sc = Math.max(0.15, req.scale ?? 1.0);
      const u = Math.max(0, Math.min(1, req.progress01));
      const baseSeed = (req.seed ?? (reqIdx + 1) * 37) + 11;

      switch (req.type) {
        case 'dust_cloud': {
          const count = 14;
          const colHex = req.color ?? '#f1f5f9';
          for (let i = 0; i < count && sIdx < MAX_SPHERES; i++) {
            const h1 = hash01(baseSeed + i * 3.1);
            const h2 = hash01(baseSeed + i * 7.7);
            const h3 = hash01(baseSeed + i * 13.3);
            const angle = (i / count) * Math.PI * 2 + h1 * 0.45;
            const localT = Math.max(0, Math.min(1, (u - h2 * 0.14) / 0.86));
            if (localT <= 0.001 || localT >= 0.999) continue;
            const spread = (0.18 + Math.pow(localT, 0.72) * (0.95 + h3 * 0.65)) * sc;
            const rise = (0.08 + localT * (0.52 + h1 * 0.45)) * sc;
            const puffScale = Math.sin(localT * Math.PI) * (0.65 + h2 * 0.75) * sc;
            _pos.set(ox + Math.cos(angle) * spread, oy + rise, oz + Math.sin(angle) * spread);
            _euler.set(localT * 1.4, angle, localT * 0.9);
            _quat.setFromEuler(_euler);
            _scale.setScalar(Math.max(0.001, puffScale));
            _mat4.compose(_pos, _quat, _scale);
            this.sphereMesh.setMatrixAt(sIdx, _mat4);
            _color.set(colHex).offsetHSL(0, 0, (h3 - 0.5) * 0.08);
            this.sphereMesh.setColorAt(sIdx, _color);
            sIdx++;
          }
          break;
        }

        case 'smoke_plume': {
          const count = 12;
          const colHex = req.color ?? '#cbd5e1';
          for (let i = 0; i < count && sIdx < MAX_SPHERES; i++) {
            const h1 = hash01(baseSeed + i * 5.3);
            const h2 = hash01(baseSeed + i * 11.7);
            const cycle = ((req.timeSec * 0.55 + i / count) % 1 + 1) % 1;
            const swayX = Math.sin(req.timeSec * 1.8 + i * 1.3) * 0.24 * cycle * sc;
            const swayZ = Math.cos(req.timeSec * 1.4 + i * 1.7) * 0.18 * cycle * sc;
            const rise = cycle * 2.1 * sc;
            const puffScale = Math.sin(cycle * Math.PI) * (0.55 + cycle * 1.15) * (0.8 + h1 * 0.4) * sc;
            _pos.set(ox + swayX + (h1 - 0.5) * 0.18 * sc, oy + rise, oz + swayZ + (h2 - 0.5) * 0.18 * sc);
            _euler.set(cycle * 2.0, cycle * 1.6, i);
            _quat.setFromEuler(_euler);
            _scale.setScalar(Math.max(0.001, puffScale));
            _mat4.compose(_pos, _quat, _scale);
            this.sphereMesh.setMatrixAt(sIdx, _mat4);
            _color.set(colHex).offsetHSL(0, 0, -cycle * 0.14);
            this.sphereMesh.setColorAt(sIdx, _color);
            sIdx++;
          }
          break;
        }

        case 'leaf_burst': {
          const count = 20;
          const palette = req.color ? [req.color] : ['#22c55e', '#4ade80', '#16a34a', '#84cc16', '#facc15'];
          for (let i = 0; i < count && cIdx < MAX_CARDS; i++) {
            const h1 = hash01(baseSeed + i * 4.1);
            const h2 = hash01(baseSeed + i * 9.3);
            const h3 = hash01(baseSeed + i * 15.7);
            const angle = (i / count) * Math.PI * 2 + h1 * 0.6;
            const localT = Math.max(0, Math.min(1, (u - h2 * 0.1) / 0.9));
            if (localT <= 0.001 || localT >= 0.999) continue;
            const r = (0.15 + Math.pow(localT, 0.78) * (1.2 + h3 * 0.9)) * sc;
            const v0y = (1.6 + h1 * 1.4) * sc;
            const y = oy + Math.max(0.02, v0y * localT - 1.9 * localT * localT * sc + Math.sin(localT * 9 + i) * 0.08 * sc);
            const flutter = localT * (6 + h2 * 5);
            const fade = Math.min(1, (1 - localT) * 4.5);
            _pos.set(ox + Math.cos(angle) * r, y, oz + Math.sin(angle) * r);
            _euler.set(flutter, angle + flutter * 0.6, Math.sin(flutter) * 1.1);
            _quat.setFromEuler(_euler);
            _scale.set(sc * fade * (0.85 + h1 * 0.5), sc, sc * fade * (0.85 + h3 * 0.5));
            _mat4.compose(_pos, _quat, _scale);
            this.cardMesh.setMatrixAt(cIdx, _mat4);
            _color.set(palette[i % palette.length]!);
            this.cardMesh.setColorAt(cIdx, _color);
            cIdx++;
          }
          break;
        }

        case 'cash_rain': {
          const count = 24;
          const palette = req.color ? [req.color] : ['#22c55e', '#4ade80', '#16a34a', '#86efac', '#eab308'];
          for (let i = 0; i < count && cIdx < MAX_CARDS; i++) {
            const h1 = hash01(baseSeed + i * 6.7);
            const h2 = hash01(baseSeed + i * 12.1);
            const h3 = hash01(baseSeed + i * 19.3);
            const cycle = ((req.timeSec * 0.65 + u * 0.5 + h1) % 1 + 1) % 1;
            const spreadX = (h2 - 0.5) * 2.4 * sc + Math.sin(cycle * Math.PI * 3 + i) * 0.25 * sc;
            const spreadZ = (h3 - 0.5) * 1.8 * sc + Math.cos(cycle * Math.PI * 2.5 + i) * 0.22 * sc;
            // Toss upward early then flutter down smoothly
            const y = oy + (0.2 + Math.sin(cycle * Math.PI) * 1.55 + (1 - cycle) * 0.85) * sc;
            const spin = cycle * 7.5 + i;
            _pos.set(ox + spreadX, Math.max(0.03, y), oz + spreadZ);
            _euler.set(Math.sin(spin) * 0.85, spin * 0.7, Math.cos(spin * 0.9) * 0.75);
            _quat.setFromEuler(_euler);
            _scale.set(1.15 * sc, sc, 0.85 * sc);
            _mat4.compose(_pos, _quat, _scale);
            this.cardMesh.setMatrixAt(cIdx, _mat4);
            _color.set(palette[i % palette.length]!);
            this.cardMesh.setColorAt(cIdx, _color);
            cIdx++;
          }
          break;
        }

        case 'debris_shockwave': {
          // Ground expanding shockwave ring
          if (rIdx < MAX_RINGS && u > 0.01 && u < 0.96) {
            const ring = this.ringMeshes[rIdx]!;
            const ringScale = (0.25 + Math.pow(u, 0.62) * 1.95) * sc;
            ring.visible = true;
            ring.position.set(ox, Math.max(0.03, oy + 0.03), oz);
            ring.scale.setScalar(ringScale);
            const rMat = ring.material as THREE.MeshBasicMaterial;
            rMat.color.set(req.color ?? '#f8fafc');
            rMat.opacity = Math.max(0, (1 - u) * 0.82);
            rIdx++;
          }
          // Radial flying shards/splinters with gravity arc
          const count = 16;
          const colHex = req.color ?? '#b45309';
          for (let i = 0; i < count && shIdx < MAX_SHARDS; i++) {
            const h1 = hash01(baseSeed + i * 3.7);
            const h2 = hash01(baseSeed + i * 8.9);
            const h3 = hash01(baseSeed + i * 17.1);
            const angle = (i / count) * Math.PI * 2 + h1 * 0.4;
            if (u <= 0.001 || u >= 0.98) continue;
            const speedR = (1.1 + h2 * 1.35) * sc;
            const v0y = (1.9 + h3 * 1.5) * sc;
            const x = ox + Math.cos(angle) * speedR * u;
            const z = oz + Math.sin(angle) * speedR * u;
            const y = Math.max(0.03, oy + v0y * u - 3.6 * u * u * sc);
            const s = (1 - u * 0.65) * (0.65 + h1 * 0.7) * sc;
            _pos.set(x, y, z);
            _euler.set(u * 9 * (0.5 + h1), angle, u * 7 * (0.5 + h2));
            _quat.setFromEuler(_euler);
            _scale.set(s * 1.3, s * 0.7, s * 0.8);
            _mat4.compose(_pos, _quat, _scale);
            this.shardMesh.setMatrixAt(shIdx, _mat4);
            _color.set(colHex).offsetHSL(0, 0, (h3 - 0.5) * 0.16);
            this.shardMesh.setColorAt(shIdx, _color);
            shIdx++;
          }
          break;
        }

        case 'rain_streaks': {
          const count = 72;
          const areaX = 9.5 * sc;
          const areaZ = 8.5 * sc;
          const heightSpan = 5.4 * sc;
          const colHex = req.color ?? '#cbd5e1';
          for (let i = 0; i < count && stIdx < MAX_STREAKS; i++) {
            const h1 = hash01(baseSeed + i * 2.9);
            const h2 = hash01(baseSeed + i * 7.3);
            const h3 = hash01(baseSeed + i * 14.1);
            const fallCycle = ((req.timeSec * (1.85 + h3 * 0.75) + h1) % 1 + 1) % 1;
            const x = ox + (h1 - 0.5) * areaX - fallCycle * 0.55 * sc;
            const y = oy + (1 - fallCycle) * heightSpan + 0.15;
            const z = oz + (h2 - 0.5) * areaZ;
            _pos.set(x, y, z);
            _euler.set(0, 0, 0.14);
            _quat.setFromEuler(_euler);
            _scale.set(sc, sc * (0.75 + h3 * 0.6), sc);
            _mat4.compose(_pos, _quat, _scale);
            this.streakMesh.setMatrixAt(stIdx, _mat4);
            _color.set(colHex);
            this.streakMesh.setColorAt(stIdx, _color);
            stIdx++;
          }
          break;
        }
      }
    }

    this.sphereMesh.count = sIdx;
    this.sphereMesh.visible = sIdx > 0;
    if (sIdx > 0) {
      this.sphereMesh.instanceMatrix.needsUpdate = true;
      if (this.sphereMesh.instanceColor) this.sphereMesh.instanceColor.needsUpdate = true;
    }

    this.cardMesh.count = cIdx;
    this.cardMesh.visible = cIdx > 0;
    if (cIdx > 0) {
      this.cardMesh.instanceMatrix.needsUpdate = true;
      if (this.cardMesh.instanceColor) this.cardMesh.instanceColor.needsUpdate = true;
    }

    this.shardMesh.count = shIdx;
    this.shardMesh.visible = shIdx > 0;
    if (shIdx > 0) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
      if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
    }

    this.streakMesh.count = stIdx;
    this.streakMesh.visible = stIdx > 0;
    if (stIdx > 0) {
      this.streakMesh.instanceMatrix.needsUpdate = true;
      if (this.streakMesh.instanceColor) this.streakMesh.instanceColor.needsUpdate = true;
    }

    this.activeCounts = { spheres: sIdx, cards: cIdx, shards: shIdx, streaks: stIdx, rings: rIdx };
  }

  public dispose(): void {
    this.sphereMesh.geometry.dispose();
    (this.sphereMesh.material as THREE.Material).dispose();
    this.cardMesh.geometry.dispose();
    (this.cardMesh.material as THREE.Material).dispose();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
    this.streakMesh.geometry.dispose();
    (this.streakMesh.material as THREE.Material).dispose();
    for (let i = 0; i < this.ringMeshes.length; i++) {
      if (i === 0) this.ringMeshes[i]!.geometry.dispose();
      (this.ringMeshes[i]!.material as THREE.Material).dispose();
    }
  }
}
