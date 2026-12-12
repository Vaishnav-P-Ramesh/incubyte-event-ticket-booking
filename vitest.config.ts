import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/api/**/*.test.ts'],
    coverage: {
      include: ['server/**/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
