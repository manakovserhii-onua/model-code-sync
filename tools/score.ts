/**
 * Оцінювання відповідей LLM.
 * Відповіді: responses/<Модель>/<ВИПАДОК>_<baseline|pipeline>.txt (повний текст відповіді чату).
 * Для кожної: v1.0 + зміна випадку → застосування файлів відповіді (лише артефакту, який треба оновити) →
 *   розбіжності «код – модель», порівняння з еталоном (case.json/expected), перевірка валідності.
 * Використання: node tools/score.ts [корінь] [--only Модель]  → results/runs.csv, results/summary.csv, results/summary.md
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeWork, isModelFile } from './workspace.ts';
import { diffFacts, type Discrepancy } from './diff-facts.ts';
import { extractCodeFacts } from './extract-code-facts.ts';
import { extractModelFacts } from './extract-model-facts.ts';
import { loadCases, type CaseMeta } from './build-runs.ts';
import { isMain } from './facts.ts';

export interface Parsed { files: { path: string; content: string }[]; deletes: string[]; ok: boolean }

/** Розбір блоків «=== FILE: шлях === … === END ===» і «=== DELETE: шлях ===»; обгортки ``` усередині блоку відкидаються. */
export function parseResponse(text: string): Parsed {
  const t = text.replace(/\r\n/g, '\n');
  const files: Parsed['files'] = [];
  const re = /^[ \t>*`]*=== FILE: *`?([^\s`]+?)`? *===[ \t`*]*\n([\s\S]*?)\n[ \t>*`]*=== END ===/gm;
  for (const m of t.matchAll(re)) {
    let body = m[2].split('\n');
    while (body.length && /^\s*```/.test(body[0])) body = body.slice(1);
    while (body.length && /^\s*```\s*$/.test(body[body.length - 1])) body = body.slice(0, -1);
    files.push({ path: m[1].replace(/^\.?\//, ''), content: body.join('\n') + '\n' });
  }
  const deletes = [...t.matchAll(/^[ \t>*`]*=== DELETE: *`?([^\s`]+?)`? *===/gm)].map((m) => m[1].replace(/^\.?\//, ''));
  const ok = /##\s*ЗМІНИ/.test(t) || files.length > 0 || deletes.length > 0;
  return { files, deletes, ok };
}

const keyOf = (d: Discrepancy) => `${d.category}|${d.key}`;

function run(cmd: string, args: string[], cwd: string, env: Record<string, string> = {}): boolean {
  const r = spawnSync(cmd, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 180_000 });
  if (r.status !== 0 && process.env.SCORE_DEBUG) process.stderr.write(`${cmd} ${args.join(' ')}: ${r.status} ${r.error ?? ''}\n${(r.stdout + r.stderr).slice(-1500)}\n`);
  return r.status === 0;
}

export interface RunResult {
  model: string; case: string; approach: string; changed: string; level: string;
  parsed: boolean; filesWritten: number; ignoredWrites: number; expected: number; resolved: number; unresolved: number;
  introduced: number; exact: boolean; valid: boolean | null; residual: string;
}

export function scoreOne(root: string, c: CaseMeta & { expected: Discrepancy[] }, text: string, model: string, approach: string): RunResult {
  const work = makeWork(root, [join(root, 'cases', c.id, 'change.patch')]);
  try {
    const p = parseResponse(text);
    const allowed = (f: string) => (c.update === 'model' ? isModelFile(f) : !isModelFile(f)) && !f.includes('..');
    let written = 0, ignored = 0;
    for (const f of p.files) {
      if (!allowed(f.path)) { ignored++; continue; }
      mkdirSync(dirname(join(work, f.path)), { recursive: true });
      writeFileSync(join(work, f.path), f.content);
      written++;
    }
    for (const f of p.deletes) {
      if (!allowed(f)) { ignored++; continue; }
      if (existsSync(join(work, f))) { rmSync(join(work, f), { recursive: true, force: true }); written++; }
    }
    let residual: Discrepancy[];
    try { residual = diffFacts(extractCodeFacts(work), extractModelFacts(work)); }
    catch (e) { residual = [{ category: 'extraction-error', key: String((e as Error).message).slice(0, 80), code: null, model: null }]; }
    const exp = new Set(c.expected.map(keyOf));
    const res = new Set(residual.map(keyOf));
    const resolved = [...exp].filter((k) => !res.has(k)).length;
    const introduced = [...res].filter((k) => !exp.has(k)).length;
    let valid: boolean | null = true;
    if (written > 0) {
      if (c.update === 'code') {
        valid = run(process.execPath, [join(work, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'], work) && run(process.execPath, ['--test', 'tests/*.test.ts'], work);
      } else if (process.env.STRUCTURIZR_CLI && process.env.PLANTUML_JAR) {
        valid = run('bash', ['tools/validate-models.sh', '.'], work);
      } else valid = null;
    }
    return {
      model, case: c.id, approach, changed: c.changed, level: c.level, parsed: p.ok, filesWritten: written, ignoredWrites: ignored,
      expected: exp.size, resolved, unresolved: exp.size - resolved, introduced, exact: residual.length === 0, valid,
      residual: residual.map(keyOf).join(' / '),
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** 95 %-й довірчий інтервал Вілсона для частки. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.959964, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** Точний двобічний тест Мак-Немара (біноміальний за розбіжними парами). */
export function mcnemar(b: number, c: number): number {
  const n = b + c;
  if (n === 0) return 1;
  let p = 0;
  const k = Math.min(b, c);
  let comb = 1;
  for (let i = 0; i <= k; i++) { if (i > 0) comb = comb * (n - i + 1) / i; p += comb; }
  return Math.min(1, 2 * p / 2 ** n);
}

const pct = (x: number) => (100 * x).toFixed(1).replace('.', ',');

export function summarize(rows: RunResult[]): { csv: string; md: string } {
  const groups = new Map<string, RunResult[]>();
  for (const r of rows) for (const g of [`${r.model}|${r.approach}`, `усі|${r.approach}`]) groups.set(g, [...(groups.get(g) ?? []), r]);
  const csv = ['model;approach;runs;exact;exact_ci_low;exact_ci_high;recall;precision;valid;neutral_false_positive'];
  const md = ['| Модель | Підхід | Прогонів | Повна синхронізація, % (95 % ДІ) | Повнота, % | Точність, % | Валідні, % | Хибні правки на нейтральних, % |', '|---|---|---|---|---|---|---|---|'];
  for (const [g, rs] of [...groups].sort()) {
    const [model, approach] = g.split('|');
    const ex = rs.filter((r) => r.exact).length;
    const [lo, hi] = wilson(ex, rs.length);
    const exp = rs.reduce((a, r) => a + r.expected, 0), res = rs.reduce((a, r) => a + r.resolved, 0), intro = rs.reduce((a, r) => a + r.introduced, 0);
    const recall = exp ? res / exp : 1, precision = res + intro ? res / (res + intro) : 1;
    const withWrites = rs.filter((r) => r.valid !== null);
    const valid = withWrites.length ? withWrites.filter((r) => r.valid).length / withWrites.length : 1;
    const neutral = rs.filter((r) => r.level === 'Neutral');
    const fp = neutral.length ? neutral.filter((r) => r.filesWritten > 0).length / neutral.length : 0;
    csv.push([model, approach, rs.length, (ex / rs.length).toFixed(4), lo.toFixed(4), hi.toFixed(4), recall.toFixed(4), precision.toFixed(4), valid.toFixed(4), fp.toFixed(4)].join(';'));
    md.push(`| ${model} | ${approach} | ${rs.length} | ${pct(ex / rs.length)} (${pct(lo)}-${pct(hi)}) | ${pct(recall)} | ${pct(precision)} | ${pct(valid)} | ${pct(fp)} |`);
  }
  md.push('', '| Модель | Лише конвеєр | Лише базовий | p (Мак-Немар) |', '|---|---|---|---|');
  for (const model of [...new Set(rows.map((r) => r.model)), 'усі']) {
    const sel = rows.filter((r) => model === 'усі' || r.model === model);
    const by = (a: string) => new Map(sel.filter((r) => r.approach === a).map((r) => [`${r.model}|${r.case}`, r.exact]));
    const b0 = by('baseline'), p1 = by('pipeline');
    let onlyP = 0, onlyB = 0;
    for (const [k, v] of p1) { if (!b0.has(k)) continue; if (v && !b0.get(k)) onlyP++; if (!v && b0.get(k)) onlyB++; }
    md.push(`| ${model} | ${onlyP} | ${onlyB} | ${mcnemar(onlyP, onlyB).toFixed(4).replace('.', ',')} |`);
  }
  return { csv: csv.join('\n') + '\n', md: md.join('\n') + '\n' };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--')) ?? '.';
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
  const cases = new Map(loadCases(root).map((c) => [c.id, c as CaseMeta & { expected: Discrepancy[] }]));
  const rows: RunResult[] = [];
  const respRoot = join(root, 'responses');
  for (const model of readdirSync(respRoot).filter((m) => !only || m === only).sort()) {
    for (const f of readdirSync(join(respRoot, model)).filter((x) => /^[A-Z]\d\d_(baseline|pipeline)\.txt$/.test(x)).sort()) {
      const [id, approach] = f.replace('.txt', '').split('_');
      const c = cases.get(id);
      if (!c) continue;
      const r = scoreOne(root, c, readFileSync(join(respRoot, model, f), 'utf8'), model, approach);
      rows.push(r);
      process.stderr.write(`${model} ${id} ${approach}: ${r.exact ? 'exact' : `${r.resolved}/${r.expected}, +${r.introduced}`}${r.valid === false ? ' INVALID' : ''}\n`);
    }
  }
  mkdirSync(join(root, 'results'), { recursive: true });
  const header = Object.keys(rows[0] ?? {}).join(';');
  writeFileSync(join(root, 'results', only ? `runs_${only}.csv` : 'runs.csv'), [header, ...rows.map((r) => Object.values(r).join(';'))].join('\n') + '\n');
  const s = summarize(rows);
  if (!only) { writeFileSync(join(root, 'results', 'summary.csv'), s.csv); writeFileSync(join(root, 'results', 'summary.md'), s.md); }
  process.stdout.write(s.md);
}
