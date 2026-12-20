/**
 * Конвеєр «факти + LLM»: подання кандидатів-розбіжностей і добір файлів коду, яких вони стосуються.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Discrepancy } from './diff-facts.ts';
import { isCodeFile, listFiles } from './workspace.ts';

const CATEGORY: Record<string, string> = {
  container: 'контейнер', external: 'зовнішня система', 'container-dependency': 'залежність контейнерів',
  component: 'компонент', 'component-dependency': 'залежність компонентів', class: 'клас', 'class-abstract': 'абстрактність класу',
  attribute: 'атрибут', generalization: 'узагальнення', association: 'асоціація',
};

function show(category: string, v: unknown): string {
  if (v === null || v === undefined) return 'немає';
  const o = v as Record<string, unknown>;
  switch (category) {
    case 'container': return `технологія «${o.technology}»`;
    case 'attribute': return `${o.name} : ${o.type}`;
    case 'association': return `${o.a} "${o.multA}" – "${o.multB}" ${o.b}${o.kind === 'association' ? '' : ` (${o.kind})`}`;
    case 'container-dependency': case 'component-dependency': return `${o.from} → ${o.to}${o.technology ? ` [${o.technology}]` : ''}`;
    case 'component': return `${o.container}/${o.name}`;
    case 'generalization': return `${o.child} → ${o.parent}`;
    default: return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
}

export function renderCandidates(d: Discrepancy[]): string {
  if (d.length === 0) return 'Кандидатів немає: факти коду й моделей збігаються.';
  return d.map((x, i) => `${i + 1}. [${CATEGORY[x.category] ?? x.category}] ${x.key}\n   код: ${show(x.category, x.code)}\n   модель: ${show(x.category, x.model)}`).join('\n');
}

function containerDir(dir: string, name: string): string | null {
  for (const d of [name, `services/${name}`, `frontends/${name}`]) if (existsSync(join(dir, d, 'src'))) return d;
  return null;
}

function componentFile(dir: string, container: string, comp: string): string | null {
  const cd = containerDir(dir, container);
  if (!cd) return null;
  for (const f of readdirSync(join(dir, cd, 'src'))) {
    if (new RegExp(`export (abstract )?class ${comp}\\b`).test(readFileSync(join(dir, cd, 'src', f), 'utf8'))) return `${cd}/src/${f}`;
  }
  return null;
}

function containerFiles(dir: string, container: string): string[] {
  const cd = containerDir(dir, container);
  return cd ? readdirSync(join(dir, cd, 'src')).map((f) => `${cd}/src/${f}`) : [];
}

function classFile(dir: string, cls: string): string | null {
  const p = `packages/domain/src/${cls}.ts`;
  if (existsSync(join(dir, p))) return p;
  for (const f of readdirSync(join(dir, 'packages/domain/src'))) {
    if (new RegExp(`export (abstract )?class ${cls}\\b`).test(readFileSync(join(dir, 'packages/domain/src', f), 'utf8'))) return `packages/domain/src/${f}`;
  }
  return null;
}

/** Файли коду, яких стосуються кандидати; плюс тести, що імпортують будь-який із них. */
export function implicatedFiles(dir: string, d: Discrepancy[]): string[] {
  const set = new Set<string>();
  const add = (p: string | null) => { if (p && existsSync(join(dir, p))) set.add(p); };
  const comp = (ref: string, present: boolean) => {
    const [c, n] = ref.split('/');
    if (!n) { add('compose.yml'); containerFiles(dir, c).filter((f) => f.endsWith('/main.ts')).forEach(add); return; }
    const f = present ? componentFile(dir, c, n) : null;
    if (f) { add(f); containerFiles(dir, c).filter((x) => x.endsWith('/main.ts')).forEach(add); }
    else containerFiles(dir, c).forEach(add);
  };
  for (const x of d) {
    const inCode = x.code !== null;
    switch (x.category) {
      case 'container': case 'external':
        add('compose.yml');
        if (x.category === 'container') { const cd = containerDir(dir, x.key); if (cd?.startsWith('frontends/')) containerFiles(dir, x.key).forEach(add); }
        break;
      case 'container-dependency': {
        const [from] = x.key.split(' -> ');
        add('compose.yml');
        containerFiles(dir, from).forEach(add);
        break;
      }
      case 'component': comp(x.key, inCode); break;
      case 'component-dependency': {
        const [from, rest] = x.key.split(' -> ');
        const to = rest.replace(/ \[.*\]$/, '');
        comp(from, componentFile(dir, from.split('/')[0], from.split('/')[1] ?? '') !== null);
        if (to.includes('/')) comp(to, componentFile(dir, to.split('/')[0], to.split('/')[1]) !== null);
        break;
      }
      case 'class': case 'class-abstract': case 'attribute': case 'generalization': case 'association': {
        const names = x.key.split(/ -- | -> |\./).filter((s) => /^[A-Z]/.test(s));
        for (const n of names) add(classFile(dir, n));
        add('packages/domain/src/index.ts');
        add('db/schema.sql');
        break;
      }
    }
  }
  const chosen = [...set];
  for (const t of listFiles(dir).filter((f) => f.startsWith('tests/'))) {
    const src = readFileSync(join(dir, t), 'utf8');
    if (chosen.some((f) => f.endsWith('.ts') && src.includes(f.replace(/^/, '../')))) set.add(t);
  }
  return [...set].filter(isCodeFile).sort();
}
