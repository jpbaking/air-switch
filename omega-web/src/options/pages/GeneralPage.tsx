import React from 'react';
import { Activity, Info } from 'lucide-react';
import { Card, Toggle } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { OmegaProfile } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { profileInlineHtml } from '../helpers';
import { PageHeader, rowStyle, stackStyle } from './PageHeader';

const Html: React.FC<{ html: string; className?: string; style?: React.CSSProperties }> = ({
  html,
  className,
  style,
}) => <span className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;

export const GeneralPage: React.FC = () => {
  const { options, setOption, profileByName } = useOptions();
  if (!options) return null;

  const systemProfile = profileByName('system') ?? 'system';
  const externalProfile: OmegaProfile = {
    color: '#49afcd',
    name: tr('popup_externalProfile'),
    profileType: 'FixedProfile',
    fallbackProxy: { host: '127.0.0.1', port: 42, scheme: 'http' },
  };

  return (
    <>
      <PageHeader title={tr('options_tab_general')} />

      <Card title={tr('options_group_networkRequests')}>
        <div style={stackStyle}>
          <Toggle
            label={tr('options_monitorWebRequests')}
            description={<Html html={tr('options_monitorWebRequestsHelp')} />}
            checked={!!options['-monitorWebRequests']}
            onChange={(checked) => setOption('-monitorWebRequests', checked)}
          />
          <div style={rowStyle}>
            <a className="as-btn" href="./popup/network/index.html" target="_blank" rel="noreferrer">
              <Activity size={15} /> Network monitor
            </a>
            <span className="as-help">Inspect network traffic</span>
          </div>
        </div>
      </Card>

      <Card title={tr('options_group_conflicts')}>
        <div style={stackStyle}>
          <p>{tr('options_conflicts_introduction')}</p>
          <p className="as-help" style={{ color: 'var(--as-danger)' }}>
            <span
              style={{
                padding: '1px 4px',
                background: 'var(--as-danger)',
                color: 'var(--as-text-on-accent)',
                borderRadius: 'var(--as-radius-xs)',
              }}
            >
              =
            </span>{' '}
            {tr('options_conflicts_lowerPriority')}
          </p>
          <p className="as-help" style={{ color: 'var(--as-info)' }}>
            <Info size={12} />{' '}
            <Html html={tr('options_conflicts_higherPriority', [profileInlineHtml(systemProfile)])} />
          </p>
          <Toggle
            label={tr('options_showExternalProfile')}
            description={
              <Html
                html={tr('options_showExternalProfileHelp', [
                  profileInlineHtml(systemProfile),
                  profileInlineHtml(externalProfile),
                ])}
              />
            }
            checked={!!options['-showExternalProfile']}
            onChange={(checked) => setOption('-showExternalProfile', checked)}
          />
        </div>
      </Card>
    </>
  );
};
