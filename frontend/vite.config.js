import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // nisbiy yo'llar — sayt GitHub Pages'da (/uyshahar/ ostida) ham ishlaydi
  base: './',
  plugins: [tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
