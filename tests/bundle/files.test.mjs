// Every file in the package is loaded by something.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));

test('no file is left that nothing refers to', () => {
  const files = fs.readdirSync(extensionDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(extensionDir, path.join(entry.parentPath, entry.name)))
    .filter((file) => !file.startsWith('_locales'));
  const texts = files.filter((file) => /\.(js|css|html|json)$/.test(file))
    .map((file) => [file, fs.readFileSync(path.join(extensionDir, file), 'utf8')]);
  const themes = Object.keys(JSON.parse(texts.find(([file]) => file === 'lib/themes/themes.json')[1]));
  // Themes, whose names are put together in code, and what the browser or the license asks for.
  const known = new Set([
    ...themes.map((theme) => `lib/themes/others/base16-${theme}.css`),
    'lib/themes/default-dark.css', 'lib/themes/default-light.css',
    'manifest.json', 'manifest-firefox.json', 'AUTHORS', 'COPYING',
  ]);
  const unused = files.filter((file) => !known.has(file)
    && !texts.some(([other, text]) => other !== file && text.includes(path.basename(file))));
  assert.deepEqual(unused, []);
});
