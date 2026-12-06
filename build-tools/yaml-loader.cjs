/**
 * Turns a .yml file into a module whose default export is the file's content.
 * A webpack loader (next.config.mjs); the unit tests use the same function
 * (vitest.config.ts).
 */
const yaml = require('js-yaml');

module.exports = function yamlLoader(source) {
  return `export default ${JSON.stringify(yaml.load(source))};`;
};
