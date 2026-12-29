import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import './popup.css';
import { OmegaTargetProvider } from '../lib/omegaTarget';
import { tr } from '../lib/i18n';
import { PopupApp } from './PopupApp';
import { lacksFirefoxPermissions } from './permissions';

document.title = `${tr('popup_title')} (AirSwitch)`;

const container = document.getElementById('root');
if (await lacksFirefoxPermissions().catch(() => false)) {
  window.location.href = 'popup/grant_permissions.html';
} else if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <OmegaTargetProvider>
        <PopupApp />
      </OmegaTargetProvider>
    </React.StrictMode>
  );
}
