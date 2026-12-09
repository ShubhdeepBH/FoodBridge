import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative base path ensures the built files work anywhere (e.g. react-about/dist/index.html)
  base: './',
  server: {
    port: 5173,
    open: true
  }
});
