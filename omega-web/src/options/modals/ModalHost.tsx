import React from 'react';
import { useOptions } from '../OptionsContext';
import { filterProfiles } from '../helpers';
import { ApplyOptionsConfirmModal } from './ApplyOptionsConfirmModal';
import { CannotDeleteProfileModal } from './CannotDeleteProfileModal';
import { CloneProfileModal } from './CloneProfileModal';
import { DeleteProfileModal } from './DeleteProfileModal';
import { NewProfileModal } from './NewProfileModal';
import { OptionsWelcomeModal } from './OptionsWelcomeModal';
import { RenameProfileModal } from './RenameProfileModal';
import { ReplaceProfileModal } from './ReplaceProfileModal';
import { ResetOptionsConfirmModal } from './ResetOptionsConfirmModal';
import { RestoreConfirmModal } from './RestoreConfirmModal';

/** Renders whichever options modal is currently open in the OptionsContext. */
export const ModalHost: React.FC = () => {
  const {
    activeModal,
    closeModal,
    dismissModal,
    options,
    profileByName,
    pacProfilesUnsupported,
  } = useOptions();
  if (!activeModal) return null;

  const common = { onClose: closeModal, onDismiss: dismissModal };
  const profileExists = (name: string) => !!profileByName(name);
  const d = activeModal.descriptor;

  switch (d.kind) {
    case 'newProfile':
      return (
        <NewProfileModal
          {...common}
          profileExists={profileExists}
          pacProfilesUnsupported={pacProfilesUnsupported}
        />
      );
    case 'renameProfile':
      return <RenameProfileModal {...common} fromName={d.fromName} profileExists={profileExists} />;
    case 'cloneProfile':
      return (
        <CloneProfileModal {...common} defaultName={d.defaultName} profileExists={profileExists} />
      );
    case 'deleteProfile':
      return <DeleteProfileModal {...common} profile={d.profile} options={options} />;
    case 'cannotDeleteProfile':
      return <CannotDeleteProfileModal {...common} refs={d.refs} options={options} />;
    case 'replaceProfile':
      return (
        <ReplaceProfileModal
          {...common}
          fromName={d.fromName}
          toName={d.toName}
          profiles={filterProfiles(options, 'visible')}
          options={options}
          profileByName={(name) => profileByName(name)}
        />
      );
    case 'applyOptionsConfirm':
      return <ApplyOptionsConfirmModal {...common} />;
    case 'resetOptionsConfirm':
      return <ResetOptionsConfirmModal {...common} />;
    case 'restoreConfirm':
      return <RestoreConfirmModal {...common} summary={d.summary} undoDate={d.undoDate} />;
    case 'optionsWelcome':
      return <OptionsWelcomeModal {...common} upgrade={d.upgrade} />;
    default:
      return null;
  }
};
