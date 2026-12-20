import type { Student } from './Student.ts';
import type { Discipline } from './Discipline.ts';

export type PlanStatus = 'formed' | 'signed' | 'approved';

/** Індивідуальний навчальний план (FR-16, FR-17, FR-24). */
export class IndividualStudyPlan {
  id!: number;
  academicYear!: string;
  status!: PlanStatus;
  signedAt!: Date | null;
  approvedAt!: Date | null;
  student!: Student;
  disciplines!: Discipline[];
}
