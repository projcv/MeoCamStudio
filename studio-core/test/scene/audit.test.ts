/**
 * B0 — RED TEST: Proves legacy SceneBuilder reproduces bugs L1, L2, L3.
 * Per Law 1, this test MUST be run BEFORE any fix to document the failing baseline.
 */

import { describe, expect, it } from 'vitest';
import { runLegacySceneAudit } from '../../../scripts/scene-audit';

describe('B0 — Legacy Scene Audit (Red baseline proving L1, L2, L3)', () => {
  const audit = runLegacySceneAudit({ writeOutputs: false, fullRes: false });

  it('reproduces L1: flat wall occupies > 30% of frame or clearance < 0.35m on legacy scenes/orbit', () => {
    expect(audit.reproducesL1).toBe(true);
  });

  it('reproduces L2: clear/void color leaks > 0.5% during orbit or framing', () => {
    expect(audit.reproducesL2).toBe(true);
  });

  it('reproduces L3: legacy interior rooms have fake unbacked window openings (window_door_void_pct > 0) or flat box shell', () => {
    expect(audit.reproducesL3).toBe(true);
  });

  it('RED gate check (expected to FAIL on legacy SceneBuilder before B2-B7 fixes)', () => {
    const legacyViolations = audit.rows.filter((r) => r.l1Fail || r.l2Fail || r.l3Fail);
    // Documenting that legacy builder has non-zero violations (will be replaced by v3 green suite in B8)
    expect(legacyViolations.length).toBeGreaterThan(0);
  });
});
