import type { Db } from '@mcs/platform';

export interface ContingentStudent { id: number; login: string; fullName: string; email: string; programId: number; year: number; averageGrade: number }

export class IntegrationRepository {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async upsertStudent(s: ContingentStudent): Promise<void> {
    await this.db.query(
      `INSERT INTO app_user (id, login, full_name, role, email) VALUES ($1, $2, $3, 'student', $4)
       ON CONFLICT (id) DO UPDATE SET login = $2, full_name = $3, email = $4`, [s.id, s.login, s.fullName, s.email]);
    await this.db.query(
      `INSERT INTO student (id, program_id, year, average_grade) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET program_id = $2, year = $3, average_grade = $4`, [s.id, s.programId, s.year, s.averageGrade]);
  }

  acceptedEnrollments(academicYear: string): Promise<{ student_login: string; elective_title: string; semester: number; group_number: string | null }[]> {
    return this.db.query(
      `SELECT u.login AS student_login, d.title AS elective_title, d.semester, g.number AS group_number
         FROM enrollment e JOIN app_user u ON u.id = e.student_id JOIN elective_discipline d ON d.id = e.elective_id
         JOIN discipline_catalog c ON c.id = d.catalog_id LEFT JOIN study_group g ON g.id = e.group_id
       WHERE e.status = 'accepted' AND c.academic_year = $1 ORDER BY d.title, u.login`, [academicYear]);
  }
}
