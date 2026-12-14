import { workflow } from './workflow.js';

export default {
  title: 'Организмы/Сводка дежурств',
  id: 'organisms-summary',
  args: { sector: 'support', state: 'regular' },
  argTypes: {
    sector: { name: 'Сектор', options: ['support', 'network'], control: { type: 'select', labels: { support: 'Поддержка', network: 'Сети' } } },
    state: { name: 'Состояние', options: ['regular', 'empty', 'loading'], control: { type: 'select', labels: { regular: 'Рабочая сводка', empty: 'Нет данных', loading: 'Загрузка' } } },
  },
  render: args => workflow('summary', args),
};
export const Weekly = { name: 'Данные за неделю' };
export const Empty = { name: 'Нет сохранённых отметок', args: { state: 'empty' } };
export const Loading = { name: 'Загрузка сводки', args: { state: 'loading' } };
