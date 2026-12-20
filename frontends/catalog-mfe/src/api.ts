import { GATEWAY_URL } from './config.ts';

async function call<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json()).error ?? res.statusText);
  return res.json() as Promise<T>;
}

export const catalogApi = (token: string) => ({
  create: (programId: number, academicYear: string) => call<{ id: number }>(token, 'POST', '/catalogs', { programId, academicYear }),
  addElective: (catalogId: number, e: Record<string, unknown>) => call(token, 'POST', `/catalogs/${catalogId}/electives`, e),
  approve: (catalogId: number) => call(token, 'POST', `/catalogs/${catalogId}/approve`),
  publish: (catalogId: number) => call(token, 'POST', `/catalogs/${catalogId}/publish`),
  copyFrom: (catalogId: number, from: number) => call<number>(token, 'POST', `/catalogs/${catalogId}/copy-from/${from}`),
});
