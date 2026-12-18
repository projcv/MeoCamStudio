/**
 * B5 — DETERMINISTIC POISSON-DISC SET DRESSING BUILDER
 * Builds multi-part composite props (desk, chair, bookshelf, daybed, oil lamp, well, banyan tree,
 * market stall, wooden canopy bed, etc.) + seeded Poisson-disc floor clutter + <= 42 dust motes.
 * Guarantees same (scene, seed) -> identical `layoutHash` (B-G9) and 0 violations across 200 seeds (B-G8).
 */

import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import { seededRandom } from '../../../studio-core/src/engine/random';
import { SCENE_TOKENS } from '../../../studio-core/src/tokens/scene.tokens';
import type { ScenePropSpec, SceneSpecV3 } from '../SceneSpec';
import {
  auditDressingLayout,
  computePropFootprint,
  isCandidatePlacementValid,
  type DressingAuditReport,
  type PlacedFootprint,
} from './rules';

export interface PlacedPropRecord {
  readonly id: string;
  readonly meshKind: string;
  readonly category: string;
  readonly posM: readonly [number, number, number];
  readonly dimsM: readonly [number, number, number];
  readonly yawDeg: number;
  readonly fgOccluder: boolean;
  readonly mustHave: boolean;
}

export interface BuiltDressing {
  readonly group: THREE.Group;
  readonly placedProps: readonly PlacedPropRecord[];
  readonly footprints: readonly PlacedFootprint[];
  readonly audit: DressingAuditReport;
  readonly dustCount: number;
  readonly layoutHash: string;
}

function hashStringFNV1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function createCompositePropMesh(prop: PlacedPropRecord): THREE.Group {
  const g = new THREE.Group();
  g.name = `prop_${prop.id}`;
  const [w, h, d] = prop.dimsM;
  const woodDark = createStyleToonMaterial({ color: '#5c3b22', layer: 'mid' });
  const woodWarm = createStyleToonMaterial({ color: '#7a5030', layer: 'mid' });
  const cloth = createStyleToonMaterial({ color: '#9c4536', layer: 'mid' });
  const cream = createStyleToonMaterial({ color: '#dfd0b4', layer: 'mid' });
  const ceramic = createStyleToonMaterial({ color: '#8f5d42', layer: 'mid' });
  const leafMat = createStyleToonMaterial({ color: '#456b42', layer: 'mid' });
  const stoneMat = createStyleToonMaterial({ color: '#7c766d', layer: 'mid' });
  const brassMat = createStyleToonMaterial({ color: '#d49a3a', layer: 'mid' });
  const flameMat = createStyleToonMaterial({
    color: '#ffd86b',
    emissive: '#ff9b2e',
    emissiveIntensity: 0.75,
    layer: 'mid',
  });

  switch (prop.meshKind) {
    case 'desk_scholar':
    case 'narrow_console':
    case 'low_tea_table': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), woodWarm);
      top.position.y = h - 0.03;
      g.add(top);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.12, d - 0.08), woodDark);
      apron.position.y = h - 0.11;
      g.add(apron);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, h - 0.06, 0.055), woodDark);
          leg.position.set(sx * (w * 0.5 - 0.05), (h - 0.06) * 0.5, sz * (d * 0.5 - 0.05));
          g.add(leg);
        }
      }
      break;
    }

    case 'chair_wood': {
      const seatH = SCENE_TOKENS.realDims.chairSeatHeight;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, d), woodWarm);
      seat.position.y = seatH;
      g.add(seat);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, seatH, 0.042), woodDark);
          leg.position.set(sx * (w * 0.42), seatH * 0.5, sz * (d * 0.42));
          g.add(leg);
        }
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h - seatH, 0.045), woodDark);
      back.position.set(0, seatH + (h - seatH) * 0.5, -d * 0.42);
      g.add(back);
      break;
    }

    case 'bookshelf': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.25), woodDark);
      frame.position.set(0, h * 0.5, -d * 0.36);
      g.add(frame);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, d), woodDark);
        side.position.set(sx * (w * 0.5 - 0.025), h * 0.5, 0);
        g.add(side);
      }
      const bookCols = ['#8e3a2f', '#3d5a73', '#6b7042', '#9c6c38'];
      for (let s = 0; s < 5; s++) {
        const sy = 0.14 + s * ((h - 0.24) / 4);
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.035, d), woodWarm);
        shelf.position.set(0, sy, 0);
        g.add(shelf);
        if (s < 4) {
          for (let b = 0; b < 5; b++) {
            const bm = createStyleToonMaterial({ color: bookCols[(s + b) % bookCols.length]!, layer: 'mid' });
            const bh = 0.22 + ((s + b) % 3) * 0.03;
            const book = new THREE.Mesh(new THREE.BoxGeometry(0.11, bh, d * 0.65), bm);
            book.position.set(-w * 0.36 + b * (w * 0.18), sy + 0.02 + bh * 0.5, 0.02);
            g.add(book);
          }
        }
      }
      break;
    }

    case 'daybed_phan':
    case 'bamboo_bench': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), woodWarm);
      top.position.y = h - 0.045;
      g.add(top);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - 0.09, 0.08), woodDark);
          leg.position.set(sx * (w * 0.44), (h - 0.09) * 0.5, sz * (d * 0.42));
          g.add(leg);
        }
      }
      if (prop.meshKind === 'daybed_phan') {
        const mat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.03, d * 0.85), cream);
        mat.position.y = h + 0.015;
        g.add(mat);
      }
      break;
    }

    case 'wooden_bed_canopy': {
      const bedH = SCENE_TOKENS.realDims.bedHeight;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), woodDark);
      base.position.y = bedH - 0.07;
      g.add(base);
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.10, d - 0.08), cream);
      mattress.position.y = bedH + 0.05;
      g.add(mattress);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.06, d * 0.52), cloth);
      blanket.position.set(0, bedH + 0.11, d * 0.18);
      g.add(blanket);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, h, 0.065), woodDark);
          post.position.set(sx * (w * 0.5 - 0.04), h * 0.5, sz * (d * 0.5 - 0.04));
          g.add(post);
        }
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), cream);
      canopy.position.y = h - 0.04;
      g.add(canopy);
      break;
    }

    case 'wooden_trunk': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.82, d), woodDark);
      body.position.y = h * 0.41;
      g.add(body);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h * 0.18, d + 0.03), woodWarm);
      lid.position.y = h * 0.91;
      g.add(lid);
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.03), brassMat);
      latch.position.set(0, h * 0.78, d * 0.5 + 0.015);
      g.add(latch);
      break;
    }

    case 'oil_lamp':
    case 'hanging_oil_lantern': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.35, w * 0.48, h * 0.35, 10), brassMat);
      base.position.y = h * 0.18;
      g.add(base);
      const globe = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.24, w * 0.30, h * 0.55, 10), flameMat);
      globe.position.y = h * 0.62;
      g.add(globe);
      break;
    }

    case 'street_lantern_post': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 8), woodDark);
      post.position.y = h * 0.5;
      g.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), woodDark);
      arm.position.set(0.22, h - 0.16, 0);
      g.add(arm);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 0.26, 8), flameMat);
      lamp.position.set(0.40, h - 0.32, 0);
      g.add(lamp);
      break;
    }

    case 'wooden_gate_arch': {
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, h, 0.22), woodDark);
        post.position.set(sx * (w * 0.5 - 0.12), h * 0.5, 0);
        g.add(post);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.22, 0.48), woodWarm);
      header.position.y = h - 0.08;
      g.add(header);
      break;
    }

    case 'stone_well': {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.52, h * 0.88, 12), stoneMat);
      rim.position.y = h * 0.44;
      g.add(rim);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.38, w * 0.38, 0.06, 12),
        createStyleToonMaterial({ color: '#395569', layer: 'mid' })
      );
      water.position.y = h * 0.68;
      g.add(water);
      break;
    }

    case 'village_tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, h * 0.58, 9), woodDark);
      trunk.position.y = h * 0.29;
      g.add(trunk);
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.55, 0), leafMat);
      c1.position.set(0, h * 0.72, 0);
      g.add(c1);
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.42, 0), leafMat);
      c2.position.set(0.55, h * 0.66, 0.35);
      g.add(c2);
      break;
    }

    case 'market_stall': {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.92, d), woodWarm);
      counter.position.y = h * 0.46;
      g.add(counter);
      const clothDrape = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.26, d + 0.03), cloth);
      clothDrape.position.y = h * 0.85;
      g.add(clothDrape);
      break;
    }

    case 'potted_bamboo': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.32, 0.34, 8), ceramic);
      pot.position.y = 0.17;
      g.add(pot);
      for (const [bx, bz] of [[-0.06, -0.04], [0.05, 0.03], [0, -0.05]]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, h - 0.28, 6), leafMat);
        stalk.position.set(bx, 0.28 + (h - 0.28) * 0.5, bz);
        g.add(stalk);
      }
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.52, 0), leafMat);
      tuft.position.y = h * 0.82;
      g.add(tuft);
      break;
    }

    case 'fg_curtain_drape': {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cloth);
      panel.position.y = h * 0.5;
      g.add(panel);
      break;
    }

    case 'ceramic_jar': {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.46, h, 10), ceramic);
      jar.position.y = h * 0.5;
      g.add(jar);
      break;
    }

    case 'bamboo_basket': {
      const bsk = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.36, h, 10), cream);
      bsk.position.y = h * 0.5;
      g.add(bsk);
      break;
    }

    case 'scroll_hang': {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), cream);
      g.add(paper);
      for (const sy of [-1, 1]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w + 0.06, 6), woodDark);
        rod.rotation.z = Math.PI * 0.5;
        rod.position.y = sy * (h * 0.5);
        g.add(rod);
      }
      break;
    }

    case 'bamboo_pole_bundle': {
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, h, 6), leafMat);
        p.position.set((i - 1) * 0.06, h * 0.5, 0);
        p.rotation.z = (i - 1) * 0.06;
        g.add(p);
      }
      break;
    }

    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodWarm);
      box.position.y = h * 0.5;
      g.add(box);
      break;
    }
  }

  g.position.set(prop.posM[0], prop.posM[1], prop.posM[2]);
  g.rotation.y = (prop.yawDeg * Math.PI) / 180;
  g.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.propId = prop.id;
      obj.userData.fgOccluder = prop.fgOccluder;
      if (!obj.name) obj.name = `prop_${prop.id}_part`;
    }
  });
  return g;
}

/**
 * Pure deterministic layout solver (used for fast 200-seed B-G8/B-G9 testing AND 3D dressing).
 */
export function computeDressingLayout(
  spec: SceneSpecV3,
  seed: number
): {
  placedProps: PlacedPropRecord[];
  footprints: PlacedFootprint[];
  audit: DressingAuditReport;
  dustCount: number;
  layoutHash: string;
} {
  const rand = seededRandom(`dress:${spec.id}:${seed}`);
  const placedProps: PlacedPropRecord[] = [];
  const footprints: PlacedFootprint[] = [];

  // 1. Place all authored SceneSpecV3 hero, must-have, tabletop, wallHang & fgOccluder props
  for (const p of spec.props) {
    const rec: PlacedPropRecord = {
      id: p.id,
      meshKind: p.meshKind,
      category: p.category,
      posM: p.posM,
      dimsM: p.dimsM,
      yawDeg: p.yawDeg,
      fgOccluder: p.fgOccluder,
      mustHave: p.mustHave,
    };
    placedProps.push(rec);
    footprints.push(
      computePropFootprint({
        id: p.id,
        category: p.category,
        posM: p.posM,
        dimsM: p.dimsM,
        yawDeg: p.yawDeg,
        fgOccluder: p.fgOccluder,
      })
    );
  }

  // 2. Deterministic Poisson-disc clutter placement along clutter zones respecting all spatial rules
  const clutterZones = spec.zones.filter((z) => z.kind === 'clutter');
  const pool = spec.seedRules.clutterPool;
  let placedClutter = 0;
  const maxAttempts = spec.seedRules.clutterCount * 22;

  for (let attempt = 0; attempt < maxAttempts && placedClutter < spec.seedRules.clutterCount; attempt++) {
    if (clutterZones.length === 0 || pool.length === 0) break;
    const zone = clutterZones[Math.floor(rand() * clutterZones.length)]!;
    const item = pool[Math.floor(rand() * pool.length)]!;

    // Bias slightly toward perimeter walls so center walkways stay clean
    let cx = zone.minX + rand() * (zone.maxX - zone.minX);
    let cz = zone.minZ + rand() * (zone.maxZ - zone.minZ);
    if (rand() < 0.6) {
      cx = rand() < 0.5 ? zone.minX + rand() * 0.45 : zone.maxX - rand() * 0.45;
    }
    const yawDeg = Math.round(rand() * 360);
    const cid = `clutter_${placedClutter}_${item.meshKind}`;
    const fp = computePropFootprint({
      id: cid,
      category: item.category,
      posM: [cx, 0, cz],
      dimsM: item.dimsM,
      yawDeg,
    });

    if (isCandidatePlacementValid(spec, fp, footprints, item.minSpacingM)) {
      placedProps.push({
        id: cid,
        meshKind: item.meshKind,
        category: item.category,
        posM: [Number(cx.toFixed(3)), 0, Number(cz.toFixed(3))],
        dimsM: item.dimsM,
        yawDeg,
        fgOccluder: false,
        mustHave: false,
      });
      footprints.push(fp);
      placedClutter++;
    }
  }

  const dustCount = Math.min(SCENE_TOKENS.dressing.maxDustMotes, spec.seedRules.dustMotes);
  const audit = auditDressingLayout(spec, footprints);
  const sig = placedProps
    .map((p) => `${p.id}@${p.posM[0].toFixed(3)},${p.posM[1].toFixed(3)},${p.posM[2].toFixed(3)}:${p.yawDeg}`)
    .join('|');
  const layoutHash = hashStringFNV1a(`${spec.id}:${seed}:${dustCount}:${sig}`);

  return { placedProps, footprints, audit, dustCount, layoutHash };
}

/**
 * Builds 3D Three.js set dressing group (props + deterministic atmospheric dust motes <= 42).
 */
export function buildSceneDressing(spec: SceneSpecV3, seed: number): BuiltDressing {
  const layout = computeDressingLayout(spec, seed);
  const group = new THREE.Group();
  group.name = `scene_dressing_${spec.id}`;

  for (const prop of layout.placedProps) {
    group.add(createCompositePropMesh(prop));
  }

  // Seeded atmospheric dust motes (strictly <= 42 per B5 token, non-colliding)
  const dustRand = seededRandom(`dust:${spec.id}:${seed}`);
  const dustMat = new THREE.MeshBasicMaterial({
    color: '#ffe8b8',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  dustMat.userData.toonCertified = true;
  const hw = spec.dimsReal.w * 0.42;
  const hd = spec.dimsReal.d * 0.42;
  const maxY = Math.min(2.6, spec.dimsReal.h - 0.3);

  for (let i = 0; i < layout.dustCount; i++) {
    const mote = new THREE.Mesh(new THREE.SphereGeometry(0.012, 4, 4), dustMat);
    mote.position.set(
      (dustRand() * 2 - 1) * hw,
      0.5 + dustRand() * Math.max(0.5, maxY - 0.5),
      (dustRand() * 2 - 1) * hd
    );
    mote.name = `dust_mote_${i}`;
    mote.userData.isDust = true;
    mote.userData.nonColliding = true;
    group.add(mote);
  }

  return {
    group,
    placedProps: layout.placedProps,
    footprints: layout.footprints,
    audit: layout.audit,
    dustCount: layout.dustCount,
    layoutHash: layout.layoutHash,
  };
}
