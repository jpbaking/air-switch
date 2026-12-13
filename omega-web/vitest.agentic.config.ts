import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/test/**/*.agentic.spec.{ts,tsx}'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      all: true,
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**', 'src/lib/types.ts'],
      reportsDirectory: './tmp/coverage',
      reporter: ['text', 'json-summary'],
    },
  },
});
