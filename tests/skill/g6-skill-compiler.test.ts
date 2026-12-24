import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ALL_SCENE_SPECS_V3 } from '../../studio-core/src/scene/specs/index';
import { listRegisteredInteractions } from '../../studio-core/src/world/interactionRegistry';

const SKILL_DIR = path.resolve('.agents/skills/meocam-studio');

describe('GĐ6 — Modular skill generator & freshness contracts', () => {
  it('keeps SKILL.md YAML frontmatter valid for Antigravity loader', () => {
    const content = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
    expect(content.startsWith('---')).toBe(true);
    expect(content).toMatch(/^name:\s+.+/m);
    expect(content).toMatch(/^description:\s+.+/m);
  });

  it('contains all generated layered skill files synced with single-source registries', () => {
    const required = [
      'grammar.md',
      'directing.md',
      'diagrams.md',
      'interactions.md',
      path.join('scenes', 'README.md'),
    ];
    for (const rel of required) {
      expect(fs.existsSync(path.join(SKILL_DIR, rel)), `Missing ${rel}`).toBe(true);
    }

    const interactionsMd = fs.readFileSync(path.join(SKILL_DIR, 'interactions.md'), 'utf8');
    expect(interactionsMd).not.toContain('`undefined`');
    for (const def of listRegisteredInteractions().slice(0, 15)) {
      expect(interactionsMd).toContain(`\`${def.verb}\``);
    }

    const scenesMd = fs.readFileSync(path.join(SKILL_DIR, 'scenes', 'README.md'), 'utf8');
    expect(scenesMd).not.toContain('`undefined`');
    for (const spec of ALL_SCENE_SPECS_V3.slice(0, 15)) {
      expect(scenesMd).toContain(`\`${spec.id}\``);
    }
  });
});
