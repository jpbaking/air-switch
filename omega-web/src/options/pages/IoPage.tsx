import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileCode2, FolderOpen, Info, Save } from 'lucide-react';
import { Button, Card, ProfileIcon, Toggle } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import { useOmegaTarget } from '../../lib/omegaTarget';
import { MODAL_DISMISSED, useOptions } from '../OptionsContext';
import { deepClone, downloadFile } from '../helpers';
import { getParentName } from '../../lib/profiles';
import { PageHeader, rowStyle, stackStyle } from './PageHeader';

interface SanitizedBackup {
  content: string;
  strippedOnlineItems: boolean;
}

/**
 * AirSwitch is strictly offline: strip any attached online rule lists (`+__ruleListOf_*`)
 * and remote URL fields (`sourceUrl`, `pacUrl`) from imported backups, redirecting any
 * SwitchProfile default back to its underlying default profile.
 */
export function sanitizeBackupForOffline(raw: string): SanitizedBackup {
  let parsed: Record<string, unknown>;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { content: raw, strippedOnlineItems: false };
    }
    parsed = value as Record<string, unknown>;
  } catch {
    return { content: raw, strippedOnlineItems: false };
  }

  let stripped = false;
  const attachedDefaults = new Map<string, string>();

  for (const key of Object.keys(parsed)) {
    if (!key.startsWith('+')) continue;
    const name = key.slice(1);
    const parent = getParentName(name);
    if (parent) {
      const profile = parsed[key] as { defaultProfileName?: string } | undefined;
      attachedDefaults.set(name, profile?.defaultProfileName || 'direct');
      delete parsed[key];
      stripped = true;
    }
  }

  for (const key of Object.keys(parsed)) {
    if (!key.startsWith('+')) continue;
    const profile = parsed[key] as Record<string, unknown> | undefined;
    if (!profile || typeof profile !== 'object') continue;
    if (
      typeof profile.defaultProfileName === 'string' &&
      attachedDefaults.has(profile.defaultProfileName)
    ) {
      profile.defaultProfileName = attachedDefaults.get(profile.defaultProfileName);
    }
    if ('sourceUrl' in profile) {
      delete profile.sourceUrl;
      stripped = true;
    }
    if ('pacUrl' in profile) {
      delete profile.pacUrl;
      stripped = true;
    }
  }

  return {
    content: stripped ? JSON.stringify(parsed) : raw,
    strippedOnlineItems: stripped,
  };
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result ?? '')));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsText(file);
  });
}

export const IoPage: React.FC = () => {
  const target = useOmegaTarget();
  const {
    options,
    setOption,
    applyOptionsConfirm,
    resetOptions,
    showAlert,
    exportScript,
    profileByName,
  } = useOptions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restoringLocal, setRestoringLocal] = useState(false);
  const [currentProfileName, setCurrentProfileName] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const loadActive = () => {
      void Promise.resolve(target.state('currentProfileName'))
        .then((name) => {
          if (!cancelled && typeof name === 'string') setCurrentProfileName(name);
        })
        .catch(() => undefined);
    };
    loadActive();
    window.addEventListener('focus', loadActive);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', loadActive);
    };
  }, [target, options]);

  if (!options) return null;

  const activeProfile = currentProfileName ? profileByName(currentProfileName) : undefined;
  const activeProfileExportable =
    !!activeProfile &&
    activeProfile.profileType !== 'DirectProfile' &&
    activeProfile.profileType !== 'SystemProfile';

  const importSuccess = () => showAlert({ type: 'success', i18n: 'options_importSuccess' });
  const restoreLocalError = () => showAlert({ type: 'error', i18n: 'options_importFormatError' });

  const exportOptions = async () => {
    try {
      await applyOptionsConfirm();
    } catch (err) {
      if (err === MODAL_DISMISSED || err === 'form_invalid') return;
      throw err;
    }
    const content = JSON.stringify(deepClone(options));
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    downloadFile(blob, `AirSwitchOptions-${new Date().toISOString()}.bak`);
  };

  const restoreContent = async (rawContent: string) => {
    const { content, strippedOnlineItems } = sanitizeBackupForOffline(rawContent);
    try {
      await resetOptions(content);
      if (strippedOnlineItems) {
        showAlert({
          type: 'warning',
          message:
            'Options imported. Online/attached rule lists and remote URLs are not supported in AirSwitch and were not imported.',
        });
      } else {
        importSuccess();
      }
    } catch {
      restoreLocalError();
    }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file || !file.name) return;
    setRestoringLocal(true);
    try {
      const content = await readFileAsText(file);
      await restoreContent(content);
    } catch {
      restoreLocalError();
    } finally {
      input.value = '';
      setRestoringLocal(false);
    }
  };

  const advancedConditions = Number(options['-showConditionTypes'] ?? 0) > 0;

  return (
    <>
      <PageHeader title={tr('options_tab_importExport')} />

      <Card title={tr('options_group_importExportProfile')}>
        <div style={stackStyle}>
          <p className="as-help" style={{ color: 'var(--as-info)' }}>
            <Info size={12} /> {tr('options_exportProfileHelp')}
          </p>
          {!advancedConditions && (
            <Toggle
              label={tr('options_exportLegacyRuleList')}
              description={
                <span dangerouslySetInnerHTML={{ __html: tr('options_exportLegacyRuleListHelp') }} />
              }
              checked={!!options['-exportLegacyRuleList']}
              onChange={(checked) => setOption('-exportLegacyRuleList', checked)}
            />
          )}
          <div
            data-testid="io-active-profile"
            style={{
              ...rowStyle,
              padding: '8px 12px',
              borderRadius: 'var(--as-radius-sm)',
              backgroundColor: 'var(--as-bg-subtle)',
              border: '1px solid var(--as-border)',
            }}
          >
            <span className="as-help" style={{ fontWeight: 500 }}>
              Active profile:
            </span>
            {activeProfile ? (
              <span className="as-profile-inline" style={{ fontWeight: 600 }}>
                <ProfileIcon profile={activeProfile} options={options} />
                <span>{dispName(activeProfile, target)}</span>
              </span>
            ) : (
              <span className="as-help">None</span>
            )}
          </div>
          {!activeProfileExportable && (
            <div className="as-alert as-alert-warning" role="alert">
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Exporting Direct or System Proxy as a PAC script is not supported. Switch to a
                custom profile or export directly from a profile page.
              </span>
            </div>
          )}
          <div style={rowStyle}>
            <Button
              disabled={!activeProfileExportable}
              onClick={(e) => void exportScript({ shiftKey: e.shiftKey })}
            >
              <FileCode2 size={15} /> {tr('options_exportPacFile')}
            </Button>
            <span className="as-help">{tr('options_exportPacFileHelp')}</span>
          </div>
        </div>
      </Card>

      <Card title={tr('options_group_importExportSettings')}>
        <div style={stackStyle}>
          <div style={rowStyle}>
            <Button onClick={() => void exportOptions()}>
              <Save size={15} /> {tr('options_makeBackup')}
            </Button>
            <span className="as-help">{tr('options_makeBackupHelp')}</span>
          </div>
          <div style={rowStyle}>
            <input
              ref={fileInputRef}
              id="restore-local-file"
              data-testid="restore-local-file"
              type="file"
              hidden
              onChange={(e) => void onFileChange(e)}
            />
            <Button
              disabled={restoringLocal}
              aria-busy={restoringLocal}
              onClick={() => fileInputRef.current?.click()}
            >
              <FolderOpen size={15} /> {tr('options_restoreLocal')}
            </Button>
            <span className="as-help">{tr('options_restoreLocalHelp')}</span>
          </div>
        </div>
      </Card>
    </>
  );
};
