import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // A .yml file can be imported: the game's names live in one
  // (src/lib/usurper/names.yml).
  webpack(config) {
    config.module.rules.push({
      test: /\.ya?ml$/,
      use: fileURLToPath(new URL('./build-tools/yaml-loader.cjs', import.meta.url)),
    });
    return config;
  },
  // The stats chat's queries run in a worker thread (src/lib/stats/sql-worker.mjs)
  // with sql.js: neither is imported by the app's code, so the image gets them here.
  outputFileTracingIncludes: {
    '/api/stats/chat': [
      './src/lib/stats/sql-worker.mjs',
      './node_modules/sql.js/package.json',
      './node_modules/sql.js/dist/sql-wasm.js',
      './node_modules/sql.js/dist/sql-wasm.wasm',
    ],
  },
};

export default nextConfig;
