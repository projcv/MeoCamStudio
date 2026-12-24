import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import { CANONICAL_SCENE_IDS } from '../../studio-core/src/tokens/scene.tokens';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../../studio-core/src/scene/specs';
import { validateSceneSpecV3 } from '../../studio-core/src/scene/SceneSpec';
import { buildSceneV3 } from '../../studio-core/src/scene/buildScene';
import { evaluateSceneGates } from '../../studio-core/src/scene/qa/sceneGates';

describe('B8 — Scene V3 Closed-Shell & World Exterior Gate Suite (B-G1…B-G9)', () => {
  it(`validates all ${CANONICAL_SCENE_IDS.length} SceneSpecV3 definitions within ±10% real dimensions and rejects unknown scene IDs (Rule 5)`, () => {
    for (const spec of ALL_SCENE_SPECS_V3) {
      const res = validateSceneSpecV3(spec);
      expect(res.valid, `${spec.id}: ${res.errors.join('; ')}`).toBe(true);
    }
    expect(() => getSceneSpecV3('nonexistent_scene_id')).toThrow();
    expect(getSceneSpecV3('village_yard_dusk').id).toBe('village_yard');
    expect(getSceneSpecV3('market_dawn').id).toBe('market_edge');
    expect(getSceneSpecV3('old_bedroom').id).toBe('bedroom_old');
  });

  it('switches day/dusk/night live WITHOUT rebuilding shell/dressing geometry (B6)', () => {
    const built = buildSceneV3('old_study', { seed: 245, timeOfDay: 'day', enableShadows: false });
    const shellUuid = built.shell.group.uuid;
    const dressUuid = built.dressing.group.uuid;
    const dayState = built.getLightingState();
    const duskState = built.setTimeOfDay('dusk');
    const nightState = built.setTimeOfDay('night');

    expect(built.shell.group.uuid).toBe(shellUuid);
    expect(built.dressing.group.uuid).toBe(dressUuid);
    expect(dayState.clearColorHex).not.toBe(nightState.clearColorHex);
    expect(duskState.clearColorHex).not.toBe(nightState.clearColorHex);
    expect(nightState.directionalCount).toBeLessThanOrEqual(1);
    built.dispose();
  });

  it(`passes all 9 Scene QA Gates (B-G1…B-G9) across all ${CANONICAL_SCENE_IDS.length} canonical scenes and writes scene-report.md`, () => {
    const rows: string[] = [
      '# B8 — Scene V3 Automated QA Report (B-G1…B-G9)',
      '',
      '| Scene | Time | B-G1 void% | B-G2 maxPlane% | B-G3 clearance | B-G4 depthLayers | B-G5 dims | B-G6 texel/lap | B-G7 openVoid | B-G8 dress | B-G9 hash | Status |',
      '|---|---|---:|---:|---:|---:|---|---|---:|---|---|---|',
    ];

    for (const sid of CANONICAL_SCENE_IDS) {
      const built = buildSceneV3(sid, { seed: 245, timeOfDay: 'day', enableShadows: false });
      for (const time of ['day', 'dusk', 'night'] as const) {
        built.setTimeOfDay(time);
        const summary = evaluateSceneGates(sid, {
          timeOfDay: time,
          seed: 245,
          dressSeeds: time === 'day' ? 50 : 10,
          width: 240,
          height: 135,
          built,
        });

        const failedGates = summary.gates.filter((g) => !g.passed);
        expect(
          failedGates,
          `${sid}/${time} failed gates: ${failedGates.map((f) => `${f.id}(${f.value}: ${f.detail})`).join(', ')}`
        ).toHaveLength(0);

        rows.push(
          `| ${sid} | ${time} | ${summary.metrics.worstVoidPct}% | ${summary.metrics.worstMaxPlanePct}% | ${summary.metrics.worstClearanceM}m | ${summary.metrics.minDepthLayers} | PASS | ${summary.metrics.maxTextureCycleM}m / ${summary.metrics.laplacianVariance} | ${summary.metrics.worstWindowVoidPct}% | ${summary.metrics.dressViolations} viol | \`${summary.metrics.layoutHash}\` | PASS |`
        );
      }
      built.dispose();
    }

    if (process.env.WRITE_AUDIT_DOCS === '1') {
      fs.mkdirSync(path.resolve('docs/scene-camera'), { recursive: true });
      fs.writeFileSync(path.resolve('docs/scene-camera/scene-report.md'), rows.join('\n') + '\n', 'utf8');
    }
  }, 60_000);
});
