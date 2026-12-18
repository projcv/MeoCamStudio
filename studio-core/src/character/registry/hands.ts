/**
 * REGISTRY 6.9a — HAND STYLES (6 distinct hand geometries)
 */

import type { HandStyleId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface HandStyleParams {
  readonly palmScale: readonly [number, number, number];
  readonly thumbAngleDeg: number;
  readonly fingerMode: 'mitten' | 'fist' | 'open_splay' | 'index_point' | 'pinch_loop' | 'grip_wrap';
  readonly note: string;
}

export interface HandStyleRecord extends RegistryRecordBase<HandStyleId> {
  readonly params: HandStyleParams;
}

const RECORDS: readonly HandStyleRecord[] = [
  {
    id: 'mitten',
    label: 'Tay tròn (Mặc định)',
    silhouetteHint: 'soft_mitten',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [1.0, 1.0, 0.9], thumbAngleDeg: 35, fingerMode: 'mitten', note: 'bàn tay bo tròn toon' },
  },
  {
    id: 'fist',
    label: 'Nắm đấm',
    silhouetteHint: 'clenched_fist',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [1.18, 1.08, 1.15], thumbAngleDeg: -10, fingerMode: 'fist', note: 'nắm tay chắc gọn' },
  },
  {
    id: 'open',
    label: 'Xòe bàn tay',
    silhouetteHint: 'open_fingers',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [1.10, 1.15, 0.65], thumbAngleDeg: 58, fingerMode: 'open_splay', note: '4 ngón xòe rộng' },
  },
  {
    id: 'point',
    label: 'Chỉ ngón trỏ',
    silhouetteHint: 'pointing_index',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [0.98, 0.98, 0.95], thumbAngleDeg: 25, fingerMode: 'index_point', note: 'ngón trỏ vươn thẳng' },
  },
  {
    id: 'pinch',
    label: 'Cầm nhúm',
    silhouetteHint: 'pinch_fingers',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [0.95, 1.02, 0.90], thumbAngleDeg: 14, fingerMode: 'pinch_loop', note: 'ngón cái + trỏ chụm cầm vật' },
  },
  {
    id: 'grip_handle',
    label: 'Nắm cán / gậy',
    silhouetteHint: 'cylindrical_grip',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'hands', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.hands },
    params: { palmScale: [1.15, 1.12, 1.18], thumbAngleDeg: 20, fingerMode: 'grip_wrap', note: 'ôm trục gậy / quang gánh' },
  },
];

export const HANDS_REGISTRY = createStrictRegistry<HandStyleId, HandStyleRecord>(
  'hands',
  RECORDS
);
