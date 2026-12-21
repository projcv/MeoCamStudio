/**
 * REGISTRY 6.1 — BODY TYPES (10 distinct silhouettes)
 * Every profile is [t, r] from t=0 (hip/hem base) to t=1 (neckBase/shoulder peak) in unit H.
 */

import type { BodyTypeId } from '../spec/CharacterSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { createStrictRegistry, type RegistryRecordBase } from './registryHelper';

export interface BodyTypeParams {
  readonly torsoH: number;
  readonly legLen: number;
  readonly armLen: number;
  readonly lean: number;
  readonly headScaleMul: number;
  readonly limbScale: number;
  readonly depthRatio: number;
  readonly hipSpacing: number;
  readonly shoulderT: number;
  readonly profile: readonly (readonly [number, number])[];
  readonly widthNote: string;
}

export interface BodyTypeRecord extends RegistryRecordBase<BodyTypeId> {
  readonly params: BodyTypeParams;
}

const RECORDS: readonly BodyTypeRecord[] = [
  {
    id: 'standard',
    label: 'Tiêu chuẩn',
    silhouetteHint: 'balanced_taper',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.22,
      legLen: 0.65,
      armLen: 0.52,
      lean: 0.0,
      headScaleMul: 1.0,
      limbScale: 1.0,
      depthRatio: 0.86,
      hipSpacing: 0.16,
      shoulderT: 0.84,
      profile: [
        [0.0, 0.36],
        [0.2, 0.35],
        [0.45, 0.34],
        [0.72, 0.39],
        [0.92, 0.35],
        [1.0, 0.20],
      ],
      widthNote: 'rộng 0.78H · cao chuẩn',
    },
  },
  {
    id: 'belly_chief',
    label: 'Bụng to (Lý trưởng)',
    silhouetteHint: 'pear_belly',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.12,
      legLen: 0.58,
      armLen: 0.50,
      lean: -0.04,
      headScaleMul: 1.0,
      limbScale: 1.12,
      depthRatio: 1.04,
      hipSpacing: 0.21,
      shoulderT: 0.82,
      profile: [
        [0.0, 0.42],
        [0.25, 0.54],
        [0.45, 0.56],
        [0.70, 0.43],
        [0.92, 0.36],
        [1.0, 0.20],
      ],
      widthNote: 'quả lê · rộng 1.12H',
    },
  },
  {
    id: 'elder',
    label: 'Cao tuổi gầy',
    silhouetteHint: 'narrow_stoop',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.10,
      legLen: 0.58,
      armLen: 0.50,
      lean: 0.12,
      headScaleMul: 0.98,
      limbScale: 0.88,
      depthRatio: 0.82,
      hipSpacing: 0.14,
      shoulderT: 0.84,
      profile: [
        [0.0, 0.28],
        [0.25, 0.29],
        [0.50, 0.29],
        [0.75, 0.31],
        [0.93, 0.27],
        [1.0, 0.17],
      ],
      widthNote: 'rộng 0.62H · hơi cúi 0.12 rad',
    },
  },
  {
    id: 'woman_tuthan',
    label: 'Nữ áo dài / tứ thân',
    silhouetteHint: 'hourglass_flare',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.28,
      legLen: 0.62,
      armLen: 0.50,
      lean: 0.0,
      headScaleMul: 0.97,
      limbScale: 0.90,
      depthRatio: 0.80,
      hipSpacing: 0.15,
      shoulderT: 0.86,
      profile: [
        [0.0, 0.45],
        [0.20, 0.39],
        [0.50, 0.24],
        [0.75, 0.31],
        [0.92, 0.29],
        [1.0, 0.17],
      ],
      widthNote: 'eo thắt 0.48H · gấu loe 0.90H',
    },
  },
  {
    id: 'child',
    label: 'Trẻ em',
    silhouetteHint: 'compact_big_head',
    requires: [],
    conflicts: ['beard_goat', 'beard_long_white', 'mustache'],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 0.80,
      legLen: 0.42,
      armLen: 0.36,
      lean: 0.0,
      headScaleMul: 1.12,
      limbScale: 0.85,
      depthRatio: 0.92,
      hipSpacing: 0.13,
      shoulderT: 0.80,
      profile: [
        [0.0, 0.28],
        [0.30, 0.30],
        [0.60, 0.30],
        [0.85, 0.29],
        [1.0, 0.18],
      ],
      widthNote: 'đầu ×1.12 · thân nhỏ 0.80H',
    },
  },
  {
    id: 'slim_tall',
    label: 'Cao gầy',
    silhouetteHint: 'tall_slender',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.38,
      legLen: 0.78,
      armLen: 0.58,
      lean: 0.0,
      headScaleMul: 0.96,
      limbScale: 0.90,
      depthRatio: 0.78,
      hipSpacing: 0.14,
      shoulderT: 0.86,
      profile: [
        [0.0, 0.27],
        [0.30, 0.26],
        [0.55, 0.25],
        [0.80, 0.30],
        [0.93, 0.28],
        [1.0, 0.17],
      ],
      widthNote: 'cao dài · chân 0.78H',
    },
  },
  {
    id: 'stocky_worker',
    label: 'Lực lưỡng thợ',
    silhouetteHint: 'wide_blocky',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.08,
      legLen: 0.54,
      armLen: 0.54,
      lean: 0.0,
      headScaleMul: 1.0,
      limbScale: 1.15,
      depthRatio: 0.95,
      hipSpacing: 0.19,
      shoulderT: 0.84,
      profile: [
        [0.0, 0.41],
        [0.30, 0.44],
        [0.60, 0.48],
        [0.80, 0.50],
        [0.93, 0.44],
        [1.0, 0.22],
      ],
      widthNote: 'vai rộng 1.00H · thấp chắc',
    },
  },
  {
    id: 'soldier_broad',
    label: 'Vai rộng (Lính)',
    silhouetteHint: 'inverted_triangle',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.26,
      legLen: 0.66,
      armLen: 0.56,
      lean: -0.02,
      headScaleMul: 1.0,
      limbScale: 1.10,
      depthRatio: 0.88,
      hipSpacing: 0.17,
      shoulderT: 0.86,
      profile: [
        [0.0, 0.33],
        [0.30, 0.32],
        [0.55, 0.38],
        [0.80, 0.48],
        [0.93, 0.44],
        [1.0, 0.22],
      ],
      widthNote: 'tam giác ngược · vai 0.96H',
    },
  },
  {
    id: 'round_plump',
    label: 'Tròn đầy',
    silhouetteHint: 'spherical_torso',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.08,
      legLen: 0.50,
      armLen: 0.46,
      lean: 0.0,
      headScaleMul: 1.02,
      limbScale: 1.14,
      depthRatio: 1.02,
      hipSpacing: 0.19,
      shoulderT: 0.80,
      profile: [
        [0.0, 0.39],
        [0.30, 0.52],
        [0.55, 0.52],
        [0.80, 0.41],
        [0.93, 0.34],
        [1.0, 0.20],
      ],
      widthNote: 'thân gần cầu · rộng 1.04H',
    },
  },
  {
    id: 'hunched_porter',
    label: 'Gù gánh',
    silhouetteHint: 'deep_forward_lean',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.15,
      legLen: 0.60,
      armLen: 0.53,
      lean: 0.20,
      headScaleMul: 0.99,
      limbScale: 0.96,
      depthRatio: 0.90,
      hipSpacing: 0.16,
      shoulderT: 0.82,
      profile: [
        [0.0, 0.34],
        [0.30, 0.33],
        [0.55, 0.35],
        [0.80, 0.38],
        [0.93, 0.33],
        [1.0, 0.19],
      ],
      widthNote: 'cúi nhiều 0.20 rad · hợp gánh hàng',
    },
  },
  {
    id: 'muscular_titan',
    label: 'Lực sĩ cơ bắp',
    silhouetteHint: 'bodybuilder_v_taper',
    requires: [],
    conflicts: [],
    minEffect: { slot: 'bodyType', xorSilhouettePct: CHARACTER_TOKENS.gates.c1XorPct.bodyType },
    params: {
      torsoH: 1.30,
      legLen: 0.68,
      armLen: 0.58,
      lean: -0.04,
      headScaleMul: 0.96,
      limbScale: 1.32,
      depthRatio: 0.94,
      hipSpacing: 0.18,
      shoulderT: 0.85,
      profile: [
        [0.0, 0.34],
        [0.22, 0.32],
        [0.46, 0.36],
        [0.74, 0.55],
        [0.91, 0.51],
        [1.0, 0.25],
      ],
      widthNote: 'vai siêu rộng 1.10H · eo thon · cơ bắp lực sĩ',
    },
  },
];

export const BODY_TYPES_REGISTRY = createStrictRegistry<BodyTypeId, BodyTypeRecord>(
  'bodyType',
  RECORDS
);

/** Evaluates body torso radius at normalized height t in [0, 1] via smooth Catmull-Rom / cubic interpolation */
export function sampleBodyProfileRadius(
  profile: readonly (readonly [number, number])[],
  t: number
): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= profile[0]![0]) return profile[0]![1];
  const last = profile[profile.length - 1]!;
  if (clamped >= last[0]) return last[1];

  for (let i = 0; i < profile.length - 1; i++) {
    const p0 = profile[Math.max(0, i - 1)]!;
    const p1 = profile[i]!;
    const p2 = profile[i + 1]!;
    const p3 = profile[Math.min(profile.length - 1, i + 2)]!;
    if (clamped >= p1[0] && clamped <= p2[0]) {
      const span = Math.max(1e-5, p2[0] - p1[0]);
      const u = (clamped - p1[0]) / span;
      const u2 = u * u;
      const u3 = u2 * u;
      // Catmull-Rom spline on radius
      const r =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * u +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
      return Math.max(0.08, r);
    }
  }
  return last[1];
}
