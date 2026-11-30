import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/visual',
    rollupOptions: {
      input: resolve('visual-d2.html'),
      output: { inlineDynamicImports: true },
    },
  },
});
