import type { Db } from '@mcs/platform';
import type { NotificationType } from '@mcs/domain';

export class NotificationRepository {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async emails(studentIds: number[]): Promise<{ id: number; email: string }[]> {
    if (studentIds.length === 0) return [];
    return this.db.query('SELECT id, email FROM app_user WHERE id = ANY($1)', [studentIds]);
  }

  async save(studentId: number, type: NotificationType, text: string): Promise<void> {
    await this.db.query('INSERT INTO notification (student_id, type, text, sent_at) VALUES ($1, $2, $3, now())', [studentId, type, text]);
  }

  async alreadySent(studentId: number, type: NotificationType, since: string): Promise<boolean> {
    return (await this.db.query('SELECT 1 FROM notification WHERE student_id = $1 AND type = $2 AND sent_at >= $3', [studentId, type, since])).length > 0;
  }
}
