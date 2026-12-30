import { defineConfig } from 'vite';

// Relative base so the same build runs in a browser and from inside the APK.
export default defineConfig({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0 },
});
