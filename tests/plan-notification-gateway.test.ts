import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlanService } from '../services/plan-service/src/PlanService.ts';
import { PlanRepository } from '../services/plan-service/src/PlanRepository.ts';
import type { SelectionClient } from '../services/plan-service/src/SelectionClient.ts';
import { ReminderScheduler } from '../services/notification-service/src/ReminderScheduler.ts';
import { ApiRouter } from '../gateway/src/ApiRouter.ts';
import { AuditLogger } from '../gateway/src/AuditLogger.ts';
import { fakeDb } from './fakes.ts';

test('ІНП: обов\'язкові + прийняті вибіркові; затвердження після підпису (FR-16, FR-24)', async () => {
  const db = fakeDb([['FROM mandatory_discipline', [{ id: 101 }, { id: 102 }]], ['INSERT INTO individual_study_plan', [{ id: 9 }]],
    ['FROM individual_study_plan WHERE id', [{ id: 9, student_id: 5, status: 'formed' }]]]);
  const s = new PlanService(new PlanRepository(db), { acceptedElectives: async () => [7] } as unknown as SelectionClient);
  await s.form(5, '2027-2028');
  assert.deepEqual(db.log.filter(([q]) => q.startsWith('INSERT INTO plan_discipline')).map(([, p]) => p[1]), [101, 102, 7]);
  await assert.rejects(s.approve(9), /signed/);
  await assert.rejects(s.sign(9, 6), /not your plan/);
});

test('нагадування за три дні до завершення (FR-15)', () => {
  assert.equal(ReminderScheduler.isReminderDay(new Date('2027-04-30T20:00:00Z'), new Date('2027-04-27T08:00:00Z')), true);
  assert.equal(ReminderScheduler.isReminderDay(new Date('2027-04-30T20:00:00Z'), new Date('2027-04-28T08:00:00Z')), false);
});

test('шлюз: маршрутизація й журналювання змін (NFR-04)', () => {
  const r = new ApiRouter();
  assert.equal(r.resolve('/api/selection/2027-2028/available')?.href, 'http://selection-service:8082/selection/2027-2028/available');
  assert.equal(r.resolve('/api/unknown'), null);
  assert.equal(AuditLogger.isChange('PUT'), true);
  assert.equal(AuditLogger.isChange('GET'), false);
});
