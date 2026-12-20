import { Router } from './Router.ts';
import type { RemoteName } from './remotes.ts';

const token = sessionStorage.getItem('token') ?? '';
const role = sessionStorage.getItem('role') ?? 'student';
const router = new Router(document.getElementById('app')!, role, token);
const nav = document.getElementById('nav')!;
for (const name of router.allowed()) {
  const a = document.createElement('a');
  a.href = `#/${name}`; a.textContent = name;
  nav.append(a);
}
const go = () => router.show((location.hash.slice(2) || router.allowed()[0]) as RemoteName);
addEventListener('hashchange', go);
void go();
