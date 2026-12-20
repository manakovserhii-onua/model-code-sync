import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CreditNormChecker } from '../services/selection-service/src/CreditNormChecker.ts';
import { ResultsCalculator } from '../services/selection-service/src/ResultsCalculator.ts';
import { SelectionService, addWorkingDays } from '../services/selection-service/src/SelectionService.ts';
import { SelectionRepository } from '../services/selection-service/src/SelectionRepository.ts';
import type { CatalogClient, PublishedCatalog } from '../services/selection-service/src/CatalogClient.ts';
import type { NotificationClient } from '../services/selection-service/src/NotificationClient.ts';
import { fakeDb } from './fakes.ts';

test('норма кредитів: сума має дорівнювати нормі (FR-08)', () => {
  const c = new CreditNormChecker();
  assert.equal(c.check([5, 5, 4], 14).ok, true);
  assert.deepEqual(c.check([5, 4], 14), { ok: false, total: 9, missing: 5 });
});

test('підсумки: скасування за мінімумом і перевага вищого балу (FR-11, FR-13)', () => {
  const r = new ResultsCalculator().calculate(
    [{ id: 1, min_students: 2, max_students: 2 }, { id: 2, min_students: 3, max_students: 30 }],
    [
      { enrollmentId: 10, electiveId: 1, studentId: 1, averageGrade: 70 },
      { enrollmentId: 11, electiveId: 1, studentId: 2, averageGrade: 95 },
      { enrollmentId: 12, electiveId: 1, studentId: 3, averageGrade: 88 },
      { enrollmentId: 20, electiveId: 2, studentId: 1, averageGrade: 70 },
    ]);
  assert.deepEqual(r.cancelled, [2]);
  assert.deepEqual(r.confirmed, [1]);
  assert.deepEqual(r.accepted, [11, 12]);
  assert.deepEqual(r.rejected.sort(), [10, 20]);
});

test('п\'ять робочих днів без вихідних (FR-12)', () => {
  assert.equal(addWorkingDays(new Date('2027-05-14T12:00:00Z'), 5).toISOString().slice(0, 10), '2027-05-21');
});

const published: PublishedCatalog = {
  catalog: { id: 7, academic_year: '2027-2028' },
  electives: [
    { id: 1, title: 'A', ects_credits: 5, semester: 5, year: 3, status: 'offered', min_students: 1, max_students: 9 },
    { id: 2, title: 'B', ects_credits: 5, semester: 6, year: 3, status: 'offered', min_students: 1, max_students: 9 },
    { id: 3, title: 'C', ects_credits: 4, semester: 6, year: 2, status: 'offered', min_students: 1, max_students: 9 },
  ],
  period: { start_date: '2027-04-01', end_date: '2027-04-30' },
  creditNorm: 10,
};

function service(db = fakeDb([['FROM student s', [{ id: 5, program_id: 1, year: 3, average_grade: 90, email: 'x@u' }]]])) {
  const catalogs = { published: async () => published } as unknown as CatalogClient;
  const notifications = { notifyCancellation: async () => {} } as unknown as NotificationClient;
  return { db, s: new SelectionService(new SelectionRepository(db), catalogs, notifications, new CreditNormChecker(), new ResultsCalculator()) };
}

test('доступні лише дисципліни курсу студента (FR-06)', async () => {
  const { s } = service();
  assert.deepEqual((await s.available(5, '2027-2028')).map((e) => e.id), [1, 2]);
});

test('подання вибору: період і норма кредитів (FR-07-FR-09)', async () => {
  const { s, db } = service();
  await s.submit(5, '2027-2028', [1, 2], new Date('2027-04-10'));
  assert.equal(db.log.filter(([q]) => q.startsWith('INSERT INTO enrollment')).length, 2);
  await assert.rejects(s.submit(5, '2027-2028', [1], new Date('2027-04-10')), /credit norm/);
  await assert.rejects(s.submit(5, '2027-2028', [1, 2], new Date('2027-05-10')), /closed/);
  await assert.rejects(s.submit(5, '2027-2028', [1, 3], new Date('2027-04-10')), /unavailable/);
});
