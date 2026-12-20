import { plansApi } from './api.ts';

/** Підписання ІНП студентом і затвердження деканом. */
export function mount(el: HTMLElement, ctx: { token: string; lang: 'uk' | 'en' }): void {
  const api = plansApi(ctx.token);
  const id = document.createElement('input');
  id.type = 'number';
  const sign = document.createElement('button');
  sign.textContent = ctx.lang === 'uk' ? 'Підписати план' : 'Sign plan';
  sign.onclick = () => void api.sign(Number(id.value)).catch((e: Error) => alert(e.message));
  const approve = document.createElement('button');
  approve.textContent = ctx.lang === 'uk' ? 'Затвердити план' : 'Approve plan';
  approve.onclick = () => void api.approve(Number(id.value)).catch((e: Error) => alert(e.message));
  el.append(id, sign, approve);
}
