/** Перевірка норми кредитів (UC07, FR-08): сума кредитів обраних дисциплін має дорівнювати нормі програми. */
export class CreditNormChecker {
  check(selectedCredits: number[], norm: number): { ok: boolean; total: number; missing: number } {
    const total = selectedCredits.reduce((a, b) => a + b, 0);
    return { ok: Math.abs(total - norm) < 1e-9, total, missing: norm - total };
  }
}
