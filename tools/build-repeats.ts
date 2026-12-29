/**
 * Повторні запуски (стійкість результату): 4 випадки × 2 підходи × 2 додаткові запуски (2 і 3) для кожної моделі.
 * Випадки визначено жеребом 29.12.2026, до завершення прогонів ChatGPT: по одному з груп C, P, K, S серед ненейтральних
 * випадків, де оновлюють код; у групі – найменший SHA-256 рядка «N5-repeats-29.12.2026|<випадок>».
 * Запуск 1 – відповідь з основних 180 прогонів. Повтори до головного підсумку не входять.
 * Використання: node tools/build-repeats.ts [корінь]  → runs/repeats/<Модель>.csv, runs/repeats/runner_repeats_<Модель>.html
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODELS, SERVICE, renderPage, type OrderItem } from './build-runner.ts';
import { isMain } from './facts.ts';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const by = (key: (x: string) => string) => (a: string, b: string) => (key(a) < key(b) ? -1 : 1);

export function repeatCases(root: string): string[] {
  const meta = readdirSync(join(root, 'cases')).filter((d) => /^[A-Z]\d\d$/.test(d))
    .map((d) => JSON.parse(readFileSync(join(root, 'cases', d, 'case.json'), 'utf8')) as { id: string; update: string; level: string });
  return ['C', 'P', 'K', 'S'].map((g) => meta.filter((c) => c.id.startsWith(g) && c.update === 'code' && c.level !== 'Neutral').map((c) => c.id)
    .sort(by((id) => sha(`N5-repeats-29.12.2026|${id}`)))[0]);
}

/** Порядок: спершу всі запуски 2, потім усі запуски 3; випадки перемішано, порядок підходів чергується (як в основних прогонах). */
export function repeatOrder(cases: string[], model: string): OrderItem[] {
  return [2, 3].flatMap((repeat) => {
    const key = (id: string) => sha(`N5-repeats-order|${model}|r${repeat}|${id}`);
    const first = parseInt(sha(`N5-repeats-first|${model}|r${repeat}`).slice(0, 2), 16) % 2;
    return [...cases].sort(by(key)).flatMap((id, i) => {
      const pair = (i + first) % 2 ? ['pipeline', 'baseline'] : ['baseline', 'pipeline'];
      return pair.map((approach) => ({ key: `${id}_${approach}_r${repeat}`, case: id, approach, repeat }));
    });
  });
}

if (isMain(import.meta.url)) {
  const root = process.argv[2] ?? '.';
  const dir = join(root, 'runs', 'repeats');
  mkdirSync(dir, { recursive: true });
  const cases = repeatCases(root);
  console.log(`Випадки: ${cases.join(', ')}`);
  for (const model of Object.keys(MODELS)) {
    const order = repeatOrder(cases, model);
    writeFileSync(join(dir, `${model}.csv`), '\uFEFF' + ['n;case;approach;repeat', ...order.map((r, i) => [i + 1, r.case, r.approach, r.repeat].join(';'))].join('\n') + '\n');
    writeFileSync(join(dir, `runner_repeats_${model}.html`), renderPage(root, model, {
      order, storage: `${SERVICE[model]?.storage ?? model}-repeats`, title: `повторні запуски ${MODELS[model]}`, exportName: `N5_повтори_${model}`,
    }));
  }
}
