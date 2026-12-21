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
import { getVietnameseSignTexture } from '../builders/textures';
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

    case 'rooftop_lounge_sofa': {
      // Sleek outdoor lounge sofa with teak timber frame, plush weather cushions & accent pillows
      batch.add(woodDark, new THREE.BoxGeometry(w, 0.24, d), { pos: [0, 0.16, 0] });
      batch.add(cream, new THREE.BoxGeometry(w - 0.14, 0.18, d - 0.12), { pos: [0, 0.37, 0.04] });
      batch.add(woodDark, new THREE.BoxGeometry(w, h * 0.56, 0.14), { pos: [0, 0.24 + h * 0.28, -d * 0.44] });
      batch.add(cream, new THREE.BoxGeometry(w - 0.18, h * 0.44, 0.16), { pos: [0, 0.46 + h * 0.2, -d * 0.30] });
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.14, h * 0.58, d), { pos: [sx * (w * 0.5 - 0.07), h * 0.32, 0] });
        batch.add(tealCloth, new THREE.BoxGeometry(0.32, 0.32, 0.14), {
          pos: [sx * (w * 0.34), 0.62, -d * 0.18],
          rot: [-0.18, sx * 0.22, 0],
        });
      }
      break;
    }

    case 'rooftop_firepit_table': {
      // Contemporary stone firepit lounge table with glowing amber flame coals
      batch.add(stoneMat, new THREE.BoxGeometry(w, h * 0.72, d), { pos: [0, h * 0.36, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.62, 0.08, d * 0.62), { pos: [0, h * 0.74, 0] });
      batch.add(flameMat, new THREE.ConeGeometry(w * 0.16, 0.26, 7), { pos: [0, h * 0.88, 0] });
      batch.add(warmGlow, new THREE.DodecahedronGeometry(w * 0.12, 0), { pos: [-0.14, h * 0.81, 0.08] });
      batch.add(warmGlow, new THREE.DodecahedronGeometry(w * 0.11, 0), { pos: [0.15, h * 0.80, -0.06] });
      break;
    }

    case 'dojo_weapon_rack': {
      // Traditional martial arts weapon stand holding bo staffs, guandao polearm & wooden swords
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.08, h, 0.08), { pos: [sx * (w * 0.42), h * 0.5, 0] });
        batch.add(woodDark, new THREE.BoxGeometry(0.10, 0.08, d), { pos: [sx * (w * 0.42), 0.04, 0] });
      }
      for (const ry of [0.35, 0.88, 1.38]) {
        batch.add(woodWarm, new THREE.BoxGeometry(w * 0.92, 0.055, 0.06), { pos: [0, ry, 0] });
      }
      // Horizontal staff, wooden sword, and gleaming spear resting across rack
      batch.add(oakLight, new THREE.CylinderGeometry(0.022, 0.022, w * 1.08, 8), {
        pos: [0, 1.44, 0.04],
        rot: [0, 0, Math.PI * 0.5],
      });
      batch.add(woodWarm, new THREE.BoxGeometry(w * 0.78, 0.045, 0.028), { pos: [-0.05, 0.94, 0.04] });
      batch.add(brassMat, new THREE.BoxGeometry(0.04, 0.11, 0.06), { pos: [w * 0.22, 0.94, 0.04] });
      batch.add(chromeMat, new THREE.ConeGeometry(0.042, 0.26, 6), {
        pos: [w * 0.52, 0.42, 0.04],
        rot: [0, 0, -Math.PI * 0.5],
      });
      batch.add(woodDark, new THREE.CylinderGeometry(0.02, 0.02, w * 0.95, 8), {
        pos: [-0.04, 0.42, 0.04],
        rot: [0, 0, Math.PI * 0.5],
      });
      break;
    }

    case 'wooden_training_dummy': {
      // Classic Wing Chun Muk Yan Jong wooden training dummy with staggered arms & lower leg
      batch.add(woodDark, new THREE.BoxGeometry(w * 0.9, 0.09, d * 0.9), { pos: [0, 0.045, 0] });
      batch.add(woodWarm, new THREE.CylinderGeometry(0.13, 0.14, h * 0.92, 12), { pos: [0, h * 0.50, 0] });
      // Two upper peg arms + middle arm + bent lower leg
      batch.add(oakLight, new THREE.CylinderGeometry(0.026, 0.032, 0.42, 8), {
        pos: [-0.09, h * 0.76, 0.22],
        rot: [Math.PI * 0.5, 0, 0.14],
      });
      batch.add(oakLight, new THREE.CylinderGeometry(0.026, 0.032, 0.42, 8), {
        pos: [0.09, h * 0.73, 0.22],
        rot: [Math.PI * 0.5, 0, -0.14],
      });
      batch.add(oakLight, new THREE.CylinderGeometry(0.028, 0.034, 0.38, 8), {
        pos: [0, h * 0.58, 0.20],
        rot: [Math.PI * 0.52, 0, 0],
      });
      batch.add(woodDark, new THREE.BoxGeometry(0.075, 0.075, 0.34), { pos: [0, h * 0.34, 0.18], rot: [0.32, 0, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(0.075, 0.36, 0.075), { pos: [0, h * 0.18, 0.30] });
      break;
    }

    case 'dojo_taiko_drum': {
      // Ceremonial vermilion martial arts war drum on crossed timber trestle
      for (const sx of [-1, 1]) {
        batch.add(woodDark, new THREE.BoxGeometry(0.08, h * 0.72, 0.08), {
          pos: [sx * 0.28, h * 0.34, 0],
          rot: [0, 0, sx * 0.24],
        });
      }
      batch.add(vermilion, new THREE.CylinderGeometry(w * 0.42, w * 0.42, d * 0.74, 14), {
        pos: [0, h * 0.64, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(cream, new THREE.CylinderGeometry(w * 0.39, w * 0.39, d * 0.78, 14), {
        pos: [0, h * 0.64, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(brassMat, new THREE.TorusGeometry(w * 0.41, 0.025, 6, 14), {
        pos: [0, h * 0.64, d * 0.34],
      });
      break;
    }

    case 'heavy_punching_bag': {
      // Heavy leather boxing bag suspended on steel tripod/gallows stand
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.92, 0.08, d * 0.92), { pos: [0, 0.04, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.09, h, 0.09), { pos: [0, h * 0.5, -d * 0.36] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.09, 0.09, d * 0.54), { pos: [0, h - 0.06, -d * 0.12] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), { pos: [0, h - 0.28, d * 0.08] });
      const bagLeather = pool.getToon({ color: '#8f1d1d', layer: 'mid' });
      batch.add(bagLeather, new THREE.CylinderGeometry(0.19, 0.19, 1.22, 12), { pos: [0, h - 1.08, d * 0.08] });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.195, 0.195, 0.12, 12), { pos: [0, h - 0.55, d * 0.08] });
      break;
    }

    case 'dumbbell_rack': {
      // Two-tier steel gym dumbbell rack stocked with chrome & iron weight pairs
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.08, h, d * 0.85), { pos: [sx * (w * 0.46), h * 0.5, 0] });
      }
      for (const ty of [0.36, 0.78]) {
        batch.add(darkMetal, new THREE.BoxGeometry(w * 0.96, 0.06, d * 0.72), { pos: [0, ty, 0] });
        for (let i = -2; i <= 2; i++) {
          const dx = i * (w * 0.17);
          const plateR = 0.075 + Math.abs(i) * 0.012;
          batch.add(chromeMat, new THREE.CylinderGeometry(0.018, 0.018, 0.28, 7), {
            pos: [dx, ty + plateR + 0.02, 0],
            rot: [Math.PI * 0.5, 0, 0],
          });
          for (const sz of [-0.11, 0.11]) {
            batch.add(darkMetal, new THREE.CylinderGeometry(plateR, plateR, 0.055, 8), {
              pos: [dx, ty + plateR + 0.02, sz],
              rot: [Math.PI * 0.5, 0, 0],
            });
          }
        }
      }
      break;
    }

    case 'boxing_ring_corner_post': {
      // Padded boxing ring steel corner turnbuckle post with colored corner cushion
      const padMat = pool.getToon({ color: prop.colorHex ?? '#dc2626', layer: 'mid' });
      batch.add(darkMetal, new THREE.CylinderGeometry(0.075, 0.09, h, 10), { pos: [0, h * 0.5, 0] });
      batch.add(padMat, new THREE.CylinderGeometry(0.11, 0.11, h * 0.78, 10), { pos: [0, h * 0.56, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.72, 0.12, d * 0.72), { pos: [0, 0.06, 0] });
      for (const ry of [0.55, 0.92, 1.28]) {
        batch.add(chromeMat, new THREE.TorusGeometry(0.125, 0.018, 6, 10), {
          pos: [0, ry, 0],
          rot: [Math.PI * 0.5, 0, 0],
        });
      }
      break;
    }

    case 'gym_weight_bench': {
      // Barbell bench press frame with padded bench, upright rack & loaded Olympic barbell
      batch.add(darkMetal, new THREE.BoxGeometry(w * 0.85, 0.06, 0.10), { pos: [0, 0.24, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.08, 0.44, d * 0.75), { pos: [-w * 0.36, 0.22, 0] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.08, h * 1.05, 0.08), { pos: [w * 0.36, h * 0.52, -d * 0.34] });
      batch.add(darkMetal, new THREE.BoxGeometry(0.08, h * 1.05, 0.08), { pos: [w * 0.36, h * 0.52, d * 0.34] });
      batch.add(vermilion, new THREE.BoxGeometry(w * 0.78, 0.09, 0.32), { pos: [-0.04, 0.46, 0] });
      // Loaded barbell across uprights
      batch.add(chromeMat, new THREE.CylinderGeometry(0.018, 0.018, d * 1.42, 8), {
        pos: [w * 0.36, h * 0.94, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      for (const sz of [-1, 1]) {
        batch.add(darkMetal, new THREE.CylinderGeometry(0.19, 0.19, 0.06, 10), {
          pos: [w * 0.36, h * 0.94, sz * d * 0.54],
          rot: [Math.PI * 0.5, 0, 0],
        });
      }
      break;
    }

    case 'imperial_dragon_screen': {
      // Grand lacquered vermilion & gold imperial palace folding screen behind throne terrace
      batch.add(stoneMat, new THREE.BoxGeometry(w * 1.04, 0.24, d * 1.5), { pos: [0, 0.12, 0] });
      batch.add(vermilion, new THREE.BoxGeometry(w, h - 0.32, 0.14), { pos: [0, 0.24 + (h - 0.32) * 0.5, 0] });
      batch.add(brassMat, new THREE.BoxGeometry(w * 0.92, h * 0.74, 0.17), { pos: [0, h * 0.52, 0] });
      // Sculpted golden imperial medallion & cloud crest
      batch.add(warmGlow, new THREE.CylinderGeometry(0.55, 0.55, 0.21, 14), {
        pos: [0, h * 0.56, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(vermilion, new THREE.BoxGeometry(w * 1.08, 0.16, d * 0.92), { pos: [0, h - 0.08, 0] });
      batch.add(brassMat, new THREE.ConeGeometry(0.14, 0.32, 6), { pos: [-w * 0.52, h + 0.12, 0] });
      batch.add(brassMat, new THREE.ConeGeometry(0.14, 0.32, 6), { pos: [w * 0.52, h + 0.12, 0] });
      break;
    }

    case 'imperial_banner_stand': {
      // Royal vermilion & gold ceremonial palace banner pole on stone plinth
      batch.add(stoneMat, new THREE.BoxGeometry(w * 0.85, 0.32, d * 0.85), { pos: [0, 0.16, 0] });
      batch.add(woodDark, new THREE.CylinderGeometry(0.04, 0.05, h, 8), { pos: [0, h * 0.5, 0] });
      batch.add(brassMat, new THREE.SphereGeometry(0.09, 8, 6), { pos: [0, h + 0.04, 0] });
      batch.add(brassMat, new THREE.BoxGeometry(w * 0.92, 0.05, 0.05), { pos: [0, h - 0.28, 0] });
      batch.add(vermilion, new THREE.BoxGeometry(w * 0.82, h * 0.54, 0.04), { pos: [0, h - 0.32 - h * 0.27, 0.03] });
      batch.add(brassMat, new THREE.BoxGeometry(w * 0.62, 0.12, 0.055), { pos: [0, h - 0.58, 0.03] });
      break;
    }

    case 'holo_research_pod': {
      // Futuristic holographic control console with floating glowing cyan data core
      batch.add(darkMetal, new THREE.BoxGeometry(w, 0.88, d), { pos: [0, 0.44, 0] });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.94, 0.08, d * 0.92), { pos: [0, 0.92, 0] });
      batch.add(screenMat, new THREE.BoxGeometry(w * 0.78, 0.05, d * 0.56), {
        pos: [0, 0.96, 0.06],
        rot: [0.18, 0, 0],
      });
      // Floating holographic projector rings & glowing crystal core
      batch.add(cyanGlow, new THREE.OctahedronGeometry(0.24, 0), { pos: [0, 1.32, -0.05] });
      batch.add(cyanGlow, new THREE.TorusGeometry(0.36, 0.022, 6, 16), {
        pos: [0, 1.32, -0.05],
        rot: [Math.PI * 0.36, 0.3, 0],
      });
      batch.add(warmGlow, new THREE.TorusGeometry(0.26, 0.018, 6, 14), {
        pos: [0, 1.32, -0.05],
        rot: [-Math.PI * 0.28, 0.5, 0],
      });
      break;
    }

    case 'sci_fi_cryo_pod': {
      // Vertical futuristic specimen/energy containment cylinder with glowing cyan core
      batch.add(darkMetal, new THREE.CylinderGeometry(w * 0.48, w * 0.52, 0.36, 12), { pos: [0, 0.18, 0] });
      batch.add(darkMetal, new THREE.CylinderGeometry(w * 0.50, w * 0.48, 0.30, 12), { pos: [0, h - 0.15, 0] });
      batch.add(cyanGlow, new THREE.CylinderGeometry(w * 0.32, w * 0.32, h - 0.64, 12), { pos: [0, h * 0.5, 0] });
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        batch.add(chromeMat, new THREE.CylinderGeometry(0.032, 0.032, h - 0.48, 7), {
          pos: [Math.cos(ang) * w * 0.42, h * 0.5, Math.sin(ang) * d * 0.42],
        });
      }
      batch.add(warmGlow, new THREE.TorusGeometry(w * 0.44, 0.024, 6, 14), {
        pos: [0, 0.38, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      break;
    }

    case 'tech_server_rack': {
      // High-density AI server cabinet with cyan/amber LED status strips
      batch.add(darkMetal, new THREE.BoxGeometry(w, h, d), { pos: [0, h * 0.5, 0] });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.94, h * 0.94, 0.04), { pos: [0, h * 0.5, d * 0.49] });
      for (let r = 0; r < 6; r++) {
        const ry = 0.28 + r * ((h - 0.48) / 5);
        batch.add(r % 2 === 0 ? cyanGlow : warmGlow, new THREE.BoxGeometry(w * 0.72, 0.045, 0.05), {
          pos: [0, ry, d * 0.51],
        });
      }
      break;
    }

    case 'tra_da_stall_meocam': {
      // Authentic Vietnamese sidewalk iced-tea stall featuring prominent "TRÀ ĐÁ MÉO CAM" overhead signboard,
      // striped tarp awning, glass snack cabinet (hướng dương, kẹo lạc), green Rạng Đông thermos,
      // ceramic teapot (ấm tích), iced-tea pitcher, blue ice cooler (thùng đá) & 20L water jug underneath.
      const orangeAccent = pool.getToon({ color: '#ea580c', layer: 'mid' });
      const tarpBlue = pool.getToon({ color: '#1d4ed8', layer: 'mid' });
      const tarpRed = pool.getToon({ color: '#dc2626', layer: 'mid' });
      const thermosGreen = pool.getToon({ color: '#15803d', layer: 'mid' });
      const coolerBlue = pool.getToon({ color: '#2563eb', layer: 'mid' });
      const waterJugTint = pool.getToon({ color: '#7dd3fc', transparent: true, opacity: 0.56, layer: 'mid' });
      const glassTint = pool.getToon({ color: '#d8f3f7', transparent: true, opacity: 0.46, layer: 'mid' });
      const amberTea = pool.getToon({ color: '#b45309', layer: 'mid' });
      const limeGreen = pool.getToon({ color: '#65a30d', layer: 'mid' });

      // Main wooden sidewalk counter + lower storage shelf + apron panel
      batch.add(woodWarm, new THREE.BoxGeometry(w * 0.92, 0.06, d * 0.76), { pos: [0, 0.78, 0] });
      batch.add(woodDark, new THREE.BoxGeometry(w * 0.86, 0.045, d * 0.66), { pos: [0, 0.12, 0] });
      batch.add(woodWarm, new THREE.BoxGeometry(w * 0.88, 0.46, 0.04), { pos: [0, 0.54, d * 0.34] });
      batch.add(orangeAccent, new THREE.BoxGeometry(w * 0.84, 0.13, 0.055), { pos: [0, 0.66, d * 0.35] });

      // Iconic blue plastic insulated ice cooler box (thùng đá) & 20L drinking water jug under counter
      batch.add(coolerBlue, new THREE.BoxGeometry(0.46, 0.36, 0.36), { pos: [-w * 0.24, 0.32, -0.02] });
      batch.add(whiteMat, new THREE.BoxGeometry(0.49, 0.055, 0.39), { pos: [-w * 0.24, 0.52, -0.02] });
      batch.add(waterJugTint, new THREE.CylinderGeometry(0.135, 0.135, 0.36, 12), { pos: [w * 0.22, 0.32, -0.04] });
      batch.add(coolerBlue, new THREE.CylinderGeometry(0.055, 0.085, 0.07, 10), { pos: [w * 0.22, 0.53, -0.04] });

      // 4 steel canopy support poles resting firmly on y = 0 (terminating cleanly at canopy roof height)
      const canopyH = h * 0.78;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(darkMetal, new THREE.CylinderGeometry(0.026, 0.028, canopyH, 8), {
            pos: [sx * (w * 0.44), canopyH * 0.5, sz * (d * 0.36)],
          });
        }
      }

      // Striped blue & red Vietnamese street tarp awning (sloped gently forward, ending cleanly BEHIND & BELOW signboard)
      const stripeCount = 6;
      const stripeW = (w * 1.02) / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        const sx = -w * 0.51 + stripeW * (i + 0.5);
        batch.add(i % 2 === 0 ? tarpBlue : tarpRed, new THREE.BoxGeometry(stripeW - 0.008, 0.036, d * 0.86), {
          pos: [sx, canopyH + 0.02, -0.04],
          rot: [0.08, 0, 0],
        });
      }

      // Aluminum-framed glass snack cabinet on left half of counter (hướng dương, kẹo lạc, thuốc lá)
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.40, 0.028, d * 0.46), { pos: [-w * 0.22, 0.824, -0.02] });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.40, 0.024, d * 0.44), { pos: [-w * 0.22, 1.11, -0.02] });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.40, 0.028, d * 0.46), { pos: [-w * 0.22, 1.38, -0.02] });
      batch.add(glassTint, new THREE.BoxGeometry(w * 0.38, 0.52, d * 0.44), { pos: [-w * 0.22, 1.10, -0.02] });
      // Inside jars (roasted sunflower seeds, peanut brittle, snacks)
      batch.add(orangeAccent, new THREE.CylinderGeometry(0.075, 0.075, 0.22, 9), { pos: [-w * 0.32, 0.95, -0.02] });
      batch.add(cream, new THREE.CylinderGeometry(0.075, 0.075, 0.20, 9), { pos: [-w * 0.14, 0.94, -0.02] });
      batch.add(vermilion, new THREE.BoxGeometry(0.14, 0.14, 0.12), { pos: [-w * 0.29, 1.20, -0.02] });
      batch.add(thermosGreen, new THREE.BoxGeometry(0.13, 0.12, 0.12), { pos: [-w * 0.14, 1.19, -0.02] });

      // Iconic green Rạng Đông thermos (phích nước nóng) + white ceramic teapot (ấm tích) + iced-tea pitcher on right half
      batch.add(thermosGreen, new THREE.CylinderGeometry(0.074, 0.084, 0.36, 10), { pos: [w * 0.12, 0.99, -0.08] });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.054, 0.072, 0.07, 10), { pos: [w * 0.12, 1.20, -0.08] });
      // White ceramic teapot (ấm tích ủ trà xanh)
      batch.add(whiteMat, new THREE.CylinderGeometry(0.072, 0.082, 0.19, 10), { pos: [w * 0.26, 0.905, -0.08] });
      batch.add(orangeAccent, new THREE.CylinderGeometry(0.068, 0.068, 0.025, 10), { pos: [w * 0.26, 1.01, -0.08] });
      // Large iced-tea pitcher (ca trà đá) + fresh lime saucer
      batch.add(amberTea, new THREE.CylinderGeometry(0.088, 0.08, 0.26, 10), { pos: [w * 0.35, 0.94, 0.09] });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.092, 0.092, 0.026, 10), { pos: [w * 0.35, 1.08, 0.09] });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.07, 0.055, 0.016, 10), { pos: [w * 0.04, 0.818, 0.06] });
      batch.add(limeGreen, new THREE.SphereGeometry(0.024, 7, 6), { pos: [w * 0.03, 0.84, 0.05] });
      batch.add(limeGreen, new THREE.SphereGeometry(0.022, 7, 6), { pos: [w * 0.06, 0.838, 0.08] });
      // Plastic basket tray with stacked ribbed tea glasses
      batch.add(coolerBlue, new THREE.BoxGeometry(0.32, 0.045, 0.16), { pos: [w * 0.16, 0.832, 0.18] });
      for (let i = 0; i < 3; i++) {
        batch.add(glassTint, new THREE.CylinderGeometry(0.036, 0.03, 0.095, 8), {
          pos: [w * 0.07 + i * 0.09, 0.895, 0.18],
        });
      }
      // Warm hanging street stall tungsten bulb under awning
      batch.add(darkMetal, new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), { pos: [0, canopyH - 0.10, d * 0.14] });
      batch.add(warmGlow, new THREE.SphereGeometry(0.06, 8, 7), { pos: [0, canopyH - 0.20, d * 0.14] });

      // Overhead marquee signboard ("TRÀ ĐÁ MÉO CAM") mounted cleanly ABOVE the front roofline with steel posts — zero tarp clipping!
      const signW = w * 0.94;
      const signH = 0.56;
      const signY = canopyH + 0.06 + signH * 0.5;
      const signZ = d * 0.42;
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.CylinderGeometry(0.022, 0.022, 0.30, 8), {
          pos: [sx * (w * 0.44), canopyH + 0.12, d * 0.36],
        });
      }
      batch.add(orangeAccent, new THREE.BoxGeometry(signW + 0.06, signH + 0.06, 0.065), {
        pos: [0, signY, signZ],
      });

      const stallSignTex = getVietnameseSignTexture({
        id: 'tra_da_meo_cam_overhead',
        badge: '★ QUÁN VỈA HÈ ★',
        title: 'TRÀ ĐÁ MÉO CAM',
        subtitle: 'Trà đá · Nhân trần · Hướng dương',
        bgHex: '#fff4d6',
        borderHex: '#d9531e',
        textHex: '#c2410c',
        subHex: '#155e36',
        accentHex: '#ea580c',
        canvasWidth: 1024,
        canvasHeight: 256,
      });
      const stallSignMat = new THREE.MeshBasicMaterial({ map: stallSignTex });
      const stallSignFront = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), stallSignMat);
      stallSignFront.name = `prop_${prop.id}_sign_front`;
      stallSignFront.position.set(0, signY, signZ + 0.042);
      stallSignFront.userData = {
        propId: prop.id,
        signTitle: 'TRÀ ĐÁ MÉO CAM',
        fgOccluder: prop.fgOccluder,
      };
      g.add(stallSignFront);
      break;
    }

    case 'tra_da_sign_aframe': {
      // Sidewalk A-frame standee sign ("TRÀ ĐÁ MÉO CAM") with true portrait proportion & flush normal-offset faces
      const orangeFrame = pool.getToon({ color: '#ea580c', layer: 'mid' });
      const boardW = w * 0.90;
      const boardH = h * 0.72;
      const tilt = 0.17;
      const faceOut = 0.026;
      // Left & right A-frame metal legs
      for (const sx of [-1, 1]) {
        batch.add(darkMetal, new THREE.BoxGeometry(0.04, h, 0.04), {
          pos: [sx * (w * 0.46), h * 0.5, d * 0.22],
          rot: [-tilt, 0, 0],
        });
        batch.add(darkMetal, new THREE.BoxGeometry(0.04, h, 0.04), {
          pos: [sx * (w * 0.46), h * 0.5, -d * 0.22],
          rot: [tilt, 0, 0],
        });
      }
      // Front and back sign backing panels
      batch.add(orangeFrame, new THREE.BoxGeometry(boardW + 0.04, boardH + 0.04, 0.04), {
        pos: [0, h * 0.58, d * 0.19],
        rot: [-tilt, 0, 0],
      });
      batch.add(orangeFrame, new THREE.BoxGeometry(boardW + 0.04, boardH + 0.04, 0.04), {
        pos: [0, h * 0.58, -d * 0.19],
        rot: [tilt, 0, 0],
      });

      const aframeTex = getVietnameseSignTexture({
        id: 'tra_da_meo_cam_aframe',
        badge: 'QUÁN VỈA HÈ',
        title: 'TRÀ ĐÁ MÉO CAM',
        subtitle: 'Trà Đá 5K · Hướng Dương · Nhân Trần',
        bgHex: '#fff6de',
        borderHex: '#c2410c',
        textHex: '#b91c1c',
        subHex: '#166534',
        accentHex: '#f97316',
        canvasWidth: 512,
        canvasHeight: 640,
      });
      const aframeMat = new THREE.MeshBasicMaterial({ map: aframeTex });

      const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), aframeMat);
      frontFace.name = `prop_${prop.id}_sign_front`;
      frontFace.position.set(0, h * 0.58 + faceOut * Math.sin(tilt), d * 0.19 + faceOut * Math.cos(tilt));
      frontFace.rotation.x = -tilt;
      frontFace.userData = { propId: prop.id, signTitle: 'TRÀ ĐÁ MÉO CAM', fgOccluder: prop.fgOccluder };
      g.add(frontFace);

      const backFace = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), aframeMat.clone());
      backFace.name = `prop_${prop.id}_sign_back`;
      backFace.position.set(0, h * 0.58 + faceOut * Math.sin(tilt), -d * 0.19 - faceOut * Math.cos(tilt));
      backFace.rotation.set(tilt, Math.PI, 0);
      backFace.userData = { propId: prop.id, signTitle: 'TRÀ ĐÁ MÉO CAM', fgOccluder: prop.fgOccluder };
      g.add(backFace);
      break;
    }

    case 'tra_da_plastic_set': {
      // Iconic Vietnamese sidewalk iced-tea cluster: low plastic tea table (blue/red/teal), 4 low red/blue plastic stools,
      // iced tea glasses with ice cubes, sunflower-seed plate, green tissue box & mini shell trash basket!
      const tableMat = pool.getToon({ color: prop.colorHex ?? '#2563eb', layer: 'mid' });
      const plasticBlue = pool.getToon({ color: '#2563eb', layer: 'mid' });
      const plasticRed = pool.getToon({ color: '#dc2626', layer: 'mid' });
      const teaAmber = pool.getToon({ color: '#ca8a04', layer: 'mid' });
      const plateYellow = pool.getToon({ color: '#eab308', layer: 'mid' });
      const tissueGreen = pool.getToon({ color: '#16a34a', layer: 'mid' });

      const tableH = Math.min(0.44, h * 0.85);
      // Low plastic table in center
      batch.add(tableMat, new THREE.BoxGeometry(0.56, 0.04, 0.44), { pos: [0, tableH, 0] });
      for (const sx of [-0.23, 0.23]) {
        for (const sz of [-0.17, 0.17]) {
          batch.add(tableMat, new THREE.CylinderGeometry(0.022, 0.018, tableH, 6), {
            pos: [sx, tableH * 0.5, sz],
          });
        }
      }
      // 2 iced tea glasses with ice cubes + yellow sunflower seed plate + green napkin box on top
      batch.add(teaAmber, new THREE.CylinderGeometry(0.036, 0.03, 0.10, 8), { pos: [-0.14, tableH + 0.07, 0.06] });
      batch.add(whiteMat, new THREE.BoxGeometry(0.032, 0.024, 0.032), { pos: [-0.14, tableH + 0.125, 0.06] });
      batch.add(teaAmber, new THREE.CylinderGeometry(0.036, 0.03, 0.10, 8), { pos: [0.14, tableH + 0.07, -0.05] });
      batch.add(whiteMat, new THREE.BoxGeometry(0.03, 0.022, 0.03), { pos: [0.14, tableH + 0.122, -0.05] });
      batch.add(plateYellow, new THREE.CylinderGeometry(0.095, 0.075, 0.02, 10), { pos: [0.02, tableH + 0.03, 0.02] });
      batch.add(darkMetal, new THREE.ConeGeometry(0.06, 0.04, 7), { pos: [0.02, tableH + 0.055, 0.02] });
      batch.add(tissueGreen, new THREE.BoxGeometry(0.11, 0.06, 0.08), { pos: [-0.12, tableH + 0.05, -0.11] });
      // Mini plastic sidewalk trash basket for sunflower seed shells tucked under table edge
      batch.add(plasticBlue, new THREE.CylinderGeometry(0.095, 0.072, 0.18, 9), { pos: [0.05, 0.09, 0.04] });

      // 4 iconic low Vietnamese plastic stools arranged naturally around table (flush at y = 0)
      const stoolAngles = [0.22, 1.78, 3.32, 4.92];
      stoolAngles.forEach((ang, idx) => {
        const sx = Math.cos(ang) * (w * 0.36);
        const sz = Math.sin(ang) * (d * 0.36);
        const stoolMat = idx % 2 === 0 ? plasticRed : plasticBlue;
        batch.add(stoolMat, new THREE.BoxGeometry(0.28, 0.032, 0.28), { pos: [sx, 0.26, sz], rot: [0, ang, 0] });
        for (const lx of [-0.11, 0.11]) {
          for (const lz of [-0.11, 0.11]) {
            batch.add(stoolMat, new THREE.CylinderGeometry(0.018, 0.015, 0.26, 6), {
              pos: [sx + lx, 0.13, sz + lz],
            });
          }
        }
      });
      break;
    }

    case 'plastic_stool_stack': {
      // Iconic nested stack of red & blue Vietnamese sidewalk plastic stools
      const plasticRed = pool.getToon({ color: '#dc2626', layer: 'mid' });
      const plasticBlue = pool.getToon({ color: '#2563eb', layer: 'mid' });
      const count = 5;
      for (let i = 0; i < count; i++) {
        const sy = 0.24 + i * ((h - 0.32) / Math.max(1, count - 1));
        const mat = i % 2 === 0 ? plasticRed : plasticBlue;
        batch.add(mat, new THREE.BoxGeometry(w * 0.72, 0.04, d * 0.72), { pos: [0, sy, 0] });
        if (i === 0) {
          for (const lx of [-w * 0.28, w * 0.28]) {
            for (const lz of [-d * 0.28, d * 0.28]) {
              batch.add(mat, new THREE.CylinderGeometry(0.022, 0.018, 0.25, 6), {
                pos: [lx, 0.125, lz],
              });
            }
          }
        }
      }
      break;
    }

    case 'vn_vintage_scooter': {
      // Classic Vietnamese Dream / Super Cub motorbike parked by the curb
      const maroonPaint = pool.getToon({ color: prop.colorHex ?? '#7f1d1d', layer: 'mid' });
      const seatLeather = pool.getToon({ color: '#451a03', layer: 'mid' });
      const tireR = 0.27;
      // Front & rear wheels + chrome hubs
      for (const wz of [-d * 0.34, d * 0.34]) {
        batch.add(darkMetal, new THREE.TorusGeometry(tireR, 0.055, 8, 16), {
          pos: [0, tireR + 0.04, wz],
          rot: [0, Math.PI * 0.5, 0],
        });
        batch.add(chromeMat, new THREE.CylinderGeometry(0.08, 0.08, 0.09, 10), {
          pos: [0, tireR + 0.04, wz],
          rot: [0, 0, Math.PI * 0.5],
        });
      }
      // Step-through chassis frame + engine block + exhaust
      batch.add(maroonPaint, new THREE.BoxGeometry(0.24, 0.26, d * 0.56), { pos: [0, 0.52, -0.04] });
      batch.add(chromeMat, new THREE.BoxGeometry(0.26, 0.22, 0.28), { pos: [0, 0.34, 0.04] });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.032, 0.036, 0.72, 8), {
        pos: [0.16, 0.28, -0.18],
        rot: [Math.PI * 0.48, 0, 0],
      });
      // Iconic white/cream Vietnamese Cub/Dream leg shield fairing (yếm xe)
      batch.add(cream, new THREE.BoxGeometry(0.48, 0.54, 0.08), { pos: [0, 0.62, d * 0.24], rot: [-0.22, 0, 0] });
      // Front fork, handlebars, headlamp & twin mirrors
      batch.add(maroonPaint, new THREE.CylinderGeometry(0.042, 0.045, 0.72, 8), {
        pos: [0, 0.72, d * 0.32],
        rot: [-0.22, 0, 0],
      });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.02, 0.02, 0.68, 8), {
        pos: [0, h * 0.90, d * 0.29],
        rot: [0, 0, Math.PI * 0.5],
      });
      batch.add(warmGlow, new THREE.CylinderGeometry(0.075, 0.065, 0.08, 10), {
        pos: [0, h * 0.88, d * 0.35],
        rot: [Math.PI * 0.5, 0, 0],
      });
      // Stitched double leather seat & rear rack
      batch.add(seatLeather, new THREE.BoxGeometry(0.28, 0.12, 0.64), { pos: [0, 0.72, -0.16] });
      batch.add(chromeMat, new THREE.BoxGeometry(0.26, 0.035, 0.28), { pos: [0, 0.71, -0.58] });
      break;
    }

    case 'vn_pho_noodle_cart': {
      // Classic Vietnamese pho display cart (tủ phở inox + nồi nước dùng bốc khói + biển PHỞ GIA TRUYỀN)
      const glassTint = pool.getToon({ color: '#e0f2fe', transparent: true, opacity: 0.44, layer: 'mid' });
      const beefRed = pool.getToon({ color: '#991b1b', layer: 'mid' });
      const herbGreen = pool.getToon({ color: '#16a34a', layer: 'mid' });
      const steamMat = pool.getToon({ color: '#f8fafc', transparent: true, opacity: 0.52, layer: 'mid' });

      // Brushed stainless-steel counter base + corner legs
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.96, 0.86, d * 0.88), { pos: [0, 0.48, 0] });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(darkMetal, new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), {
            pos: [sx * (w * 0.44), 0.06, sz * (d * 0.38)],
          });
        }
      }
      // Left upper glass pho display cabinet with bowls, beef & green onions
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.54, 0.04, d * 0.76), { pos: [-w * 0.20, 1.72, 0] });
      batch.add(glassTint, new THREE.BoxGeometry(w * 0.52, 0.78, d * 0.72), { pos: [-w * 0.20, 1.32, 0] });
      // Stacked ceramic pho bowls & ingredients inside cabinet
      for (let i = 0; i < 4; i++) {
        batch.add(whiteMat, new THREE.CylinderGeometry(0.09, 0.06, 0.075, 10), {
          pos: [-w * 0.34, 0.96 + i * 0.072, 0.06],
        });
      }
      batch.add(beefRed, new THREE.BoxGeometry(0.24, 0.14, 0.22), { pos: [-w * 0.12, 1.02, 0.04] });
      batch.add(herbGreen, new THREE.BoxGeometry(0.22, 0.10, 0.22), { pos: [-w * 0.12, 1.36, 0.04] });

      // Right giant stainless-steel simmering broth cauldron (nồi nước dùng) + rising steam puffs
      batch.add(chromeMat, new THREE.CylinderGeometry(0.26, 0.26, 0.56, 14), { pos: [w * 0.28, 1.18, 0] });
      batch.add(darkMetal, new THREE.TorusGeometry(0.265, 0.018, 6, 14), {
        pos: [w * 0.28, 1.46, 0],
        rot: [Math.PI * 0.5, 0, 0],
      });
      for (let i = 0; i < 3; i++) {
        batch.add(steamMat, new THREE.SphereGeometry(0.08 + i * 0.025, 7, 6), {
          pos: [w * 0.28 + (i - 1) * 0.05, 1.62 + i * 0.15, 0],
        });
      }

      // Header signboard frame ("PHỞ GIA TRUYỀN")
      const signW = w * 0.88;
      const signH = 0.42;
      const signY = h - 0.20;
      const signZ = d * 0.40;
      batch.add(vermilion, new THREE.BoxGeometry(signW + 0.06, signH + 0.06, 0.07), {
        pos: [0, signY, signZ],
      });
      const phoSignTex = getVietnameseSignTexture({
        id: 'pho_gia_truyen_cart',
        title: 'PHỞ GIA TRUYỀN',
        subtitle: 'Phở Bò Tái · Chín · Gầu · Quẩy',
        bgHex: '#b91c1c',
        borderHex: '#facc15',
        textHex: '#fef08a',
        subHex: '#ffffff',
        accentHex: '#eab308',
      });
      const phoSignMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(signW, signH),
        new THREE.MeshBasicMaterial({ map: phoSignTex })
      );
      phoSignMesh.name = `prop_${prop.id}_sign_front`;
      phoSignMesh.position.set(0, signY, signZ + 0.052);
      phoSignMesh.userData = { propId: prop.id, signTitle: 'PHỞ GIA TRUYỀN', fgOccluder: prop.fgOccluder };
      g.add(phoSignMesh);
      break;
    }

    case 'vn_inox_dining_set': {
      // Iconic Vietnamese stainless-steel folding dining table (bàn inox) + 2 stools + condiment set
      const plasticRed = pool.getToon({ color: '#dc2626', layer: 'mid' });
      const plasticBlue = pool.getToon({ color: '#2563eb', layer: 'mid' });
      batch.add(chromeMat, new THREE.BoxGeometry(w * 0.84, 0.04, d * 0.68), { pos: [0, h - 0.02, 0] });
      for (const sx of [-w * 0.34, w * 0.34]) {
        for (const sz of [-d * 0.26, d * 0.26]) {
          batch.add(chromeMat, new THREE.CylinderGeometry(0.018, 0.018, h - 0.04, 7), {
            pos: [sx, (h - 0.04) * 0.5, sz],
          });
        }
      }
      // Condiment set: chopsticks cup, chili sauce bottle, vinegar jar & tissue box
      batch.add(plasticBlue, new THREE.CylinderGeometry(0.042, 0.036, 0.14, 8), { pos: [-0.22, h + 0.07, 0] });
      batch.add(vermilion, new THREE.CylinderGeometry(0.026, 0.032, 0.15, 8), { pos: [-0.08, h + 0.075, -0.06] });
      batch.add(cream, new THREE.CylinderGeometry(0.04, 0.04, 0.11, 8), { pos: [0.06, h + 0.055, -0.04] });
      batch.add(whiteMat, new THREE.BoxGeometry(0.14, 0.06, 0.09), { pos: [0.22, h + 0.03, 0.04] });
      // Two side plastic stools
      for (const [idx, sz] of [[-d * 0.46], [d * 0.46]].entries()) {
        const sMat = idx === 0 ? plasticRed : plasticBlue;
        batch.add(sMat, new THREE.CylinderGeometry(0.16, 0.18, 0.44, 10), { pos: [0, 0.22, sz[0]] });
      }
      break;
    }

    case 'vn_pho_menu_board': {
      // Classic red-and-gold Vietnamese pho wall menu board
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.06, h + 0.06, d), { pos: [0, 0, 0] });
      const menuTex = getVietnameseSignTexture({
        id: 'pho_bo_menu_wall',
        badge: '★ THỰC ĐƠN ★',
        title: 'PHỞ BÒ GIA TRUYỀN',
        subtitle: 'Tái Chín 45K · Đặc Biệt 55K · Quẩy 10K',
        bgHex: '#991b1b',
        borderHex: '#facc15',
        textHex: '#fde047',
        subHex: '#fffbeb',
        accentHex: '#ca8a04',
      });
      const menuFace = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: menuTex })
      );
      menuFace.name = `prop_${prop.id}_sign_front`;
      menuFace.position.set(0, 0, d * 0.5 + 0.018);
      menuFace.userData = { propId: prop.id, signTitle: 'PHỞ BÒ GIA TRUYỀN', fgOccluder: prop.fgOccluder };
      g.add(menuFace);
      break;
    }

    case 'vn_grocery_counter': {
      // Classic Vietnamese neighborhood grocery glass counter + red Nhơn Hòa spring scale + candy jars
      const glassTint = pool.getToon({ color: '#dbeafe', transparent: true, opacity: 0.45, layer: 'mid' });
      const scaleRed = pool.getToon({ color: '#dc2626', layer: 'mid' });
      const snackOrange = pool.getToon({ color: '#f97316', layer: 'mid' });
      const snackYellow = pool.getToon({ color: '#eab308', layer: 'mid' });

      batch.add(tealCloth, new THREE.BoxGeometry(w, h * 0.58, d), { pos: [0, h * 0.29, 0] });
      batch.add(glassTint, new THREE.BoxGeometry(w * 0.96, h * 0.34, d * 0.94), { pos: [0, h * 0.76, 0] });
      batch.add(chromeMat, new THREE.BoxGeometry(w, 0.04, d), { pos: [0, h * 0.94, 0] });
      // Goods displayed inside glass showcase
      for (let i = -3; i <= 3; i++) {
        batch.add(i % 2 === 0 ? snackOrange : snackYellow, new THREE.BoxGeometry(0.20, 0.16, 0.28), {
          pos: [i * 0.26, h * 0.68, 0.08],
        });
      }
      // Iconic red Nhơn Hòa spring scale (cân Nhơn Hòa) on counter top
      batch.add(scaleRed, new THREE.BoxGeometry(0.24, 0.22, 0.22), { pos: [w * 0.28, h * 0.96 + 0.11, 0] });
      batch.add(whiteMat, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12), {
        pos: [w * 0.28, h * 0.96 + 0.12, 0.12],
        rot: [Math.PI * 0.5, 0, 0],
      });
      batch.add(chromeMat, new THREE.CylinderGeometry(0.15, 0.11, 0.04, 12), { pos: [w * 0.28, h * 0.96 + 0.25, 0] });
      // Candy jars on left side
      batch.add(glassTint, new THREE.CylinderGeometry(0.08, 0.08, 0.24, 9), { pos: [-w * 0.32, h * 0.96 + 0.12, 0.05] });
      batch.add(vermilion, new THREE.CylinderGeometry(0.085, 0.085, 0.04, 9), { pos: [-w * 0.32, h * 0.96 + 0.25, 0.05] });

      // Front plaque ("TẠP HÓA PHỐ CŨ")
      const plaqueTex = getVietnameseSignTexture({
        id: 'tap_hoa_counter_plaque',
        title: 'TẠP HÓA PHỐ CŨ',
        subtitle: 'Bánh Kẹo · Gia Vị · Nước Giải Khát',
        bgHex: '#fef3c7',
        borderHex: '#1d4ed8',
        textHex: '#b91c1c',
        subHex: '#1e3a8a',
      });
      const plaqueFace = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.72, h * 0.36),
        new THREE.MeshBasicMaterial({ map: plaqueTex })
      );
      plaqueFace.name = `prop_${prop.id}_sign_front`;
      plaqueFace.position.set(0, h * 0.30, d * 0.5 + 0.018);
      plaqueFace.userData = { propId: prop.id, signTitle: 'TẠP HÓA PHỐ CŨ', fgOccluder: prop.fgOccluder };
      g.add(plaqueFace);
      break;
    }

    case 'vn_grocery_snack_shelf': {
      // Multi-tier Vietnamese grocery steel rack stocked with colorful instant-noodle cartons & snack packs
      const itemMats = [
        pool.getToon({ color: '#ef4444', layer: 'mid' }),
        pool.getToon({ color: '#f59e0b', layer: 'mid' }),
        pool.getToon({ color: '#22c55e', layer: 'mid' }),
        pool.getToon({ color: '#3b82f6', layer: 'mid' }),
        pool.getToon({ color: '#ec4899', layer: 'mid' }),
      ];
      // Vertical steel frame posts
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(chromeMat, new THREE.BoxGeometry(0.04, h, 0.04), {
            pos: [sx * (w * 0.48), h * 0.5, sz * (d * 0.44)],
          });
        }
      }
      // 4 tiers of shelves packed with colorful grocery boxes & bottles
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const ty = 0.24 + t * ((h - 0.46) / (tiers - 1));
        batch.add(chromeMat, new THREE.BoxGeometry(w * 0.96, 0.035, d * 0.92), { pos: [0, ty, 0] });
        const cols = Math.max(4, Math.floor(w / 0.28));
        for (let c = 0; c < cols; c++) {
          const cx = -w * 0.40 + (c / Math.max(1, cols - 1)) * (w * 0.80);
          const itemMat = itemMats[(t * 3 + c) % itemMats.length]!;
          if (t === 3) {
            // Top shelf drink bottles
            batch.add(itemMat, new THREE.CylinderGeometry(0.042, 0.042, 0.24, 8), {
              pos: [cx, ty + 0.14, 0],
            });
          } else {
            // Instant noodle cartons & snack boxes
            batch.add(itemMat, new THREE.BoxGeometry(0.20, 0.22 + ((c + t) % 2) * 0.05, d * 0.64), {
              pos: [cx, ty + 0.13, 0],
            });
          }
        }
      }
      break;
    }

    case 'vn_taphoa_sign_board': {
      // Classic retro Vietnamese corner grocery signboard ("TẠP HÓA TỔNG HỢP")
      batch.add(woodDark, new THREE.BoxGeometry(w + 0.06, h + 0.06, d), { pos: [0, 0, 0] });
      const signTex = getVietnameseSignTexture({
        id: 'tap_hoa_tong_hop_wall',
        badge: '★ UY TÍN - GIÁ RẺ ★',
        title: 'TẠP HÓA TỔNG HỢP',
        subtitle: 'Bánh Kẹo · Nước Ngọt · Mì Gói · Thẻ Cào',
        bgHex: '#fef08a',
        borderHex: '#1d4ed8',
        textHex: '#dc2626',
        subHex: '#1e3a8a',
        accentHex: '#2563eb',
      });
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signFace.name = `prop_${prop.id}_sign_front`;
      signFace.position.set(0, 0, d * 0.5 + 0.018);
      signFace.userData = { propId: prop.id, signTitle: 'TẠP HÓA TỔNG HỢP', fgOccluder: prop.fgOccluder };
      g.add(signFace);
      break;
    }

    case 'vn_banyan_tree': {
      // Ancient Vietnamese cây đa banyan tree with gnarled buttress trunk, hanging aerial roots & sprawling canopy
      const barkMat = pool.getToon({ color: '#5c4033', layer: 'mid' });
      const canopyMid = pool.getToon({ color: '#2f6a37', layer: 'mid' });
      const canopyBright = pool.getToon({ color: '#458747', layer: 'mid' });

      // Wide central trunk + 4 flaring buttress roots
      batch.add(barkMat, new THREE.CylinderGeometry(0.32, 0.56, h * 0.56, 10), { pos: [0, h * 0.28, 0] });
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.35;
        batch.add(barkMat, new THREE.CylinderGeometry(0.10, 0.22, h * 0.32, 7), {
          pos: [Math.cos(ang) * 0.44, h * 0.16, Math.sin(ang) * 0.44],
          rot: [Math.sin(ang) * 0.32, 0, -Math.cos(ang) * 0.32],
        });
      }
      // Spreading banyan boughs & iconic hanging aerial roots (rễ đa buông)
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const bx = Math.cos(ang) * (w * 0.30);
        const bz = Math.sin(ang) * (d * 0.30);
        batch.add(barkMat, new THREE.CylinderGeometry(0.08, 0.14, 1.35, 7), {
          pos: [bx * 0.65, h * 0.54, bz * 0.65],
          rot: [Math.sin(ang) * 0.65, 0, -Math.cos(ang) * 0.65],
        });
        // Hanging aerial root curtains
        batch.add(woodDark, new THREE.CylinderGeometry(0.022, 0.014, h * 0.46, 5), {
          pos: [bx, h * 0.34, bz],
        });
      }
      // Multi-layered broad banyan foliage crown
      batch.add(leafDark, new THREE.DodecahedronGeometry(w * 0.44, 1), { pos: [0, h * 0.76, 0] });
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.2;
        batch.add(i % 2 === 0 ? canopyMid : canopyBright, new THREE.DodecahedronGeometry(w * 0.30, 1), {
          pos: [Math.cos(ang) * w * 0.32, h * 0.72 + (i % 2) * 0.22, Math.sin(ang) * d * 0.32],
        });
      }
      break;
    }

    case 'vn_ferry_hut': {
      // Rustic Vietnamese countryside thatched ferry waiting hut (chòi lá bến đò)
      const bambooMat = pool.getToon({ color: '#9c7c46', layer: 'mid' });
      const thatchMat = pool.getToon({ color: '#b58d4c', layer: 'mid' });
      const thatchDark = pool.getToon({ color: '#8a6835', layer: 'mid' });

      // 4 bamboo corner posts + top eaves frame
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.add(bambooMat, new THREE.CylinderGeometry(0.055, 0.065, h * 0.72, 8), {
            pos: [sx * (w * 0.42), h * 0.36, sz * (d * 0.40)],
          });
        }
      }
      batch.add(bambooMat, new THREE.BoxGeometry(w * 0.90, 0.08, 0.08), { pos: [0, h * 0.70, d * 0.40] });
      batch.add(bambooMat, new THREE.BoxGeometry(w * 0.90, 0.08, 0.08), { pos: [0, h * 0.70, -d * 0.40] });
      // Steeply pitched thatched palm-leaf roof (mái lá)
      batch.add(thatchMat, new THREE.ConeGeometry(Math.max(w, d) * 0.76, h * 0.36, 4), {
        pos: [0, h * 0.86, 0],
        rot: [0, Math.PI * 0.25, 0],
      });
      batch.add(thatchDark, new THREE.BoxGeometry(w * 0.96, 0.09, 0.14), { pos: [0, h * 0.98, 0] });
      // Interior bamboo bench & ceramic tea set + hanging rustic lantern
      batch.add(bambooMat, new THREE.BoxGeometry(w * 0.68, 0.06, 0.44), { pos: [0, 0.46, -d * 0.16] });
      batch.add(ceramic, new THREE.CylinderGeometry(0.075, 0.085, 0.16, 9), { pos: [0.18, 0.56, -d * 0.16] });
      batch.add(warmGlow, new THREE.CylinderGeometry(0.07, 0.085, 0.18, 8), { pos: [0, h * 0.62, d * 0.18] });
      break;
    }

    case 'vn_wooden_ferry_boat': {
      // Classic Vietnamese wooden sampan ferry boat (thuyền đò gỗ) with woven bamboo canopy arch (mui thuyền)
      const hullWood = pool.getToon({ color: '#6b4423', layer: 'mid' });
      const canopyWoven = pool.getToon({ color: '#b58d52', layer: 'mid' });
      // Main boat hull + upturned bow & stern
      batch.add(hullWood, new THREE.BoxGeometry(w * 0.76, 0.36, d * 0.68), { pos: [0, 0.20, 0] });
      batch.add(hullWood, new THREE.ConeGeometry(w * 0.44, d * 0.24, 4), {
        pos: [0, 0.28, d * 0.42],
        rot: [Math.PI * 0.46, Math.PI * 0.25, 0],
      });
      batch.add(hullWood, new THREE.ConeGeometry(w * 0.44, d * 0.24, 4), {
        pos: [0, 0.28, -d * 0.42],
        rot: [-Math.PI * 0.46, Math.PI * 0.25, 0],
      });
      // Wooden cross-thwart benches
      for (const tz of [-d * 0.18, 0.16]) {
        batch.add(oakLight, new THREE.BoxGeometry(w * 0.72, 0.05, 0.24), { pos: [0, 0.40, tz] });
      }
      // Woven bamboo rain canopy arch (mui thuyền)
      batch.add(canopyWoven, new THREE.CylinderGeometry(w * 0.42, w * 0.44, d * 0.34, 10, 1, true, 0, Math.PI), {
        pos: [0, 0.42, -d * 0.08],
        rot: [Math.PI * 0.5, 0, Math.PI * 0.5],
      });
      // Long wooden sculling oar resting across gunwale
      batch.add(oakLight, new THREE.CylinderGeometry(0.025, 0.025, d * 0.62, 7), {
        pos: [w * 0.30, 0.46, 0.22],
        rot: [Math.PI * 0.48, 0.12, 0],
      });
      break;
    }

    case 'vn_bendo_signpost': {
      // Rustic countryside twin-post wooden ferry signboard ("BẾN ĐÒ QUÊ") with tiled mini-eave cap
      const tileRed = pool.getToon({ color: '#9a3412', layer: 'mid' });
      for (const sx of [-w * 0.42, w * 0.42]) {
        batch.add(woodDark, new THREE.CylinderGeometry(0.05, 0.06, h * 0.94, 8), { pos: [sx, h * 0.47, 0] });
      }
      // Small protective tiled mini-roof cap
      batch.add(tileRed, new THREE.BoxGeometry(w * 1.12, 0.12, d * 1.25), {
        pos: [0, h * 0.95, 0],
        rot: [0.12, 0, 0],
      });
      // Wooden sign board backing
      const boardW = w * 0.92;
      const boardH = 0.62;
      const boardY = h * 0.72;
      batch.add(woodWarm, new THREE.BoxGeometry(boardW + 0.06, boardH + 0.06, 0.08), {
        pos: [0, boardY, 0],
      });
      const bendoTex = getVietnameseSignTexture({
        id: 'ben_do_que_signpost',
        badge: '★ LÀNG QUÊ VIỆT ★',
        title: 'BẾN ĐÒ QUÊ',
        subtitle: 'Đò Ngang Qua Sông · Sáng - Chiều',
        bgHex: '#fef3c7',
        borderHex: '#78350f',
        textHex: '#7c2d12',
        subHex: '#166534',
        accentHex: '#92400e',
      });
      const bendoFace = new THREE.Mesh(
        new THREE.PlaneGeometry(boardW, boardH),
        new THREE.MeshBasicMaterial({ map: bendoTex })
      );
      bendoFace.name = `prop_${prop.id}_sign_front`;
      bendoFace.position.set(0, boardY, 0.056);
      bendoFace.userData = { propId: prop.id, signTitle: 'BẾN ĐÒ QUÊ', fgOccluder: prop.fgOccluder };
      g.add(bendoFace);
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
