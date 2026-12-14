import { catalog, enter, icon } from './primitives.js';

export default {
  title: 'Токены/Движение',
  id: 'tokens-motion',
  args: { section: 'journal' },
  argTypes: {
    section: { name: 'Раздел', options: ['journal', 'summary'], control: { type: 'radio', labels: { journal: 'Журнал', summary: 'Сводка' } } },
  },
  render({ section }) {
    const heading = section === 'journal' ? 'Журнал дежурств' : 'Сводка дежурств';
    const root = catalog('Движение', 'Световая линия сопровождает переход между разделами. Настройка сокращённого движения в системе отключает анимацию.', `
      <section class="sb-motion">
        <div class="title"><h2>${heading}</h2></div>
        <button class="plain" type="button">${icon('rotate-ccw')}Повторить переход</button>
      </section>
      <div class="sb-spaces">
        <div class="sb-space"><strong>160 мс</strong><span></span><span>Отклик цвета и обводки</span></div>
        <div class="sb-space"><strong>235 мс</strong><span></span><span>Перенос выбранной отметки</span></div>
        <div class="sb-space"><strong>850 мс</strong><span></span><span>Основной слой световой линии</span></div>
      </div>`);
    root.querySelector('button').onclick = () => enter(root, section);
    enter(root, section);
    return root;
  },
};
export const Transition = { name: 'Световая линия' };
export const SummaryDirection = { name: 'Переход к сводке', args: { section: 'summary' } };

