import {
  interpolateAssetTransform,
  sanitizeSvgMarkup,
  type AssetAnimationState,
  type AssetFacing,
  type GraphicStyle,
  type PlacedSceneAsset,
  type StudioAsset,
} from './assetLibrary';

interface CachedBitmapEntry {
  status: 'loading' | 'ready' | 'error';
  img: HTMLImageElement | null;
  lastUsed: number;
}

const BITMAP_CACHE = new Map<string, CachedBitmapEntry>();
const MAX_BITMAP_CACHE = 120;
const THUMB_CACHE = new Map<string, string>();
const MAX_THUMB_CACHE = 180;

function pruneCache<T>(map: Map<string, T>, maxSize: number) {
  if (map.size <= maxSize) return;
  const toRemove = map.size - Math.floor(maxSize * 0.8);
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= toRemove) break;
  }
}

export function clearAssetRendererCache(): void {
  BITMAP_CACHE.clear();
  THUMB_CACHE.clear();
}

export function svgToDataUrl(svgCode: string): string {
  const safe = sanitizeSvgMarkup(svgCode);
  if (!safe) return '';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
}

export function getCachedAssetBitmap(
  key: string,
  src: string,
  onReady?: () => void
): CachedBitmapEntry {
  const existing = BITMAP_CACHE.get(key);
  if (existing) {
    existing.lastUsed = Date.now();
    return existing;
  }
  if (typeof Image === 'undefined' || !src) {
    return { status: 'error', img: null, lastUsed: Date.now() };
  }
  pruneCache(BITMAP_CACHE, MAX_BITMAP_CACHE);
  const entry: CachedBitmapEntry = { status: 'loading', img: null, lastUsed: Date.now() };
  BITMAP_CACHE.set(key, entry);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    entry.status = 'ready';
    entry.img = img;
    entry.lastUsed = Date.now();
    onReady?.();
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.img = null;
    onReady?.();
  };
  img.src = src;
  return entry;
}

export interface DrawAssetOptions {
  state?: AssetAnimationState;
  facing?: AssetFacing;
  styleOverride?: GraphicStyle;
  variantId?: string;
  frame?: number;
  fps?: number;
  speed?: number;
  onImageLoaded?: () => void;
}

interface Palette {
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
  strokeWidth: number;
  isFlat: boolean;
  isHandDrawn: boolean;
}

function resolvePalette(
  asset: StudioAsset,
  style: GraphicStyle,
  variantId?: string
): Palette {
  const variant = variantId
    ? asset.variants.find((v) => v.id === variantId)
    : asset.variants[0];
  const primary = variant?.primaryColor ?? asset.primaryColor;
  const secondary = variant?.secondaryColor ?? asset.secondaryColor;
  const accent = variant?.accentColor ?? asset.accentColor;

  if (style === 'flat_design') {
    return {
      primary,
      secondary,
      accent,
      ink: 'rgba(15, 23, 42, 0.16)',
      strokeWidth: 1.4,
      isFlat: true,
      isHandDrawn: false,
    };
  }
  if (style === 'hand_drawn') {
    return {
      primary,
      secondary,
      accent,
      ink: '#29221d',
      strokeWidth: 2.6,
      isFlat: false,
      isHandDrawn: true,
    };
  }
  if (style === 'vector_2d') {
    return {
      primary,
      secondary,
      accent,
      ink: '#1e293b',
      strokeWidth: 2,
      isFlat: false,
      isHandDrawn: false,
    };
  }
  return {
    primary,
    secondary,
    accent,
    ink: '#17131a',
    strokeWidth: 3.4,
    isFlat: false,
    isHandDrawn: false,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillStroke(
  ctx: CanvasRenderingContext2D,
  fill: string,
  pal: Palette
) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (pal.strokeWidth > 0) {
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = pal.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    if (pal.isHandDrawn) {
      ctx.save();
      ctx.globalAlpha *= 0.35;
      ctx.translate(1.2, -0.8);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  spinAngle: number,
  pal: Palette
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spinAngle);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  fillStroke(ctx, '#1e293b', pal);

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  fillStroke(ctx, '#cbd5e1', pal);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
    ctx.lineTo(-Math.cos(a) * r * 0.45, -Math.sin(a) * r * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFallbackMissingGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string
) {
  ctx.save();
  roundRectPath(ctx, -w * 0.4, -h * 0.4, w * 0.8, h * 0.8, 12);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.fill();
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 14), 0, 0);
  ctx.restore();
}

function drawProceduralShape(
  ctx: CanvasRenderingContext2D,
  asset: StudioAsset,
  pal: Palette,
  state: AssetAnimationState,
  t: number
) {
  const shape = asset.shapeKind;
  const isMoving = state === 'move' || state === 'walk' || state === 'run';
  const speedMul = state === 'run' ? 2.1 : state === 'walk' || state === 'move' ? 1.35 : 1;
  const phase = t * 4.2 * speedMul;
  const isGrounded2D =
    shape.startsWith('furn_') ||
    shape.startsWith('equip_') ||
    shape.startsWith('env_') ||
    shape.startsWith('food_') ||
    shape.startsWith('nat_') ||
    shape.startsWith('work_') ||
    shape === 'music_dj_deck' ||
    shape === 'prop_cup';
  const bob =
    state === 'jump'
      ? -Math.abs(Math.sin(t * 5.2)) * 28
      : state === 'bark'
        ? -Math.max(0, Math.sin(t * 11)) * 10
        : state === 'sleep'
          ? 10
          : isMoving
            ? -Math.abs(Math.sin(phase)) * 6
            : isGrounded2D
              ? 0
              : Math.sin(t * 2.4) * 2.5;
  const legSwing = isMoving
    ? Math.sin(phase) * 14
    : state === 'interact' || state === 'roll_over'
      ? Math.sin(t * 10) * 10
      : 0;
  const tailWag =
    state === 'interact' || state === 'run' || state === 'pant' || state === 'bark' || state === 'roll_over'
      ? Math.sin(t * 15) * 0.62
      : state === 'sleep'
        ? 0.04
        : Math.sin(t * 5) * 0.24;
  const isActive =
    state === 'activate' ||
    state === 'interact' ||
    state === 'rotate' ||
    state === 'open' ||
    state === 'smoke_rise' ||
    state === 'fire_burn' ||
    state === 'water_flow';
  const isOff = state === 'deactivate' || state === 'close';
  const blinkClosed = state === 'sleep' || Math.sin(t * 1.4) > 0.96;

  ctx.save();
  ctx.translate(0, bob);

  // Soft ground shadow for grounded objects
  if (
    !shape.includes('bird') &&
    !shape.includes('bee') &&
    !shape.includes('butterfly') &&
    !shape.includes('cloud') &&
    !shape.includes('sun') &&
    !shape.includes('plane') &&
    !shape.includes('fish')
  ) {
    ctx.save();
    ctx.translate(0, -bob + 58);
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fill();
    ctx.restore();
  }

  // ==================== 1. ANIMALS ====================
  if (shape.startsWith('animal_')) {
    if (shape === 'animal_fish') {
      const swish = Math.sin(t * (isMoving ? 10 : 5)) * 12;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-68, -22 + swish * 0.6);
      ctx.lineTo(-60, swish * 0.2);
      ctx.lineTo(-68, 22 + swish * 0.6);
      ctx.closePath();
      fillStroke(ctx, pal.accent, pal);
      // Body
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      // Koi patches
      ctx.beginPath();
      ctx.ellipse(-6, -4, 16, 10, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = pal.secondary;
      ctx.fill();
      // Top fin
      ctx.beginPath();
      ctx.moveTo(-12, -22);
      ctx.quadraticCurveTo(4, -38, 16, -20);
      ctx.closePath();
      fillStroke(ctx, pal.accent, pal);
      // Eye
      ctx.beginPath();
      ctx.arc(24, -5, 5, 0, Math.PI * 2);
      fillStroke(ctx, '#ffffff', pal);
      ctx.beginPath();
      ctx.arc(25.5, -5, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    } else if (shape === 'animal_bird' || shape === 'animal_bee' || shape === 'animal_butterfly') {
      const wingFlap = Math.sin(t * (shape === 'animal_bee' ? 28 : 14));
      if (shape === 'animal_butterfly') {
        const wingScaleY = 0.45 + Math.abs(wingFlap) * 0.6;
        ctx.save();
        ctx.scale(1, wingScaleY);
        // Left & right wings
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(dir * 26, -12, 26, 22, dir * 0.35, 0, Math.PI * 2);
          fillStroke(ctx, pal.primary, pal);
          ctx.beginPath();
          ctx.ellipse(dir * 22, 16, 18, 16, -dir * 0.3, 0, Math.PI * 2);
          fillStroke(ctx, pal.secondary, pal);
          ctx.beginPath();
          ctx.arc(dir * 28, -12, 7, 0, Math.PI * 2);
          ctx.fillStyle = pal.accent;
          ctx.fill();
        }
        ctx.restore();
        // Body
        roundRectPath(ctx, -5, -24, 10, 48, 5);
        fillStroke(ctx, pal.accent, pal);
      } else if (shape === 'animal_bee') {
        // Wings
        ctx.save();
        ctx.translate(-4, -18);
        ctx.rotate(wingFlap * 0.45);
        ctx.beginPath();
        ctx.ellipse(-8, -10, 14, 20, -0.3, 0, Math.PI * 2);
        fillStroke(ctx, pal.accent, pal);
        ctx.beginPath();
        ctx.ellipse(10, -10, 12, 18, 0.3, 0, Math.PI * 2);
        fillStroke(ctx, pal.accent, pal);
        ctx.restore();
        // Body
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 22, 0, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
        // Stripes
        ctx.fillStyle = pal.secondary;
        ctx.fillRect(-14, -20, 8, 40);
        ctx.fillRect(0, -21, 8, 42);
        // Eye & smile
        ctx.beginPath();
        ctx.arc(20, -4, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else {
        // Bird
        ctx.beginPath();
        ctx.ellipse(-4, 6, 32, 22, -0.1, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
        // Belly
        ctx.beginPath();
        ctx.ellipse(2, 12, 20, 13, 0, 0, Math.PI * 2);
        ctx.fillStyle = pal.secondary;
        ctx.fill();
        // Wing
        ctx.save();
        ctx.translate(-8, 2);
        ctx.rotate(wingFlap * 0.65 - 0.2);
        ctx.beginPath();
        ctx.ellipse(0, -4, 22, 12, -0.25, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
        ctx.restore();
        // Head
        ctx.beginPath();
        ctx.arc(22, -12, 16, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
        // Beak
        ctx.beginPath();
        ctx.moveTo(35, -14);
        ctx.lineTo(50, -9);
        ctx.lineTo(35, -4);
        ctx.closePath();
        fillStroke(ctx, pal.accent, pal);
        // Eye
        ctx.beginPath();
        ctx.arc(26, -15, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      }
    } else if (shape === 'animal_chicken' || shape === 'animal_duck') {
      const isChicken = shape === 'animal_chicken';
      // Legs
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-6, 34);
      ctx.lineTo(-10 + legSwing * 0.4, 54);
      ctx.moveTo(10, 34);
      ctx.lineTo(10 - legSwing * 0.4, 54);
      ctx.stroke();
      // Body
      ctx.beginPath();
      ctx.ellipse(-4, 14, 34, 24, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      // Wing
      ctx.save();
      ctx.translate(-6, 12);
      ctx.rotate(state === 'interact' || state === 'jump' ? Math.sin(t * 14) * 0.5 : 0);
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 12, 0.15, 0, Math.PI * 2);
      fillStroke(ctx, isChicken ? pal.secondary : pal.primary, pal);
      ctx.restore();
      // Head
      ctx.beginPath();
      ctx.arc(24, -12, 17, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      if (isChicken) {
        // Red comb
        ctx.beginPath();
        ctx.arc(20, -29, 7, 0, Math.PI * 2);
        ctx.arc(28, -27, 6, 0, Math.PI * 2);
        fillStroke(ctx, pal.accent, pal);
      }
      // Beak
      ctx.beginPath();
      ctx.moveTo(38, -14);
      ctx.lineTo(isChicken ? 50 : 56, -10);
      ctx.lineTo(38, -5);
      ctx.closePath();
      fillStroke(ctx, '#f59e0b', pal);
      // Eye
      ctx.beginPath();
      ctx.arc(29, -15, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    } else {
      // Quadruped animals (dog, cat, rabbit, mouse, buffalo, cow, pig, horse, tiger, elephant)
      const isElephant = shape === 'animal_elephant';
      const isRabbit = shape === 'animal_rabbit';
      const isBuffalo = shape === 'animal_buffalo';
      const isCow = shape === 'animal_cow';
      const isTiger = shape === 'animal_tiger';
      const isPig = shape === 'animal_pig';
      const isCat = shape === 'animal_cat';
      const isHorse = shape === 'animal_horse';

      // Tail
      ctx.save();
      ctx.translate(-38, 4);
      ctx.rotate(tailWag);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-20, isCat ? -28 : -10, -24, isCat ? -36 : 8);
      ctx.strokeStyle = isElephant || isBuffalo ? pal.secondary : pal.primary;
      ctx.lineWidth = isPig ? 4 : 7;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // Back & front legs
      const legH = isHorse ? 44 : isRabbit ? 22 : 32;
      const legY = 20;
      const legCoords = [
        [-26, legSwing * 0.6],
        [-14, -legSwing * 0.5],
        [14, -legSwing * 0.6],
        [26, legSwing * 0.5],
      ];
      for (const [lx, shift] of legCoords) {
        roundRectPath(ctx, lx - 6 + shift * 0.4, legY, 12, legH, 5);
        fillStroke(ctx, isElephant || isBuffalo ? pal.secondary : pal.primary, pal);
      }

      // Torso
      ctx.beginPath();
      ctx.ellipse(0, 10, isElephant ? 44 : 40, isElephant ? 30 : 24, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);

      // Belly or spots/stripes
      if (isCow) {
        ctx.fillStyle = pal.secondary;
        ctx.beginPath();
        ctx.ellipse(-12, 4, 14, 10, 0.3, 0, Math.PI * 2);
        ctx.ellipse(10, 14, 11, 8, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (isTiger) {
        ctx.fillStyle = pal.secondary;
        for (const sx of [-18, -4, 10]) {
          ctx.beginPath();
          ctx.moveTo(sx, -12);
          ctx.lineTo(sx + 6, -12);
          ctx.lineTo(sx + 2, 6);
          ctx.closePath();
          ctx.fill();
        }
      } else if (!isBuffalo && !isElephant) {
        ctx.beginPath();
        ctx.ellipse(2, 16, 24, 12, 0, 0, Math.PI * 2);
        ctx.fillStyle = pal.secondary;
        ctx.fill();
      }

      // Head
      const headX = isHorse ? 36 : 32;
      const headY = isHorse ? -24 : -14;
      const headR = isElephant ? 24 : 21;

      if (isHorse) {
        // Neck & Mane
        ctx.beginPath();
        ctx.moveTo(16, -2);
        ctx.lineTo(30, -28);
        ctx.lineTo(42, -14);
        ctx.lineTo(28, 12);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
      }

      // Ears / Horns behind head
      if (isRabbit) {
        ctx.beginPath();
        ctx.ellipse(headX - 8, headY - 30, 7, 22, -0.15, 0, Math.PI * 2);
        ctx.ellipse(headX + 4, headY - 30, 7, 22, 0.12, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
      } else if (isBuffalo) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(headX, headY - 10, 24, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else if (isElephant) {
        ctx.beginPath();
        ctx.ellipse(headX - 18, headY + 2, 18, 22, -0.2, 0, Math.PI * 2);
        fillStroke(ctx, pal.secondary, pal);
      } else {
        // Pointed/rounded ears
        ctx.beginPath();
        ctx.moveTo(headX - 14, headY - 12);
        ctx.lineTo(headX - 8, headY - 30);
        ctx.lineTo(headX, headY - 14);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
        ctx.beginPath();
        ctx.moveTo(headX + 2, headY - 14);
        ctx.lineTo(headX + 10, headY - 30);
        ctx.lineTo(headX + 16, headY - 12);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
      }

      // Main Head circle
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);

      // Elephant trunk
      if (isElephant) {
        const trunkWave = state === 'interact' ? Math.sin(t * 7) * 14 : Math.sin(t * 2) * 4;
        ctx.beginPath();
        ctx.moveTo(headX + 16, headY + 4);
        ctx.quadraticCurveTo(headX + 38, headY + 14, headX + 34 + trunkWave * 0.4, headY + 34 - trunkWave * 0.4);
        ctx.strokeStyle = pal.primary;
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (isPig) {
        ctx.beginPath();
        ctx.ellipse(headX + 14, headY + 4, 10, 7, 0, 0, Math.PI * 2);
        fillStroke(ctx, pal.secondary, pal);
      } else {
        // Snout
        ctx.beginPath();
        ctx.ellipse(headX + 12, headY + 5, 10, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = pal.secondary;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(headX + 18, headY + 2, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
      }

      // Eye
      if (blinkClosed) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(headX + 4, headY - 4);
        ctx.lineTo(headX + 11, headY - 4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(headX + 8, headY - 4, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(headX + 9, headY - 5, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }
  }

  // ==================== 2. VEHICLES ====================
  else if (shape.startsWith('vehicle_')) {
    const wheelSpin = isMoving ? t * 10 : state === 'rotate' ? t * 6 : 0;
    const lightsOn = (isActive || isMoving) && !isOff;

    // Exhaust puff when moving
    if (isMoving && shape !== 'vehicle_bicycle' && shape !== 'vehicle_boat' && shape !== 'vehicle_scifi') {
      const puffT = (t * 2.5) % 1;
      ctx.save();
      ctx.globalAlpha = (1 - puffT) * 0.55;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(-78 - puffT * 36, 22 - puffT * 18, 7 + puffT * 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (shape === 'vehicle_boat') {
      ctx.save();
      ctx.rotate(Math.sin(t * 2.8) * 0.06);
      // Sail / Cabin
      ctx.beginPath();
      ctx.moveTo(-4, -52);
      ctx.lineTo(36, 4);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      fillStroke(ctx, '#f8fafc', pal);
      // Mast
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-4, -56);
      ctx.lineTo(-4, 14);
      ctx.stroke();
      // Hull
      ctx.beginPath();
      ctx.moveTo(-66, 8);
      ctx.lineTo(68, 8);
      ctx.lineTo(48, 36);
      ctx.lineTo(-48, 36);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      // Water ripples
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = -72; x <= 72; x += 24) {
        ctx.arc(x + ((t * 28) % 24), 40, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      }
      ctx.stroke();
      ctx.restore();
    } else if (shape === 'vehicle_plane') {
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-68, 0);
      ctx.lineTo(-82, -32);
      ctx.lineTo(-48, -8);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
      // Fuselage
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 19, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      // Stripe & windows
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(-52, 2, 108, 6);
      for (let wx = -32; wx <= 36; wx += 14) {
        ctx.beginPath();
        ctx.arc(wx, -4, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      // Wing
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(-34, 34);
      ctx.lineTo(-10, 34);
      ctx.lineTo(22, 6);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
      // Wingtip beacon
      if (lightsOn && Math.sin(t * 10) > 0) {
        ctx.beginPath();
        ctx.arc(-22, 34, 5, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();
      }
    } else if (shape === 'vehicle_scifi') {
      const hover = Math.sin(t * 4) * 7;
      ctx.translate(0, hover);
      // Thruster glow
      if (!isOff) {
        ctx.beginPath();
        ctx.ellipse(-56, 8, 22 + Math.sin(t * 18) * 6, 8, 0, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();
      }
      // Sleek hull
      ctx.beginPath();
      ctx.moveTo(-66, 12);
      ctx.quadraticCurveTo(-20, -28, 72, 6);
      ctx.quadraticCurveTo(30, 26, -66, 12);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      // Canopy
      ctx.beginPath();
      ctx.ellipse(10, -6, 28, 12, 0.1, Math.PI, 0);
      fillStroke(ctx, pal.accent, pal);
      // Hover rings underneath
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-28, 28, 18, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(28, 28, 18, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape === 'vehicle_motorbike' || shape === 'vehicle_bicycle') {
      const isMoto = shape === 'vehicle_motorbike';
      drawWheel(ctx, -40, 28, 22, wheelSpin, pal);
      drawWheel(ctx, 42, 28, 22, wheelSpin, pal);
      // Frame
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = isMoto ? 8 : 5;
      ctx.beginPath();
      ctx.moveTo(-40, 28);
      ctx.lineTo(-10, -2);
      ctx.lineTo(26, -8);
      ctx.lineTo(42, 28);
      ctx.moveTo(26, -8);
      ctx.lineTo(22, -26);
      ctx.lineTo(36, -28);
      ctx.stroke();
      if (isMoto) {
        roundRectPath(ctx, -38, -8, 44, 20, 8);
        fillStroke(ctx, pal.primary, pal);
        // Seat
        roundRectPath(ctx, -44, -14, 34, 10, 5);
        fillStroke(ctx, pal.secondary, pal);
      } else {
        // Basket
        roundRectPath(ctx, 30, -22, 18, 16, 3);
        fillStroke(ctx, pal.accent, pal);
      }
      // Headlight beam
      if (lightsOn) {
        ctx.beginPath();
        ctx.moveTo(42, -12);
        ctx.lineTo(95, -28);
        ctx.lineTo(95, 10);
        ctx.closePath();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
        ctx.fill();
      }
    } else if (shape === 'vehicle_tractor') {
      // Exhaust pipe
      roundRectPath(ctx, 26, -48, 8, 30, 3);
      fillStroke(ctx, '#334155', pal);
      // Cab
      roundRectPath(ctx, -44, -42, 42, 42, 6);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -36, -34, 26, 20, 3);
      fillStroke(ctx, '#bae6fd', pal);
      // Engine hood
      roundRectPath(ctx, -2, -16, 52, 34, 6);
      fillStroke(ctx, pal.primary, pal);
      drawWheel(ctx, -26, 26, 28, wheelSpin, pal);
      drawWheel(ctx, 36, 36, 17, wheelSpin * 1.4, pal);
    } else if (shape === 'vehicle_train') {
      // Chimney & steam
      roundRectPath(ctx, 36, -54, 16, 26, 3);
      fillStroke(ctx, pal.secondary, pal);
      if (lightsOn || isMoving) {
        const st = (t * 2) % 1;
        ctx.globalAlpha = 0.7 - st * 0.5;
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.arc(44 - st * 30, -64 - st * 22, 10 + st * 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Cab & Boiler
      roundRectPath(ctx, -68, -46, 46, 68, 5);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -22, -26, 86, 48, 8);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -58, -36, 26, 22, 3);
      fillStroke(ctx, '#fde68a', pal);
      drawWheel(ctx, -44, 34, 18, wheelSpin, pal);
      drawWheel(ctx, 2, 34, 18, wheelSpin, pal);
      drawWheel(ctx, 44, 34, 18, wheelSpin, pal);
    } else {
      // Car, Taxi, Truck, Bus, Ambulance, Firetruck
      const isTruck = shape === 'vehicle_truck' || shape === 'vehicle_firetruck';
      const isBus = shape === 'vehicle_bus' || shape === 'vehicle_ambulance';
      if (lightsOn) {
        ctx.beginPath();
        ctx.moveTo(72, 4);
        ctx.lineTo(118, -16);
        ctx.lineTo(118, 28);
        ctx.closePath();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.34)';
        ctx.fill();
      }

      if (isBus) {
        roundRectPath(ctx, -78, -34, 156, 66, 12);
        fillStroke(ctx, pal.primary, pal);
        // Windows
        for (let wx = -64; wx <= 36; wx += 32) {
          roundRectPath(ctx, wx, -22, 24, 22, 4);
          fillStroke(ctx, '#bae6fd', pal);
        }
        if (shape === 'vehicle_ambulance') {
          ctx.fillStyle = pal.secondary;
          ctx.fillRect(-28, 6, 26, 8);
          ctx.fillRect(-19, -3, 8, 26);
          // Flashing siren
          const flashRed = Math.sin(t * 14) > 0;
          roundRectPath(ctx, -10, -45, 22, 11, 4);
          fillStroke(ctx, lightsOn ? (flashRed ? '#ef4444' : '#38bdf8') : '#94a3b8', pal);
        }
      } else if (isTruck) {
        // Cargo box
        roundRectPath(ctx, -78, -38, 96, 68, 6);
        fillStroke(ctx, shape === 'vehicle_firetruck' ? pal.primary : pal.secondary, pal);
        if (shape === 'vehicle_firetruck') {
          // Ladder on top
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 4;
          ctx.strokeRect(-72, -50, 82, 10);
          roundRectPath(ctx, 32, -40, 16, 10, 3);
          fillStroke(ctx, lightsOn && Math.sin(t * 14) > 0 ? '#ef4444' : '#38bdf8', pal);
        }
        // Cab
        roundRectPath(ctx, 20, -24, 54, 54, 8);
        fillStroke(ctx, pal.primary, pal);
        roundRectPath(ctx, 34, -16, 30, 20, 4);
        fillStroke(ctx, '#bae6fd', pal);
      } else {
        // Sedan / Taxi
        roundRectPath(ctx, -70, -4, 140, 36, 10);
        fillStroke(ctx, pal.primary, pal);
        // Cabin roof
        ctx.beginPath();
        ctx.moveTo(-42, -4);
        ctx.lineTo(-24, -32);
        ctx.lineTo(28, -32);
        ctx.lineTo(46, -4);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
        // Windows
        ctx.beginPath();
        ctx.moveTo(-32, -6);
        ctx.lineTo(-18, -26);
        ctx.lineTo(22, -26);
        ctx.lineTo(36, -6);
        ctx.closePath();
        fillStroke(ctx, '#bae6fd', pal);
        if (shape === 'vehicle_taxi') {
          roundRectPath(ctx, -12, -44, 24, 12, 3);
          fillStroke(ctx, lightsOn ? '#fef08a' : '#cbd5e1', pal);
        }
      }
      drawWheel(ctx, -44, 34, 19, wheelSpin, pal);
      drawWheel(ctx, 44, 34, 19, wheelSpin, pal);
    }
  }

  // ==================== 3. TOOLS ====================
  else if (shape.startsWith('tool_')) {
    const swing =
      state === 'interact'
        ? Math.sin(t * 9) * 0.45
        : state === 'rotate'
          ? t * 3.5
          : Math.sin(t * 2) * 0.05;
    ctx.rotate(swing);

    if (shape === 'tool_hammer') {
      roundRectPath(ctx, -7, -26, 14, 78, 5);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -34, -44, 68, 22, 6);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'tool_wrench') {
      roundRectPath(ctx, -8, -34, 16, 76, 6);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.arc(0, -40, 18, 0.35 * Math.PI, 2.15 * Math.PI);
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'tool_shovel') {
      roundRectPath(ctx, -6, -54, 12, 74, 4);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.moveTo(-22, 18);
      ctx.lineTo(22, 18);
      ctx.lineTo(14, 52);
      ctx.lineTo(0, 62);
      ctx.lineTo(-14, 52);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'tool_watering_can') {
      if (isActive) ctx.rotate(0.35);
      roundRectPath(ctx, -32, -16, 56, 48, 8);
      fillStroke(ctx, pal.primary, pal);
      // Spout
      ctx.beginPath();
      ctx.moveTo(24, 10);
      ctx.lineTo(54, -18);
      ctx.lineTo(60, -10);
      ctx.lineTo(24, 24);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
      // Water drops when active
      if (isActive) {
        ctx.fillStyle = pal.accent;
        for (let i = 0; i < 4; i++) {
          const drop = ((t * 4 + i * 0.25) % 1) * 32;
          ctx.beginPath();
          ctx.arc(62 + drop * 0.4, -6 + drop, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (shape === 'tool_knife') {
      roundRectPath(ctx, -46, -6, 30, 14, 4);
      fillStroke(ctx, pal.secondary, pal);
      ctx.beginPath();
      ctx.moveTo(-16, -12);
      ctx.lineTo(52, -12);
      ctx.quadraticCurveTo(46, 14, -16, 10);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'tool_broom') {
      roundRectPath(ctx, -5, -62, 10, 74, 4);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.moveTo(-12, 10);
      ctx.lineTo(12, 10);
      ctx.lineTo(30, 56);
      ctx.lineTo(-30, 56);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'tool_pen') {
      ctx.rotate(-0.45);
      roundRectPath(ctx, -7, -48, 14, 74, 5);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.moveTo(-7, 26);
      ctx.lineTo(7, 26);
      ctx.lineTo(0, 48);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'tool_ruler') {
      roundRectPath(ctx, -64, -16, 128, 32, 4);
      fillStroke(ctx, pal.primary, pal);
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 2;
      for (let rx = -52; rx <= 52; rx += 12) {
        ctx.beginPath();
        ctx.moveTo(rx, -16);
        ctx.lineTo(rx, rx % 24 === 0 ? -2 : -7);
        ctx.stroke();
      }
    } else {
      // Wheelbarrow
      drawWheel(ctx, 44, 34, 16, isMoving ? t * 8 : 0, pal);
      ctx.beginPath();
      ctx.moveTo(-42, -16);
      ctx.lineTo(44, -16);
      ctx.lineTo(28, 22);
      ctx.lineTo(-26, 22);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-64, 4);
      ctx.lineTo(44, 34);
      ctx.moveTo(-22, 22);
      ctx.lineTo(-30, 48);
      ctx.stroke();
    }
  }

  // ==================== 4. EQUIPMENT ====================
  else if (shape.startsWith('equip_')) {
    const poweredOn = !isOff && (isActive || state === 'idle');
    if (shape === 'equip_tv') {
      roundRectPath(ctx, -62, -42, 124, 78, 8);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -54, -34, 108, 62, 4);
      fillStroke(ctx, poweredOn ? pal.secondary : '#0f172a', pal);
      if (poweredOn) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        const barY = -24 + ((t * 24) % 44);
        ctx.fillRect(-48, barY, 96, 8);
      }
      // Stand
      roundRectPath(ctx, -12, 36, 24, 12, 2);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -34, 46, 68, 8, 4);
      fillStroke(ctx, pal.primary, pal);
      // Power LED
      ctx.beginPath();
      ctx.arc(48, 30, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = poweredOn ? pal.accent : '#ef4444';
      ctx.fill();
    } else if (shape === 'equip_fridge') {
      roundRectPath(ctx, -38, -60, 76, 114, 8);
      fillStroke(ctx, pal.primary, pal);
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-38, -12);
      ctx.lineTo(38, -12);
      ctx.stroke();
      // Handles
      roundRectPath(ctx, 24, -44, 6, 22, 3);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, 24, 2, 6, 30, 3);
      fillStroke(ctx, pal.secondary, pal);
      if (state === 'interact') {
        roundRectPath(ctx, -30, -6, 48, 52, 4);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.fill();
      }
    } else if (shape === 'equip_washer') {
      roundRectPath(ctx, -44, -52, 88, 104, 8);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.arc(0, 8, 28, 0, Math.PI * 2);
      fillStroke(ctx, '#475569', pal);
      ctx.save();
      ctx.translate(0, 8);
      ctx.rotate(poweredOn ? t * 7 : 0);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      fillStroke(ctx, pal.secondary, pal);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(9, -4, 5, 0, Math.PI * 2);
      ctx.arc(-8, 7, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(28, -36, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = poweredOn ? pal.accent : '#94a3b8';
      ctx.fill();
    } else if (shape === 'equip_laptop') {
      roundRectPath(ctx, -46, -42, 92, 60, 6);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -40, -36, 80, 48, 3);
      fillStroke(ctx, poweredOn ? pal.secondary : '#0f172a', pal);
      if (poweredOn) {
        ctx.fillStyle = pal.accent;
        for (let i = 0; i < 4; i++) {
          const h = 12 + Math.abs(Math.sin(t * 4 + i)) * 22;
          ctx.fillRect(-30 + i * 16, 8 - h, 10, h);
        }
      }
      // Base keyboard
      ctx.beginPath();
      ctx.moveTo(-54, 20);
      ctx.lineTo(54, 20);
      ctx.lineTo(64, 34);
      ctx.lineTo(-64, 34);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'equip_phone') {
      if (state === 'interact') ctx.rotate(Math.sin(t * 26) * 0.14);
      roundRectPath(ctx, -26, -46, 52, 92, 10);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -21, -36, 42, 72, 5);
      fillStroke(ctx, poweredOn ? pal.secondary : '#0f172a', pal);
      if (poweredOn) {
        roundRectPath(ctx, -14, -14, 28, 16, 4);
        ctx.fillStyle = pal.accent;
        ctx.fill();
      }
    } else if (shape === 'equip_drill') {
      if (poweredOn) ctx.translate(Math.sin(t * 40) * 1.5, 0);
      roundRectPath(ctx, -36, -26, 62, 30, 8);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -18, 2, 18, 42, 5);
      fillStroke(ctx, pal.secondary, pal);
      // Drill bit
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(26, -11);
      ctx.lineTo(66, -11);
      ctx.stroke();
    } else if (shape === 'equip_pump') {
      roundRectPath(ctx, -46, -18, 72, 46, 8);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, 26, -26, 22, 30, 4);
      fillStroke(ctx, pal.secondary, pal);
      if (poweredOn) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(48, -14);
        ctx.quadraticCurveTo(72, -16 + Math.sin(t * 14) * 5, 86, 18);
        ctx.stroke();
      }
    } else {
      // Printer
      roundRectPath(ctx, -50, -14, 100, 46, 8);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -32, -38, 64, 24, 3);
      fillStroke(ctx, '#ffffff', pal);
      const paperOut = poweredOn ? 14 + ((t * 18) % 24) : 14;
      roundRectPath(ctx, -28, 20, 56, paperOut, 2);
      fillStroke(ctx, '#ffffff', pal);
      ctx.beginPath();
      ctx.arc(34, -2, 4, 0, Math.PI * 2);
      ctx.fillStyle = poweredOn ? pal.accent : '#94a3b8';
      ctx.fill();
    }
  }

  // ==================== 5. PLANTS & VEGETABLES ====================
  else if (shape.startsWith('plant_')) {
    const sway = Math.sin(t * (state === 'interact' ? 6 : 2.3)) * 0.09;
    ctx.rotate(sway);

    if (shape === 'plant_tree') {
      // Trunk
      roundRectPath(ctx, -14, -6, 28, 70, 6);
      fillStroke(ctx, pal.secondary, pal);
      // Layered foliage crown
      const puffs = [
        [0, -40, 40],
        [-30, -18, 30],
        [30, -18, 30],
        [-18, -54, 26],
        [20, -52, 26],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
      }
      ctx.beginPath();
      ctx.arc(-8, -46, 18, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
    } else if (shape === 'plant_potted') {
      // Leaves
      for (const ang of [-0.55, -0.18, 0.2, 0.55]) {
        ctx.save();
        ctx.translate(0, 6);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, -32, 13, 30, 0, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
        ctx.restore();
      }
      // Pot
      ctx.beginPath();
      ctx.moveTo(-28, 6);
      ctx.lineTo(28, 6);
      ctx.lineTo(20, 52);
      ctx.lineTo(-20, 52);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -32, 0, 64, 12, 4);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'plant_flower') {
      // Stem & leaves
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 52);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-18, 28, 16, 8, -0.4, 0, Math.PI * 2);
      ctx.ellipse(18, 24, 16, 8, 0.4, 0, Math.PI * 2);
      fillStroke(ctx, pal.accent, pal);
      // Petals
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 20, -16 + Math.sin(a) * 20, 12, 8, a, 0, Math.PI * 2);
        fillStroke(ctx, pal.secondary, pal);
      }
      ctx.beginPath();
      ctx.arc(0, -16, 13, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'plant_carrot') {
      // Leafy top
      for (const a of [-0.4, 0, 0.4]) {
        ctx.beginPath();
        ctx.ellipse(a * 28, -42, 8, 20, a, 0, Math.PI * 2);
        fillStroke(ctx, pal.secondary, pal);
      }
      // Carrot body
      ctx.beginPath();
      ctx.moveTo(-22, -24);
      ctx.quadraticCurveTo(0, -32, 22, -24);
      ctx.lineTo(0, 54);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'plant_pumpkin') {
      for (const ox of [-22, 22, 0]) {
        ctx.beginPath();
        ctx.ellipse(ox, 10, ox === 0 ? 28 : 22, 34, 0, 0, Math.PI * 2);
        fillStroke(ctx, ox === 0 ? pal.accent : pal.primary, pal);
      }
      roundRectPath(ctx, -6, -38, 12, 20, 4);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'plant_leafy' || shape === 'plant_cabbage') {
      for (const ang of [-0.55, 0.55, -0.22, 0.22, 0]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 4, 24, 34, 0, 0, Math.PI * 2);
        fillStroke(ctx, ang === 0 ? pal.secondary : pal.primary, pal);
        ctx.restore();
      }
    } else if (shape === 'plant_potato') {
      const spuds = [
        [-18, 10, 26, 18, -0.2],
        [18, 14, 24, 17, 0.25],
        [0, -8, 25, 17, 0.08],
      ];
      for (const [x, y, rx, ry, r] of spuds) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
      }
    } else {
      // Tomato, Apple, Watermelon, Mango
      ctx.beginPath();
      ctx.ellipse(
        0,
        8,
        shape === 'plant_watermelon' ? 44 : 34,
        shape === 'plant_mango' ? 38 : 32,
        shape === 'plant_mango' ? 0.35 : 0,
        0,
        Math.PI * 2
      );
      fillStroke(ctx, pal.primary, pal);
      if (shape === 'plant_watermelon') {
        ctx.strokeStyle = pal.secondary;
        ctx.lineWidth = 5;
        for (const sx of [-20, 0, 20]) {
          ctx.beginPath();
          ctx.moveTo(sx, -22);
          ctx.quadraticCurveTo(sx + 6, 8, sx, 38);
          ctx.stroke();
        }
      } else {
        // Leaf
        ctx.beginPath();
        ctx.ellipse(12, -28, 14, 7, -0.4, 0, Math.PI * 2);
        fillStroke(ctx, '#22c55e', pal);
      }
      // Glossy highlight
      ctx.beginPath();
      ctx.ellipse(-12, -4, 7, 13, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fill();
    }
  }

  // ==================== 6. PROPS & OBJECTS ====================
  else if (shape.startsWith('prop_')) {
    if (shape === 'prop_cup') {
      // Steam
      if (!isOff) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3;
        for (const sx of [-10, 6]) {
          ctx.beginPath();
          ctx.moveTo(sx, -22);
          ctx.quadraticCurveTo(sx + Math.sin(t * 4 + sx) * 8, -38, sx, -52);
          ctx.stroke();
        }
      }
      // Handle
      ctx.beginPath();
      ctx.arc(28, 6, 14, -Math.PI / 2, Math.PI / 2);
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 7;
      ctx.stroke();
      // Cup body
      roundRectPath(ctx, -28, -16, 56, 52, 10);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.ellipse(0, -14, 24, 7, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'prop_bowl') {
      // Chopsticks
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-40, -18);
      ctx.lineTo(44, -8);
      ctx.moveTo(-38, -26);
      ctx.lineTo(46, -12);
      ctx.stroke();
      // Rice mound
      ctx.beginPath();
      ctx.arc(0, -4, 30, Math.PI, 0);
      fillStroke(ctx, '#ffffff', pal);
      // Bowl
      ctx.beginPath();
      ctx.arc(0, -4, 38, 0, Math.PI);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(-32, 4, 64, 7);
    } else if (shape === 'prop_backpack') {
      roundRectPath(ctx, -34, -36, 68, 82, 18);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -24, 6, 48, 30, 8);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -8, -4, 16, 12, 3);
      fillStroke(ctx, pal.accent, pal);
    } else if (shape === 'prop_umbrella') {
      const openFactor =
        state === 'close' || state === 'deactivate'
          ? 0.14
          : state === 'interact'
            ? 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * 2.4))
            : 1;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(0, 48);
      ctx.arc(-8, 48, 8, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      if (openFactor < 0.3) {
        // Folded tight cone silhouette
        ctx.moveTo(0, -34);
        ctx.lineTo(-10, 22);
        ctx.lineTo(10, 22);
        ctx.closePath();
      } else {
        ctx.ellipse(0, -4, 52 * openFactor, 34 + (1 - openFactor) * 12, 0, Math.PI, 0);
        ctx.closePath();
      }
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'prop_ball') {
      ctx.rotate(isMoving || state === 'rotate' ? t * 6 : 0);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      fillStroke(ctx, pal.secondary, pal);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 28, Math.sin(a) * 28, 7, 0, Math.PI * 2);
        ctx.fillStyle = pal.secondary;
        ctx.fill();
      }
    } else if (shape === 'prop_clock') {
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      fillStroke(ctx, pal.secondary, pal);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      // Hands
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(t * 0.4) * 18, Math.sin(t * 0.4) * 18);
      ctx.stroke();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(t * 2.5) * 26, Math.sin(t * 2.5) * 26);
      ctx.stroke();
    } else if (shape === 'prop_gift') {
      const lidLift = isActive ? -14 : 0;
      roundRectPath(ctx, -34, -8, 68, 52, 6);
      fillStroke(ctx, pal.primary, pal);
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(-8, -8, 16, 52);
      // Lid
      roundRectPath(ctx, -40, -24 + lidLift, 80, 18, 5);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.ellipse(-12, -32 + lidLift, 14, 9, -0.3, 0, Math.PI * 2);
      ctx.ellipse(12, -32 + lidLift, 14, 9, 0.3, 0, Math.PI * 2);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'prop_flip_counter') {
      roundRectPath(ctx, -48, -38, 96, 70, 8);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -44, -34, 88, 20, 4);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -38, -8, 34, 34, 4);
      fillStroke(ctx, '#0f172a', pal);
      roundRectPath(ctx, 4, -8, 34, 34, 4);
      fillStroke(ctx, '#0f172a', pal);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3', -21, 10);
      ctx.fillText('0', 21, 10);
    } else if (shape === 'prop_phone_display') {
      roundRectPath(ctx, -28, -48, 56, 96, 10);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -23, -42, 46, 84, 6);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -18, -10, 36, 14, 4);
      fillStroke(ctx, '#ffffff', pal);
      roundRectPath(ctx, -18, 10, 36, 14, 4);
      fillStroke(ctx, '#ffffff', pal);
    } else if (shape === 'prop_traffic_light') {
      roundRectPath(ctx, -6, 10, 12, 46, 3);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -22, -52, 44, 66, 8);
      fillStroke(ctx, pal.primary, pal);
      const colors = ['#ef4444', '#facc15', '#22c55e'];
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, -37 + i * 19, 7, 0, Math.PI * 2);
        fillStroke(ctx, colors[i]!, pal);
      }
    } else if (shape === 'prop_window_blinds') {
      roundRectPath(ctx, -46, -44, 92, 88, 6);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -40, -38, 80, 76, 4);
      fillStroke(ctx, pal.accent, pal);
      for (let i = 0; i < 6; i++) {
        roundRectPath(ctx, -38, -32 + i * 12, 76, 6, 2);
        fillStroke(ctx, pal.primary, pal);
      }
    } else if (shape === 'prop_diegetic_sign') {
      roundRectPath(ctx, -5, -4, 10, 56, 3);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -34, -46, 68, 46, 6);
      fillStroke(ctx, pal.primary, pal);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STOP', 0, -23);
    } else {
      // Golden key
      ctx.rotate(state === 'rotate' ? t * 4 : Math.sin(t * 2) * 0.1);
      ctx.beginPath();
      ctx.arc(-30, 0, 18, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.arc(-30, 0, 7, 0, Math.PI * 2);
      ctx.fillStyle = pal.secondary;
      ctx.fill();
      roundRectPath(ctx, -14, -5, 62, 10, 4);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, 22, 5, 8, 14, 2);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, 36, 5, 8, 18, 2);
      fillStroke(ctx, pal.primary, pal);
    }
  }

  // ==================== 7. FURNITURE ====================
  else if (shape.startsWith('furn_')) {
    if (shape === 'furn_table') {
      roundRectPath(ctx, -56, -2, 12, 54, 3);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, 44, -2, 12, 54, 3);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -68, -16, 136, 18, 5);
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'furn_chair') {
      roundRectPath(ctx, -30, -56, 12, 108, 4);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -30, -48, 52, 24, 5);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -30, 2, 60, 14, 5);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, 18, 14, 12, 38, 3);
      fillStroke(ctx, pal.secondary, pal);
    } else if (shape === 'furn_sofa') {
      roundRectPath(ctx, -68, -32, 136, 52, 12);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -62, 2, 124, 32, 10);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -76, -8, 22, 46, 8);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, 54, -8, 22, 46, 8);
      fillStroke(ctx, pal.secondary, pal);
      // Throw pillow
      roundRectPath(ctx, -44, -14, 24, 20, 6);
      fillStroke(ctx, pal.accent, pal);
    } else if (shape === 'furn_bed') {
      roundRectPath(ctx, -74, -44, 16, 92, 5);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -62, 6, 134, 36, 6);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -58, -10, 126, 26, 8);
      fillStroke(ctx, pal.primary, pal);
      // Pillow
      roundRectPath(ctx, -56, -22, 34, 18, 7);
      fillStroke(ctx, pal.accent, pal);
    } else if (shape === 'furn_cabinet') {
      roundRectPath(ctx, -48, -62, 96, 118, 6);
      fillStroke(ctx, pal.primary, pal);
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -60);
      ctx.lineTo(0, 54);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-8, -4, 4, 0, Math.PI * 2);
      ctx.arc(8, -4, 4, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
    } else if (shape === 'furn_lamp') {
      const lampOn = !isOff;
      if (lampOn) {
        const g = ctx.createRadialGradient(0, -24, 8, 0, -24, 62);
        g.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        g.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -24, 62, 0, Math.PI * 2);
        ctx.fill();
      }
      roundRectPath(ctx, -6, -6, 12, 52, 4);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -24, 42, 48, 12, 5);
      fillStroke(ctx, pal.secondary, pal);
      ctx.beginPath();
      ctx.moveTo(-22, -46);
      ctx.lineTo(22, -46);
      ctx.lineTo(36, -6);
      ctx.lineTo(-36, -6);
      ctx.closePath();
      fillStroke(ctx, lampOn ? pal.accent : pal.primary, pal);
    } else if (shape === 'furn_fan') {
      const fanOn = !isOff;
      roundRectPath(ctx, -5, 4, 10, 52, 4);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -28, 48, 56, 10, 5);
      fillStroke(ctx, pal.accent, pal);
      // Cage
      ctx.beginPath();
      ctx.arc(0, -22, 36, 0, Math.PI * 2);
      fillStroke(ctx, 'rgba(226, 232, 240, 0.35)', pal);
      // Spinning blades
      ctx.save();
      ctx.translate(0, -22);
      ctx.rotate(fanOn ? t * 14 : 0);
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.ellipse(0, -16, 9, 17, 0, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      fillStroke(ctx, pal.accent, pal);
      ctx.restore();
    } else {
      // Bookshelf
      roundRectPath(ctx, -52, -62, 104, 118, 6);
      fillStroke(ctx, pal.primary, pal);
      const bookColors = ['#ef4444', '#38bdf8', '#facc15', '#22c55e', '#a855f7'];
      for (let row = 0; row < 3; row++) {
        const sy = -44 + row * 36;
        ctx.fillStyle = '#451a03';
        ctx.fillRect(-44, sy, 88, 28);
        for (let b = 0; b < 6; b++) {
          ctx.fillStyle = bookColors[(row * 3 + b) % bookColors.length]!;
          ctx.fillRect(-40 + b * 14, sy + 4, 11, 24);
        }
      }
    }
  }

  // ==================== 8. ENVIRONMENT ====================
  else {
    if (shape === 'env_cloud') {
      const drift = isMoving ? Math.sin(t * 1.4) * 14 : Math.sin(t * 0.8) * 6;
      ctx.translate(drift, 0);
      const blobs = [
        [-30, 8, 24],
        [0, -6, 30],
        [32, 8, 22],
        [-8, 12, 24],
        [14, 12, 22],
      ];
      for (const [bx, by, br] of blobs) {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        fillStroke(ctx, pal.primary, pal);
      }
    } else if (shape === 'env_sun') {
      ctx.save();
      ctx.rotate(t * 0.8);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.lineTo(Math.cos(a) * 48, Math.sin(a) * 48);
        ctx.strokeStyle = pal.secondary;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
    } else if (shape === 'env_fire') {
      const lit = !isOff;
      // Logs
      ctx.save();
      ctx.rotate(0.24);
      roundRectPath(ctx, -38, 24, 76, 14, 5);
      fillStroke(ctx, pal.accent, pal);
      ctx.restore();
      ctx.save();
      ctx.rotate(-0.24);
      roundRectPath(ctx, -38, 24, 76, 14, 5);
      fillStroke(ctx, pal.accent, pal);
      ctx.restore();
      if (lit) {
        const flicker = Math.sin(t * 15) * 6;
        ctx.beginPath();
        ctx.moveTo(-28, 24);
        ctx.quadraticCurveTo(-30, -14, flicker * 0.5, -52 + flicker * 0.6);
        ctx.quadraticCurveTo(32, -14, 28, 24);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
        ctx.beginPath();
        ctx.moveTo(-14, 22);
        ctx.quadraticCurveTo(-14, -4, -flicker * 0.3, -28);
        ctx.quadraticCurveTo(16, -4, 14, 22);
        ctx.closePath();
        fillStroke(ctx, pal.secondary, pal);
      }
    } else if (shape === 'env_water') {
      ctx.beginPath();
      ctx.ellipse(0, 12, 82, 26, 0, 0, Math.PI * 2);
      fillStroke(ctx, pal.primary, pal);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3.5;
      for (let row = -1; row <= 1; row++) {
        const ox = ((t * 24 + row * 22) % 36) - 18;
        ctx.beginPath();
        ctx.moveTo(-48 + ox, 12 + row * 10);
        ctx.quadraticCurveTo(-24 + ox, 5 + row * 10, ox, 12 + row * 10);
        ctx.quadraticCurveTo(24 + ox, 19 + row * 10, 48 + ox, 12 + row * 10);
        ctx.stroke();
      }
    } else if (shape === 'env_mountain') {
      ctx.beginPath();
      ctx.moveTo(-88, 44);
      ctx.lineTo(-26, -46);
      ctx.lineTo(34, 44);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.moveTo(-14, 44);
      ctx.lineTo(38, -28);
      ctx.lineTo(88, 44);
      ctx.closePath();
      fillStroke(ctx, pal.secondary, pal);
      // Snow cap
      ctx.beginPath();
      ctx.moveTo(-26, -46);
      ctx.lineTo(-42, -22);
      ctx.lineTo(-26, -16);
      ctx.lineTo(-10, -22);
      ctx.closePath();
      fillStroke(ctx, pal.accent, pal);
    } else if (shape === 'env_fence') {
      roundRectPath(ctx, -74, -4, 148, 10, 3);
      fillStroke(ctx, pal.secondary, pal);
      roundRectPath(ctx, -74, 22, 148, 10, 3);
      fillStroke(ctx, pal.secondary, pal);
      for (let fx = -60; fx <= 60; fx += 30) {
        ctx.beginPath();
        ctx.moveTo(fx - 9, 44);
        ctx.lineTo(fx - 9, -22);
        ctx.lineTo(fx, -34);
        ctx.lineTo(fx + 9, -22);
        ctx.lineTo(fx + 9, 44);
        ctx.closePath();
        fillStroke(ctx, pal.primary, pal);
      }
    } else if (shape === 'env_streetlamp') {
      const lit = !isOff;
      roundRectPath(ctx, -6, -54, 12, 110, 4);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -20, 46, 40, 10, 4);
      fillStroke(ctx, pal.primary, pal);
      roundRectPath(ctx, -4, -60, 42, 8, 4);
      fillStroke(ctx, pal.primary, pal);
      if (lit) {
        const g = ctx.createRadialGradient(30, -44, 6, 30, -20, 56);
        g.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        g.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(30, -24, 56, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(30, -46, 11, 0, Math.PI * 2);
      fillStroke(ctx, lit ? pal.secondary : '#94a3b8', pal);
    } else {
      // Rock
      ctx.beginPath();
      ctx.moveTo(-54, 34);
      ctx.lineTo(-42, -10);
      ctx.lineTo(-8, -26);
      ctx.lineTo(36, -12);
      ctx.lineTo(54, 34);
      ctx.closePath();
      fillStroke(ctx, pal.primary, pal);
      ctx.beginPath();
      ctx.ellipse(-10, -14, 22, 8, -0.15, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawStudioAssetOnCanvas(
  ctx: CanvasRenderingContext2D,
  asset: StudioAsset,
  centerX: number,
  centerY: number,
  boxWidth: number,
  boxHeight: number,
  opts: DrawAssetOptions = {}
): void {
  const style = opts.styleOverride ?? asset.style;
  const state = opts.state ?? asset.animationList[0] ?? 'idle';
  const facing = opts.facing ?? asset.facing ?? 'right';
  const fps = opts.fps ?? 24;
  const speed = opts.speed ?? 1;
  const frame = opts.frame ?? 0;
  const t = (frame / Math.max(1, fps)) * speed;

  const variant = opts.variantId
    ? asset.variants.find((v) => v.id === opts.variantId)
    : asset.variants[0];
  const effectiveSvg = variant?.svgCode || asset.svgCode;

  ctx.save();
  ctx.translate(centerX, centerY);

  // Facing flip
  if (facing === 'left') {
    ctx.scale(-1, 1);
  } else if (facing === 'front') {
    ctx.scale(0.88, 1);
  } else if (facing === 'back') {
    ctx.scale(-0.88, 1);
  }

  // Image / SVG / SpriteSheet branch
  if (
    (asset.sourceKind === 'image' ||
      asset.sourceKind === 'spritesheet' ||
      asset.sourceKind === 'svg') &&
    (asset.sourceDataUrl || effectiveSvg)
  ) {
    const src =
      asset.sourceKind === 'svg' && effectiveSvg
        ? svgToDataUrl(effectiveSvg)
        : asset.sourceDataUrl || (effectiveSvg ? svgToDataUrl(effectiveSvg) : '');
    const cacheKey = `${asset.assetId}:${variant?.id ?? 'base'}:${src.slice(0, 64)}:${src.length}`;
    const entry = getCachedAssetBitmap(cacheKey, src, opts.onImageLoaded);

    if (entry.status === 'ready' && entry.img) {
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = style !== 'pixel_art';

      // Subtle live motion envelope for SVG/single-image assets
      const bob =
        state === 'jump'
          ? -Math.abs(Math.sin(t * 5)) * boxHeight * 0.14
          : state === 'walk' || state === 'run' || state === 'move'
            ? -Math.abs(Math.sin(t * 7)) * boxHeight * 0.05
            : Math.sin(t * 2.4) * boxHeight * 0.02;
      const rot =
        state === 'rotate'
          ? t * 3
          : state === 'interact'
            ? Math.sin(t * 8) * 0.14
            : 0;

      ctx.translate(0, bob);
      ctx.rotate(rot);

      if (asset.sourceKind === 'spritesheet' && asset.spriteSheet) {
        const { cols, rows, frameCount, fps: sheetFps } = asset.spriteSheet;
        const idx = Math.floor((frame / Math.max(1, fps)) * sheetFps * speed) % Math.max(1, frameCount);
        const col = idx % cols;
        const row = Math.floor(idx / cols) % rows;
        const sw = entry.img.width / cols;
        const sh = entry.img.height / rows;
        ctx.drawImage(
          entry.img,
          col * sw,
          row * sh,
          sw,
          sh,
          -boxWidth / 2,
          -boxHeight / 2,
          boxWidth,
          boxHeight
        );
      } else {
        const ratio = Math.min(
          boxWidth / Math.max(1, entry.img.width),
          boxHeight / Math.max(1, entry.img.height)
        );
        const dw = entry.img.width * ratio;
        const dh = entry.img.height * ratio;
        ctx.drawImage(entry.img, -dw / 2, -dh / 2, dw, dh);
      }
      ctx.imageSmoothingEnabled = prevSmooth;
      ctx.restore();
      return;
    }

    if (entry.status === 'error') {
      drawFallbackMissingGraphic(ctx, boxWidth, boxHeight, asset.name);
      ctx.restore();
      return;
    }
  }

  // Procedural Canvas Renderer (supports true Pixel Art nearest-neighbor downscale/upscale!)
  const pal = resolvePalette(asset, style, opts.variantId);
  if (style === 'pixel_art' && typeof document !== 'undefined') {
    const pxSize = 36;
    const off = document.createElement('canvas');
    off.width = pxSize;
    off.height = pxSize;
    const octx = off.getContext('2d');
    if (octx) {
      octx.translate(pxSize / 2, pxSize / 2);
      octx.scale(pxSize / 170, pxSize / 170);
      drawProceduralShape(octx, asset, pal, state, t);
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      const side = Math.min(boxWidth, boxHeight);
      ctx.drawImage(off, -side / 2, -side / 2, side, side);
      ctx.imageSmoothingEnabled = prevSmooth;
      ctx.restore();
      return;
    }
  }

  const unitScale = Math.min(boxWidth, boxHeight) / 175;
  ctx.scale(unitScale, unitScale);
  drawProceduralShape(ctx, asset, pal, state, t);
  ctx.restore();
}

export function renderAssetThumbnailDataUrl(
  asset: StudioAsset,
  styleOverride?: GraphicStyle
): string {
  const effectiveStyle = styleOverride ?? asset.style;
  const cacheKey = `${asset.assetId}:${effectiveStyle}:${asset.updatedAt}:${asset.primaryColor}`;
  const cached = THUMB_CACHE.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  drawStudioAssetOnCanvas(ctx, asset, 80, 66, 132, 108, {
    styleOverride: effectiveStyle,
    state: asset.animationList[0] ?? 'idle',
    frame: 6,
    fps: 24,
  });

  const url = canvas.toDataURL('image/png');
  pruneCache(THUMB_CACHE, MAX_THUMB_CACHE);
  THUMB_CACHE.set(cacheKey, url);
  return url;
}

export function drawPlacedSceneAssetsOnCanvas(
  ctx: CanvasRenderingContext2D,
  placedAssets: readonly PlacedSceneAsset[],
  assetById: ReadonlyMap<string, StudioAsset>,
  canvasWidth: number,
  canvasHeight: number,
  frame: number,
  fps: number,
  options?: {
    selectedInstanceId?: string | null;
    projectStyle?: GraphicStyle;
    isSpeaking?: boolean;
    onImageLoaded?: () => void;
  }
): void {
  if (placedAssets.length === 0) return;

  const sorted = [...placedAssets].sort((a, b) => a.zIndex - b.zIndex);
  const baseUnit = Math.min(canvasWidth, canvasHeight) * 0.24;

  for (const placed of sorted) {
    const asset = assetById.get(placed.assetId);
    if (!asset) continue;

    const evalTf = interpolateAssetTransform(placed, frame);
    if (!evalTf.visibleAtFrame || evalTf.opacity <= 0.01) continue;

    const cx = (evalTf.x / 100) * canvasWidth;
    const cy = (evalTf.y / 100) * canvasHeight;
    const aspectRatio = asset.defaultWidth / Math.max(1, asset.defaultHeight);
    const drawW = baseUnit * evalTf.scale * Math.sqrt(aspectRatio);
    const drawH = baseUnit * evalTf.scale / Math.sqrt(aspectRatio);

    // Character attachment & interaction trigger subtle response
    let triggerOffsetY = 0;
    let triggerState = placed.animationState;
    if (placed.interactionTrigger === 'react_on_talk' && options?.isSpeaking) {
      triggerOffsetY = -Math.abs(Math.sin((frame / Math.max(1, fps)) * 10)) * 8;
      if (asset.animationList.includes('interact')) {
        triggerState = 'interact';
      }
    } else if (placed.interactionTrigger === 'auto_activate' && asset.animationList.includes('activate')) {
      triggerState = 'activate';
    }

    ctx.save();
    ctx.globalAlpha = evalTf.opacity;
    ctx.translate(cx, cy + triggerOffsetY);
    ctx.rotate((evalTf.rotation * Math.PI) / 180);
    if (placed.flipX) {
      ctx.scale(-1, 1);
    }

    drawStudioAssetOnCanvas(ctx, asset, 0, 0, drawW, drawH, {
      state: triggerState,
      facing: placed.facing,
      styleOverride: asset.source === 'builtin' ? options?.projectStyle ?? asset.style : asset.style,
      variantId: placed.variantId,
      frame,
      fps,
      speed: placed.animationSpeed,
      onImageLoaded: options?.onImageLoaded,
    });

    // Selection bounding box in editor preview (never drawn in export when selectedInstanceId is null/undefined)
    if (options?.selectedInstanceId && options.selectedInstanceId === placed.instanceId) {
      ctx.save();
      if (placed.flipX) ctx.scale(-1, 1);
      ctx.strokeStyle = '#ffd84a';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(-drawW / 2 - 4, -drawH / 2 - 4, drawW + 8, drawH + 8);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(-drawW / 2 - 7, -drawH / 2 - 7, 6, 6);
      ctx.fillRect(drawW / 2 + 1, -drawH / 2 - 7, 6, 6);
      ctx.fillRect(-drawW / 2 - 7, drawH / 2 + 1, 6, 6);
      ctx.fillRect(drawW / 2 + 1, drawH / 2 + 1, 6, 6);
      ctx.restore();
    }

    ctx.restore();
  }
}
