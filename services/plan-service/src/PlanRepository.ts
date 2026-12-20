import type { Db } from '@mcs/platform';
import type { PlanStatus } from '@mcs/domain';

export interface PlanRow { id: number; student_id: number; academic_year: string; status: PlanStatus; signed_at: string | null; approved_at: string | null }

export class PlanRepository {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async plan(id: number): Promise<PlanRow | undefined> {
    return (await this.db.query<PlanRow>('SELECT * FROM individual_study_plan WHERE id = $1', [id]))[0];
  }

  mandatoryDisciplines(studentId: number): Promise<{ id: number }[]> {
    return this.db.query(
      `SELECT d.id FROM mandatory_discipline d JOIN student s ON s.program_id = d.program_id AND s.year = d.year WHERE s.id = $1`,
      [studentId]);
  }

  async create(studentId: number, academicYear: string, disciplineIds: number[]): Promise<PlanRow> {
    const plan = (await this.db.query<PlanRow>(
      `INSERT INTO individual_study_plan (student_id, academic_year, status) VALUES ($1, $2, 'formed') RETURNING *`,
      [studentId, academicYear]))[0];
    for (const d of disciplineIds) await this.db.query('INSERT INTO plan_discipline (plan_id, discipline_id) VALUES ($1, $2)', [plan.id, d]);
    return plan;
  }

  async sign(id: number): Promise<void> {
    await this.db.query(`UPDATE individual_study_plan SET status = 'signed', signed_at = now() WHERE id = $1`, [id]);
  }

  async approve(id: number): Promise<void> {
    await this.db.query(`UPDATE individual_study_plan SET status = 'approved', approved_at = now() WHERE id = $1`, [id]);
  }
}
