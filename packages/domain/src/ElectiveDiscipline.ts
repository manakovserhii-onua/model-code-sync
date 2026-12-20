import { Discipline } from './Discipline.ts';
import type { Teacher } from './Teacher.ts';
import type { StudyGroup } from './StudyGroup.ts';
import type { Enrollment } from './Enrollment.ts';
import type { EducationalProgram } from './EducationalProgram.ts';

export type ElectiveStatus = 'offered' | 'confirmed' | 'cancelled';

/** Вибіркова дисципліна каталогу (FR-02). */
export class ElectiveDiscipline extends Discipline {
  description!: string;
  minStudents!: number;
  maxStudents!: number;
  year!: number;
  status!: ElectiveStatus;
  teacher!: Teacher;
  /** @inverse 1 */
  groups!: StudyGroup[];
  enrollments!: Enrollment[];
  /** @inverse * */
  programs!: EducationalProgram[];
}
