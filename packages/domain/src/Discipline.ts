import type { IndividualStudyPlan } from './IndividualStudyPlan.ts';

/** Навчальна дисципліна (абстрактна). */
export abstract class Discipline {
  id!: number;
  title!: string;
  ectsCredits!: number;
  semester!: number;
  plans!: IndividualStudyPlan[];
}
