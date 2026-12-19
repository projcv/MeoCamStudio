/**
 * DETERMINISTIC CHARACTER SIGNATURE & SLOT CACHE KEY HASHING
 * Guarantees C3 (spec -> signature), C4 (order-independent roundtrip),
 * C5 (JSON export/import parity), and C7 (cache key completeness).
 */

import { hashString } from '../testkit';
import type { CharacterWorkshopSpec, SlotCacheKeys } from '../spec/CharacterSpec';

/** Canonicalizes a CharacterWorkshopSpec (sorts accessories, normalizes hex case & floats) */
export function canonicalizeSpec(spec: CharacterWorkshopSpec): CharacterWorkshopSpec {
  const sortedAccessories = Array.from(new Set(spec.accessories)).sort();
  return {
    specRevision: spec.specRevision,
    id: spec.id,
    name: spec.name,
    seed: Math.trunc(spec.seed),
    archetype: spec.archetype,
    ...(spec.roleNote ? { roleNote: spec.roleNote } : {}),
    ...(spec.pack ? { pack: spec.pack } : {}),
    bodyType: spec.bodyType,
    heightScale: Math.round(spec.heightScale * 1000) / 1000,
    headShape: spec.headShape,
    eyeStyle: spec.eyeStyle,
    brow: spec.brow,
    headwear: spec.headwear,
    outfit: spec.outfit,
    footwear: spec.footwear,
    hands: spec.hands,
    accessories: sortedAccessories,
    catFeatures: {
      ears: spec.catFeatures.ears,
      whiskers: Boolean(spec.catFeatures.whiskers),
    },
    palette: {
      skin: spec.palette.skin.toLowerCase(),
      main: spec.palette.main.toLowerCase(),
      secondary: spec.palette.secondary.toLowerCase(),
      accent: spec.palette.accent.toLowerCase(),
    },
    expression: spec.expression,
    viseme: spec.viseme,
  };
}

/**
 * Computes complete per-slot cache keys (Gate C7).
 * Every parameter affecting a slot is hashed into that slot's key.
 */
export function computeSlotCacheKeys(spec: CharacterWorkshopSpec): SlotCacheKeys {
  const c = canonicalizeSpec(spec);
  const rev = `r${c.specRevision}`;
  const paletteHash = hashString(
    `${rev}|${c.palette.skin}|${c.palette.main}|${c.palette.secondary}|${c.palette.accent}`
  );
  const bodyKey = hashString(`${rev}|${c.bodyType}|${c.heightScale}|${paletteHash}`);
  const headKey = hashString(
    `${rev}|${c.headShape}|${c.bodyType}|${c.expression}|${c.palette.skin}|${c.catFeatures.ears}`
  );
  const faceKey = hashString(
    `${rev}|${c.headShape}|${c.eyeStyle}|${c.brow}|${c.expression}|${c.viseme}|${c.catFeatures.whiskers}|${c.palette.skin}|${c.palette.secondary}`
  );
  const headwearKey = hashString(
    `${rev}|${c.headwear}|${c.headShape}|${c.bodyType}|${c.catFeatures.ears}|${paletteHash}`
  );
  const outfitTextureKey = hashString(
    `${rev}|tex|${c.outfit}|${c.bodyType}|${paletteHash}`
  );
  const outfitKey = hashString(
    `${rev}|${c.outfit}|${c.bodyType}|${c.heightScale}|${outfitTextureKey}|${paletteHash}`
  );
  const limbsKey = hashString(
    `${rev}|${c.bodyType}|${c.heightScale}|${c.outfit}|${c.footwear}|${c.hands}|${paletteHash}`
  );
  const footwearKey = hashString(
    `${rev}|${c.footwear}|${c.bodyType}|${c.heightScale}|${paletteHash}`
  );
  const handsKey = hashString(
    `${rev}|${c.hands}|${c.bodyType}|${c.palette.skin}|${c.palette.secondary}`
  );
  const accessoriesKey = hashString(
    `${rev}|${c.accessories.join(',')}|${c.bodyType}|${c.headShape}|${c.heightScale}|${c.hands}|${paletteHash}`
  );

  return {
    body: bodyKey,
    head: headKey,
    face: faceKey,
    headwear: headwearKey,
    outfit: outfitKey,
    outfitTexture: outfitTextureKey,
    limbs: limbsKey,
    footwear: footwearKey,
    hands: handsKey,
    accessories: accessoriesKey,
    palette: paletteHash,
  };
}

/**
 * Computes the complete deterministic build signature combining resolved spec + slot keys + geometry signature.
 */
export function computeSpecSignature(
  spec: CharacterWorkshopSpec,
  slotKeys: SlotCacheKeys,
  geometryHash?: string
): string {
  const c = canonicalizeSpec(spec);
  const core = [
    `rev:${c.specRevision}`,
    `body:${c.bodyType}@${c.heightScale}`,
    `head:${c.headShape}`,
    `eye:${c.eyeStyle}`,
    `brow:${c.brow}`,
    `hat:${c.headwear}`,
    `outfit:${c.outfit}`,
    `foot:${c.footwear}`,
    `hand:${c.hands}`,
    `acc:${c.accessories.join(',')}`,
    `cat:${c.catFeatures.ears}:${c.catFeatures.whiskers}`,
    `pal:${c.palette.skin}:${c.palette.main}:${c.palette.secondary}:${c.palette.accent}`,
    `exp:${c.expression}`,
    `vis:${c.viseme}`,
    `keys:${slotKeys.body}:${slotKeys.head}:${slotKeys.face}:${slotKeys.headwear}:${slotKeys.outfit}:${slotKeys.footwear}:${slotKeys.hands}:${slotKeys.accessories}`,
    geometryHash ? `geo:${geometryHash}` : '',
  ].join('|');
  return hashString(core);
}
