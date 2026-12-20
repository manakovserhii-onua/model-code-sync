import type { SelectionRepository } from './SelectionRepository.ts';
import type { CatalogClient } from './CatalogClient.ts';

/** Статистика вибору для деканату (UC11, FR-14) і списки груп для викладача (UC16, FR-18). */
export class StatisticsService {
  private repo: SelectionRepository;
  private catalogs: CatalogClient;
  constructor(repo: SelectionRepository, catalogs: CatalogClient) { this.repo = repo; this.catalogs = catalogs; }

  async summary(programId: number, academicYear: string, year: number) {
    const pub = await this.catalogs.published(programId, academicYear);
    const rows = await this.repo.enrollmentsOfCatalog(pub.catalog.id);
    const counts = pub.electives.map((e) => ({ electiveId: e.id, title: e.title,
      students: rows.filter((r) => r.elective_id === e.id && r.status !== 'cancelled').length }));
    const withoutChoice = await this.repo.studentsWithoutChoice(programId, year);
    return { counts, withoutChoice: withoutChoice.map((s) => s.id) };
  }

  studentsWithoutChoice(programId: number, year: number) {
    return this.repo.studentsWithoutChoice(programId, year);
  }

  groupLists(teacherId: number) {
    return this.repo.groupLists(teacherId);
  }
}
