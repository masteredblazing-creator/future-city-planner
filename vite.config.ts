import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => mode === 'pages' ? {
  base: process.env.PAGES_BASE_PATH || './',
  publicDir: false,
  build: {
    outDir: 'dist/pages',
    rollupOptions: {input: {main: 'index.html', spatial: 'spatial-d32.html'}},
  },
} : {});
