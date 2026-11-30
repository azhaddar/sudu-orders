import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    // In development the Vue app runs on port 5173 and the API on 3000.
    // Vite passes every /api request on to the API, so the browser only
    // ever talks to one address and CORS is not needed locally.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
