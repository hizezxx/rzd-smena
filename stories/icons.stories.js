import { catalog, icon } from './primitives.js';

const glyphs = {
  search: 'Поиск', 'list-filter': 'Фильтр', 'calendar-days': 'Дата', 'undo-2': 'Отмена',
  'check-check': 'Заполнить', save: 'Сохранить', download: 'Экспорт', 'circle-check': 'Готово',
};

export default {
  title: 'Атомы/Иконки',
  id: 'atoms-icons',
  args: { size: 18 },
  argTypes: { size: { name: 'Размер', control: 'inline-radio', options: [16, 18, 24] } },
  render({ size }) {
    return catalog('Иконки', 'Линейные пиктограммы помогают различать действия при одинаковой тональности интерфейса.', `
      <section class="paper"><ul class="sb-icons">${Object.entries(glyphs).map(([symbol, label]) => `
        <li>${icon(symbol, Number(size))}<span>${label}</span></li>`).join('')}</ul></section>`, 'sb-atom');
  },
};
export const Actions = { name: 'Действия журнала' };
