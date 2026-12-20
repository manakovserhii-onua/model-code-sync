import { User } from './User.ts';
import type { ElectiveDiscipline } from './ElectiveDiscipline.ts';

export class Teacher extends User {
  position!: string;
  electives!: ElectiveDiscipline[];
}
