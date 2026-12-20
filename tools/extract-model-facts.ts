/**
 * Вилучення фактів із моделей: model/workspace.dsl (Structurizr DSL, підмножина) і model/domain.puml (PlantUML).
 * Залежності між контейнерами = явні зв'язки контейнерів + зв'язки компонентів, піднесені до рівня контейнерів.
 * Люди та їхні зв'язки не порівнюються (у коді їх немає).
 * Використання: node tools/extract-model-facts.ts [корінь] > facts/model.json
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Facts, emptyFacts, assoc, normType, sortFacts, isMain } from './facts.ts';

function strings(s: string): string[] {
  return [...s.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
}

export function parseDsl(text: string, f: Facts = emptyFacts()): Facts {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = src.slice(0, src.search(/^\s*views\s*\{/m) >= 0 ? src.search(/^\s*views\s*\{/m) : undefined);
  type El = { kind: string; name: string; container?: string };
  const els = new Map<string, El>();
  const rels: [string, string, string][] = [];
  const stack: (string | null)[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.replace(/(^|\s)(#|\/\/).*$/, '').trim();
    if (!line) continue;
    const def = /^(\w+)\s*=\s*(person|softwareSystem|container|component)\b(.*)$/.exec(line);
    const rel = /^(\w+)\s*->\s*(\w+)(.*)$/.exec(line);
    if (def) {
      const [, id, kind, rest] = def;
      const [name] = strings(rest);
      const parentContainer = [...stack].reverse().find((x) => x && els.get(x)?.kind === 'container') ?? undefined;
      els.set(id, { kind, name, container: kind === 'component' ? parentContainer : undefined });
      if (rest.trimEnd().endsWith('{')) stack.push(id);
    } else if (rel) {
      const s = strings(rel[3]);
      rels.push([rel[1], rel[2], s[1] ?? '']);
    } else {
      for (const ch of line) { if (ch === '{') stack.push(null); if (ch === '}') stack.pop(); }
    }
  }
  const containerOf = (id: string): string | null => {
    const e = els.get(id);
    if (!e) return null;
    if (e.kind === 'container') return e.name;
    if (e.kind === 'component') return e.container ? els.get(e.container)!.name : null;
    if (e.kind === 'softwareSystem') return id;
    return null;
  };
  const ref = (id: string): string | null => {
    const e = els.get(id);
    if (!e) return null;
    if (e.kind === 'component') return `${containerOf(id)}/${e.name}`;
    return containerOf(id);
  };
  for (const [id, e] of els) {
    if (e.kind === 'container') f.containers.push({ name: e.name, technology: '' });
    else if (e.kind === 'component') f.components.push({ container: containerOf(id)!, name: e.name });
  }
  // технологія контейнера – третій рядок у визначенні
  for (const raw of body.split('\n')) {
    const m = /^\s*\w+\s*=\s*container\b(.*)$/.exec(raw);
    if (m) { const s = strings(m[1]); const c = f.containers.find((x) => x.name === s[0]); if (c) c.technology = s[2] ?? ''; }
    const x = /^\s*(\w+)\s*=\s*softwareSystem\b(.*)$/.exec(raw);
    if (x && !x[2].trimEnd().endsWith('{')) f.externals.push(x[1]);
  }
  for (const [a, b, tech] of rels) {
    const ea = els.get(a), eb = els.get(b);
    if (!ea || !eb || ea.kind === 'person' || eb.kind === 'person') continue;
    const from = ref(a)!, to = ref(b)!;
    if (ea.kind === 'component') f.componentDeps.push({ from, to, technology: tech });
    const ca = containerOf(a)!, cb = containerOf(b)!;
    if (ca !== cb) f.containerDeps.push({ from: ca, to: cb, technology: tech });
  }
  return f;
}

export function parsePuml(text: string, f: Facts = emptyFacts()): Facts {
  const lines = text.split('\n').map((l) => l.replace(/^\s*'.*$/, '').trim());
  let current: Facts['classes'][number] | null = null;
  for (const line of lines) {
    if (!line) continue;
    if (current) {
      if (line === '}') { current = null; continue; }
      const a = /^[+\-#~]?\s*(\w+)\s*:\s*(.+)$/.exec(line);
      if (a) current.attributes.push({ name: a[1], type: normType(a[2]) });
      continue;
    }
    const c = /^(abstract\s+class|abstract|class)\s+(?:"[^"]*"\s+as\s+)?(\w+)\s*(\{)?\s*$/.exec(line);
    if (c) {
      const cls = { name: c[2], abstract: c[1].startsWith('abstract'), attributes: [] as { name: string; type: string }[] };
      f.classes.push(cls);
      if (c[3]) current = cls;
      continue;
    }
    const g1 = /^(\w+)\s*<\|--\s*(\w+)$/.exec(line);
    if (g1) { f.generalizations.push({ child: g1[2], parent: g1[1] }); continue; }
    const g2 = /^(\w+)\s*--\|>\s*(\w+)$/.exec(line);
    if (g2) { f.generalizations.push({ child: g2[1], parent: g2[2] }); continue; }
    const r = /^(\w+)\s*"([^"]+)"\s*(\*--|o--|--\*|--o|--)\s*"([^"]+)"\s*(\w+)$/.exec(line);
    if (r) {
      const [, a, ma, arrow, mb, b] = r;
      const kind = arrow === '*--' ? `composition:${a}` : arrow === '--*' ? `composition:${b}`
        : arrow === 'o--' ? `aggregation:${a}` : arrow === '--o' ? `aggregation:${b}` : 'association';
      f.associations.push(assoc(a, ma, b, mb, kind));
    }
  }
  return f;
}

export function extractModelFacts(root: string): Facts {
  const f = parseDsl(readFileSync(join(root, 'model', 'workspace.dsl'), 'utf8'));
  parsePuml(readFileSync(join(root, 'model', 'domain.puml'), 'utf8'), f);
  return sortFacts(f);
}

if (isMain(import.meta.url)) {
  process.stdout.write(JSON.stringify(extractModelFacts(process.argv[2] ?? '.'), null, 2) + '\n');
}
