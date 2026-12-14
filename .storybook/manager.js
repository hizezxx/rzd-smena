import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

addons.setConfig({
  sidebar: { showRoots: true },
  theme: create({
    base: 'dark',
    brandTitle: 'Смена · UI-библиотека',
    brandUrl: './?path=/story/catalog--overview',
    appBg: '#111113',
    appContentBg: '#0a0a0b',
    appPreviewBg: '#0a0a0b',
    appBorderColor: '#343438',
    appBorderRadius: 5,
    barBg: '#17171a',
    barTextColor: '#d3d3d8',
    barSelectedColor: '#fff',
    textColor: '#f4f4f6',
    textMutedColor: '#b2b2ba',
    fontBase: 'Onest, "Segoe UI", sans-serif',
    colorPrimary: '#d0d0d6',
    colorSecondary: '#8b8b9b',
    inputBg: '#202024',
    inputBorder: '#535358',
    inputTextColor: '#fff',
  }),
});
