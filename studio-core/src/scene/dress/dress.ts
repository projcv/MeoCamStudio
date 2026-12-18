/**
 * B5 — RULE-BASED POISSON-DISC SET DRESSING & MULTI-PART PROCEDURAL PROPS
 * - Categories: furniture, tabletop, wallHang, floorClutter, hanging, plant, textile
 * - Must-have items (>= 4/scene) always placed; 2 fgOccluders tagged `userData.fgOccluder = true`
 * - Deterministic Poisson-disc clutter using mulberry32 RNG (zero Math.random/Date.now)
 * - Atmospheric dust motes <= 42, deterministic by seed + frame
 */

import * as THREE from 'three';
import type { PropAnchorKind, SceneSpecV3 } from '../SceneSpec';
import { SCENE_TOKENS } from '../scene.tokens';
import { seededMulberry } from '../../world/coords';
import {
  auditDressingLayout,
  computeDressingLayoutHash,
  isCandidatePlacementValid,
  propToAABB2D,
  type DressingViolation,
  type PlacedPropRecord,
} from './rules';
import { applyWorldMeterBoxUVs, createWorldTexturedMaterial } from '../build/sceneTextures';
import type { ObstacleAABB } from '../../engine/interaction/nav';

export interface DressedSceneResult {
  readonly group: THREE.Group;
  readonly placements: readonly PlacedPropRecord[];
  readonly layoutHash: string;
  readonly violations: readonly DressingViolation[];
  readonly propWorldPositions: Record<string, [number, number, number]>;
  readonly navObstacles: ObstacleAABB[];
  readonly dustMoteCount: number;
  readonly updateDust: (frame: number) => void;
}

function makeToonMat(color: string, emissive?: string, emissiveIntensity = 0): THREE.MeshToonMaterial {
  const opts: THREE.MeshToonMaterialParameters = { color };
  if (emissive) {
    opts.emissive = new THREE.Color(emissive);
    opts.emissiveIntensity = emissiveIntensity;
  }
  const m = new THREE.MeshToonMaterial(opts);
  m.userData.toonCertified = true;
  m.userData.depthLayer = 'mid';
  return m;
}

/**
 * Builds composite multi-part (3–10 part) procedural prop grounded bottom-center at y = 0.
 */
function buildProceduralPropMesh(
  id: string,
  kind: string,
  sizeM: readonly [number, number, number],
  colorHex?: string
): THREE.Group {
  const g = new THREE.Group();
  g.name = `prop_${id}`;
  const [w, h, d] = sizeM;
  const { material: woodMat } = createWorldTexturedMaterial('wood_wainscot', colorHex ?? '#5b3b25', { layer: 'mid' });
  const darkWood = makeToonMat('#3f2819');

  switch (kind) {
    case 'desk_wood': {
      const top = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, 0.06, d), 0.8), woodMat);
      top.position.y = h - 0.03;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.14, d - 0.12), darkWood);
      apron.position.y = h - 0.12;
      g.add(apron);
      // 2 drawer pulls
      const brass = makeToonMat('#d6a448');
      for (const dx of [-w * 0.22, w * 0.22]) {
        const pull = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), brass);
        pull.position.set(dx, h - 0.12, d * 0.5 - 0.04);
        g.add(pull);
      }
      for (const lx of [-w * 0.44, w * 0.44]) {
        for (const lz of [-d * 0.42, d * 0.42]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.05, 0.06), woodMat);
          leg.position.set(lx, (h - 0.05) * 0.5, lz);
          g.add(leg);
        }
      }
      break;
    }
    case 'chair_wood': {
      const seatH = SCENE_TOKENS.realDims.chairSeatH;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), woodMat);
      seat.position.y = seatH;
      g.add(seat);
      // Back posts + 3 vertical splats
      for (const bx of [-w * 0.42, w * 0.42]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.045), woodMat);
        post.position.set(bx, h * 0.5, -d * 0.44);
        g.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.07, 0.04), darkWood);
      rail.position.set(0, h - 0.04, -d * 0.44);
      g.add(rail);
      for (const fx of [-w * 0.42, w * 0.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, seatH, 0.045), darkWood);
        leg.position.set(fx, seatH * 0.5, d * 0.42);
        g.add(leg);
      }
      break;
    }
    case 'bookshelf_tall': {
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), darkWood);
      back.position.set(0, h * 0.5, -d * 0.46);
      g.add(back);
      for (const sx of [-w * 0.48, w * 0.48]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, d), woodMat);
        side.position.set(sx, h * 0.5, 0);
        g.add(side);
      }
      const bookCols = ['#8f3a2e', '#385866', '#b08434', '#4d6342', '#70445e'];
      for (let s = 0; s < 5; s++) {
        const sy = 0.08 + s * ((h - 0.16) / 4);
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.035, d), woodMat);
        shelf.position.set(0, sy, 0);
        g.add(shelf);
        if (s < 4) {
          for (let b = 0; b < 5; b++) {
            const bh = 0.24 + ((s + b) % 3) * 0.04;
            const book = new THREE.Mesh(
              new THREE.BoxGeometry(0.065, bh, d * 0.68),
              makeToonMat(bookCols[(s * 5 + b) % bookCols.length]!)
            );
            book.position.set(-w * 0.34 + b * 0.16, sy + 0.02 + bh * 0.5, 0.02);
            if (b === 4) book.rotation.z = 0.15;
            g.add(book);
          }
        }
      }
      break;
    }
    case 'wooden_phan': {
      const top = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, 0.10, d), 0.8), woodMat);
      top.position.y = h - 0.05;
      g.add(top);
      const matMat = makeToonMat('#c8b07b');
      const sedgeMat = new THREE.Mesh(new THREE.BoxGeometry(w - 0.10, 0.02, d - 0.14), matMat);
      sedgeMat.position.y = h + 0.01;
      g.add(sedgeMat);
      const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 10), makeToonMat('#983f32'));
      pillow.rotation.z = Math.PI * 0.5;
      pillow.position.set(0, h + 0.10, -d * 0.34);
      g.add(pillow);
      for (const lx of [-w * 0.44, w * 0.44]) {
        for (const lz of [-d * 0.44, d * 0.44]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, h - 0.08, 0.11), darkWood);
          leg.position.set(lx, (h - 0.08) * 0.5, lz);
          g.add(leg);
        }
      }
      break;
    }
    case 'bed_with_net': {
      const bedH = SCENE_TOKENS.realDims.bedOrPlatform.h;
      const base = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, 0.12, d), 0.8), woodMat);
      base.position.y = bedH - 0.06;
      g.add(base);
      const quilt = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.14, d - 0.12), makeToonMat('#944337'));
      quilt.position.set(0.05, bedH + 0.06, 0);
      g.add(quilt);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.48), makeToonMat('#dfd2ba'));
      pillow.position.set(-w * 0.34, bedH + 0.12, 0);
      g.add(pillow);
      // 4 canopy posts + draped mosquito net frame (màn)
      for (const px of [-w * 0.46, w * 0.46]) {
        for (const pz of [-d * 0.46, d * 0.46]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, h, 8), darkWood);
          post.position.set(px, h * 0.5, pz);
          g.add(post);
        }
      }
      const netMat = new THREE.MeshToonMaterial({
        color: '#e6dfd0',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      });
      netMat.userData.toonCertified = true;
      const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.04, d * 0.94), netMat);
      canopyTop.position.y = h - 0.04;
      g.add(canopyTop);
      // Tied-back mosquito net drapes at corners
      for (const sx of [-w * 0.45, w * 0.45]) {
        const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, h - bedH, 8), netMat);
        drape.position.set(sx, bedH + (h - bedH) * 0.5, -d * 0.44);
        g.add(drape);
      }
      break;
    }
    case 'oil_lamp': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.07, 10), makeToonMat('#b07234'));
      base.position.y = 0.035;
      g.add(base);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.19, 10), makeToonMat('#ffe3a0', '#ffaa3b', 0.85));
      bulb.position.y = 0.16;
      g.add(bulb);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.03, 10), makeToonMat('#8c5524'));
      cap.position.y = 0.265;
      g.add(cap);
      break;
    }
    case 'hanging_oil_lamp': {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.36, 6), makeToonMat('#3c3530'));
      chain.position.y = 0.36;
      g.add(chain);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.08, 10), makeToonMat('#5c3924'));
      shade.position.y = 0.20;
      g.add(shade);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), makeToonMat('#ffe09a', '#ff9d3b', 0.9));
      glow.position.y = 0.11;
      g.add(glow);
      break;
    }
    case 'inkstone_brush': {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.10), makeToonMat('#2e2d33'));
      stone.position.y = 0.015;
      g.add(stone);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.11, 8), makeToonMat('#7a593b'));
      stand.position.set(0.08, 0.055, -0.02);
      g.add(stand);
      const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 6), makeToonMat('#b8925c'));
      brush.position.set(0.08, 0.10, -0.02);
      brush.rotation.z = 0.22;
      g.add(brush);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.16), makeToonMat('#ece0c6'));
      paper.position.set(-0.08, 0.005, 0.04);
      g.add(paper);
      break;
    }
    case 'tea_set': {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.018, 12), darkWood);
      tray.position.y = 0.009;
      g.add(tray);
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), makeToonMat('#4c7662'));
      pot.position.set(-0.03, 0.075, 0);
      g.add(pot);
      for (const cx of [0.05, 0.04]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.036, 8), makeToonMat('#ded5c3'));
        cup.position.set(cx, 0.036, cx === 0.05 ? 0.04 : -0.045);
        g.add(cup);
      }
      break;
    }
    case 'wall_scroll': {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.018), makeToonMat('#e3d4b4'));
      g.add(paper);
      for (const ry of [-h * 0.5, h * 0.5]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w + 0.08, 8), darkWood);
        rod.rotation.z = Math.PI * 0.5;
        rod.position.y = ry;
        g.add(rod);
      }
      const ink = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, h * 0.56, 0.022), makeToonMat('#2d2928'));
      g.add(ink);
      break;
    }
    case 'brick_well': {
      const { material: brickMat } = createWorldTexturedMaterial('brick_patched', '#8e513e', { layer: 'mid' });
      const wall = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.CylinderGeometry(w * 0.48, w * 0.52, h * 0.78, 14), 0.9), brickMat);
      wall.position.y = h * 0.39;
      g.add(wall);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.46, 0.09, 8, 16), makeToonMat('#7a7066'));
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = h * 0.78;
      g.add(rim);
      const water = new THREE.Mesh(new THREE.CircleGeometry(w * 0.38, 12), makeToonMat('#2e4959'));
      water.rotation.x = -Math.PI * 0.5;
      water.position.y = h * 0.65;
      g.add(water);
      break;
    }
    case 'market_stall': {
      const counter = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(d, 0.86, w * 0.85), 0.8), woodMat);
      counter.position.y = 0.43;
      g.add(counter);
      const clothMat = makeToonMat('#b34a34');
      const awning = new THREE.Mesh(new THREE.BoxGeometry(d + 0.25, 0.07, w + 0.45), clothMat);
      awning.position.set(0, h - 0.08, 0.12);
      awning.rotation.x = 0.22;
      g.add(awning);
      for (const px of [-d * 0.45, d * 0.45]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, h, 8), makeToonMat('#7c603c'));
        pole.position.set(px, h * 0.5, -w * 0.32);
        g.add(pole);
      }
      // Produce mounds on counter
      for (const mx of [-0.55, 0, 0.55]) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), makeToonMat(mx === 0 ? '#d88c3a' : '#588242'));
        mound.scale.set(1.1, 0.55, 0.9);
        mound.position.set(mx, 0.92, 0.05);
        g.add(mound);
      }
      break;
    }
    case 'village_gate': {
      const { material: brickMat } = createWorldTexturedMaterial('brick_patched', '#925541', { layer: 'mid' });
      const { material: tileMat } = createWorldTexturedMaterial('roof_tile_clay', '#7a3c2d', { layer: 'mid' });
      for (const sx of [-w * 0.44, w * 0.44]) {
        const pier = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(0.45, h * 0.78, d), 0.9), brickMat);
        pier.position.set(sx, h * 0.39, 0);
        g.add(pier);
      }
      const beam = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + 0.3, 0.38, d + 0.1), 0.9), brickMat);
      beam.position.set(0, h * 0.80, 0);
      g.add(beam);
      const roof = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w + 0.7, 0.28, d + 0.65), 0.8), tileMat);
      roof.position.set(0, h * 0.96, 0);
      g.add(roof);
      break;
    }
    case 'lantern_post': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 8), darkWood);
      pole.position.y = h * 0.5;
      g.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), darkWood);
      arm.position.set(0.24, h - 0.16, 0);
      g.add(arm);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), makeToonMat('#ffaa4a', '#ff9836', 0.9));
      lantern.scale.set(0.85, 1.2, 0.85);
      lantern.position.set(0.44, h - 0.42, 0);
      g.add(lantern);
      break;
    }
    case 'village_tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 9), makeToonMat('#4d3828'));
      trunk.position.y = h * 0.275;
      g.add(trunk);
      const leafMat = makeToonMat('#3c5e34');
      for (const [lx, ly, lz, lr] of [
        [0, h * 0.72, 0, w * 0.44],
        [-0.75, h * 0.62, 0.35, w * 0.32],
        [0.72, h * 0.65, -0.28, w * 0.34],
      ] as const) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(lr, 10, 8), leafMat);
        crown.scale.set(1.15, 0.72, 1.1);
        crown.position.set(lx, ly, lz);
        g.add(crown);
      }
      break;
    }
    case 'bamboo_fence': {
      const mat = makeToonMat('#7a6c44');
      const count = Math.max(4, Math.floor(d / 0.22));
      for (let i = 0; i < count; i++) {
        const z = -d * 0.5 + (i + 0.5) * (d / count);
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, h, 6), mat);
        stalk.position.set(0, h * 0.5, z);
        g.add(stalk);
      }
      for (const ry of [h * 0.28, h * 0.76]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, d), darkWood);
        bar.position.set(0, ry, 0);
        g.add(bar);
      }
      break;
    }
    case 'curtain_drape': {
      const cloth = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.58, h, 9), makeToonMat('#6e352d'));
      cloth.position.y = h * 0.5;
      g.add(cloth);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(w * 0.45, 0.025, 6, 12), makeToonMat('#c89c46'));
      tie.rotation.x = Math.PI * 0.5;
      tie.position.y = h * 0.42;
      g.add(tie);
      break;
    }
    case 'cloth_awning': {
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), makeToonMat('#c7a472'));
      tarp.rotation.x = 0.08;
      g.add(tarp);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, w + 0.3, 6), darkWood);
      rope.rotation.z = Math.PI * 0.5;
      rope.position.z = -d * 0.48;
      g.add(rope);
      break;
    }
    case 'bamboo_pole_overhead': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, w, 8), makeToonMat('#8f7b46'));
      pole.rotation.z = Math.PI * 0.5;
      g.add(pole);
      // Hanging dried herbs/fabric strips
      for (const hx of [-1.1, 0.35, 1.35]) {
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.03), makeToonMat(hx > 0 ? '#a8523d' : '#527060'));
        cloth.position.set(hx, -0.26, 0);
        g.add(cloth);
      }
      break;
    }
    case 'clay_jar': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(w * 0.48, 12, 10), makeToonMat('#7a452e'));
      body.scale.set(1, h / Math.max(0.2, w), 1);
      body.position.y = h * 0.48;
      g.add(body);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.30, 0.04, 8, 12), makeToonMat('#57301e'));
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = h * 0.94;
      g.add(rim);
      break;
    }
    case 'bamboo_basket': {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.38, h, 10), makeToonMat('#b08c4e'));
      basket.position.y = h * 0.5;
      g.add(basket);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.48, 0.025, 6, 12), makeToonMat('#8a6a34'));
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = h;
      g.add(rim);
      break;
    }
    case 'wooden_chest':
    case 'nightstand':
    case 'console_narrow':
    case 'tea_table':
    case 'bamboo_bench': {
      const body = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, h * 0.84, d), 0.8), woodMat);
      body.position.y = h * 0.42;
      g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h * 0.16, d + 0.04), darkWood);
      top.position.y = h * 0.92;
      g.add(top);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), makeToonMat('#d6a448'));
      clasp.position.set(0, h * 0.72, d * 0.5 + 0.01);
      g.add(clasp);
      break;
    }
    case 'potted_fern':
    case 'bamboo_cluster':
    case 'tree_branch': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.25, h * 0.35, 8), makeToonMat('#8a4b34'));
      pot.position.y = h * 0.175;
      g.add(pot);
      const leafMat = makeToonMat('#3c6334');
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(w * 0.36, 8, 6), leafMat);
        leaf.scale.set(1.2, 0.65, 0.8);
        leaf.position.set(Math.cos(ang) * w * 0.15, h * 0.62, Math.sin(ang) * w * 0.15);
        g.add(leaf);
      }
      break;
    }
    default: {
      const main = new THREE.Mesh(applyWorldMeterBoxUVs(new THREE.BoxGeometry(w, h, d), 0.8), woodMat);
      main.position.y = h * 0.5;
      g.add(main);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, Math.min(0.06, h * 0.18), d * 0.92), darkWood);
      cap.position.y = h;
      g.add(cap);
      break;
    }
  }

  return g;
}

function sampleAnchoredCandidatePos(
  spec: SceneSpecV3,
  anchor: PropAnchorKind,
  sizeM: readonly [number, number, number],
  rand: () => number
): { posM: [number, number, number]; yawDeg: number } {
  const halfW = spec.dimsReal.w * 0.5;
  const halfD = spec.dimsReal.d * 0.5;
  const padX = sizeM[0] * 0.5 + 0.12;
  const padZ = sizeM[2] * 0.5 + 0.12;

  switch (anchor) {
    case 'wall_north':
      return { posM: [(rand() - 0.5) * Math.max(0.4, spec.dimsReal.w - 0.6), 0, -halfD + padZ], yawDeg: (rand() - 0.5) * 16 };
    case 'wall_south':
      return { posM: [(rand() - 0.5) * Math.max(0.4, spec.dimsReal.w - 0.6), 0, halfD - padZ], yawDeg: 180 + (rand() - 0.5) * 16 };
    case 'wall_west':
      return { posM: [-halfW + padX, 0, (rand() - 0.5) * Math.max(0.4, spec.dimsReal.d - 0.8)], yawDeg: 90 + (rand() - 0.5) * 18 };
    case 'wall_east':
      return { posM: [halfW - padX, 0, (rand() - 0.5) * Math.max(0.4, spec.dimsReal.d - 0.8)], yawDeg: -90 + (rand() - 0.5) * 18 };
    default: {
      // Floor perimeter bias (away from center acting zone)
      const side = rand() > 0.5 ? 1 : -1;
      const x = side * (Math.min(halfW - padX, Math.max(1.2, halfW * 0.55)) * (0.65 + rand() * 0.35));
      const z = (rand() - 0.5) * Math.max(0.6, spec.dimsReal.d - 1.2);
      return { posM: [x, 0, z], yawDeg: (rand() - 0.5) * 50 };
    }
  }
}

/**
 * Deterministically dresses a SceneSpecV3 using rule-based Poisson-disc sampling + mulberry32.
 */
export function dressSceneV3(spec: SceneSpecV3, seed: number): DressedSceneResult {
  const group = new THREE.Group();
  group.name = `dressing_v3_${spec.id}_${seed}`;
  const rand = seededMulberry(`dress_v3:${spec.id}`, seed);

  const placements: PlacedPropRecord[] = [];
  const propWorldPositions: Record<string, [number, number, number]> = {};
  const navObstacles: ObstacleAABB[] = [];

  // 1. Place authored spec props (mustHave + tabletop + wallHang + 2 fgOccluders)
  for (const p of spec.props) {
    const mesh = buildProceduralPropMesh(p.id, p.kind, p.sizeM, p.colorHex);
    mesh.position.set(p.posM[0], p.posM[1], p.posM[2]);
    mesh.rotation.y = (p.yawDeg * Math.PI) / 180;
    if (p.fgOccluder) {
      mesh.userData.fgOccluder = true;
      mesh.traverse((child) => {
        child.userData.fgOccluder = true;
      });
    }
    group.add(mesh);

    const isCollidingFloorProp =
      p.category !== 'tabletop' &&
      p.category !== 'wallHang' &&
      p.category !== 'hanging' &&
      p.anchor !== 'ceiling_hang' &&
      p.posM[1] < 1.85 &&
      !p.fgOccluder;

    placements.push({
      id: p.id,
      kind: p.kind,
      category: p.category,
      posM: p.posM,
      sizeM: p.sizeM,
      yawDeg: p.yawDeg,
      mustHave: p.mustHave,
      fgOccluder: p.fgOccluder,
      isCollidingFloorProp,
    });

    propWorldPositions[p.id] = [p.posM[0], p.posM[1], p.posM[2]];
    propWorldPositions[p.kind] = [p.posM[0], p.posM[1], p.posM[2]];

    if (isCollidingFloorProp && p.kind !== 'village_gate') {
      const box = propToAABB2D(p.posM, p.sizeM, p.yawDeg, 0.04);
      navObstacles.push({ id: p.id, minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ });
    }
  }

  // 2. Deterministic Poisson-disc clutter placement obeying B-G8 rules
  const [minClutter, maxClutter] = spec.seedRules.clutterCountRange;
  const targetClutter = minClutter + Math.floor(rand() * Math.max(1, maxClutter - minClutter + 1));
  const pool = spec.seedRules.clutterPool;
  let placed = 0;
  let attempts = 0;

  while (placed < targetClutter && attempts < 180 && pool.length > 0) {
    attempts++;
    const template = pool[(placed + attempts) % pool.length]!;
    const cand = sampleAnchoredCandidatePos(spec, template.anchor, template.sizeM, rand);
    if (!isCandidatePlacementValid(spec, cand.posM, template.sizeM, cand.yawDeg, template.category, placements)) {
      continue;
    }

    const id = `clutter_${placed}_${template.kind}`;
    const mesh = buildProceduralPropMesh(id, template.kind, template.sizeM);
    mesh.position.set(cand.posM[0], cand.posM[1], cand.posM[2]);
    mesh.rotation.y = (cand.yawDeg * Math.PI) / 180;
    group.add(mesh);

    placements.push({
      id,
      kind: template.kind,
      category: template.category,
      posM: cand.posM,
      sizeM: template.sizeM,
      yawDeg: cand.yawDeg,
      mustHave: false,
      fgOccluder: false,
      isCollidingFloorProp: true,
    });
    const box = propToAABB2D(cand.posM, template.sizeM, cand.yawDeg, 0.03);
    navObstacles.push({ id, minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ });
    placed++;
  }

  // 3. Deterministic Atmospheric Dust Motes (<= 42 token cap, pure seed + frame)
  const dustMoteCount = Math.min(SCENE_TOKENS.dressing.maxDustMotes, spec.seedRules.dustMoteCount);
  const motes: { bx: number; by: number; bz: number; phase: number; speed: number; scale: number }[] = [];
  let dustMesh: THREE.InstancedMesh | null = null;
  const dummy = new THREE.Object3D();

  if (dustMoteCount > 0) {
    const geo = new THREE.SphereGeometry(SCENE_TOKENS.dressing.dustMoteRadiusM, 5, 4);
    const mat = new THREE.MeshBasicMaterial({
      color: '#f2e6cf',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    mat.userData.toonCertified = true;
    dustMesh = new THREE.InstancedMesh(geo, mat, dustMoteCount);
    dustMesh.name = 'atmosphere_dust_motes';
    dustMesh.userData.nonColliding = true;
    for (let i = 0; i < dustMoteCount; i++) {
      const m = {
        bx: (rand() - 0.5) * Math.min(spec.dimsReal.w * 0.75, 4.6),
        by: 0.45 + rand() * Math.min(spec.dimsReal.h - 0.6, 2.2),
        bz: (rand() - 0.5) * Math.min(spec.dimsReal.d * 0.72, 5.2),
        phase: rand() * Math.PI * 2,
        speed: 0.018 + rand() * 0.024,
        scale: 0.7 + rand() * 0.65,
      };
      motes.push(m);
      dummy.position.set(m.bx, m.by, m.bz);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    dustMesh.computeBoundingSphere();
    group.add(dustMesh);
  }

  const updateDust = (frame: number) => {
    if (!dustMesh) return;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i]!;
      const t = frame * m.speed + m.phase;
      dummy.position.set(m.bx + Math.sin(t) * 0.09, m.by + Math.cos(t * 0.75) * 0.07, m.bz + Math.cos(t * 0.5) * 0.05);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
  };

  const violations = auditDressingLayout(spec, placements);
  const layoutHash = computeDressingLayoutHash(spec.id, seed, placements);

  return {
    group,
    placements,
    layoutHash,
    violations,
    propWorldPositions,
    navObstacles,
    dustMoteCount,
    updateDust,
  };
}
