import * as THREE from 'three';
import type { Fx2dType } from '../../schemas/v2';
import { STYLE } from '../../tokens/style';
import type { QualityTier } from '../../tokens/tokens';
import { seededRandom } from '../random';
import { quantizeFrame } from '../style/quantize';

const fxTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Draws crisp hand-drawn 2D toon FX sprites procedurally on canvas (zero external images).
 * Supports all 11 FX types specified in Section 2A.6.
 */
function getFxSpriteTexture(type: Fx2dType, variantIdx: number): THREE.CanvasTexture {
  const key = `${type}:${variantIdx}`;
  const cached = fxTextureCache.get(key);
  if (cached) return cached;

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
        ctx.fillStyle = '#ffd84a';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const angle = (i * Math.PI) / 5 + wobble * 0.03;
          const r = i % 2 === 0 ? 48 : 20;
          const x = 64 + Math.cos(angle) * r;
          const y = 64 + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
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

/**
 * Billboard FX2D manager running strictly on twos and capped per quality tier (1/2/3).
 */
export class Fx2dLayer {
  public readonly group = new THREE.Group();
  private readonly sprites: THREE.Sprite[] = [];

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
  }

  public update(
    requests: readonly ActiveFx2dRequest[],
    frame: number,
    tier: QualityTier,
    seedKey: string
  ): void {
    const maxCount = Math.min(1, STYLE.fx2d.maxConcurrentByTier[tier]);
    const qFrame = quantizeFrame(frame, STYLE.fx2d.holdFrames);
    const variant = Math.floor(qFrame / STYLE.fx2d.holdFrames) % 2;

    for (let i = 0; i < this.sprites.length; i++) {
      const sprite = this.sprites[i]!;
      const req = requests[i];
      if (!req || i >= maxCount) {
        sprite.visible = false;
        continue;
      }
      const rand = seededRandom(`fx2d:${seedKey}:${req.type}:${qFrame}`);
      const baseScale = req.scale ?? 0.42;
      const bob = Math.sin(qFrame * 0.32 + i) * (0.04 * baseScale);
      sprite.visible = true;
      sprite.position.set(
        req.anchorWorldPos.x + (rand() - 0.5) * (0.025 * baseScale),
        req.anchorWorldPos.y + bob,
        req.anchorWorldPos.z
      );
      sprite.scale.set(baseScale, baseScale, 1);
      const tex = getFxSpriteTexture(req.type, variant);
      if (sprite.material.map !== tex) {
        sprite.material.map = tex;
        sprite.material.needsUpdate = true;
      }
    }
  }
}
