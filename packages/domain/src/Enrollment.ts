import type { Student } from './Student.ts';
import type { ElectiveDiscipline } from './ElectiveDiscipline.ts';
import type { StudyGroup } from './StudyGroup.ts';

export type EnrollmentStatus = 'submitted' | 'accepted' | 'rejected' | 'cancelled';

/** Запис студента на вибіркову дисципліну (FR-07, FR-09). */
export class Enrollment {
  id!: number;
  enrolledAt!: Date;
  status!: EnrollmentStatus;
  student!: Student;
  discipline!: ElectiveDiscipline;
  /** @inverse * */
  group!: StudyGroup | null;
}
