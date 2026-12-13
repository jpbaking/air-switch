import React, { useMemo, useState } from 'react';
import { AlertTriangle, Lock, XCircle } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { PacProfile, ProxyAuth } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { FixedAuthModal } from './FixedAuthModal';
import { referencedBySet, type ProfileEditorProps } from './shared';

export const PacProfileEditor: React.FC<ProfileEditorProps> = ({ profile: rawProfile, onChange }) => {
  const profile = rawProfile as PacProfile;
  const { options, pacProfilesUnsupported } = useOptions();
  const [authOpen, setAuthOpen] = useState(false);

  const referenced = useMemo(
    () => Object.keys(referencedBySet(profile, options)).length > 0,
    [options, profile]
  );
  const authAll = profile.auth?.['all'];

  const saveAuth = (auth: ProxyAuth | undefined) => {
    onChange((p) => {
      const pac = p as PacProfile;
      if (!auth?.username) {
        if (pac.auth) pac.auth['all'] = undefined;
      } else {
        pac.auth ??= {};
        pac.auth['all'] = auth;
      }
    });
    setAuthOpen(false);
  };

  return (
    <>
      {pacProfilesUnsupported && (
        <div className="as-alert as-alert-danger" role="alert">
          <XCircle size={14} /> {tr('options_pac_profile_unsupported_moz')}
        </div>
      )}
      <Card
        title={tr('options_group_pacScript')}
        headerRight={
          <Button
            size="sm"
            iconOnly
            variant={authAll ? 'success' : 'default'}
            title={tr('options_proxy_auth')}
            aria-label={tr('options_proxy_auth')}
            aria-pressed={!!authAll}
            onClick={() => setAuthOpen(true)}
          >
            <Lock size={13} />
          </Button>
        }
      >
        {authAll && (
          <div className="as-alert as-alert-warning" data-testid="pac-auth-warning">
            <p>{tr('options_proxy_authAllWarningPac')}</p>
            <p>{tr('options_proxy_authAllWarningPacScript')}</p>
            {referenced && (
              <p>
                <AlertTriangle size={13} /> {tr('options_proxy_authReferencedWarning')}
              </p>
            )}
          </div>
        )}
        <textarea
          className="as-textarea as-mono"
          rows={20}
          spellCheck={false}
          aria-label={tr('options_group_pacScript')}
          value={profile.pacScript ?? ''}
          onChange={(e) => {
            const value = e.target.value;
            onChange((p) => {
              p.pacScript = value;
            });
          }}
        />
      </Card>
      <FixedAuthModal
        open={authOpen}
        auth={authAll}
        onSave={saveAuth}
        onClose={() => setAuthOpen(false)}
      />
    </>
  );
};
