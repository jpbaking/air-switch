// Loaded by mocha. omega-pac's tests run against what the extension ships: the replacements in the
// "browser" field of its package.json, and the url package instead of Node.js's own url module,
// which rejects some of the URLs the package accepts. tldjs gets the same url package.
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const pac = new URL('../omega-pac/', import.meta.url);
const shipped = { url: pathToFileURL(require.resolve('url/')).href };
for (const [name, file] of Object.entries(require('../omega-pac/package.json').browser)) {
  shipped[name] = new URL(file, pac).href;
}

const users = [pac.href, new URL('.', pathToFileURL(require.resolve('tldjs'))).href];

registerHooks({
  resolve: (specifier, context, nextResolve) => (
    users.some((user) => context.parentURL?.startsWith(user)) && Object.hasOwn(shipped, specifier)
      ? { url: shipped[specifier], format: 'commonjs', shortCircuit: true }
      : nextResolve(specifier, context)),
});
