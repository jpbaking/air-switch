import React from 'react';
import { Card } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { ProfileEditorProps } from './shared';

export const UnsupportedProfileEditor: React.FC<ProfileEditorProps> = ({ profile }) => (
  <Card>
    <p className="as-label" style={{ fontSize: '1.1em' }}>
      {tr('options_profileUnsupported', profile.profileType)}
    </p>
    <p className="as-help">{tr('options_profileUnsupportedHelp')}</p>
  </Card>
);
