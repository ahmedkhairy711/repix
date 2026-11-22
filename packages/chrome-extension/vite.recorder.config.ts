import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/recorder-page-hook.ts',
      name: 'RepixExtensionRecorderHook',
      formats: ['iife'],
      fileName: () => 'recorder-hook.js',
    },
  },
});
