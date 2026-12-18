/**
 * K0 — RED TEST: Proves legacy hardcoded camera_slots reproduce L1 (occlusion/clearance) and L5 (subject unframed across marks).
 */

import { describe, expect, it } from 'vitest';
import { runLegacyCameraAudit } from '../../../scripts/camera-audit';

describe('K0 — Legacy Camera Audit (Red baseline proving L1, L5)', () => {
  const audit = runLegacyCameraAudit({ writeOutputs: false });

  it('reproduces L1: legacy camera slots clip/occlude face or violate clearance on non-center marks', () => {
    expect(audit.reproducesL1).toBe(true);
  });

  it('reproduces L5: hardcoded camera slots fail to track subject across stage marks (center/desk_front/partner/window_side/door_way)', () => {
    expect(audit.reproducesL5).toBe(true);
  });

  it('RED baseline count proves hardcoded slots fail on multiple mark combinations', () => {
    const l5Fails = audit.rows.filter((r) => r.l5Fail).length;
    expect(l5Fails).toBeGreaterThan(10);
  });
});
