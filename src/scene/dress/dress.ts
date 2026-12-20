/**
 * B5 — DETERMINISTIC POISSON-DISC SET DRESSING BUILDER (Geometry-Batched + Material-Pooled)
 * Builds 40+ richly detailed 3–12 part composite props across Urban, Studio, Nature, and Heritage genres,
 * batched per material so high geometric richness stays lightweight in WebGL & CPU rasterization.
 * Guarantees same (scene, seed) -> identical `layoutHash` (B-G9) and 0 violations across seeds (B-G8).
 */

import * as THREE from 'three';
import { seededRandom } from '../../../studio-core/src/engine/random';
import { SCENE_TOKENS } from '../../../studio-core/src/tokens/scene.tokens';
import type { SceneSpecV3 } from '../SceneSpec';
import { SceneGeometryBatcher, SceneMaterialPool } from '../builders/sceneGeoUtils';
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
  readonly colorHex?: string;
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

function createLatheJarGeom(w: number, h: number): THREE.LatheGeometry {
  const r = w * 0.5;
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(r * 0.68, 0),
    new THREE.Vector2(r * 0.96, h * 0.36),
    new THREE.Vector2(r * 0.98, h * 0.62),
    new THREE.Vector2(r * 0.66, h * 0.84),
    new THREE.Vector2(r * 0.78, h * 0.95),
    new THREE.Vector2(r * 0.64, h),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

function createCompositePropMesh(
  prop: PlacedPropRecord,
  pool: SceneMaterialPool
): THREE.Group {
  const g = new THREE.Group();
  g.name = `prop_${prop.id}`;
  const batch = new SceneGeometryBatcher();
  const [w, h, d] = prop.dimsM;

  const woodDark = pool.getToon({ color: '#5c3b22', layer: 'mid' });
  const woodWarm = pool.getToon({ color: prop.colorHex ?? '#7a5030', layer: 'mid' });
  const oakLight = pool.getToon({ color: '#b58d60', layer: 'mid' });
  const cloth = pool.getToon({ color: prop.colorHex ?? '#9c4536', layer: 'mid' });
  const tealCloth = pool.getToon({ color: '#2f6f6d', layer: 'mid' });
  const cream = pool.getToon({ color: '#e6dbc4', layer: 'mid' });
  const whiteMat = pool.getToon({ color: '#f2efe9', layer: 'mid' });
  const ceramic = pool.getToon({ color: '#8f5d42', layer: 'mid' });
  const glazeBlue = pool.getToon({ color: '#477694', layer: 'mid' });
  const leafDark = pool.getToon({ color: '#355c39', layer: 'mid' });
  const leafMat = pool.getToon({ color: '#4d7a47', layer: 'mid' });
  const stoneMat = pool.getToon({ color: '#7d7870', layer: 'mid' });
  const darkMetal = pool.getToon({ color: '#333842', layer: 'mid' });
  const chromeMat = pool.getToon({ color: '#b8c2cc', layer: 'mid' });
  const brassMat = pool.getToon({ color: '#d49a3a', layer: 'mid' });
  const vermilion = pool.getToon({ color: '#a82c22', layer: 'mid' });
  const greenBoard = pool.getToon({ color: '#274d3d', layer: 'mid' });
  const flameMat = pool.getToon({
    color: '#ffd86b',
    emissive: '#ff9b2e',
    emissiveIntensity: 0.78,
    layer: 'mid',
  });
  const cyanGlow = pool.getToon({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 0.82,
    layer: 'mid',
  });
  const warmGlow = pool.getToon({
    color: '#ffdf8e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.72,
    layer: 'mid',
  });
  const screenMat = pool.getToon({
    color: '#5287b8',
    emissive: '#38bdf8',
    emissiveIntensity: 0.32,
    layer: 'mid',
  });

  switch (prop.meshKind) {
    case 'desk_scholar':
    case 'narrow_console':
    case 'low_tea_table': {
      // Overhanging beveled top, carved drawer apron with brass handles, tapered legs & stretchers
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.055, d), { pos: [0, h - 0.028, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w - 0.07, 0.12, d - 0.07), { pos: [0, h - 0.11, 0] });
      const drawerCount = w >= 0.9 ? 2 : 1;
      for (let i = 0; i < drawerCount; i++) {
        const dx = drawerCount === 2 ? (i === 0 ? -w * 0.22 : w * 0.22) : 0;
        batch.add(woodWarm, new THREE.BoxGeometry(w / drawerCount - 0.14, 0.085, 0.02), {
          pos: [dx, h - 0.11, d * 0.5 - 0.03],
        });
        batch.add(brassMat, new THREE.SphereGeometry(0.016, 6, 5), {
          pos: [dx, h - 0.11, d * 0.5 - 0.015],
        });
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.BoxGeometry(0.052, h - 0.055, 0.052), {
            pos: [sx * (w * 0.5 - 0.055), (h - 0.055) * 0.5, sz * (d * 0.5 - 0.055)],
          });
        }
        batch.add(woodDark, new THREE.BoxGeometry(0.03, 0.032, d - 0.14), {
          pos: [sx * (w * 0.5 - 0.055), Math.min(0.18, h * 0.28), 0],
        });
      }
      batch.add(woodDark, new THREE.BoxGeometry(w - 0.12, 0.032, 0.03), {
        pos: [0, Math.min(0.18, h * 0.28), -d * 0.5 + 0.055],
      });
      break;
    }

    case 'chair_wood': {
      const seatH = SCENE_TOKENS.realDims.chairSeatHeight;
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.045, d), { pos: [0, seatH, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.BoxGeometry(0.04, seatH, 0.04), {
            pos: [sx * (w * 0.42), seatH * 0.5, sz * (d * 0.42)],
          });
        }
        // Back stiles extending upward
        batch.add(woodDark, new THREE.BoxGeometry(0.04, h - seatH, 0.04), {
          pos: [sx * (w * 0.42), seatH + (h - seatH) * 0.5, -d * 0.42],
        });
        batch.add(woodDark, new THREE.BoxGeometry(0.025, 0.025, d * 0.8), {
          pos: [sx * (w * 0.42), seatH * 0.34, 0],
        });
      }
      // Top crest rail + 3 vertical backrest spindles
      batch.add(woodWarm, new THREE.BoxGeometry(w * 0.92, 0.065, 0.045), {
        pos: [0, h - 0.035, -d * 0.42],
      });
      for (let sp = -1; sp <= 1; sp++) {
        batch.add(woodWarm, new THREE.BoxGeometry(0.03, h - seatH - 0.08, 0.022), {
          pos: [sp * (w * 0.22), seatH + (h - seatH) * 0.46, -d * 0.42],
        });
      }
      break;
    }

    case 'bookshelf': {
      // Backboard, side stiles, crown cornice, 5 shelves, varied angled books & top ceramic vase
      batch.add(woodDark, new THREE.BoxGeometry(w, h, 0.035), { pos: [0, h * 0.5, -d * 0.46] });
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.06, 0.07, d + 0.05), { pos: [0, h - 0.035, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.03, 0.08, d + 0.02), { pos: [0, 0.04, 0] });
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.045, h, d), {
          pos: [sx * (w * 0.5 - 0.025), h * 0.5, 0],
        });
      }
      const bookMats = [
        pool.getToon({ color: '#8e3a2f', layer: 'mid' }),
        pool.getToon({ color: '#3d5a73', layer: 'mid' }),
        pool.getToon({ color: '#6b7042', layer: 'mid' }),
        pool.getToon({ color: '#b57b3c', layer: 'mid' }),
      ];
      for (let s = 0; s < 5; s++) {
        const sy = 0.14 + s * ((h - 0.28) / 4);
        batch.add(woodWarm, new THREE.BoxGeometry(w - 0.04, 0.032, d - 0.02), { pos: [0, sy, 0] });
        if (s < 4) {
          for (let b = 0; b < 6; b++) {
            const bm = bookMats[(s * 2 + b) % bookMats.length]!;
            const bh = 0.21 + ((s + b) % 3) * 0.035;
            const bw = 0.075 + ((b + s) % 2) * 0.025;
            const tilt = b === 5 ? -0.18 : 0;
            batch.add(bm, new THREE.BoxGeometry(bw, bh, d * 0.64), {
              pos: [-w * 0.37 + b * (w * 0.145), sy + 0.018 + bh * 0.5, 0.02],
              rot: [0, 0, tilt],
            });
          }
        }
      }
      break;
    }

    case 'daybed_phan':
    case 'bamboo_bench': {
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.085, d), { pos: [0, h - 0.042, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w - 0.06, 0.07, d - 0.06), { pos: [0, h - 0.11, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.BoxGeometry(0.075, h - 0.08, 0.075), {
            pos: [sx * (w * 0.44), (h - 0.08) * 0.5, sz * (d * 0.42)],
          });
        }
      }
      if (prop.meshKind === 'daybed_phan') {
        // Woven sedge mat + cylindrical bolster pillow
        batch.add(cream, new THREE.BoxGeometry(w * 0.9, 0.028, d * 0.86), { pos: [0, h + 0.014, 0] });
        batch.add(cloth, new THREE.CylinderGeometry(0.09, 0.09, d * 0.62, 10), {
          pos: [-w * 0.35, h + 0.11, 0],
          rot: [Math.PI * 0.5, 0, 0],
        });
      }
      break;
    }

    case 'wooden_bed_canopy': {
      const bedH = SCENE_TOKENS.realDims.bedHeight;
      batch.add(woodDark, new THREE.BoxGeometry(w, 0.15, d), { pos: [0, bedH - 0.075, 0] });
      batch.add(cream, new THREE.BoxGeometry(w - 0.08, 0.11, d - 0.08), { pos: [0, bedH + 0.055, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w - 0.05, 0.065, d * 0.56), {
        pos: [0, bedH + 0.115, d * 0.17],
      });
      // Two plump pillows at headboard
      for (const px of [-w * 0.22, w * 0.22]) {
        batch.add(whiteMat, new THREE.BoxGeometry(w * 0.36, 0.11, 0.28), {
          pos: [px, bedH + 0.15, -d * 0.35],
          rot: [0.15, 0, 0],
        });
      }
      // Carved headboard panel
      batch.add(woodWarm, new THREE.BoxGeometry(w - 0.08, 0.62, 0.05), {
        pos: [0, bedH + 0.32, -d * 0.5 + 0.05],
      });
      // Four canopy posts + top cornice frame + draped corner gauze
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.CylinderGeometry(0.032, 0.038, h, 8), {
            pos: [sx * (w * 0.5 - 0.045), h * 0.5, sz * (d * 0.5 - 0.045)],
          });
          batch.add(cream, new THREE.CylinderGeometry(0.05, 0.09, h - bedH - 0.25, 8), {
            pos: [sx * (w * 0.5 - 0.09), bedH + 0.1 + (h - bedH - 0.25) * 0.5, sz * (d * 0.5 - 0.09)],
          });
        }
      }
      batch.add(woodDark, new THREE.BoxGeometry(w, 0.065, d), { pos: [0, h - 0.035, 0] });
      batch.add(cream, new THREE.BoxGeometry(w - 0.06, 0.04, d - 0.06), { pos: [0, h - 0.06, 0] });
      break;
    }

    case 'wooden_trunk': {
      batch.add(woodDark, new THREE.BoxGeometry(w, h * 0.78, d), { pos: [0, h * 0.39, 0] });
      batch.add(woodWarm, new THREE.BoxGeometry(w + 0.035, h * 0.22, d + 0.035), { pos: [0, h * 0.89, 0] });
      // Brass lock plate & corner straps
      batch.add(brassMat, new THREE.CylinderGeometry(0.065, 0.065, 0.025, 10), {
        pos: [0, h * 0.75, d * 0.5 + 0.015],
        rot: [Math.PI * 0.5, 0, 0],
      });
      for (const sx of [-1, 1]) {
        batch.add(brassMat, new THREE.BoxGeometry(0.055, h * 0.96, d + 0.045), {
          pos: [sx * (w * 0.42), h * 0.48, 0],
        });
      }
      break;
    }

    case 'oil_lamp':
    case 'hanging_oil_lantern': {
      batch.add(brassMat, new THREE.CylinderGeometry(w * 0.24, w * 0.46, h * 0.34, 10), {
        pos: [0, h * 0.17, 0],
      });
      batch.add(brassMat, new THREE.CylinderGeometry(w * 0.28, w * 0.28, h * 0.07, 10), {
        pos: [0, h * 0.36, 0],
      });
      batch.add(flameMat, new THREE.CylinderGeometry(w * 0.18, w * 0.26, h * 0.54, 10), {
        pos: [0, h * 0.66, 0],
      });
      if (prop.meshKind === 'hanging_oil_lantern') {
        batch.add(darkMetal, new THREE.ConeGeometry(w * 0.56, h * 0.22, 8), { pos: [0, h * 0.98, 0] });
        batch.add(darkMetal, new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6), { pos: [0, h + 0.22, 0] });
      }
      break;
    }

    case 'street_lantern_post': {
      batch.add(stoneMat, new THREE.BoxGeometry(0.32, 0.36, 0.32), { pos: [0, 0.18, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.05, 0.075, h, 8), { pos: [0, h * 0.5, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(0.50, 0.06, 0.06), { pos: [0.24, h - 0.16, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(0.32, 0.045, 0.045), {
        pos: [0.14, h - 0.30, 0],
        rot: [0, 0, 0.72],
      });
      batch.add(darkMetal, new THREE.ConeGeometry(0.18, 0.12, 6), { pos: [0.42, h - 0.20, 0] });
      batch.add(flameMat, new THREE.CylinderGeometry(0.11, 0.085, 0.26, 6), { pos: [0.42, h - 0.36, 0] });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.09, 0.05, 0.06, 6), { pos: [0.42, h - 0.51, 0] });
      break;
    }

    case 'modern_street_lamp': {
      batch.add(stoneMat, new THREE.CylinderGeometry(0.14, 0.18, 0.32, 8), { pos: [0, 0.16, 0] });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.05, 0.08, h, 8), { pos: [0, h * 0.5, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.68, 0.06, 0.08), {
        pos: [0.32, h - 0.12, 0],
        rot: [0, 0, 0.12],
      });
      batch.add(chromeMat, new THREE.BoxGeometry(0.34, 0.07, 0.16), { pos: [0.62, h - 0.09, 0] });
      batch.add(warmGlow, new THREE.BoxGeometry(0.28, 0.03, 0.12), { pos: [0.62, h - 0.14, 0] });
      break;
    }

    case 'wooden_gate_arch': {
      for (const sx of [-1, 1]) {
        batch.add(stoneMat, new THREE.BoxGeometry(0.30, 0.32, 0.30), {
          pos: [sx * (w * 0.5 - 0.14), 0.16, 0],
        });
        batch.add(woodDark, new THREE.BoxGeometry(0.20, h, 0.22), {
          pos: [sx * (w * 0.5 - 0.14), h * 0.5, 0],
        });
      }
      batch.add(woodWarm, new THREE.BoxGeometry(w + 0.35, 0.20, 0.32), { pos: [0, h - 0.18, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w + 0.55, 0.14, 0.72), { pos: [0, h + 0.04, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w + 0.62, 0.12, 0.18), { pos: [0, h + 0.16, 0] });
      break;
    }

    case 'stone_well': {
      // Masonry curb + coping rim + water disk + timber pulley frame + hanging bucket
      batch.add(stoneMat, new THREE.CylinderGeometry(w * 0.48, w * 0.52, h * 0.82, 12), {
        pos: [0, h * 0.41, 0],
      });
      batch.add(stoneMat, new THREE.TorusGeometry(w * 0.46, 0.075, 8, 14), {
        pos: [0, h * 0.84, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(glazeBlue, new THREE.CylinderGeometry(w * 0.38, w * 0.38, 0.05, 12), {
        pos: [0, h * 0.66, 0],
      });
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.08, 1.05, 0.08), {
          pos: [sx * (w * 0.46), h * 0.84 + 0.52, 0],
        });
      }
      batch.add(woodWarm, new THREE.CylinderGeometry(0.045, 0.045, w * 0.96, 8), {
        pos: [0, h * 0.84 + 0.95, 0],
        rot: [0, 0, Math.PI * 0.5],
      });
      batch.add(woodWarm, new THREE.CylinderGeometry(0.11, 0.09, 0.20, 8), {
        pos: [0, h * 0.84 + 0.42, 0],
      });
      break;
    }

    case 'village_tree': {
      // Buttress trunk + forked upper branches + 3 layered multi-tone crowns + aerial roots
      batch.add(woodDark, new THREE.CylinderGeometry(0.24, 0.46, h * 0.54, 9), { pos: [0, h * 0.27, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.14, 0.22, h * 0.32, 7), {
        pos: [0.48, h * 0.52, 0.25],
        rot: [0.22, 0, -0.45],
      });
      batch.add(woodDark, new THREE.CylinderGeometry(0.13, 0.20, h * 0.30, 7), {
        pos: [-0.45, h * 0.50, -0.22],
        rot: [-0.18, 0, 0.42],
      });
      batch.add(leafDark, new THREE.DodecahedronGeometry(w * 0.58, 0), {
        pos: [0, h * 0.72, 0],
        scale: [1.2, 0.85, 1.15],
      });
      batch.add(leafMat, new THREE.DodecahedronGeometry(w * 0.45, 0), {
        pos: [0.62, h * 0.68, 0.35],
      });
      batch.add(leafMat, new THREE.DodecahedronGeometry(w * 0.42, 0), {
        pos: [-0.58, h * 0.66, -0.28],
      });
      for (const rx of [-0.65, 0.72]) {
        batch.add(woodWarm, new THREE.CylinderGeometry(0.025, 0.032, h * 0.48, 5), {
          pos: [rx, h * 0.34, 0.15],
        });
      }
      break;
    }

    case 'market_stall': {
      // Timber counter + cloth apron + angled produce crates filled with oranges/greens
      batch.add(woodWarm, new THREE.BoxGeometry(w, h * 0.88, d), { pos: [0, h * 0.44, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w + 0.04, 0.28, d + 0.04), { pos: [0, h * 0.78, 0] });
      const orangeMat = pool.getToon({ color: '#e87a24', layer: 'mid' });
      for (let i = -1; i <= 1; i++) {
        const bz = i * (d * 0.3);
        batch.add(woodDark, new THREE.BoxGeometry(w * 0.72, 0.12, d * 0.24), {
          pos: [0, h * 0.92, bz],
        });
        batch.add(i === 0 ? leafMat : orangeMat, new THREE.DodecahedronGeometry(0.14, 0), {
          pos: [0, h * 1.02, bz],
          scale: [1.4, 0.72, 1.3],
        });
      }
      break;
    }

    case 'potted_bamboo':
    case 'potted_monstera': {
      batch.add(
        prop.meshKind === 'potted_monstera' ? glazeBlue : ceramic,
        createLatheJarGeom(w * 0.85, 0.36),
        { pos: [0, 0, 0] }
      );
      if (prop.meshKind === 'potted_monstera') {
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const lh = h * 0.45 + (i % 2) * 0.18;
          batch.add(leafDark, new THREE.CylinderGeometry(0.015, 0.02, lh, 5), {
            pos: [Math.cos(ang) * 0.08, 0.32 + lh * 0.4, Math.sin(ang) * 0.08],
            rot: [Math.sin(ang) * 0.45, 0, -Math.cos(ang) * 0.45],
          });
          batch.add(i % 2 === 0 ? leafMat : leafDark, new THREE.SphereGeometry(0.18, 7, 6), {
            pos: [Math.cos(ang) * 0.22, 0.32 + lh * 0.82, Math.sin(ang) * 0.22],
            scale: [1.3, 0.22, 0.95],
            rot: [0.35, -ang, 0.2],
          });
        }
      } else {
        for (const [bx, bz, tilt] of [
          [-0.07, -0.04, 0.06],
          [0.06, 0.04, -0.05],
          [0, -0.06, 0.03],
          [0.03, -0.01, -0.04],
        ] as const) {
          batch.add(leafMat, new THREE.CylinderGeometry(0.016, 0.022, h - 0.28, 6), {
            pos: [bx, 0.28 + (h - 0.28) * 0.5, bz],
            rot: [tilt, 0, -tilt],
          });
        }
        batch.add(leafDark, new THREE.DodecahedronGeometry(w * 0.56, 0), { pos: [0, h * 0.82, 0] });
        batch.add(leafMat, new THREE.DodecahedronGeometry(w * 0.40, 0), { pos: [0.08, h * 0.94, 0.06] });
      }
      break;
    }

    case 'fg_curtain_drape': {
      batch.add(brassMat, new THREE.CylinderGeometry(0.018, 0.018, Math.max(w, d) + 0.14, 8), {
        pos: [0, h, 0],
        rot: [0, 0, Math.PI * 0.5],
      });
      for (let f = -1; f <= 1; f++) {
        batch.add(cloth, new THREE.CylinderGeometry(w * 0.28, w * 0.36, h, 8), {
          pos: [f * (w * 0.32), h * 0.5, 0],
          scale: [0.75, 1, d / Math.max(0.12, w)],
        });
      }
      break;
    }

    case 'ceramic_jar': {
      batch.add(ceramic, createLatheJarGeom(w, h), { pos: [0, 0, 0] });
      batch.add(glazeBlue, new THREE.TorusGeometry(w * 0.46, 0.022, 6, 12), {
        pos: [0, h * 0.68, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      break;
    }

    case 'bamboo_basket': {
      batch.add(cream, new THREE.CylinderGeometry(w * 0.48, w * 0.35, h, 12), { pos: [0, h * 0.5, 0] });
      batch.add(woodWarm, new THREE.TorusGeometry(w * 0.48, 0.024, 6, 14), {
        pos: [0, h, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(leafMat, new THREE.SphereGeometry(w * 0.38, 8, 6), {
        pos: [0, h * 0.88, 0],
        scale: [1, 0.42, 1],
      });
      break;
    }

    case 'scroll_hang':
    case 'wall_art_frame': {
      if (prop.meshKind === 'wall_art_frame') {
        batch.add(woodDark, new THREE.BoxGeometry(w, h, 0.04), { pos: [0, 0, 0] });
        batch.add(whiteMat, new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.048), { pos: [0, 0, 0.005] });
        batch.add(tealCloth, new THREE.BoxGeometry(w * 0.45, h * 0.38, 0.052), {
          pos: [-w * 0.14, h * 0.1, 0.008],
        });
        batch.add(brassMat, new THREE.CylinderGeometry(w * 0.15, w * 0.15, 0.054, 12), {
          pos: [w * 0.16, -h * 0.08, 0.008],
          rot: [Math.PI * 0.5, 0, 0],
        });
      } else {
        batch.add(cream, new THREE.BoxGeometry(w, h, 0.022), { pos: [0, 0, 0] });
        batch.add(darkMetal, new THREE.BoxGeometry(w * 0.32, h * 0.56, 0.028), { pos: [0, 0.04, 0.004] });
        for (const sy of [-1, 1]) {
          batch.add(woodDark, new THREE.CylinderGeometry(0.02, 0.02, w + 0.08, 8), {
            pos: [0, sy * (h * 0.5), 0],
            rot: [0, 0, Math.PI * 0.5],
          });
        }
      }
      break;
    }

    case 'bamboo_pole_bundle': {
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        batch.add(leafMat, new THREE.CylinderGeometry(0.024, 0.03, h, 6), {
          pos: [Math.cos(ang) * 0.045, h * 0.5, Math.sin(ang) * 0.045],
          rot: [Math.sin(ang) * 0.04, 0, -Math.cos(ang) * 0.04],
        });
      }
      for (const ry of [h * 0.25, h * 0.72]) {
        batch.add(woodWarm, new THREE.TorusGeometry(0.075, 0.015, 6, 10), {
          pos: [0, ry, 0],
          rot: [Math.PI * 0.5, 0, 0],
        });
      }
      break;
    }

    case 'ink_brush_set': {
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.62, 0.035, d * 0.75), { pos: [-w * 0.16, 0.018, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.04, 0.045, h * 0.92, 8), {
        pos: [w * 0.24, h * 0.46, 0],
      });
      batch.add(cream, new THREE.CylinderGeometry(0.01, 0.012, h * 1.15, 6), {
        pos: [w * 0.22, h * 0.62, 0.02],
        rot: [0.18, 0, -0.15],
      });
      break;
    }

    case 'book_stack': {
      const cols = [cloth, glazeBlue, leafDark, brassMat];
      for (let i = 0; i < 4; i++) {
        const bh = h / 4;
        batch.add(cols[i % cols.length]!, new THREE.BoxGeometry(w * (1 - i * 0.05), bh * 0.88, d * (1 - i * 0.04)), {
          pos: [0, bh * (i + 0.5), 0],
          rot: [0, (i - 1.5) * 0.14, 0],
        });
      }
      break;
    }

    case 'low_stool': {
      batch.add(woodWarm, new THREE.CylinderGeometry(w * 0.48, w * 0.46, 0.045, 10), { pos: [0, h - 0.022, 0] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        batch.add(woodDark, new THREE.CylinderGeometry(0.022, 0.026, h - 0.04, 6), {
          pos: [Math.cos(a) * (w * 0.34), (h - 0.04) * 0.5, Math.sin(a) * (w * 0.34)],
        });
      }
      break;
    }

    case 'rice_winnow_tray': {
      batch.add(cream, new THREE.CylinderGeometry(w * 0.5, w * 0.44, 0.035, 16), { pos: [0, 0.02, 0] });
      batch.add(woodWarm, new THREE.TorusGeometry(w * 0.49, 0.022, 6, 16), {
        pos: [0, 0.042, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(brassMat, new THREE.SphereGeometry(w * 0.38, 10, 6), {
        pos: [0, 0.035, 0],
        scale: [1, 0.16, 1],
      });
      break;
    }

    // =========================================================================
    // MODERN CAFÉ, STUDIO, CLASSROOM, OFFICE, STREET, WATERFRONT, FOREST, TEMPLE
    // =========================================================================
    case 'cafe_counter': {
      // Slatted timber counter + marble top + chrome espresso machine + glass pastry dome + cups
      batch.add(woodDark, new THREE.BoxGeometry(w, h * 0.92, d), { pos: [0, h * 0.46, 0] });
      batch.add(oakLight, new THREE.BoxGeometry(w - 0.08, h * 0.78, 0.04), {
        pos: [0, h * 0.44, d * 0.5 + 0.015],
      });
      batch.add(whiteMat, new THREE.BoxGeometry(w + 0.06, 0.075, d + 0.08), { pos: [0, h - 0.035, 0] });
      // Espresso machine on left side of counter
      batch.add(chromeMat, new THREE.BoxGeometry(0.54, 0.38, 0.36), {
        pos: [-w * 0.25, h + 0.19, -0.04],
      });
      batch.add(darkMetal, new THREE.BoxGeometry(0.46, 0.06, 0.14), {
        pos: [-w * 0.25, h + 0.04, 0.14],
      });
      // Pastry display case on right side
      batch.add(woodWarm, new THREE.BoxGeometry(0.56, 0.06, 0.38), { pos: [w * 0.22, h + 0.03, 0] });
      batch.add(brassMat, new THREE.SphereGeometry(0.07, 7, 5), {
        pos: [w * 0.14, h + 0.11, 0.04],
        scale: [1.2, 0.65, 1.0],
      });
      batch.add(cloth, new THREE.CylinderGeometry(0.065, 0.065, 0.09, 8), {
        pos: [w * 0.30, h + 0.10, -0.02],
      });
      break;
    }

    case 'bistro_table': {
      // Cast-iron pedestal + round tabletop + coffee cup & saucer
      batch.add(darkMetal, new THREE.CylinderGeometry(0.22, 0.28, 0.04, 12), { pos: [0, 0.02, 0] });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.038, 0.045, h - 0.06, 8), { pos: [0, (h - 0.06) * 0.5, 0] });
      batch.add(whiteMat, new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.04, 16), { pos: [0, h - 0.02, 0] });
      batch.add(oakLight, new THREE.TorusGeometry(w * 0.49, 0.018, 6, 16), {
        pos: [0, h - 0.02, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      // Coffee mug & tiny bud vase
      batch.add(ceramic, new THREE.CylinderGeometry(0.04, 0.035, 0.08, 8), { pos: [0.14, h + 0.04, 0.06] });
      batch.add(glazeBlue, new THREE.CylinderGeometry(0.028, 0.042, 0.14, 8), { pos: [-0.08, h + 0.07, -0.05] });
      batch.add(leafMat, new THREE.SphereGeometry(0.055, 6, 5), { pos: [-0.08, h + 0.18, -0.05] });
      break;
    }

    case 'cafe_chair': {
      const seatH = 0.45;
      batch.add(oakLight, new THREE.CylinderGeometry(w * 0.46, w * 0.44, 0.04, 12), { pos: [0, seatH, 0] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        batch.add(darkMetal, new THREE.CylinderGeometry(0.018, 0.016, seatH, 6), {
          pos: [Math.cos(a) * (w * 0.34), seatH * 0.5, Math.sin(a) * (w * 0.34)],
        });
      }
      batch.add(darkMetal, new THREE.TorusGeometry(w * 0.44, 0.022, 6, 12, Math.PI), {
        pos: [0, h - 0.08, -d * 0.04],
        rot: [Math.PI * 0.5, 0, Math.PI],
      });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.CylinderGeometry(0.018, 0.018, h - seatH - 0.06, 6), {
          pos: [sx * (w * 0.4), seatH + (h - seatH - 0.06) * 0.5, -d * 0.34],
        });
      }
      break;
    }

    case 'chalkboard_menu':
    case 'school_chalkboard': {
      const isSchool = prop.meshKind === 'school_chalkboard';
      batch.add(woodWarm, new THREE.BoxGeometry(w, h, 0.05), { pos: [0, 0, 0] });
      batch.add(isSchool ? greenBoard : darkMetal, new THREE.BoxGeometry(w - 0.12, h - 0.12, 0.06), {
        pos: [0, 0, 0.01],
      });
      // Chalk ledge + colorful chalk lines
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.05, 0.11), { pos: [0, -h * 0.5, 0.05] });
      for (let l = 0; l < 4; l++) {
        batch.add(whiteMat, new THREE.BoxGeometry(w * (0.45 + (l % 2) * 0.22), 0.032, 0.01), {
          pos: [-w * 0.08, h * 0.24 - l * 0.16, 0.045],
        });
      }
      if (isSchool) {
        // Red & gold motto plaque centered above classroom board
        batch.add(vermilion, new THREE.BoxGeometry(w * 0.52, 0.22, 0.04), { pos: [0, h * 0.5 + 0.18, 0.02] });
        batch.add(brassMat, new THREE.BoxGeometry(w * 0.44, 0.05, 0.05), { pos: [0, h * 0.5 + 0.18, 0.03] });
      }
      break;
    }

    case 'pendant_lamp': {
      batch.add(darkMetal, new THREE.CylinderGeometry(0.012, 0.012, h * 0.72, 6), { pos: [0, h * 0.64, 0] });
      batch.add(brassMat, new THREE.ConeGeometry(w * 0.5, h * 0.28, 12), { pos: [0, h * 0.22, 0] });
      batch.add(warmGlow, new THREE.SphereGeometry(w * 0.2, 8, 6), { pos: [0, h * 0.10, 0] });
      break;
    }

    case 'studio_broadcast_desk': {
      // Sleek curved creator/podcast desk + 2 boom-arm studio mics + mixer + monitor laptop
      batch.add(darkMetal, new THREE.BoxGeometry(w, 0.06, d), { pos: [0, h - 0.03, 0] });
      batch.add(oakLight, new THREE.BoxGeometry(w - 0.08, h - 0.10, 0.06), {
        pos: [0, (h - 0.10) * 0.5, d * 0.5 - 0.04],
      });
      batch.add(cyanGlow, new THREE.BoxGeometry(w - 0.16, 0.03, 0.03), {
        pos: [0, h - 0.09, d * 0.5],
      });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.08, h - 0.05, d - 0.08), {
          pos: [sx * (w * 0.45), (h - 0.05) * 0.5, 0],
        });
        // Articulated boom-arm podcast microphone
        const mx = sx * (w * 0.26);
        batch.add(darkMetal, new THREE.CylinderGeometry(0.016, 0.018, 0.34, 6), {
          pos: [mx, h + 0.16, -d * 0.24],
          rot: [0.35, 0, -sx * 0.22],
        });
        batch.add(chromeMat, new THREE.CapsuleGeometry(0.035, 0.08, 4, 8), {
          pos: [mx - sx * 0.08, h + 0.32, -d * 0.05],
          rot: [0.55, 0, 0],
        });
      }
      // Audio mixer console in center
      batch.add(darkMetal, new THREE.BoxGeometry(0.36, 0.05, 0.24), { pos: [0, h + 0.025, 0.04] });
      batch.add(warmGlow, new THREE.BoxGeometry(0.28, 0.02, 0.04), { pos: [0, h + 0.055, 0.02] });
      break;
    }

    case 'neon_logo_ring': {
      batch.add(darkMetal, new THREE.CylinderGeometry(w * 0.52, w * 0.52, 0.04, 20), {
        pos: [0, 0, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(warmGlow, new THREE.TorusGeometry(w * 0.42, 0.035, 8, 24), { pos: [0, 0, 0.035] });
      batch.add(cyanGlow, new THREE.TorusGeometry(w * 0.28, 0.024, 8, 20), { pos: [0, 0, 0.045] });
      break;
    }

    case 'studio_monitor_stand': {
      batch.add(darkMetal, new THREE.CylinderGeometry(0.18, 0.22, 0.04, 10), { pos: [0, 0.02, 0] });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.03, 0.038, h - 0.36, 8), { pos: [0, (h - 0.36) * 0.5, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.26, 0.34, 0.26), { pos: [0, h - 0.17, 0] });
      batch.add(brassMat, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), {
        pos: [0, h - 0.22, 0.135],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), {
        pos: [0, h - 0.09, 0.135],
        rot: [Math.PI * 0.5, 0, 0],
      });
      break;
    }

    case 'lounge_armchair': {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.CylinderGeometry(0.025, 0.018, 0.22, 6), {
            pos: [sx * (w * 0.38), 0.11, sz * (d * 0.36)],
          });
        }
        batch.add(tealCloth, new THREE.BoxGeometry(0.14, 0.36, d * 0.88), {
          pos: [sx * (w * 0.43), 0.42, 0],
        });
      }
      batch.add(tealCloth, new THREE.BoxGeometry(w - 0.16, 0.22, d * 0.86), { pos: [0, 0.32, 0.02] });
      batch.add(tealCloth, new THREE.BoxGeometry(w - 0.14, h - 0.36, 0.18), {
        pos: [0, 0.36 + (h - 0.36) * 0.5, -d * 0.36],
        rot: [-0.12, 0, 0],
      });
      batch.add(brassMat, new THREE.BoxGeometry(0.28, 0.24, 0.10), {
        pos: [0, 0.52, -d * 0.16],
        rot: [-0.2, 0.15, 0],
      });
      break;
    }

    case 'teacher_podium': {
      batch.add(woodWarm, new THREE.BoxGeometry(w, h * 0.82, d), { pos: [0, h * 0.41, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.08), {
        pos: [0, h * 0.86, 0],
        rot: [0.14, 0, 0],
      });
      batch.add(whiteMat, new THREE.BoxGeometry(0.32, 0.035, 0.22), {
        pos: [0, h * 0.91, 0],
        rot: [0.14, 0.08, 0],
      });
      break;
    }

    case 'student_desk_pair': {
      // Classic wooden 2-seat Vietnamese school desk + connected bench + notebooks
      batch.add(oakLight, new THREE.BoxGeometry(w, 0.045, d * 0.52), { pos: [0, h - 0.022, -d * 0.22] });
      batch.add(woodWarm, new THREE.BoxGeometry(w - 0.08, 0.14, d * 0.42), { pos: [0, h - 0.12, -d * 0.22] });
      batch.add(oakLight, new THREE.BoxGeometry(w, 0.04, d * 0.30), { pos: [0, 0.44, d * 0.32] });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.04, h - 0.04, 0.04), {
          pos: [sx * (w * 0.44), (h - 0.04) * 0.5, -d * 0.22],
        });
        batch.add(darkMetal, new THREE.BoxGeometry(0.04, 0.44, 0.04), {
          pos: [sx * (w * 0.44), 0.22, d * 0.32],
        });
        batch.add(darkMetal, new THREE.BoxGeometry(0.035, 0.035, d * 0.60), {
          pos: [sx * (w * 0.44), 0.06, d * 0.05],
        });
      }
      batch.add(whiteMat, new THREE.BoxGeometry(0.24, 0.018, 0.18), { pos: [-w * 0.24, h + 0.01, -d * 0.20] });
      batch.add(glazeBlue, new THREE.BoxGeometry(0.22, 0.022, 0.16), { pos: [w * 0.22, h + 0.01, -d * 0.20] });
      break;
    }

    case 'globe_stand': {
      batch.add(woodDark, new THREE.CylinderGeometry(w * 0.35, w * 0.44, 0.05, 10), { pos: [0, 0.025, 0] });
      batch.add(brassMat, new THREE.TorusGeometry(w * 0.42, 0.016, 6, 14, Math.PI), {
        pos: [0, h * 0.56, 0],
        rot: [0, 0, -Math.PI * 0.5],
      });
      batch.add(glazeBlue, new THREE.SphereGeometry(w * 0.36, 12, 10), { pos: [0, h * 0.56, 0] });
      batch.add(leafMat, new THREE.SphereGeometry(w * 0.22, 8, 6), { pos: [0.05, h * 0.62, 0.07] });
      break;
    }

    case 'office_workstation': {
      // Clean oak desktop, dark steel trestle legs, dual widescreen monitors & keyboard
      batch.add(oakLight, new THREE.BoxGeometry(w, 0.048, d), { pos: [0, h - 0.024, 0] });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.05, h - 0.04, d - 0.08), {
          pos: [sx * (w * 0.46), (h - 0.04) * 0.5, 0],
        });
      }
      for (const mx of [-0.28, 0.28]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.06, 0.22, 0.04), { pos: [mx, h + 0.11, -d * 0.26] });
        batch.add(darkMetal, new THREE.BoxGeometry(0.50, 0.30, 0.032), {
          pos: [mx, h + 0.30, -d * 0.22],
          rot: [0, mx < 0 ? 0.12 : -0.12, 0],
        });
        batch.add(screenMat, new THREE.BoxGeometry(0.46, 0.26, 0.036), {
          pos: [mx, h + 0.30, -d * 0.21],
          rot: [0, mx < 0 ? 0.12 : -0.12, 0],
        });
      }
      batch.add(darkMetal, new THREE.BoxGeometry(0.38, 0.02, 0.13), { pos: [0, h + 0.012, 0.12] });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.038, 0.035, 0.09, 8), { pos: [w * 0.36, h + 0.045, 0.10] });
      break;
    }

    case 'office_chair': {
      const seatH = 0.46;
      batch.add(darkMetal, new THREE.CylinderGeometry(0.04, 0.26, 0.08, 5), { pos: [0, 0.05, 0] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.028, 0.028, seatH - 0.08, 8), {
        pos: [0, seatH * 0.5, 0],
      });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.9, 0.07, d * 0.88), { pos: [0, seatH, 0] });
      batch.add(tealCloth, new THREE.BoxGeometry(w * 0.84, h - seatH - 0.04, 0.07), {
        pos: [0, seatH + (h - seatH) * 0.5, -d * 0.38],
      });
      break;
    }

    case 'whiteboard_stand': {
      for (const sx of [-1, 1]) {
        batch.add(chromeMat, new THREE.CylinderGeometry(0.022, 0.022, h, 6), {
          pos: [sx * (w * 0.46), h * 0.5, 0],
        });
        batch.add(darkMetal, new THREE.BoxGeometry(0.06, 0.05, d), { pos: [sx * (w * 0.46), 0.03, 0] });
      }
      batch.add(chromeMat, new THREE.BoxGeometry(w, h * 0.56, 0.045), { pos: [0, h * 0.68, 0] });
      batch.add(whiteMat, new THREE.BoxGeometry(w - 0.08, h * 0.52, 0.052), { pos: [0, h * 0.68, 0.005] });
      // Colorful sticky notes & roadmap bars on whiteboard
      batch.add(brassMat, new THREE.BoxGeometry(0.16, 0.14, 0.01), { pos: [-w * 0.26, h * 0.78, 0.035] });
      batch.add(cloth, new THREE.BoxGeometry(0.16, 0.14, 0.01), { pos: [-w * 0.06, h * 0.78, 0.035] });
      batch.add(cyanGlow, new THREE.BoxGeometry(0.28, 0.06, 0.01), { pos: [w * 0.18, h * 0.72, 0.035] });
      batch.add(leafMat, new THREE.BoxGeometry(0.22, 0.06, 0.01), { pos: [w * 0.16, h * 0.60, 0.035] });
      break;
    }

    case 'vending_machine': {
      batch.add(cloth, new THREE.BoxGeometry(w, h, d), { pos: [0, h * 0.5, 0] });
      batch.add(warmGlow, new THREE.BoxGeometry(w * 0.72, h * 0.54, 0.06), {
        pos: [-w * 0.06, h * 0.66, d * 0.5 - 0.01],
      });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.76, h * 0.18, 0.08), {
        pos: [0, h * 0.18, d * 0.5 - 0.01],
      });
      batch.add(cyanGlow, new THREE.BoxGeometry(w * 0.14, h * 0.22, 0.06), {
        pos: [w * 0.36, h * 0.58, d * 0.5 - 0.01],
      });
      break;
    }

    case 'street_noodle_cart': {
      batch.add(chromeMat, new THREE.BoxGeometry(w, h * 0.48, d), { pos: [0, h * 0.34, 0] });
      batch.add(warmGlow, new THREE.BoxGeometry(w * 0.88, h * 0.34, d * 0.84), { pos: [0, h * 0.75, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w + 0.16, 0.09, d + 0.16), { pos: [0, h * 0.96, 0] });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), {
          pos: [sx * (w * 0.38), 0.14, d * 0.42],
          rot: [Math.PI * 0.5, 0, 0],
        });
      }
      break;
    }

    case 'street_stool_table': {
      // Folding stainless street table + 2 iconic plastic street stools
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.68, 0.035, d * 0.68), { pos: [0, h - 0.02, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(chromeMat, new THREE.CylinderGeometry(0.014, 0.014, h - 0.04, 6), {
            pos: [sx * (w * 0.26), (h - 0.04) * 0.5, sz * (d * 0.26)],
          });
        }
      }
      batch.add(glazeBlue, new THREE.BoxGeometry(0.24, 0.28, 0.24), { pos: [-w * 0.40, 0.14, 0] });
      batch.add(vermilion, new THREE.BoxGeometry(0.24, 0.28, 0.24), { pos: [w * 0.40, 0.14, 0] });
      break;
    }

    case 'campfire_ring': {
      // Ring of hearth stones + crossed charred logs + glowing multi-layer flame + tripod pot
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        batch.add(stoneMat, new THREE.DodecahedronGeometry(0.14, 0), {
          pos: [Math.cos(a) * (w * 0.42), 0.10, Math.sin(a) * (d * 0.42)],
          scale: [1.2, 0.72, 1.0],
        });
      }
      for (let l = 0; l < 4; l++) {
        const a = (l / 4) * Math.PI;
        batch.add(woodDark, new THREE.CylinderGeometry(0.045, 0.055, w * 0.72, 6), {
          pos: [0, 0.12, 0],
          rot: [0, a, Math.PI * 0.42],
        });
      }
      batch.add(flameMat, new THREE.ConeGeometry(w * 0.24, h * 0.58, 7), { pos: [0, h * 0.34, 0] });
      batch.add(warmGlow, new THREE.ConeGeometry(w * 0.16, h * 0.44, 6), { pos: [0.06, h * 0.32, -0.04] });
      // Tripod cooking poles & black cast-iron kettle
      for (let t = 0; t < 3; t++) {
        const a = (t / 3) * Math.PI * 2 + 0.4;
        batch.add(woodDark, new THREE.CylinderGeometry(0.022, 0.028, h * 1.15, 6), {
          pos: [Math.cos(a) * (w * 0.32), h * 0.52, Math.sin(a) * (d * 0.32)],
          rot: [Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36],
        });
      }
      batch.add(darkMetal, new THREE.SphereGeometry(0.16, 8, 6), { pos: [0, h * 0.56, 0] });
      break;
    }

    case 'explorer_tent': {
      // True grounded A-frame canvas explorer tent (2 sloped panels + gable ends + ridge pole + camp mat)
      const halfW = w * 0.5;
      const slopeLen = Math.hypot(halfW, h);
      const slopeAng = Math.atan2(h, halfW);
      // Left & right pitched canvas slopes meeting cleanly at top ridge y = h
      for (const side of [-1, 1]) {
        batch.add(cream, new THREE.BoxGeometry(slopeLen, 0.055, d), {
          pos: [side * halfW * 0.5, h * 0.5, 0],
          rot: [0, 0, -side * slopeAng],
        });
      }
      // Solid triangular prism inner canvas core (equal top/bottom radius, lying flat along Z with ridge up)
      const prismR = Math.min(halfW * 0.92, h * 0.62);
      batch.add(cream, new THREE.CylinderGeometry(prismR, prismR, d - 0.06, 3), {
        pos: [0, prismR * 0.5, 0],
        rot: [-Math.PI * 0.5, 0, 0],
        scale: [halfW / Math.max(0.2, prismR * 0.866), 1, h / Math.max(0.2, prismR * 1.5)],
      });
      // Dark interior entrance flap + wooden ridge pole + front/rear support poles
      batch.add(cloth, new THREE.BoxGeometry(w * 0.34, h * 0.64, 0.06), {
        pos: [0, h * 0.32, d * 0.49],
      });
      batch.add(woodDark, new THREE.CylinderGeometry(0.028, 0.028, d + 0.14, 6), {
        pos: [0, h + 0.01, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      for (const sz of [-1, 1]) {
        batch.add(woodDark, new THREE.CylinderGeometry(0.025, 0.028, h + 0.08, 6), {
          pos: [0, (h + 0.08) * 0.5, sz * (d * 0.51)],
        });
      }
      batch.add(tealCloth, new THREE.CylinderGeometry(0.10, 0.10, 0.58, 8), {
        pos: [w * 0.56, 0.10, 0.2],
        rot: [Math.PI * 0.5, 0, 0.25],
      });
      break;
    }

    case 'wooden_signpost': {
      batch.add(woodDark, new THREE.CylinderGeometry(0.055, 0.07, h, 7), { pos: [0, h * 0.5, 0] });
      batch.add(oakLight, new THREE.BoxGeometry(0.76, 0.18, 0.045), {
        pos: [0.14, h * 0.82, 0.04],
        rot: [0, 0.2, 0.04],
      });
      batch.add(oakLight, new THREE.BoxGeometry(0.68, 0.18, 0.045), {
        pos: [-0.12, h * 0.64, -0.04],
        rot: [0, -0.35, -0.05],
      });
      break;
    }

    case 'fallen_log_bench': {
      batch.add(woodDark, new THREE.CylinderGeometry(h * 0.45, h * 0.50, w, 9), {
        pos: [0, h * 0.48, 0],
        rot: [0, 0, Math.PI * 0.5],
      });
      batch.add(leafMat, new THREE.SphereGeometry(0.14, 7, 5), {
        pos: [-w * 0.28, h * 0.88, 0.06],
        scale: [1.6, 0.38, 1.1],
      });
      batch.add(cream, new THREE.CylinderGeometry(0.02, 0.02, 0.08, 6), { pos: [w * 0.34, h * 0.92, 0.05] });
      batch.add(cloth, new THREE.ConeGeometry(0.06, 0.05, 7), { pos: [w * 0.34, h * 0.98, 0.05] });
      break;
    }

    case 'incense_cauldron': {
      // Grand bronze temple incense burner (lư hương) on stone pedestal with glowing incense sticks
      batch.add(stoneMat, new THREE.BoxGeometry(w * 0.85, h * 0.26, d * 0.85), { pos: [0, h * 0.13, 0] });
      batch.add(brassMat, new THREE.CylinderGeometry(w * 0.42, w * 0.32, h * 0.44, 12), {
        pos: [0, h * 0.52, 0],
      });
      batch.add(brassMat, new THREE.TorusGeometry(w * 0.40, 0.045, 8, 14), {
        pos: [0, h * 0.74, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      for (const sx of [-1, 1]) {
        batch.add(brassMat, new THREE.TorusGeometry(0.11, 0.028, 6, 10), {
          pos: [sx * (w * 0.46), h * 0.64, 0],
        });
      }
      // Ash bed & glowing incense sticks
      batch.add(stoneMat, new THREE.CylinderGeometry(w * 0.34, w * 0.34, 0.06, 10), { pos: [0, h * 0.74, 0] });
      for (let s = -1; s <= 1; s++) {
        batch.add(vermilion, new THREE.CylinderGeometry(0.009, 0.009, 0.24, 5), {
          pos: [s * 0.07, h * 0.86, 0],
          rot: [0, 0, -s * 0.12],
        });
        batch.add(flameMat, new THREE.SphereGeometry(0.018, 5, 4), { pos: [s * 0.085, h * 0.98, 0] });
      }
      break;
    }

    case 'temple_lantern_stand': {
      batch.add(stoneMat, new THREE.BoxGeometry(0.34, 0.32, 0.34), { pos: [0, 0.16, 0] });
      batch.add(vermilion, new THREE.CylinderGeometry(0.05, 0.065, h, 8), { pos: [0, h * 0.5, 0] });
      batch.add(vermilion, new THREE.BoxGeometry(0.46, 0.06, 0.06), { pos: [0.22, h - 0.14, 0] });
      batch.add(brassMat, new THREE.ConeGeometry(0.17, 0.10, 6), { pos: [0.40, h - 0.22, 0] });
      batch.add(vermilion, new THREE.SphereGeometry(0.16, 8, 8), {
        pos: [0.40, h - 0.40, 0],
        scale: [1.0, 1.28, 1.0],
      });
      batch.add(warmGlow, new THREE.CylinderGeometry(0.10, 0.10, 0.22, 6), { pos: [0.40, h - 0.40, 0] });
      break;
    }

    case 'bonsai_planter': {
      batch.add(stoneMat, new THREE.BoxGeometry(w * 0.72, 0.44, d * 0.72), { pos: [0, 0.22, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.08, 0.14, h * 0.52, 7), {
        pos: [-0.04, 0.44 + h * 0.24, 0],
        rot: [0, 0, -0.22],
      });
      batch.add(leafDark, new THREE.SphereGeometry(w * 0.38, 8, 6), {
        pos: [0.16, h * 0.78, 0],
        scale: [1.35, 0.52, 1.15],
      });
      batch.add(leafMat, new THREE.SphereGeometry(w * 0.28, 8, 6), {
        pos: [-0.18, h * 0.90, 0.08],
        scale: [1.25, 0.48, 1.1],
      });
      break;
    }

    case 'wooden_park_bench': {
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.05, d * 0.55), { pos: [0, 0.44, 0.06] });
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.32, 0.045), {
        pos: [0, 0.72, -d * 0.24],
        rot: [-0.15, 0, 0],
      });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.06, 0.58, d * 0.72), {
          pos: [sx * (w * 0.44), 0.29, 0],
        });
      }
      break;
    }

    case 'kitchen_counter': {
      // Cabinet base + stone countertop + stainless sink basin + faucet + 2-burner stove & soup pot
      batch.add(cream, new THREE.BoxGeometry(w, h - 0.06, d * 0.92), { pos: [0, (h - 0.06) * 0.5, 0] });
      batch.add(stoneMat, new THREE.BoxGeometry(w + 0.06, 0.06, d), { pos: [0, h - 0.03, 0] });
      // Cabinet drawer grooves & brass knobs
      for (let i = -2; i <= 2; i++) {
        const dx = (i / 2.6) * (w * 0.42);
        batch.add(oakLight, new THREE.BoxGeometry(w * 0.16, h * 0.65, 0.025), { pos: [dx, h * 0.44, d * 0.47] });
        batch.add(brassMat, new THREE.SphereGeometry(0.022, 6, 5), { pos: [dx, h * 0.62, d * 0.49] });
      }
      // Sink & faucet on left side
      batch.add(chromeMat, new THREE.BoxGeometry(0.58, 0.03, 0.42), { pos: [-w * 0.28, h + 0.005, 0] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.018, 0.02, 0.28, 7), { pos: [-w * 0.28, h + 0.14, -d * 0.28] });
      batch.add(chromeMat, new THREE.BoxGeometry(0.03, 0.03, 0.18), { pos: [-w * 0.28, h + 0.26, -d * 0.19] });
      // Stove plate + simmering pot on right side
      batch.add(darkMetal, new THREE.BoxGeometry(0.72, 0.035, 0.50), { pos: [w * 0.24, h + 0.015, 0] });
      batch.add(vermilion, new THREE.CylinderGeometry(0.14, 0.13, 0.15, 10), { pos: [w * 0.18, h + 0.11, 0.02] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.145, 0.145, 0.025, 10), { pos: [w * 0.18, h + 0.19, 0.02] });
      break;
    }

    case 'fridge_tall': {
      batch.add(whiteMat, new THREE.BoxGeometry(w, h, d), { pos: [0, h * 0.5, 0] });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.96, 0.018, 0.02), { pos: [0, h * 0.66, d * 0.505] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6), { pos: [-w * 0.38, h * 0.80, d * 0.53] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.015, 0.015, 0.46, 6), { pos: [-w * 0.38, h * 0.46, d * 0.53] });
      batch.add(tealCloth, new THREE.BoxGeometry(0.11, 0.14, 0.012), { pos: [w * 0.16, h * 0.78, d * 0.51] });
      batch.add(brassMat, new THREE.BoxGeometry(0.09, 0.11, 0.012), { pos: [w * 0.02, h * 0.74, d * 0.51] });
      break;
    }

    case 'dining_table_set': {
      batch.add(oakLight, new THREE.BoxGeometry(w, 0.065, d), { pos: [0, h - 0.032, 0] });
      batch.add(cloth, new THREE.BoxGeometry(w * 0.86, 0.012, d * 0.32), { pos: [0, h + 0.006, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.BoxGeometry(0.075, h - 0.06, 0.075), {
            pos: [sx * (w * 0.43), (h - 0.06) * 0.5, sz * (d * 0.40)],
          });
        }
      }
      // Center ceramic fruit bowl with colorful fruit
      batch.add(ceramic, new THREE.CylinderGeometry(0.18, 0.10, 0.09, 10), { pos: [0, h + 0.048, 0] });
      batch.add(vermilion, new THREE.SphereGeometry(0.055, 7, 6), { pos: [-0.05, h + 0.11, 0.02] });
      batch.add(warmGlow, new THREE.SphereGeometry(0.055, 7, 6), { pos: [0.05, h + 0.11, -0.02] });
      batch.add(leafMat, new THREE.SphereGeometry(0.05, 7, 6), { pos: [0.01, h + 0.12, 0.05] });
      break;
    }

    case 'range_hood': {
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.36, h * 0.58, d * 0.52), { pos: [0, h * 0.71, -d * 0.18] });
      batch.add(chromeMat, new THREE.CylinderGeometry(w * 0.24, w * 0.56, h * 0.42, 4), {
        pos: [0, h * 0.21, 0],
        rot: [0, Math.PI * 0.25, 0],
      });
      batch.add(warmGlow, new THREE.BoxGeometry(w * 0.58, 0.03, 0.12), { pos: [0, 0.02, 0] });
      break;
    }

    case 'modern_sofa': {
      const seatH = 0.42;
      batch.add(tealCloth, new THREE.BoxGeometry(w, seatH * 0.72, d), { pos: [0, seatH * 0.5, 0] });
      batch.add(tealCloth, new THREE.BoxGeometry(w, h - seatH * 0.4, d * 0.24), {
        pos: [0, seatH * 0.35 + (h - seatH * 0.4) * 0.5, -d * 0.38],
      });
      for (const sx of [-1, 1]) {
        batch.add(tealCloth, new THREE.BoxGeometry(0.18, h * 0.62, d * 0.94), {
          pos: [sx * (w * 0.5 - 0.09), h * 0.35, 0.02],
        });
        for (const sz of [-1, 1]) {
          batch.add(woodDark, new THREE.CylinderGeometry(0.028, 0.02, 0.14, 6), {
            pos: [sx * (w * 0.42), 0.07, sz * (d * 0.38)],
          });
        }
      }
      // Throw pillows
      batch.add(brassMat, new THREE.BoxGeometry(0.32, 0.30, 0.12), {
        pos: [-w * 0.32, seatH + 0.15, -d * 0.18],
        rot: [-0.22, 0.18, 0.12],
      });
      batch.add(cream, new THREE.BoxGeometry(0.30, 0.28, 0.12), {
        pos: [w * 0.32, seatH + 0.14, -d * 0.18],
        rot: [-0.20, -0.22, -0.10],
      });
      break;
    }

    case 'tv_console_unit': {
      const cabH = 0.48;
      batch.add(oakLight, new THREE.BoxGeometry(w, cabH, d), { pos: [0, cabH * 0.5, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w * 0.94, 0.04, d * 0.96), { pos: [0, cabH + 0.02, 0] });
      // Large flatscreen TV on sleek stand
      batch.add(darkMetal, new THREE.BoxGeometry(0.45, 0.04, 0.22), { pos: [0, cabH + 0.05, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.10, 0.18, 0.06), { pos: [0, cabH + 0.14, -0.02] });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.78, h - cabH - 0.18, 0.06), {
        pos: [0, cabH + 0.18 + (h - cabH - 0.18) * 0.5, -0.02],
      });
      batch.add(screenMat, new THREE.BoxGeometry(w * 0.74, (h - cabH - 0.18) * 0.90, 0.02), {
        pos: [0, cabH + 0.18 + (h - cabH - 0.18) * 0.5, 0.02],
      });
      break;
    }

    case 'coffee_table_glass': {
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.92, 0.04, d * 0.92), { pos: [0, 0.08, 0] });
      batch.add(glazeBlue, new THREE.BoxGeometry(w, 0.035, d), { pos: [0, h - 0.02, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(brassMat, new THREE.CylinderGeometry(0.02, 0.02, h - 0.04, 6), {
            pos: [sx * (w * 0.44), (h - 0.04) * 0.5, sz * (d * 0.42)],
          });
        }
      }
      batch.add(cream, new THREE.BoxGeometry(0.28, 0.04, 0.22), { pos: [-w * 0.2, h + 0.02, 0.04], rot: [0, 0.15, 0] });
      break;
    }

    case 'floor_lamp_arc': {
      batch.add(stoneMat, new THREE.CylinderGeometry(0.22, 0.24, 0.07, 10), { pos: [0, 0.035, 0] });
      batch.add(brassMat, new THREE.CylinderGeometry(0.02, 0.024, h * 0.85, 7), { pos: [0, h * 0.44, 0] });
      batch.add(brassMat, new THREE.BoxGeometry(0.024, 0.024, 0.48), { pos: [0, h * 0.88, 0.22], rot: [0.22, 0, 0] });
      batch.add(cream, new THREE.ConeGeometry(0.22, 0.26, 10), { pos: [0, h * 0.82, 0.44] });
      batch.add(warmGlow, new THREE.SphereGeometry(0.08, 7, 6), { pos: [0, h * 0.74, 0.44] });
      break;
    }

    case 'haystack_mound': {
      // Classic golden Vietnamese straw haystack (cây rơm) with central bamboo pole
      const strawMat = pool.getToon({ color: '#d8b24c', layer: 'mid' });
      const strawDark = pool.getToon({ color: '#b88f32', layer: 'mid' });
      batch.add(strawDark, new THREE.CylinderGeometry(w * 0.46, w * 0.50, h * 0.44, 10), { pos: [0, h * 0.22, 0] });
      batch.add(strawMat, new THREE.ConeGeometry(w * 0.52, h * 0.62, 10), { pos: [0, h * 0.68, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.035, 0.04, h + 0.35, 6), { pos: [0, (h + 0.35) * 0.5, 0] });
      break;
    }

    case 'scarecrow_post': {
      const strawMat = pool.getToon({ color: '#e2c15a', layer: 'mid' });
      batch.add(woodDark, new THREE.CylinderGeometry(0.04, 0.05, h * 0.92, 6), { pos: [0, h * 0.46, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.032, 0.032, w * 0.95, 6), {
        pos: [0, h * 0.64, 0],
        rot: [0, 0, Math.PI * 0.5],
      });
      batch.add(vermilion, new THREE.BoxGeometry(0.46, 0.58, 0.22), { pos: [0, h * 0.55, 0] });
      batch.add(strawMat, new THREE.SphereGeometry(0.15, 8, 7), { pos: [0, h * 0.83, 0] });
      // Vietnamese nón lá conical hat on scarecrow
      batch.add(strawMat, new THREE.ConeGeometry(0.32, 0.18, 12), { pos: [0, h * 0.94, 0] });
      break;
    }

    case 'wooden_ox_cart': {
      // Traditional timber farm cart with 2 spoked wheels & long drawbars
      batch.add(woodWarm, new THREE.BoxGeometry(w * 0.62, 0.12, d * 0.64), { pos: [0, 0.58, -0.15] });
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.06, 0.42, d * 0.64), { pos: [sx * (w * 0.30), 0.82, -0.15] });
        batch.add(woodDark, new THREE.TorusGeometry(0.44, 0.05, 7, 14), {
          pos: [sx * (w * 0.38), 0.46, -0.15],
          rot: [0, Math.PI * 0.5, 0],
        });
        batch.add(woodWarm, new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), {
          pos: [sx * 0.28, 0.50, d * 0.36],
          rot: [Math.PI * 0.46, 0, 0],
        });
      }
      break;
    }

    case 'mechanic_workbench': {
      batch.add(darkMetal, new THREE.BoxGeometry(w, 0.08, d), { pos: [0, 0.86, 0] });
      batch.add(oakLight, new THREE.BoxGeometry(w * 0.96, 0.05, d * 0.92), { pos: [0, 0.92, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(darkMetal, new THREE.BoxGeometry(0.08, 0.84, 0.08), {
            pos: [sx * (w * 0.45), 0.42, sz * (d * 0.42)],
          });
        }
      }
      // Pegboard backboard + wrenches + steel vise
      batch.add(stoneMat, new THREE.BoxGeometry(w * 0.94, h - 0.95, 0.05), {
        pos: [0, 0.95 + (h - 0.95) * 0.5, -d * 0.46],
      });
      for (let i = -3; i <= 3; i++) {
        batch.add(chromeMat, new THREE.BoxGeometry(0.035, 0.24, 0.025), {
          pos: [i * 0.22, 1.34, -d * 0.41],
          rot: [0, 0, (i % 2) * 0.08],
        });
      }
      batch.add(glazeBlue, new THREE.BoxGeometry(0.22, 0.16, 0.22), { pos: [-w * 0.34, 1.02, d * 0.24] });
      break;
    }

    case 'tool_cabinet_red': {
      batch.add(vermilion, new THREE.BoxGeometry(w, h - 0.10, d), { pos: [0, 0.10 + (h - 0.10) * 0.5, 0] });
      for (let i = 0; i < 4; i++) {
        const dy = 0.24 + i * ((h - 0.24) / 4);
        batch.add(chromeMat, new THREE.BoxGeometry(w * 0.78, 0.025, 0.035), { pos: [0, dy, d * 0.51] });
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(darkMetal, new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), {
            pos: [sx * (w * 0.38), 0.05, sz * (d * 0.36)],
            rot: [0, 0, Math.PI * 0.5],
          });
        }
      }
      break;
    }

    case 'hydraulic_car_lift': {
      const liftBlue = pool.getToon({ color: '#2563eb', layer: 'mid' });
      for (const sx of [-1, 1]) {
        batch.add(liftBlue, new THREE.BoxGeometry(0.26, h, 0.34), { pos: [sx * (w * 0.44), h * 0.5, 0] });
        batch.add(darkMetal, new THREE.BoxGeometry(0.55, 0.08, 0.55), { pos: [sx * (w * 0.44), 0.04, 0] });
        batch.add(darkMetal, new THREE.BoxGeometry(0.75, 0.10, 0.14), { pos: [sx * (w * 0.28), 0.55, 0.28] });
        batch.add(darkMetal, new THREE.BoxGeometry(0.75, 0.10, 0.14), { pos: [sx * (w * 0.28), 0.55, -0.28] });
      }
      batch.add(liftBlue, new THREE.BoxGeometry(w * 0.94, 0.16, 0.20), { pos: [0, h - 0.08, 0] });
      break;
    }

    case 'tire_stack': {
      const count = Math.max(2, Math.round(h / 0.24));
      for (let i = 0; i < count; i++) {
        batch.add(darkMetal, new THREE.TorusGeometry(w * 0.36, 0.11, 8, 14), {
          pos: [0, 0.11 + i * 0.22, 0],
          rot: [Math.PI * 0.5, 0, 0],
        });
        batch.add(chromeMat, new THREE.CylinderGeometry(w * 0.22, w * 0.22, 0.12, 10), {
          pos: [0, 0.11 + i * 0.22, 0],
        });
      }
      break;
    }

    case 'hospital_bed': {
      batch.add(chromeMat, new THREE.BoxGeometry(w, 0.10, d), { pos: [0, 0.46, 0] });
      batch.add(whiteMat, new THREE.BoxGeometry(w * 0.95, 0.16, d * 0.94), { pos: [0, 0.59, 0] });
      batch.add(glazeBlue, new THREE.BoxGeometry(w * 0.97, 0.11, d * 0.60), { pos: [0, 0.64, d * 0.16] });
      batch.add(whiteMat, new THREE.BoxGeometry(w * 0.56, 0.12, 0.34), { pos: [0, 0.72, -d * 0.30] });
      // Headboard, footboard & side rails
      batch.add(whiteMat, new THREE.BoxGeometry(w, 0.68, 0.07), { pos: [0, 0.68, -d * 0.48] });
      batch.add(whiteMat, new THREE.BoxGeometry(w, 0.48, 0.07), { pos: [0, 0.58, d * 0.48] });
      for (const sx of [-1, 1]) {
        batch.add(chromeMat, new THREE.BoxGeometry(0.04, 0.16, d * 0.55), { pos: [sx * (w * 0.49), 0.72, 0] });
        for (const sz of [-1, 1]) {
          batch.add(chromeMat, new THREE.CylinderGeometry(0.025, 0.025, 0.46, 6), {
            pos: [sx * (w * 0.44), 0.23, sz * (d * 0.44)],
          });
        }
      }
      break;
    }

    case 'iv_drip_stand': {
      batch.add(chromeMat, new THREE.CylinderGeometry(0.24, 0.26, 0.05, 6), { pos: [0, 0.05, 0] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.018, 0.022, h, 7), { pos: [0, h * 0.5, 0] });
      batch.add(chromeMat, new THREE.BoxGeometry(0.32, 0.02, 0.02), { pos: [0, h - 0.04, 0] });
      batch.add(cyanGlow, new THREE.BoxGeometry(0.11, 0.20, 0.06), { pos: [0.12, h - 0.20, 0] });
      break;
    }

    case 'medical_monitor_cart': {
      batch.add(whiteMat, new THREE.BoxGeometry(w, h * 0.58, d), { pos: [0, h * 0.32, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.84, h * 0.36, 0.12), { pos: [0, h * 0.80, -0.04] });
      const ecgScreen = pool.getToon({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.72,
        layer: 'mid',
      });
      batch.add(ecgScreen, new THREE.BoxGeometry(w * 0.74, h * 0.28, 0.03), { pos: [0, h * 0.80, 0.025] });
      break;
    }

    case 'medicine_cabinet': {
      batch.add(whiteMat, new THREE.BoxGeometry(w, h, d), { pos: [0, h * 0.5, 0] });
      batch.add(glazeBlue, new THREE.BoxGeometry(w * 0.86, h * 0.48, 0.03), { pos: [0, h * 0.70, d * 0.49] });
      // Crisp red cross medical emblem
      batch.add(vermilion, new THREE.BoxGeometry(0.24, 0.07, 0.03), { pos: [0, h * 0.28, d * 0.51] });
      batch.add(vermilion, new THREE.BoxGeometry(0.07, 0.24, 0.03), { pos: [0, h * 0.28, d * 0.51] });
      break;
    }

    case 'station_clock_pillar': {
      batch.add(darkMetal, new THREE.CylinderGeometry(0.10, 0.14, h * 0.82, 8), { pos: [0, h * 0.41, 0] });
      batch.add(brassMat, new THREE.CylinderGeometry(0.38, 0.38, 0.18, 16), {
        pos: [0, h * 0.86, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.32, 0.32, 0.20, 16), {
        pos: [0, h * 0.86, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(darkMetal, new THREE.BoxGeometry(0.03, 0.22, 0.22), { pos: [0, h * 0.90, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.18, 0.03, 0.22), { pos: [0.06, h * 0.86, 0] });
      break;
    }

    case 'ticket_kiosk': {
      batch.add(tealCloth, new THREE.BoxGeometry(w, h * 0.45, d), { pos: [0, h * 0.225, 0] });
      batch.add(glazeBlue, new THREE.BoxGeometry(w * 0.90, h * 0.38, d * 0.88), { pos: [0, h * 0.64, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(w + 0.28, 0.14, d + 0.28), { pos: [0, h - 0.10, 0] });
      batch.add(warmGlow, new THREE.BoxGeometry(w * 0.72, 0.26, 0.06), { pos: [0, h + 0.10, d * 0.50] });
      break;
    }

    case 'coral_cluster': {
      const coralPink = pool.getToon({ color: prop.colorHex ?? '#f43f5e', layer: 'mid' });
      const coralOrange = pool.getToon({ color: '#fb923c', layer: 'mid' });
      batch.add(stoneMat, new THREE.DodecahedronGeometry(w * 0.36, 0), { pos: [0, 0.24, 0], scale: [1.3, 0.65, 1.2] });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const bh = h * (0.55 + (i % 3) * 0.18);
        batch.add(i % 2 === 0 ? coralPink : coralOrange, new THREE.CylinderGeometry(0.04, 0.09, bh, 6), {
          pos: [Math.cos(ang) * w * 0.22, bh * 0.5 + 0.12, Math.sin(ang) * d * 0.22],
          rot: [Math.sin(ang) * 0.32, 0, -Math.cos(ang) * 0.32],
        });
        batch.add(i % 2 === 0 ? coralPink : coralOrange, new THREE.SphereGeometry(0.11, 7, 6), {
          pos: [Math.cos(ang) * w * 0.30, bh + 0.08, Math.sin(ang) * d * 0.30],
        });
      }
      break;
    }

    case 'giant_sea_anemone': {
      const anemMat = pool.getToon({
        color: prop.colorHex ?? '#a855f7',
        emissive: '#7e22ce',
        emissiveIntensity: 0.35,
        layer: 'mid',
      });
      batch.add(anemMat, new THREE.CylinderGeometry(w * 0.36, w * 0.44, h * 0.36, 10), { pos: [0, h * 0.18, 0] });
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        batch.add(cyanGlow, new THREE.CylinderGeometry(0.03, 0.055, h * 0.68, 6), {
          pos: [Math.cos(ang) * w * 0.26, h * 0.58, Math.sin(ang) * d * 0.26],
          rot: [Math.sin(ang) * 0.45, 0, -Math.cos(ang) * 0.45],
        });
      }
      break;
    }

    case 'kelp_forest_tuft': {
      const kelpMat = pool.getToon({ color: '#15803d', layer: 'mid' });
      const kelpTip = pool.getToon({ color: '#22c55e', layer: 'mid' });
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * (w * 0.16);
        const oz = ((i % 2) - 0.5) * (d * 0.24);
        const sh = h * (0.75 + (i % 3) * 0.12);
        batch.add(i % 2 === 0 ? kelpMat : kelpTip, new THREE.BoxGeometry(0.12, sh, 0.035), {
          pos: [ox, sh * 0.5, oz],
          rot: [0.08 * (i % 2 ? 1 : -1), i * 0.5, 0.12 * Math.sin(i)],
        });
      }
      break;
    }

    case 'sunken_treasure_chest': {
      batch.add(woodDark, new THREE.BoxGeometry(w, h * 0.62, d), { pos: [0, h * 0.31, 0] });
      batch.add(woodWarm, new THREE.CylinderGeometry(d * 0.5, d * 0.5, w, 10, 1, false, 0, Math.PI), {
        pos: [0, h * 0.62, -d * 0.08],
        rot: [-0.35, 0, Math.PI * 0.5],
      });
      batch.add(brassMat, new THREE.BoxGeometry(w + 0.04, 0.07, d + 0.04), { pos: [0, h * 0.60, 0] });
      // Glowing gold treasure mound inside chest
      batch.add(warmGlow, new THREE.DodecahedronGeometry(w * 0.30, 0), {
        pos: [0, h * 0.66, 0.04],
        scale: [1.3, 0.55, 0.9],
      });
      break;
    }

    case 'traffic_light_pole': {
      batch.add(darkMetal, new THREE.CylinderGeometry(0.065, 0.09, h, 8), { pos: [0, h * 0.5, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.95, 0.09, 0.09), { pos: [0.45, h - 0.28, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.28, 0.78, 0.24), { pos: [0.88, h - 0.58, 0] });
      batch.add(vermilion, new THREE.SphereGeometry(0.075, 8, 6), { pos: [0.88, h - 0.36, 0.12] });
      batch.add(warmGlow, new THREE.SphereGeometry(0.075, 8, 6), { pos: [0.88, h - 0.58, 0.12] });
      const greenLight = pool.getToon({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.85, layer: 'mid' });
      batch.add(greenLight, new THREE.SphereGeometry(0.075, 8, 6), { pos: [0.88, h - 0.80, 0.12] });
      break;
    }

    case 'bus_shelter_stop': {
      batch.add(darkMetal, new THREE.BoxGeometry(w, 0.10, d), { pos: [0, h - 0.05, 0] });
      batch.add(glazeBlue, new THREE.BoxGeometry(w * 0.92, h * 0.78, 0.05), { pos: [0, h * 0.45, -d * 0.46] });
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.09, h, 0.09), { pos: [sx * (w * 0.46), h * 0.5, -d * 0.44] });
      }
      batch.add(oakLight, new THREE.BoxGeometry(w * 0.72, 0.06, 0.38), { pos: [0, 0.46, -d * 0.18] });
      batch.add(warmGlow, new THREE.BoxGeometry(0.55, 0.75, 0.08), { pos: [w * 0.42, 1.15, 0] });
      break;
    }

    case 'street_coffee_kiosk': {
      batch.add(woodWarm, new THREE.BoxGeometry(w, 1.02, d), { pos: [0, 0.51, 0] });
      batch.add(cream, new THREE.BoxGeometry(w + 0.12, 0.07, d + 0.12), { pos: [0, 1.05, 0] });
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.07, h - 1.0, 0.07), { pos: [sx * (w * 0.45), 1.0 + (h - 1.0) * 0.5, -d * 0.42] });
      }
      batch.add(vermilion, new THREE.BoxGeometry(w + 0.34, 0.14, d + 0.38), {
        pos: [0, h - 0.08, 0.06],
        rot: [0.16, 0, 0],
      });
      batch.add(chromeMat, new THREE.BoxGeometry(0.42, 0.34, 0.30), { pos: [-0.28, 1.24, -0.05] });
      break;
    }

    case 'stone_fountain': {
      batch.add(stoneMat, new THREE.CylinderGeometry(w * 0.50, w * 0.54, 0.48, 12), { pos: [0, 0.24, 0] });
      batch.add(cyanGlow, new THREE.CylinderGeometry(w * 0.44, w * 0.44, 0.06, 12), { pos: [0, 0.46, 0] });
      batch.add(stoneMat, new THREE.CylinderGeometry(0.24, 0.34, h * 0.62, 10), { pos: [0, h * 0.48, 0] });
      batch.add(stoneMat, new THREE.CylinderGeometry(w * 0.26, 0.16, 0.22, 10), { pos: [0, h * 0.78, 0] });
      batch.add(cyanGlow, new THREE.ConeGeometry(0.18, 0.45, 8), { pos: [0, h * 0.96, 0] });
      break;
    }

    case 'garden_gazebo': {
      batch.add(stoneMat, new THREE.CylinderGeometry(w * 0.50, w * 0.54, 0.24, 6), { pos: [0, 0.12, 0] });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        batch.add(whiteMat, new THREE.CylinderGeometry(0.065, 0.075, h * 0.68, 7), {
          pos: [Math.cos(ang) * w * 0.42, 0.24 + h * 0.34, Math.sin(ang) * d * 0.42],
        });
      }
      batch.add(vermilion, new THREE.ConeGeometry(w * 0.58, h * 0.34, 6), { pos: [0, h * 0.85, 0] });
      batch.add(brassMat, new THREE.SphereGeometry(0.12, 7, 6), { pos: [0, h + 0.02, 0] });
      break;
    }

    case 'flower_bed_planter': {
      batch.add(stoneMat, new THREE.BoxGeometry(w, 0.36, d), { pos: [0, 0.18, 0] });
      batch.add(leafMat, new THREE.BoxGeometry(w * 0.90, 0.16, d * 0.86), { pos: [0, 0.40, 0] });
      const flowerColors = [vermilion, warmGlow, cream];
      for (let i = -2; i <= 2; i++) {
        batch.add(flowerColors[Math.abs(i) % 3]!, new THREE.SphereGeometry(0.12, 7, 5), {
          pos: [i * (w * 0.17), 0.54, ((i % 2) - 0.5) * (d * 0.26)],
        });
      }
      break;
    }

    case 'mountain_milestone': {
      batch.add(whiteMat, new THREE.BoxGeometry(w, h * 0.72, d), { pos: [0, h * 0.36, 0] });
      batch.add(vermilion, new THREE.BoxGeometry(w + 0.02, h * 0.28, d + 0.02), { pos: [0, h * 0.86, 0] });
      batch.add(stoneMat, new THREE.BoxGeometry(w * 1.35, 0.12, d * 1.35), { pos: [0, 0.06, 0] });
      break;
    }

    case 'road_guardrail_section': {
      batch.add(chromeMat, new THREE.BoxGeometry(w, 0.24, 0.10), { pos: [0, h * 0.74, 0] });
      for (let i = -2; i <= 2; i++) {
        const px = i * (w * 0.22);
        batch.add(darkMetal, new THREE.BoxGeometry(0.09, h, 0.09), { pos: [px, h * 0.5, -0.05] });
        if (i % 2 === 0) {
          batch.add(warmGlow, new THREE.BoxGeometry(0.08, 0.12, 0.04), { pos: [px, h * 0.90, 0.05] });
        }
      }
      break;
    }

    case 'scenic_overlook_railing': {
      batch.add(woodDark, new THREE.BoxGeometry(w, 0.09, 0.12), { pos: [0, h - 0.05, 0] });
      batch.add(woodWarm, new THREE.BoxGeometry(w, 0.06, 0.07), { pos: [0, h * 0.52, 0] });
      for (let i = -2; i <= 2; i++) {
        batch.add(woodDark, new THREE.BoxGeometry(0.11, h, 0.11), { pos: [i * (w * 0.24), h * 0.5, 0] });
      }
      // Coin-operated scenic telescope mounted on center post
      batch.add(chromeMat, new THREE.CylinderGeometry(0.035, 0.04, 0.35, 7), { pos: [0, h + 0.16, 0] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), {
        pos: [0, h + 0.34, 0.06],
        rot: [Math.PI * 0.5, 0, 0],
      });
      break;
    }

    default: {
      // Detailed wooden crate with trim slats instead of plain box fallback
      batch.add(woodWarm, new THREE.BoxGeometry(w, h, d), { pos: [0, h * 0.5, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.025, 0.05, d + 0.025), { pos: [0, h - 0.03, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.025, 0.05, d + 0.025), { pos: [0, 0.03, 0] });
      break;
    }
  }

  batch.flushToGroup(g, {
    namePrefix: `prop_${prop.id}_p`,
    userData: { propId: prop.id, fgOccluder: prop.fgOccluder },
  });

  g.position.set(prop.posM[0], prop.posM[1], prop.posM[2]);
  g.rotation.y = (prop.yawDeg * Math.PI) / 180;
  return g;
}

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
      colorHex: p.colorHex,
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

  const clutterZones = spec.zones.filter((z) => z.kind === 'clutter');
  const pool = spec.seedRules.clutterPool;
  let placedClutter = 0;
  const maxAttempts = spec.seedRules.clutterCount * 22;

  for (let attempt = 0; attempt < maxAttempts && placedClutter < spec.seedRules.clutterCount; attempt++) {
    if (clutterZones.length === 0 || pool.length === 0) break;
    const zone = clutterZones[Math.floor(rand() * clutterZones.length)]!;
    const item = pool[Math.floor(rand() * pool.length)]!;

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

export function buildSceneDressing(spec: SceneSpecV3, seed: number): BuiltDressing {
  const layout = computeDressingLayout(spec, seed);
  const group = new THREE.Group();
  group.name = `scene_dressing_${spec.id}`;
  const matPool = new SceneMaterialPool();

  for (const prop of layout.placedProps) {
    group.add(createCompositePropMesh(prop, matPool));
  }

  // Batched atmospheric dust motes / forest fireflies (1 single draw call instead of 42!)
  const dustRand = seededRandom(`dust:${spec.id}:${seed}`);
  const dustColor =
    spec.kind === 'forest'
      ? '#d8ff7a'
      : spec.kind === 'street'
        ? '#8ce8ff'
        : '#ffe8b8';
  const dustMat = matPool.getBasic({
    color: dustColor,
    transparent: true,
    opacity: 0.48,
  });
  dustMat.depthWrite = false;

  const dustBatch = new SceneGeometryBatcher();
  const hw = spec.dimsReal.w * 0.42;
  const hd = spec.dimsReal.d * 0.42;
  const maxY = Math.min(2.6, spec.dimsReal.h - 0.3);

  for (let i = 0; i < layout.dustCount; i++) {
    dustBatch.add(dustMat, new THREE.SphereGeometry(0.013, 4, 4), {
      pos: [
        (dustRand() * 2 - 1) * hw,
        0.5 + dustRand() * Math.max(0.5, maxY - 0.5),
        (dustRand() * 2 - 1) * hd,
      ],
    });
  }
  dustBatch.flushToGroup(group, {
    namePrefix: 'dust_motes_batched',
    userData: { isDust: true, nonColliding: true },
  });

  return {
    group,
    placedProps: layout.placedProps,
    footprints: layout.footprints,
    audit: layout.audit,
    dustCount: layout.dustCount,
    layoutHash: layout.layoutHash,
  };
}
