import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/d3',
    rollupOptions: { input: resolve('prototype-d3.html'), output: { inlineDynamicImports: true } },
  },
});
