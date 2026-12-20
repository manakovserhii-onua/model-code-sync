import { selectionApi, type Elective } from './api.ts';

/** Сторінка студента: доступні дисципліни, сума кредитів, подання вибору (адаптивна верстка, NFR-02). */
export function mount(el: HTMLElement, ctx: { token: string; lang: 'uk' | 'en' }): void {
  const api = selectionApi(ctx.token);
  const year = '2027-2028';
  const list = document.createElement('ul');
  const total = document.createElement('p');
  const submit = document.createElement('button');
  submit.textContent = ctx.lang === 'uk' ? 'Подати вибір' : 'Submit choice';
  const chosen = new Set<number>();
  let items: Elective[] = [];
  const refresh = () => {
    const sum = items.filter((e) => chosen.has(e.id)).reduce((a, e) => a + e.ects_credits, 0);
    total.textContent = `${ctx.lang === 'uk' ? 'Кредитів' : 'Credits'}: ${sum}`;
  };
  void api.available(year).then((es) => {
    items = es;
    for (const e of es) {
      const li = document.createElement('li');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.onchange = () => { box.checked ? chosen.add(e.id) : chosen.delete(e.id); refresh(); };
      li.append(box, ` ${e.title} (${e.ects_credits} ЄКТС, сем. ${e.semester})`);
      list.append(li);
    }
    refresh();
  });
  submit.onclick = () => api.submit(year, [...chosen]).then(() => { total.textContent += ' ✓'; }, (err: Error) => alert(err.message));
  el.append(list, total, submit);
}
