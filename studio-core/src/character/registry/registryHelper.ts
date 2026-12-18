/**
 * STRICT REGISTRY HELPER & DETERMINISTIC SEEDED RNG
 * Rule #3: Zero silent fallbacks (`registry[id] ?? default` is FORBIDDEN).
 * Rule #5: Zero Math.random() / Date.now() — use mulberry32(seed).
 */

export interface RegistryRecordBase<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly silhouetteHint: string;
  readonly requires: readonly string[];
  readonly conflicts: readonly string[];
  readonly minEffect: {
    readonly slot: string;
    readonly xorSilhouettePct?: number;
    readonly regionPixelDiffPct?: number;
  };
}

export interface StrictRegistry<TId extends string, TRecord extends RegistryRecordBase<TId>> {
  readonly name: string;
  readonly records: readonly TRecord[];
  ids(): readonly TId[];
  has(id: string): id is TId;
  getOrThrow(id: string): TRecord;
  all(): readonly TRecord[];
}

export function createStrictRegistry<
  TId extends string,
  TRecord extends RegistryRecordBase<TId>,
>(name: string, records: readonly TRecord[]): StrictRegistry<TId, TRecord> {
  const byId = new Map<string, TRecord>();
  const idList: TId[] = [];

  for (const rec of records) {
    if (byId.has(rec.id)) {
      throw new Error(`[CharacterRegistry:${name}] Duplicate id "${rec.id}"`);
    }
    byId.set(rec.id, rec);
    idList.push(rec.id);
  }

  return {
    name,
    records,
    ids: () => idList,
    has: (id: string): id is TId => byId.has(id),
    getOrThrow: (id: string): TRecord => {
      const found = byId.get(id);
      if (!found) {
        throw new Error(
          `[CharacterRegistry:${name}] Unknown option id "${id}". Silent fallback is forbidden. Valid ids: ${idList.join(', ')}`
        );
      }
      return found;
    },
    all: () => records,
  };
}

/** Deterministic PRNG (mulberry32) — replaces Math.random() everywhere in character system */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
