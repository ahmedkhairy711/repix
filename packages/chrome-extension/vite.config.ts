import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    lib: {
      entry: 'src/content.ts',
      name: 'RepixExtensionContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
});
