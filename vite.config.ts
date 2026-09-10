import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => ({
  base: process.env.BASE_PATH ?? (command === 'build' ? '/bill-split/' : '/'),
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist', sourcemap: true },
}));
