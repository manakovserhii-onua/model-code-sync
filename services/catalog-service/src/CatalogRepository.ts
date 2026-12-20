import type { Db } from '@mcs/platform';
import type { CatalogStatus } from '@mcs/domain';

export interface CatalogRow { id: number; program_id: number; academic_year: string; status: CatalogStatus }
export interface ElectiveRow {
  id: number; catalog_id: number; title: string; ects_credits: number; semester: number; description: string;
  min_students: number; max_students: number; year: number; status: string; teacher_id: number;
}
export interface PeriodRow { catalog_id: number; start_date: string; end_date: string }

export class CatalogRepository {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async findCatalog(id: number): Promise<CatalogRow | undefined> {
    return (await this.db.query<CatalogRow>('SELECT * FROM discipline_catalog WHERE id = $1', [id]))[0];
  }

  async findPublished(programId: number, academicYear: string): Promise<CatalogRow | undefined> {
    return (await this.db.query<CatalogRow>(
      `SELECT * FROM discipline_catalog WHERE program_id = $1 AND academic_year = $2 AND status = 'published'`,
      [programId, academicYear]))[0];
  }

  async insertCatalog(programId: number, academicYear: string): Promise<CatalogRow> {
    return (await this.db.query<CatalogRow>(
      `INSERT INTO discipline_catalog (program_id, academic_year, status) VALUES ($1, $2, 'draft') RETURNING *`,
      [programId, academicYear]))[0];
  }

  async setStatus(id: number, status: CatalogStatus): Promise<void> {
    await this.db.query('UPDATE discipline_catalog SET status = $2 WHERE id = $1', [id, status]);
  }

  async electives(catalogId: number): Promise<ElectiveRow[]> {
    return this.db.query<ElectiveRow>('SELECT * FROM elective_discipline WHERE catalog_id = $1 ORDER BY id', [catalogId]);
  }

  async insertElective(e: Omit<ElectiveRow, 'id' | 'status'>): Promise<ElectiveRow> {
    return (await this.db.query<ElectiveRow>(
      `INSERT INTO elective_discipline (catalog_id, title, ects_credits, semester, description, min_students,
         max_students, year, status, teacher_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'offered', $9) RETURNING *`,
      [e.catalog_id, e.title, e.ects_credits, e.semester, e.description, e.min_students, e.max_students, e.year, e.teacher_id]))[0];
  }

  async upsertPeriod(p: PeriodRow): Promise<void> {
    await this.db.query(
      `INSERT INTO selection_period (catalog_id, start_date, end_date) VALUES ($1, $2, $3)
       ON CONFLICT (catalog_id) DO UPDATE SET start_date = $2, end_date = $3`,
      [p.catalog_id, p.start_date, p.end_date]);
  }

  async period(catalogId: number): Promise<PeriodRow | undefined> {
    return (await this.db.query<PeriodRow>('SELECT * FROM selection_period WHERE catalog_id = $1', [catalogId]))[0];
  }

  activePeriods(now: string): Promise<{ program_id: number; academic_year: string; end_date: string }[]> {
    return this.db.query(
      `SELECT c.program_id, c.academic_year, p.end_date FROM selection_period p
         JOIN discipline_catalog c ON c.id = p.catalog_id
       WHERE c.status = 'published' AND p.start_date <= $1 AND p.end_date >= $1`, [now]);
  }

  async setCreditNorm(programId: number, creditNorm: number): Promise<void> {
    await this.db.query('UPDATE educational_program SET credit_norm = $2 WHERE id = $1', [programId, creditNorm]);
  }

  async creditNorm(programId: number): Promise<number | undefined> {
    return (await this.db.query<{ credit_norm: number }>('SELECT credit_norm FROM educational_program WHERE id = $1', [programId]))[0]?.credit_norm;
  }
}
