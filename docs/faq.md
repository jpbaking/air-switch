---
title: FAQ
description: Answers about AirSwitch rules, IP / CIDR conditions, https:// URL matching, backups, and installing.
---

## What is AirSwitch?
AirSwitch is a strictly offline, zero-egress Manifest V3 proxy switcher forked from [ZeroOmega](https://github.com/zero-peak/ZeroOmega) (which itself was forked from [SwitchyOmega](https://github.com/FelisCatus/SwitchyOmega)).

All cloud syncing (GitHub Gist, WebDAV, `chrome.storage.sync`), remote URL downloads (online rule lists, remote PAC URLs, online restore), background `alarms`, and the issue-reporting links in the extension have been removed.

## How do I install AirSwitch?
Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/airswitch/dnckmdmcmfpmdeanggkddgahdokealim) (Chrome, Brave, Edge) or [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/airswitch/). Then follow the [Quickstart guide](quickstart.html).

## Why can't `[System Proxy]` be selected inside Auto Switch rules?
In Chromium-based browsers (Chrome, Brave, Edge), an Auto Switch profile compiles into a **PAC (Proxy Auto-Config)** script. The PAC specification (`FindProxyForURL`) only supports explicit proxy results (`DIRECT`, `PROXY host:port`, `SOCKS5 host:port`, etc.) and has no directive to fall back to the OS/system proxy per request.

**Workaround:** Create a Proxy or PAC profile with your system proxy's settings and select that profile in your Auto Switch rules.

## How do CIDR / IP rules work?
Select **IP / CIDR** in the Auto Switch condition dropdown:
- Supports IPv4 CIDR (e.g. `10.0.0.0/8`, `192.168.0.0/16`) and IPv6 CIDR (e.g. `fc00::/7`).
- A bare IP without a prefix (e.g. `192.168.1.1` or `::1`) automatically defaults to `/32` (IPv4) or `/128` (IPv6).
- Matches **literal IP hosts** in the URL (e.g. `http://10.1.2.3/`), not domain names resolved via DNS.

## How do I find out which rule a site uses?
Open your Switch Profile and type the address under **Try a URL**. AirSwitch shows the rule that matches, each profile it goes through, and the proxy at the end. It uses the rules as you see them on the page, including changes you have not applied yet, and it does not open the address.

If you have many rules, use **Search rules** to show only the ones that contain a text. You can reorder rules again after you clear the search.

## Why does a rule say "Never used"?
Rules are checked from top to bottom and the first match wins. The warning means that an earlier rule already matches everything this rule could match, so this one never gets a turn. Move it above that rule, or delete it. AirSwitch only warns when it is certain, so a rule without a warning can still be covered by others.

## Full URL matching on `https://`
Since Chrome 52, Chromium strips the path and query string from `https://` URLs before passing them to PAC scripts (for example, `https://example.com/api/v1` is passed as `https://example.com/`). Because of this browser security policy, path-based **URL wildcard** and **URL regex** rules only match full paths on `http://` URLs. For `https://`, use **Host wildcard**, **Host regex** (an advanced condition type), or **IP / CIDR**.

## Which proxy do WebSockets use?
WebSocket addresses (`ws://` and `wss://`) use their own row in a Proxy Profile, under **Show Advanced**. If you leave it on **(use default)**, they use the **(default)** row, not the `http://` or `https://` row.

- In Chromium-based browsers, if **(default)** has no proxy but `https://` or `http://` does, WebSockets use that proxy. Set the WebSocket row to choose another one.
- Chromium's own proxy settings have no field for WebSockets, so AirSwitch uses a PAC script when they need a different proxy from the one Chromium would pick. With a PAC script, Chromium always connects to `localhost` directly, even if your bypass list has `<-loopback>`. To keep that entry working, a profile that has it uses the PAC script only if you set the WebSocket row; otherwise its WebSockets may use the `https://` or `http://` proxy.

There is no `ftp://` row because browsers no longer support FTP. A proxy you saved for it earlier stays in your settings and backups.

## How do I back up and restore my settings?
Go to **Import/Export**:
- Click **Make backup** to download a local `.bak` file.
- Click **Restore from file** to restore from a local `.bak` file. Older SwitchyOmega/ZeroOmega backups are supported—any legacy sync or online rule-list fields are automatically stripped on restore.

A restore replaces **all** your current profiles, rules and settings. AirSwitch first shows how many profiles and rules the backup holds and asks you to confirm. It also keeps a copy of the settings you had, on this device only. To go back to them, click **Undo last restore**.

## Are my proxy passwords in the backup file?
Yes, unless you turn them off. Anyone who opens the file can read them. If you want to share the file or keep it where others can reach it, clear **Include proxy passwords** before you click **Make backup**. The checkbox appears once a profile has a password. After you restore a backup without passwords, enter them again in each profile.

## How do themes work?
By default, AirSwitch starts in **Auto** mode and follows your operating system's light or dark theme automatically. Under **Options → Theme**, you can switch between **Auto**, **Dark**, **Light**, dozens of bundled **Base16 presets**, or **Custom** CSS (applied to both the options page and the toolbar popup).

## Why doesn't my custom CSS load a web font or an image?
Since version 2.2, the extension's own pages cannot load anything from the internet. An `@import`, a web font or a background image with an `http://` or `https://` address in your custom CSS is ignored, because it would tell that server each time you open AirSwitch. Fonts and images still work if you put them in the CSS as `data:` URLs, and so do the fonts installed on your computer.

## Does the toolbar popup support keyboard shortcuts?
Yes. Press `Alt+Shift+O` (customizable under **Options → Interface**) to open the popup, then press `?` or `/` to display shortcut hints: `0` for `[Direct]`, `S` for `[System Proxy]`, `1`–`9` for your custom profiles, `A` to add a condition, `T` to add a temporary rule, `R` to inspect failed requests, `O` to open Options, and arrow keys or `j`/`k` to move through the list. The left and right arrows (or `h`/`l`) close and open the list of profiles under an item.

## Can I switch profiles without opening the popup?
Yes. `Alt+Shift+L` goes back to the profile you used before the current one; press it again to return. You can also assign a key to each of the profiles 1 to 9, which are numbered in the order of the popup. They have no keys until you choose them.

To set or change these keys, click **Configure shortcut** under **Options → Interface**. If another extension or program already uses `Alt+Shift+L`, choose another key.

## Why can't I name a profile starting with `_`?
Names starting with `_` or `__` are reserved for internal profiles (such as attached rule lists) and are disallowed when creating, cloning, or renaming profiles.

## Where do I get a proxy to use with AirSwitch?
AirSwitch only tells the browser which proxy to use; it does not provide one. Use the proxy your workplace, school or provider gives you, or run your own. [rusty-conduit](https://rustyconduit.lazyway.io/), from the same author, has small Rust proxies for development, testing and homelabs, including `rusty-conduit-ssh`, which turns any SSH server you can log in to into a local SOCKS5 proxy. Its `rusty-conduit-switch` and desktop app can also import AirSwitch backups, so your rules work outside the browser too.

## How do I install a development build in Chrome / Brave?
1. Build the project (see [the README](https://github.com/jpbaking/air-switch#building-from-source)).
2. Open `chrome://extensions` or `brave://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select `omega-target-chromium-extension/build`.

## Still stuck?
[Open an issue on GitHub](https://github.com/jpbaking/air-switch/issues).
