/** Єдина схема фактів, яку вилучають і з коду, і з моделей; порівнюються лише ці факти. */
export interface Facts {
  containers: { name: string; technology: string }[];
  externals: string[];
  containerDeps: { from: string; to: string; technology: string }[];
  components: { container: string; name: string }[];
  componentDeps: { from: string; to: string; technology: string }[];
  classes: { name: string; abstract: boolean; attributes: { name: string; type: string }[] }[];
  generalizations: { child: string; parent: string }[];
  associations: { a: string; multA: string; b: string; multB: string; kind: string }[];
}

export function emptyFacts(): Facts {
  return { containers: [], externals: [], containerDeps: [], components: [], componentDeps: [], classes: [], generalizations: [], associations: [] };
}

export function normMult(m: string): string {
  const s = m.trim();
  if (s === '0..*' || s === '*') return '*';
  if (s === '1..1') return '1';
  return s;
}

export function normType(t: string): string {
  const s = t.replace(/\s+/g, ' ').trim();
  const m = /^(.+?) \| null$/.exec(s) ?? /^null \| (.+)$/.exec(s);
  return m ? `${m[1]} [0..1]` : s.replace(/\s*\[\s*0\s*\.\.\s*1\s*\]$/, ' [0..1]');
}

/** Асоціація без напряму: кінці впорядковано за іменем класу. */
export function assoc(a: string, multA: string, b: string, multB: string, kind: string): Facts['associations'][number] {
  return a <= b ? { a, multA: normMult(multA), b, multB: normMult(multB), kind }
    : { a: b, multA: normMult(multB), b: a, multB: normMult(multA), kind };
}

export function dedupe<T>(xs: T[]): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true; });
}

export function sortFacts(f: Facts): Facts {
  const by = <T>(xs: T[]) => dedupe(xs).sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
  return {
    containers: by(f.containers), externals: by(f.externals), containerDeps: by(f.containerDeps), components: by(f.components),
    componentDeps: by(f.componentDeps),
    classes: by(f.classes.map((c) => ({ ...c, attributes: by(c.attributes) }))),
    generalizations: by(f.generalizations), associations: by(f.associations),
  };
}

export function isMain(url: string): boolean {
  return process.argv[1] !== undefined && new URL(url).pathname === new URL(`file://${process.argv[1]}`).pathname;
}
