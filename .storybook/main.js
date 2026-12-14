import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';

const appHeaderId = '\0app:header';
const appIndex = fileURLToPath(new URL('../web/index.html', import.meta.url));

export default {
  stories: ['../stories/**/*.stories.js'],
  framework: '@storybook/html-vite',
  core: { disableTelemetry: true, disableVersionCheck: true, disableProjectJson: true },
  staticDirs: [
    { from: '../web/fonts', to: '/fonts' },
    { from: '../licenses', to: '/licenses' },
    { from: './static-launcher', to: '/' },
  ],
  async viteFinal(config) {
    return mergeConfig(config, {
      base: './',
      plugins: [{
        name: 'smena-assets',
        enforce: 'pre',
        resolveId(id) {
          if (id === 'app:header') return appHeaderId;
        },
        async load(id) {
          if (id !== appHeaderId) return;
          this.addWatchFile(appIndex);
          const source = await readFile(appIndex, 'utf8');
          const header = source.match(/<header\b[^>]*>[\s\S]*?<\/header>/i)?.[0];
          if (!header) throw new Error('В приложении не найдена шапка журнала.');
          return 'export default ' + JSON.stringify(header);
        },
        transform(source, id) {
          if (id.split('?')[0].replaceAll('\\', '/').endsWith('/web/style.css')) {
            return source.replaceAll("url('/fonts/", "url('./fonts/");
          }
        },
      }],
    });
  },
};
