import { catalog, esc, icon } from './primitives.js';

const variants = ['primary', 'plain'];
const states = ['ready', 'disabled', 'saving', 'saved'];

export default {
  title: 'Атомы/Кнопка',
  id: 'atoms-button',
  args: { label: 'Сохранить', variant: 'primary', state: 'ready' },
  argTypes: {
    label: { name: 'Подпись', control: 'text' },
    variant: { name: 'Вид', control: { type: 'radio', labels: { primary: 'Основная', plain: 'Вторичная' } }, options: variants },
    state: { name: 'Состояние', control: { type: 'select', labels: { ready: 'Готова', disabled: 'Заблокирована', saving: 'Загрузка', saved: 'Сохранено' } }, options: states },
  },
  render({ label, variant, state }) {
    const root = catalog('Кнопка', 'Отправка отметок и обратная связь о сохранении.', `
      <section class="paper">
        <button id="save" type="button" class="${variants.includes(variant) ? variant : 'primary'}"></button>
        <p class="sb-result" role="status"></p>
      </section>`, 'sb-atom');
    const button = root.querySelector('button');
    const result = root.querySelector('[role="status"]');
    function update(value) {
      button.disabled = value !== 'ready';
      button.classList.toggle('saved', value === 'saved');
      button.setAttribute('aria-busy', String(value === 'saving'));
      button.innerHTML = value === 'saving' ? 'Сохранение…' : value === 'saved' ? icon('circle-check') + 'Сохранено' : icon('save') + esc(label);
    }
    button.onclick = () => {
      update('saving');
      result.textContent = 'Отправка отметок';
      setTimeout(() => {
        update('saved');
        result.textContent = 'Отметки сохранены';
      }, 700);
    };
    update(state);
    return root;
  },
};
export const Default = { name: 'Действие' };
export const Secondary = { name: 'Вторичная кнопка', args: { variant: 'plain', label: 'Сохранить черновик' } };
export const Disabled = { name: 'Заблокирована', args: { state: 'disabled' } };
export const Loading = { name: 'Сохранение', args: { state: 'saving' } };
export const Saved = { name: 'Сохранено', args: { state: 'saved' } };
