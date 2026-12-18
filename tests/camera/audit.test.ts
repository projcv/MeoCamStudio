import { describe, it, expect } from 'vitest';
import { runLegacyCameraAudit } from '../../scripts/camera-audit';

describe('K0 — Legacy Camera Audit (Red Baseline Reproduction)', () => {
  it('reproduces L5 (hardcoded legacy camera slots miss subject / violate eye-line) across 6 scenes', () => {
    const res = runLegacyCameraAudit({ writeArtifacts: false });
    expect(res.rows.length).toBeGreaterThanOrEqual(96);
    expect(res.l5Count).toBeGreaterThan(20);
  });
});
