---
title: AirSwitch
---

AirSwitch is a proxy switcher for Chrome, Brave, Edge and Firefox. Manage several proxies and switch between them in one click, or let rules pick the right proxy for each site automatically.

It is strictly offline: **zero** outgoing network requests, **zero** cloud syncing, **zero** telemetry.

## Install

- **Chrome, Brave, Edge:** [Chrome Web Store](https://chromewebstore.google.com/detail/airswitch/dnckmdmcmfpmdeanggkddgahdokealim)
- **Firefox:** [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/airswitch/)

Then follow the **[Quickstart guide](quickstart.html)** to set up your first proxy in a few minutes.

![The AirSwitch auto switch rules editor](images/04-auto-switch.png)

## Highlights

- **100% offline.** No GitHub Gist or WebDAV sync, no `chrome.storage.sync`, no online rule lists, no remote PAC URLs.
- **IP / CIDR rules built in.** Route `10.0.0.0/8`, `192.168.1.1` or `fc00::/7` through a proxy without advanced settings.
- **Brings your old settings along.** Import `.bak` backups from SwitchyOmega or ZeroOmega; legacy sync and online fields are stripped automatically.

## More

- [Quickstart guide](quickstart.html)
- [FAQ](https://github.com/jpbaking/air-switch/blob/main/FAQ.md)
- [Privacy policy](https://github.com/jpbaking/air-switch/blob/main/PRIVACY.md)
- [Report an issue](https://github.com/jpbaking/air-switch/issues)
- [Source code](https://github.com/jpbaking/air-switch) (GPLv3)

AirSwitch is a fork of [ZeroOmega](https://github.com/zero-peak/ZeroOmega) and [SwitchyOmega](https://github.com/FelisCatus/SwitchyOmega). It does not provide proxy servers or VPN services; you bring your own proxy.
