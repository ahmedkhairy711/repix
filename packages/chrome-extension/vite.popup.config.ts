import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/popup.ts',
      name: 'RepixExtensionPopup',
      formats: ['iife'],
      fileName: () => 'popup.js',
    },
  },
});
