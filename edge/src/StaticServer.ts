import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };

/** Статичні ресурси: /static/<застосунок>/... → <root>/<застосунок>/dist/... */
export class StaticServer {
  private root: string;
  constructor(root: string) { this.root = root; }

  async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://edge').pathname;
    const m = /^\/static\/([a-z-]+)\/(.+)$/.exec(url);
    const rel = m ? join(m[1], 'dist', normalize(m[2]).replace(/^(\.\.[/\\])+/, '')) : join('shell', 'dist', 'index.html');
    try {
      const data = await readFile(join(this.root, rel));
      res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream', 'cache-control': 'max-age=300' }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  }
}
