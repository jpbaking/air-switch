---
title: Quickstart guide
description: Install AirSwitch, add your proxy, switch from the toolbar, and route sites by rules, in about five minutes.
lede: From installing AirSwitch to routing traffic through your proxy, in about five minutes. You need the address and port of a proxy server you can use; AirSwitch does not provide one.
---

## 1. Install the extension

- **Chrome, Brave, Edge:** install from the [Chrome Web Store](https://chromewebstore.google.com/detail/airswitch/dnckmdmcmfpmdeanggkddgahdokealim).
- **Firefox:** install from [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/airswitch/).

After installing, pin AirSwitch to the toolbar so its icon is always visible (the puzzle-piece icon in Chrome, or the extensions menu in Firefox).

The options page opens automatically the first time, with a short guided tour. Click **Next** to take the tour, or **Skip guide** to go straight to the settings. You can reopen the options page at any time from the toolbar icon → **Options**.

![Welcome dialog shown on first run](images/01-welcome.png)

## 2. Set up a proxy profile

A **profile** is a named proxy setup. AirSwitch starts with a sample Proxy Profile called **proxy** and a sample Switch Profile called **auto switch**. You can edit those, or click **New profile…** in the sidebar to make your own:

![New Profile dialog with the four profile types](images/02-new-profile.png)

- **Proxy Profile** sends all traffic through one proxy server. Start here.
- **Switch Profile** picks a profile per site using rules (see step 4).
- **PAC Profile** uses a PAC script you paste in. Only needed if you already have one.
- **Virtual Profile** stands in for another profile, so you can change many rules at once.

Open your Proxy Profile and fill in the **(default)** row:

1. **Protocol:** `HTTP`, `HTTPS`, `SOCKS4` or `SOCKS5`, depending on your proxy.
2. **Server:** the proxy's host name or IP address, for example `proxy.example.com`.
3. **Port:** for example `8080`.
4. If the proxy needs a username and password, click the lock button at the end of the row.
5. Click **Apply changes** in the sidebar. Nothing is saved until you do.

![Proxy profile with protocol, server, and port filled in](images/03-proxy-profile.png)

To use a different proxy for some kinds of traffic, click **Show Advanced**. It adds a row each for `http://`, `https://` and WebSocket (`ws://` and `wss://`) addresses. A row left on **(use default)** follows the **(default)** row.

![The advanced rows, with a separate SOCKS5 proxy for WebSocket addresses](images/08-websocket-proxy.png)

The **Bypass List** lists hosts that always connect directly, one per line. Local addresses (`127.0.0.1`, `::1`, `localhost`) are there by default. Use the header action bar at the top right of any profile to **Export PAC**, **Clone**, **Rename**, or **Delete** it, or click the color swatch next to the title to change its color.

## 3. Switch profiles from the toolbar

Click the AirSwitch toolbar icon (or press **Alt+Shift+O**) and pick a profile. The highlighted entry is the active one.

![The toolbar popup listing profiles](images/05-popup.png){: .small}

- **[Direct]** connects without any proxy.
- **[System Proxy]** uses your operating system's proxy settings. This is the default.
- Your own profiles (here **proxy** and **auto switch**) follow.
- **Options** opens the settings page.

That's it: choose your Proxy Profile and the browser's traffic goes through it. Choose **[Direct]** or **[System Proxy]** to turn it off again.

**Keyboard shortcuts in the popup:** press `?` (or `/`) inside the popup to show key hints — `0` for `[Direct]`, `S` for `[System Proxy]`, `1`–`9` for custom profiles, `A` to add a condition, `T` for a temporary rule, `R` for failed requests, `O` for Options, and arrow keys or `j`/`k` to navigate.

**Without the popup:** press **Alt+Shift+L** to go back to the last profile you used. You can also assign keys to profiles 1 to 9 under **Options → Interface**.

![Diagram: the active profile decides where every request from the browser goes](img/hero.svg){: .diagram}

## 4. Use rules to switch automatically (optional) {#rules}

If you only want *some* sites to use a proxy, use a Switch Profile such as **auto switch**. Each row is a rule: a condition and the profile to use when it matches. Rules are checked top to bottom and the first match wins; anything that matches no rule uses the **Default** row at the bottom.

![Auto switch rules with host wildcard and IP/CIDR conditions](images/04-auto-switch.png)

![Diagram: rules run top to bottom and the first match picks the profile](img/flow-switch.svg){: .diagram}

In this example:

| Condition | Matches | Uses |
| --- | --- | --- |
| Host wildcard `internal.example.com` | that exact host | [Direct] |
| Host wildcard `*.example.com` | every subdomain of example.com | proxy |
| IP / CIDR `10.0.0.0/8` | sites addressed by an IP in 10.x.x.x | proxy |
| IP / CIDR `192.168.100.0/24` | a local subnet | proxy |
| IP / CIDR `fc00::/7` | IPv6 unique local addresses | proxy |
| Host wildcard `*.homelab.internal` | private homelab hosts | proxy |
| Host wildcard `docs.internal.example` | an internal docs host | [Direct] |
| Default | everything else | [Direct] |

To add a rule, click **+ Add condition**, choose a **Condition Type**, type the pattern, and choose a **Profile**. Use the **ON** switch to temporarily disable a rule without deleting it, drag the handle (or click the up/down arrows) in the **Sort** column to reorder, and use the row action buttons to delete, clone, or attach a note. Click **Edit source code** in the top right to bulk-edit rules as text. Then click **Apply changes**, and select the Switch Profile in the toolbar popup to turn it on.

### Check your rules

Type an address under **Try a URL** to see which rule matches it and which proxy it gets, including changes you have not applied yet. Nothing is opened or sent.

A rule marked **Never used** can't match, because a rule above it already covers it. In a long list, **Search rules** shows only the rules that contain a text.

![A URL typed under Try a URL, with the rule that matches it marked in the list](images/09-try-a-url.png)

Tips:

- **IP / CIDR** accepts `10.0.0.0/8`, `192.168.1.1` or `fc00::/7`. It matches URLs that use a literal IP address, not domain names.
- For `https://` sites, use **Host wildcard** or **IP / CIDR** (or **Host regex**, after turning on **Show advanced condition types** under **Interface**). Browsers hide the path of `https://` URLs from proxy rules, so URL-based conditions only see full paths on `http://`. See the [FAQ](faq.html) for details.
- **[System Proxy]** cannot be used inside rules. Create a Proxy Profile with your system proxy's address instead.

## 5. Back up your settings

Under **Import/Export**, click **Make backup** to save a `.bak` file to your computer. Click **Restore from file** to load one back. Backups from SwitchyOmega and ZeroOmega work too.

- A backup holds your proxy passwords, and anyone who opens the file can read them. Clear **Include proxy passwords** to leave them out.
- A restore replaces all your settings, so AirSwitch shows what the backup holds and asks first. If you change your mind, click **Undo last restore**.

![The question before a restore, with the number of profiles and rules in the backup](images/10-restore.png)

![Import/Export page with backup and restore buttons](images/06-import-export.png)

Backups are only stored where you save them; AirSwitch never uploads anything.

## Other settings

**Interface** holds options such as refreshing the current tab when you switch profiles, quick-switch profile cycling, the startup profile, advanced condition types, and the keyboard shortcut.

**Built-in** (under **Profiles** in the sidebar) lets you customize the colors of `[Direct]` and `[System Proxy]`.

**Theme** switches the options page and popup between **Auto** (follows your system light/dark preference by default), **Dark**, **Light**, dozens of **Base16 presets**, or **Custom** CSS (which remembers your last custom stylesheet when switching modes). The screenshots in this guide use a dark palette matched to this site.

![Interface settings page](images/07-interface.png)

## Go further with rusty-conduit

AirSwitch only sets the browser's proxy; you still need a proxy to point it at. [rusty-conduit](https://rustyconduit.lazyway.io/) is a family of small, fast proxies in single Rust binaries, from the same author:

- **Reach a homelab or private network:** run `rusty-conduit-ssh my-bastion`, then point an AirSwitch rule such as `*.home.internal` at a SOCKS5 profile on `127.0.0.1:1080`.
- **Use the same rules outside the browser:** `rusty-conduit-switch` and the Rusty Conduit GUI desktop app import AirSwitch backups, so command-line tools, SDKs and containers can follow the rules you already wrote.

![Diagram: an AirSwitch rule sends homelab hosts through rusty-conduit-ssh and everything else direct](img/uc-rusty.svg){: .diagram}

## Need help?

- [FAQ](faq.html)
- [Privacy policy](privacy.html)
- [Open an issue](https://github.com/jpbaking/air-switch/issues)
