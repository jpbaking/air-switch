import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/components.css';
import { OmegaTargetProvider } from '../lib/omegaTarget';
import { tr } from '../lib/i18n';
import { OptionsApp } from './OptionsApp';

document.title = `${tr('options_title')} (AirSwitch)`;

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <OmegaTargetProvider>
        <OptionsApp />
      </OmegaTargetProvider>
    </React.StrictMode>
  );
}
