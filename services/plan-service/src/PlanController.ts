import { Router, HttpError, type Request } from '@mcs/platform';
import type { PlanService } from './PlanService.ts';

function need(req: Request, role: string) {
  if (!req.user || req.user.role !== role) throw new HttpError(403, 'forbidden');
  return req.user.id;
}

export class PlanController {
  private service: PlanService;
  constructor(service: PlanService) { this.service = service; }

  routes(): Router {
    const s = this.service;
    return new Router()
      .on('POST', '/plans', (r) => { need(r, 'deanOffice'); const b = r.body as { studentId: number; academicYear: string }; return s.form(b.studentId, b.academicYear); })
      .on('POST', '/plans/:id/sign', (r) => s.sign(Number(r.params.id), need(r, 'student')))
      .on('POST', '/plans/:id/approve', (r) => { need(r, 'dean'); return s.approve(Number(r.params.id)); });
  }
}
