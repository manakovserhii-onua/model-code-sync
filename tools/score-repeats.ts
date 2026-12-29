/**
 * Стійкість результату: запуск 1 (responses/) і повторні запуски 2 та 3 (repeats/r2, repeats/r3) на 4 випадках.
 * Правила оцінювання ті самі, що в tools/score.ts; повтори до головного підсумку не входять.
 * Використання: node tools/score-repeats.ts [корінь] [--only Модель]  → results/repeats.csv
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODELS } from './build-runner.ts';
import { repeatCases } from './build-repeats.ts';
import { isMain } from './facts.ts';
import { loadCases } from './build-runs.ts';
import { scoreOne, type RunResult } from './score.ts';

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
  const root = args.find((a, i) => !a.startsWith('--') && (onlyIdx < 0 || i !== onlyIdx + 1)) ?? '.';
  const cases = new Map(loadCases(root).map((c) => [c.id, c]));
  const rows: (RunResult & { run: number })[] = [];
  for (const model of Object.keys(MODELS).filter((m) => !only || m === only))
    for (const id of repeatCases(root)) for (const approach of ['baseline', 'pipeline']) for (const run of [1, 2, 3]) {
      const file = join(root, ...(run === 1 ? [] : ['repeats', `r${run}`]), 'responses', model, `${id}_${approach}.txt`);
      if (!existsSync(file)) continue;
      const r = scoreOne(root, cases.get(id) as Parameters<typeof scoreOne>[1], readFileSync(file, 'utf8'), model, approach);
      rows.push({ run, ...r });
      console.log([model, id, approach, `запуск ${run}`, `${r.resolved}/${r.expected} +${r.introduced}`, `валідний: ${r.valid}`, `маршрути: ${r.routesOk} ${r.brokenCalls}`, `SQL: ${r.sqlOk} ${r.brokenSql}`, `працездатний: ${r.working}`, r.residual].join(' | '));
    }
  if (!rows.length) throw new Error('немає відповідей');
  mkdirSync(join(root, 'results'), { recursive: true });
  writeFileSync(join(root, 'results', 'repeats.csv'), '\uFEFF' + [Object.keys(rows[0]).join(';'), ...rows.map((r) => Object.values(r).join(';'))].join('\n') + '\n');
}
