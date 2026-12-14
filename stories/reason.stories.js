import { catalog, showReason } from './primitives.js';

export default {
  title: 'Молекулы/Диалог причины',
  id: 'molecules-reason',
  args: { value: '', invalid: false },
  argTypes: {
    value: { name: 'Причина', control: 'text' },
    invalid: { name: 'Показать ошибку', control: 'boolean' },
  },
  render({ value, invalid }) {
    const root = catalog('Диалог причины', 'Укажите, почему сотрудник отсутствовал. Причина отобразится рядом с выбранной отметкой.', `<section class="paper">
      <button type="button" class="primary">Указать причину</button><p class="sb-result" role="status"></p>
    </section>`, 'sb-atom');
    const button = root.querySelector('button');
    function open(validate) {
      showReason(root, validate ? '' : value, reason => {
        root.querySelector('[role="status"]').textContent = reason;
        button.textContent = 'Изменить причину';
        value = reason;
      });
      if (validate) root.querySelector('form').requestSubmit();
    }
    button.onclick = () => open(false);
    requestAnimationFrame(() => { if (root.isConnected) open(invalid); });
    return root;
  },
};
export const Input = { name: 'Ввод причины' };
export const Prefilled = { name: 'Заполнено', args: { value: 'Выезд в филиал' } };
export const Validation = { name: 'Ошибка ввода', args: { invalid: true } };
