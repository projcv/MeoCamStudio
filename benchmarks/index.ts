import * as fs from 'node:fs';
import * as path from 'node:path';

export interface BenchmarkEntry {
  readonly slug: string;
  readonly category: string;
  readonly split: 'standard' | 'hidden';
  readonly scriptPath: string;
  readonly formats: readonly ('full_9x16' | 'full_16x9')[];
  readonly targetDiagnoses: readonly string[];
}

export const BENCHMARK_CATALOG: readonly BenchmarkEntry[] = [
  {
    slug: 'bench-01-eatery-roles',
    category: 'eatery_roles',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-01-eatery-roles/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R3', 'R4', 'R5', 'R6', 'R7', 'R18', 'R24', 'R25'],
  },
  {
    slug: 'bench-02-classroom',
    category: 'classroom',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-02-classroom/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R3', 'R4', 'R5', 'R6', 'R18', 'R25'],
  },
  {
    slug: 'bench-03-living-sit-lie',
    category: 'living_sit_lie',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-03-living-sit-lie/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R4', 'R7', 'R19', 'R20'],
  },
  {
    slug: 'bench-04-street-walk-vehicle',
    category: 'street_walk_vehicle',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-04-street-walk-vehicle/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R4', 'R27', 'R28'],
  },
  {
    slug: 'bench-05-monologue',
    category: 'monologue',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-05-monologue/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R8', 'R9', 'R10', 'R22', 'R23'],
  },
  {
    slug: 'bench-06-group-4',
    category: 'group_3_4',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-06-group-4/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R3', 'R4', 'R18', 'R24'],
  },
  {
    slug: 'bench-07-explainer-charts',
    category: 'explainer_charts',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-07-explainer-charts/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R13', 'R14'],
  },
  {
    slug: 'bench-08-fast-action',
    category: 'fast_action',
    split: 'standard',
    scriptPath: 'benchmarks/standard/bench-08-fast-action/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R8', 'R21', 'R27', 'R28'],
  },
  {
    slug: 'hidden-01-hospital-bedside',
    category: 'hospital_bedside',
    split: 'hidden',
    scriptPath: 'benchmarks/hidden/hidden-01-hospital-bedside/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R3', 'R4', 'R18', 'R19'],
  },
  {
    slug: 'hidden-02-cafe-trio-debate',
    category: 'cafe_trio_debate',
    split: 'hidden',
    scriptPath: 'benchmarks/hidden/hidden-02-cafe-trio-debate/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R3', 'R5', 'R6', 'R7', 'R18'],
  },
  {
    slug: 'hidden-03-office-explainer-rush',
    category: 'office_explainer_rush',
    split: 'hidden',
    scriptPath: 'benchmarks/hidden/hidden-03-office-explainer-rush/script.md',
    formats: ['full_9x16', 'full_16x9'],
    targetDiagnoses: ['R5', 'R8', 'R13', 'R14', 'R18'],
  },
];

export function getStandardBenchmarks(): readonly BenchmarkEntry[] {
  return BENCHMARK_CATALOG.filter((b) => b.split === 'standard');
}

export function getHiddenBenchmarks(): readonly BenchmarkEntry[] {
  return BENCHMARK_CATALOG.filter((b) => b.split === 'hidden');
}

export function loadBenchmarkMarkdown(entry: BenchmarkEntry, rootDir = process.cwd()): string {
  return fs.readFileSync(path.resolve(rootDir, entry.scriptPath), 'utf8');
}
