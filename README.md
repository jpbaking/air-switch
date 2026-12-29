<p align="center">
  <img src="omega-web/img/icons/omega-128.png" alt="AirSwitch icon" width="128">
</p>

<h1 align="center">AirSwitch</h1>

<p align="center">
  <a href="https://airswitch.lazyway.io/"><strong>airswitch.lazyway.io</strong></a> ·
  <a href="https://airswitch.lazyway.io/quickstart.html">Quickstart</a> ·
  <a href="https://airswitch.lazyway.io/faq.html">FAQ</a> ·
  <a href="https://airswitch.lazyway.io/privacy.html">Privacy</a>
</p>

**Switch proxies in one click — nothing phones home.** Manage multiple proxy profiles from your
browser toolbar or route each site automatically by rules. Built as a strictly offline, Manifest V3
proxy switcher for Chromium browsers and Firefox: zero outgoing requests, zero cloud sync, zero
telemetry.

[![Website](https://img.shields.io/badge/website-airswitch.lazyway.io-0e7490)](https://airswitch.lazyway.io/)
[![CI](https://github.com/jpbaking/air-switch/actions/workflows/ci.yml/badge.svg)](https://github.com/jpbaking/air-switch/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/jpbaking/air-switch)](https://github.com/jpbaking/air-switch/releases)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-06b6d4)
[![License](https://img.shields.io/badge/license-GPL--3.0-blue)](COPYING)

## Features

- 🔒 **Strictly offline / zero egress**: removed GitHub Gist sync, WebDAV sync, `chrome.storage.sync`, online rule lists, remote PAC URLs, online backup restore, background `alarms`, and telemetry
- ⚡ **One-click & full keyboard popup**: switch profiles from the toolbar or press `Alt+Shift+O` (`?` shows shortcuts, `0` Direct, `S` System, `1–9` custom profiles, `A`/`T`/`R`/`O` for quick actions); `Alt+Shift+L` goes back to the last profile, and you can assign keys to profiles 1 to 9
- 🎯 **Rules per site (Auto Switch)**: match by Host wildcard, URL wildcard, IP / CIDR, or regex; toggle individual rules **ON/OFF** without deleting them, attach notes, clone rows, or bulk-edit via **Edit source code**
- 🧪 **Try a URL**: see which rule and proxy a URL gets before you apply your changes, search long rule lists, and find rules that are never used because an earlier rule covers them
- 🌐 **First-class IP / CIDR routing**: `10.0.0.0/8`, `192.168.1.1`, and `fc00::/7` are built into the default basic condition types, with bare IPs automatically treated as `/32` or `/128`
- 🎨 **Modern React UI & themes**: rebuilt options and popup interface with **Auto** (follows OS light/dark mode), **Dark**, **Light**, dozens of bundled **Base16 presets**, and **Custom CSS**
- 📋 **Profile productivity**: one-click **Clone**, **Rename**, **Delete**, color picker, **Export PAC**, and customizable `[Direct]` / `[System Proxy]` built-in colors
- 🔌 **Every common proxy protocol**: HTTP, HTTPS, SOCKS4, and SOCKS5 with optional authentication, separate servers for `http://`, `https://` and WebSocket, and a bypass list
- 💾 **Safe backup and restore**: leave passwords out of a backup, see what a backup holds before it replaces your settings, and undo the last restore. Backups from SwitchyOmega and ZeroOmega work too — legacy sync and remote URL fields are stripped automatically
- 🌍 **Eight languages**: English, Chinese (Simplified and Traditional), Czech, Korean, Persian, Russian, Spanish and Ukrainian. A text without a translation is shown in English

## See it in action

<p align="center">
  <img src="docs/images/04-auto-switch.png" alt="AirSwitch Auto Switch rules editor showing host wildcards, IPv4 and IPv6 CIDR ranges, ON/OFF toggles, sort handles, per-row actions, and Edit source code." width="100%">
</p>

## How it works

<p align="center">
  <img src="docs/img/hero.svg" alt="Every browser request goes through AirSwitch, which routes it via Direct, a Proxy Profile, an Auto Switch rule table, or System Proxy." width="100%">
</p>

Pick a single proxy profile to route all browser traffic through one server, or use an **Auto Switch**
profile to evaluate rules top to bottom — the first matching rule wins, and everything else falls
back to the **Default** row:

<p align="center">
  <img src="docs/img/flow-switch.svg" alt="Auto Switch evaluates rules top to bottom: internal.example.com goes Direct, *.example.com and 10.0.0.0/8 go through proxy, and everything else uses Default." width="100%">
</p>

## Install

| Browser | Install from | Notes |
| --- | --- | --- |
| **Chrome, Brave, Edge** | [Chrome Web Store](https://chromewebstore.google.com/detail/airswitch/dnckmdmcmfpmdeanggkddgahdokealim) | Recommended for Chromium browsers |
| **Firefox** | [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/airswitch/) | Signed Manifest V3 XPI |
| **Manual / Offline** | [GitHub Releases](https://github.com/jpbaking/air-switch/releases) | `chromium-release.zip` & `firefox-release.zip` with `.sha256` checksums |

## Quick start

1. Install AirSwitch from the store above and pin its icon to your browser toolbar.
2. Open **Options → proxy**, fill in **Protocol**, **Server**, and **Port**, then click **Apply changes**.
3. Click the toolbar icon (or press `Alt+Shift+O`) and select **proxy** (or **auto switch** for per-site rules).
4. Back up your setup anytime under **Import/Export → Make backup** (saved locally as a `.bak` file).

Full walkthrough: **[Quickstart guide](https://airswitch.lazyway.io/quickstart.html)**.

## Documentation

The full user guide and privacy documentation live at **[airswitch.lazyway.io](https://airswitch.lazyway.io/)**:

- [Quickstart guide](https://airswitch.lazyway.io/quickstart.html): install, configure a proxy, and set up rules in five minutes
- [FAQ](https://airswitch.lazyway.io/faq.html): IP / CIDR rules, `https://` URL matching, themes, popup shortcuts, and backups
- [Privacy policy](https://airswitch.lazyway.io/privacy.html): what AirSwitch stores, permissions, and zero-egress guarantees
- [Issues](https://github.com/jpbaking/air-switch/issues) & [Releases](https://github.com/jpbaking/air-switch/releases)

## Good to know

- **Bring your own proxy.** AirSwitch is an independent open-source proxy configuration tool — it does not provide proxy servers, VPN services, or advertisements.
- **Need a local proxy for development or a homelab?** Check out **[RustyConduit](https://rustyconduit.lazyway.io/)** (from the same author): run `rusty-conduit-ssh my-bastion` and point an AirSwitch rule at `127.0.0.1:1080`, or import your AirSwitch `.bak` into `rusty-conduit-switch` to reuse the same rules outside the browser.

  <p align="center">
    <img src="docs/img/uc-rusty.svg" alt="An AirSwitch rule routes *.home.internal to a SOCKS5 profile at 127.0.0.1:1080 backed by rusty-conduit-ssh, while everything else goes direct." width="100%">
  </p>

- **Full URL matching on `https://`**: browsers strip paths from `https://` URLs before passing them to PAC scripts; use **Host wildcard**, **IP / CIDR**, or **Host regex** for HTTPS sites.

## Building from source

Most people should install from the stores above. Build from source only for development (requires Node.js 26 LTS and npm). Run everything from the repository root:

```sh
npm ci           # Install the exact dependency versions from package-lock.json
npm run build    # Build the extension -> omega-target-chromium-extension/build
```

Load `omega-target-chromium-extension/build` via **Load unpacked** in `chrome://extensions` or `brave://extensions` (with **Developer mode** enabled).

Before you open a pull request, run the checks that CI runs:

```sh
npm run lint                                  # CoffeeScript lint
npm run typecheck --workspace omega-web       # TypeScript
npm test                                      # Unit tests (needs a build)
npm run test:bundle                           # Proxy decisions of the built bundles
npx playwright install chromium               # Once, for the browser tests
npm run test:e2e                              # The built extension in Chromium and Firefox
```

`npm run release` packs the build into `dist/chromium-release.zip` and `dist/firefox-release.zip` (needs the `zip` command).

### Project structure

- `omega-pac` — Standalone PAC script generator and profile/condition model.
- `omega-target` — Browser-independent options manager and profile application logic.
- `omega-web` — React 19 + TypeScript + Vite options and popup UI (with Vitest unit test suite).
- `omega-target-chromium-extension` — Manifest V3 WebExtension target (Chromium & Firefox).
- `omega-locales` — Gettext `.po` translation catalogs compiled to `_locales/*/messages.json`.
- `scripts` — Build and release script, and the lint and unit test setup.
- `tests` — Tests of the built extension: bundles (`tests/bundle`), Chromium and Firefox (`tests/e2e`).
- `docs` — GitHub Pages site and quickstart guide (`docs/tools` regenerates screenshots).

## Credits & License

AirSwitch is a fork of [ZeroOmega](https://github.com/zero-peak/ZeroOmega) (by the ZeroOmega Authors), which is a Manifest V3 fork of [SwitchyOmega](https://github.com/FelisCatus/SwitchyOmega) (by FelisCatus and [The SwitchyOmega Authors](AUTHORS)).

Licensed under the **[GNU General Public License v3.0](COPYING)** (or later), carried over from upstream.
