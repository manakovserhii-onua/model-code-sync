/**
 * Детерміноване порівняння фактів коду й моделей → перелік кандидатів-розбіжностей.
 * Використання: node tools/diff-facts.ts [корінь] [--json] [--expect-empty]
 */
import { type Facts, isMain } from './facts.ts';
import { extractCodeFacts } from './extract-code-facts.ts';
import { extractModelFacts } from './extract-model-facts.ts';

export interface Discrepancy { category: string; key: string; code: unknown; model: unknown }

function keyed<T>(xs: T[], key: (x: T) => string): Map<string, T> {
  return new Map(xs.map((x) => [key(x), x]));
}

function compare<T>(category: string, code: T[], model: T[], key: (x: T) => string, out: Discrepancy[]) {
  const c = keyed(code, key), m = keyed(model, key);
  for (const k of new Set([...c.keys(), ...m.keys()])) {
    const a = c.get(k), b = m.get(k);
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ category, key: k, code: a ?? null, model: b ?? null });
  }
}

export function diffFacts(code: Facts, model: Facts): Discrepancy[] {
  const out: Discrepancy[] = [];
  compare('container', code.containers, model.containers, (x) => x.name, out);
  compare('external', code.externals, model.externals, (x) => x, out);
  compare('container-dependency', code.containerDeps, model.containerDeps, (x) => `${x.from} -> ${x.to} [${x.technology}]`, out);
  compare('component', code.components, model.components, (x) => `${x.container}/${x.name}`, out);
  compare('component-dependency', code.componentDeps, model.componentDeps, (x) => `${x.from} -> ${x.to} [${x.technology}]`, out);
  const cc = keyed(code.classes, (x) => x.name), mc = keyed(model.classes, (x) => x.name);
  for (const n of new Set([...cc.keys(), ...mc.keys()])) {
    const a = cc.get(n), b = mc.get(n);
    if (!a || !b) { out.push({ category: 'class', key: n, code: a ? n : null, model: b ? n : null }); continue; }
    if (a.abstract !== b.abstract) out.push({ category: 'class-abstract', key: n, code: a.abstract, model: b.abstract });
    compare('attribute', a.attributes, b.attributes, (x) => `${n}.${x.name}`, out);
  }
  compare('generalization', code.generalizations, model.generalizations, (x) => `${x.child} -> ${x.parent}`, out);
  compare('association', code.associations, model.associations, (x) => `${x.a} -- ${x.b}`, out);
  return out;
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--')) ?? '.';
  const d = diffFacts(extractCodeFacts(root), extractModelFacts(root));
  if (args.includes('--json')) process.stdout.write(JSON.stringify(d, null, 2) + '\n');
  else {
    for (const x of d) console.log(`${x.category.padEnd(22)} ${x.key}\n    код:    ${JSON.stringify(x.code)}\n    модель: ${JSON.stringify(x.model)}`);
    console.log(`Розбіжностей: ${d.length}`);
  }
  if (args.includes('--expect-empty') && d.length) process.exit(1);
}
