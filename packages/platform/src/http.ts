import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';

export interface Request {
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  headers: IncomingMessage['headers'];
  body: unknown;
  user?: { id: number; role: string };
}

export type Handler = (req: Request) => Promise<unknown> | unknown;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface Route { method: string; parts: string[]; handler: Handler }

/** Мінімальний маршрутизатор HTTP/JSON, спільний для всіх сервісів. */
export class Router {
  private routes: Route[] = [];

  on(method: string, pattern: string, handler: Handler): this {
    this.routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
    return this;
  }

  match(method: string, path: string): { handler: Handler; params: Record<string, string> } | null {
    const parts = path.split('/').filter(Boolean);
    for (const r of this.routes) {
      if (r.method !== method || r.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      const ok = r.parts.every((p, i) => {
        if (p.startsWith(':')) { params[p.slice(1)] = decodeURIComponent(parts[i]); return true; }
        return p === parts[i];
      });
      if (ok) return { handler: r.handler, params };
    }
    return null;
  }

  async handle(req: Request): Promise<{ status: number; body: unknown }> {
    const m = this.match(req.method, req.path);
    if (!m) return { status: 404, body: { error: 'not found' } };
    try {
      return { status: 200, body: await m.handler({ ...req, params: m.params }) };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
      throw e;
    }
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (chunks.length === 0) return undefined;
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function toRequest(req: IncomingMessage, body: unknown): Request {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const uid = req.headers['x-user-id'];
  const role = req.headers['x-user-role'];
  return {
    method: req.method ?? 'GET', path: url.pathname, params: {}, query: url.searchParams,
    headers: req.headers, body,
    user: uid && role ? { id: Number(uid), role: String(role) } : undefined,
  };
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export function serve(router: Router, port: number): Server {
  const server = createServer(async (req, res) => {
    try {
      const r = await router.handle(toRequest(req, await readBody(req)));
      send(res, r.status, r.body);
    } catch (e) {
      send(res, 500, { error: (e as Error).message });
    }
  });
  return server.listen(port);
}
