import '../web/style.css';
import '../stories/catalog.css';

document.documentElement.lang = 'ru';

export default {
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    backgrounds: { disable: true },
    options: {
      storySort: { order: [
        'Обзор',
        'Токены', ['Палитра', 'Типографика', 'Отступы', 'Движение'],
        'Атомы', ['Кнопка', 'Поле поиска', 'Иконки'],
        'Молекулы', ['Отметка сотрудника', 'Итог интервала', 'Диалог причины'],
        'Организмы', ['Журнал дежурств', 'Сводка дежурств'],
      ] },
    },
  },
};
