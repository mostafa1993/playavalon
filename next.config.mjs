/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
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
