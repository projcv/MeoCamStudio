import { CHARACTER_ARCHETYPES } from '../../studio-core/src/character/spec/archetypes';

export interface VoiceCatalogItem {
  id: string;
  name: string;
  gender: string;
  region: string;
  style: string;
  featured: number;
  description: string;
  engine: string;
  sample_rate: number;
}

const REGION_ORDER: Record<string, number> = {
  Bắc: 0,
  Nam: 1,
  Trung: 2,
};

const FEMALE_KEYWORDS = [
  'ba_lao',
  'phu_nu',
  'co_giao',
  'co_gai',
  'chi_',
  'me_',
  'ba_',
  'nu_',
  'thieu_nu',
  'cong_chua',
  'hoang_hau',
  'nang_',
  'my_',
  'ngoc',
  'mai',
  'lan',
  'linh',
  'huong',
  'trang',
  'thuy',
  'quynh',
  'duyen',
  'hoa',
  'female',
  'woman',
  'girl',
];

export function isStarredVoice(v: VoiceCatalogItem): boolean {
  return v.featured >= 1 && v.featured <= 10;
}

export function inferCharacterGender(speakerId: string): 'male' | 'female' {
  const norm = speakerId.toLowerCase();
  const arch = CHARACTER_ARCHETYPES.find((a) => a.id.toLowerCase() === norm);
  if (arch) {
    const bt = String(arch.bodyType ?? '').toLowerCase();
    const nm = String(arch.name ?? '').toLowerCase();
    if (bt.includes('woman') || bt.includes('female') || nm.includes('bà ') || nm.includes('phụ nữ') || nm.includes('cô ')) {
      return 'female';
    }
  }
  if (FEMALE_KEYWORDS.some((kw) => norm.includes(kw))) {
    return 'female';
  }
  return 'male';
}

export function sortVoicesByPriority<T extends VoiceCatalogItem>(voices: readonly T[]): T[] {
  return [...voices].sort((a, b) => {
    const aStar = isStarredVoice(a) ? 0 : 1;
    const bStar = isStarredVoice(b) ? 0 : 1;
    if (aStar !== bStar) return aStar - bStar;
    if (aStar === 0 && a.featured !== b.featured) return a.featured - b.featured;

    const aReg = REGION_ORDER[a.region] ?? 3;
    const bReg = REGION_ORDER[b.region] ?? 3;
    if (aReg !== bReg) return aReg - bReg;

    return a.name.localeCompare(b.name, 'vi');
  });
}

/**
 * Auto-assigns one voice per character by gender:
 * 1) Starred voices (featured 1..10) in top-down order (shuffled subtly if randomize=true,
 *    or strictly top-down by default so higher-star voices are always picked first).
 * 2) When starred voices for that gender run out -> non-starred voices sorted Bắc -> Nam -> Trung.
 */
export function autoAssignVoicesByGender(
  speakerIds: readonly string[],
  voices: readonly VoiceCatalogItem[],
  randomize = true
): Record<string, string> {
  const usable = sortVoicesByPriority(voices.filter((v) => v.id !== '__clone__'));
  const result: Record<string, string> = {};
  const used = new Set<string>();

  const pickFromPool = (pool: VoiceCatalogItem[]): VoiceCatalogItem | null => {
    const available = pool.filter((v) => !used.has(v.id));
    if (available.length === 0) return null;
    if (!randomize) return available[0]!;
    // Random within the highest-priority tier available
    const topTier = available.slice(0, available.length);
    return topTier[Math.floor(Math.random() * topTier.length)] ?? available[0]!;
  };

  for (const spk of speakerIds) {
    const gender = inferCharacterGender(spk);
    const sameGender = usable.filter((v) => v.gender === gender);
    const starredSame = sameGender.filter(isStarredVoice);
    const nonStarredByRegion = [
      sameGender.filter((v) => !isStarredVoice(v) && v.region === 'Bắc'),
      sameGender.filter((v) => !isStarredVoice(v) && v.region === 'Nam'),
      sameGender.filter((v) => !isStarredVoice(v) && v.region === 'Trung'),
    ];

    let chosen: VoiceCatalogItem | null = pickFromPool(starredSame);
    if (!chosen) {
      for (const regPool of nonStarredByRegion) {
        chosen = pickFromPool(regPool);
        if (chosen) break;
      }
    }
    if (!chosen) {
      // Pool exhausted for this gender: reuse from starred top-down first, then region order
      const fallbackPool = starredSame.length > 0 ? starredSame : sameGender;
      chosen =
        fallbackPool.length > 0
          ? fallbackPool[Math.floor(Math.random() * fallbackPool.length)]!
          : usable[0] ?? null;
    }

    if (chosen) {
      used.add(chosen.id);
      result[spk] = chosen.id;
    }
  }

  return result;
}
