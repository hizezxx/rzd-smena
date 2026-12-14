import { html, icon, enter } from './primitives.js';

export default { title: 'Обзор', id: 'catalog' };

const sections = [
  ['Токены', 'Палитра, типографика, отступы и движение', 'tokens-palette--surfaces'],
  ['Атомы', 'Кнопки, иконки и поле поиска', 'atoms-button--default'],
  ['Молекулы', 'Отметка, итог интервала и ввод причины', 'molecules-mark--selected'],
  ['Организмы', 'Рабочий журнал и сводка дежурств', 'organisms-journal--regular'],
];

export const Overview = {
  name: 'Библиотека компонентов',
  render() {
    const root = html(`<main class="sb-catalog sb-intro">
      <div class="title"><h1>Смена</h1></div>
      <p>Библиотека компонентов журнала дежурств ИТ-отдела ОАО «РЖД».</p>
      <nav class="sb-directory" aria-label="Уровни библиотеки">${sections.map(([title, detail, id]) => `
        <a href="./?path=/story/${id}" target="_parent"><strong>${title}</strong><span>${detail}</span>${icon('arrow-right')}</a>
      `).join('')}</nav>
      <p class="sb-note">Откройте историю и измените её параметры во вкладке Controls. Данные в примерах демонстрационные.</p>
    </main>`);
    enter(root, 'journal');
    return root;
  },
};
