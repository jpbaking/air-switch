import React, { useState } from 'react';
import { AlertTriangle, Download, EyeOff, HelpCircle, Info, RotateCcw } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { MODAL_DISMISSED, useOptions } from '../OptionsContext';
import { downloadFile } from '../helpers';
import { PageHeader, rowStyle, stackStyle } from './PageHeader';

function getVersion(): string {
  try {
    const v = window.OmegaDebug?.getProjectVersion?.();
    return v || '?.?.?';
  } catch {
    return '?.?.?';
  }
}

function getExtensionVersion(): string | undefined {
  try {
    return window.OmegaDebug?.getExtensionVersion?.() || undefined;
  } catch {
    return undefined;
  }
}

function defaultDownloadLog(): void {
  let log = '';
  try {
    log = localStorage.getItem('log') ?? '';
  } catch {
    log = '';
  }
  const blob = new Blob([log], { type: 'text/plain;charset=utf-8' });
  downloadFile(blob, `AirSwitchLog_${Date.now()}.txt`);
}

const Html: React.FC<{ html: string }> = ({ html }) => (
  <span dangerouslySetInnerHTML={{ __html: html }} />
);

export const AboutPage: React.FC = () => {
  const { isExperimental, openModal, resetOptions } = useOptions();
  const [logDownloading, setLogDownloading] = useState(false);
  const [optionsResetting, setOptionsResetting] = useState(false);
  const version = getVersion();
  const extensionVersion = getExtensionVersion();

  const downloadLog = async () => {
    setLogDownloading(true);
    try {
      const debugDownload = window.OmegaDebug?.downloadLog;
      await Promise.resolve(debugDownload ? debugDownload() : defaultDownloadLog());
    } finally {
      setLogDownloading(false);
    }
  };

  const showResetOptionsModal = async () => {
    try {
      await openModal({ kind: 'resetOptionsConfirm' });
    } catch (err) {
      if (err === MODAL_DISMISSED) return;
      throw err;
    }
    setOptionsResetting(true);
    try {
      const debugReset = window.OmegaDebug?.resetOptions;
      await Promise.resolve(debugReset ? debugReset() : resetOptions());
    } catch {
      // resetOptions already reports the failure through the toast
    } finally {
      setOptionsResetting(false);
    }
  };

  return (
    <>
      <PageHeader title={tr('about_title')} />

      {isExperimental && (
        <div className="as-alert as-alert-warning" role="alert">
          <AlertTriangle size={16} /> <span>{tr('about_experimental_warning_moz')}</span>
        </div>
      )}

      <Card>
        <div style={{ ...rowStyle, alignItems: 'flex-start', gap: 14 }}>
          <img src="img/icons/omega-action-32.png" width={32} height={32} alt="" />
          <div>
            <h3 className="as-card-title">{tr('appNameShort')}</h3>
            <p>{tr('about_app_description')}</p>
          </div>
        </div>
      </Card>

      <div style={rowStyle}>
        <Button disabled={logDownloading} aria-busy={logDownloading} onClick={() => void downloadLog()}>
          <Download size={15} /> {tr('popup_errorLog')}
        </Button>
        <Button
          variant="danger"
          disabled={optionsResetting}
          aria-busy={optionsResetting}
          onClick={() => void showResetOptionsModal()}
        >
          <RotateCcw size={15} /> {tr('options_reset')}
        </Button>
      </div>

      <Card>
        <div style={stackStyle}>
          <p data-testid="about-version">{tr('about_version', [version])}</p>
          {extensionVersion && extensionVersion !== version && (
            <p className="as-help" data-testid="about-extension-version">
              Extension {extensionVersion}
            </p>
          )}
          <p style={{ color: 'var(--as-warning)' }}>
            <Info size={13} /> <Html html={tr('about_disclaimer_networkService')} />
          </p>
          <p style={{ color: 'var(--as-success)' }}>
            <EyeOff size={13} /> <Html html={tr('about_disclaimer_privacy')} />
          </p>
          <p style={{ color: 'var(--as-info)' }}>
            <HelpCircle size={13} /> <Html html={tr('about_help')} />
          </p>
        </div>
      </Card>

      <footer className="as-help" style={{ marginTop: 48 }}>
        <p>{tr('appNameShort')}</p>
        <p>
          <Html html={tr('about_copyright')} />
        </p>
        <p>
          <Html html={tr('about_license')} />
        </p>
        <p>
          <Html html={tr('about_credits')} />
        </p>
      </footer>
    </>
  );
};
