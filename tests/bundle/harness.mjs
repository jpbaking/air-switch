// Loads the built browser bundles the way the extension's service worker does, and asks them
// which proxy every test URL gets.
import fs from 'node:fs';
import { BlockList, isIP } from 'node:net';
import path from 'node:path';
import vm from 'node:vm';
import { options, profileNames, urls } from './fixture.mjs';

// Wednesday, 2026-03-04 10:30 local time: inside both the weekday and the time condition.
const NOW = [2026, 2, 4, 10, 30];

function fixedDate() {
  return class extends Date {
    constructor(...args) { args.length ? super(...args) : super(...NOW); }
  };
}

export function load(extensionDir, files) {
  const sandbox = { console, setTimeout, clearTimeout, setInterval, clearInterval, URL, atob, btoa };
  sandbox.self = sandbox.window = sandbox.global = sandbox;
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of files) {
    const full = path.join(extensionDir, 'js', file);
    vm.runInContext(fs.readFileSync(full, 'utf8'), context, { filename: full });
  }
  return sandbox;
}

// The PAC helpers a browser provides. Hosts are never resolved: only IP literals match.
function inSubnet(host, network, prefix) {
  const family = isIP(host);
  if (!family || family !== isIP(network)) return false;
  const list = new BlockList();
  list.addSubnet(network, prefix, `ipv${family}`);
  return list.check(host, `ipv${family}`);
}
const maskBits = (mask) =>
  mask.split('.').reduce((n, part) => n + Number(part).toString(2).replaceAll('0', '').length, 0);
const pacHelpers = {
  isInNet: (host, network, mask) => inSubnet(host, network, maskBits(mask)),
  isInNetEx: (host, cidr) => inSubnet(host, cidr.split('/')[0], Number(cidr.split('/')[1])),
  dnsResolve: (host) => (isIP(host) ? host : null),
};

function runPac(script) {
  const context = vm.createContext({ Date: fixedDate(), ...pacHelpers });
  vm.runInContext(script, context);
  return (url) => {
    const host = new URL(url.replace(/^(wss?|ftp):/, 'http:')).hostname.replace(/^\[|\]$/g, '');
    return vm.runInContext(`FindProxyForURL(${JSON.stringify(url)}, ${JSON.stringify(host)})`, context);
  };
}

// The proxy script Firefox runs: it gets its options in a message and returns proxy details.
function runWebextScript(extensionDir) {
  let deliver;
  const sent = [];
  const browser = { runtime: { onMessage: { addListener: (f) => { deliver = f; } }, sendMessage: (m) => { sent.push(m); } } };
  const context = vm.createContext({ browser, URL });
  vm.runInContext('var self = this, window = this, global = this;', context);
  const file = path.join(extensionDir, 'js/omega_webext_proxy_script.min.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  const results = {};
  for (const name of ['mixed', 'beta', 'sockets']) {
    deliver({ event: 'proxyScriptStateChanged', options: clone(options), state: { currentProfileName: name } });
    results[name] = Object.fromEntries(urls.map((url) => {
      const { hostname } = new URL(url.replace(/^(wss?|ftp):/, 'http:'));
      return [url, vm.runInContext(`FindProxyForURL(${JSON.stringify(url)}, ${JSON.stringify(hostname)})`, context)];
    }));
  }
  return { sent, results };
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const shape = (value) => Object.keys(value).sort();

export function describeBundles(extensionDir) {
  const { OmegaPac } = load(extensionDir, ['omega_pac.min.js']);
  const all = load(extensionDir, ['omega_pac.min.js', 'omega_target.min.js']);
  const { PacGenerator, Conditions, RuleList } = OmegaPac;
  const pac = {};
  const direct = {};
  for (const name of profileNames) {
    const plain = PacGenerator.script(clone(options), name).print_to_string();
    const small = PacGenerator.compress(PacGenerator.script(clone(options), name)).print_to_string();
    const [a, b] = [runPac(PacGenerator.ascii(plain)), runPac(PacGenerator.ascii(small))];
    pac[name] = Object.fromEntries(urls.map((url) => {
      const result = a(url);
      if (b(url) !== result) throw new Error(`${name}: compressed PAC differs for ${url}`);
      return [url, result];
    }));
  }
  // The same conditions matched in JavaScript, which the popup and the badge use instead of the PAC.
  for (const [key, profile] of Object.entries(options)) {
    if (!key.startsWith('+c_') || /weekday|time/.test(key)) continue;
    const { condition } = profile.rules[0];
    direct[key] = {
      text: Conditions.str(clone(condition)),
      matches: urls.filter((url) => Conditions.match(clone(condition), Conditions.requestFromUrl(url))),
    };
  }
  const composed = RuleList.Switchy.compose({ rules: clone(options['+mixed'].rules), defaultProfileName: 'direct' });
  return {
    api: { OmegaPac: shape(OmegaPac), OmegaTarget: shape(all.OmegaTarget) },
    baseDomains: Object.fromEntries(
      ['a.b.example.co.uk', 'www.example.com', 'x.github.io', '192.168.1.1', 'localhost']
        .map((host) => [host, OmegaPac.getBaseDomain(host)])),
    composed,
    reparsed: RuleList.Switchy.parse(composed, 'alpha', 'direct').map((r) => [r.condition.conditionType, r.profileName]),
    direct,
    pac,
    webext: runWebextScript(extensionDir),
  };
}
