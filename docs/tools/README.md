# User-guide screenshots

`capture-screenshots.mjs` loads the unpacked extension in Chromium with Playwright, fills in example settings in the React options (`options.html`) and popup (`popup.html`) UI, and saves the screenshots used by the GitHub Pages site into `docs/images`.

Run these from the repository root (Node.js 26 LTS). Playwright comes from the root `package.json`:

```sh
npm ci
npm run build                          # build the extension
npx playwright install chromium
node docs/tools/capture-screenshots.mjs omega-target-chromium-extension/build docs/images
```

Before capturing, the script switches **Options → Theme** to **Custom** mode and applies a dark base16 palette matched to `docs/style.css`, so the screenshots blend with the site.

Branded Google Chrome ignores `--load-extension`, so the script uses Playwright's Chromium. Set `CHROMIUM_PATH` to use another Chromium binary.

## Diagrams

`diagrams.py` writes the SVG diagrams in `docs/img`. They follow the visual style of [rusty-conduit.lazyway.io](https://rusty-conduit.lazyway.io/) and switch between light and dark with the reader's color scheme.

```sh
python3 docs/tools/diagrams.py docs/img
```
