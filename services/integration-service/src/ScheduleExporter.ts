import { env } from '@mcs/platform';
import type { IntegrationRepository } from './IntegrationRepository.ts';

const csvCell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;

/** Експорт результатів вибору у CSV для системи складання розкладу (UC18, FR-20). */
export class ScheduleExporter {
  private url = env('EXT_SCHEDULE_URL', 'https://schedule.university.local/import/electives');
  private repo: IntegrationRepository;
  constructor(repo: IntegrationRepository) { this.repo = repo; }

  async toCsv(academicYear: string): Promise<string> {
    const rows = await this.repo.acceptedEnrollments(academicYear);
    const head = 'student_login;elective;semester;group';
    return [head, ...rows.map((r) => [r.student_login, r.elective_title, r.semester, r.group_number].map(csvCell).join(';'))].join('\n');
  }

  async push(academicYear: string): Promise<number> {
    const csv = await this.toCsv(academicYear);
    const res = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'text/csv; charset=utf-8' }, body: csv });
    if (!res.ok) throw new Error(`schedule system answered HTTP ${res.status}`);
    return csv.split('\n').length - 1;
  }
}
