/**
 * Сторінка-виконавець прогонів для співавтора: runs/runner_<Модель>.html (працює офлайн, подвійним клацанням).
 * Показує прогони в заданому порядку, копіює текст завдання в буфер, приймає відповідь моделі,
 * сама фіксує час, модель і ознаку «продовжуй», перевіряє, що скопійовано всю відповідь, і зберігає все в браузері;
 * кнопка «Завантажити результати» дає один файл N5_відповіді_<Модель>.json (див. tools/import-bundle.ts).
 * Використання: node tools/build-runner.ts [корінь]  (після build-runs)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from './facts.ts';

export const MODELS: Record<string, string> = { ChatGPT: 'ChatGPT-6', Claude: 'Claude Sonnet 5.6', DeepSeek: 'DeepSeek-V4.1-Flash' };
/** Моделі, у яких базовий підхід може не вміститися в одне повідомлення (безкоштовний тариф): спершу текст, за відмови – файл. */
export const FILE_BASELINE = new Set(['ChatGPT']);
/** Типовий крок подання завдання: вставлення тексту, за відмови – файл. */
const SEND_TEXT = `<li><button class="primary" id="copy">Скопіювати завдання</button> <span id="copyMsg"></span> – і вставте його в чат (Ctrl+V), надішліть без доповнень.
   <div class="muted">Якщо чат не приймає такий довгий текст: <button id="dl">Завантажити завдання як файл</button>, прикріпіть файл до повідомлення, напишіть «Виконай завдання з прикріпленого файлу.» і зазначте це в примітці.</div></li>`;
/**
 * Особливі умови прогонів моделі (поле «Модель», ключ сховища браузера, підказки кроків). DeepSeek замінив Gemini 27.12.2026:
 * застосунок Gemini на безкоштовному тарифі не дає зафіксувати модель, а Google AI Studio – скопіювати вихідний текст відповіді.
 */
export const SERVICE: Record<string, { modelField?: string; storage?: string; open?: string; copy?: string; copyHint?: string; send?: string }> = {
  ChatGPT: {
    open: 'Відкрийте <b>новий чат</b> на <a href="https://chatgpt.com/" target="_blank" rel="noopener">chatgpt.com</a>, натисніть <b>Temporary</b> угорі й до першого повідомлення виберіть <b>Unpersonalized</b>. Модель – ChatGPT-6; пошук, Canvas та інші режими вимкнено.',
  },
  Claude: {
    modelField: 'Claude Sonnet 5.6 (вебчат, інкогніто, Effort: Medium)', storage: 'Claude-sonnet-5-6',
    open: 'Відкрийте <b>новий інкогніто-чат</b> на <a href="https://claude.ai/new" target="_blank" rel="noopener">claude.ai</a> (значок привида вгорі праворуч, <b>поза проєктами</b>). Перевірте: модель <b>Sonnet 5.6</b>, рівень (Effort) <b>Medium / «Середній»</b>, пошук в інтернеті вимкнено.',
    send: '<li><button class="primary" id="copy">Скопіювати завдання</button> <span id="copyMsg"></span> – вставте його в чат (Ctrl+V) і надішліть <b>без жодного тексту</b>. Довгий текст Claude показує карткою-вкладенням, це нормально. Так подаються <b>всі</b> прогони.<div class="muted">Якщо вставити не вдалося: <button id="dl">Завантажити завдання як файл</button> і прикріпіть його, теж без тексту.</div></li>',
    copy: 'Скопіюйте <b>всю</b> відповідь кнопкою копіювання під нею (не «Copy» у блоці коду) і вставте сюди <b>до закриття чату</b>: інкогніто-чат не зберігається в історії. Якщо Claude створив окремий документ або файл замість тексту в чаті, зупиніться й напишіть Манакову С. Ю.',
  },
  DeepSeek: {
    modelField: 'DeepSeek-V4.1-Flash-1214 (вебчат, DeepThink увімкнено)', storage: 'DeepSeek-deepthink',
    open: 'Відкрийте <b>новий чат</b> на <a href="https://chat.deepseek.com/" target="_blank" rel="noopener">chat.deepseek.com</a> і перевірте: <b>DeepThink увімкнено</b>, пошук (Search) вимкнено.',
    copy: 'Дочекайтеся кінця міркувань і самої відповіді. Скопіюйте <b>всю</b> відповідь кнопкою копіювання під нею (не «Copy» у блоці коду) і вставте сюди. Блок міркувань не копіюйте: текст має починатися з «ЗМІНИ».',
  },
};

const PAGE = String.raw`<!DOCTYPE html>
<html lang="uk"><head><meta charset="utf-8"><title>N5 – прогони __MODEL__</title>
<style>
 body{font:15px/1.45 system-ui,Segoe UI,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#1b1b1b}
 h1{font-size:20px;margin:0 0 4px} .muted{color:#666} .box{border:1px solid #ccc;border-radius:8px;padding:14px 16px;margin:14px 0}
 button{font:inherit;padding:7px 14px;border-radius:6px;border:1px solid #888;background:#f4f4f4;cursor:pointer} button.primary{background:#1f5fbf;color:#fff;border-color:#1f5fbf}
 button:disabled{opacity:.5;cursor:default} textarea{width:100%;height:220px;font:13px/1.35 Consolas,monospace;box-sizing:border-box}
 .ok{color:#1a7f37} .warn{color:#b3261e;font-weight:600} .big{font-size:18px;font-weight:600} progress{width:100%;height:14px}
 table{border-collapse:collapse;width:100%;font-size:13px} td,th{border:1px solid #ddd;padding:3px 6px;text-align:left} th{background:#fff}
 input[type=text]{font:inherit;padding:4px 6px;width:260px}
</style></head><body>
<h1>Стаття N5 – __TITLE__</h1>
<div class="muted">Усе зберігається в цьому браузері автоматично. Відкривайте сторінку в тому самому браузері; не очищайте його дані до надсилання результатів.</div>
<div class="box">Модель, яку показує інтерфейс чату: <input type="text" id="model"> <span class="muted">(змініть, якщо назва в інтерфейсі інша)</span>
<div style="margin-top:8px"><progress id="prog" max="1" value="0"></progress> <span id="progText"></span></div></div>
<div class="box" id="runBox">
 <div class="big" id="title"></div>
 <div id="fileMode" class="box" style="display:none;background:#fff8e1;border-color:#e0b84c">Спершу спробуйте <b>вставити текст</b>. Якщо ChatGPT повідомить, що повідомлення задовге, натисніть «Завантажити завдання як файл», прикріпіть файл у тому самому новому чаті, напишіть рівно <b>Виконай завдання з прикріпленого файлу.</b> і поставте позначку «завдання подано файлом» нижче.<br>
 Якщо ліміт вкладень вичерпано: <button id="skipFile">Перейти до наступного прогону без файлу</button> – цей прогін залишиться на потім.</div>
 <ol>
  <li>__OPEN__</li>
  __SEND__
  <li>Якщо відповідь обірвалася – напишіть у чаті «продовжуй» і позначте: <label><input type="checkbox" id="cont"> писав(ла) «продовжуй»</label></li>
  <li>__COPY__ Якщо частин кілька – вставте всі по черзі.</li>
 </ol>
 <textarea id="answer" placeholder="Вставте сюди всю відповідь моделі (Ctrl+V)"></textarea>
 <div id="check" style="margin:6px 0"></div>
 <label><input type="checkbox" id="attachedBox"> <b>завдання подано файлом</b> (вкладенням), а не вставленим текстом</label><br>
 <label><input type="checkbox" id="downgrade"> інтерфейс повідомив про ліміт моделі або перейшов на іншу модель</label><br>
 Примітка (необов'язково): <input type="text" id="note" style="width:60%" placeholder="наприклад: помилка мережі, вкладення замість тексту">
 <div style="margin-top:10px"><button class="primary" id="save">Зберегти й перейти до наступного</button> <button id="skipBack">← Попередній</button></div>
</div>
<div class="box" id="doneBox" style="display:none"><div class="big ok">Усі прогони виконано.</div>Натисніть «Завантажити результати» і надішліть файл Манакову С. Ю.</div>
<div class="box"><button class="primary" id="export">Завантажити результати</button> <span class="muted">– один файл; можна завантажувати й проміжно (наприклад, після кожної сесії) як резервну копію.</span></div>
<details class="box"><summary>Виконані прогони</summary><table id="log"><thead><tr><th>№</th><th>Випадок</th><th>Підхід</th><th>Збережено</th><th>Модель</th><th>«продовжуй»</th><th>Примітка</th></tr></thead><tbody></tbody></table></details>
<script type="application/json" id="data">__DATA__</script>
<script>
const D = JSON.parse(document.getElementById('data').textContent);
const KEY = 'n5-runs-' + (D.storage || D.model);
const S = JSON.parse(localStorage.getItem(KEY) || '{"answers":{},"model":""}');
const $ = (id) => document.getElementById(id);
$('model').value = S.model || D.modelField || D.version;
for (const r of D.seed || []) { const k = r.case + '_' + r.approach + (r.repeat ? '_r' + r.repeat : ''); if (!S.answers[k]) S.answers[k] = r; }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
$('model').oninput = () => { S.model = $('model').value; save(); };
/* Скопійовано показ, а не вихідний текст: у файлі немає жодного відступу, навіть після «{», або зламано коментарі. */
function lostFormat(t) {
  const blocks = [...t.matchAll(/=== *FILE[^\n]*\n([\s\S]*?)(?=\n[^\n]*=== *END|\n[^\n]*=== *FILE|$)/g)].map((m) => m[1].split('\n').filter((l) => l.trim()));
  if (blocks.some((b) => !b.some((l) => /^[ \t]+\S/.test(l)) && b.some((l, i) => i + 1 < b.length && (/\{\s*$/.test(l) && !/^[}\])]/.test(b[i + 1]) || /^(services|environment):\s*$/.test(l))))) return true;
  return blocks.some((b) => b.some((l) => /^\s*\/\*.*[^*\s]\s*\/$/.test(l) && !l.includes('*/')));
}
/* Обірвана відповідь: є «ЗМІНИ», але немає ні розділу «ФАЙЛИ», ні файлів, ні рядка «немає», або останній файл не закрито. */
function cutOff(t) {
  if (!/ЗМІНИ/.test(t)) return false;
  if (!/=== *(FILE|DELETE)/.test(t)) return !/^[#*\s]*ФАЙЛИ/m.test(t) && !/^[\s>*-]*(немає|без)(\s+(змін|розбіжностей|файлів|потрібних змін))?[\s.*]*$/im.test(t);
  const last = t.split(/=== *FILE[^\n]*\n/).pop();
  if (/=== *(END|DELETE)/.test(last)) return false;
  return (last.match(/\{/g) || []).length > (last.match(/\}/g) || []).length;
}
const cut = (a) => !!a && !a.cutConfirmed && cutOff(a.text);
const bad = (a) => !!a && !a.formatConfirmed && lostFormat(a.text);
const open = (r) => !S.answers[r.key] || S.answers[r.key].downgrade || bad(S.answers[r.key]) || cut(S.answers[r.key]);
const firstOpen = () => { const i = D.order.findIndex(open); return i < 0 ? D.order.length : i; };
const asFile = (r) => D.fileBaseline && r.approach === 'baseline';
let cur = firstOpen();
function check(t) {
  if (!t.trim()) return ['', null];
  if (lostFormat(t)) return ['<span class="warn">Втрачено відступи або службові символи: скопійовано показ відповіді, а не її вихідний текст. __COPYHINT__</span>', 'format'];
  if (cutOff(t)) return ['<span class="warn">Схоже, відповідь обірвана: немає файлів або останній файл не завершено. Напишіть у тому самому чаті «продовжуй» (або натисніть кнопку продовження), допишіть нову частину сюди й поставте позначку «писав(ла) «продовжуй»».</span>', 'cut'];
  const hasChanges = /ЗМІНИ/.test(t), hasFiles = /=== *FILE/.test(t), none = /немає/i.test(t);
  if (hasChanges && (hasFiles || none)) return ['<span class="ok">✓ Схоже, скопійовано всю відповідь.</span>', true];
  if (!hasChanges && /^\s*(\/\*|@startuml|import |export |workspace|name:|CREATE )/.test(t)) return ['<span class="warn">Схоже, скопійовано лише блок коду. Скопіюйте всю відповідь кнопкою під відповіддю.</span>', false];
  return ['<span class="warn">Не знайдено рядків «ЗМІНИ» і «=== FILE». Перевірте, що скопійовано всю відповідь (можна зберегти й так).</span>', true];
}
function render() {
  const n = D.order.length, done = D.order.filter((r) => !open(r)).length;
  $('prog').max = n; $('prog').value = done; $('progText').textContent = 'виконано ' + done + ' з ' + n;
  $('runBox').style.display = cur < n ? '' : 'none'; $('doneBox').style.display = done === n ? '' : 'none';
  if (cur < n) {
    const r = D.order[cur], a = S.answers[r.key];
    $('title').textContent = 'Прогін ' + (cur + 1) + ' з ' + n + ': випадок ' + r.case + ', підхід ' + (r.approach === 'baseline' ? 'baseline (базовий)' : 'pipeline (конвеєр)') + (r.repeat ? ', запуск ' + r.repeat : '');
    $('answer').value = a ? a.text : ''; $('cont').checked = a ? a.continued : false; $('note').value = a ? a.note : '';
    $('downgrade').checked = a ? !!a.downgrade : false; $('attachedBox').checked = a ? !!a.attached : !!D.allFiles;
    $('fileMode').style.display = asFile(r) ? '' : 'none';
    $('copyMsg').textContent = ''; $('check').innerHTML = check($('answer').value)[0]; $('skipBack').disabled = cur === 0;
  }
  const tb = document.querySelector('#log tbody'); tb.innerHTML = '';
  D.order.forEach((r, i) => { const a = S.answers[r.key]; if (!a) return;
    const tr = document.createElement('tr');
    [i + 1, r.case, r.approach + (r.repeat ? ', запуск ' + r.repeat : '') + (a.attached ? ' (файл)' : ''), a.savedAt.replace('T', ' ').slice(0, 16), a.model, a.continued ? 'так' : '', (a.downgrade ? 'ПОВТОРИТИ: ліміт/інша модель. ' : '') + (bad(a) ? 'СКОПІЮВАТИ ЗНОВУ: втрачено відступи. ' : '') + (cut(a) ? 'ОБІРВАНО: дописати після «продовжуй». ' : '') + a.note].forEach((v) => { const td = document.createElement('td'); td.textContent = v; tr.append(td); });
    tr.onclick = () => { cur = i; render(); scrollTo(0, 0); }; tb.append(tr); });
}
$('answer').oninput = () => { $('check').innerHTML = check($('answer').value)[0]; };
$('copy').onclick = async () => {
  const text = D.prompts[D.order[cur].key];
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  $('copyMsg').innerHTML = '<span class="ok">✓ скопійовано (' + Math.round(text.length / 1000) + ' тис. символів)</span>';
};
$('dl').onclick = () => {
  const r = D.order[cur];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([D.prompts[r.key]], { type: 'text/plain;charset=utf-8' }));
  a.download = r.case + '_' + r.approach + '.txt'; a.click();
  $('attachedBox').checked = true;
};
$('save').onclick = () => {
  const t = $('answer').value;
  if (!t.trim()) { alert('Вставте відповідь моделі.'); return; }
  if (check(t)[1] === false && !confirm('Схоже, скопійовано лише блок коду, а не всю відповідь. Зберегти все одно?')) return;
  const lost = check(t)[1] === 'format';
  if (lost && !confirm('У відповіді немає відступів або зламано коментарі. Така відповідь непридатна для оцінювання, скопіюйте її інакше.\n\nНатисніть «OK», лише якщо модель справді написала саме так.')) return;
  const short = check(t)[1] === 'cut';
  if (short && !confirm('Схоже, відповідь обірвана. Поверніться в той самий чат, напишіть «продовжуй» і додайте решту.\n\nНатисніть «OK», лише якщо модель справді закінчила відповідь саме так.')) return;
  const r = D.order[cur];
  if ($('downgrade').checked && !confirm('Відповідь отримано не від основної моделі або після попередження про ліміт. Такий прогін доведеться повторити пізніше. Зберегти з позначкою?')) return;
  S.answers[r.key] = { case: r.case, approach: r.approach, repeat: r.repeat, n: cur + 1, text: t, continued: $('cont').checked, note: $('note').value,
    downgrade: $('downgrade').checked, formatConfirmed: lost, cutConfirmed: short, attached: $('attachedBox').checked, model: $('model').value, savedAt: new Date().toISOString() };
  S.model = $('model').value; save();
  cur = firstOpen();
  render(); scrollTo(0, 0);
};
$('skipFile').onclick = () => {
  const i = D.order.findIndex((x, k) => k > cur && open(x) && !asFile(x));
  const j = i >= 0 ? i : D.order.findIndex((x) => open(x) && !asFile(x));
  if (j < 0) { alert('Прогонів без файлу не залишилося. Продовжіть, коли відновиться ліміт вкладень.'); return; }
  cur = j; render(); scrollTo(0, 0);
};
$('skipBack').onclick = () => { if (cur > 0) { cur--; render(); } };
$('export').onclick = () => {
  const out = { article: 'N5', model: D.model, version: D.version, exportedAt: new Date().toISOString(), runs: D.order.map((r) => S.answers[r.key]).filter(Boolean) };
  const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (D.exportName || 'N5_відповіді_' + D.model) + '.json'; a.click();
};
render();
</script></body></html>`;

export interface OrderItem { key: string; case: string; approach: string; repeat?: number }
export interface PageOptions { order: OrderItem[]; seed?: unknown[]; storage?: string; title?: string; exportName?: string }

export function renderPage(root: string, model: string, o: PageOptions): string {
  const prompts: Record<string, string> = {};
  for (const r of o.order) prompts[r.key] = readFileSync(join(root, 'runs', `${r.case}_${r.approach}.txt`), 'utf8');
  const service = SERVICE[model];
  const data = JSON.stringify({ model, version: MODELS[model], storage: o.storage ?? service?.storage, modelField: service?.modelField, allFiles: !!service?.send, seed: o.seed ?? [], fileBaseline: FILE_BASELINE.has(model), exportName: o.exportName, order: o.order, prompts }).replace(/</g, '\\u003c');
  return PAGE.replace('__COPY__', () => service?.copy ?? 'Скопіюйте <b>всю</b> відповідь кнопкою копіювання під відповіддю (не «Copy code» у блоці коду) і вставте сюди.')
    .replace('__SEND__', () => service?.send ?? SEND_TEXT)
    .replace('__COPYHINT__', () => service?.copyHint ?? 'Скопіюйте кнопкою копіювання під відповіддю, а не виділенням мишею.')
    .replace('__OPEN__', () => service?.open ?? `Відкрийте <b>новий чат</b> у ${model}.`)
    .replace('__TITLE__', () => o.title ?? `прогони моделі ${MODELS[model]}`).replaceAll('__MODEL__', model).replaceAll('__VERSION__', MODELS[model]).replace('__DATA__', () => data);
}

export function buildRunner(root: string, model: string, options: Partial<PageOptions> = {}): string {
  const order = readFileSync(join(root, 'runs', 'order', `${model}.csv`), 'utf8').replace(/^\uFEFF/, '').trim().split('\n').slice(1)
    .map((l) => l.split(';')).map(([, c, a]) => ({ key: `${c}_${a}`, case: c, approach: a }));
  // прогони, уже виконані до створення сторінки (runs/seed_<Модель>.json, формат як у файлу результатів)
  const seedFile = join(root, 'runs', `seed_${model}.json`);
  const seed = existsSync(seedFile) ? (JSON.parse(readFileSync(seedFile, 'utf8')) as { runs: unknown[] }).runs : [];
  return renderPage(root, model, { order, seed, ...options });
}

if (isMain(import.meta.url)) {
  const root = process.argv[2] ?? '.';
  for (const m of Object.keys(MODELS)) writeFileSync(join(root, 'runs', `runner_${m}.html`), buildRunner(root, m));
}
