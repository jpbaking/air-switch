// The languages in the package.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../..');
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(root, 'omega-target-chromium-extension/build'));
const read = (locale) =>
  JSON.parse(fs.readFileSync(path.join(extensionDir, '_locales', locale, 'messages.json'), 'utf8'));
const english = read('en');
const shipped = fs.readdirSync(path.join(extensionDir, '_locales'));
// The rest have gaps, which the browser fills with English.
const complete = ['es', 'uk'];

test('Spanish and Ukrainian have every string', () => {
  for (const locale of complete) {
    const messages = read(locale);
    assert.deepEqual(Object.keys(english).filter((key) => !messages[key]), [], locale);
  }
});

test('translations fill in the same values as English', () => {
  const values = ({ placeholders = {} }) => Object.entries(placeholders)
    .filter(([name]) => !name.startsWith('_unused')).map(([, { content }]) => content).sort();
  for (const locale of shipped) {
    for (const [key, message] of Object.entries(read(locale))) {
      // A translation may leave out a value, but not ask for one that is never given.
      const known = values(english[key]);
      if (complete.includes(locale)) assert.deepEqual(values(message), known, `${locale} ${key}`);
      else assert.ok(values(message).every((v) => known.includes(v)), `${locale} ${key}`);
    }
  }
});

test('the README names the languages that ship', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const names = { cs: 'Czech', en: 'English', es: 'Spanish', fa: 'Persian', ko: 'Korean', ru: 'Russian', uk: 'Ukrainian', zh: 'Chinese' };
  assert.deepEqual([...new Set(shipped.map((locale) => locale.split('_')[0]))].sort(), Object.keys(names));
  for (const name of Object.values(names)) assert.ok(readme.includes(name), name);
});

// The pages show some messages as HTML.
const tags = (text) => [...text.matchAll(/<\/?([a-zA-Z]*)[^>]*>/g)].map(([, name]) => name.toLowerCase()).sort();
const links = (text) => [...text.matchAll(/href=["']([^"']*)["']/g)].map(([, href]) => href);

test('translations have no broken markup', () => {
  for (const locale of shipped) {
    for (const [key, { message }] of Object.entries(read(locale))) {
      for (const name of tags(message)) {
        assert.match(name, /^(a|b|br|code|li)$/, `${locale} ${key}`);
      }
      assert.equal(links(message).length, (message.match(/<a[ >]/g) ?? []).length, `${locale} ${key}`);
      if (!complete.includes(locale)) continue;
      assert.deepEqual(tags(message), tags(english[key].message), `${locale} ${key}`);
      assert.deepEqual(links(message), links(english[key].message), `${locale} ${key}`);
    }
  }
});
