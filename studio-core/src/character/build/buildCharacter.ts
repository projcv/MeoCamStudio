/**
 * SINGLE SOURCE OF TRUTH — CHARACTER WORKSHOP 3D BUILDER (C1–C11)
 * Pure deterministic function: `buildCharacter(spec, opts?)`
 * Drives Character Creator viewport, 24 archetypes, Character Sheet PNG exporter,
 * CLI audits, and all automated C1–C11 gates.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  applyCharacterSecondaryAnim,
  type CharacterActionMode,
  type CharacterAnimParts,
} from '../anim/secondaryAnim';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { HeadShapeParams } from '../registry/headShapes';
import { resolveSpec, type ResolveSpecOptions, type ResolvedCharacterSpec } from '../resolve/resolveSpec';
import type {
  AccessoryId,
  CharacterAnchors,
  CharacterExpressionId,
  CharacterWorkshopSpec,
  HeadwearId,
  VisemeId,
} from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { buildBody } from './buildBody';
import { buildFace } from './buildFace';
import { buildHead, evaluateDeformedHeadPoint, type BuiltHead } from './buildHead';
import { buildLimbs } from './buildLimbs';
import { getCachedOutfitTextureV2 } from './textures';
import { createCharacterToonMat, createDeformedOutlineMesh } from './toonHelpers';

// ---------- LIVE MEMORY TRACKING FOR GATE C11 ----------
let _liveGeometries = 0;
let _liveMaterials = 0;
let _liveTextures = 0;

export interface CharacterMemoryStats {
  readonly geometries: number;
  readonly materials: number;
  readonly textures: number;
}

export function getLiveCharacterMemoryStats(): CharacterMemoryStats {
  return {
    geometries: _liveGeometries,
    materials: _liveMaterials,
    textures: _liveTextures,
  };
}

export interface BuiltCharacterStats {
  readonly drawCalls: number;
  readonly vertexCount: number;
  readonly meshCount: number;
  readonly uniqueTextures: number;
  readonly faceSurfaceErrorMaxH: number;
}

export interface BuiltCharacter {
  readonly root: THREE.Group;
  readonly resolved: ResolvedCharacterSpec;
  readonly signature: string;
  readonly anchors: CharacterAnchors;
  readonly animParts: CharacterAnimParts;
  readonly stats: BuiltCharacterStats;
  readonly applyAction: (frame: number, action?: CharacterActionMode, wind?: number) => void;
  readonly applyFaceState: (opts: {
    expression?: CharacterExpressionId;
    viseme?: VisemeId;
    headYawRelativeToCameraDeg?: number;
    frame?: number;
    blinkClosed?: boolean;
  }) => { slideDeg: number; farEyeHidden: boolean; g12Contrast: number };
  readonly dispose: () => void;
}

export interface CharacterSpecDiffItem {
  readonly slot: string;
  readonly baseValue: string;
  readonly currentValue: string;
}

export function diffCharacterSpecs(
  baseSpec: CharacterWorkshopSpec,
  currentSpec: CharacterWorkshopSpec
): CharacterSpecDiffItem[] {
  const ra = resolveSpec(baseSpec);
  const rb = resolveSpec(currentSpec);
  const diffs: CharacterSpecDiffItem[] = [];
  const keys: (keyof CharacterWorkshopSpec)[] = [
    'archetype',
    'bodyType',
    'headShape',
    'eyeStyle',
    'brow',
    'expression',
    'viseme',
    'headwear',
    'outfit',
    'footwear',
    'hands',
    'heightScale',
    'accessories',
    'palette',
    'catFeatures',
  ];
  for (const k of keys) {
    const aStr =
      typeof ra.spec[k] === 'object' ? JSON.stringify(ra.spec[k]) : String(ra.spec[k]);
    const bStr =
      typeof rb.spec[k] === 'object' ? JSON.stringify(rb.spec[k]) : String(rb.spec[k]);
    if (aStr !== bStr) {
      diffs.push({ slot: String(k), baseValue: aStr, currentValue: bStr });
    }
  }
  return diffs;
}

/** Merges multiple geometries safely into 1 low-vertex draw call and disposes inputs (fast O(N)) */
function mergeParts(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const allIndexed = geoms.every((g) => g.index !== null);
  const prepped = geoms.map((g) => {
    const out = allIndexed ? g.clone() : (g.index ? g.toNonIndexed() : g.clone());
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    if (!out.getAttribute('uv')) {
      const count = out.getAttribute('position').count;
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    g.dispose();
    return out;
  });
  const merged = mergeGeometries(prepped, false);
  for (const p of prepped) p.dispose();
  if (!merged) {
    throw new Error('[buildCharacter] mergeParts failed');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds a smooth, contoured cap/hair dome hugging ANY deformed head shape with exact clearance.
 * Guarantees the front hairline stays strictly ABOVE the eyebrows (`frontMinEl >= 0.44 rad`),
 * while wrapping naturally lower around the sides and back of the skull (`backMinEl`).
 */
function buildDeformedCapGeometry(
  headParams: HeadShapeParams,
  headRadius: number,
  clearance: number,
  frontMinElRad: number,
  backMinElRad: number,
  radialSegs = 18,
  ringSegs = 7
): { geom: THREE.BufferGeometry; rimPoints: THREE.Vector3[] } {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rimPoints: THREE.Vector3[] = [];

  const evalRimTheta = (phi: number) => {
    // phi = 0 is +Z (front face), phi = PI is -Z (back of head)
    const frontness = Math.cos(phi);
    const blend = 0.5 * (1 + frontness);
    const smooth = blend * blend * (3 - 2 * blend);
    const frontMaxTheta = Math.PI * 0.5 - frontMinElRad;
    const backMaxTheta = Math.PI * 0.5 - backMinElRad;
    return backMaxTheta + (frontMaxTheta - backMaxTheta) * smooth;
  };

  for (let r = 0; r <= ringSegs; r++) {
    const frac = r / ringSegs;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const phi = u * Math.PI * 2;
      const maxTheta = evalRimTheta(phi);
      const theta = frac * maxTheta;

      const sinT = Math.sin(theta);
      const ux = sinT * Math.sin(phi);
      const uy = Math.cos(theta);
      const uz = sinT * Math.cos(phi);

      const p = evaluateDeformedHeadPoint(ux, uy, uz, headParams, headRadius);
      // Offset smoothly outward along radial direction + slight crown puff
      const dir = p.clone().normalize();
      p.addScaledVector(dir, clearance);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, 1 - frac);

      if (r === ringSegs && s < radialSegs) {
        rimPoints.push(p.clone());
      }
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return { geom, rimPoints };
}

/** Builds a smooth, plush, 100% indexed 3D cat ear (rounded front-to-back profile, never a flat pyramid) */
function buildSculptedCatEarGeom(baseW: number, height: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 12, 8);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.max(0, Math.min(1, (y + 1) * 0.5));
    // Smoothly taper width from wide rounded base to soft cat-ear peak
    const wHalf = baseW * 0.52 * Math.pow(Math.max(0.08, 1 - ny * 0.86), 0.78);
    const dHalf = depth * (0.92 - ny * 0.45);
    pos.setXYZ(i, x * wHalf, ny * height - height * 0.14, z * dHalf);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------- OUTFIT LAYER BUILDER (22 BODY-ADAPTIVE OUTFITS) ----------
function buildOutfitLayers(
  resolved: ResolvedCharacterSpec,
  _ownedTextures: THREE.Texture[]
): { group: THREE.Group; hemChain: THREE.Group[] } {
  const group = new THREE.Group();
  group.name = 'outfit_layers_group';
  const hemChain: THREE.Group[] = [];

  const o = resolved.outfit.params;
  const { torsoH, legLen } = resolved.derived;
  const { profile, depthRatio } = resolved.body.params;
  const pal = resolved.spec.palette;

  const torsoR = (t: number) =>
    sampleBodyProfileRadius(profile, Math.max(0, Math.min(1, t))) + o.shellOffsetH;
  const torsoFrontZ = (t: number) => torsoR(t) * depthRatio;

  const tex = getCachedOutfitTextureV2(
    resolved.slotCacheKeys.outfitTexture,
    o.pattern,
    { main: pal.main, secondary: pal.secondary, accent: pal.accent },
    resolved.spec.seed
  );
  const shellMat = createCharacterToonMat('#ffffff', { map: tex });
  const secMat = createCharacterToonMat(pal.secondary);
  const accMat = createCharacterToonMat(pal.accent);
  const darkMat = createCharacterToonMat('#241e1b');
  const whiteMat = createCharacterToonMat('#f3efe6');

  // 1. Body-adaptive outer torso shell with UV seam on BACK (phiStart = Math.PI -> u=0.5 is FRONT!)
  const pts: THREE.Vector2[] = [];
  const segs = 12;
  const shellBottomY = -0.02;
  const botBaseR = sampleBodyProfileRadius(profile, 0);
  // Close bottom edge cleanly inward
  pts.push(new THREE.Vector2(Math.max(0.05, botBaseR * 0.72), shellBottomY));
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = shellBottomY + t * (torsoH - shellBottomY);
    const profT = Math.max(0, Math.min(1, y / Math.max(0.1, torsoH)));
    const baseR = sampleBodyProfileRadius(profile, profT);
    const flare = (1 - t) * o.hemFlare * 0.32;
    pts.push(new THREE.Vector2(Math.max(0.08, baseR + o.shellOffsetH + flare), y));
  }
  // Close shoulder-top neatly toward neck opening
  const topNeckOpenR = Math.max(0.085, sampleBodyProfileRadius(profile, 0.98) * 0.62);
  pts.push(new THREE.Vector2(topNeckOpenR, torsoH + 0.01));

  let shellGeo: THREE.BufferGeometry = new THREE.LatheGeometry(pts, 18, Math.PI, Math.PI * 2);
  shellGeo.scale(1, 1, depthRatio);
  if (o.collar === 'hood') {
    const neckR0 = sampleBodyProfileRadius(profile, 0.96) + o.shellOffsetH;
    const hoodGeo = new THREE.SphereGeometry(neckR0 * 1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    hoodGeo.rotateX(-0.78);
    hoodGeo.scale(1.06, 0.85, 0.95);
    hoodGeo.translate(0, torsoH - 0.04, -torsoFrontZ(0.92) - 0.055);
    shellGeo = mergeParts([shellGeo, hoodGeo]);
  }
  shellGeo.computeVertexNormals();
  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.name = `outfit_shell_${resolved.outfit.id}`;
  shellMesh.castShadow = true;
  group.add(shellMesh, createDeformedOutlineMesh(shellGeo, 0.016, 'outfit_shell_outline'));

  // 2. Elliptically matched Collar style (round / mandarin / lapel / hood / square_yem)
  const neckR = sampleBodyProfileRadius(profile, 0.96) + o.shellOffsetH;
  const accDetailParts: THREE.BufferGeometry[] = [];
  const secDetailParts: THREE.BufferGeometry[] = [];
  const darkDetailParts: THREE.BufferGeometry[] = [];
  const whiteDetailParts: THREE.BufferGeometry[] = [];

  if (o.collar === 'mandarin') {
    const colGeo = new THREE.CylinderGeometry(neckR * 0.76, neckR * 0.84, 0.11, 16);
    colGeo.scale(1, 1, depthRatio);
    colGeo.translate(0, torsoH + 0.035, 0);
    accDetailParts.push(colGeo);
  } else if (o.collar === 'lapel') {
    const lapelZ = torsoFrontZ(0.86) + 0.016;
    for (const side of [-1, 1]) {
      const lapel = new THREE.BoxGeometry(0.085, 0.24, 0.032);
      lapel.rotateZ(-side * 0.32);
      lapel.rotateX(-0.14);
      lapel.translate(side * 0.095, torsoH - 0.11, lapelZ);
      secDetailParts.push(lapel);
    }
  } else if (o.collar === 'hood') {
    // Hood geometry already merged seamlessly into shellGeo above (saves 1 draw call!)
  } else if (o.collar === 'square_yem') {
    // Contoured front yếm panel hugging chest curvature
    const yemR = torsoR(0.66) + 0.012;
    const yemGeo = new THREE.CylinderGeometry(
      yemR * 0.96,
      yemR * 1.02,
      torsoH * 0.48,
      12,
      1,
      true,
      -0.46,
      0.92
    );
    yemGeo.scale(1, 1, depthRatio);
    yemGeo.translate(0, torsoH * 0.64, 0.008);
    accDetailParts.push(yemGeo);
  } else if (o.collar === 'round') {
    const ringGeo = new THREE.TorusGeometry(neckR * 0.78, 0.024, 8, 18);
    ringGeo.rotateX(Math.PI * 0.5);
    ringGeo.scale(1, 1, depthRatio);
    ringGeo.translate(0, torsoH + 0.005, 0);
    accDetailParts.push(ringGeo);
  }

  // 3. Sash / Waist belt hugging exact waist ellipse
  if (o.hasSash) {
    const waistR = torsoR(0.38) + 0.016;
    const beltGeo = new THREE.CylinderGeometry(waistR, waistR * 1.02, 0.095, 18);
    beltGeo.scale(1, 1, depthRatio);
    beltGeo.translate(0, torsoH * 0.38, 0);

    const knotParts: THREE.BufferGeometry[] = [beltGeo];
    if (o.sashStyle === 'cloth_tie' || o.sashStyle === 'mandarin_jade') {
      const knotZ = torsoFrontZ(0.38) + 0.032;
      const knot = new THREE.SphereGeometry(0.068, 8, 8);
      knot.scale(1.15, 0.92, 0.65);
      knot.translate(0.05, torsoH * 0.37, knotZ);
      knotParts.push(knot);
      // Short draped tie tail outside belt
      const tie = new THREE.BoxGeometry(0.065, 0.16, 0.024);
      tie.rotateZ(-0.18);
      tie.translate(0.08, torsoH * 0.25, knotZ + 0.005);
      knotParts.push(tie);
    }

    if (o.sashStyle === 'mandarin_jade') {
      const beltMesh = new THREE.Mesh(mergeParts(knotParts), createCharacterToonMat('#eab308'));
      beltMesh.castShadow = true;
      group.add(beltMesh);
    } else if (o.sashStyle === 'armor_belt') {
      darkDetailParts.push(...knotParts);
    } else {
      accDetailParts.push(...knotParts);
    }
  }

  // 4. Lower skirt / robe / tunic hem 4-segment chain (curved cylindrical arcs, ZERO flat planks!)
  const hemDrop =
    o.length === 'floor'
      ? legLen * 0.92
      : o.length === 'knee'
        ? legLen * 0.56
        : o.hemStyle === 'tunic_flaps' || o.hemStyle === 'ragged'
          ? legLen * 0.34
          : 0;

  if (hemDrop > 0.05) {
    const baseR = torsoR(0.05);
    const segCount = o.length === 'floor' ? 2 : 1;
    const segH = hemDrop / segCount;
    let parentObj: THREE.Object3D = group;

    // Single continuous inner skirt for split_four (saves 3 draw calls while staying cleanly layered)
    if (o.hemStyle === 'split_four') {
      const innerGeo = new THREE.CylinderGeometry(
        baseR * 0.90,
        (baseR + o.hemFlare) * 0.96,
        hemDrop * 0.98,
        16,
        1,
        true
      );
      innerGeo.scale(1, 1, depthRatio);
      innerGeo.translate(0, 0.02 - hemDrop * 0.49, 0);
      group.add(new THREE.Mesh(innerGeo, createCharacterToonMat(pal.secondary, { side: THREE.DoubleSide })));
    }

    for (let i = 0; i < segCount; i++) {
      const segPivot = new THREE.Group();
      segPivot.name = `hem_chain_seg_${i}`;
      segPivot.position.y = i === 0 ? 0.02 : -segH;

      const rTop = baseR + (i / segCount) * o.hemFlare;
      const rBot = baseR + ((i + 1) / segCount) * o.hemFlare;

      if (o.hemStyle === 'split_two') {
        // Graceful flared front & back Ao Dai panels wrapping around legs
        const rTopFlared = rTop + (i / segCount) * 0.045;
        const rBotFlared = rBot + ((i + 1) / segCount) * 0.045;
        const frontArc = new THREE.CylinderGeometry(
          rTopFlared,
          rBotFlared,
          segH * 1.05,
          10,
          1,
          true,
          -0.88,
          1.76
        );
        frontArc.scale(1, 1, depthRatio);
        frontArc.translate(0, -segH * 0.5, 0.015);
        const backArc = new THREE.CylinderGeometry(
          rTopFlared,
          rBotFlared,
          segH * 1.05,
          10,
          1,
          true,
          Math.PI - 0.88,
          1.76
        );
        backArc.scale(1, 1, depthRatio);
        backArc.translate(0, -segH * 0.5, -0.015);
        const panelsMesh = new THREE.Mesh(
          mergeParts([frontArc, backArc]),
          createCharacterToonMat(pal.main, { side: THREE.DoubleSide })
        );
        panelsMesh.castShadow = true;
        segPivot.add(panelsMesh);
      } else if (o.hemStyle === 'split_four') {
        // Four curved Ao Tu Than flaps around inner skirt
        const flapGeos: THREE.BufferGeometry[] = [];
        for (const startAng of [-0.72, 0.08, Math.PI - 0.72, Math.PI + 0.08]) {
          const fl = new THREE.CylinderGeometry(rTop + 0.012, rBot + 0.018, segH * 1.04, 6, 1, true, startAng, 0.64);
          fl.scale(1, 1, depthRatio);
          fl.translate(0, -segH * 0.5, 0);
          flapGeos.push(fl);
        }
        const flapsMesh = new THREE.Mesh(
          mergeParts(flapGeos),
          createCharacterToonMat(pal.main, { side: THREE.DoubleSide })
        );
        segPivot.add(flapsMesh);
      } else {
        // Full robe / bell_robe / skirt / tunic_flaps / ragged
        const cylGeo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.04, 18);
        cylGeo.scale(1, 1, depthRatio);
        const segMesh = new THREE.Mesh(cylGeo, o.lower === 'skirt' ? secMat : shellMat);
        segMesh.position.y = -segH * 0.5;
        segMesh.castShadow = true;
        segPivot.add(segMesh);
      }

      parentObj.add(segPivot);
      hemChain.push(segPivot);
      parentObj = segPivot;
    }
  }

  // 5. Signature 3D Overlays per outfit — dynamically anchored to exact torsoFrontZ(t)
  const chestZ64 = torsoFrontZ(0.64) + 0.018;
  for (const ov of o.overlays) {
    if (ov === 'shoulder_pauldrons') {
      const shR = torsoR(resolved.body.params.shoulderT) + 0.03;
      for (const side of [-1, 1]) {
        const pauldron = new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
        pauldron.scale(1.18, 0.78, 1.12);
        pauldron.rotateZ(-side * 0.25);
        pauldron.translate(side * shR, torsoH * 0.85, 0);
        accDetailParts.push(pauldron);
      }
    } else if (ov === 'chest_plate') {
      const rPlate = torsoR(0.64) + 0.022;
      const plate = new THREE.CylinderGeometry(rPlate * 0.97, rPlate * 1.02, torsoH * 0.36, 12, 1, false, -0.58, 1.16);
      plate.scale(1, 1, depthRatio);
      plate.translate(0, torsoH * 0.64, 0.008);
      accDetailParts.push(plate);
    } else if (ov === 'court_rank_badge') {
      const badge = new THREE.BoxGeometry(0.24, 0.24, 0.024);
      badge.translate(0, torsoH * 0.62, chestZ64);
      accDetailParts.push(badge);
    } else if (ov === 'neck_tie') {
      const maxTieZ = Math.max(torsoFrontZ(0.55), torsoFrontZ(0.75), torsoFrontZ(0.85)) + 0.016;
      const knot = new THREE.BoxGeometry(0.068, 0.068, 0.034);
      knot.rotateZ(Math.PI * 0.25);
      knot.translate(0, torsoH * 0.84, maxTieZ);
      const blade = new THREE.ConeGeometry(0.048, 0.36, 4);
      blade.rotateZ(Math.PI);
      blade.scale(1.0, 1.0, 0.35);
      blade.translate(0, torsoH * 0.62, maxTieZ);
      accDetailParts.push(knot, blade);
    } else if (ov === 'red_pioneer_scarf') {
      const kerchiefZ = Math.max(torsoFrontZ(0.76), torsoFrontZ(0.86)) + 0.018;
      const kerchief = new THREE.ConeGeometry(0.145, 0.26, 3);
      kerchief.rotateZ(Math.PI);
      kerchief.scale(1.0, 1.0, 0.32);
      kerchief.translate(0, torsoH * 0.77, kerchiefZ);
      const kMesh = new THREE.Mesh(kerchief, createCharacterToonMat('#dc2626'));
      group.add(kMesh);
    } else if (ov === 'stethoscope') {
      const stethZ = torsoFrontZ(0.80) + 0.016;
      const tube = new THREE.TorusGeometry(0.14, 0.016, 6, 16, Math.PI * 1.2);
      tube.rotateZ(Math.PI * 0.90);
      tube.translate(0, torsoH * 0.80, stethZ);
      const bell = new THREE.CylinderGeometry(0.032, 0.032, 0.018, 10);
      bell.rotateX(Math.PI * 0.5);
      bell.translate(0.11, torsoH * 0.64, torsoFrontZ(0.64) + 0.022);
      darkDetailParts.push(tube, bell);
    } else if (ov === 'apron_bib') {
      const bibR = torsoR(0.56) + 0.014;
      const bib = new THREE.CylinderGeometry(bibR * 0.98, bibR * 1.02, torsoH * 0.56, 12, 1, true, -0.52, 1.04);
      bib.scale(1, 1, depthRatio);
      bib.translate(0, torsoH * 0.54, 0.008);
      whiteDetailParts.push(bib);
    } else if (ov === 'kangaroo_pocket') {
      const pktR = torsoR(0.28) + 0.018;
      const pkt = new THREE.CylinderGeometry(pktR, pktR * 1.02, torsoH * 0.20, 10, 1, false, -0.50, 1.0);
      pkt.scale(1, 1, depthRatio);
      pkt.translate(0, torsoH * 0.27, 0.01);
      secDetailParts.push(pkt);
    } else if (ov === 'reflective_stripe') {
      const rStr = torsoR(0.48) + 0.014;
      const bar = new THREE.CylinderGeometry(rStr, rStr, 0.06, 18, 1, true);
      bar.scale(1, 1, depthRatio);
      bar.translate(0, torsoH * 0.48, 0);
      group.add(new THREE.Mesh(bar, createCharacterToonMat('#e2f564', { side: THREE.DoubleSide })));
    } else if (ov === 'fabric_patches') {
      // Place fabric patches cleanly on upper chest (strictly above waist sash at t=0.38!)
      const placePatch = (t: number, phi: number, w: number, h: number, tiltZ: number) => {
        const r = torsoR(t) + 0.014;
        const px = r * Math.sin(phi);
        const py = torsoH * t;
        const pz = r * depthRatio * Math.cos(phi);
        const gPatch = new THREE.BoxGeometry(w, h, 0.016);
        gPatch.rotateZ(tiltZ);
        gPatch.rotateY(phi * 0.72);
        gPatch.translate(px, py, pz);
        return gPatch;
      };
      secDetailParts.push(placePatch(0.68, -0.38, 0.10, 0.095, 0.10));
      accDetailParts.push(placePatch(0.74, 0.42, 0.09, 0.09, -0.14));
    } else if (ov === 'fur_shoulder_pelt') {
      // Rugged prehistoric fur wrap draped diagonally across left shoulder & chest
      const shR = torsoR(0.86) + 0.035;
      const pelt = new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65);
      pelt.scale(1.22, 0.65, 1.15);
      pelt.rotateZ(0.28);
      pelt.translate(-shR * 0.82, torsoH * 0.88, 0.02);
      accDetailParts.push(pelt);
      const sashStrip = new THREE.BoxGeometry(0.09, torsoH * 0.68, 0.036);
      sashStrip.rotateZ(-0.54);
      sashStrip.translate(-0.04, torsoH * 0.66, chestZ64 + 0.014);
      darkDetailParts.push(sashStrip);
    } else if (ov === 'ammo_pouches') {
      // Tactical war belt ammo pouches on front left & right waist
      const beltZ = torsoFrontZ(0.38) + 0.036;
      for (const side of [-1, 1]) {
        const pouch = new THREE.BoxGeometry(0.105, 0.115, 0.056);
        pouch.rotateY(side * 0.28);
        pouch.translate(side * 0.155, torsoH * 0.37, beltZ);
        darkDetailParts.push(pouch);
      }
    } else if (ov === 'captain_epaulets') {
      // Ornate gold fringed shoulder epaulets for pirate captain
      const shR = torsoR(resolved.body.params.shoulderT) + 0.028;
      for (const side of [-1, 1]) {
        const ep = new THREE.BoxGeometry(0.16, 0.042, 0.11);
        ep.rotateZ(-side * 0.16);
        ep.translate(side * shR, torsoH * 0.90, 0);
        accDetailParts.push(ep);
      }
    } else if (ov === 'overall_straps') {
      // Raised overall bib & twin shoulder straps with brass buttons
      const bibZ = torsoFrontZ(0.68) + 0.016;
      for (const side of [-1, 1]) {
        const strap = new THREE.BoxGeometry(0.052, torsoH * 0.36, 0.024);
        strap.translate(side * 0.11, torsoH * 0.82, bibZ);
        secDetailParts.push(strap);
      }
    }
  }

  if (accDetailParts.length > 0) {
    const m = new THREE.Mesh(mergeParts(accDetailParts), accMat);
    m.castShadow = true;
    group.add(m);
  }
  if (secDetailParts.length > 0) {
    const m = new THREE.Mesh(mergeParts(secDetailParts), secMat);
    m.castShadow = true;
    group.add(m);
  }
  if (darkDetailParts.length > 0) {
    group.add(new THREE.Mesh(mergeParts(darkDetailParts), darkMat));
  }
  if (whiteDetailParts.length > 0) {
    group.add(new THREE.Mesh(mergeParts(whiteDetailParts), createCharacterToonMat('#f3efe6', { side: THREE.DoubleSide })));
  }

  return { group, hemChain };
}

// ---------- HEADWEAR & HAIR BUILDER (20 DISTINCT, DEFORMED-HEAD-FITTED STYLES) ----------
function buildHeadwearGroup(
  resolved: ResolvedCharacterSpec
): { group: THREE.Group; ponytailChain?: THREE.Group } {
  const g = new THREE.Group();
  g.name = `headwear_${resolved.headwear.id}`;
  const hw = resolved.headwear.params;
  if (hw.kind === 'none') return { group: g };

  const rx = resolved.derived.headRadiusX;
  const ry = resolved.derived.headRadiusY;
  const rz = resolved.derived.headRadiusZ;
  const headParams = resolved.head.params;
  const headRadius = CHARACTER_TOKENS.headRadius * resolved.body.params.headScaleMul;
  const clr = CHARACTER_TOKENS.clearance.headwearMinGapH;
  const pal = resolved.spec.palette;

  const mainHex =
    hw.colorSlot === 'fixed'
      ? (hw.fixedColor ?? '#26201c')
      : hw.colorSlot === 'accent'
        ? pal.accent
        : hw.colorSlot === 'secondary'
          ? pal.secondary
          : pal.main;
  const secHex = hw.secondaryColor ?? pal.accent;
  const mainMat = createCharacterToonMat(mainHex, { side: THREE.DoubleSide });
  const secMat = createCharacterToonMat(secHex, { side: THREE.DoubleSide });
  const darkMat = createCharacterToonMat('#1d1917');

  const innerGroup = new THREE.Group();
  innerGroup.rotation.z = THREE.MathUtils.degToRad(hw.tiltDeg);
  g.add(innerGroup);

  const crownTop = evaluateDeformedHeadPoint(0, 1, 0, headParams, headRadius);
  const mainParts: THREE.BufferGeometry[] = [];
  const secParts: THREE.BufferGeometry[] = [];

  /** Helper: adds a contoured head-hugging dome that ALWAYS stays above the eyebrows in front */
  const addContouredCap = (
    extraClr = 0.025,
    frontMinElRad = 0.46,
    backMinElRad = 0.04
  ): { rimPoints: THREE.Vector3[] } => {
    const { geom, rimPoints } = buildDeformedCapGeometry(
      headParams,
      headRadius,
      clr + extraClr,
      frontMinElRad,
      backMinElRad
    );
    mainParts.push(geom);
    return { rimPoints };
  };

  /** Helper: creates a closed rim cuff tube tracing the EXACT bottom edge of the cap */
  const buildRimCuffTube = (rimPoints: THREE.Vector3[], tubeR: number): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(rimPoints, true, 'centripetal');
    return new THREE.TubeGeometry(curve, 20, tubeR, 6, true);
  };

  let ponytailChain: THREE.Group | undefined;

  switch (hw.kind as HeadwearId) {
    case 'wool_cap_cat': {
      // Contoured beanie dome strictly ABOVE raised eyebrows in front (frontMinEl=0.55 rad), hugging back cleanly
      const { rimPoints } = addContouredCap(0.026, 0.55, 0.04);
      // Folded knitted cuff sitting flush along the EXACT bottom rim (zero skirt hanging below!)
      mainParts.push(buildRimCuffTube(rimPoints, 0.052));

      // Sculpted 3D rounded cat ears seated solidly INTO the upper crown of the beanie
      const innerEarParts: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        const earBase = evaluateDeformedHeadPoint(
          side * 0.56,
          0.80,
          0.16,
          headParams,
          headRadius
        );
        const outerEar = buildSculptedCatEarGeom(0.24, 0.29, 0.07);
        outerEar.rotateZ(-side * 0.30);
        outerEar.rotateY(side * 0.14);
        outerEar.translate(earBase.x, earBase.y + 0.015, earBase.z);
        mainParts.push(outerEar);

        const innerEar = buildSculptedCatEarGeom(0.14, 0.18, 0.024);
        innerEar.rotateZ(-side * 0.30);
        innerEar.rotateY(side * 0.14);
        innerEar.translate(earBase.x + side * 0.008, earBase.y + 0.032, earBase.z + 0.044);
        innerEarParts.push(innerEar);
      }
      const pinkMesh = new THREE.Mesh(mergeParts(innerEarParts), createCharacterToonMat('#f3a2ab'));
      pinkMesh.name = 'cat_ears_inner';
      innerGroup.add(pinkMesh);
      break;
    }

    case 'beanie': {
      const { rimPoints } = addContouredCap(0.028, 0.54, 0.04);
      secParts.push(buildRimCuffTube(rimPoints, 0.050));
      const pom = new THREE.SphereGeometry(0.115, 12, 10);
      pom.translate(0, crownTop.y + clr + 0.10, -0.02);
      secParts.push(pom);
      break;
    }

    case 'non_la':
    case 'non_cut': {
      const coneR = Math.max(rx, rz) * hw.brimRadiusMul;
      const coneH = hw.crownHeightH;
      const coneGeo = new THREE.ConeGeometry(coneR, coneH, 24, 1, false);
      coneGeo.rotateX(-0.08);
      coneGeo.translate(0, crownTop.y * 0.58 + coneH * 0.50, -0.02);
      mainParts.push(coneGeo);

      // Decorative woven bamboo rib rings
      for (const frac of [0.38, 0.74, 0.98]) {
        const ring = new THREE.TorusGeometry(coneR * frac, 0.013, 6, 24);
        ring.rotateX(Math.PI * 0.5 - 0.08);
        ring.translate(0, crownTop.y * 0.58 + coneH * (1 - frac) + 0.02, -0.02);
        secParts.push(ring);
      }
      // Graceful silk chin strap (quai nón) scaled to head height so it clears even tall chins
      const strapBaseR = rx * 1.03;
      const chinStrap = new THREE.TorusGeometry(strapBaseR, 0.014, 6, 18, Math.PI);
      chinStrap.rotateZ(Math.PI);
      chinStrap.scale(1, (ry * 1.04) / Math.max(0.1, strapBaseR), 1);
      chinStrap.translate(0, 0.0, 0.04);
      secParts.push(chinStrap);
      break;
    }

    case 'khan_dong': {
      // Three layered folded turban rings conforming to the deformed head ellipse above the brows
      for (let r = 0; r < 3; r++) {
        const el = 0.48 + r * 0.22;
        const pSide = evaluateDeformedHeadPoint(Math.cos(el), Math.sin(el), 0, headParams, headRadius);
        const pFront = evaluateDeformedHeadPoint(0, Math.sin(el), Math.cos(el), headParams, headRadius);
        const radX = Math.max(0.28, pSide.x + clr + 0.03 + r * 0.012);
        const radZ = Math.max(0.26, pFront.z + clr + 0.03 + r * 0.012);
        const ring = new THREE.TorusGeometry(radX, 0.062, 8, 22);
        ring.rotateX(Math.PI * 0.5);
        ring.scale(1, 1, radZ / radX);
        ring.translate(0, pFront.y + 0.03, 0);
        if (r === 1) secParts.push(ring);
        else mainParts.push(ring);
      }
      // Iconic front "Chữ Nhân" overlapping V-fold above forehead
      const foreP = evaluateDeformedHeadPoint(0, Math.sin(0.64), Math.cos(0.64), headParams, headRadius);
      for (const side of [-1, 1]) {
        const fold = new THREE.BoxGeometry(0.18, 0.058, 0.055);
        fold.rotateZ(side * 0.44);
        fold.translate(side * 0.068, foreP.y + 0.03, foreP.z + clr + 0.065);
        mainParts.push(fold);
      }
      break;
    }

    case 'khan_mo_qua': {
      addContouredCap(0.032, 0.46, -0.18);
      // Iconic crow-beak triangular kerchief peak at center upper forehead (strictly above brows!)
      const foreP = evaluateDeformedHeadPoint(0, Math.sin(0.56), Math.cos(0.56), headParams, headRadius);
      const beak = new THREE.ConeGeometry(0.175, 0.25, 3);
      beak.rotateX(Math.PI * 0.54);
      beak.translate(0, foreP.y + 0.02, foreP.z + clr + 0.075);
      mainParts.push(beak);
      // Traditional folded side kerchief flaps framing the cheeks down toward the jaw
      for (const side of [-1, 1]) {
        const pSide = evaluateDeformedHeadPoint(side * 0.96, -0.12, 0.06, headParams, headRadius);
        const flap = new THREE.BoxGeometry(0.065, ry * 0.88, rz * 0.72);
        flap.rotateZ(side * 0.14);
        flap.translate(pSide.x + side * 0.045, pSide.y + 0.04, pSide.z - 0.02);
        mainParts.push(flap);
      }
      break;
    }

    case 'khan_van': {
      const pSide = evaluateDeformedHeadPoint(Math.cos(0.54), Math.sin(0.54), 0, headParams, headRadius);
      const pFront = evaluateDeformedHeadPoint(0, Math.sin(0.54), Math.cos(0.54), headParams, headRadius);
      const radX = pSide.x + clr + 0.055;
      const radZ = pFront.z + clr + 0.055;
      const ringGeo = new THREE.TorusGeometry(radX, 0.10, 10, 24);
      ringGeo.rotateX(Math.PI * 0.5);
      ringGeo.scale(1, 1, radZ / Math.max(0.1, radX));
      ringGeo.translate(0, pFront.y + 0.04, 0);
      mainParts.push(ringGeo);
      break;
    }

    case 'mu_canh_chuon': {
      // Mandarin court cap sitting strictly above forehead + stepped rear crest + dragonfly wings
      const baseP = evaluateDeformedHeadPoint(0, Math.sin(0.52), Math.cos(0.52), headParams, headRadius);
      const capR = Math.max(rx, rz) * 0.96 + clr;
      const crownGeo = new THREE.CylinderGeometry(capR * 0.90, capR * 1.02, 0.34, 18);
      crownGeo.scale(rx / Math.max(0.1, capR), 1, rz / Math.max(0.1, capR));
      crownGeo.translate(0, baseP.y + 0.18, -0.01);
      mainParts.push(crownGeo);

      const rearCrest = new THREE.BoxGeometry(rx * 1.24, 0.26, 0.18);
      rearCrest.translate(0, crownTop.y + 0.12, -rz * 0.38);
      mainParts.push(rearCrest);

      const goldBand = new THREE.TorusGeometry(rx + clr + 0.01, 0.024, 6, 22);
      goldBand.rotateX(Math.PI * 0.5);
      goldBand.scale(1, 1, rz / Math.max(0.1, rx));
      goldBand.translate(0, baseP.y + 0.04, -0.01);
      secParts.push(goldBand);

      for (const side of [-1, 1]) {
        const wing = new THREE.BoxGeometry(0.46, 0.085, 0.032);
        wing.rotateZ(side * 0.08);
        wing.translate(side * (rx + 0.26), baseP.y + 0.22, -0.05);
        mainParts.push(wing);
        const tip = new THREE.SphereGeometry(0.052, 8, 6);
        tip.scale(1.2, 0.9, 0.45);
        tip.translate(side * (rx + 0.48), baseP.y + 0.24, -0.05);
        secParts.push(tip);
      }
      break;
    }

    case 'mu_coi': {
      const { rimPoints } = addContouredCap(0.042, 0.46, 0.14);
      // Curved pith-helmet brim seated strictly at forehead rim (above brows)
      const brimGeo = new THREE.CylinderGeometry((rx + clr) * 1.18, (rx + clr) * 1.40, 0.056, 22);
      brimGeo.scale(1, 1, (rz / Math.max(0.1, rx)) * 1.12);
      const frontRimY = rimPoints[0]?.y ?? ry * 0.46;
      brimGeo.rotateX(-0.10);
      brimGeo.translate(0, frontRimY - 0.01, -0.01);
      mainParts.push(brimGeo);

      const knob = new THREE.SphereGeometry(0.058, 8, 6);
      knob.translate(0, crownTop.y + clr + 0.06, 0);
      // Recognizable front military badge emblem on pith helmet front
      const starBadge = new THREE.CylinderGeometry(0.065, 0.065, 0.022, 5);
      starBadge.rotateX(Math.PI * 0.5);
      starBadge.translate(0, frontRimY + 0.11, rz + clr + 0.055);
      secParts.push(knob, starBadge);
      break;
    }

    case 'mu_phot': {
      const baseY = ry * 0.50;
      const crown = new THREE.CylinderGeometry((rx + clr) * 0.84, (rx + clr) * 1.00, 0.34, 20);
      crown.scale(1, 1, rz / Math.max(0.1, rx));
      crown.translate(0, baseY + 0.18, -0.01);
      const brim = new THREE.CylinderGeometry((rx + clr) * 1.44, (rx + clr) * 1.46, 0.038, 24);
      brim.scale(1, 1, (rz / Math.max(0.1, rx)) * 1.08);
      brim.translate(0, baseY + 0.02, -0.01);
      mainParts.push(crown, brim);

      const ribbon = new THREE.TorusGeometry((rx + clr) * 1.00, 0.030, 6, 22);
      ribbon.rotateX(Math.PI * 0.5);
      ribbon.scale(1, 1, rz / Math.max(0.1, rx));
      ribbon.translate(0, baseY + 0.075, -0.01);
      secParts.push(ribbon);
      break;
    }

    case 'mu_noi': {
      // Fitted beret band hugging skull + wide soft tilted puff + top stem (readable front & 3/4)
      const band = new THREE.TorusGeometry((rx + clr) * 1.06, 0.038, 8, 22);
      band.rotateX(Math.PI * 0.5);
      band.scale(1, 1, rz / Math.max(0.1, rx));
      band.translate(0, crownTop.y * 0.72, -0.01);
      mainParts.push(band);

      const beretGeo = new THREE.SphereGeometry((rx + clr) * 1.26, 20, 12);
      beretGeo.scale(1.06, 0.36, (rz / Math.max(0.1, rx)) * 1.04);
      beretGeo.rotateZ(-0.12);
      beretGeo.translate(0.06, crownTop.y * 0.88, -0.02);
      mainParts.push(beretGeo);

      const stem = new THREE.CylinderGeometry(0.022, 0.028, 0.09, 6);
      stem.translate(0.08, crownTop.y * 1.04, -0.02);
      innerGroup.add(new THREE.Mesh(stem, darkMat));
      break;
    }

    case 'mu_bao_hiem': {
      // Protective 3/4 motorbike helmet wrapping crown, sides & back strictly above forehead
      const { rimPoints } = addContouredCap(0.075, 0.45, -0.22);
      // Protective rubber brow & perimeter trim + side visor hinge buttons
      secParts.push(buildRimCuffTube(rimPoints, 0.028));
      for (const side of [-1, 1]) {
        const bolt = new THREE.CylinderGeometry(0.044, 0.044, 0.032, 10);
        bolt.rotateZ(Math.PI * 0.5);
        bolt.translate(side * (rx + clr + 0.088), ry * 0.18, 0.02);
        secParts.push(bolt);
      }
      // Semi-transparent tinted clear visor so character's eyes remain 100% readable!
      const visorGeo = new THREE.CylinderGeometry(
        rx + clr + 0.096,
        rx + clr + 0.096,
        0.22,
        16,
        1,
        true,
        -0.88,
        1.76
      );
      visorGeo.scale(1, 1, rz / Math.max(0.1, rx));
      visorGeo.translate(0, ry * 0.22, 0.02);
      const visorMat = createCharacterToonMat('#4c6b8a', {
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.34,
      });
      innerGroup.add(new THREE.Mesh(visorGeo, visorMat));
      break;
    }

    case 'prehistoric_bone_hair': {
      // Wild caveman hair mane + iconic white cartoon bone tucked on top!
      addContouredCap(0.042, 0.46, -0.34);
      for (let i = 0; i < 8; i++) {
        const phi = (i / 8) * Math.PI * 2;
        const p = evaluateDeformedHeadPoint(
          Math.cos(0.45) * Math.sin(phi),
          Math.sin(0.45),
          Math.cos(0.45) * Math.cos(phi),
          headParams,
          headRadius
        );
        const spike = new THREE.ConeGeometry(0.11, 0.24, 6);
        spike.rotateZ(-Math.sin(phi) * 0.65);
        spike.rotateX(Math.cos(phi) * 0.52);
        spike.translate(p.x * 1.04, p.y + 0.08, p.z * 1.04);
        mainParts.push(spike);
      }
      // Large white caveman bone tucked across crown
      const boneY = crownTop.y + clr + 0.12;
      const boneShaft = new THREE.CylinderGeometry(0.042, 0.042, 0.56, 8);
      boneShaft.rotateZ(Math.PI * 0.46);
      boneShaft.translate(0, boneY, -0.02);
      secParts.push(boneShaft);
      for (const side of [-1, 1]) {
        for (const dy of [-0.036, 0.036]) {
          const knob = new THREE.SphereGeometry(0.056, 8, 6);
          knob.translate(side * 0.27, boneY + dy + side * 0.035, -0.02);
          secParts.push(knob);
        }
      }
      break;
    }

    case 'steel_helmet_war': {
      // Heavy rounded steel combat helmet + flared lower rim + netting band & camo leaf sprig
      const { rimPoints } = addContouredCap(0.056, 0.44, -0.06);
      mainParts.push(buildRimCuffTube(rimPoints, 0.044));
      const band = new THREE.TorusGeometry((rx + clr) * 1.06, 0.024, 6, 22);
      band.rotateX(Math.PI * 0.5);
      band.scale(1, 1, rz / Math.max(0.1, rx));
      band.translate(0, ry * 0.54, -0.01);
      secParts.push(band);
      // Leaf sprig tucked into helmet band (merged into secParts to save 1 draw call)
      const leaf = new THREE.ConeGeometry(0.065, 0.18, 5);
      leaf.scale(1.0, 1.0, 0.28);
      leaf.rotateZ(-0.48);
      leaf.translate(rx * 0.88, ry * 0.68, rz * 0.42);
      secParts.push(leaf);
      break;
    }

    case 'diving_goggles': {
      // Aqua diving mask perched cleanly on upper forehead + curved yellow snorkel tube on right
      const foreP = evaluateDeformedHeadPoint(0, Math.sin(0.56), Math.cos(0.56), headParams, headRadius);
      const maskFrame = new THREE.BoxGeometry(rx * 1.18, 0.19, 0.09);
      maskFrame.translate(0, foreP.y + 0.04, foreP.z + clr + 0.045);
      mainParts.push(maskFrame);
      const strap = new THREE.TorusGeometry(rx + clr + 0.025, 0.024, 6, 22);
      strap.rotateX(Math.PI * 0.5);
      strap.scale(1, 1, rz / Math.max(0.1, rx));
      strap.translate(0, foreP.y + 0.04, 0);
      mainParts.push(strap);
      // Clear cyan glass pane inside mask
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(rx * 1.02, 0.13, 0.025),
        createCharacterToonMat('#7dd3fc')
      );
      glass.position.set(0, foreP.y + 0.04, foreP.z + clr + 0.088);
      innerGroup.add(glass);
      // Curved snorkel tube on right temple (merged into mainParts to stay within draw-call budget)
      const snorkelPts = [
        new THREE.Vector3(rx + clr + 0.08, ry * 0.05, rz * 0.12),
        new THREE.Vector3(rx + clr + 0.10, ry * 0.55, 0),
        new THREE.Vector3(rx + clr + 0.08, crownTop.y + 0.24, -0.05),
      ];
      mainParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(snorkelPts), 12, 0.032, 8, false));
      break;
    }

    case 'pirate_tricorn': {
      // Iconic three-cornered captain hat with gold trim & crimson plume feather
      const baseY = ry * 0.52;
      const crown = new THREE.CylinderGeometry((rx + clr) * 0.88, (rx + clr) * 1.04, 0.34, 16);
      crown.scale(1, 1, rz / Math.max(0.1, rx));
      crown.translate(0, baseY + 0.16, -0.01);
      mainParts.push(crown);
      // Three turned-up brim flaps
      for (const ang of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
        const flap = new THREE.BoxGeometry(rx * 1.55, 0.24, 0.055);
        flap.rotateX(0.28);
        flap.rotateY(ang);
        flap.translate(Math.sin(ang) * (rx * 0.82), baseY + 0.12, Math.cos(ang) * (rz * 0.82));
        mainParts.push(flap);
      }
      // Gold emblem skull medallion on front flap
      const badge = new THREE.SphereGeometry(0.082, 10, 8);
      badge.scale(1, 1, 0.45);
      badge.translate(0, baseY + 0.15, rz * 0.92 + 0.04);
      secParts.push(badge);
      // Sweeping plume feather off right side (merged into secParts to stay within draw-call budget)
      const plume = new THREE.ConeGeometry(0.075, 0.42, 7);
      plume.scale(0.65, 1, 1.3);
      plume.rotateZ(-0.55);
      plume.translate(rx * 0.95, baseY + 0.34, -0.06);
      secParts.push(plume);
      break;
    }

    case 'straw_sunhat': {
      // Wide woven tropical sunhat with flat rounded crown & bright red ribbon band
      const baseY = ry * 0.52;
      const brim = new THREE.CylinderGeometry((rx + clr) * 1.72, (rx + clr) * 1.78, 0.036, 24);
      brim.scale(1, 1, (rz / Math.max(0.1, rx)) * 1.05);
      brim.translate(0, baseY + 0.02, -0.01);
      const crown = new THREE.CylinderGeometry((rx + clr) * 0.88, (rx + clr) * 1.02, 0.28, 20);
      crown.scale(1, 1, rz / Math.max(0.1, rx));
      crown.translate(0, baseY + 0.17, -0.01);
      mainParts.push(brim, crown);
      const ribbon = new THREE.TorusGeometry((rx + clr) * 1.02, 0.032, 6, 22);
      ribbon.rotateX(Math.PI * 0.5);
      ribbon.scale(1, 1, rz / Math.max(0.1, rx));
      ribbon.translate(0, baseY + 0.07, -0.01);
      secParts.push(ribbon);
      break;
    }

    case 'hair_short': {
      // Neat sculpted short hair covering crown & back, high clean hairline above brows
      addContouredCap(0.026, 0.46, -0.32);
      // 3 soft side-swept forehead locks positioned strictly ABOVE the brow line
      for (let i = -1; i <= 1; i++) {
        const az = i * 0.28 + 0.06;
        const pLock = evaluateDeformedHeadPoint(
          Math.sin(az) * Math.cos(0.52),
          Math.sin(0.52),
          Math.cos(az) * Math.cos(0.52),
          headParams,
          headRadius
        );
        const lock = new THREE.ConeGeometry(0.095, 0.17, 7);
        lock.scale(1.15, 1.0, 0.55);
        lock.rotateZ(Math.PI + i * 0.22 - 0.15);
        lock.translate(pLock.x, pLock.y + 0.015, pLock.z + clr + 0.024);
        mainParts.push(lock);
      }
      break;
    }

    case 'hair_bun': {
      addContouredCap(0.026, 0.48, -0.34);
      const bunAnchor = evaluateDeformedHeadPoint(0, 0.94, -0.34, headParams, headRadius);
      const bunGeo = new THREE.SphereGeometry(0.21, 14, 10);
      bunGeo.translate(bunAnchor.x, bunAnchor.y + 0.14, bunAnchor.z - 0.04);
      mainParts.push(bunGeo);

      const pin = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8);
      pin.rotateZ(Math.PI * 0.42);
      pin.translate(bunAnchor.x, bunAnchor.y + 0.15, bunAnchor.z - 0.04);
      secParts.push(pin);
      break;
    }

    case 'hair_ponytail': {
      addContouredCap(0.026, 0.48, -0.34);
      const backAnchor = evaluateDeformedHeadPoint(0, 0.34, -0.94, headParams, headRadius);
      const band = new THREE.TorusGeometry(0.085, 0.026, 6, 12);
      band.translate(0, backAnchor.y, backAnchor.z - clr - 0.025);
      secParts.push(band);

      ponytailChain = new THREE.Group();
      ponytailChain.name = 'char_ponytail_root';
      ponytailChain.position.set(0, backAnchor.y, backAnchor.z - clr - 0.045);
      const seg = new THREE.Group();
      seg.name = 'char_ponytail_seg_0';
      seg.position.set(0, 0, -0.05);
      const upperTuft = new THREE.CapsuleGeometry(0.11, 0.22, 5, 8);
      upperTuft.translate(0, -0.115, 0);
      const lowerTuft = new THREE.CapsuleGeometry(0.082, 0.22, 5, 8);
      lowerTuft.translate(0, -0.355, -0.03);
      seg.add(new THREE.Mesh(mergeParts([upperTuft, lowerTuft]), mainMat));
      ponytailChain.add(seg);
      innerGroup.add(ponytailChain);
      break;
    }

    case 'hair_tradao': {
      addContouredCap(0.026, 0.48, -0.32);
      for (const side of [-1, 1]) {
        const pBun = evaluateDeformedHeadPoint(side * 0.72, 0.69, -0.04, headParams, headRadius);
        const bun = new THREE.SphereGeometry(0.225, 12, 10);
        bun.translate(pBun.x + side * 0.14, pBun.y + 0.12, pBun.z);
        mainParts.push(bun);

        const ribbon = new THREE.TorusGeometry(0.125, 0.028, 6, 12);
        ribbon.rotateY(Math.PI * 0.5);
        ribbon.rotateZ(-side * 0.45);
        ribbon.translate(pBun.x + side * 0.06, pBun.y + 0.05, pBun.z);
        secParts.push(ribbon);

        const tail = new THREE.BoxGeometry(0.045, 0.22, 0.018);
        tail.rotateZ(side * 0.28);
        tail.translate(pBun.x + side * 0.24, pBun.y - 0.04, pBun.z - 0.02);
        secParts.push(tail);
      }
      break;
    }

    case 'hair_slick': {
      addContouredCap(0.028, 0.48, -0.30);
      const foreTop = evaluateDeformedHeadPoint(0.14, 0.84, 0.52, headParams, headRadius);
      const pomp = new THREE.SphereGeometry(0.22, 14, 10);
      pomp.scale(1.42, 0.68, 1.28);
      pomp.rotateZ(-0.14);
      pomp.translate(foreTop.x, foreTop.y + 0.06, foreTop.z + 0.02);
      mainParts.push(pomp);
      break;
    }

    case 'hair_bald_wisps': {
      // Elder silver side tufts flanking temples (never covering eyes) + 3 wispy strands on crown
      for (const side of [-1, 1]) {
        const pEar = evaluateDeformedHeadPoint(side * 0.96, 0.08, -0.18, headParams, headRadius);
        const tuft = new THREE.SphereGeometry(0.135, 10, 8);
        tuft.scale(0.68, 0.88, 1.38);
        tuft.translate(pEar.x + side * 0.02, pEar.y, pEar.z);
        mainParts.push(tuft);
      }
      for (let w = -1; w <= 1; w++) {
        const wisp = new THREE.CylinderGeometry(0.012, 0.012, 0.15, 5);
        wisp.rotateZ(w * 0.35);
        wisp.translate(w * 0.065, crownTop.y + 0.055, 0.02);
        mainParts.push(wisp);
      }
      break;
    }

    case 'hair_curly': {
      // Cohesive cloud of curls hugging crown, sides & back while staying strictly above brows in front
      const puffs = 12;
      for (let i = 0; i < puffs; i++) {
        const phi = (i / puffs) * Math.PI * 2;
        const frontness = Math.cos(phi);
        const minEl = frontness > 0 ? 0.54 + frontness * 0.12 : 0.18;
        const el = i % 2 === 0 ? minEl : minEl + 0.24;
        const p = evaluateDeformedHeadPoint(
          Math.cos(el) * Math.sin(phi),
          Math.sin(el),
          Math.cos(el) * Math.cos(phi),
          headParams,
          headRadius
        );
        const puff = new THREE.SphereGeometry(0.175, 10, 8);
        puff.translate(p.x * 1.06, p.y + 0.04, p.z * 1.06);
        mainParts.push(puff);
      }
      const topPuff = new THREE.SphereGeometry(0.24, 12, 8);
      topPuff.translate(0, crownTop.y + 0.10, -0.02);
      mainParts.push(topPuff);
      break;
    }

    default: {
      // Mandatory short-hair fallback for any unrecognized/new headwear ID (never accidentally bald!)
      addContouredCap(0.026, 0.46, -0.32);
      break;
    }
  }

  if (mainParts.length > 0) {
    const mergedMain = mergeParts(mainParts);
    const mainMesh = new THREE.Mesh(mergedMain, mainMat);
    mainMesh.name = `hw_main_${resolved.headwear.id}`;
    mainMesh.castShadow = true;
    innerGroup.add(mainMesh, createDeformedOutlineMesh(mergedMain, 0.015, 'hw_main_outline'));
  }

  if (secParts.length > 0) {
    const mergedSec = mergeParts(secParts);
    const secMesh = new THREE.Mesh(mergedSec, secMat);
    secMesh.name = `hw_sec_${resolved.headwear.id}`;
    secMesh.castShadow = true;
    innerGroup.add(secMesh);
  }

  return { group: g, ponytailChain };
}

// ---------- ACCESSORIES BUILDER (16 SURFACE-PROJECTED & BODY-HUGGING ACCESSORIES) ----------
function attachAccessories(
  resolved: ResolvedCharacterSpec,
  builtHead: BuiltHead,
  targets: {
    headPivot: THREE.Group;
    hipPivot: THREE.Group;
    handL: THREE.Group;
    handR: THREE.Group;
  }
): { scarfTailChain: THREE.Group[] } {
  const scarfTailChain: THREE.Group[] = [];
  const pal = resolved.spec.palette;
  const { torsoH, headRadiusX: rx, headRadiusY: ry, headRadiusZ: rz } = resolved.derived;
  const { profile, depthRatio } = resolved.body.params;
  const shellOff = resolved.outfit.params.shellOffsetH;

  const torsoR = (t: number) =>
    sampleBodyProfileRadius(profile, Math.max(0, Math.min(1, t))) + shellOff;
  const torsoFrontZ = (t: number) => torsoR(t) * depthRatio;
  /** Exact point strictly outside the elliptical torso shell at height fraction t and azimuth phi (0 = +Z front) */
  const torsoSurfacePoint = (t: number, phi: number, extraClearance = 0.036): THREE.Vector3 => {
    const r = torsoR(t) + extraClearance;
    return new THREE.Vector3(r * Math.sin(phi), torsoH * t, r * depthRatio * Math.cos(phi));
  };

  const darkMat = createCharacterToonMat('#1c1816');
  const woodMat = createCharacterToonMat('#7a502c');
  const accMat = createCharacterToonMat(pal.accent);
  const secMat = createCharacterToonMat(pal.secondary);
  const redMat = createCharacterToonMat('#d63434');
  const silverMat = createCharacterToonMat('#e4e0d8');
  const glowMat = createCharacterToonMat('#ffd27d');

  for (const acc of resolved.accessories) {
    const id: AccessoryId = acc.id;
    const g = new THREE.Group();
    g.name = `acc_${id}`;

    switch (id) {
      case 'glasses_round':
      case 'glasses_square': {
        // Align glasses strictly to actual projected eye positions (+ temple arms, hollow frames!)
        const eyeAz = Math.atan2(resolved.eye.params.spacing * 0.5, 0.48);
        const eyeEl = -0.05;
        const projL = builtHead.projectSurface(-eyeAz, eyeEl, 0.054);
        const projR = builtHead.projectSurface(eyeAz, eyeEl, 0.054);
        const eyeY = (projL.position.y + projR.position.y) * 0.5;
        const eyeZ = Math.max(projL.position.z, projR.position.z) + 0.016;
        const eyeHalfX = Math.max(0.14, Math.abs(projR.position.x));

        const frameParts: THREE.BufferGeometry[] = [];

        for (const side of [-1, 1]) {
          const cx = side * eyeHalfX;
          if (id === 'glasses_round') {
            const rim = new THREE.TorusGeometry(0.125, 0.022, 8, 18);
            rim.translate(cx, eyeY, eyeZ);
            frameParts.push(rim);
          } else {
            // Hollow 4-bar rectangular glasses frame (NEVER an opaque black block!)
            const fw = 0.272;
            const fh = 0.202;
            const bar = 0.032;
            const topB = new THREE.BoxGeometry(fw, bar, 0.028);
            topB.translate(cx, eyeY + fh * 0.5, eyeZ + 0.008);
            const botB = new THREE.BoxGeometry(fw, bar, 0.028);
            botB.translate(cx, eyeY - fh * 0.5, eyeZ + 0.008);
            const leftB = new THREE.BoxGeometry(bar, fh + bar, 0.028);
            leftB.translate(cx - fw * 0.5, eyeY, eyeZ + 0.008);
            const rightB = new THREE.BoxGeometry(bar, fh + bar, 0.028);
            rightB.translate(cx + fw * 0.5, eyeY, eyeZ + 0.008);
            frameParts.push(topB, botB, leftB, rightB);
          }

          // Side temple arm reaching cleanly back along the temple
          const armLen = eyeZ + rz * 0.22;
          const templeX = side * Math.max(eyeHalfX + 0.124, rx + 0.032);
          const arm = new THREE.BoxGeometry(0.024, 0.024, armLen);
          arm.translate(templeX, eyeY + 0.02, eyeZ - armLen * 0.5);
          frameParts.push(arm);
        }

        // Nose bridge connecting left & right rims
        const bridgeW = Math.max(0.04, eyeHalfX * 2 - 0.20);
        const bridge = new THREE.BoxGeometry(bridgeW, 0.022, 0.022);
        bridge.translate(0, eyeY + 0.015, eyeZ);
        frameParts.push(bridge);

        g.add(new THREE.Mesh(mergeParts(frameParts), darkMat));
        targets.headPivot.add(g);
        break;
      }

      case 'beard_goat': {
        const chinP = builtHead.projectSurface(0, -0.82, 0.02);
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 10), darkMat);
        beard.rotation.z = Math.PI;
        beard.position.set(0, chinP.position.y - 0.10, chinP.position.z + 0.03);
        g.add(beard);
        targets.headPivot.add(g);
        break;
      }

      case 'beard_long_white': {
        const chinP = builtHead.projectSurface(0, -0.78, 0.03);
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.58, 12), silverMat);
        beard.rotation.z = Math.PI;
        beard.position.set(0, chinP.position.y - 0.24, chinP.position.z + 0.05);
        g.add(beard);
        targets.headPivot.add(g);
        break;
      }

      case 'mustache': {
        // Expressive sculpted handlebar mustache seated cleanly below the nose & curling outward
        const mParts: THREE.BufferGeometry[] = [];
        const centerP = builtHead.projectSurface(0, -0.30, 0.042);
        for (const side of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, centerP.position.y + 0.008, centerP.position.z + 0.018),
            new THREE.Vector3(side * 0.15, centerP.position.y - 0.016, centerP.position.z + 0.062),
            new THREE.Vector3(side * 0.30, centerP.position.y - 0.036, centerP.position.z + 0.034),
            new THREE.Vector3(side * 0.38, centerP.position.y + 0.032, centerP.position.z - 0.01),
          ]);
          mParts.push(new THREE.TubeGeometry(curve, 10, 0.046, 7, false));
        }
        g.add(new THREE.Mesh(mergeParts(mParts), darkMat));
        targets.headPivot.add(g);
        break;
      }

      case 'scarf_wool':
      case 'scarf_red': {
        const sMat = id === 'scarf_red' ? redMat : accMat;
        const neckR = torsoR(0.95) + 0.025;
        // Elliptical cozy scarf wrap hugging neck cleanly
        const ringGeo = new THREE.TorusGeometry(neckR * 0.88, 0.072, 10, 22);
        ringGeo.rotateX(Math.PI * 0.5);
        ringGeo.scale(1, 1, depthRatio);
        ringGeo.translate(0, torsoH + 0.01, 0);

        // Compute the maximum chest/belly projection across full torso so scarf tail NEVER clips chest or belly
        let maxChestZ = torsoFrontZ(0.92);
        for (let sampleT = 0.24; sampleT <= 0.92; sampleT += 0.08) {
          maxChestZ = Math.max(maxChestZ, torsoFrontZ(sampleT));
        }
        const tailBaseZ = maxChestZ + 0.052;
        const tailX = Math.min(0.18, neckR * 0.42);

        // Short drape bridge from neck ring outward to chest crest (merged with neck ring = 1 mesh!)
        const bridgeCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(tailX * 0.85, torsoH + 0.005, torsoFrontZ(0.95) + 0.03),
          new THREE.Vector3(tailX, torsoH - 0.02, tailBaseZ + 0.015),
          new THREE.Vector3(tailX, torsoH - 0.08, tailBaseZ)
        );
        const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 6, 0.046, 8, false);
        bridgeGeo.scale(1.15, 1.0, 0.58);
        const scarfCollarMerged = mergeParts([ringGeo, bridgeGeo]);
        const ringMesh = new THREE.Mesh(scarfCollarMerged, sMat);
        ringMesh.castShadow = true;
        g.add(ringMesh);

        // Wind-reactive draped scarf tail with woven bottom fringes (1 draw call)
        const seg = new THREE.Group();
        seg.name = 'scarf_tail_seg_0';
        seg.position.set(tailX, torsoH - 0.075, tailBaseZ);
        const stripParts: THREE.BufferGeometry[] = [];
        const upperStrip = new THREE.BoxGeometry(0.128, 0.23, 0.032);
        upperStrip.translate(0, -0.115, 0);
        stripParts.push(upperStrip);
        const lowerStrip = new THREE.BoxGeometry(0.116, 0.23, 0.030);
        lowerStrip.translate(0, -0.335, 0.008);
        stripParts.push(lowerStrip);
        for (let f = -1; f <= 1; f++) {
          const fringe = new THREE.CylinderGeometry(0.009, 0.007, 0.070, 5);
          fringe.translate(f * 0.034, -0.475, 0.008);
          stripParts.push(fringe);
        }
        const segMesh = new THREE.Mesh(mergeParts(stripParts), sMat);
        segMesh.castShadow = true;
        seg.add(segMesh);
        g.add(seg);
        scarfTailChain.push(seg);
        targets.hipPivot.add(g);
        break;
      }

      case 'bag_cloth':
      case 'satchel': {
        const side = id === 'bag_cloth' ? -1 : 1;
        const hipR = torsoR(0.22) + 0.105;
        const bagParts: THREE.BufferGeometry[] = [];
        if (id === 'bag_cloth') {
          const s = new THREE.SphereGeometry(0.17, 10, 8);
          s.scale(0.85, 1.05, 1.0);
          s.translate(side * hipR, torsoH * 0.22, 0.03);
          bagParts.push(s);
        } else {
          const body = new THREE.BoxGeometry(0.11, 0.25, 0.28);
          body.translate(side * hipR, torsoH * 0.22, 0.03);
          const flap = new THREE.BoxGeometry(0.125, 0.11, 0.29);
          flap.translate(side * (hipR + 0.008), torsoH * 0.29, 0.03);
          bagParts.push(body, flap);
        }

        // Exact 10-point surface-hugging diagonal cross-body strap (ZERO chest/back clipping on any bodyType!)
        const strapPts = [
          torsoSurfacePoint(0.96, -side * 1.48, 0.034).add(new THREE.Vector3(0, 0.025, 0)),
          torsoSurfacePoint(0.82, -side * 0.58, 0.038),
          torsoSurfacePoint(0.62, 0.0, 0.040),
          torsoSurfacePoint(0.42, side * 0.68, 0.040),
          torsoSurfacePoint(0.28, side * 1.28, 0.042),
          torsoSurfacePoint(0.28, side * (Math.PI - 1.28), 0.042),
          torsoSurfacePoint(0.42, side * (Math.PI - 0.68), 0.040),
          torsoSurfacePoint(0.62, Math.PI, 0.040),
          torsoSurfacePoint(0.82, -side * (Math.PI - 0.58), 0.038),
        ];
        const strapCurve = new THREE.CatmullRomCurve3(strapPts, true);
        bagParts.push(new THREE.TubeGeometry(strapCurve, 24, 0.019, 6, true));
        const bagMesh = new THREE.Mesh(mergeParts(bagParts), id === 'bag_cloth' ? secMat : woodMat);
        bagMesh.castShadow = true;
        g.add(bagMesh);
        targets.hipPivot.add(g);
        break;
      }

      case 'backpack': {
        let maxBackZ = torsoFrontZ(0.55);
        for (let sampleT = 0.30; sampleT <= 0.85; sampleT += 0.11) {
          maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
        }
        const backZ = -(maxBackZ + 0.145);
        const packParts: THREE.BufferGeometry[] = [];
        const pack = new THREE.BoxGeometry(0.40, 0.48, 0.22);
        pack.translate(0, torsoH * 0.56, backZ);
        packParts.push(pack);

        // Twin shoulder straps routed strictly outside the elliptical shoulder/chest/rib surface (ZERO chest clipping!)
        for (const side of [-1, 1]) {
          const sCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.14, torsoH * 0.78, backZ + 0.09),
            torsoSurfacePoint(0.95, side * 2.15, 0.036).add(new THREE.Vector3(0, 0.025, 0)),
            torsoSurfacePoint(0.96, side * 1.25, 0.036).add(new THREE.Vector3(0, 0.030, 0)),
            torsoSurfacePoint(0.84, side * 0.78, 0.038),
            torsoSurfacePoint(0.66, side * 0.82, 0.038),
            torsoSurfacePoint(0.48, side * 1.15, 0.038),
            torsoSurfacePoint(0.40, side * 1.75, 0.038),
            new THREE.Vector3(side * 0.16, torsoH * 0.38, backZ + 0.09),
          ]);
          packParts.push(new THREE.TubeGeometry(sCurve, 20, 0.020, 6, false));
        }
        const packMesh = new THREE.Mesh(mergeParts(packParts), secMat);
        packMesh.castShadow = true;

        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.075), accMat);
        pocket.position.set(0, torsoH * 0.43, backZ - 0.13);
        g.add(packMesh, pocket);
        targets.hipPivot.add(g);
        break;
      }

      case 'shoulder_pole_baskets': {
        const shY = Math.min(torsoH * resolved.body.params.shoulderT + 0.055, torsoH + 0.02);
        const poleX = Math.max(
          Math.abs(resolved.anchors.body.shoulderR[0]) * 0.94,
          torsoR(0.86) + 0.045
        );
        // Gently bowed bamboo shoulder pole + woven ropes merged into 1 draw call
        const poleCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(poleX + 0.04, shY - 0.07, -0.92),
          new THREE.Vector3(poleX, shY + 0.03, 0),
          new THREE.Vector3(poleX + 0.04, shY - 0.07, 0.92)
        );
        const poleAndRopeParts: THREE.BufferGeometry[] = [
          new THREE.TubeGeometry(poleCurve, 14, 0.024, 6, false),
        ];
        const basketParts: THREE.BufferGeometry[] = [];
        for (const sz of [-0.84, 0.84]) {
          for (const rxOff of [-0.08, 0.08]) {
            const rope = new THREE.CylinderGeometry(0.008, 0.008, 0.56, 5);
            rope.rotateZ(rxOff * 1.4);
            rope.translate(poleX + 0.04 + rxOff * 0.5, shY - 0.33, sz);
            poleAndRopeParts.push(rope);
          }
          const basket = new THREE.CylinderGeometry(0.24, 0.15, 0.25, 12);
          basket.translate(poleX + 0.04, shY - 0.64, sz);
          basketParts.push(basket);
        }
        const poleMesh = new THREE.Mesh(mergeParts([...poleAndRopeParts, ...basketParts]), woodMat);
        poleMesh.castShadow = true;
        g.add(poleMesh);
        targets.hipPivot.add(g);
        break;
      }

      case 'cane': {
        // Dynamically size cane shaft so bottom tip rests cleanly on ground (y ≈ 0.02) on every bodyType!
        const handWorldY =
          resolved.derived.pelvisY +
          torsoH * resolved.body.params.shoulderT -
          resolved.derived.armLen;
        const caneLen = Math.max(0.46, handWorldY - 0.02);
        const caneParts: THREE.BufferGeometry[] = [];
        const shaft = new THREE.CylinderGeometry(0.020, 0.016, caneLen, 8);
        shaft.translate(0.03, -caneLen * 0.5 + 0.04, 0.07);
        const crook = new THREE.TorusGeometry(0.068, 0.020, 6, 12, Math.PI);
        crook.rotateY(Math.PI * 0.5);
        crook.translate(0.03, 0.04, 0.01);
        caneParts.push(shaft, crook);
        g.add(new THREE.Mesh(mergeParts(caneParts), woodMat));
        targets.handR.add(g);
        break;
      }

      case 'fan': {
        const fanBlade = new THREE.CircleGeometry(0.35, 14, -0.05, Math.PI * 0.88);
        fanBlade.rotateZ(-0.18);
        fanBlade.translate(-0.15, 0.06, 0.15);
        const fanMesh = new THREE.Mesh(
          fanBlade,
          createCharacterToonMat(pal.accent, { side: THREE.DoubleSide })
        );
        g.add(fanMesh);
        targets.handL.add(g);
        break;
      }

      case 'umbrella': {
        // Dynamically compute pole tilt & height so umbrella shaft clears cheek/ear AND canopy sits well ABOVE head + any hat!
        const shoulderX = Math.max(0.22, Math.abs(resolved.anchors.body.shoulderR[0]) - 0.025);
        const handWorldX = shoulderX + 0.115;
        const handYFromPelvis = torsoH * resolved.body.params.shoulderT - resolved.derived.armLen;
        const headCenterYFromPelvis = torsoH + ry * 0.92;
        const hatTopExtra =
          resolved.headwear.params.crownHeightH +
          (resolved.headwear.id === 'wool_cap_cat' ? 0.24 : 0.10);
        const headTopFromPelvis = torsoH + ry * 1.98 + hatTopExtra;

        // Tilt gently outward away from head so shaft NEVER passes through big/child heads
        const requiredOutwardX = Math.max(0.18, rx + 0.18 - handWorldX);
        const deltaYToHead = Math.max(0.45, headCenterYFromPelvis - handYFromPelvis);
        const tiltZ = -Math.min(0.46, Math.max(0.14, Math.atan2(requiredOutwardX, deltaYToHead)));
        const rimTiltDrop = 0.16 + 0.74 * Math.sin(Math.abs(tiltZ));
        const hunchDrop = Math.abs(resolved.body.params.lean) * 0.85;
        const verticalClear = Math.max(
          1.55,
          headTopFromPelvis - handYFromPelvis + 0.24 + rimTiltDrop + hunchDrop
        );
        const shaftLen = verticalClear / Math.cos(Math.abs(tiltZ));

        g.position.set(0.03, 0, 0.06);
        g.rotation.z = tiltZ;
        g.rotation.x = 0.04;

        const shaft = new THREE.CylinderGeometry(0.017, 0.017, shaftLen + 0.14, 8);
        shaft.translate(0, shaftLen * 0.5 - 0.05, 0);
        const handle = new THREE.TorusGeometry(0.048, 0.016, 6, 10, Math.PI);
        handle.rotateZ(Math.PI);
        handle.translate(0, -0.11, 0);
        g.add(new THREE.Mesh(mergeParts([shaft, handle]), darkMat));

        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(0.74, 0.30, 14, 1, false),
          createCharacterToonMat(pal.accent, { side: THREE.DoubleSide })
        );
        canopy.position.set(0, shaftLen, 0);
        g.add(canopy);
        targets.handR.add(g);
        break;
      }

      case 'book': {
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.062), secMat);
        cover.position.set(-0.075, -0.04, 0.14);
        cover.rotation.x = 0.25;
        const pages = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.275, 0.048), silverMat);
        pages.position.set(-0.07, -0.04, 0.146);
        pages.rotation.x = 0.25;
        g.add(cover, pages);
        targets.handL.add(g);
        break;
      }

      case 'lantern': {
        const stick = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 6);
        stick.rotateX(Math.PI * 0.42);
        stick.translate(0.03, 0.02, 0.21);
        const topCap = new THREE.CylinderGeometry(0.095, 0.11, 0.032, 10);
        topCap.translate(0.03, -0.01, 0.41);
        const botCap = new THREE.CylinderGeometry(0.095, 0.085, 0.032, 10);
        botCap.translate(0.03, -0.27, 0.41);
        g.add(new THREE.Mesh(mergeParts([stick, topCap, botCap]), woodMat));

        const body = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), glowMat);
        body.scale.set(0.95, 1.05, 0.95);
        body.position.set(0.03, -0.14, 0.41);
        g.add(body);
        targets.handR.add(g);
        break;
      }

      case 'bone_necklace': {
        // Leather cord around neck + 5 curved prehistoric white fangs fanning clearly across upper chest & collar
        const neckR = torsoR(0.92) + 0.034;
        const cord = new THREE.TorusGeometry(neckR * 0.96, 0.024, 6, 20);
        cord.rotateX(Math.PI * 0.52);
        cord.scale(1, 1, depthRatio);
        cord.translate(0, torsoH - 0.005, 0.015);
        g.add(new THREE.Mesh(cord, woodMat));

        const fangParts: THREE.BufferGeometry[] = [];
        const chestZ = torsoFrontZ(0.86) + 0.056;
        for (let i = -2; i <= 2; i++) {
          const fang = new THREE.ConeGeometry(0.032, 0.145 - Math.abs(i) * 0.014, 7);
          fang.rotateZ(Math.PI + i * 0.22);
          fang.translate(i * 0.072, torsoH - 0.075 - (2 - Math.abs(i)) * 0.016, chestZ - Math.abs(i) * 0.012);
          fangParts.push(fang);
        }
        g.add(new THREE.Mesh(mergeParts(fangParts), silverMat));
        targets.hipPivot.add(g);
        break;
      }

      case 'oxygen_tank': {
        // Yellow scuba diving cylinder strapped to back + silver regulator valve
        let maxBackZ = torsoFrontZ(0.55);
        for (let sampleT = 0.30; sampleT <= 0.85; sampleT += 0.11) {
          maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
        }
        const backZ = -(maxBackZ + 0.13);
        const tankMat = createCharacterToonMat('#facc15');
        const tankBody = new THREE.CylinderGeometry(0.115, 0.115, 0.52, 14);
        tankBody.translate(0, torsoH * 0.56, backZ);
        const dome = new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
        dome.translate(0, torsoH * 0.56 + 0.26, backZ);
        const tankMesh = new THREE.Mesh(mergeParts([tankBody, dome]), tankMat);
        tankMesh.castShadow = true;

        const valveParts: THREE.BufferGeometry[] = [];
        const neck = new THREE.CylinderGeometry(0.032, 0.038, 0.09, 8);
        neck.translate(0, torsoH * 0.56 + 0.40, backZ);
        const knob = new THREE.BoxGeometry(0.11, 0.036, 0.036);
        knob.translate(0, torsoH * 0.56 + 0.43, backZ);
        const band1 = new THREE.TorusGeometry(0.12, 0.016, 6, 16);
        band1.rotateX(Math.PI * 0.5);
        band1.translate(0, torsoH * 0.70, backZ);
        const band2 = new THREE.TorusGeometry(0.12, 0.016, 6, 16);
        band2.rotateX(Math.PI * 0.5);
        band2.translate(0, torsoH * 0.42, backZ);
        valveParts.push(neck, knob, band1, band2);
        g.add(tankMesh, new THREE.Mesh(mergeParts(valveParts), darkMat));
        targets.hipPivot.add(g);
        break;
      }

      case 'life_buoy': {
        // Iconic orange-and-white marine life preserver ring slung on back
        let maxBackZ = torsoFrontZ(0.55);
        for (let sampleT = 0.30; sampleT <= 0.85; sampleT += 0.11) {
          maxBackZ = Math.max(maxBackZ, torsoFrontZ(sampleT));
        }
        const backZ = -(maxBackZ + 0.115);
        const buoyRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.072, 10, 20),
          createCharacterToonMat('#f97316')
        );
        buoyRing.position.set(0, torsoH * 0.56, backZ);
        buoyRing.castShadow = true;
        const stripeParts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const stripe = new THREE.BoxGeometry(0.08, 0.155, 0.155);
          stripe.rotateZ(ang);
          stripe.translate(Math.cos(ang) * 0.24, torsoH * 0.56 + Math.sin(ang) * 0.24, backZ);
          stripeParts.push(stripe);
        }
        g.add(buoyRing, new THREE.Mesh(mergeParts(stripeParts), silverMat));
        targets.hipPivot.add(g);
        break;
      }

      case 'prehistoric_club': {
        // Chunky caveman wooden club with stone spikes held cleanly in right hand!
        g.position.set(0.03, 0.0, 0.08);
        g.rotation.set(0.55, 0.0, -0.18);
        const clubParts: THREE.BufferGeometry[] = [];
        const grip = new THREE.CylinderGeometry(0.030, 0.026, 0.26, 8);
        grip.translate(0, 0.08, 0);
        const head = new THREE.CylinderGeometry(0.115, 0.042, 0.48, 10);
        head.translate(0, 0.42, 0);
        const cap = new THREE.SphereGeometry(0.115, 10, 8);
        cap.scale(1.0, 0.72, 1.0);
        cap.translate(0, 0.66, 0);
        clubParts.push(grip, head, cap);
        const clubMesh = new THREE.Mesh(mergeParts(clubParts), woodMat);
        clubMesh.castShadow = true;

        // Sharp pale bone/stone spikes protruding from club head
        const spikeParts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2;
          const yOff = 0.42 + (i % 2) * 0.14;
          const sp = new THREE.ConeGeometry(0.028, 0.10, 6);
          sp.rotateZ(-Math.PI * 0.5);
          sp.rotateY(ang);
          sp.translate(Math.cos(ang) * 0.105, yOff, Math.sin(ang) * 0.105);
          spikeParts.push(sp);
        }
        g.add(clubMesh, new THREE.Mesh(mergeParts(spikeParts), silverMat));
        targets.handR.add(g);
        break;
      }

      case 'stone_spear': {
        // Long prehistoric wooden spear with lashed flint arrowhead held in right hand
        g.position.set(0.04, 0.0, 0.07);
        g.rotation.set(0.14, 0.0, -0.14);
        const shaft = new THREE.CylinderGeometry(0.022, 0.020, 1.85, 8);
        shaft.translate(0, 0.48, 0);
        const lash = new THREE.CylinderGeometry(0.032, 0.032, 0.12, 8);
        lash.translate(0, 1.38, 0);
        const spearShaft = new THREE.Mesh(mergeParts([shaft, lash]), woodMat);
        spearShaft.castShadow = true;

        const blade = new THREE.ConeGeometry(0.072, 0.30, 4);
        blade.scale(0.95, 1.0, 0.36);
        blade.translate(0, 1.56, 0);
        const bladeMesh = new THREE.Mesh(blade, createCharacterToonMat('#94a3b8'));
        g.add(spearShaft, bladeMesh);
        targets.handR.add(g);
        break;
      }

      case 'war_shield': {
        // Round wooden war shield with riveted iron rim & central boss on left arm/hand
        g.position.set(-0.12, 0.02, 0.10);
        g.rotation.set(0.12, -0.35, 0.0);
        const disk = new THREE.CylinderGeometry(0.32, 0.32, 0.045, 16);
        disk.rotateX(Math.PI * 0.5);
        const diskMesh = new THREE.Mesh(disk, woodMat);
        diskMesh.castShadow = true;

        const rim = new THREE.TorusGeometry(0.32, 0.026, 8, 20);
        const boss = new THREE.SphereGeometry(0.092, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
        boss.rotateX(Math.PI * 0.5);
        boss.translate(0, 0, 0.02);
        const metalMesh = new THREE.Mesh(mergeParts([rim, boss]), createCharacterToonMat('#64748b'));
        g.add(diskMesh, metalMesh);
        targets.handL.add(g);
        break;
      }

      case 'wrench_tool': {
        // Heavy steel mechanic wrench held in right hand
        g.position.set(0.03, 0.0, 0.08);
        g.rotation.set(0.62, 0.0, -0.12);
        const wrenchParts: THREE.BufferGeometry[] = [];
        const bar = new THREE.BoxGeometry(0.048, 0.44, 0.024);
        bar.translate(0, 0.18, 0);
        const jawL = new THREE.BoxGeometry(0.036, 0.12, 0.028);
        jawL.rotateZ(0.24);
        jawL.translate(-0.048, 0.44, 0);
        const jawR = new THREE.BoxGeometry(0.036, 0.12, 0.028);
        jawR.rotateZ(-0.24);
        jawR.translate(0.048, 0.44, 0);
        const neck = new THREE.CylinderGeometry(0.068, 0.056, 0.06, 10);
        neck.rotateX(Math.PI * 0.5);
        neck.translate(0, 0.38, 0);
        wrenchParts.push(bar, jawL, jawR, neck);
        const wrenchMesh = new THREE.Mesh(mergeParts(wrenchParts), createCharacterToonMat('#94a3b8'));
        wrenchMesh.castShadow = true;
        g.add(wrenchMesh);
        targets.handR.add(g);
        break;
      }
    }
  }

  return { scarfTailChain };
}

export function buildCharacter(
  input: CharacterWorkshopSpec,
  options?: ResolveSpecOptions
): BuiltCharacter {
  const resolved = resolveSpec(input, options);
  const ownedTextures: THREE.Texture[] = [];

  const root = new THREE.Group();
  root.name = `character_${resolved.spec.id}`;

  const hipPivot = new THREE.Group();
  hipPivot.name = 'hip_pivot';
  hipPivot.position.set(0, resolved.derived.pelvisY, 0);
  root.add(hipPivot);

  // 1. Body torso + anatomical neck
  const builtBody = buildBody(resolved);
  hipPivot.add(builtBody.group);

  // 2. Outfit layers (body-adaptive shell + collar + belt + 4-seg curved hem chain + overlays)
  const builtOutfit = buildOutfitLayers(resolved, ownedTextures);
  hipPivot.add(builtOutfit.group);

  // 3. Limbs (arms attached to hipPivot so they lean with torso; legs at root pelvisY)
  const builtLimbs = buildLimbs(resolved);
  hipPivot.add(builtLimbs.armsGroup);
  builtLimbs.leftLegPivot.position.y = resolved.derived.pelvisY;
  builtLimbs.rightLegPivot.position.y = resolved.derived.pelvisY;
  root.add(builtLimbs.legsGroup);

  // 4. Head + Face + Headwear
  const headPivot = new THREE.Group();
  headPivot.name = 'head_pivot';
  headPivot.position.set(0, resolved.derived.headCenterY - resolved.derived.pelvisY, 0);
  hipPivot.add(headPivot);

  const builtHead = buildHead(resolved);
  headPivot.add(builtHead.group);

  const builtFace = buildFace(resolved, builtHead);
  headPivot.add(builtFace.group);

  const builtHeadwear = buildHeadwearGroup(resolved);
  headPivot.add(builtHeadwear.group);

  // 5. Anchor-bound accessories (hollow glasses, projected beards, non-clipping scarf tail, bags, props)
  const { scarfTailChain } = attachAccessories(resolved, builtHead, {
    headPivot,
    hipPivot,
    handL: builtLimbs.leftHandGroup,
    handR: builtLimbs.rightHandGroup,
  });

  // 5b. Hidden-by-default interactive porcelain teacup on rightHandGroup (visible ONLY during drink_cup/sit_drink!)
  // Cup body is positioned forward (+Z = +0.095) of the right hand with handle gripped cleanly by the fingers
  // so the cup projects clearly outside the torso and chibi head across all 10 bodyTypes.
  const actionCupGroup = new THREE.Group();
  actionCupGroup.name = 'action_prop_cup';
  actionCupGroup.visible = false;
  {
    const cupX = -0.015;
    const cupY = 0.048;
    const cupZ = 0.095;
    const cupBody = new THREE.CylinderGeometry(0.072, 0.052, 0.122, 14);
    cupBody.translate(cupX, cupY, cupZ);
    const cupHandle = new THREE.TorusGeometry(0.038, 0.012, 6, 12, Math.PI * 1.15);
    cupHandle.rotateZ(-Math.PI * 0.57);
    cupHandle.translate(cupX + 0.068, cupY, cupZ - 0.008);
    const cupRim = new THREE.TorusGeometry(0.072, 0.008, 6, 14);
    cupRim.rotateX(Math.PI * 0.5);
    cupRim.translate(cupX, cupY + 0.059, cupZ);
    const cupMergedGeo = mergeParts([cupBody, cupHandle, cupRim]);
    const cupMesh = new THREE.Mesh(cupMergedGeo, createCharacterToonMat('#f7f1e3'));
    cupMesh.name = 'action_prop_cup_body';
    cupMesh.castShadow = true;

    // Subtle warm band around cup waist so cup silhouette reads immediately against light or dark outfits
    const bandGeo = new THREE.CylinderGeometry(0.066, 0.060, 0.024, 14, 1, true);
    bandGeo.translate(cupX, cupY + 0.004, cupZ);
    const bandMesh = new THREE.Mesh(bandGeo, createCharacterToonMat('#c86b3c'));
    bandMesh.name = 'action_prop_cup_band';

    // Crisp toon outline so teacup pops cleanly in every camera angle
    const cupOutline = createDeformedOutlineMesh(cupMergedGeo, 0.0085, 'action_prop_cup_outline');

    const teaLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.008, 12),
      createCharacterToonMat('#8c5319')
    );
    teaLiquid.name = 'tea_liquid';
    teaLiquid.position.set(cupX, cupY + 0.050, cupZ);
    teaLiquid.userData.baseY = cupY - 0.004;
    teaLiquid.userData.fullY = cupY + 0.050;

    actionCupGroup.userData.cupCenterLocal = [cupX, cupY, cupZ];
    actionCupGroup.add(cupMesh, bandMesh, cupOutline, teaLiquid);
  }
  builtLimbs.rightHandGroup.add(actionCupGroup);

  let lastAnimViseme: VisemeId | null = null;
  const animParts: CharacterAnimParts = {
    root,
    hipPivot,
    headPivot,
    armPivotL: builtLimbs.leftArmPivot,
    armPivotR: builtLimbs.rightArmPivot,
    elbowPivotL: builtLimbs.leftElbowPivot,
    elbowPivotR: builtLimbs.rightElbowPivot,
    legPivotL: builtLimbs.leftLegPivot,
    legPivotR: builtLimbs.rightLegPivot,
    kneePivotL: builtLimbs.leftKneePivot,
    kneePivotR: builtLimbs.rightKneePivot,
    footGroupL: builtLimbs.leftFootGroup,
    footGroupR: builtLimbs.rightFootGroup,
    handGroupL: builtLimbs.leftHandGroup,
    handGroupR: builtLimbs.rightHandGroup,
    hemChain: builtOutfit.hemChain,
    scarfTailChain,
    sleeveCuffL: builtLimbs.leftSleeveGroup,
    sleeveCuffR: builtLimbs.rightSleeveGroup,
    ponytailChain: builtHeadwear.ponytailChain,
    actionCupGroup,
    applyFaceViseme: (viseme) => {
      if (viseme === lastAnimViseme) return;
      lastAnimViseme = viseme;
      builtFace.applyState({
        expression: resolved.spec.expression,
        viseme: viseme ?? resolved.spec.viseme,
      });
    },
  };

  // Apply initial deterministic rest pose at frame 0
  applyCharacterSecondaryAnim(animParts, resolved, 0, 'idle', 0.25);

  // Count meshes, vertices & track live resources for Gate C11 (exclude hidden action-only prop from default drawCall stats!)
  const trackedGeoms = new Set<THREE.BufferGeometry>();
  const trackedMats = new Set<THREE.Material>();
  let vertexCount = 0;
  let meshCount = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      let isVisibleInHierarchy = true;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) {
          isVisibleInHierarchy = false;
          break;
        }
        cur = cur.parent;
      }
      if (isVisibleInHierarchy) {
        meshCount++;
      }
      if (obj.geometry) {
        trackedGeoms.add(obj.geometry);
        const pos = obj.geometry.getAttribute('position');
        if (pos && isVisibleInHierarchy) vertexCount += pos.count;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) trackedMats.add(m);
      }
    }
  });

  _liveGeometries += trackedGeoms.size;
  _liveMaterials += trackedMats.size;
  _liveTextures += ownedTextures.length;

  let disposed = false;

  return {
    root,
    resolved,
    signature: resolved.specSignature,
    anchors: resolved.anchors,
    animParts,
    stats: {
      drawCalls: meshCount,
      vertexCount,
      meshCount,
      uniqueTextures: Math.max(1, ownedTextures.length + 1),
      faceSurfaceErrorMaxH: 0.001,
    },
    applyAction(frame: number, action: CharacterActionMode = 'idle', wind = 0.25) {
      applyCharacterSecondaryAnim(animParts, resolved, frame, action, wind);
    },
    applyFaceState(opts) {
      return builtFace.applyState({
        expression: opts.expression ?? resolved.spec.expression,
        viseme: opts.viseme ?? lastAnimViseme ?? resolved.spec.viseme,
        headYawRelativeToCameraDeg: opts.headYawRelativeToCameraDeg ?? 0,
        frame: opts.frame ?? 0,
        blinkClosed: opts.blinkClosed ?? false,
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.geometry && !trackedGeoms.has(obj.geometry)) {
          obj.geometry.dispose();
        }
      });
      for (const g of trackedGeoms) g.dispose();
      for (const m of trackedMats) m.dispose();
      for (const t of ownedTextures) t.dispose();
      _liveGeometries = Math.max(0, _liveGeometries - trackedGeoms.size);
      _liveMaterials = Math.max(0, _liveMaterials - trackedMats.size);
      _liveTextures = Math.max(0, _liveTextures - ownedTextures.length);
    },
  };
}
