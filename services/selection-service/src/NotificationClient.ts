import { callJson, env } from '@mcs/platform';

/** Надсилає повідомлення про скасовані дисципліни через notification-service (FR-12). */
export class NotificationClient {
  private baseUrl = env('NOTIFICATION_URL', 'http://notification-service:8084');

  async notifyCancellation(studentIds: number[], electiveTitle: string, deadline: Date): Promise<void> {
    await callJson(this.baseUrl, '/notifications/cancellation', {
      method: 'POST', body: { studentIds, electiveTitle, reselectUntil: deadline.toISOString() },
    });
  }
}
