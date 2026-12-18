/**
 * CHARACTER OPTION AUDIT SCRIPT — `npm run char:audit`
 * Verifies EVERY option across ALL 11 visual slots against the pure `buildCharacter(spec)` pipeline.
 * Reports signature change, silhouette XOR %, and region pixel diff %, exiting non-zero on ANY dead option.
 */

import {
  ACCESSORIES_REGISTRY,
  BODY_TYPES_REGISTRY,
  BROWS_REGISTRY,
  CHARACTER_TOKENS,
  DEFAULT_CHARACTER_SPEC,
  EYE_STYLES_REGISTRY,
  EXPRESSIONS_REGISTRY,
  FOOTWEAR_REGISTRY,
  HANDS_REGISTRY,
  HEAD_SHAPES_REGISTRY,
  HEADWEAR_REGISTRY,
  OUTFITS_REGISTRY,
  SKIN_TONES_REGISTRY,
  VISEMES_REGISTRY,
  RASTER_PRESETS,
  buildCharacter,
  colorDiffPct,
  maxMultiViewXorPct,
  renderColorBuffer,
  xorPct,
  renderSilhouette,
  type CharacterWorkshopSpec,
} from '../studio-core/src/character';

interface AuditRow {
  slot: string;
  option: string;
  sigChanged: boolean;
  maxXorPct: number;
  regionDiffPct: number;
  thresholdLabel: string;
  status: 'PASS' | 'FAIL' | 'DEAD';
}

function runAudit(): void {
  const baseSpec: CharacterWorkshopSpec = { ...DEFAULT_CHARACTER_SPEC };
  const base = buildCharacter(baseSpec);
  const baseFace = renderColorBuffer(base.root, RASTER_PRESETS.faceClose);
  const baseTorso = renderColorBuffer(base.root, RASTER_PRESETS.torsoClose);
  const baseFeet = renderSilhouette(base.root, RASTER_PRESETS.feetClose);

  // Separate bare-head baseline for headShape so hair doesn't mask head shape contour
  const bareHeadSpec: CharacterWorkshopSpec = { ...baseSpec, headwear: 'none' };
  const bareHeadBase = buildCharacter(bareHeadSpec);

  const rows: AuditRow[] = [];

  const record = (
    slot: string,
    option: string,
    nextSpec: CharacterWorkshopSpec,
    mode: 'full_xor' | 'head_xor' | 'outfit' | 'face' | 'feet' | 'hands' | 'skin',
    threshold: number,
    altThreshold?: number
  ) => {
    const refChar = mode === 'head_xor' ? bareHeadBase : base;
    const next = buildCharacter(nextSpec);
    const sigChanged = next.signature !== refChar.signature;

    let maxXor = 0;
    let regionDiff = 0;

    if (mode === 'face' || mode === 'skin') {
      const nextFace = renderColorBuffer(next.root, RASTER_PRESETS.faceClose);
      regionDiff = colorDiffPct(baseFace, nextFace);
      maxXor = 0;
    } else if (mode === 'feet') {
      const full = maxMultiViewXorPct(refChar.root, next.root);
      const feetXor = xorPct(baseFeet, renderSilhouette(next.root, RASTER_PRESETS.feetClose));
      maxXor = Math.max(full.maxXor, feetXor);
      regionDiff = feetXor;
    } else if (mode === 'outfit') {
      const full = maxMultiViewXorPct(refChar.root, next.root);
      const nextTorso = renderColorBuffer(next.root, RASTER_PRESETS.torsoClose);
      maxXor = full.maxXor;
      regionDiff = colorDiffPct(baseTorso, nextTorso);
    } else {
      const full = maxMultiViewXorPct(refChar.root, next.root);
      maxXor = full.maxXor;
      regionDiff = full.maxXor;
    }

    const passed =
      sigChanged &&
      (mode === 'face' || mode === 'skin'
        ? regionDiff >= threshold
        : mode === 'outfit'
          ? maxXor >= threshold || regionDiff >= (altThreshold ?? 5.0)
          : maxXor >= threshold);

    const isDead = !sigChanged || (maxXor === 0 && regionDiff === 0);

    rows.push({
      slot,
      option,
      sigChanged,
      maxXorPct: maxXor,
      regionDiffPct: regionDiff,
      thresholdLabel:
        mode === 'outfit'
          ? `xor>=${threshold}% || diff>=${altThreshold}%`
          : mode === 'face' || mode === 'skin'
            ? `faceDiff>=${threshold}%`
            : `xor>=${threshold}%`,
      status: passed ? 'PASS' : isDead ? 'DEAD' : 'FAIL',
    });

    next.dispose();
  };

  for (const id of BODY_TYPES_REGISTRY.ids()) {
    if (id === baseSpec.bodyType) continue;
    record('bodyType', id, { ...baseSpec, bodyType: id }, 'full_xor', CHARACTER_TOKENS.gates.c1XorPct.bodyType);
  }

  for (const id of HEAD_SHAPES_REGISTRY.ids()) {
    if (id === bareHeadSpec.headShape) continue;
    record('headShape', id, { ...bareHeadSpec, headShape: id }, 'head_xor', CHARACTER_TOKENS.gates.c1XorPct.headShape);
  }

  for (const id of EYE_STYLES_REGISTRY.ids()) {
    if (id === baseSpec.eyeStyle) continue;
    record('eyeStyle', id, { ...baseSpec, eyeStyle: id }, 'face', CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle);
  }

  for (const id of BROWS_REGISTRY.ids()) {
    if (id === baseSpec.brow) continue;
    record('brow', id, { ...baseSpec, brow: id }, 'face', CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow);
  }

  for (const id of EXPRESSIONS_REGISTRY.ids()) {
    if (id === baseSpec.expression) continue;
    record('expression', id, { ...baseSpec, expression: id }, 'face', CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression);
  }

  for (const id of VISEMES_REGISTRY.ids()) {
    if (id === baseSpec.viseme) continue;
    record('viseme', id, { ...baseSpec, viseme: id }, 'face', CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme);
  }

  for (const id of HEADWEAR_REGISTRY.ids()) {
    if (id === baseSpec.headwear) continue;
    const spec: CharacterWorkshopSpec =
      id === 'wool_cap_cat'
        ? { ...baseSpec, headwear: id, catFeatures: { ears: 'in_headwear', whiskers: true } }
        : { ...baseSpec, headwear: id };
    record('headwear', id, spec, 'full_xor', CHARACTER_TOKENS.gates.c1XorPct.headwear);
  }

  for (const id of OUTFITS_REGISTRY.ids()) {
    if (id === baseSpec.outfit) continue;
    record(
      'outfit',
      id,
      { ...baseSpec, outfit: id },
      'outfit',
      CHARACTER_TOKENS.gates.c1XorPct.outfitXor,
      CHARACTER_TOKENS.gates.c1XorPct.outfitTorsoPixelDiff
    );
  }

  for (const id of FOOTWEAR_REGISTRY.ids()) {
    if (id === baseSpec.footwear) continue;
    record('footwear', id, { ...baseSpec, footwear: id }, 'feet', CHARACTER_TOKENS.gates.c1XorPct.footwear);
  }

  for (const id of HANDS_REGISTRY.ids()) {
    if (id === baseSpec.hands) continue;
    record('hands', id, { ...baseSpec, hands: id }, 'hands', CHARACTER_TOKENS.gates.c1XorPct.hands);
  }

  for (const id of ACCESSORIES_REGISTRY.ids()) {
    record('accessories', id, { ...baseSpec, accessories: [id] }, 'full_xor', CHARACTER_TOKENS.gates.c1XorPct.accessories);
  }

  for (const id of SKIN_TONES_REGISTRY.ids()) {
    const hex = SKIN_TONES_REGISTRY.getOrThrow(id).params.hex;
    if (hex.toLowerCase() === baseSpec.palette.skin.toLowerCase()) continue;
    record('skinTone', id, { ...baseSpec, palette: { ...baseSpec.palette, skin: hex } }, 'skin', 3.0);
  }

  base.dispose();
  bareHeadBase.dispose();

  console.log('\n=== CHARACTER WORKSHOP OPTION EFFECT AUDIT (buildCharacter V2) ===');
  console.log(
    `${'SLOT'.padEnd(13)} | ${'OPTION'.padEnd(23)} | ${'SIG'.padEnd(4)} | ${'XOR%'.padEnd(7)} | ${'DIFF%'.padEnd(7)} | ${'GATE'.padEnd(24)} | STATUS`
  );
  console.log('-'.repeat(96));
  for (const r of rows) {
    console.log(
      `${r.slot.padEnd(13)} | ${r.option.padEnd(23)} | ${(r.sigChanged ? 'YES' : 'NO').padEnd(4)} | ${`${r.maxXorPct}%`.padEnd(7)} | ${`${r.regionDiffPct}%`.padEnd(7)} | ${r.thresholdLabel.padEnd(24)} | ${r.status}`
    );
  }

  const dead = rows.filter((r) => r.status === 'DEAD');
  const failed = rows.filter((r) => r.status === 'FAIL');
  const passed = rows.filter((r) => r.status === 'PASS');

  console.log(
    `\nSummary: total=${rows.length}, PASS=${passed.length}, FAIL=${failed.length}, DEAD=${dead.length}`
  );
  if (dead.length > 0 || failed.length > 0) {
    process.exitCode = 1;
  }
}

runAudit();
