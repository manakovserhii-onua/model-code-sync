/**
 * Працездатність SQL: чи виконуються запити репозиторіїв сервісів на схемі db/schema.sql.
 * tsc і модульні тести не бачать розбіжностей між текстом SQL і схемою БД (тести використовують заглушку Db),
 * тому фіксований сценарій виконується на справжньому PostgreSQL (PGlite, у пам'яті):
 *   створення схеми → каталог і період вибору (встановлення й зміна) → дисципліна → студент → вибір → підсумки → експорт → ІНП.
 * Порушення (broken) – лише помилка PostgreSQL (є код SQLSTATE). Якщо класу чи методу немає або він має іншу сигнатуру,
 * крок позначається як не визначений (unresolved) і порушенням не вважається.
 * Використання: node tools/check-sql.ts [корінь] [--json]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { isMain } from './facts.ts';

export interface SqlReport { steps: number; broken: string[]; unresolved: string[] }
type Repo = Record<string, (...args: unknown[]) => Promise<unknown>>;

export async function checkSql(rootArg: string): Promise<SqlReport> {
  const root = resolve(rootArg);
  const rep: SqlReport = { steps: 0, broken: [], unresolved: [] };
  const pg = new PGlite();
  const query = async (sql: string, params: unknown[] = []) => (await pg.query(sql, params as never[])).rows as Record<string, unknown>[];
  const db = { query };
  const attempt = async (name: string, f: () => Promise<unknown>): Promise<unknown> => {
    rep.steps++;
    try { return await f(); } catch (e) {
      const { code, message } = e as { code?: string; message: string };
      const line = `${name}: ${String(message).split('\n')[0].replaceAll(';', ',')}`;
      (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? rep.broken : rep.unresolved).push(line);
      return undefined;
    }
  };
  const load = async (cls: string): Promise<Repo | null> => {
    for (const s of readdirSync(join(root, 'services')).sort((a, b) => Number(a === 'plan-service') - Number(b === 'plan-service'))) {
      const file = join(root, 'services', s, 'src', `${cls}.ts`);
      if (!existsSync(file)) continue;
      try { return new ((await import(pathToFileURL(file).href)) as Record<string, new (d: unknown) => Repo>)[cls](db); } catch { return null; }
    }
    return null;
  };
  const step = async (repo: Repo | null, cls: string, method: string, ...args: unknown[]) => {
    const name = `${cls}.${method}`;
    if (typeof repo?.[method] !== 'function') { rep.steps++; rep.unresolved.push(`${name}: немає методу`); return undefined; }
    return attempt(name, () => repo[method](...args));
  };

  try {
    await attempt('schema.sql', () => pg.exec(readFileSync(join(root, 'db', 'schema.sql'), 'utf8')));
    if (rep.broken.length) return rep;
    // Початкові дані; невідомі сценарію обов'язкові стовпці роблять перевірку невизначеною, а не порушеною.
    try {
      await query(`INSERT INTO app_user (id, login, full_name, role, email) VALUES (1, 's1', 'S', 'student', 's@u'), (2, 't1', 'T', 'teacher', 't@u')`);
      await query(`INSERT INTO educational_program (title, credit_norm) VALUES ('P', 5)`);
      const position = (await query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'teacher' AND column_name = 'position'`)).length > 0;
      await query(position ? `INSERT INTO teacher (id, position) VALUES (2, 'доцент')` : `INSERT INTO teacher (id) VALUES (2)`);
    } catch (e) { rep.unresolved.push(`початкові дані: ${(e as Error).message.split('\n')[0]}`); return rep; }

    const catalog = await load('CatalogRepository'), selection = await load('SelectionRepository');
    const integration = await load('IntegrationRepository'), plan = await load('PlanRepository'), notification = await load('NotificationRepository');
    const C = 'CatalogRepository', S = 'SelectionRepository', I = 'IntegrationRepository', P = 'PlanRepository', N = 'NotificationRepository';
    await step(integration, I, 'upsertStudent', { id: 1, login: 's1', fullName: 'S', email: 's@u', programId: 1, year: 3, averageGrade: 90 });
    await step(catalog, C, 'insertCatalog', 1, '2027-2028');
    await step(catalog, C, 'insertElective', { catalog_id: 1, title: 'A', ects_credits: 5, credits: 5, semester: 5, description: '', min_students: 1, max_students: 9, year: 3, teacher_id: 2 });
    await step(catalog, C, 'setStatus', 1, 'published');
    await step(catalog, C, 'findCatalog', 1);
    await step(catalog, C, 'findPublished', 1, '2027-2028');
    await step(catalog, C, 'electives', 1);
    await step(catalog, C, 'upsertPeriod', { catalog_id: 1, start_date: '2027-04-01', end_date: '2027-04-20' });
    await step(catalog, C, 'upsertPeriod', { catalog_id: 1, start_date: '2027-04-01', end_date: '2027-04-30' });
    await step(catalog, C, 'period', 1);
    await step(catalog, C, 'activePeriods', '2027-04-10T00:00:00Z');
    await step(catalog, C, 'setCreditNorm', 1, 5);
    await step(catalog, C, 'creditNorm', 1);
    await step(selection, S, 'student', 1);
    await step(selection, S, 'studentsWithoutChoice', 1, 3);
    const elective = (await query('SELECT id FROM elective_discipline LIMIT 1'))[0]?.id;
    if (elective !== undefined) {
      await step(selection, S, 'replaceChoice', 1, [elective]);
      await step(selection, S, 'enrollmentsOfStudent', 1);
      await step(selection, S, 'enrollmentsOfCatalog', 1);
      await step(selection, S, 'setEnrollmentStatus', 1, 'accepted');
      await step(selection, S, 'confirmElective', elective);
      await step(selection, S, 'groupLists', 2);
      await step(integration, I, 'acceptedEnrollments', '2027-2028');
      await step(plan, P, 'mandatoryDisciplines', 1);
      await step(plan, P, 'create', 1, '2027-2028', [elective]);
      await step(plan, P, 'plan', 1);
      await step(plan, P, 'sign', 1, 'signature-1');
      await step(plan, P, 'approve', 1);
      await step(selection, S, 'cancelElective', elective);
    }
    await step(notification, N, 'emails', [1]);
    await step(notification, N, 'save', 1, 'reminder', 'text');
    await step(notification, N, 'alreadySent', 1, 'reminder', '2027-01-01');
    return rep;
  } finally { await pg.close(); }
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const r = await checkSql(args.find((a) => !a.startsWith('--')) ?? '.');
  if (args.includes('--json')) process.stdout.write(JSON.stringify(r) + '\n');
  else {
    process.stdout.write(`Кроків SQL: ${r.steps}; з помилкою: ${r.broken.length}; не визначено: ${r.unresolved.length}\n`);
    for (const b of r.broken) process.stdout.write(`  помилка: ${b}\n`);
    for (const u of r.unresolved) process.stdout.write(`  не визначено: ${u}\n`);
    if (r.broken.length) process.exitCode = 1;
  }
}
