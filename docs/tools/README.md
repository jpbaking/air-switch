# User-guide screenshots

`capture-screenshots.mjs` loads the unpacked extension in Chromium with Playwright, fills in example settings, and saves the screenshots used by the GitHub Pages site into `docs/images`.

```sh
cd omega-build && npm run build        # build the extension first
cd ../docs/tools
npm install
npx playwright install chromium
npm run capture
```

Before capturing, the script applies a dark base16 palette matched to `docs/style.css` through **Options → Theme**, so the screenshots blend with the site.

Branded Google Chrome ignores `--load-extension`, so the script uses Playwright's Chromium. Set `CHROMIUM_PATH` to use another Chromium binary.

## Diagrams

`diagrams.py` writes the SVG diagrams in `docs/img`. They follow the visual style of [rusty-conduit.lazyway.io](https://rusty-conduit.lazyway.io/) and switch between light and dark with the reader's color scheme.

```sh
python3 docs/tools/diagrams.py docs/img
```
