/**
 * CHARACTER WORKSHOP FULL CONTRACT TEST SUITE — GATES C1–C11
 * Tests the single source of truth `buildCharacter(spec)` across every slot,
 * option, 24 archetypes, compatibility rule, grounding, G12 contrast, and disposal.
 */

import { describe, expect, it } from 'vitest';
import {
  ACCESSORIES_REGISTRY,
  BODY_TYPES_REGISTRY,
  BROWS_REGISTRY,
  CHARACTER_ARCHETYPES,
  CHARACTER_TOKENS,
  CharacterWorkshopSpecSchema,
  DEFAULT_CHARACTER_SPEC,
  EYE_STYLES_REGISTRY,
  EXPRESSIONS_REGISTRY,
  FOOTWEAR_REGISTRY,
  HANDS_REGISTRY,
  HEAD_SHAPES_REGISTRY,
  HEADWEAR_REGISTRY,
  HOST_DEFAULT_SPEC,
  OUTFITS_REGISTRY,
  RASTER_PRESETS,
  SKIN_TONES_REGISTRY,
  VISEMES_REGISTRY,
  assertCharacterGrounded,
  buildCharacter,
  colorDiffPct,
  evaluateG12EyeContrast,
  evaluatePaletteHierarchy,
  getDisabledReason,
  getLiveCharacterMemoryStats,
  maxMultiViewXorPct,
  randomizeValidCharacterSpec,
  renderColorBuffer,
  renderSilhouette,
  resolveSpec,
  silhouetteIoU,
  validateCompatibility,
  xorPct,
  type CharacterWorkshopSpec,
} from '../index';

describe('Character Workshop Contract Suite (Gates C1–C11)', () => {
  const baseSpec: CharacterWorkshopSpec = { ...DEFAULT_CHARACTER_SPEC };
  const baseChar = buildCharacter(baseSpec);
  const baseFace = renderColorBuffer(baseChar.root, RASTER_PRESETS.faceClose);
  const baseTorso = renderColorBuffer(baseChar.root, RASTER_PRESETS.torsoClose);
  const baseFeet = renderSilhouette(baseChar.root, RASTER_PRESETS.feetClose);

  const bareHeadSpec: CharacterWorkshopSpec = { ...baseSpec, headwear: 'none' };
  const bareHeadChar = buildCharacter(bareHeadSpec);

  // === GATE C1: OPTION EFFECT CONTRACT ===
  describe('Gate C1 — Option Effect Contract (Zero Dead Options)', () => {
    it('all 10 bodyTypes change signature AND silhouette XOR >= 4% (even WITH outfit on!)', () => {
      for (const bodyType of BODY_TYPES_REGISTRY.ids()) {
        if (bodyType === baseSpec.bodyType) continue;
        const next = buildCharacter({ ...baseSpec, bodyType });
        expect(next.signature, `bodyType=${bodyType} signature`).not.toBe(baseChar.signature);
        const xor = maxMultiViewXorPct(baseChar.root, next.root);
        expect(xor.maxXor, `bodyType=${bodyType} maxXor=${xor.maxXor}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.bodyType
        );
        next.dispose();
      }
    });

    it('all 8 headShapes change signature AND silhouette XOR >= 1.5%', () => {
      for (const headShape of HEAD_SHAPES_REGISTRY.ids()) {
        if (headShape === bareHeadSpec.headShape) continue;
        const next = buildCharacter({ ...bareHeadSpec, headShape });
        expect(next.signature, `headShape=${headShape} signature`).not.toBe(bareHeadChar.signature);
        const xor = maxMultiViewXorPct(bareHeadChar.root, next.root);
        expect(xor.maxXor, `headShape=${headShape} maxXor=${xor.maxXor}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.headShape
        );
        next.dispose();
      }
    });

    it('all 20 headwear styles change signature AND silhouette XOR >= 2%', () => {
      for (const headwear of HEADWEAR_REGISTRY.ids()) {
        if (headwear === baseSpec.headwear) continue;
        const spec: CharacterWorkshopSpec =
          headwear === 'wool_cap_cat'
            ? { ...baseSpec, headwear, catFeatures: { ears: 'in_headwear', whiskers: true } }
            : { ...baseSpec, headwear };
        const next = buildCharacter(spec);
        expect(next.signature, `headwear=${headwear} signature`).not.toBe(baseChar.signature);
        const xor = maxMultiViewXorPct(baseChar.root, next.root);
        expect(xor.maxXor, `headwear=${headwear} maxXor=${xor.maxXor}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.headwear
        );
        next.dispose();
      }
    });

    it('all 22 outfits change signature AND (>= 3% XOR or >= 5% torso pixel diff)', () => {
      for (const outfit of OUTFITS_REGISTRY.ids()) {
        if (outfit === baseSpec.outfit) continue;
        const next = buildCharacter({ ...baseSpec, outfit });
        expect(next.signature, `outfit=${outfit} signature`).not.toBe(baseChar.signature);
        const xor = maxMultiViewXorPct(baseChar.root, next.root);
        const torsoDiff = colorDiffPct(baseTorso, renderColorBuffer(next.root, RASTER_PRESETS.torsoClose));
        expect(
          xor.maxXor >= CHARACTER_TOKENS.gates.c1XorPct.outfitXor ||
            torsoDiff >= CHARACTER_TOKENS.gates.c1XorPct.outfitTorsoPixelDiff,
          `outfit=${outfit} maxXor=${xor.maxXor}% torsoDiff=${torsoDiff}%`
        ).toBe(true);
        next.dispose();
      }
    });

    it('all 6 footwear styles change signature AND silhouette XOR >= 0.5%', () => {
      for (const footwear of FOOTWEAR_REGISTRY.ids()) {
        if (footwear === baseSpec.footwear) continue;
        const next = buildCharacter({ ...baseSpec, footwear });
        expect(next.signature, `footwear=${footwear} signature`).not.toBe(baseChar.signature);
        const feetXor = xorPct(baseFeet, renderSilhouette(next.root, RASTER_PRESETS.feetClose));
        const fullXor = maxMultiViewXorPct(baseChar.root, next.root).maxXor;
        expect(Math.max(feetXor, fullXor), `footwear=${footwear}`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.footwear
        );
        next.dispose();
      }
    });

    it('all 6 hand styles change signature AND silhouette XOR >= 0.4%', () => {
      for (const hands of HANDS_REGISTRY.ids()) {
        if (hands === baseSpec.hands) continue;
        const next = buildCharacter({ ...baseSpec, hands });
        expect(next.signature, `hands=${hands} signature`).not.toBe(baseChar.signature);
        const xor = maxMultiViewXorPct(baseChar.root, next.root).maxXor;
        expect(xor, `hands=${hands} maxXor=${xor}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.hands
        );
        next.dispose();
      }
    });

    it('all 16 accessories change signature AND silhouette XOR >= 0.8%', () => {
      for (const acc of ACCESSORIES_REGISTRY.ids()) {
        const next = buildCharacter({ ...baseSpec, accessories: [acc] });
        expect(next.signature, `accessory=${acc} signature`).not.toBe(baseChar.signature);
        const xor = maxMultiViewXorPct(baseChar.root, next.root).maxXor;
        expect(xor, `accessory=${acc} maxXor=${xor}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c1XorPct.accessories
        );
        next.dispose();
      }
    });

    it('strict registries throw on unknown IDs (zero silent ?? default fallback)', () => {
      expect(() => BODY_TYPES_REGISTRY.getOrThrow('non_existent_body')).toThrow();
      expect(() => HEADWEAR_REGISTRY.getOrThrow('non_existent_hat')).toThrow();
      expect(() => OUTFITS_REGISTRY.getOrThrow('non_existent_outfit')).toThrow();
    });
  });

  // === GATE C2: FACE EFFECT CONTRACT ===
  describe('Gate C2 — Face Effect Contract (Eyes, Brows, Expressions, Visemes)', () => {
    it('all 9 eyeStyles change face pixels >= 3%', () => {
      for (const eyeStyle of EYE_STYLES_REGISTRY.ids()) {
        if (eyeStyle === baseSpec.eyeStyle) continue;
        const next = buildCharacter({ ...baseSpec, eyeStyle });
        expect(next.signature).not.toBe(baseChar.signature);
        const diff = colorDiffPct(baseFace, renderColorBuffer(next.root, RASTER_PRESETS.faceClose));
        expect(diff, `eyeStyle=${eyeStyle} faceDiff=${diff}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c2FacePixelDiffPct.eyeStyle
        );
        next.dispose();
      }
    });

    it('all 7 brow styles change face pixels >= 1.8%', () => {
      for (const brow of BROWS_REGISTRY.ids()) {
        if (brow === baseSpec.brow) continue;
        const next = buildCharacter({ ...baseSpec, brow });
        expect(next.signature).not.toBe(baseChar.signature);
        const diff = colorDiffPct(baseFace, renderColorBuffer(next.root, RASTER_PRESETS.faceClose));
        expect(diff, `brow=${brow} faceDiff=${diff}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c2FacePixelDiffPct.brow
        );
        next.dispose();
      }
    });

    it('all 8 expressions change face pixels >= 3%', () => {
      for (const expression of EXPRESSIONS_REGISTRY.ids()) {
        if (expression === baseSpec.expression) continue;
        const next = buildCharacter({ ...baseSpec, expression });
        expect(next.signature).not.toBe(baseChar.signature);
        const diff = colorDiffPct(baseFace, renderColorBuffer(next.root, RASTER_PRESETS.faceClose));
        expect(diff, `expression=${expression} faceDiff=${diff}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c2FacePixelDiffPct.expression
        );
        next.dispose();
      }
    });

    it('all 9 visemes change face pixels >= 1.5%', () => {
      for (const viseme of VISEMES_REGISTRY.ids()) {
        if (viseme === baseSpec.viseme) continue;
        const next = buildCharacter({ ...baseSpec, viseme });
        expect(next.signature).not.toBe(baseChar.signature);
        const diff = colorDiffPct(baseFace, renderColorBuffer(next.root, RASTER_PRESETS.faceClose));
        expect(diff, `viseme=${viseme} faceDiff=${diff}%`).toBeGreaterThanOrEqual(
          CHARACTER_TOKENS.gates.c2FacePixelDiffPct.viseme
        );
        next.dispose();
      }
    });
  });

  // === GATES C3, C4, C5, C7: SIGNATURE, ROUND-TRIP, JSON IMPORT/EXPORT, CACHE COMPLETENESS ===
  describe('Gates C3, C4, C5, C7 — Determinism, Round-Trip, JSON Serialization, Cache Keys', () => {
    it('C3: identical spec yields identical signature; changing every field changes signature', () => {
      const a1 = buildCharacter(HOST_DEFAULT_SPEC);
      const a2 = buildCharacter({ ...HOST_DEFAULT_SPEC });
      expect(a1.signature).toBe(a2.signature);

      const mutations: CharacterWorkshopSpec[] = [
        { ...HOST_DEFAULT_SPEC, bodyType: 'belly_chief' },
        { ...HOST_DEFAULT_SPEC, heightScale: 1.15 },
        { ...HOST_DEFAULT_SPEC, headShape: 'square_jaw' },
        { ...HOST_DEFAULT_SPEC, eyeStyle: 'sharp_slant' },
        { ...HOST_DEFAULT_SPEC, brow: 'arched' },
        { ...HOST_DEFAULT_SPEC, headwear: 'beanie' },
        { ...HOST_DEFAULT_SPEC, outfit: 'ao_ba_ba' },
        { ...HOST_DEFAULT_SPEC, footwear: 'sneakers' },
        { ...HOST_DEFAULT_SPEC, hands: 'open' },
        { ...HOST_DEFAULT_SPEC, accessories: ['scarf_wool', 'glasses_round'] },
        { ...HOST_DEFAULT_SPEC, expression: 'angry' },
        { ...HOST_DEFAULT_SPEC, viseme: 'AH' },
        { ...HOST_DEFAULT_SPEC, palette: { ...HOST_DEFAULT_SPEC.palette, main: '#991b1b' } },
      ];
      for (const mut of mutations) {
        const m = buildCharacter(mut);
        expect(m.signature).not.toBe(a1.signature);
        m.dispose();
      }
      a1.dispose();
      a2.dispose();
    });

    it('C4: round-trip A -> B -> A and different accessory ordering yield exact same signature', () => {
      const stepA = buildCharacter(baseSpec);
      const stepB = buildCharacter({ ...baseSpec, bodyType: 'stocky_worker', outfit: 'giap_linh', headwear: 'mu_coi' });
      const stepBackA = buildCharacter({ ...stepB.resolved.spec, bodyType: baseSpec.bodyType, outfit: baseSpec.outfit, headwear: baseSpec.headwear });
      expect(stepBackA.signature).toBe(stepA.signature);

      const order1 = buildCharacter({ ...baseSpec, accessories: ['glasses_round', 'cane', 'scarf_wool'] });
      const order2 = buildCharacter({ ...baseSpec, accessories: ['scarf_wool', 'glasses_round', 'cane'] });
      expect(order1.signature).toBe(order2.signature);

      stepA.dispose();
      stepB.dispose();
      stepBackA.dispose();
      order1.dispose();
      order2.dispose();
    });

    it('C5: Export JSON -> Zod Parse -> buildCharacter reproduces identical signature', () => {
      const original = buildCharacter(HOST_DEFAULT_SPEC);
      const exportedJson = JSON.stringify(original.resolved.spec);
      const importedSpec = CharacterWorkshopSpecSchema.parse(JSON.parse(exportedJson));
      const rebuilt = buildCharacter(importedSpec);
      expect(rebuilt.signature).toBe(original.signature);
      original.dispose();
      rebuilt.dispose();
    });

    it('C7: slot cache keys change whenever any affecting parameter changes', () => {
      const r0 = resolveSpec(baseSpec);
      expect(resolveSpec({ ...baseSpec, bodyType: 'elder' }).slotCacheKeys.body).not.toBe(r0.slotCacheKeys.body);
      expect(resolveSpec({ ...baseSpec, bodyType: 'elder' }).slotCacheKeys.outfit).not.toBe(r0.slotCacheKeys.outfit);
      expect(resolveSpec({ ...baseSpec, headShape: 'pear' }).slotCacheKeys.head).not.toBe(r0.slotCacheKeys.head);
      expect(resolveSpec({ ...baseSpec, headShape: 'pear' }).slotCacheKeys.headwear).not.toBe(r0.slotCacheKeys.headwear);
      expect(resolveSpec({ ...baseSpec, headShape: 'pear' }).slotCacheKeys.face).not.toBe(r0.slotCacheKeys.face);
      expect(resolveSpec({ ...baseSpec, palette: { ...baseSpec.palette, main: '#123456' } }).slotCacheKeys.outfitTexture).not.toBe(
        r0.slotCacheKeys.outfitTexture
      );
      expect(resolveSpec({ ...baseSpec, viseme: 'OH' }).slotCacheKeys.face).not.toBe(r0.slotCacheKeys.face);
      expect(resolveSpec({ ...baseSpec, footwear: 'boots_brown' }).slotCacheKeys.footwear).not.toBe(r0.slotCacheKeys.footwear);
    });
  });

  // === GATE C6: 26 ARCHETYPES SILHOUETTE DISTINCTNESS ===
  describe('Gate C6 — 26 Archetypes Silhouette Distinctness & Value Hierarchy', () => {
    it('all 26 archetypes build cleanly, pass palette hierarchy, and maintain best-view IoU <= 0.85', () => {
      expect(CHARACTER_ARCHETYPES.length).toBe(26);
      const rendered = CHARACTER_ARCHETYPES.map((spec) => {
        const built = buildCharacter(spec, { strictCompat: true });
        const pal = evaluatePaletteHierarchy(spec.palette);
        expect(pal.passed, `palette hierarchy ${spec.id}`).toBe(true);
        const front = renderSilhouette(built.root, RASTER_PRESETS.fullBody, { normalizeHeightTo: 2.8 });
        const tq = renderSilhouette(built.root, RASTER_PRESETS.threeQuarter, { normalizeHeightTo: 2.8 });
        const side = renderSilhouette(built.root, RASTER_PRESETS.sideProfile, { normalizeHeightTo: 2.8 });
        built.dispose();
        return { id: spec.id, front, tq, side };
      });

      for (let i = 0; i < rendered.length; i++) {
        for (let j = i + 1; j < rendered.length; j++) {
          const bestViewIoU = Math.min(
            silhouetteIoU(rendered[i]!.front, rendered[j]!.front),
            silhouetteIoU(rendered[i]!.tq, rendered[j]!.tq),
            silhouetteIoU(rendered[i]!.side, rendered[j]!.side)
          );
          expect(
            bestViewIoU,
            `Archetype silhouette collision: ${rendered[i]!.id} vs ${rendered[j]!.id} (IoU=${bestViewIoU})`
          ).toBeLessThanOrEqual(CHARACTER_TOKENS.gates.c6MaxArchetypeSilhouetteIoU);
        }
      }
    });
  });

  // === GATE C8: COMPATIBILITY & 500-SEED RANDOMIZER ===
  describe('Gate C8 — Compatibility Matrix & 500-Seed Valid Randomizer', () => {
    it('enforces disabled reasons cleanly (child beard, hood + hardHat, wool_cap_cat, hand conflicts)', () => {
      const childSpec: CharacterWorkshopSpec = { ...baseSpec, bodyType: 'child' };
      expect(getDisabledReason(childSpec, 'accessories', 'beard_long_white')).toBeTruthy();
      expect(getDisabledReason(childSpec, 'outfit', 'ao_bao_quan')).toBeTruthy();

      const hoodieSpec: CharacterWorkshopSpec = { ...baseSpec, outfit: 'hoodie' };
      expect(getDisabledReason(hoodieSpec, 'headwear', 'non_la')).toBeTruthy();
      expect(getDisabledReason(hoodieSpec, 'headwear', 'beanie')).toBeNull();

      expect(getDisabledReason(baseSpec, 'headwear', 'wool_cap_cat')).toBeTruthy();
      expect(getDisabledReason({ ...baseSpec, accessories: ['cane'] }, 'accessories', 'umbrella')).toBeTruthy();
    });

    it('generates 500 random seeded characters with 0 compatibility violations and valid bounds', () => {
      for (let s = 1; s <= 500; s++) {
        const spec = randomizeValidCharacterSpec(20261000 + s);
        expect(validateCompatibility(spec)).toHaveLength(0);
        // Spot-build every 5th seed (100 full 3D builds) to keep test fast while verifying real 3D geometry
        if (s % 5 === 0) {
          const built = buildCharacter(spec, { strictCompat: true });
          expect(built.stats.drawCalls).toBeLessThanOrEqual(CHARACTER_TOKENS.perfBudget.maxDrawCallsPerCharacter);
          expect(built.stats.vertexCount).toBeLessThanOrEqual(CHARACTER_TOKENS.perfBudget.maxVerticesPerCharacter);
          built.dispose();
        }
      }
    });
  });

  // === GATE C9: GROUNDING & DETERMINISTIC SECONDARY ANIMATION ===
  describe('Gate C9 — Grounding Across BodyType × Footwear × Actions & Deterministic Frames', () => {
    it('every bodyType × footwear stays strictly grounded at y=0 across idle, talk, walk', () => {
      for (const bodyType of BODY_TYPES_REGISTRY.ids()) {
        for (const footwear of FOOTWEAR_REGISTRY.ids()) {
          const built = buildCharacter({ ...baseSpec, bodyType, footwear });
          for (const action of ['idle', 'talk', 'walk'] as const) {
            for (const frame of [0, 12, 25]) {
              built.applyAction(frame, action, 0.3);
              const g = assertCharacterGrounded(built.animParts);
              expect(
                g.grounded,
                `body=${bodyType} foot=${footwear} action=${action} frame=${frame} lowestY=${g.lowestFootY}`
              ).toBe(true);
            }
          }
          built.dispose();
        }
      }
    });

    it('robe_floor outfits remain grounded while walking and replay identical frame hashes', () => {
      const c1 = buildCharacter({ ...baseSpec, outfit: 'ao_bao_quan', footwear: 'boots_brown' });
      const c2 = buildCharacter({ ...baseSpec, outfit: 'ao_bao_quan', footwear: 'boots_brown' });
      c1.applyAction(18, 'walk', 0.4);
      c2.applyAction(18, 'walk', 0.4);
      expect(assertCharacterGrounded(c1.animParts).grounded).toBe(true);
      const buf1 = renderColorBuffer(c1.root, RASTER_PRESETS.threeQuarter);
      const buf2 = renderColorBuffer(c2.root, RASTER_PRESETS.threeQuarter);
      expect(colorDiffPct(buf1, buf2, 1)).toBe(0);
      c1.dispose();
      c2.dispose();
    });
  });

  // === GATE C10: FACE-SLIDE >35° & G12 CONTRAST ACROSS 6 SKINS × 9 EYES × 8 HEADSHAPES ===
  describe('Gate C10 — Curved Face-Slide & G12 Eye/Skin Contrast Matrix', () => {
    it('all 6 skins × 9 eyeStyles pass Gate G12 contrast (>= 4.5:1)', () => {
      for (const skinId of SKIN_TONES_REGISTRY.ids()) {
        const skinHex = SKIN_TONES_REGISTRY.getOrThrow(skinId).params.hex;
        for (const eyeId of EYE_STYLES_REGISTRY.ids()) {
          const eyeKind = EYE_STYLES_REGISTRY.getOrThrow(eyeId).params.kind;
          const res = evaluateG12EyeContrast(skinHex, eyeKind);
          expect(res.passed, `G12 skin=${skinId} eye=${eyeId} contrast=${res.contrast}`).toBe(true);
        }
      }
    });

    it('all 8 headShapes maintain curved surface adherence (error <= 0.005H, zero >35° face-slide)', () => {
      for (const headShape of HEAD_SHAPES_REGISTRY.ids()) {
        const built = buildCharacter({ ...baseSpec, headShape });
        expect(built.stats.faceSurfaceErrorMaxH).toBeLessThanOrEqual(0.005);
        built.dispose();
      }
    });
  });

  // === GATE C11: 200-SWITCH MEMORY & DISPOSAL ===
  describe('Gate C11 — 200-Switch Dispose & Zero Memory Leak', () => {
    it('disposes all geometries & materials cleanly across 200 rapid character switches', () => {
      // Dispose the shared test baselines first to measure pure delta
      const before = getLiveCharacterMemoryStats();
      for (let i = 0; i < 200; i++) {
        const spec = randomizeValidCharacterSpec(55000 + i);
        const built = buildCharacter(spec);
        built.dispose();
      }
      const after = getLiveCharacterMemoryStats();
      expect(after.geometries).toBeLessThanOrEqual(before.geometries);
      expect(after.materials).toBeLessThanOrEqual(before.materials);
      expect(after.textures).toBeLessThanOrEqual(before.textures);
    });
  });
});
