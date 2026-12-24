import { describe, expect, it } from 'vitest';
import { RIG_STYLE_IDS, resolveRigStyle } from '../../studio-core/src/registry/enums';

describe('P7-5 Rig Style Registry & Migration', () => {
  it('includes puppet_2d5 as canonical rig style', () => {
    expect(RIG_STYLE_IDS).toContain('puppet_2d5');
    expect(RIG_STYLE_IDS).toContain('capsule_noodle');
  });

  it('maps capsule_noodle explicitly to puppet_2d5 with warning', () => {
    const res = resolveRigStyle('capsule_noodle');
    expect(res.style).toBe('puppet_2d5');
    expect(res.warning).toBeTruthy();

    const ok = resolveRigStyle('puppet_2d5');
    expect(ok.style).toBe('puppet_2d5');
    expect(ok.warning).toBeUndefined();
  });
});
