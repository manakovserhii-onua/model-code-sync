/**
 * Імпорт файлу результатів зі сторінки-виконавця (N5_відповіді_<Модель>.json):
 * responses/<Модель>/<випадок>_<підхід>.txt і responses/<Модель>/log.csv (журнал формується автоматично).
 * Повторні запуски (поле repeat) – окремо: repeats/r<номер>/responses/<Модель>/, основні відповіді не змінюються.
 * Використання: node tools/import-bundle.ts <файл.json> [корінь]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

interface Run { case: string; approach: string; repeat?: number; n: number; text: string; continued: boolean; note: string; model: string; savedAt: string; attached?: boolean; downgrade?: boolean }
const [file, root = '.'] = process.argv.slice(2);
const b = JSON.parse(readFileSync(file, 'utf8')) as { model: string; runs: Run[] };
const csv = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
for (const repeat of new Set(b.runs.map((r) => r.repeat ?? 0))) {
  const runs = b.runs.filter((r) => (r.repeat ?? 0) === repeat);
  const dir = repeat ? join(root, 'repeats', `r${repeat}`, 'responses', b.model) : join(root, 'responses', b.model);
  mkdirSync(dir, { recursive: true });
  const log = ['n;case;approach;saved_at;model_exact_name;attached;continued;downgrade;notes'];
  for (const r of [...runs].sort((x, y) => x.n - y.n)) {
    if (!r.downgrade) writeFileSync(join(dir, `${r.case}_${r.approach}.txt`), r.text.replace(/\r\n?/g, '\n'));
    log.push([r.n, r.case, r.approach, r.savedAt, csv(r.model), r.attached ? 'так' : '', r.continued ? 'так' : '', r.downgrade ? 'так' : '', csv(r.note)].join(';'));
  }
  writeFileSync(join(dir, 'log.csv'), '\uFEFF' + log.join('\n') + '\n');
  console.log(`${b.model}: імпортовано ${runs.length} відповідей → ${dir}`);
}
