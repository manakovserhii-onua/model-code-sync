/** Запис журналу змін (NFR-04). */
export class AuditRecord {
  id!: number;
  time!: Date;
  action!: string;
  entity!: string;
}
