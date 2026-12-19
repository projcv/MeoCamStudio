/**
 * MULTI-LAYER ADAPTIVE OUTFIT BUILDER (Section 6.8 & Gates C1 outfit, C5, C8)
 * Derives `torsoShell` radially from `body.params.profile` (+shellOffsetH) so changing
 * `bodyType` ALWAYS changes the outfit silhouette (permanently eliminates Hypothesis H9!).
 * Builds distinct layers: torsoShell (512² DataTexture), collar, lower skirt/robe hem chain,
 * sash/belt, and 3D structural overlays (pauldrons, hood, yếm, lapels, tie, stethoscope, etc.).
 */

import * as THREE from 'three';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { buildAdaptiveProfileGeometry } from './buildBody';
import {
  createCharToonMaterial,
  createOutlineMesh,
  mergeAndDisposeGeometries,
  shadeHex,
  transformGeom,
} from './geometryUtils';
import { getOrCreateOutfitTexture } from './textures';

export interface BuiltOutfitResult {
  readonly group: THREE.Group;
  readonly hemChain: THREE.Group[];
  readonly textureCacheKey: string;
}

export function buildOutfit(resolved: ResolvedCharacterSpec): BuiltOutfitResult {
  const group = new THREE.Group();
  group.name = 'char_outfit_group';

  const outfit = resolved.outfit.params;
  const body = resolved.body.params;
  const { torsoH, legLen } = resolved.derived;
  const { main, secondary, accent, skin } = resolved.spec.palette;

  // 1. Fetch/generate 512×512 procedural DataTexture keyed strictly by slotCacheKeys.outfitTexture
  const tex = getOrCreateOutfitTexture({
    cacheKey: resolved.slotCacheKeys.outfitTexture,
    pattern: outfit.pattern,
    mainHex: main,
    secondaryHex: secondary,
    accentHex: accent,
    skinHex: skin,
  });

  // 2. Adaptive torsoShell derived from body profile + radial offset (never fixed size!)
  const lengthDrop =
    outfit.length === 'crop'
      ? -torsoH * 0.12
      : outfit.length === 'hip'
        ? 0.04
        : outfit.length === 'knee'
          ? legLen * 0.56
          : legLen * 0.88; // floor robe stops right above footwear top so shoes remain visible!

  const shellBottomY = -lengthDrop;
  const shellHeight = torsoH + lengthDrop;
  const radialOffset = Math.max(CHARACTER_TOKENS.clearance.outfitMinOffsetH, outfit.shellOffsetH);

  const shellGeom = buildAdaptiveProfileGeometry({
    profile: body.profile,
    height: shellHeight,
    depthRatio: body.depthRatio,
    radialOffset,
    bottomY: shellBottomY,
    topCap: true,
    bottomCap: outfit.lower !== 'robe_floor' && outfit.lower !== 'skirt',
    hemFlareBottom: outfit.hemFlare,
    hemStyle: outfit.hemStyle,
    heightSegments: 16,
    radialSegments: 20,
  });

  // White base color multiplied by 512² DataTexture preserves exact palette + pattern contrast
  const shellMat = createCharToonMaterial('#ffffff', {
    map: tex,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shellMesh = new THREE.Mesh(shellGeom, shellMat);
  shellMesh.name = `char_outfit_shell_${resolved.outfit.id}`;
  group.add(shellMesh);

  const outlineThick = Math.max(
    0.017,
    resolved.derived.headRadiusX * CHARACTER_TOKENS.outline.outerRatioOfHeadW * 0.85
  );
  group.add(createOutlineMesh(shellGeom, outlineThick, `char_outfit_outline_${resolved.outfit.id}`));

  // 3. Deterministic 4-segment animated hem skirts/flaps for knee/floor/split outfits (Section 9)
  const hemChain: THREE.Group[] = [];
  if (
    outfit.lower === 'skirt' ||
    outfit.lower === 'robe_floor' ||
    outfit.hemStyle === 'split_four' ||
    outfit.hemStyle === 'split_two' ||
    outfit.hemStyle === 'bell_robe'
  ) {
    const baseHipR =
      sampleBodyProfileRadius(body.profile, 0) +
      radialOffset +
      (outfit.lower === 'skirt' ? 0.012 : outfit.hemFlare * 0.55);
    // Lift ultra-dark navy/charcoal gently so 3-band toon shading never collapses into flat #000000
    const rawHemColor =
      outfit.lower === 'skirt'
        ? shadeHex(secondary, 1.24)
        : outfit.hemStyle === 'split_four'
          ? shadeHex(main, 0.90)
          : main;
    const hemMat = createCharToonMaterial(rawHemColor);
    const hemTrimMat =
      outfit.lower === 'skirt' ? createCharToonMaterial(shadeHex(rawHemColor, 1.28)) : null;
    const segCount = 4;
    const dropSpan = outfit.lower === 'robe_floor' ? legLen * 0.86 : legLen * 0.62;
    const segH = dropSpan / segCount;

    let parentNode: THREE.Object3D = group;
    for (let s = 0; s < segCount; s++) {
      const pivot = new THREE.Group();
      pivot.name = `char_hem_seg_${s}`;
      pivot.position.set(0, s === 0 ? 0.03 : -segH, 0);

      const rTop = baseHipR + s * (outfit.hemFlare * 0.32);
      const rBot = rTop + outfit.hemFlare * 0.36;
      const ringGeo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 18, 1, false);
      ringGeo.scale(1, 1, body.depthRatio);
      const ringMesh = new THREE.Mesh(ringGeo, hemMat);
      ringMesh.position.set(0, -segH * 0.5, 0);
      ringMesh.name = `char_hem_ring_${s}`;
      pivot.add(ringMesh);

      // Subtle lighter pleated hem trim at bottom skirt band so skirt reads crisply against dark studio backdrop
      if (s === segCount - 1 && hemTrimMat) {
        const trimGeo = new THREE.TorusGeometry(rBot * 0.99, 0.016, 6, 20);
        trimGeo.rotateX(Math.PI / 2);
        trimGeo.scale(1, 1, body.depthRatio);
        const trimMesh = new THREE.Mesh(trimGeo, hemTrimMat);
        trimMesh.position.set(0, -segH * 0.96, 0);
        trimMesh.name = 'char_hem_trim';
        pivot.add(trimMesh);
      }

      parentNode.add(pivot);
      hemChain.push(pivot);
      parentNode = pivot;
    }
  }

  // 4. Collars, Sashes, and 3D Structural Overlays (grouped by 3 color buckets -> <= 3 draw calls!)
  const mainExtraGeoms: THREE.BufferGeometry[] = [];
  const secExtraGeoms: THREE.BufferGeometry[] = [];
  const accExtraGeoms: THREE.BufferGeometry[] = [];

  const neckR = sampleBodyProfileRadius(body.profile, 0.96) + radialOffset + 0.015;
  const shoulderR = sampleBodyProfileRadius(body.profile, body.shoulderT) + radialOffset;
  const chestR = Math.max(shoulderR, sampleBodyProfileRadius(body.profile, 0.66) + radialOffset);
  const midFrontR = Math.max(chestR, sampleBodyProfileRadius(body.profile, 0.50) + radialOffset);
  const waistR = sampleBodyProfileRadius(body.profile, 0.45) + radialOffset + 0.018;
  const waistY = torsoH * 0.45;
  const shoulderY = torsoH * body.shoulderT;
  const pauldronScale = Math.max(0.76, Math.min(1.12, resolved.derived.limbScale));

  // --- Collar ---
  if (outfit.collar === 'mandarin') {
    accExtraGeoms.push(
      transformGeom(new THREE.CylinderGeometry(neckR * 1.05, neckR * 1.12, 0.13, 16), {
        pos: [0, torsoH - 0.03, 0],
        scale: [1, 1, body.depthRatio],
      })
    );
  } else if (outfit.collar === 'lapel') {
    for (const side of [-1, 1] as const) {
      secExtraGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.14, 0.24, 0.06), {
          pos: [side * 0.12, torsoH - 0.14, Math.max(neckR, chestR * 0.88) * body.depthRatio + 0.05],
          rot: [0.15, side * 0.28, -side * 0.34],
        })
      );
    }
  } else if (outfit.collar === 'hood') {
    // Bulky sculpted hood draped cleanly behind neckBase (no head clipping!)
    mainExtraGeoms.push(
      transformGeom(new THREE.TorusGeometry(neckR * 1.16, 0.095, 10, 18), {
        pos: [0, torsoH - 0.05, -0.07],
        rot: [Math.PI / 2 + 0.35, 0, 0],
      })
    );
    mainExtraGeoms.push(
      transformGeom(new THREE.SphereGeometry(0.21 * pauldronScale, 12, 10), {
        pos: [0, torsoH - 0.18, -chestR * body.depthRatio - 0.14],
        scale: [1.15, 0.82, 0.88],
      })
    );
  } else if (outfit.collar === 'square_yem') {
    // Traditional square Yếm diamond bib + neck string seated outside chest surface
    accExtraGeoms.push(
      transformGeom(new THREE.BoxGeometry(shoulderR * 1.02, torsoH * 0.46, 0.06), {
        pos: [0, torsoH * 0.68, chestR * body.depthRatio + 0.03],
      })
    );
  }

  // --- Sash / Belt ---
  if (outfit.hasSash && outfit.sashStyle !== 'none') {
    const sashH = outfit.sashStyle === 'mandarin_jade' ? 0.14 : outfit.sashStyle === 'armor_belt' ? 0.12 : 0.095;
    const beltTarget = outfit.sashStyle === 'cloth_tie' || outfit.sashStyle === 'mandarin_jade' ? accExtraGeoms : secExtraGeoms;
    beltTarget.push(
      transformGeom(new THREE.TorusGeometry(waistR, sashH * 0.52, 10, 22), {
        pos: [0, waistY, 0],
        rot: [Math.PI / 2, 0, 0],
        scale: [1, body.depthRatio, 1],
      })
    );
    if (outfit.sashStyle === 'mandarin_jade' || outfit.sashStyle === 'armor_belt') {
      accExtraGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.16, 0.14, 0.07), {
          pos: [0, waistY, waistR * body.depthRatio + 0.035],
        })
      );
    } else if (outfit.sashStyle === 'cloth_tie') {
      // Side knot + hanging cloth tails
      accExtraGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.09, Math.min(0.32, torsoH * 0.34), 0.05), {
          pos: [waistR * 0.72, waistY - Math.min(0.16, torsoH * 0.17), waistR * body.depthRatio * 0.78],
          rot: [0, 0, 0.18],
        })
      );
    }
  }

  // --- Structural 3D Overlays ---
  for (const overlay of outfit.overlays) {
    switch (overlay) {
      case 'shoulder_pauldrons': {
        for (const side of [-1, 1] as const) {
          secExtraGeoms.push(
            transformGeom(new THREE.SphereGeometry(0.175 * pauldronScale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), {
              pos: [side * (shoulderR + 0.085), shoulderY - 0.02, 0],
              rot: [0, 0, -side * 0.45],
              scale: [1.15, 0.82, 1.05],
            })
          );
        }
        break;
      }
      case 'chest_plate': {
        secExtraGeoms.push(
          transformGeom(new THREE.BoxGeometry(chestR * 1.18, torsoH * 0.40, 0.10), {
            pos: [0, torsoH * 0.68, chestR * body.depthRatio + 0.025],
          })
        );
        break;
      }
      case 'waist_tassets': {
        const tassetH = Math.min(0.28, torsoH * 0.28);
        for (const side of [-1, 0, 1] as const) {
          secExtraGeoms.push(
            transformGeom(new THREE.BoxGeometry(0.20, tassetH, 0.07), {
              pos: [side * Math.min(0.24, waistR * 0.62), waistY - tassetH * 0.85, waistR * body.depthRatio + 0.035],
              rot: [-0.14, side * 0.28, 0],
            })
          );
        }
        break;
      }
      case 'court_rank_badge': {
        accExtraGeoms.push(
          transformGeom(new THREE.BoxGeometry(0.25, 0.25, 0.05), {
            pos: [0, torsoH * 0.65, chestR * body.depthRatio + 0.045],
          })
        );
        break;
      }
      case 'neck_tie': {
        const tieLen = Math.min(0.38, torsoH * 0.38);
        accExtraGeoms.push(
          transformGeom(new THREE.ConeGeometry(0.065, tieLen, 4), {
            pos: [0, torsoH * 0.68, midFrontR * body.depthRatio + 0.045],
            rot: [Math.PI, Math.PI / 4, 0],
          })
        );
        break;
      }
      case 'stethoscope': {
        const stethZ = midFrontR * body.depthRatio + 0.065;
        const stethCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.14, torsoH - 0.04, 0.05),
          new THREE.Vector3(-0.18, torsoH * 0.72, chestR * body.depthRatio + 0.06),
          new THREE.Vector3(0, torsoH * 0.52, stethZ),
          new THREE.Vector3(0.18, torsoH * 0.72, chestR * body.depthRatio + 0.06),
          new THREE.Vector3(0.14, torsoH - 0.04, 0.05),
        ]);
        secExtraGeoms.push(new THREE.TubeGeometry(stethCurve, 16, 0.022, 6, false));
        accExtraGeoms.push(
          transformGeom(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12), {
            pos: [0, torsoH * 0.50, stethZ + 0.015],
            rot: [Math.PI / 2, 0, 0],
          })
        );
        break;
      }
      case 'red_pioneer_scarf': {
        // Explicit Vietnamese red pioneer scarf (Khăn quàng đỏ) — always crimson red
        const scarfMesh = new THREE.Mesh(
          transformGeom(new THREE.ConeGeometry(0.18, Math.min(0.28, torsoH * 0.30), 4), {
            pos: [0, torsoH * 0.78, chestR * body.depthRatio + 0.045],
            rot: [Math.PI, Math.PI / 4, 0],
            scale: [1.05, 1, 0.32],
          }),
          createCharToonMaterial('#dc2626')
        );
        scarfMesh.name = 'char_outfit_pioneer_scarf';
        group.add(scarfMesh);
        break;
      }
      case 'apron_bib': {
        accExtraGeoms.push(
          transformGeom(new THREE.BoxGeometry(waistR * 1.12, torsoH * 0.60, 0.06), {
            pos: [0, torsoH * 0.42, Math.max(waistR, midFrontR) * body.depthRatio + 0.035],
          })
        );
        break;
      }
      case 'kangaroo_pocket': {
        secExtraGeoms.push(
          transformGeom(new THREE.BoxGeometry(waistR * 1.10, Math.min(0.22, torsoH * 0.24), 0.07), {
            pos: [0, torsoH * 0.28, Math.max(waistR, midFrontR) * body.depthRatio + 0.035],
          })
        );
        break;
      }
      case 'ragged_hem_strips': {
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const r = sampleBodyProfileRadius(body.profile, 0) + radialOffset + 0.03;
          secExtraGeoms.push(
            transformGeom(new THREE.BoxGeometry(0.11, 0.18 + (i % 2) * 0.07, 0.04), {
              pos: [Math.cos(ang) * r, shellBottomY - 0.05, Math.sin(ang) * r * body.depthRatio],
              rot: [0, -ang + Math.PI / 2, 0.08 * (i % 2 === 0 ? 1 : -1)],
            })
          );
        }
        break;
      }
      case 'four_flaps': {
        const r = sampleBodyProfileRadius(body.profile, 0.1) + radialOffset + 0.06;
        for (const side of [-1, 1] as const) {
          mainExtraGeoms.push(
            transformGeom(new THREE.BoxGeometry(0.18, legLen * 0.68, 0.05), {
              pos: [side * r * 0.72, -legLen * 0.30, r * body.depthRatio * 0.68],
              rot: [-0.08, side * 0.25, -side * 0.10],
            })
          );
        }
        break;
      }
      case 'aodai_side_panels': {
        const r = sampleBodyProfileRadius(body.profile, 0.05) + radialOffset + 0.06;
        for (const zDir of [-1, 1] as const) {
          mainExtraGeoms.push(
            transformGeom(new THREE.BoxGeometry(r * 1.45, legLen * 0.80, 0.045), {
              pos: [0, -legLen * 0.40, zDir * (r * body.depthRatio + 0.02)],
              rot: [zDir * -0.06, 0, 0],
            })
          );
        }
        break;
      }
      case 'vest_lapel_trim': {
        for (const side of [-1, 1] as const) {
          accExtraGeoms.push(
            transformGeom(new THREE.BoxGeometry(0.05, torsoH * 0.70, 0.05), {
              pos: [side * 0.14, torsoH * 0.56, midFrontR * body.depthRatio + 0.04],
            })
          );
        }
        break;
      }
      default:
        break;
    }
  }

  if (mainExtraGeoms.length > 0) {
    const m = new THREE.Mesh(mergeAndDisposeGeometries(mainExtraGeoms), createCharToonMaterial(main));
    m.name = 'char_outfit_extras_main';
    group.add(m);
  }
  if (secExtraGeoms.length > 0) {
    const m = new THREE.Mesh(mergeAndDisposeGeometries(secExtraGeoms), createCharToonMaterial(secondary));
    m.name = 'char_outfit_extras_sec';
    group.add(m);
  }
  if (accExtraGeoms.length > 0) {
    const m = new THREE.Mesh(mergeAndDisposeGeometries(accExtraGeoms), createCharToonMaterial(accent));
    m.name = 'char_outfit_extras_acc';
    group.add(m);
  }

  return {
    group,
    hemChain,
    textureCacheKey: resolved.slotCacheKeys.outfitTexture,
  };
}
