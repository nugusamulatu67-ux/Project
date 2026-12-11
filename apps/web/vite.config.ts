import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // core ships CJS with __exportStar re-exports, which Rollup cannot statically
      // analyze for named imports; bundle workspace ESM/TS sources directly instead.
      '@uml-platform/core': path.resolve(__dirname, '../../packages/core/src/types.ts'),
      '@uml-platform/uml-parser': path.resolve(__dirname, '../../packages/uml-parser/src/index.ts'),
      '@uml-platform/sketch-editor': path.resolve(__dirname, '../../packages/sketch-editor/src/index.ts'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});