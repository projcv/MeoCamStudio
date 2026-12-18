import { describe, it, expect } from 'vitest';
import { runLegacySceneAudit } from '../../scripts/scene-audit';

describe('B0 — Legacy Scene Audit (Red Baseline Reproduction)', () => {
  it('reproduces L1 (wall blocking / tight clearance), L2 (void leak), and L3 (flat closed box < 3 depth layers) on legacy SceneBuilder', () => {
    const res = runLegacySceneAudit({ writeArtifacts: false, tileWidth: 160, tileHeight: 90 });
    expect(res.rows.length).toBe(72); // 6 scenes × 3 times × 4 slots
    expect(res.l1Count).toBeGreaterThan(0);
    expect(res.l2Count + res.orbitVoidHits).toBeGreaterThan(0);
    expect(res.l3Count).toBeGreaterThan(0);
  });
});
