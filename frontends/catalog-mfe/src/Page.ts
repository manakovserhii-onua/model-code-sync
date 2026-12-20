import { catalogApi } from './api.ts';

/** Сторінка гаранта: створення каталогу, додавання дисциплін, подання на погодження. */
export function mount(el: HTMLElement, ctx: { token: string; lang: 'uk' | 'en' }): void {
  const api = catalogApi(ctx.token);
  const t = ctx.lang === 'uk' ? { create: 'Створити каталог', add: 'Додати дисципліну', publish: 'Опублікувати' }
    : { create: 'Create catalog', add: 'Add discipline', publish: 'Publish' };
  const form = document.createElement('form');
  form.innerHTML = `<input name="program" type="number" required><input name="year" placeholder="2027-2028" required>
    <button>${t.create}</button><output></output>`;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const c = await api.create(Number(f.get('program')), String(f.get('year')));
    form.querySelector('output')!.textContent = `#${c.id}`;
  };
  const publish = document.createElement('button');
  publish.textContent = t.publish;
  publish.onclick = () => { const id = Number(form.querySelector('output')!.textContent?.slice(1)); if (id) void api.publish(id); };
  el.append(form, publish);
}
