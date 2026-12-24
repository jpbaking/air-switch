// Options and URLs that cover every profile and condition type AirSwitch supports.
const c = (conditionType, extra = {}) => ({ conditionType, ...extra });
const rule = (profileName, condition) => ({ profileName, condition });
const fixed = (name, port, extra = {}) => ({
  name, profileType: 'FixedProfile', color: '#99ccee', revision: '1',
  fallbackProxy: { scheme: 'http', host: `${name}.proxy.test`, port }, bypassList: [], ...extra,
});

const conditions = {
  true: c('TrueCondition'),
  false: c('FalseCondition', { pattern: 'disabled' }),
  urlRegex: c('UrlRegexCondition', { pattern: '^https?://re\\.test/(a|b)\\d+$' }),
  urlWildcard: c('UrlWildcardCondition', { pattern: '*://*.wild.test/path/*|http://alt.test/*' }),
  hostRegex: c('HostRegexCondition', { pattern: '^h\\d+\\.example\\.(com|org)$' }),
  hostWildcard: c('HostWildcardCondition', { pattern: '*.example.com' }),
  hostWildcardStrict: c('HostWildcardCondition', { pattern: '**.example.org|plain.test' }),
  bypassLocal: c('BypassCondition', { pattern: '<local>' }),
  bypassPort: c('BypassCondition', { pattern: 'http://bypass.test:8080' }),
  bypassCidr: c('BypassCondition', { pattern: '10.0.0.0/8' }),
  keyword: c('KeywordCondition', { pattern: 'needle' }),
  ip4: c('IpCondition', { ip: '192.168.1.0', prefixLength: 24 }),
  ip6: c('IpCondition', { ip: '2001:db8::', prefixLength: 32 }),
  levels: c('HostLevelsCondition', { minValue: 3, maxValue: 4 }),
  weekday: c('WeekdayCondition', { startDay: 1, endDay: 5 }),
  time: c('TimeCondition', { startHour: 9, endHour: 17 }),
};

const switchyList = `[SwitchyOmega Conditions]
@with result

*.listed.test +alpha
HostWildcard: *.kw.test +beta
UrlRegex: ^http://ur\\.test/ +alpha
Ip: 172.16.0.0/12 +beta
* +direct
`;
const autoProxyList = `[AutoProxy 0.2.9]
||blocked.test
|https://exact.test/start
@@||allowed.blocked.test
/^https?:\\/\\/rx\\d+\\.test\\//
keywordish.test/some
! comment
`;

export const options = {
  schemaVersion: 2,
  '+alpha': fixed('alpha', 3128),
  '+beta': fixed('beta', 1080, {
    fallbackProxy: { scheme: 'socks5', host: 'beta.proxy.test', port: 1080 },
    proxyForHttps: { scheme: 'https', host: 'tls.proxy.test', port: 443 },
    proxyForHttp: { scheme: 'socks4', host: 's4.proxy.test', port: 1081 },
    bypassList: [conditions.bypassLocal, conditions.bypassPort, conditions.bypassCidr],
  }),
  '+sockets': fixed('sockets', 3129, {
    proxyForWs: { scheme: 'socks5', host: 'ws.proxy.test', port: 1082 },
  }),
  '+pac': {
    name: 'pac', profileType: 'PacProfile', color: '#ccc', revision: '1', pacUrl: '',
    pacScript: 'function FindProxyForURL(u,h){return h==="viapac.test"?"PROXY inner:1":"DIRECT"}',
  },
  '+virtual': { name: 'virtual', profileType: 'VirtualProfile', color: '#ccc', defaultProfileName: 'beta', rules: [] },
  '+switchy': {
    name: 'switchy', profileType: 'RuleListProfile', format: 'Switchy', color: '#ccc',
    matchProfileName: 'alpha', defaultProfileName: 'direct', ruleList: switchyList, sourceUrl: '',
  },
  '+autoproxy': {
    name: 'autoproxy', profileType: 'RuleListProfile', format: 'AutoProxy', color: '#ccc',
    matchProfileName: 'beta', defaultProfileName: 'direct', ruleList: autoProxyList, sourceUrl: '',
  },
  '+mixed': {
    name: 'mixed', profileType: 'SwitchProfile', color: '#9d9', defaultProfileName: 'switchy',
    rules: [
      rule('direct', conditions.false), rule('alpha', conditions.urlRegex),
      rule('virtual', conditions.urlWildcard), rule('pac', conditions.keyword),
      rule('autoproxy', c('HostWildcardCondition', { pattern: '*blocked.test' })),
      rule('beta', conditions.ip4), rule('beta', conditions.ip6),
    ],
  },
};
// One switch profile per condition, so each condition's compiled form is checked alone.
for (const [key, condition] of Object.entries(conditions)) {
  options[`+c_${key}`] = {
    name: `c_${key}`, profileType: 'SwitchProfile', color: '#9d9',
    defaultProfileName: 'direct', rules: [rule('alpha', condition)],
  };
}

export const profileNames = Object.keys(options).filter((k) => k[0] === '+').map((k) => k.slice(1));

export const urls = [
  'http://re.test/a1', 'https://re.test/b22', 'http://re.test/c1',
  'https://x.wild.test/path/1', 'https://wild.test/path/1', 'http://alt.test/anything',
  'http://h1.example.com/', 'http://h2.example.org/', 'http://a.b.example.com/', 'http://example.com/',
  'http://example.org/', 'http://sub.example.org/', 'http://plain.test/', 'http://localhost/', 'http://intranet/',
  'http://bypass.test:8080/', 'http://bypass.test/', 'http://10.1.2.3/', 'http://11.1.2.3/',
  'http://needle.test/', 'http://host.test/needle', 'https://host.test/needle',
  'http://192.168.1.77/', 'http://192.168.2.77/', 'http://[2001:db8::1]/', 'http://[2001:db9::1]/',
  'http://one.test/', 'http://a.b.c.d.e.test/', 'http://x.listed.test/', 'http://x.kw.test/',
  'http://ur.test/z', 'http://172.20.0.1/', 'http://blocked.test/', 'http://allowed.blocked.test/',
  'https://exact.test/start/x', 'https://exact.test/other', 'http://rx7.test/', 'http://keywordish.test/some',
  'http://viapac.test/', 'ftp://files.test/', 'wss://socket.example.com/chat',
  'ws://socket.example.com/chat',
];
