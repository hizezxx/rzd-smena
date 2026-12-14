import { catalog } from './primitives.js';

const scale = [[4, 'Шаг между вариантами отметки'], [8, 'Связь иконки и подписи'], [12, 'Компактные внутренние отступы'], [16, 'Поля мобильной панели'], [24, 'Поля ведомости'], [32, 'Разрыв между основными колонками']];

export default {
  title: 'Токены/Отступы',
  id: 'tokens-space',
  render() {
    return catalog('Отступы', 'Расстояния из рабочего журнала и сводки дежурств.', `
      <div class="sb-spaces">${scale.map(([step, description]) => `<div class="sb-space">
        <strong>${step} px</strong><span class="sb-space-bar" style="--step:${step}px" aria-hidden="true"></span><span>${description}</span>
      </div>`).join('')}</div>`);
  },
};
export const Steps = { name: 'Шкала отступов' };
