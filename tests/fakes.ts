import type { Db } from '@mcs/platform';

/** Db-заглушка: повертає задані відповіді за фрагментом SQL і запам'ятовує всі запити. */
export function fakeDb(answers: [fragment: string, rows: unknown[]][] = []): Db & { log: [string, unknown[]][] } {
  const log: [string, unknown[]][] = [];
  return {
    log,
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      log.push([sql, params]);
      const hit = answers.find(([f]) => sql.includes(f));
      return (hit ? hit[1] : []) as T[];
    },
  };
}
