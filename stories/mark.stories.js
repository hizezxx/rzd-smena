import { rows } from '../web/templates.js';
import { labels } from '../web/domain.mjs';
import { catalog, mountMotion, showReason } from './primitives.js';
import { staffFor, mark } from './fixtures.js';

export default {
  title: 'Молекулы/Отметка сотрудника',
  id: 'molecules-mark',
  args: { status: 'present', reason: 'Выезд в филиал' },
  argTypes: {
    status: { name: 'Отметка', options: Object.keys(labels), control: { type: 'select', labels } },
    reason: { name: 'Причина', control: 'text' },
  },
  render({ status, reason }) {
    const employee = staffFor('support')[0];
    const state = { employees: [employee], marks: new Map(), search: '', filter: '' };
    if (status !== 'none') state.marks.set(employee.id, mark(employee.id, status, status === 'excused' ? reason : ''));
    const root = catalog('Отметка сотрудника', 'Выберите один из четырёх вариантов. Для отметки «По причине» откроется диалог.', '', 'sb-molecule');
    const draw = () => {
      root.querySelector('.person')?.remove();
      root.insertAdjacentHTML('beforeend', rows(state));
    };
    const apply = (value, note, before) => {
      state.marks.set(employee.id, mark(employee.id, value, note));
      draw();
      const selected = root.querySelector(`[data-mark="${value}"]`);
      selected.focus();
      mountMotion(root, motion => motion.moveMark(before, selected));
    };
    root.onclick = event => {
      const button = event.target.closest('[data-mark],[data-edit]');
      if (!button) return;
      const before = root.querySelector('.choice[aria-pressed="true"]')?.getBoundingClientRect();
      if (button.dataset.mark === 'excused' || button.dataset.edit) {
        showReason(root, state.marks.get(employee.id)?.reason || '', note => apply('excused', note, before));
      } else {
        apply(button.dataset.mark, '', before);
      }
    };
    draw();
    return root;
  },
};

export const Unmarked = { name: 'Без отметки', args: { status: 'none' } };
export const Selected = { name: 'Выбрано' };
export const Excused = { name: 'По причине', args: { status: 'excused' } };
