import { callJson, env } from '@mcs/platform';

/** Отримує результати вибору студента із selection-service. */
export class SelectionClient {
  private baseUrl = env('SELECTION_URL', 'http://selection-service:8082');

  async acceptedElectives(studentId: number): Promise<number[]> {
    const rows = await callJson<{ elective_id: number; status: string }[]>(this.baseUrl, `/selection/students/${studentId}/enrollments`);
    return rows.filter((r) => r.status === 'accepted').map((r) => r.elective_id);
  }
}
