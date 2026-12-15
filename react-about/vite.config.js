import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative base path ensures built assets resolve cleanly from react-about/dist/ and root HTML pages
  base: './',
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/foodbridge-react.js',
        chunkFileNames: 'assets/foodbridge-react-[name].js',
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'assets/foodbridge-react.css'
            : 'assets/[name][extname]'
      }
    }
  },
  server: {
    port: 5173,
    open: true
  }
});
