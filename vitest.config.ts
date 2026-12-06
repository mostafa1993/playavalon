import { defineConfig } from 'vitest/config';
import path from 'path';
import yamlLoader from './build-tools/yaml-loader.cjs';

export default defineConfig({
  // A .yml file can be imported, as in the app's own build (next.config.mjs)
  plugins: [
    {
      name: 'yaml',
      transform(source, id) {
        return /\.ya?ml$/.test(id) ? { code: yamlLoader(source), map: null } : null;
      },
    },
  ],
  // The screens are written for React's automatic JSX runtime, as Next builds them
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
