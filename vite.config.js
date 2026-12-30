import { defineConfig } from 'vite';

// Relative base: the build can be dropped into any folder (e.g. public/ultra-edge/qr).
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 700 },
});
