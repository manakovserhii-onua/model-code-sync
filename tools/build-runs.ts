/**
 * Збирання пакетів прогонів: для кожного випадку – текст для чату в двох варіантах (базовий підхід і конвеєр).
 * Використання: node tools/build-runs.ts [корінь]  → runs/<ВИПАДОК>_baseline.txt, runs/<ВИПАДОК>_pipeline.txt, runs/index.csv
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { makeWork, listFiles, isModelFile, isCodeFile } from './workspace.ts';
import { diffFacts } from './diff-facts.ts';
import { extractCodeFacts } from './extract-code-facts.ts';
import { extractModelFacts } from './extract-model-facts.ts';
import { renderCandidates, implicatedFiles } from './context.ts';
import { isMain } from './facts.ts';

export interface CaseMeta { id: string; changed: 'code' | 'model'; update: 'code' | 'model'; level: string; type: string; title: string }

const WORDS = {
  code: { nom: 'код', acc: 'код', cap: 'Моделі', upd: 'моделі', dat: 'коду' },
  model: { nom: 'моделі', acc: 'моделі', cap: 'Код', upd: 'код', dat: 'моделям' },
};

function fileBlocks(dir: string, files: string[]): string {
  return files.map((f) => `=== FILE: ${f} ===\n${readFileSync(join(dir, f), 'utf8').replace(/\n$/, '')}\n=== END ===`).join('\n\n');
}

export function buildPrompts(root: string, c: CaseMeta): { baseline: string; pipeline: string; work: string } {
  const work = makeWork(root, [join(root, 'cases', c.id, 'change.patch')]);
  const files = listFiles(work);
  const models = files.filter(isModelFile).sort();
  const code = files.filter(isCodeFile).sort();
  const rules = readFileSync(join(root, 'prompts', 'rules.md'), 'utf8').trim();
  const w = WORDS[c.changed];
  const fill = (tpl: string, filesText: string, candidates = '') => tpl
    .replaceAll('{{CHANGED}}', w.acc).replaceAll('{{UPDATE_CAP}}', w.cap).replaceAll('{{UPDATE}}', w.upd)
    .replaceAll('{{CHANGED_DAT}}', w.dat).replace('{{RULES}}', rules).replace('{{CANDIDATES}}', candidates).replace('{{FILES}}', filesText);
  const baseline = fill(readFileSync(join(root, 'prompts', 'baseline.md'), 'utf8'), fileBlocks(work, [...models, ...code]));
  const d = diffFacts(extractCodeFacts(work), extractModelFacts(work));
  const pipeline = fill(readFileSync(join(root, 'prompts', 'pipeline.md'), 'utf8'),
    fileBlocks(work, [...models, ...implicatedFiles(work, d)]), renderCandidates(d));
  return { baseline, pipeline, work };
}

export function loadCases(root: string): CaseMeta[] {
  return readdirSync(join(root, 'cases')).filter((id) => existsSync(join(root, 'cases', id, 'case.json'))).sort().map((id) => JSON.parse(readFileSync(join(root, 'cases', id, 'case.json'), 'utf8')) as CaseMeta);
}

if (isMain(import.meta.url)) {
  const root = process.argv[2] ?? '.';
  mkdirSync(join(root, 'runs'), { recursive: true });
  const rows = ['case;changed;level;approach;chars;approx_tokens'];
  for (const c of loadCases(root)) {
    const p = buildPrompts(root, c);
    for (const [approach, text] of [['baseline', p.baseline], ['pipeline', p.pipeline]] as const) {
      writeFileSync(join(root, 'runs', `${c.id}_${approach}.txt`), text + '\n');
      rows.push([c.id, c.changed, c.level, approach, text.length, Math.round(text.length / 3.2)].join(';'));
    }
    rmSync(p.work, { recursive: true, force: true });
    process.stderr.write(`${c.id} `);
  }
  writeFileSync(join(root, 'runs', 'index.csv'), rows.join('\n') + '\n');
  process.stderr.write('\n');
}
