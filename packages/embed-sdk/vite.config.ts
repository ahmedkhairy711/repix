import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      name: 'RepixCopilot',
      formats: ['iife'],
      fileName: () => 'copilot-widget.v1.js',
    },
  },
});
