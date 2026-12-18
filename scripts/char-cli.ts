/**
 * CHARACTER WORKSHOP CLI — `char:silhouette`, `char:sheet`, `char:random`, `char:perf`, `char:lineups`
 * Single source of truth: every command uses `buildCharacter(spec)` directly.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import {
  BODY_TYPES_REGISTRY,
  CHARACTER_ARCHETYPES,
  CHARACTER_TOKENS,
  DEFAULT_CHARACTER_SPEC,
  EXPRESSIONS_REGISTRY,
  EYE_STYLES_REGISTRY,
  HEADWEAR_REGISTRY,
  OUTFITS_REGISTRY,
  RASTER_PRESETS,
  VISEMES_REGISTRY,
  assertCharacterGrounded,
  buildCharacter,
  clearOutfitTextureCache,
  getArchetypeById,
  getLiveCharacterMemoryStats,
  randomizeValidCharacterSpec,
  renderColorBuffer,
  renderSilhouette,
  silhouetteIoU,
  validateCompatibility,
  type CharacterWorkshopSpec,
  type ColorBuffer,
  type RasterCameraPreset,
} from '../studio-core/src/character';
import { composeContactSheet, encodeRgbaToPng } from '../studio-core/src/world/rasterizer';

function colorBufToRgba(buf: ColorBuffer): Uint8Array {
  const rgba = new Uint8Array(buf.width * buf.height * 4);
  for (let i = 0; i < buf.width * buf.height; i++) {
    rgba[i * 4] = buf.rgb[i * 3]!;
    rgba[i * 4 + 1] = buf.rgb[i * 3 + 1]!;
    rgba[i * 4 + 2] = buf.rgb[i * 3 + 2]!;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function runSilhouetteMatrix(): void {
  console.log('\n=== GATE C6 — 24 ARCHETYPES SILHOUETTE IoU MATRIX (Normalized Height 2.8H) ===');
  const masks = CHARACTER_ARCHETYPES.map((spec) => {
    const built = buildCharacter(spec);
    const front = renderSilhouette(built.root, RASTER_PRESETS.fullBody, { normalizeHeightTo: 2.8 });
    const tq = renderSilhouette(built.root, RASTER_PRESETS.threeQuarter, { normalizeHeightTo: 2.8 });
    const side = renderSilhouette(built.root, RASTER_PRESETS.sideProfile, { normalizeHeightTo: 2.8 });
    const sig = built.signature;
    built.dispose();
    return { spec, front, tq, side, sig };
  });

  let maxIoU = 0;
  let worstPair = '';
  const violations: string[] = [];
  const rows: string[] = [];

  rows.push('# 24 Archetypes Silhouette Matrix (Gate C6)');
  rows.push('');
  rows.push(`Threshold: \`min(frontIoU, threeQuarterIoU, sideIoU) <= ${CHARACTER_TOKENS.gates.c6MaxArchetypeSilhouetteIoU}\` (normalized height \`2.8H\`, 390px tall).`);
  rows.push('');
  rows.push('| # | Archetype ID | Name | Body | Head | Headwear | Outfit | Nearest Neighbor | Best-View IoU | Status |');
  rows.push('|---|---|---|---|---|---|---|---|---|---|');

  for (let i = 0; i < masks.length; i++) {
    let closestIoU = 0;
    let closestId = '-';
    for (let j = 0; j < masks.length; j++) {
      if (i === j) continue;
      const fIoU = silhouetteIoU(masks[i]!.front, masks[j]!.front);
      const qIoU = silhouetteIoU(masks[i]!.tq, masks[j]!.tq);
      const sIoU = silhouetteIoU(masks[i]!.side, masks[j]!.side);
      // Two characters are silhouette-distinct if clearly separated in front, 3/4, or side view
      const effectiveIoU = Math.min(fIoU, qIoU, sIoU);
      if (effectiveIoU > closestIoU) {
        closestIoU = effectiveIoU;
        closestId = masks[j]!.spec.id;
      }
      if (i < j) {
        if (effectiveIoU > maxIoU) {
          maxIoU = effectiveIoU;
          worstPair = `${masks[i]!.spec.id} vs ${masks[j]!.spec.id}`;
        }
        if (effectiveIoU > CHARACTER_TOKENS.gates.c6MaxArchetypeSilhouetteIoU) {
          violations.push(`${masks[i]!.spec.id} vs ${masks[j]!.spec.id}: IoU=${effectiveIoU}`);
        }
      }
    }
    const ok = closestIoU <= CHARACTER_TOKENS.gates.c6MaxArchetypeSilhouetteIoU;
    const s = masks[i]!.spec;
    rows.push(
      `| ${i + 1} | \`${s.id}\` | ${s.name} | \`${s.bodyType}\` | \`${s.headShape}\` | \`${s.headwear}\` | \`${s.outfit}\` | \`${closestId}\` | **${closestIoU.toFixed(4)}** | ${ok ? 'PASS' : 'FAIL'} |`
    );
  }

  rows.push('');
  rows.push(`- **Max Pairwise Best-View IoU:** \`${maxIoU.toFixed(4)}\` (${worstPair})`);
  rows.push(`- **Violations (> ${CHARACTER_TOKENS.gates.c6MaxArchetypeSilhouetteIoU}):** \`${violations.length}\``);

  ensureDir('docs/character');
  fs.writeFileSync('docs/character/silhouette-matrix.md', rows.join('\n') + '\n', 'utf8');
  console.log(`Max Pairwise Best-View IoU: ${maxIoU.toFixed(4)} (${worstPair})`);
  console.log(`Violations: ${violations.length}`);
  console.log('Saved matrix -> docs/character/silhouette-matrix.md');
  if (violations.length > 0) {
    for (const v of violations) console.error('  VIOLATION:', v);
    process.exitCode = 1;
  }
}

function runSheet(targetId: string): void {
  const spec = getArchetypeById(targetId) ?? CHARACTER_ARCHETYPES[0]!;
  const built = buildCharacter(spec);

  const views: RasterCameraPreset[] = [
    RASTER_PRESETS.fullBody,
    RASTER_PRESETS.threeQuarter,
    RASTER_PRESETS.sideProfile,
    {
      width: 220,
      height: 390,
      fov: 32,
      position: [0.0, 1.45, -6.2],
      target: [0.0, 1.38, 0.0],
    },
  ];

  // Render 4 turnaround views from the EXACT same built instance
  const viewTiles = views.map((preset) => {
    const buf = renderColorBuffer(built.root, preset, { bgRgb: [28, 25, 22] });
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });

  // Render 8 expressions + 9 visemes row using same spec base
  const exprTiles = EXPRESSIONS_REGISTRY.ids().map((expr) => {
    const c = buildCharacter({ ...spec, expression: expr, viseme: 'rest' });
    const buf = renderColorBuffer(c.root, { ...RASTER_PRESETS.faceClose, width: 220, height: 390, fov: 18, position: [0, c.anchors.head.center[1], 4.2], target: [0, c.anchors.head.center[1], 0] }, { bgRgb: [24, 22, 20] });
    c.dispose();
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });

  const visemeTiles = VISEMES_REGISTRY.ids().slice(0, 4).map((vis) => {
    const c = buildCharacter({ ...spec, expression: 'neutral', viseme: vis });
    const buf = renderColorBuffer(c.root, { ...RASTER_PRESETS.faceClose, width: 220, height: 390, fov: 18, position: [0, c.anchors.head.center[1], 4.2], target: [0, c.anchors.head.center[1], 0] }, { bgRgb: [22, 24, 28] });
    c.dispose();
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });

  const sheet = composeContactSheet([...viewTiles, ...exprTiles, ...visemeTiles], 4);
  const png = encodeRgbaToPng(sheet.rgba, sheet.width, sheet.height);

  ensureDir('product/character');
  const outPath = path.join('product/character', `sheet_${spec.id}.png`);
  fs.writeFileSync(outPath, png);

  const metaPath = path.join('product/character', `sheet_${spec.id}.json`);
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        specRevision: built.resolved.spec.specRevision,
        id: spec.id,
        signature: built.signature,
        specSignature: built.resolved.specSignature,
        stats: built.stats,
        anchors: built.anchors,
        resolvedSpec: built.resolved.spec,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`Character Sheet PNG saved -> ${outPath} (${sheet.width}x${sheet.height}, ${png.length} bytes)`);
  console.log(`Signature: ${built.signature} | DrawCalls: ${built.stats.drawCalls} | Verts: ${built.stats.vertexCount}`);
  built.dispose();
}

function runRandomCheck(count: number): void {
  console.log(`\n=== GATE C8 — RANDOMIZED COMPATIBILITY & GROUNDING (${count} SEEDS) ===`);
  let violations = 0;
  let groundFails = 0;
  let clipFails = 0;
  let maxDraws = 0;
  let maxVerts = 0;

  for (let s = 1; s <= count; s++) {
    const spec = randomizeValidCharacterSpec(20260000 + s);
    const v = validateCompatibility(spec);
    if (v.length > 0) {
      violations++;
      continue;
    }
    const built = buildCharacter(spec, { strictCompat: true });
    maxDraws = Math.max(maxDraws, built.stats.drawCalls);
    maxVerts = Math.max(maxVerts, built.stats.vertexCount);

    const g = assertCharacterGrounded(built.animParts);
    if (!g.grounded) groundFails++;

    // Basic bbox penetration sanity check (head sits cleanly above pelvis, finite bounds)
    const headY = built.anchors.head.center[1];
    if (!Number.isFinite(headY) || headY <= built.anchors.body.pelvisY) {
      clipFails++;
    }
    built.dispose();
  }

  console.log(`Seeds tested: ${count}`);
  console.log(`Compat violations: ${violations}`);
  console.log(`Grounding failures: ${groundFails}`);
  console.log(`Geometry/clip failures: ${clipFails}`);
  console.log(`Peak draw calls: ${maxDraws} (budget <= ${CHARACTER_TOKENS.perfBudget.maxDrawCallsPerCharacter})`);
  console.log(`Peak vertices: ${maxVerts} (budget <= ${CHARACTER_TOKENS.perfBudget.maxVerticesPerCharacter})`);
  if (violations > 0 || groundFails > 0 || clipFails > 0) {
    process.exitCode = 1;
  }
}

function runPerfBenchmark(): void {
  console.log('\n=== CHARACTER WORKSHOP PERFORMANCE & MEMORY BENCHMARK (C11) ===');
  clearOutfitTextureCache();

  const timings: number[] = [];
  let maxDraws = 0;
  let maxVerts = 0;
  let maxTextures = 0;
  let totalDraws = 0;
  let totalVerts = 0;

  for (const spec of CHARACTER_ARCHETYPES) {
    const t0 = performance.now();
    const built = buildCharacter(spec);
    const dt = performance.now() - t0;
    timings.push(dt);
    maxDraws = Math.max(maxDraws, built.stats.drawCalls);
    maxVerts = Math.max(maxVerts, built.stats.vertexCount);
    maxTextures = Math.max(maxTextures, built.stats.uniqueTextures);
    totalDraws += built.stats.drawCalls;
    totalVerts += built.stats.vertexCount;
    built.dispose();
  }

  // 200-switch dispose memory leak check (Gate C11)
  const first = buildCharacter(CHARACTER_ARCHETYPES[0]!);
  const baselineMem = getLiveCharacterMemoryStats();
  first.dispose();
  for (let i = 0; i < 200; i++) {
    const spec = randomizeValidCharacterSpec(99000 + i);
    const c = buildCharacter(spec);
    c.dispose();
  }
  const afterMem = getLiveCharacterMemoryStats();

  const avgMs = timings.reduce((a, b) => a + b, 0) / timings.length;
  const maxMs = Math.max(...timings);

  console.log(`Archetypes measured: ${CHARACTER_ARCHETYPES.length}`);
  console.log(`Build time: avg=${avgMs.toFixed(2)}ms, max=${maxMs.toFixed(2)}ms (budget <= ${CHARACTER_TOKENS.perfBudget.maxBuildTimeMs}ms)`);
  console.log(`Draw calls: avg=${(totalDraws / CHARACTER_ARCHETYPES.length).toFixed(1)}, max=${maxDraws} (budget <= ${CHARACTER_TOKENS.perfBudget.maxDrawCallsPerCharacter})`);
  console.log(`Vertices:   avg=${Math.round(totalVerts / CHARACTER_ARCHETYPES.length)}, max=${maxVerts} (budget <= ${CHARACTER_TOKENS.perfBudget.maxVerticesPerCharacter})`);
  console.log(`Textures:   max=${maxTextures} per character (budget <= ${CHARACTER_TOKENS.perfBudget.maxTexturesPerCharacter})`);
  console.log(`C11 Memory after 200 switches: baseline(single live)=${JSON.stringify(baselineMem)} -> after dispose=${JSON.stringify(afterMem)}`);

  if (
    maxDraws > CHARACTER_TOKENS.perfBudget.maxDrawCallsPerCharacter ||
    maxVerts > CHARACTER_TOKENS.perfBudget.maxVerticesPerCharacter ||
    maxMs > CHARACTER_TOKENS.perfBudget.maxBuildTimeMs ||
    afterMem.geometries > 0 ||
    afterMem.materials > 0
  ) {
    process.exitCode = 1;
  }
}

function runLineups(): void {
  ensureDir('product/character');

  // 1. BodyTypes lineup (10)
  const bodyTiles = BODY_TYPES_REGISTRY.ids().map((bt) => {
    const c = buildCharacter({ ...DEFAULT_CHARACTER_SPEC, bodyType: bt, headwear: 'none' });
    const buf = renderColorBuffer(c.root, RASTER_PRESETS.fullBody, { bgRgb: [28, 25, 22] });
    c.dispose();
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });
  const bodySheet = composeContactSheet(bodyTiles, 5);
  fs.writeFileSync('product/character/bodytypes-lineup.png', encodeRgbaToPng(bodySheet.rgba, bodySheet.width, bodySheet.height));

  // 2. Faces grid (8 expressions × 9 eyeStyles = 72 tiles)
  const faceTiles: { rgba: Uint8Array; width: number; height: number }[] = [];
  for (const expr of EXPRESSIONS_REGISTRY.ids()) {
    for (const eye of EYE_STYLES_REGISTRY.ids()) {
      const c = buildCharacter({ ...DEFAULT_CHARACTER_SPEC, expression: expr, eyeStyle: eye, headwear: 'none' });
      const buf = renderColorBuffer(c.root, { ...RASTER_PRESETS.faceClose, width: 120, height: 120 }, { bgRgb: [26, 23, 21] });
      c.dispose();
      faceTiles.push({ rgba: colorBufToRgba(buf), width: buf.width, height: buf.height });
    }
  }
  const faceSheet = composeContactSheet(faceTiles, 9);
  fs.writeFileSync('product/character/faces-grid.png', encodeRgbaToPng(faceSheet.rgba, faceSheet.width, faceSheet.height));

  // 3. Outfits lineup (22)
  const outfitTiles = OUTFITS_REGISTRY.ids().map((ofId) => {
    const c = buildCharacter({ ...DEFAULT_CHARACTER_SPEC, outfit: ofId });
    const buf = renderColorBuffer(c.root, RASTER_PRESETS.threeQuarter, { bgRgb: [26, 24, 22] });
    c.dispose();
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });
  const outfitSheet = composeContactSheet(outfitTiles, 6);
  fs.writeFileSync('product/character/outfits-lineup.png', encodeRgbaToPng(outfitSheet.rgba, outfitSheet.width, outfitSheet.height));

  // 4. Headwear lineup (20)
  const hwTiles = HEADWEAR_REGISTRY.ids().map((hwId) => {
    const spec: CharacterWorkshopSpec =
      hwId === 'wool_cap_cat'
        ? { ...DEFAULT_CHARACTER_SPEC, headwear: hwId, catFeatures: { ears: 'in_headwear', whiskers: true } }
        : { ...DEFAULT_CHARACTER_SPEC, headwear: hwId };
    const c = buildCharacter(spec);
    const buf = renderColorBuffer(c.root, RASTER_PRESETS.threeQuarter, { bgRgb: [26, 24, 22] });
    c.dispose();
    return { rgba: colorBufToRgba(buf), width: buf.width, height: buf.height };
  });
  const hwSheet = composeContactSheet(hwTiles, 5);
  fs.writeFileSync('product/character/headwear-lineup.png', encodeRgbaToPng(hwSheet.rgba, hwSheet.width, hwSheet.height));

  console.log('Saved lineups -> product/character/{bodytypes-lineup,faces-grid,outfits-lineup,headwear-lineup}.png');
}

// Entrypoint
const cmd = process.argv[2] ?? 'perf';
const arg = process.argv[3];

if (cmd === 'silhouette') {
  runSilhouetteMatrix();
} else if (cmd === 'sheet') {
  runSheet(arg ?? 'host_meocam');
} else if (cmd === 'random') {
  runRandomCheck(Number(arg ?? CHARACTER_TOKENS.gates.c8RandomSeedsDefault));
} else if (cmd === 'perf') {
  runPerfBenchmark();
} else if (cmd === 'lineups') {
  runLineups();
} else {
  console.error(`Unknown char-cli subcommand: ${cmd}`);
  process.exit(1);
}
