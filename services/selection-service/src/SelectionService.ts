import { HttpError } from '@mcs/platform';
import type { SelectionRepository } from './SelectionRepository.ts';
import type { CatalogClient } from './CatalogClient.ts';
import type { NotificationClient } from './NotificationClient.ts';
import type { CreditNormChecker } from './CreditNormChecker.ts';
import type { ResultsCalculator } from './ResultsCalculator.ts';

/** Додає n робочих днів (без субот і неділь). */
export function addWorkingDays(from: Date, n: number): Date {
  const d = new Date(from);
  while (n > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) n--;
  }
  return d;
}

export const RESELECTION_WORKING_DAYS = 5;

/** Вибір дисциплін студентом (UC05, UC06, UC10) і підбиття підсумків (UC09). */
export class SelectionService {
  private repo: SelectionRepository;
  private catalogs: CatalogClient;
  private notifications: NotificationClient;
  private checker: CreditNormChecker;
  private calculator: ResultsCalculator;

  constructor(repo: SelectionRepository, catalogs: CatalogClient, notifications: NotificationClient,
    checker: CreditNormChecker, calculator: ResultsCalculator) {
    this.repo = repo; this.catalogs = catalogs; this.notifications = notifications;
    this.checker = checker; this.calculator = calculator;
  }

  async available(studentId: number, academicYear: string) {
    const st = await this.requireStudent(studentId);
    const pub = await this.catalogs.published(st.program_id, academicYear);
    return pub.electives.filter((e) => e.year === st.year && e.status !== 'cancelled');
  }

  async submit(studentId: number, academicYear: string, electiveIds: number[], now = new Date()) {
    const st = await this.requireStudent(studentId);
    const pub = await this.catalogs.published(st.program_id, academicYear);
    if (!pub.period || now < new Date(pub.period.start_date) || now > new Date(pub.period.end_date)) {
      throw new HttpError(409, 'selection period is closed');
    }
    await this.validateAndSave(st.id, st.year, pub, electiveIds);
  }

  async reselect(studentId: number, academicYear: string, electiveIds: number[], now = new Date()) {
    const st = await this.requireStudent(studentId);
    const pub = await this.catalogs.published(st.program_id, academicYear);
    const hadCancelled = (await this.repo.enrollmentsOfStudent(studentId)).some((e) => e.status === 'cancelled');
    if (!hadCancelled || !pub.period) throw new HttpError(409, 'reselection is not available');
    if (now > addWorkingDays(new Date(pub.period.end_date), RESELECTION_WORKING_DAYS)) throw new HttpError(409, 'reselection window is over');
    await this.validateAndSave(st.id, st.year, pub, electiveIds);
  }

  enrollments(studentId: number) {
    return this.repo.enrollmentsOfStudent(studentId);
  }

  async finalize(programId: number, academicYear: string, now = new Date()) {
    const pub = await this.catalogs.published(programId, academicYear);
    const rows = await this.repo.enrollmentsOfCatalog(pub.catalog.id);
    const res = this.calculator.calculate(pub.electives, rows.map((e) => ({
      enrollmentId: e.id, electiveId: e.elective_id, studentId: e.student_id, averageGrade: e.average_grade })));
    for (const id of res.accepted) await this.repo.setEnrollmentStatus(id, 'accepted');
    for (const id of res.rejected) await this.repo.setEnrollmentStatus(id, 'rejected');
    for (const id of res.confirmed) await this.repo.confirmElective(id);
    const deadline = addWorkingDays(now, RESELECTION_WORKING_DAYS);
    for (const id of res.cancelled) {
      await this.repo.cancelElective(id);
      const affected = rows.filter((e) => e.elective_id === id);
      for (const e of affected) await this.repo.setEnrollmentStatus(e.id, 'cancelled');
      const title = pub.electives.find((e) => e.id === id)?.title ?? String(id);
      if (affected.length) await this.notifications.notifyCancellation(affected.map((e) => e.student_id), title, deadline);
    }
    return res;
  }

  private async validateAndSave(studentId: number, year: number, pub: Awaited<ReturnType<CatalogClient['published']>>, ids: number[]) {
    const chosen = pub.electives.filter((e) => ids.includes(e.id) && e.year === year && e.status !== 'cancelled');
    if (chosen.length !== new Set(ids).size) throw new HttpError(400, 'unknown or unavailable discipline');
    const check = this.checker.check(chosen.map((e) => e.ects_credits), pub.creditNorm ?? 0);
    if (!check.ok) throw new HttpError(422, `credit norm not met: ${check.total} of ${pub.creditNorm}`);
    await this.repo.replaceChoice(studentId, ids);
  }

  private async requireStudent(id: number) {
    const st = await this.repo.student(id);
    if (!st) throw new HttpError(404, 'student not found');
    return st;
  }
}
