/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import ocrFiles from './vite/ocrFiles';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss(), ocrFiles()],
  build: { outDir: 'dist', sourcemap: true },
  test: { exclude: [...configDefaults.exclude, 'rules-tests/**', 'browser-tests/**'] },
});
