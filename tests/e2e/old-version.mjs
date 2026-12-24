// The update tests install the build as 2.0.1 first, then put the real version over it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../..');
export const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(root, 'omega-target-chromium-extension/build'));
const overlay = path.join(root, 'omega-target-chromium-extension/overlay');

export function install(target, { manifest, version }) {
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(extensionDir, target, { recursive: true });
  const content = JSON.parse(fs.readFileSync(path.join(overlay, manifest), 'utf8'));
  if (version) content.version = version;
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(content));
  return content.version;
}
