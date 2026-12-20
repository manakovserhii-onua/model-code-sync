import { HttpError } from '@mcs/platform';
import type { CatalogStatus } from '@mcs/domain';
import type { CatalogRepository, ElectiveRow } from './CatalogRepository.ts';

const NEXT: Record<CatalogStatus, CatalogStatus | null> = {
  draft: 'approved', approved: 'published', published: 'archived', archived: null,
};

/** Життєвий цикл каталогу: формування → погодження → публікація → архів (UC01-UC03, UC08, UC20, UC21). */
export class CatalogService {
  private repo: CatalogRepository;
  constructor(repo: CatalogRepository) { this.repo = repo; }

  createCatalog(programId: number, academicYear: string) {
    return this.repo.insertCatalog(programId, academicYear);
  }

  async addElective(catalogId: number, e: Omit<ElectiveRow, 'id' | 'status' | 'catalog_id'>) {
    const c = await this.requireCatalog(catalogId);
    if (c.status !== 'draft') throw new HttpError(409, 'only a draft catalog can be edited');
    if (e.min_students > e.max_students) throw new HttpError(400, 'minStudents exceeds maxStudents');
    return this.repo.insertElective({ ...e, catalog_id: catalogId });
  }

  approve(catalogId: number) { return this.move(catalogId, 'draft', 'approved'); }
  publish(catalogId: number) { return this.move(catalogId, 'approved', 'published'); }

  /** Архівує каталог попереднього року й копіює його дисципліни до нового (UC02, FR-21). */
  async archiveAndCopy(fromId: number, toId: number): Promise<number> {
    const target = await this.requireCatalog(toId);
    if (target.status !== 'draft') throw new HttpError(409, 'target catalog must be a draft');
    const source = await this.requireCatalog(fromId);
    if (source.status === 'published') await this.repo.setStatus(fromId, 'archived');
    const items = await this.repo.electives(fromId);
    for (const { id: _id, status: _s, catalog_id: _c, ...e } of items) await this.repo.insertElective({ ...e, catalog_id: toId });
    return items.length;
  }

  async setPeriod(catalogId: number, startDate: string, endDate: string) {
    if (new Date(startDate) >= new Date(endDate)) throw new HttpError(400, 'period start must precede its end');
    await this.requireCatalog(catalogId);
    await this.repo.upsertPeriod({ catalog_id: catalogId, start_date: startDate, end_date: endDate });
  }

  async publishedCatalog(programId: number, academicYear: string) {
    const c = await this.repo.findPublished(programId, academicYear);
    if (!c) throw new HttpError(404, 'no published catalog');
    return { catalog: c, electives: await this.repo.electives(c.id), period: await this.repo.period(c.id),
      creditNorm: await this.repo.creditNorm(programId) };
  }

  activePeriods(now = new Date()) {
    return this.repo.activePeriods(now.toISOString());
  }

  async setCreditNorm(programId: number, creditNorm: number) {
    if (!(creditNorm > 0)) throw new HttpError(400, 'credit norm must be positive');
    await this.repo.setCreditNorm(programId, creditNorm);
  }

  private async move(id: number, from: CatalogStatus, to: CatalogStatus) {
    const c = await this.requireCatalog(id);
    if (c.status !== from || NEXT[from] !== to) throw new HttpError(409, `catalog is ${c.status}, expected ${from}`);
    await this.repo.setStatus(id, to);
  }

  private async requireCatalog(id: number) {
    const c = await this.repo.findCatalog(id);
    if (!c) throw new HttpError(404, 'catalog not found');
    return c;
  }
}
