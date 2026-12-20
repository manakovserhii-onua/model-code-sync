import { connect } from 'node:net';
import { env } from '@mcs/platform';

/** Надсилання листів через поштовий сервер університету (SMTP, без автентифікації у внутрішній мережі). */
export class MailSender {
  private url = new URL(env('EXT_MAIL_URL', 'smtp://mail.university.local:25'));
  private from = env('MAIL_FROM', 'electives@university.local');

  send(to: string, subject: string, text: string): Promise<void> {
    const lines = [`HELO electives`, `MAIL FROM:<${this.from}>`, `RCPT TO:<${to}>`, 'DATA',
      `Subject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n.`, 'QUIT'];
    return new Promise((resolve, reject) => {
      const sock = connect(Number(this.url.port || 25), this.url.hostname);
      let i = 0;
      sock.setEncoding('utf8');
      sock.on('data', (chunk: string) => {
        if (/^[45]\d\d/m.test(chunk)) { sock.destroy(); reject(new Error(chunk.trim())); return; }
        if (i < lines.length) sock.write(lines[i++] + '\r\n'); else sock.end();
      });
      sock.on('end', () => resolve());
      sock.on('error', reject);
    });
  }
}
