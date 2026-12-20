import { callJson, env } from '@mcs/platform';
import type { IntegrationRepository, ContingentStudent } from './IntegrationRepository.ts';

/** Імпорт студентів, освітніх програм і середніх балів з бази контингенту без ручного введення (UC17, FR-19). */
export class ContingentImporter {
  private baseUrl = env('EXT_CONTINGENT_URL', 'https://contingent.university.local/api/');
  private repo: IntegrationRepository;
  constructor(repo: IntegrationRepository) { this.repo = repo; }

  async run(): Promise<number> {
    const students = await callJson<ContingentStudent[]>(this.baseUrl, 'students?status=active');
    for (const s of students) await this.repo.upsertStudent(s);
    return students.length;
  }
}
