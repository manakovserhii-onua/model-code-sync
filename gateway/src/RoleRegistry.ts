import { HttpError, type Db } from '@mcs/platform';
import type { UserRole } from '@mcs/domain';

const ROLES: UserRole[] = ['student', 'guarantor', 'academicOffice', 'deanOffice', 'dean', 'teacher', 'admin'];

/** Керування ролями користувачів адміністратором (UC19, FR-22). */
export class RoleRegistry {
  private db: Db;
  constructor(db: Db) { this.db = db; }

  async roleOf(login: string): Promise<string | undefined> {
    return (await this.db.query<{ role: string }>('SELECT role FROM app_user WHERE login = $1', [login]))[0]?.role;
  }

  async assign(login: string, role: string): Promise<void> {
    if (!ROLES.includes(role as UserRole)) throw new HttpError(400, `unknown role ${role}`);
    await this.db.query('UPDATE app_user SET role = $2 WHERE login = $1', [login, role]);
  }
}
