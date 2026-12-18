/**
 * C0 RED TEST — Option Effect Contract (Pre-Fix Reproduction)
 * Proves that existing Character Workshop options fail the Option Effect Contract:
 * outfit.top, outfit.bottom, head.shape:oval_soft, hair_or_hat:braids/side_part,
 * face.eyes:cat_sharp, accessories:glasses, and weak body.type differences.
 */

import { describe, expect, it } from 'vitest';
import { Actor3DRig } from '../../engine/Actor3D';
import { CHARACTER_PRESETS } from '../../content/characters/presets';
import type { CharacterSpec } from '../../schemas/v2';
import {
  RASTER_PRESETS,
  colorDiffPct,
  computeObjectSignature,
  maxMultiViewXorPct,
  renderColorBuffer,
} from '../testkit';

function buildActor(spec: CharacterSpec): Actor3DRig {
  return new Actor3DRig({
    characterId: spec.id,
    outfitId: spec.id,
    variant: spec.body.type,
    isHost: spec.archetype === 'cat_host',
    qualityTier: 'mid',
    spec,
  });
}

describe('C0 Option Effect Contract (Legacy Actor3D Diagnosis)', () => {
  const baseSpec = CHARACTER_PRESETS[0]!;
  const baseActor = buildActor(baseSpec);
  const baseSig = computeObjectSignature(baseActor.root).signature;
  const baseFace = renderColorBuffer(baseActor.root, RASTER_PRESETS.faceClose);
  const baseTorso = renderColorBuffer(baseActor.root, RASTER_PRESETS.torsoClose);

  it('every body.type changes signature and silhouette >= 4%', () => {
    for (const bodyType of ['elder', 'belly_chief', 'woman_tuthan'] as const) {
      const next = buildActor({ ...baseSpec, body: { ...baseSpec.body, type: bodyType } });
      expect(computeObjectSignature(next.root).signature, `body.type=${bodyType} sig`).not.toBe(
        baseSig
      );
      const xor = maxMultiViewXorPct(baseActor.root, next.root);
      expect(xor.maxXor, `body.type=${bodyType} maxXor`).toBeGreaterThanOrEqual(4);
    }
  });

  it('every head.shape changes signature and silhouette >= 1.5%', () => {
    for (const shape of ['oval_soft', 'square_jaw', 'elder_narrow', 'round_child'] as const) {
      const next = buildActor({ ...baseSpec, head: { ...baseSpec.head, shape } });
      expect(computeObjectSignature(next.root).signature, `head.shape=${shape} sig`).not.toBe(
        baseSig
      );
      const xor = maxMultiViewXorPct(baseActor.root, next.root);
      expect(xor.maxXor, `head.shape=${shape} maxXor`).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('every outfit.top changes signature and torso visual >= 3% XOR or >= 5% pixel diff', () => {
    for (const top of ['ao_ba_ba', 'ao_dai_scholar', 'tunic_merchant', 'vest_village'] as const) {
      const next = buildActor({ ...baseSpec, outfit: { ...baseSpec.outfit, top } });
      expect(computeObjectSignature(next.root).signature, `outfit.top=${top} sig`).not.toBe(baseSig);
      const xor = maxMultiViewXorPct(baseActor.root, next.root);
      const diff = colorDiffPct(baseTorso, renderColorBuffer(next.root, RASTER_PRESETS.torsoClose));
      expect(
        xor.maxXor >= 3 || diff >= 5,
        `outfit.top=${top} xor=${xor.maxXor}% diff=${diff}%`
      ).toBe(true);
    }
  });

  it('every outfit.bottom changes signature and silhouette >= 3%', () => {
    for (const bottom of ['pants_brown', 'skirt_traditional'] as const) {
      const next = buildActor({ ...baseSpec, outfit: { ...baseSpec.outfit, bottom } });
      expect(computeObjectSignature(next.root).signature, `outfit.bottom=${bottom} sig`).not.toBe(
        baseSig
      );
      const xor = maxMultiViewXorPct(baseActor.root, next.root);
      expect(xor.maxXor, `outfit.bottom=${bottom} xor`).toBeGreaterThanOrEqual(3);
    }
  });

  it('distinct hair_or_hat options produce unique silhouettes (braids != none, bowl_cut != side_part)', () => {
    const braids = buildActor({ ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'braids' } });
    const none = buildActor({ ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'none' } });
    expect(computeObjectSignature(braids.root).signature).not.toBe(
      computeObjectSignature(none.root).signature
    );

    const bowl = buildActor({ ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'bowl_cut' } });
    const part = buildActor({ ...baseSpec, hair_or_hat: { ...baseSpec.hair_or_hat, id: 'side_part' } });
    expect(computeObjectSignature(bowl.root).signature).not.toBe(
      computeObjectSignature(part.root).signature
    );
  });

  it('every face.eyes option produces distinct face pixels >= 3%', () => {
    const oval = buildActor({ ...baseSpec, face: { ...baseSpec.face, eyes: 'oval' } });
    const sharp = buildActor({ ...baseSpec, face: { ...baseSpec.face, eyes: 'cat_sharp' } });
    expect(computeObjectSignature(oval.root).signature).not.toBe(
      computeObjectSignature(sharp.root).signature
    );
    const diff = colorDiffPct(baseFace, renderColorBuffer(sharp.root, RASTER_PRESETS.faceClose));
    expect(diff).toBeGreaterThanOrEqual(3);
  });

  it('accessories=glasses produces visible change >= 0.8%', () => {
    const next = buildActor({ ...baseSpec, accessories: ['glasses'] });
    expect(computeObjectSignature(next.root).signature).not.toBe(baseSig);
    const xor = maxMultiViewXorPct(baseActor.root, next.root);
    expect(xor.maxXor).toBeGreaterThanOrEqual(0.8);
  });
});
