export type NotificationType = 'reminder' | 'cancellation' | 'reselection';

/** Повідомлення студенту (FR-12, FR-15). */
export class Notification {
  id!: number;
  type!: NotificationType;
  text!: string;
  sentAt!: Date;
}
