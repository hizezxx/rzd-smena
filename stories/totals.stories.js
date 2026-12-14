import { totals } from '../web/templates.js';
import { labels } from '../web/domain.mjs';
import { catalog } from './primitives.js';
import { staffFor, exampleMarks } from './fixtures.js';

export default {
  title: 'Молекулы/Итог интервала',
  id: 'molecules-totals',
  args: { filter: '', filled: true },
  argTypes: {
    filter: { name: 'Фильтр', options: ['', ...Object.keys(labels)], control: { type: 'select', labels: { '': 'Все отметки', ...labels } } },
    filled: { name: 'Есть отметки', control: 'boolean' },
  },
  render({ filter, filled }) {
    const state = { employees: staffFor('support'), marks: filled ? exampleMarks() : new Map(), filter };
    const root = catalog('Итог интервала', 'Показывает заполненность ведомости. Нажмите на статус, чтобы применить фильтр.', `
      <section class="paper attendance" aria-label="Фильтр по отметкам"></section>
      <p class="sb-result" role="status"></p>`, 'sb-molecule');
    const panel = root.querySelector('.attendance');
    function update() {
      panel.innerHTML = totals(state);
      root.querySelector('[role="status"]').textContent = state.filter ? `Фильтр: ${labels[state.filter]}` : 'Показаны все отметки';
    }
    panel.onclick = event => {
      const button = event.target.closest('[data-status]');
      if (!button) return;
      const status = button.dataset.status;
      state.filter = status === state.filter ? '' : status;
      update();
      panel.querySelector(`[data-status="${status}"]`).focus();
    };
    update();
    return root;
  },
};
export const Filter = { name: 'Фильтрация по статусу' };
export const Empty = { name: 'Без отметок', args: { filled: false } };
