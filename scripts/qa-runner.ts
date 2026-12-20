import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import storytellingManifestJson from '../studio-core/src/packs/storytelling/manifest.json';
import { PackManifestSchema } from '../studio-core/src/schemas';
import { parseAndValidateScript } from '../pipeline/scriptParser';
import { generateDeterministicTimings } from '../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../pipeline/planner';
import { validateShotPlanPreRender, type PreRenderQaReport } from '../pipeline/qaPreRender';
import { getQaConfig } from '../qa.config';

const ROOT = process.cwd();
const EPISODES_DIR = path.join(ROOT, 'episodes');
const OUT_REPORT = path.join(ROOT, 'product', 'qa-report.json');

function main() {
  console.log('=== Méo Cam Studio QA Runner ===');
  const manifest = PackManifestSchema.parse(storytellingManifestJson);
  const episodeReports: Array<{ slug: string; report: PreRenderQaReport }> = [];

  if (fs.existsSync(EPISODES_DIR)) {
    for (const entry of fs.readdirSync(EPISODES_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const scriptPath = path.join(EPISODES_DIR, entry.name, 'script.md');
      if (!fs.existsSync(scriptPath)) continue;
      const md = fs.readFileSync(scriptPath, 'utf-8');
      const parsed = parseAndValidateScript(md, manifest);
      if (!parsed.script) {
        console.log(`[SKIP] ${entry.name}: failed schema parse`);
        continue;
      }
      const timings = generateDeterministicTimings(parsed.script);
      const plan = buildFullShotPlan(parsed.script, timings, manifest);
      const report = validateShotPlanPreRender(plan, '9:16');
      episodeReports.push({ slug: entry.name, report });
      console.log(
        `[${report.status}] ${entry.name} | shots=${report.totalShots} avg=${report.avgShotSec}s max=${report.maxShotSec}s static=${Math.round(report.staticCameraRatio * 100)}% violations=${report.violations.length}`
      );
    }
  }

  fs.mkdirSync(path.dirname(OUT_REPORT), { recursive: true });
  fs.writeFileSync(
    OUT_REPORT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        configPreset: '9:16',
        config: getQaConfig('9:16'),
        episodes: episodeReports,
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(`Saved QA report: ${OUT_REPORT}`);

  console.log('Running Vitest suite...');
  execSync('npx vitest run studio-core/test/qa-contracts.test.ts', { stdio: 'inherit' });
  console.log('QA Runner completed.');
}

main();
