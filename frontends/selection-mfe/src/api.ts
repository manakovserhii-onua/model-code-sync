import { GATEWAY_URL } from './config.ts';

export interface Elective { id: number; title: string; ects_credits: number; semester: number }

async function call<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json()).error ?? res.statusText);
  return res.json() as Promise<T>;
}

export const selectionApi = (token: string) => ({
  available: (year: string) => call<Elective[]>(token, 'GET', `/selection/${year}/available`),
  submit: (academicYear: string, electiveIds: number[]) => call(token, 'PUT', '/selection/choice', { academicYear, electiveIds }),
  reselect: (academicYear: string, electiveIds: number[]) => call(token, 'PUT', '/selection/reselection', { academicYear, electiveIds }),
});
