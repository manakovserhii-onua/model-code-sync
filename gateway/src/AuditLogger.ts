import type { Db } from '@mcs/platform';

/** Журналювання змін вибору та рішень деканату з часом і користувачем (NFR-04). */
export class AuditLogger {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  static isChange(method: string): boolean {
    return method === 'POST' || method === 'PUT' || method === 'DELETE';
  }

  async record(userId: number, method: string, path: string): Promise<void> {
    await this.db.query('INSERT INTO audit_record (user_id, time, action, entity) VALUES ($1, now(), $2, $3)', [userId, method, path]);
  }
}
