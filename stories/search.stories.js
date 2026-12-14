import { catalog, esc, icon } from './primitives.js';
import { normalized } from '../web/domain.mjs';

const samples = ['Специалист поддержки 01', 'Специалист поддержки 02', 'Инженер смены 03'];

export default {
  title: 'Атомы/Поле поиска',
  id: 'atoms-search',
  args: { query: '', disabled: false },
  argTypes: {
    query: { name: 'Текст поиска', control: 'text' },
    disabled: { name: 'Заблокировано', control: 'boolean' },
  },
  render({ query, disabled }) {
    const root = catalog('Поле поиска', 'Поиск по списку дежурных без перезагрузки экрана.', `<section class="paper">
      <label class="search">${icon('search')}<input type="search" autocomplete="off" aria-label="Поиск сотрудника" placeholder="Поиск сотрудника"
      value="${esc(query)}" ${disabled ? 'disabled' : ''}></label>
      <p class="sb-result" role="status"></p>
    </section>`, 'sb-atom');
    const search = root.querySelector('input');
    const result = root.querySelector('[role="status"]');
    search.oninput = () => {
      const shown = samples.filter(name => normalized(name).includes(normalized(search.value)));
      result.textContent = disabled ? 'Поиск недоступен' : shown.length ? `Найдено: ${shown.length}` : 'Совпадений нет';
    };
    search.oninput();
    return root;
  },
};
export const Input = { name: 'Ввод запроса' };
export const NoMatches = { name: 'Нет совпадений', args: { query: '04' } };
export const Disabled = { name: 'Заблокировано', args: { disabled: true } };
