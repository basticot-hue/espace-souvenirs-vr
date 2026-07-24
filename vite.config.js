import { defineConfig } from 'vite';

export default defineConfig({
  // Base relative : fonctionne tel quel sur GitHub Pages quel que soit le nom du repo
  base: './',
  build: {
    // esnext : autorise le top-level await (chargement async des souvenirs).
    // Le navigateur du Meta Quest est un Chromium récent qui le supporte.
    target: 'esnext',
    rollupOptions: {
      input: {
        main: 'index.html',
        import: 'import.html',
      },
    },
  },
  server: {
    host: true,
  },
});
