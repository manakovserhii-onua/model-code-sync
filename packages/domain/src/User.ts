import type { AuditRecord } from './AuditRecord.ts';

export type UserRole = 'student' | 'guarantor' | 'academicOffice' | 'deanOffice' | 'dean' | 'teacher' | 'admin';

/** Користувач системи (автентифікується корпоративним обліковим записом, FR-05). */
export class User {
  id!: number;
  login!: string;
  fullName!: string;
  role!: UserRole;
  email!: string;
  /** @inverse 1 */
  auditRecords!: AuditRecord[];
}
