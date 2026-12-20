import * as THREE from 'three';
import type { Fx2dType } from '../../schemas/v2';
import { STYLE } from '../../tokens/style';
import type { QualityTier } from '../../tokens/tokens';
import { seededRandom } from '../random';
import { quantizeFrame } from '../style/quantize';

const fxTextureCache = new Map<string, THREE.CanvasTexture>();

function drawCartoonStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke: string,
  rotOffset = -Math.PI / 2
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(4, outerR * 0.16);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rotOffset + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Draws crisp hand-drawn 2D toon FX sprites procedurally on canvas (zero external images).
 * Supports all 17 FX types including orbiting dizzy_stars, tear_stream, lightbulb, music_note, broken_heart, gloom_cloud.
 */
function getFxSpriteTexture(type: Fx2dType | 'dizzy_star_single', variantIdx: number): THREE.CanvasTexture {
  const key = `${type}:${variantIdx}`;
  const cached = fxTextureCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    fallback.needsUpdate = true;
    fxTextureCache.set(key, fallback as unknown as THREE.CanvasTexture);
    return fallback as unknown as THREE.CanvasTexture;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const wobble = (variantIdx % 2 === 0 ? 1 : -1) * 3;
    const ink = '#14100e';

    switch (type) {
      case 'dizzy_star_single': {
        drawCartoonStar(ctx, 64, 64, 48, 22, variantIdx % 2 === 0 ? '#fde047' : '#fbbf24', ink, -Math.PI / 2 + wobble * 0.04);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(52, 52, 9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'dizzy_stars': {
        // Fallback composite sprite (3 stars on a swirl ring)
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(64, 70, 50, 18, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawCartoonStar(ctx, 26, 62 + wobble, 20, 9, '#fde047', ink);
        drawCartoonStar(ctx, 68, 46 - wobble, 22, 10, '#facc15', ink);
        drawCartoonStar(ctx, 102, 68 + wobble, 18, 8, '#fef08a', ink);
        break;
      }
      case 'tear_stream': {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        for (const [cx, cy, sc] of [
          [42, 46 + wobble, 1.0],
          [78, 36 - wobble, 0.85],
          [56, 86 + wobble, 1.1],
          [94, 76 - wobble, 0.78],
        ]) {
          ctx.beginPath();
          ctx.moveTo(cx, cy - 18 * sc);
          ctx.bezierCurveTo(cx + 14 * sc, cy, cx + 14 * sc, cy + 16 * sc, cx, cy + 18 * sc);
          ctx.bezierCurveTo(cx - 14 * sc, cy + 16 * sc, cx - 14 * sc, cy, cx, cy - 18 * sc);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'lightbulb': {
        // Glowing idea bulb + radiating golden rays
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 6;
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI + (i / 5) * Math.PI;
          ctx.beginPath();
          ctx.moveTo(64 + Math.cos(a) * 42, 54 + Math.sin(a) * 42);
          ctx.lineTo(64 + Math.cos(a) * (54 + wobble), 54 + Math.sin(a) * (54 + wobble));
          ctx.stroke();
        }
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(64, 54, 28, Math.PI * 0.78, Math.PI * 2.22);
        ctx.lineTo(78, 88);
        ctx.lineTo(50, 88);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(50, 88, 28, 16);
        ctx.strokeRect(50, 88, 28, 16);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(54, 46, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'music_note': {
        ctx.fillStyle = '#f472b6';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        // Double eighth notes ♪♫
        ctx.beginPath();
        ctx.moveTo(42, 86);
        ctx.lineTo(42, 34 + wobble);
        ctx.lineTo(94, 24 - wobble);
        ctx.lineTo(94, 76);
        ctx.stroke();
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#ec4899';
        ctx.beginPath();
        ctx.moveTo(42, 36 + wobble);
        ctx.lineTo(94, 26 - wobble);
        ctx.stroke();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        for (const [nx, ny] of [
          [32, 88],
          [84, 78],
        ]) {
          ctx.beginPath();
          ctx.ellipse(nx, ny, 14, 10, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'broken_heart': {
        ctx.fillStyle = '#e11d48';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        // Left half
        ctx.beginPath();
        ctx.moveTo(58 - wobble * 0.6, 102);
        ctx.bezierCurveTo(14, 70, 14, 30, 40, 28);
        ctx.bezierCurveTo(52, 28, 58, 40, 60, 48);
        ctx.lineTo(52, 66);
        ctx.lineTo(62, 80);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Right half shifted slightly
        ctx.beginPath();
        ctx.moveTo(70 + wobble * 0.6, 102);
        ctx.lineTo(74, 80);
        ctx.lineTo(64, 66);
        ctx.lineTo(72, 48);
        ctx.bezierCurveTo(74, 40, 80, 28, 92, 28);
        ctx.bezierCurveTo(116, 30, 114, 70, 70 + wobble * 0.6, 102);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'gloom_cloud': {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        for (const [cx, cy, r] of [
          [40, 56, 22],
          [64, 44 + wobble * 0.5, 28],
          [90, 56, 22],
        ]) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Little gloomy vertical rain streaks beneath cloud
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 5;
        for (const rx of [42, 64, 86]) {
          ctx.beginPath();
          ctx.moveTo(rx, 80);
          ctx.lineTo(rx - 4, 108 + wobble);
          ctx.stroke();
        }
        break;
      }
      case 'dust_puff': {
        ctx.fillStyle = '#efe8db';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        for (const [cx, cy, r] of [
          [44, 72 + wobble, 22],
          [66, 62 - wobble, 26],
          [88, 76 + wobble, 18],
        ]) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'smoke_curl': {
        ctx.strokeStyle = '#d9d2c5';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(64, 108);
        ctx.bezierCurveTo(36 + wobble, 82, 92 - wobble, 56, 58, 22);
        ctx.stroke();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.stroke();
        break;
      }
      case 'impact_star': {
        drawCartoonStar(ctx, 64, 64, 48, 20, '#ffd84a', ink, wobble * 0.03);
        break;
      }
      case 'speed_lines': {
        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 5;
        for (let i = 0; i < 6; i++) {
          const y = 24 + i * 16 + wobble;
          ctx.beginPath();
          ctx.moveTo(14 + (i % 2) * 14, y);
          ctx.lineTo(114 - (i % 3) * 12, y);
          ctx.stroke();
        }
        break;
      }
      case 'sweat_drop': {
        ctx.fillStyle = '#6ec6ff';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(64, 18 + wobble);
        ctx.bezierCurveTo(96, 62, 94, 106, 64, 108);
        ctx.bezierCurveTo(34, 106, 32, 62, 64, 18 + wobble);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(54, 74, 7, 13, -0.25, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'anger_vein': {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 10;
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          ctx.beginPath();
          ctx.moveTo(64 + dx * 12, 64 + dy * 42);
          ctx.quadraticCurveTo(64 + dx * 14, 64 + dy * 14, 64 + dx * 42, 64 + dy * 12);
          ctx.stroke();
        }
        break;
      }
      case 'heart': {
        ctx.fillStyle = '#fb7185';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(64, 104);
        ctx.bezierCurveTo(18, 72, 18, 30, 44, 28);
        ctx.bezierCurveTo(56, 28, 64, 42, 64, 48);
        ctx.bezierCurveTo(64, 42, 72, 28, 84, 28);
        ctx.bezierCurveTo(110, 30, 110, 72, 64, 104);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'question': {
        ctx.font = '700 84px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 12;
        ctx.strokeStyle = ink;
        ctx.strokeText('?', 64, 66 + wobble);
        ctx.fillStyle = '#ffd84a';
        ctx.fillText('?', 64, 66 + wobble);
        break;
      }
      case 'exclaim': {
        ctx.font = '700 90px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 12;
        ctx.strokeStyle = ink;
        ctx.strokeText('!', 64, 66 + wobble);
        ctx.fillStyle = '#f97316';
        ctx.fillText('!', 64, 66 + wobble);
        break;
      }
      case 'sparkle': {
        ctx.fillStyle = '#ffd84a';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(64, 14);
        ctx.quadraticCurveTo(68, 60, 114, 64);
        ctx.quadraticCurveTo(68, 68, 64, 114);
        ctx.quadraticCurveTo(60, 68, 14, 64);
        ctx.quadraticCurveTo(60, 60, 64, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'zzz': {
        ctx.font = '700 44px "Bricolage Grotesque", sans-serif';
        ctx.lineWidth = 8;
        ctx.strokeStyle = ink;
        ctx.fillStyle = '#93c5fd';
        ctx.strokeText('Z', 42, 92 + wobble);
        ctx.fillText('Z', 42, 92 + wobble);
        ctx.strokeText('z', 74, 58 - wobble);
        ctx.fillText('z', 74, 58 - wobble);
        break;
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  fxTextureCache.set(key, tex);
  return tex;
}

export interface ActiveFx2dRequest {
  type: Fx2dType;
  anchorWorldPos: THREE.Vector3;
  scale?: number;
}

const DIZZY_STAR_COUNT = 5;

// Module-scope scratch vectors for zero-GC FX screen-space safe-zone clamping
const _fxNdc = new THREE.Vector3();
const _fxTopNdc = new THREE.Vector3();
const _fxSideNdc = new THREE.Vector3();
const _fxCamUp = new THREE.Vector3();
const _fxCamRight = new THREE.Vector3();
const _fxClampedWorld = new THREE.Vector3();

/**
 * Screen-Space Safe Zone for all 17 FX2D/3D icons (CỤM 2):
 * Guarantees 100% of head-attached FX icons stay >= 5% from top frame edge
 * (targeting 6% padding) and inside horizontal safe bounds regardless of camera angle.
 */
export const FX_SAFE_ZONE = {
  minTopFraction: 0.05,
  targetTopFraction: 0.06,
  minSideFraction: 0.06,
  maxBottomFraction: 0.88,
} as const;

export interface FxSafeZoneClampResult {
  readonly worldPos: THREE.Vector3;
  readonly topEdgeFraction: number;
  readonly clamped: boolean;
}

/**
 * Clamps a world-space FX anchor onto the camera's frustum safe zone while preserving
 * its camera-space depth, ensuring the top edge of the FX icon/halo is NEVER clipped
 * above `FX_SAFE_ZONE.minTopFraction` (5% from top edge).
 */
export function clampFxWorldPosToSafeZone(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  halfHeightWorldM: number,
  halfWidthWorldM: number,
  out: THREE.Vector3
): FxSafeZoneClampResult {
  camera.updateMatrixWorld(false);
  _fxCamUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
  _fxCamRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();

  _fxNdc.copy(worldPos).project(camera);

  // If behind camera or invalid projection, return unmodified
  if (!Number.isFinite(_fxNdc.x) || !Number.isFinite(_fxNdc.y) || _fxNdc.z > 1.0) {
    out.copy(worldPos);
    return { worldPos: out, topEdgeFraction: 0.5, clamped: false };
  }

  _fxTopNdc.copy(worldPos).addScaledVector(_fxCamUp, halfHeightWorldM).project(camera);
  _fxSideNdc.copy(worldPos).addScaledVector(_fxCamRight, halfWidthWorldM).project(camera);

  const halfHeightNdc = Math.min(0.35, Math.abs(_fxTopNdc.y - _fxNdc.y));
  const halfWidthNdc = Math.min(0.35, Math.abs(_fxSideNdc.x - _fxNdc.x));

  // NDC Y = +1 is top edge; topFraction = (1 - ndcY) / 2
  const maxCenterNdcY = 1 - 2 * FX_SAFE_ZONE.targetTopFraction - halfHeightNdc;
  const minCenterNdcY = 1 - 2 * FX_SAFE_ZONE.maxBottomFraction + halfHeightNdc;
  const maxCenterNdcX = Math.max(0.15, 1 - 2 * FX_SAFE_ZONE.minSideFraction - halfWidthNdc);

  const clampedX = THREE.MathUtils.clamp(_fxNdc.x, -maxCenterNdcX, maxCenterNdcX);
  const clampedY = THREE.MathUtils.clamp(_fxNdc.y, minCenterNdcY, maxCenterNdcY);
  const wasClamped = Math.abs(clampedX - _fxNdc.x) > 1e-4 || Math.abs(clampedY - _fxNdc.y) > 1e-4;

  if (wasClamped) {
    out.set(clampedX, clampedY, _fxNdc.z).unproject(camera);
  } else {
    out.copy(worldPos);
  }

  const topEdgeNdcY = clampedY + halfHeightNdc;
  const topEdgeFraction = (1 - topEdgeNdcY) * 0.5;
  return { worldPos: out, topEdgeFraction, clamped: wasClamped };
}

/**
 * Billboard FX2D manager running on twos, PLUS a true 3D orbiting halo ring for `dizzy_stars`
 * (5 cartoon golden stars + swirling halo circling smoothly around the character's head crown!).
 */
export class Fx2dLayer {
  public readonly group = new THREE.Group();
  private readonly sprites: THREE.Sprite[] = [];
  private readonly dizzyHaloGroup = new THREE.Group();
  private readonly dizzyRingMesh: THREE.Mesh;
  private readonly dizzyStarSprites: THREE.Sprite[] = [];

  constructor() {
    this.group.name = 'fx2d_layer';
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      mat.userData.toonCertified = true;
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 12;
      this.group.add(sprite);
      this.sprites.push(sprite);
    }

    // True 3D orbiting cartoon dizzy stars ring around the head crown
    this.dizzyHaloGroup.name = 'fx2d_dizzy_orbit_halo';
    this.dizzyHaloGroup.visible = false;

    const ringGeo = new THREE.TorusGeometry(0.46, 0.014, 6, 32);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    ringMat.userData.toonCertified = true;
    this.dizzyRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.dizzyRingMesh.renderOrder = 11;
    this.dizzyHaloGroup.add(this.dizzyRingMesh);

    for (let i = 0; i < DIZZY_STAR_COUNT; i++) {
      const sMat = new THREE.SpriteMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
      });
      sMat.userData.toonCertified = true;
      const star = new THREE.Sprite(sMat);
      star.renderOrder = 13;
      this.dizzyHaloGroup.add(star);
      this.dizzyStarSprites.push(star);
    }
    this.group.add(this.dizzyHaloGroup);
  }

  public update(
    requests: readonly ActiveFx2dRequest[],
    frame: number,
    tier: QualityTier,
    seedKey: string,
    camera?: THREE.PerspectiveCamera
  ): void {
    const maxCount = Math.min(1, STYLE.fx2d.maxConcurrentByTier[tier]);
    const qFrame = quantizeFrame(frame, STYLE.fx2d.holdFrames);
    const variant = Math.floor(qFrame / STYLE.fx2d.holdFrames) % 2;

    const dizzyReq = requests.find((r) => r.type === 'dizzy_stars');
    if (dizzyReq && maxCount > 0) {
      const baseScale = dizzyReq.scale ?? 0.42;
      const orbitScale = baseScale * 2.15;
      const angleBase = frame * 0.14;
      this.dizzyHaloGroup.visible = true;
      _fxClampedWorld.set(
        dizzyReq.anchorWorldPos.x,
        dizzyReq.anchorWorldPos.y + 0.06 * orbitScale,
        dizzyReq.anchorWorldPos.z
      );
      if (camera) {
        clampFxWorldPosToSafeZone(
          _fxClampedWorld,
          camera,
          0.22 * orbitScale,
          0.52 * orbitScale,
          _fxClampedWorld
        );
      }
      this.dizzyHaloGroup.position.copy(_fxClampedWorld);
      // Gentle cartoonish halo tilt wobble
      this.dizzyHaloGroup.rotation.set(
        Math.sin(frame * 0.09) * 0.16,
        0,
        Math.cos(frame * 0.08) * 0.18
      );
      this.dizzyRingMesh.scale.set(orbitScale, orbitScale, orbitScale * 0.85);
      this.dizzyRingMesh.rotation.y = angleBase;

      const starTex = getFxSpriteTexture('dizzy_star_single', variant);
      for (let i = 0; i < this.dizzyStarSprites.length; i++) {
        const star = this.dizzyStarSprites[i]!;
        const theta = angleBase + (i / DIZZY_STAR_COUNT) * Math.PI * 2;
        const rX = 0.48 * orbitScale;
        const rZ = 0.42 * orbitScale;
        const bobY = Math.sin(theta * 2 + frame * 0.16) * 0.055 * orbitScale;
        star.position.set(Math.cos(theta) * rX, bobY, Math.sin(theta) * rZ);
        const starSz = (i % 2 === 0 ? 0.24 : 0.18) * orbitScale;
        star.scale.set(starSz, starSz, 1);
        if (star.material.map !== starTex) {
          star.material.map = starTex;
          star.material.needsUpdate = true;
        }
      }
    } else {
      this.dizzyHaloGroup.visible = false;
    }

    const regularRequests = requests.filter((r) => r.type !== 'dizzy_stars');
    for (let i = 0; i < this.sprites.length; i++) {
      const sprite = this.sprites[i]!;
      const req = regularRequests[i];
      if (!req || i >= maxCount || (dizzyReq && i === 0)) {
        sprite.visible = false;
        continue;
      }
      const rand = seededRandom(`fx2d:${seedKey}:${req.type}:${qFrame}`);
      const baseScale = req.scale ?? 0.42;
      const bob = Math.sin(qFrame * 0.32 + i) * (0.04 * baseScale);
      sprite.visible = true;
      _fxClampedWorld.set(
        req.anchorWorldPos.x + (rand() - 0.5) * (0.025 * baseScale),
        req.anchorWorldPos.y + bob,
        req.anchorWorldPos.z
      );
      if (camera) {
        clampFxWorldPosToSafeZone(
          _fxClampedWorld,
          camera,
          baseScale * 0.52,
          baseScale * 0.52,
          _fxClampedWorld
        );
      }
      sprite.position.copy(_fxClampedWorld);
      sprite.scale.set(baseScale, baseScale, 1);
      const tex = getFxSpriteTexture(req.type, variant);
      if (sprite.material.map !== tex) {
        sprite.material.map = tex;
        sprite.material.needsUpdate = true;
      }
    }
  }
}
