/**
 * B1 — Canonical Scene Spec Registry & Strict Validator (Zero silent fallback)
 */

import { SceneSpecV3Schema, type SceneSpecV3 } from '../SceneSpec';
import {
  CANONICAL_SCENE_IDS,
  SCENE_TOKENS,
  resolveCanonicalSceneId,
  type CanonicalSceneId,
} from '../scene.tokens';
import { OLD_STUDY_SPEC } from './old_study';
import { CORRIDOR_NIGHT_SPEC } from './corridor_night';
import { ALLEY_FOG_SPEC } from './alley_fog';
import { VILLAGE_YARD_DUSK_SPEC } from './village_yard_dusk';
import { MARKET_DAWN_SPEC } from './market_dawn';
import { OLD_BEDROOM_SPEC } from './old_bedroom';

export const SCENE_SPECS_V3: readonly SceneSpecV3[] = [
  OLD_STUDY_SPEC,
  CORRIDOR_NIGHT_SPEC,
  ALLEY_FOG_SPEC,
  VILLAGE_YARD_DUSK_SPEC,
  MARKET_DAWN_SPEC,
  OLD_BEDROOM_SPEC,
];

const SPEC_MAP = new Map<CanonicalSceneId, SceneSpecV3>(
  SCENE_SPECS_V3.map((spec) => [spec.id, spec])
);

/**
 * Strict lookup by canonical or legacy alias scene ID. Throws on unknown ID (Law 5).
 */
export function getSceneSpecV3(id: string): SceneSpecV3 {
  const canonical = resolveCanonicalSceneId(id);
  const spec = SPEC_MAP.get(canonical);
  if (!spec) {
    throw new Error(`[SceneSpecsV3] Missing scene spec for "${canonical}".`);
  }
  return spec;
}

export interface SceneSpecValidationResult {
  readonly sceneId: CanonicalSceneId;
  readonly zodValid: boolean;
  readonly dimsWithin10Pct: boolean;
  readonly refsValid: boolean;
  readonly errors: readonly string[];
}

export function validateAllSceneSpecs(): {
  pass: boolean;
  results: readonly SceneSpecValidationResult[];
} {
  const results: SceneSpecValidationResult[] = [];
  const tol = SCENE_TOKENS.gates.dimToleranceFrac;

  for (const id of CANONICAL_SCENE_IDS) {
    const errors: string[] = [];
    const spec = getSceneSpecV3(id);
    const parsed = SceneSpecV3Schema.safeParse(spec);
    const zodValid = parsed.success;
    if (!parsed.success) {
      errors.push(`Zod: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
    }

    // Check target real dims within ±10% (B-G5)
    const target = SCENE_TOKENS.targetSceneDims[id];
    const checkDim = (name: string, actual: number, expected: number) => {
      const rel = Math.abs(actual - expected) / expected;
      if (rel > tol + 1e-6) {
        errors.push(`Dim ${name}=${actual}m deviates ${(rel * 100).toFixed(1)}% from target ${expected}m (>10%)`);
      }
    };
    checkDim('w', spec.dimsReal.w, target.w);
    checkDim('h', spec.dimsReal.h, target.h);
    checkDim('peakH', spec.dimsReal.peakH, target.peakH);
    checkDim('d', spec.dimsReal.d, target.d);
    const dimsWithin10Pct = errors.filter((e) => e.startsWith('Dim ')).length === 0;

    // Referential integrity: wallId on openings, openingId on lights, parentPropId on props, unique IDs
    const wallIds = new Set(spec.shell.walls.map((w) => w.id));
    const openingIds = new Set(spec.shell.openings.map((o) => o.id));
    const propIds = new Set(spec.props.map((p) => p.id));
    const markIds = new Set(spec.stageMarks.map((m) => m.id));

    if (wallIds.size !== spec.shell.walls.length) errors.push('Duplicate wall IDs');
    if (openingIds.size !== spec.shell.openings.length) errors.push('Duplicate opening IDs');
    if (propIds.size !== spec.props.length) errors.push('Duplicate prop IDs');
    if (markIds.size !== spec.stageMarks.length) errors.push('Duplicate stageMark IDs');

    for (const op of spec.shell.openings) {
      if (!wallIds.has(op.wallId)) errors.push(`Opening "${op.id}" references missing wall "${op.wallId}"`);
    }
    for (const l of spec.lights) {
      if (l.openingId && !openingIds.has(l.openingId)) {
        errors.push(`Light "${l.id}" references missing opening "${l.openingId}"`);
      }
    }
    for (const p of spec.props) {
      if (p.parentPropId && !propIds.has(p.parentPropId)) {
        errors.push(`Prop "${p.id}" references missing parentPropId "${p.parentPropId}"`);
      }
    }
    const mustHaveCount = spec.props.filter((p) => p.mustHave).length;
    if (mustHaveCount < SCENE_TOKENS.dressing.minMustHaveCount) {
      errors.push(`mustHave count ${mustHaveCount} < ${SCENE_TOKENS.dressing.minMustHaveCount}`);
    }
    const fgCount = spec.props.filter((p) => p.fgOccluder).length;
    if (fgCount < SCENE_TOKENS.dressing.fgOccluderCount) {
      errors.push(`fgOccluder count ${fgCount} < ${SCENE_TOKENS.dressing.fgOccluderCount}`);
    }

    const refsValid = errors.filter((e) => !e.startsWith('Zod:') && !e.startsWith('Dim ')).length === 0;
    results.push({ sceneId: id, zodValid, dimsWithin10Pct, refsValid, errors });
  }

  return {
    pass: results.every((r) => r.errors.length === 0),
    results,
  };
}
