export interface ElectiveLimits { id: number; min_students: number; max_students: number }
export interface Candidate { enrollmentId: number; electiveId: number; studentId: number; averageGrade: number }
export interface Results { cancelled: number[]; confirmed: number[]; accepted: number[]; rejected: number[] }

/**
 * Підсумки вибору (UC09): дисципліни, що не набрали мінімуму, скасовуються (FR-11);
 * у разі перевищення максимуму перевага – студентам з вищим середнім балом (FR-13).
 */
export class ResultsCalculator {
  calculate(electives: ElectiveLimits[], candidates: Candidate[]): Results {
    const r: Results = { cancelled: [], confirmed: [], accepted: [], rejected: [] };
    for (const e of electives) {
      const mine = candidates.filter((c) => c.electiveId === e.id);
      if (mine.length < e.min_students) {
        r.cancelled.push(e.id);
        r.rejected.push(...mine.map((c) => c.enrollmentId));
        continue;
      }
      r.confirmed.push(e.id);
      const ranked = [...mine].sort((a, b) => b.averageGrade - a.averageGrade || a.studentId - b.studentId);
      r.accepted.push(...ranked.slice(0, e.max_students).map((c) => c.enrollmentId));
      r.rejected.push(...ranked.slice(e.max_students).map((c) => c.enrollmentId));
    }
    return r;
  }
}
