import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Button, Card, Modal, ProfileIcon, ProfileSelect } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { profileInlineHtml } from '../helpers';
import { ModalComponentProps, trWithNodes } from './shared';

export interface ReplaceProfileResult {
  fromName: string;
  toName: string;
}

export interface ReplaceProfileModalProps extends ModalComponentProps<ReplaceProfileResult> {
  fromName: string;
  toName: string;
  profiles: OmegaProfile[];
  options: OmegaOptions | null;
  profileByName: (name: string) => OmegaProfile | undefined;
}

export const ReplaceProfileModal: React.FC<ReplaceProfileModalProps> = ({
  fromName: initialFrom,
  toName: initialTo,
  profiles,
  options,
  profileByName,
  onClose,
  onDismiss,
}) => {
  const [fromName, setFromName] = useState(initialFrom);
  const [toName, setToName] = useState(initialTo);
  const fromProfile = profileByName(fromName);
  const toProfile = profileByName(toName);

  const select = (value: string, onChange: (v: string) => void, label: string) => (
    <span style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <ProfileSelect
        profiles={profiles}
        value={value}
        onChange={onChange}
        options={options}
        ariaLabel={label}
      />
    </span>
  );

  return (
    <Modal
      open
      onClose={onDismiss}
      title={tr('options_modalHeader_replaceProfile')}
      footer={
        <>
          <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
          <Button variant="primary" onClick={() => onClose({ fromName, toName })}>
            {tr('options_replaceProfile')}
          </Button>
        </>
      }
    >
      <div style={{ lineHeight: 2.4 }}>
        {trWithNodes('options_replaceProfileConfirm', [
          select(fromName, setFromName, 'From profile'),
          select(toName, setToName, 'To profile'),
        ])}
      </div>
      <Card>
        <span className="as-profile-inline">
          <ProfileIcon profile={fromProfile} options={options} />
          <span>{dispName(fromProfile ?? fromName)}</span>
        </span>{' '}
        <ChevronRight size={14} />{' '}
        <span className="as-profile-inline">
          <ProfileIcon profile={toProfile} options={options} />
          <span>{dispName(toProfile ?? toName)}</span>
        </span>
      </Card>
      <p
        className="as-help"
        dangerouslySetInnerHTML={{
          __html: tr('options_replaceProfileHelp', [
            profileInlineHtml(fromProfile ?? fromName),
            profileInlineHtml(toProfile ?? toName),
          ]),
        }}
      />
    </Modal>
  );
};
