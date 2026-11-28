import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
  },
  // SWC is required so NestJS decorator metadata works under Vitest.
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
