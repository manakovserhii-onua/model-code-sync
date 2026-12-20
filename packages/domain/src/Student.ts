import { User } from './User.ts';
import type { EducationalProgram } from './EducationalProgram.ts';
import type { Enrollment } from './Enrollment.ts';
import type { IndividualStudyPlan } from './IndividualStudyPlan.ts';
import type { Notification } from './Notification.ts';

/** Студент; дані надходять із бази контингенту (FR-19). */
export class Student extends User {
  year!: number;
  averageGrade!: number;
  /** @inverse * */
  program!: EducationalProgram;
  enrollments!: Enrollment[];
  plans!: IndividualStudyPlan[];
  /** @inverse 1 */
  notifications!: Notification[];
}
