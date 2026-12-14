import { catalog, esc } from './primitives.js';

export default {
  title: 'Токены/Типографика',
  id: 'tokens-type',
  args: { heading: 'Журнал дежурств' },
  argTypes: { heading: { name: 'Заголовок', control: 'text' } },
  render({ heading }) {
    return catalog('Типографика', 'Oswald задаёт иерархию разделов. Onest используется для текста, действий и чисел.', `
      <div class="sb-type">
        <div class="sb-type-row"><strong>Oswald · 500 · заголовок раздела</strong><div class="sb-type-oswald">${esc(heading)}</div></div>
        <div class="sb-type-row"><strong>Onest · 500 · текст интерфейса</strong><div class="sb-type-onest">Проверка рабочих мест · сектор «Поддержка»</div></div>
        <div class="sb-type-row"><strong>Onest · табличные цифры</strong><div class="sb-type-data">08:00–11:00 &nbsp; 11:00–13:00 &nbsp; 14:00–17:00</div></div>
      </div>`);
  },
};
export const Scale = { name: 'Роли шрифтов' };
