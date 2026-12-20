import type { Db } from '@mcs/platform';
import type { EnrollmentStatus } from '@mcs/domain';

export interface StudentRow { id: number; program_id: number; year: number; average_grade: number; email: string }
export interface EnrollmentRow { id: number; student_id: number; elective_id: number; status: EnrollmentStatus; enrolled_at: string; group_id: number | null }

export class SelectionRepository {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async student(id: number): Promise<StudentRow | undefined> {
    return (await this.db.query<StudentRow>(
      'SELECT s.id, s.program_id, s.year, s.average_grade, u.email FROM student s JOIN app_user u ON u.id = s.id WHERE s.id = $1', [id]))[0];
  }

  enrollmentsOfStudent(studentId: number): Promise<EnrollmentRow[]> {
    return this.db.query<EnrollmentRow>('SELECT * FROM enrollment WHERE student_id = $1', [studentId]);
  }

  enrollmentsOfCatalog(catalogId: number): Promise<(EnrollmentRow & { average_grade: number })[]> {
    return this.db.query(
      `SELECT e.*, s.average_grade FROM enrollment e
         JOIN elective_discipline d ON d.id = e.elective_id JOIN student s ON s.id = e.student_id
       WHERE d.catalog_id = $1`, [catalogId]);
  }

  async replaceChoice(studentId: number, electiveIds: number[]): Promise<void> {
    await this.db.query(`DELETE FROM enrollment WHERE student_id = $1 AND status = 'submitted'`, [studentId]);
    for (const id of electiveIds) {
      await this.db.query(
        `INSERT INTO enrollment (student_id, elective_id, status, enrolled_at) VALUES ($1, $2, 'submitted', now())`, [studentId, id]);
    }
  }

  async setEnrollmentStatus(id: number, status: EnrollmentStatus): Promise<void> {
    await this.db.query('UPDATE enrollment SET status = $2 WHERE id = $1', [id, status]);
  }

  async cancelElective(electiveId: number): Promise<void> {
    await this.db.query(`UPDATE elective_discipline SET status = 'cancelled' WHERE id = $1`, [electiveId]);
  }

  async confirmElective(electiveId: number): Promise<void> {
    await this.db.query(`UPDATE elective_discipline SET status = 'confirmed' WHERE id = $1`, [electiveId]);
  }

  studentsWithoutChoice(programId: number, year: number): Promise<StudentRow[]> {
    return this.db.query<StudentRow>(
      `SELECT s.id, s.program_id, s.year, s.average_grade, u.email FROM student s JOIN app_user u ON u.id = s.id
       WHERE s.program_id = $1 AND s.year = $2 AND NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.student_id = s.id)`,
      [programId, year]);
  }

  groupLists(teacherId: number): Promise<{ elective_id: number; group_number: string | null; student_id: number; full_name: string }[]> {
    return this.db.query(
      `SELECT e.elective_id, g.number AS group_number, e.student_id, u.full_name FROM enrollment e
         JOIN elective_discipline d ON d.id = e.elective_id JOIN app_user u ON u.id = e.student_id
         LEFT JOIN study_group g ON g.id = e.group_id
       WHERE d.teacher_id = $1 AND e.status = 'accepted' ORDER BY e.elective_id, g.number, u.full_name`, [teacherId]);
  }
}
