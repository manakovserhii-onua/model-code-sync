import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CatalogService } from '../services/catalog-service/src/CatalogService.ts';
import { CatalogRepository } from '../services/catalog-service/src/CatalogRepository.ts';
import { fakeDb } from './fakes.ts';

const catalog = (status: string) => fakeDb([['FROM discipline_catalog WHERE id', [{ id: 1, program_id: 1, academic_year: '2027-2028', status }]]]);

test('погодження лише чернетки, публікація лише погодженого (FR-03, FR-04)', async () => {
  await new CatalogService(new CatalogRepository(catalog('draft'))).approve(1);
  await assert.rejects(new CatalogService(new CatalogRepository(catalog('draft'))).publish(1), /expected approved/);
  await new CatalogService(new CatalogRepository(catalog('approved'))).publish(1);
});

test('дисципліни додаються лише до чернетки; min ≤ max (FR-01, FR-02)', async () => {
  const e = { title: 'X', ects_credits: 5, semester: 5, description: '', min_students: 30, max_students: 10, year: 3, teacher_id: 1 };
  await assert.rejects(new CatalogService(new CatalogRepository(catalog('draft'))).addElective(1, e), /minStudents/);
  await assert.rejects(new CatalogService(new CatalogRepository(catalog('published'))).addElective(1, { ...e, min_students: 5 }), /draft/);
});

test('період вибору: початок раніше за кінець (FR-10)', async () => {
  await assert.rejects(new CatalogService(new CatalogRepository(catalog('draft'))).setPeriod(1, '2027-05-01', '2027-04-01'), /precede/);
});
