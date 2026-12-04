import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // nisbiy yo'llar — sayt GitHub Pages'da (/uyshahar/ ostida) ham ishlaydi
  base: './',
  plugins: [tailwindcss()],
  server: {
    port: 5173,
    // demo rejim backend'dagi boshlang'ich ma'lumotlar generatoridan foydalanadi (../backend/seed/extra.js)
    fs: { allow: ['..'] },
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', changeOrigin: true, ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
