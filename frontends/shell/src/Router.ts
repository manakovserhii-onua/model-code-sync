import { remotes, type RemoteName } from './remotes.ts';

interface RemoteModule { mount(el: HTMLElement, ctx: { token: string; lang: 'uk' | 'en' }): void }

async function loadRemote(name: RemoteName): Promise<RemoteModule> {
  const r = remotes[name];
  await new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = r.entry; s.onload = () => resolve(); s.onerror = () => reject(new Error(`cannot load ${r.container}`));
    document.head.append(s);
  });
  const container = (window as unknown as Record<string, { get(m: string): Promise<() => RemoteModule> }>)[r.container.replace('-', '_')];
  return (await container.get('./Page'))();
}

/** Маршрутизація між мікрофронтендами за адресою #/<модуль> з урахуванням ролі. */
export class Router {
  private root: HTMLElement;
  private role: string;
  private token: string;
  constructor(root: HTMLElement, role: string, token: string) { this.root = root; this.role = role; this.token = token; }

  allowed(): RemoteName[] {
    return (Object.keys(remotes) as RemoteName[]).filter((n) => (remotes[n].roles as readonly string[]).includes(this.role));
  }

  async show(name: RemoteName): Promise<void> {
    if (!this.allowed().includes(name)) { this.root.textContent = 'Немає доступу'; return; }
    this.root.replaceChildren();
    (await loadRemote(name)).mount(this.root, { token: this.token, lang: navigator.language.startsWith('uk') ? 'uk' : 'en' });
  }
}
