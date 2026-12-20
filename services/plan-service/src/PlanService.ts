import { HttpError } from '@mcs/platform';
import type { PlanRepository } from './PlanRepository.ts';
import type { SelectionClient } from './SelectionClient.ts';

/** ІНП: формування з обов'язкових і обраних дисциплін (UC13), підписання студентом (UC14), затвердження деканом (UC15). */
export class PlanService {
  private repo: PlanRepository;
  private selection: SelectionClient;
  constructor(repo: PlanRepository, selection: SelectionClient) { this.repo = repo; this.selection = selection; }

  async form(studentId: number, academicYear: string) {
    const mandatory = (await this.repo.mandatoryDisciplines(studentId)).map((d) => d.id);
    const electives = await this.selection.acceptedElectives(studentId);
    return this.repo.create(studentId, academicYear, [...mandatory, ...electives]);
  }

  async sign(planId: number, studentId: number) {
    const p = await this.require(planId);
    if (p.student_id !== studentId) throw new HttpError(403, 'not your plan');
    if (p.status !== 'formed') throw new HttpError(409, `plan is ${p.status}`);
    await this.repo.sign(planId);
  }

  async approve(planId: number) {
    const p = await this.require(planId);
    if (p.status !== 'signed') throw new HttpError(409, 'plan must be signed by the student first');
    await this.repo.approve(planId);
  }

  private async require(id: number) {
    const p = await this.repo.plan(id);
    if (!p) throw new HttpError(404, 'plan not found');
    return p;
  }
}
