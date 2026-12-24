// The manifest's minimum Chromium has no color-mix() (it came in 111), and a declaration that uses
// it through var() can't fall back by itself. So only --as-* tokens may use it, and each needs a
// fallback in the same file's `@supports not` block.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));
const styles = fs.readdirSync(extensionDir, { recursive: true })
  .filter((file) => file.endsWith('.css'))
  .map((file) => [file, fs.readFileSync(path.join(extensionDir, file), 'utf8').replace(/\/\*[^]*?\*\//g, '')])
  .filter(([, css]) => css.includes('color-mix('));

test('there are styles to check', () => assert.ok(styles.length > 0));

for (const [file, css] of styles) {
  test(`${file}: every color-mix() has a fallback`, () => {
    const block = css.match(/@supports not \(color:\s*color-mix\([^)]*\)\)\s*\{\s*:root\s*\{([^}]*)\}\s*\}/);
    assert.ok(block, 'no @supports not (color: color-mix(...)) block');
    const fallbacks = new Set([...block[1].matchAll(/(--as-[\w-]+)\s*:/g)].map((m) => m[1]));
    const mixed = css.replace(block[0], '').split(/[;{}]/).filter((part) => part.includes('color-mix('));
    const missing = mixed.map((part) => part.split(':')[0].trim())
      .filter((property) => !fallbacks.has(property));
    assert.deepEqual(missing, []);
  });
}
