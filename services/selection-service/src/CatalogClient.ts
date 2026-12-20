import { callJson, env } from '@mcs/platform';

export interface PublishedElective {
  id: number; title: string; ects_credits: number; semester: number; year: number; status: string;
  min_students: number; max_students: number;
}
export interface PublishedCatalog {
  catalog: { id: number; academic_year: string };
  electives: PublishedElective[];
  period?: { start_date: string; end_date: string };
  creditNorm?: number;
}

/** Читає опубліковані каталоги з catalog-service. */
export class CatalogClient {
  private baseUrl = env('CATALOG_URL', 'http://catalog-service:8081');

  published(programId: number, academicYear: string): Promise<PublishedCatalog> {
    return callJson(this.baseUrl, `/programs/${programId}/catalogs/${academicYear}/published`);
  }
}
