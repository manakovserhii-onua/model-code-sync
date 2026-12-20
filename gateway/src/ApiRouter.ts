import { env } from '@mcs/platform';

/** Таблиця маршрутизації: префікс шляху API → сервіс. */
export class ApiRouter {
  private table: [prefix: string, baseUrl: string][] = [
    ['/api/catalogs', env('CATALOG_URL', 'http://catalog-service:8081')],
    ['/api/programs', env('CATALOG_URL', 'http://catalog-service:8081')],
    ['/api/selection', env('SELECTION_URL', 'http://selection-service:8082')],
    ['/api/plans', env('PLAN_URL', 'http://plan-service:8083')],
    ['/api/integration', env('INTEGRATION_URL', 'http://integration-service:8085')],
  ];

  resolve(path: string): URL | null {
    for (const [prefix, base] of this.table) {
      if (path === prefix || path.startsWith(prefix + '/')) return new URL(path.slice(4), base);
    }
    return null;
  }

  async forward(target: URL, method: string, body: string | undefined, user: { id: number; role: string }) {
    const res = await fetch(target, {
      method, body: method === 'GET' ? undefined : body,
      headers: { 'content-type': 'application/json', 'x-user-id': String(user.id), 'x-user-role': user.role },
    });
    return { status: res.status, body: await res.text() };
  }
}
