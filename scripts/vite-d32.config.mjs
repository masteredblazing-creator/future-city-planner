import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir:false,
  build:{outDir:'dist/d32',rollupOptions:{input:resolve('spatial-d32.html'),output:{inlineDynamicImports:true}}},
});
