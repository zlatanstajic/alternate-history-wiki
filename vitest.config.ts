import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Standalone test config. Deliberately omits the `timelines-data` virtual-module
// plugin from vite.config.ts — it reads data/timelines/ from disk at load time and
// must stay out of test collection. Tests drive the initialData / initialIndex props instead.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**'],
      exclude: [
        'tests/**',
        'scripts/**',
        '**/*.selfcheck.ts',
        '**/*.config.*',
        'vitest.setup.ts',
        'src/main.tsx',
        '**/*.d.ts',
        '**/virtual:*',
      ],
      thresholds: { lines: 90 },
    },
  },
});
