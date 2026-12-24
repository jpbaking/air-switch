import React, { useEffect, useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { FixedProfile, OmegaCondition, ProxyAuth, ProxyServer } from '../../lib/types';
import { FixedAuthModal } from './FixedAuthModal';
import type { ProfileEditorProps } from './shared';

type UrlScheme = '' | 'http' | 'https' | 'ws';
type ProxyProp = 'fallbackProxy' | 'proxyForHttp' | 'proxyForHttps' | 'proxyForWs';

export const urlSchemes: UrlScheme[] = ['', 'http', 'https', 'ws'];

export const proxyProperties: Record<UrlScheme, ProxyProp> = {
  '': 'fallbackProxy',
  http: 'proxyForHttp',
  https: 'proxyForHttps',
  ws: 'proxyForWs',
};

const schemeDisp: Record<UrlScheme, string | null> = {
  '': null,
  http: 'http://',
  https: 'https://',
  ws: 'ws://, wss://',
};

const defaultPort: Record<ProxyServer['scheme'], number> = {
  http: 80,
  https: 443,
  socks4: 1080,
  socks5: 1080,
};

const proxyProtocols: Array<{ label: string; value: ProxyServer['scheme'] }> = [
  { label: 'HTTP', value: 'http' },
  { label: 'HTTPS', value: 'https' },
  { label: 'SOCKS4', value: 'socks4' },
  { label: 'SOCKS5', value: 'socks5' },
];

function socks5AuthSupported(): boolean {
  const b = (globalThis as { browser?: { proxy?: { onRequest?: unknown } } }).browser;
  return b?.proxy?.onRequest != null;
}

function isAuthSupported(scheme: ProxyServer['scheme']): boolean {
  if (scheme === 'http' || scheme === 'https') return true;
  if (scheme === 'socks5') return socks5AuthSupported();
  return false;
}

export function bypassListToText(list: OmegaCondition[] | undefined): string {
  return (list ?? []).map((item) => item.pattern ?? '').join('\n');
}

export function textToBypassList(text: string): OmegaCondition[] {
  return text
    .split(/\r?\n/)
    .filter((entry) => entry)
    .map((entry) => ({ conditionType: 'BypassCondition', pattern: entry }));
}

export const FixedProfileEditor: React.FC<ProfileEditorProps> = ({ profile: rawProfile, onChange }) => {
  const profile = rawProfile as FixedProfile;
  const fallback = profile.fallbackProxy;
  const hasAdvanced = urlSchemes.some((s) => s && profile[proxyProperties[s]]);
  const [expanded, setExpanded] = useState(false);
  const showAdvanced = expanded || hasAdvanced;
  const [authScheme, setAuthScheme] = useState<UrlScheme | null>(null);

  const bypassText = bypassListToText(profile.bypassList);
  const [bypassDraft, setBypassDraft] = useState(bypassText);
  useEffect(() => setBypassDraft(bypassText), [bypassText]);

  const proxyDNS = (profile.proxyDNS as boolean | undefined) ?? true;

  const setProtocol = (scheme: UrlScheme, value: string) => {
    const prop = proxyProperties[scheme];
    onChange((p) => {
      const fixed = p as FixedProfile;
      if (!value) {
        delete fixed[prop];
        return;
      }
      const proxyScheme = value as ProxyServer['scheme'];
      const existing = fixed[prop];
      if (existing) {
        existing.scheme = proxyScheme;
        return;
      }
      const base = scheme ? fixed.fallbackProxy : undefined;
      let port: number | undefined;
      if (base && proxyScheme === base.scheme) port = base.port;
      fixed[prop] = {
        scheme: proxyScheme,
        host: base?.host ?? 'example.com',
        port: port ?? defaultPort[proxyScheme],
      };
    });
  };

  const setProxyField = (scheme: UrlScheme, field: 'host' | 'port', value: string) => {
    const prop = proxyProperties[scheme];
    onChange((p) => {
      const proxy = (p as FixedProfile)[prop];
      if (!proxy) return;
      if (field === 'host') {
        proxy.host = value;
      } else {
        const port = parseInt(value, 10);
        (proxy as { port: number | null }).port = Number.isNaN(port) ? null : port;
      }
    });
  };

  const saveAuth = (scheme: UrlScheme, auth: ProxyAuth | undefined) => {
    const prop = proxyProperties[scheme];
    onChange((p) => {
      const fixed = p as FixedProfile;
      if (!auth?.username) {
        if (fixed.auth) fixed.auth[prop] = undefined;
      } else {
        fixed.auth ??= {};
        fixed.auth[prop] = auth;
      }
    });
    setAuthScheme(null);
  };

  const authProxy = authScheme !== null ? profile[proxyProperties[authScheme]] : undefined;

  return (
    <>
      <Card title={tr('options_group_proxyServers')}>
        <div className="as-table-wrap">
          <table className="as-table" data-testid="fixed-servers">
            <thead>
              <tr>
                <th>{tr('options_proxy_scheme')}</th>
                <th>{tr('options_proxy_protocol')}</th>
                <th>{tr('options_proxy_server')}</th>
                <th>{tr('options_proxy_port')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {urlSchemes
                .filter((scheme) => scheme === '' || showAdvanced)
                .map((scheme) => {
                  const prop = proxyProperties[scheme];
                  const proxy = profile[prop];
                  const label = schemeDisp[scheme] ?? tr('options_scheme_default');
                  const authActive = profile.auth?.[prop] != null;
                  const portValid = proxy ? Number(proxy.port) >= 1 : true;
                  return (
                    <tr key={scheme || 'default'} data-testid={`proxy-row-${scheme || 'default'}`}>
                      <td>{label}</td>
                      <td>
                        <select
                          className="as-select"
                          aria-label={`${tr('options_proxy_protocol')} ${label}`}
                          value={proxy?.scheme ?? ''}
                          onChange={(e) => setProtocol(scheme, e.target.value)}
                        >
                          <option value="">
                            {scheme ? tr('options_protocol_useDefault') : tr('options_protocol_direct')}
                          </option>
                          {proxyProtocols.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {proxy ? (
                          <input
                            className={`as-input ${proxy.host ? '' : 'is-invalid'}`.trim()}
                            type="text"
                            required
                            aria-label={`${tr('options_proxy_server')} ${label}`}
                            value={proxy.host ?? ''}
                            onChange={(e) => setProxyField(scheme, 'host', e.target.value)}
                          />
                        ) : (
                          <input
                            className="as-input"
                            type="text"
                            value=""
                            placeholder={fallback?.host ?? ''}
                            aria-label={`${tr('options_proxy_server')} ${label}`}
                            disabled
                          />
                        )}
                      </td>
                      <td>
                        {proxy ? (
                          <input
                            className={`as-input ${portValid ? '' : 'is-invalid'}`.trim()}
                            type="number"
                            min={1}
                            required
                            aria-label={`${tr('options_proxy_port')} ${label}`}
                            value={proxy.port ?? ''}
                            onChange={(e) => setProxyField(scheme, 'port', e.target.value)}
                          />
                        ) : (
                          <input
                            className="as-input"
                            type="number"
                            value=""
                            placeholder={fallback?.port != null ? String(fallback.port) : ''}
                            aria-label={`${tr('options_proxy_port')} ${label}`}
                            disabled
                          />
                        )}
                      </td>
                      <td>
                        <Button
                          size="sm"
                          iconOnly
                          variant={authActive ? 'success' : 'default'}
                          disabled={!proxy}
                          title={tr('options_proxy_auth')}
                          aria-label={`${tr('options_proxy_auth')} ${label}`}
                          aria-pressed={authActive}
                          onClick={() => setAuthScheme(scheme)}
                        >
                          <Lock size={13} />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              {!showAdvanced && (
                <tr>
                  <td colSpan={5}>
                    <Button variant="ghost" size="sm" onClick={() => setExpanded(true)}>
                      <ChevronDown size={14} /> {tr('options_proxy_expand')}
                    </Button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <label className="as-toggle-row" style={{ marginTop: 12 }}>
          <span className="as-toggle-text">
            <span className="as-label">{tr('options_proxy_proxyDNS')}</span>
            <span
              className="as-help"
              dangerouslySetInnerHTML={{ __html: tr('options_proxy_proxyDNSHelp') }}
            />
          </span>
          <input
            type="checkbox"
            aria-label={tr('options_proxy_proxyDNS')}
            checked={proxyDNS}
            onChange={(e) =>
              onChange((p) => {
                p.proxyDNS = e.target.checked;
              })
            }
          />
        </label>
      </Card>

      <Card
        title={tr('options_group_bypassList')}
        description={
          <>
            {tr('options_bypassListHelp')}{' '}
            <a
              href="https://developer.chrome.com/extensions/proxy#bypass_list"
              target="_blank"
              rel="noreferrer"
            >
              {tr('options_bypassListHelpLinkText')}
            </a>
          </>
        }
      >
        <textarea
          className="as-textarea as-mono"
          rows={10}
          aria-label={tr('options_group_bypassList')}
          value={bypassDraft}
          onChange={(e) => setBypassDraft(e.target.value)}
          onBlur={() => {
            if (bypassDraft === bypassText) return;
            onChange((p) => {
              (p as FixedProfile).bypassList = textToBypassList(bypassDraft);
            });
          }}
        />
      </Card>

      <FixedAuthModal
        open={authScheme !== null && !!authProxy}
        auth={authScheme !== null ? profile.auth?.[proxyProperties[authScheme]] : undefined}
        authSupported={authProxy ? isAuthSupported(authProxy.scheme) : true}
        protocolDisp={authProxy?.scheme ?? ''}
        onSave={(auth) => authScheme !== null && saveAuth(authScheme, auth)}
        onClose={() => setAuthScheme(null)}
      />
    </>
  );
};
