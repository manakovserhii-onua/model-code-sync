import { callJson, env } from '@mcs/platform';
import type { NotificationService } from './NotificationService.ts';

export const REMINDER_DAYS_BEFORE_END = 3;
const DAY = 86_400_000;

/** Щоденна перевірка: за три дні до завершення періоду вибору – нагадування студентам без вибору (UC12). */
export class ReminderScheduler {
  private catalogUrl = env('CATALOG_URL', 'http://catalog-service:8081');
  private selectionUrl = env('SELECTION_URL', 'http://selection-service:8082');
  private service: NotificationService;
  constructor(service: NotificationService) { this.service = service; }

  static isReminderDay(endDate: Date, now: Date): boolean {
    const days = Math.floor((Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / DAY);
    return days === REMINDER_DAYS_BEFORE_END;
  }

  async tick(now = new Date()): Promise<number> {
    let sent = 0;
    const periods = await callJson<{ program_id: number; academic_year: string; end_date: string }[]>(this.catalogUrl, '/periods/active');
    for (const p of periods) {
      if (!ReminderScheduler.isReminderDay(new Date(p.end_date), now)) continue;
      for (const course of [1, 2, 3, 4]) {
        const students = await callJson<{ id: number }[]>(this.selectionUrl, `/selection/programs/${p.program_id}/without-choice?course=${course}`);
        sent += await this.service.reminder(students.map((s) => s.id), p.end_date, new Date(now.getTime() - DAY).toISOString());
      }
    }
    return sent;
  }

  start(): void {
    setInterval(() => { this.tick().catch((e) => console.error('reminder tick failed:', e)); }, DAY / 24);
  }
}
