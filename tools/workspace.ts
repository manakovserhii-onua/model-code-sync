/** Робоча копія репозиторію для випадку: v1.0 + патчі (зміна, відповідь LLM). */
import { cpSync, mkdtempSync, mkdirSync, symlinkSync, existsSync, readdirSync, statSync, lstatSync, readFileSync } from 'node:fs';
import { join, relative, sep, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const SKIP = new Set(['node_modules', '.git', 'cases', 'runs', 'responses', 'results', 'facts', 'vendor']);

export function makeWork(rootArg: string, patches: string[]): string {
  const root = resolve(rootArg);
  const dir = mkdtempSync(join(tmpdir(), 'mcs-'));
  cpSync(root, dir, { recursive: true, filter: (src) => !SKIP.has(relative(root, src).split(sep)[0]) });
  linkNodeModules(root, dir);
  for (const p of patches) {
    if (readFileSync(p, 'utf8').trim() === '') continue;
    execFileSync('git', ['apply', '--whitespace=nowarn', resolve(p)], { cwd: dir });
  }
  return dir;
}

/**
 * node_modules робочої копії: сторонні пакети – посилання на оригінал, а пакети робочого простору @mcs/* –
 * на власні теки копії (інакше tsc і тести бачили б незмінений packages/ з оригіналу).
 */
function linkNodeModules(root: string, dir: string): void {
  const src = join(root, 'node_modules');
  if (!existsSync(src)) return;
  const dst = join(dir, 'node_modules');
  mkdirSync(join(dst, '@mcs'), { recursive: true });
  for (const name of readdirSync(src)) {
    if (name === '@mcs') continue;
    if (lstatSync(join(src, name)).isSymbolicLink()) continue; // інші пакети робочого простору не імпортуються
    symlinkSync(join(src, name), join(dst, name));
  }
  for (const pkg of readdirSync(join(dir, 'packages'))) symlinkSync(join(dir, 'packages', pkg), join(dst, '@mcs', pkg), 'dir');
}

/** Усі файли робочої копії (відносні шляхи з «/»), крім службових тек. */
export function listFiles(dir: string, sub = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(dir, sub))) {
    const rel = sub ? `${sub}/${name}` : name;
    if (!sub && SKIP.has(name)) continue;
    if (name === 'node_modules') continue;
    const st = statSync(join(dir, rel));
    if (st.isDirectory()) out.push(...listFiles(dir, rel)); else out.push(rel);
  }
  return out;
}

/** Файли моделей і коду, які отримує LLM (без інструментів методу, README, LICENSE і lock-файлів). */
export function isModelFile(f: string): boolean { return f.startsWith('model/'); }
export function isCodeFile(f: string): boolean {
  if (f === 'compose.yml' || f === 'db/schema.sql') return true;
  return /^(packages|services|gateway|edge|frontends|tests)\//.test(f) && /\.(ts|json)$/.test(f);
}
