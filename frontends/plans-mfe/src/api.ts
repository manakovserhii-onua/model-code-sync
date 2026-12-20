import { GATEWAY_URL } from './config.ts';

async function call<T>(token: string, method: string, path: string): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}/api${path}`, { method, headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error((await res.json()).error ?? res.statusText);
  return res.json() as Promise<T>;
}

export const plansApi = (token: string) => ({
  sign: (planId: number) => call(token, 'POST', `/plans/${planId}/sign`),
  approve: (planId: number) => call(token, 'POST', `/plans/${planId}/approve`),
});
