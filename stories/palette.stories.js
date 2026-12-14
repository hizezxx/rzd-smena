import { catalog } from './primitives.js';

const palette = {
  'Фон': ['--light', '#0a0a0b', '#fff'],
  'Поверхность': ['--surface', '#fdfdfe', '#111113'],
  'Основной текст': ['--ink', '#111113', '#fff'],
  'Вторичный текст': ['--muted', '#55555c', '#fff'],
  'Разделитель': ['--line', '#e0e0e4', '#111113'],
  'Выбор': ['--selected', '#ededf0', '#111113'],
};

export default {
  title: 'Токены/Палитра',
  id: 'tokens-palette',
  args: { accent: 'Поверхность' },
  argTypes: { accent: { name: 'Акцент образца', control: 'select', options: Object.keys(palette) } },
  render({ accent }) {
    return catalog('Палитра', 'Тёмный фон держит контекст смены, жемчужно-белая поверхность выделяет рабочие данные.', `
      <ul class="sb-palette">${Object.entries(palette).map(([label, [token, hex, text]]) => `
        <li><span class="sb-swatch" aria-current="${accent === label}" style="--swatch:${token ? `var(${token})` : hex};--swatch-text:${text}">${hex}</span>
        <span class="sb-swatch-name">${label}</span></li>`).join('')}</ul>`);
  },
};
export const Surfaces = { name: 'Основные поверхности' };
