import type { EducationalProgram } from './EducationalProgram.ts';
import type { ElectiveDiscipline } from './ElectiveDiscipline.ts';
import type { SelectionPeriod } from './SelectionPeriod.ts';

export type CatalogStatus = 'draft' | 'approved' | 'published' | 'archived';

/** Каталог вибіркових дисциплін на навчальний рік (FR-01-FR-04, FR-21). */
export class DisciplineCatalog {
  id!: number;
  academicYear!: string;
  status!: CatalogStatus;
  program!: EducationalProgram;
  /** @composition @inverse 1 */
  electives!: ElectiveDiscipline[];
  /** @inverse 1 */
  selectionPeriod!: SelectionPeriod;
}
