import { defineConfig } from 'vite';

export default defineConfig({
  // Base relative : fonctionne tel quel sur GitHub Pages quel que soit le nom du repo
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
      },
    },
  },
  server: {
    host: true,
  },
});
