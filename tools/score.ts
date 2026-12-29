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
import { makeWork, isModelFile, isCodeFile, listFiles } from './workspace.ts';
import { diffFacts, type Discrepancy } from './diff-facts.ts';
import { checkRoutes } from './check-routes.ts';
import { extractCodeFacts } from './extract-code-facts.ts';
import { extractModelFacts } from './extract-model-facts.ts';
import { loadCases, type CaseMeta } from './build-runs.ts';
import type { SqlReport } from './check-sql.ts';
import { isMain } from './facts.ts';

/**
 * Відновлення вмісту файлу, який чат віддав під час копіювання як екранований Markdown (ChatGPT, файл без обгортки ```):
 * «\» наприкінці рядка – розрив рядка, «&#x20;» – початковий пробіл, «\*» – звичайний символ. Перетворення однозначне;
 * вміст без цих ознак повертається без змін.
 */
export function unescapeMarkdown(body: string[], markerLine = ''): string[] {
  if (!markerLine.endsWith('\\') && !(body.some((l) => l.includes('&#x20;')) && body.some((l) => l.endsWith('\\')))) return body;
  return body.map((l) => l.replace(/\\$/, '').replaceAll('&#x20;', ' ').replace(/\\([!-/:-@[-`{-~])/g, '$1'));
}

export interface Parsed { files: { path: string | null; content: string }[]; deletes: string[]; ok: boolean; mode: 'markers' | 'fallback' | 'none'; /** Скільки файлів відновлено з екранованого Markdown (див. unescapeMarkdown). */ unescaped: number }

/**
 * Розбір блоків «=== FILE: шлях === … === END ===» і «=== DELETE: шлях ===»; обгортки ``` усередині блоку відкидаються.
 * Резервний режим (якщо позначок немає, наприклад скопійовано лише блок коду): кожен блок ``` або весь текст
 * вважається повним файлом, шлях визначається за вмістом (див. inferPath).
 */
export function parseResponse(text: string): Parsed {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  // позначка з урахуванням змін під час копіювання з чату: «\===», «===\», «**», «>», «`»
  const marker = (l: string) => /^[\s>*`\\]*=== *(FILE|DELETE|END)(?: *: *`?([^\s`\\]+?)`?)? *\\?=== *[`*\\]*\s*$/.exec(l);
  const fence = (l: string) => /^\s*```/.test(l);
  const files: Parsed['files'] = [];
  const deletes: string[] = [];
  let unescaped = 0;
  const clean = (p: string) => p.replace(/^\.?\//, '');
  for (let i = 0; i < lines.length; i++) {
    const m = marker(lines[i]);
    if (!m) continue;
    if (m[1] === 'DELETE' && m[2]) { deletes.push(clean(m[2])); continue; }
    if (m[1] !== 'FILE' || !m[2]) continue;
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === '') j++;
    const body: string[] = [];
    if (j < lines.length && fence(lines[j])) {
      for (j = j + 1; j < lines.length && !/^\s*```\s*$/.test(lines[j]); j++) body.push(lines[j]);
    } else {
      for (; j < lines.length && !marker(lines[j]); j++) body.push(lines[j]);
      while (body.length && body[body.length - 1].trim() === '') body.pop();
      const restored = unescapeMarkdown(body, lines[i]);
      if (restored !== body) unescaped++;
      body.splice(0, body.length, ...restored);
    }
    files.push({ path: clean(m[2]), content: body.join('\n') + '\n' });
    i = j;
  }
  const t = lines.join('\n');
  if (files.length || deletes.length) return { files, deletes, ok: true, mode: 'markers', unescaped };
  if (/##\s*\**ЗМІНИ/.test(t) && !/```/.test(t)) return { files, deletes, ok: true, mode: 'markers', unescaped };
  const blocks = [...t.matchAll(/^```[^\n]*\n([\s\S]*?)\n```\s*$/gm)].map((x) => x[1]);
  for (const blk of blocks.length ? blocks : [t]) files.push({ path: null, content: blk.replace(/\n*$/, '') + '\n' });
  return { files, deletes, ok: files.length > 0, mode: files.length ? 'fallback' : 'none', unescaped };
}

/** Шлях файлу за вмістом (резервний режим): моделі – за синтаксисом, код – за першим експортованим класом. */
export function inferPath(work: string, content: string): string | null {
  if (/^\s*(\/\*[\s\S]*?\*\/\s*)?workspace\s/.test(content)) return 'model/workspace.dsl';
  if (/^\s*@startuml/m.test(content)) return 'model/domain.puml';
  if (/^\s*(name:|services:|x-node:|#)/m.test(content) && /\bservices:\s*$/m.test(content)) return 'compose.yml';
  const cls = /export (?:abstract )?class (\w+)/.exec(content)?.[1];
  if (!cls) return null;
  const hits = listFiles(work).filter((f) => f.endsWith(`/${cls}.ts`) && isCodeFile(f));
  return hits.length === 1 ? hits[0] : null;
}

const keyOf = (d: Discrepancy) => `${d.category}|${d.key}`;

function run(cmd: string, args: string[], cwd: string, env: Record<string, string> = {}): boolean {
  const r = spawnSync(cmd, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 180_000 });
  if (r.status !== 0 && process.env.SCORE_DEBUG) process.stderr.write(`${cmd} ${args.join(' ')}: ${r.status} ${r.error ?? ''}\n${(r.stdout + r.stderr).slice(-1500)}\n`);
  return r.status === 0;
}

export interface RunResult {
  model: string; case: string; approach: string; changed: string; level: string;
  parsed: boolean; parseMode: string; unescaped: number; filesWritten: number; ignoredWrites: number; expected: number; resolved: number; unresolved: number;
  introduced: number; exact: boolean; valid: boolean | null; residual: string;
  /** Лише для відповідей, що змінюють код: чи мають маршрут усі HTTP-виклики між контейнерами (null – не застосовно або не визначено). */
  routesOk: boolean | null; brokenCalls: string; unresolvedCalls: number;
  /** Лише для відповідей, що змінюють код: чи виконуються SQL-запити репозиторіїв на схемі БД (tools/check-sql.ts). */
  sqlOk: boolean | null; brokenSql: string; unresolvedSql: number;
  /** Зведений показник для ненейтральних випадків, де оновлюють код: повна синхронізація, валідність, маршрути й SQL без порушень. */
  working: boolean | null;
}

export function scoreOne(root: string, c: CaseMeta & { expected: Discrepancy[] }, text: string, model: string, approach: string): RunResult {
  const work = makeWork(root, [join(root, 'cases', c.id, 'change.patch')]);
  try {
    const p = parseResponse(text);
    const allowed = (f: string) => (c.update === 'model' ? isModelFile(f) : !isModelFile(f)) && !f.includes('..');
    let written = 0, ignored = 0;
    for (const f of p.files) {
      const path = f.path ?? inferPath(work, f.content);
      if (!path || !allowed(path)) { ignored++; continue; }
      if (p.mode === 'fallback' && existsSync(join(work, path)) && readFileSync(join(work, path), 'utf8') === f.content) continue;
      mkdirSync(dirname(join(work, path)), { recursive: true });
      writeFileSync(join(work, path), f.content);
      written++;
    }
    for (const f of p.deletes) {
      if (!allowed(f)) { ignored++; continue; }
      if (existsSync(join(work, f))) { rmSync(join(work, f), { recursive: true, force: true }); written++; }
    }
    let residual: Discrepancy[];
    try { residual = diffFacts(extractCodeFacts(work), extractModelFacts(work)); }
    catch (e) { residual = [{ category: 'extraction-error', key: String((e as Error).message).split('\n')[0].slice(0, 80), code: null, model: null }]; }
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
    let routesOk: boolean | null = null, brokenCalls = '', unresolvedCalls = 0;
    if (written > 0 && c.update === 'code') {
      try {
        const rr = checkRoutes(work);
        routesOk = rr.broken.length === 0; brokenCalls = rr.broken.join(' / '); unresolvedCalls = rr.unresolved.length;
      } catch (e) { brokenCalls = `check-error: ${String((e as Error).message).split('\n')[0].slice(0, 80)}`; }
    }
    let sqlOk: boolean | null = null, brokenSql = '', unresolvedSql = 0;
    if (written > 0 && c.update === 'code') {
      const r = spawnSync(process.execPath, [join(root, 'tools', 'check-sql.ts'), work, '--json'], { encoding: 'utf8', timeout: 180_000 });
      try {
        const sr = JSON.parse(r.stdout) as SqlReport;
        sqlOk = sr.broken.length === 0; brokenSql = [...new Set(sr.broken)].join(' / '); unresolvedSql = sr.unresolved.length;
      } catch { brokenSql = 'check-error'; }
    }
    const exact = residual.length === 0;
    const working = c.update === 'code' && c.level !== 'Neutral' ? exact && valid === true && routesOk !== false && sqlOk !== false : null;
    return {
      model, case: c.id, approach, changed: c.changed, level: c.level, parsed: p.ok, parseMode: p.mode, unescaped: p.unescaped, filesWritten: written, ignoredWrites: ignored,
      expected: exp.size, resolved, unresolved: exp.size - resolved, introduced, exact, valid,
      residual: residual.map(keyOf).join(' / '), routesOk, brokenCalls, unresolvedCalls, sqlOk, brokenSql, unresolvedSql, working,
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
  const csv = ['model;approach;runs;exact;exact_ci_low;exact_ci_high;recall;precision;valid;neutral_false_positive;routes_checked;routes_ok;sql_checked;sql_ok;working_cases;working'];
  const md = ['| Модель | Підхід | Прогонів | Повна синхронізація, % (95 % ДІ) | Повнота, % | Точність, % | Валідні, % | Хибні правки на нейтральних, % | Виклики з маршрутом, % (n) | SQL без помилок, % (n) | Синхронізація з працездатним кодом, % (95 % ДІ; n) |', '|---|---|---|---|---|---|---|---|---|---|---|'];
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
    const routed = rs.filter((r) => r.routesOk !== null);
    const routes = routed.length ? routed.filter((r) => r.routesOk).length / routed.length : null;
    const sqled = rs.filter((r) => r.sqlOk !== null), sqlGood = sqled.filter((r) => r.sqlOk).length;
    const work = rs.filter((r) => r.working !== null), workGood = work.filter((r) => r.working).length;
    const [wlo, whi] = wilson(workGood, work.length);
    csv.push([model, approach, rs.length, (ex / rs.length).toFixed(4), lo.toFixed(4), hi.toFixed(4), recall.toFixed(4), precision.toFixed(4), valid.toFixed(4), fp.toFixed(4), routed.length, routes === null ? '' : routes.toFixed(4),
      sqled.length, sqled.length ? (sqlGood / sqled.length).toFixed(4) : '', work.length, work.length ? (workGood / work.length).toFixed(4) : ''].join(';'));
    md.push(`| ${model} | ${approach} | ${rs.length} | ${pct(ex / rs.length)} (${pct(lo)}-${pct(hi)}) | ${pct(recall)} | ${pct(precision)} | ${pct(valid)} | ${pct(fp)} | ${routes === null ? '–' : `${pct(routes)} (${routed.length})`} | ${sqled.length ? `${pct(sqlGood / sqled.length)} (${sqled.length})` : '–'} | ${work.length ? `${pct(workGood / work.length)} (${pct(wlo)}-${pct(whi)}; ${work.length})` : '–'} |`);
  }
  const paired = (title: string, value: (r: RunResult) => boolean | null) => {
    md.push('', title, '', '| Модель | Пар | Лише конвеєр | Лише базовий | p (Мак-Немар) |', '|---|---|---|---|---|');
    for (const model of [...new Set(rows.map((r) => r.model)), 'усі']) {
      const sel = rows.filter((r) => (model === 'усі' || r.model === model) && value(r) !== null);
      const by = (a: string) => new Map(sel.filter((r) => r.approach === a).map((r) => [`${r.model}|${r.case}`, value(r)!]));
      const b0 = by('baseline'), p1 = by('pipeline');
      let pairs = 0, onlyP = 0, onlyB = 0;
      for (const [k, v] of p1) { if (!b0.has(k)) continue; pairs++; if (v && !b0.get(k)) onlyP++; if (!v && b0.get(k)) onlyB++; }
      md.push(`| ${model} | ${pairs} | ${onlyP} | ${onlyB} | ${mcnemar(onlyP, onlyB).toFixed(4).replace('.', ',')} |`);
    }
  };
  paired('Успіх лише в одному з підходів: повна синхронізація', (r) => r.exact);
  paired('Успіх лише в одному з підходів: синхронізація з працездатним кодом', (r) => r.working);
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
      process.stderr.write(`${model} ${id} ${approach}: ${r.exact ? 'exact' : `${r.resolved}/${r.expected}, +${r.introduced}`}${r.valid === false ? ' INVALID' : ''}${r.routesOk === false ? ` ROUTES: ${r.brokenCalls}` : ''}${r.sqlOk === false ? ` SQL: ${r.brokenSql}` : ''}\n`);
    }
  }
  mkdirSync(join(root, 'results'), { recursive: true });
  const header = Object.keys(rows[0] ?? {}).join(';');
  writeFileSync(join(root, 'results', only ? `runs_${only}.csv` : 'runs.csv'), [header, ...rows.map((r) => Object.values(r).join(';'))].join('\n') + '\n');
  const s = summarize(rows);
  if (!only) { writeFileSync(join(root, 'results', 'summary.csv'), s.csv); writeFileSync(join(root, 'results', 'summary.md'), s.md); }
  process.stdout.write(s.md);
}
