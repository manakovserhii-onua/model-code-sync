/**
 * Узгодженість HTTP-викликів: чи є для кожного виклику між контейнерами маршрут у цільовому сервісі.
 * Факти «код – модель» описують лише структуру; ця перевірка виявляє структурно правильний код, який під час роботи дасть 404.
 *   маршрути – виклики .on('МЕТОД', '/шлях', …) у файлах, досяжних з <контейнер>/src/main.ts за імпортами значень
 *     (import type не рахується): маршрут класу, який у main.ts не підключено, під час роботи не існує;
 *   виклики – callJson(база, шлях, { method }) і fetch(new URL(шлях, база), { method }); база – env('X_URL') напряму, через
 *     властивість класу або змінну (адреса з compose.yml чи значення за замовчуванням); зовнішні системи не перевіряються;
 *   шлюз – кожен префікс таблиці ['/api/…', env('X_URL')] має хоча б один маршрут у цільовому сервісі;
 *   фронтенди – call(…, 'МЕТОД', '/шлях', …): шлях '/api' + шлях зіставляється з таблицею шлюзу, далі – з маршрутами сервісу.
 * Вставка ${…} відповідає лише параметру маршруту (:id). Виклики, адресу чи шлях яких не визначено статично, рахуються окремо.
 * Використання: node tools/check-routes.ts [корінь]
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { Node, Project, SyntaxKind, type CallExpression, type SourceFile } from 'ts-morph';
import { isMain } from './facts.ts';

export interface RouteReport { calls: number; broken: string[]; unresolved: string[] }

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const ANY = '\u0000';
interface Route { method: string; parts: string[] }

const segments = (path: string) => path.split('?')[0].split('/').filter(Boolean);
const show = (path: string) => path.split('?')[0].replaceAll(ANY, '{…}');

/** Статичне значення рядкового виразу; вставки замінюються на ANY; null – значення не визначено. */
function literal(n: Node | undefined): string | null {
  if (!n) return null;
  if (Node.isStringLiteral(n) || Node.isNoSubstitutionTemplateLiteral(n)) return n.getLiteralValue();
  if (Node.isTemplateExpression(n)) return n.getHead().getLiteralText() + n.getTemplateSpans().map((s) => ANY + s.getLiteral().getLiteralText()).join('');
  if (Node.isParenthesizedExpression(n)) return literal(n.getExpression());
  if (Node.isBinaryExpression(n) && n.getOperatorToken().getText() === '+') {
    const a = literal(n.getLeft()), b = literal(n.getRight());
    return a === null && b === null ? null : (a ?? ANY) + (b ?? ANY);
  }
  return null;
}

function matches(r: Route, method: string, parts: string[]): boolean {
  return r.method === method && r.parts.length === parts.length
    && r.parts.every((p, i) => p.startsWith(':') || (!parts[i].includes(ANY) && p === parts[i]));
}

/** Виклик env('X_URL', …), який задає вираз бази: сам вираз, властивість this.x або змінна. */
function envCall(n: Node | undefined): CallExpression | null {
  if (!n) return null;
  if (Node.isCallExpression(n) && n.getExpression().getText() === 'env') return n;
  if (Node.isNewExpression(n)) return envCall(n.getArguments()[0]);
  const name = Node.isPropertyAccessExpression(n) && n.getExpression().getText() === 'this' ? n.getName() : Node.isIdentifier(n) ? n.getText() : null;
  if (!name) return null;
  const sf = n.getSourceFile();
  for (const p of sf.getDescendantsOfKind(SyntaxKind.PropertyDeclaration)) if (p.getName() === name && p.getInitializer()) return envCall(p.getInitializer());
  for (const b of sf.getDescendantsOfKind(SyntaxKind.BinaryExpression)) {
    if (b.getOperatorToken().getText() === '=' && b.getLeft().getText() === `this.${name}`) return envCall(b.getRight());
  }
  const v = sf.getVariableDeclarations().find((x) => x.getName() === name) ?? sf.getDescendantsOfKind(SyntaxKind.VariableDeclaration).find((x) => x.getName() === name);
  return v ? envCall(v.getInitializer()) : null;
}

function methodOf(init: Node | undefined): string | null {
  if (!init) return 'GET';
  if (!Node.isObjectLiteralExpression(init)) return null;
  const p = init.getProperty('method');
  if (!p) return 'GET';
  return Node.isPropertyAssignment(p) ? literal(p.getInitializer()) : null;
}

/** Файли, які завантажуються під час запуску: main.ts і все, що досяжне з нього за відносними імпортами значень. */
function reachable(project: Project, main: string): SourceFile[] {
  const seen = new Set<string>(), queue = [main], out: SourceFile[] = [];
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    if (seen.has(path)) continue;
    seen.add(path);
    const sf = project.addSourceFileAtPathIfExists(path);
    if (!sf) continue;
    out.push(sf);
    const specs = [
      ...sf.getImportDeclarations().filter((d) => !d.isTypeOnly() && !(d.getNamedImports().length > 0 && !d.getDefaultImport() && d.getNamedImports().every((n) => n.isTypeOnly()))),
      ...sf.getExportDeclarations().filter((d) => !d.isTypeOnly()),
    ].map((d) => d.getModuleSpecifierValue());
    for (const spec of specs) if (spec?.startsWith('.')) queue.push(join(dirname(path), spec));
  }
  return out;
}

export function checkRoutes(root: string): RouteReport {
  const services = (parseYaml(readFileSync(join(root, 'compose.yml'), 'utf8')) as { services: Record<string, { environment?: Record<string, string> }> }).services;
  const project = new Project({ skipAddingFilesFromTsConfig: true });
  const load = (dir: string): SourceFile[] => readdirSync(join(dir, 'src')).filter((x) => x.endsWith('.ts')).map((x) => project.addSourceFileAtPath(join(dir, 'src', x)));
  const code = new Map<string, SourceFile[]>(), running = new Map<string, SourceFile[]>();
  for (const name of Object.keys(services)) {
    const dir = [join(root, name), join(root, 'services', name)].find((d) => existsSync(join(d, 'src')));
    if (dir) { code.set(name, load(dir)); running.set(name, reachable(project, join(dir, 'src', 'main.ts'))); }
  }

  const routes = new Map<string, Route[]>();
  for (const [name, files] of running) {
    const list: Route[] = [];
    for (const sf of files) for (const c of sf.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const e = c.getExpression();
      if (!Node.isPropertyAccessExpression(e) || e.getName() !== 'on') continue;
      const [m, p] = c.getArguments().map((a) => literal(a));
      if (m && p && METHODS.has(m) && p.startsWith('/')) list.push({ method: m, parts: segments(p) });
    }
    routes.set(name, list);
  }

  const rep: RouteReport = { calls: 0, broken: [], unresolved: [] };
  /** Контейнер за викликом env: ім'я сервісу, 'external' або null (не визначено). */
  const target = (container: string, call: CallExpression | null): string | null => {
    const [v, fallback] = call?.getArguments().map((a) => literal(a)) ?? [];
    if (!v) return null;
    if (v.startsWith('EXT_') || v === 'DATABASE_URL') return 'external';
    const raw = services[container]?.environment?.[v] ?? fallback;
    if (!raw || !URL.canParse(raw)) return null;
    const host = new URL(raw).hostname;
    return code.has(host) ? host : null;
  };
  const check = (from: string, to: string, method: string, path: string) => {
    rep.calls++;
    if (!routes.get(to)!.some((r) => matches(r, method, segments(path)))) rep.broken.push(`${from} -> ${to}: ${method} ${show(path)}`);
  };

  const table: { prefix: string; to: string }[] = [];
  for (const [name, files] of code) for (const sf of files) {
    const from = `${name}/${sf.getBaseNameWithoutExtension()}`;
    for (const c of sf.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const fn = c.getExpression().getText(), a = c.getArguments();
      let base: Node | undefined, path: Node | undefined;
      if (fn === 'callJson') [base, path] = a;
      else if (fn === 'fetch' && Node.isNewExpression(a[0]) && a[0].getExpression().getText() === 'URL' && a[0].getArguments().length === 2) [path, base] = a[0].getArguments();
      else continue;
      const to = target(name, envCall(base));
      if (to === 'external') continue;
      const p = literal(path), m = methodOf(fn === 'callJson' ? a[2] : a[1]);
      if (!to || p === null || !m) { rep.unresolved.push(`${from}: ${fn}(${a.map((x) => x.getText().slice(0, 40)).join(', ')})`); continue; }
      check(from, to, m, p);
    }
    for (const arr of sf.getDescendantsOfKind(SyntaxKind.ArrayLiteralExpression)) {
      const [p, e] = arr.getElements();
      const prefix = literal(p), call = arr.getElements().length === 2 ? envCall(e) : null;
      if (!prefix?.startsWith('/api/') || !call) continue;
      const to = target(name, call);
      if (!to || to === 'external') { rep.unresolved.push(`${from}: ${arr.getText().slice(0, 80)}`); continue; }
      table.push({ prefix, to });
      const want = segments(prefix.slice(4));
      rep.calls++;
      if (!routes.get(to)!.some((r) => want.every((s, i) => r.parts[i] === s))) rep.broken.push(`${from} -> ${to}: ${prefix}/*`);
    }
  }

  const fe = join(root, 'frontends');
  for (const name of existsSync(fe) ? readdirSync(fe) : []) {
    if (!existsSync(join(fe, name, 'src'))) continue;
    for (const sf of load(join(fe, name))) for (const c of sf.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const args = c.getArguments().map((a) => literal(a));
      const i = args.findIndex((x, k) => x !== null && METHODS.has(x) && !!args[k + 1]?.startsWith('/'));
      if (i < 0) continue;
      const method = args[i]!, path = args[i + 1]!;
      const full = `/api${path}`.split('?')[0];
      const row = table.find((t) => full === t.prefix || full.startsWith(t.prefix + '/'));
      if (row) check(`${name}/${sf.getBaseNameWithoutExtension()}`, row.to, method, path);
      else { rep.calls++; rep.broken.push(`${name}/${sf.getBaseNameWithoutExtension()} -> gateway: ${method} ${show(full)}`); }
    }
  }
  return rep;
}

if (isMain(import.meta.url)) {
  const r = checkRoutes(process.argv[2] ?? '.');
  process.stdout.write(`Викликів: ${r.calls}; без маршруту: ${r.broken.length}; не визначено: ${r.unresolved.length}\n`);
  for (const b of r.broken) process.stdout.write(`  без маршруту: ${b}\n`);
  for (const u of r.unresolved) process.stdout.write(`  не визначено: ${u}\n`);
  if (r.broken.length) process.exitCode = 1;
}
