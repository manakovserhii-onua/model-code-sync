import { Router, HttpError, type Request } from '@mcs/platform';
import type { CatalogService } from './CatalogService.ts';

function role(req: Request, ...allowed: string[]) {
  if (!req.user || !allowed.includes(req.user.role)) throw new HttpError(403, 'forbidden');
}

export class CatalogController {
  private service: CatalogService;
  constructor(service: CatalogService) { this.service = service; }

  routes(): Router {
    const s = this.service;
    return new Router()
      .on('POST', '/catalogs', (r) => { role(r, 'guarantor'); const b = r.body as { programId: number; academicYear: string }; return s.createCatalog(b.programId, b.academicYear); })
      .on('POST', '/catalogs/:id/electives', (r) => { role(r, 'guarantor'); return s.addElective(Number(r.params.id), r.body as never); })
      .on('POST', '/catalogs/:id/approve', (r) => { role(r, 'academicOffice'); return s.approve(Number(r.params.id)); })
      .on('POST', '/catalogs/:id/publish', (r) => { role(r, 'guarantor', 'academicOffice'); return s.publish(Number(r.params.id)); })
      .on('POST', '/catalogs/:id/copy-from/:from', (r) => { role(r, 'guarantor'); return s.archiveAndCopy(Number(r.params.from), Number(r.params.id)); })
      .on('PUT', '/catalogs/:id/period', (r) => { role(r, 'deanOffice'); const b = r.body as { startDate: string; endDate: string }; return s.setPeriod(Number(r.params.id), b.startDate, b.endDate); })
      .on('GET', '/programs/:programId/catalogs/:year/published', (r) => s.publishedCatalog(Number(r.params.programId), r.params.year))
      .on('GET', '/periods/active', () => s.activePeriods())
      .on('PUT', '/programs/:programId/credit-norm', (r) => { role(r, 'admin'); return s.setCreditNorm(Number(r.params.programId), (r.body as { creditNorm: number }).creditNorm); });
  }
}
