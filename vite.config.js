import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Three pages: the landing page and the two legal pages linked from its footer.
export default defineConfig({
  appType: 'mpa',
  server: { port: 5174 },
  preview: { port: 4174 },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        privacy: resolve(import.meta.dirname, 'privacy/index.html'),
        terms: resolve(import.meta.dirname, 'terms/index.html'),
      },
    },
  },
});
