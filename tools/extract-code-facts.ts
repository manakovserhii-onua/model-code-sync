/**
 * Детерміноване вилучення фактів архітектури й класів із коду.
 *   контейнери – сервіси compose.yml (мітка c4.technology) і теки frontends/* (поле x-technology у package.json);
 *   компоненти – класи у <контейнер>/src/*.ts (крім main.ts);
 *   залежності компонентів – відносні імпорти; виклики env('X_URL') (адреса з compose.yml або значення за замовчуванням);
 *     використання типу Db → контейнер db (SQL);
 *   залежності фронтендів – remotes.ts (container: '...') і config.ts (<КОНТЕЙНЕР>_URL);
 *   класи – packages/domain/src: атрибути (без id), узагальнення, асоціації (властивості з типом доменного класу;
 *     кратність протилежного кінця – з протилежної властивості або з тегу @inverse; @composition – композиція).
 * Використання: node tools/extract-code-facts.ts [корінь] > facts/code.json
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { Project, SyntaxKind, type ClassDeclaration, type SourceFile } from 'ts-morph';
import { type Facts, emptyFacts, assoc, normType, sortFacts, isMain } from './facts.ts';

const PROTOCOL: Record<string, string> = { 'http:': 'HTTP/JSON', 'https:': 'HTTPS', 'smtp:': 'SMTP', 'postgres:': 'SQL' };

interface ComposeService { environment?: Record<string, string>; labels?: Record<string, string> }

function containerDir(root: string, name: string): string | null {
  for (const d of [join(root, name), join(root, 'services', name)]) if (existsSync(join(d, 'src'))) return d;
  return null;
}

function firstClassName(sf: SourceFile): string {
  return sf.getClasses().find((c) => c.isExported())?.getName() ?? basename(sf.getFilePath(), '.ts');
}

export function extractCodeFacts(root: string): Facts {
  const f = emptyFacts();
  const compose = parseYaml(readFileSync(join(root, 'compose.yml'), 'utf8')) as { services: Record<string, ComposeService> };
  const services = compose.services;
  const project = new Project({ skipAddingFilesFromTsConfig: true, compilerOptions: { allowJs: false } });

  const resolveUrl = (container: string, varName: string, fallback?: string): { to: string; technology: string } | null => {
    const raw = services[container]?.environment?.[varName] ?? fallback;
    if (!raw) return null;
    const u = new URL(raw);
    const technology = PROTOCOL[u.protocol] ?? u.protocol.replace(':', '').toUpperCase();
    if (varName.startsWith('EXT_')) return { to: varName.slice(4, -4).toLowerCase(), technology };
    if (u.hostname in services) return { to: u.hostname, technology };
    return null;
  };

  // Контейнери бекенду
  for (const [name, svc] of Object.entries(services)) {
    f.containers.push({ name, technology: svc.labels?.['c4.technology'] ?? '' });
    for (const k of Object.keys(svc.environment ?? {})) if (/^EXT_.+_URL$/.test(k)) f.externals.push(k.slice(4, -4).toLowerCase());
    const dir = containerDir(root, name);
    if (!dir) continue;
    const files = readdirSync(join(dir, 'src')).filter((x) => x.endsWith('.ts') && x !== 'main.ts');
    const byFile = new Map<string, string>();
    const sources = files.map((x) => project.addSourceFileAtPath(join(dir, 'src', x)));
    for (const sf of sources) {
      const comp = firstClassName(sf);
      byFile.set(basename(sf.getFilePath()), comp);
      f.components.push({ container: name, name: comp });
    }
    for (const sf of sources) {
      const from = `${name}/${firstClassName(sf)}`;
      for (const imp of sf.getImportDeclarations()) {
        const spec = imp.getModuleSpecifierValue();
        if (spec.startsWith('./') && byFile.has(basename(spec))) {
          f.componentDeps.push({ from, to: `${name}/${byFile.get(basename(spec))}`, technology: '' });
        }
        if (spec === '@mcs/platform' && imp.getNamedImports().some((n) => n.getName() === 'Db')) {
          f.componentDeps.push({ from, to: 'db', technology: 'SQL' });
        }
      }
      for (const call of sf.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        if (call.getExpression().getText() !== 'env') continue;
        const [a, b] = call.getArguments().map((x) => x.asKind(SyntaxKind.StringLiteral)?.getLiteralValue());
        if (!a || !/_URL$/.test(a) || a === 'DATABASE_URL') continue;
        const dep = resolveUrl(name, a, b);
        if (dep && dep.to !== name) f.componentDeps.push({ from, ...dep });
      }
    }
  }

  // Фронтенди
  const feRoot = join(root, 'frontends');
  for (const name of existsSync(feRoot) ? readdirSync(feRoot) : []) {
    const pkgPath = join(feRoot, name, 'package.json');
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { 'x-technology'?: string };
    f.containers.push({ name, technology: pkg['x-technology'] ?? '' });
    const src = join(feRoot, name, 'src');
    if (existsSync(join(src, 'remotes.ts'))) {
      const sf = project.addSourceFileAtPath(join(src, 'remotes.ts'));
      for (const pa of sf.getDescendantsOfKind(SyntaxKind.PropertyAssignment)) {
        if (pa.getName() === 'container') {
          const v = pa.getInitializer()?.asKind(SyntaxKind.StringLiteral)?.getLiteralValue();
          if (v) f.containerDeps.push({ from: name, to: v, technology: 'Module Federation' });
        }
      }
    }
    if (existsSync(join(src, 'config.ts'))) {
      const sf = project.addSourceFileAtPath(join(src, 'config.ts'));
      for (const v of sf.getVariableDeclarations()) {
        const m = /^(.+)_URL$/.exec(v.getName());
        if (m) f.containerDeps.push({ from: name, to: m[1].toLowerCase().replaceAll('_', '-'), technology: 'HTTP/JSON' });
      }
    }
  }

  // Залежності між контейнерами, піднесені з компонентів
  for (const d of f.componentDeps) {
    const fromC = d.from.split('/')[0];
    const toC = d.to.includes('/') ? d.to.split('/')[0] : d.to;
    if (fromC !== toC) f.containerDeps.push({ from: fromC, to: toC, technology: d.technology });
  }

  // Класи
  const domainDir = join(root, 'packages', 'domain', 'src');
  const classes: ClassDeclaration[] = readdirSync(domainDir).filter((x) => x.endsWith('.ts') && x !== 'index.ts')
    .flatMap((x) => project.addSourceFileAtPath(join(domainDir, x)).getClasses());
  const names = new Set(classes.map((c) => c.getName()!));
  type End = { owner: string; target: string; mult: string; inverse?: string; composition: boolean };
  const ends: End[] = [];
  for (const c of classes) {
    const name = c.getName()!;
    const attributes: { name: string; type: string }[] = [];
    for (const p of c.getProperties()) {
      if (p.getName() === 'id') continue;
      const t = p.getTypeNode()?.getText() ?? 'unknown';
      const m = /^([A-Za-z]+)(\[\])?( \| null)?$/.exec(t);
      if (m && names.has(m[1])) {
        const tags = p.getJsDocs().flatMap((d) => d.getTags());
        const inv = tags.find((g) => g.getTagName() === 'inverse')?.getCommentText()?.trim();
        const inverse = inv?.split(/\s+/)[0];
        const composition = tags.some((g) => g.getTagName() === 'composition') || /@composition/.test(p.getJsDocs().map((d) => d.getText()).join(' '));
        ends.push({ owner: name, target: m[1], mult: m[2] ? '*' : m[3] ? '0..1' : '1', inverse, composition });
      } else {
        attributes.push({ name: p.getName(), type: normType(t) });
      }
    }
    f.classes.push({ name, abstract: c.isAbstract(), attributes });
    const base = c.getExtends()?.getExpression().getText();
    if (base && names.has(base)) f.generalizations.push({ child: name, parent: base });
  }
  const used = new Set<End>();
  for (const e of ends) {
    if (used.has(e)) continue;
    used.add(e);
    const opposite = ends.find((o) => !used.has(o) && o.owner === e.target && o.target === e.owner);
    if (opposite) used.add(opposite);
    const ownerMult = opposite?.mult ?? e.inverse ?? '?';
    const whole = e.composition ? e.owner : opposite?.composition ? opposite.owner : null;
    f.associations.push(assoc(e.owner, ownerMult, e.target, e.mult, whole ? `composition:${whole}` : 'association'));
  }
  return sortFacts(f);
}

if (isMain(import.meta.url)) {
  process.stdout.write(JSON.stringify(extractCodeFacts(process.argv[2] ?? '.'), null, 2) + '\n');
}
