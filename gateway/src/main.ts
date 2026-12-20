import { createServer } from 'node:http';
import { createPgDb, env, send, HttpError } from '@mcs/platform';
import { AuthMiddleware } from './AuthMiddleware.ts';
import { ApiRouter } from './ApiRouter.ts';
import { AuditLogger } from './AuditLogger.ts';
import { RoleRegistry } from './RoleRegistry.ts';

const db = createPgDb(env('DATABASE_URL'));
const roles = new RoleRegistry(db);
const auth = new AuthMiddleware((login) => roles.roleOf(login));
const router = new ApiRouter();
const audit = new AuditLogger(db);

createServer(async (req, res) => {
  try {
    const user = await auth.authenticate(req.headers);
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
    const path = new URL(req.url ?? '/', 'http://gateway').pathname;
    if (req.method === 'PUT' && path.startsWith('/api/admin/roles/')) {
      if (user.role !== 'admin') throw new HttpError(403, 'forbidden');
      await roles.assign(decodeURIComponent(path.split('/').pop()!), JSON.parse(body ?? '{}').role);
      return send(res, 200, { ok: true });
    }
    const target = router.resolve(path + (req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''));
    if (!target) throw new HttpError(404, 'unknown API route');
    const r = await router.forward(target, req.method ?? 'GET', body, user);
    if (AuditLogger.isChange(req.method ?? 'GET') && r.status < 400) await audit.record(user.id, req.method!, path);
    res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8' }).end(r.body);
  } catch (e) {
    send(res, e instanceof HttpError ? e.status : 502, { error: (e as Error).message });
  }
}).listen(Number(env('PORT', '8080')));
