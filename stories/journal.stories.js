import { workflow } from './workflow.js';

export default {
  title: 'Организмы/Журнал дежурств',
  id: 'organisms-journal',
  args: { sector: 'support', state: 'regular', search: '' },
  argTypes: {
    sector: { name: 'Сектор', options: ['support', 'network'], control: { type: 'select', labels: { support: 'Поддержка', network: 'Сети' } } },
    state: { name: 'Состояние', options: ['regular', 'empty', 'error', 'loading'], control: { type: 'select', labels: { regular: 'Рабочая смена', empty: 'Нет дежурств', error: 'Ошибка сохранения', loading: 'Загрузка' } } },
    search: { name: 'Запрос поиска', control: 'text' },
  },
  render: args => workflow('journal', args),
};
export const Regular = { name: 'Рабочая смена' };
export const Empty = { name: 'Нет дежурств', args: { state: 'empty' } };
export const Invalid = { name: 'Ошибка сохранения', args: { state: 'error' } };
export const Loading = { name: 'Загрузка интервалов', args: { state: 'loading' } };
