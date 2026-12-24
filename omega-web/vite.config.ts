import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'build',
    emptyOutDir: false,
    sourcemap: false,
    // The minimum versions in omega-target-chromium-extension/overlay: minimum_chrome_version in
    // manifest.json and strict_min_version in manifest-firefox.json.
    target: ['chrome108', 'firefox140'],
    rollupOptions: {
      input: {
        options: resolve(__dirname, 'options.html'),
        popup: resolve(__dirname, 'popup.html'),
      },
    },
  },
});
