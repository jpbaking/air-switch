"""Generates the site's SVG diagrams into docs/img.

Usage: python3 diagrams.py [output-dir]
The visual language (colors, node shapes, animated flow lines) matches
https://rusty-conduit.lazyway.io/ so the two sites read as one family.
"""
import pathlib
import sys
from xml.sax.saxutils import escape

OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).parent.parent / "img")

STYLE = """<style>
svg{--text:#e5e9f0;--muted:#9aa5b8;--node:#172033;--line:#3a4864;--zone:#64748b;--acc:#3b82f6;--acc2:#60a5fa;--ssh:#2dd4bf;--bad:#f87171;--ok:#4ade80;--onacc:#fff}
@media (prefers-color-scheme:light){svg{--text:#111827;--muted:#4b5568;--node:#f3f6fb;--line:#b8c3d4;--zone:#94a3b8;--acc:#2563eb;--acc2:#2563eb;--ssh:#0d9488;--bad:#dc2626;--ok:#16a34a}}
text{font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;fill:var(--text)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.t{font-size:15px;font-weight:600}
.s{font-size:12.5px;fill:var(--muted)}
.c{font-size:13px;fill:var(--muted)}
.zl{font-size:11.5px;font-weight:700;letter-spacing:.08em;fill:var(--zone)}
.bad-t{fill:var(--bad)}
.pt{fill:var(--onacc);font-size:16px;font-weight:700}
.ps{fill:var(--onacc);opacity:.88;font-size:12.5px}
.node{fill:var(--node);stroke:var(--line);stroke-width:1.5}
.prod{fill:var(--acc)}
.sshn{fill:var(--node);stroke:var(--ssh);stroke-width:1.8}
.okn{fill:var(--node);stroke:var(--ok);stroke-width:1.8}
.gone{fill:none;stroke:var(--bad);stroke-width:1.5;stroke-dasharray:5 5}
.zone{fill:none;stroke:var(--zone);stroke-width:1.5;stroke-dasharray:6 6}
.f{fill:none;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:8 7;animation:flow 1.1s linear infinite}
.f-acc{stroke:var(--acc2)}.f-ssh{stroke:var(--ssh)}.f-ok{stroke:var(--ok)}
.f-mute{stroke:var(--zone);animation:none;stroke-dasharray:4 5}
.f-bad{stroke:var(--bad);animation:none;stroke-dasharray:3 6;opacity:.8}
.pipe{fill:none;stroke:var(--ssh);stroke-opacity:.2;stroke-width:24;stroke-linecap:round}
.m-acc{fill:var(--acc2)}.m-ssh{fill:var(--ssh)}.m-ok{fill:var(--ok)}.m-mute{fill:var(--zone)}
@keyframes flow{to{stroke-dashoffset:-30}}
@media (prefers-reduced-motion:reduce){.f{animation:none}}
</style>"""

MARKERS = "<defs>" + "".join(
    f'<marker id="m-{n}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" '
    f'markerWidth="10" markerHeight="10" orient="auto"><path d="M0,0L10,5L0,10z" class="m-{n}"/></marker>'
    for n in ("acc", "ssh", "ok", "mute")
) + "</defs>"


def svg(w, h, title, desc, body):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
        f'role="img" aria-labelledby="title desc">\n'
        f'<title id="title">{escape(title)}</title>\n<desc id="desc">{escape(desc)}</desc>\n'
        f"{STYLE}\n{MARKERS}\n" + "\n".join(body) + "\n</svg>\n"
    )


def text(x, y, s, cls, anchor="middle"):
    return f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}">{escape(s)}</text>'


def rect(x, y, w, h, cls):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" class="{cls}"/>'


def path(d, cls, marker=None):
    m = f' marker-end="url(#m-{marker})"' if marker else ""
    return f'<path d="{d}" class="{cls}"{m}/>'


def box(x, y, w, h, cls, title, sub=None, title_cls="t", sub_cls="s", anchor="middle"):
    tx = x + w / 2 if anchor == "middle" else x + 20
    if sub:
        return [rect(x, y, w, h, cls), text(tx, y + h / 2 - 3, title, title_cls, anchor),
                text(tx, y + h / 2 + 15, sub, sub_cls, anchor)]
    return [rect(x, y, w, h, cls), text(tx, y + h / 2 + 5, title, title_cls, anchor)]


def hero():
    b = [text(555, 26, "ACTIVE PROFILE · PICK ONE", "zl"), text(820, 26, "WHERE TRAFFIC GOES", "zl")]
    b += box(20, 162, 150, 60, "node", "Your browser", "every request")
    b.append(path("M170,192H207", "f f-acc", "acc"))
    b += [rect(210, 132, 190, 120, "prod"), text(305, 182, "AirSwitch", "pt mono"),
          text(305, 202, "toolbar popup", "ps"), text(305, 220, "Alt+Shift+O", "ps mono")]
    b += [path("M400,192H430", "f f-acc"), path("M430,70V320", "f f-mute")]
    rows = [
        (70, "f-ok", "ok", "[Direct]", "no proxy", "The internet", "straight out", "t"),
        (153, "f-acc", "acc", "proxy", "Proxy Profile", "proxy.example.com:8080", "HTTP · HTTPS · SOCKS4 · SOCKS5", "c mono"),
        (237, "f-ssh", "ssh", "auto switch", "Switch Profile", "Direct or a proxy", "first matching rule wins", "t"),
        (320, "f-mute", "mute", "[System Proxy]", "the default after install", "Your OS proxy settings", "as if AirSwitch were off", "t"),
    ]
    for c, f, m, name, sub, tgt, tsub, tcls in rows:
        b.append(path(f"M430,{c}H452", f"f {f}", m))
        b += box(455, c - 25, 200, 50, "node", name, sub, "t mono", "s", "start")
        b.append(path(f"M655,{c}H697", f"f {f}", m))
        b += box(700, c - 25, 240, 50, "node", tgt, tsub, tcls)
    b.append(text(480, 372, "Switching profiles takes one click and applies right away, with no browser restart.", "s"))
    return svg(960, 380, "AirSwitch: one active profile for the whole browser",
               "Every request from your browser goes through AirSwitch, which applies the profile you picked in "
               "the toolbar popup: [Direct] sends traffic straight out, a Proxy Profile sends it through one proxy "
               "server, an auto switch profile picks direct or a proxy per site by rules, and [System Proxy] uses "
               "your operating system's proxy settings.", b)


def flow_switch():
    b = [text(575, 40, "RULES · TOP TO BOTTOM · FIRST MATCH WINS", "zl")]
    b += box(20, 170, 140, 60, "node", "Page request", "host and URL")
    b.append(path("M160,200H197", "f f-acc", "acc"))
    b += [rect(200, 150, 190, 100, "prod"), text(295, 196, "auto switch", "pt mono"),
          text(295, 216, "Switch Profile", "ps")]
    b += [path("M390,200H425", "f f-acc"), path("M425,92V284", "f f-mute")]
    rows = [
        (92, "1", "internal.example.com", "Host wildcard", "f-ok", "ok", "[Direct]", "straight out"),
        (156, "2", "*.example.com", "Host wildcard", "f-acc", "acc", "proxy", "proxy.example.com:8080"),
        (220, "3", "10.0.0.0/8", "IP / CIDR", "f-acc", "acc", "proxy", "same profile, another rule"),
        (284, "", "Default", "no rule matched", "f-ok", "ok", "[Direct]", "straight out"),
    ]
    for c, n, cond, kind, f, m, tgt, tsub in rows:
        b.append(path(f"M425,{c}H447", f"f {f}", m))
        b.append(rect(450, c - 24, 250, 48, "node"))
        if n:
            b.append(text(466, c + 5, n, "s", "start"))
        b += [text(490, c - 2, cond, "c mono", "start"), text(490, c + 15, kind, "s", "start")]
        b.append(path(f"M700,{c}H757", f"f {f}", m))
        b += box(760, c - 24, 180, 48, "node", tgt, tsub, "t mono")
    b.append(text(480, 346, "wiki.example.com skips rule 1, matches rule 2, and goes through proxy.", "s"))
    b.append(text(480, 368, "http://10.1.2.3/ matches rule 3. IP / CIDR rules match IP addresses in the URL, not resolved names.", "s"))
    return svg(960, 390, "AirSwitch auto switch: rules pick a profile per request",
               "A page request reaches the auto switch profile, whose rules run top to bottom and stop at the first "
               "match: internal.example.com goes direct, any other *.example.com host and any IP in 10.0.0.0/8 go "
               "through the proxy profile, and everything else uses the Default row, which goes direct.", b)


def flow_offline():
    b = [text(140, 26, "STAYS ON YOUR DEVICE", "zl"), text(700, 26, "REMOVED FROM THE FORK", "zl")]
    b += [rect(290, 110, 190, 80, "prod"), text(385, 146, "AirSwitch", "pt mono"),
          text(385, 166, "profiles · rules · settings", "ps")]
    b += box(20, 58, 240, 60, "okn", "Browser storage", "extension storage · IndexedDB")
    b += box(20, 182, 240, 60, "okn", "airswitch.bak", "Make backup → a file you save", "t mono")
    b += [path("M290,135H275V88H263", "f f-ok", "ok"), path("M290,165H275V212H263", "f f-ok", "ok")]
    b += [path("M480,150H505", "f f-bad"), path("M505,62V238", "f f-bad")]
    rows = [
        (62, "Cloud sync", "GitHub Gist · WebDAV · storage.sync"),
        (150, "Telemetry", "analytics · crash reports · ads"),
        (238, "Remote downloads", "online rule lists · PAC URLs · restore"),
    ]
    for c, name, sub in rows:
        b.append(path(f"M505,{c}H530", "f f-bad"))
        b += box(530, c - 27, 270, 54, "gone", name, sub, "t", "s", "start")
        b.append(text(815, c + 5, "✕ removed", "s bad-t", "start"))
    b.append(text(480, 296, "The only network traffic is the browsing you choose to route through your own proxies.", "s"))
    return svg(960, 310, "Where AirSwitch keeps your settings",
               "AirSwitch stores profiles, rules and settings in the browser's local extension storage and writes "
               "backups only to a file you save. Cloud sync, telemetry, and remote rule-list, PAC and backup "
               "downloads were removed from the fork, so AirSwitch never contacts a server.", b)


def uc_rusty():
    b = [rect(20, 115, 180, 90, "prod"), text(110, 156, "AirSwitch", "pt mono"), text(110, 176, "auto switch", "ps")]
    b += [path("M200,160H225", "f f-acc"), path("M225,75V245", "f f-mute")]
    b.append(path("M225,75H297", "f f-ssh", "ssh"))
    b += [rect(300, 37, 220, 76, "sshn"), text(410, 62, "rusty-conduit-ssh", "t mono"),
          text(410, 81, "SOCKS5 127.0.0.1:1080", "s mono"), text(410, 99, "rule: *.home.internal", "s")]
    b += ['<path d="M520,75H650" class="pipe"/>', path("M520,75H647", "f f-ssh", "ssh"),
          text(585, 56, "ssh -D tunnel", "s")]
    b += box(650, 50, 120, 50, "node", "bastion", "your SSH host")
    b.append(path("M770,75H787", "f f-ssh", "ssh"))
    b += [rect(790, 20, 160, 112, "zone"), text(870, 42, "HOMELAB", "zl"),
          text(870, 68, "nas.home.internal", "s mono"), text(870, 88, "git.home.internal", "s mono"),
          text(870, 116, "names resolve here", "s")]
    b.append(path("M225,245H297", "f f-ok", "ok"))
    b += box(300, 217, 220, 56, "node", "[Direct]", "everything else", "t mono")
    b.append(path("M520,245H797", "f f-ok", "ok"))
    b += box(800, 217, 140, 56, "node", "The internet", "straight out")
    b.append(text(480, 316, "Same rules outside the browser: rusty-conduit-switch and Rusty Conduit GUI import AirSwitch backups.", "s"))
    return svg(960, 330, "AirSwitch with rusty-conduit-ssh",
               "An AirSwitch auto switch rule sends *.home.internal to a SOCKS5 profile at 127.0.0.1:1080, where "
               "rusty-conduit-ssh carries it through an SSH tunnel to a bastion and on to the homelab network, where "
               "those names resolve. Everything else goes direct to the internet. rusty-conduit-switch and Rusty "
               "Conduit GUI can import the same rules from an AirSwitch backup.", b)


OUT.mkdir(parents=True, exist_ok=True)
for name, fn in [("hero", hero), ("flow-switch", flow_switch), ("flow-offline", flow_offline), ("uc-rusty", uc_rusty)]:
    (OUT / f"{name}.svg").write_text(fn(), encoding="utf-8")
    print("wrote", OUT / f"{name}.svg")
