import { Router, HttpError, type Request } from '@mcs/platform';
import type { ContingentImporter } from './ContingentImporter.ts';
import type { ScheduleExporter } from './ScheduleExporter.ts';

function staff(req: Request) {
  if (!req.user || !['deanOffice', 'admin'].includes(req.user.role)) throw new HttpError(403, 'forbidden');
}

export class IntegrationController {
  private importer: ContingentImporter;
  private exporter: ScheduleExporter;
  constructor(importer: ContingentImporter, exporter: ScheduleExporter) { this.importer = importer; this.exporter = exporter; }

  routes(): Router {
    return new Router()
      .on('POST', '/integration/contingent/import', (r) => { staff(r); return this.importer.run(); })
      .on('GET', '/integration/schedule/:year/csv', (r) => { staff(r); return this.exporter.toCsv(r.params.year); })
      .on('POST', '/integration/schedule/:year/push', (r) => { staff(r); return this.exporter.push(r.params.year); });
  }
}
