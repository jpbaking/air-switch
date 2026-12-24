// Builds the extension.
//   node scripts/build.mjs build     writes omega-target-chromium-extension/build
//   node scripts/build.mjs release   packs that folder into dist/{chromium,firefox}-release.zip
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import CoffeeScript from 'coffeescript';
import esbuild from 'esbuild';
import { po } from 'gettext-parser';

const root = path.resolve(import.meta.dirname, '..');
const from = (...parts) => path.join(root, ...parts);
const extension = 'omega-target-chromium-extension';
const out = (...parts) => from(extension, 'build', ...parts);

// Extension locale -> folder in omega-locales.
const locales = {
  en: 'en_US', zh: 'zh_CN', cs: 'cs', fa: 'fa', ko: 'ko_KR', ru: 'ru', zh_CN: 'zh_CN', zh_TW: 'zh_TW',
};

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function copy(source, target, options = {}) {
  fs.cpSync(source, target, {
    recursive: true,
    filter: (file) => path.basename(file) !== '.DS_Store' && !options.skip?.includes(file),
  });
}

const coffee = {
  name: 'coffee',
  setup(build) {
    build.onLoad({ filter: /\.coffee$/ }, ({ path: filename }) => ({
      contents: CoffeeScript.compile(fs.readFileSync(filename, 'utf8'), { bare: true, filename }),
      loader: 'js',
    }));
  },
};

// jsondiffpatch looks for its optional text diff library at run time. The extension has never shipped
// it, and esbuild would add its code without making it loadable.
const noTextDiff = {
  name: 'no-text-diff',
  setup(build) {
    build.onLoad({ filter: /[\\/]diff_match_patch_uncompressed\.js$/ }, () => ({
      contents: 'throw new Error("diff_match_patch is not part of the extension");',
    }));
  },
};

const bundle = (options) => esbuild.build({
  bundle: true,
  format: 'iife',
  platform: 'browser',
  absWorkingDir: root,
  resolveExtensions: ['.coffee', '.js', '.json'],
  define: { global: 'globalThis' },
  plugins: [coffee, noTextDiff],
  logLevel: 'warning',
  ...options,
});

// The service worker imports these for their side effects, so the global is assigned explicitly.
// Node.js (the omega-web tests) gets the same object from require().
const globalBundle = (folder, name, outfile) => bundle({
  entryPoints: [from(folder, 'index.coffee')],
  outfile,
  globalName: name,
  footer: { js: `if (typeof module === "object" && module.exports) module.exports = ${name}; else globalThis.${name} = ${name};` },
});

async function buildBundles() {
  const pac = from('omega-pac/omega_pac.min.js');
  await Promise.all([
    globalBundle('omega-pac', 'OmegaPac', pac),
    globalBundle('omega-target', 'OmegaTarget', out('js/omega_target.min.js')),
    globalBundle(extension, 'OmegaTargetChromium', out('js/omega_target_chromium_extension.min.js')),
    bundle({
      entryPoints: [from(extension, 'src/js/omega_webext_proxy_script.js')],
      outfile: out('js/omega_webext_proxy_script.min.js'),
      alias: { 'omega-pac': from('omega-pac/index.coffee') },
    }),
  ]);
  copy(pac, out('js/omega_pac.min.js'));
}

function buildScripts() {
  const dir = from(extension, 'src/coffee');
  for (const file of fs.globSync('**/*.coffee', { cwd: dir })) {
    const filename = path.join(dir, file);
    write(out('js', file.replace(/\.coffee$/, '.js')),
      CoffeeScript.compile(fs.readFileSync(filename, 'utf8'), { filename }));
  }
}

function convertMessage(text) {
  // "$1:name$" and "$name$" both become "$name$" plus a placeholder for the numbered argument.
  const refs = [];
  let count = 0;
  const message = text.replace(/\$(\d+:)?(\w+)\$/g, (_, order, ref) => {
    count += 1;
    refs[order ? parseInt(order, 10) : count] = ref;
    return `$${ref}$`;
  });
  const placeholders = {};
  for (let i = 0; i < refs.length; i++) placeholders[refs[i] ?? `_unused_${i}`] = { content: `$${i}` };
  return {
    message: message === ' ' ? '' : message,
    placeholders: count ? placeholders : undefined,
  };
}

function buildLocales() {
  for (const [locale, folder] of Object.entries(locales)) {
    const { translations } = po.parse(fs.readFileSync(from('omega-locales', folder, 'LC_MESSAGES/omega-web.po')));
    const messages = {};
    for (const [context, entries] of Object.entries(translations)) {
      for (const [id, entry] of Object.entries(entries)) {
        const key = context ? `${context}\u0004${id}` : id;
        if (key && !entry.comments?.flag?.includes('fuzzy')) messages[key] = convertMessage(entry.msgstr[0]);
      }
    }
    write(out('_locales', locale, 'messages.json'), JSON.stringify(messages));
  }
}

function copyFiles() {
  copy(from('omega-web/src/js'), out('js'));
  copy(from('omega-web/src/popup'), out('popup'));
  copy(from('omega-web/img'), out('img'));
  copy(from('omega-web/lib'), out('lib'));

  const vendor = from('omega-web/vendor/zero-dependencies');
  copy(vendor, out('lib/zero-dependencies'), { skip: [path.join(vendor, 'README.md')] });

  const modules = from('node_modules');
  copy(path.join(modules, 'jquery/dist/jquery.min.js'), out('lib/jquery/jquery.min.js'));
  copy(path.join(modules, 'scriptjs/dist/script.min.js'), out('lib/script.js/script.min.js'));
  copy(path.join(modules, 'bootstrap/dist/css/bootstrap.min.css'), out('lib/bootstrap/css/bootstrap.min.css'));
  copy(path.join(modules, 'bootstrap/dist/fonts'), out('lib/bootstrap/fonts'));
  copy(path.join(modules, 'bootstrap/js/dropdown.js'), out('lib/bootstrap/js/dropdown.js'));

  copy(from(extension, 'src/js/omega_target_popup.js'), out('js/omega_target_popup.js'));
  copy(from(extension, 'overlay'), out());
  for (const file of ['COPYING', 'AUTHORS']) copy(from(file), out(file));
}

function buildWeb() {
  execFileSync('npm', ['run', 'build', '--workspace', 'omega-web', '--', '--outDir', out()],
    { cwd: root, stdio: 'inherit' });
}

async function build() {
  fs.rmSync(out(), { recursive: true, force: true });
  buildWeb();
  copyFiles();
  buildScripts();
  buildLocales();
  await buildBundles();
  console.log(`Built ${path.relative(root, out())}`);
}

function release() {
  if (!fs.existsSync(out('manifest.json'))) throw new Error('Nothing to release: run "npm run build" first.');
  for (const [target, source] of [['chromium', 'manifest.json'], ['firefox', 'manifest-firefox.json']]) {
    const manifest = JSON.parse(fs.readFileSync(from(extension, 'overlay', source), 'utf8'));
    manifest.permissions = manifest.permissions.filter((permission) => permission !== 'downloads');
    const manifestFile = from(extension, 'tmp', target, 'manifest.json');
    write(manifestFile, JSON.stringify(manifest));

    const archive = from('dist', `${target}-release.zip`);
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.rmSync(archive, { force: true });
    execFileSync('zip', ['-r', '-q', archive, '.', '-x', 'manifest.json', 'manifest-firefox.json'],
      { cwd: out(), stdio: 'inherit' });
    execFileSync('zip', ['-q', '-j', archive, manifestFile], { stdio: 'inherit' });
    console.log(`Created ${path.relative(root, archive)}`);
  }
}

const commands = { build, release };
const command = commands[process.argv[2]];
if (!command) {
  console.error(`Usage: node scripts/build.mjs ${Object.keys(commands).join('|')}`);
  process.exit(2);
}
await command();
