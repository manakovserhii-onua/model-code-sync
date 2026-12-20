import { Router, HttpError, type Request } from '@mcs/platform';
import type { SelectionService } from './SelectionService.ts';
import type { StatisticsService } from './StatisticsService.ts';

function me(req: Request, role: string): number {
  if (!req.user || req.user.role !== role) throw new HttpError(403, 'forbidden');
  return req.user.id;
}

export class SelectionController {
  private selection: SelectionService;
  private statistics: StatisticsService;
  constructor(selection: SelectionService, statistics: StatisticsService) { this.selection = selection; this.statistics = statistics; }

  routes(): Router {
    const s = this.selection, st = this.statistics;
    type Choice = { academicYear: string; electiveIds: number[] };
    return new Router()
      .on('GET', '/selection/:year/available', (r) => s.available(me(r, 'student'), r.params.year))
      .on('PUT', '/selection/choice', (r) => { const b = r.body as Choice; return s.submit(me(r, 'student'), b.academicYear, b.electiveIds); })
      .on('PUT', '/selection/reselection', (r) => { const b = r.body as Choice; return s.reselect(me(r, 'student'), b.academicYear, b.electiveIds); })
      .on('POST', '/selection/programs/:programId/:year/finalize', (r) => s.finalize(Number(r.params.programId), r.params.year))
      .on('GET', '/selection/programs/:programId/:year/statistics', (r) => { me(r, 'deanOffice'); return st.summary(Number(r.params.programId), r.params.year, Number(r.query.get('course'))); })
      .on('GET', '/selection/programs/:programId/without-choice', (r) => st.studentsWithoutChoice(Number(r.params.programId), Number(r.query.get('course'))))
      .on('GET', '/selection/group-lists', (r) => st.groupLists(me(r, 'teacher')))
      .on('GET', '/selection/students/:id/enrollments', (r) => s.enrollments(Number(r.params.id)));
  }
}
