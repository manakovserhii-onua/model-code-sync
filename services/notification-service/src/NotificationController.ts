import { Router } from '@mcs/platform';
import type { NotificationService } from './NotificationService.ts';

export class NotificationController {
  private service: NotificationService;
  constructor(service: NotificationService) { this.service = service; }

  routes(): Router {
    return new Router()
      .on('POST', '/notifications/cancellation', (r) => {
        const b = r.body as { studentIds: number[]; electiveTitle: string; reselectUntil: string };
        return this.service.cancellation(b.studentIds, b.electiveTitle, b.reselectUntil);
      });
  }
}
