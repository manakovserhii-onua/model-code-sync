import { callJson, env, HttpError } from '@mcs/platform';
import type { IncomingHttpHeaders } from 'node:http';

export interface Principal { id: number; login: string; role: string }

/** Автентифікація за корпоративним обліковим записом університету (UC04, FR-05): перевірка токена в сервісі ідентифікації. */
export class AuthMiddleware {
  private idpUrl = env('EXT_IDP_URL', 'https://sso.university.local/');
  private resolveRole: (login: string) => Promise<string | undefined>;
  constructor(resolveRole: (login: string) => Promise<string | undefined>) { this.resolveRole = resolveRole; }

  async authenticate(headers: IncomingHttpHeaders): Promise<Principal> {
    const auth = headers.authorization;
    if (!auth?.startsWith('Bearer ')) throw new HttpError(401, 'missing bearer token');
    const info = await callJson<{ active: boolean; sub: number; preferred_username: string }>(
      this.idpUrl, 'oauth2/introspect', { method: 'POST', body: { token: auth.slice(7) } });
    if (!info.active) throw new HttpError(401, 'token is not active');
    const role = await this.resolveRole(info.preferred_username);
    if (!role) throw new HttpError(403, 'no role assigned');
    return { id: info.sub, login: info.preferred_username, role };
  }
}
