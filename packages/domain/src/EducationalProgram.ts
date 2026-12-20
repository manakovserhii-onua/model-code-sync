import type { DisciplineCatalog } from './DisciplineCatalog.ts';

/** Освітня програма; норму кредитів налаштовує адміністратор (FR-23). */
export class EducationalProgram {
  id!: number;
  title!: string;
  creditNorm!: number;
  catalogs!: DisciplineCatalog[];
}
