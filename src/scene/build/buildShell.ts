/**
 * SCENE V3 ARCHITECTURAL SHELL BUILDER (B2 + B4 + B7)
 * Hand-crafted architectural richness across all 14 scenes with ZERO copy-paste repetition:
 * - Thick-walled interiors with pilasters, molded wainscot, recessed openings, deep portal rooms,
 *   and seamless exterior veranda/terrace aprons with tiled eaves & flowering planters.
 * - Multi-archetype Vietnamese shophouses (colonial balconies, pitched clay-tile gables, retro
 *   brise-soleil facades, terraced vine setbacks), varied warm-cool palettes, striped fabric
 *   awnings, framed horizontal/vertical shop signage, AC units, rooftop water tanks, road lane
 *   markings, curb stones & storm drains.
 * - Ornate 3-bay village houses, double-eaved temples with upturned finials & plaques, planked
 *   riverside piers with bamboo-canopy sampans, and multi-species forest clearings.
 */

import * as THREE from 'three';
import { createStyleToonMaterial } from '../../../studio-core/src/engine/style/ToonMaterialFactory';
import type { Vec3 } from '../../../studio-core/src/world/coords';
import type { OpeningSpec, SceneSpecV3, WallSide } from '../SceneSpec';
import {
  createExposedInteriorRoof,
  createModernInteriorCeiling,
  createPortalRoom,
  createSceneFloor,
  createTimberColumn,
  createTrueDoorFrame,
  createTrueWindowFrame,
} from '../kit';
import { SceneGeometryBatcher, SceneMaterialPool } from './sceneGeoUtils';
import { applyWorldMeterPlaneUVs, getCrispSceneTexture, TEXTURE_CYCLE_METERS } from './textures';

export interface BuiltShell {
  readonly group: THREE.Group;
  readonly setCutawayWalls: (wallIds: readonly string[]) => void;
  readonly updateDollhouseFade: (camPos: Vec3, enabled: boolean) => void;
  readonly getHiddenWallIds: () => ReadonlySet<string>;
}

interface ShellPalette {
  readonly wallHex: string;
  readonly wainscotHex: string;
  readonly floorHex: string;
  readonly rugHex: string;
  readonly woodHex: string;
  readonly stoneHex: string;
  readonly tileHex: string;
  readonly accentHex: string;
  readonly glowHex: string;
  readonly apronHex: string;
}

function makePrng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getShellPalette(spec: SceneSpecV3): ShellPalette {
  switch (spec.id) {
    case 'cafe_corner':
      return {
        wallHex: '#ebd9ba',
        wainscotHex: '#6c4529',
        floorHex: '#d7cab1',
        rugHex: '#a14f38',
        woodHex: '#593720',
        stoneHex: '#928a7c',
        tileHex: '#bc5937',
        accentHex: '#d48b3f',
        glowHex: '#ffd185',
        apronHex: '#a39784',
      };
    case 'podcast_studio':
      return {
        wallHex: '#464d59',
        wainscotHex: '#735133',
        floorHex: '#845e3d',
        rugHex: '#334a63',
        woodHex: '#543823',
        stoneHex: '#62666f',
        tileHex: '#3c414a',
        accentHex: '#e67a38',
        glowHex: '#ffbc73',
        apronHex: '#7f8188',
      };
    case 'classroom_vn':
      return {
        wallHex: '#efe3be',
        wainscotHex: '#739870',
        floorHex: '#dfd5bc',
        rugHex: '#8f6e4e',
        woodHex: '#6e492a',
        stoneHex: '#9a9385',
        tileHex: '#bc5a38',
        accentHex: '#d89b42',
        glowHex: '#fff1c4',
        apronHex: '#cabd9d',
      };
    case 'modern_office':
      return {
        wallHex: '#d9dee4',
        wainscotHex: '#566473',
        floorHex: '#bab5aa',
        rugHex: '#415d7a',
        woodHex: '#644832',
        stoneHex: '#838b96',
        tileHex: '#4b5563',
        accentHex: '#488ec9',
        glowHex: '#eaf4ff',
        apronHex: '#9aa2ac',
      };
    case 'old_study':
      return {
        wallHex: '#e4d3aa',
        wainscotHex: '#5c3b23',
        floorHex: '#bc6442',
        rugHex: '#943a2b',
        woodHex: '#4d2f1c',
        stoneHex: '#918778',
        tileHex: '#b24f31',
        accentHex: '#cf943e',
        glowHex: '#ffd080',
        apronHex: '#b36646',
      };
    case 'bedroom_old':
      return {
        wallHex: '#e8d9b7',
        wainscotHex: '#6e492d',
        floorHex: '#be6947',
        rugHex: '#915c3e',
        woodHex: '#573620',
        stoneHex: '#92887b',
        tileHex: '#b35132',
        accentHex: '#cf9044',
        glowHex: '#ffd692',
        apronHex: '#b66d4a',
      };
    case 'corridor_night':
      return {
        wallHex: '#d9c69b',
        wainscotHex: '#5e3d26',
        floorHex: '#af5f40',
        rugHex: '#7c4131',
        woodHex: '#4b2d1b',
        stoneHex: '#847c6f',
        tileHex: '#a44c30',
        accentHex: '#cf8e3b',
        glowHex: '#ffbf64',
        apronHex: '#9f8e75',
      };
    case 'night_street_neon':
      return {
        wallHex: '#c89d5b',
        wainscotHex: '#5b4b43',
        floorHex: '#3e4450',
        rugHex: '#6e4552',
        woodHex: '#4c3426',
        stoneHex: '#8d8b84',
        tileHex: '#a85139',
        accentHex: '#e66c58',
        glowHex: '#ffd68a',
        apronHex: '#7b7c79',
      };
    case 'alley_fog':
      return {
        wallHex: '#cdb684',
        wainscotHex: '#806951',
        floorHex: '#7c7264',
        rugHex: '#7d4f37',
        woodHex: '#523623',
        stoneHex: '#867e71',
        tileHex: '#a85437',
        accentHex: '#d98e40',
        glowHex: '#ffc06b',
        apronHex: '#81776a',
      };
    case 'market_edge':
      return {
        wallHex: '#e2cc9b',
        wainscotHex: '#8a5c3c',
        floorHex: '#9d8d75',
        rugHex: '#ab4833',
        woodHex: '#634026',
        stoneHex: '#948a7b',
        tileHex: '#bf5735',
        accentHex: '#df7b36',
        glowHex: '#ffd380',
        apronHex: '#a29175',
      };
    case 'riverside_dock':
      return {
        wallHex: '#d0bd96',
        wainscotHex: '#6b492e',
        floorHex: '#8c6642',
        rugHex: '#725138',
        woodHex: '#5c3c22',
        stoneHex: '#8d877b',
        tileHex: '#b05434',
        accentHex: '#cf8f42',
        glowHex: '#ffd485',
        apronHex: '#817c71',
      };
    case 'forest_clearing':
      return {
        wallHex: '#9d9375',
        wainscotHex: '#59442e',
        floorHex: '#667d47',
        rugHex: '#7c5d3a',
        woodHex: '#593c23',
        stoneHex: '#807e74',
        tileHex: '#735236',
        accentHex: '#d69040',
        glowHex: '#ffc166',
        apronHex: '#5d7340',
      };
    case 'temple_courtyard':
      return {
        wallHex: '#e2cfa4',
        wainscotHex: '#843829',
        floorHex: '#a39a8a',
        rugHex: '#9f362a',
        woodHex: '#5a281d',
        stoneHex: '#948d80',
        tileHex: '#b6472c',
        accentHex: '#dea542',
        glowHex: '#ffcc72',
        apronHex: '#928a7b',
      };
    case 'war_battlefield':
      return {
        wallHex: '#8d836b',
        wainscotHex: '#524938',
        floorHex: '#7d7258',
        rugHex: '#615742',
        woodHex: '#523b26',
        stoneHex: '#777368',
        tileHex: '#635c4b',
        accentHex: '#c28b38',
        glowHex: '#ffb85c',
        apronHex: '#6e644d',
      };
    case 'prehistoric_valley':
      return {
        wallHex: '#84785f',
        wainscotHex: '#4f4030',
        floorHex: '#56753f',
        rugHex: '#6e5234',
        woodHex: '#4e3522',
        stoneHex: '#575350',
        tileHex: '#7c482c',
        accentHex: '#ea580c',
        glowHex: '#ff9442',
        apronHex: '#4b6637',
      };
    case 'tropical_island':
      return {
        wallHex: '#e6d3a7',
        wainscotHex: '#8a623c',
        floorHex: '#e2c587',
        rugHex: '#c7a465',
        woodHex: '#755032',
        stoneHex: '#9c9689',
        tileHex: '#c96f3a',
        accentHex: '#0ea5e9',
        glowHex: '#ffe08a',
        apronHex: '#d9bc7e',
      };
    case 'kitchen_home':
      return {
        wallHex: '#f5ebd6',
        wainscotHex: '#8fa99b',
        floorHex: '#dfd3bc',
        rugHex: '#c46c4e',
        woodHex: '#6c492b',
        stoneHex: '#a5a198',
        tileHex: '#b86240',
        accentHex: '#e09843',
        glowHex: '#ffe1a6',
        apronHex: '#c5b89d',
      };
    case 'living_room_modern':
      return {
        wallHex: '#ece7df',
        wainscotHex: '#6d7b8a',
        floorHex: '#b99368',
        rugHex: '#3f6a7d',
        woodHex: '#5c4028',
        stoneHex: '#8b9099',
        tileHex: '#535f6d',
        accentHex: '#d98c3e',
        glowHex: '#ffdf9e',
        apronHex: '#a8a399',
      };
    case 'rice_field_farm':
      return {
        wallHex: '#e6d7aa',
        wainscotHex: '#7a5430',
        floorHex: '#9a8458',
        rugHex: '#859c44',
        woodHex: '#5e3d21',
        stoneHex: '#8b8577',
        tileHex: '#c25b34',
        accentHex: '#d9a438',
        glowHex: '#ffe084',
        apronHex: '#7f9940',
      };
    case 'workshop_garage':
      return {
        wallHex: '#aeb5bd',
        wainscotHex: '#4f5a66',
        floorHex: '#798088',
        rugHex: '#b83d2e',
        woodHex: '#444b54',
        stoneHex: '#6b727a',
        tileHex: '#3c434c',
        accentHex: '#e67c2e',
        glowHex: '#eef6ff',
        apronHex: '#6e757d',
      };
    case 'hospital_clinic':
      return {
        wallHex: '#e6f1f0',
        wainscotHex: '#78b0b3',
        floorHex: '#d8e3e4',
        rugHex: '#4f96a0',
        woodHex: '#557680',
        stoneHex: '#9db0b5',
        tileHex: '#4d828c',
        accentHex: '#e04f4f',
        glowHex: '#f0fcff',
        apronHex: '#c3d2d4',
      };
    case 'train_station':
      return {
        wallHex: '#dfd4be',
        wainscotHex: '#4e5d6b',
        floorHex: '#9c9a93',
        rugHex: '#d9a326',
        woodHex: '#4d3b2b',
        stoneHex: '#888b8f',
        tileHex: '#8f4732',
        accentHex: '#d9a326',
        glowHex: '#ffe599',
        apronHex: '#7c7e80',
      };
    case 'underwater_reef':
      return {
        wallHex: '#1f7a96',
        wainscotHex: '#155a75',
        floorHex: '#c9be97',
        rugHex: '#3fa9b8',
        woodHex: '#3d5866',
        stoneHex: '#4a7a8c',
        tileHex: '#2e8da6',
        accentHex: '#f43f5e',
        glowHex: '#67e8f9',
        apronHex: '#9eb8a8',
      };
    case 'city_street_day':
      return {
        wallHex: '#e6d8be',
        wainscotHex: '#727b85',
        floorHex: '#4e545e',
        rugHex: '#9ea5ae',
        woodHex: '#5e4633',
        stoneHex: '#9da1a6',
        tileHex: '#bd603e',
        accentHex: '#2b8ed9',
        glowHex: '#fff4cf',
        apronHex: '#8c9096',
      };
    case 'park_garden':
      return {
        wallHex: '#d8e0c5',
        wainscotHex: '#5a7a48',
        floorHex: '#69914b',
        rugHex: '#b3aa96',
        woodHex: '#5f4226',
        stoneHex: '#999487',
        tileHex: '#b85337',
        accentHex: '#e87954',
        glowHex: '#ffe596',
        apronHex: '#5d8342',
      };
    case 'mountain_pass':
      return {
        wallHex: '#8f9aa3',
        wainscotHex: '#555d63',
        floorHex: '#575c63',
        rugHex: '#6e7655',
        woodHex: '#4f3a27',
        stoneHex: '#767d82',
        tileHex: '#5c666e',
        accentHex: '#ea8c2e',
        glowHex: '#ffe29c',
        apronHex: '#5f7349',
      };
    case 'village_yard':
    default:
      return {
        wallHex: '#e5d4aa',
        wainscotHex: '#6d4529',
        floorHex: '#bd6543',
        rugHex: '#944d35',
        woodHex: '#54341e',
        stoneHex: '#92897c',
        tileHex: '#bc5332',
        accentHex: '#d6903c',
        glowHex: '#ffd080',
        apronHex: '#a18d6d',
      };
  }
}

interface ShophouseStyle {
  readonly wallHex: string;
  readonly trimHex: string;
  readonly shutterHex: string;
  readonly awningHex: string;
  readonly signBgHex: string;
  readonly signGlowHex: string;
  readonly roofHex: string;
}

function getShophouseStyles(kind: 'street' | 'alley' | 'market'): readonly ShophouseStyle[] {
  if (kind === 'street') {
    // Rich retro Saigon / Chợ Lớn shophouse variety — warm colonial ochre, terracotta, jade, cream, burgundy, slate
    return [
      {
        wallHex: '#d2a85f',
        trimHex: '#f1e4c6',
        shutterHex: '#2f5d50',
        awningHex: '#b84237',
        signBgHex: '#1f2b3a',
        signGlowHex: '#ffcf66',
        roofHex: '#a84f34',
      },
      {
        wallHex: '#c3755a',
        trimHex: '#ead8be',
        shutterHex: '#3b4a5e',
        awningHex: '#2f7268',
        signBgHex: '#2d1c2e',
        signGlowHex: '#ff79a8',
        roofHex: '#8c4230',
      },
      {
        wallHex: '#5d8287',
        trimHex: '#e5dec9',
        shutterHex: '#5c3b28',
        awningHex: '#c88034',
        signBgHex: '#192a38',
        signGlowHex: '#66e3ff',
        roofHex: '#505b68',
      },
      {
        wallHex: '#ddd0b6',
        trimHex: '#7d5a3c',
        shutterHex: '#346652',
        awningHex: '#355c82',
        signBgHex: '#331e1c',
        signGlowHex: '#ffb05e',
        roofHex: '#aa5438',
      },
      {
        wallHex: '#9c5652',
        trimHex: '#ecdcc3',
        shutterHex: '#2e454f',
        awningHex: '#b58a3a',
        signBgHex: '#1e2836',
        signGlowHex: '#7ef0c4',
        roofHex: '#7d3f32',
      },
      {
        wallHex: '#7c947d',
        trimHex: '#efe5cd',
        shutterHex: '#573926',
        awningHex: '#a84740',
        signBgHex: '#2a2033',
        signGlowHex: '#ffd86b',
        roofHex: '#965038',
      },
    ];
  }

  if (kind === 'market') {
    return [
      {
        wallHex: '#dfba69',
        trimHex: '#f4e9cf',
        shutterHex: '#2e614e',
        awningHex: '#c24835',
        signBgHex: '#4f2b1c',
        signGlowHex: '#ffe08a',
        roofHex: '#b85432',
      },
      {
        wallHex: '#ce7b59',
        trimHex: '#f0dfc5',
        shutterHex: '#493729',
        awningHex: '#2d7564',
        signBgHex: '#233b35',
        signGlowHex: '#ffd178',
        roofHex: '#a64d30',
      },
      {
        wallHex: '#83a384',
        trimHex: '#f2e8d2',
        shutterHex: '#5c3d26',
        awningHex: '#d18432',
        signBgHex: '#3d2a1d',
        signGlowHex: '#ffe499',
        roofHex: '#b05736',
      },
      {
        wallHex: '#e6d8bc',
        trimHex: '#825d3d',
        shutterHex: '#345e78',
        awningHex: '#36658c',
        signBgHex: '#1f364a',
        signGlowHex: '#ffcf73',
        roofHex: '#ba5a38',
      },
      {
        wallHex: '#c89a6e',
        trimHex: '#f0e2c8',
        shutterHex: '#3c5e4b',
        awningHex: '#a8423f',
        signBgHex: '#472520',
        signGlowHex: '#ffda85',
        roofHex: '#9c4c30',
      },
    ];
  }

  // alley_fog: warm mossy Old Quarter tones
  return [
    {
      wallHex: '#cfb67e',
      trimHex: '#e8dcc0',
      shutterHex: '#2f5444',
      awningHex: '#8f4736',
      signBgHex: '#3b281c',
      signGlowHex: '#ffc670',
      roofHex: '#9c4e32',
    },
    {
      wallHex: '#bc7d5d',
      trimHex: '#e4d5ba',
      shutterHex: '#3a4954',
      awningHex: '#3d6356',
      signBgHex: '#2b2421',
      signGlowHex: '#ffbe68',
      roofHex: '#8f472e',
    },
    {
      wallHex: '#859880',
      trimHex: '#e6ddc7',
      shutterHex: '#523825',
      awningHex: '#9e6c36',
      signBgHex: '#34261c',
      signGlowHex: '#ffd182',
      roofHex: '#995035',
    },
    {
      wallHex: '#d8ccb2',
      trimHex: '#7d634a',
      shutterHex: '#325247',
      awningHex: '#4b5f73',
      signBgHex: '#2c231e',
      signGlowHex: '#ffc46e',
      roofHex: '#a35234',
    },
  ];
}

interface WallSegment2D {
  readonly u0: number;
  readonly u1: number;
  readonly y0: number;
  readonly y1: number;
  readonly isWainscot: boolean;
}

/**
 * Splits a wall `[ -span/2, +span/2 ] × [ 0, wallH ]` cleanly around all openings,
 * and further subdivides into `<= 2.15m` horizontal bays and dado/upper vertical bands
 * so no single flat mesh ever dominates the viewport (Gate B-G2).
 */
function buildWallSegments(
  spanM: number,
  wallH: number,
  wainscotH: number,
  openings: readonly OpeningSpec[]
): WallSegment2D[] {
  const halfSpan = spanM * 0.5;
  const sorted = [...openings].sort((a, b) => a.offsetM - b.offsetM);

  const uCuts = new Set<number>([-halfSpan, halfSpan]);
  for (const op of sorted) {
    uCuts.add(Math.max(-halfSpan, op.offsetM - op.widthM * 0.5));
    uCuts.add(Math.min(halfSpan, op.offsetM + op.widthM * 0.5));
  }
  const uVals = Array.from(uCuts).sort((a, b) => a - b);

  const rawRects: WallSegment2D[] = [];

  for (let i = 0; i < uVals.length - 1; i++) {
    const u0 = uVals[i]!;
    const u1 = uVals[i + 1]!;
    if (u1 - u0 < 0.04) continue;
    const midU = (u0 + u1) * 0.5;

    const hitOp = sorted.find(
      (op) => midU >= op.offsetM - op.widthM * 0.5 && midU <= op.offsetM + op.widthM * 0.5
    );

    const pushYBand = (y0: number, y1: number) => {
      if (y1 - y0 < 0.04) return;
      if (wainscotH > 0.08 && y0 < wainscotH && y1 > wainscotH) {
        rawRects.push({ u0, u1, y0, y1: wainscotH, isWainscot: true });
        rawRects.push({ u0, u1, y0: wainscotH, y1, isWainscot: false });
      } else {
        rawRects.push({ u0, u1, y0, y1, isWainscot: wainscotH > 0.08 && y1 <= wainscotH + 0.02 });
      }
    };

    if (!hitOp) {
      pushYBand(0, wallH);
    } else {
      if (hitOp.sillM > 0.04) {
        pushYBand(0, hitOp.sillM);
      }
      const headY = hitOp.sillM + hitOp.heightM;
      if (headY < wallH - 0.04) {
        pushYBand(headY, wallH);
      }
    }
  }

  const out: WallSegment2D[] = [];
  for (const r of rawRects) {
    const w = r.u1 - r.u0;
    const cols = Math.max(1, Math.ceil(w / 2.15));
    const step = w / cols;
    for (let c = 0; c < cols; c++) {
      out.push({
        u0: r.u0 + c * step,
        u1: r.u0 + (c + 1) * step,
        y0: r.y0,
        y1: r.y1,
        isWainscot: r.isWainscot,
      });
    }
  }
  return out;
}

function getWallPlacement(
  side: WallSide,
  hw: number,
  hd: number,
  thickness: number
): { pos: [number, number, number]; rotY: number; span: number; outwardDir: [number, number] } {
  const halfT = thickness * 0.5;
  switch (side) {
    case 'north':
      return { pos: [0, 0, -hd - halfT], rotY: 0, span: hw * 2, outwardDir: [0, -1] };
    case 'south':
      return { pos: [0, 0, hd + halfT], rotY: Math.PI, span: hw * 2, outwardDir: [0, 1] };
    case 'west':
      return { pos: [-hw - halfT, 0, 0], rotY: Math.PI * 0.5, span: hd * 2, outwardDir: [-1, 0] };
    case 'east':
      return { pos: [hw + halfT, 0, 0], rotY: -Math.PI * 0.5, span: hd * 2, outwardDir: [1, 0] };
  }
}

/**
 * Adds a seamless exterior transition veranda / sidewalk / garden terrace right outside interior rooms
 * with tiled eaves, balustrade posts, and flowering window planters.
 */
function buildSeamlessExteriorApron(
  spec: SceneSpecV3,
  pal: ShellPalette,
  seed: number,
  receiveShadow: boolean
): { apron: THREE.Group; porchGroups: Map<string, THREE.Group> } {
  const apron = new THREE.Group();
  apron.name = 'seamless_exterior_apron';
  const porchGroups = new Map<string, THREE.Group>();
  const { w, d } = spec.dimsReal;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const margin = 6.2;

  const apronTexKind =
    spec.exterior.biome === 'city_skyline'
      ? 'stone_courtyard'
      : spec.exterior.biome === 'campus'
        ? 'classroom_tile'
        : spec.exterior.biome === 'forest'
          ? 'dirt_cobble'
          : 'brick_tile_030m';

  const tex = getCrispSceneTexture(apronTexKind, pal.apronHex, seed + 141);
  const apronMat = createStyleToonMaterial({ color: pal.apronHex, map: tex, layer: 'back' });
  const woodMat = createStyleToonMaterial({ color: pal.woodHex, layer: 'back' });
  const curbMat = createStyleToonMaterial({ color: pal.stoneHex, layer: 'back' });
  const tileTex = getCrispSceneTexture('roof_tiles_vn', pal.tileHex, seed + 149);
  const tileMat = createStyleToonMaterial({ color: pal.tileHex, map: tileTex, layer: 'back' });
  const terracottaMat = createStyleToonMaterial({ color: '#b85c3c', layer: 'back' });
  const greenA = createStyleToonMaterial({ color: '#467841', layer: 'back' });
  const greenB = createStyleToonMaterial({ color: '#61914e', layer: 'back' });
  const bloomCoral = createStyleToonMaterial({ color: '#df6055', layer: 'mid' });
  const bloomGold = createStyleToonMaterial({ color: '#ebb646', layer: 'mid' });

  const strips: { x: number; z: number; sw: number; sd: number; name: string }[] = [
    { x: 0, z: -hd - margin * 0.5, sw: w + margin * 2, sd: margin, name: 'apron_n' },
    { x: 0, z: hd + margin * 0.5, sw: w + margin * 2, sd: margin, name: 'apron_s' },
    { x: -hw - margin * 0.5, z: 0, sw: margin, sd: d, name: 'apron_w' },
    { x: hw + margin * 0.5, z: 0, sw: margin, sd: d, name: 'apron_e' },
  ];

  for (const s of strips) {
    const geo = new THREE.PlaneGeometry(s.sw, s.sd);
    applyWorldMeterPlaneUVs(geo, s.sw, s.sd, TEXTURE_CYCLE_METERS[apronTexKind]);
    const mesh = new THREE.Mesh(geo, apronMat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(s.x, -0.015, s.z);
    mesh.receiveShadow = receiveShadow;
    mesh.name = s.name;
    mesh.userData = { nonColliding: true };
    apron.add(mesh);
  }

  const batch = new SceneGeometryBatcher();
  const outerW = hw + margin;
  const outerD = hd + margin;

  // Low stepped stone terrace curb with corner bollards
  batch.add(curbMat, new THREE.BoxGeometry(outerW * 2, 0.14, 0.26), { pos: [0, 0.06, -outerD] });
  batch.add(curbMat, new THREE.BoxGeometry(outerW * 2, 0.14, 0.26), { pos: [0, 0.06, outerD] });
  batch.add(curbMat, new THREE.BoxGeometry(0.26, 0.14, outerD * 2), { pos: [-outerW, 0.06, 0] });
  batch.add(curbMat, new THREE.BoxGeometry(0.26, 0.14, outerD * 2), { pos: [outerW, 0.06, 0] });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      batch.add(curbMat, new THREE.BoxGeometry(0.36, 0.42, 0.36), {
        pos: [sx * outerW, 0.21, sz * outerD],
      });
      batch.add(terracottaMat, new THREE.CylinderGeometry(0.24, 0.18, 0.34, 8), {
        pos: [sx * (outerW - 0.6), 0.17, sz * (outerD - 0.6)],
      });
      batch.add(greenA, new THREE.DodecahedronGeometry(0.34, 0), {
        pos: [sx * (outerW - 0.6), 0.52, sz * (outerD - 0.6)],
      });
    }
  }

  // Veranda timber colonnade & tiled eave trim on traditional / campus scenes
  // Built as per-side porch groups so hiding North/South walls in Dollhouse mode also hides that porch
  const isTraditionalOrCampus =
    spec.exterior.biome === 'village' ||
    spec.exterior.biome === 'campus' ||
    spec.exterior.biome === 'temple_hills';

  if (isTraditionalOrCampus) {
    const postDist = 1.65;
    const postH = Math.min(spec.dimsReal.h, 3.1);
    for (const sz of [-1, 1]) {
      const sideId = sz < 0 ? 'north' : 'south';
      const porchGroup = new THREE.Group();
      porchGroup.name = `porch_${sideId}`;
      const porchBatch = new SceneGeometryBatcher();

      // Corner & center veranda timber columns on stone bases
      for (const px of [-(hw + 0.35), 0, hw + 0.35]) {
        porchBatch.add(curbMat, new THREE.CylinderGeometry(0.13, 0.15, 0.2, 8), {
          pos: [px, 0.1, sz * (hd + postDist)],
        });
        porchBatch.add(woodMat, new THREE.CylinderGeometry(0.075, 0.09, postH, 8), {
          pos: [px, postH * 0.5, sz * (hd + postDist)],
        });
        // Horizontal tie rafter linking veranda column back into the house wall
        porchBatch.add(woodMat, new THREE.BoxGeometry(0.1, 0.11, postDist + 0.18), {
          pos: [px, postH - 0.12, sz * (hd + postDist * 0.5)],
        });
      }
      // Horizontal veranda eave beam + continuous sloped clay-tile porch awning anchored to house wall
      porchBatch.add(woodMat, new THREE.BoxGeometry((hw + 0.45) * 2, 0.13, 0.13), {
        pos: [0, postH - 0.08, sz * (hd + postDist)],
      });
      porchBatch.add(tileMat, new THREE.BoxGeometry((hw + 0.72) * 2, 0.1, postDist + 0.55), {
        pos: [0, postH + 0.14, sz * (hd + postDist * 0.54)],
        rot: [sz * 0.24, 0, 0],
      });

      porchBatch.flushToGroup(porchGroup, {
        namePrefix: `porch_${sideId}_part`,
        userData: { nonColliding: true, wallId: sideId },
        castShadow: false,
        receiveShadow,
      });
      porchGroups.set(sideId, porchGroup);
      apron.add(porchGroup);
    }
  }

  // Rich flowering planter boxes outside every exterior window
  for (let oIdx = 0; oIdx < spec.shell.openings.length; oIdx++) {
    const op = spec.shell.openings[oIdx]!;
    if (op.leadsTo !== 'exterior' || op.kind !== 'window') continue;
    const distOut = 1.65;
    let px = 0;
    let pz = 0;
    let rotY = 0;
    if (op.wall === 'north') {
      px = op.offsetM;
      pz = -hd - distOut;
    } else if (op.wall === 'south') {
      px = op.offsetM;
      pz = hd + distOut;
    } else if (op.wall === 'west') {
      px = -hw - distOut;
      pz = op.offsetM;
      rotY = Math.PI * 0.5;
    } else {
      px = hw + distOut;
      pz = op.offsetM;
      rotY = Math.PI * 0.5;
    }
    const alongX = op.wall === 'north' || op.wall === 'south';
    batch.add(terracottaMat, new THREE.BoxGeometry(op.widthM * 1.15, 0.44, 0.56), {
      pos: [px, 0.22, pz],
      rot: [0, rotY, 0],
    });
    batch.add(curbMat, new THREE.BoxGeometry(op.widthM * 1.22, 0.07, 0.64), {
      pos: [px, 0.45, pz],
      rot: [0, rotY, 0],
    });
    for (let k = -1; k <= 1; k++) {
      const ox = alongX ? k * 0.36 : 0;
      const oz = alongX ? 0 : k * 0.36;
      batch.add(k === 0 ? greenB : greenA, new THREE.DodecahedronGeometry(0.32 + (k === 0 ? 0.07 : 0), 0), {
        pos: [px + ox, 0.66 + (k === 0 ? 0.08 : 0), pz + oz],
      });
      batch.add((oIdx + k) % 2 === 0 ? bloomCoral : bloomGold, new THREE.SphereGeometry(0.11, 6, 5), {
        pos: [px + ox + 0.1, 0.88 + (k === 0 ? 0.06 : 0), pz + oz + 0.08],
      });
    }
  }

  batch.flushToGroup(apron, {
    namePrefix: 'apron_detail',
    userData: { nonColliding: true },
    castShadow: false,
    receiveShadow,
  });

  return { apron, porchGroups };
}

/**
 * Helper to create a UV-tiled box in world meters for textured architectural walls/roofs/awnings.
 */
function makeTexturedBox(w: number, h: number, d: number, cycleM: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  applyWorldMeterPlaneUVs(geo, Math.max(w, d), Math.max(h, d), cycleM);
  return geo;
}

/**
 * Builds rich, genuinely varied exterior architecture (ZERO copy-paste!):
 * - Streets / Alleys / Markets: 4 distinct shophouse architectural archetypes with 6 vibrant
 *   Vietnamese color palettes, textured plaster/brick/tile/awning fabrics, colonial balconies &
 *   iron railings, louvered wooden shutters, framed signage, AC units, rooftop water tanks,
 *   sidewalk curbs, road lane dashes, crosswalks, drains, and curb greenery.
 * - Village / Temple: 3-bay tiled pavilion with double curved eaves, transom lattices, crimson/gold
 *   plaques, carved Tam Quan gate, and courtyard flowering beds.
 * - Waterfront: Individually planked timber pier, rope-wrapped pilings, dock lanterns, detailed sampan.
 * - Forest: Multi-species pine & broadleaf woodland, wildflowers, mossy rocks & winding stone trail.
 */
function buildExteriorArchitecture(
  spec: SceneSpecV3,
  pal: ShellPalette,
  seed: number,
  receiveShadow: boolean
): THREE.Group {
  const g = new THREE.Group();
  g.name = `ext_arch_${spec.kind}`;
  const { w, h, d } = spec.dimsReal;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const rng = makePrng(seed + spec.id.length * 733);
  const pool = new SceneMaterialPool();
  const solidBatch = new SceneGeometryBatcher();
  const detailBatch = new SceneGeometryBatcher();

  const plasterTex = getCrispSceneTexture('plaster_aged', '#ffffff', seed + 11);
  const brickTex = getCrispSceneTexture('brick_wall_aged', '#ffffff', seed + 23);
  const tileTex = getCrispSceneTexture('roof_tiles_vn', '#ffffff', seed + 37);
  const stoneTex = getCrispSceneTexture('stone_courtyard', '#ffffff', seed + 43);
  const woodTex = getCrispSceneTexture('wood_planks_015m', '#ffffff', seed + 59);
  const awningTex = getCrispSceneTexture('cloth_awning', '#ffffff', seed + 71);

  const woodMat = pool.getToon({ color: pal.woodHex, map: woodTex, layer: 'back' });
  const woodDarkMat = pool.getToon({ color: '#3b2416', layer: 'back' });
  const tileMat = pool.getToon({ color: pal.tileHex, map: tileTex, layer: 'back' });
  const stoneMat = pool.getToon({ color: pal.stoneHex, map: stoneTex, layer: 'back' });
  const curbLightMat = pool.getToon({ color: '#c8c2b4', layer: 'back' });
  const curbWarnMat = pool.getToon({ color: '#d4a644', layer: 'back' });
  const ironDarkMat = pool.getToon({ color: '#2b3038', layer: 'back' });
  const steelMat = pool.getToon({ color: '#bfc7cf', layer: 'back' });
  const acBoxMat = pool.getToon({ color: '#dcd8cc', layer: 'back' });
  const glassDarkMat = pool.getToon({ color: '#263847', layer: 'back' });
  const accentMat = pool.getToon({ color: pal.accentHex, layer: 'mid' });
  const warmGlowMat = pool.getToon({
    color: '#ffe2a6',
    emissive: '#ffbd59',
    emissiveIntensity: 0.72,
    layer: 'mid',
  });
  const warmAmberMat = pool.getToon({
    color: '#ffbe6b',
    emissive: '#ff9638',
    emissiveIntensity: 0.78,
    layer: 'mid',
  });
  const foliageA = pool.getToon({ color: '#3c6e3b', layer: 'back' });
  const foliageB = pool.getToon({ color: '#588c49', layer: 'back' });
  const foliageC = pool.getToon({ color: '#789e4c', layer: 'back' });
  const bougainvilleaMat = pool.getToon({ color: '#d94d78', layer: 'mid' });
  const terracottaPotMat = pool.getToon({ color: '#b85b3a', layer: 'back' });
  const roadLineMat = pool.getToon({ color: '#dfd6b8', layer: 'back' });

  if (spec.kind === 'alley' || spec.kind === 'street' || spec.kind === 'market') {
    const styles = getShophouseStyles(spec.kind);
    const sidewalkW = spec.kind === 'alley' ? 0.75 : 1.75;
    const totalLen = d + 8.0;

    // 1. Detailed Raised Terrazzo/Stone Sidewalks + Segmented Curb Stones + Gutter Drains
    const swTex = getCrispSceneTexture(
      spec.kind === 'street' ? 'terrazzo_tile' : 'stone_courtyard',
      spec.kind === 'street' ? '#9e9b94' : '#968b7c',
      seed + 83
    );
    const swMat = pool.getToon({
      color: spec.kind === 'street' ? '#9e9b94' : '#968b7c',
      map: swTex,
      layer: 'back',
    });

    for (const side of [-1, 1]) {
      const swCenterX = side * (hw + sidewalkW * 0.44);
      solidBatch.add(swMat, makeTexturedBox(sidewalkW, 0.13, totalLen, 0.6), {
        pos: [swCenterX, 0.055, 0],
      });
      // Alternating curb blocks along the road gutter
      const curbCount = Math.floor(totalLen / 1.4);
      const curbStep = totalLen / curbCount;
      const curbEdgeX = side * (hw - 0.06);
      for (let c = 0; c < curbCount; c++) {
        const cz = -totalLen * 0.5 + (c + 0.5) * curbStep;
        const cMat =
          spec.kind === 'street' && c % 2 === 0
            ? curbWarnMat
            : c % 2 === 0
              ? curbLightMat
              : ironDarkMat;
        detailBatch.add(cMat, new THREE.BoxGeometry(0.14, 0.145, curbStep - 0.04), {
          pos: [curbEdgeX, 0.062, cz],
        });
        // Storm-drain iron grates every 5 curb blocks
        if (c % 5 === 2) {
          detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.32, 0.03, 0.58), {
            pos: [curbEdgeX - side * 0.24, 0.015, cz],
          });
        }
      }
    }

    // Road center dashed lane lines & crosswalk bars (street only, clean painted asphalt story!)
    if (spec.kind === 'street') {
      const dashCount = Math.floor(totalLen / 2.8);
      for (let i = 0; i < dashCount; i++) {
        const dz = -totalLen * 0.5 + (i + 0.5) * 2.8;
        if (Math.abs(dz) > hd - 1.8) continue;
        detailBatch.add(roadLineMat, new THREE.BoxGeometry(0.14, 0.015, 1.35), {
          pos: [0, 0.008, dz],
        });
      }
      // Painted zebra crosswalk at both ends of the block
      for (const endZ of [-hd + 0.8, hd - 0.8]) {
        for (let bar = -3; bar <= 3; bar++) {
          detailBatch.add(roadLineMat, new THREE.BoxGeometry(0.46, 0.015, 1.8), {
            pos: [bar * 0.92, 0.008, endZ],
          });
        }
      }
    }

    // 2. Varied Multi-Archetype Shophouse Facades (each building bay has unique width, height, depth, color, roof & facade!)
    for (const side of [-1, 1]) {
      let cursorZ = -totalLen * 0.5;
      let bIdx = 0;
      while (cursorZ < totalLen * 0.5 - 1.2) {
        // Organic varied lot widths instead of rigid identical grid!
        const baseW = spec.kind === 'alley' ? 2.75 : 3.35;
        let lotW = baseW + (rng() - 0.35) * 1.45;
        const remain = totalLen * 0.5 - cursorZ;
        if (remain < lotW + 1.8) lotW = remain;
        const bz = cursorZ + lotW * 0.5;
        cursorZ += lotW;
        bIdx++;

        // Leave a side cross-alley lane opening on one side so neighborhood connects naturally
        if (bIdx === 5 && side === 1 && spec.kind !== 'alley') {
          continue;
        }

        const style = styles[(bIdx * 2 + (side > 0 ? 3 : 0) + Math.floor(rng() * 2)) % styles.length]!;
        const archType = (bIdx + (side > 0 ? 2 : 0)) % 4; // 0: Colonial Balcony, 1: Pitched Tile, 2: Retro Brise-Soleil, 3: Terraced Vine

        const bldgH =
          spec.kind === 'street'
            ? h + 1.0 + rng() * 3.8 + (archType === 2 ? 1.4 : 0)
            : spec.kind === 'market'
              ? h + 0.5 + rng() * 2.1
              : h + 0.4 + rng() * 2.4;
        const bldgD = 3.2 + (bIdx % 3) * 0.55;
        const recess = (archType === 3 ? 0.22 : 0) + (bIdx % 2 === 0 ? 0.08 : 0);
        const faceX = side * (hw + sidewalkW - 0.12 + recess);
        const bx = faceX + side * (bldgD * 0.5);

        const wallMat = pool.getToon({
          color: style.wallHex,
          map: archType === 1 && bIdx % 2 === 0 ? brickTex : plasterTex,
          layer: 'back',
        });
        const trimMat = pool.getToon({ color: style.trimHex, layer: 'back' });
        const shutterMat = pool.getToon({ color: style.shutterHex, layer: 'back' });
        const awningMat = pool.getToon({
          color: style.awningHex,
          map: awningTex,
          layer: 'mid',
        });
        const roofMat = pool.getToon({
          color: style.roofHex,
          map: tileTex,
          layer: 'back',
        });
        const signFrameMat = pool.getToon({ color: style.signBgHex, layer: 'mid' });
        const signGlowMat = pool.getToon({
          color: style.signGlowHex,
          emissive: style.signGlowHex,
          emissiveIntensity: spec.kind === 'street' ? 0.85 : 0.48,
          layer: 'mid',
        });

        // Main textured shophouse body
        solidBatch.add(wallMat, makeTexturedBox(bldgD, bldgH, lotW - 0.08, 0.9), {
          pos: [bx, bldgH * 0.5, bz],
        });

        // Ground-floor stone plinth & side pilasters framing each shop bay cleanly
        solidBatch.add(stoneMat, new THREE.BoxGeometry(0.18, 0.55, lotW - 0.04), {
          pos: [faceX - side * 0.06, 0.275, bz],
        });
        for (const pzOff of [-lotW * 0.46, lotW * 0.46]) {
          solidBatch.add(trimMat, new THREE.BoxGeometry(0.22, Math.min(bldgH, 3.2), 0.22), {
            pos: [faceX - side * 0.08, Math.min(bldgH, 3.2) * 0.5, bz + pzOff],
          });
        }

        // Ground-floor storefront: varied between warm lit glass display, recessed folding timber doors, or roll-up shopfront
        const shopW = lotW * 0.68;
        solidBatch.add(woodDarkMat, new THREE.BoxGeometry(0.16, 2.45, shopW + 0.14), {
          pos: [faceX - side * 0.05, 1.24, bz],
        });
        if (bIdx % 3 !== 2) {
          // Warm glowing interior shop window with wooden mullions
          solidBatch.add(bIdx % 2 === 0 ? warmGlowMat : warmAmberMat, new THREE.BoxGeometry(0.08, 2.05, shopW - 0.14), {
            pos: [faceX - side * 0.11, 1.26, bz],
          });
          // Mullion crossbars breaking up the glass
          detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.12, 0.07, shopW - 0.08), {
            pos: [faceX - side * 0.13, 1.92, bz],
          });
          detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.12, 2.05, 0.07), {
            pos: [faceX - side * 0.13, 1.26, bz],
          });
        } else {
          // Accordion painted metal/wood shop doors (closed/semi-open shop variety!)
          solidBatch.add(shutterMat, new THREE.BoxGeometry(0.1, 2.2, shopW - 0.08), {
            pos: [faceX - side * 0.1, 1.15, bz],
          });
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.12, 0.32, shopW + 0.06), {
            pos: [faceX - side * 0.11, 2.38, bz],
          });
        }

        // Varied ground-floor awnings & canopies (striped cloth / tiled eave / cantilevered concrete)
        const awningY = 2.78 + (bIdx % 2) * 0.08;
        const awningOut = spec.kind === 'alley' ? 0.72 : 1.18;
        if (archType === 0 || archType === 1) {
          // Striped Vietnamese fabric awning + valance drop + diagonal iron brackets
          detailBatch.add(
            awningMat,
            makeTexturedBox(awningOut, 0.09, lotW - 0.22, 0.64),
            {
              pos: [faceX - side * (awningOut * 0.48), awningY, bz],
              rot: [0, 0, side * 0.28],
            }
          );
          detailBatch.add(awningMat, new THREE.BoxGeometry(0.05, 0.22, lotW - 0.22), {
            pos: [faceX - side * (awningOut * 0.94), awningY - 0.22, bz],
          });
          for (const brOff of [-lotW * 0.38, lotW * 0.38]) {
            detailBatch.add(ironDarkMat, new THREE.BoxGeometry(awningOut * 0.8, 0.04, 0.04), {
              pos: [faceX - side * (awningOut * 0.42), awningY - 0.22, bz + brOff],
              rot: [0, 0, -side * 0.45],
            });
          }
        } else if (archType === 2) {
          // Molded concrete canopy slab + horizontal backlit shop signboard mounted flush above storefront!
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.85, 0.16, lotW - 0.14), {
            pos: [faceX - side * 0.4, awningY + 0.14, bz],
          });
          detailBatch.add(signFrameMat, new THREE.BoxGeometry(0.18, 0.62, lotW * 0.78), {
            pos: [faceX - side * 0.84, awningY + 0.34, bz],
          });
          detailBatch.add(signGlowMat, new THREE.BoxGeometry(0.06, 0.46, lotW * 0.70), {
            pos: [faceX - side * 0.92, awningY + 0.34, bz],
          });
          // Stylized typography bars inside signboard so it reads as real lettering, not blank color
          detailBatch.add(signFrameMat, new THREE.BoxGeometry(0.04, 0.09, lotW * 0.48), {
            pos: [faceX - side * 0.96, awningY + 0.40, bz - 0.15],
          });
          detailBatch.add(signFrameMat, new THREE.BoxGeometry(0.04, 0.07, lotW * 0.32), {
            pos: [faceX - side * 0.96, awningY + 0.25, bz + 0.22],
          });
        } else {
          // Clay-tile pent eave overhang with warm wood underside
          detailBatch.add(roofMat, makeTexturedBox(0.95, 0.14, lotW - 0.14, 0.64), {
            pos: [faceX - side * 0.44, awningY + 0.08, bz],
            rot: [0, 0, side * 0.34],
          });
        }

        // Upper floors (2nd & optional 3rd story): distinct per archetype!
        const floorCount = bldgH > 6.8 ? 2 : 1;
        for (let fl = 0; fl < floorCount; fl++) {
          const fy = 3.55 + fl * 2.75;
          if (fy + 1.45 > bldgH) break;

          // Horizontal floor molding string-course
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.16, 0.14, lotW - 0.04), {
            pos: [faceX - side * 0.06, fy - 0.22, bz],
          });

          if (archType === 0 && fl === 0) {
            // COLONIAL BALCONY with wrought-iron railings, tall French doors, shutters & balcony flower pots!
            const balcOut = 0.72;
            const balcW = lotW * 0.82;
            detailBatch.add(trimMat, new THREE.BoxGeometry(balcOut, 0.14, balcW), {
              pos: [faceX - side * (balcOut * 0.5), fy - 0.08, bz],
            });
            // Balcony iron top rail + vertical balusters
            detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.05, 0.06, balcW), {
              pos: [faceX - side * (balcOut - 0.06), fy + 0.78, bz],
            });
            for (const endZ of [-balcW * 0.48, balcW * 0.48]) {
              detailBatch.add(ironDarkMat, new THREE.BoxGeometry(balcOut, 0.06, 0.05), {
                pos: [faceX - side * (balcOut * 0.5), fy + 0.78, bz + endZ],
              });
            }
            const barCount = Math.max(5, Math.round(balcW / 0.32));
            for (let b = 0; b <= barCount; b++) {
              const barZ = bz - balcW * 0.47 + (b / barCount) * (balcW * 0.94);
              detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.035, 0.82, 0.035), {
                pos: [faceX - side * (balcOut - 0.06), fy + 0.38, barZ],
              });
            }
            // Tall French balcony door + open louvered shutters
            const doorH = 1.85;
            detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.14, doorH, 1.05), {
              pos: [faceX - side * 0.04, fy + doorH * 0.5, bz],
            });
            detailBatch.add(bIdx % 2 === 0 ? warmGlowMat : glassDarkMat, new THREE.BoxGeometry(0.07, doorH - 0.24, 0.82), {
              pos: [faceX - side * 0.09, fy + doorH * 0.5, bz],
            });
            for (const shSide of [-1, 1]) {
              detailBatch.add(shutterMat, new THREE.BoxGeometry(0.07, doorH - 0.08, 0.42), {
                pos: [faceX - side * 0.11, fy + doorH * 0.5, bz + shSide * 0.76],
              });
            }
            // Cascading balcony planter + bougainvillea bloom!
            detailBatch.add(terracottaPotMat, new THREE.BoxGeometry(0.26, 0.24, 0.85), {
              pos: [faceX - side * (balcOut - 0.22), fy + 0.12, bz + balcW * 0.26],
            });
            detailBatch.add(foliageB, new THREE.DodecahedronGeometry(0.28, 0), {
              pos: [faceX - side * (balcOut - 0.14), fy + 0.42, bz + balcW * 0.26],
            });
            detailBatch.add(bougainvilleaMat, new THREE.SphereGeometry(0.15, 6, 5), {
              pos: [faceX - side * (balcOut + 0.02), fy + 0.54, bz + balcW * 0.22],
            });
          } else if (archType === 2) {
            // RETRO BRISE-SOLEIL SUN-SHADE GRID wrapping a wide strip window
            const winW = lotW * 0.68;
            const winY = fy + 0.92;
            detailBatch.add(trimMat, new THREE.BoxGeometry(0.38, 0.1, winW + 0.24), {
              pos: [faceX - side * 0.18, winY + 0.62, bz],
            });
            detailBatch.add(trimMat, new THREE.BoxGeometry(0.38, 0.1, winW + 0.24), {
              pos: [faceX - side * 0.18, winY - 0.62, bz],
            });
            detailBatch.add(fl === 0 && bIdx % 2 === 0 ? warmGlowMat : glassDarkMat, new THREE.BoxGeometry(0.08, 1.12, winW), {
              pos: [faceX - side * 0.06, winY, bz],
            });
            const finCount = 4;
            for (let fn = 0; fn <= finCount; fn++) {
              const fz = bz - winW * 0.5 + (fn / finCount) * winW;
              detailBatch.add(trimMat, new THREE.BoxGeometry(0.34, 1.24, 0.07), {
                pos: [faceX - side * 0.16, winY, fz],
              });
            }
          } else {
            // Asymmetric shuttered Vietnamese casement windows (varied 1 wide or 2 narrow with sills & lintels)
            const offsets = lotW > 3.6 ? [-lotW * 0.22, lotW * 0.22] : [0];
            for (let wi = 0; wi < offsets.length; wi++) {
              const wz = bz + offsets[wi]!;
              const winW = offsets.length === 1 ? 1.25 : 0.82;
              const winH = 1.28;
              const wy = fy + 0.92;
              // Lintel + projecting sill
              detailBatch.add(trimMat, new THREE.BoxGeometry(0.24, 0.11, winW + 0.34), {
                pos: [faceX - side * 0.10, wy + winH * 0.5 + 0.06, wz],
              });
              detailBatch.add(trimMat, new THREE.BoxGeometry(0.22, 0.09, winW + 0.26), {
                pos: [faceX - side * 0.09, wy - winH * 0.5 - 0.05, wz],
              });
              // Frame + warm lit OR shaded dark-blue interior pane (not all uniformly lit!)
              detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.12, winH, winW), {
                pos: [faceX - side * 0.04, wy, wz],
              });
              const isLit = (bIdx + fl + wi) % 3 !== 1;
              detailBatch.add(isLit ? warmGlowMat : glassDarkMat, new THREE.BoxGeometry(0.06, winH - 0.18, winW - 0.18), {
                pos: [faceX - side * 0.09, wy, wz],
              });
              // Flanking louvered shutters in contrasting colonial green/blue/wood
              for (const sh of [-1, 1]) {
                detailBatch.add(shutterMat, new THREE.BoxGeometry(0.06, winH - 0.04, 0.28), {
                  pos: [faceX - side * 0.09, wy, wz + sh * (winW * 0.5 + 0.16)],
                });
              }
            }
          }

          // Wall-mounted AC outdoor unit on select bays (authentic Saigon/Hanoi detail!)
          if ((bIdx + fl) % 3 === 1 && fl === 0) {
            detailBatch.add(acBoxMat, new THREE.BoxGeometry(0.32, 0.48, 0.64), {
              pos: [faceX - side * 0.18, fy + 0.35, bz + lotW * 0.36],
            });
            detailBatch.add(ironDarkMat, new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), {
              pos: [faceX - side * 0.34, fy + 0.35, bz + lotW * 0.36 + 0.08],
              rot: [0, 0, Math.PI * 0.5],
            });
          }
        }

        // Varied Rooflines & Roof Details (NO MORE FLAT EMPTY BOX TOPS!)
        if (archType === 1) {
          // Pitched Vietnamese red clay-tile roof overhang
          detailBatch.add(roofMat, makeTexturedBox(bldgD * 0.62, 0.22, lotW + 0.06, 0.64), {
            pos: [bx - side * (bldgD * 0.22), bldgH + 0.42, bz],
            rot: [0, 0, side * 0.36],
          });
          detailBatch.add(roofMat, makeTexturedBox(bldgD * 0.62, 0.22, lotW + 0.06, 0.64), {
            pos: [bx + side * (bldgD * 0.22), bldgH + 0.42, bz],
            rot: [0, 0, -side * 0.36],
          });
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.24, 0.24, lotW + 0.12), {
            pos: [bx, bldgH + 0.92, bz],
          });
        } else {
          // Stepped ornamental cornice parapet wall + coping trim
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.32, 0.55, lotW - 0.04), {
            pos: [faceX + side * 0.12, bldgH + 0.27, bz],
          });
          detailBatch.add(wallMat, new THREE.BoxGeometry(0.22, 0.32, lotW * 0.55), {
            pos: [faceX + side * 0.12, bldgH + 0.68, bz],
          });
          detailBatch.add(trimMat, new THREE.BoxGeometry(0.38, 0.1, lotW + 0.04), {
            pos: [faceX + side * 0.1, bldgH + 0.54, bz],
          });
          // Rooftop stainless-steel water tank (`bồn nước inox`) OR vine pergola on select roofs
          if (archType === 2) {
            detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.85, 0.45, 0.85), {
              pos: [bx, bldgH + 0.22, bz - 0.35],
            });
            detailBatch.add(steelMat, new THREE.CylinderGeometry(0.46, 0.46, 1.15, 10), {
              pos: [bx, bldgH + 0.95, bz - 0.35],
              rot: [Math.PI * 0.5, 0, 0],
            });
          } else if (archType === 3) {
            // Rooftop terrace trellis with greenery
            for (let p = -1; p <= 1; p++) {
              detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.1, 1.1, 0.1), {
                pos: [faceX + side * 0.5, bldgH + 0.55, bz + p * (lotW * 0.32)],
              });
            }
            detailBatch.add(woodDarkMat, new THREE.BoxGeometry(1.1, 0.1, lotW * 0.78), {
              pos: [faceX + side * 0.55, bldgH + 1.12, bz],
            });
            detailBatch.add(foliageA, new THREE.DodecahedronGeometry(0.42, 0), {
              pos: [faceX + side * 0.32, bldgH + 0.42, bz - 0.4],
            });
            detailBatch.add(bougainvilleaMat, new THREE.SphereGeometry(0.22, 6, 5), {
              pos: [faceX + side * 0.18, bldgH + 0.62, bz + 0.3],
            });
          }
        }

        // Tasteful, Framed Street Signage (only on SELECT bays — NEVER identical solid sticks on every house!)
        if (spec.kind === 'street' && (bIdx % 3 === 1 || bIdx % 4 === 0)) {
          const signH = 1.45 + (bIdx % 2) * 0.55;
          const signY = 3.85 + (bIdx % 3) * 0.45;
          const signX = faceX - side * 0.88;
          // Steel mounting arms attaching sign cleanly to building wall
          detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.88, 0.06, 0.06), {
            pos: [faceX - side * 0.44, signY + signH * 0.35, bz + 0.32],
          });
          detailBatch.add(ironDarkMat, new THREE.BoxGeometry(0.88, 0.06, 0.06), {
            pos: [faceX - side * 0.44, signY - signH * 0.35, bz + 0.32],
          });
          // Dark metal outer lightbox frame
          detailBatch.add(signFrameMat, new THREE.BoxGeometry(0.56, signH, 0.18), {
            pos: [signX, signY, bz + 0.32],
          });
          // Glowing inner panel inset on both faces
          detailBatch.add(signGlowMat, new THREE.BoxGeometry(0.44, signH - 0.18, 0.22), {
            pos: [signX, signY, bz + 0.32],
          });
          // Graphic lettering bands across vertical sign
          for (let gBar = 0; gBar < 3; gBar++) {
            detailBatch.add(signFrameMat, new THREE.BoxGeometry(0.30, 0.12, 0.25), {
              pos: [signX, signY + (gBar - 1) * (signH * 0.24), bz + 0.32],
            });
          }
        } else if (spec.kind !== 'street' && bIdx % 2 === 1) {
          // Warm silk/paper hanging lantern under eave in alley & market
          detailBatch.add(ironDarkMat, new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), {
            pos: [faceX - side * 0.62, awningY - 0.18, bz],
          });
          detailBatch.add(warmAmberMat, new THREE.SphereGeometry(0.19, 8, 6), {
            pos: [faceX - side * 0.62, awningY - 0.40, bz],
          });
          detailBatch.add(ironDarkMat, new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), {
            pos: [faceX - side * 0.62, awningY - 0.59, bz],
          });
        }

        // Sidewalk life details tucked right next to shop pilasters (non-colliding!)
        if (bIdx % 2 === 0) {
          detailBatch.add(terracottaPotMat, new THREE.CylinderGeometry(0.22, 0.17, 0.34, 8), {
            pos: [faceX - side * 0.36, 0.29, bz - lotW * 0.38],
          });
          detailBatch.add(bIdx % 4 === 0 ? foliageB : foliageA, new THREE.DodecahedronGeometry(0.32, 0), {
            pos: [faceX - side * 0.36, 0.62, bz - lotW * 0.38],
          });
        }
      }
    }

    // 3. Subtle overhead utility cables & festive lantern garland spanning street
    const wireCount = 4;
    for (let k = 0; k < wireCount; k++) {
      const kz = -hd * 0.72 + (k / (wireCount - 1)) * (hd * 1.44);
      const wy = Math.min(h + 0.55, 4.65) + (k % 2) * 0.25;
      detailBatch.add(ironDarkMat, new THREE.BoxGeometry(w + sidewalkW * 1.85, 0.025, 0.025), {
        pos: [0, wy, kz],
      });
      if (spec.kind !== 'street' || k % 2 === 1) {
        for (const lx of [-w * 0.26, 0, w * 0.26]) {
          detailBatch.add(
            Math.abs(lx) < 0.1 ? warmGlowMat : accentMat,
            new THREE.SphereGeometry(0.14, 8, 6),
            {
              pos: [lx, wy - 0.18, kz],
            }
          );
        }
      }
    }
  } else if (spec.kind === 'yard' || spec.kind === 'temple') {
    // Grand 3-bay Vietnamese house (village_yard) or Ornate Temple Pavilion + Tam Quan Gate
    const houseW = Math.min(w * 0.74, 14.6);
    const houseD = 5.0;
    const houseH = spec.kind === 'temple' ? 4.5 : 3.65;
    const backZ = -hd + 1.9;
    const wallMat = pool.getToon({ color: pal.wallHex, map: plasterTex, layer: 'back' });
    const lacquerRedMat = pool.getToon({ color: '#9c2c24', layer: 'mid' });
    const goldMat = pool.getToon({ color: '#e6b447', layer: 'mid' });

    // Raised cut-stone veranda terrace + wide entrance steps with cheek-walls
    solidBatch.add(stoneMat, makeTexturedBox(houseW + 1.6, 0.40, houseD + 2.0, 0.84), {
      pos: [0, 0.20, backZ],
    });
    for (let st = 0; st < 3; st++) {
      solidBatch.add(stoneMat, new THREE.BoxGeometry(3.6 + st * 0.34, 0.13, 0.44), {
        pos: [0, 0.33 - st * 0.115, backZ + houseD * 0.5 + 1.15 + st * 0.40],
      });
    }
    for (const sx of [-1, 1]) {
      detailBatch.add(stoneMat, new THREE.BoxGeometry(0.28, 0.56, 1.45), {
        pos: [sx * 2.1, 0.28, backZ + houseD * 0.5 + 1.55],
      });
    }

    // Textured main hall walls + triple carved timber doorway bays + decorative transom lattices
    solidBatch.add(wallMat, makeTexturedBox(houseW, houseH, houseD - 1.2, 0.9), {
      pos: [0, 0.40 + houseH * 0.5, backZ - 0.6],
    });
    for (const dx of [-houseW * 0.29, 0, houseW * 0.29]) {
      const doorZ = backZ + houseD * 0.5 - 1.15;
      solidBatch.add(woodDarkMat, new THREE.BoxGeometry(1.95, 2.55, 0.24), {
        pos: [dx, 0.40 + 1.28, doorZ],
      });
      solidBatch.add(warmGlowMat, new THREE.BoxGeometry(1.52, 2.05, 0.10), {
        pos: [dx, 0.40 + 1.22, doorZ + 0.08],
      });
      // Door lattice mullions & golden threshold trim
      detailBatch.add(woodDarkMat, new THREE.BoxGeometry(1.54, 0.07, 0.14), {
        pos: [dx, 0.40 + 1.85, doorZ + 0.11],
      });
      detailBatch.add(woodDarkMat, new THREE.BoxGeometry(0.08, 2.05, 0.14), {
        pos: [dx, 0.40 + 1.22, doorZ + 0.11],
      });
    }

    // Crimson & gold horizontal plaque (`hoành phi`) + vertical couplets (`câu đối`)
    detailBatch.add(lacquerRedMat, new THREE.BoxGeometry(2.35, 0.58, 0.12), {
      pos: [0, 0.40 + houseH - 0.55, backZ + houseD * 0.5 + 0.58],
    });
    detailBatch.add(goldMat, new THREE.BoxGeometry(2.15, 0.42, 0.15), {
      pos: [0, 0.40 + houseH - 0.55, backZ + houseD * 0.5 + 0.58],
    });
    detailBatch.add(lacquerRedMat, new THREE.BoxGeometry(1.95, 0.28, 0.18), {
      pos: [0, 0.40 + houseH - 0.55, backZ + houseD * 0.5 + 0.58],
    });
    for (const sx of [-1, 1]) {
      detailBatch.add(lacquerRedMat, new THREE.BoxGeometry(0.26, 2.1, 0.10), {
        pos: [sx * 1.48, 0.40 + 1.75, backZ + houseD * 0.5 + 0.58],
      });
      detailBatch.add(goldMat, new THREE.BoxGeometry(0.10, 1.75, 0.13), {
        pos: [sx * 1.48, 0.40 + 1.75, backZ + houseD * 0.5 + 0.58],
      });
    }

    // Veranda colonnade pillars
    for (let c = 0; c < 6; c++) {
      const cx = -houseW * 0.45 + (c / 5) * houseW * 0.9;
      const col = createTimberColumn(
        houseH,
        spec.kind === 'temple' ? '#7d281f' : pal.woodHex,
        pal.stoneHex,
        `veranda_col_${c}`
      );
      col.position.set(cx, 0.40, backZ + houseD * 0.5 + 0.55);
      col.userData = { nonColliding: true };
      g.add(col);
    }

    // Sweeping textured terracotta roof (dual-tier with upturned corner finials for temple!)
    const roofW = houseW + 2.6;
    const roofD = houseD + 2.8;
    solidBatch.add(tileMat, makeTexturedBox(roofW, 0.26, roofD * 0.58, 0.64), {
      pos: [0, 0.40 + houseH + 0.68, backZ + roofD * 0.22],
      rot: [0.32, 0, 0],
    });
    solidBatch.add(tileMat, makeTexturedBox(roofW, 0.26, roofD * 0.58, 0.64), {
      pos: [0, 0.40 + houseH + 0.68, backZ - roofD * 0.22],
      rot: [-0.32, 0, 0],
    });
    detailBatch.add(goldMat, new THREE.BoxGeometry(roofW + 0.4, 0.26, 0.28), {
      pos: [0, 0.40 + houseH + 1.54, backZ],
    });

    if (spec.kind === 'temple') {
      // Upper second-tier temple roof + upturned `đầu đao` finials
      solidBatch.add(tileMat, makeTexturedBox(roofW * 0.66, 0.24, roofD * 0.40, 0.64), {
        pos: [0, 0.40 + houseH + 2.28, backZ + roofD * 0.12],
        rot: [0.30, 0, 0],
      });
      solidBatch.add(tileMat, makeTexturedBox(roofW * 0.66, 0.24, roofD * 0.40, 0.64), {
        pos: [0, 0.40 + houseH + 2.28, backZ - roofD * 0.12],
        rot: [-0.30, 0, 0],
      });
      detailBatch.add(goldMat, new THREE.BoxGeometry(roofW * 0.68, 0.24, 0.24), {
        pos: [0, 0.40 + houseH + 2.84, backZ],
      });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          detailBatch.add(goldMat, new THREE.ConeGeometry(0.20, 0.65, 5), {
            pos: [sx * (roofW * 0.5 + 0.12), 0.40 + houseH + 0.35, backZ + sz * (roofD * 0.48)],
            rot: [sz * 0.35, 0, -sx * 0.55],
          });
        }
      }
    }

    // Textured courtyard perimeter walls with tiled coping & corner garden planters
    for (const side of [-1, 1]) {
      solidBatch.add(wallMat, makeTexturedBox(0.34, 1.38, d * 0.36, 0.9), {
        pos: [side * (hw - 0.18), 0.69, -hd * 0.35],
      });
      solidBatch.add(wallMat, makeTexturedBox(0.34, 1.38, d * 0.36, 0.9), {
        pos: [side * (hw - 0.18), 0.69, hd * 0.45],
      });
      detailBatch.add(tileMat, makeTexturedBox(0.52, 0.18, d * 0.37, 0.64), {
        pos: [side * (hw - 0.18), 1.46, -hd * 0.35],
      });
      detailBatch.add(tileMat, makeTexturedBox(0.52, 0.18, d * 0.37, 0.64), {
        pos: [side * (hw - 0.18), 1.46, hd * 0.45],
      });
      // Corner garden greenery softening wall transitions
      detailBatch.add(foliageA, new THREE.DodecahedronGeometry(0.85, 0), {
        pos: [side * (hw - 1.05), 0.72, -hd * 0.02],
      });
      detailBatch.add(bougainvilleaMat, new THREE.SphereGeometry(0.28, 6, 5), {
        pos: [side * (hw - 1.15), 1.25, -hd * 0.06],
      });
    }

    // Three-bay South Tam Quan / Village Gate with central raised tiled roof & side wings
    for (const sx of [-1, 1]) {
      solidBatch.add(wallMat, makeTexturedBox(0.72, 3.25, 0.72, 0.9), {
        pos: [sx * 2.2, 1.62, hd - 0.38],
      });
      detailBatch.add(tileMat, new THREE.ConeGeometry(0.76, 0.62, 4), {
        pos: [sx * 2.2, 3.55, hd - 0.38],
        rot: [0, Math.PI * 0.25, 0],
      });
      // Flanking lower gate pillars
      solidBatch.add(wallMat, makeTexturedBox(0.55, 2.35, 0.55, 0.9), {
        pos: [sx * 4.3, 1.18, hd - 0.38],
      });
      detailBatch.add(tileMat, makeTexturedBox(2.4, 0.24, 0.95, 0.64), {
        pos: [sx * 3.25, 2.52, hd - 0.38],
      });
    }
    detailBatch.add(tileMat, makeTexturedBox(5.9, 0.34, 1.28, 0.64), {
      pos: [0, 3.38, hd - 0.38],
    });
    detailBatch.add(lacquerRedMat, new THREE.BoxGeometry(2.1, 0.44, 0.18), {
      pos: [0, 2.86, hd - 0.38],
    });
  } else if (spec.id === 'tropical_island') {
    // Golden sandy tropical island shoreline + shallow lagoon rim + leaning coconut palms + wooden jetty
    const sandMat = pool.getToon({ color: '#e6ca8e', layer: 'back' });
    const lagoonMat = pool.getToon({ color: '#29b6c7', layer: 'back' });
    const palmTrunkMat = pool.getToon({ color: '#825b38', map: woodTex, layer: 'back' });
    const palmLeafMatA = pool.getToon({ color: '#2b8a3e', layer: 'back' });
    const palmLeafMatB = pool.getToon({ color: '#40a84c', layer: 'back' });
    const coconutMat = pool.getToon({ color: '#5c3a1e', layer: 'mid' });

    // Raised sandy island mound & turquoise lagoon shelf around the perimeter
    solidBatch.add(lagoonMat, new THREE.CylinderGeometry(18.5, 20.5, 0.08, 28), {
      pos: [0, -0.02, 0],
    });
    solidBatch.add(sandMat, new THREE.CylinderGeometry(13.2, 15.2, 0.22, 24), {
      pos: [0, -0.08, 0.5],
    });

    // Timber island jetty stretching north over the turquoise lagoon
    const jettyW = 3.8;
    const jettyLen = 8.4;
    for (let i = 0; i < 16; i++) {
      const pz = -5.6 - i * (jettyLen / 16);
      solidBatch.add(woodMat, new THREE.BoxGeometry(jettyW, 0.11, 0.44), {
        pos: [0, 0.14, pz],
      });
    }
    for (let p = 0; p < 4; p++) {
      const pz = -6.0 - p * 2.5;
      for (const sx of [-1, 1]) {
        solidBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.11, 0.13, 1.45, 8), {
          pos: [sx * (jettyW * 0.46), 0.18, pz],
        });
        if (p === 0 || p === 3) {
          detailBatch.add(warmAmberMat, new THREE.SphereGeometry(0.14, 8, 6), {
            pos: [sx * (jettyW * 0.46), 1.05, pz],
          });
        }
      }
    }

    // Ring of leaning tropical coconut palms & coastal boulders
    const palmCount = 14;
    for (let i = 0; i < palmCount; i++) {
      const ang = (i / palmCount) * Math.PI * 2 + 0.18;
      // Keep north jetty opening & south camera corridor clear
      if ((ang > 4.2 && ang < 5.2) || (ang > 1.25 && ang < 1.9)) continue;
      const rad = 9.4 + (i % 3) * 1.4;
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      const leanDirX = -Math.cos(ang) * 0.35;
      const leanDirZ = -Math.sin(ang) * 0.35;
      const segs = 5;
      let cx = px;
      let cz = pz;
      let cy = 0.0;
      for (let s = 0; s < segs; s++) {
        const segH = 1.05;
        cx += leanDirX * (0.28 + s * 0.06);
        cz += leanDirZ * (0.28 + s * 0.06);
        cy += segH * 0.88;
        detailBatch.add(palmTrunkMat, new THREE.CylinderGeometry(0.15 - s * 0.014, 0.19 - s * 0.014, segH, 7), {
          pos: [cx, cy - segH * 0.35, cz],
        });
      }
      // 3 coconuts under the crown
      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2;
        detailBatch.add(coconutMat, new THREE.SphereGeometry(0.15, 7, 6), {
          pos: [cx + Math.cos(ca) * 0.22, cy + 0.08, cz + Math.sin(ca) * 0.22],
        });
      }
      // 6 radially arching palm fronds anchored to the crown top (YXZ pitches outward & downward)
      for (let f = 0; f < 6; f++) {
        const fa = (f / 6) * Math.PI * 2 + i * 0.3;
        detailBatch.add(f % 2 === 0 ? palmLeafMatA : palmLeafMatB, new THREE.BoxGeometry(0.46, 0.08, 2.35), {
          pos: [cx + Math.cos(fa) * 1.12, cy - 0.12, cz + Math.sin(fa) * 1.12],
          rot: [0.26, Math.PI * 0.5 - fa, 0],
          order: 'YXZ',
        });
      }
      if (i % 2 === 0) {
        detailBatch.add(stoneMat, new THREE.DodecahedronGeometry(0.68 + (i % 3) * 0.2, 0), {
          pos: [px * 0.92, 0.28, pz * 0.92],
        });
      }
    }
  } else if (spec.kind === 'waterfront') {
    // Individually planked timber dock pier + cross-stringers + rope-wrapped pilings + bamboo sampan
    const pierW = 5.6;
    const pierD = d * 0.56;
    const plankCount = 26;
    const plankStep = pierD / plankCount;
    const plankMatA = pool.getToon({ color: '#7a5738', map: woodTex, layer: 'back' });
    const plankMatB = pool.getToon({ color: '#69492e', map: woodTex, layer: 'back' });
    const ropeMat = pool.getToon({ color: '#c8ab76', layer: 'mid' });
    const bambooMat = pool.getToon({ color: '#c4a468', layer: 'back' });

    for (let i = 0; i < plankCount; i++) {
      const pz = -hd * 0.15 - pierD * 0.5 + (i + 0.5) * plankStep;
      solidBatch.add(i % 2 === 0 ? plankMatA : plankMatB, new THREE.BoxGeometry(pierW, 0.12, plankStep - 0.04), {
        pos: [0, 0.10, pz],
      });
    }
    // Longitudinal timber under-beams
    for (const bx of [-pierW * 0.42, 0, pierW * 0.42]) {
      solidBatch.add(woodDarkMat, new THREE.BoxGeometry(0.18, 0.20, pierD), {
        pos: [bx, -0.02, -hd * 0.15],
      });
    }
    // Mooring pilings with coiled hemp rope & warm dock lanterns on alternate posts
    for (let p = 0; p < 5; p++) {
      const pz = -hd * 0.42 + p * (pierD / 4.2);
      for (const sx of [-1, 1]) {
        const px = sx * (pierW * 0.47);
        solidBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.13, 0.15, 1.75, 8), {
          pos: [px, 0.22, pz],
        });
        detailBatch.add(ropeMat, new THREE.TorusGeometry(0.15, 0.032, 6, 12), {
          pos: [px, 0.68, pz],
          rot: [Math.PI * 0.5, 0, 0],
        });
        if (p === 0 || p === 2) {
          detailBatch.add(woodMat, new THREE.CylinderGeometry(0.045, 0.055, 1.35, 6), {
            pos: [px, 1.38, pz],
          });
          detailBatch.add(warmAmberMat, new THREE.SphereGeometry(0.16, 8, 6), {
            pos: [px, 2.08, pz],
          });
        }
      }
    }
    // Stepped stone quay embankment connecting seamlessly to shore
    solidBatch.add(stoneMat, makeTexturedBox(w + 12, 0.46, 4.8, 0.84), {
      pos: [0, -0.04, hd * 0.42],
    });
    // Detailed moored Vietnamese sampan with woven bamboo canopy (`mui thuyền`) & lantern
    const boatX = pierW * 0.78;
    const boatZ = -2.3;
    detailBatch.add(woodMat, new THREE.BoxGeometry(1.42, 0.36, 4.9), {
      pos: [boatX, -0.04, boatZ],
      rot: [0, 0.18, 0],
    });
    detailBatch.add(woodDarkMat, new THREE.BoxGeometry(1.52, 0.10, 5.1), {
      pos: [boatX, 0.15, boatZ],
      rot: [0, 0.18, 0],
    });
    detailBatch.add(bambooMat, new THREE.CylinderGeometry(0.62, 0.64, 1.9, 10, 1, false, -Math.PI * 0.5, Math.PI), {
      pos: [boatX, 0.18, boatZ - 0.1],
      rot: [-Math.PI * 0.5, 0.18, 0],
      order: 'YXZ',
    });
    detailBatch.add(warmGlowMat, new THREE.SphereGeometry(0.13, 8, 6), {
      pos: [boatX - 0.12, 0.56, boatZ + 1.0],
    });
  } else if (spec.id === 'war_battlefield') {
    // Sandbag defense perimeter, steel anti-tank Czech hedgehogs, wooden lookout posts & trench duckboards
    const sandbagMatA = pool.getToon({ color: '#bca272', layer: 'back' });
    const sandbagMatB = pool.getToon({ color: '#a88f62', layer: 'back' });
    const oliveSteelMat = pool.getToon({ color: '#4c5b3c', layer: 'back' });
    const rustedSteelMat = pool.getToon({ color: '#474c52', layer: 'back' });
    const crateWoodMat = pool.getToon({ color: '#6b5336', map: woodTex, layer: 'back' });

    // Perimeter ring of sandbag emplacements & Czech hedgehogs
    const sectorCount = 12;
    for (let i = 0; i < sectorCount; i++) {
      const ang = (i / sectorCount) * Math.PI * 2;
      if (ang > 1.15 && ang < 1.98) continue;
      const rad = 9.8 + (i % 2) * 1.25;
      const sx = Math.cos(ang) * rad;
      const sz = Math.sin(ang) * rad;
      const yaw = -ang + Math.PI * 0.5;

      // 3-course stacked sandbag wall segment
      for (let row = 0; row < 3; row++) {
        for (let b = -1; b <= 1; b++) {
          const off = (b + (row % 2) * 0.28) * 0.72;
          const bx = sx + Math.cos(yaw) * off;
          const bz = sz - Math.sin(yaw) * off;
          detailBatch.add(
            (row + b) % 2 === 0 ? sandbagMatA : sandbagMatB,
            new THREE.BoxGeometry(0.68, 0.26, 0.42),
            { pos: [bx, 0.14 + row * 0.24, bz], rot: [0, yaw, 0] }
          );
        }
      }

      // Steel anti-tank Czech hedgehog (3 crossed girders) on alternating sectors
      if (i % 2 === 0) {
        const hx = Math.cos(ang) * (rad + 1.85);
        const hz = Math.sin(ang) * (rad + 1.85);
        detailBatch.add(rustedSteelMat, new THREE.BoxGeometry(0.14, 1.55, 0.14), {
          pos: [hx, 0.65, hz],
          rot: [0.62, ang, 0.45],
        });
        detailBatch.add(rustedSteelMat, new THREE.BoxGeometry(0.14, 1.55, 0.14), {
          pos: [hx, 0.65, hz],
          rot: [-0.62, ang + 1.05, 0.45],
        });
        detailBatch.add(rustedSteelMat, new THREE.BoxGeometry(0.14, 1.55, 0.14), {
          pos: [hx, 0.65, hz],
          rot: [0.45, ang + 2.1, -0.62],
        });
      }
    }

    // Two timber military watchtowers flanking the northern horizon
    for (const side of [-1, 1]) {
      const tx = side * 9.5;
      const tz = -9.2;
      for (const lx of [-0.75, 0.75]) {
        for (const lz of [-0.75, 0.75]) {
          solidBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.09, 0.11, 4.4, 6), {
            pos: [tx + lx, 2.2, tz + lz],
          });
        }
      }
      solidBatch.add(crateWoodMat, new THREE.BoxGeometry(2.1, 0.18, 2.1), {
        pos: [tx, 3.25, tz],
      });
      solidBatch.add(oliveSteelMat, new THREE.BoxGeometry(2.45, 0.22, 2.45), {
        pos: [tx, 4.65, tz],
      });
      detailBatch.add(warmAmberMat, new THREE.SphereGeometry(0.16, 8, 6), {
        pos: [tx, 4.18, tz + 0.85],
      });
    }

    // Timber trench duckboard walkway leading from south entry
    for (let k = 0; k < 10; k++) {
      detailBatch.add(crateWoodMat, new THREE.BoxGeometry(1.45, 0.06, 0.34), {
        pos: [0, 0.03, 2.8 + k * 0.85],
      });
    }
  } else if (spec.id === 'prehistoric_valley') {
    // Primordial basalt spires, distant smoking volcanic peaks & giant Jurassic tree-ferns
    const basaltMat = pool.getToon({ color: '#4b4744', map: stoneTex, layer: 'back' });
    const volcanoMat = pool.getToon({ color: '#3b3432', layer: 'back' });
    const lavaGlowMat = pool.getToon({
      color: '#ff6a1a',
      emissive: '#ff4500',
      emissiveIntensity: 0.95,
      layer: 'mid',
    });
    const fernMatA = pool.getToon({ color: '#2b6b3f', layer: 'back' });
    const fernMatB = pool.getToon({ color: '#468c4c', layer: 'back' });

    // Three dramatic volcanic peaks framing the northern skyline
    const peaks: [number, number, number, number][] = [
      [-11.5, -16.5, 5.4, 9.2],
      [1.2, -19.0, 6.8, 12.2],
      [12.8, -15.5, 4.8, 8.0],
    ];
    for (const [vx, vz, vr, vh] of peaks) {
      solidBatch.add(volcanoMat, new THREE.CylinderGeometry(vr * 0.22, vr, vh, 8), {
        pos: [vx, vh * 0.5 - 0.1, vz],
      });
      detailBatch.add(lavaGlowMat, new THREE.CylinderGeometry(vr * 0.20, vr * 0.14, 0.35, 8), {
        pos: [vx, vh - 0.15, vz],
      });
      detailBatch.add(lavaGlowMat, new THREE.BoxGeometry(0.55, vh * 0.72, 0.35), {
        pos: [vx, vh * 0.52, vz + vr * 0.44],
        rot: [-0.38, 0, 0],
      });
    }

    // Ring of giant prehistoric tree-ferns & jagged basalt spires
    const ringCount = 16;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + 0.15;
      if (ang > 1.2 && ang < 1.9) continue;
      const rad = 9.8 + (i % 3) * 1.6;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;

      if (i % 3 === 0) {
        // Jagged hexagonal basalt rock formation
        const spireH = 2.6 + (i % 4) * 0.9;
        detailBatch.add(basaltMat, new THREE.CylinderGeometry(0.45, 1.15, spireH, 6), {
          pos: [fx, spireH * 0.5, fz],
        });
        detailBatch.add(basaltMat, new THREE.CylinderGeometry(0.32, 0.78, spireH * 0.65, 6), {
          pos: [fx + 0.9, spireH * 0.32, fz - 0.4],
        });
      } else {
        // Giant Jurassic tree-fern with layered radiating fronds
        const trunkH = 3.2 + (i % 3) * 0.85;
        detailBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.18, 0.34, trunkH, 7), {
          pos: [fx, trunkH * 0.5, fz],
        });
        for (let f = 0; f < 6; f++) {
          const fa = (f / 6) * Math.PI * 2;
          detailBatch.add(f % 2 === 0 ? fernMatA : fernMatB, new THREE.BoxGeometry(0.68, 0.12, 2.45), {
            pos: [fx + Math.cos(fa) * 1.18, trunkH - 0.22, fz + Math.sin(fa) * 1.18],
            rot: [0.26, Math.PI * 0.5 - fa, 0],
            order: 'YXZ',
          });
        }
      }
    }
  } else if (spec.id === 'underwater_reef') {
    // Shimmering seabed canyon with coral arches, basalt reef shelves & descending sunlit water rays
    const reefRockMat = pool.getToon({ color: '#396d82', map: stoneTex, layer: 'back' });
    const coralTeal = pool.getToon({ color: '#14b8a6', layer: 'mid' });
    const coralRose = pool.getToon({ color: '#fb7185', layer: 'mid' });
    const coralGold = pool.getToon({ color: '#f59e0b', layer: 'mid' });
    const causticMat = createStyleToonMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.6,
      layer: 'back',
    });
    causticMat.transparent = true;
    causticMat.opacity = 0.16;
    causticMat.side = THREE.DoubleSide;

    // Dramatic stone reef arch framing the back skyline
    solidBatch.add(reefRockMat, new THREE.CylinderGeometry(1.1, 1.8, 7.2, 8), { pos: [-5.8, 3.6, -9.8] });
    solidBatch.add(reefRockMat, new THREE.CylinderGeometry(1.1, 1.8, 7.2, 8), { pos: [5.8, 3.6, -9.8] });
    solidBatch.add(reefRockMat, new THREE.BoxGeometry(13.2, 1.8, 2.4), { pos: [0, 7.1, -9.8] });

    // Ring of reef rock shelves, brain corals & branching reef walls
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.18;
      if (ang > 1.15 && ang < 2.0) continue;
      const rad = 9.4 + (i % 3) * 1.5;
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;
      const rh = 1.8 + (i % 4) * 0.9;
      detailBatch.add(reefRockMat, new THREE.DodecahedronGeometry(1.6 + (i % 2) * 0.6, 0), {
        pos: [rx, rh * 0.45, rz],
        scale: [1.1, rh * 0.42, 1.0],
      });
      const cMat = i % 3 === 0 ? coralRose : i % 3 === 1 ? coralTeal : coralGold;
      detailBatch.add(cMat, new THREE.DodecahedronGeometry(0.68, 0), {
        pos: [rx * 0.92, rh * 0.85, rz * 0.92],
      });
    }

    // Descending underwater sunbeams from the ocean surface
    for (let r = -2; r <= 2; r++) {
      detailBatch.add(causticMat, new THREE.ConeGeometry(1.5, 11.5, 8, 1, true), {
        pos: [r * 3.4, 5.8, -3.5 + (r % 2) * 2.4],
        rot: [0.12, 0, -0.18],
      });
    }
  } else if (spec.id === 'rice_field_farm') {
    // Terraced golden-green rice paddies, earthen bunds, irrigation channels & wooden farm barn
    const paddyGreen = pool.getToon({ color: '#6ea842', layer: 'back' });
    const paddyGold = pool.getToon({ color: '#cfa33e', layer: 'back' });
    const bundDirt = pool.getToon({ color: '#7d623d', map: stoneTex, layer: 'back' });
    const canalWater = pool.getToon({ color: '#3b8fb0', layer: 'back' });

    // Surrounding golden & emerald rice terraces
    for (let s = -1; s <= 1; s += 2) {
      for (let row = 0; row < 3; row++) {
        const rx = s * (8.4 + row * 2.8);
        detailBatch.add(row % 2 === 0 ? paddyGold : paddyGreen, new THREE.BoxGeometry(2.5, 0.36, 18.0), {
          pos: [rx, 0.18 + row * 0.14, -1.0],
        });
        detailBatch.add(bundDirt, new THREE.BoxGeometry(0.32, 0.44, 18.2), {
          pos: [rx - s * 1.32, 0.22 + row * 0.12, -1.0],
        });
      }
    }
    // Irrigation ditch across the north border
    detailBatch.add(canalWater, new THREE.BoxGeometry(24.0, 0.12, 1.5), { pos: [0, 0.04, -8.8] });

    // Thatched rural farm barn on north-west ridge
    const barnWall = pool.getToon({ color: '#c49b6c', map: woodTex, layer: 'back' });
    const thatchRoof = pool.getToon({ color: '#c29a3b', layer: 'back' });
    solidBatch.add(barnWall, new THREE.BoxGeometry(5.6, 2.8, 3.6), { pos: [-5.6, 1.4, -11.4] });
    solidBatch.add(thatchRoof, new THREE.ConeGeometry(4.4, 2.1, 4), {
      pos: [-5.6, 3.85, -11.4],
      rot: [0, Math.PI * 0.25, 0],
    });
  } else if (spec.id === 'train_station') {
    // Raised concrete platform, tactile yellow edge strip, twin steel rail tracks, wooden sleepers & canopy
    const railSteel = pool.getToon({ color: '#64748b', layer: 'back' });
    const safetyYellow = pool.getToon({ color: '#eab308', layer: 'mid' });
    const canopyMat = pool.getToon({ color: '#334155', layer: 'back' });
    const glassCanopy = pool.getToon({ color: '#93c5fd', layer: 'back' });

    // Raised platform floor on west half + yellow warning line
    solidBatch.add(stoneMat, new THREE.BoxGeometry(5.8, 0.42, 24.0), { pos: [-3.1, 0.21, 0] });
    detailBatch.add(safetyYellow, new THREE.BoxGeometry(0.28, 0.03, 24.0), { pos: [-0.45, 0.43, 0] });

    // Vaulted station canopy pillars & overhang
    for (let z = -9; z <= 9; z += 4.5) {
      solidBatch.add(canopyMat, new THREE.CylinderGeometry(0.14, 0.16, 4.4, 8), { pos: [-4.2, 2.4, z] });
    }
    solidBatch.add(canopyMat, new THREE.BoxGeometry(5.4, 0.22, 22.0), { pos: [-3.2, 4.6, 0] });
    detailBatch.add(glassCanopy, new THREE.BoxGeometry(2.4, 0.08, 21.0), { pos: [-1.4, 4.72, 0] });

    // Twin steel rails + wooden railway sleepers on the east half
    for (const railX of [1.4, 2.85]) {
      detailBatch.add(railSteel, new THREE.BoxGeometry(0.11, 0.12, 24.0), { pos: [railX, 0.14, 0] });
    }
    for (let z = -11.5; z <= 11.5; z += 0.85) {
      detailBatch.add(woodDarkMat, new THREE.BoxGeometry(2.35, 0.08, 0.22), { pos: [2.12, 0.05, z] });
    }
    // Far platform wall & station sign
    const stationWallMat = pool.getToon({ color: pal.wallHex, map: stoneTex, layer: 'back' });
    solidBatch.add(stationWallMat, new THREE.BoxGeometry(0.4, 3.6, 24.0), { pos: [5.6, 1.8, 0] });
  } else if (spec.id === 'park_garden') {
    // Formal stone garden walkways, trimmed boxwood hedges & flowering park trees
    const pathMat = pool.getToon({ color: '#c4baa4', map: stoneTex, layer: 'back' });
    const hedgeMat = pool.getToon({ color: '#2f6d34', layer: 'back' });
    const blossomMat = pool.getToon({ color: '#f472b6', layer: 'mid' });

    // Crossed stone garden promenade & central plaza circle
    detailBatch.add(pathMat, new THREE.CylinderGeometry(4.4, 4.5, 0.06, 20), { pos: [0, 0.03, 0] });
    detailBatch.add(pathMat, new THREE.BoxGeometry(2.6, 0.05, 22.0), { pos: [0, 0.025, 0] });
    detailBatch.add(pathMat, new THREE.BoxGeometry(22.0, 0.05, 2.6), { pos: [0, 0.025, 0] });

    // Trimmed boxwood hedges framing the 4 lawn quadrants
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        solidBatch.add(hedgeMat, new THREE.BoxGeometry(5.2, 0.72, 0.58), { pos: [sx * 5.6, 0.36, sz * 2.2] });
        solidBatch.add(hedgeMat, new THREE.BoxGeometry(0.58, 0.72, 5.2), { pos: [sx * 2.2, 0.36, sz * 5.6] });
      }
    }

    // Ring of ornamental park trees & pink cherry-blossom accents
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.22;
      if (ang > 1.25 && ang < 1.85) continue;
      const rad = 10.2 + (i % 2) * 1.4;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      detailBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.16, 0.24, 3.4, 7), { pos: [tx, 1.7, tz] });
      detailBatch.add(i % 3 === 0 ? blossomMat : foliageB, new THREE.DodecahedronGeometry(1.75, 0), {
        pos: [tx, 4.1, tz],
      });
    }
  } else if (spec.id === 'mountain_pass') {
    // Dramatic highland granite cliffs on west, asphalt pass lane markings, pine ridges & valley overlook on east
    const cliffMat = pool.getToon({ color: '#6b727a', map: stoneTex, layer: 'back' });
    const cliffDark = pool.getToon({ color: '#4b5563', layer: 'back' });
    const laneYellow = pool.getToon({ color: '#facc15', layer: 'mid' });

    // Center dashed yellow mountain road line
    for (let z = -10.5; z <= 10.5; z += 2.6) {
      detailBatch.add(laneYellow, new THREE.BoxGeometry(0.18, 0.025, 1.3), { pos: [0, 0.015, z] });
    }
    // Towering stepped granite rock cliffs along the west side
    for (let z = -10; z <= 10; z += 3.6) {
      const ch = 6.2 + ((Math.abs(Math.round(z)) * 3) % 4) * 1.2;
      solidBatch.add(cliffMat, new THREE.BoxGeometry(5.5, ch, 4.2), { pos: [-9.2, ch * 0.5, z] });
      detailBatch.add(cliffDark, new THREE.DodecahedronGeometry(2.4, 0), { pos: [-7.2, ch * 0.35, z + 0.8] });
    }
    // Distant highland blue peaks rising across the eastern valley
    for (let p = -1; p <= 1; p++) {
      detailBatch.add(cliffDark, new THREE.ConeGeometry(7.5, 11.5 + Math.abs(p) * 2.5, 6), {
        pos: [17.5, 4.2, p * 9.5 - 4.0],
      });
    }
    // Highland pine clusters clinging to ridges
    for (let z = -9; z <= 9; z += 4.5) {
      detailBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.14, 0.24, 3.2, 6), { pos: [-6.4, 1.6, z] });
      detailBatch.add(foliageA, new THREE.ConeGeometry(1.4, 3.2, 7), { pos: [-6.4, 3.8, z] });
    }
  } else if (spec.kind === 'forest') {
    // Multi-species woodland: pines + spreading broadleaf multi-lobe trees + mossy rocks + wildflower trail
    const mossRockMat = pool.getToon({ color: '#6b7265', map: stoneTex, layer: 'back' });
    const autumnLeafMat = pool.getToon({ color: '#c4833e', layer: 'back' });
    const wildFlowerMat = pool.getToon({ color: '#efd067', layer: 'mid' });

    const ringCount = 18;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      if (ang > 1.2 && ang < 1.85) continue;
      const rad = Math.max(hw, hd) * 0.82 + (i % 3) * 1.65;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const trunkH = 4.2 + rng() * 2.8;

      detailBatch.add(woodDarkMat, new THREE.CylinderGeometry(0.16, 0.32, trunkH, 7), {
        pos: [tx, trunkH * 0.5, tz],
      });

      if (i % 3 === 0) {
        // Layered highland pine
        detailBatch.add(foliageA, new THREE.ConeGeometry(2.0 + rng() * 0.5, 3.6, 7), {
          pos: [tx, trunkH * 0.78, tz],
        });
        detailBatch.add(foliageB, new THREE.ConeGeometry(1.5, 3.0, 7), {
          pos: [tx, trunkH * 0.78 + 1.6, tz],
        });
        detailBatch.add(foliageC, new THREE.ConeGeometry(0.95, 2.2, 7), {
          pos: [tx, trunkH * 0.78 + 3.0, tz],
        });
      } else {
        // Organic 3-lobe broadleaf canopy with dappled color variation
        const primaryCrown = i % 5 === 1 ? autumnLeafMat : i % 2 === 0 ? foliageB : foliageA;
        const secCrown = i % 5 === 1 ? foliageC : foliageC;
        detailBatch.add(primaryCrown, new THREE.DodecahedronGeometry(1.85 + rng() * 0.45, 0), {
          pos: [tx, trunkH + 0.75, tz],
        });
        detailBatch.add(secCrown, new THREE.DodecahedronGeometry(1.35, 0), {
          pos: [tx + 0.95, trunkH + 0.35, tz + 0.45],
        });
        detailBatch.add(foliageA, new THREE.DodecahedronGeometry(1.25, 0), {
          pos: [tx - 0.85, trunkH + 0.45, tz - 0.55],
        });
      }

      // Mossy boulders & fern tufts nestled at tree roots
      if (i % 2 === 0) {
        detailBatch.add(mossRockMat, new THREE.DodecahedronGeometry(0.55 + rng() * 0.35, 0), {
          pos: [tx * 0.88, 0.25, tz * 0.88],
        });
      }
    }

    // Winding mossy stepping-stone trail + wildflowers
    for (let s = 0; s < 9; s++) {
      const sx = Math.sin(s * 0.58) * 1.0;
      const sz = hd * 0.22 + s * 1.38;
      detailBatch.add(stoneMat, new THREE.CylinderGeometry(0.46, 0.54, 0.09, 7), {
        pos: [sx, 0.035, sz],
      });
      if (s % 2 === 0) {
        detailBatch.add(foliageB, new THREE.DodecahedronGeometry(0.28, 0), {
          pos: [sx + (s % 4 === 0 ? 0.85 : -0.85), 0.16, sz + 0.2],
        });
        detailBatch.add(wildFlowerMat, new THREE.SphereGeometry(0.09, 6, 5), {
          pos: [sx + (s % 4 === 0 ? 0.92 : -0.92), 0.34, sz + 0.22],
        });
      }
    }
  }

  solidBatch.flushToGroup(g, {
    namePrefix: `ext_arch_solid_${spec.kind}`,
    userData: { nonColliding: spec.kind === 'waterfront' || spec.kind === 'forest' },
    castShadow: true,
    receiveShadow,
  });

  detailBatch.flushToGroup(g, {
    namePrefix: `ext_arch_detail_${spec.kind}`,
    userData: { nonColliding: true },
    castShadow: false,
    receiveShadow,
  });

  return g;
}

export function buildSceneShell(
  spec: SceneSpecV3,
  seed: number,
  options?: { receiveShadow?: boolean }
): BuiltShell {
  const receiveShadow = options?.receiveShadow ?? true;
  const group = new THREE.Group();
  group.name = `shell_${spec.id}`;

  const pal = getShellPalette(spec);
  const { w, h, peakH, d } = spec.dimsReal;
  const hw = w * 0.5;
  const hd = d * 0.5;

  // 1. Real-meter textured floor (+ woven rug when specified)
  const floorGroup = createSceneFloor({
    widthM: w,
    depthM: d,
    floor: spec.floor,
    floorHex: pal.floorHex,
    rugHex: pal.rugHex,
    seed,
    receiveShadow,
  });
  group.add(floorGroup);

  // 2. Track per-wall groups, attached exterior porches, gable fills, portal rooms & cutaway state
  const wallGroups = new Map<string, THREE.Group>();
  const porchSideGroups = new Map<string, THREE.Group>();
  const gableFills: THREE.Mesh[] = [];
  const portalGroups: THREE.Group[] = [];
  let explicitCutaways = new Set<string>();
  let dollhouseHidden = new Set<string>();
  let dollhouseActive = false;

  const getHiddenWallIds = (): ReadonlySet<string> => {
    const combined = new Set<string>();
    for (const id of explicitCutaways) combined.add(id);
    for (const id of dollhouseHidden) combined.add(id);
    return combined;
  };

  const syncWallVisibility = () => {
    const hiddenWalls = getHiddenWallIds();
    for (const [id, wg] of wallGroups.entries()) {
      wg.visible = !hiddenWalls.has(id);
    }
    for (const [sideId, pg] of porchSideGroups.entries()) {
      pg.visible = !hiddenWalls.has(sideId);
    }
    const roofVisible = !hiddenWalls.has('roof');
    for (const gable of gableFills) {
      gable.visible = roofVisible;
    }
    for (const portal of portalGroups) {
      portal.visible = !dollhouseActive;
    }
  };

  // 3. Build thick interior walls with openings, pilasters, wainscot, skirting, cornice & portal rooms
  if (spec.shell.walls.length > 0) {
    const skirtMat = createStyleToonMaterial({ color: pal.woodHex, layer: 'back' });
    const trimAccentMat = createStyleToonMaterial({ color: pal.accentHex, layer: 'back' });
    const wainTex = getCrispSceneTexture('wainscot_wood', pal.wainscotHex, seed + 31);
    const wainMat = createStyleToonMaterial({ color: pal.wainscotHex, map: wainTex, layer: 'back' });

    for (const wallSpec of spec.shell.walls) {
      const wg = new THREE.Group();
      wg.name = `wall_group_${wallSpec.id}`;
      wg.userData.wallId = wallSpec.id;
      const wallH = wallSpec.heightOverrideM ?? h;
      const placement = getWallPlacement(wallSpec.id, hw, hd, wallSpec.thicknessM);
      wg.position.set(placement.pos[0], placement.pos[1], placement.pos[2]);
      wg.rotation.y = placement.rotY;

      const wallOpenings = spec.shell.openings.filter((op) => op.wall === wallSpec.id);
      const wallTex = getCrispSceneTexture(wallSpec.material, pal.wallHex, seed + wallSpec.id.length * 19);
      const wallMat = createStyleToonMaterial({
        color: pal.wallHex,
        map: wallTex,
        layer: 'back',
      });
      const cycleM = TEXTURE_CYCLE_METERS[wallSpec.material];
      const segs = buildWallSegments(placement.span, wallH, wallSpec.wainscotHeightM, wallOpenings);

      segs.forEach((seg, sIdx) => {
        const segW = seg.u1 - seg.u0;
        const segH = seg.y1 - seg.y0;
        const geo = new THREE.BoxGeometry(segW, segH, wallSpec.thicknessM);
        applyWorldMeterPlaneUVs(
          geo,
          segW,
          segH,
          seg.isWainscot ? TEXTURE_CYCLE_METERS.wainscot_wood : cycleM,
          seg.u0 + placement.span * 0.5,
          seg.y0
        );
        const mesh = new THREE.Mesh(geo, seg.isWainscot ? wainMat : wallMat);
        mesh.position.set((seg.u0 + seg.u1) * 0.5, (seg.y0 + seg.y1) * 0.5, 0);
        mesh.receiveShadow = receiveShadow;
        mesh.castShadow = true;
        mesh.name = `wall_${wallSpec.id}_${seg.isWainscot ? 'wain' : 'upper'}_${sIdx}`;
        mesh.userData = {
          wallId: wallSpec.id,
          isFlatPlane: true,
          textureCycleM: seg.isWainscot ? TEXTURE_CYCLE_METERS.wainscot_wood : cycleM,
        };
        wg.add(mesh);
      });

      // Architectural skirting baseboard, dado chair-rail, upper cornice & corner timber pilasters
      if (wallSpec.skirtingHeightM > 0.02) {
        const skirt = new THREE.Mesh(
          new THREE.BoxGeometry(placement.span, wallSpec.skirtingHeightM, 0.032),
          skirtMat
        );
        skirt.position.set(0, wallSpec.skirtingHeightM * 0.5, wallSpec.thicknessM * 0.5 + 0.015);
        skirt.name = `wall_${wallSpec.id}_skirting`;
        skirt.userData = { wallId: wallSpec.id, nonColliding: true };
        wg.add(skirt);
      }
      if (wallSpec.wainscotHeightM > 0.1) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(placement.span, 0.06, 0.05), skirtMat);
        rail.position.set(0, wallSpec.wainscotHeightM + 0.025, wallSpec.thicknessM * 0.5 + 0.022);
        rail.name = `wall_${wallSpec.id}_dado_rail`;
        rail.userData = { wallId: wallSpec.id, nonColliding: true };
        wg.add(rail);
      }
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(placement.span, 0.09, 0.08), skirtMat);
      cornice.position.set(0, wallH - 0.045, wallSpec.thicknessM * 0.5 + 0.032);
      cornice.name = `wall_${wallSpec.id}_cornice`;
      cornice.userData = { wallId: wallSpec.id, nonColliding: true };
      wg.add(cornice);

      // Subtle corner pilasters framing the interior architecture
      for (const endU of [-placement.span * 0.5 + 0.08, placement.span * 0.5 - 0.08]) {
        const pilaster = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, wallH - 0.08, 0.045),
          spec.id === 'modern_office' ? trimAccentMat : skirtMat
        );
        pilaster.position.set(endU, wallH * 0.5, wallSpec.thicknessM * 0.5 + 0.02);
        pilaster.name = `wall_${wallSpec.id}_pilaster_${endU > 0 ? 'r' : 'l'}`;
        pilaster.userData = { wallId: wallSpec.id, nonColliding: true };
        wg.add(pilaster);
      }

      // Mount recessed window & door frames (+ connected portal rooms)
      for (const op of wallOpenings) {
        if (op.kind === 'window') {
          const winFrame = createTrueWindowFrame({
            id: op.id,
            widthM: op.widthM,
            heightM: op.heightM,
            wallThicknessM: wallSpec.thicknessM,
            woodHex: pal.woodHex,
            hasBars: op.hasBars,
            barCount: op.barCount,
          });
          winFrame.position.set(op.offsetM, op.sillM + op.heightM * 0.5, 0);
          wg.add(winFrame);
        } else {
          const doorFrame = createTrueDoorFrame({
            id: op.id,
            widthM: op.widthM,
            heightM: op.heightM,
            wallThicknessM: wallSpec.thicknessM,
            woodHex: pal.woodHex,
            accentHex: pal.accentHex,
            doorOpenDeg: op.doorOpenDeg,
            isArchway: op.kind === 'archway',
          });
          doorFrame.position.set(op.offsetM, op.sillM, 0);
          wg.add(doorFrame);

          if (op.leadsTo === 'portalRoom') {
            const portal = createPortalRoom({
              id: op.id,
              wallHex: pal.wallHex,
              floorHex: pal.floorHex,
              woodHex: pal.woodHex,
              glowHex: pal.glowHex,
            });
            portal.position.set(op.offsetM, 0, -wallSpec.thicknessM * 0.5);
            wg.add(portal);
            portalGroups.push(portal);
          }
        }
      }

      // Seal triangular gable end-walls on North/South walls for pitched timber roofs
      const isGableRoof =
        spec.shell.roof.kind === 'exposed_timber_gable' ||
        spec.shell.roof.kind === 'beamed_corridor';
      if (isGableRoof && (wallSpec.id === 'north' || wallSpec.id === 'south')) {
        const gablePeak = Math.max(h + 0.25, peakH) + 0.06;
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-placement.span * 0.5, wallH);
        gableShape.lineTo(placement.span * 0.5, wallH);
        gableShape.lineTo(0, gablePeak);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
          depth: wallSpec.thicknessM,
          bevelEnabled: false,
        });
        gableGeo.translate(0, 0, -wallSpec.thicknessM * 0.5);
        const gableMesh = new THREE.Mesh(gableGeo, wallMat);
        gableMesh.name = `wall_${wallSpec.id}_gable`;
        gableMesh.receiveShadow = receiveShadow;
        gableMesh.castShadow = true;
        gableMesh.userData = { wallId: wallSpec.id, nonColliding: true };
        wg.add(gableMesh);
        gableFills.push(gableMesh);
      }

      wallGroups.set(wallSpec.id, wg);
      group.add(wg);
    }
  }

  // 4. Roof / Ceiling kit
  if (spec.shell.roof.kind === 'exposed_timber_gable' || spec.shell.roof.kind === 'beamed_corridor') {
    const roofGroup = createExposedInteriorRoof({
      widthM: w,
      depthM: d,
      eaveHeightM: h,
      peakHeightM: Math.max(h + 0.25, peakH),
      beamCount: spec.shell.roof.beamCount,
      columnBayCount: spec.shell.roof.columnBayCount,
      woodHex: pal.woodHex,
      tileHex: pal.tileHex,
      stoneHex: pal.stoneHex,
      seed,
    });
    wallGroups.set('roof', roofGroup);
    group.add(roofGroup);
  } else if (
    spec.shell.roof.kind === 'modern_flat_beams' ||
    spec.shell.roof.kind === 'acoustic_baffle'
  ) {
    const ceilGroup = createModernInteriorCeiling({
      kind: spec.shell.roof.kind,
      widthM: w,
      depthM: d,
      ceilingHeightM: h,
      beamCount: spec.shell.roof.beamCount,
      ceilingHex: pal.wallHex,
      beamHex: pal.woodHex,
      accentHex: pal.accentHex,
      glowHex: pal.glowHex,
      seed,
    });
    wallGroups.set('roof', ceilGroup);
    group.add(ceilGroup);
  }

  // 5. Seamless exterior transition apron around interior rooms OR rich exterior architecture
  if (spec.kind === 'interior') {
    const { apron, porchGroups } = buildSeamlessExteriorApron(spec, pal, seed, receiveShadow);
    for (const [sideId, pg] of porchGroups.entries()) {
      porchSideGroups.set(sideId, pg);
    }
    group.add(apron);
  } else {
    group.add(buildExteriorArchitecture(spec, pal, seed, receiveShadow));
  }

  return {
    group,
    getHiddenWallIds,
    setCutawayWalls(wallIds: readonly string[]) {
      explicitCutaways = new Set(wallIds);
      syncWallVisibility();
    },
    updateDollhouseFade(camPos: Vec3, enabled: boolean) {
      dollhouseActive = enabled;
      dollhouseHidden.clear();
      if (enabled && spec.kind === 'interior') {
        const margin = 0.25;
        if (camPos[2] > hd - margin) dollhouseHidden.add('south');
        if (camPos[2] < -hd + margin) dollhouseHidden.add('north');
        if (camPos[0] > hw - margin) dollhouseHidden.add('east');
        if (camPos[0] < -hw + margin) dollhouseHidden.add('west');
        if (camPos[1] > h - 0.15) dollhouseHidden.add('roof');
      }
      syncWallVisibility();
    },
  };
}
