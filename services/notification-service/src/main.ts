import { serve, createPgDb, env } from '@mcs/platform';
import { NotificationRepository } from './NotificationRepository.ts';
import { MailSender } from './MailSender.ts';
import { NotificationService } from './NotificationService.ts';
import { ReminderScheduler } from './ReminderScheduler.ts';
import { NotificationController } from './NotificationController.ts';

const service = new NotificationService(new NotificationRepository(createPgDb(env('DATABASE_URL'))), new MailSender());
new ReminderScheduler(service).start();
serve(new NotificationController(service).routes(), Number(env('PORT', '8084')));
