/**
 * C0 DIAGNOSTIC SCRIPT — char:audit
 * Tests every single option exposed in the current Character Workshop UI against
 * the baseline character and reports signature change, silhouette XOR %, and color diff %.
 */

import { Actor3DRig } from '../studio-core/src/engine/Actor3D';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import type { CharacterSpec } from '../studio-core/src/schemas/v2';
import {
  RASTER_PRESETS,
  colorDiffPct,
  computeObjectSignature,
  maxMultiViewXorPct,
  renderColorBuffer,
} from '../studio-core/src/character/testkit';

interface AuditRow {
  slot: string;
  option: string;
  baseline: string;
  sigChanged: boolean;
  frontXorPct: number;
  maxXorPct: number;
  regionColorDiffPct: number;
  status: 'OK' | 'WEAK' | 'DEAD';
  note: string;
}

function buildLegacyActor(spec: CharacterSpec): Actor3DRig {
  return new Actor3DRig({
    characterId: spec.id,
    outfitId: spec.id,
    variant: spec.body.type,
    isHost: spec.archetype === 'cat_host',
    qualityTier: 'mid',
    spec,
  });
}

function runLegacyAudit(): AuditRow[] {
  // Baseline = Dân Làng (non-host standard) AND Host for host-specific options
  const baseSpec: CharacterSpec = {
    ...CHARACTER_PRESETS[0]!, // Host Méo Cam (default in CharacterCreatorDrawer!)
  };
  const baseActor = buildLegacyActor(baseSpec);
  const baseSig = computeObjectSignature(baseActor.root);
  const baseFaceRgb = renderColorBuffer(baseActor.root, RASTER_PRESETS.faceClose);
  const baseTorsoRgb = renderColorBuffer(baseActor.root, RASTER_PRESETS.torsoClose);

  const rows: AuditRow[] = [];

  const testSlot = (
    slot: string,
    baselineVal: string,
    options: readonly string[],
    mutate: (spec: CharacterSpec, opt: string) => CharacterSpec,
    region: 'body' | 'face' | 'torso',
    minXor: number
  ) => {
    for (const opt of options) {
      if (opt === baselineVal) continue;
      const nextSpec = mutate(baseSpec, opt);
      const nextActor = buildLegacyActor(nextSpec);
      const nextSig = computeObjectSignature(nextActor.root);
      const sigChanged = nextSig.signature !== baseSig.signature;
      const xor = maxMultiViewXorPct(baseActor.root, nextActor.root);
      const regionDiff =
        region === 'face'
          ? colorDiffPct(baseFaceRgb, renderColorBuffer(nextActor.root, RASTER_PRESETS.faceClose))
          : region === 'torso'
            ? colorDiffPct(baseTorsoRgb, renderColorBuffer(nextActor.root, RASTER_PRESETS.torsoClose))
            : xor.maxXor;

      let status: 'OK' | 'WEAK' | 'DEAD' = 'OK';
      let note = '';
      if (!sigChanged && xor.maxXor === 0 && regionDiff === 0) {
        status = 'DEAD';
        note = '0% change in geometry, material, silhouette, and pixels';
      } else if (region === 'face' ? regionDiff < 3 : xor.maxXor < minXor && regionDiff < 5) {
        status = 'WEAK';
        note = `Below threshold (xor=${xor.maxXor}%, colorDiff=${regionDiff}%)`;
      }

      rows.push({
        slot,
        option: opt,
        baseline: baselineVal,
        sigChanged,
        frontXorPct: xor.frontXor,
        maxXorPct: xor.maxXor,
        regionColorDiffPct: regionDiff,
        status,
        note,
      });
    }
  };

  testSlot(
    'body.type',
    baseSpec.body.type,
    ['standard', 'elder', 'belly_chief', 'woman_tuthan'],
    (s, opt) => ({ ...s, body: { ...s.body, type: opt as CharacterSpec['body']['type'] } }),
    'body',
    4.0
  );

  testSlot(
    'head.shape',
    baseSpec.head.shape,
    ['round_cat', 'oval_soft', 'square_jaw', 'elder_narrow', 'round_child'],
    (s, opt) => ({ ...s, head: { ...s.head, shape: opt as CharacterSpec['head']['shape'] } }),
    'body',
    1.5
  );

  testSlot(
    'face.eyes',
    baseSpec.face.eyes,
    ['oval_big', 'oval', 'dot', 'sleepy', 'glasses_round', 'cat_sharp'],
    (s, opt) => ({ ...s, face: { ...s.face, eyes: opt as CharacterSpec['face']['eyes'] } }),
    'face',
    0
  );

  testSlot(
    'hair_or_hat.id',
    baseSpec.hair_or_hat.id,
    [
      'beanie_orange',
      'khan_dong',
      'conical_hat',
      'bun_elder',
      'scholar_cap',
      'bowl_cut',
      'merchant_hat',
      'side_part',
      'braids',
      'none',
    ],
    (s, opt) => ({
      ...s,
      hair_or_hat: { ...s.hair_or_hat, id: opt as CharacterSpec['hair_or_hat']['id'] },
    }),
    'body',
    2.0
  );

  testSlot(
    'outfit.top',
    baseSpec.outfit.top,
    ['jacket_stripes', 'ao_ba_ba', 'ao_dai_scholar', 'tunic_merchant', 'vest_village'],
    (s, opt) => ({
      ...s,
      outfit: { ...s.outfit, top: opt as CharacterSpec['outfit']['top'] },
    }),
    'torso',
    3.0
  );

  testSlot(
    'outfit.bottom',
    baseSpec.outfit.bottom,
    ['pants_dark', 'pants_brown', 'skirt_traditional'],
    (s, opt) => ({
      ...s,
      outfit: { ...s.outfit, bottom: opt as CharacterSpec['outfit']['bottom'] },
    }),
    'body',
    3.0
  );

  testSlot(
    'accessories',
    'none',
    ['satchel_back', 'scroll_tube', 'fan_waist', 'glasses'],
    (s, opt) => ({
      ...s,
      accessories: [opt as CharacterSpec['accessories'][number]],
    }),
    'body',
    0.8
  );

  // Pairwise duplicate checks (same-slot options that produce identical signatures!)
  const dupeChecks: Array<{ slot: string; a: string; b: string; specA: CharacterSpec; specB: CharacterSpec }> = [
    {
      slot: 'hair_or_hat.id',
      a: 'bowl_cut',
      b: 'side_part',
      specA: { ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'bowl_cut' } },
      specB: { ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'side_part' } },
    },
    {
      slot: 'hair_or_hat.id',
      a: 'braids',
      b: 'none',
      specA: { ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'braids' } },
      specB: { ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'none' } },
    },
    {
      slot: 'face.eyes',
      a: 'oval',
      b: 'cat_sharp',
      specA: { ...baseSpec, face: { ...baseSpec.face, eyes: 'oval' } },
      specB: { ...baseSpec, face: { ...baseSpec.face, eyes: 'cat_sharp' } },
    },
  ];

  console.log('\n=== C0 LEGACY CHARACTER OPTION AUDIT ===');
  console.log(
    `${'SLOT'.padEnd(16)} | ${'OPTION'.padEnd(18)} | ${'SIG?'.padEnd(5)} | ${'FRONT XOR'.padEnd(9)} | ${'MAX XOR'.padEnd(8)} | ${'DIFF%'.padEnd(7)} | STATUS`
  );
  console.log('-'.repeat(86));
  for (const r of rows) {
    console.log(
      `${r.slot.padEnd(16)} | ${r.option.padEnd(18)} | ${String(r.sigChanged).padEnd(5)} | ${`${r.frontXorPct}%`.padEnd(9)} | ${`${r.maxXorPct}%`.padEnd(8)} | ${`${r.regionColorDiffPct}%`.padEnd(7)} | ${r.status}${r.note ? ` (${r.note})` : ''}`
    );
  }

  console.log('\n=== PAIRWISE DUPLICATE CHECKS ===');
  for (const dc of dupeChecks) {
    const sigA = computeObjectSignature(buildLegacyActor(dc.specA).root).signature;
    const sigB = computeObjectSignature(buildLegacyActor(dc.specB).root).signature;
    const same = sigA === sigB;
    console.log(
      `${dc.slot}: ${dc.a} vs ${dc.b} => ${same ? 'IDENTICAL (DEAD DUPLICATE!)' : 'DISTINCT'} (${sigA.slice(0, 8)} vs ${sigB.slice(0, 8)})`
    );
  }

  const deadCount = rows.filter((r) => r.status === 'DEAD').length;
  const weakCount = rows.filter((r) => r.status === 'WEAK').length;
  console.log(`\nSummary: total=${rows.length}, OK=${rows.length - deadCount - weakCount}, WEAK=${weakCount}, DEAD=${deadCount}`);
  return rows;
}

runLegacyAudit();
