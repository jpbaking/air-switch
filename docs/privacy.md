---
title: Privacy Policy
description: AirSwitch collects nothing, uploads nothing, and makes zero external network requests.
---

**Short version:** AirSwitch collects **nothing**, uploads **nothing**, and makes **zero** external network requests.

![Diagram: settings stay in browser storage and local backup files; cloud sync, telemetry and remote downloads were removed](img/flow-offline.svg){: .diagram}

## Data Storage
- All proxy profiles, switch rules, and settings are stored **locally** in your browser's extension storage (`chrome.storage.local` / `IndexedDB`).
- AirSwitch does **not** use cloud sync (`chrome.storage.sync`, GitHub Gist, or WebDAV).
- Local backups exported via **Import/Export → Make backup** are saved directly to your device and never transmitted anywhere. They include your proxy passwords unless you clear **Include proxy passwords**.
- When you restore a backup, AirSwitch keeps one copy of your previous settings, including passwords, in `IndexedDB` on your device, so you can undo the restore. The next restore replaces it, and removing the extension deletes it.

## Network Activity
- AirSwitch contains **no** telemetry, analytics, crash reporting, ads, or remote update fetchers.
- AirSwitch does **not** download remote PAC URLs, online rule lists, or remote backup files.
- The only `fetch` calls in the extension read static theme files bundled inside the extension package itself.
- The extension's pages have a content security policy that stops them from loading anything from the internet, including from your own custom CSS.

## Permissions
- `proxy`: Required to apply your chosen proxy profile or Auto Switch PAC script.
- `tabs` / `webRequest` / `webRequestAuthProvider` / `contextMenus`: Used locally to display the active tab's matched rule, monitor failed requests in the optional local Network Monitor, and handle proxy authentication when configured.
- `storage` / `unlimitedStorage`: Used exclusively for local storage of your profiles and settings.

## This Website
This site is a static page hosted on GitHub Pages. AirSwitch itself never contacts it; the extension only links here. GitHub may log visits to this site as described in the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Contact
If you have questions about this policy, please open an issue at [github.com/jpbaking/air-switch/issues](https://github.com/jpbaking/air-switch/issues).
