import type { NotificationRepository } from './NotificationRepository.ts';
import type { MailSender } from './MailSender.ts';

/** Повідомлення про скасування дисципліни й можливість повторного вибору (FR-12), нагадування (FR-15). */
export class NotificationService {
  private repo: NotificationRepository;
  private mail: MailSender;
  constructor(repo: NotificationRepository, mail: MailSender) { this.repo = repo; this.mail = mail; }

  async cancellation(studentIds: number[], electiveTitle: string, reselectUntil: string) {
    const text = `Дисципліну «${electiveTitle}» скасовано: її обрало менше студентів, ніж потрібно. ` +
      `Повторний вибір доступний до ${reselectUntil.slice(0, 10)}.`;
    for (const s of await this.repo.emails(studentIds)) {
      await this.mail.send(s.email, 'Скасування вибіркової дисципліни', text);
      await this.repo.save(s.id, 'cancellation', text);
    }
  }

  async reminder(studentIds: number[], endDate: string, since: string) {
    const text = `Нагадуємо: вибір дисциплін завершується ${endDate.slice(0, 10)}, а ви ще не зробили вибору.`;
    let sent = 0;
    for (const s of await this.repo.emails(studentIds)) {
      if (await this.repo.alreadySent(s.id, 'reminder', since)) continue;
      await this.mail.send(s.email, 'Нагадування про вибір дисциплін', text);
      await this.repo.save(s.id, 'reminder', text);
      sent++;
    }
    return sent;
  }
}
