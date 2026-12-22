/**
 * 3D Diegetic Explainer Charts & Slot-Reel ("Quay Thưởng TING!") Stage Engine.
 *
 * Replaces flat 2D screen-stuck boxes with real Three.js multi-part PBR 3D sculptures
 * floating beside/above the character inside the 3D scene:
 *  - `stat` (or `style=slot`): Physical 3D metallic arcade jackpot chassis with rotating
 *    cylindrical digit drums, left-to-right spring lock-in, expanding golden 3D halo,
 *    radiating 3D star sparks, and "TING!" trigger event.
 *  - `bar`: Volumetric 3D extruded rising columns on a beveled stage plinth with floating
 *    3D animated numeric badges & golden peak burst.
 *  - `pie`: Extruded beveled 3D donut/pie wedge sculpture with radially popped hero slice
 *    & crisp 3D legend plaque.
 *  - `gauge`: Physical 3D semicircular segmented arc + animated metallic pointer needle.
 *  - `compare` / `line` / `ledger` / `flow` / `timeline`: 3D angled metallic holographic
 *    display console with real beveled frame, crown lightbar, live CanvasTexture screen,
 *    depth perspective, and golden TING burst.
 */

import * as THREE from 'three';
import type { ExplainerDiagram } from '../../schemas';
import {
  animateFormattedNumberString,
  drawExplainerDiagramOnCanvas,
  formatDiagramValue,
} from '../../../../src/studio/explainerDiagram';

export interface Diagram3DUpdateOptions {
  camera: THREE.PerspectiveCamera;
  actorWorldPos: readonly [number, number, number];
  actorHeadTopY: number;
  isPortrait: boolean;
  shotElapsedSec: number;
  shotDurationSec: number;
}

export interface Diagram3DEvalResult {
  visible: boolean;
  worldCenter: THREE.Vector3;
  tingTimeSec: number;
  isTingActive: boolean;
  justTriggeredTing: boolean;
  lockedReels: number;
  totalReels: number;
}

export function shouldRenderDiagramIn3D(diagram: ExplainerDiagram | undefined | null): boolean {
  if (!diagram) return false;
  if (diagram.style === '2d') return false;
  // Keep bespoke physics/astronomy orbit vector simulations on the dedicated overlay
  if (diagram.type === 'orbit' && diagram.style !== '3d' && diagram.style !== 'slot') {
    return false;
  }
  return true;
}

/**
 * Deterministic timestamp (seconds from shot start) when the 3D chart / slot-reel locks in with "TING!".
 * Used by BOTH the 3D animation engine AND the offline MP4 audio chime mixer for exact 0ms sync.
 */
export function computeDiagramTingTimeSec(
  diagram: ExplainerDiagram,
  shotDurationSec: number
): number {
  const safeDur = Math.max(1.2, shotDurationSec);
  if (diagram.type === 'stat' || diagram.style === 'slot') {
    return Math.min(safeDur * 0.56, Math.max(1.15, Math.min(2.15, safeDur - 0.85)));
  }
  return Math.min(safeDur * 0.48, Math.max(0.95, Math.min(1.85, safeDur - 0.85)));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function createCanvas2D(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTextPlaqueTexture(
  text: string,
  opts: {
    w: number;
    h: number;
    bg: string;
    border?: string;
    fg: string;
    fontPx: number;
    subText?: string;
    align?: CanvasTextAlign;
  }
): THREE.CanvasTexture | null {
  const c = createCanvas2D(opts.w, opts.h);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.clearRect(0, 0, opts.w, opts.h);
  // Rounded glossy badge background
  const r = Math.min(opts.h * 0.28, 22);
  ctx.beginPath();
  ctx.moveTo(r, 2);
  ctx.lineTo(opts.w - r, 2);
  ctx.quadraticCurveTo(opts.w - 2, 2, opts.w - 2, r);
  ctx.lineTo(opts.w - 2, opts.h - r);
  ctx.quadraticCurveTo(opts.w - 2, opts.h - 2, opts.w - r, opts.h - 2);
  ctx.lineTo(r, opts.h - 2);
  ctx.quadraticCurveTo(2, opts.h - 2, 2, opts.h - r);
  ctx.lineTo(2, r);
  ctx.quadraticCurveTo(2, 2, r, 2);
  ctx.closePath();

  ctx.fillStyle = opts.bg;
  ctx.fill();
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.fillStyle = opts.fg;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  const maxTextW = opts.w - 24;
  let fontPx = opts.fontPx;
  ctx.font = `800 ${fontPx}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  while (fontPx > 14 && ctx.measureText(text).width > maxTextW) {
    fontPx -= 2;
    ctx.font = `800 ${fontPx}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  }
  const tx = opts.align === 'left' ? 16 : opts.w * 0.5;
  const ty = opts.subText ? opts.h * 0.38 : opts.h * 0.52;
  ctx.fillText(text, tx, ty);

  if (opts.subText) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${Math.max(14, Math.round(fontPx * 0.58))}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    ctx.fillText(opts.subText, tx, opts.h * 0.74, maxTextW);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-DPI cylindrical digit strip texture (0..9 evenly spaced around cylinder circumference)
 * for physical 3D spinning casino/lottery number reels!
 */
function makeDigitDrumTexture(accentHex: string): THREE.CanvasTexture | null {
  const w = 160;
  const h = 1024; // 10 slots vertically (each ~102.4px) mapped along cylinder circumference
  const c = createCanvas2D(w, h);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Deep obsidian metallic drum face
  const bgGrad = ctx.createLinearGradient(0, 0, w, 0);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(0.5, '#1e293b');
  bgGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const slotH = h / 10;
  for (let d = 0; d < 10; d++) {
    const cy = d * slotH + slotH * 0.5;
    // Metallic divider tick between digits
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(6, d * slotH, w - 12, 3);

    // Subtle glowing gold/accent digit with crisp dark stroke
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 74px "Plus Jakarta Sans", "Arial Black", sans-serif`;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(String(d), w * 0.5, cy + 2);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.strokeText(String(d), w * 0.5, cy + 2);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

interface SlotReelHandle {
  mesh: THREE.Mesh;
  targetDigit: number;
  lockTimeSec: number;
  baseSpinRate: number;
  ringMat: THREE.MeshStandardMaterial;
}

interface BarColumnHandle {
  barMesh: THREE.Mesh;
  capMesh: THREE.Mesh;
  badgeMesh: THREE.Mesh;
  badgeCanvas: HTMLCanvasElement | null;
  badgeCtx: CanvasRenderingContext2D | null;
  badgeTex: THREE.CanvasTexture | null;
  targetHeight: number;
  targetVal: number;
  displayValue?: string;
  barIndex: number;
  isHero: boolean;
  colorHex: string;
}

interface BuiltDiagram3D {
  signature: string;
  diagram: ExplainerDiagram;
  kind: 'slot' | 'bar' | 'pie' | 'gauge' | 'holo';
  contentGroup: THREE.Group;
  burstRing: THREE.Mesh;
  burstRingMat: THREE.MeshBasicMaterial;
  burstSparks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; speed: number }>;
  crownMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  // Slot-reel specific
  slotReels?: SlotReelHandle[];
  // Bar-chart specific
  barColumns?: BarColumnHandle[];
  // Pie specific
  pieWheel?: THREE.Group;
  pieHeroSlice?: THREE.Group;
  pieHeroDir?: THREE.Vector3;
  // Gauge specific
  gaugeNeedle?: THREE.Group;
  gaugeTargetAngle?: number;
  // Holo board specific
  holoCanvas?: HTMLCanvasElement | null;
  holoCtx?: CanvasRenderingContext2D | null;
  holoTex?: THREE.CanvasTexture | null;
  holoLastStep?: number;
  // Disposal tracking
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

const PALETTE_3D = ['#f59e0b', '#38bdf8', '#22c55e', '#f43f5e', '#a855f7', '#06b6d4'];

export class ExplainerDiagram3DStage {
  public readonly root = new THREE.Group();
  private readonly anchorGroup = new THREE.Group();
  private current: BuiltDiagram3D | null = null;
  private lastTingKey = '';
  private prevWasTing = false;

  constructor() {
    this.root.name = 'explainer_diagram_3d_stage';
    this.root.visible = false;
    this.root.add(this.anchorGroup);
  }

  public hide(): void {
    this.root.visible = false;
    this.prevWasTing = false;
  }

  private disposeCurrent(): void {
    if (!this.current) return;
    this.anchorGroup.remove(this.current.contentGroup);
    for (const g of this.current.geometries) g.dispose();
    for (const m of this.current.materials) m.dispose();
    for (const t of this.current.textures) t.dispose();
    this.current = null;
  }

  public dispose(): void {
    this.disposeCurrent();
  }

  private createBurstEffects(
    parent: THREE.Group,
    accentColor: THREE.Color,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[]
  ): {
    burstRing: THREE.Mesh;
    burstRingMat: THREE.MeshBasicMaterial;
    burstSparks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; speed: number }>;
  } {
    const ringGeom = new THREE.TorusGeometry(0.55, 0.022, 12, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    geoms.push(ringGeom);
    mats.push(ringMat);
    const burstRing = new THREE.Mesh(ringGeom, ringMat);
    burstRing.name = 'diagram_ting_ring';
    burstRing.position.z = 0.08;
    burstRing.visible = false;
    parent.add(burstRing);

    const sparkGeom = new THREE.OctahedronGeometry(0.036, 0);
    geoms.push(sparkGeom);
    const burstSparks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; speed: number }> = [];
    const sparkCount = 10;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + 0.25;
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfde047 : accentColor.getHex(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      mats.push(sMat);
      const mesh = new THREE.Mesh(sparkGeom, sMat);
      mesh.visible = false;
      parent.add(mesh);
      burstSparks.push({
        mesh,
        dir: new THREE.Vector3(Math.cos(ang) * 1.15, Math.sin(ang) * 0.78, 0.22),
        speed: 0.65 + (i % 3) * 0.14,
      });
    }
    return { burstRing, burstRingMat: ringMat, burstSparks };
  }

  private buildDiagram(diagram: ExplainerDiagram, signature: string): BuiltDiagram3D {
    const geoms: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const texs: THREE.Texture[] = [];

    const accentHex = diagram.accent ?? '#f59e0b';
    const accentColor = new THREE.Color(accentHex);

    const contentGroup = new THREE.Group();
    contentGroup.name = `diagram_3d_${diagram.type}`;

    const trimMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.35,
      metalness: 0.72,
      roughness: 0.24,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 0.8,
      roughness: 0.18,
    });
    mats.push(trimMat, crownMat);

    const burst = this.createBurstEffects(contentGroup, accentColor, geoms, mats);

    // Decide 3D archetype
    const rawStatVal = diagram.value ?? diagram.items[0]?.displayValue ?? (diagram.items[0]?.value !== undefined ? String(diagram.items[0].value) : '');
    const hasDigits = /\d/.test(rawStatVal);
    const isSlot = diagram.style === 'slot' || (diagram.type === 'stat' && hasDigits);

    if (isSlot) {
      return this.buildSlotCounter3D(
        diagram,
        signature,
        rawStatVal || '100%',
        accentHex,
        contentGroup,
        trimMat,
        crownMat,
        burst,
        geoms,
        mats,
        texs
      );
    }
    if (diagram.type === 'bar' && diagram.items.length > 0) {
      return this.buildBarChart3D(
        diagram,
        signature,
        accentHex,
        contentGroup,
        trimMat,
        crownMat,
        burst,
        geoms,
        mats,
        texs
      );
    }
    if (diagram.type === 'pie' && diagram.items.length > 0) {
      return this.buildPieChart3D(
        diagram,
        signature,
        accentHex,
        contentGroup,
        trimMat,
        crownMat,
        burst,
        geoms,
        mats,
        texs
      );
    }
    if (diagram.type === 'gauge') {
      return this.buildGauge3D(
        diagram,
        signature,
        accentHex,
        contentGroup,
        trimMat,
        crownMat,
        burst,
        geoms,
        mats,
        texs
      );
    }

    return this.buildHoloBoard3D(
      diagram,
      signature,
      accentHex,
      contentGroup,
      trimMat,
      crownMat,
      burst,
      geoms,
      mats,
      texs
    );
  }

  private buildSlotCounter3D(
    diagram: ExplainerDiagram,
    signature: string,
    displayStr: string,
    accentHex: string,
    contentGroup: THREE.Group,
    trimMat: THREE.MeshStandardMaterial,
    crownMat: THREE.MeshStandardMaterial,
    burst: ReturnType<ExplainerDiagram3DStage['createBurstEffects']>,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[],
    texs: THREE.Texture[]
  ): BuiltDiagram3D {
    // Parse characters into physical 3D slots (digits get spinning cylindrical drums; symbols get metallic dividers)
    const chars = Array.from(displayStr.trim()).slice(0, 15);
    const totalSlots = Math.max(3, chars.length);
    const slotW = Math.min(0.115, 1.18 / Math.max(4, totalSlots));
    const machineW = Math.max(0.92, totalSlots * slotW + 0.24);
    const machineH = 0.56;
    const machineD = 0.20;

    // 1. Primary metallic beveled arcade chassis
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.58,
      roughness: 0.28,
    });
    const bayMat = new THREE.MeshStandardMaterial({
      color: 0x020617,
      metalness: 0.22,
      roughness: 0.65,
    });
    mats.push(bodyMat, bayMat);

    const chassisG = new THREE.BoxGeometry(machineW, machineH, machineD);
    const bayG = new THREE.BoxGeometry(machineW - 0.11, 0.23, 0.06);
    const topRailG = new THREE.BoxGeometry(machineW + 0.04, 0.036, machineD + 0.03);
    const sideRailG = new THREE.BoxGeometry(0.036, machineH + 0.02, machineD + 0.03);
    const crownG = new THREE.SphereGeometry(0.052, 16, 12);
    const crownBaseG = new THREE.CylinderGeometry(0.07, 0.085, 0.038, 16);
    geoms.push(chassisG, bayG, topRailG, sideRailG, crownG, crownBaseG);

    const chassis = new THREE.Mesh(chassisG, bodyMat);
    chassis.name = 'slot_chassis_3d';
    contentGroup.add(chassis);

    const bay = new THREE.Mesh(bayG, bayMat);
    bay.position.set(0, 0.0, machineD * 0.5 - 0.015);
    contentGroup.add(bay);

    const topRail = new THREE.Mesh(topRailG, trimMat);
    topRail.position.set(0, machineH * 0.5 + 0.01, 0);
    contentGroup.add(topRail);

    const botRail = new THREE.Mesh(topRailG, trimMat);
    botRail.position.set(0, -machineH * 0.5 - 0.01, 0);
    contentGroup.add(botRail);

    for (const sx of [-1, 1]) {
      const sRail = new THREE.Mesh(sideRailG, trimMat);
      sRail.position.set(sx * (machineW * 0.5 + 0.01), 0, 0);
      contentGroup.add(sRail);
    }

    // Top golden jackpot crown beacon
    const crownBase = new THREE.Mesh(crownBaseG, trimMat);
    crownBase.position.set(0, machineH * 0.5 + 0.042, 0);
    contentGroup.add(crownBase);

    const crownOrb = new THREE.Mesh(crownG, crownMat);
    crownOrb.name = 'slot_crown_beacon';
    crownOrb.position.set(0, machineH * 0.5 + 0.095, 0);
    contentGroup.add(crownOrb);

    // Top title marquee plaque
    const titleTex = makeTextPlaqueTexture(diagram.title.toUpperCase(), {
      w: 512,
      h: 96,
      bg: '#111827',
      border: accentHex,
      fg: '#fde68a',
      fontPx: 34,
    });
    if (titleTex) texs.push(titleTex);
    const titleMat = new THREE.MeshBasicMaterial({
      map: titleTex ?? undefined,
      color: titleTex ? 0xffffff : 0xfde68a,
      transparent: true,
    });
    mats.push(titleMat);
    const titleG = new THREE.PlaneGeometry(machineW - 0.08, 0.13);
    geoms.push(titleG);
    const titleMesh = new THREE.Mesh(titleG, titleMat);
    titleMesh.position.set(0, machineH * 0.5 - 0.085, machineD * 0.5 + 0.012);
    contentGroup.add(titleMesh);

    // Bottom subtitle caption plaque
    if (diagram.subtitle) {
      const subTex = makeTextPlaqueTexture(diagram.subtitle, {
        w: 512,
        h: 84,
        bg: '#0b1120',
        border: '#334155',
        fg: '#e2e8f0',
        fontPx: 26,
      });
      if (subTex) texs.push(subTex);
      const subMat = new THREE.MeshBasicMaterial({
        map: subTex ?? undefined,
        color: subTex ? 0xffffff : 0xe2e8f0,
        transparent: true,
      });
      mats.push(subMat);
      const subG = new THREE.PlaneGeometry(machineW - 0.08, 0.115);
      geoms.push(subG);
      const subMesh = new THREE.Mesh(subG, subMat);
      subMesh.position.set(0, -machineH * 0.5 + 0.078, machineD * 0.5 + 0.012);
      contentGroup.add(subMesh);
    }

    // 2. Physical 3D rotating digit drums + crisp static symbols
    const drumTex = makeDigitDrumTexture(accentHex);
    if (drumTex) texs.push(drumTex);

    const drumRadius = 0.095;
    const drumWidth = slotW * 0.84;
    const drumG = new THREE.CylinderGeometry(drumRadius, drumRadius, drumWidth, 24, 1, true);
    // Rotate geometry so cylinder axis aligns with X -> spinning rotation.x rolls digits vertically!
    drumG.rotateZ(Math.PI / 2);
    // Align UV orientation so digit 0 starts facing +Z toward the camera!
    const ringFrameG = new THREE.BoxGeometry(slotW * 0.92, 0.215, 0.018);
    geoms.push(drumG, ringFrameG);

    const digitIndices = chars
      .map((ch, idx) => (/[0-9]/.test(ch) ? idx : -1))
      .filter((i) => i >= 0);
    const totalDigits = Math.max(1, digitIndices.length);

    const slotReels: SlotReelHandle[] = [];
    const startX = -((chars.length - 1) * slotW) * 0.5;

    let digitSeq = 0;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!;
      const x = startX + i * slotW;
      if (/[0-9]/.test(ch)) {
        const dVal = Number(ch);
        const drumMat = new THREE.MeshStandardMaterial({
          map: drumTex ?? undefined,
          color: 0xffffff,
          roughness: 0.30,
          metalness: 0.22,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.10,
        });
        const rFrameMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.12,
          metalness: 0.65,
          roughness: 0.3,
        });
        mats.push(drumMat, rFrameMat);

        const reelMesh = new THREE.Mesh(drumG, drumMat);
        reelMesh.name = `slot_reel_drum_${digitSeq}`;
        reelMesh.position.set(x, 0.0, machineD * 0.5 - 0.032);
        contentGroup.add(reelMesh);

        // Recessed metallic window bezel around each reel
        const frameBack = new THREE.Mesh(ringFrameG, rFrameMat);
        frameBack.position.set(x, 0.0, machineD * 0.5 - 0.045);
        contentGroup.add(frameBack);

        slotReels.push({
          mesh: reelMesh,
          targetDigit: dVal,
          lockTimeSec: digitSeq / Math.max(1, totalDigits - 1), // normalized 0..1 cascade order
          baseSpinRate: 14.5 + (digitSeq % 3) * 2.2,
          ringMat: rFrameMat,
        });
        digitSeq += 1;
      } else if (ch !== ' ') {
        const symTex = makeTextPlaqueTexture(ch, {
          w: 96,
          h: 160,
          bg: '#090f1f',
          fg: '#fbbf24',
          fontPx: 72,
        });
        if (symTex) texs.push(symTex);
        const symMat = new THREE.MeshBasicMaterial({
          map: symTex ?? undefined,
          color: 0xffffff,
          transparent: true,
        });
        mats.push(symMat);
        const symG = new THREE.PlaneGeometry(slotW * 0.88, 0.18);
        geoms.push(symG);
        const symMesh = new THREE.Mesh(symG, symMat);
        symMesh.position.set(x, 0.0, machineD * 0.5 + 0.018);
        contentGroup.add(symMesh);
      }
    }

    return {
      signature,
      diagram,
      kind: 'slot',
      contentGroup,
      ...burst,
      crownMat,
      trimMat,
      slotReels,
      geometries: geoms,
      materials: mats,
      textures: texs,
    };
  }

  private buildBarChart3D(
    diagram: ExplainerDiagram,
    signature: string,
    accentHex: string,
    contentGroup: THREE.Group,
    trimMat: THREE.MeshStandardMaterial,
    crownMat: THREE.MeshStandardMaterial,
    burst: ReturnType<ExplainerDiagram3DStage['createBurstEffects']>,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[],
    texs: THREE.Texture[]
  ): BuiltDiagram3D {
    const items = diagram.items.slice(0, 5);
    const maxAbs = Math.max(1, ...items.map((it) => Math.abs(it.value ?? 0)));
    const stageW = Math.max(1.05, items.length * 0.28 + 0.26);
    const stageD = 0.34;
    const maxBarH = 0.56;

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.50,
      roughness: 0.32,
    });
    const backWallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.3,
      roughness: 0.55,
      transparent: true,
      opacity: 0.82,
    });
    mats.push(plinthMat, backWallMat);

    const plinthG = new THREE.BoxGeometry(stageW, 0.09, stageD);
    const rimG = new THREE.BoxGeometry(stageW + 0.03, 0.022, stageD + 0.02);
    const backG = new THREE.BoxGeometry(stageW - 0.04, maxBarH + 0.22, 0.03);
    geoms.push(plinthG, rimG, backG);

    const baseY = -0.32;
    const plinth = new THREE.Mesh(plinthG, plinthMat);
    plinth.name = 'bar_chart_plinth_3d';
    plinth.position.set(0, baseY, 0);
    contentGroup.add(plinth);

    const rim = new THREE.Mesh(rimG, trimMat);
    rim.position.set(0, baseY + 0.048, 0);
    contentGroup.add(rim);

    const backWall = new THREE.Mesh(backG, backWallMat);
    backWall.position.set(0, baseY + (maxBarH + 0.22) * 0.5 + 0.04, -stageD * 0.42);
    contentGroup.add(backWall);

    // Top title plaque
    const titleTex = makeTextPlaqueTexture(diagram.title.toUpperCase(), {
      w: 512,
      h: 92,
      bg: '#0f172a',
      border: accentHex,
      fg: '#f8fafc',
      fontPx: 32,
    });
    if (titleTex) texs.push(titleTex);
    const titleMat = new THREE.MeshBasicMaterial({
      map: titleTex ?? undefined,
      color: 0xffffff,
      transparent: true,
    });
    mats.push(titleMat);
    const titleG = new THREE.PlaneGeometry(stageW - 0.06, 0.13);
    geoms.push(titleG);
    const titleMesh = new THREE.Mesh(titleG, titleMat);
    titleMesh.position.set(0, baseY + maxBarH + 0.26, -stageD * 0.34);
    contentGroup.add(titleMesh);

    const heroIdx = items.reduce(
      (best, it, idx) => (Math.abs(it.value ?? 0) >= Math.abs(items[best]?.value ?? 0) ? idx : best),
      0
    );

    const barColumns: BarColumnHandle[] = [];
    const colSpacing = (stageW - 0.26) / Math.max(1, items.length);
    const colW = Math.min(0.16, colSpacing * 0.62);
    const startX = -((items.length - 1) * colSpacing) * 0.5;

    const unitBarG = new THREE.BoxGeometry(colW, 1, colW);
    unitBarG.translate(0, 0.5, 0); // Pivot at bottom so scale.y grows upward cleanly!
    const capG = new THREE.BoxGeometry(colW * 1.08, 0.026, colW * 1.08);
    const badgeG = new THREE.PlaneGeometry(Math.max(0.24, colW * 1.65), 0.105);
    const labelG = new THREE.PlaneGeometry(Math.max(0.24, colSpacing * 0.94), 0.095);
    geoms.push(unitBarG, capG, badgeG, labelG);

    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      const val = it.value ?? 0;
      const ratio = Math.max(0.10, Math.abs(val) / maxAbs);
      const targetHeight = ratio * maxBarH;
      const isHero = i === heroIdx;
      const colorHex = isHero ? accentHex : PALETTE_3D[(i + 1) % PALETTE_3D.length]!;

      const barMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: isHero ? 0.26 : 0.12,
        roughness: 0.24,
        metalness: 0.20,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: isHero ? 0xfef08a : 0xffffff,
        emissive: isHero ? 0xf59e0b : new THREE.Color(colorHex),
        emissiveIntensity: isHero ? 0.65 : 0.25,
        metalness: 0.6,
        roughness: 0.18,
      });
      mats.push(barMat, capMat);

      const x = startX + i * colSpacing;
      const barMesh = new THREE.Mesh(unitBarG, barMat);
      barMesh.name = `bar_3d_col_${i}`;
      barMesh.position.set(x, baseY + 0.055, 0.02);
      barMesh.scale.set(1, 0.02, 1);
      contentGroup.add(barMesh);

      const capMesh = new THREE.Mesh(capG, capMat);
      capMesh.position.set(x, baseY + 0.07, 0.02);
      contentGroup.add(capMesh);

      const badgeCanvasPair = createCanvas2D(256, 96);
      const badgeTex = badgeCanvasPair ? new THREE.CanvasTexture(badgeCanvasPair.canvas) : null;
      if (badgeTex) {
        badgeTex.colorSpace = THREE.SRGBColorSpace;
        texs.push(badgeTex);
      }
      const badgeMat = new THREE.MeshBasicMaterial({
        map: badgeTex ?? undefined,
        color: 0xffffff,
        transparent: true,
      });
      mats.push(badgeMat);
      const badgeMesh = new THREE.Mesh(badgeG, badgeMat);
      badgeMesh.position.set(x, baseY + 0.16, 0.06);
      contentGroup.add(badgeMesh);

      // Category label along front plinth
      const lblTex = makeTextPlaqueTexture(it.label, {
        w: 256,
        h: 84,
        bg: '#0b1120',
        fg: '#e2e8f0',
        fontPx: 28,
      });
      if (lblTex) texs.push(lblTex);
      const lblMat = new THREE.MeshBasicMaterial({
        map: lblTex ?? undefined,
        color: 0xffffff,
        transparent: true,
      });
      mats.push(lblMat);
      const lblMesh = new THREE.Mesh(labelG, lblMat);
      lblMesh.position.set(x, baseY - 0.005, stageD * 0.5 + 0.015);
      contentGroup.add(lblMesh);

      barColumns.push({
        barMesh,
        capMesh,
        badgeMesh,
        badgeCanvas: badgeCanvasPair?.canvas ?? null,
        badgeCtx: badgeCanvasPair?.ctx ?? null,
        badgeTex,
        targetHeight,
        targetVal: val,
        displayValue: it.displayValue,
        barIndex: i,
        isHero,
        colorHex,
      });
    }

    return {
      signature,
      diagram,
      kind: 'bar',
      contentGroup,
      ...burst,
      crownMat,
      trimMat,
      barColumns,
      geometries: geoms,
      materials: mats,
      textures: texs,
    };
  }

  private buildPieChart3D(
    diagram: ExplainerDiagram,
    signature: string,
    accentHex: string,
    contentGroup: THREE.Group,
    trimMat: THREE.MeshStandardMaterial,
    crownMat: THREE.MeshStandardMaterial,
    burst: ReturnType<ExplainerDiagram3DStage['createBurstEffects']>,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[],
    texs: THREE.Texture[]
  ): BuiltDiagram3D {
    const items = diagram.items.slice(0, 5);
    const total = Math.max(1, items.reduce((s, it) => s + Math.max(0.01, Math.abs(it.value ?? 0)), 0));
    const pieWheel = new THREE.Group();
    pieWheel.name = 'pie_3d_wheel';
    pieWheel.position.set(-0.28, -0.02, 0.02);
    contentGroup.add(pieWheel);

    // Metallic back base plate
    const plateG = new THREE.BoxGeometry(1.22, 0.72, 0.06);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.48,
      roughness: 0.34,
    });
    geoms.push(plateG);
    mats.push(plateMat);
    const plate = new THREE.Mesh(plateG, plateMat);
    plate.position.set(0, 0, -0.08);
    contentGroup.add(plate);

    const rimG = new THREE.BoxGeometry(1.25, 0.025, 0.08);
    geoms.push(rimG);
    const topRim = new THREE.Mesh(rimG, trimMat);
    topRim.position.set(0, 0.365, -0.07);
    contentGroup.add(topRim);

    const titleTex = makeTextPlaqueTexture(diagram.title.toUpperCase(), {
      w: 512,
      h: 84,
      bg: '#0f172a',
      border: accentHex,
      fg: '#fde68a',
      fontPx: 30,
    });
    if (titleTex) texs.push(titleTex);
    const titleMat = new THREE.MeshBasicMaterial({ map: titleTex ?? undefined, transparent: true });
    mats.push(titleMat);
    const titleG = new THREE.PlaneGeometry(1.14, 0.12);
    geoms.push(titleG);
    const titleMesh = new THREE.Mesh(titleG, titleMat);
    titleMesh.position.set(0, 0.28, -0.042);
    contentGroup.add(titleMesh);

    const outerR = 0.22;
    const innerR = 0.10;
    let cursor = Math.PI * 0.5;
    let pieHeroSlice: THREE.Group | undefined;
    let pieHeroDir: THREE.Vector3 | undefined;

    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      const frac = Math.max(0.03, Math.abs(it.value ?? 0) / total);
      const sweep = frac * Math.PI * 2;
      const mid = cursor - sweep * 0.5;

      const shape = new THREE.Shape();
      const segs = Math.max(8, Math.round(frac * 36));
      for (let s = 0; s <= segs; s++) {
        const a = cursor - (s / segs) * sweep;
        const px = Math.cos(a) * outerR;
        const py = Math.sin(a) * outerR;
        if (s === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      for (let s = segs; s >= 0; s--) {
        const a = cursor - (s / segs) * sweep;
        shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      }
      shape.closePath();

      const sliceG = new THREE.ExtrudeGeometry(shape, {
        depth: i === 0 ? 0.095 : 0.072,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      geoms.push(sliceG);

      const cHex = i === 0 ? accentHex : PALETTE_3D[(i + 1) % PALETTE_3D.length]!;
      const sliceMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cHex),
        emissive: new THREE.Color(cHex),
        emissiveIntensity: i === 0 ? 0.28 : 0.12,
        roughness: 0.24,
        metalness: 0.22,
      });
      mats.push(sliceMat);

      const sliceGroup = new THREE.Group();
      const sliceMesh = new THREE.Mesh(sliceG, sliceMat);
      sliceGroup.add(sliceMesh);
      pieWheel.add(sliceGroup);

      if (i === 0) {
        pieHeroSlice = sliceGroup;
        pieHeroDir = new THREE.Vector3(Math.cos(mid), Math.sin(mid), 0.12);
      }
      cursor -= sweep;
    }

    // Legend plaque on the right half
    const legC = createCanvas2D(420, 360);
    if (legC) {
      const { canvas, ctx } = legC;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(0, 0, 420, 360);
      const rowH = Math.min(78, 320 / Math.max(1, items.length));
      items.forEach((it, i) => {
        const y = 26 + i * rowH;
        const pct = Math.round((Math.abs(it.value ?? 0) / total) * 100);
        const cHex = i === 0 ? accentHex : PALETTE_3D[(i + 1) % PALETTE_3D.length]!;
        ctx.fillStyle = cHex;
        ctx.fillRect(18, y + 8, 22, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(it.label, 52, y + 4, 240);
        ctx.fillStyle = '#fde68a';
        ctx.font = '900 30px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${pct}%`, 402, y + 3);
      });
      const legTex = new THREE.CanvasTexture(canvas);
      legTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(legTex);
      const legMat = new THREE.MeshBasicMaterial({ map: legTex, transparent: true });
      mats.push(legMat);
      const legG = new THREE.PlaneGeometry(0.56, 0.44);
      geoms.push(legG);
      const legMesh = new THREE.Mesh(legG, legMat);
      legMesh.position.set(0.28, -0.04, -0.042);
      contentGroup.add(legMesh);
    }

    return {
      signature,
      diagram,
      kind: 'pie',
      contentGroup,
      ...burst,
      crownMat,
      trimMat,
      pieWheel,
      pieHeroSlice,
      pieHeroDir,
      geometries: geoms,
      materials: mats,
      textures: texs,
    };
  }

  private buildGauge3D(
    diagram: ExplainerDiagram,
    signature: string,
    accentHex: string,
    contentGroup: THREE.Group,
    trimMat: THREE.MeshStandardMaterial,
    crownMat: THREE.MeshStandardMaterial,
    burst: ReturnType<ExplainerDiagram3DStage['createBurstEffects']>,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[],
    texs: THREE.Texture[]
  ): BuiltDiagram3D {
    const val = Math.max(0, diagram.items[0]?.value ?? 55);
    const maxVal = Math.max(1, diagram.items[1]?.value ?? 100);
    const ratio = clamp01(val / maxVal);

    const backG = new THREE.BoxGeometry(1.06, 0.68, 0.08);
    const backMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.54,
      roughness: 0.30,
    });
    geoms.push(backG);
    mats.push(backMat);
    const back = new THREE.Mesh(backG, backMat);
    back.position.set(0, 0, -0.06);
    contentGroup.add(back);

    // 3 colored 3D semicircular gauge zones (green -> amber -> crimson)
    const zones: Array<[number, number, number]> = [
      [0, Math.PI * 0.36, 0x22c55e],
      [Math.PI * 0.36, Math.PI * 0.34, 0xf59e0b],
      [Math.PI * 0.70, Math.PI * 0.30, 0xef4444],
    ];
    for (const [startA, arcLen, col] of zones) {
      const arcG = new THREE.TorusGeometry(0.27, 0.036, 12, 24, arcLen);
      const arcMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.32,
        metalness: 0.25,
        roughness: 0.28,
      });
      geoms.push(arcG);
      mats.push(arcMat);
      const arcM = new THREE.Mesh(arcG, arcMat);
      // Orient left-to-right semicircle: start from PI going clockwise
      arcM.position.set(0, -0.14, 0.01);
      arcM.rotation.z = Math.PI - startA - arcLen;
      contentGroup.add(arcM);
    }

    // Physical 3D metallic needle + hub
    const gaugeNeedle = new THREE.Group();
    gaugeNeedle.name = 'gauge_needle_3d';
    gaugeNeedle.position.set(0, -0.14, 0.045);
    const needleG = new THREE.ConeGeometry(0.022, 0.25, 10);
    needleG.translate(0, 0.125, 0);
    const hubG = new THREE.CylinderGeometry(0.042, 0.048, 0.045, 18);
    hubG.rotateX(Math.PI / 2);
    geoms.push(needleG, hubG);
    const needleMesh = new THREE.Mesh(needleG, crownMat);
    const hubMesh = new THREE.Mesh(hubG, trimMat);
    gaugeNeedle.add(needleMesh, hubMesh);
    contentGroup.add(gaugeNeedle);

    // Title & numeric value readout
    const titleTex = makeTextPlaqueTexture(diagram.title.toUpperCase(), {
      w: 512,
      h: 84,
      bg: '#0f172a',
      border: accentHex,
      fg: '#fde68a',
      fontPx: 30,
    });
    const valStr =
      diagram.items[0]?.displayValue ??
      formatDiagramValue(val, { format: diagram.format, unit: diagram.unit ?? '%', progress: 1 });
    const valTex = makeTextPlaqueTexture(valStr, {
      w: 320,
      h: 86,
      bg: '#020617',
      border: accentHex,
      fg: '#fef08a',
      fontPx: 44,
    });
    if (titleTex) texs.push(titleTex);
    if (valTex) texs.push(valTex);
    const titleMat = new THREE.MeshBasicMaterial({ map: titleTex ?? undefined, transparent: true });
    const valMat = new THREE.MeshBasicMaterial({ map: valTex ?? undefined, transparent: true });
    mats.push(titleMat, valMat);
    const titleG = new THREE.PlaneGeometry(0.98, 0.115);
    const valG = new THREE.PlaneGeometry(0.46, 0.12);
    geoms.push(titleG, valG);

    const tMesh = new THREE.Mesh(titleG, titleMat);
    tMesh.position.set(0, 0.26, -0.014);
    contentGroup.add(tMesh);

    const vMesh = new THREE.Mesh(valG, valMat);
    vMesh.position.set(0, -0.25, -0.012);
    contentGroup.add(vMesh);

    // Left = +PI/2, Right = -PI/2
    const gaugeTargetAngle = Math.PI * 0.5 - ratio * Math.PI;

    return {
      signature,
      diagram,
      kind: 'gauge',
      contentGroup,
      ...burst,
      crownMat,
      trimMat,
      gaugeNeedle,
      gaugeTargetAngle,
      geometries: geoms,
      materials: mats,
      textures: texs,
    };
  }

  private buildHoloBoard3D(
    diagram: ExplainerDiagram,
    signature: string,
    accentHex: string,
    contentGroup: THREE.Group,
    trimMat: THREE.MeshStandardMaterial,
    crownMat: THREE.MeshStandardMaterial,
    burst: ReturnType<ExplainerDiagram3DStage['createBurstEffects']>,
    geoms: THREE.BufferGeometry[],
    mats: THREE.Material[],
    texs: THREE.Texture[]
  ): BuiltDiagram3D {
    const boardW = 1.24;
    const boardH = 0.74;
    const boardD = 0.08;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.56,
      roughness: 0.28,
    });
    mats.push(frameMat);

    const bodyG = new THREE.BoxGeometry(boardW + 0.07, boardH + 0.07, boardD);
    const railTopG = new THREE.BoxGeometry(boardW + 0.10, 0.028, boardD + 0.02);
    const crownG = new THREE.SphereGeometry(0.036, 14, 10);
    const screenG = new THREE.PlaneGeometry(boardW, boardH);
    geoms.push(bodyG, railTopG, crownG, screenG);

    const body = new THREE.Mesh(bodyG, frameMat);
    body.name = 'holo_board_3d_chassis';
    contentGroup.add(body);

    const topRail = new THREE.Mesh(railTopG, trimMat);
    topRail.position.set(0, boardH * 0.5 + 0.04, 0);
    contentGroup.add(topRail);

    const botRail = new THREE.Mesh(railTopG, trimMat);
    botRail.position.set(0, -boardH * 0.5 - 0.04, 0);
    contentGroup.add(botRail);

    const crown = new THREE.Mesh(crownG, crownMat);
    crown.position.set(0, boardH * 0.5 + 0.072, 0);
    contentGroup.add(crown);

    const holoPair = createCanvas2D(960, 580);
    const holoTex = holoPair ? new THREE.CanvasTexture(holoPair.canvas) : null;
    if (holoTex) {
      holoTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(holoTex);
    }
    const screenMat = new THREE.MeshBasicMaterial({
      map: holoTex ?? undefined,
      color: 0xffffff,
    });
    mats.push(screenMat);
    const screenMesh = new THREE.Mesh(screenG, screenMat);
    screenMesh.position.set(0, 0, boardD * 0.5 + 0.008);
    contentGroup.add(screenMesh);

    return {
      signature,
      diagram,
      kind: 'holo',
      contentGroup,
      ...burst,
      crownMat,
      trimMat,
      holoCanvas: holoPair?.canvas ?? null,
      holoCtx: holoPair?.ctx ?? null,
      holoTex,
      holoLastStep: -1,
      geometries: geoms,
      materials: mats,
      textures: texs,
    };
  }

  public updateFrame(
    diagram: ExplainerDiagram | undefined | null,
    opts: Diagram3DUpdateOptions
  ): Diagram3DEvalResult {
    const emptyCenter = new THREE.Vector3(
      opts.actorWorldPos[0],
      opts.actorHeadTopY + 0.45,
      opts.actorWorldPos[2]
    );

    if (!diagram || !shouldRenderDiagramIn3D(diagram)) {
      this.hide();
      return {
        visible: false,
        worldCenter: emptyCenter,
        tingTimeSec: 0,
        isTingActive: false,
        justTriggeredTing: false,
        lockedReels: 0,
        totalReels: 0,
      };
    }

    const sig = JSON.stringify(diagram);
    if (!this.current || this.current.signature !== sig) {
      this.disposeCurrent();
      this.current = this.buildDiagram(diagram, sig);
      this.anchorGroup.add(this.current.contentGroup);
      this.prevWasTing = false;
    }

    const built = this.current;
    this.root.visible = true;

    const elapsed = Math.max(0, opts.shotElapsedSec);
    const duration = Math.max(1.0, opts.shotDurationSec);
    const tingTimeSec = computeDiagramTingTimeSec(diagram, duration);

    // 1. Camera-aligned 3D stage placement: crisp in BOTH 9:16 portrait and 16:9 landscape,
    // floating cleanly above/beside the character's raised pointing hand with true 3D depth!
    const cam = opts.camera;
    cam.updateMatrixWorld(true);
    const camPos = new THREE.Vector3();
    cam.getWorldPosition(camPos);
    const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).normalize();
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).normalize();

    const actorAnchor = new THREE.Vector3(
      opts.actorWorldPos[0],
      opts.actorHeadTopY,
      opts.actorWorldPos[2]
    );
    const actorDist = Math.max(1.55, Math.min(5.2, camPos.distanceTo(actorAnchor)));
    const placeDist = Math.max(1.25, actorDist * 0.72);
    const fovRad = THREE.MathUtils.degToRad(cam.fov);
    const halfViewH = Math.tan(fovRad * 0.5) * placeDist;
    const halfViewW = halfViewH * cam.aspect;

    let xFrac = 0;
    let yFrac = opts.isPortrait ? 0.50 : 0.34;
    let yawTilt = 0;
    if (diagram.position === 'top_right') {
      xFrac = opts.isPortrait ? 0.08 : 0.46;
      yFrac = opts.isPortrait ? 0.50 : 0.24;
      yawTilt = -0.18;
    } else if (diagram.position === 'top_left') {
      xFrac = opts.isPortrait ? -0.08 : -0.46;
      yFrac = opts.isPortrait ? 0.50 : 0.24;
      yawTilt = 0.18;
    }

    const hoverBob = Math.sin(elapsed * 2.8) * 0.018 * halfViewH;
    const worldCenter = camPos
      .clone()
      .addScaledVector(camForward, placeDist)
      .addScaledVector(camRight, xFrac * halfViewW)
      .addScaledVector(camUp, yFrac * halfViewH + hoverBob);

    this.anchorGroup.position.copy(worldCenter);
    // Face the camera with a stylish 3D studio angle so beveled depth & extruded bars read clearly!
    this.anchorGroup.quaternion.copy(cam.quaternion);
    const tiltQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.06, yawTilt + Math.sin(elapsed * 1.4) * 0.035, 0)
    );
    this.anchorGroup.quaternion.multiply(tiltQ);

    // Responsive 3D scale calibrated to camera frustum width/height
    const targetSpanW = opts.isPortrait ? halfViewW * 1.68 : halfViewW * 0.86;
    const baseScale = THREE.MathUtils.clamp(targetSpanW / 1.24, 0.36, 1.35);

    // Smooth elastic entrance & clean fold-out exit (when shot-scoped!)
    const enterT = easeOutBack(clamp01(elapsed / 0.32));
    const timeLeft = duration - elapsed;
    const exitT = !diagram.persist && timeLeft < 0.22 ? easeOutCubic(clamp01(timeLeft / 0.22)) : 1;

    // 2. "TING!" golden jackpot burst physics
    const sinceTing = elapsed - tingTimeSec;
    const isTingActive = sinceTing >= 0;
    const tingKey = `${sig}:${Math.round(tingTimeSec * 10)}`;
    const justTriggeredTing = isTingActive && !this.prevWasTing && this.lastTingKey !== tingKey;
    if (justTriggeredTing) {
      this.lastTingKey = tingKey;
    }
    this.prevWasTing = isTingActive;

    const tingBounce =
      sinceTing >= 0 && sinceTing < 0.45
        ? 1 + Math.sin((sinceTing / 0.45) * Math.PI) * 0.11 * Math.exp(-sinceTing * 3.5)
        : 1;

    this.anchorGroup.scale.setScalar(Math.max(0.001, baseScale * enterT * exitT * tingBounce));

    // Animate 3D expanding golden halo ring & radiating starburst sparks
    if (sinceTing >= 0 && sinceTing < 0.65) {
      const u = clamp01(sinceTing / 0.65);
      built.burstRing.visible = true;
      built.burstRing.scale.setScalar(0.55 + easeOutCubic(u) * 1.35);
      built.burstRingMat.opacity = (1 - u) * 0.92;
      for (const sp of built.burstSparks) {
        sp.mesh.visible = true;
        const d = easeOutCubic(u) * sp.speed;
        sp.mesh.position.set(sp.dir.x * d, sp.dir.y * d, 0.10 + sp.dir.z * d);
        sp.mesh.rotation.set(elapsed * 8, elapsed * 10, 0);
        sp.mesh.scale.setScalar(Math.max(0.01, (1 - u) * 1.25));
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.95;
      }
      built.crownMat.emissiveIntensity = 0.6 + (1 - u) * 2.6;
      built.trimMat.emissiveIntensity = 0.35 + (1 - u) * 1.35;
    } else {
      built.burstRing.visible = false;
      for (const sp of built.burstSparks) sp.mesh.visible = false;
      built.crownMat.emissiveIntensity = isTingActive ? 0.95 : 0.40;
      built.trimMat.emissiveIntensity = isTingActive ? 0.52 : 0.30;
    }

    // 3. Per-archetype 3D live animations
    let lockedReels = 0;
    let totalReels = 0;

    if (built.kind === 'slot' && built.slotReels) {
      totalReels = built.slotReels.length;
      const spinStart = 0.14;
      const cascadeSpan = Math.max(0.55, tingTimeSec - spinStart);

      for (const reel of built.slotReels) {
        const reelLockAt = spinStart + 0.35 * cascadeSpan + reel.lockTimeSec * 0.65 * cascadeSpan;
        // Exact target angle mapping digit d (0..9) onto front face (+Z) of cylinder
        const targetAngle = (reel.targetDigit / 10) * Math.PI * 2 + Math.PI * 0.5;
        if (elapsed < reelLockAt) {
          // High-speed continuous rolling spin
          const spinElapsed = Math.max(0, elapsed - spinStart);
          reel.mesh.rotation.x = targetAngle - (reelLockAt - elapsed) * reel.baseSpinRate + spinElapsed * 0.5;
          reel.ringMat.emissiveIntensity = 0.15;
        } else {
          lockedReels += 1;
          const postLock = elapsed - reelLockAt;
          // Crisp mechanical slot detent overshoot spring!
          const overshoot =
            postLock < 0.22
              ? Math.sin((postLock / 0.22) * Math.PI) * 0.22 * Math.exp(-postLock * 10)
              : 0;
          reel.mesh.rotation.x = targetAngle + overshoot;
          reel.ringMat.emissiveIntensity = postLock < 0.35 ? 1.45 : 0.42;
        }
      }
    } else if (built.kind === 'bar' && built.barColumns) {
      totalReels = built.barColumns.length;
      for (const col of built.barColumns) {
        const startT = 0.12 + col.barIndex * 0.14;
        const growU = clamp01((elapsed - startT) / Math.max(0.45, tingTimeSec - startT));
        const eased = easeOutBack(growU);
        const h = Math.max(0.02, col.targetHeight * eased);
        col.barMesh.scale.set(1, h, 1);
        col.capMesh.position.y = -0.32 + 0.068 + h;
        col.badgeMesh.position.y = -0.32 + 0.145 + h;
        if (growU >= 0.99) lockedReels += 1;

        // Live animated numeric count-up on floating 3D badge above each bar
        if (col.badgeCtx && col.badgeCanvas && col.badgeTex) {
          const ctx = col.badgeCtx;
          ctx.clearRect(0, 0, col.badgeCanvas.width, col.badgeCanvas.height);
          const txt = col.displayValue
            ? animateFormattedNumberString(col.displayValue, growU)
            : formatDiagramValue(col.targetVal, {
                format: diagram.format,
                unit: diagram.unit,
                progress: growU,
              });
          ctx.fillStyle = col.isHero && isTingActive ? 'rgba(245, 158, 11, 0.95)' : 'rgba(15, 23, 42, 0.90)';
          ctx.fillRect(6, 8, col.badgeCanvas.width - 12, col.badgeCanvas.height - 16);
          ctx.strokeStyle = col.isHero ? '#fde047' : col.colorHex;
          ctx.lineWidth = 4;
          ctx.strokeRect(6, 8, col.badgeCanvas.width - 12, col.badgeCanvas.height - 16);
          ctx.fillStyle = col.isHero && isTingActive ? '#0f172a' : '#fef3c7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '900 40px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(txt, col.badgeCanvas.width * 0.5, col.badgeCanvas.height * 0.52, col.badgeCanvas.width - 24);
          col.badgeTex.needsUpdate = true;
        }
      }
    } else if (built.kind === 'pie' && built.pieWheel) {
      totalReels = 1;
      const spinU = easeOutCubic(clamp01(elapsed / tingTimeSec));
      built.pieWheel.rotation.z = (1 - spinU) * Math.PI * 1.4;
      if (built.pieHeroSlice && built.pieHeroDir) {
        const popU = easeOutBack(clamp01((elapsed - tingTimeSec * 0.65) / 0.35));
        built.pieHeroSlice.position.copy(built.pieHeroDir).multiplyScalar(0.055 * popU);
      }
      if (isTingActive) lockedReels = 1;
    } else if (built.kind === 'gauge' && built.gaugeNeedle && built.gaugeTargetAngle !== undefined) {
      totalReels = 1;
      const sweepU = easeOutBack(clamp01((elapsed - 0.10) / Math.max(0.5, tingTimeSec - 0.10)));
      built.gaugeNeedle.rotation.z = THREE.MathUtils.lerp(Math.PI * 0.5, built.gaugeTargetAngle, sweepU);
      if (isTingActive) lockedReels = 1;
    } else if (built.kind === 'holo' && built.holoCtx && built.holoCanvas && built.holoTex) {
      totalReels = 1;
      // Throttle CanvasTexture redraws to ~20Hz for silky performance & zero flicker
      const step = Math.floor(elapsed * 20);
      if (step !== built.holoLastStep) {
        built.holoLastStep = step;
        const w = built.holoCanvas.width;
        const h = built.holoCanvas.height;
        built.holoCtx.clearRect(0, 0, w, h);
        built.holoCtx.fillStyle = '#0b1224';
        built.holoCtx.fillRect(0, 0, w, h);
        // Render full-bleed inside the 3D beveled screen
        drawExplainerDiagramOnCanvas(
          built.holoCtx,
          { ...diagram, position: 'top' },
          elapsed,
          w,
          h,
          true
        );
        built.holoTex.needsUpdate = true;
      }
      if (isTingActive) lockedReels = 1;
    }

    return {
      visible: true,
      worldCenter,
      tingTimeSec,
      isTingActive,
      justTriggeredTing,
      lockedReels,
      totalReels,
    };
  }
}
